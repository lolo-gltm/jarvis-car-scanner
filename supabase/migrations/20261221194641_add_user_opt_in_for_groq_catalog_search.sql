alter table public.user_settings
  add column if not exists catalog_web_search_enabled boolean not null default false;
