create table public.figueira_institutional_blog_metrics (id text primary key check(id='latest'), captured_at timestamptz not null default now(), payload jsonb not null check(jsonb_typeof(payload)='object'));
alter table public.figueira_institutional_blog_metrics enable row level security;
revoke all on public.figueira_institutional_blog_metrics from public,anon,authenticated;
grant select on public.figueira_institutional_blog_metrics to authenticated;
grant select,insert,update on public.figueira_institutional_blog_metrics to service_role;
create policy institutional_blog_metrics_read on public.figueira_institutional_blog_metrics for select to authenticated using(exists(select 1 from public.figueira_institutional_blog_editors e where e.user_id=(select auth.uid()) and e.active));
