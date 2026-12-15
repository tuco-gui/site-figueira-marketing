// Escritor agendado do motor de blog padrão (função NOVA; a figueira-institutional-blog-store segue como está).
// Sem acesso a publicação: só lista pautas e grava rascunho em REVISÃO, com origem editorial, Search Console ou Ads.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
const json = (status: number, data: unknown) => new Response(JSON.stringify(data), {status, headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const hash=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
async function equal(a:string,b:string){if(!a||!b)return false;const [x,y]=await Promise.all([hash(a),hash(b)]);let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;}
Deno.serve(async(req)=>{
 if(req.method!=='POST')return json(405,{error:'Método não permitido'});
 const secret=Deno.env.get('FIGUEIRA_BLOG_CRON_SECRET')||'';
 if(secret.length<40||!await equal(req.headers.get('x-figueira-blog-secret')||'',secret))return json(401,{error:'Não autorizado'});
 const url=Deno.env.get('SUPABASE_URL')||'';
 if(url!=='https://jinhjdvrjvmammumbacz.supabase.co')return json(503,{error:'Projeto institucional incorreto'});
 const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
 if(!service)return json(503,{error:'Armazenamento indisponível'});
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const table='figueira_institutional_blog_posts';
 try{
  const body=await req.text();if(body.length>60000)return json(413,{error:'Solicitação muito grande'});
  const p=JSON.parse(body);
  if(p.action==='list'){
   const {data,error}=await db.from(table).select('slug,title,source_term,keywords,status,content_markdown').limit(500);
   if(error)return json(502,{error:'Falha ao listar pautas'});
   // O conteúdo só sai da linha de configuração do motor (fontes confiáveis); artigos voltam sem texto.
   return json(200,{posts:(data||[]).map(r=>String(r.slug).startsWith('config-motor-')?r:{slug:r.slug,title:r.title,source_term:r.source_term,keywords:r.keywords,status:r.status})});
  }
  if(p.action!=='save')return json(400,{error:'Ação não permitida'});
  const a=p.article||{}, str=(s:unknown,max:number)=>String(s??'').trim().slice(0,max);
  const category=str(a.category,100), title=str(a.title,180), slug=str(a.slug,110), excerpt=str(a.excerpt,700), content=String(a.content_markdown??'').trim();
  if(content.length>35000)return json(422,{error:'O conteúdo deve ter até 35.000 caracteres.'});
  const source_type=str(a.source_type,40),source_term=str(a.source_term,160);
  const categories=['Growth Marketing','SEO e Sites','Mídia Paga','CRM e Vendas','Automação e IA','Dados e BI','Gestão e Propósito'];
  if(!categories.includes(category)||!title||!excerpt||content.length<100||!/^([a-z0-9]+-)*[a-z0-9]+$/.test(slug)||/^#\s+/m.test(content)||!['editorial','google_ads','search_console'].includes(source_type)||!source_term)return json(422,{error:'Rascunho inválido'});
  const strings=(v:unknown)=>Array.isArray(v)?v.slice(0,15).map(x=>str(x,90)).filter(Boolean):[];
  const row={title,slug,excerpt,content_markdown:content,category,seo_title:str(a.seo_title||title,60),seo_description:str(a.seo_description||excerpt,160),keywords:strings(a.keywords),tags:strings(a.tags),source_type,source_term,status:'review',published_at:null};
  const {data,error}=await db.from(table).insert(row).select('id,slug,status').single();
  if(error)return json(error.code==='23505'?409:502,{error:error.code==='23505'?'Pauta já cadastrada':'Falha ao salvar rascunho'});
  return json(200,{post:data});
 }catch{return json(400,{error:'Solicitação inválida'});}
});
