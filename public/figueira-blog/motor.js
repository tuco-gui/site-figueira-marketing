// Motor de blog padrão no painel: Gerar por tema, fila de temas, temas em alta, fontes confiáveis e interruptor "Aguardar revisão".
// Acréscimo isolado: só monta uma caixa nova no painel Blog e fala com o endpoint do editor (ações motor-*).
(()=>{
 const E=()=>window.FigueiraEditor,$=id=>document.getElementById(id);
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 async function motor(action,extra={}){
  const r=await fetch('/api/institutional/blog-editor',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+E().token()},body:JSON.stringify({action:'motor-'+action,...extra})});
  const d=await r.json().catch(()=>({error:'Servidor editorial indisponível.'}));
  if(!r.ok)throw Error(d.error||'Falha na operação.');
  return d;
 }
 const css=el('style','.motor-box{border:1px solid #ddd;border-radius:8px;padding:16px;margin:16px 0;display:grid;gap:12px}.motor-box h3{margin:0}.motor-box textarea,.motor-box input,.motor-box select{width:100%;box-sizing:border-box}.motor-row{display:grid;grid-template-columns:1fr 220px auto;gap:8px}.motor-themes{display:flex;flex-wrap:wrap;gap:6px;max-height:210px;overflow:auto}.motor-themes button{text-align:left;font-size:13px;padding:6px 10px;width:auto}.motor-switch input{width:auto}.motor-switch label{display:inline;margin:0}.motor-queue li{margin:2px 0}.motor-queue .ok{color:#1b7a3a}.motor-queue .no{color:#b3261e}.motor-switch{display:flex;align-items:center;gap:8px}.motor-status{min-height:1.4em}@media(max-width:700px){.motor-row{grid-template-columns:1fr}}');
 document.head.append(css);
 let built=false;
 async function build(){
  if(built)return;built=true;
  const panel=document.querySelector('[data-panel=blog]'),grid=panel.querySelector('.editor-grid');
  const box=el('section',undefined,'motor-box');box.id='motor-box';
  const status=el('p','','motor-status');status.setAttribute('role','status');status.id='motor-status';
  const say=t=>{status.textContent=t;};
  box.append(el('h3','Motor de blog padrão'),el('p','Tudo que o motor gera fica EM REVISÃO. Nada é publicado sozinho.','small'));
  // Interruptor
  const sw=el('div',undefined,'motor-switch'),cb=el('input');cb.type='checkbox';cb.checked=true;cb.disabled=true;cb.id='motor-gate';cb.setAttribute('role','switch');cb.setAttribute('aria-label','Aguardar revisão antes de publicar artigos gerados pela IA');
  const lb=el('label','Aguardar revisão (sempre ligado neste site)');lb.htmlFor='motor-gate';sw.append(cb,lb);
  // Gerar por tema
  const term=el('input');term.id='motor-term';term.maxLength=160;term.placeholder='Tema do artigo (ex.: como medir o custo por lead qualificado)';term.setAttribute('aria-label','Tema do artigo');
  const cat=el('select');cat.id='motor-category';cat.setAttribute('aria-label','Categoria');
  const gen=el('button','Gerar por tema');gen.type='button';gen.id='motor-generate';gen.className='cta';
  const row=el('div',undefined,'motor-row');row.append(term,cat,gen);
  // Temas em alta
  const trendBtn=el('button','Ver temas em alta');trendBtn.type='button';trendBtn.id='motor-trends';
  const themes=el('div',undefined,'motor-themes');themes.id='motor-theme-list';
  // Fila
  const queue=el('textarea');queue.id='motor-queue';queue.rows=4;queue.placeholder='Fila de temas: um por linha, até 10. Cada um vira um rascunho em revisão.';queue.setAttribute('aria-label','Fila de temas');
  const runQ=el('button','Gerar fila de temas');runQ.type='button';runQ.id='motor-run-queue';
  const qlist=el('ul',undefined,'motor-queue');qlist.id='motor-queue-result';
  // Fontes
  const src=el('textarea');src.id='motor-sources';src.rows=3;src.placeholder='Fontes confiáveis: domínios ou páginas (https), um por linha. Só elas entram na seção de fontes do artigo.';src.setAttribute('aria-label','Fontes confiáveis');
  const saveSrc=el('button','Salvar fontes confiáveis');saveSrc.type='button';saveSrc.id='motor-save-sources';
  const defaults=el('small');
  box.append(sw,row,trendBtn,themes,el('h4','Fila de temas'),queue,runQ,qlist,el('h4','Fontes confiáveis'),src,saveSrc,defaults,status);
  grid.before(box);
  const busy=async(btn,fn)=>{const all=box.querySelectorAll('button');all.forEach(b=>b.disabled=true);try{await fn();}catch(e){say(e.message);}finally{all.forEach(b=>b.disabled=false);}};
  const cfgd=await motor('config');
  for(const c of cfgd.categories){const o=el('option',c);o.value=c;cat.append(o);}
  const auto=el('option','Categoria automática');auto.value='';cat.prepend(auto);cat.value='';
  src.value=cfgd.sources.map(s=>s.url||s.host).join('\n');
  defaults.textContent='Portais sempre aceitos: '+cfgd.defaultHosts.join(', ')+'.';
  const note=n=>n.post?('Criado em revisão: "'+n.post.title+'" · nota SEO '+n.seo.score+'/100 · '+n.words+' palavras.'):'';
  gen.addEventListener('click',()=>busy(gen,async()=>{
   if(!term.value.trim())throw Error('Informe o tema.');
   say('Gerando o artigo (pode levar até um minuto)…');
   const n=await motor('theme',{term:term.value,category:cat.value});
   say(note(n));term.value='';await E().load();E().display(n.post);
  }));
  trendBtn.addEventListener('click',()=>busy(trendBtn,async()=>{
   say('Buscando tendências públicas…');const d=await motor('trends');themes.replaceChildren();
   if(!d.themes.length)say('Nenhum tema novo e relevante agora (Google Trends e Notícias, últimos 60 dias).');
   else say(d.themes.length+' temas em alta. Clique para usar. '+d.method);
   for(const t of d.themes){const b=el('button',t.term);b.type='button';b.addEventListener('click',()=>{term.value=t.term;term.focus();});themes.append(b);}
  }));
  runQ.addEventListener('click',()=>busy(runQ,async()=>{
   const items=[...new Set(queue.value.split('\n').map(s=>s.trim()).filter(Boolean))].slice(0,cfgd.maxQueue);
   if(!items.length)throw Error('Escreva ao menos um tema.');
   qlist.replaceChildren();let ok=0;
   for(const t of items){
    const li=el('li','⏳ '+t);qlist.append(li);say('Gerando '+(qlist.children.length)+' de '+items.length+'…');
    try{const n=await motor('theme',{term:t,category:''});li.textContent='✓ '+t+' · nota SEO '+n.seo.score+'/100 · em revisão';li.className='ok';ok++;}
    catch(e){li.textContent='✗ '+t+' · '+e.message;li.className='no';}
   }
   say(ok+' de '+items.length+' artigos criados em revisão.');await E().load();
  }));
  saveSrc.addEventListener('click',()=>busy(saveSrc,async()=>{const d=await motor('sources-save',{sources:src.value});src.value=d.sources.map(s=>s.url||s.host).join('\n');say(d.sources.length+' fontes salvas.');}));
 }
 const ws=$('editor-workspace');
 if(ws)new MutationObserver(()=>{if(!ws.hidden&&E()?.token())build().catch(e=>{built=false;const m=$('editor-message');if(m)m.textContent='Motor padrão indisponível: '+e.message;});}).observe(ws,{attributes:true,attributeFilter:['hidden']});
})();
