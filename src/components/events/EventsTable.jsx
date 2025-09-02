import React, { useState } from 'react'
import { SeverityBadge } from './SeverityBadge'
import { FindingsList } from './FindingsList'
import { JsonToggle } from './JsonToggle'
import { Eye, Trash2, Copy, ChevronDown, ChevronRight } from 'lucide-react'
import { Button, Badge } from '../ui/primitives'

export function EventsTable({events, onDelete, onCopy, onExpand, expandedIds, sort, onSort, loading, loadMore, hasMore}){
  const [localSort, setLocalSort] = useState(sort)
  function toggleSort(field){
    const dir = localSort.field===field && localSort.dir==='asc'? 'desc':'asc'
    setLocalSort({ field, dir })
    onSort && onSort({ field, dir })
  }
  return (
    <div className='border rounded-lg overflow-hidden bg-white shadow-sm'>
      <table className='min-w-full text-sm'>
        <thead className='bg-slate-50 text-slate-600'>
          <tr>
            <th className='px-2 w-6'></th>
            <SortTh label='created_at' current={localSort} onClick={toggleSort}/>
            <th className='px-3 py-2 text-left'>severity</th>
            <th className='px-3 py-2 text-left'>findings</th>
            <th className='px-3 py-2 text-left'>pack</th>
            <th className='px-3 py-2 text-left'>file_hash</th>
            <th className='px-3 py-2 text-left'>idempotency_key</th>
            <th className='px-3 py-2 text-left'>actions</th>
          </tr>
        </thead>
        <tbody>
          {events.map(ev=>{
            const expanded = expandedIds.has(ev.id)
            const sev = deriveSeverity(ev)
            return (
              <React.Fragment key={ev.id}>
                <tr className={`border-t hover:bg-slate-50 ${ev.deleted? 'opacity-50 line-through':''}`}>
                  <td className='px-2 py-2 align-top'>
                    <button onClick={()=>onExpand(ev.id)} className='text-slate-500 hover:text-slate-700'>{expanded? <ChevronDown size={16}/> : <ChevronRight size={16}/>}</button>
                  </td>
                  <td className='px-3 py-2 align-top text-slate-500 whitespace-nowrap' title={ev.created_at}>{timeAgo(ev.created_at)}</td>
                  <td className='px-3 py-2 align-top'><SeverityBadge severity={sev}/></td>
                  <td className='px-3 py-2 align-top'><span className='inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-medium'>{ev.findings_count ?? (ev.findings?.length||0)}</span></td>
                  <td className='px-3 py-2 align-top text-[11px]'>{ev.pack||'—'}</td>
                  <td className='px-3 py-2 align-top text-[10px] font-mono truncate max-w-[140px]' title={ev.doc_file_hash}>{ev.doc_file_hash? ev.doc_file_hash.slice(0,20)+'…':'—'}</td>
                  <td className='px-3 py-2 align-top text-[10px] font-mono truncate max-w-[140px]' title={ev.idempotency_key}>{ev.idempotency_key? ev.idempotency_key.slice(0,16)+'…':'—'}</td>
                  <td className='px-3 py-2 align-top'>
                    <div className='flex items-center gap-2'>
                      <button onClick={()=>onCopy && ev.idempotency_key && onCopy(ev.idempotency_key)} className='text-slate-500 hover:text-slate-700'><Copy size={14}/></button>
                      <button onClick={()=>onDelete && onDelete(ev)} className='text-red-500 hover:text-red-600'><Trash2 size={15}/></button>
                      <button onClick={()=>onExpand(ev.id)} className='text-indigo-600 hover:text-indigo-700'><Eye size={15}/></button>
                    </div>
                  </td>
                </tr>
                {expanded && (
                  <tr className='bg-slate-50/40 border-t'>
                    <td></td>
                    <td colSpan={7} className='p-4 space-y-4'>
                      <div className='grid md:grid-cols-3 gap-4 text-[11px]'>
                        <InfoBox label='Session' value={ev.session_id} />
                        <InfoBox label='Window' value={ev.window_mode} />
                        <InfoBox label='Scan (ms)' value={ev.scan_time_ms} />
                        <InfoBox label='Doc Version' value={ev.doc_version} />
                        <InfoBox label='Findings' value={ev.findings_count ?? (ev.findings?.length||0)} />
                        <InfoBox label='Sent' value={ev.sent_at} />
                      </div>
                      <FindingsList findings={ev.findings||[]} />
                      <JsonToggle data={ev.raw} label='Event JSON'/>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            )
          })}
          {events.length===0 && (
            <tr><td colSpan={8} className='text-center text-slate-500 py-10 text-sm'>No events</td></tr>
          )}
        </tbody>
      </table>
      {hasMore && <div className='border-t bg-white'><button disabled={loading} onClick={loadMore} className='w-full py-2 text-[12px] hover:bg-slate-100 text-indigo-600'>{loading? 'Loading...':'Load More'}</button></div>}
    </div>
  )
}

function SortTh({label, current, onClick}){
  const active = current.field===label
  const dir = current.dir
  return (
    <th className='px-3 py-2 text-left'>
      <button onClick={()=>onClick(label)} className={`inline-flex items-center gap-1 ${active? 'text-indigo-600 font-semibold':'hover:text-slate-800'}`}>{label}{active && (dir==='asc'? ' ▲':' ▼')}</button>
    </th>
  )
}

function InfoBox({label, value}){
  if (value===undefined || value===null || value==='') return null
  return (
    <div className='rounded-md border bg-white p-2 shadow-sm'>
      <div className='text-[10px] uppercase tracking-wide text-slate-500 font-semibold'>{label}</div>
      <div className='text-[11px] break-all mt-0.5'>{value}</div>
    </div>
  )
}

function deriveSeverity(ev){
  // derive from findings if severity not supplied
  if (ev.severity && ev.severity!=='Info') return ev.severity
  if (ev.findings && ev.findings.length){
    const order = ['critical','high','medium','low']
    const found = order.find(s=> ev.findings.some(f=> (f.severity||'').toLowerCase()===s))
    if (found) return found
  }
  return 'low'
}

function timeAgo(iso){
  try { const d=new Date(iso).getTime(); const diff=Date.now()-d; if(diff<60000) return 'now'; const m=Math.floor(diff/60000); if(m<60) return m+'m'; const h=Math.floor(m/60); if(h<24) return h+'h'; return Math.floor(h/24)+'d'; } catch { return '—' }
}
