import {renderInstitutionalPages} from './institutional-seo/build.mjs';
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
    "Diagnóstico de marketing e vendas, posicionamento, oferta, funil e plano de ação para priorizar oportunidades de crescimento."
  ],
  [
    "/solucoes/gestao",
    "Gestão de Marketing",
    "Organize o planejamento, a execução e os indicadores do marketing com gestão integrada à operação comercial."
  ],
  [
    "/solucoes/midia-paga",
    "Gestão de Tráfego Pago",
    "Gestão de tráfego pago no Google Ads e Meta Ads, com estratégia, campanhas, criativos, mensuração e otimização."
  ],
  [
    "/solucoes/criativos",
    "Criativos de Marketing",
    "Criação de campanhas, textos, roteiros e peças de performance com hipóteses de teste e análise de resultados."
  ],
  [
    "/solucoes/paginas-conversao",
    "Sites e Landing Pages",
    "Criação e modernização de sites e landing pages com SEO técnico, experiência mobile, conversão e integração com CRM."
  ],
  [
    "/solucoes/crm",
    "CRM e Processo Comercial",
    "Estruture seu CRM, funil de vendas, atendimento, acompanhamento de oportunidades, follow-up e indicadores comerciais."
  ],
  [
    "/solucoes/automacoes",
    "Automação Comercial e de Marketing",
    "Integre marketing, CRM e atendimento com automações de processos comerciais e fluxos de acompanhamento."
  ],
  [
    "/solucoes/agentes-ia",
    "Agentes de Inteligência Artificial",
    "Conheça aplicações de agentes de inteligência artificial em atendimento, marketing e processos empresariais."
  ],
  [
    "/solucoes/dados-bi",
    "Dados e Business Intelligence",
    "Integre dados de marketing e vendas em indicadores, dashboards e análises para orientar decisões empresariais."
  ],
  [
    "/solucoes/tecnologia",
    "Tecnologia para Empresas",
    "Soluções tecnológicas e integrações para conectar ferramentas, processos e operações de marketing e vendas."
  ],
  [
    "/solucoes/solucoes-sob-medida",
    "Soluções Digitais Sob Medida",
    "Desenvolvimento de soluções digitais alinhadas aos processos e às necessidades específicas da sua empresa."
  ],
  [
    "/solucoes/retencao",
    "Retenção de Clientes",
    "Estruture relacionamento, acompanhamento e estratégias de retenção para fortalecer a experiência e a base de clientes."
  ]
];
const origin='https://www.figueiramarketing.com.br';
const base=await readFile('dist/index.html','utf8');
const rendered=await renderInstitutionalPages();
const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
for(const [path,name,description] of routes){
 const title=name+' | Figueira Marketing';const url=origin+path;
 let html=base.replace(/<title>[\s\S]*?<\/title>/i,'<title>'+esc(title)+'</title>');
 for(const [attr,key,value] of [['name','description',description],['property','og:title',title],['property','og:description',description],['name','twitter:title',title],['name','twitter:description',description],['property','og:url',url],['property','og:site_name','Figueira Marketing']]){const tag='<meta '+attr+'="'+key+'" content="'+esc(value)+'" />';const re=new RegExp('<meta\\s+'+attr+'="'+key+'"[^>]*>','i');html=re.test(html)?html.replace(re,tag):html.replace('</head>',tag+'\n</head>');}
 html=html.replace(/<link\s+rel="canonical"[^>]*>/gi,'').replace('</head>','<link rel="canonical" href="'+url+'" />\n</head>');
 html=html.replace('<head>', '<head>\n'+"<script>\nwindow.dataLayer=window.dataLayer||[];\nwindow.gtag=function(){window.dataLayer.push(arguments);};\nwindow.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});\nwindow.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});\n</script>\n<script async id=\"figueira-gtm\" src=\"https://www.googletagmanager.com/gtm.js?id=GTM-MSTLCC2W\"></script>");
 if(!rendered[path])throw Error('Missing institutional content: '+path);
 const root='<div id="root"></div>';
 if(!html.includes(root))throw Error('Missing root in institutional HTML');
 html=html.replace(root,()=>'<div id="root">'+rendered[path]+'</div>');
 const organization={'@context':'https://schema.org','@type':'Organization','@id':origin+'/#organization',name:'Figueira Marketing',url:origin+'/',email:'contato@figueiramarketing.com.br',description:'Assessoria de marketing, vendas e tecnologia.'};
 const webpage={'@context':'https://schema.org','@type':'WebPage','@id':url+'#webpage',url,name:title,description,inLanguage:'pt-BR',publisher:{'@id':organization['@id']}};
 const schema=path==='/'?[organization,webpage]:[organization,webpage,{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:origin+'/'},{'@type':'ListItem',position:2,name,item:url}]}];
 html=html.replace('</head>',()=>'<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>\n</head>');
 const file=path==='/'?'dist/index.html':join('dist',path.slice(1)+'.html');await mkdir(dirname(file),{recursive:true});await writeFile(file,html);
}
console.log('[figueira-seo] '+routes.length+' institutional HTML routes');
