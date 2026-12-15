// Qualidade editorial do motor padrão: anti-repetição, tamanho mínimo e nota de SEO (0-100).
// Só acrescenta: nada aqui altera o que o core.js já faz.
import {normalize,trim,uniqueStrings,slugify} from './core.js';
const STOP=new Set(['de','da','do','das','dos','e','em','para','com','na','no','a','o','as','os','por','um','uma','que','ao','como','sem','sobre']);
const words=v=>new Set(normalize(v).split(' ').filter(w=>w.length>2&&!STOP.has(w)));
// Dois títulos com >=70% das palavras em comum, ou 3+ palavras em comum incluindo um assunto central, são o mesmo tema reescrito.
export function findSimilarTitle(title,existing=[],coreTerms=[]){
 const a=words(title);if(a.size<2)return null;
 const core=new Set(coreTerms.map(normalize));
 for(const other of existing){
  const b=words(other),common=[...a].filter(w=>b.has(w));
  if(common.length/Math.min(a.size,b.size)>=0.7)return other;
  if(common.length>=3&&common.some(w=>core.has(w)))return other;
 }
 return null;
}
export const MIN_WORDS=650;
export const countWords=md=>(String(md||'').match(/[\p{L}\p{N}]+/gu)||[]).length;
const cut=(s,max)=>{const t=String(s||'').trim();if(t.length<=max)return t;const c=t.slice(0,max-1),i=c.lastIndexOf(' ');return (i>max*0.6?c.slice(0,i):c).replace(/[ ,;:.\-]+$/,'');};
export function seoScore(a){
 const md=String(a.content_markdown||''),kw=uniqueStrings(a.keywords),main=normalize(kw[0]||''),has=t=>main&&normalize(t).includes(main);
 const h2=(md.match(/^##\s+(?!Fontes\b)/gm)||[]).length,firstPara=md.split(/\n\s*\n/).find(p=>p.trim()&&!/^#/.test(p.trim()))||'';
 const items=[
  ['Título SEO até 60 caracteres',15,a.seo_title&&a.seo_title.length<=60],
  ['Meta description entre 70 e 155',15,a.seo_description&&a.seo_description.length>=70&&a.seo_description.length<=155],
  ['Palavra-chave principal no título',10,has(a.title)],
  ['Palavra-chave principal na meta description',10,has(a.seo_description)],
  ['Palavra-chave principal no primeiro parágrafo',10,has(firstPara)],
  ['De 4 a 6 subtítulos H2',10,h2>=4&&h2<=6],
  ['5 ou mais palavras-chave',10,kw.length>=5],
  ['3 ou mais tags',10,uniqueStrings(a.tags).length>=3],
  ['Pelo menos '+MIN_WORDS+' palavras',10,countWords(md)>=MIN_WORDS]
 ];
 return {score:items.reduce((n,[,p,ok])=>n+(ok?p:0),0),missing:items.filter(([,,ok])=>!ok).map(([t])=>t)};
}
export const SEO_RULES='REGRAS DE SEO (obrigatórias): defina uma palavra-chave principal (primeiro item de keywords) e use-a no title, na seo_description (70 a 155 caracteres), no primeiro parágrafo e em pelo menos um H2. Use 4 a 6 seções H2 (H3 quando fizer sentido), parágrafos curtos, seo_title com no máximo 60 caracteres, keywords com 5 a 8 itens, tags com 3 a 6 itens. Termine com um CTA discreto para falar com a Figueira Marketing.';
export const EDITORIAL_RULES='REGRAS DE VERACIDADE (obrigatórias): nunca invente estatística, pesquisa, lei, resolução, preço, caso de cliente ou resultado. Cite número, norma ou dado SOMENTE se constar no contexto fornecido; caso contrário descreva em termos gerais e recomende conferir a fonte oficial. Se houver lista de fontes confiáveis, a seção final "## Fontes e referências" cita apenas links https desses domínios; sem lista, cite apenas portais oficiais em nível de portal. Nunca invente URL.';
// Completa o que falta com regras determinísticas e, se a nota ficar < 80, pede UMA otimização por IA (só campos de SEO).
export async function ensureSeo(article,ai,{min=80}={}){
 let a={...article,seo_title:cut(article.seo_title||article.title,60),seo_description:cut(article.seo_description||article.excerpt,155)};
 if(!uniqueStrings(a.keywords).length)a.keywords=uniqueStrings([a.title,...String(a.title).split(/[:\-–]/)]);
 if(!a.slug)a.slug=slugify(a.title);
 let r=seoScore(a);
 if(r.score<min&&typeof ai==='function'){
  try{
   const o=await ai('Otimização SEO sem reescrever o texto. Corrija apenas: '+r.missing.join('; ')+'. Retorne somente JSON com seo_title (até 60), seo_description (70 a 155), keywords (5 a 8, a primeira é a principal e aparece no título), tags (3 a 6).\nTítulo: '+a.title+'\nResumo: '+a.excerpt);
   a={...a,seo_title:cut(o.seo_title||a.seo_title,60),seo_description:cut(o.seo_description||a.seo_description,155),keywords:uniqueStrings(o.keywords).length?uniqueStrings(o.keywords):a.keywords,tags:uniqueStrings(o.tags).length?uniqueStrings(o.tags):a.tags};
   r=seoScore(a);
  }catch{ /* mantém a versão determinística */ }
 }
 return {article:a,...r};
}
// A IA costuma entregar menos do que o pedido: se ficou curto, pede uma única expansão e só troca se melhorar.
export async function expandIfShort(article,prompt,ai){
 const before=countWords(article.content_markdown);if(before>=MIN_WORDS)return article;
 try{
  const raw=await ai([prompt,'O rascunho abaixo ficou com '+before+' palavras, curto demais. Reescreva e EXPANDA para 750 a 950 palavras, aprofundando cada seção com explicações práticas, SEM inventar dados, estudos ou links. Mantenha tema, regras de fonte e o mesmo formato JSON.','RASCUNHO: '+JSON.stringify({title:article.title,excerpt:article.excerpt,content_markdown:article.content_markdown})].join('\n\n'));
  return countWords(raw?.content_markdown)>before?{...article,content_markdown:String(raw.content_markdown).trim(),excerpt:trim(raw.excerpt||article.excerpt,700)}:article;
 }catch{return article;}
}
