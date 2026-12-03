-- Migração incremental aplicada em 03/12/2026 somente no portal institucional.
create table public.figueira_institutional_blog_editors (user_id uuid primary key references auth.users(id) on delete cascade, role text not null check(role in ('admin','staff')), active boolean not null default true);
alter table public.figueira_institutional_blog_editors enable row level security;
revoke all on public.figueira_institutional_blog_editors from public,anon,authenticated;
grant select on public.figueira_institutional_blog_editors to authenticated;
grant select,insert,update on public.figueira_institutional_blog_editors to service_role;
create policy blog_editor_own on public.figueira_institutional_blog_editors for select to authenticated using(user_id=(select auth.uid()) and active);
-- Provisionamento de administradores: somente por operação institucional aprovada.
alter policy institutional_blog_read_internal on public.figueira_institutional_blog_posts using (exists(select 1 from public.figueira_institutional_blog_editors e where e.user_id=(select auth.uid()) and e.active));
alter policy institutional_blog_insert_draft on public.figueira_institutional_blog_posts with check(status in ('draft','review') and exists(select 1 from public.figueira_institutional_blog_editors e where e.user_id=(select auth.uid()) and e.active));
alter policy institutional_blog_staff_edit on public.figueira_institutional_blog_posts using(status in ('draft','review') and exists(select 1 from public.figueira_institutional_blog_editors e where e.user_id=(select auth.uid()) and e.active and e.role='staff')) with check(status in ('draft','review') and exists(select 1 from public.figueira_institutional_blog_editors e where e.user_id=(select auth.uid()) and e.active and e.role='staff'));
alter policy institutional_blog_admin_edit on public.figueira_institutional_blog_posts using(exists(select 1 from public.figueira_institutional_blog_editors e where e.user_id=(select auth.uid()) and e.active and e.role='admin')) with check(exists(select 1 from public.figueira_institutional_blog_editors e where e.user_id=(select auth.uid()) and e.active and e.role='admin'));
