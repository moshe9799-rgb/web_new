import React, { useState } from 'react'

export function JsonToggle({data, label='JSON', maxPreview=800}){
  const [open, setOpen] = useState(false)
  if (!data) return null
  const json = typeof data === 'string'? data: JSON.stringify(data, null, 2)
  const short = json.length>maxPreview? json.slice(0,maxPreview)+'\n…': json
  return (
    <div className='text-[11px]'>
      <button onClick={()=>setOpen(o=>!o)} className='text-indigo-600 hover:underline'>{open? 'Hide '+label:'Show '+label}</button>
      {open && <pre className='mt-2 bg-slate-900 text-slate-100 p-2 rounded-md max-h-64 overflow-auto text-[10px]'>{json}</pre>}
      {!open && json.length>maxPreview && <pre className='mt-2 bg-slate-100 p-2 rounded-md max-h-40 overflow-auto text-[10px]'>{short}</pre>}
    </div>
  )
}
