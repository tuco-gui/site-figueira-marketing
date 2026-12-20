/* Consent Mode: basic, only institutional Figueira domains. */
(function(){
  'use strict';
  if(!['www.figueiramarketing.com.br','figueiramarketing.com.br'].includes(location.hostname))return;
  var key='figueira-analytics-consent';
  var denied={analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  window.dataLayer=window.dataLayer||[];
  window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};
  window.gtag('consent','default',denied);
  window.__figueiraConsentReady=false;
  window.__figueiraStartConsent=function(){
    if(window.__figueiraConsentReady)return;
    window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'granted',ad_user_data:'denied',ad_personalization:'denied'});
    window.__figueiraConsentReady=true;
    if(!document.getElementById('figueira-gtm')){
      window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});
      var script=document.createElement('script');script.id='figueira-gtm';script.async=true;
      script.src='https://www.googletagmanager.com/gtm.js?id=GTM-MSTLCC2W';document.head.appendChild(script);
    }
    window.dataLayer.push({event:'figueira_consent_ready'});
  };
  window.__figueiraClearOptionalCookies=function(){
    document.cookie.split(';').map(function(c){return c.split('=')[0].trim();}).filter(function(n){return /^(?:_ga(?:_|$)|_gid$|_gat|_gcl|_fbp$|_fbc$|_clck$|_clsk$)/.test(n);}).forEach(function(n){
       var expires='=; Max-Age=0; Path=/; SameSite=Lax';document.cookie=n+expires;document.cookie=n+expires+'; Domain=.figueiramarketing.com.br';
    });
  };
  window.__figueiraRevokeConsent=function(){
    if(window.__figueiraConsentReady)window.gtag('consent','update',denied);
    window.__figueiraConsentReady=false;
    window.__figueiraClearOptionalCookies();
  };
  try{if(localStorage.getItem(key)==='accepted')window.__figueiraStartConsent();}catch(_){}
})();
