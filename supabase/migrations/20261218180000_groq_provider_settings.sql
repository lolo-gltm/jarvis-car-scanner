-- Proveedor de IA por usuario y clave de Groq cifrada (solo servidor).
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS ai_provider text NOT NULL DEFAULT 'openrouter',
  ADD COLUMN IF NOT EXISTS groq_key_enc text,
  ADD COLUMN IF NOT EXISTS groq_key_last4 text;
DO $$ BEGIN
  ALTER TABLE public.user_settings
    ADD CONSTRAINT user_settings_ai_provider_check CHECK (ai_provider IN ('openrouter', 'groq'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
