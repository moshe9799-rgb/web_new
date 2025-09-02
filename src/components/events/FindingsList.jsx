import React from 'react'
import { SeverityBadge } from './SeverityBadge'

export function FindingsList({findings}){
  if (!findings || findings.length===0) return <div className='text-[11px] text-slate-500 py-2'>No findings</div>
  return (
    <div className='space-y-2'>
      {findings.map((f,i)=>{
        const line = f.line_number || f.line
        const col = f.column || f.col
        return (
          <div key={i} className='border rounded-md p-2 bg-white shadow-sm text-[11px] flex flex-col gap-1'>
            <div className='flex items-center justify-between'>
              <div className='font-medium'>{f.rule_name || f.rule || f.ruleId || 'Rule'}</div>
              <SeverityBadge severity={f.severity || f.level || 'info'} />
            </div>
            <div className='flex flex-wrap gap-3 text-[10px] text-slate-600'>
              {line && <div>line {line}{col? ':'+col:''}</div>}
              {f.stable_key && <div className='cursor-pointer select-all' title='Click to copy'>{f.stable_key}</div>}
              {f.action && <div>{f.action}</div>}
            </div>
            {f.message && <div className='text-slate-700'>{f.message}</div>}
            {f.extra && <details className='mt-1'><summary className='cursor-pointer text-indigo-600'>extra</summary><pre className='mt-1 bg-slate-100 p-2 rounded text-[10px] overflow-auto max-h-48'>{JSON.stringify(f.extra,null,2)}</pre></details>}
          </div>
        )
      })}
    </div>
  )
}
