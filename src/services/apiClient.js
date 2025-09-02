// Centralized API client & helpers
// Use relative path in local dev to leverage Vite proxy and avoid CORS; fallback to 8000 which is current backend port mapping
const FALLBACK_BASE = (typeof window !== 'undefined' && window.location.hostname === 'localhost') ? '/api/v1' : 'http://localhost:8000/api/v1'

function getAuthHeaders(){
  const token = localStorage.getItem('cfg.token')
  const hdrs = {}
  if (token && token.trim()){
    if (/^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+$/.test(token.trim())) {
      hdrs['Authorization'] = `Bearer ${token.trim()}`
    } else if (token.startsWith('Bearer ')) {
      hdrs['Authorization'] = token
    } else {
      hdrs['X-API-Key'] = token.trim()
    }
  }
  return hdrs
}

async function handle(res){
  if (!res.ok){
    let body
    try { body = await res.json() } catch { body = {error: res.statusText} }
    const err = new Error(body.error || body.message || 'Request failed')
    err.status = res.status
    err.body = body
    throw err
  }
  const ct = res.headers.get('content-type') || ''
  if (ct.includes('application/json')) return res.json()
  return res.text()
}

export function setBaseUrl(url){ localStorage.setItem('cfg.url', url) }
export function getBaseUrl(){ return localStorage.getItem('cfg.url') || FALLBACK_BASE }

function resolveBase(){
  const base = getBaseUrl()
  if (/^https?:\/\//i.test(base)) return base.replace(/\/$/, '')
  // relative (starts with /) → prefix origin (browser)
  if (base.startsWith('/')) {
    if (typeof window !== 'undefined' && window.location && window.location.origin) return (window.location.origin + base).replace(/\/$/, '')
    return 'http://localhost:5174' + base.replace(/\/$/, '') // fallback for non-browser contexts
  }
  // anything else treat as http host shorthand
  return 'http://' + base.replace(/\/$/, '')
}

function buildUrl(path){
  if (path.startsWith('http')) return path
  const base = resolveBase()
  return `${base}/${path.replace(/^\//,'')}`
}

export async function apiGet(path, params){
  const raw = buildUrl(path)
  let url
  try { url = new URL(raw) } catch { throw new Error('Invalid base URL configuration: ' + raw) }
  if (params) for (const [k,v] of Object.entries(params)) if (v!==undefined && v!==null && v!=='') url.searchParams.set(k, v)
  const res = await fetch(url.toString(), { headers: { 'Accept':'application/json', ...getAuthHeaders() } })
  return handle(res)
}

export async function apiSend(method, path, body){
  const url = buildUrl(path)
  const res = await fetch(url, {
    method,
    headers: { 'Accept':'application/json', 'Content-Type':'application/json', ...getAuthHeaders() },
    body: body? JSON.stringify(body): undefined
  })
  return handle(res)
}

// Rules API
export const RulesAPI = {
  list: (filters)=> apiGet('rules', filters),
  create: (rule)=> apiSend('POST', 'rules', rule),
  update: (id, rule)=> apiSend('PUT', `rules/${id}`, rule),
  remove: (id, etag)=> {
    const url = buildUrl(`rules/${id}`)
    return fetch(url, { method:'DELETE', headers:{ 'Accept':'application/json', ...(etag? { 'If-Match': etag }: {}), ...getAuthHeaders() } }).then(handle)
  },
  get: async (id)=> {
    const url = buildUrl(`rules/${id}`)
    const res = await fetch(url, { headers:{ 'Accept':'application/json', ...getAuthHeaders() } })
    const data = await handle(res)
    return { data, etag: res.headers.get('ETag') }
  },
  patch: async (id, patchBody, etag)=> {
    const url = buildUrl(`rules/${id}`)
    const res = await fetch(url, { method:'PATCH', headers:{ 'Accept':'application/json', 'Content-Type':'application/json', ...(etag? { 'If-Match': etag }: {}), ...getAuthHeaders() }, body: JSON.stringify(patchBody) })
    const data = await handle(res)
    return { data, etag: res.headers.get('ETag') }
  }
}

// Events API
export const EventsAPI = {
  list: async (filters)=> {
    const data = await apiGet('events', filters)
    // Normalize to a common shape { items:[], next_cursor, count }
    if (Array.isArray(data?.events)) {
      return { items: data.events, next_cursor: data.next_cursor || null, count: data.total_count || data.count || data.events.length }
    }
    if (Array.isArray(data?.items)) {
      return { items: data.items, next_cursor: data.next_cursor || null, count: data.count || data.items.length }
    }
    // Fallback: single list at root
    if (Array.isArray(data)) return { items: data, next_cursor: null, count: data.length }
    return { items: [], next_cursor: null, count: 0 }
  },
  delete: async (id)=> apiSend('DELETE', `events/${id}`),
  exportUrl: (params={})=> {
    try {
      const u = new URL(buildUrl('events/export'))
      Object.entries(params).forEach(([k,v])=> { if(v!==undefined&&v!==null&&v!=='') u.searchParams.set(k,v) })
      return u.toString()
    } catch (e){
      console.warn('[EventsAPI.exportUrl] failed to build URL', e)
      return '#'
    }
  }
}

// Health check (returns boolean)
export async function healthCheck(){
  try {
    const base = getBaseUrl().replace(/\/api\/v1$/, '')
    // Prefer /healthz; fallback to /health if first 404s
    let res = await fetch(base + '/healthz', { headers: { ...getAuthHeaders(), 'Accept':'application/json' }, cache:'no-store' })
    if (res.status === 404) {
      try {
        res = await fetch(base + '/health', { headers: { ...getAuthHeaders(), 'Accept':'application/json' }, cache:'no-store' })
  } catch { /* ignore */ }
    }
    if (!res || !res.ok) return false
    return true
  } catch { return false }
}

// WebSocket helper
export function connectWebSocket({ onMessage, onOpen, onError, onClose }={}){
  const base = getBaseUrl().replace(/\/api\/v1$/, '')
  const wsUrl = base.replace(/^http/, 'ws') + '/ws'
  const ws = new WebSocket(wsUrl)
  ws.onopen = (e)=> onOpen && onOpen(e)
  ws.onmessage = (e)=> {
    try { onMessage && onMessage(JSON.parse(e.data)) } catch { onMessage && onMessage(e.data) }
  }
  ws.onerror = (e)=> onError && onError(e)
  ws.onclose = (e)=> onClose && onClose(e)
  return ws
}
