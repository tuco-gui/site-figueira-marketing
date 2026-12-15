# Admin padrao de blog (igual ao da Consult)

Painel `/admin` React, o MESMO da Consult (abas Insights, Blog, Search Console, Analytics, Google Ads, Indexacao,
Posts Social, Usuarios, Leads; radar de tendencias; Gerar por tema; fila de temas; fontes confiaveis;
Otimizar com SEO; Revisar com IA; Salvar rascunho). Muda so o TEMA. E o padrao de todos os sites que a Figueira fizer.

## Como e feito (nada e escrito a mao)

| Camada | Onde | Origem |
|---|---|---|
| Front | `src/admin/**`, `src/figueira-admin-main.jsx`, `admin.html` | copia do admin ATUAL da Consult + tema (`scripts/admin-padrao-theme.py`) |
| Backend | `server/figueira-admin/**` (12 acoes) | copia de `api/consult/*` da Consult + tema (`scripts/admin-padrao-patch.py`) |
| Funcao serverless | `api/figueira-admin.js` (UMA so) | despacha `/api/figueira-admin/<acao>` (rewrite em `vercel.json`) |
| Dados | Supabase do portal (`docs/blog-engine/admin-padrao-schema.sql`) | tabelas `site_posts`, `client_users`, `seo_insights`... por `client_id`/`project_id` |
| Armazenamento do autoblog | edge function `figueira-site-autostore` | igual a `consult-autoblog-store` |
| Usuarios | edge function `figueira-admin-users` | igual a `consult-users` |

Os dois scripts partem SEMPRE de `~/consult-cutover/site-consult`. Quando a Consult evoluir o admin, rode os scripts de novo
e o padrao acompanha (revise o diff antes de commitar).

## Limite da Vercel Hobby (12 funcoes)

Os 12 handlers da Consult ficam atras de uma unica funcao (`api/figueira-admin.js` -> `server/figueira-admin/dispatch.js`).
Contagem atual: api/consult 6 + api/institutional 4 + api/meta 1 + api/figueira-admin 1 = **12**.

## Instanciar para um NOVO cliente (passo a passo)

1. **Banco (portal)**: copie `admin-padrao-schema.sql`, troque os dois UUIDs (client e project), nome/slug e rode no portal.
   Insira o par em `site_admin_scopes` (as funcoes `site_posts_can_read/write` usam esse registro). As tabelas ja existem; so entram linhas.
2. **Config do backend**: `server/figueira-admin/site-config.js` (ids, nome, dominio, `searchConsoleDomain`, `ga4PropertyId`,
   `adsCustomerId`, `topics`/`nicheTerms`/`newsTerms` do nicho, `defaultSourceHosts`, `editorialBrief`).
3. **Config do front**: `scripts/admin-padrao-templates/consultAdminProject.js` (mesmos ids), cabecalho em
   `ConsultAdminSiteShell.jsx` (logo e menu), `admin.html` (titulo), cores em `COLORS` e categorias em `SPECIFIC` de `admin-padrao-theme.py`.
4. **Edge functions**: copie `supabase/functions/figueira-*` trocando CLIENT/PROJECT e origens permitidas. O hash do
   segredo do autoblog (`HASH`) e o SHA-256 de `FIGUEIRA_BLOG_CRON_SECRET`; deploy pelo painel/API do Supabase.
5. **Bucket**: `<cliente>-social` (publico) para imagens sociais/capas, com a politica de escrita do esquema.
6. **Vercel**: variaveis (abaixo), `vercel.json` (rewrite `/admin` -> `/admin.html`, header noindex, cron do autoblog `0 12 * * 1,3,5`).
7. **Usuarios**: convide pela aba Usuarios (papel `manager` = administrador do cliente; `owner` = proprietario; `viewer` = leitura).
   Equipe da Figueira entra por `profiles.platform_role` = admin/staff.
8. **Teste**: login com um usuario QA, percorra todas as abas e botoes (roteiro em `pw/` da sessao de 15/12/2026) e compare com a Consult.

## Variaveis de ambiente

| Variavel | Uso | Escopo |
|---|---|---|
| `VITE_ADMIN_SUPABASE_URL`, `VITE_ADMIN_SUPABASE_PUBLISHABLE_KEY` | front: Supabase do portal (chave publica) | build (todos) |
| `FIGUEIRA_PORTAL_ANON_KEY` | backend: valida sessao e le dados com a chave publica | Production + Preview |
| `GEMINI_API_KEY` (ou `FIGUEIRA_BLOG_GEMINI_API_KEY`), `FIGUEIRA_BLOG_GEMINI_MODEL` (`gemini-3.5-flash`) | IA editorial (texto/SEO/revisao) e imagem (`FIGUEIRA_BLOG_IMAGE_MODEL`) | Production + Preview |
| `FIGUEIRA_BLOG_CRON_SECRET` | segredo do autoblog (cron e edge function) | Production + Preview |
| `FIGUEIRA_BLOG_AUTOMATION_ENABLED` | `true` liga o cron automatico (sempre grava em revisao) | Production |
| `CRON_SECRET` | segredo que a Vercel envia no cron (GET) | Production |
| `FIGUEIRA_INTEGRATIONS_API_URL`, `FIGUEIRA_INTEGRATIONS_API_KEY` | gateway de Search Console / GA4 / Ads | Production (ver pendencias) |
| `FIGUEIRA_ADMIN_SUPABASE_URL` / `_PUBLISHABLE_KEY` / `_SERVICE_ROLE_KEY` | opcionais; sobrescrevem o portal padrao | opcional |
| `FIGUEIRA_BLOG_SOURCE=legacy` | blog PUBLICO volta a ler a tabela antiga | rollback |

Atencao: o ambiente da Vercel tambem tem `SUPABASE_*`/`VITE_SUPABASE_*` do Supabase da CONSULT (outro projeto). O admin padrao
NAO os usa; nunca aponte o admin de um cliente para o banco de outro.

## Fontes sem credencial

Se Search Console / GA4 / Ads nao estiverem conectados, a aba abre igual e mostra o estado "fonte indisponivel" (nunca dado inventado).

## Reversao

- Git: a branch e aditiva; `git revert` dos commits ou nao promover. `/blog/editor` antigo continua no codigo (so redireciona para `/admin`).
- Blog publico: `FIGUEIRA_BLOG_SOURCE=legacy` (sem deploy novo se redeployar) volta a tabela antiga.
- Banco: `docs/blog-engine/admin-padrao-rollback.sql` (remove client/project Figueira, tabelas novas e politicas; a tabela antiga nunca foi alterada).
