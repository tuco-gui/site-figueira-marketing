import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React,{useCallback,useEffect,useMemo,useState} from 'react'
import {Eye,MousePointerClick,TrendingUp,Search,FileText,Lightbulb,AlertTriangle,RefreshCw} from 'lucide-react'
import {Bar,BarChart,CartesianGrid,Legend,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
const n=v=>Number(v||0).toLocaleString('pt-BR')
const d=v=>v.toISOString().slice(0,10)
const pc=v=>(Number(v||0)*100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%'
const ds=s=>{s=String(s||'').replace(/-/g,'');return s.length===8?s.slice(4,6)+'-'+s.slice(6,8):s}
function Stat({label,value,icon:Icon,tone}){return <div className="lovable-kpi"><div className={'lovable-kpi-icon '+tone}><Icon size={18}/></div><div><span>{label}</span><b>{value}</b></div></div>}
function Panel({title,children}){return <section className="lovable-report-panel"><h3>{title}</h3>{children}</section>}
export default function ConsultSearchConsoleLovable({session}){
 const [days,setDays]=useState(30),[report,setReport]=useState(null),[inspections,setInspections]=useState([]),[inspectionError,setInspectionError]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState('')
 const load=useCallback(async()=>{
   if(!session?.access_token)return
   setLoading(true);setError('')
   try{
     const end=new Date();end.setUTCDate(end.getUTCDate()-1)
     const start=new Date(end);start.setUTCDate(start.getUTCDate()-(days-1))
     const params=new URLSearchParams({source:'search',startDate:d(start),endDate:d(end)})
     const response=await consultApiFetch('/api/figueira-admin/reports?'+params,{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'})
     const body=await response.json()
     if(!response.ok)throw new Error(body.error||'Não foi possível consultar o Search Console')
     setReport(body)
     const pages=(body.searchConsole?.pages||[]).filter(x=>/^https:\/\/(?:www\.)?consult\.med\.br\//.test(x.key)).slice(0,10)
     setInspections([]);setInspectionError('')
     if(pages.length){
       try{
         const insp=await consultApiFetch('/api/figueira-admin/indexing',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({urls:pages.map(x=>x.key)})})
         const json=await insp.json()
         if(!insp.ok)throw new Error(json.error||'Inspeção do Google indisponível')
         setInspections(json.results||[])
       }catch(e){setInspectionError(e.message)}
     }
   }catch(e){setError(e.message)}finally{setLoading(false)}
 },[days,session?.access_token])
 useEffect(()=>{load()},[load])
 const sc=report?.searchConsole,valid=sc?.status==='available',totals=valid?sc.totals:null
 const pages=valid?(sc.pages||[]).filter(p=>/^https:\/\/(?:www\.)?consult\.med\.br\//.test(p.key)).slice(0,10):[]
 const terms=valid?[...(sc.queries||[])].sort((a,b)=>b.impressions-a.impressions).slice(0,10):[]
 const trend=useMemo(()=>{
   if(!valid)return []
   const dailyMap=new Map((sc.daily||[]).map(r=>[String(r.key).replace(/-/g,''),r]))
   const end=new Date(report.window.endDate+'T00:00:00Z'),rows=[]
   for(let date=new Date(report.window.startDate+'T00:00:00Z');date<=end;date.setUTCDate(date.getUTCDate()+1)){
     const key=d(date).replace(/-/g,''),r=dailyMap.get(key)
     rows.push({date:ds(key),impressions:r?Number(r.impressions||0):0,clicks:r?Number(r.clicks||0):0})
   }
   return rows
 },[valid,sc,report?.window?.startDate,report?.window?.endDate])
 const inspectByUrl=new Map(inspections.map(item=>[item.url,item]))
 const indexed=pages.filter(p=>{const r=inspectByUrl.get(p.key);return r?.status==='PASS'||/indexed|indexada/i.test(r?.coverageState||'')}).length
 const checked=pages.filter(p=>{const r=inspectByUrl.get(p.key);return r&&r.status!=='error'&&r.status!=='UNKNOWN'}).length
 const suggestions=useMemo(()=>{
   if(!valid)return []
   const out=[]
   terms.filter(t=>t.impressions>=50&&t.impressions>0&&t.clicks/t.impressions<.015).slice(0,5).forEach(t=>out.push({type:'warning',title:'Baixo CTR no termo "'+t.key+'"',text:n(t.impressions)+' impressões e '+n(t.clicks)+' cliques ('+pc(t.clicks/t.impressions)+'). Posição média '+Number(t.position||0).toFixed(1)+'.',action:'Reescreva o título (title) e a meta description para alinhá-los à intenção de busca.'}))
   pages.forEach(p=>{const r=inspectByUrl.get(p.key);if(r&&r.status!=='PASS'&&r.status!=='UNKNOWN'&&r.status!=='error')out.push({type:'danger',title:'Verificar indexação: '+p.key,text:'Estado de cobertura: '+(r.coverageState||r.status),action:'Verifique robots.txt, canonical e sitemap, depois confirme o estado no Search Console.'})})
   return out
 },[sc,valid,inspections])
 const top=terms.map(t=>({name:t.key.length>22?t.key.slice(0,22)+'…':t.key,impressions:Number(t.impressions||0),clicks:Number(t.clicks||0)}))
 return <section className="lovable-report">
   <div className="lovable-report-heading"><div><h2><Search size={20}/> Desempenho de Busca — Site Completo</h2><p>https://figueiramarketing.com.br/ · Período: {report?.window?.startDate||'—'} a {report?.window?.endDate||'—'}</p></div><div className="lovable-report-actions"><select aria-label="Período" value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select><button type="button" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div></div>
   {report?.historicalSources?.searchConsole && <p className="consult-admin-info" role="status">Dados históricos do Search Console armazenados no Supabase: {report.historicalSources.searchConsole.startDate} a {report.historicalSources.searchConsole.endDate}. A coleta atual ainda não foi sincronizada.</p>}
   {error&&<p className="consult-admin-alert consult-admin-alert-error">{error}</p>}
   {sc?.status==='stale'&&<p className="consult-admin-info">O Search Console está mostrando histórico de {sc.actualWindow?.startDate} a {sc.actualWindow?.endDate}, não o período selecionado.</p>}
   {loading&&!report&&<p>Carregando dados de busca…</p>}
   {report&&<><div className="lovable-kpis four">
      <Stat icon={Eye} label="Impressões" value={totals?n(totals.impressions):'—'} tone="blue"/>
      <Stat icon={MousePointerClick} label="Cliques" value={totals?n(totals.clicks):'—'} tone="green"/>
      <Stat icon={TrendingUp} label="CTR (médio)" value={totals?pc(totals.impressions?totals.clicks/totals.impressions:0):'—'} tone="red"/>
      <Stat icon={FileText} label="Páginas indexadas" value={checked?indexed+'/'+checked:'Não verificado'} tone="purple"/>
    </div>
    <Panel title="Tendência de impressões e cliques"><ResponsiveContainer width="100%" height={300}><LineChart data={trend}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date" tick={{fontSize:10}} interval="preserveStartEnd"/><YAxis tick={{fontSize:11}}/><Tooltip/><Legend/><Line type="monotone" dataKey="impressions" name="Impressões" stroke="#1e40af" strokeWidth={2} dot={false}/><Line type="monotone" dataKey="clicks" name="Cliques" stroke="#dc2626" strokeWidth={2} dot={false}/></LineChart></ResponsiveContainer></Panel>
    <Panel title="Top 10 termos de busca"><ResponsiveContainer width="100%" height={350}><BarChart data={top} layout="vertical" margin={{left:10,right:25,top:10,bottom:5}}><CartesianGrid strokeDasharray="3 3" horizontal={false}/><XAxis type="number" tick={{fontSize:11}}/><YAxis type="category" dataKey="name" width={155} tick={{fontSize:10}}/><Tooltip/><Bar dataKey="impressions" name="Impressões" fill="#1e40af" radius={[0,4,4,0]}/><Bar dataKey="clicks" name="Cliques" fill="#dc2626" radius={[0,4,4,0]}/></BarChart></ResponsiveContainer></Panel>
    <Panel title="Status de indexação das principais páginas">
      {inspectionError&&<p className="lovable-inline-warning">A API de inspeção não confirmou o status das páginas: {inspectionError}. Impressões de busca não comprovam indexação.</p>}
      <div className="lovable-table-wrap"><table><thead><tr><th>Página</th><th>Impressões</th><th>Cliques</th><th>Posição</th><th>Indexação</th></tr></thead><tbody>{pages.map(p=>{const state=inspectByUrl.get(p.key);const pass=state?.status==='PASS';return <tr key={p.key}><td title={p.key}><a href={p.key} target="_blank" rel="noreferrer">{p.key.replace(/^https?:\/\//,'').slice(0,68)}</a></td><td>{n(p.impressions)}</td><td>{n(p.clicks)}</td><td className="lovable-pos">{Number(p.position||0).toFixed(1)}</td><td>{state&&state.status!=='error'?<span className={pass?'lovable-index-ok':'lovable-index-warn'}>{pass?'Indexada':state.coverageState||state.status}</span>:<span className="lovable-index-unknown">Não verificado</span>}</td></tr>})}</tbody></table></div>
      {!pages.length&&<p className="lovable-empty">Nenhuma página retornada para esta propriedade e período.</p>}
    </Panel>
    <Panel title={<><Lightbulb size={17}/> Sugestões de correção</>}><div className="lovable-suggestions">{suggestions.map((s,i)=><article key={i} className={'lovable-suggestion '+s.type}><AlertTriangle size={16}/><div><strong>{s.title}</strong><p>{s.text}</p><p><b>Ação: </b>{s.action}</p></div></article>)}{!suggestions.length&&<p>Nenhuma sugestão fundamentada nos dados disponíveis.</p>}</div></Panel>
    <small className="lovable-source-note">Fonte: propriedade https://figueiramarketing.com.br/ no Google Search Console. Os valores podem mudar em relação a capturas anteriores.</small>
   </>}
 </section>
}