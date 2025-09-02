import React, { useState, useEffect } from 'react'
import { Shield, RefreshCw, ChevronRight, TriangleAlert, ListChecks, FileCode2, Clock, User, Globe2, Bug, LayoutDashboard } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell } from 'recharts'
import { Card, CardHeader, CardTitle, CardContent, Select, Button, Badge, Drawer } from '../components/ui/primitives'
import { EventsAPI } from '../services/apiClient'

const COLORS = { Critical: '#DC2626', High: '#F97316', Medium: '#FACC15', Low: '#22C55E' }
const sevOrder = ['Critical','High','Medium','Low']

// Aggregate events data into chart buckets & stats
function buildAggregates(events){
  if (!events.length){
    return { buckets:[], total:0, sev:{Critical:0,High:0,Medium:0,Low:0}, topRules:[], recentBlocked:[] }
  }
  // Group by minute (last 60) for trend
  const now = Date.now()
  const byMinute = {}
  events.forEach(ev=>{
    const t = new Date(ev.created_at || ev.timestamp || now).getTime()
    const bucket = Math.floor((now - t)/60000) // minutes ago
    if (bucket<60){
      const key = 60-bucket
      if(!byMinute[key]) byMinute[key]={ ts: key+'m', Critical:0, High:0, Medium:0, Low:0 }
      const sev = ev.severity && sevOrder.includes(ev.severity)? ev.severity:'Low'
      byMinute[key][sev]++
    }
  })
  const buckets = Object.keys(byMinute).sort((a,b)=>a-b).map(k=>byMinute[k])
  const sevCounts = {Critical:0,High:0,Medium:0,Low:0}
  buckets.forEach(b=>{ sevCounts.Critical+=b.Critical; sevCounts.High+=b.High; sevCounts.Medium+=b.Medium; sevCounts.Low+=b.Low })
  const total = sevCounts.Critical+sevCounts.High+sevCounts.Medium+sevCounts.Low
  // Top rules by count
  const ruleMap = {}
  events.forEach(ev=>{
    const r = ev.rule_name || ev.rule_id || 'Unknown'
    if(!ruleMap[r]) ruleMap[r]={ rule:r, severity: ev.severity||'Low', events:0, lastTime:0 }
    ruleMap[r].events++
    const t = new Date(ev.created_at || ev.timestamp || now).getTime()
    if (t>ruleMap[r].lastTime) ruleMap[r].lastTime=t
  })
  const topRules = Object.values(ruleMap).sort((a,b)=>b.events-a.events).slice(0,6).map(r=>({
    rule: r.rule,
    type: '—',
    severity: r.severity,
    events: r.events,
    block_rate: 0.0,
    last_trigger: Math.round((now - r.lastTime)/60000)+'m'
  }))
  return { buckets, total, sev: sevCounts, topRules, recentBlocked:[] }
}

const Delta = ({value}) => {
  const color = value>0?'text-red-600': value<0?'text-emerald-600':'text-slate-500'
  const sign = value>0?'+':''
  return <span className={`text-xs ${color}`}>{sign}{(value*100).toFixed(0)}% vs prev</span>
}

const Spark = ({data, color='#4F46E5'}) => (
  <ResponsiveContainer width='100%' height={42}>
    <AreaChart data={data} margin={{left:0,right:0,top:6,bottom:0}}>
      <Area type='monotone' dataKey='v' stroke={color} fill={color} fillOpacity={0.15} strokeWidth={2} />
    </AreaChart>
  </ResponsiveContainer>
)

const KPI = ({title, value, delta, spark}) => (
  <Card>
    <CardHeader>
      <div className='text-sm text-slate-500'>{title}</div>
    </CardHeader>
    <CardContent>
      <div className='flex items-end justify-between gap-4'>
        <div>
          <div className='text-3xl font-semibold'>{value}</div>
          {typeof delta!=='undefined' && <div className='mt-1'><Delta value={delta}/></div>}
        </div>
        <div className='w-28'><Spark data={spark}/></div>
      </div>
    </CardContent>
  </Card>
)

