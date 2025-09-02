import React from 'react'

const colors = {
  critical:'bg-red-600/15 text-red-700 border-red-200',
  high:'bg-orange-500/15 text-orange-600 border-orange-200',
  medium:'bg-yellow-400/20 text-yellow-700 border-yellow-300',
  low:'bg-emerald-500/15 text-emerald-600 border-emerald-200',
  info:'bg-slate-400/20 text-slate-600 border-slate-300'
}

export function SeverityBadge({severity}){
  const sev = (severity||'').toLowerCase()
  const cls = colors[sev] || colors.info
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${cls}`}>{severity||'—'}</span>
}
