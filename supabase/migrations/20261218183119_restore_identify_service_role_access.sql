-- Restore the minimum backend-only access required by the identify Edge Function.
-- Do not grant these privileges to anon/authenticated and do not change RLS policies.

GRANT SELECT ON TABLE
  public.brands,
  public.models,
  public.generations,
  public.versions,
  public.spec_values,
  public.bavaria360_records,
  public.bavaria360_media
TO service_role;

GRANT INSERT, UPDATE ON TABLE
  public.brands,
  public.generations,
  public.versions
TO service_role;

GRANT INSERT ON TABLE
  public.models,
  public.engines,
  public.version_engines,
  public.spec_values,
  public.catalog_sources,
  public.scans
TO service_role;
