// Ações do motor de blog padrão no painel: Gerar por tema, fila, fontes confiáveis e temas em alta.
// Endpoint novo (acréscimo): mesma autenticação do editor; tudo que gera sai em REVISÃO, nunca publicado.
import {figueiraBlog as cfg} from '../../server/blog-engine/figueira-config.js';
import {createRepository,requestAI} from '../../server/blog-engine/adapters.js';
import {researchMarket} from '../../server/blog-engine/research.js';
import {error,trim} from '../../server/blog-engine/core.js';
import {createSettings,generateThemeArticle,trendCandidates,motorOptions} from '../../server/blog-engine/motor.js';
const repo=createRepository(cfg);
const respond=(res,status,data)=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');return res.status(status).end(JSON.stringify(data));};
const tokenOf=req=>String(req.headers.authorization||'').match(/^Bearer (.+)$/i)?.[1]||'';
const hostOf=req=>String(req.headers.host||'').toLowerCase().split(':')[0];
const official=new Set(['www.figueiramarketing.com.br','figueiramarketing.com.br']);
// Prévia da Vercel só fora de produção (VERCEL_ENV), para validar o painel antes de promover.
const hostOk=h=>official.has(h)||(process.env.VERCEL_ENV==='preview'&&/^site-figueira-marketing-[a-z0-9-]+\.vercel\.app$/.test(h));
export default async function handler(req,res){
 if(req.method!=='POST')return respond(res,405,{error:'Método não permitido.'});
 if(!hostOk(hostOf(req))||req.headers.origin!==('https://'+hostOf(req)))return respond(res,403,{error:'Origem não autorizada.'});
 try{
  const b=req.body||{},action=b.action,token=tokenOf(req);
  if(JSON.stringify(b).length>20000)throw error(413,'Solicitação muito grande.');
  await repo.requireEditor(token);
  const settings=createSettings(cfg,{token});
  if(action==='config')return respond(res,200,{sources:await settings.loadSources(),defaultHosts:motorOptions(cfg).sourceHosts,reviewGate:{locked:true,value:true,note:'Neste site nada é publicado automaticamente: tudo que o motor gera fica em revisão.'},maxQueue:10,categories:cfg.categories.map(c=>c.name)});
  if(action==='sources-save')return respond(res,200,{sources:await settings.saveSources(b.sources)});
  if(action==='trends'){
   const [posts,radar]=await Promise.all([repo.listPrivate(token),researchMarket(cfg)]);
   return respond(res,200,{themes:trendCandidates(cfg,radar,posts).map(x=>({term:x.term,context:x.context})),sourceStatus:radar.sourceStatus,method:radar.method});
  }
  if(action==='theme'){
   const [posts,sources]=await Promise.all([repo.listPrivate(token),settings.loadSources()]);
   const out=await generateThemeArticle(cfg,{term:b.term,category:trim(b.category,100),context:trim(b.context,4000),posts,sources,ai:requestAI});
   const draft=await repo.save(token,out.article);
   const post=await repo.transition(token,draft.id,'draft','review');
   return respond(res,200,{post,seo:out.seo,words:out.words,status:'review',message:'Artigo criado em revisão (não publicado).'});
  }
  throw error(400,'Ação não reconhecida.');
 }catch(e){return respond(res,Number(e.status)||502,{error:e.status?e.message:'Falha editorial. Tente novamente.'});}
}
export const config={maxDuration:180};
