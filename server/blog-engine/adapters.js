import {error} from './core.js';
export function createRepository(config,{fetcher=fetch,env=process.env}={}){
 function key(){const v=env[config.portalKeyEnv];if(!v)throw error(503,'Portal editorial institucional não configurado.');return v;}
 async function request(path,{token,method='GET',body,prefer}={}){
  const k=key();
  const res=await fetcher(config.portalOrigin+path,{method,headers:{apikey:k,Authorization:'Bearer '+(token||k),'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw error(res.status===401?401:res.status===403?403:res.status===409?409:502,res.status===409?'Já existe um artigo com esse slug.':res.status===401?'Sessão inválida ou expirada.':res.status===403?'Acesso negado.':'Falha ao acessar o repositório editorial.');
  return res.status===204?null:res.json();
 }
 const endpoint='/rest/v1/'+config.table;
 const useSite=()=>env.FIGUEIRA_BLOG_SOURCE!=='legacy'&&Boolean(config.siteClientId);
 const siteFields='id,slug,title,excerpt,content_markdown,category,seo_title,seo_description,published_at,updated_at,cover_url,metadata';
 const sitePath=()=>'/rest/v1/site_posts?client_id=eq.'+config.siteClientId+'&project_id=eq.'+config.siteProjectId+'&status=eq.published&is_public=eq.true&select='+siteFields;
 const fromSite=r=>r?{id:r.metadata?.legacy_id||r.id,slug:r.slug,title:r.title,excerpt:r.excerpt||'',content_markdown:r.content_markdown||'',category:r.category||'',seo_title:r.seo_title||r.title,seo_description:r.seo_description||r.excerpt||'',keywords:Array.isArray(r.metadata?.keywords)?r.metadata.keywords:[],tags:Array.isArray(r.metadata?.tags)?r.metadata.tags:[],published_at:r.published_at,updated_at:r.updated_at,cover_url:r.cover_url||null}:null;
 const publicFields='id,slug,title,excerpt,content_markdown,category,seo_title,seo_description,keywords,tags,published_at,updated_at';
 async function requireEditor(token){
  if(!token)throw error(401,'Faça login no portal editorial.');
  const user=await request('/auth/v1/user',{token});
  if(!user?.id)throw error(401,'Sessão inválida.');
  const rows=await request('/rest/v1/figueira_institutional_blog_editors?user_id=eq.'+encodeURIComponent(user.id)+'&select=role,active',{token});
  const editor=rows?.[0];
  if(!editor||editor.active!==true||!['admin','staff'].includes(editor.role))throw error(403,'Acesso restrito aos editores institucionais autorizados.');
  return {id:user.id,role:editor.role};
 }
 return {
  requireEditor,
  async login(email,password){
   if(!email||!password)throw error(422,'Informe e-mail e senha do portal.');
   const session=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
   const editor=await requireEditor(session.access_token);
   return {token:session.access_token,role:editor.role};
  },
  async logout(token){await request('/auth/v1/logout',{token,method:'POST'});},
  // Leitura publica: por padrao vem de site_posts (admin padrao, igual a Consult). FIGUEIRA_BLOG_SOURCE=legacy volta para a tabela antiga.
  listPublic:()=>useSite()?request(sitePath()+'&order=published_at.desc&limit=500').then(rows=>rows.map(fromSite)):request(endpoint+'?status=eq.published&select='+publicFields+'&order=published_at.desc&limit=500'),
  async getPublic(slug){
   if(useSite())return fromSite((await request(sitePath()+'&slug=eq.'+encodeURIComponent(slug)+'&limit=1'))?.[0]);
   return (await request(endpoint+'?status=eq.published&slug=eq.'+encodeURIComponent(slug)+'&select='+publicFields+'&limit=1'))?.[0]||null;
  },
  async metricsSnapshot(token){const rows=await request('/rest/v1/figueira_institutional_blog_metrics?id=eq.latest&select=captured_at,payload',{token});return rows?.[0]||null;},
  listPrivate:token=>request(endpoint+'?select=*&order=updated_at.desc&limit=500',{token}),
  async getPrivate(token,id){return (await request(endpoint+'?id=eq.'+encodeURIComponent(id)+'&select=*&limit=1',{token}))?.[0]||null;},
  async media(id,token){return (await request('/rest/v1/figueira_institutional_blog_media?post_id=eq.'+encodeURIComponent(id)+'&select=content_type,data_base64,alt_text,provider&limit=1',{token}))?.[0]||null;},
  async saveMedia(token,id,media){return (await request('/rest/v1/figueira_institutional_blog_media?on_conflict=post_id',{method:'POST',token,body:{post_id:id,...media,updated_at:new Date().toISOString()},prefer:'resolution=merge-duplicates,return=minimal'}));},
  recentRuns:token=>request('/rest/v1/figueira_institutional_blog_runs?select=run_key,started_at,finished_at,status,detail,article_id&order=started_at.desc&limit=10',{token}),

  async save(token,article,id){
   const data={...article,status:'draft',published_at:null,updated_at:new Date().toISOString()};
   const result=await request(endpoint+(id?'?id=eq.'+encodeURIComponent(id)+'&status=in.(draft,review)':''),{method:id?'PATCH':'POST',token,body:data,prefer:'return=representation'});
   if(!result?.[0])throw error(409,'Artigo não encontrado ou está publicado. Retire da publicação antes de editar.');
   return result[0];
  },
  async transition(token,id,from,to){
   const result=await request(endpoint+'?id=eq.'+encodeURIComponent(id)+'&status=eq.'+from,{method:'PATCH',token,body:{status:to,published_at:to==='published'?new Date().toISOString():null,updated_at:new Date().toISOString()},prefer:'return=representation'});
   if(!result?.[0])throw error(409,'Status do artigo mudou ou não existe. Atualize a lista.');
   return result[0];
  }
 };
}
export function createGoogleSources(config,{fetcher=fetch,env=process.env}={}){
 const date=d=>d.toISOString().slice(0,10);
 async function gateway(path,query){
  const base=env.FIGUEIRA_BLOG_INTEGRATIONS_API_URL,key=env.FIGUEIRA_BLOG_INTEGRATIONS_API_KEY;
  if(!base||!key)throw error(503,'Gateway de métricas não configurado.');
  const r=await fetcher(base.replace(/\/$/,'')+path+'?'+new URLSearchParams(query),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw error(502,'Gateway HTTP '+r.status);
  return (await r.json()).data;
 }
 async function adsTerms(){
  const prefix='FIGUEIRA_BLOG_GOOGLE_ADS_';
  const values=['CLIENT_ID','CLIENT_SECRET','REFRESH_TOKEN','DEVELOPER_TOKEN'].map(k=>env[prefix+k]);
  if(values.some(v=>!v))throw error(503,'Credencial institucional de termos de pesquisa não configurada.');
  const [client_id,client_secret,refresh_token,developerToken]=values;
  const auth=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'}),signal:AbortSignal.timeout(15000)});
  if(!auth.ok)throw error(502,'OAuth Ads institucional HTTP '+auth.status);
  const {access_token}=await auth.json();
  const headers={Authorization:'Bearer '+access_token,'developer-token':developerToken,'Content-Type':'application/json'};
  if(env[prefix+'LOGIN_CUSTOMER_ID'])headers['login-customer-id']=env[prefix+'LOGIN_CUSTOMER_ID'].replace(/-/g,'');
  const version=env[prefix+'API_VERSION']||'v26';
  if(!/^v\d+$/.test(version))throw error(503,'Versão Ads inválida.');
  const response=await fetcher('https://googleads.googleapis.com/'+version+'/customers/'+config.adsCustomerId+'/googleAds:searchStream',{method:'POST',headers,body:JSON.stringify({query:'SELECT search_term_view.search_term, metrics.impressions, metrics.clicks, metrics.conversions, metrics.cost_micros FROM search_term_view WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0 ORDER BY metrics.clicks DESC LIMIT 200'}),signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw error(502,'Google Ads institucional HTTP '+response.status);
  const json=await response.json();
  return (Array.isArray(json)?json:[json]).flatMap(x=>x.results||[]).map(r=>({term:r.searchTermView?.searchTerm||'',impressions:Number(r.metrics?.impressions||0),clicks:Number(r.metrics?.clicks||0),conversions:Number(r.metrics?.conversions||0),costMicros:Number(r.metrics?.costMicros||0)}));
 }
 return {
  async read(){
   const end=new Date();end.setUTCDate(end.getUTCDate()-3);
   const start=new Date(end);start.setUTCDate(start.getUTCDate()-27);
   const period={start:date(start),end:date(end)};
   const query={start_date:period.start,end_date:period.end,limit:'250'};
   const [gsc,ads,ga4]=await Promise.allSettled([
    gateway('/v1/search-console/queries',{...query,site_url:config.searchConsoleSite,dimensions:'query'}),
    adsTerms(),
    gateway('/v1/ga4/report',{...query,property_id:config.ga4PropertyId,dimensions:'eventName',metrics:'eventCount'})
   ]);
   const organic=gsc.status==='fulfilled'&&Array.isArray(gsc.value?.rows)?gsc.value.rows:[];
   return {period,organic,paid:ads.status==='fulfilled'?ads.value:[],ga4:ga4.status==='fulfilled'&&Array.isArray(ga4.value?.rows)?ga4.value.rows:[],sourceStatus:{
    search_console:gsc.status==='fulfilled'&&Array.isArray(gsc.value?.rows)?'ok':gsc.status==='rejected'?gsc.reason.message:'Resposta inválida',
    google_ads:ads.status==='fulfilled'?'ok':ads.reason.message,
    analytics:ga4.status==='fulfilled'&&Array.isArray(ga4.value?.rows)?'ok':ga4.status==='rejected'?ga4.reason.message:'Resposta inválida'
   }};
  }
 };
}
// Existing model provider in this institutional site deployment; no client IDs or client data.
export async function requestAI(prompt,{env=process.env,fetcher=fetch}={}){
 const key=env.FIGUEIRA_BLOG_OPENAI_API_KEY;
 if(key){
  const r=await fetcher('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:env.FIGUEIRA_BLOG_OPENAI_MODEL||'gpt-4.1-mini',input:prompt,text:{format:{type:'json_object'}},max_output_tokens:4096}),signal:AbortSignal.timeout(90000)});
  if(!r.ok)throw error(502,'Provedor editorial HTTP '+r.status);
  const data=await r.json(), raw=(data.output||[]).flatMap(x=>x.content||[]).map(x=>x.text||'').join('');
  try{return JSON.parse(raw);}catch{throw error(502,'Resposta editorial inválida. Nenhum conteúdo publicado.');}
 }
 const gemini=env.FIGUEIRA_BLOG_GEMINI_API_KEY||env.GEMINI_API_KEY;
 if(!gemini)throw error(503,'Provedor editorial institucional ainda não configurado.');
 const headers={'x-goog-api-key':gemini,'Content-Type':'application/json'};
 const model=env.FIGUEIRA_BLOG_GEMINI_MODEL||env.GEMINI_MODEL||'gemini-2.5-flash';
 if(!/^gemini-[a-z0-9.-]+$/i.test(model))throw error(503,'Modelo editorial inválido.');
 const r=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers,body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json',temperature:0.4,maxOutputTokens:8192}}),signal:AbortSignal.timeout(90000)});
 if(!r.ok)throw error(502,'Gemini editorial HTTP '+r.status);
 const d=await r.json(),raw=(d.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');
 try{return JSON.parse(raw.replace(/^\\s*`{3}(?:json)?\\s*/i,'').replace(/\\s*`{3}\\s*$/,''));}catch{throw error(502,'Resposta editorial inválida. Nenhum conteúdo publicado.');}
}
