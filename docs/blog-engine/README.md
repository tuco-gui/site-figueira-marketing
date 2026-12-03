# Motor editorial reutilizável — instância institucional Figueira
Referência funcional: site-consult-homologacao, api/consult/{generate-article,seo-gaps,optimize-seo,revise-article,autoblog}.js, consultBlogRepository.js e SitePostsAdmin.jsx. Não copiar registros, chaves, IDs ou conteúdo clínico.
## Operação
- Núcleo em server/blog-engine; configuração institucional separada; adaptadores de dados e IA. Para cada cliente, configurar domínio, identidade, nicho, repositório, autorização e IDs próprios.
- Blog público SSR, filtros, categorias, canonical, OG, BlogPosting, BreadcrumbList, 404 real e sitemap dinâmico. Rotas /blog, /blog/:slug e /blog-sitemap.xml. Painel /admin restrito aos editores autorizados na tabela institucional de permissões.
- Rascunho, revisão, otimização, publicação explicitamente confirmada pelo administrador. Agendamento somente gera conteúdo em revisão; nunca publica.
- Pautas baseadas em lacunas Google Ads e Search Console, separadas de hipóteses editoriais. Sem métricas inventadas.
- GA4 e GTM institucional, consentimento compartilhado, eventos blog_article_view, blog_article_read (75% e 30s), blog_cta_click, blog_category_select, além dos eventos existentes de CTA e rolagem. Sem PII.
## Gate e implantação
1. Autorização explícita de migração e deploy. Aplicar schema.sql somente no portal jinhjdvrjvmammumbacz. Validar RLS e papéis anon, externo, staff, admin.
2. Verificar credenciais autorizadas no registry: FIGUEIRA_PORTAL_ANON_KEY, FIGUEIRA_INTEGRATIONS_API_URL, FIGUEIRA_INTEGRATIONS_API_KEY; FIGUEIRA_BLOG_OPENAI_API_KEY e modelo opcional; FIGUEIRA_BLOG_GOOGLE_ADS_* exclusivos (ver adapters.js). Não copiar credenciais Consult. Ads retornou 403 no diagnóstico de 03/12/2026.
3. Agendamento: provisionar FIGUEIRA_BLOG_CRON_SECRET no servidor e Edge Function, deploy da função com JWT, testar e só então habilitar FIGUEIRA_BLOG_AUTOMATION_ENABLED e agendamento autorizado n8n.
4. Publicar commit no main do site institucional após gate, sem GitHub Actions. Validar produção: desktop/mobile, login real, dados privados, sitemap, HTTP 200/404, consentimento e eventos, preservar Consult e contato. Registrar dimensões GA4 article_slug/article_category e submeter sitemap ao Search Console.
5. Após validação, reconciliar playbook brain/05-processos/SITE-BLOG-E-RELATORIOS.md com implementação e evidências. Não declarar produção ativa antes de verificar.

## Atualização institucional por coleta
A tabela de métricas contém a última coleta real do Gateway institucional, com período e timestamp visíveis no painel. Ads indisponível não equivale a zero demanda. A geração agendada pode operar através de agente autorizado, escrevendo apenas artigos em revisão e sem usar credenciais de clientes. O endpoint de IA síncrona depende de configuração exclusiva do provedor. O layout público é gerado a partir de Navbar/Footer oficiais no build; não há cópia manual do menu.
