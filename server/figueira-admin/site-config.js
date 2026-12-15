// Configuracao da instancia do ADMIN PADRAO (hoje: Figueira Marketing).
// Para um novo cliente: copie este arquivo e troque ids, nomes, dominio, fontes e nicho (ver docs/blog-engine/ADMIN-PADRAO.md).
export const SITE = Object.freeze({
  clientId: '5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11',
  projectId: '9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733',
  name: 'Figueira Marketing',
  short: 'Figueira',
  company: 'Figueira Marketing, assessoria brasileira de marketing, vendas e tecnologia',
  origin: 'https://www.figueiramarketing.com.br',
  siteUrl: 'https://www.figueiramarketing.com.br/',
  searchConsoleDomain: 'sc-domain:figueiramarketing.com.br',
  hosts: ['figueiramarketing.com.br', 'www.figueiramarketing.com.br'],
  webOrigins: ['https://figueiramarketing.com.br', 'https://www.figueiramarketing.com.br'],
  // Previews da Vercel deste projeto (nunca de outros projetos)
  previewOrigin: /^https:\/\/site-figueira-marketing[a-z0-9-]*\.vercel\.app$/,
  ga4PropertyId: '566333439',
  adsCustomerId: '9927463988',
  defaultAuthor: 'Figueira Marketing',
  defaultCategory: 'Growth Marketing',
  ogImage: 'https://www.figueiramarketing.com.br/figueira-blog/logo.png',
  userAgent: 'FigueiraContentRadar/1.0 (+https://www.figueiramarketing.com.br)',
  ctaName: 'Figueira',
  defaultSourceHosts: ['gov.br', 'support.google.com', 'developers.google.com', 'developers.facebook.com', 'business.facebook.com'],
  officialPortals: 'gov.br, support.google.com, developers.google.com',
  editorialBrief: 'Público: empresários, gestores e lideranças comerciais brasileiras. Método V3: base estratégica, motores de demanda, engajamento, receita e expansão; ciclo científico; sistemas transversais. Lucro é fruto, não raiz. Verdade, serviço, excelência, diligência, honra, mordomia e legado. Nenhuma promessa sem sustentação. Escala é consequência da validação. Fé é fundamento, não pressão comercial.',
  nicheLabel: 'marketing, vendas, growth, SEO, mídia paga, CRM, automação e IA aplicadas a negócios, dados e gestão',
  // Nicho aceito pelos guardas de tema (equivalente ao "allowedTopics" da Consult)
  topics: /marketing|growth|seo|search console|google ads|meta ads|tr[aá]fego|an[uú]ncio|m[ií]dia|crm|funil|vendas?|comercial|lead|automa[cç]|intelig[eê]ncia artificial|agentes? de ia|chatbot|analytics|tag manager|dados|bi\b|cac\b|ltv\b|roas\b|roi\b|landing page|site|convers[aã]o|posicionamento|reten[cç]|neg[oó]cio|gest[aã]o|crescimento|prop[oó]sito|whatsapp|instagram|conte[uú]do|copy|branding|marca|prospec[cç]|atendimento|e-?commerce/i,
  // Palavra que, junto com outra em comum, indica o mesmo assunto reescrito
  coreTerms: ['seo', 'trafego', 'crm', 'funil', 'growth', 'automacao', 'whatsapp', 'instagram', 'analytics', 'ads', 'landing', 'branding', 'copywriting', 'conversao', 'leads'],
  stopTerms: /^(figueira|figueira marketing|marketing|marketing digital|vendas|site|empresa|negocio|gestao|dados|conteudo)$/i,
  noiseTerms: /vagas?\b|sele..o|concurso|processo seletivo|curso de|inaugura|guia de carreiras|simulad[ao]|premiad[ao]|faculdade|c.mpus|bbb|futebol|novela|hor.scopo/i,
  priorityTerms: /vendas|crm|funil|google ads|meta ads|seo|intelig[eê]ncia artificial|automa[cç]/i,
  newsTerms: [
    'marketing digital para empresas',
    'growth marketing e vendas B2B',
    'Google Ads e Meta Ads tráfego pago',
    'SEO e Google Search Console',
    'CRM e automação comercial',
    'inteligência artificial para empresas e agentes de IA',
    'funil de vendas e gestão comercial',
  ],
  nicheTerms: [
    'marketing', 'growth', 'seo', 'google ads', 'meta ads', 'trafego pago', 'crm', 'funil de vendas', 'automacao',
    'inteligencia artificial', 'agentes de ia', 'chatbot', 'vendas b2b', 'landing page', 'search console', 'analytics',
    'instagram', 'whatsapp business', 'branding', 'copywriting', 'conversao', 'lead', 'e-commerce', 'ecommerce', 'branding',
  ],
})

// Supabase do portal institucional (nunca o do cliente Consult, que tambem existe no ambiente da Vercel).
export const supabaseUrl = () => String(process.env.FIGUEIRA_ADMIN_SUPABASE_URL || 'https://jinhjdvrjvmammumbacz.supabase.co').replace(/\/$/, '')
export const supabaseKey = () => process.env.FIGUEIRA_ADMIN_SUPABASE_PUBLISHABLE_KEY || process.env.FIGUEIRA_PORTAL_ANON_KEY || ''
export const supabaseServiceKey = () => process.env.FIGUEIRA_ADMIN_SUPABASE_SERVICE_ROLE_KEY || ''
