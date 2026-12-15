// Autoblog padrão: escolhe a pauta (lacuna medida ou tendência do setor), gera e grava SEMPRE em revisão.
import {createGoogleSources,requestAI} from './adapters.js';
import {researchMarket} from './research.js';
import {selectOpportunities,error} from './core.js';
import {generateThemeArticle,trendCandidates,pickAutoCandidate,isConfigPost,SOURCES_SLUG} from './motor.js';
import {parseSourceList} from './sources.js';
export function createStore(cfg,{secret,fetcher=fetch,env=process.env,fn='figueira-blog-autostore'}={}){
 return async(action,article)=>{
  const key=env[cfg.portalKeyEnv];if(!key)throw error(503,'Portal institucional não configurado');
  const r=await fetcher(cfg.portalOrigin+'/functions/v1/'+fn,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json','x-figueira-blog-secret':secret},body:JSON.stringify({action,article}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw error(r.status,'Armazenamento editorial HTTP '+r.status);
  return r.json();
 };
}
export async function runAutoblog(cfg,{store,ai=requestAI,google=createGoogleSources(cfg),research=researchMarket,weekday,fetcher=fetch}){
 const saved=await store('list');
 const all=saved.posts||[],posts=all.filter(p=>!isConfigPost(p));
 let sources=[];
 try{const c=all.find(p=>p.slug===SOURCES_SLUG);sources=parseSourceList(JSON.parse(String(c?.content_markdown||'').split('\n')[0]).sources||[]);}catch{ /* sem lista: só portais padrão */ }
 const [data,radar]=await Promise.all([google.read().catch(()=>({organic:[],paid:[],sourceStatus:{}})),research(cfg).catch(()=>({}))]);
 const gaps=selectOpportunities(cfg,{posts,...data});
 const pick=pickAutoCandidate(cfg,{gaps,trends:trendCandidates(cfg,radar,posts),weekday});
 if(!pick)return {status:'no_candidate',sourceStatus:data.sourceStatus};
 const out=await generateThemeArticle(cfg,{term:pick.term,category:pick.category,context:pick.context||'',posts,sources,ai,fetcher,source_type:pick.source});
 const result=await store('save',out.article);
 return {status:'review',origin:pick.origin||pick.source,term:pick.term,seo:out.seo,words:out.words,...result};
}
