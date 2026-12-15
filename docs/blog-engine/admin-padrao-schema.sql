-- ADMIN PADRAO (igual ao da Consult) no portal institucional (projeto jinhjdvrjvmammumbacz).
-- So ACRESCIMO: novas tabelas/funcoes/politicas e novas linhas (client + project da Figueira).
-- Nada existente e alterado ou apagado. Reversao: docs/blog-engine/admin-padrao-rollback.sql
begin;

-- 1) Cliente e projeto do site da Figueira (instancia do padrao)
insert into public.clients (id, name, slug, status, website_url)
select '5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11','Figueira Marketing','figueira','active','https://www.figueiramarketing.com.br'
where not exists (select 1 from public.clients where slug='figueira');
insert into public.projects (id, client_id, name, slug, project_type, status, summary)
select '9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733', c.id, 'Projeto Figueira Site', 'figueira-site-growth', 'Site + SEO + Conteudo', 'in_progress',
 'Site institucional da Figueira Marketing com o admin padrao de blog (igual ao da Consult).'
from public.clients c where c.slug='figueira'
on conflict (id) do nothing;

-- 2) Registro das instancias do admin padrao (cada novo cliente entra aqui)
create table if not exists public.site_admin_scopes (
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, project_id)
);
alter table public.site_admin_scopes enable row level security;
drop policy if exists site_admin_scopes_read on public.site_admin_scopes;
create policy site_admin_scopes_read on public.site_admin_scopes for select to authenticated using (true);
insert into public.site_admin_scopes (client_id, project_id)
select c.id, p.id from public.clients c join public.projects p on p.client_id=c.id where c.slug='figueira' and p.slug='figueira-site-growth'
on conflict do nothing;

