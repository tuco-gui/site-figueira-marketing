import {test} from 'node:test';
import assert from 'node:assert/strict';
import {figueiraBlog as cfg} from '../server/blog-engine/figueira-config.js';
import {findSimilarTitle,seoScore,ensureSeo,expandIfShort} from '../server/blog-engine/quality.js';
import {parseSourceList,enforceSources,fetchSourceNotes} from '../server/blog-engine/sources.js';
import {generateThemeArticle,trendCandidates,pickAutoCandidate,createSettings,SOURCES_SLUG} from '../server/blog-engine/motor.js';
import {runAutoblog,createStore} from '../server/blog-engine/autoblog.js';

const para=n=>Array.from({length:n},(_,i)=>'palavra'+i).join(' ');
const body='Como medir o custo por lead qualificado em marketing é a primeira decisão. '+para(40)+'\n\n'
 +['## Custo por lead qualificado','## Marketing e vendas','## Dados','## Funil','## Conclusão'].map(h=>h+'\n\n'+para(140)).join('\n\n')
 +'\n\n## Fontes e referências\n\n- [Governo](https://www.gov.br/pt-br)\n- [Outro](https://exemplo-ruim.com/x)';
const good={title:'Custo por lead qualificado em marketing: como medir',slug:'custo-por-lead-qualificado',excerpt:'Entenda como medir o custo por lead qualificado sem confundir clique com venda.',content_markdown:body,category:'Mídia Paga',seo_title:'Custo por lead qualificado: como medir',seo_description:'Aprenda a medir o custo por lead qualificado em marketing e vendas sem confundir clique com venda, com método prático.',keywords:['custo por lead qualificado','cpl','funil','vendas','marketing'],tags:['mídia paga','vendas','dados']};

test('anti-repetição pega o mesmo tema reescrito e deixa passar tema novo',()=>{
 assert.ok(findSimilarTitle('Como calcular custo por lead qualificado',['Custo por lead qualificado: como calcular']));
 assert.equal(findSimilarTitle('Agentes de IA para atendimento',['Custo por lead qualificado: como calcular']),null);
});

test('nota SEO: artigo bom passa de 80 e ruim aponta o que falta',()=>{
 assert.ok(seoScore(good).score>=90);
 const bad=seoScore({title:'x',content_markdown:'curto',keywords:[],tags:[]});
 assert.ok(bad.score<30&&bad.missing.length>5);
});

test('ensureSeo completa limites e chama a IA só se a nota ficar baixa',async()=>{
 let calls=0;
 const r=await ensureSeo({...good,seo_title:'t'.repeat(90),seo_description:'d '.repeat(120)},async()=>{calls++;return {};});
 assert.ok(r.article.seo_title.length<=60&&r.article.seo_description.length<=155);
 assert.equal(calls,0);
 const weak=await ensureSeo({...good,keywords:[],tags:[],seo_description:'curta'},async()=>{calls++;return {seo_title:'Custo por lead: guia',seo_description:'Guia prático para medir o custo por lead qualificado em marketing e vendas com dados confiáveis do funil.',keywords:['custo por lead','a','b','c','d'],tags:['x','y','z']};});
 assert.equal(calls,1);
 assert.ok(weak.score>=80);
});

test('expandIfShort só troca se melhorar',async()=>{
 const short={...good,content_markdown:para(100)};
 assert.equal((await expandIfShort(short,'p',async()=>({content_markdown:para(900)}))).content_markdown.split(' ').length,900);
 assert.equal((await expandIfShort(short,'p',async()=>({content_markdown:para(50)}))).content_markdown,short.content_markdown);
 assert.equal((await expandIfShort(short,'p',async()=>{throw Error('x');})).content_markdown,short.content_markdown);
});

test('fontes: só https público, sem localhost/IP/duplicata, máximo 30',()=>{
 const l=parseSourceList('https://www.sebrae.com.br/x/y\nhttp://inseguro.com\nlocalhost\n10.0.0.1\nsebrae.com.br/x/y\nthinkwithgoogle.com');
 assert.deepEqual(l.map(s=>s.host),['sebrae.com.br','thinkwithgoogle.com']);
 assert.equal(parseSourceList(Array.from({length:50},(_,i)=>'site'+i+'.com')).length,30);
});

