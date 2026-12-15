// Motor de blog padrão (porte do motor da Consult): Gerar por tema, fila, fontes confiáveis, tendências e autoblog.
// Tudo é acréscimo: usa core.js/adapters.js/research.js como estão e nunca publica (só rascunho em revisão).
import {error,cleanArticle,generationPrompt,normalize,trim} from './core.js';
import {findSimilarTitle,countWords,expandIfShort,ensureSeo,SEO_RULES,EDITORIAL_RULES} from './quality.js';
import {parseSourceList,fetchSourceNotes,sourcesPrompt,enforceSources} from './sources.js';
export const SOURCES_SLUG='config-motor-fontes-confiaveis';
export const isConfigPost=p=>String(p?.slug||'').startsWith('config-motor-');
const defaults=cfg=>({sourceHosts:['gov.br','sebrae.com.br'],coreTerms:['lead','leads','seo','crm','roas','cac','ltv','funil','automacao','whatsapp','landing','trafego','branding','copywriting','analytics','inbound','outbound'],minTermLength:10,trendDays:60,noise:/\b(vagas?|emprego|concurso|sorteio|promo[cç][aã]o|cupom|oferta)\b/i,...(cfg.motor||{})});
export const motorOptions=defaults;

// ---- Fontes confiáveis: linha de rascunho não pública na própria tabela do blog (sem tabela nova, sem migração) ----
export function createSettings(cfg,{token,fetcher=fetch,env=process.env}={}){
 const key=env[cfg.portalKeyEnv],base=cfg.portalOrigin+'/rest/v1/'+cfg.table;
 const call=async(url,opt={})=>{
  if(!key)throw error(503,'Portal editorial institucional não configurado.');
  const r=await fetcher(url,{method:opt.method||'GET',headers:{apikey:key,Authorization:'Bearer '+(token||key),'Content-Type':'application/json',...(opt.prefer?{Prefer:opt.prefer}:{})},...(opt.body!==undefined?{body:JSON.stringify(opt.body)}:{}),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw error(r.status===403||r.status===401?403:502,'Falha ao acessar a configuração do motor.');
  const t=await r.text();return t?JSON.parse(t):null;
 };
 const row=async()=>(await call(base+'?slug=eq.'+SOURCES_SLUG+'&select=id,content_markdown&limit=1'))?.[0]||null;
 return {
  async loadSources(){
   try{const r=await row();const json=String(r?.content_markdown||'').split('\n')[0];return parseSourceList(JSON.parse(json).sources||[]);}catch{return [];}
  },
  async saveSources(list){
   const sources=parseSourceList(list),body=JSON.stringify({sources});
   const data={slug:SOURCES_SLUG,title:'Configuração do motor: fontes confiáveis (não é artigo)',excerpt:'Linha interna de configuração. Não é artigo e nunca é publicada.',category:'Configuração',seo_title:'Configuração do motor',seo_description:'Linha interna de configuração do motor de blog.',content_markdown:body+'\n'+'Linha interna de configuração do motor de blog. Não é artigo. '.repeat(3),status:'draft',published_at:null,source_type:'editorial',source_term:'',updated_at:new Date().toISOString()};
   const existing=await row();
   if(existing)await call(base+'?id=eq.'+existing.id+'&status=eq.draft',{method:'PATCH',body:data,prefer:'return=minimal'});
   else await call(base,{method:'POST',body:data,prefer:'return=minimal'});
   return sources;
  }
 };
}

// ---- Tema → artigo (rascunho em revisão). Recebe IA e fontes por injeção, para teste sem rede ----
const guessCategory=(cfg,term)=>{const t=new Set(normalize(term).split(' '));let best=cfg.categories[0].name,score=0;for(const c of cfg.categories){const s=normalize(c.name+' '+c.topics.join(' ')).split(' ').filter(w=>w.length>3&&t.has(w)).length;if(s>score){score=s;best=c.name;}}return best;};
export function themePrompt(cfg,{term,category,context='',existingTitles=[],sources=[],notes=[]}){
 const o=defaults(cfg);
 return [generationPrompt(cfg,{term,category,source:'editorial',context}),SEO_RULES,EDITORIAL_RULES,
  'Meta de tamanho: 750 a 950 palavras. Tema já coberto no blog (não repita): '+(existingTitles.slice(0,60).join(' | ')||'nenhum')+'.',
  sourcesPrompt(sources,notes,o.sourceHosts)].filter(Boolean).join('\n\n');
}
// Provedor de IA sobrecarregado (502/503) é transitório: uma segunda tentativa, só para falha de provedor.
const withRetry=(ai,wait=2500)=>async prompt=>{try{return await ai(prompt);}catch(e){if(![502,503].includes(e.status))throw e;await new Promise(r=>setTimeout(r,wait));return ai(prompt);}};
export async function generateThemeArticle(cfg,{term,category='',context='',posts=[],sources=[],ai:rawAi,fetcher=fetch,source_type='editorial',retryWait=2500}){
 const ai=withRetry(rawAi,retryWait);
 const o=defaults(cfg),t=trim(term,160).replace(/[\x00-\x1f]/g,' ').trim();
 if(t.length<o.minTermLength)throw error(422,'Informe um tema com pelo menos '+o.minTermLength+' caracteres.');
 if(!cfg.topicPattern.test(t))throw error(422,'Tema fora do escopo editorial do site.');
 const existing=posts.filter(p=>!isConfigPost(p)),titles=existing.flatMap(p=>[p.title,p.source_term]).filter(Boolean);
 const dupe=findSimilarTitle(t,titles,o.coreTerms);
 if(dupe)throw error(409,'Tema já coberto: '+dupe);
 const cat=cfg.categories.some(c=>c.name===category)?category:'';
 const prompt=themePrompt(cfg,{term:t,category:cat||guessCategory(cfg,t),context,existingTitles:titles,sources,notes:sources.length?await fetchSourceNotes(sources,{fetcher}):[]});
 const raw=await ai(prompt);
 let article=cleanArticle(cfg,{...raw,category:cat||(cfg.categories.some(c=>c.name===raw.category)?raw.category:guessCategory(cfg,t)),source_term:t,source_type,source_context:context});
 article=await expandIfShort(article,prompt,ai);
 article={...article,content_markdown:enforceSources(article.content_markdown,sources,o.sourceHosts)};
 const seo=await ensureSeo(article,ai);
 const dupe2=findSimilarTitle(seo.article.title,titles,o.coreTerms);
 if(dupe2)throw error(409,'Artigo descartado por repetir tema existente: '+dupe2);
 return {article:cleanArticle(cfg,seo.article),seo:{score:seo.score,missing:seo.missing},words:countWords(seo.article.content_markdown)};
}

// ---- Tendências do setor (Google Trends BR + Google Notícias) como pauta do autoblog ----
const cleanTitle=s=>String(s||'').replace(/\s+[-–|]\s+[^-–|]{2,40}$/,'').trim();
export function trendCandidates(cfg,radar={},posts=[],now=Date.now()){
 const o=defaults(cfg),titles=posts.filter(p=>!isConfigPost(p)).flatMap(p=>[p.title,p.source_term]).filter(Boolean),seen=new Set();
 return [...(radar.trends||[]),...(radar.news||[])].map(x=>({term:cleanTitle(x.title),url:x.url,outlet:x.source,date:x.date,kind:x.kind}))
  .filter(x=>{
   const age=(now-Date.parse(x.date))/864e5;
   if(x.term.length<o.minTermLength||x.term.length>160||!cfg.topicPattern.test(x.term)||o.noise.test(x.term))return false;
   if(Number.isFinite(age)&&age>o.trendDays)return false;
   const k=normalize(x.term);if(seen.has(k))return false;seen.add(k);
   return !findSimilarTitle(x.term,titles,o.coreTerms);
  }).slice(0,20).map(x=>({term:x.term,source:'editorial',origin:'tendencia',hypothesis:true,context:'Sinal público ('+x.outlet+(x.date?', '+x.date:'')+'): '+x.term+'. Referência: '+x.url+'. Não é volume de busca da Figueira. Use como assunto, escreva um artigo próprio e evergreen; não copie a notícia.'}));
}
// Alterna lacunas medidas (Search Console/Ads) com tendências: quarta prefere tendência, segunda e sexta preferem lacuna.
// Sem lacuna usa tendência; sem tendência usa lacuna; sem nenhuma usa a hipótese editorial. Nunca inventa métrica.
export function pickAutoCandidate(cfg,{gaps={},trends=[],weekday=new Date().getUTCDay()}={}){
 const gap=gaps.selected&&gaps.selected.source!=='editorial'?gaps.selected:null,trend=trends[0]||null,hypothesis=(gaps.editorial||[])[0]||null;
 const order=weekday===3?[trend,gap,hypothesis]:[gap,trend,hypothesis];
 return order.find(Boolean)||null;
}
