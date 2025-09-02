import React from 'react'
import { X } from 'lucide-react'

export const Card = ({children, className=''}) => <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 ${className}`}>{children}</div>
export const CardHeader = ({children}) => <div className="px-5 pt-5">{children}</div>
export const CardTitle = ({children, className=''}) => <h3 className={`text-base font-semibold ${className}`}>{children}</h3>
export const CardContent = ({children, className=''}) => <div className={`px-5 pb-5 ${className}`}>{children}</div>

export const Button = ({children, onClick, variant='default', className='', disabled}) => {
  const map={
    default:'bg-indigo-600 text-white hover:bg-indigo-700',
    outline:'border border-gray-300 hover:bg-gray-50',
    ghost:'hover:bg-gray-50',
    danger:'bg-red-600 text-white hover:bg-red-700'
  }
  return <button onClick={onClick} disabled={disabled} className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium ${map[variant]} ${className} ${disabled?'opacity-60 cursor-not-allowed':''}`}>{children}</button>
}
export const Select = (props)=> <select {...props} className={`px-3 py-2 rounded-xl border border-gray-300 bg-white text-sm ${props.className||''}`}/>
export const Input = ({value,onChange,placeholder,type='text'})=> <input type={type} value={value} onChange={e=>onChange?.(e.target.value)} placeholder={placeholder} className="px-3 py-2 rounded-xl border border-gray-300 text-sm w-full"/>
export const Textarea = ({value,onChange,rows=4,placeholder})=> <textarea value={value} onChange={e=>onChange?.(e.target.value)} rows={rows} placeholder={placeholder} className="px-3 py-2 rounded-xl border border-gray-300 text-sm w-full"/>
export const Badge = ({children, color='gray'})=>{ const c={red:'bg-red-100 text-red-700',orange:'bg-orange-100 text-orange-700',yellow:'bg-yellow-100 text-yellow-700',green:'bg-emerald-100 text-emerald-700',gray:'bg-gray-100 text-gray-700',indigo:'bg-indigo-100 text-indigo-700'}[color]||'bg-gray-100 text-gray-700'; return <span className={`px-2 py-1 rounded-md text-xs font-semibold ${c}`}>{children}</span>}

export const Toast = ({msg, onClose}) => msg? (
  <div className="fixed bottom-4 right-4 bg-slate-900 text-white rounded-xl px-4 py-3 shadow-lg flex items-center gap-3 z-50">
    <div>{msg}</div>
    <button className="opacity-70 hover:opacity-100" onClick={onClose}><X size={16}/></button>
  </div>
): null

export const Drawer = ({open, title, children, onClose, footer}) => (
  <div className={`fixed inset-0 z-40 ${open?'':'pointer-events-none'}`}>
    <div className={`absolute inset-0 bg-black/30 transition-opacity ${open?'opacity-100':'opacity-0'}`} onClick={onClose}/>
    <div className={`absolute right-0 top-0 h-full w-full sm:w-[600px] bg-white shadow-2xl transition-transform ${open?'translate-x-0':'translate-x-full'}`}>
      <div className="p-5 border-b flex items-center justify-between">
        <div className="text-lg font-semibold">{title}</div>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-700"><X/></button>
      </div>
      <div className="p-5 overflow-auto h-[calc(100%-56px-64px)]">{children}</div>
      <div className="p-4 border-t bg-white flex items-center justify-end gap-2">{footer}</div>
    </div>
  </div>
)
