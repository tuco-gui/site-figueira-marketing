import {figueiraBlog as cfg} from '../../server/blog-engine/figueira-config.js';
import {createRepository,createGoogleSources,requestAI} from '../../server/blog-engine/adapters.js';
import {requestCover} from '../../server/blog-engine/media.js';
import {researchMarket,combineResearch} from '../../server/blog-engine/research.js';
import {MOTOR_ACTIONS,motorAction} from '../../server/blog-engine/motor-api.js';
import {error,cleanArticle,selectOpportunities,generationPrompt,optimizationRules,trim} from '../../server/blog-engine/core.js';
const repo=createRepository(cfg), google=createGoogleSources(cfg);
const respond=(res,status,data)=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');return res.status(status).end(JSON.stringify(data));};
async function readMetrics(token){
 const snapshot=await repo.metricsSnapshot(token).catch(()=>null);
 if(snapshot?.payload){
  const d=snapshot.payload;
  return {...d,capturedAt:snapshot.captured_at,mode:'snapshot'};
 }
 return google.read();
}
const tokenOf=req=>String(req.headers.authorization||'').match(/^Bearer (.+)$/i)?.[1]||'';
const hostOf=req=>String(req.headers.host||'').toLowerCase().split(':')[0];
const acceptedHosts=new Set(['www.figueiramarketing.com.br','figueiramarketing.com.br']);
const hostOk=h=>acceptedHosts.has(h)||(process.env.VERCEL_ENV==='preview'&&/^site-figueira-marketing-[a-z0-9-]+\.vercel\.app$/.test(h));
export default async function handler(req,res){
 if(req.method!=='POST')return respond(res,405,{error:'Método não permitido.'});
 if(!hostOk(hostOf(req))||req.headers.origin!==('https://'+hostOf(req)))return respond(res,403,{error:'Origem não autorizada.'});
 try{
  const b=req.body||{}, action=b.action, token=tokenOf(req);
  if(JSON.stringify(b).length>100000)throw error(413,'Solicitação muito grande.');
  if(action==='login')return respond(res,200,await repo.login(trim(b.email,254),String(b.password||'').slice(0,512)));
  const editor=await repo.requireEditor(token);
  if(action==='logout'){await repo.logout(token);return respond(res,200,{ok:true});}
  if(action==='list')return respond(res,200,{posts:await repo.listPrivate(token),role:editor.role,categories:cfg.categories.map(x=>x.name)});
  if(action==='save'){
   if(b.id&&!/^[0-9a-f-]{36}$/i.test(b.id))throw error(422,'Identificador inválido.');
   return respond(res,200,{post:await repo.save(token,cleanArticle(cfg,b.article||{}),b.id)});
  }
  if(['review','publish','withdraw'].includes(action)){
   if(!/^[0-9a-f-]{36}$/i.test(b.id||''))throw error(422,'Identificador inválido.');
   if(action!=='review'&&(editor.role!=='admin'||b.confirm!==true))throw error(403,'Publicação e retirada exigem confirmação de um administrador.');
   const [from,to]={review:['draft','review'],publish:['review','published'],withdraw:['published','draft']}[action];
   return respond(res,200,{post:await repo.transition(token,b.id,from,to)});
  }
  if(action==='media'||action==='generate-cover'){
   if(!/^[0-9a-f-]{36}$/i.test(b.id||''))throw error(422,'Salve o artigo antes de gerar uma imagem.');
   const post=await repo.getPrivate(token,b.id);if(!post)throw error(404,'Artigo não encontrado.');
   if(action==='media')return respond(res,200,{media:await repo.media(post.id,token)});
   if(!['draft','review'].includes(post.status))throw error(409,'Retire a publicação antes de alterar a capa.');
   const media=await requestCover(post);await repo.saveMedia(token,post.id,media);
   return respond(res,200,{media});
  }
  if(action==='reports'){
   const data=await readMetrics(token);const runs=await repo.recentRuns(token).catch(()=>[]);
   return respond(res,200,{...data,runs,identity:{site:cfg.origin,searchConsole:cfg.searchConsoleSite,ga4:cfg.ga4PropertyId,ads:cfg.adsCustomerId,gtm:cfg.gtmId},providers:{text:!!(process.env.FIGUEIRA_BLOG_OPENAI_API_KEY||process.env.FIGUEIRA_BLOG_GEMINI_API_KEY||process.env.GEMINI_API_KEY),image:!!(process.env.FIGUEIRA_BLOG_GEMINI_API_KEY||process.env.GEMINI_API_KEY),schedule:process.env.FIGUEIRA_BLOG_AUTOMATION_ENABLED==='true'}});
  }
  if(action==='radar'){
   const [posts,data,radar]=await Promise.all([repo.listPrivate(token),readMetrics(token),researchMarket(cfg,{competitor:trim(b.competitor,100)})]);
   return respond(res,200,{...radar,...combineResearch(cfg,{posts,data,radar}),period:data.period,firstPartyStatus:data.sourceStatus});
  }
  if(action==='insights'||action==='auto'){
   const [posts,data]=await Promise.all([repo.listPrivate(token),readMetrics(token)]);
   const radar=action==='auto'?await researchMarket(cfg):{};
   const gaps=action==='auto'?combineResearch(cfg,{posts,data,radar}):selectOpportunities(cfg,{posts,...data});
   if(action==='insights')return respond(res,200,{...gaps,period:data.period,sourceStatus:data.sourceStatus,organicCount:data.organic.length,paidCount:data.paid.length,ga4:data.ga4,capturedAt:data.capturedAt,mode:data.mode||"live"});
   if(!gaps.selected)return respond(res,200,{status:'no_candidate',message:'Sem nova oportunidade ou hipótese editorial distinta dos artigos existentes.',sourceStatus:data.sourceStatus});
   const selected=gaps.selected;
   const raw=await requestAI(generationPrompt(cfg,selected));
   const draft=await repo.save(token,cleanArticle(cfg,{...raw,source_term:selected.term,source_type:selected.source,source_context:selected.context||''}));
   const review=await repo.transition(token,draft.id,'draft','review');
   let coverStatus='Capa visual automática';
   try{const cover=await requestCover(review);await repo.saveMedia(token,review.id,cover);coverStatus='Imagem gerada por IA';}catch(e){coverStatus='Capa visual automática; '+(e.status?e.message:'imagem IA indisponível');}
   return respond(res,200,{post:review,status:'review',message:'Artigo criado em revisão. '+coverStatus});
  }
  if(action==='generate'){
   const insight=b.insight||{},term=trim(insight.term,160);
   if(!term||!cfg.topicPattern.test(term))throw error(422,'Pauta fora do escopo editorial.');
   // A indicação de origem paga/orgânica precisa ser verificada novamente; não confiar no navegador.
   let selected={term,category:trim(insight.category,100),source:'editorial',context:trim(insight.context,4000)};
   if(['google_ads','search_console'].includes(insight.source)){
    const [posts,data]=await Promise.all([repo.listPrivate(token),readMetrics(token)]);
    const g=selectOpportunities(cfg,{posts,...data}), verified=[...g.paidGaps,...g.organicGaps].find(x=>x.term===term&&x.source===insight.source);
    if(!verified)throw error(422,'A pauta não está disponível na fonte verificada.');
    selected={...selected,...verified};
   }
   const raw=await requestAI(generationPrompt(cfg,selected));
   return respond(res,200,{article:cleanArticle(cfg,{...raw,source_term:term,source_type:selected.source,source_context:selected.context||''})});
  }
  if(action==='optimize'){
   const rules=optimizationRules(b.article||{});
   if(b.useAI!==true||!(process.env.FIGUEIRA_BLOG_OPENAI_API_KEY||process.env.FIGUEIRA_BLOG_GEMINI_API_KEY||process.env.GEMINI_API_KEY))return respond(res,200,{suggestions:rules,provider:'rules'});
   const article=cleanArticle(cfg,b.article||{});
   const ai=await requestAI([generationPrompt(cfg,{term:article.title,category:article.category,source:article.source_type}),'Otimização SEO: preserve os fatos, não reescreva o conteúdo. Retorne somente JSON com seo_title até 60 caracteres, seo_description até 160, keywords, tags, observations.','Artigo: '+article.content_markdown].join('\n\n'));
   return respond(res,200,{suggestions:{...rules,seo_title:trim(ai.seo_title,60)||rules.seo_title,seo_description:trim(ai.seo_description,160)||rules.seo_description,keywords:Array.isArray(ai.keywords)?ai.keywords.map(x=>trim(x,90)).filter(Boolean).slice(0,15):rules.keywords,tags:Array.isArray(ai.tags)?ai.tags.map(x=>trim(x,90)).filter(Boolean).slice(0,15):rules.tags,observations:[...rules.observations,...(Array.isArray(ai.observations)?ai.observations.map(x=>trim(x,240)).slice(0,8):[])]},provider:'ia'});
  }
  if(action==='revise'){
   const article=cleanArticle(cfg,b.article||{}),instruction=trim(b.instruction,1000);
   if(!instruction)throw error(422,'Informe a revisão desejada.');
   const revised=await requestAI([generationPrompt(cfg,{term:article.title,category:article.category,source:article.source_type}),'Revisão humana: '+instruction,'Artigo original: '+article.content_markdown,'Preserve fatos verificáveis, categoria, slug e fontes; não publique.'].join('\n\n'));
   return respond(res,200,{article:cleanArticle(cfg,{...article,...revised,slug:article.slug,category:article.category,source_term:article.source_term,source_type:article.source_type,source_context:article.source_context})});
  }
  if(MOTOR_ACTIONS.has(action))return respond(res,200,await motorAction({cfg,repo,token,body:b}));
  throw error(400,'Ação não reconhecida.');
 }catch(e){return respond(res,Number(e.status)||502,{error:e.status?e.message:'Falha editorial. Tente novamente.'});}
}
export const config={maxDuration:180};
