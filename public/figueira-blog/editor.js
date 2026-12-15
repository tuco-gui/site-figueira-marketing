(()=>{
 const $=id=>document.getElementById(id),login=$('editor-login'),workspace=$('editor-workspace'),form=$('editor-form'),msg=$('editor-message');
 let token='',role='',current=null,insight=null,locked=false,report=null,posts=[];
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
 function article(){return {...read(),source_term:insight?.term||current?.source_term||'',source_type:insight?.source||current?.source_type||'editorial',source_context:insight?.context||current?.source_context||''};}
 function display(p){
  current=p||null;insight=null;form.reset();for(const k of fields)if(p)set(k,p[k]);
  $('editor-status').textContent=p?'Status: '+({draft:'Rascunho',review:'Em revisão',published:'Publicado'}[p.status]||p.status):'Novo rascunho';
  const published=p?.status==='published';
  form.querySelector('[data-action=publish]').hidden=role!=='admin'||p?.status!=='review';
  form.querySelector('[data-action=withdraw]').hidden=role!=='admin'||!published;
  form.querySelector('[data-action=review]').hidden=p?.status!=='draft';
  form.querySelector('[type=submit]').hidden=published;
  for(const k of fields)form.elements[k].readOnly=published;
  $('editor-observations').textContent='';renderCover();
 }
 function node(tag,text,cls){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
 async function load(){
  const d=await api('list');d.posts=d.posts.filter(p=>!String(p.slug||'').startsWith('config-motor-'));role=d.role;posts=d.posts;const root=$('editor-list');root.replaceChildren();
  if(!d.posts.length)root.append(node('p','Nenhum artigo cadastrado.'));
  for(const p of d.posts){const row=node('div',undefined,'editor-item'),b=node('button',p.title);b.type='button';b.addEventListener('click',()=>display(p));row.append(b,node('div',p.status,'small'));root.append(row);}
 }
 function showInsights(d){
  $('editor-metrics').textContent=(d.capturedAt?'Dados coletados em '+new Date(d.capturedAt).toLocaleString('pt-BR')+' (última coleta)\n':'')+'Período: '+d.period.start+' a '+d.period.end+'\nSearch Console: '+d.sourceStatus.search_console+' | '+d.organicCount+' consultas\nGoogle Ads: '+d.sourceStatus.google_ads+' | '+d.paidCount+' termos\nGA4: '+d.sourceStatus.analytics+'\n'+(d.ga4||[]).slice(0,15).map(x=>JSON.stringify(x)).join('\n');
  const root=$('editor-candidates');root.replaceChildren();
  for(const [title,rows] of [['Oportunidades Google Ads',d.paidGaps],['Oportunidades Search Console',d.organicGaps],['Hipóteses estratégicas (sem volume comprovado)',d.editorial]]){
   const group=node('div',undefined,'candidate-group');group.append(node('h3',title));if(!rows?.length)group.append(node('p','Nenhuma pauta disponível.','small'));
   for(const p of rows||[]){const row=node('div',undefined,'candidate'),b=node('button',p.term);b.type='button';b.addEventListener('click',()=>{display(null);insight=p;set('title',p.term);if(p.category)set('category',p.category);navigate('blog');renderCover();say('Pauta selecionada: '+p.term+'. Use Gerar conteúdo da pauta.');form.scrollIntoView({behavior:'smooth'});});row.append(b,node('span',p.hypothesis?'Hipótese editorial':(p.impressions+' impressões · '+p.clicks+' cliques'),'small'));group.append(row);}root.append(group);
  }
 }

 function navigate(section){for(const p of workspace.querySelectorAll('[data-panel]'))p.hidden=p.dataset.panel!==section;for(const b of workspace.querySelectorAll('.admin-sidebar [data-section]')){if(b.dataset.section===section)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}}
 const number=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{maximumFractionDigits:2});
 const count=(rows,k)=>Array.isArray(rows)?rows.reduce((n,x)=>n+Number(x[k]||0),0):null;
 function metric(root,label,value,detail){const c=node('div',undefined,'metric-card');c.append(node('small',label),node('strong',value),node('small',detail||''));root.append(c);}
 function note(root,t){root.append(node('p',t,'report-note'));}
 function table(root,caption,rows,cols){root.append(node('h3',caption));if(!rows?.length){note(root,'Nenhum registro retornado pela fonte neste período.');return;}const wrap=node('div',undefined,'report-table-wrap'),t=node('table',undefined,'report-table'),h=node('thead'),tr=node('tr');for(const [,label] of cols)tr.append(node('th',label));h.append(tr);const body=node('tbody');for(const r of rows){const tr=node('tr');for(const [key] of cols)tr.append(node('td',r[key]==null?'—':typeof r[key]==='number'?number(r[key]):String(r[key])));body.append(tr);}t.append(h,body);wrap.append(t);root.append(wrap);}
 function renderCover(){const root=$('cover-preview');if(!root)return;root.replaceChildren();const card=node('div',undefined,'cover-preview-card');card.append(node('small','FIGUEIRA MARKETING · '+(form.elements.category.value||'Conhecimento').toUpperCase()),node('strong',form.elements.title.value||'Título do artigo'),node('small','PROPÓSITO & PERFORMANCE'));root.append(card);}
 function showMedia(m){if(!m||!['image/png','image/jpeg','image/webp'].includes(m.content_type))return;const img=node('img');img.src='data:'+m.content_type+';base64,'+m.data_base64;img.alt=m.alt_text;img.className='article-cover';$('cover-preview').replaceChildren(img);$('cover-status').textContent='Imagem IA: '+m.provider;}
 function renderReports(d){
  report=d;const ok=k=>d.sourceStatus?.[k]==='ok';const fmt=d.capturedAt?new Date(d.capturedAt).toLocaleString('pt-BR'):'Consulta direta';const period='Período: '+(d.period?.start||'—')+' a '+(d.period?.end||'—')+' · Coleta: '+fmt;
  const root=id=>{const r=$(id);r.replaceChildren();note(r,period);return r;};
  const status=k=>ok(k)?'Dados disponíveis':(d.sourceStatus?.[k]||'Não verificado');
  const gsc=d.organicSummary||null,ga=d.ga4Daily||null,ev=d.ga4||[];
  const r=root('overview-data'),grid=node('div',undefined,'metric-grid');metric(grid,'Sessões',ok('analytics')?number(count(ga,'sessions')):'—','Google Analytics');metric(grid,'Visualizações',ok('analytics')?number(count(ga,'screenPageViews')):'—','GA4');metric(grid,'Cliques orgânicos',ok('search_console')&&gsc?number(gsc.total_clicks):'—','Search Console');metric(grid,'Impressões orgânicas',ok('search_console')&&gsc?number(gsc.total_impressions):'—','Search Console');metric(grid,'Artigos cadastrados',number(posts.length),posts.filter(x=>x.status==='published').length+' publicados');metric(grid,'Em revisão',number(posts.filter(x=>x.status==='review').length),'Fila editorial');r.append(grid);note(r,'Mídia paga: '+status('google_ads'));
  const sc=root('search-data');note(sc,'Search Console: '+status('search_console')+'; totais por data e páginas podem diferir devido ao método de agregação do Google.');if(ok('search_console')){const g=node('div',undefined,'metric-grid');metric(g,'Cliques',number(gsc?.total_clicks));metric(g,'Impressões',number(gsc?.total_impressions));metric(g,'CTR',gsc?number(gsc.overall_ctr_pct)+'%':'—');sc.append(g);}table(sc,'Consultas orgânicas',d.organic,[['query','Consulta'],['clicks','Cliques'],['impressions','Impressões'],['ctr_pct','CTR %'],['position','Posição']]);table(sc,'Páginas na pesquisa',d.organicPages,[['page','Página'],['clicks','Cliques'],['impressions','Impressões'],['position','Posição']]);table(sc,'Evolução diária',d.organicDaily,[['date','Data'],['clicks','Cliques'],['impressions','Impressões']]);
  const an=root('analytics-data');note(an,'GA4: '+status('analytics'));table(an,'Tráfego por dia',d.ga4Daily,[['date','Data'],['sessions','Sessões'],['activeUsers','Usuários ativos no dia'],['screenPageViews','Visualizações']]);table(an,'Eventos observados',ev,[['eventName','Evento'],['eventCount','Ocorrências']]);
  const ad=root('ads-data');note(ad,'Google Ads: '+status('google_ads')+'. Fonte indisponível não significa investimento ou conversões iguais a zero.');if(ok('google_ads'))table(ad,'Termos de pesquisa',d.paid,[['term','Termo'],['impressions','Impressões'],['clicks','Cliques'],['conversions','Conversões'],['costMicros','Custo em micros de BRL']]);
  const seo=root('seo-data');table(seo,'Páginas com impressões na busca',d.organicPages,[['page','Página'],['impressions','Impressões'],['clicks','Cliques'],['position','Posição']]);note(seo,'Amostra da busca orgânica, não contagem de páginas indexadas.');
  const gtm=root('gtm-data');table(gtm,'Eventos efetivamente observados no GA4',ev,[['eventName','Evento'],['eventCount','Ocorrências']]);
  const l=root('leads-data');const events=ev.filter(x=>/lead|contact|form/.test(x.eventName));table(l,'Eventos de intenção e contato no GA4',events,[['eventName','Evento'],['eventCount','Ocorrências']]);if(d.leadSummary){const g=node('div',undefined,'metric-grid');metric(g,'Cadastros registrados',number(d.leadSummary.count),'Não marcados como QA');l.append(g);note(l,'O filtro QA não comprova que todos os registros sejam oportunidades comerciais.');}else note(l,'Total do banco de leads ainda não disponível nesta coleta.');
  const rr=root('reports-data');table(rr,'Fontes e estados',Object.entries(d.sourceStatus||{}).map(([source,state])=>({source,state})),[['source','Fonte'],['state','Estado']]);table(rr,'Pesquisa orgânica por dia',d.organicDaily,[['date','Data'],['clicks','Cliques'],['impressions','Impressões']]);table(rr,'GA4 por dia',d.ga4Daily,[['date','Data'],['sessions','Sessões'],['screenPageViews','Visualizações']]);table(rr,'Eventos',ev,[['eventName','Evento'],['eventCount','Ocorrências']]);
  const ac=root('access-data');table(ac,'Identidade das integrações',Object.entries(d.identity||{}).map(([source,value])=>({source,value})),[['source','Fonte'],['value','Identificador']]);note(ac,'Perfil autenticado: '+role);note(ac,'Provedor de texto: '+(d.providers?.text?'configurado; geração depende da resposta real':'não configurado'));
  const au=root('automation-data');table(au,'Histórico das execuções',d.runs,[['started_at','Início'],['status','Estado'],['detail','Resultado']]);note(au,'Provedor de texto: '+(d.providers?.text?'configurado':'não configurado')+'. Agendamento: '+(d.providers?.schedule?'configurado; conferir execução':'não ativo')+'. Capa visual automática disponível; imagem IA: '+(d.providers?.image?'provedor configurado':'não configurado')+'.');
 }
 function showRadar(d,competitor=false){
  const root=$(competitor?'competition-data':'radar-data');root.replaceChildren();note(root,'Coleta em '+new Date(d.generatedAt).toLocaleString('pt-BR')+'. '+d.method);
  for(const [title,rows] of competitor?[['Menções públicas',d.competitors]]:[['Google Trends · Brasil',d.trends],['Notícias do setor',d.news]]){
   root.append(node('h3',title));if(!rows?.length)note(root,'Nenhum sinal relevante retornado nesta consulta.');const list=node('div',undefined,'source-list');
   for(const item of rows||[]){const box=node('div',undefined,'source-item'),a=node('a',item.title);a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';box.append(a,node('small',item.source+' · '+(item.date||'Data não informada')+(item.interest?' · Interesse aproximado informado: '+item.interest:'')));const use=node('button','Usar como referência de pauta');use.type='button';use.addEventListener('click',()=>{display(null);insight={term:item.title.slice(0,160),source:'editorial',context:'Fonte pública a verificar: '+item.source+' | '+item.title+' | '+item.url};set('title',insight.term);navigate('blog');renderCover();say('Referência selecionada. Revise a pauta e gere o texto.');});box.append(use);list.append(box);}root.append(list);
  }
  table(root,'Estado das fontes',Object.entries(d.sourceStatus||{}).map(([source,state])=>({source,state})),[['source','Fonte'],['state','Estado']]);
 }
 async function run(fn){if(locked)return;locked=true;say('Processando...');try{await fn();}catch(e){say(e.message);}finally{locked=false;}}
 login.addEventListener('submit',e=>{e.preventDefault();run(async()=>{const d=await api('login',{email:login.elements.email.value,password:login.elements.password.value});login.elements.password.value='';token=d.token;role=d.role;login.hidden=true;workspace.hidden=false;$('editor-header').hidden=false;display(null);await load();navigate('overview');try{renderReports(await api('reports'));}catch(e){note($('overview-data'),e.message);}say('Sessão interna autenticada.');});});
 form.addEventListener('submit',e=>{e.preventDefault();run(async()=>{const d=await api('save',{id:current?.id,article:article()});display(d.post);await load();say('Rascunho salvo. Nada foi publicado.');});});
 workspace.addEventListener('click',e=>{const tab=e.target.closest('[data-section]');if(tab){navigate(tab.dataset.section);return;}const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;run(async()=>{
  if(action==='logout'){try{await api('logout');}finally{token='';role='';display(null);workspace.hidden=true;login.hidden=false;$('editor-header').hidden=true;}say('Sessão encerrada.');return;}
  if(action==='new'){display(null);navigate('blog');say('Novo artigo.');return;}
  if(action==='cover'){renderCover();if(current?.id){const d=await api('media',{id:current.id});if(d.media)showMedia(d.media);}say('Prévia da capa atualizada.');return;}
  if(action==='generate-cover'){if(!current?.id)throw Error('Salve o artigo antes de gerar a imagem.');const d=await api('generate-cover',{id:current.id});showMedia(d.media);say('Imagem gerada e vinculada ao artigo em revisão.');return;}
  if(action==='reports'){renderReports(await api('reports'));say('Relatórios carregados.');return;}
  if(action==='radar'||action==='competitor'){const d=await api('radar',{competitor:action==='competitor'?$('competitor-term').value:''});showRadar(d,action==='competitor');say('Pesquisa concluída; verifique as fontes originais.');return;}
  if(action==='export'){if(!report)throw Error('Carregue os relatórios primeiro.');const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=node('a');a.href=url;a.download='figueira-relatorio.json';a.click();URL.revokeObjectURL(url);say('Relatório exportado.');return;}
  if(action==='print'){window.print();return;}
  if(action==='insights'){showInsights(await api('insights'));say('Fontes consultadas. Métricas ausentes não foram inventadas.');return;}
  if(action==='auto'){const d=await api('auto');if(d.post){display(d.post);await load();navigate('blog');}say(d.message||'Rascunho criado em revisão.');return;}
  if(action==='generate'){const p=insight||{term:form.elements.title.value,category:form.elements.category.value,source:'editorial'};const d=await api('generate',{insight:p});for(const k of fields)set(k,d.article[k]);renderCover();insight={term:d.article.source_term,source:d.article.source_type};say('Conteúdo gerado. Revise e salve como rascunho.');return;}
  if(action==='optimize'){const d=await api('optimize',{article:article(),useAI:true});for(const k of ['seo_title','seo_description','keywords','tags'])if(d.suggestions[k]!==undefined)set(k,d.suggestions[k]);$('editor-observations').textContent=(d.suggestions.observations||[]).join('\n');say('Sugestões aplicadas no editor. Revise antes de salvar.');return;}
  if(action==='revise'){const d=await api('revise',{article:article(),instruction:form.elements.instruction.value});for(const k of fields)set(k,d.article[k]);say('Versão revisada no editor. Salve apenas se estiver correta.');return;}
  if(['review','publish','withdraw'].includes(action)){if(!current?.id)throw Error('Salve o rascunho primeiro.');const confirmAction=action==='review'||confirm(action==='publish'?'Confirma que revisou e aprovou a publicação deste artigo no domínio oficial?':'Confirma retirar este artigo do ar?');if(!confirmAction){say('Operação cancelada.');return;}if(action==='review'){const saved=await api('save',{id:current.id,article:article()});current=saved.post;}const d=await api(action,{id:current.id,confirm:confirmAction});display(d.post);await load();say(action==='publish'?'Publicação efetuada.':action==='withdraw'?'Artigo retirado do ar.':'Enviado para revisão.');}
 });});
 window.FigueiraEditor={token:()=>token,load,display,say};
})();
