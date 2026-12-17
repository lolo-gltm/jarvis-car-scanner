create index if not exists bavaria360_records_generation_id_idx
  on public.bavaria360_records(generation_id);

create index if not exists bavaria360_records_version_id_idx
  on public.bavaria360_records(version_id);

update public.brands
set aliases = array_remove(aliases, 'BMW Motorrad Motorrad')
where id = 1;
