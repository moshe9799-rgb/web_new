import React, { useState } from 'react'
import { Settings, Save } from 'lucide-react'
import { Card, CardContent, Button, Input, Toast } from '../components/ui/primitives'

export default function SettingsView(){
  const [url, setUrl] = useState(()=> localStorage.getItem('cfg.url') || 'http://localhost:8080/api/v1')
  const [token, setToken] = useState(()=> localStorage.getItem('cfg.token') || '')
  const [autoRefresh, setAutoRefresh] = useState(()=> localStorage.getItem('cfg.auto') || '30')
  const [langs, setLangs] = useState(()=> localStorage.getItem('cfg.langs') || 'javascript, typescript, go')
  const [env, setEnv] = useState(()=> localStorage.getItem('cfg.env') || 'Dev, Staging, Prod')
  const [toast, setToast] = useState('')
  const save = ()=>{ localStorage.setItem('cfg.url', url); localStorage.setItem('cfg.token', token); localStorage.setItem('cfg.auto', autoRefresh); localStorage.setItem('cfg.langs', langs); localStorage.setItem('cfg.env', env); setToast('Settings saved') }
  return (
    <div className='p-6 space-y-4'>
      <div className='text-xl font-semibold flex items-center gap-2'><Settings size={18}/> Settings</div>
      <Card><CardContent className='grid grid-cols-1 md:grid-cols-2 gap-4'>
        <div><label className='block text-xs text-slate-500'>Server Base URL</label><Input value={url} onChange={setUrl} placeholder='http://localhost:8080/api/v1'/></div>
        <div><label className='block text-xs text-slate-500'>Auth Token (optional)</label><Input value={token} onChange={setToken} placeholder='Bearer ...'/></div>
        <div><label className='block text-xs text-slate-500'>Auto-refresh (seconds)</label><Input type='number' value={autoRefresh} onChange={setAutoRefresh}/></div>
        <div><label className='block text-xs text-slate-500'>Enabled Languages (comma)</label><Input value={langs} onChange={setLangs}/></div>
        <div className='md:col-span-2'><label className='block text-xs text-slate-500'>Environments (comma)</label><Input value={env} onChange={setEnv}/></div>
        <div className='md:col-span-2 flex items-center justify-end'><Button onClick={save}><Save size={16}/> Save Settings</Button></div>
      </CardContent></Card>
      <Toast msg={toast} onClose={()=>setToast('')}/>
    </div>
  )
}
