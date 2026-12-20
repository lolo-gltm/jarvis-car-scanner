-- Grant the server-only cleanup function the minimum access needed to erase one
-- authenticated user's personal scans, garage/inspection data and expired rate events.
GRANT SELECT, DELETE ON TABLE public.scans TO service_role;
GRANT SELECT, DELETE ON TABLE public.garage_vehicles TO service_role;
GRANT SELECT, DELETE ON TABLE public.vehicle_inspections TO service_role;
GRANT DELETE ON TABLE public.rate_events TO service_role;
GRANT DELETE ON TABLE public.vin_cache TO service_role;