test('enforceSources remove link fora da lista e preserva o texto',()=>{
 const out=enforceSources(body,parseSourceList(['sebrae.com.br']),['gov.br']);
 assert.ok(out.includes('gov.br')&&!out.includes('exemplo-ruim'));
 assert.ok(out.startsWith('Como medir'));
 assert.equal(enforceSources(body,[],[]),body);
});

test('fetchSourceNotes não segue redirecionamento nem lê domínio sem URL completa',async()=>{
 let opts,calls=0;
 const n=await fetchSourceNotes(parseSourceList(['sebrae.com.br','https://sebrae.com.br/pagina']),{fetcher:async(u,o)=>{calls++;opts=o;return new Response('<p>'+para(80)+'</p>',{headers:{'content-type':'text/html'}});}});
 assert.equal(n.length,1);
 assert.equal(calls,1);
 assert.equal(opts.redirect,'error');
});

test('gerar por tema: fora do nicho 422, repetido 409, sucesso válido e com nota',async()=>{
 const ai=async()=>good;
 await assert.rejects(()=>generateThemeArticle(cfg,{term:'receita de bolo de cenoura com cobertura',ai}),e=>e.status===422);
 await assert.rejects(()=>generateThemeArticle(cfg,{term:'Como medir o custo por lead qualificado',posts:[{title:good.title,slug:good.slug}],ai}),e=>e.status===409);
 const out=await generateThemeArticle(cfg,{term:'Como medir o custo por lead qualificado em marketing',ai,sources:parseSourceList(['sebrae.com.br']),fetcher:async()=>new Response('x',{status:404})});
 assert.ok(out.seo.score>=80);
 assert.ok(!out.article.content_markdown.includes('exemplo-ruim'));
 assert.equal(out.article.source_type,'editorial');
});

test('falha transitória do provedor (503) tem uma segunda tentativa; erro de conteúdo não repete',async()=>{
 let n=0;
 const out=await generateThemeArticle(cfg,{term:'Como medir o custo por lead qualificado em marketing',retryWait:1,ai:async()=>{n++;if(n===1)throw Object.assign(new Error('x'),{status:503});return good;}});
 assert.ok(out.seo.score>=80);
 let m=0;
 await assert.rejects(()=>generateThemeArticle(cfg,{term:'Como medir o custo por lead qualificado em marketing',retryWait:1,ai:async()=>{m++;throw Object.assign(new Error('x'),{status:422});}}));
 assert.equal(m,1);
});

test('categoria inválida devolvida pela IA cai numa categoria válida do site',async()=>{
 const out=await generateThemeArticle(cfg,{term:'Como medir o custo por lead qualificado em marketing',ai:async()=>({...good,category:'Radiologia'})});
 assert.ok(cfg.categories.some(c=>c.name===out.article.category));
});

test('tendências: filtra ruído, idade, fora do nicho e repetição; limpa o nome do veículo',()=>{
 const now=Date.parse('2026-12-15T12:00:00Z'),d=x=>new Date(now-x*864e5).toUTCString();
 const radar={trends:[],news:[
  {title:'Meta muda regras do Google Ads para pequenas empresas - Exame',url:'https://a',source:'Exame',date:d(3),kind:'news'},
  {title:'Vagas de emprego em marketing digital',url:'https://b',source:'X',date:d(2),kind:'news'},
  {title:'Marketing digital em 2020: o que mudou',url:'https://c',source:'X',date:d(200),kind:'news'},
  {title:'Time vence campeonato brasileiro neste domingo',url:'https://d',source:'X',date:d(1),kind:'news'},
  {title:'Custo por lead qualificado em marketing digital',url:'https://e',source:'X',date:d(1),kind:'news'}]};
 const t=trendCandidates(cfg,radar,[{title:'Como medir o custo por lead qualificado em marketing',slug:'a'}],now);
 assert.deepEqual(t.map(x=>x.term),['Meta muda regras do Google Ads para pequenas empresas']);
 assert.equal(t[0].source,'editorial');
 assert.match(t[0].context,/não é volume de busca/i);
});

