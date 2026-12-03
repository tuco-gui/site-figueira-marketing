-- Preparação de migração. Alvo exclusivo: portal institucional jinhjdvrjvmammumbacz.
-- Não execute em projetos de clientes. Aplicar somente após aprovação.
begin;
create table public.figueira_institutional_blog_posts (
 id uuid primary key default gen_random_uuid(),
 slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=110),
 title text not null check(length(title) between 1 and 180),
 excerpt text not null check(length(excerpt) between 1 and 700),
 content_markdown text not null check(length(content_markdown) between 100 and 30000),
 category text not null,
 seo_title text not null check(length(seo_title) between 1 and 60),
 seo_description text not null check(length(seo_description) between 1 and 160),
 keywords text[] not null default '{}',
 tags text[] not null default '{}',
 source_term text not null default '',
 source_type text not null default 'editorial' check(source_type in ('editorial','google_ads','search_console')),
 status text not null default 'draft' check(status in ('draft','review','published')),
 published_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((status='published')=(published_at is not null))
);
alter table public.figueira_institutional_blog_posts enable row level security;
revoke all on public.figueira_institutional_blog_posts from public,anon,authenticated;
grant select (id,slug,title,excerpt,content_markdown,category,seo_title,seo_description,keywords,tags,status,published_at,updated_at) on public.figueira_institutional_blog_posts to anon;
grant select on public.figueira_institutional_blog_posts to authenticated;
grant insert,update on public.figueira_institutional_blog_posts to authenticated;
grant select,insert on public.figueira_institutional_blog_posts to service_role;
create policy institutional_blog_public on public.figueira_institutional_blog_posts for select to anon using (status='published');
create policy institutional_blog_read_internal on public.figueira_institutional_blog_posts for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.platform_role in ('admin','staff') and p.is_active is true and p.must_change_password is not true)
);
create policy institutional_blog_insert_draft on public.figueira_institutional_blog_posts for insert to authenticated with check (
 status in ('draft','review') and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.platform_role in ('admin','staff') and p.is_active is true and p.must_change_password is not true)
);
create policy institutional_blog_staff_edit on public.figueira_institutional_blog_posts for update to authenticated using (
 status in ('draft','review') and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.platform_role='staff' and p.is_active is true and p.must_change_password is not true)
) with check (
 status in ('draft','review') and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.platform_role='staff' and p.is_active is true and p.must_change_password is not true)
);
create policy institutional_blog_admin_edit on public.figueira_institutional_blog_posts for update to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.platform_role='admin' and p.is_active is true and p.must_change_password is not true)
) with check (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.platform_role='admin' and p.is_active is true and p.must_change_password is not true)
);
create unique index figueira_blog_measured_term_idx on public.figueira_institutional_blog_posts (source_type,source_term) where source_type in ('google_ads','search_console') and source_term<>'';
create index figueira_blog_published_date_idx on public.figueira_institutional_blog_posts (published_at desc) where status='published';
commit;
