import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
const routes=[
  [
    "/",
    "Assessoria de Marketing, Vendas e Tecnologia",
    "Estratégia, mídia, sites, CRM, automações e dados conectados ao crescimento empresarial."
  ],
  [
    "/sobre",
    "Sobre a Figueira Marketing",
    "Conheça nossa abordagem de marketing, vendas e tecnologia."
  ],
  [
    "/cases",
    "Cases de Marketing e Performance",
    "Conheça os projetos e resultados apresentados pela Figueira Marketing."
  ],
  [
    "/contato",
    "Contato e Diagnóstico Comercial",
    "Converse com a Figueira Marketing sobre os desafios de crescimento da sua empresa."
  ],
  [
    "/recursos/growth-marketing",
    "O que é Growth Marketing",
    "Entenda growth marketing e sua aplicação no crescimento empresarial."
  ],
  [
    "/stack-digital",
    "Stack Digital e Tecnologia",
    "Conheça as soluções e ferramentas digitais da Figueira Marketing."
  ],
  [
    "/solucoes/estrategia-growth",
    "Estratégia e Growth Marketing",
    "Estratégia e Growth Marketing: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/gestao",
    "Gestão de Marketing",
    "Gestão de Marketing: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/midia-paga",
    "Gestão de Tráfego Pago",
    "Gestão de Tráfego Pago: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/criativos",
    "Criativos de Marketing",
    "Criativos de Marketing: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/paginas-conversao",
    "Sites e Landing Pages",
    "Sites e Landing Pages: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/crm",
    "CRM e Processo Comercial",
    "CRM e Processo Comercial: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/automacoes",
    "Automação Comercial e de Marketing",
    "Automação Comercial e de Marketing: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/agentes-ia",
    "Agentes de Inteligência Artificial",
    "Agentes de Inteligência Artificial: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/dados-bi",
    "Dados e Business Intelligence",
    "Dados e Business Intelligence: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/tecnologia",
    "Tecnologia para Empresas",
    "Tecnologia para Empresas: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/solucoes-sob-medida",
    "Soluções Digitais Sob Medida",
    "Soluções Digitais Sob Medida: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ],
  [
    "/solucoes/retencao",
    "Retenção de Clientes",
    "Retenção de Clientes: conheça a solução da Figueira Marketing para integrar marketing, vendas e tecnologia."
  ]
];
const origin='https://www.figueiramarketing.com.br';
const base=await readFile('dist/index.html','utf8');
const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
for(const [path,name,description] of routes){
 const title=name+' | Figueira Marketing';const url=origin+path;
 let html=base.replace(/<title>[\s\S]*?<\/title>/i,'<title>'+esc(title)+'</title>');
 for(const [attr,key,value] of [['name','description',description],['property','og:title',title],['property','og:description',description],['name','twitter:title',title],['name','twitter:description',description],['property','og:url',url],['property','og:site_name','Figueira Marketing']]){const tag='<meta '+attr+'="'+key+'" content="'+esc(value)+'" />';const re=new RegExp('<meta\\s+'+attr+'="'+key+'"[^>]*>','i');html=re.test(html)?html.replace(re,tag):html.replace('</head>',tag+'\n</head>');}
 html=html.replace(/<link\s+rel="canonical"[^>]*>/gi,'').replace('</head>','<link rel="canonical" href="'+url+'" />\n</head>');
 html=html.replace('<head>', '<head>\n'+"<script>\nwindow.dataLayer=window.dataLayer||[];\nwindow.gtag=function(){window.dataLayer.push(arguments);};\nwindow.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});\nwindow.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});\n</script>\n<script async id=\"figueira-gtm\" src=\"https://www.googletagmanager.com/gtm.js?id=GTM-MSTLCC2W\"></script>");
 const file=path==='/'?'dist/index.html':join('dist',path.slice(1)+'.html');await mkdir(dirname(file),{recursive:true});await writeFile(file,html);
}
console.log('[figueira-seo] '+routes.length+' institutional HTML routes');
