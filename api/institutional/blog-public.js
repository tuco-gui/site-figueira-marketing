import {figueiraBlog as cfg} from '../../server/blog-engine/figueira-config.js';
import {createRepository} from '../../server/blog-engine/adapters.js';
import {validateCover} from '../../server/blog-engine/media.js';
import {renderCoverSvg} from '../../server/blog-engine/cover.js';
import {renderIndex,renderArticle,renderSitemap,renderError,renderAdmin} from '../../server/blog-engine/render.js';
const repo=createRepository(cfg);
const official=new Set(['www.figueiramarketing.com.br','figueiramarketing.com.br']);
export default async function handler(req,res){
 const send=(status,content,type='text/html; charset=utf-8',noindex=false)=>{
  res.setHeader('Content-Type',type);
  res.setHeader('Cache-Control',status===200&&!noindex?'public, s-maxage=60, stale-while-revalidate=120':'private, no-store');
  if(noindex)res.setHeader('X-Robots-Tag','noindex, nofollow');
  return res.status(status).end(content);
 };
 const q=req.query||{}, host=String(req.headers.host||'').split(':')[0].toLowerCase();
 const preview=/^site-figueira-marketing[a-z0-9-]*\.vercel\.app$/.test(host);
 const noindex=!official.has(host);
 if(req.method!=='GET'&&req.method!=='HEAD')return send(405,'Método não permitido','text/plain; charset=utf-8',true);
 if(q.mode==='admin')return send(200,renderAdmin(cfg),'text/html; charset=utf-8',true);
 if(noindex&&!preview)return send(404,renderError(cfg,404),'text/html; charset=utf-8',true);
 try{
  if(q.mode==='sitemap')return send(200,renderSitemap(cfg,await repo.listPublic()),'application/xml; charset=utf-8',noindex);
  if(q.slug!==undefined){
   if(typeof q.slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(q.slug)||q.slug.length>110)return send(404,renderError(cfg,404),'text/html; charset=utf-8',true);
   const p=await repo.getPublic(q.slug);
   if(!p)return send(404,renderError(cfg,404),'text/html; charset=utf-8',true);
   if(q.mode==='cover'){
    res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options','nosniff');
    if(p.cover_url&&/^https:\/\//.test(p.cover_url)){res.setHeader('Location',p.cover_url);res.setHeader('Cache-Control','public, s-maxage=300');return res.status(302).end();}
    try{const m=await repo.media(p.id);if(m){const v=validateCover(m);return send(200,Buffer.from(v.data_base64,'base64'),v.content_type);}}catch{ /* branded fallback */ }
    return send(200,renderCoverSvg(p.title,p.category),'image/svg+xml; charset=utf-8');
   }
   const related=await repo.listPublic();
   return send(200,renderArticle(cfg,p,related),'text/html; charset=utf-8',noindex);
  }
  return send(200,renderIndex(cfg,await repo.listPublic()),'text/html; charset=utf-8',noindex);
 }catch{
  if(q.mode==='sitemap')return send(503,'Repositório temporariamente indisponível','text/plain; charset=utf-8',true);
  return send(503,renderError(cfg,503),'text/html; charset=utf-8',true);
 }
}
