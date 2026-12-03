export const figueiraBlog = Object.freeze({
  scope:'INSTITUCIONAL', name:'Figueira Marketing', tagline:'Propósito & Performance',
  origin:'https://www.figueiramarketing.com.br',
  portalOrigin:'https://jinhjdvrjvmammumbacz.supabase.co',
  table:'figueira_institutional_blog_posts',
  portalKeyEnv:'FIGUEIRA_PORTAL_ANON_KEY',
  blogPath:'/blog', adminPath:'/admin/blog', contactPath:'/contato',
  searchConsoleSite:'sc-domain:figueiramarketing.com.br',
  adsCustomerId:'9927463988', ga4PropertyId:'566333439',
  ga4MeasurementId:'G-SHF8RND8CG', gtmId:'GTM-MSTLCC2W',
  consentKey:'figueira-analytics-consent', brandColor:'#C4191F',
  logo:'/figueira-blog/logo.png',
  editorialBrief:'Assessoria de marketing, vendas e tecnologia. Público: empresários, gestores e lideranças comerciais brasileiras. Método V3: base estratégica, motores de demanda, engajamento, receita e expansão; ciclo científico; sistemas transversais. Lucro é fruto, não raiz. Verdade, serviço, excelência, diligência, honra, mordomia e legado. Nenhuma promessa sem sustentação. Escala é consequência da validação. Fé é fundamento, não pressão comercial.',
  categories:[
    {name:'Growth Marketing', service:'/solucoes/estrategia-growth', topics:['Como montar uma estratégia de growth marketing para pequenas empresas','CAC, LTV e margem: como escolher prioridades de crescimento','Marketing e vendas: como identificar o gargalo antes de investir']},
    {name:'SEO e Sites', service:'/solucoes/paginas-conversao', topics:['SEO para empresas: como transformar um site institucional em um canal de aquisição','Como avaliar uma landing page antes de investir em tráfego','Google Search Console: como usar dados orgânicos para criar pautas']},
    {name:'Mídia Paga', service:'/solucoes/midia-paga', topics:['Google Ads ou Meta Ads: como escolher conforme a intenção de compra','Como calcular o custo por lead qualificado sem confundir clique com venda','Como medir conversões do Google Ads com GA4 e Tag Manager']},
    {name:'CRM e Vendas', service:'/solucoes/crm', topics:['Como estruturar um funil de vendas e acompanhar oportunidades no CRM','SDR e BDR: diferenças e como organizar a operação comercial','Por que leads não viram vendas: diagnóstico do atendimento comercial']},
    {name:'Automação e IA', service:'/solucoes/automacoes', topics:['Como automatizar atendimento comercial sem perder a qualidade do serviço','Agentes de IA para empresas: quando usar e como avaliar riscos','Como integrar CRM, WhatsApp e automação com governança']},
    {name:'Dados e BI', service:'/solucoes/dados-bi', topics:['GA4, CRM e mídia paga: como reconciliar resultados de marketing','Como construir indicadores que orientam decisões de marketing e vendas','ROAS, MER e ROI: diferenças e limites de cada indicador']},
    {name:'Gestão e Propósito', service:'/solucoes/gestao', topics:['Como construir crescimento sustentável sem sacrificar margem e reputação','Marketing com princípios: como vender mais servindo melhor','Como transformar metas em hipóteses e experimentos de negócio']},
  ],
  topicPattern:/marketing|growth|seo|search console|google ads|meta ads|tr[aá]fego|an[uú]ncio|m[ií]dia|crm|funil|vendas?|comercial|lead|automa[cç]|intelig[eê]ncia artificial|agentes? de ia|chatbot|analytics|tag manager|dados|bi\b|cac\b|ltv\b|roas\b|roi\b|landing page|site|convers[aã]o|posicionamento|reten[cç]|neg[oó]cio|gest[aã]o|crescimento|prop[oó]sito/i
});
