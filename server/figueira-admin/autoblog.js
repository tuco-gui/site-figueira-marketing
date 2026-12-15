import { SITE, supabaseUrl } from './site-config.js'
import { requireWriter, requestOpenAI, EDITORIAL_RULES, SEO_RULES, findSimilarTitle, expandIfShort } from './generate-article.js'
import { ensureSeo } from './_lib/seo.js'
import { handleError, sendJson, handleConsultCors } from './_lib/auth.js'
import { runAdsQuery } from './_lib/googleAds.js'
import { collectSectorTrends } from './_lib/trends.js'
import { parseSourceList, SOURCES_SLUG, fetchSourceNotes, sourcesPrompt, enforceSources } from './_lib/sources.js'

const VALID=SITE.topics
const STOP=SITE.stopTerms
const clean=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const trimDate=d=>d.toISOString().slice(0,10)
const edge=()=>(supabaseUrl().replace(/\/$/,'')+'/functions/v1/figueira-site-autostore')
function secret() {
 const value=process.env.FIGUEIRA_BLOG_CRON_SECRET
 if(!value||value.length<40)throw Object.assign(new Error('Agendamento automático sem segredo configurado.'),{status:503})
 return value
}
async function store(action,payload={}) {
 const response=await fetch(edge(),{
   method:'POST',
   headers:{'Content-Type':'application/json','x-figueira-cron-secret':secret()},
   body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(16000),
 })
 const body=await response.json().catch(()=>({}))
 if(!response.ok)throw Object.assign(new Error(body.error||'Falha ao acessar o banco da Figueira.'),{status:response.status})
 return body
}
async function organicTerms(startDate,endDate){
 const base=process.env.FIGUEIRA_INTEGRATIONS_API_URL?.replace(/\/$/,'')
 const key=process.env.FIGUEIRA_INTEGRATIONS_API_KEY
 if(!base||!key)throw Object.assign(new Error('Gateway Figueira não configurado.'),{status:503})
 const params=new URLSearchParams({site_url:SITE.siteUrl,start_date:startDate,end_date:endDate,dimensions:'query',limit:'250'})
 const response=await fetch(base+'/v1/search-console/queries?'+params,{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(25000)})
 if(!response.ok)throw Object.assign(new Error('Search Console indisponível ('+response.status+').'),{status:502})
 const json=await response.json()
 if(!Array.isArray(json.data?.rows))throw Object.assign(new Error('Search Console não retornou consultas verificáveis.'),{status:502})
 return json.data.rows
}
async function paidTerms(){
 try {
  const query="SELECT search_term_view.search_term, metrics.impressions, metrics.clicks, metrics.conversions, metrics.cost_micros FROM search_term_view WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0 ORDER BY metrics.clicks DESC LIMIT 100"
  const rows=await runAdsQuery(query)
  return rows.map(r=>({term:r.searchTermView?.searchTerm||'',impressions:Number(r.metrics?.impressions||0),clicks:Number(r.metrics?.clicks||0),costMicros:Number(r.metrics?.costMicros||0),conversions:Number(r.metrics?.conversions||0),source:'google_ads'}))
 }catch{return []}
}
const EDGE_ALLOWED=SITE.topics
const CLINICAL_ENG=SITE.priorityTerms
// Modo das tendências: 'off' (só lacunas, comportamento original), 'fallback' (tendência só sem lacuna) ou 'alternar' (padrão).
const trendMode=()=>{const v=String(process.env.AUTOBLOG_TENDENCIAS||'alternar').toLowerCase();return ['off','fallback','alternar'].includes(v)?v:'alternar'}
const headline=t=>String(t||'').replace(/\s+[-–|]\s+[^-–|]{2,60}$/,'').trim()
async function sectorTrends(){
 try{
  const data=await collectSectorTrends()
  const now=Date.now()
  // O RSS traz ruído (vagas, cursos, anúncio de produto, notícia antiga): só entra manchete recente e de conteúdo.
  const NOISE=SITE.noiseTerms;const NOISE_OLD=/vagas?\b|sele..o|concurso|processo seletivo|curso de|como [ée] o curso|inaugura|guia de carreiras|qconcursos|mindray|samsung|siemens|simulad[ao]|premiad[ao]|reconhecid[ao]|habilitad[ao]|faculdade|c.mpus/i
  return [...(data.news||[]),...(data.trends||[])].filter(item=>!NOISE.test(item.title+' '+item.source)&&(now-new Date(item.date||0).getTime())/864e5<=60).map(item=>{
   const age=(now-new Date(item.date||0).getTime())/864e5
   return {term:headline(item.title),source:'tendencias',origin:item.kind==='trends'?'Google Trends (Brasil)':'Google Notícias',outlet:item.source||'',query:item.query||'',url:item.url,
    score:(CLINICAL_ENG.test(item.title)||CLINICAL_ENG.test(item.query)?2:0)+(age<=14?1:0)+(item.kind==='trends'?1:0)}
  })
 }catch{return []}
}
export function chooseCandidate(posts,existingInsights,organic,paid,trending=[],mode='off'){
 const used=(posts||[]).map(p=>[p.title,p.slug,p.metadata?.source_term,...(p.metadata?.keywords||[]),...(p.metadata?.tags||[])].map(clean)).flat().filter(Boolean)
 const exists=(term)=>{const c=clean(term);return used.some(t=>t===c||t.includes(c)&&c.length>9||c.includes(t)&&t.length>12)}
 const relevant=(term)=>term.length>9&&term.length<160&&VALID.test(term)&&!STOP.test(clean(term))&&!exists(term)
 const org=new Map((organic||[]).map(x=>[clean(x.query),x]))
 const paidGaps=paid.filter(x=>relevant(x.term)&&!org.has(clean(x.term))&&x.impressions>=5)
   .sort((a,b)=>b.clicks-a.clicks||b.impressions-a.impressions)
 const organicGaps=organic.map(x=>({term:String(x.query||''),source:'search_console',impressions:Number(x.impressions||0),clicks:Number(x.clicks||0),ctr:Number(x.ctr_pct||0)/100,position:Number(x.position||0)}))
   .filter(x=>relevant(x.term)&&x.impressions>=12&&x.ctr<0.08)
   .sort((a,b)=>b.impressions-a.impressions)
 const recorded=(existingInsights||[]).filter(x=>x.title&&relevant(x.title)&&!x.generated_post_id)
   .map(x=>({term:x.title,source:'seo_insights',summary:x.summary||'',metrics:x.evidence||{},priority:x.priority}))
 const gapSelected=paidGaps[0]||organicGaps[0]||recorded[0]||null
 const titles=(posts||[]).map(p=>p.title).filter(Boolean)
 // Manchete é longa: o exists() das buscas curtas barraria quase tudo; aqui vale título igual ou assunto já tratado (mesma regra do 409).
 const trendGaps=(trending||[]).filter(x=>x.term.length>9&&x.term.length<160&&!STOP.test(clean(x.term))&&!used.includes(clean(x.term))&&!findSimilarTitle(x.term,titles)).sort((a,b)=>b.score-a.score)
   .filter((x,i,arr)=>arr.findIndex(y=>clean(y.term)===clean(x.term))===i)
 // Última pauta automática: se não veio de tendência, a vez agora é da tendência (alterna com as lacunas).
 const lastAuto=(posts||[]).filter(p=>p.metadata?.generated_from==='automatic_insight'&&p.metadata?.generated_at)
   .sort((a,b)=>String(b.metadata.generated_at).localeCompare(String(a.metadata.generated_at)))[0]
 const trendTurn=!gapSelected||(mode==='alternar'&&lastAuto?.metadata?.source_kind!=='tendencias')
 const selected=mode!=='off'&&trendGaps.length&&trendTurn?trendGaps[0]:gapSelected
 return {selected,paidGaps:paidGaps.slice(0,8),organicGaps:organicGaps.slice(0,8),recorded:recorded.slice(0,8),trendGaps:trendGaps.slice(0,8)}
}
async function insights({refresh=false}={}){
 const saved=await store('list')
 const search=saved.snapshots?.search_console
 const current=search?.metrics
 // O painel e o motor editorial trabalham com os mesmos dados reais salvos no banco.
 // Se a sincronização falhar, não apagamos insights por erro do Gateway.
 let organic=Array.isArray(current?.queries)
   ? current.queries.map(row=>({
      query:row.key,impressions:Number(row.impressions||0),clicks:Number(row.clicks||0),
      ctr_pct:Number(row.ctr||0)*100,position:Number(row.position||0)
     }))
   : []
 let period=search?.period?{start:search.period.startDate,end:search.period.endDate}:null
 if(!organic.length&&refresh){
   const end=new Date();end.setUTCDate(end.getUTCDate()-3)
   const start=new Date(end);start.setUTCDate(start.getUTCDate()-29)
   try{organic=await organicTerms(trimDate(start),trimDate(end));period={start:trimDate(start),end:trimDate(end)}}catch{}
 }
 const paid=refresh?await paidTerms():[]
 const mode=trendMode()
 const trending=refresh&&mode!=='off'?await sectorTrends():[]
 const gate=(saved.posts||[]).find(p=>p.slug==='__config-aguardar-revisao')
 const trusted=parseSourceList((saved.posts||[]).find(p=>p.slug===SOURCES_SLUG)?.metadata?.sources||[])
 const requireReview=gate?.metadata?.require_review!==false
 const choice=chooseCandidate((saved.posts||[]).filter(p=>!String(p.slug||'').startsWith('__config-')),saved.insights,organic,paid,trending,mode)
 return {...choice,requireReview,trusted,existingTitles:(saved.posts||[]).filter(p=>!String(p.slug||'').startsWith('__config-')).map(p=>p.title).filter(Boolean),existingCount:(saved.posts||[]).filter(p=>!String(p.slug||'').startsWith('__config-')).length,organicCount:organic.length,paidCount:paid.length,
   period:period||{start:'',end:''},dataGeneratedAt:search?.generatedAt||null,
   dataSource:organic.length?'supabase_snapshot':'unavailable'}
}
function buildPrompt(gap,period,existingTitles=[],sourcesBlock=''){
 return [
  'Você é redator SEO e especialista em comunicação de negócios da ' + SITE.name + ', Brasil. Contexto da marca: ' + SITE.editorialBrief + '',
  ...(gap.source==='tendencias'?[
   'A pauta vem de uma TENDÊNCIA REAL do setor ('+gap.origin+(gap.outlet?', veículo '+gap.outlet:'')+'). Manchete: '+gap.term+'.',
   'Use a manchete só como termômetro de interesse: escreva um artigo técnico ORIGINAL e atemporal sobre o assunto de fundo, para empresários e gestores. Não reproduza texto do veículo, não afirme fatos, datas, números ou decisões que só a manchete sugere e não cite o veículo como fonte.',
  ]:[
   'A pauta foi selecionada por dados REAIS, não simulados, de '+gap.source+'. Termo: '+gap.term+'.',
   'Métricas observadas: '+JSON.stringify({impressions:gap.impressions,clicks:gap.clicks,ctr:gap.ctr,position:gap.position,conversions:gap.conversions})+'. Período '+period.start+' a '+period.end+'.',
  ]),
  'Escreva um artigo ORIGINAL, útil e correto em português do Brasil para empresários, gestores e lideranças comerciais.',
  'Aborde apenas ' + SITE.nicheLabel + ' pertinentes ao termo.',
  'Não invente fontes, legislação, valores, certificados, serviços, estatísticas, benchmarks ou resultados de clientes. Se houver incerteza, indique a necessidade de conferência na fonte oficial.',
  'Inclua 750-950 palavras (nunca menos de 650) em Markdown, H2 e H3 (sem H1), parágrafos curtos, uma introdução SEO, SEO title <=60, meta description <=155, og_title, og_description, CTA discreto para entrar em contato com a Figueira.',
  'Retorne APENAS JSON válido com title,slug,excerpt,seo_intro,content_markdown,seo_title,seo_description,keywords (5-8 strings),tags (3-6 strings),og_title,og_description,category.',
  'Esse conteúdo ficará EM REVISÃO, não será publicado automaticamente.',
  EDITORIAL_RULES,
  sourcesBlock,
  SEO_RULES,
  existingTitles.length?'TEMAS JÁ EXISTENTES NO BLOG (não repita nem reescreva o mesmo assunto; não repita temas já tratados; só use se o ângulo for claramente novo): '+existingTitles.slice(0,200).join(' | '):'',
 ].filter(Boolean).join('\n\n')
}
function parseArticle(raw){
 const text=String(raw||'')
 let data
 try {data=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))}
 catch{throw Object.assign(new Error('Resposta da IA não é JSON válido.'),{status:502})}
 if(!data?.title||!data?.excerpt||!data?.content_markdown||String(data.content_markdown).trim().length<120)throw Object.assign(new Error('Artigo incompleto; nada foi salvo.'),{status:502})
 return data
}
async function generate(){
 const candidates=await insights({refresh:true})
 const gap=candidates.selected
 if(!gap)return {status:'no_candidate',message:'Nenhuma pauta nova no nicho, ou todas já estão cobertas.',summary:{organic:candidates.organicCount,paid:candidates.paidCount}}
 const existingTitles=(candidates.existingTitles||[])
 const similar=findSimilarTitle(gap.term,existingTitles)
 if(similar)return {status:'no_candidate',message:'Pauta ignorada por repetir tema existente: '+similar,summary:{organic:candidates.organicCount,paid:candidates.paidCount}}
 const trusted=candidates.trusted||[]
 const prompt=buildPrompt(gap,candidates.period,existingTitles,sourcesPrompt(trusted,trusted.length?await fetchSourceNotes(trusted):[]))
 const article=await expandIfShort(parseArticle(await requestOpenAI(prompt)),prompt,parseArticle)
 const {article:seoArticle}=await ensureSeo({...article,content_markdown:enforceSources(article.content_markdown,trusted)},requestOpenAI)
 seoArticle.content_markdown=enforceSources(seoArticle.content_markdown,trusted)
 const generated=findSimilarTitle(article.title,existingTitles)
 // A função de armazenamento só aceita termo+título dentro destes assuntos; antes de gastar o save, confere igual.
 if(gap.source==='tendencias'&&!EDGE_ALLOWED.test(gap.term+' '+article.title))return {status:'skipped',message:'Tendência descartada: título gerado saiu do nicho aceito pelo armazenamento.',term:gap.term}
 if(generated)return {status:'duplicate',message:'Artigo descartado por repetir tema existente: '+generated}
 const saved=await store('save',{forceReview:candidates.requireReview,article:candidates.requireReview?{...seoArticle,status:'review',is_public:false}:seoArticle,insight:{term:gap.term,source:gap.source,metrics:gap.source==='tendencias'?{origin:gap.origin,outlet:gap.outlet,query:gap.query,period:candidates.period}:{impressions:gap.impressions,clicks:gap.clicks,ctr:gap.ctr,position:gap.position,conversions:gap.conversions,period:candidates.period}}})
 return {...saved,source:gap.source,term:gap.term,period:candidates.period}
}
export default async function handler(req,res){
  if (handleConsultCors(req, res)) return
 const bearers=['CRON_SECRET','FIGUEIRA_BLOG_CRON_SECRET'].map(k=>process.env[k]).filter(Boolean).map(v=>'Bearer '+v)
 const isCron=req.method==='GET'&&bearers.includes(req.headers.authorization||'')
 if(isCron&&process.env.FIGUEIRA_BLOG_AUTOMATION_ENABLED!=='true')return sendJson(res,409,{error:'Agendamento editorial desativado.'})
 try{
  if(req.method==='GET'&&!isCron){
    await requireWriter(req)
    const result=await insights()
    return sendJson(res,200,{status:'ready',...result})
  }
  if(req.method==='POST')await requireWriter(req)
  else if(!isCron)return sendJson(res,401,{error:'Não autorizado.'})
  const result=await generate()
  return sendJson(res,200,{...result,automatic:!!isCron})
 }catch(err){return handleError(res,err)}
}
export const config={maxDuration:120}
