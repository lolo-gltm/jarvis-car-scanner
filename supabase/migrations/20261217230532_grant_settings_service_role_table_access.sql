-- Allow only the trusted Edge Function service role to manage private user settings.
-- RLS remains enabled and no anon/authenticated privileges or policies are added.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_settings TO service_role;

-- The settings function records per-user rate-limit events.
GRANT SELECT, INSERT ON TABLE public.rate_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.rate_events_id_seq TO service_role;
