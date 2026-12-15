// Fontes confiáveis definidas pela equipe: só estes domínios entram na pesquisa e na seção de fontes do artigo.
const BLOCKED=/^(localhost|.*\.local|.*\.internal)$/i;
export function parseSourceList(input){
 const lines=Array.isArray(input)?input:String(input||'').split(/[\n,;]+/),seen=new Set(),out=[];
 for(const raw of lines){
  const text=String(raw&&typeof raw==='object'?(raw.url||raw.host):raw||'').trim();if(!text)continue;
  let url;try{url=new URL(/^https?:\/\//i.test(text)?text:'https://'+text);}catch{continue;}
  const host=url.hostname.toLowerCase().replace(/^www\./,'');
  if(url.protocol!=='https:'||!host.includes('.')||BLOCKED.test(host)||/^[\d.]+$/.test(host)||host.includes(':'))continue;
  const entry={host,url:url.pathname.length>1?url.origin+url.pathname+url.search:null},key=host+(entry.url?new URL(entry.url).pathname+new URL(entry.url).search:'');
  if(seen.has(key))continue;seen.add(key);out.push(entry);if(out.length>=30)break;
 }
 return out;
}
const bare=h=>String(h||'').toLowerCase().replace(/^www\./,'');
export const hostAllowed=(host,sources,defaults=[])=>[...defaults,...sources.map(s=>s.host)].some(a=>bare(host)===a||bare(host).endsWith('.'+a));
const plain=html=>String(html||'').replace(/<(script|style|nav|footer|header|noscript)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#?\w+;/g,' ').replace(/\s+/g,' ').trim();
// Lê só as páginas (URL completa) informadas: https, sem redirecionamento, com limite de tempo e tamanho.
export async function fetchSourceNotes(sources,{max=4,fetcher=fetch}={}){
 const pages=sources.filter(s=>s.url).slice(0,max);
 const notes=await Promise.all(pages.map(async s=>{
  try{
   const r=await fetcher(s.url,{redirect:'error',headers:{'User-Agent':'FigueiraEditorial/1.0 (+https://www.figueiramarketing.com.br)',Accept:'text/html'},signal:AbortSignal.timeout(8000)});
   if(!r.ok||!/html|text/i.test(r.headers.get('content-type')||''))return null;
   const text=plain((await r.text()).slice(0,400000)).slice(0,1500);
   return text.length>200?{url:s.url,host:s.host,text}:null;
  }catch{return null;}
 }));
 return notes.filter(Boolean);
}
export function sourcesPrompt(sources,notes=[],defaults=[]){
 if(!sources.length)return '';
 return ['FONTES CONFIÁVEIS DA FIGUEIRA (lista fechada): '+sources.map(s=>s.url||s.host).join(' | ')+'.',
  'Use como base de conhecimento e, na seção final "## Fontes e referências", cite SOMENTE links https destes domínios'+(defaults.length?' (ou dos portais '+defaults.join(', ')+')':'')+'. Nunca cite outros sites. Não copie frases: reescreva com suas palavras e não afirme o que elas não sustentam.',
  notes.length?'TRECHOS LIDOS DAS FONTES (só para entender o assunto; NÃO reproduza o texto):\n'+notes.map(n=>'['+n.url+'] '+n.text).join('\n'):''].filter(Boolean).join('\n\n');
}
// Garantia no servidor: link fora da lista não permanece na seção de fontes.
export function enforceSources(markdown,sources,defaults=[]){
 const text=String(markdown||'');if(!sources.length)return text;
 const at=text.search(/^##\s+Fontes( e referências| oficiais)?\s*$/im);if(at<0)return text;
 const kept=text.slice(at).split('\n').filter(line=>[...line.matchAll(/https?:\/\/[^\s)>\]]+/g)].every(m=>{try{return hostAllowed(new URL(m[0]).hostname,sources,defaults);}catch{return false;}}));
 return text.slice(0,at)+kept.join('\n');
}