-- 3) Funcoes de permissao (mesma logica da Consult; o escopo vem do registro acima)
create or replace function public.site_posts_is_internal() returns boolean language sql stable security definer set search_path to 'public' as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active=true and p.platform_role in ('admin','staff'));
$$;
create or replace function public.site_posts_can_read(p_client_id uuid, p_project_id uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
 select public.site_posts_is_internal() or exists(
  select 1 from public.client_users cu join public.site_admin_scopes s on s.client_id=cu.client_id and s.project_id=p_project_id
  where cu.user_id=auth.uid() and cu.client_id=p_client_id and cu.is_active=true);
$$;
create or replace function public.site_posts_can_write(p_client_id uuid, p_project_id uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
 select public.site_posts_is_internal() or exists(
  select 1 from public.client_users cu join public.site_admin_scopes s on s.client_id=cu.client_id and s.project_id=p_project_id
  where cu.user_id=auth.uid() and cu.client_id=p_client_id and cu.role in ('owner','manager') and cu.is_active=true);
$$;

-- 4) Politicas adicionais em site_posts (as existentes ficam como estao)
drop policy if exists site_posts_select_scoped on public.site_posts;
create policy site_posts_select_scoped on public.site_posts for select to authenticated using (public.site_posts_can_read(client_id, project_id));
drop policy if exists site_posts_insert_scoped on public.site_posts;
create policy site_posts_insert_scoped on public.site_posts for insert to authenticated with check (public.site_posts_can_write(client_id, project_id));
drop policy if exists site_posts_update_scoped on public.site_posts;
create policy site_posts_update_scoped on public.site_posts for update to authenticated using (public.site_posts_can_write(client_id, project_id)) with check (public.site_posts_can_write(client_id, project_id));
drop policy if exists site_posts_delete_scoped on public.site_posts;
create policy site_posts_delete_scoped on public.site_posts for delete to authenticated using (public.site_posts_can_write(client_id, project_id));
drop policy if exists admin_padrao_memberships_manager_select on public.client_users;
create policy admin_padrao_memberships_manager_select on public.client_users for select to authenticated using (exists(select 1 from public.site_admin_scopes s where s.client_id=client_users.client_id and public.site_posts_can_write(s.client_id, s.project_id)));

-- 5) Tabelas do admin padrao que a Consult usa e o portal ainda nao tinha
create table if not exists public.site_post_retirements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  redirect_to text check (redirect_to is null or (redirect_to like '/blog%' and redirect_to not like '//%')),
  retired_at timestamptz not null default now(),
  retired_by uuid default auth.uid(),
  unique (client_id, project_id, slug)
);
create table if not exists public.seo_insights (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  source text not null, title text not null, summary text, evidence jsonb not null default '{}'::jsonb,
  priority text not null default 'medium', status text not null default 'open', recommended_action text,
  article_brief jsonb not null default '{}'::jsonb, generated_post_id uuid, period_start date, period_end date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists seo_insights_scope_status_idx on public.seo_insights (client_id, project_id, status, created_at desc);
create table if not exists public.ads_recommendations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  term text not null, campaign text, action text not null, priority text not null default 'medium', reason text,
  evidence jsonb not null default '{}'::jsonb, status text not null default 'open', period_start date, period_end date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists ads_recommendations_scope_status_idx on public.ads_recommendations (client_id, project_id, status, created_at desc);
create table if not exists public.indexing_inspections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  url text not null, verdict text, coverage_state text, indexing_state text, robots_txt_state text, page_fetch_state text,
  google_canonical text, user_canonical text, inspection jsonb not null default '{}'::jsonb, request_status text,
  checked_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create index if not exists indexing_inspections_scope_url_idx on public.indexing_inspections (client_id, project_id, url, checked_at desc);
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  blog_post_id uuid, platform text not null default 'instagram', theme text, caption text,
  slides jsonb not null default '[]'::jsonb, image_urls jsonb not null default '[]'::jsonb, status text not null default 'draft',
  scheduled_at timestamptz, published_at timestamptz, created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists social_posts_scope_created_idx on public.social_posts (client_id, project_id, created_at desc);

do $$ declare t text; begin
 foreach t in array array['site_post_retirements','seo_insights','ads_recommendations','indexing_inspections','social_posts'] loop
  execute format('alter table public.%I enable row level security', t);
 end loop;
end $$;
drop policy if exists admin_padrao_seo_insights_admin on public.seo_insights;
create policy admin_padrao_seo_insights_admin on public.seo_insights for all to authenticated using (public.site_posts_is_internal()) with check (public.site_posts_is_internal());
drop policy if exists admin_padrao_ads_recommendations_admin on public.ads_recommendations;
create policy admin_padrao_ads_recommendations_admin on public.ads_recommendations for all to authenticated using (public.site_posts_is_internal()) with check (public.site_posts_is_internal());
drop policy if exists admin_padrao_indexing_admin on public.indexing_inspections;
create policy admin_padrao_indexing_admin on public.indexing_inspections for all to authenticated using (public.site_posts_is_internal()) with check (public.site_posts_is_internal());
drop policy if exists admin_padrao_social_posts_admin on public.social_posts;
create policy admin_padrao_social_posts_admin on public.social_posts for all to authenticated using (public.site_posts_is_internal()) with check (public.site_posts_is_internal());
drop policy if exists admin_padrao_social_read on public.social_posts;
create policy admin_padrao_social_read on public.social_posts for select to authenticated using (public.site_posts_can_write(client_id, project_id));
drop policy if exists admin_padrao_social_insert on public.social_posts;
create policy admin_padrao_social_insert on public.social_posts for insert to authenticated with check (public.site_posts_can_write(client_id, project_id));
drop policy if exists admin_padrao_social_update on public.social_posts;
create policy admin_padrao_social_update on public.social_posts for update to authenticated using (public.site_posts_can_write(client_id, project_id)) with check (public.site_posts_can_write(client_id, project_id));
drop policy if exists admin_padrao_social_delete on public.social_posts;
create policy admin_padrao_social_delete on public.social_posts for delete to authenticated using (public.site_posts_can_write(client_id, project_id));
drop policy if exists site_post_retirements_public_read on public.site_post_retirements;
create policy site_post_retirements_public_read on public.site_post_retirements for select to anon, authenticated using (true);
drop policy if exists site_post_retirements_insert_scoped on public.site_post_retirements;
create policy site_post_retirements_insert_scoped on public.site_post_retirements for insert to authenticated with check (public.site_posts_can_write(client_id, project_id));
drop policy if exists site_post_retirements_update_scoped on public.site_post_retirements;
create policy site_post_retirements_update_scoped on public.site_post_retirements for update to authenticated using (public.site_posts_can_write(client_id, project_id)) with check (public.site_posts_can_write(client_id, project_id));
drop policy if exists site_post_retirements_delete_scoped on public.site_post_retirements;
create policy site_post_retirements_delete_scoped on public.site_post_retirements for delete to authenticated using (public.site_posts_can_write(client_id, project_id));
do $$ declare t text; begin
 foreach t in array array['site_post_retirements','seo_insights','ads_recommendations','indexing_inspections','social_posts'] loop
  execute format('drop policy if exists %I on public.%I', t||'_require_first_access_password_change', t);
  execute format('create policy %I on public.%I as restrictive for all to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active=true and p.must_change_password=false)) with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active=true and p.must_change_password=false))', t||'_require_first_access_password_change', t);
 end loop;
end $$;

-- 6) Bucket publico das imagens sociais da Figueira
insert into storage.buckets (id, name, public) values ('figueira-social','figueira-social',true) on conflict (id) do nothing;
drop policy if exists figueira_social_write on storage.objects;
create policy figueira_social_write on storage.objects for insert to authenticated with check (bucket_id='figueira-social' and public.site_posts_can_write('5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11'::uuid,'9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733'::uuid));
drop policy if exists figueira_social_read on storage.objects;
create policy figueira_social_read on storage.objects for select to anon, authenticated using (bucket_id='figueira-social');

-- 7) Quem ja era editor ativo do blog institucional vira proprietario do cliente Figueira
insert into public.client_users (client_id, user_id, role, is_active)
select '5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11', e.user_id, 'owner', true
from public.figueira_institutional_blog_editors e join public.profiles p on p.id=e.user_id where e.active
on conflict (client_id, user_id) do nothing;

-- 8) Copia dos posts do blog institucional para site_posts (a tabela antiga NAO e alterada)
insert into public.site_posts (client_id, project_id, slug, status, title, excerpt, content_markdown, category, seo_title, seo_description, is_public, published_at, metadata, created_at, updated_at, author)
select '5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11','9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733', o.slug, o.status, o.title, o.excerpt, o.content_markdown, o.category, o.seo_title, o.seo_description,
 (o.status='published'), o.published_at,
 jsonb_build_object('keywords', to_jsonb(o.keywords), 'tags', to_jsonb(o.tags), 'source_term', o.source_term, 'source_type', o.source_type, 'legacy_table','figueira_institutional_blog_posts','legacy_id',o.id),
 o.created_at, o.updated_at, 'Figueira Marketing'
from public.figueira_institutional_blog_posts o
on conflict (client_id, slug) do nothing;
commit;
