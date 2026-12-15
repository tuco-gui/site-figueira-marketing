// Entrada HTTP do autoblog agendado (seg/qua/sex). Fica fora de api/ (limite de 12 funções da Vercel Hobby): o blog-cron.js existente chama por GET.
// Continua desligado até FIGUEIRA_BLOG_AUTOMATION_ENABLED=true e SEMPRE grava em revisão: nunca publica.
import {timingSafeEqual,createHash} from 'node:crypto';
import {figueiraBlog as cfg} from './figueira-config.js';
import {createStore,runAutoblog} from './autoblog.js';
const hash=s=>createHash('sha256').update(s).digest();
const same=(a,b)=>a&&b&&timingSafeEqual(hash(a),hash(b));
const send=(res,status,data)=>{res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex');return res.status(status).end(JSON.stringify(data));};
export async function autoblogEntry(req,res){
 if(req.method!=='GET'&&req.method!=='POST')return send(res,405,{error:'Método não permitido'});
 const cron=process.env.CRON_SECRET||'',own=process.env.FIGUEIRA_BLOG_CRON_SECRET||'',auth=req.headers.authorization||'';
 const viaVercel=req.method==='GET'&&cron.length>=16&&same(auth,'Bearer '+cron);
 if(!viaVercel&&!(own.length>=40&&same(auth,'Bearer '+own)))return send(res,401,{error:'Não autorizado'});
 if(process.env.FIGUEIRA_BLOG_AUTOMATION_ENABLED!=='true')return send(res,409,{error:'Agendamento editorial desativado'});
 if(own.length<40)return send(res,503,{error:'Segredo do worker editorial ausente'});
 try{return send(res,200,{...await runAutoblog(cfg,{store:createStore(cfg,{secret:own})}),automatic:viaVercel});}
 catch(e){return send(res,Number(e.status)||502,{error:e.status?e.message:'Falha no processamento editorial'});}
}
