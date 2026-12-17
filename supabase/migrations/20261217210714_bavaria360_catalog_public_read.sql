grant select on public.bavaria360_records, public.bavaria360_media to anon, authenticated;

drop policy if exists "bavaria360 records read" on public.bavaria360_records;
create policy "bavaria360 records read" on public.bavaria360_records
for select to anon, authenticated using (true);

drop policy if exists "bavaria360 media read" on public.bavaria360_media;
create policy "bavaria360 media read" on public.bavaria360_media
for select to anon, authenticated using (true);
