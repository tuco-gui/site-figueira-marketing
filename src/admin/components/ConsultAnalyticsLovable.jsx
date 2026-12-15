import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React,{useCallback,useEffect,useMemo,useState} from 'react'
import {Activity,Users,Eye,UserPlus,MousePointerClick,Clock,RefreshCw} from 'lucide-react'
import {Bar,BarChart,CartesianGrid,Legend,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
const n=v=>Number(v||0).toLocaleString('pt-BR')
const day=d=>d.toISOString().slice(0,10)
const dur=v=>{const sec=Math.max(0,Math.round(Number(v||0)));return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')}
const dateLabel=v=>{v=String(v||'').replace(/-/g,'');return v.length===8?v.slice(4,6)+'/'+v.slice(6,8):v}
function Card({title,children}){return <section className="lovable-report-panel"><h3>{title}</h3>{children}</section>}
export default function ConsultAnalyticsLovable({session}){
 const [days,setDays]=useState(30),[data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('')
 const load=useCallback(async()=>{
   if(!session?.access_token)return
   setLoading(true);setError('')
   try{
     const end=new Date();end.setUTCDate(end.getUTCDate()-1);const start=new Date(end);start.setUTCDate(start.getUTCDate()-(days-1))
     const params=new URLSearchParams({source:'ga4',startDate:day(start),endDate:day(end)})
     const response=await consultApiFetch('/api/figueira-admin/reports?'+params,{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'})
     const json=await response.json()
     if(!response.ok)throw new Error(json.error||'Falha na consulta GA4')
     setData(json)
   }catch(e){setError(e.message)}finally{setLoading(false)}
 },[session?.access_token,days])
 useEffect(()=>{load()},[load])
 const ga=data?.ga4,valid=ga?.status==='available',total=valid?ga.total:null
 const channels=data?.channels||[],pages=data?.pages||[],sources=data?.sources||[]
 const organic=channels.filter(x=>/organic search/i.test(x.key||'')).reduce((sum,x)=>sum+Number(x.sessions||0),0)
 const daily=useMemo(()=>{
   if(!valid)return []
   const values=new Map((data?.dailyTraffic||[]).map(x=>[String(x.key).replace(/-/g,''),x]))
   if(!data?.window)return []
   const out=[],end=new Date(data.window.endDate+'T00:00:00Z')
   for(let d=new Date(data.window.startDate+'T00:00:00Z');d<=end;d.setUTCDate(d.getUTCDate()+1)){
     const key=day(d).replace(/-/g,''),row=values.get(key)
     out.push({date:dateLabel(key),sessions:Number(row?.sessions||0),users:Number(row?.users||0)})
   }
   return out
 },[valid,data])
 const chartSources=sources.slice(0,8).map(r=>({name:String(r.key||'(direct)').slice(0,22),sessions:Number(r.sessions||0)}))
 const stats=[
   ['Sessões',total?n(total.sessions):'—',Activity,'blue'],
   ['Usuários',total?n(total.users):'—',Users,'purple'],
   ['Visualizações',total?n(total.pageViews):'—',Eye,'green'],
   ['Novos usuários',total?n(total.newUsers):'—',UserPlus,'orange'],
   ['Sessões orgânicas',valid?n(organic):'—',MousePointerClick,'teal'],
   ['Tempo médio',total?dur(total.avgSessionDuration):'—',Clock,'pink'],
 ]
 return <section className="lovable-report">
   <div className="lovable-report-heading"><div><h2><Activity size={20}/> Google Analytics 4</h2><p>Figueira (559383890) · Período: {data?.window?.startDate||'—'} a {data?.window?.endDate||'—'}</p></div><div className="lovable-report-actions"><select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select><button type="button" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div></div>
   {data?.historicalSources?.ga4 && <p className="consult-admin-info" role="status">Dados históricos salvos no Supabase: {data.historicalSources.ga4.startDate} a {data.historicalSources.ga4.endDate}. A consulta atual ainda não foi sincronizada.</p>}
   {error&&<p className="consult-admin-alert consult-admin-alert-error">{error}</p>}
   {ga?.status==='unavailable'&&<p className="lovable-inline-warning">Analytics indisponível: {ga.error||'não foi possível obter métricas desta propriedade.'}</p>}
   {loading&&!data&&<p>Carregando Google Analytics…</p>}
   {data&&<><div className="lovable-kpis six">{stats.map(([label,value,Icon,tone])=><div key={label} className="lovable-kpi stacked"><div className={'lovable-kpi-icon '+tone}><Icon size={17}/></div><span>{label}</span><b>{value}</b></div>)}</div>
     <Card title="Sessões e usuários ao longo do tempo"><ResponsiveContainer width="100%" height={300}><LineChart data={daily}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date" tick={{fontSize:10}} interval="preserveStartEnd"/><YAxis tick={{fontSize:11}}/><Tooltip/><Legend/><Line type="monotone" dataKey="sessions" name="Sessões" stroke="#1e40af" strokeWidth={2} dot={false}/><Line type="monotone" dataKey="users" name="Usuários" stroke="#7c3aed" strokeWidth={2} dot={false}/></LineChart></ResponsiveContainer></Card>
     <div className="lovable-report-columns">
       <Card title="Principais páginas"><div className="lovable-table-wrap"><table><thead><tr><th>Página</th><th>Views</th><th>Sessões</th></tr></thead><tbody>{pages.slice(0,15).map((r,i)=><tr key={i}><td title={r.key}>{r.key}</td><td>{n(r.pageViews)}</td><td>{n(r.sessions)}</td></tr>)}</tbody></table></div>{!pages.length&&<p className="lovable-empty">Não há páginas disponíveis no GA4.</p>}</Card>
       <Card title="Fontes de tráfego">{chartSources.length?<ResponsiveContainer width="100%" height={300}><BarChart layout="vertical" data={chartSources}><CartesianGrid strokeDasharray="3 3" horizontal={false}/><XAxis type="number" tick={{fontSize:10}}/><YAxis type="category" dataKey="name" width={112} tick={{fontSize:10}}/><Tooltip/><Bar dataKey="sessions" name="Sessões" fill="#1e40af" radius={[0,4,4,0]}/></BarChart></ResponsiveContainer>:<p className="lovable-empty">Fontes indisponíveis neste período.</p>}</Card>
     </div>
     <Card title="Canais de aquisição"><div className="lovable-table-wrap"><table><thead><tr><th>Canal</th><th>Sessões</th></tr></thead><tbody>{channels.map((r,i)=><tr key={i}><td>{r.key}</td><td>{n(r.sessions)}</td></tr>)}</tbody></table></div>{!channels.length&&<p className="lovable-empty">Canais indisponíveis neste período.</p>}</Card>
     <small className="lovable-source-note">Fonte: Google Analytics 4, propriedade 559383890. A série usa dias individuais, não agregações mensais.</small>
   </>}
 </section>
}