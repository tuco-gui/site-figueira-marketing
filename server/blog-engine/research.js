import {normalize,selectOpportunities,trim} from './core.js';
// Source URLs are controlled by the server. No arbitrary user-supplied URLs or credentials.
const THEMES=['marketing digital Brasil','SEO Google Search Brasil','Google Ads Meta Ads Brasil','CRM vendas automação comercial','inteligência artificial marketing empresas','growth marketing dados analytics'];
const safeLink=s=>{try{const u=new URL(s);return u.protocol==='https:'||u.protocol==='http:'?u.href:'';}catch{return ''}};
const xmlText=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(?:amp|lt|gt|quot|apos|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'"})[x]).replace(/&#(\d+);/g,(_,x)=>{const n=Number(x);return n>0&&n<=0x10ffff?String.fromCodePoint(n):''}).trim();
function tag(s,n){return xmlText(s.match(new RegExp('<(?:[\\w-]+:)?'+n+'\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w-]+:)?'+n+'>','i'))?.[1]||'');}
export function parseRSS(xml,kind,query=''){
 return [...String(xml).matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(m=>{const x=m[1];return {kind,query,title:trim(tag(x,'title'),300),url:safeLink(tag(x,'link')),source:trim(tag(x,'source')||(kind==='trends'?'Google Trends':'Google Notícias'),100),date:tag(x,'pubDate'),interest:kind==='trends'?tag(x,'approx_traffic'):''};}).filter(x=>x.title&&x.url).slice(0,80);
}
const newsURL=q=>'https://news.google.com/rss/search?'+new URLSearchParams({q,hl:'pt-BR',gl:'BR',ceid:'BR:pt-419'});
async function feed(url,kind,query,fetcher){
 const r=await fetcher(url,{headers:{'User-Agent':'FigueiraMarketingEditorial/1.0'},signal:AbortSignal.timeout(11000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 const xml=await r.text();if(xml.length>2000000||!/<(?:rss|channel)\b/i.test(xml))throw Error('Feed inválido');
 return parseRSS(xml,kind,query);
}
export async function researchMarket(cfg,{fetcher=fetch,competitor=''}={}){
 const term=trim(competitor,100).replace(/[\x00-\x1f]/g,'');
 const list=[['trends','Brasil','https://trends.google.com/trending/rss?geo=BR'],...THEMES.map(q=>['news',q,newsURL(q+' when:30d')])];
 if(term)list.push(['competitor',term,newsURL('"'+term.replace(/"/g,'')+'" marketing when:90d')]);
 const results=await Promise.allSettled(list.map(([kind,q,url])=>feed(url,kind,q,fetcher)));
 const rows=results.flatMap((r,i)=>r.status==='fulfilled'?r.value.filter(x=>list[i][0]==='competitor'||cfg.topicPattern.test(x.title)):[]);
 const dedupe=arr=>[...new Map(arr.map(x=>[normalize(x.title),x])).values()];
 const sourceStatus=Object.fromEntries(list.map(([kind,q],i)=>[kind+':'+q,results[i].status==='fulfilled'?'ok':results[i].reason?.message||'indisponível']));
 return {generatedAt:new Date().toISOString(),trends:dedupe(rows.filter(x=>x.kind==='trends')).slice(0,20),news:dedupe(rows.filter(x=>x.kind==='news')).slice(0,40),competitors:dedupe(rows.filter(x=>x.kind==='competitor')).slice(0,20),sourceStatus,method:'Google Trends Brasil RSS (tendências em alta, não volume absoluto); Google Notícias por assunto e concorrente (menções públicas, não auditoria de tráfego ou ranking).'};
}
export function combineResearch(cfg,{posts=[],data={},radar={}}={}){
 const gaps=selectOpportunities(cfg,{posts,...data});
 const used=new Set(posts.flatMap(p=>[p.title,p.slug,p.source_term,...(p.keywords||[])]).map(normalize).filter(Boolean));
 const evidence=[...(radar.trends||[]),...(radar.news||[]),...(radar.competitors||[])];
 const signals=evidence.filter(x=>cfg.topicPattern.test(x.title)).map(x=>({term:trim(x.title,160),source:'editorial',hypothesis:true,signalType:x.kind,sourceUrl:x.url,context:'Sinal público '+x.source+' ('+x.date+'): '+x.title+'. Referência: '+x.url+'. Não é volume de busca da Figueira. Valide a fonte original antes da publicação.'})).filter(x=>x.term.length>9&&!used.has(normalize(x.term)));
 const seen=new Set();const unique=signals.filter(x=>{const k=normalize(x.term);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,20);
 // Prioritize measured first-party gaps, then public signals, then strategic hypotheses.
 const selected=gaps.selected||unique.find(x=>x.signalType==='trends')||unique.find(x=>x.signalType==='news')||gaps.editorial[0]||null;
 const context=selected?evidence.filter(x=>normalize(x.title).split(' ').some(t=>t.length>=5&&normalize(selected.term).split(' ').includes(t))).slice(0,4):[];
 return {...gaps,publicSignals:unique,selected:selected?{...selected,context:[selected.context,...context.map(x=>x.source+': '+x.title+' | '+x.url+' | '+x.date)].filter(Boolean).join('\n').slice(0,4000)}:null};
}
