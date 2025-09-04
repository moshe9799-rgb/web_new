import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { ListChecks, RefreshCw, Search, Eye, Edit3, Archive, Play, Trash2, Copy, X, Save, Plus, Sparkles } from 'lucide-react'
import { generateRuleFromPrompt } from '../services/aiRuleGeneration'
import { Card, CardContent, CardHeader, CardTitle, Button, Badge, Toast, Input, Select, Drawer, Textarea } from '../components/ui/primitives'
import { RulesAPI } from '../services/apiClient'
import fallbackData from '../services/rules_fallback.json'

// Map server severity (lowercase) to display + badge colors
const severityMeta = (sev)=>{
  const s = (sev||'').toLowerCase()
  switch(s){
    case 'critical': return {label:'Critical', color:'red'}
    case 'high': return {label:'High', color:'orange'}
    case 'medium': return {label:'Medium', color:'yellow'}
    case 'low': return {label:'Low', color:'green'}
    default: return {label: sev || '—', color:'gray'}
  }
}

export default function RulesView(){
  // Data state
  const [rules, setRules] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [totalCount, setTotalCount] = useState(null)
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState('')

  // Filters
  const [fLang, setFLang] = useState('All')
  const [sevSet, setSevSet] = useState(()=> new Set()) // multi-select severities
  const [statusTab, setStatusTab] = useState('all') // draft|active|archived|all
  const [q, setQ] = useState('')
  const [sortField, setSortField] = useState('updated_at')
  const [sortOrder, setSortOrder] = useState('desc')

  // Detail / edit state
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailRule, setDetailRule] = useState(null)
  const [detailEtag, setDetailEtag] = useState(null)
  const [editMode, setEditMode] = useState(false)
  const [editForm, setEditForm] = useState({})
  const [actionBusy, setActionBusy] = useState(false)
  // Create rule state
  const [createOpen, setCreateOpen] = useState(false)
  const [createBusy, setCreateBusy] = useState(false)
  const [createForm, setCreateForm] = useState(()=>({
    name:'',
    lang:'javascript',
    severity:'low',
    type:'regex',
    message:'',
    action:'Block',
    regex_pattern:'',
    regex_flags:'MULTILINE,IGNORECASE',
    regex_description:'',
    ast_spec:'',
    triggers:'{}',
    cost_budget_ms:''
  }))

  const fetchRules = useCallback(async ({ append=false, cursorParam }={})=>{
    setLoading(true)
    try {
      const sevParam = sevSet.size===0? undefined : Array.from(sevSet).join(',')
      const data = await RulesAPI.list({
        limit: 50,
        cursor: cursorParam,
        lang: fLang!=='All'? fLang: undefined,
        severity: sevParam,
        status: statusTab!=='all'? statusTab: undefined,
        'name~': q? q: undefined,
        sort: sortField,
        order: sortOrder
      })
      const items = data?.items || data?.rules || data?.data || []
      setRules(prev=> append? [...prev, ...items]: items)
      setNextCursor(data?.next_cursor || null)
      setTotalCount(data?.count || data?.total || items.length)
    } catch (e){
      console.error('Rules load failed', e)
      if (!append) {
        if (fallbackData?.items?.length) {
          setRules(fallbackData.items)
          setTotalCount(fallbackData.count || fallbackData.items.length)
          setToast(`Using fallback snapshot (load failed: ${e.status||'network'})`)
        } else {
          setRules([])
          setToast(`Load failed (${e.status||'network'})`)
        }
      }
    } finally { setLoading(false) }
  }, [fLang, sevSet, statusTab, q, sortField, sortOrder])

  // Initial + filters effect (debounced input for q only)
  // Load when structural filters/sort change
  useEffect(()=>{ fetchRules({ append:false }) }, [fLang, sevSet, statusTab, sortField, sortOrder, fetchRules])
  // Debounce name query
  useEffect(()=>{ const h=setTimeout(()=> fetchRules({ append:false }), 300); return ()=> clearTimeout(h) }, [q, fLang, sevSet, statusTab, sortField, sortOrder, fetchRules])

  const uniqueLangs = useMemo(()=>{
    const set = new Set()
    rules.forEach(r=> r.lang && set.add(r.lang))
    return Array.from(set).sort()
  }, [rules])

  const filtered = rules // server already filtered & sorted

  function loadMore(){ if (nextCursor) fetchRules({ append:true, cursorParam: nextCursor }) }

  // Severity chip toggle
  function toggleSeverity(s){
    setSevSet(prev=>{ const n=new Set(prev); n.has(s)? n.delete(s): n.add(s); return n })
  }

  // Detail handling
  async function openDetail(rule){
    try {
      setActionBusy(true)
      const { data, etag } = await RulesAPI.get(rule.id)
      setDetailRule(data)
      setDetailEtag(etag)
      setEditForm({
        name: data.name || '',
        message: data.message || '',
        severity: data.severity || 'low',
        action: data.action || 'Block',
        status: data.status || 'draft',
        regex_pattern: data.regex_spec?.pattern || '',
        regex_flags: (data.regex_spec?.flags||[]).join(',') || 'MULTILINE,IGNORECASE',
        regex_description: data.regex_spec?.description || '',
        triggers: JSON.stringify(data.triggers||{}, null, 2)
      })
      setEditMode(false)
      setDetailOpen(true)
    } catch (e){
      setToast(`Load detail failed (${e.status||'net'})`)
    } finally { setActionBusy(false) }
  }

  async function performPatch(patch){
    if (!detailRule) return
    setActionBusy(true)
    try {
      const { data, etag } = await RulesAPI.patch(detailRule.id, patch, detailEtag)
      // Update local list row optimistically
      setRules(rs=> rs.map(r=> r.id===detailRule.id? { ...r, ...patch, ...data }: r))
      setDetailRule(data)
      setDetailEtag(etag)
      setToast('Updated')
    } catch (e){
      if (e.status===412) setToast('ETag mismatch (refresh)')
      else if (e.status===409) setToast('Conflict (name/version)')
      else setToast(`Update failed (${e.status||'net'})`)
    } finally { setActionBusy(false) }
  }

  function startEdit(){ setEditMode(true) }
  function cancelEdit(){ if (detailRule) setEditForm({
    name: detailRule.name||'',
    message: detailRule.message||'',
    severity: detailRule.severity,
    action: detailRule.action,
    status: detailRule.status,
    regex_pattern: detailRule.regex_spec?.pattern || '',
    regex_flags: (detailRule.regex_spec?.flags||[]).join(',') || 'MULTILINE,IGNORECASE',
    regex_description: detailRule.regex_spec?.description || '',
    triggers: JSON.stringify(detailRule.triggers||{}, null, 2)
  }); setEditMode(false) }
  async function saveEdit(){
    if (!detailRule) return
    const patch = {
      name: editForm.name,
      message: editForm.message,
      severity: editForm.severity,
      action: editForm.action,
      status: editForm.status
    }
    if (detailRule.type==='regex') {
      patch.regex_spec = {
        pattern: editForm.regex_pattern,
        flags: editForm.regex_flags.split(',').map(f=>f.trim()).filter(Boolean),
        description: editForm.regex_description || undefined
      }
    }
    // triggers JSON parse
    try { patch.triggers = editForm.triggers? JSON.parse(editForm.triggers): {} } catch { setToast('Invalid triggers JSON'); return }
    await performPatch(patch)
    setEditMode(false)
  }
  async function activateRule(){ await performPatch({ status:'active' }) }
  async function archiveRule(){ await performPatch({ status:'archived' }) }
  async function cloneRule(){ if (!detailRule) return; const body={ ...detailRule, id:undefined, name: detailRule.name + ' (clone)' }; try { await RulesAPI.create(body); setToast('Cloned'); fetchRules({ append:false }) } catch{ setToast('Clone failed') } }
  async function deleteRule(){ if(!detailRule) return; if(!confirm('Delete rule?')) return; try { await RulesAPI.remove(detailRule.id, detailEtag); setToast('Deleted'); setDetailOpen(false); fetchRules({ append:false }) } catch(e){ setToast(e.status===412? 'Delete ETag mismatch':'Delete failed') } }

  async function handleCreate(){
    if (!createForm.name.trim() || !createForm.lang || !createForm.severity || !createForm.type || !createForm.message.trim()) { setToast('Missing required fields'); return }
    if (createForm.type==='regex' && !createForm.regex_pattern.trim()) { setToast('Regex pattern required'); return }
    if (createForm.type==='ast' && !createForm.ast_spec.trim()) { setToast('AST spec required'); return }
    let triggersObj = null
    try { if (createForm.triggers && createForm.triggers.trim()) triggersObj = JSON.parse(createForm.triggers) } catch { setToast('Invalid triggers JSON'); return }
    const body = {
      name: createForm.name.trim(),
      lang: createForm.lang,
      severity: createForm.severity,
      type: createForm.type,
      message: createForm.message,
      action: createForm.action||'Block',
      triggers: triggersObj||{},
      cost_budget_ms: createForm.cost_budget_ms? Number(createForm.cost_budget_ms): undefined,
      regex_spec: createForm.type==='regex'? {
        pattern: createForm.regex_pattern,
        flags: createForm.regex_flags.split(',').map(f=>f.trim()).filter(Boolean),
        description: createForm.regex_description||undefined
      }: undefined,
      ast_spec: createForm.type==='ast'? JSON.parse(createForm.ast_spec): undefined
    }
    setCreateBusy(true)
    try {
      const res = await RulesAPI.create(body)
      const created = res?.data || res?.rule || res || body
      setRules(r=> [created, ...r])
      setToast('Rule created (draft)')
      setCreateOpen(false)
      // Offer quick activate
      const wantActivate = confirm('Rule created as draft. Activate now?')
      if (wantActivate) {
        try {
          const detail = await RulesAPI.get(created.id)
          await RulesAPI.patch(created.id, { status:'active' }, detail.etag)
          setToast('Rule activated')
          fetchRules({ append:false })
  } catch { setToast('Activate failed') }
      } else {
        fetchRules({ append:false })
      }
    } catch (e){
      if (e.status===409) setToast('Duplicate name/version')
      else if (e.status===400) setToast('Validation error')
      else setToast('Create failed')
    } finally { setCreateBusy(false) }
  }

  function timeAgo(iso){
    try { const d = new Date(iso).getTime(); const diff = Date.now()-d; if (isNaN(diff)) return '—'; const m = Math.floor(diff/60000); if (m<1) return 'now'; if (m<60) return m+'m'; const h=Math.floor(m/60); if (h<24) return h+'h'; const days=Math.floor(h/24); return days+'d' } catch { return '—' }
  }

  return (
    <div className='p-6 space-y-4'>
      <div className='flex items-center justify-between'>
        <div>
          <div className='text-xl font-semibold flex items-center gap-2'><ListChecks size={18}/> Rules</div>
          <div className='text-xs text-slate-500'>List all rules (cursor pagination). Based on support guide.</div>
        </div>
        <div className='flex items-center gap-2'>
          <Button variant='outline' onClick={()=>fetchRules({ append:false })} disabled={loading}><RefreshCw size={16}/> {loading? 'Loading':'Refresh'}</Button>
          <Button onClick={()=>{ setCreateOpen(true); }}><Plus size={16}/> Create Rule</Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='flex flex-col gap-3 mb-4'>
            <div className='flex flex-col md:flex-row gap-2'>
            <div className='relative w-full md:w-72'>
              <Input value={q} onChange={setQ} placeholder='Search name...' className='pl-8'/>
              <Search size={16} className='absolute left-2 top-1/2 -translate-y-1/2 text-slate-400'/>
            </div>
              <Select value={fLang} onChange={e=>setFLang(e.target.value)}>
              <option>All</option>
              {uniqueLangs.map(l=> <option key={l}>{l}</option>)}
            </Select>
              <Select value={sortField} onChange={e=>setSortField(e.target.value)}>
                {['updated_at','created_at','severity','name'].map(f=> <option key={f} value={f}>{f}</option>)}
              </Select>
              <Select value={sortOrder} onChange={e=>setSortOrder(e.target.value)}>
                {['asc','desc'].map(o=> <option key={o}>{o}</option>)}
              </Select>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              <div className='text-[11px] font-semibold text-slate-500'>Severity:</div>
              {['critical','high','medium','low'].map(s=> {
                const active = sevSet.has(s)
                return <button key={s} onClick={()=>toggleSeverity(s)} className={`text-[11px] px-2 py-1 rounded-md border ${active? 'bg-indigo-600 text-white border-indigo-600':'bg-white hover:bg-slate-50'}`}>{s}</button>
              })}
              <button onClick={()=>setSevSet(new Set())} className='text-[11px] text-indigo-600 hover:underline'>Clear</button>
            </div>
            <div className='flex items-center gap-2'>
              {['all','draft','active','archived'].map(st=> (
                <button key={st} onClick={()=>{ setStatusTab(st); }} className={`text-xs px-3 py-1.5 rounded-full border ${statusTab===st? 'bg-indigo-600 text-white border-indigo-600':'bg-white hover:bg-slate-50'}`}>{st}</button>
              ))}
            </div>
          </div>
          <div className='overflow-auto'>
            <table className='min-w-full text-sm'>
              <thead className='bg-gray-50'>
                <tr className='text-left text-slate-600'>
                  <th className='px-3 py-2'>Name</th>
                  <th className='px-3 py-2'>Lang</th>
                  <th className='px-3 py-2'>Severity</th>
                  <th className='px-3 py-2'>Action</th>
                  <th className='px-3 py-2'>Type</th>
                  <th className='px-3 py-2'>Status</th>
                  <th className='px-3 py-2'>Updated</th>
                  <th className='px-3 py-2'>Version</th>
                  <th className='px-3 py-2'>⋮</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r=>{
                  const sev = severityMeta(r.severity)
                  return (
                    <tr key={r.id} className='border-t hover:bg-gray-50'>
                      <td className='px-3 py-2 font-medium text-indigo-700'>{r.name||'—'}</td>
                      <td className='px-3 py-2'>{r.lang||'—'}</td>
                      <td className='px-3 py-2'><Badge color={sev.color}>{sev.label}</Badge></td>
                      <td className='px-3 py-2'>{r.action||'—'}</td>
                      <td className='px-3 py-2'>{r.type||'—'}</td>
                      <td className='px-3 py-2 capitalize'>{r.status||'—'}</td>
                      <td className='px-3 py-2 text-slate-500' title={r.updated_at}>{timeAgo(r.updated_at)}</td>
                      <td className='px-3 py-2'>{r.version||'1'}</td>
                      <td className='px-3 py-2'>
                        <div className='flex items-center gap-1'>
                          <button onClick={()=>openDetail(r)} className='text-indigo-600 hover:text-indigo-800 text-xs inline-flex items-center gap-1'><Eye size={14}/> View</button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!loading && filtered.length===0 && <div className='text-center text-slate-500 text-sm py-6'>No rules found.</div>}
            {loading && <div className='text-center text-slate-500 text-sm py-6'>Loading...</div>}
          </div>
          <div className='flex items-center justify-between mt-4 text-xs text-slate-500'>
            <div>{rules.length} loaded{totalCount!==null && ` / ${totalCount}`}</div>
            <div className='flex items-center gap-2'>
              {nextCursor && <Button variant='outline' disabled={loading} onClick={loadMore}>Load More</Button>}
            </div>
          </div>
        </CardContent>
      </Card>
      <Drawer open={detailOpen} onClose={()=>setDetailOpen(false)} title={detailRule? (detailRule.name || 'Rule'): 'Rule'} footer={<>
        {detailRule && !editMode && <Button variant='outline' onClick={startEdit}><Edit3 size={14}/> Edit</Button>}
        {detailRule && editMode && <Button variant='outline' onClick={cancelEdit}><X size={14}/> Cancel</Button>}
        {detailRule && editMode && <Button onClick={saveEdit} disabled={actionBusy}><Save size={14}/> Save</Button>}
        {detailRule && detailRule.status==='draft' && !editMode && <Button onClick={activateRule} disabled={actionBusy}><Play size={14}/> Activate</Button>}
        {detailRule && detailRule.status==='active' && !editMode && <Button variant='outline' onClick={archiveRule} disabled={actionBusy}><Archive size={14}/> Archive</Button>}
        {detailRule && !editMode && <Button variant='outline' onClick={cloneRule} disabled={actionBusy}><Copy size={14}/> Clone</Button>}
        {detailRule && !editMode && <Button variant='danger' onClick={deleteRule} disabled={actionBusy}><Trash2 size={14}/> Delete</Button>}
      </>}>
        {detailRule? (
          <div className='text-xs space-y-4'>
            <div className='flex flex-wrap gap-2'>
              <Badge color={severityMeta(detailRule.severity).color}>{severityMeta(detailRule.severity).label}</Badge>
              <Badge color='indigo'>{detailRule.type}</Badge>
              <Badge color='gray'>{detailRule.status}</Badge>
            </div>
            <div className='grid grid-cols-2 gap-3'>
              <div><div className='font-semibold'>ID</div><div className='break-all'>{detailRule.id}</div></div>
              <div><div className='font-semibold'>Version</div><div>{detailRule.version}</div></div>
              <div><div className='font-semibold'>Lang</div><div>{detailRule.lang}</div></div>
              <div><div className='font-semibold'>Updated</div><div>{detailRule.updated_at}</div></div>
              <div><div className='font-semibold'>ETag</div><div className='break-all text-[10px]'>{detailEtag||'—'}</div></div>
            </div>
            {editMode && (
              <div>
                <div className='font-semibold mb-1'>Name</div>
                <Input value={editForm.name} onChange={v=>setEditForm(f=>({...f,name:v}))}/>
              </div>
            )}
            <div>
              <div className='font-semibold mb-1'>Message</div>
              {editMode? <Textarea rows={4} value={editForm.message} onChange={v=>setEditForm(f=>({...f,message:v}))}/> : <div className='text-[11px]'>{detailRule.message||'—'}</div>}
            </div>
            {detailRule.regex_spec && !editMode && (
              <div>
                <div className='font-semibold mb-1'>Regex Spec</div>
                <pre className='bg-slate-900 text-slate-100 p-3 rounded-lg text-[10px] overflow-auto max-h-40'>{JSON.stringify(detailRule.regex_spec, null, 2)}</pre>
              </div>
            )}
            {detailRule.regex_spec && editMode && (
              <div className='grid grid-cols-3 gap-2'>
                <div>
                  <div className='font-semibold mb-1'>Pattern</div>
                  <Input value={editForm.regex_pattern} onChange={v=>setEditForm(f=>({...f, regex_pattern:v}))}/>
                </div>
                <div>
                  <div className='font-semibold mb-1'>Flags</div>
                  <Input value={editForm.regex_flags} onChange={v=>setEditForm(f=>({...f, regex_flags:v}))}/>
                </div>
                <div>
                  <div className='font-semibold mb-1'>Description</div>
                  <Input value={editForm.regex_description} onChange={v=>setEditForm(f=>({...f, regex_description:v}))}/>
                </div>
              </div>
            )}
            {detailRule.ast_spec && <div>
              <div className='font-semibold mb-1'>AST Spec</div>
              <pre className='bg-slate-900 text-slate-100 p-3 rounded-lg text-[10px] overflow-auto max-h-40'>{JSON.stringify(detailRule.ast_spec, null, 2)}</pre>
            </div>}
            {detailRule.triggers && !editMode && (
              <div>
                <div className='font-semibold mb-1'>Triggers</div>
                <pre className='bg-slate-100 p-2 rounded-lg text-[10px] overflow-auto max-h-40'>{JSON.stringify(detailRule.triggers, null, 2)}</pre>
              </div>
            )}
            {editMode && (
              <div>
                <div className='font-semibold mb-1'>Triggers (JSON)</div>
                <Textarea rows={4} value={editForm.triggers} onChange={v=>setEditForm(f=>({...f,triggers:v}))}/>
              </div>
            )}
            {editMode && (
              <div className='grid grid-cols-3 gap-2'>
                <div>
                  <div className='font-semibold mb-1'>Severity</div>
                  <Select value={editForm.severity} onChange={e=>setEditForm(f=>({...f, severity:e.target.value}))}>{['critical','high','medium','low'].map(s=> <option key={s}>{s}</option>)}</Select>
                </div>
                <div>
                  <div className='font-semibold mb-1'>Action</div>
                  <Select value={editForm.action} onChange={e=>setEditForm(f=>({...f, action:e.target.value}))}>{['Block','Warn','Log','Hotspot','Highlight'].map(a=> <option key={a}>{a}</option>)}</Select>
                </div>
                <div>
                  <div className='font-semibold mb-1'>Status</div>
                  <Select value={editForm.status} onChange={e=>setEditForm(f=>({...f, status:e.target.value}))}>{['draft','active','archived'].map(s=> <option key={s}>{s}</option>)}</Select>
                </div>
              </div>
            )}
          </div>
        ): <div className='text-xs text-slate-500'>No rule selected.</div>}
      </Drawer>
      <Toast msg={toast} onClose={()=>setToast('')}/>
      {/* Create Rule Drawer */}
      <Drawer open={createOpen} onClose={()=>setCreateOpen(false)} title='Create Rule' footer={<>
        <Button variant='outline' onClick={()=>setCreateOpen(false)}><X size={14}/> Cancel</Button>
        <Button onClick={handleCreate} disabled={createBusy}><Save size={14}/> {createBusy? 'Saving...':'Save Draft'}</Button>
      </>}>
        <div className='space-y-4 text-xs'>
          <div className='grid grid-cols-1 md:grid-cols-2 gap-3'>
            <div>
              <div className='font-semibold mb-1'>Name *</div>
              <Input value={createForm.name} onChange={v=>setCreateForm(f=>({...f,name:v}))} placeholder='Generic result token'/>
            </div>
            <div>
              <div className='font-semibold mb-1'>Language *</div>
              <Select value={createForm.lang} onChange={e=>setCreateForm(f=>({...f, lang:e.target.value}))}>{['javascript','typescript','python','go'].map(l=> <option key={l}>{l}</option>)}</Select>
            </div>
            <div>
              <div className='font-semibold mb-1'>Severity *</div>
              <Select value={createForm.severity} onChange={e=>setCreateForm(f=>({...f, severity:e.target.value}))}>{['low','medium','high','critical'].map(s=> <option key={s}>{s}</option>)}</Select>
            </div>
            <div>
              <div className='font-semibold mb-1'>Type *</div>
              <Select value={createForm.type} onChange={e=>setCreateForm(f=>({...f, type:e.target.value}))}>{['regex','ast'].map(t=> <option key={t}>{t}</option>)}</Select>
            </div>
            <div>
              <div className='font-semibold mb-1'>Action</div>
              <Select value={createForm.action} onChange={e=>setCreateForm(f=>({...f, action:e.target.value}))}>{['Block','Warn','Log','Hotspot','Highlight'].map(a=> <option key={a}>{a}</option>)}</Select>
            </div>
            <div>
              <div className='font-semibold mb-1'>Cost Budget (ms)</div>
              <Input type='number' value={createForm.cost_budget_ms} onChange={v=>setCreateForm(f=>({...f, cost_budget_ms:v}))} placeholder=''/>
            </div>
          </div>
          <div>
            <div className='font-semibold mb-1'>Message *</div>
            <Textarea rows={3} value={createForm.message} onChange={v=>setCreateForm(f=>({...f, message:v}))} placeholder='Blocked: token "result" detected...' />
          </div>
          {createForm.type==='regex' && (
            <Card className='border-indigo-100'>
              <CardHeader><CardTitle className='text-sm'>Regex Spec *</CardTitle></CardHeader>
              <CardContent className='space-y-3'>
                <div>
                  <div className='font-semibold mb-1'>Pattern</div>
                  <Input value={createForm.regex_pattern} onChange={v=>setCreateForm(f=>({...f, regex_pattern:v}))} placeholder='\\bresult\\b'/>
                </div>
                <div>
                  <div className='font-semibold mb-1'>Flags (comma)</div>
                  <Input value={createForm.regex_flags} onChange={v=>setCreateForm(f=>({...f, regex_flags:v}))} placeholder='MULTILINE,IGNORECASE'/>
                </div>
                <div>
                  <div className='font-semibold mb-1'>Description</div>
                  <Input value={createForm.regex_description} onChange={v=>setCreateForm(f=>({...f, regex_description:v}))} placeholder='Detect standalone word result'/>
                </div>
              </CardContent>
            </Card>
          )}
          {createForm.type==='ast' && (
            <Card className='border-indigo-100'>
              <CardHeader><CardTitle className='text-sm'>AST Spec (JSON) *</CardTitle></CardHeader>
              <CardContent>
                <Textarea rows={6} value={createForm.ast_spec} onChange={v=>setCreateForm(f=>({...f, ast_spec:v}))} placeholder='{"engine":"go/ast","query":"import[path=unsafe]"}'/>
              </CardContent>
            </Card>
          )}
          <div>
            <div className='font-semibold mb-1'>Triggers (JSON)</div>
            <Textarea rows={4} value={createForm.triggers} onChange={v=>setCreateForm(f=>({...f, triggers:v}))} placeholder='{"file_extensions":[".js"]}'/>
          </div>
          <div className='text-[11px] text-slate-500'>Required: name, lang, severity, type, message, and regex_spec/ast_spec depending on type. Action defaults to Block if omitted.</div>
        </div>
      </Drawer>
    </div>
  )
}

// Helper outside component? kept inside file scope not needed.
