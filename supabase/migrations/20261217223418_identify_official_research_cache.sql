create table if not exists public.vehicle_research_cache (
  cache_key text primary key,
  make text not null,
  model text not null,
  generation text,
  status text not null,
  result jsonb not null default '{}'::jsonb,
  searched_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists vehicle_research_cache_expiry_idx
  on public.vehicle_research_cache(expires_at);

alter table public.vehicle_research_cache enable row level security;