export default function DashboardView(){
  const [range, setRange] = useState('Last 7d')
  const [env, setEnv] = useState('Prod')
  const [project, setProject] = useState('All Projects')
  const [allEvents, setAllEvents] = useState([])
  const data = React.useMemo(()=> buildAggregates(allEvents), [allEvents])

  const donut = React.useMemo(()=>[
    {name:'Critical', value: data.sev.Critical},
    {name:'High', value: data.sev.High},
    {name:'Medium', value: data.sev.Medium},
    {name:'Low', value: data.sev.Low},
  ],[data])

  const kpiSparks = Array.from({length:20}, (_,i)=>({v: Math.floor(30 + Math.random()*20 + (i%3?5:-5))}))

  const totalEvents = data.total
  const blocked = Math.floor(totalEvents*0.12) // placeholder until backend metric
  const avgScan = 41 // placeholder
  const critical = data.sev.Critical

  const [events, setEvents] = useState([])
  const [evError, setEvError] = useState('')
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailEvent, setDetailEvent] = useState(null)
  const [showRaw, setShowRaw] = useState(false)
  useEffect(()=>{
    let mounted=true
    const load= async ()=>{
      try {
        const res = await EventsAPI.list({ limit:500 })
        if (mounted && res && Array.isArray(res.items)) {
          setEvents(res.items)
          setAllEvents(res.items)
        } else if (mounted) {
          setEvError('Unexpected events response')
        }
      } catch { if (mounted) setEvError('Events load failed') }
    }
    load()
    return ()=>{ mounted=false }
  }, [range, env, project])

  // Normalize preview events to unified shape used elsewhere
  const recentRaw = events.slice(0,6)
  const recent = recentRaw.map(ev=>{
    const created = ev.created_at || ev.timestamp || new Date().toISOString()
    return {
      id: ev.id,
      ts: new Date(created).toLocaleTimeString(),
      rule: ev.rule_name || ev.rule_id || ev.type || 'Unknown Rule',
      file: ev.file_path || ev.file || (ev.metadata && ev.metadata.file) || 'n/a',
      line: ev.line_number || (ev.metadata && ev.metadata.line) || '-',
      user: ev.user_email || ev.user || 'system',
      project: ev.environment || (ev.metadata && ev.metadata.project) || 'app'
    }
  })

  function openDetail(id){
    const raw = recentRaw.find(r=>r.id===id) || events.find(r=>r.id===id)
    if (!raw) return
    const normalized = {
      id: raw.id,
      created_at: raw.created_at || raw.timestamp,
      updated_at: raw.updated_at,
      severity: raw.severity,
      action: raw.action_taken || raw.action,
      rule_name: raw.rule_name,
      rule_id: raw.rule_id,
      violation_message: raw.violation_message,
      message: raw.violation_message || raw.message,
      environment: raw.environment,
      phase: raw.phase,
      detection_source: raw.detection_source,
      file_path: raw.file_path,
      line_number: raw.line_number,
      user_email: raw.user_email || raw.user,
      code_snippet: raw.code_snippet,
      stable_key: raw.stable_key,
      window_mode: raw.window_mode,
      raw
    }
    setDetailEvent(normalized)
    setDetailOpen(true)
  }

  return (
    <div className='p-6 space-y-6'>
      <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-3'>
        <div className='flex items-center gap-3'>
          <div className='w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shadow-inner'><LayoutDashboard size={18}/></div>
          <div>
            <div className='text-xl font-semibold'>Security Overview</div>
            <div className='text-xs text-slate-500'>{range} • {env} • {project}</div>
          </div>
        </div>
        <div className='flex items-center gap-2'>
          <Select value={range} onChange={e=>setRange(e.target.value)}>
            {['Last 24h','Last 7d','Last 30d','Custom'].map(x=> <option key={x}>{x}</option>)}
          </Select>
          <Select value={env} onChange={e=>setEnv(e.target.value)}>
            {['Dev','Staging','Prod'].map(x=> <option key={x}>{x}</option>)}
          </Select>
          <Select value={project} onChange={e=>setProject(e.target.value)}>
            {['All Projects','web','api','infra'].map(x=> <option key={x}>{x}</option>)}
          </Select>
          <Button variant='outline'><RefreshCw size={16}/> Refresh</Button>
        </div>
      </div>

      <div className='grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4'>
        <KPI title='Total Events' value={totalEvents} delta={+0.18} spark={kpiSparks} />
        <KPI title='Critical' value={critical} delta={-0.07} spark={kpiSparks} />
        <KPI title='Blocked (enforced)' value={blocked} delta={+0.11} spark={kpiSparks} />
        <KPI title='Avg Scan (ms)' value={avgScan} delta={-0.03} spark={kpiSparks} />
      </div>

      <div className='grid grid-cols-1 xl:grid-cols-3 gap-4'>
        <Card className='xl:col-span-2'>
          <CardHeader>
            <CardTitle>Events Trend</CardTitle>
          </CardHeader>
          <CardContent className='h-72'>
            <ResponsiveContainer>
              <AreaChart data={data.buckets} margin={{left:8,right:12,top:8,bottom:8}}>
                <CartesianGrid strokeDasharray='3 3' />
                <XAxis dataKey='ts'/>
                <YAxis allowDecimals={false}/>
                <Tooltip/>
                <Legend/>
                <Area type='monotone' dataKey='Critical' stackId='1' stroke={COLORS.Critical} fill={COLORS.Critical} fillOpacity={0.18} />
                <Area type='monotone' dataKey='High' stackId='1' stroke={COLORS.High} fill={COLORS.High} fillOpacity={0.18} />
                <Area type='monotone' dataKey='Medium' stackId='1' stroke={COLORS.Medium} fill={COLORS.Medium} fillOpacity={0.18} />
                <Area type='monotone' dataKey='Low' stackId='1' fillOpacity={0.18} stroke={COLORS.Low} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Severity Distribution</CardTitle>
          </CardHeader>
          <CardContent className='h-72 relative'>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={donut} dataKey='value' nameKey='name' innerRadius={70} outerRadius={100} paddingAngle={3}> 
                  {donut.map((d,i)=> <Cell key={i} fill={COLORS[d.name]} />)}
                </Pie>
                <Tooltip/>
              </PieChart>
            </ResponsiveContainer>
            <div className='absolute inset-0 flex items-center justify-center pointer-events-none'>
              <div className='text-center'>
                <div className='text-2xl font-semibold'>{totalEvents}</div>
                <div className='text-xs text-slate-500'>Total</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className='grid grid-cols-1 xl:grid-cols-2 gap-4'>
        <Card>
          <CardHeader>
            <CardTitle>Top Rules</CardTitle>
          </CardHeader>
          <CardContent>
            <div className='overflow-auto'>
              <table className='min-w-full text-sm'>
                <thead className='bg-gray-50'>
                  <tr className='text-left text-slate-600'>
                    <th className='px-3 py-2'>Rule</th>
                    <th className='px-3 py-2'>Type</th>
                    <th className='px-3 py-2'>Severity</th>
                    <th className='px-3 py-2'>Events</th>
                    <th className='px-3 py-2'>Block Rate</th>
                    <th className='px-3 py-2'>Last Trigger</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topRules.map((r,idx)=>(
                    <tr key={idx} className='border-t hover:bg-gray-50'>
                      <td className='px-3 py-2 font-medium text-indigo-700 cursor-pointer'>{r.rule}</td>
                      <td className='px-3 py-2'><Badge color='indigo'>{r.type}</Badge></td>
                      <td className='px-3 py-2'><Badge color={r.severity==='Critical'?'red':'orange'}>{r.severity}</Badge></td>
                      <td className='px-3 py-2'>{r.events}</td>
                      <td className='px-3 py-2'>{Math.round(r.block_rate*100)}%</td>
                      <td className='px-3 py-2 text-slate-500'>{r.last_trigger}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent Blocked</CardTitle>
          </CardHeader>
          <CardContent>
            <div className='divide-y'>
              {recent.map(item=> (
                <div key={item.id} className='py-3 flex items-center justify-between'>
                  <div className='min-w-0'>
                    <div className='flex items-center gap-2 text-sm'>
                      <TriangleAlert className='text-red-600' size={16}/>
                      <span className='font-medium'>{item.rule}</span>
                      <span className='text-slate-400'>•</span>
                      <span className='text-slate-600'>{item.file}:{item.line}</span>
                    </div>
                    <div className='text-xs text-slate-500 truncate'>{item.user} • {item.project} • {item.ts}</div>
                  </div>
                  <div className='flex items-center gap-2'>
                    <button onClick={()=>openDetail(item.id)} className='text-indigo-600 hover:text-indigo-800 text-sm inline-flex items-center gap-1'>View <ChevronRight size={14}/></button>
                    <button onClick={()=>{
                      const detail = { focusId: item.id, query: item.rule }
                      window.dispatchEvent(new CustomEvent('nav-to-events', { detail }))
                    }} className='text-slate-400 hover:text-slate-600 text-xs'>Go to list</button>
                  </div>
                </div>
              ))}
              {evError && <div className='py-2 text-xs text-red-600'>{evError}</div>}
            </div>
          </CardContent>
        </Card>
      </div>

      <Drawer open={detailOpen} onClose={()=>{setDetailOpen(false); setShowRaw(false)}} title="Event Detail" footer={
        <>
          <Button variant='outline' onClick={()=>setDetailOpen(false)}>Close</Button>
          {detailEvent && <Button variant='ghost' onClick={()=>{
            window.dispatchEvent(new CustomEvent('nav-to-events', { detail: { focusId: detailEvent.id, query: detailEvent.rule_name || detailEvent.rule_id } }))
          }}>Open in Events</Button>}
        </>
      }>
        {detailEvent? (
          <div className='space-y-4'>
            <div className='flex flex-wrap gap-2'>
              <Badge color={detailEvent.severity==='Critical'?'red':detailEvent.severity==='High'?'orange':detailEvent.severity==='Medium'?'yellow':'green'}>{detailEvent.severity}</Badge>
              <Badge color='indigo'>{detailEvent.action||'Log'}</Badge>
              {detailEvent.environment && <Badge color='gray'>{detailEvent.environment}</Badge>}
              {detailEvent.phase && <Badge color='gray'>{detailEvent.phase}</Badge>}
              {detailEvent.detection_source && <Badge color='gray'>{detailEvent.detection_source}</Badge>}
            </div>
            <div>
              <div className='text-sm font-semibold mb-1'>{detailEvent.rule_name || detailEvent.rule_id}</div>
              <div className='text-xs text-slate-500 break-all'>{detailEvent.violation_message || detailEvent.message}</div>
            </div>
            <div className='grid grid-cols-2 gap-3 text-xs'>
              <div className='space-y-1'>
                <div className='font-semibold flex items-center gap-1'><Clock size={12}/> Time</div>
                <div>{detailEvent.created_at}</div>
              </div>
              {detailEvent.updated_at && <div className='space-y-1'>
                <div className='font-semibold flex items-center gap-1'><Clock size={12}/> Updated</div>
                <div>{detailEvent.updated_at}</div>
              </div>}
              <div className='space-y-1'>
                <div className='font-semibold flex items-center gap-1'><User size={12}/> User</div>
                <div>{detailEvent.user_email || 'system'}</div>
              </div>
              <div className='space-y-1'>
                <div className='font-semibold flex items-center gap-1'><FileCode2 size={12}/> Location</div>
                <div>{detailEvent.file_path ? `${detailEvent.file_path}${detailEvent.line_number? ':'+detailEvent.line_number:''}` : '—'}</div>
              </div>
              <div className='space-y-1'>
                <div className='font-semibold flex items-center gap-1'><Globe2 size={12}/> Env</div>
                <div>{detailEvent.environment || '—'}</div>
              </div>
            </div>
            {detailEvent.code_snippet && (
              <div>
                <div className='text-xs font-semibold mb-1'>Code Snippet</div>
                <pre className='text-xs bg-slate-900 text-slate-100 p-3 rounded-lg overflow-auto max-h-56 whitespace-pre-wrap'>{detailEvent.code_snippet}</pre>
              </div>
            )}
            <div className='grid grid-cols-2 gap-3 text-[11px]'>
              {detailEvent.stable_key && <div><span className='font-semibold'>Stable Key:</span> <span className='break-all'>{detailEvent.stable_key}</span></div>}
              {detailEvent.window_mode && <div><span className='font-semibold'>Window:</span> {detailEvent.window_mode}</div>}
              {detailEvent.rule_id && <div><span className='font-semibold'>Rule ID:</span> {detailEvent.rule_id}</div>}
            </div>
            <div>
              <button onClick={()=>setShowRaw(r=>!r)} className='text-[11px] inline-flex items-center gap-1 text-indigo-600 hover:underline'><Bug size={12}/> {showRaw? 'Hide Raw JSON':'Show Raw JSON'}</button>
              {showRaw && (
                <pre className='mt-2 text-[10px] bg-slate-100 p-2 rounded-lg overflow-auto max-h-60'>{JSON.stringify(detailEvent.raw, null, 2)}</pre>
              )}
            </div>
          </div>
        ): <div className='text-sm text-slate-500'>No event selected.</div>}
      </Drawer>
    </div>
  )
}
