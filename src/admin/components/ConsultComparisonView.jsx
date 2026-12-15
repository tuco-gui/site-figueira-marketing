import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React,{useCallback,useEffect,useMemo,useState} from 'react'
import { RefreshCw, AlertCircle } from 'lucide-react'

const fmt = n => Number(n||0).toLocaleString('pt-BR')
const brl = n => Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
function Metric({label,value,note}){
  return <article className="consult-admin-metric"><p>{label}</p><strong>{value}</strong>{note&&<small>{note}</small>}</article>
}
function Table({title,heads,rows}){
  return <div style={{marginTop:18}}><h3>{title}</h3><div className="consult-admin-table-wrap"><table className="consult-admin-table"><thead><tr>{heads.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((x,k)=><td key={k}>{x}</td>)}</tr>)}</tbody></table>{!rows.length&&<div className="consult-admin-panel-state">Nenhum resultado neste recorte.</div>}</div></div>
}
export default function ConsultComparisonView({session}){
  const [data,setData]=useState(null)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [days,setDays]=useState(30)
  const load=useCallback(async()=>{
    if(!session?.access_token)return
    setLoading(true);setError('')
    try{
      const end=new Date();end.setUTCDate(end.getUTCDate()-3)
      const start=new Date(end);start.setUTCDate(start.getUTCDate()-(days-1))
      const params=new URLSearchParams({source:'overview',startDate:start.toISOString().slice(0,10),endDate:end.toISOString().slice(0,10)})
      const response=await consultApiFetch('/api/figueira-admin/reports?'+params,{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'})
      const body=await response.json()
      if(!response.ok)throw new Error(body.error||'Não foi possível consultar os dados.')
      setData(body)
    }catch(e){setError(e.message)}finally{setLoading(false)}
  },[session?.access_token,days])
  useEffect(()=>{load()},[load])
  const s=data?.searchConsole
  const g=data?.ga4
  const a=data?.ads
  const organic=Array.isArray(s?.queries)?s.queries:[]
  const paid=Array.isArray(a?.rows)?a.rows:[]
  const channels=Array.isArray(data?.channels)?data.channels:[]
  const topOrganic=useMemo(()=>[...organic].sort((x,y)=>Number(y.impressions||0)-Number(x.impressions||0)).slice(0,12),[organic])
  return <section className="consult-admin-module">
    <div className="consult-admin-module-heading"><div><p className="consult-admin-kicker">Figueira · Inteligência de marketing</p><h2>Comparativo Ads + Search Console + GA4</h2><p>Consolida os dados medidos no mesmo período, sem inventar resultados nem presumir que cliques sejam sessões.</p></div>
      <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><select className="consult-admin-input" value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option><option value={365}>365 dias</option></select><button className="consult-admin-button" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
    </div>
    {error&&<div className="consult-admin-alert consult-admin-alert-error" role="alert"><AlertCircle size={16}/>{error}</div>}
    {loading&&<div className="consult-admin-panel-state">Consultando Google Analytics, Ads e Search Console…</div>}
    {data&&<><p className="consult-admin-report-meta">Período: {data.window?.startDate} a {data.window?.endDate}. Consulta: {new Date(data.generatedAt).toLocaleString('pt-BR')}.</p>
      {s?.status==='stale'&&<div className="consult-admin-info">Search Console está exibindo dados históricos de {s.actualWindow?.startDate} a {s.actualWindow?.endDate}; não compare diretamente com os outros números deste período.</div>}
      {s?.status==='unavailable'&&<div className="consult-admin-alert consult-admin-alert-error">Search Console indisponível: {s.totalsError||'falha na integração'}</div>}
      {a?.status==='unavailable'&&<div className="consult-admin-alert consult-admin-alert-error">Google Ads indisponível: {a.message||'falha na integração'}</div>}
      {g?.status==='unavailable'&&<div className="consult-admin-alert consult-admin-alert-error">GA4 indisponível: {g.error||'falha na integração'}</div>}
      <div className="consult-admin-metrics">
        <Metric label="Cliques orgânicos" value={s?.status==='available'?fmt(s.totals?.clicks):'—'} note="Search Console"/>
        <Metric label="Impressões orgânicas" value={s?.status==='available'?fmt(s.totals?.impressions):'—'} note="Search Console"/>
        <Metric label="Sessões totais" value={g?.status==='available'?fmt(g.total?.sessions):'—'} note="GA4"/>
        <Metric label="Investimento Google Ads" value={a?.status==='available'?brl(a.totals?.cost):'—'} note="Conta 961-411-0878"/>
        <Metric label="Cliques pagos" value={a?.status==='available'?fmt(a.totals?.clicks):'—'} note="Google Ads"/>
        <Metric label="Conversões Ads" value={a?.status==='available'?fmt(a.totals?.conversions):'—'} note="Conversões atribuídas"/>
      </div>
      <Table title="Consultas orgânicas com maior visibilidade" heads={['Termo de busca','Impressões','Cliques','CTR','Posição']} rows={topOrganic.map(q=>[q.key,fmt(q.impressions),fmt(q.clicks),(Number(q.ctr||0)*100).toFixed(2)+'%',Number(q.position||0).toFixed(1)])}/>
      <Table title="Campanhas pagas" heads={['Campanha','Status','Cliques','Investimento','Conversões']} rows={paid.map(c=>[c.key,c.status,fmt(c.clicks),brl(c.cost),fmt(c.conversions)])}/>
      <Table title="Canais de aquisição (GA4)" heads={['Canal','Sessões','Usuários','Engajamento']} rows={channels.slice(0,15).map(c=>[c.key,fmt(c.sessions),fmt(c.users),fmt(c.engagedSessions)])}/>
      <p className="consult-admin-info" style={{marginTop:18}}>Lacunas entre termos pagos e orgânicos exigem o relatório de termos de pesquisa da API Google Ads. Os dados de campanhas isoladamente não permitem identificar tais lacunas; não são apresentados como se fossem termos de busca.</p>
    </>}
  </section>
}