import {test} from 'node:test';
import assert from 'node:assert/strict';
import {figueiraBlog as cfg} from '../server/blog-engine/figueira-config.js';
import {slugify,cleanArticle,selectOpportunities,generationPrompt,optimizationRules} from '../server/blog-engine/core.js';
import {createRepository,createGoogleSources} from '../server/blog-engine/adapters.js';
import {renderIndex,renderArticle,renderAdmin,renderSitemap,renderError} from '../server/blog-engine/render.js';
const draft={title:'SEO para empresas: um canal de aquisição',category:'SEO e Sites',slug:'seo-para-empresas',excerpt:'Aprenda a estruturar conteúdo que responda às dúvidas de clientes.',content_markdown:'## Comece pela demanda\n\n'+'Um site precisa responder a perguntas concretas, apresentar soluções relevantes e facilitar o contato. '.repeat(4),seo_title:'SEO para empresas',seo_description:'Planeje conteúdo e mensure sua aquisição orgânica.',keywords:['SEO','marketing'],tags:['sites'],source_type:'editorial'};
const post={...cleanArticle(cfg,draft),id:'00000000-0000-4000-8000-000000000001',published_at:'2026-12-03T15:00:00Z',updated_at:'2026-12-03T15:00:00Z'};
test('scope and IDs institutional',()=>{assert.equal(cfg.scope,'INSTITUCIONAL');assert.equal(cfg.adsCustomerId,'9927463988');assert.equal(cfg.ga4PropertyId,'566333439');assert.equal(cfg.gtmId,'GTM-MSTLCC2W');assert(!JSON.stringify(cfg).includes('consult.med.br'));});
test('slug normalization',()=>{assert.equal(slugify('SEO & Automação!'),'seo-automacao');assert.match(slugify('a '.repeat(100)),/^[a-z0-9]+(-[a-z0-9]+)*$/);});
test('reject invalid content',()=>{assert.throws(()=>cleanArticle(cfg,{...draft,category:'Radiologia'}));assert.throws(()=>cleanArticle(cfg,{...draft,content_markdown:'# Título\n'+draft.content_markdown}));assert.throws(()=>cleanArticle(cfg,{...draft,title:'Radiometria',excerpt:'Diagnóstico por imagem',keywords:[]}));assert.throws(()=>cleanArticle(cfg,{...draft,content_markdown:'curto'}));});
test('measured opportunities distinct from editorial hypotheses',()=>{const g=selectOpportunities(cfg,{organic:[{query:'SEO para pequenas empresas',impressions:60,clicks:1,ctr_pct:1.67,position:12}],paid:[{term:'gestão de tráfego pago para empresas',impressions:100,clicks:7}]});assert.equal(g.selected.source,'google_ads');assert.equal(g.organicGaps.length,1);assert(g.editorial.every(p=>p.hypothesis&&p.source==='editorial'&&!('impressions'in p)));assert.equal(selectOpportunities(cfg).selected,null);assert.equal(selectOpportunities(cfg).editorial.length,21);});
test('dedup and truthful generation',()=>{assert.equal(selectOpportunities(cfg,{posts:[post],paid:[{term:'SEO para empresas',impressions:80,clicks:10}]}).paidGaps.length,0);assert(generationPrompt(cfg,{term:'SEO para empresas',source:'editorial'}).includes('não é uma palavra-chave comprovada'));});
test('optimizer limits',()=>{const s=optimizationRules({...draft,seo_title:'a'.repeat(80),seo_description:'a'.repeat(200)});assert.equal(s.seo_title.length,60);assert.equal(s.seo_description.length,160);assert(!('content_markdown'in s));});
test('SSR metadata, article, index, sitemap and error',()=>{const html=renderArticle(cfg,post,[]);for(const str of ['<h1>'+post.title+'</h1>','<h2>Comece pela demanda</h2>','https://www.figueiramarketing.com.br/blog/seo-para-empresas','BlogPosting','BreadcrumbList','GTM-MSTLCC2W','G-SHF8RND8CG','/solucoes/paginas-conversao'])assert(html.includes(str),str);assert(renderIndex(cfg,[post]).includes('/blog/seo-para-empresas'));assert(renderSitemap(cfg,[post]).includes('/blog/seo-para-empresas'));assert(renderError(cfg,404).includes('noindex, nofollow'));});
test('HTML injection escaped; admin noindex and no tags',()=>{const html=renderArticle(cfg,{...post,title:'<script>alert(1)</script>',content_markdown:'<script>alert(2)</script>\n\n[a](javascript:alert(3))'});assert(!html.includes('<script>alert('));assert(!html.includes('href="javascript:'));const admin=renderAdmin(cfg);assert(admin.includes('noindex, nofollow'));assert(!admin.includes('googletagmanager.com/gtm.js'));assert(admin.includes('data-panel="analytics"'));assert(admin.includes('data-panel="competition"'));assert(admin.includes('data-panel="automation"'));assert(!admin.includes('FIGUEIRA_PORTAL_ANON_KEY'));});
test('repository only reads published publicly and denies external user',async()=>{const calls=[];const mock=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(url.includes('/auth/v1/user')?{id:'fake-user'}:url.includes('/figueira_institutional_blog_editors?')?[]:[]),{status:200});};const r=createRepository(cfg,{env:{FIGUEIRA_PORTAL_ANON_KEY:'fixture'},fetcher:mock});await r.listPublic();assert(calls[0].url.includes('status=eq.published'));assert(!calls[0].url.includes('source_term'));assert(calls[0].url.startsWith(cfg.portalOrigin));await assert.rejects(r.requireEditor('fixture-token'),{status:403});});
test('missing sources not simulated',async()=>{const s=await createGoogleSources(cfg,{env:{},fetcher:()=>{throw Error('no network')}}).read();assert.deepEqual(s.organic,[]);assert.deepEqual(s.paid,[]);assert.deepEqual(s.ga4,[]);assert.notEqual(s.sourceStatus.google_ads,'ok');assert.notEqual(s.sourceStatus.search_console,'ok');});
test('public research uses fixed endpoints and does not fabricate demand',async()=>{
 const {parseRSS,researchMarket,combineResearch}=await import('../server/blog-engine/research.js');
 const xml='<rss><channel><item><title>Marketing digital no Brasil</title><link>https://example.com/marketing</link><pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate><ht:approx_traffic>500+</ht:approx_traffic></item><item><title>SEO</title><link>javascript:alert(1)</link></item></channel></rss>';
 assert.equal(parseRSS(xml,'trends').length,1);assert.equal(parseRSS(xml,'trends')[0].interest,'500+');
 const calls=[];const radar=await researchMarket(cfg,{competitor:'Empresa exemplo',fetcher:async url=>{calls.push(url);return new Response(xml)}});
 assert(calls.every(url=>/^https:\/\/(trends|news)\.google\.com\//.test(url)));
 const selected=combineResearch(cfg,{posts:[],data:{organic:[],paid:[]},radar}).selected;
 assert.equal(selected.source,'editorial');assert.equal(selected.hypothesis,true);assert(!('impressions'in selected));assert(selected.context.includes('não')||selected.context.includes('Não'));
});
test('Gemini provider returns validated JSON without exposing credential',async()=>{
 const {requestAI}=await import('../server/blog-engine/adapters.js');
 const d=await requestAI('fixture',{env:{GEMINI_API_KEY:'fixture'},fetcher:async(url,options)=>{assert(url.includes('generativelanguage.googleapis.com'));assert.equal(options.headers['x-goog-api-key'],'fixture');return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({title:'SEO'})}]}}]}));}});
 assert.equal(d.title,'SEO');
});
test('generated article cover escapes HTML and includes unique topic',async()=>{
 const {renderCoverSvg}=await import('../server/blog-engine/cover.js');
 const s=renderCoverSvg('SEO para empresas <script>alert(1)</script>','SEO e Sites');
 assert(s.includes('width="1200" height="630"'));assert(!s.includes('<script>'));assert(s.includes('SEO para empresas'));assert(renderIndex(cfg,[post]).includes('mode=cover&amp;slug='));
});
