import React, { useEffect, useMemo, useState } from 'react'
import { RefreshCw, TriangleAlert, Info } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, Button, Toast } from '../components/ui/primitives'
import { EventsAPI, getBaseUrl } from '../services/apiClient'
import { FiltersToolbar } from '../components/events/FiltersToolbar'
import { EventsTable } from '../components/events/EventsTable'

// Fallback mock (used if API fails)
const mockEvents = Array.from({length:40}, (_,i)=>({
  id:`E${i+1}`,
  created_at: new Date(Date.now()- i*60000).toISOString(),
  severity: i%4===0? 'Critical': i%4===1? 'High': i%4===2? 'Medium':'Low',
  action: i%3===0? 'Block': i%3===1? 'Warn':'Log',
  rule_id: i%2? 'Eval usage':'Hardcoded Secret',
  metadata:{ file:`src/app${i}.ts`, line: 10+i, project: i%2? 'web':'api' },
  user:'dev@company.com',
  message:'Detected insecure pattern'
}))

export default function EventsView(){
  const [events, setEvents] = useState([])
  const [isMock, setIsMock] = useState(false)
  const [totalCount, setTotalCount] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [health, setHealth] = useState(null)
  const [showDebug, setShowDebug] = useState(false)
  const [toast, setToast] = useState('')
  const [nextCursor, setNextCursor] = useState(null)
  const [filters, setFilters] = useState({ q:'', severities:[], pack:'All', window_mode:'All', from:'', to:'' })
  const [sort, setSort] = useState({ field:'created_at', dir:'desc' })
  const [expanded, setExpanded] = useState(()=> new Set())

  const load = React.useCallback(async ()=>{
    setLoading(true); setError(''); setHealth(null)
    try {
      const params = { limit: 100 }
      if (filters.pack && filters.pack!=='All') params.pack = filters.pack
      if (filters.window_mode && filters.window_mode!=='All') params.window_mode = filters.window_mode
      if (filters.severities.length) params.severity = filters.severities.join(',')
      if (filters.q) params.q = filters.q
      if (filters.from) params.from = filters.from
      if (filters.to) params.to = filters.to
      const data = await EventsAPI.list(params)
      if (data && Array.isArray(data.items)) {
        const normalized = data.items.map(ev=>({
          id: ev.id,
          created_at: ev.created_at || ev.sent_at || ev.timestamp || new Date().toISOString(),
          // legacy event style fields (may be absent in session schema):
          severity: ev.severity || ev.level || 'Info',
          action: ev.action_taken || ev.action || 'Log',
          rule_id: ev.rule_name || ev.rule_id || ev.rule || ev.pack || '—',
          rule_name: ev.rule_name,
            rule_uuid: ev.rule_id,
          file: ev.file_path || ev.file || ev.doc?.file_relpath_hash,
          line: ev.line_number,
          user: ev.user_email || ev.user,
          message: ev.violation_message || ev.message || `Session ${ev.session_id||''}`.trim(),
          environment: ev.environment,
          phase: ev.phase,
          detection_source: ev.detection_source,
          code_snippet: ev.code_snippet,
          // session schema specific:
          session_id: ev.session_id,
          pack: ev.pack,
          findings_count: ev.findings_count,
          window_mode: ev.window_mode,
          idempotency_key: ev.idempotency_key,
          sent_at: ev.sent_at,
          scan_time_ms: ev.stats?.scan_time_ms,
          doc_version: ev.doc?.document_version,
          doc_file_hash: ev.doc?.file_relpath_hash,
          raw: ev
        }))
        setEvents(normalized)
        setIsMock(false)
  setTotalCount(data.count || normalized.length)
  setNextCursor(data.next_cursor || null)
      } else throw new Error('Unexpected response shape')
    } catch (e){
      console.error('[Events load failed]', e)
      const base = getBaseUrl()
      setError(`Failed to load events (${e.status||'network'}). Using mock data.`)
      setEvents(mockEvents)
      setIsMock(true)
      setTotalCount(mockEvents.length)
      // Health probe
      try {
        const root = base.replace(/\/api\/v1$/, '')
        const res = await fetch(root + '/health')
        if (res.ok){
          const h = await res.json().catch(()=>null)
          setHealth({ ok:true, data: h })
        } else {
          setHealth({ ok:false, status: res.status })
        }
      } catch {
        setHealth({ ok:false, status: 'unreachable' })
      }
    } finally { setLoading(false) }
  }, [filters.pack, filters.window_mode, filters.severities, filters.q, filters.from, filters.to])
  useEffect(()=>{ load() }, [load])

  const filtered = events // server-side filtered
  const packs = useMemo(()=> Array.from(new Set(events.map(e=> e.pack).filter(Boolean))).sort(), [events])
  const windowModes = useMemo(()=> Array.from(new Set(events.map(e=> e.window_mode).filter(Boolean))).sort(), [events])
  function onExpand(id){ setExpanded(s=>{ const n=new Set(s); n.has(id)? n.delete(id): n.add(id); return n }) }
  function onDelete(ev){ if(!confirm('Delete event?')) return; EventsAPI.delete(ev.id).then(()=> { setEvents(es=> es.filter(x=> x.id!==ev.id)); setToast('Deleted') }).catch(()=> setToast('Delete failed')) }
  function onCopy(txt){ try { navigator.clipboard.writeText(txt); setToast('Copied') } catch { setToast('Copy failed') } }
  async function loadMore(){ if(!nextCursor) return; try { setLoading(true); const params={ cursor: nextCursor, limit:100 }; const data= await EventsAPI.list(params); if (data.items.length){ setEvents(es=> [...es, ...data.items]); setNextCursor(data.next_cursor||null) } } catch { setToast('Load more failed') } finally { setLoading(false) } }

  return (
    <div className='p-6 space-y-4'>
      <div className='flex items-center justify-between flex-wrap gap-3'>
        <div className='flex items-center gap-2'>
          <div className='text-xl font-semibold flex items-center gap-2'><TriangleAlert size={18}/> Events</div>
          <div className='text-[11px] text-slate-500'> {events.length} loaded{totalCount!==null && ` / ${totalCount}`} {isMock && '(mock)'} {nextCursor && '• more'} </div>
        </div>
        <div className='flex items-center gap-2'>
          <Button variant='outline' onClick={load} disabled={loading}><RefreshCw size={16}/> {loading? 'Loading':'Refresh'}</Button>
          <a href={EventsAPI.exportUrl({ limit: totalCount||1000 })} target='_blank' rel='noopener' className='text-[11px] text-indigo-600 hover:underline'>Export NDJSON</a>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <FiltersToolbar value={filters} onChange={setFilters} packs={packs} windowModes={windowModes} />
          {error && (
            <div className='text-xs mb-3 space-y-1'>
              <div className='text-red-600 flex items-center gap-1'><TriangleAlert size={14}/> {error}</div>
              <div>
                <button className='text-indigo-600 hover:underline text-[11px]' onClick={()=>setShowDebug(s=>!s)}>
                  {showDebug? 'Hide debug':'Show debug'}
                </button>
              </div>
              {showDebug && (
                <div className='border rounded-lg p-2 bg-slate-50 text-[11px] space-y-1'>
                  <div className='font-semibold flex items-center gap-1'><Info size={12}/> Debug Info</div>
                  <div>Base URL: {getBaseUrl()}</div>
                  {health && <div>Health: {health.ok? 'ok' : `fail (${health.status||'?'})`} {health?.data?.uptime_sec && `uptime=${health.data.uptime_sec}s`}</div>}
                  <div>Events (mock?): {events===mockEvents? 'yes':'no'}</div>
                </div>
              )}
            </div>
          )}
          <EventsTable
            events={filtered}
            onDelete={onDelete}
            onCopy={onCopy}
            onExpand={onExpand}
            expandedIds={expanded}
            sort={sort}
            onSort={setSort}
            loading={loading}
            loadMore={nextCursor? loadMore: undefined}
            hasMore={!!nextCursor}
          />
        </CardContent>
      </Card>
  <Toast msg={toast} onClose={()=>setToast('')}/>
    </div>
  )
}
