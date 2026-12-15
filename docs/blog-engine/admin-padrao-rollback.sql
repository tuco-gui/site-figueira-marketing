-- Reverte admin-padrao-schema.sql (nao toca em nada anterior; complete_first_access ja existia e fica).
begin;
delete from public.site_posts where client_id='5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11';
drop table if exists public.social_posts, public.indexing_inspections, public.ads_recommendations, public.seo_insights, public.site_post_retirements cascade;
drop policy if exists site_posts_select_scoped on public.site_posts;
drop policy if exists site_posts_insert_scoped on public.site_posts;
drop policy if exists site_posts_update_scoped on public.site_posts;
drop policy if exists site_posts_delete_scoped on public.site_posts;
drop policy if exists admin_padrao_memberships_manager_select on public.client_users;
drop policy if exists figueira_social_write on storage.objects;
drop policy if exists figueira_social_read on storage.objects;
delete from storage.objects where bucket_id='figueira-social';
delete from storage.buckets where id='figueira-social';
delete from public.client_users where client_id='5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11';
drop table if exists public.site_admin_scopes cascade;
drop function if exists public.site_posts_can_write(uuid,uuid), public.site_posts_can_read(uuid,uuid), public.site_posts_is_internal();
delete from public.projects where id='9c3b7e52-41d8-4f6a-8a25-d2e6b4f1c733';
delete from public.clients where id='5f1d2a64-8a7e-4c1b-9d0e-6b1f0c3e7a11';
commit;