test('autoblog alterna: quarta prefere tendência, seg/sex lacuna, cai para a outra, nunca inventa métrica',()=>{
 const gap={term:'seo para pequenas empresas',source:'search_console'},trend={term:'tendência x',source:'editorial'},hyp={term:'h',source:'editorial',hypothesis:true};
 const gaps={selected:gap,editorial:[hyp]};
 assert.equal(pickAutoCandidate(cfg,{gaps,trends:[trend],weekday:3}),trend);
 assert.equal(pickAutoCandidate(cfg,{gaps,trends:[trend],weekday:1}),gap);
 assert.equal(pickAutoCandidate(cfg,{gaps:{selected:null,editorial:[hyp]},trends:[trend],weekday:1}),trend);
 assert.equal(pickAutoCandidate(cfg,{gaps:{selected:null,editorial:[hyp]},trends:[],weekday:1}),hyp);
 assert.equal(pickAutoCandidate(cfg,{gaps:{selected:null,editorial:[]},trends:[],weekday:1}),null);
});

test('autoblog grava só em revisão e lê as fontes da linha de configuração',async()=>{
 const saved=[];
 const store=async(a,art)=>{
  if(a==='list')return {posts:[{slug:SOURCES_SLUG,title:'cfg',content_markdown:JSON.stringify({sources:[{host:'sebrae.com.br',url:null}]})+'\nx'}]};
  saved.push(art);return {post:{id:'1',status:'review'}};
 };
 const r=await runAutoblog(cfg,{store,weekday:3,ai:async()=>good,google:{read:async()=>({organic:[],paid:[],sourceStatus:{}})},research:async()=>({news:[{title:'Google Ads muda regras para pequenas empresas de marketing',url:'https://a',source:'S',date:new Date().toUTCString(),kind:'news'}]}),fetcher:async()=>new Response('x',{status:404})});
 assert.equal(r.status,'review');
 assert.equal(r.origin,'tendencia');
 assert.equal(saved.length,1);
 assert.equal(saved[0].source_type,'editorial');
 assert.ok(!saved[0].content_markdown.includes('exemplo-ruim'));
});

test('autoblog sem pauta responde no_candidate e não grava',async()=>{
 let wrote=false;
 const all=cfg.categories.flatMap(c=>c.topics.map(t=>({title:t,slug:'x',source_term:t})));
 const r=await runAutoblog(cfg,{store:async a=>{if(a==='save')wrote=true;return {posts:all};},ai:async()=>good,google:{read:async()=>({organic:[],paid:[]})},research:async()=>({})});
 assert.equal(r.status,'no_candidate');
 assert.equal(wrote,false);
});

test('fontes confiáveis usam linha de rascunho não pública e descartam entradas inválidas',async()=>{
 const calls=[];
 const fetcher=async(url,o)=>{calls.push({url,method:o.method,body:o.body});return new Response(o.method==='GET'?'[]':null,{status:o.method==='GET'?200:204});};
 const s=createSettings(cfg,{token:'t',fetcher,env:{FIGUEIRA_PORTAL_ANON_KEY:'k'}});
 const saved=await s.saveSources(['sebrae.com.br','http://ruim.com']);
 assert.deepEqual(saved.map(x=>x.host),['sebrae.com.br']);
 const body=JSON.parse(calls.find(c=>c.method==='POST').body);
 assert.equal(body.status,'draft');
 assert.equal(body.published_at,null);
 assert.equal(body.slug,SOURCES_SLUG);
 assert.ok(body.content_markdown.length>=100);
});

test('store do autoblog usa o segredo do worker e a função nova',async()=>{
 let seen;
 await createStore(cfg,{secret:'s'.repeat(40),env:{FIGUEIRA_PORTAL_ANON_KEY:'k'},fetcher:async(u,o)=>{seen={u,h:o.headers};return new Response('{}');}})('list');
 assert.ok(seen.u.endsWith('/functions/v1/figueira-blog-autostore'));
 assert.equal(seen.h['x-figueira-blog-secret'],'s'.repeat(40));
});

test('endpoint do autoblog: segredo errado 401, automação desligada 409',async()=>{
 const h=(await import('../api/institutional/blog-autoblog.js')).default;
 const mk=(method,auth)=>({req:{method,headers:{authorization:auth}},res:{setHeader(){},status(c){this.c=c;return this;},end(b){this.b=b;return this;}}});
 let x=mk('GET','Bearer errado');await h(x.req,x.res);
 assert.equal(x.res.c,401);
 process.env.CRON_SECRET='c'.repeat(20);process.env.FIGUEIRA_BLOG_AUTOMATION_ENABLED='false';
 x=mk('GET','Bearer '+'c'.repeat(20));await h(x.req,x.res);
 assert.equal(x.res.c,409);
 delete process.env.CRON_SECRET;delete process.env.FIGUEIRA_BLOG_AUTOMATION_ENABLED;
});
