-- Private server-only tables: deny direct Data API access.
REVOKE ALL PRIVILEGES ON TABLE public.admins FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.rate_events FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.user_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.vehicle_research_cache FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.vin_cache FROM PUBLIC, anon, authenticated;

-- Grant only the operations used by the Edge Functions.
GRANT SELECT ON TABLE public.admins TO service_role;
GRANT SELECT, INSERT ON TABLE public.rate_events TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_settings TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vehicle_research_cache TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vin_cache TO service_role;

-- Explicit service-role policies document the intended server-only access.
DROP POLICY IF EXISTS "service role only" ON public.admins;
CREATE POLICY "service role only" ON public.admins
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service role only" ON public.rate_events;
CREATE POLICY "service role only" ON public.rate_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service role only" ON public.user_settings;
CREATE POLICY "service role only" ON public.user_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service role only" ON public.vehicle_research_cache;
CREATE POLICY "service role only" ON public.vehicle_research_cache
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service role only" ON public.vin_cache;
CREATE POLICY "service role only" ON public.vin_cache
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Index the foreign-key columns reported as missing by Supabase.
CREATE INDEX IF NOT EXISTS garage_vehicles_brand_id_idx
  ON public.garage_vehicles (brand_id);
CREATE INDEX IF NOT EXISTS garage_vehicles_generation_id_idx
  ON public.garage_vehicles (generation_id);
CREATE INDEX IF NOT EXISTS garage_vehicles_model_id_idx
  ON public.garage_vehicles (model_id);
CREATE INDEX IF NOT EXISTS garage_vehicles_version_id_idx
  ON public.garage_vehicles (version_id);
CREATE INDEX IF NOT EXISTS vehicle_inspections_scan_id_idx
  ON public.vehicle_inspections (scan_id);

-- Remove only verified redundant, non-constraint indexes.
-- Keep models_brand_id_name_key and versions_generation_idx.
DROP INDEX IF EXISTS public.models_brand_name_unique;
DROP INDEX IF EXISTS public.models_brand_name_idx;
DROP INDEX IF EXISTS public.versions_gen_idx;
