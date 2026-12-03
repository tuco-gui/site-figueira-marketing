(()=>{
 const $=id=>document.getElementById(id),login=$('editor-login'),workspace=$('editor-workspace'),form=$('editor-form'),msg=$('editor-message');
 let token='',role='',current=null,insight=null,locked=false;
 const say=t=>{msg.textContent=t;};
 async function api(action,extra={}){
  const r=await fetch('/api/institutional/blog-editor',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,...extra})});
  const data=await r.json().catch(()=>({error:'Servidor editorial indisponível.'}));
  if(!r.ok){if(r.status===401&&token){token='';workspace.hidden=true;login.hidden=false;$('editor-header').hidden=true;}throw Error(data.error||'Falha na operação.');}
  return data;
 }
 const fields=['title','slug','category','excerpt','content_markdown','seo_title','seo_description','keywords','tags'];
 const set=(n,v)=>{form.elements[n].value=Array.isArray(v)?v.join(', '):v??'';};
 const read=()=>Object.fromEntries(fields.map(k=>[k,['keywords','tags'].includes(k)?form.elements[k].value.split(',').map(s=>s.trim()).filter(Boolean):form.elements[k].value]));
 function article(){return {...read(),source_term:insight?.term||current?.source_term||'',source_type:insight?.source||current?.source_type||'editorial'};}
 function display(p){
  current=p||null;insight=null;form.reset();for(const k of fields)if(p)set(k,p[k]);
  $('editor-status').textContent=p?'Status: '+({draft:'Rascunho',review:'Em revisão',published:'Publicado'}[p.status]||p.status):'Novo rascunho';
  const published=p?.status==='published';
  form.querySelector('[data-action=publish]').hidden=role!=='admin'||p?.status!=='review';
  form.querySelector('[data-action=withdraw]').hidden=role!=='admin'||!published;
  form.querySelector('[data-action=review]').hidden=p?.status!=='draft';
  form.querySelector('[type=submit]').hidden=published;
  for(const k of fields)form.elements[k].readOnly=published;
  $('editor-observations').textContent='';
 }
 function node(tag,text,cls){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
 async function load(){
  const d=await api('list');role=d.role;const root=$('editor-list');root.replaceChildren();
  if(!d.posts.length)root.append(node('p','Nenhum artigo cadastrado.'));
  for(const p of d.posts){const row=node('div',undefined,'editor-item'),b=node('button',p.title);b.type='button';b.addEventListener('click',()=>display(p));row.append(b,node('div',p.status,'small'));root.append(row);}
 }
 function showInsights(d){
  $('editor-metrics').textContent=(d.capturedAt?'Dados coletados em '+new Date(d.capturedAt).toLocaleString('pt-BR')+' (última coleta)\n':'')+'Período: '+d.period.start+' a '+d.period.end+'\nSearch Console: '+d.sourceStatus.search_console+' | '+d.organicCount+' consultas\nGoogle Ads: '+d.sourceStatus.google_ads+' | '+d.paidCount+' termos\nGA4: '+d.sourceStatus.analytics+'\n'+(d.ga4||[]).slice(0,15).map(x=>JSON.stringify(x)).join('\n');
  const root=$('editor-candidates');root.replaceChildren();
  for(const [title,rows] of [['Oportunidades Google Ads',d.paidGaps],['Oportunidades Search Console',d.organicGaps],['Hipóteses estratégicas (sem volume comprovado)',d.editorial]]){
   const group=node('div',undefined,'candidate-group');group.append(node('h3',title));if(!rows?.length)group.append(node('p','Nenhuma pauta disponível.','small'));
   for(const p of rows||[]){const row=node('div',undefined,'candidate'),b=node('button',p.term);b.type='button';b.addEventListener('click',()=>{display(null);insight=p;set('title',p.term);if(p.category)set('category',p.category);say('Pauta selecionada: '+p.term+'. Use Gerar conteúdo da pauta.');form.scrollIntoView({behavior:'smooth'});});row.append(b,node('span',p.hypothesis?'Hipótese editorial':(p.impressions+' impressões · '+p.clicks+' cliques'),'small'));group.append(row);}root.append(group);
  }
 }
 async function run(fn){if(locked)return;locked=true;say('Processando...');try{await fn();}catch(e){say(e.message);}finally{locked=false;}}
 login.addEventListener('submit',e=>{e.preventDefault();run(async()=>{const d=await api('login',{email:login.elements.email.value,password:login.elements.password.value});login.elements.password.value='';token=d.token;role=d.role;login.hidden=true;workspace.hidden=false;$('editor-header').hidden=false;display(null);await load();say('Sessão interna autenticada.');});});
 form.addEventListener('submit',e=>{e.preventDefault();run(async()=>{const d=await api('save',{id:current?.id,article:article()});display(d.post);await load();say('Rascunho salvo. Nada foi publicado.');});});
 workspace.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;run(async()=>{
  if(action==='logout'){try{await api('logout');}finally{token='';role='';display(null);workspace.hidden=true;login.hidden=false;$('editor-header').hidden=true;}say('Sessão encerrada.');return;}
  if(action==='new'){display(null);say('Novo artigo.');return;}
  if(action==='insights'){showInsights(await api('insights'));say('Fontes consultadas. Métricas ausentes não foram inventadas.');return;}
  if(action==='auto'){const d=await api('auto');if(d.post){display(d.post);await load();}say(d.message||'Rascunho criado em revisão.');return;}
  if(action==='generate'){const p=insight||{term:form.elements.title.value,category:form.elements.category.value,source:'editorial'};const d=await api('generate',{insight:p});for(const k of fields)set(k,d.article[k]);insight={term:d.article.source_term,source:d.article.source_type};say('Conteúdo gerado. Revise e salve como rascunho.');return;}
  if(action==='optimize'){const d=await api('optimize',{article:article(),useAI:true});for(const k of ['seo_title','seo_description','keywords','tags'])if(d.suggestions[k]!==undefined)set(k,d.suggestions[k]);$('editor-observations').textContent=(d.suggestions.observations||[]).join('\n');say('Sugestões aplicadas no editor. Revise antes de salvar.');return;}
  if(action==='revise'){const d=await api('revise',{article:article(),instruction:form.elements.instruction.value});for(const k of fields)set(k,d.article[k]);say('Versão revisada no editor. Salve apenas se estiver correta.');return;}
  if(['review','publish','withdraw'].includes(action)){if(!current?.id)throw Error('Salve o rascunho primeiro.');const confirmAction=action==='review'||confirm(action==='publish'?'Confirma que revisou e aprovou a publicação deste artigo no domínio oficial?':'Confirma retirar este artigo do ar?');if(!confirmAction){say('Operação cancelada.');return;}if(action==='review'){const saved=await api('save',{id:current.id,article:article()});current=saved.post;}const d=await api(action,{id:current.id,confirm:confirmAction});display(d.post);await load();say(action==='publish'?'Publicação efetuada.':action==='withdraw'?'Artigo retirado do ar.':'Enviado para revisão.');}
 });});
})();
