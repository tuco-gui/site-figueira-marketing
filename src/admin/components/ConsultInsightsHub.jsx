import { consultApiFetch } from '@/admin/lib/consultAdminApiClient'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, ArrowRightLeft, BarChart3, CheckCircle2, GitCompareArrows, Lightbulb, Megaphone, RefreshCw, Search, Sparkles, Target, TrendingUp, Wallet } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const fmt=v=>Number(v||0).toLocaleString('pt-BR')
const money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const pct=v=>(Number(v||0)*100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%'
const date=d=>d.toISOString().slice(0,10)
function Stat({label,value,detail,Icon}){
  return <div className="consult-insight-stat"><p>{Icon&&<Icon size={15}/>} {label}</p><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>
}
function Card({title,children,subtitle,Icon,tone}){
  return <section className={'consult-insight-card '+(tone?'tone-'+tone:'')}>
    <header>{Icon&&<Icon size={19}/>}<div><h3>{title}</h3>{subtitle&&<p>{subtitle}</p>}</div></header>
    <div className="consult-insight-body">{children}</div>
  </section>
}
function Term({row,paid}) {
 const term=String(row.term||row.key||'')
 const impressions=Number(row.impressions||0), clicks=Number(row.clicks||0)
 return <div className={'consult-insight-term '+(paid?'is-paid':'is-organic')}>
  <div><strong>{term}</strong><small>{fmt(impressions)} impr · {fmt(clicks)} cliques{!paid?' · pos '+Number(row.position||0).toFixed(1)+' · CTR '+pct(impressions?clicks/impressions:0):''}</small></div>
  <span className="consult-insight-term-badge">{paid?'pago':'orgânico'}</span>
 </div>
}
export default function ConsultInsightsHub({session,onCreateArticle}){
  const [days,setDays]=useState(30)
  const [data,setData]=useState(null)
  const [engine,setEngine]=useState(null)
  const [loading,setLoading]=useState(false)
  const [running,setRunning]=useState(false)
  const [message,setMessage]=useState('')
  const [aiInsights,setAiInsights]=useState(null)
  const [autoAiKey,setAutoAiKey]=useState('')
  const [aiBusy,setAiBusy]=useState(false)
  const [aiError,setAiError]=useState('')
  const [error,setError]=useState('')
  const load=useCallback(async()=>{
    if(!session?.access_token)return
    setLoading(true);setError('')
    try {
      const end=new Date();end.setUTCDate(end.getUTCDate()-1)
      const start=new Date(end);start.setUTCDate(start.getUTCDate()-(days-1))
      const query=new URLSearchParams({source:'overview',startDate:date(start),endDate:date(end)})
      const headers={Authorization:'Bearer '+session.access_token}
      const [reportResponse,insightResponse]=await Promise.all([
        consultApiFetch('/api/figueira-admin/reports?'+query,{headers,cache:'no-store'}),
        consultApiFetch('/api/figueira-admin/autoblog',{headers,cache:'no-store'}),
      ])
      const report=await reportResponse.json()
      const suggestions=await insightResponse.json()
      if(!reportResponse.ok)throw new Error(report.error||'Não foi possível consultar os relatórios.')
      setData(report)
      if(insightResponse.ok)setEngine(suggestions)
      else setError(suggestions.error||'O motor editorial não conseguiu consultar as oportunidades.')
    }catch(e){setError(e.message)}finally{setLoading(false)}
  },[session?.access_token,days])
  useEffect(()=>{load()},[load])
  async function generateInsights(){
    if(!data||aiBusy)return
    setAiBusy(true);setAiError('')
    try{
      const r=await consultApiFetch('/api/figueira-admin/ai-insights',{
        method:'POST',
        headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({
          searchConsole:data.searchConsole,ga4:data.ga4,ads:data.ads,
          channels:data.channels,
          period:data.window,
        }),
      })
      const j=await r.json()
      if(!r.ok)throw new Error(j.error||'Não foi possível analisar os dados.')
      setAiInsights(j)
      try {sessionStorage.setItem('consult-ai-insights-v3-'+(data?.window?.startDate||'')+'-'+(data?.window?.endDate||''),JSON.stringify({at:Date.now(),value:j}))} catch {}
    }catch(e){setAiError(e.message)}
    finally{setAiBusy(false)}
  }
  useEffect(()=>{
    if(!data||!session?.access_token)return
    const key=(data.window?.startDate||'')+'-'+(data.window?.endDate||'')
    if(!key||key===autoAiKey)return
    setAutoAiKey(key)
    try{
      const saved=JSON.parse(sessionStorage.getItem('consult-ai-insights-v3-'+key)||'null')
      if(saved&&Date.now()-saved.at<6*60*60*1000){setAiInsights(saved.value);return}
    }catch{}
    generateInsights()
  },[data,session?.access_token,autoAiKey])
  async function generate(){
    setRunning(true);setMessage('');setError('')
    try {
      const r=await consultApiFetch('/api/figueira-admin/autoblog',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'})
      const result=await r.json()
      if(!r.ok)throw new Error(result.error||'Não foi possível gerar o artigo.')
      if(result.status==='created')setMessage('Artigo “'+result.post?.title+'” criado e salvo em revisão. Acesse Blog para revisar e aprovar.')
      else if(result.status==='duplicate')setMessage('O tema já possui um artigo. Nenhuma duplicação foi criada.')
      else setMessage(result.message||'Nenhuma pauta nova encontrada no período.')
      await load()
    }catch(e){setError(e.message)}finally{setRunning(false)}
  }
  const gsc=data?.searchConsole
  const ga4=data?.ga4
  const ads=data?.ads
  const organic=gsc?.status==='available'?gsc.totals:null
  const traffic=ga4?.status==='available'?ga4.total:null
  const paid=ads?.status==='available'?ads.totals:null
  const ga4Channels=data?.channels||[]
  const organicSessions=ga4Channels.filter(x=>/organic/i.test(x.key||'')).reduce((n,x)=>n+Number(x.sessions||0),0)
  const chart=useMemo(()=>[
    {name:'Impressões',Organico:organic?.impressions||0,Pago:paid?.impressions||0},
    {name:'Cliques',Organico:organic?.clicks||0,Pago:paid?.clicks||0},
    {name:'Sessões org.',Organico:organicSessions,Pago:0},
  ],[organic?.impressions,organic?.clicks,paid?.impressions,paid?.clicks,organicSessions])
  const organicQueries=gsc?.status==='available'?gsc.queries||[]:[]
  const organicWithoutPaid=organicQueries.filter(x=>Number(x.impressions||0)>50).slice(0,15)
  const pie=[{name:'Orgânico (GSC)',value:Number(organic?.clicks||0),color:'#1e40af'},{name:'Pago (Ads)',value:Number(paid?.clicks||0),color:'#dc2626'}].filter(x=>x.value>0)
  const organicShare=traffic?.sessions?organicSessions/traffic.sessions:0
  const hasPaidTerms=!!engine?.paidGaps?.length
  const unknownAds=engine?.paidCount===0
  return <section className="consult-insights-hub">
    <div className="consult-insights-heading">
      <div><h2><GitCompareArrows size={23}/> Insights Gerais — Pago × Orgânico × Investimento</h2>
        <p>Search Console (orgânico) · Analytics (tráfego geral) · Google Ads (pago) — últimos {days} dias</p></div>
      <div className="consult-insights-toolbar"><select value={days} onChange={e=>setDays(Number(e.target.value))} aria-label="Período dos insights"><option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option><option value={365}>365 dias</option></select><button type="button" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
    </div>
    {data?.historicalSources && Object.values(data.historicalSources).some(Boolean) && <div className="consult-admin-info" role="status">Exibindo o último relatório verificado armazenado no Supabase para as fontes sem coleta atual. Consulte os períodos de cada fonte; os números históricos não foram zerados.</div>}
    {error&&<div className="consult-admin-alert consult-admin-alert-error" role="alert">{error}</div>}
    {loading&&!data&&<div className="consult-admin-panel-state">Cruzando dados reais de Search Console, Analytics e Google Ads…</div>}
    {data&&<>
      {gsc?.status==='stale'&&<p className="consult-admin-info">O Search Console está exibindo histórico de {gsc.actualWindow?.startDate} a {gsc.actualWindow?.endDate}, não os dados deste período.</p>}
      <div className="consult-insight-stats">
        <Stat Icon={Search} label="Impressões orgânicas" value={organic?fmt(organic.impressions):'—'}/>
        <Stat Icon={TrendingUp} label="Cliques orgânicos" value={organic?fmt(organic.clicks):'—'}/>
        <Stat Icon={Megaphone} label="Impressões pagas" value={paid?fmt(paid.impressions):'—'}/>
        <Stat Icon={Target} label="Cliques pagos" value={paid?fmt(paid.clicks):'—'}/>
        <Stat Icon={Wallet} label="Investimento (Ads)" value={paid?money(paid.cost):'—'}/>
        <Stat Icon={CheckCircle2} label="Conversões (Ads)" value={paid?fmt(paid.conversions):'—'}/>
        <Stat Icon={BarChart3} label="Sessões (GA4)" value={traffic?fmt(traffic.sessions):'—'}/>
        <Stat Icon={Target} label="CPA (Ads)" value={paid&&paid.conversions?money(paid.cost/paid.conversions):'—'}/>
      </div>
      <div className="consult-insight-charts">
        <Card Icon={ArrowRightLeft} title="Orgânico vs Pago — comparativo">
          <ResponsiveContainer width="100%" height={300}><BarChart data={chart}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Legend/><Bar dataKey="Organico" name="Orgânico" fill="#1e40af" radius={[4,4,0,0]}/><Bar dataKey="Pago" fill="#dc2626" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>
        </Card>
        <Card title="Distribuição de cliques">
          {pie.length?<ResponsiveContainer width="100%" height={300}><PieChart><Pie data={pie} nameKey="name" dataKey="value" cx="50%" cy="50%" outerRadius={85} label>{pie.map((p,i)=><Cell key={i} fill={p.color}/>)}</Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer>:<p>Sem dados de cliques neste período.</p>}
        </Card>
      </div>
      <Card tone="investment" Icon={Wallet} title="Resumo de investimento e retorno">
        <div className="consult-insight-investment"><p>Investido no período <strong>{paid?money(paid.cost):'—'}</strong></p><p>Conversões (pago) <strong>{paid?fmt(paid.conversions):'—'}</strong></p><p>Custo por conversão <strong>{paid&&paid.conversions?money(paid.cost/paid.conversions):paid?'R$ 0,00':'—'}</strong></p><p>Participação orgânica <strong>{traffic?pct(organicShare):'—'}</strong></p></div>
      </Card>
      <div className="consult-insight-charts equal">
        <Card tone="paid" Icon={AlertTriangle} title="Termos pagos sem presença orgânica" subtitle="Você paga por estes termos, mas não aparece organicamente — crie conteúdo SEO para eles.">
          <div className="consult-insight-term-list">{engine?.paidGaps?.length?engine.paidGaps.map((row,i)=><Term key={i} row={row} paid/>):<p>Nenhum termo exclusivamente pago comprovado no período.</p>}</div>
        </Card>
        <Card tone="organic" Icon={Target} title="Termos orgânicos sem investimento pago" subtitle="Termos com volume orgânico que poderiam ser potencializados com Google Ads.">
          <div className="consult-insight-term-list">{organicWithoutPaid.length?organicWithoutPaid.map((row,i)=><Term key={i} row={row}/>):<p>Nenhum termo orgânico elegível no período.</p>}</div>
          {!engine?.paidCount&&<small className="consult-insight-note">Sem leitura de termos pagos, a ausência de investimento por termo não pode ser confirmada.</small>}
        </Card>
      </div>
      <Card tone="overlap" Icon={CheckCircle2} title="Termos presentes em ambas as frentes (pago + orgânico)" subtitle="Compare o desempenho pago vs orgânico dos mesmos termos.">
        <p>{engine?.paidCount?'Não há sobreposição identificada entre os termos retornados.':'Nenhuma sobreposição comprovada: relatório de termos pagos indisponível ou sem dados.'}</p>
      </Card>
      <Card Icon={Sparkles} title="Insights cruzados (IA) — Pago × Orgânico × Investimento" subtitle="Recomendações de SEO, campanhas, conteúdo e investimento com base em dados efetivamente retornados pelas três plataformas.">
        <div className="consult-insights-toolbar" style={{marginBottom:12}}>
          <button type="button" disabled={running||loading||!engine?.selected} onClick={generate}><Sparkles size={16}/>{running?'Gerando artigo…':'Gerar Post SEO'}</button><button type="button" disabled={aiBusy||loading} onClick={generateInsights}><Sparkles size={16}/>{aiBusy?'Analisando…':'Gerar insights com OpenAI'}</button>
        </div>
        {aiError&&<p className="consult-admin-alert consult-admin-alert-error" role="alert">{aiError}</p>}
        {message&&<p className="consult-admin-info" role="status">{message}</p>}
        {aiInsights?<div className="consult-ai-insights-columns">
          {[
            ['seo','SEO Orgânico',Search],
            ['ads','Google Ads (pago)',Megaphone],
            ['conteudo','Conteúdo / Blog',Lightbulb],
            ['investimento','Investimento / ROI',Wallet]
          ].map(([key,title,Icon])=><section key={key}><h4><Icon size={15}/>{title}</h4>{(aiInsights[key]||[]).map((item,i)=><div key={i} className="consult-ai-insight-item"><span className="consult-insight-flag">{item.prioridade}</span><strong>{item.titulo}</strong><p>{item.acao}</p></div>)}{!aiInsights[key]?.length&&<p>Sem sugestões fundamentadas nos dados disponíveis.</p>}</section>)}
        </div>:<p>{aiBusy?'Cruzando os dados reais e recuperando recomendações…':'As recomendações serão carregadas automaticamente. Nenhuma ação no Google Ads é executada sem aprovação.'}</p>}
      </Card>
    </>}
  </section>
}
