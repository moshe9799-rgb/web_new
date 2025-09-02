import React, { useState, useEffect } from 'react'
import { healthCheck } from './services/apiClient'
import { Shield, LayoutDashboard, ListChecks, Settings, TriangleAlert } from 'lucide-react'
import DashboardView from './views/DashboardView'
import RulesView from './views/RulesView'
import EventsView from './views/EventsView'
import SettingsView from './views/SettingsView'

function NavTabs({active, onChange}){
  const tabs = [
    {key:'dashboard', label:'Dashboard', icon: LayoutDashboard},
    {key:'rules', label:'Rules', icon: ListChecks},
    {key:'events', label:'Events', icon: TriangleAlert},
    {key:'settings', label:'Settings', icon: Settings}
  ]
  return (
    <nav className='flex items-center gap-1 overflow-x-auto scrollbar-none'>
      {tabs.map(t=>{
        const Icon = t.icon
        const isActive = active===t.key
        return (
          <button key={t.key} onClick={()=>onChange(t.key)} className={`relative group px-3 py-2 text-sm font-medium rounded-md transition-colors inline-flex items-center gap-1.5 ${isActive? 'text-indigo-600':'text-slate-600 hover:text-slate-800'}`}>
            <Icon size={15}/>
            <span>{t.label}</span>
            <span className={`absolute left-2 right-2 -bottom-px h-[2px] rounded-full transition-all ${isActive? 'bg-indigo-600':'bg-transparent group-hover:bg-slate-300'}`}></span>
          </button>
        )
      })}
    </nav>
  )
}

export default function App(){
  const [tab, setTab] = useState('dashboard')
  const [eventsQuery, setEventsQuery] = useState('')
  const [eventsFocusId, setEventsFocusId] = useState(null)
  const [connected, setConnected] = useState(null)

  useEffect(()=>{
    const handler = (e)=>{
      if (e.detail){
        setEventsQuery(e.detail.query || '')
        setEventsFocusId(e.detail.focusId || null)
      }
      setTab('events')
    }
    window.addEventListener('nav-to-events', handler)
    return ()=> window.removeEventListener('nav-to-events', handler)
  },[])
  useEffect(()=>{
    let cancelled=false
    async function ping(){
      const ok = await healthCheck()
      if(!cancelled) setConnected(ok)
    }
    ping()
    const id=setInterval(ping,15000)
    return ()=>{cancelled=true; clearInterval(id)}
  },[])
  return (
    <div className='min-h-screen bg-gradient-to-b from-slate-50 to-slate-100'>
      {/* Top Bar */}
      <div className='sticky top-0 z-40 backdrop-blur-md bg-white/80 border-b border-slate-200 shadow-sm'>
        <div className='mx-auto px-5 py-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between max-w-[1500px]'>
          <div className='flex items-center gap-3'>
            <div className='w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow'><Shield size={18}/></div>
            <div className='flex flex-col'>
              <span className='font-semibold tracking-tight'>AiCheck Admin</span>
              <span className='text-[10px] text-slate-500 font-medium'>Security Platform</span>
            </div>
            <div className='flex items-center gap-1 text-xs ml-2'>
              <span className={`inline-block w-2.5 h-2.5 rounded-full ${connected===null?'bg-gray-300 animate-pulse': connected? 'bg-emerald-500':'bg-red-500'}`}></span>
              <span className={`text-[11px] font-medium ${connected===null? 'text-slate-400': connected? 'text-emerald-600':'text-red-600'}`}>{connected===null? 'Connecting': connected? 'Online':'Offline'}</span>
            </div>
          </div>
          <div className='flex items-center justify-between gap-4'>
            <NavTabs active={tab} onChange={setTab} />
          </div>
        </div>
      </div>
      {/* Content */}
      <div className='pb-12 max-w-[1500px] mx-auto'>
        {tab==='dashboard' && <DashboardView/>}
        {tab==='rules' && <RulesView/>}
        {tab==='events' && <EventsView initialQuery={eventsQuery} focusId={eventsFocusId}/>}
        {tab==='settings' && <SettingsView/>}
      </div>
    </div>
  )
}
