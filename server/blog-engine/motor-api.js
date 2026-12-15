// Ações do motor de blog padrão no painel. Fica fora de api/ de propósito: a Vercel Hobby aceita no máximo 12 funções
// e o site já usa as 12, então estas ações entram pelo endpoint do editor que já existe (prefixo "motor-").
import {researchMarket} from './research.js';
import {error,trim} from './core.js';
import {createSettings,generateThemeArticle,trendCandidates,motorOptions} from './motor.js';
import {requestAI} from './adapters.js';
export const MOTOR_ACTIONS=new Set(['motor-config','motor-sources-save','motor-trends','motor-theme']);
export async function motorAction({cfg,repo,token,body:b,ai=requestAI,research=researchMarket}){
 if(JSON.stringify(b).length>20000)throw error(413,'Solicitação muito grande.');
 const settings=createSettings(cfg,{token});
 switch(b.action){
  case 'motor-config':return {sources:await settings.loadSources(),defaultHosts:motorOptions(cfg).sourceHosts,reviewGate:{locked:true,value:true,note:'Neste site nada é publicado automaticamente: tudo que o motor gera fica em revisão.'},maxQueue:10,categories:cfg.categories.map(c=>c.name)};
  case 'motor-sources-save':return {sources:await settings.saveSources(b.sources)};
  case 'motor-trends':{
   const [posts,radar]=await Promise.all([repo.listPrivate(token),research(cfg)]);
   return {themes:trendCandidates(cfg,radar,posts).map(x=>({term:x.term,context:x.context})),sourceStatus:radar.sourceStatus,method:radar.method};
  }
  case 'motor-theme':{
   const [posts,sources]=await Promise.all([repo.listPrivate(token),settings.loadSources()]);
   const out=await generateThemeArticle(cfg,{term:b.term,category:trim(b.category,100),context:trim(b.context,4000),posts,sources,ai});
   const draft=await repo.save(token,out.article);
   const post=await repo.transition(token,draft.id,'draft','review');
   return {post,seo:out.seo,words:out.words,status:'review',message:'Artigo criado em revisão (não publicado).'};
  }
  default:throw error(400,'Ação não reconhecida.');
 }
}
