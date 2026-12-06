set local lock_timeout = '2s';
alter table public.figueira_institutional_blog_posts
  drop constraint figueira_institutional_blog_posts_content_markdown_check,
  add constraint figueira_institutional_blog_posts_content_markdown_check
    check (length(content_markdown) between 100 and 35000);
