import {renderInstitutionalPages} from './institutional-seo/build.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
const routes=[
  ["/stack-digital/kommo","Kommo CRM | Implantação e automação comercial","Conheça as soluções da Figueira para implantação de Kommo CRM, WhatsApp, integrações e organização comercial."],
  ["/stack-digital/pipefy","Pipefy | Processos e automações","Conheça as soluções da Figueira para organização de processos, workflows e automações com Pipefy."],
  ["/stack-digital/zoho","Zoho | CRM e gestão integrada","Conheça as soluções da Figueira para CRM, gestão de processos e integração de ferramentas com Zoho."],
  ["/stack-digital/hostinger","Hostinger | Infraestrutura digital e sites","Conheça as soluções da Figueira para hospedagem, sites e infraestrutura digital com Hostinger."],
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
const base=(await readFile('dist/index.html','utf8'))
 .replace(/<script[^>]*src="\/consult\/[^"]+"[^>]*><\/script>/gi,'')
 .replace(/<link[^>]*href="\/consult\/[^"]+"[^>]*>/gi,'');
const brandLogo=origin+'/figueira-blog/logo.png';
const socialImage='https://media.base44.com/images/public/6a35d36fce43a708f39a8f2e/23fdd92b2_generated_7fd24c53.png';
const rendered=await renderInstitutionalPages();
const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
for(const [path,name,description] of routes){
 const title=name+' | Figueira Marketing';const url=origin+path;
 let html=base.replace(/<title>[\s\S]*?<\/title>/i,'<title>'+esc(title)+'</title>');
 for(const [attr,key,value] of [['name','description',description],['property','og:title',title],['property','og:description',description],['name','twitter:title',title],['name','twitter:description',description],['property','og:url',url],['property','og:site_name','Figueira Marketing'],['property','og:locale','pt_BR'],['property','og:image',socialImage],['property','og:image:alt','Figueira Marketing: operação de marketing, vendas e dados'],['name','twitter:image',socialImage],['name','twitter:image:alt','Figueira Marketing: operação de marketing, vendas e dados']]){const tag='<meta '+attr+'="'+key+'" content="'+esc(value)+'" />';const re=new RegExp('<meta\\s+'+attr+'="'+key+'"[^>]*>','i');html=re.test(html)?html.replace(re,tag):html.replace('</head>',tag+'\n</head>');}
 html=html.replace(/<link\s+rel="canonical"[^>]*>/gi,'').replace('</head>','<link rel="canonical" href="'+url+'" />\n</head>');
 html=html.replace('<head>','<head>\n<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n<script src="/figueira-consent.js"></script>');
 if(!rendered[path])throw Error('Missing institutional content: '+path);
 const root='<div id="root"></div>';
 if(!html.includes(root))throw Error('Missing root in institutional HTML');
 html=html.replace(root,()=>'<div id="root">'+rendered[path]+'</div>');
 const organization={'@context':'https://schema.org','@type':'Organization','@id':origin+'/#organization',name:'Figueira Marketing',url:origin+'/',logo:brandLogo,email:'contato@figueiramarketing.com.br',telephone:'+5511951783049',contactPoint:{'@type':'ContactPoint',contactType:'atendimento comercial',telephone:'+5511951783049',email:'contato@figueiramarketing.com.br',availableLanguage:'Portuguese',areaServed:'BR'},areaServed:{'@type':'Country',name:'Brasil'},description:'Assessoria de marketing, vendas e tecnologia.'};
 const webpage={'@context':'https://schema.org','@type':'WebPage','@id':url+'#webpage',url,name:title,description,inLanguage:'pt-BR',publisher:{'@id':organization['@id']}};
 const schema=path==='/'?[organization,webpage]:[organization,webpage,{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:origin+'/'},{'@type':'ListItem',position:2,name,item:url}]}];
 if(path.startsWith('/solucoes/'))schema.push({'@context':'https://schema.org','@type':'Service','@id':url+'#service',name,description,url,provider:{'@id':organization['@id']},areaServed:organization.areaServed});
 html=html.replace('</head>',()=>'<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>\n</head>');
 if(!html.includes('property="og:image"')||!html.includes('name="twitter:image"')||(html.match(/rel="canonical"/g)||[]).length!==1)throw Error('SEO gate failed: '+path);
 const file=path==='/'?'dist/index.html':join('dist',path.slice(1)+'.html');await mkdir(dirname(file),{recursive:true});await writeFile(file,html);
}
console.log('[figueira-seo] '+routes.length+' institutional HTML routes');
