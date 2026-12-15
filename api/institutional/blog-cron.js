import {timingSafeEqual,createHash} from 'node:crypto';
import {figueiraBlog as cfg} from '../../server/blog-engine/figueira-config.js';
import {createGoogleSources,requestAI} from '../../server/blog-engine/adapters.js';
import {autoblogEntry} from '../../server/blog-engine/autoblog-http.js';
import {cleanArticle,selectOpportunities,generationPrompt,error} from '../../server/blog-engine/core.js';
const hash=s=>createHash('sha256').update(s).digest();
const same=(a,b)=>a&&b&&timingSafeEqual(hash(a),hash(b));
const send=(res,status,data)=>{res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex');return res.status(status).end(JSON.stringify(data));};
export default async function handler(req,res){
 if(req.method==='GET')return autoblogEntry(req,res);
 if(req.method!=='POST')return send(res,405,{error:'Método não permitido'});
 const secret=process.env.FIGUEIRA_BLOG_CRON_SECRET||'';
 if(secret.length<40||!same(req.headers.authorization||'','Bearer '+secret))return send(res,401,{error:'Não autorizado'});
 if(process.env.FIGUEIRA_BLOG_AUTOMATION_ENABLED!=='true')return send(res,409,{error:'Agendamento editorial desativado'});
 async function store(action,article){
  const key=process.env[cfg.portalKeyEnv];if(!key)throw error(503,'Portal institucional não configurado');
  const r=await fetch(cfg.portalOrigin+'/functions/v1/figueira-institutional-blog-store',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json','x-figueira-blog-secret':secret},body:JSON.stringify({action,article}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw error(r.status,'Armazenamento editorial HTTP '+r.status);return r.json();
 }
 try{
  const [saved,data]=await Promise.all([store('list'),createGoogleSources(cfg).read()]);
  const {selected}=selectOpportunities(cfg,{posts:saved.posts,...data});
  if(!selected)return send(res,200,{status:'no_candidate',sourceStatus:data.sourceStatus});
  const raw=await requestAI(generationPrompt(cfg,selected));
  const article=cleanArticle(cfg,{...raw,source_type:selected.source,source_term:selected.term});
  return send(res,200,{status:'review',...await store('save',article)});
 }catch(e){return send(res,Number(e.status)||502,{error:e.status?e.message:'Falha no processamento editorial'});}
}
export const config={maxDuration:120};
