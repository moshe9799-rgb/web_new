import React, { useState, useEffect } from 'react'
import { Input, Select, Button } from '../ui/primitives'
import { Search, RotateCcw } from 'lucide-react'

export function FiltersToolbar({value, onChange, packs, windowModes}){
  const [local, setLocal] = useState(value)
  // sync external resets
  useEffect(()=>{ setLocal(value) }, [value])

  // debounce propagate
  useEffect(()=>{ const t=setTimeout(()=> onChange(local), 300); return ()=> clearTimeout(t) }, [local, onChange])

  function update(k,v){ setLocal(s=>({...s, [k]:v})) }
  function toggleSeverity(sev){
    setLocal(s=>{
      const set = new Set(s.severities)
      set.has(sev)? set.delete(sev): set.add(sev)
      return { ...s, severities: Array.from(set) }
    })
  }
  function reset(){ onChange({ q:'', severities:[], pack:'All', window_mode:'All', from:'', to:'' }) }

  const sevList = ['critical','high','medium','low']

  return (
    <div className='flex flex-col gap-3'>
      <div className='flex flex-col md:flex-row gap-2'>
        <div className='relative w-full md:w-72'>
          <Input value={local.q} onChange={v=>update('q', v)} placeholder='Search ruleName / stableKey...' className='pl-8'/>
          <Search size={16} className='absolute left-2 top-1/2 -translate-y-1/2 text-slate-400'/>
        </div>
        <Select value={local.pack} onChange={e=>update('pack', e.target.value)}>
          <option value='All'>All Packs</option>
          {packs.map(p=> <option key={p}>{p}</option>)}
        </Select>
        <Select value={local.window_mode} onChange={e=>update('window_mode', e.target.value)}>
          <option value='All'>All Windows</option>
          {windowModes.map(m=> <option key={m}>{m}</option>)}
        </Select>
        <Input type='date' value={local.from} onChange={v=>update('from', v)} />
        <Input type='date' value={local.to} onChange={v=>update('to', v)} />
        <Button variant='outline' onClick={reset}><RotateCcw size={14}/> Reset</Button>
      </div>
      <div className='flex flex-wrap gap-2 items-center'>
        <div className='text-[11px] font-semibold text-slate-500'>Severity:</div>
        {sevList.map(sev=> {
          const active = local.severities.includes(sev)
          return (
            <button key={sev} onClick={()=>toggleSeverity(sev)} className={`text-[11px] px-2 py-1 rounded-md border ${active? 'bg-indigo-600 text-white border-indigo-600':'bg-white hover:bg-slate-50'}`}>{sev}</button>
          )
        })}
        {local.severities.length>0 && <button onClick={()=>update('severities', [])} className='text-[11px] text-indigo-600 hover:underline'>Clear</button>}
      </div>
    </div>
  )
}
