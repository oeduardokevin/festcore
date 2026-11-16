-- Mercado Pago: guarda o code_verifier do PKCE durante o "Conectar Mercado Pago"
ALTER TABLE public.mp_oauth_states ADD COLUMN IF NOT EXISTS code_verifier text;
