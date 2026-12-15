import { SITE } from './site-config.js'
import { handleError, sendJson, handleConsultCors } from './_lib/auth.js'
import { requireWriter, requestOpenAI } from './generate-article.js'

function dataSlice(value,max=12){return Array.isArray(value)?value.slice(0,max):[]}
export default async function handler(req,res){
  if (handleConsultCors(req, res)) return
 if(req.method!=='POST')return sendJson(res,405,{error:'Método não permitido.'})
 try{
  await requireWriter(req)
  const input=req.body||{}
  const search=input.searchConsole||{}
  const ga4=input.ga4||{}
  const ads=input.ads||{}
  if(!['available','stale'].includes(search.status)&&ga4.status!=='available'&&ads.status!=='available')
    return sendJson(res,422,{error:'Não há dados verificados suficientes para gerar recomendações.'})
  const summary={
   period:input.period||{},
   organic:search.status==='available'?{
     totals:search.totals||{},
     queries:dataSlice(search.queries,15).map(x=>({query:x.key,impressions:x.impressions,clicks:x.clicks,ctr:x.ctr,position:x.position})),
     pages:dataSlice(search.pages,7).map(x=>({page:x.key,clicks:x.clicks,impressions:x.impressions}))
   }:null,
   ga4:ga4.status==='available'?{totals:ga4.total||{},channels:dataSlice(input.channels,8)}:null,
   ads:ads.status==='available'?{totals:ads.totals||{},campaigns:dataSlice(ads.rows,10)}:null,
  }
  const prompt=[
   'Você é analista sênior de marketing digital da ' + SITE.name + ', ' + SITE.company + '.',
   'Gere insights ACIONÁVEIS usando EXCLUSIVAMENTE os dados reais em JSON a seguir. Não invente termos pagos, custo, campanha, conversões, páginas, usuários ou ROI. Não confunda cliques de Ads com sessões do GA4, nem cliques do Search Console com conversões.',
   'Para cada categoria seo, ads, conteudo e investimento retorne 0 a 4 itens. Cada item tem titulo, acao e prioridade (Alta, Média ou Baixa).',
   'SEO: metas e consultas orgânicas verificadas, melhorias de CTR e cobertura; Conteúdo: temas editoriais baseados em consultas observadas. Ads e Investimento: somente se a fonte ads estiver disponível e com dados suficientes; caso contrário arrays vazios, sem simular.',
   'Nenhuma ação no Google Ads poderá ser aplicada automaticamente: somente recomendações para análise humana.',
   'Responda SOMENTE JSON válido com arrays seo,ads,conteudo,investimento.',
   'DADOS: '+JSON.stringify(summary).slice(0,15500),
  ].join('\n\n')
  const raw=await requestOpenAI(prompt)
  const text=String(raw||'')
  let result
  try {result=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))}
  catch{throw Object.assign(new Error('A OpenAI retornou um formato inválido.'),{status:502})}
  const output={}
  for(const key of ['seo','ads','conteudo','investimento']){
    output[key]=Array.isArray(result[key])?result[key].slice(0,4).map(x=>({
     titulo:String(x.titulo||'').slice(0,130),
     acao:String(x.acao||'').slice(0,500),
     prioridade:['Alta','Média','Baixa'].includes(x.prioridade)?x.prioridade:'Média'
    })).filter(x=>x.titulo&&x.acao):[]
  }
  if(ads.status!=='available'){
    output.ads=[]
    output.investimento=[]
  }else if((ads.rows||[]).length===0){
    // Diagnóstico de ausência de dados, não sugestões sobre campanhas fictícias.
    output.ads=[
      {titulo:'Sem campanhas com métricas no período',acao:'Confirme o período, a conta Ads selecionada e a mensuração de conversões antes de otimizar lances ou negativar palavras-chave.',prioridade:'Alta'},
      {titulo:'Não bloquear termos sem evidência paga',acao:'Não recomendar palavras-chave negativas até que o relatório real de termos de pesquisa esteja disponível.',prioridade:'Alta'},
    ]
    output.investimento=[
      {titulo:'Investimento pago não registrado',acao:'A consulta de campanhas retornou investimento zero neste período. Antes de definir orçamento, confira a atividade da conta e estabeleça metas de lead e custo por aquisição.',prioridade:'Alta'},
    ]
  }
  return sendJson(res,200,{...output,source:'openai',generatedAt:new Date().toISOString()})
 }catch(e){return handleError(res,e)}
}
