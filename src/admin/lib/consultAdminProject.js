// INSTANCIA DO ADMIN PADRAO: Figueira Marketing. Para outro cliente, troque os ids e os textos (docs/blog-engine/ADMIN-PADRAO.md).
export const CONSULT_PROJECT = {
  clientId: '5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11',
  projectId: '9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733',
  clientSlug: 'figueira',
  clientName: 'Figueira Marketing',
  projectSlug: 'figueira-site-growth',
  projectName: 'Projeto Figueira Site',
  siteBasePath: '',
  blogBasePath: '/blog',
  portalUrl: 'https://www.figueiramarketing.com.br',
  homologationUrl: 'https://www.figueiramarketing.com.br',
  reports: { location: 'client_portal', private: true, source: 'client_reports' },
  content: { blogEnabled: true, provider: 'supabase_site_posts', publicTable: 'site_posts', fallback: 'local_seed' },
}

export function getConsultBasePath() {
  return CONSULT_PROJECT.siteBasePath
}

export function consultPath(path = '') {
  const suffix = String(path || '').replace(/^\/+/, '')
  const base = getConsultBasePath()
  return suffix ? `${base}/${suffix}` : (base || '/')
}
