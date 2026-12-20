(()=>{
 const data=JSON.parse(document.getElementById('blog-tracking-config')?.textContent||'{}');
 const official=['www.figueiramarketing.com.br','figueiramarketing.com.br'].includes(location.hostname);
 const el=document.getElementById('blog-consent');
 const pref=()=>{try{return localStorage.getItem(data.consentKey);}catch{return null;}};
 let loaded=false,consent=false,viewSent=false,readSent=false,depth=0;const reached=new Set();let startedAt=0;
 function send(event,params={}){if(!consent||!loaded)return;window.gtag('event',event,{send_to:data.ga4,...params});}
 function view(){if(viewSent||!data.slug||!loaded)return;viewSent=true;send('blog_article_view',{article_slug:data.slug,article_category:data.category});}
 function accept(){
  if(!official||consent)return;consent=true;startedAt=Date.now();window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments);};
  window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'granted',ad_user_data:'denied',ad_personalization:'denied'});
  window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});
  window.dataLayer.push({event:'figueira_consent_ready'});
  const s=document.createElement('script');s.async=true;s.id='figueira-gtm';s.src='https://www.googletagmanager.com/gtm.js?id='+encodeURIComponent(data.gtm);
  s.onload=()=>{loaded=true;view();};document.head.append(s);
 }
 function revoke(){if(consent&&window.gtag)window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});consent=false;document.cookie.split(';').map(c=>c.split('=')[0].trim()).filter(n=>/^(?:_ga(?:_|$)|_gid$|_gat|_gcl|_fbp$|_fbc$|_clck$|_clsk$)/.test(n)).forEach(n=>{const exp='=; Max-Age=0; Path=/; SameSite=Lax';document.cookie=n+exp;document.cookie=n+exp+'; Domain=.figueiramarketing.com.br';});}
 function choose(value){try{localStorage.setItem(data.consentKey,value);}catch{}if(el)el.hidden=true;if(value==='accepted')accept();else {const hadConsent=consent;revoke();if(hadConsent)location.reload();}}
 document.getElementById('blog-accept')?.addEventListener('click',()=>choose('accepted'));
 document.getElementById('blog-reject')?.addEventListener('click',()=>choose('rejected'));
 document.getElementById('blog-cookie-preferences')?.addEventListener('click',()=>{try{localStorage.removeItem(data.consentKey);}catch{}revoke();location.reload();});
 if(pref()==='accepted')accept();else if(pref()===null&&el)el.hidden=false;
 function read(){if(data.slug&&consent&&loaded&&!readSent&&depth>=75&&Date.now()-startedAt>=30000){readSent=true;send('blog_article_read',{article_slug:data.slug,article_category:data.category});}}
 addEventListener('scroll',()=>{if(!consent||!loaded)return;const max=document.documentElement.scrollHeight-innerHeight;if(max<=1)return;depth=Math.min(100,scrollY/max*100);if(max-scrollY<=2)depth=100;for(const t of [25,50,75,90,100])if(depth>=t&&!reached.has(t)){reached.add(t);window.dataLayer.push({event:'figueira_scroll_'+t});}read();},{passive:true});
 setInterval(read,5000);
 document.addEventListener('click',e=>{if(!consent||!loaded)return;const a=e.target.closest?.('a[href]');if(!a)return;const u=new URL(a.href,location.href);if(u.origin===location.origin&&u.pathname===data.contactPath){window.dataLayer.push({event:'figueira_cta_contact'});send('blog_cta_click',{article_slug:data.slug||'blog_index',article_category:data.category||'index'});}},true);
 const input=document.getElementById('blog-search'),select=document.getElementById('blog-category');
 function filter(){let count=0;const term=(input?.value||'').toLocaleLowerCase('pt-BR').trim(),category=select?.value||'';document.querySelectorAll('.post-card').forEach(c=>{c.hidden=Boolean((term&&!c.dataset.search.includes(term))||(category&&c.dataset.category!==category));if(!c.hidden)count++;});const empty=document.getElementById('blog-empty');if(empty)empty.hidden=count>0;}
 input?.addEventListener('input',filter);select?.addEventListener('change',()=>{filter();send('blog_category_select',{article_category:select.value||'all'});});
})();
