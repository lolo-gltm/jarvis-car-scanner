select setval(
  'public.catalog_sources_id_seq',
  (select coalesce(max(id), 1) from public.catalog_sources),
  true
);
