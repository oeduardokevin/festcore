-- FestCore CRM — BANCO COMPLETO (gerado em 2026-11-14). Rodar uma vez em projeto Supabase novo.

-- >>> 20260210014349_c52c4fe0-2982-4acf-b4c3-724282b63d8a.sql

-- CLIENTS
CREATE TABLE public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  cpf TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own clients" ON public.clients FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own clients" ON public.clients FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own clients" ON public.clients FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own clients" ON public.clients FOR DELETE USING (auth.uid() = user_id);

-- CONTRACTS
CREATE TABLE public.contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_time TEXT NOT NULL DEFAULT '',
  guest_count INTEGER NOT NULL DEFAULT 0,
  total_value NUMERIC NOT NULL DEFAULT 0,
  deposit_percent NUMERIC NOT NULL DEFAULT 30,
  deposit_value NUMERIC NOT NULL DEFAULT 0,
  remaining_value NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'awaiting_documents',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ,
  cancelled_by TEXT
);

ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own contracts" ON public.contracts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own contracts" ON public.contracts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own contracts" ON public.contracts FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own contracts" ON public.contracts FOR DELETE USING (auth.uid() = user_id);

-- PAYMENTS
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own payments" ON public.payments FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own payments" ON public.payments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own payments" ON public.payments FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own payments" ON public.payments FOR DELETE USING (auth.uid() = user_id);

-- DOCUMENTS
CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'other',
  file_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own documents" ON public.documents FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own documents" ON public.documents FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own documents" ON public.documents FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own documents" ON public.documents FOR DELETE USING (auth.uid() = user_id);

-- EXPENSES
CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own expenses" ON public.expenses FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own expenses" ON public.expenses FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own expenses" ON public.expenses FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own expenses" ON public.expenses FOR DELETE USING (auth.uid() = user_id);

-- MANUAL ENTRIES
CREATE TABLE public.manual_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outro',
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Pix',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.manual_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own manual_entries" ON public.manual_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own manual_entries" ON public.manual_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own manual_entries" ON public.manual_entries FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own manual_entries" ON public.manual_entries FOR DELETE USING (auth.uid() = user_id);
;

-- >>> 20260210015818_0095cf97-8a43-4cd1-8689-aff20d9ce07d.sql
-- Create storage bucket for documents
INSERT INTO storage.buckets (id, name, public) VALUES ('documents', 'documents', false);

-- RLS: Users can upload their own documents
CREATE POLICY "Users can upload documents"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'documents'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- RLS: Users can view their own documents
CREATE POLICY "Users can view own documents"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'documents'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- RLS: Users can delete their own documents
CREATE POLICY "Users can delete own documents"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'documents'
  AND auth.uid()::text = (storage.foldername(name))[1]
);;

-- >>> 20260214051650_b2361c13-9ae6-4c9e-b64c-34278ce362d7.sql

-- Table to store signing tokens and track client signatures
CREATE TABLE public.contract_signatures (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  client_name TEXT NOT NULL,
  client_cpf TEXT,
  client_phone TEXT,
  event_date TEXT NOT NULL,
  event_type TEXT NOT NULL,
  total_value NUMERIC NOT NULL DEFAULT 0,
  deposit_percent NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, signed
  signed_at TIMESTAMPTZ,
  signed_ip TEXT,
  sent_at TIMESTAMPTZ,
  sent_to_phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id UUID NOT NULL
);

ALTER TABLE public.contract_signatures ENABLE ROW LEVEL SECURITY;

-- Owner can manage their signatures
CREATE POLICY "Users can manage their own signatures"
  ON public.contract_signatures FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Public read access by token (for signing page)
CREATE POLICY "Anyone can read by token"
  ON public.contract_signatures FOR SELECT
  USING (true);

-- Public update for signing (only status, signed_at, signed_ip)
CREATE POLICY "Anyone can sign via token"
  ON public.contract_signatures FOR UPDATE
  USING (true)
  WITH CHECK (true);
;

-- >>> 20260214055626_3e124c90-872d-41df-86fb-29bff13fad50.sql

-- Drop overly permissive policies
DROP POLICY IF EXISTS "Anyone can read by token" ON public.contract_signatures;
DROP POLICY IF EXISTS "Anyone can sign via token" ON public.contract_signatures;

-- Secure SELECT: only allow reading a specific record by matching token (via RPC) or own records
CREATE POLICY "Read own signatures"
ON public.contract_signatures
FOR SELECT
USING (auth.uid() = user_id);

-- Secure UPDATE: only allow signing (status change from pending to signed), no other field changes
CREATE POLICY "Sign via token restricted"
ON public.contract_signatures
FOR UPDATE
USING (status = 'pending')
WITH CHECK (status = 'signed');
;

-- >>> 20260214060902_e7a942e5-7fdf-4673-8686-0cc2d716a25a.sql

-- Add client_address to contract_signatures for full contract display on signing page
ALTER TABLE public.contract_signatures 
ADD COLUMN IF NOT EXISTS client_address text DEFAULT '';
;

-- >>> 20260214062911_29a502c7-30e0-46c7-a90a-3db63d8d7180.sql

-- Create signature audit logs table (immutable legal record)
CREATE TABLE public.signature_audit_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.contracts(id),
  client_name TEXT NOT NULL,
  client_cpf TEXT,
  signed_file_name TEXT NOT NULL,
  signature_type TEXT NOT NULL DEFAULT 'rubrica_manual',
  signed_at TIMESTAMPTZ NOT NULL,
  read_confirmed BOOLEAN NOT NULL DEFAULT true,
  signer_ip TEXT,
  device_type TEXT,
  operating_system TEXT,
  browser TEXT,
  user_agent TEXT,
  pdf_hash TEXT,
  contract_version INTEGER NOT NULL DEFAULT 1,
  user_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.signature_audit_logs ENABLE ROW LEVEL SECURITY;

-- Only the contract owner can read logs (admin = contract owner in this single-user CRM)
CREATE POLICY "Owner can view audit logs"
  ON public.signature_audit_logs
  FOR SELECT
  USING (auth.uid() = user_id);

-- No insert/update/delete via client — only service role (edge function) can write
-- RLS denies all writes from anon/authenticated by default since no INSERT/UPDATE/DELETE policies exist
;

-- >>> 20260214063230_d767657b-ca70-425a-ad6d-67309460912d.sql

-- Add structured address columns to clients
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS address_street TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_complement TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_neighborhood TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_city TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_state TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_zip TEXT NOT NULL DEFAULT '';

-- Migrate existing address data to street field as best-effort
UPDATE public.clients SET address_street = address WHERE address != '' AND address_street = '';
;

-- >>> 20260215050725_7e93a836-432c-4f5d-b4c8-668b484462b3.sql

-- Add ON DELETE CASCADE to all tables referencing contracts
ALTER TABLE signature_audit_logs
  DROP CONSTRAINT IF EXISTS signature_audit_logs_contract_id_fkey;
ALTER TABLE signature_audit_logs
  ADD CONSTRAINT signature_audit_logs_contract_id_fkey
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE;

ALTER TABLE documents
  DROP CONSTRAINT IF EXISTS documents_contract_id_fkey;
ALTER TABLE documents
  ADD CONSTRAINT documents_contract_id_fkey
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE;

ALTER TABLE payments
  DROP CONSTRAINT IF EXISTS payments_contract_id_fkey;
ALTER TABLE payments
  ADD CONSTRAINT payments_contract_id_fkey
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE;

ALTER TABLE contract_signatures
  DROP CONSTRAINT IF EXISTS contract_signatures_contract_id_fkey;
ALTER TABLE contract_signatures
  ADD CONSTRAINT contract_signatures_contract_id_fkey
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE;

-- Add ON DELETE CASCADE for contracts referencing clients
ALTER TABLE contracts
  DROP CONSTRAINT IF EXISTS contracts_client_id_fkey;
ALTER TABLE contracts
  ADD CONSTRAINT contracts_client_id_fkey
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
;

-- >>> 20260215051534_0e695614-6c0a-4870-8bea-9557d476c04e.sql

-- Add slug column to contract_signatures for friendly URLs
ALTER TABLE public.contract_signatures ADD COLUMN slug text;

-- Create unique index on slug (only for non-null values)
CREATE UNIQUE INDEX idx_contract_signatures_slug ON public.contract_signatures (slug) WHERE slug IS NOT NULL;
;

-- >>> 20260215051847_b6bce037-d4a4-4b7b-abd4-f60bba65aed2.sql

-- Fix 1: Remove the broad public read policy on contract_signatures
-- The edge function uses service_role key and doesn't need public RLS access
DROP POLICY IF EXISTS "Anyone can read by token" ON public.contract_signatures;

-- Fix 2: Ensure clients table policies are PERMISSIVE (not RESTRICTIVE) for proper RLS behavior
-- Drop and recreate as PERMISSIVE to ensure only authenticated owners can access
DROP POLICY IF EXISTS "Users can view own clients" ON public.clients;
DROP POLICY IF EXISTS "Users can insert own clients" ON public.clients;
DROP POLICY IF EXISTS "Users can update own clients" ON public.clients;
DROP POLICY IF EXISTS "Users can delete own clients" ON public.clients;

CREATE POLICY "Users can view own clients" ON public.clients FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own clients" ON public.clients FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own clients" ON public.clients FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own clients" ON public.clients FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Fix 3: Same for expenses table
DROP POLICY IF EXISTS "Users can view own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can insert own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can update own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can delete own expenses" ON public.expenses;

CREATE POLICY "Users can view own expenses" ON public.expenses FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own expenses" ON public.expenses FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own expenses" ON public.expenses FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own expenses" ON public.expenses FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Also fix contract_signatures: ensure proper permissive policies for authenticated owners
DROP POLICY IF EXISTS "Read own signatures" ON public.contract_signatures;
DROP POLICY IF EXISTS "Users can manage their own signatures" ON public.contract_signatures;

CREATE POLICY "Users can manage their own signatures" ON public.contract_signatures FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Keep the restricted update policy for public signing (token-based via edge function handles auth)
-- The "Sign via token restricted" policy stays as-is for the edge function's service role
;

-- >>> 20260218184013_e6317f85-7160-4aeb-95f4-612daac87b8f.sql

-- Add google_event_id to contracts table
ALTER TABLE public.contracts
ADD COLUMN IF NOT EXISTS google_event_id TEXT DEFAULT NULL;

-- Create google_settings table to store OAuth tokens per user
CREATE TABLE IF NOT EXISTS public.google_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMP WITH TIME ZONE,
  calendar_id TEXT DEFAULT 'primary',
  calendar_name TEXT DEFAULT 'primary',
  connected_at TIMESTAMP WITH TIME ZONE,
  connected_email TEXT,
  is_connected BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.google_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own google settings"
ON public.google_settings
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Create google_sync_logs table for debugging
CREATE TABLE IF NOT EXISTS public.google_sync_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  contract_id UUID,
  action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success',
  message TEXT,
  google_event_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.google_sync_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own sync logs"
ON public.google_sync_logs
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Service can insert sync logs"
ON public.google_sync_logs
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Update trigger for google_settings
CREATE OR REPLACE FUNCTION public.update_google_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_google_settings_updated_at
BEFORE UPDATE ON public.google_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_google_settings_updated_at();
;

-- >>> 20260219002744_9f8b172f-92f0-43cd-8d2b-dd068642c00d.sql

-- Fix: Restrict SELECT policies to authenticated users only
-- This prevents anonymous/public access to sensitive tables

-- === CLIENTS table ===
DROP POLICY IF EXISTS "Users can view own clients" ON public.clients;
CREATE POLICY "Users can view own clients"
  ON public.clients
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- === CONTRACTS table ===
DROP POLICY IF EXISTS "Users can view own contracts" ON public.contracts;
CREATE POLICY "Users can view own contracts"
  ON public.contracts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Fix INSERT/UPDATE/DELETE policies on contracts to also use TO authenticated
DROP POLICY IF EXISTS "Users can insert own contracts" ON public.contracts;
CREATE POLICY "Users can insert own contracts"
  ON public.contracts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own contracts" ON public.contracts;
CREATE POLICY "Users can update own contracts"
  ON public.contracts
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own contracts" ON public.contracts;
CREATE POLICY "Users can delete own contracts"
  ON public.contracts
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Fix INSERT/UPDATE/DELETE policies on clients to also use TO authenticated
DROP POLICY IF EXISTS "Users can insert own clients" ON public.clients;
CREATE POLICY "Users can insert own clients"
  ON public.clients
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own clients" ON public.clients;
CREATE POLICY "Users can update own clients"
  ON public.clients
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own clients" ON public.clients;
CREATE POLICY "Users can delete own clients"
  ON public.clients
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- === CONTRACT_SIGNATURES table ===
-- Keep the token-based update for signing (anon must be able to sign via token)
-- but restrict SELECT to authenticated users only
DROP POLICY IF EXISTS "Users can manage their own signatures" ON public.contract_signatures;
CREATE POLICY "Users can manage their own signatures"
  ON public.contract_signatures
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- The signing policy (anon token update) must remain accessible to all roles
-- since clients sign without being logged in
DROP POLICY IF EXISTS "Sign via token restricted" ON public.contract_signatures;
CREATE POLICY "Sign via token restricted"
  ON public.contract_signatures
  FOR UPDATE
  USING (status = 'pending'::text)
  WITH CHECK (status = 'signed'::text);

-- Allow public SELECT only for the signing flow (by token, read-only for the sign page)
-- This is needed so the sign-contract page can fetch the signature data by token
CREATE POLICY "Public can read pending signatures by token"
  ON public.contract_signatures
  FOR SELECT
  USING (status = 'pending'::text);
;

-- >>> 20260220013604_d48cc88a-edd8-42b1-b5f5-4b0ff510b0eb.sql

-- Create visits table
CREATE TABLE public.visits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  client_name TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  interest_event_date DATE,
  visit_date DATE NOT NULL,
  visit_time TIME NOT NULL,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Agendada',
  google_event_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view own visits"
  ON public.visits FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own visits"
  ON public.visits FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own visits"
  ON public.visits FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own visits"
  ON public.visits FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION public.update_visits_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_visits_updated_at
  BEFORE UPDATE ON public.visits
  FOR EACH ROW
  EXECUTE FUNCTION public.update_visits_updated_at();
;

-- >>> 20260223032750_c0e29384-7632-4214-9af1-c09fd239bb9c.sql

-- Leads table
CREATE TABLE public.leads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  interest_date DATE,
  last_interaction TIMESTAMPTZ DEFAULT now(),
  tags TEXT[] DEFAULT '{}',
  origin TEXT NOT NULL DEFAULT 'WhatsApp',
  stage TEXT NOT NULL DEFAULT 'novo_lead',
  notes TEXT DEFAULT '',
  contract_id UUID REFERENCES public.contracts(id),
  visit_id UUID REFERENCES public.visits(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own leads" ON public.leads FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own leads" ON public.leads FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own leads" ON public.leads FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own leads" ON public.leads FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER update_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.update_visits_updated_at();

-- Lead status history
CREATE TABLE public.lead_status_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id UUID NOT NULL
);

ALTER TABLE public.lead_status_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own lead history" ON public.lead_status_history FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own lead history" ON public.lead_status_history FOR INSERT WITH CHECK (auth.uid() = user_id);

-- WhatsApp message templates
CREATE TABLE public.whatsapp_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  template_key TEXT NOT NULL,
  template_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, template_key)
);

ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own templates" ON public.whatsapp_templates FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_whatsapp_templates_updated_at
  BEFORE UPDATE ON public.whatsapp_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_visits_updated_at();

-- Pix settings
CREATE TABLE public.pix_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  pix_key TEXT NOT NULL DEFAULT '',
  bank TEXT NOT NULL DEFAULT '',
  beneficiary_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pix_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own pix settings" ON public.pix_settings FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_pix_settings_updated_at
  BEFORE UPDATE ON public.pix_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_visits_updated_at();
;

-- >>> 20260223034113_6ba55629-77ff-435f-9968-b1aca176346f.sql

-- Create pipeline_stages table for dynamic/editable pipeline
CREATE TABLE public.pipeline_stages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  stage_key TEXT NOT NULL,
  label TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'bg-blue-500/15 text-blue-600 border-blue-500/30',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_system BOOLEAN NOT NULL DEFAULT false,
  default_template_key TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, stage_key)
);

ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own pipeline stages"
  ON public.pipeline_stages FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own pipeline stages"
  ON public.pipeline_stages FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own pipeline stages"
  ON public.pipeline_stages FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own pipeline stages"
  ON public.pipeline_stages FOR DELETE
  USING (auth.uid() = user_id);
;

-- >>> 20260223040250_d579f26c-53ed-4fd0-adbf-ca62f4c7c65c.sql

-- WhatsApp connection settings (WAHA config)
CREATE TABLE public.whatsapp_connection (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  waha_url text NOT NULL DEFAULT '',
  waha_api_key text NOT NULL DEFAULT '',
  session_name text NOT NULL DEFAULT 'default',
  status text NOT NULL DEFAULT 'disconnected',
  connected_phone text,
  connected_at timestamptz,
  disconnected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_connection ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own whatsapp connection"
  ON public.whatsapp_connection FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- WhatsApp messages
CREATE TABLE public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  direction text NOT NULL DEFAULT 'in',
  body text NOT NULL DEFAULT '',
  timestamp timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'sent',
  raw_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own messages"
  ON public.whatsapp_messages FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Stage automation rules
CREATE TABLE public.stage_automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  stage_id uuid NOT NULL REFERENCES public.pipeline_stages(id) ON DELETE CASCADE,
  auto_message_template_key text,
  auto_send boolean NOT NULL DEFAULT false,
  followup_after_hours integer,
  followup_template_key text,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stage_automation_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own automation rules"
  ON public.stage_automation_rules FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- WhatsApp connection logs
CREATE TABLE public.whatsapp_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  event_type text NOT NULL DEFAULT 'info',
  message text NOT NULL DEFAULT '',
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own whatsapp logs"
  ON public.whatsapp_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own whatsapp logs"
  ON public.whatsapp_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Add human_mode to leads
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS human_mode boolean NOT NULL DEFAULT false;

-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;
;

-- >>> 20260223053827_5568d00c-d880-42e7-ab22-ad2f217f9a26.sql

-- Company settings table for persisting company data and financial preferences
CREATE TABLE public.company_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  cnpj TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  default_bank TEXT NOT NULL DEFAULT '',
  default_pix_key TEXT NOT NULL DEFAULT '',
  default_entry_category TEXT NOT NULL DEFAULT 'Aluguel extra',
  default_expense_category TEXT NOT NULL DEFAULT 'Outros',
  auto_receipt BOOLEAN NOT NULL DEFAULT false,
  auto_confirm_payment BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own company settings"
ON public.company_settings
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260303001320_2f0f844b-c57c-4ae0-bdfd-a8efa621407a.sql

ALTER TABLE public.visits ADD COLUMN lead_source text NOT NULL DEFAULT 'Orgânico';
;

-- >>> 20260305201509_fd28dbbf-d5d2-4bdd-89a2-45b9b069d24c.sql
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS rental_type text NOT NULL DEFAULT 'Locação (1 dia)';
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS event_date_end date;;

-- >>> 20260305204937_9892b5da-5e11-491c-9b23-ff8165d2c3b6.sql
ALTER TABLE public.contract_signatures ADD COLUMN rental_type text DEFAULT 'Locação (1 dia)';
ALTER TABLE public.contract_signatures ADD COLUMN event_date_end text DEFAULT null;;

-- >>> 20260306003001_0ef38ffd-14a9-4b57-8120-c76963092ddd.sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.contract_signatures;;

-- >>> 20260308194339_bae46fc1-4d63-48a3-92c2-ef60fa169aa1.sql
ALTER TABLE public.visits ADD COLUMN IF NOT EXISTS guest_count integer NOT NULL DEFAULT 0;;

-- >>> 20260308221310_fd053227-78ae-4b1e-bdc1-250e915f124f.sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.visits;;

-- >>> 20260308223728_97ac8469-c6a7-45c1-9722-06c72f340269.sql

-- Push notification VAPID config (only accessible by service_role)
CREATE TABLE push_config (
  id text PRIMARY KEY DEFAULT 'default',
  vapid_public_key text NOT NULL,
  vapid_private_key_jwk text NOT NULL,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE push_config ENABLE ROW LEVEL SECURITY;

-- Push subscriptions per user device
CREATE TABLE push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint)
);
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own push subs" ON push_subscriptions FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260310011742_4191a7b9-e76c-478f-b78f-86c9c9a72286.sql

-- Tabela de catálogo de itens
CREATE TABLE public.budget_items_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  supplier text NOT NULL DEFAULT '',
  default_unit_price numeric NOT NULL DEFAULT 0,
  default_percentage numeric NOT NULL DEFAULT 0,
  unit_label text NOT NULL DEFAULT 'unidade',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.budget_items_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own catalog items" ON public.budget_items_catalog
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Tabela principal de orçamentos
CREATE TABLE public.budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  client_phone text NOT NULL DEFAULT '',
  event_type text NOT NULL DEFAULT '',
  event_date date,
  guest_count integer NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  global_percentage numeric NOT NULL DEFAULT 0,
  subtotal numeric NOT NULL DEFAULT 0,
  additional_total numeric NOT NULL DEFAULT 0,
  final_total numeric NOT NULL DEFAULT 0,
  public_token text NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  pdf_url text,
  contract_id uuid REFERENCES public.contracts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own budgets" ON public.budgets
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public can read budgets by token" ON public.budgets
  FOR SELECT TO anon, authenticated
  USING (true);

-- Tabela de itens do orçamento
CREATE TABLE public.budget_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_id uuid NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  catalog_item_id uuid REFERENCES public.budget_items_catalog(id) ON DELETE SET NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  supplier text NOT NULL DEFAULT '',
  unit_price numeric NOT NULL DEFAULT 0,
  quantity numeric NOT NULL DEFAULT 1,
  unit_label text NOT NULL DEFAULT 'unidade',
  line_total numeric NOT NULL DEFAULT 0,
  percentage_applied numeric NOT NULL DEFAULT 0,
  additional_value numeric NOT NULL DEFAULT 0,
  final_value numeric NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.budget_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own budget items" ON public.budget_items
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public can read budget items" ON public.budget_items
  FOR SELECT TO anon, authenticated
  USING (true);

-- Tabela de logs
CREATE TABLE public.budget_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_id uuid NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  action text NOT NULL,
  old_status text,
  new_status text,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.budget_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own budget logs" ON public.budget_logs
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260310150233_0e955100-9790-4519-b9e7-74cc6f3ef64e.sql

CREATE TABLE public.booking_schedule_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  allowed_days integer[] NOT NULL DEFAULT '{2,4}',
  start_hour integer NOT NULL DEFAULT 9,
  end_hour integer NOT NULL DEFAULT 20,
  blocked_hours integer[] NOT NULL DEFAULT '{}',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.booking_schedule_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own booking schedule"
  ON public.booking_schedule_settings
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public can read booking schedule"
  ON public.booking_schedule_settings
  FOR SELECT
  TO anon
  USING (true);
;

-- >>> 20260311023218_8850fdf6-d5ad-4ca6-a8e0-976df79c007d.sql

CREATE TABLE public.daily_whatsapp_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  contact_date date NOT NULL,
  contact_count integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (user_id, contact_date)
);

ALTER TABLE public.daily_whatsapp_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own daily contacts"
  ON public.daily_whatsapp_contacts
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260312151602_e077c8a9-8d8d-4e05-8bb6-8b7c00d6d4fd.sql

-- Make contract_id nullable on contract_signatures
ALTER TABLE public.contract_signatures ALTER COLUMN contract_id DROP NOT NULL;

-- Add budget_id column
ALTER TABLE public.contract_signatures ADD COLUMN budget_id uuid REFERENCES public.budgets(id) ON DELETE CASCADE DEFAULT NULL;
;

-- >>> 20260313204610_507d8f0f-e09c-4c76-8bb3-e42f18594a5b.sql

-- Add new fields to visits table
ALTER TABLE public.visits ADD COLUMN IF NOT EXISTS event_type_desired text NOT NULL DEFAULT '';
ALTER TABLE public.visits ADD COLUMN IF NOT EXISTS event_value numeric NOT NULL DEFAULT 0;
ALTER TABLE public.visits ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL DEFAULT NULL;

-- Add visit_id and source to contracts table
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS visit_id uuid REFERENCES public.visits(id) ON DELETE SET NULL DEFAULT NULL;
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT '';
;

-- >>> 20260316015639_50855a1f-7a1e-4277-bf2c-70a68e0be77d.sql
ALTER TABLE public.budgets ADD COLUMN deposit_value numeric NOT NULL DEFAULT 0;;

-- >>> 20260323160903_501e8232-d919-4735-b786-44b041df8a75.sql
ALTER TABLE public.visits ADD COLUMN deposit_percent numeric DEFAULT 0 NOT NULL;;

-- >>> 20260327005644_c16bebd5-88a2-49f8-8e81-0c147a31f30c.sql
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;;

-- >>> 20260330031236_706e1bc8-3faa-4ee4-aa6e-3953a14d81dc.sql

-- Meta Pixel settings table
CREATE TABLE public.meta_pixel_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  pixel_enabled boolean NOT NULL DEFAULT false,
  capi_enabled boolean NOT NULL DEFAULT false,
  pixel_id text NOT NULL DEFAULT '',
  access_token text NOT NULL DEFAULT '',
  conversion_event text NOT NULL DEFAULT 'Lead',
  send_value boolean NOT NULL DEFAULT false,
  value_source text NOT NULL DEFAULT 'total',
  whatsapp_number text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.meta_pixel_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own meta pixel settings"
  ON public.meta_pixel_settings FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Meta event logs table
CREATE TABLE public.meta_event_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  event_name text NOT NULL DEFAULT '',
  event_id text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'sent',
  error_message text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.meta_event_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own meta event logs"
  ON public.meta_event_logs FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260330040011_a2e06c18-9a1a-4dba-adcc-98feebce3c9e.sql

-- Add UTM attribution columns to visits
ALTER TABLE public.visits
  ADD COLUMN IF NOT EXISTS utm_source text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_medium text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_campaign text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_content text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_term text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fbclid text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_campaign_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_adset_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_ad_id text NOT NULL DEFAULT '';

-- Add UTM attribution columns to clients
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS utm_source text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_medium text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_campaign text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_content text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_term text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fbclid text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_campaign_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_adset_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_ad_id text NOT NULL DEFAULT '';

-- Add UTM attribution columns to contracts
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS utm_source text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_medium text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_campaign text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_content text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS utm_term text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fbclid text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_campaign_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_adset_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_ad_id text NOT NULL DEFAULT '';
;

-- >>> 20260330060812_76e14c6b-ee03-468f-b4d2-53961e22d762.sql
-- Fix 1: Drop dangerous public RLS policies on contract_signatures
-- These allow any anonymous user to read all pending signatures and update them
DROP POLICY IF EXISTS "Public can read pending signatures by token" ON public.contract_signatures;
DROP POLICY IF EXISTS "Sign via token restricted" ON public.contract_signatures;

-- Fix 2: Add TO authenticated to tables that are missing it
-- payments
DROP POLICY IF EXISTS "Users can view own payments" ON public.payments;
DROP POLICY IF EXISTS "Users can insert own payments" ON public.payments;
DROP POLICY IF EXISTS "Users can update own payments" ON public.payments;
DROP POLICY IF EXISTS "Users can delete own payments" ON public.payments;
CREATE POLICY "Users can view own payments" ON public.payments FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own payments" ON public.payments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own payments" ON public.payments FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own payments" ON public.payments FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- documents
DROP POLICY IF EXISTS "Users can view own documents" ON public.documents;
DROP POLICY IF EXISTS "Users can insert own documents" ON public.documents;
DROP POLICY IF EXISTS "Users can update own documents" ON public.documents;
DROP POLICY IF EXISTS "Users can delete own documents" ON public.documents;
CREATE POLICY "Users can view own documents" ON public.documents FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own documents" ON public.documents FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own documents" ON public.documents FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own documents" ON public.documents FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- manual_entries
DROP POLICY IF EXISTS "Users can view own manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Users can insert own manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Users can update own manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Users can delete own manual_entries" ON public.manual_entries;
CREATE POLICY "Users can view own manual_entries" ON public.manual_entries FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own manual_entries" ON public.manual_entries FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own manual_entries" ON public.manual_entries FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own manual_entries" ON public.manual_entries FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- google_settings
DROP POLICY IF EXISTS "Users can manage own google settings" ON public.google_settings;
CREATE POLICY "Users can manage own google settings" ON public.google_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- google_sync_logs
DROP POLICY IF EXISTS "Service can insert sync logs" ON public.google_sync_logs;
DROP POLICY IF EXISTS "Users can view own sync logs" ON public.google_sync_logs;
CREATE POLICY "Users can view own sync logs" ON public.google_sync_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Service can insert sync logs" ON public.google_sync_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- leads
DROP POLICY IF EXISTS "Users can view own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can insert own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can update own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can delete own leads" ON public.leads;
CREATE POLICY "Users can view own leads" ON public.leads FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own leads" ON public.leads FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own leads" ON public.leads FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own leads" ON public.leads FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- lead_status_history
DROP POLICY IF EXISTS "Users can view own lead history" ON public.lead_status_history;
DROP POLICY IF EXISTS "Users can insert own lead history" ON public.lead_status_history;
CREATE POLICY "Users can view own lead history" ON public.lead_status_history FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own lead history" ON public.lead_status_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- whatsapp_templates
DROP POLICY IF EXISTS "Users can manage own templates" ON public.whatsapp_templates;
CREATE POLICY "Users can manage own templates" ON public.whatsapp_templates FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- pix_settings
DROP POLICY IF EXISTS "Users can manage own pix settings" ON public.pix_settings;
CREATE POLICY "Users can manage own pix settings" ON public.pix_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- pipeline_stages
DROP POLICY IF EXISTS "Users can view own pipeline stages" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Users can insert own pipeline stages" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Users can update own pipeline stages" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Users can delete own pipeline stages" ON public.pipeline_stages;
CREATE POLICY "Users can view own pipeline stages" ON public.pipeline_stages FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own pipeline stages" ON public.pipeline_stages FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own pipeline stages" ON public.pipeline_stages FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own pipeline stages" ON public.pipeline_stages FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- whatsapp_connection
DROP POLICY IF EXISTS "Users can manage own whatsapp connection" ON public.whatsapp_connection;
CREATE POLICY "Users can manage own whatsapp connection" ON public.whatsapp_connection FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- whatsapp_messages
DROP POLICY IF EXISTS "Users can manage own messages" ON public.whatsapp_messages;
CREATE POLICY "Users can manage own messages" ON public.whatsapp_messages FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- stage_automation_rules
DROP POLICY IF EXISTS "Users can manage own automation rules" ON public.stage_automation_rules;
CREATE POLICY "Users can manage own automation rules" ON public.stage_automation_rules FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- whatsapp_logs
DROP POLICY IF EXISTS "Users can view own whatsapp logs" ON public.whatsapp_logs;
DROP POLICY IF EXISTS "Users can insert own whatsapp logs" ON public.whatsapp_logs;
CREATE POLICY "Users can view own whatsapp logs" ON public.whatsapp_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own whatsapp logs" ON public.whatsapp_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- company_settings
DROP POLICY IF EXISTS "Users can manage own company settings" ON public.company_settings;
CREATE POLICY "Users can manage own company settings" ON public.company_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- daily_whatsapp_contacts
DROP POLICY IF EXISTS "Users can manage own daily contacts" ON public.daily_whatsapp_contacts;
CREATE POLICY "Users can manage own daily contacts" ON public.daily_whatsapp_contacts FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260330062445_3f7bb16c-3a19-40cb-aab5-00ce26313aa2.sql

-- Employees table
CREATE TABLE public.employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  roles TEXT[] NOT NULL DEFAULT '{}',
  payment_value NUMERIC NOT NULL DEFAULT 0,
  payment_type TEXT NOT NULL DEFAULT 'por_contrato',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own employees"
  ON public.employees FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Employee payments table
CREATE TABLE public.employee_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.employee_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own employee payments"
  ON public.employee_payments FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260331234314_6922c362-c106-4861-89a9-c389b644565a.sql

ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS payment_choice text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_method_selected text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_due_date date,
  ADD COLUMN IF NOT EXISTS payment_followup_required boolean NOT NULL DEFAULT false;

ALTER TABLE public.contract_signatures
  ADD COLUMN IF NOT EXISTS payment_choice text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_method_selected text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_due_date text;
;

-- >>> 20260403034307_1bf41980-cb25-42c0-8cdc-fd02640e269f.sql

ALTER TABLE public.contracts
ADD COLUMN reserved_until timestamp with time zone DEFAULT NULL;

COMMENT ON COLUMN public.contracts.reserved_until IS 'Data/hora limite da reserva temporária (24h após criação do contrato)';
;

-- >>> 20260413190601_ede55014-182d-4fba-8553-1b61d0db0c92.sql

-- Mercado Pago settings table
CREATE TABLE public.mercado_pago_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  access_token text NOT NULL DEFAULT '',
  public_key text NOT NULL DEFAULT '',
  success_url text NOT NULL DEFAULT '',
  failure_url text NOT NULL DEFAULT '',
  pending_url text NOT NULL DEFAULT '',
  webhook_url text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mercado_pago_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own mp settings" ON public.mercado_pago_settings
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Add MP fields to contracts
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS mp_preference_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mp_payment_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mp_external_reference text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mp_payment_status text NOT NULL DEFAULT '';

-- Mercado Pago payment logs for audit
CREATE TABLE public.mp_payment_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  mp_payment_id text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  amount numeric NOT NULL DEFAULT 0,
  raw_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mp_payment_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own mp logs" ON public.mp_payment_logs
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Service can insert mp logs" ON public.mp_payment_logs
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
;

-- >>> 20260413202335_7e8e2608-4498-45e5-ba9f-38668b2b6f7a.sql
ALTER TABLE public.mercado_pago_settings ADD COLUMN webhook_secret text NOT NULL DEFAULT '';;

-- >>> 20260413214547_fba1d4ee-7aeb-47aa-a187-8cf76137d606.sql

-- Allow anon users to read contract_signatures by token (for client area)
CREATE POLICY "Public can read signatures by token"
ON public.contract_signatures
FOR SELECT
TO anon
USING (true);

-- Allow anon users to read contracts by id (for client area via edge function)
-- This is safe because the edge function validates the token first
;

-- >>> 20260413231202_a79477da-e200-417a-adb2-46782f59c02a.sql

ALTER TABLE public.mercado_pago_settings
ADD COLUMN client_id text NOT NULL DEFAULT '',
ADD COLUMN client_secret text NOT NULL DEFAULT '';
;

-- >>> 20260414042743_51fdd575-4e6e-44b9-a566-380beefc445d.sql

CREATE TABLE public.key_delivery_terms (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  client_name text NOT NULL,
  client_cpf text NOT NULL DEFAULT '',
  event_type text NOT NULL DEFAULT '',
  event_date date NOT NULL,
  event_time text NOT NULL DEFAULT '',
  delivery_datetime timestamp with time zone NOT NULL DEFAULT now(),
  signature_image text,
  rubric_image text,
  pdf_url text,
  status text NOT NULL DEFAULT 'pending',
  signed_at timestamp with time zone,
  signed_ip text,
  user_agent text,
  token text NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.key_delivery_terms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own key delivery terms"
ON public.key_delivery_terms
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public can read key delivery terms by token"
ON public.key_delivery_terms
FOR SELECT
TO anon
USING (true);
;

-- >>> 20260414043408_9d14c846-dc5b-4fea-9574-5377ca590922.sql

-- Event checkouts table
CREATE TABLE public.event_checkouts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  client_name text NOT NULL,
  event_date date NOT NULL,
  event_time_contracted text NOT NULL DEFAULT '',
  checkout_time timestamp with time zone NOT NULL DEFAULT now(),
  delay_minutes integer NOT NULL DEFAULT 0,
  fine_amount numeric NOT NULL DEFAULT 0,
  fine_status text NOT NULL DEFAULT 'pending',
  checklist_clean boolean NOT NULL DEFAULT false,
  checklist_no_damage boolean NOT NULL DEFAULT false,
  checklist_trash boolean NOT NULL DEFAULT false,
  checklist_equipment boolean NOT NULL DEFAULT false,
  observations text NOT NULL DEFAULT '',
  client_signature text,
  staff_signature text,
  token text NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.event_checkouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own event checkouts"
ON public.event_checkouts
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public can read event checkouts"
ON public.event_checkouts
FOR SELECT
TO anon
USING (true);

-- Add event_status to contracts
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS event_status text NOT NULL DEFAULT 'pending';
;

-- >>> 20260414044235_5f645e36-47c3-46a9-b5e8-7c2e33fd5733.sql

ALTER PUBLICATION supabase_realtime ADD TABLE public.contracts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.key_delivery_terms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_checkouts;
;

-- >>> 20260414044635_9eb63c6b-8f7e-4641-b948-53e9e163bb1c.sql
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;;

-- >>> 20260415124811_85e1ba1e-4e05-4a2b-a8b5-33fb0c946e3e.sql

-- Add confirmation fields to visits
ALTER TABLE public.visits
  ADD COLUMN IF NOT EXISTS confirmation_slug text,
  ADD COLUMN IF NOT EXISTS confirmation_token text DEFAULT encode(extensions.gen_random_bytes(16), 'hex'),
  ADD COLUMN IF NOT EXISTS confirmed_at timestamp with time zone;

-- Unique index on slug
CREATE UNIQUE INDEX IF NOT EXISTS idx_visits_confirmation_slug ON public.visits(confirmation_slug) WHERE confirmation_slug IS NOT NULL;

-- Index on token
CREATE INDEX IF NOT EXISTS idx_visits_confirmation_token ON public.visits(confirmation_token) WHERE confirmation_token IS NOT NULL;

-- Allow anon to read visits by slug (for public confirmation page)
CREATE POLICY "Public can read visits by slug"
  ON public.visits
  FOR SELECT
  TO anon
  USING (confirmation_slug IS NOT NULL);

-- Allow anon to update visit status for confirmation
CREATE POLICY "Public can confirm visits by token"
  ON public.visits
  FOR UPDATE
  TO anon
  USING (confirmation_token IS NOT NULL)
  WITH CHECK (confirmation_token IS NOT NULL);
;

-- >>> 20260420220439_e729067a-131f-4629-b6e1-64d37a3c048e.sql
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'pix',
  ADD COLUMN IF NOT EXISTS is_fixed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS parent_expense_id uuid REFERENCES public.expenses(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS installment_number integer,
  ADD COLUMN IF NOT EXISTS total_installments integer;

CREATE INDEX IF NOT EXISTS idx_expenses_parent ON public.expenses(parent_expense_id);
CREATE INDEX IF NOT EXISTS idx_expenses_due_date ON public.expenses(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_expenses_is_fixed ON public.expenses(user_id, is_fixed);;

-- >>> 20260420223524_a8ca894e-efd0-4cbd-8ef0-69473fd6185e.sql
CREATE TABLE public.cash_balance_adjustments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  balance NUMERIC NOT NULL DEFAULT 0,
  adjustment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.cash_balance_adjustments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own cash adjustments"
ON public.cash_balance_adjustments FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own cash adjustments"
ON public.cash_balance_adjustments FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own cash adjustments"
ON public.cash_balance_adjustments FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own cash adjustments"
ON public.cash_balance_adjustments FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE INDEX idx_cash_balance_user_date ON public.cash_balance_adjustments(user_id, adjustment_date DESC);;

-- >>> 20260421003934_64d378eb-ca26-4f42-8865-72145ff7c294.sql
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS paid BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS paid_date DATE,
  ADD COLUMN IF NOT EXISTS employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subcategory TEXT NOT NULL DEFAULT '';

-- Marca despesas antigas sem due_date como pagas (eram lançamentos diretos)
UPDATE public.expenses
SET paid = true, paid_date = date
WHERE due_date IS NULL AND paid = false;

CREATE INDEX IF NOT EXISTS idx_expenses_paid ON public.expenses(user_id, paid);
CREATE INDEX IF NOT EXISTS idx_expenses_employee ON public.expenses(employee_id) WHERE employee_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_parent ON public.expenses(parent_expense_id) WHERE parent_expense_id IS NOT NULL;;

-- >>> 20260502175535_081a21b7-0bee-4c14-8fa0-291735936d1e.sql
-- 1) Lock down public budgets/budget_items: drop overly-permissive anon read policies
DROP POLICY IF EXISTS "Public can read budgets by token" ON public.budgets;
DROP POLICY IF EXISTS "Public can read budget items" ON public.budget_items;

-- 2) Provide token-scoped public access via SECURITY DEFINER RPCs
CREATE OR REPLACE FUNCTION public.get_budget_by_token(p_token text)
RETURNS TABLE (
  id uuid,
  client_name text,
  client_phone text,
  event_type text,
  event_date date,
  guest_count integer,
  notes text,
  status text,
  global_percentage numeric,
  deposit_value numeric,
  subtotal numeric,
  additional_total numeric,
  final_total numeric,
  public_token text,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.id, b.client_name, b.client_phone, b.event_type, b.event_date,
         b.guest_count, b.notes, b.status, b.global_percentage, b.deposit_value,
         b.subtotal, b.additional_total, b.final_total, b.public_token,
         b.created_at, b.updated_at
  FROM public.budgets b
  WHERE b.public_token = p_token
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_budget_items_by_token(p_token text)
RETURNS TABLE (
  id uuid,
  budget_id uuid,
  name text,
  quantity numeric,
  unit_label text,
  final_value numeric,
  category text,
  sort_order integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.id, i.budget_id, i.name, i.quantity, i.unit_label, i.final_value, i.category, i.sort_order
  FROM public.budget_items i
  JOIN public.budgets b ON b.id = i.budget_id
  WHERE b.public_token = p_token
  ORDER BY i.sort_order;
$$;

GRANT EXECUTE ON FUNCTION public.get_budget_by_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_budget_items_by_token(text) TO anon, authenticated;

-- 3) Restrict Realtime channel subscriptions to authenticated users only.
-- Without policies on realtime.messages, broadcast/presence channels can be opened by anyone.
-- postgres_changes still respects underlying-table RLS, so user data remains scoped.
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read realtime messages" ON realtime.messages;
CREATE POLICY "Authenticated users can read realtime messages"
  ON realtime.messages FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated users can write realtime messages" ON realtime.messages;
CREATE POLICY "Authenticated users can write realtime messages"
  ON realtime.messages FOR INSERT
  TO authenticated
  WITH CHECK (true);;

-- >>> 20260504000001_multi_tenant.sql
-- Tabela de planos (para futura monetização)
CREATE TABLE IF NOT EXISTS public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, -- 'starter', 'pro', 'enterprise'
  display_name text NOT NULL,
  price_monthly numeric(10,2) NOT NULL DEFAULT 0,
  features jsonb NOT NULL DEFAULT '[]',
  max_users int NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- Tabela de empresas/tenants
CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL, -- usado na URL e identificação
  cnpj text,
  phone text,
  email text,
  logo_url text,
  -- Endereço completo
  cep text,
  street text,
  number text,
  complement text,
  neighborhood text,
  city text,
  state text,
  -- Coordenadas para o mapa
  latitude numeric(10,8),
  longitude numeric(11,8),
  -- Plano e status
  plan_id uuid REFERENCES public.plans(id),
  plan_status text NOT NULL DEFAULT 'trial', -- 'trial', 'active', 'suspended', 'cancelled'
  trial_ends_at timestamptz DEFAULT (now() + interval '14 days'),
  plan_expires_at timestamptz,
  -- Integrações (cada empresa tem as suas)
  google_calendar_enabled boolean DEFAULT false,
  google_calendar_token jsonb,
  mercadopago_enabled boolean DEFAULT false,
  mercadopago_access_token text,
  mercadopago_public_key text,
  meta_pixel_id text,
  -- Configurações gerais
  settings jsonb DEFAULT '{}',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Tabela de membros (usuários por tenant)
CREATE TABLE IF NOT EXISTS public.tenant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member', -- 'owner', 'admin', 'member'
  is_active boolean DEFAULT true,
  joined_at timestamptz DEFAULT now(),
  UNIQUE(tenant_id, user_id)
);

-- Tabela de administradores globais da plataforma
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  created_at timestamptz DEFAULT now()
);

-- Adicionar tenant_id em todas as tabelas existentes que não o têm
ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id);

-- RLS Policies
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant members can view their tenant"
  ON public.tenants FOR SELECT
  USING (
    id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Platform admins can view all tenants"
  ON public.tenants FOR ALL
  USING (
    auth.uid() IN (SELECT user_id FROM public.platform_admins)
  );

-- RLS para tenant_members: usuário vê apenas suas próprias associações
CREATE POLICY "Users can view their own memberships"
  ON public.tenant_members FOR SELECT
  USING (user_id = auth.uid());

-- Inserir planos padrão
INSERT INTO public.plans (name, display_name, price_monthly, features, max_users) VALUES
('starter', 'Starter', 97.00, '["Dashboard", "Clientes", "Contratos", "Agenda", "Visitas", "Orçamentos", "Relatórios básicos"]', 2),
('pro', 'Pro', 197.00, '["Tudo do Starter", "Financeiro completo", "IA Financeira", "Marketing", "Meta Pixel", "Google Agenda", "Mercado Pago", "Suporte prioritário"]', 5),
('enterprise', 'Enterprise', 397.00, '["Tudo do Pro", "Usuários ilimitados", "API access", "Customização avançada", "Suporte dedicado"]', 999)
ON CONFLICT DO NOTHING;
;

-- >>> 20260504000002_plans_v2.sql
-- ═══════════════════════════════════════════════════
-- 1. FEATURES GRANULARES DO SISTEMA
-- ═══════════════════════════════════════════════════
-- Tabela com TODAS as features disponíveis no CRM
CREATE TABLE IF NOT EXISTS public.system_features (
  id text PRIMARY KEY, -- ex: 'clients', 'contracts', 'financial', 'google_calendar'
  name text NOT NULL,
  description text,
  category text NOT NULL, -- 'core', 'integration', 'advanced', 'limit'
  sort_order int DEFAULT 0
);

-- Inserir todas as features disponíveis
INSERT INTO public.system_features (id, name, description, category, sort_order) VALUES
-- Core (abas principais)
('tab_clients',        'Clientes',           'Acesso à aba de clientes',             'core', 1),
('tab_contracts',      'Contratos',          'Acesso à aba de contratos',            'core', 2),
('tab_financial',      'Financeiro',         'Acesso ao módulo financeiro',          'core', 3),
('tab_visits',         'Visitas',            'Acesso à aba de visitas',              'core', 4),
('tab_budgets',        'Orçamentos',         'Acesso à aba de orçamentos',           'core', 5),
('tab_agenda',         'Agenda',             'Acesso à agenda de eventos',           'core', 6),
('tab_reports',        'Relatórios',         'Acesso aos relatórios',                'core', 7),
('tab_marketing',      'Marketing',          'Acesso ao módulo de marketing',        'core', 8),
('tab_financial_ai',   'IA Financeira',      'Acesso à IA de análise financeira',    'advanced', 9),
-- Integrações
('integration_google_calendar', 'Google Agenda',   'Integração com Google Agenda',   'integration', 10),
('integration_mercadopago',     'Mercado Pago',    'Integração com Mercado Pago',    'integration', 11),
('integration_meta_pixel',      'Meta Pixel',      'Integração com Meta Pixel',      'integration', 12),
-- Notificações
('notifications_pwa',  'Notificações PWA',   'Notificações push no app',            'advanced', 13),
('notifications_email','Notificações Email', 'Notificações por e-mail',             'advanced', 14),
-- Avançado
('whitelabel',         'Whitelabel',         'Logo própria nas páginas públicas',    'advanced', 15),
('custom_contract',    'Contrato personalizado','Template de contrato personalizado','advanced', 16),
('multi_user',         'Multi-usuário',      'Mais de 1 usuário por empresa',        'advanced', 17)
ON CONFLICT (id) DO NOTHING;

-- ═══════════════════════════════════════════════════
-- 2. TABELA DE PLANOS CUSTOMIZÁVEIS (substituir plans)
-- ═══════════════════════════════════════════════════
-- Adicionar coluna de features granulares e max_users configurável
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS feature_ids text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS max_users_count int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_default boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS color text DEFAULT '#5B50F0',
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS sort_order int DEFAULT 0;

-- Limpar planos antigos e recriar
DELETE FROM public.plans WHERE name IN ('starter', 'pro', 'enterprise');

-- Plano FREE (limitado — apenas abas core básicas)
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, is_default, color, description, sort_order, features)
VALUES (
  'free',
  'Free',
  0.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits'],
  1,
  true,
  '#6B7280',
  'Para começar a organizar seu espaço',
  0,
  '["Clientes", "Contratos", "Financeiro", "Visitas", "1 usuário"]'
);

-- Plano STARTER
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'starter',
  'Starter',
  97.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda','tab_reports','notifications_email'],
  2,
  '#5B50F0',
  'Para espaços que estão crescendo',
  1,
  '["Clientes", "Contratos", "Financeiro", "Visitas", "Orçamentos", "Agenda", "Relatórios", "2 usuários"]'
);

-- Plano PRO
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'pro',
  'Pro',
  197.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'tab_reports','tab_marketing','tab_financial_ai',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel',
        'notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],
  5,
  '#7A5AF8',
  'Para espaços profissionais',
  2,
  '["Tudo do Starter", "Marketing", "IA Financeira", "Google Agenda", "Mercado Pago", "Meta Pixel", "Notificações PWA", "Whitelabel", "5 usuários"]'
);

-- Plano ENTERPRISE
INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features)
VALUES (
  'enterprise',
  'Enterprise',
  397.00,
  ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'tab_reports','tab_marketing','tab_financial_ai',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel',
        'notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],
  999,
  '#0F1117',
  'Para redes e franquias',
  3,
  '["Tudo do Pro", "Usuários ilimitados", "Suporte dedicado", "API access"]'
);

-- ═══════════════════════════════════════════════════
-- 3. AJUSTAR TRIAL PARA 7 DIAS
-- ═══════════════════════════════════════════════════
-- Novos tenants já vão pegar 7 dias pelo DEFAULT
-- Tenants existentes em trial que ainda têm mais de 7 dias: ajustar
UPDATE public.tenants
SET trial_ends_at = created_at + interval '7 days'
WHERE plan_status = 'trial'
  AND trial_ends_at > now() + interval '7 days';

-- Alterar default para 7 dias nas próximas inserções
ALTER TABLE public.tenants
  ALTER COLUMN trial_ends_at SET DEFAULT (now() + interval '7 days');

-- ═══════════════════════════════════════════════════
-- 4. CONTROLE DE TRIAL EXPIRADO
-- ═══════════════════════════════════════════════════
-- Adicionar coluna de status de acesso
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS access_blocked boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS access_blocked_reason text;

-- View útil para checar tenants com trial expirado
CREATE OR REPLACE VIEW public.tenants_trial_status AS
SELECT
  id,
  name,
  plan_status,
  trial_ends_at,
  (trial_ends_at < now()) AS trial_expired,
  GREATEST(0, EXTRACT(DAY FROM (trial_ends_at - now()))::int) AS trial_days_left,
  (trial_ends_at BETWEEN now() AND now() + interval '2 days') AS expiring_soon,
  access_blocked
FROM public.tenants
WHERE plan_status = 'trial';

-- ═══════════════════════════════════════════════════
-- 5. TABELA DE ONBOARDING
-- ═══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.tenant_onboarding (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE UNIQUE,
  completed boolean DEFAULT false,
  completed_at timestamptz,
  -- Etapas concluídas (array de step ids)
  completed_steps text[] DEFAULT '{}',
  -- Trigger para reexibir após upgrade de plano
  plan_upgraded_at timestamptz,
  upgrade_onboarding_shown boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.tenant_onboarding ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can manage their onboarding"
  ON public.tenant_onboarding FOR ALL
  USING (
    tenant_id IN (
      SELECT tenant_id FROM public.tenant_members
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- ═══════════════════════════════════════════════════
-- 6. RLS para system_features (leitura pública)
-- ═══════════════════════════════════════════════════
ALTER TABLE public.system_features ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read system features"
  ON public.system_features FOR SELECT
  USING (true);

-- Platform admins podem gerenciar
CREATE POLICY "Platform admins manage features"
  ON public.system_features FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- ═══════════════════════════════════════════════════
-- 7. RLS para plans (leitura pública)
-- ═══════════════════════════════════════════════════
DROP POLICY IF EXISTS "Anyone can read plans" ON public.plans;
CREATE POLICY "Anyone can read active plans"
  ON public.plans FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS "Platform admins manage plans" ON public.plans;
CREATE POLICY "Platform admins manage plans"
  ON public.plans FOR ALL
  USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- ═══════════════════════════════════════════════════
-- 8. FUNÇÃO para verificar acesso (usada no frontend via RPC)
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_plan_features text[];
  v_trial_active boolean;
  v_access_blocked boolean;
BEGIN
  SELECT
    p.feature_ids,
    (t.plan_status = 'trial' AND t.trial_ends_at > now()),
    t.access_blocked
  INTO v_plan_features, v_trial_active, v_access_blocked
  FROM public.tenants t
  LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.id = p_tenant_id;

  -- Bloqueado
  IF v_access_blocked THEN RETURN false; END IF;

  -- Trial ativo: acesso total (exceto features premium como whitelabel)
  IF v_trial_active THEN RETURN true; END IF;

  -- Sem plano: só free
  IF v_plan_features IS NULL THEN
    RETURN p_feature_id = ANY(ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits']);
  END IF;

  RETURN p_feature_id = ANY(v_plan_features);
END;
$$;
;

-- >>> 20260505000001_add_tenant_id_to_core_tables.sql
-- Adicionar tenant_id nas tabelas core que o multi_tenant.sql esqueceu

-- CLIENTS
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- CONTRACTS
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- VISITS
ALTER TABLE public.visits
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- EXPENSES
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- MANUAL_ENTRIES
ALTER TABLE public.manual_entries
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- PAYMENTS
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- DOCUMENTS
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- Preencher tenant_id dos registros existentes via user_id → tenant_members
UPDATE public.clients c
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = c.user_id AND tm.is_active = true AND c.tenant_id IS NULL;

UPDATE public.contracts c
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = c.user_id AND tm.is_active = true AND c.tenant_id IS NULL;

UPDATE public.visits v
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = v.user_id AND tm.is_active = true AND v.tenant_id IS NULL;

UPDATE public.expenses e
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = e.user_id AND tm.is_active = true AND e.tenant_id IS NULL;

UPDATE public.manual_entries me
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = me.user_id AND tm.is_active = true AND me.tenant_id IS NULL;

UPDATE public.payments p
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = p.user_id AND tm.is_active = true AND p.tenant_id IS NULL;

UPDATE public.documents d
  SET tenant_id = tm.tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = d.user_id AND tm.is_active = true AND d.tenant_id IS NULL;

-- RLS: dropar políticas antigas (user_id) e criar novas (tenant_id)

-- CLIENTS
DROP POLICY IF EXISTS "Users can view own clients" ON public.clients;
DROP POLICY IF EXISTS "Users can insert own clients" ON public.clients;
DROP POLICY IF EXISTS "Users can update own clients" ON public.clients;
DROP POLICY IF EXISTS "Users can delete own clients" ON public.clients;

CREATE POLICY "Tenant members can view clients" ON public.clients FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can insert clients" ON public.clients FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can update clients" ON public.clients FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can delete clients" ON public.clients FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- CONTRACTS
DROP POLICY IF EXISTS "Users can view own contracts" ON public.contracts;
DROP POLICY IF EXISTS "Users can insert own contracts" ON public.contracts;
DROP POLICY IF EXISTS "Users can update own contracts" ON public.contracts;
DROP POLICY IF EXISTS "Users can delete own contracts" ON public.contracts;

CREATE POLICY "Tenant members can view contracts" ON public.contracts FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can insert contracts" ON public.contracts FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can update contracts" ON public.contracts FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can delete contracts" ON public.contracts FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- VISITS
DROP POLICY IF EXISTS "Users can view own visits" ON public.visits;
DROP POLICY IF EXISTS "Users can insert own visits" ON public.visits;
DROP POLICY IF EXISTS "Users can update own visits" ON public.visits;
DROP POLICY IF EXISTS "Users can delete own visits" ON public.visits;

CREATE POLICY "Tenant members can view visits" ON public.visits FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can insert visits" ON public.visits FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can update visits" ON public.visits FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can delete visits" ON public.visits FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- EXPENSES
DROP POLICY IF EXISTS "Users can view own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can insert own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can update own expenses" ON public.expenses;
DROP POLICY IF EXISTS "Users can delete own expenses" ON public.expenses;

CREATE POLICY "Tenant members can view expenses" ON public.expenses FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can insert expenses" ON public.expenses FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can update expenses" ON public.expenses FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can delete expenses" ON public.expenses FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- MANUAL_ENTRIES
DROP POLICY IF EXISTS "Users can view own manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Users can insert own manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Users can update own manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Users can delete own manual_entries" ON public.manual_entries;

CREATE POLICY "Tenant members can view manual_entries" ON public.manual_entries FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can insert manual_entries" ON public.manual_entries FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can update manual_entries" ON public.manual_entries FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can delete manual_entries" ON public.manual_entries FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- PAYMENTS
DROP POLICY IF EXISTS "Users can view own payments" ON public.payments;
DROP POLICY IF EXISTS "Users can insert own payments" ON public.payments;
DROP POLICY IF EXISTS "Users can update own payments" ON public.payments;
DROP POLICY IF EXISTS "Users can delete own payments" ON public.payments;

CREATE POLICY "Tenant members can view payments" ON public.payments FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can insert payments" ON public.payments FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can update payments" ON public.payments FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can delete payments" ON public.payments FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- DOCUMENTS
DROP POLICY IF EXISTS "Users can view own documents" ON public.documents;
DROP POLICY IF EXISTS "Users can insert own documents" ON public.documents;
DROP POLICY IF EXISTS "Users can update own documents" ON public.documents;
DROP POLICY IF EXISTS "Users can delete own documents" ON public.documents;

CREATE POLICY "Tenant members can view documents" ON public.documents FOR SELECT
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can insert documents" ON public.documents FOR INSERT
  WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can update documents" ON public.documents FOR UPDATE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

CREATE POLICY "Tenant members can delete documents" ON public.documents FOR DELETE
  USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
;

-- >>> 20260505000002_fix_tenant_registration_and_public_access.sql
-- Fixes for multi-tenant onboarding and public tenant lookup.

-- A signed-in user must be able to create their first tenant during registration.
DROP POLICY IF EXISTS "Authenticated users can create tenants" ON public.tenants;
CREATE POLICY "Authenticated users can create tenants"
  ON public.tenants FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE OR REPLACE FUNCTION public.tenant_has_no_members(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.tenant_id = p_tenant_id
  );
$$;

-- Allow the newly registered user to create the first membership for the tenant
-- they just inserted. Existing tenants still require the regular member/admin flow.
DROP POLICY IF EXISTS "Users can create first own membership" ON public.tenant_members;
CREATE POLICY "Users can create first own membership"
  ON public.tenant_members FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'owner'
    AND public.tenant_has_no_members(tenant_id)
  );

CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  logo_url text,
  phone text,
  email text,
  city text,
  state text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.name,
    t.slug,
    t.logo_url,
    t.phone,
    t.email,
    t.city,
    t.state
  FROM public.tenants t
  WHERE t.slug = p_slug
    AND t.is_active = true
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;
;

-- >>> 20260512000001_public_booking_rpc.sql
-- Public booking fallback used by the frontend when Edge Function CORS is unavailable.
-- Keeps RLS enabled and exposes only narrow SECURITY DEFINER RPCs.

DROP FUNCTION IF EXISTS public.get_public_tenant_by_slug(text);
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  logo_url text,
  phone text,
  email text,
  street text,
  number text,
  complement text,
  neighborhood text,
  city text,
  state text,
  cep text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.name,
    t.slug,
    t.logo_url,
    t.phone,
    t.email,
    t.street,
    t.number,
    t.complement,
    t.neighborhood,
    t.city,
    t.state,
    t.cep
  FROM public.tenants t
  WHERE t.slug = p_slug
    AND t.is_active = true
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.slugify_public(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(both '-' from regexp_replace(
    regexp_replace(
      lower(translate(
        coalesce(value, ''),
        'áàãâäéèêëíìîïóòõôöúùûüçñÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇÑ',
        'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
      )),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    '-+',
    '-',
    'g'
  ));
$$;

CREATE OR REPLACE FUNCTION public.public_book_visit(
  p_tenant_slug text,
  p_client_name text,
  p_client_phone text,
  p_interest_event_date date,
  p_guest_count integer,
  p_visit_date date,
  p_visit_time text,
  p_notes text DEFAULT '',
  p_event_type_desired text DEFAULT '',
  p_utm jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_tenant tenants%ROWTYPE;
  v_owner_user_id uuid;
  v_booking jsonb;
  v_allowed_days int[];
  v_available_hours text[];
  v_visit_hour text;
  v_client_id uuid;
  v_visit visits%ROWTYPE;
  v_slug text;
BEGIN
  IF p_client_name IS NULL OR length(trim(p_client_name)) = 0
    OR p_client_phone IS NULL OR length(trim(p_client_phone)) = 0
    OR p_visit_date IS NULL OR p_visit_time IS NULL THEN
    RAISE EXCEPTION 'Campos obrigatórios não preenchidos';
  END IF;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = p_tenant_slug
    AND is_active = true
  LIMIT 1;

  IF v_tenant.id IS NULL THEN
    RAISE EXCEPTION 'Empresa não encontrada';
  END IF;

  SELECT tm.user_id INTO v_owner_user_id
  FROM public.tenant_members tm
  WHERE tm.tenant_id = v_tenant.id
    AND tm.is_active = true
  ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.created_at
  LIMIT 1;

  IF v_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'Sistema não configurado';
  END IF;

  v_booking := coalesce(v_tenant.settings->'booking', '{}'::jsonb);
  SELECT array_agg(value::int)
    INTO v_allowed_days
  FROM jsonb_array_elements_text(coalesce(v_booking->'allowed_days', '[2,4]'::jsonb));

  IF NOT extract(dow FROM p_visit_date)::int = ANY(coalesce(v_allowed_days, ARRAY[2,4])) THEN
    RAISE EXCEPTION 'Este dia da semana não está disponível para visitas';
  END IF;

  IF p_visit_date < current_date THEN
    RAISE EXCEPTION 'Não é possível agendar em datas passadas';
  END IF;

  SELECT array_agg(left(value, 5) ORDER BY left(value, 5))
    INTO v_available_hours
  FROM jsonb_array_elements_text(coalesce(v_booking->'available_hours', '["09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00"]'::jsonb));

  v_visit_hour := left(p_visit_time, 5);
  IF NOT v_visit_hour = ANY(coalesce(v_available_hours, ARRAY['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00'])) THEN
    RAISE EXCEPTION 'Horário fora do permitido';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.visits v
    WHERE v.tenant_id = v_tenant.id
      AND v.visit_date = p_visit_date
      AND left(v.visit_time::text, 5) = v_visit_hour
      AND v.status <> 'Cancelada'
  ) THEN
    RAISE EXCEPTION 'Este horário acabou de ficar indisponível. Por favor, escolha outro.';
  END IF;

  SELECT c.id INTO v_client_id
  FROM public.clients c
  WHERE c.tenant_id = v_tenant.id
    AND regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = regexp_replace(p_client_phone, '\D', '', 'g')
  LIMIT 1;

  IF v_client_id IS NULL THEN
    INSERT INTO public.clients (
      tenant_id, user_id, name, phone, notes,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term,
      fbclid, meta_campaign_id, meta_adset_id, meta_ad_id
    )
    VALUES (
      v_tenant.id, v_owner_user_id, trim(p_client_name), trim(p_client_phone), coalesce(p_notes, ''),
      coalesce(p_utm->>'utm_source', ''), coalesce(p_utm->>'utm_medium', ''), coalesce(p_utm->>'utm_campaign', ''),
      coalesce(p_utm->>'utm_content', ''), coalesce(p_utm->>'utm_term', ''), coalesce(p_utm->>'fbclid', ''),
      coalesce(p_utm->>'meta_campaign_id', ''), coalesce(p_utm->>'meta_adset_id', ''), coalesce(p_utm->>'meta_ad_id', '')
    )
    RETURNING id INTO v_client_id;
  END IF;

  INSERT INTO public.visits (
    tenant_id, user_id, client_id, client_name, client_phone,
    interest_event_date, guest_count, visit_date, visit_time, notes,
    lead_source, status, event_type_desired,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    fbclid, meta_campaign_id, meta_adset_id, meta_ad_id
  )
  VALUES (
    v_tenant.id, v_owner_user_id, v_client_id, trim(p_client_name), trim(p_client_phone),
    p_interest_event_date, coalesce(p_guest_count, 0), p_visit_date, (v_visit_hour || ':00')::time, coalesce(p_notes, ''),
    'Orgânico', 'Agendada', coalesce(p_event_type_desired, ''),
    coalesce(p_utm->>'utm_source', ''), coalesce(p_utm->>'utm_medium', ''), coalesce(p_utm->>'utm_campaign', ''),
    coalesce(p_utm->>'utm_content', ''), coalesce(p_utm->>'utm_term', ''), coalesce(p_utm->>'fbclid', ''),
    coalesce(p_utm->>'meta_campaign_id', ''), coalesce(p_utm->>'meta_adset_id', ''), coalesce(p_utm->>'meta_ad_id', '')
  )
  RETURNING * INTO v_visit;

  v_slug := coalesce(nullif(public.slugify_public(p_client_name), ''), 'visita') || '-' || left(v_visit.id::text, 6);

  UPDATE public.visits
  SET confirmation_slug = v_slug
  WHERE id = v_visit.id
  RETURNING * INTO v_visit;

  RETURN jsonb_build_object(
    'success', true,
    'visit', jsonb_build_object(
      'id', v_visit.id,
      'clientName', v_visit.client_name,
      'visitDate', v_visit.visit_date,
      'visitTime', left(v_visit.visit_time::text, 5),
      'confirmationSlug', v_visit.confirmation_slug
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.public_confirm_visit(
  p_confirmation_slug text,
  p_confirmation_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit visits%ROWTYPE;
BEGIN
  UPDATE public.visits
  SET status = 'Confirmada',
      confirmed_at = now()
  WHERE confirmation_slug = p_confirmation_slug
    AND (p_confirmation_token IS NULL OR confirmation_token = p_confirmation_token)
  RETURNING * INTO v_visit;

  IF v_visit.id IS NULL THEN
    RAISE EXCEPTION 'Visita não encontrada';
  END IF;

  RETURN jsonb_build_object('ok', true, 'confirmed_at', v_visit.confirmed_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.public_reschedule_visit(
  p_visit_id uuid,
  p_confirmation_token text,
  p_new_date date,
  p_new_time text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit visits%ROWTYPE;
  v_tenant tenants%ROWTYPE;
  v_booking jsonb;
  v_allowed_days int[];
  v_available_hours text[];
  v_new_hour text := left(p_new_time, 5);
BEGIN
  SELECT * INTO v_visit
  FROM public.visits
  WHERE id = p_visit_id
    AND confirmation_token = p_confirmation_token
  LIMIT 1;

  IF v_visit.id IS NULL THEN
    RAISE EXCEPTION 'Visita não encontrada ou token inválido';
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_visit.tenant_id LIMIT 1;
  v_booking := coalesce(v_tenant.settings->'booking', '{}'::jsonb);

  SELECT array_agg(value::int) INTO v_allowed_days
  FROM jsonb_array_elements_text(coalesce(v_booking->'allowed_days', '[2,4]'::jsonb));

  IF NOT extract(dow FROM p_new_date)::int = ANY(coalesce(v_allowed_days, ARRAY[2,4])) THEN
    RAISE EXCEPTION 'Este dia da semana não está disponível para visitas';
  END IF;

  SELECT array_agg(left(value, 5) ORDER BY left(value, 5)) INTO v_available_hours
  FROM jsonb_array_elements_text(coalesce(v_booking->'available_hours', '["09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00"]'::jsonb));

  IF NOT v_new_hour = ANY(coalesce(v_available_hours, ARRAY['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00'])) THEN
    RAISE EXCEPTION 'Horário indisponível';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.visits other
    WHERE other.tenant_id = v_visit.tenant_id
      AND other.id <> v_visit.id
      AND other.visit_date = p_new_date
      AND left(other.visit_time::text, 5) = v_new_hour
      AND other.status <> 'Cancelada'
  ) THEN
    RAISE EXCEPTION 'Este horário acabou de ficar indisponível.';
  END IF;

  UPDATE public.visits
  SET visit_date = p_new_date,
      visit_time = (v_new_hour || ':00')::time,
      status = 'Agendada',
      confirmed_at = NULL
  WHERE id = v_visit.id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_book_visit(text, text, text, date, integer, date, text, text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_confirm_visit(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_reschedule_visit(uuid, text, date, text) TO anon, authenticated;

DROP POLICY IF EXISTS "visits_public_slug" ON public.visits;
CREATE POLICY "visits_public_slug" ON public.visits
  FOR SELECT TO anon, authenticated
  USING (confirmation_slug IS NOT NULL);

DROP POLICY IF EXISTS "visits_public_confirm" ON public.visits;
CREATE POLICY "visits_public_confirm" ON public.visits
  FOR UPDATE TO anon, authenticated
  USING (confirmation_token IS NOT NULL)
  WITH CHECK (confirmation_token IS NOT NULL);
;

-- >>> 20260512900000_festcore_gap_fill.sql
-- FestCore: objetos que eram usados pelo app/migrations mas nunca foram criados por migration.
-- Seguro para rodar mais de uma vez.

-- 1) Função de admin da plataforma (dono do FestCore)
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;

-- 2) Promover um usuário a admin da plataforma pelo e-mail (só via SQL/service_role)
CREATE OR REPLACE FUNCTION public.add_platform_admin_by_email(p_email text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_user uuid;
BEGIN
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(trim(p_email)) LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário % não encontrado. Crie a conta no app primeiro.', p_email;
  END IF;
  INSERT INTO public.platform_admins(user_id) VALUES (v_user) ON CONFLICT (user_id) DO NOTHING;
  RETURN v_user;
END;
$$;

-- 3) Comprovantes de pagamento de plano (Pix manual do FestCore)
CREATE TABLE IF NOT EXISTS public.payment_proofs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id     uuid REFERENCES public.plans(id) ON DELETE SET NULL,
  amount      numeric(10,2) NOT NULL DEFAULT 0,
  proof_url   text,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_proofs_tenant ON public.payment_proofs(tenant_id);
ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.payment_proofs TO authenticated;
GRANT ALL ON public.payment_proofs TO service_role;

-- 4) Buckets de arquivos usados pelo app
INSERT INTO storage.buckets (id, name, public)
VALUES ('tenant-assets', 'tenant-assets', true),
       ('payment-proofs', 'payment-proofs', true)
ON CONFLICT (id) DO NOTHING;

-- 5) A tela de cadastro envia "plan: 'free'" ao criar a empresa; sem esta coluna o cadastro falha.
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS plan text DEFAULT 'free';

-- 6) public_book_visit ordena os membros por created_at, que não existia (dava erro ao agendar visita)
ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
;

-- >>> 20260513000002_security_hardening.sql
-- Security hardening for public link access and platform admin visibility.
-- Public pages should use token-scoped RPC/Edge Functions instead of broad anon table policies.

DROP POLICY IF EXISTS "platform_admins_select" ON public.platform_admins;
DROP POLICY IF EXISTS "Authenticated users can read platform_admins" ON public.platform_admins;
CREATE POLICY "platform_admins_select"
ON public.platform_admins
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_platform_admin()
);

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow update tenant plan" ON public.tenants;
DROP POLICY IF EXISTS "tenants_update_platform_admins" ON public.tenants;
CREATE POLICY "tenants_update_platform_admins"
ON public.tenants
FOR UPDATE
TO authenticated
USING (public.is_platform_admin())
WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Allow insert payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "Allow read payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "Users can insert payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "Users can view own payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "insert payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "view own payment proofs" ON public.payment_proofs;
DROP POLICY IF EXISTS "payment_proofs_select_member_or_admin" ON public.payment_proofs;
DROP POLICY IF EXISTS "payment_proofs_insert_member" ON public.payment_proofs;
DROP POLICY IF EXISTS "payment_proofs_update_platform_admin" ON public.payment_proofs;

CREATE POLICY "payment_proofs_select_member_or_admin"
ON public.payment_proofs
FOR SELECT
TO authenticated
USING (
  public.is_platform_admin()
  OR tenant_id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.is_active = true
  )
);

CREATE POLICY "payment_proofs_insert_member"
ON public.payment_proofs
FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.is_active = true
  )
);

CREATE POLICY "payment_proofs_update_platform_admin"
ON public.payment_proofs
FOR UPDATE
TO authenticated
USING (public.is_platform_admin())
WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Public can read signatures by token" ON public.contract_signatures;
DROP POLICY IF EXISTS "contract_sigs_anon_read" ON public.contract_signatures;
DROP POLICY IF EXISTS "Anyone can read by token" ON public.contract_signatures;
DROP POLICY IF EXISTS "Anyone can sign via token" ON public.contract_signatures;
DROP POLICY IF EXISTS "contract_sigs_anon_sign" ON public.contract_signatures;
DROP POLICY IF EXISTS "Public can update signatures by token" ON public.contract_signatures;

DROP POLICY IF EXISTS "Public can read event checkouts" ON public.event_checkouts;
DROP POLICY IF EXISTS "checkouts_public" ON public.event_checkouts;

CREATE OR REPLACE FUNCTION public.get_public_visit_by_slug(p_confirmation_slug text)
RETURNS TABLE (
  id uuid,
  client_name text,
  visit_date date,
  visit_time time without time zone,
  interest_event_date date,
  event_type_desired text,
  event_value numeric,
  deposit_percent numeric,
  guest_count integer,
  status text,
  confirmation_token text,
  confirmed_at timestamp with time zone,
  confirmation_slug text,
  user_id uuid
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.id,
    v.client_name,
    v.visit_date,
    v.visit_time,
    v.interest_event_date,
    v.event_type_desired,
    v.event_value,
    v.deposit_percent,
    v.guest_count,
    v.status,
    v.confirmation_token,
    v.confirmed_at,
    v.confirmation_slug,
    v.user_id
  FROM public.visits v
  WHERE v.confirmation_slug = p_confirmation_slug
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_public_visit_by_slug(text) TO anon, authenticated;

DROP POLICY IF EXISTS "visits_public_slug" ON public.visits;
DROP POLICY IF EXISTS "Public can read visits by slug" ON public.visits;
DROP POLICY IF EXISTS "visits_public_confirm" ON public.visits;
DROP POLICY IF EXISTS "Public can confirm visits by token" ON public.visits;

CREATE OR REPLACE FUNCTION public.get_key_delivery_term_by_token(p_token text)
RETURNS TABLE (
  id uuid,
  contract_id uuid,
  client_name text,
  client_cpf text,
  event_type text,
  event_date date,
  event_time text,
  delivery_datetime timestamp with time zone,
  status text,
  token text,
  signed_at timestamp with time zone
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    k.id,
    k.contract_id,
    k.client_name,
    k.client_cpf,
    k.event_type,
    k.event_date,
    k.event_time,
    k.delivery_datetime,
    k.status,
    k.token,
    k.signed_at
  FROM public.key_delivery_terms k
  WHERE k.token = p_token
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.public_sign_key_delivery_term(
  p_token text,
  p_signature_image text,
  p_rubric_image text,
  p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term public.key_delivery_terms%ROWTYPE;
BEGIN
  UPDATE public.key_delivery_terms
  SET signature_image = p_signature_image,
      rubric_image = p_rubric_image,
      status = 'signed',
      signed_at = now(),
      signed_ip = '',
      user_agent = coalesce(p_user_agent, ''),
      updated_at = now()
  WHERE token = p_token
    AND status <> 'signed'
  RETURNING * INTO v_term;

  IF v_term.id IS NULL THEN
    RAISE EXCEPTION 'Termo não encontrado ou já assinado';
  END IF;

  RETURN jsonb_build_object('ok', true, 'signed_at', v_term.signed_at);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_key_delivery_term_by_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_sign_key_delivery_term(text, text, text, text) TO anon, authenticated;

DROP POLICY IF EXISTS "Public can read key delivery terms by token" ON public.key_delivery_terms;
DROP POLICY IF EXISTS "kdt_public" ON public.key_delivery_terms;
;

-- >>> 20260513000003_storage_security_hardening.sql
-- Harden public buckets so URLs can keep working without exposing object listing
-- or broad authenticated ALL access through the Storage API.

DROP POLICY IF EXISTS "Allow payment proof uploads" ON storage.objects;

CREATE POLICY "payment_proofs_tenant_members_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'payment-proofs'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "payment_proofs_tenant_members_select"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.tenant_members tm
      WHERE tm.user_id = auth.uid()
        AND tm.tenant_id::text = (storage.foldername(name))[1]
        AND COALESCE(tm.is_active, true)
    )
  )
);

CREATE POLICY "payment_proofs_platform_admins_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.is_platform_admin()
);

DROP POLICY IF EXISTS "Public can read tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Public can view tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Public read tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload tenant assets" ON storage.objects;
DROP POLICY IF EXISTS "Tenant owners can delete assets" ON storage.objects;
DROP POLICY IF EXISTS "Tenant owners can update assets" ON storage.objects;
DROP POLICY IF EXISTS "Tenant owners can upload assets" ON storage.objects;

CREATE POLICY "tenant_assets_members_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "tenant_assets_members_select"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "tenant_assets_members_update"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
)
WITH CHECK (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);

CREATE POLICY "tenant_assets_members_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'tenant-assets'
  AND EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.tenant_id::text = (storage.foldername(name))[1]
      AND COALESCE(tm.is_active, true)
  )
);
;

-- >>> 20260513000004_security_advisor_cleanup.sql
-- Clean up remaining Supabase Advisor findings that are not part of public token flows.

ALTER VIEW public.tenants_trial_status SET (security_invoker = true);

DROP POLICY IF EXISTS "Tenant owners can update their tenant" ON public.tenants;
CREATE POLICY "Tenant owners can update their tenant"
ON public.tenants
FOR UPDATE
TO authenticated
USING (
  id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.role = ANY (ARRAY['owner'::text, 'admin'::text])
      AND tm.is_active = true
  )
)
WITH CHECK (
  id IN (
    SELECT tm.tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = auth.uid()
      AND tm.role = ANY (ARRAY['owner'::text, 'admin'::text])
      AND tm.is_active = true
  )
);

ALTER FUNCTION public.tenant_has_feature(uuid, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.slugify_public(text) SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.add_platform_admin_by_email(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.slugify_public(text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.add_platform_admin_by_email(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.slugify_public(text) TO service_role;
;

-- >>> 20260514000001_budget_valid_until.sql
-- Add valid_until column to budgets table for proposal expiry feature
ALTER TABLE budgets
ADD COLUMN IF NOT EXISTS valid_until DATE;
;

-- >>> 20260515000001_admin_panel_visibility.sql
-- Allow platform admins to load the global admin dashboard.
-- Normal tenant users still only see their own tenant through the existing member policy.

DROP POLICY IF EXISTS "tenants_select_platform_admins" ON public.tenants;
DROP POLICY IF EXISTS "tenant_members_select_platform_admins" ON public.tenant_members;

CREATE POLICY "tenants_select_platform_admins"
  ON public.tenants
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

CREATE POLICY "tenant_members_select_platform_admins"
  ON public.tenant_members
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());
;

-- >>> 20260515100000_festcore_tenant_scope.sql
-- FestCore: escopo por empresa (tenant) em todas as tabelas de dados.
-- Antes, só 8 tabelas tinham tenant_id; as demais (orçamentos, leads, funcionários,
-- configurações etc.) eram separadas só por usuário, e o app já filtrava por tenant_id
-- nelas (o que dava erro). Aqui:
--   * tenant_id em todas as tabelas com user_id
--   * user_id e tenant_id preenchidos sozinhos no INSERT
--   * membros ativos da empresa acessam os dados da própria empresa

CREATE OR REPLACE FUNCTION public.current_tenant_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT tm.tenant_id FROM public.tenant_members tm
  WHERE tm.user_id = auth.uid() AND COALESCE(tm.is_active, true);
$$;
REVOKE EXECUTE ON FUNCTION public.current_tenant_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_tenant_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.default_tenant_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT tm.tenant_id FROM public.tenant_members tm
  WHERE tm.user_id = auth.uid() AND COALESCE(tm.is_active, true)
  ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.joined_at
  LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.default_tenant_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.default_tenant_id() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.fill_tenant_and_user()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    NEW.user_id := auth.uid();
  END IF;
  IF NEW.tenant_id IS NULL THEN
    NEW.tenant_id := public.default_tenant_id();
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'booking_schedule_settings','budget_items','budget_items_catalog','budget_logs','budgets',
    'cash_balance_adjustments','clients','company_settings','contract_signatures','contracts',
    'daily_whatsapp_contacts','documents','employee_payments','employees','event_checkouts',
    'expenses','google_settings','google_sync_logs','key_delivery_terms','lead_status_history',
    'leads','manual_entries','mercado_pago_settings','meta_event_logs','meta_pixel_settings',
    'mp_payment_logs','payments','pipeline_stages','pix_settings','signature_audit_logs',
    'stage_automation_rules','visits','whatsapp_connection','whatsapp_logs','whatsapp_messages',
    'whatsapp_templates'
  ];
  pol record;
BEGIN
  FOREACH t IN ARRAY tables LOOP
    -- remove as regras antigas por usuário (deixavam gravar em outra empresa); mantém as públicas (anon)
    FOR pol IN SELECT policyname FROM pg_policies
               WHERE schemaname = 'public' AND tablename = t AND NOT ('anon' = ANY(roles)) LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE', t);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN user_id SET DEFAULT auth.uid()', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (tenant_id)', 'idx_' || t || '_tenant', t);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_fill_tenant ON public.%I', t);
    EXECUTE format('CREATE TRIGGER trg_fill_tenant BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fill_tenant_and_user()', t);
    EXECUTE format('CREATE POLICY tenant_members_all ON public.%I FOR ALL TO authenticated USING (tenant_id IN (SELECT public.current_tenant_ids())) WITH CHECK (tenant_id IN (SELECT public.current_tenant_ids()))', t);
  END LOOP;
END $$;
;

-- >>> 20260515200000_festcore_plans_v3.sql
-- FestCore: planos Essencial, Impulso e Elite + teste grátis de 7 dias (sem plano Free permanente)
-- e proteção dos campos de cobrança da empresa (o dono não pode se dar um plano sem pagar).

-- 1) Funções novas usadas pelos planos
INSERT INTO public.system_features (id, name, description, category, sort_order) VALUES
  ('online_booking',     'Reserva online com pagamento', 'Site de reservas com calendário, valor e sinal por Pix/cartão', 'core', 0),
  ('tab_leads',          'Funil de leads',               'Kanban de leads e modelos de WhatsApp',                         'core', 18),
  ('tab_employees',      'Funcionários',                 'Cadastro e pagamento de funcionários',                          'core', 19),
  ('ai_documents',       'Leitura por IA',               'Lê comprovantes, extratos e modelos de contrato',              'advanced', 20),
  ('custom_domain',      'Domínio próprio',              'Site de reservas no domínio do espaço',                         'advanced', 21),
  ('priority_support',   'Suporte prioritário',          'Atendimento prioritário por WhatsApp',                          'advanced', 22)
ON CONFLICT (id) DO NOTHING;

-- 2) Planos
UPDATE public.plans SET is_active = false, is_default = false
WHERE name NOT IN ('essencial', 'impulso', 'elite');

ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS price_yearly numeric(10,2);
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS stripe_price_id_monthly text;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS stripe_price_id_yearly text;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS is_recommended boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS plans_name_key ON public.plans (name);

INSERT INTO public.plans (name, display_name, price_monthly, price_yearly, feature_ids, max_users, max_users_count,
                          is_default, is_active, is_recommended, color, description, sort_order, features)
VALUES
(
  'essencial', 'Essencial', 97.00, 970.00,
  ARRAY['online_booking','tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'custom_contract','notifications_email'],
  2, 2, true, true, false, '#2563EB',
  'Para o espaço que quer parar de responder "tem data livre?" no WhatsApp',
  1,
  '["Site de reservas com a marca do seu espaço","Reserva online com valor na hora e sinal por Pix","Contrato digital com assinatura pelo celular","Agenda, clientes e visitas","Orçamentos","Financeiro do mês","2 usuários"]'
),
(
  'impulso', 'Impulso', 197.00, 1970.00,
  ARRAY['online_booking','tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'custom_contract','notifications_email','tab_reports','tab_marketing','tab_leads','tab_employees',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel','notifications_pwa',
        'whitelabel','multi_user'],
  5, 5, false, true, true, '#7C3AED',
  'Para o espaço que já roda tráfego pago e quer saber de onde vem cada reserva',
  2,
  '["Tudo do Essencial","Relatórios em PDF e origem das reservas (UTM)","Funil de leads e modelos de WhatsApp","Google Agenda e notificações no celular","Pixel e API de Conversões da Meta","Cartão de crédito no sinal","Funcionários","5 usuários"]'
),
(
  'elite', 'Elite', 297.00, 2970.00,
  ARRAY['online_booking','tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda',
        'custom_contract','notifications_email','tab_reports','tab_marketing','tab_leads','tab_employees',
        'integration_google_calendar','integration_mercadopago','integration_meta_pixel','notifications_pwa',
        'whitelabel','multi_user','tab_financial_ai','ai_documents','custom_domain','priority_support'],
  15, 15, false, true, false, '#0F172A',
  'Para o espaço com equipe e muito movimento, que quer a IA cuidando da papelada',
  3,
  '["Tudo do Impulso","IA lê comprovantes Pix, extratos e contratos","Consultor financeiro com IA","Domínio próprio no site de reservas","Suporte prioritário","15 usuários"]'
)
ON CONFLICT (name) DO UPDATE SET
  display_name = EXCLUDED.display_name, price_monthly = EXCLUDED.price_monthly, price_yearly = EXCLUDED.price_yearly,
  feature_ids = EXCLUDED.feature_ids, max_users = EXCLUDED.max_users, max_users_count = EXCLUDED.max_users_count,
  is_default = EXCLUDED.is_default, is_active = true, is_recommended = EXCLUDED.is_recommended,
  color = EXCLUDED.color, description = EXCLUDED.description, sort_order = EXCLUDED.sort_order,
  features = EXCLUDED.features;

-- 3) Teste grátis: 7 dias com tudo liberado; depois disso, sem plano pago = bloqueado
ALTER TABLE public.tenants ALTER COLUMN trial_ends_at SET DEFAULT (now() + interval '7 days');
ALTER TABLE public.tenants ALTER COLUMN plan DROP DEFAULT;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS stripe_customer_id text;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS stripe_subscription_id text;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS billing_cycle text;

CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_t public.tenants%ROWTYPE;
  v_features text[];
BEGIN
  SELECT * INTO v_t FROM public.tenants WHERE id = p_tenant_id;
  IF v_t.id IS NULL OR COALESCE(v_t.access_blocked, false) THEN RETURN false; END IF;
  IF v_t.plan_status = 'trial' AND v_t.trial_ends_at > now() THEN RETURN true; END IF;
  IF v_t.plan_status <> 'active' OR (v_t.plan_expires_at IS NOT NULL AND v_t.plan_expires_at < now()) THEN
    RETURN false;
  END IF;
  SELECT feature_ids INTO v_features FROM public.plans WHERE id = v_t.plan_id;
  RETURN p_feature_id = ANY(COALESCE(v_features, '{}'));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_has_feature(uuid, text) TO service_role;

-- 4) Campos de cobrança só mudam pelo admin da plataforma ou pelo servidor (webhook de pagamento)
CREATE OR REPLACE FUNCTION public.protect_tenant_billing()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_privileged boolean := (auth.uid() IS NULL) OR public.is_platform_admin();
BEGIN
  IF v_privileged THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.plan_status := 'trial';
    NEW.trial_ends_at := now() + interval '7 days';
    NEW.plan_id := NULL;
    NEW.plan := NULL;
    NEW.plan_expires_at := NULL;
    NEW.access_blocked := false;
    NEW.access_blocked_reason := NULL;
    NEW.stripe_customer_id := NULL;
    NEW.stripe_subscription_id := NULL;
    NEW.billing_cycle := NULL;
    NEW.is_active := true;
  ELSE
    NEW.plan_status := OLD.plan_status;
    NEW.trial_ends_at := OLD.trial_ends_at;
    NEW.plan_id := OLD.plan_id;
    NEW.plan := OLD.plan;
    NEW.plan_expires_at := OLD.plan_expires_at;
    NEW.access_blocked := OLD.access_blocked;
    NEW.access_blocked_reason := OLD.access_blocked_reason;
    NEW.stripe_customer_id := OLD.stripe_customer_id;
    NEW.stripe_subscription_id := OLD.stripe_subscription_id;
    NEW.billing_cycle := OLD.billing_cycle;
    NEW.is_active := OLD.is_active;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_protect_tenant_billing ON public.tenants;
CREATE TRIGGER trg_protect_tenant_billing
  BEFORE INSERT OR UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.protect_tenant_billing();

-- 5) O cadastro mandava plan_status/plan; a tela de status do teste continua funcionando
CREATE OR REPLACE VIEW public.tenants_trial_status WITH (security_invoker = true) AS
SELECT id, name, plan_status, trial_ends_at,
  (trial_ends_at < now()) AS trial_expired,
  GREATEST(0, CEIL(EXTRACT(EPOCH FROM (trial_ends_at - now())) / 86400))::int AS trial_days_left,
  (trial_ends_at BETWEEN now() AND now() + interval '2 days') AS expiring_soon,
  access_blocked
FROM public.tenants WHERE plan_status = 'trial';
;


-- ===== 20260515300000_festcore_signup_server_side.sql =====
-- FestCore: cadastro do espaço feito no servidor.
-- Antes, o navegador criava a empresa logo depois do signUp. Com a confirmação de e-mail ligada
-- não existe sessão nesse momento, então a empresa nunca era criada (e a tela dizia que tinha sido).
-- Agora os dados da empresa vão junto no signUp (user_metadata.pending_company) e a empresa é criada:
--   * na hora, se já houver sessão (RPC complete_signup), ou
--   * quando o e-mail for confirmado (gatilho em auth.users), ou
--   * no primeiro login (o app chama complete_signup de novo, sem duplicar).

CREATE OR REPLACE FUNCTION public.unique_tenant_slug(p_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_base text := left(coalesce(nullif(public.slugify_public(p_name), ''), 'espaco'), 40);
  v_slug text := v_base;
  i int := 2;
BEGIN
  WHILE EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_slug) LOOP
    v_slug := v_base || '-' || i;
    i := i + 1;
  END LOOP;
  RETURN v_slug;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.unique_tenant_slug(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_tenant_for_user(p_user_id uuid, p_company jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing text;
  v_name text;
  v_email text;
  v_tenant_id uuid := gen_random_uuid();
  v_slug text;
  c jsonb := coalesce(p_company, '{}'::jsonb);
BEGIN
  SELECT t.slug INTO v_existing
  FROM public.tenant_members tm JOIN public.tenants t ON t.id = tm.tenant_id
  WHERE tm.user_id = p_user_id AND COALESCE(tm.is_active, true)
  ORDER BY tm.joined_at LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT email, coalesce(c->>'name', raw_user_meta_data->>'full_name')
    INTO v_email, v_name
  FROM auth.users WHERE id = p_user_id;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Usuário não encontrado';
  END IF;
  v_name := coalesce(nullif(trim(v_name), ''), split_part(v_email, '@', 1));
  v_slug := public.unique_tenant_slug(v_name);

  -- auth.uid() é nulo aqui (gatilho/definer), então o protect_tenant_billing deixa passar:
  -- os campos de cobrança são definidos explicitamente como teste de 7 dias.
  INSERT INTO public.tenants (id, name, slug, cnpj, phone, email, cep, street, number, complement,
                              neighborhood, city, state, latitude, longitude,
                              plan_status, trial_ends_at, plan_id, plan, is_active)
  VALUES (v_tenant_id, v_name, v_slug,
          nullif(regexp_replace(coalesce(c->>'cnpj', ''), '\D', '', 'g'), ''),
          nullif(regexp_replace(coalesce(c->>'phone', ''), '\D', '', 'g'), ''),
          coalesce(nullif(c->>'email', ''), v_email),
          nullif(regexp_replace(coalesce(c->>'cep', ''), '\D', '', 'g'), ''),
          nullif(c->>'street', ''), nullif(c->>'number', ''), nullif(c->>'complement', ''),
          nullif(c->>'neighborhood', ''), nullif(c->>'city', ''), nullif(c->>'state', ''),
          nullif(c->>'latitude', '')::numeric, nullif(c->>'longitude', '')::numeric,
          'trial', now() + interval '7 days', NULL, NULL, true);

  INSERT INTO public.tenant_members (tenant_id, user_id, role, is_active)
  VALUES (v_tenant_id, p_user_id, 'owner', true);

  INSERT INTO public.tenant_onboarding (tenant_id, completed, completed_steps)
  VALUES (v_tenant_id, false, '{}')
  ON CONFLICT (tenant_id) DO NOTHING;

  UPDATE auth.users
  SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'pending_company'
  WHERE id = p_user_id;

  RETURN v_slug;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_tenant_for_user(uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- Chamado pelo app (logado). Idempotente: se a empresa já existe, só devolve o slug.
CREATE OR REPLACE FUNCTION public.complete_signup(p_company jsonb DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_company jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Faça login para concluir o cadastro';
  END IF;
  SELECT coalesce(p_company, raw_user_meta_data->'pending_company') INTO v_company
  FROM auth.users WHERE id = v_uid;
  IF v_company IS NULL AND NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE user_id = v_uid) THEN
    RETURN NULL; -- usuário sem empresa e sem dados pendentes (ex.: convidado da equipe)
  END IF;
  RETURN public.create_tenant_for_user(v_uid, v_company);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.complete_signup(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_signup(jsonb) TO authenticated;

-- Quando o e-mail é confirmado (ou o usuário já nasce confirmado), cria a empresa pendente.
CREATE OR REPLACE FUNCTION public.handle_signup_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.email_confirmed_at IS NULL)
     AND NEW.raw_user_meta_data ? 'pending_company' THEN
    BEGIN
      PERFORM public.create_tenant_for_user(NEW.id, NEW.raw_user_meta_data->'pending_company');
    EXCEPTION WHEN OTHERS THEN
      -- nunca impedir o login por causa disso; o app tenta de novo no primeiro acesso
      RAISE WARNING 'create_tenant_for_user falhou para %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_signup_confirmed ON auth.users;
CREATE TRIGGER trg_signup_confirmed
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_signup_confirmed();


-- ===== 20260515400000_festcore_expire_reservations_cron.sql =====
-- FestCore: libera sozinha a data de reservas que não foram assinadas/pagas no prazo (reserved_until).
-- Roda no próprio banco a cada 15 minutos (pg_cron), sem depender de chave de serviço em texto.
-- A remoção do evento no Google Agenda continua na função expire-contracts (opcional).

CREATE OR REPLACE FUNCTION public.expire_unpaid_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.contracts
  SET status = 'expired',
      cancelled_at = now(),
      cancelled_by = 'sistema_automatico'
  WHERE reserved_until IS NOT NULL
    AND reserved_until < now()
    AND status NOT IN ('signed', 'confirmed', 'cancelled', 'expired')
    AND payment_status = 'pending';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.expire_unpaid_reservations() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  PERFORM cron.unschedule('festcore-expire-reservations');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'festcore-expire-reservations',
  '*/15 * * * *',
  'SELECT public.expire_unpaid_reservations();'
);


-- ===== 20260515500000_festcore_public_tenant_settings.sql =====
-- FestCore: dados públicos do espaço (marca + página pública) lidos sem login.
-- O site público tentava ler a tabela tenants direto, o que a segurança do banco bloqueia
-- para visitantes. Agora a função pública devolve também as configurações públicas
-- (sem nada sensível: só contato, cores, agenda de visitas e página pública).

DROP FUNCTION IF EXISTS public.get_public_tenant_by_slug(text);

CREATE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid, name text, slug text, logo_url text, phone text, email text,
  street text, number text, complement text, neighborhood text, city text, state text, cep text,
  settings jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules'
         )) AS settings
  FROM public.tenants t
  WHERE t.slug = p_slug AND t.is_active = true
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;


-- ===== 20260516100000_festcore_legal_acceptances.sql =====
-- FestCore: registro de aceite dos Termos de Uso e da Política de Privacidade (LGPD).
-- Cada aceite guarda quem aceitou, qual documento, qual versão e quando.

CREATE TABLE IF NOT EXISTS public.legal_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  document text NOT NULL CHECK (document IN ('terms', 'privacy')),
  version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  user_agent text,
  UNIQUE (user_id, document, version)
);
CREATE INDEX IF NOT EXISTS legal_acceptances_user_idx ON public.legal_acceptances (user_id);

ALTER TABLE public.legal_acceptances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS legal_acceptances_select_own ON public.legal_acceptances;
CREATE POLICY legal_acceptances_select_own ON public.legal_acceptances
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_platform_admin());
-- Gravação só pela função abaixo (ninguém insere/edita/apaga direto).

CREATE OR REPLACE FUNCTION public.accept_legal_documents(p_version text, p_user_agent text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Faça login para aceitar os termos';
  END IF;
  IF p_version IS NULL OR length(trim(p_version)) = 0 OR length(p_version) > 40 THEN
    RAISE EXCEPTION 'Versão inválida';
  END IF;
  INSERT INTO public.legal_acceptances (user_id, tenant_id, document, version, user_agent)
  SELECT v_uid, public.default_tenant_id(), d, trim(p_version), left(p_user_agent, 400)
  FROM unnest(ARRAY['terms', 'privacy']) AS d
  ON CONFLICT (user_id, document, version) DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_legal_documents(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_legal_documents(text, text) TO authenticated;

-- Cadastro: grava o aceite feito na tela de cadastro junto com a criação da empresa.
CREATE OR REPLACE FUNCTION public.create_tenant_for_user(p_user_id uuid, p_company jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing text;
  v_name text;
  v_email text;
  v_tenant_id uuid := gen_random_uuid();
  v_slug text;
  c jsonb := coalesce(p_company, '{}'::jsonb);
BEGIN
  SELECT t.slug INTO v_existing
  FROM public.tenant_members tm JOIN public.tenants t ON t.id = tm.tenant_id
  WHERE tm.user_id = p_user_id AND COALESCE(tm.is_active, true)
  ORDER BY tm.joined_at LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT email, coalesce(c->>'name', raw_user_meta_data->>'full_name')
    INTO v_email, v_name
  FROM auth.users WHERE id = p_user_id;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Usuário não encontrado';
  END IF;
  v_name := coalesce(nullif(trim(v_name), ''), split_part(v_email, '@', 1));
  v_slug := public.unique_tenant_slug(v_name);

  -- auth.uid() é nulo aqui (gatilho/definer), então o protect_tenant_billing deixa passar:
  -- os campos de cobrança são definidos explicitamente como teste de 7 dias.
  INSERT INTO public.tenants (id, name, slug, cnpj, phone, email, cep, street, number, complement,
                              neighborhood, city, state, latitude, longitude,
                              plan_status, trial_ends_at, plan_id, plan, is_active)
  VALUES (v_tenant_id, v_name, v_slug,
          nullif(regexp_replace(coalesce(c->>'cnpj', ''), '\D', '', 'g'), ''),
          nullif(regexp_replace(coalesce(c->>'phone', ''), '\D', '', 'g'), ''),
          coalesce(nullif(c->>'email', ''), v_email),
          nullif(regexp_replace(coalesce(c->>'cep', ''), '\D', '', 'g'), ''),
          nullif(c->>'street', ''), nullif(c->>'number', ''), nullif(c->>'complement', ''),
          nullif(c->>'neighborhood', ''), nullif(c->>'city', ''), nullif(c->>'state', ''),
          nullif(c->>'latitude', '')::numeric, nullif(c->>'longitude', '')::numeric,
          'trial', now() + interval '7 days', NULL, NULL, true);

  INSERT INTO public.tenant_members (tenant_id, user_id, role, is_active)
  VALUES (v_tenant_id, p_user_id, 'owner', true);

  INSERT INTO public.tenant_onboarding (tenant_id, completed, completed_steps)
  VALUES (v_tenant_id, false, '{}')
  ON CONFLICT (tenant_id) DO NOTHING;

  -- Aceite dos Termos de Uso e da Política de Privacidade feito na tela de cadastro
  IF nullif(c->>'accepted_terms_version', '') IS NOT NULL THEN
    INSERT INTO public.legal_acceptances (user_id, tenant_id, document, version, accepted_at, user_agent)
    SELECT p_user_id, v_tenant_id, d, c->>'accepted_terms_version',
           coalesce(nullif(c->>'accepted_terms_at', '')::timestamptz, now()),
           left(c->>'accepted_terms_user_agent', 400)
    FROM unnest(ARRAY['terms', 'privacy']) AS d
    ON CONFLICT (user_id, document, version) DO NOTHING;
  END IF;

  UPDATE auth.users
  SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'pending_company'
  WHERE id = p_user_id;

  RETURN v_slug;
END;
$$;


-- ===== 20260516200000_festcore_push_per_tenant.sql =====
-- FestCore: notificações no celular separadas por empresa.
-- Cada aparelho fica ligado ao usuário E à empresa; quem participa de mais de uma
-- empresa recebe cada aviso só da empresa certa. Preferências: ligar/desligar e horário de silêncio.

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS user_agent text,
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz DEFAULT now();

-- O mesmo aparelho pode estar inscrito em mais de uma empresa
ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_endpoint_key;
DROP INDEX IF EXISTS public.push_subscriptions_endpoint_tenant_key;
CREATE UNIQUE INDEX push_subscriptions_endpoint_tenant_key
  ON public.push_subscriptions (endpoint, tenant_id);
CREATE INDEX IF NOT EXISTS push_subscriptions_tenant_idx ON public.push_subscriptions (tenant_id);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  quiet_start time,          -- início do silêncio (ex.: 22:00); nulo = sem silêncio
  quiet_end time,            -- fim do silêncio (ex.: 07:00)
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tenant_id)
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_preferences_own ON public.notification_preferences;
CREATE POLICY notification_preferences_own ON public.notification_preferences
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND tenant_id IN (SELECT public.current_tenant_ids()));


-- ===== 20260516300000_festcore_stripe_billing.sql =====
-- FestCore: cobrança dos planos pela Stripe (assinatura mensal/anual, troca de plano,
-- bloqueio ao vencer e reembolso automático em 7 dias).

-- Primeiro pagamento (para o prazo de reembolso de 7 dias)
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS stripe_first_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS stripe_first_invoice_id text;

-- Configurações internas da plataforma (segredo do webhook, ids da Stripe). Só o servidor lê.
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
-- Sem políticas: ninguém pelo app lê ou grava; só funções do servidor (service role).
REVOKE ALL ON public.platform_settings FROM anon, authenticated;

-- Eventos recebidos da Stripe (evita processar o mesmo evento duas vezes; histórico para o admin)
CREATE TABLE IF NOT EXISTS public.billing_events (
  id text PRIMARY KEY,                 -- id do evento na Stripe
  type text NOT NULL,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  livemode boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  summary jsonb
);
CREATE INDEX IF NOT EXISTS billing_events_tenant_idx ON public.billing_events (tenant_id, created_at DESC);
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS billing_events_admin ON public.billing_events;
CREATE POLICY billing_events_admin ON public.billing_events
  FOR SELECT TO authenticated USING (public.is_platform_admin());

-- Reembolsos (um por empresa)
CREATE TABLE IF NOT EXISTS public.billing_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  stripe_refund_id text,
  stripe_subscription_id text,
  amount numeric(12,2),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.billing_refunds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS billing_refunds_read ON public.billing_refunds;
CREATE POLICY billing_refunds_read ON public.billing_refunds
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());

-- Notificações no celular em todos os planos
update public.plans set feature_ids = array_append(feature_ids, 'notifications_pwa') where name='essencial' and not ('notifications_pwa' = any(feature_ids));

-- ===== 20260516400000_festcore_new_prices.sql =====
-- Novos valores dos planos (15/11/2026): Essencial 89, Impulso 129, Elite 189. Anual = 10x o mensal (2 meses grátis).
-- Os preços na Stripe são recriados pelo botão "Configurar na Stripe" (Admin → Configurações).
UPDATE public.plans SET price_monthly = 89,  price_yearly = 890  WHERE name = 'essencial';
UPDATE public.plans SET price_monthly = 129, price_yearly = 1290 WHERE name = 'impulso';
UPDATE public.plans SET price_monthly = 189, price_yearly = 1890 WHERE name = 'elite';

-- ===== 20260516500000_festcore_onboarding_v2.sql =====
-- Etapa F: onboarding novo, tour e conquistas de plano.
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS skipped_steps text[] DEFAULT '{}';
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS current_step text;
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS tour_done boolean DEFAULT false;
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS celebrated_plan text;
ALTER TABLE public.tenant_onboarding ADD COLUMN IF NOT EXISTS checklist_dismissed boolean DEFAULT false;

-- Empresas que já tinham concluído o onboarding antigo não veem o tour de novo
UPDATE public.tenant_onboarding SET tour_done = true WHERE completed = true AND tour_done IS DISTINCT FROM true;

-- Plano já ativo hoje conta como comemorado (a comemoração é só para ativações/subidas daqui em diante)
UPDATE public.tenant_onboarding o
   SET celebrated_plan = p.name
  FROM public.tenants t JOIN public.plans p ON p.id = t.plan_id
 WHERE o.tenant_id = t.id AND t.plan_status IN ('active','past_due') AND o.celebrated_plan IS NULL;

-- Contagens para a lista "Primeiros passos" (uma chamada só, respeitando a empresa do usuário)
CREATE OR REPLACE FUNCTION public.get_getting_started(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE r jsonb;
BEGIN
  IF NOT (p_tenant_id = ANY (public.current_tenant_ids()) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'sem acesso';
  END IF;
  SELECT jsonb_build_object(
    'clients',   (SELECT count(*) FROM public.clients   WHERE tenant_id = p_tenant_id),
    'contracts', (SELECT count(*) FROM public.contracts WHERE tenant_id = p_tenant_id),
    'payments',  (SELECT count(*) FROM public.payments  WHERE tenant_id = p_tenant_id),
    'visits',    (SELECT count(*) FROM public.visits    WHERE tenant_id = p_tenant_id)
  ) INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.get_getting_started(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_getting_started(uuid) TO authenticated;

-- ===== 20260516600000_festcore_support.sql =====
-- Etapa G: suporte dentro do sistema (empresa ↔ administrador da plataforma)

-- Correção da Etapa F: current_tenant_ids() devolve um conjunto (não uma lista)
CREATE OR REPLACE FUNCTION public.get_getting_started(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE r jsonb;
BEGIN
  IF NOT (p_tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'sem acesso';
  END IF;
  SELECT jsonb_build_object(
    'clients',   (SELECT count(*) FROM public.clients   WHERE tenant_id = p_tenant_id),
    'contracts', (SELECT count(*) FROM public.contracts WHERE tenant_id = p_tenant_id),
    'payments',  (SELECT count(*) FROM public.payments  WHERE tenant_id = p_tenant_id),
    'visits',    (SELECT count(*) FROM public.visits    WHERE tenant_id = p_tenant_id)
  ) INTO r;
  RETURN r;
END $$;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  subject text,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_sender text CHECK (last_sender IN ('tenant','admin','system')),
  last_preview text,
  waiting_since timestamptz,              -- desde quando a empresa espera resposta (null = respondido)
  first_response_at timestamptz,
  unread_tenant int NOT NULL DEFAULT 0,
  unread_admin int NOT NULL DEFAULT 0,
  closed_at timestamptz,
  closed_by text CHECK (closed_by IN ('tenant','admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_tickets_tenant_idx ON public.support_tickets (tenant_id, status, last_message_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON public.support_tickets (status, last_message_at DESC);
-- No máximo um atendimento aberto por empresa
CREATE UNIQUE INDEX IF NOT EXISTS support_tickets_one_open ON public.support_tickets (tenant_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('tenant','admin','system')),
  sender_name text,
  body text NOT NULL DEFAULT '',
  attachment_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_messages_ticket_idx ON public.support_messages (ticket_id, created_at);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

-- Leitura: equipe da empresa ou administrador. Escrita só pelas funções abaixo.
DROP POLICY IF EXISTS support_tickets_read ON public.support_tickets;
CREATE POLICY support_tickets_read ON public.support_tickets FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());
DROP POLICY IF EXISTS support_messages_read ON public.support_messages;
CREATE POLICY support_messages_read ON public.support_messages FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());

-- Enviar mensagem (abre atendimento novo se a empresa não tiver um aberto)
CREATE OR REPLACE FUNCTION public.support_send(
  p_tenant_id uuid, p_body text, p_attachment text DEFAULT NULL, p_ticket_id uuid DEFAULT NULL, p_as_admin boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_ticket public.support_tickets;
  v_body text := left(coalesce(trim(p_body), ''), 4000);
  v_name text;
  v_msg uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'sem sessão'; END IF;
  IF v_body = '' AND p_attachment IS NULL THEN RAISE EXCEPTION 'mensagem vazia'; END IF;

  IF p_as_admin THEN
    IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'admin';
    SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
    IF v_ticket.id IS NULL THEN RAISE EXCEPTION 'atendimento não encontrado'; END IF;
    IF v_ticket.status <> 'open' THEN RAISE EXCEPTION 'atendimento encerrado'; END IF;
    v_name := 'Suporte FestCore';
  ELSE
    IF NOT (p_tenant_id IN (SELECT public.current_tenant_ids())) THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'tenant';
    SELECT * INTO v_ticket FROM public.support_tickets WHERE tenant_id = p_tenant_id AND status = 'open' LIMIT 1;
    IF v_ticket.id IS NULL THEN
      INSERT INTO public.support_tickets (tenant_id, created_by, subject, waiting_since)
      VALUES (p_tenant_id, v_uid, left(v_body, 80), now())
      RETURNING * INTO v_ticket;
    END IF;
    SELECT coalesce(raw_user_meta_data->>'full_name', email) INTO v_name FROM auth.users WHERE id = v_uid;
  END IF;

  -- Anexo só dentro da pasta da própria empresa
  IF p_attachment IS NOT NULL AND split_part(p_attachment, '/', 1) <> v_ticket.tenant_id::text THEN
    RAISE EXCEPTION 'anexo inválido';
  END IF;

  INSERT INTO public.support_messages (ticket_id, tenant_id, sender_id, sender_role, sender_name, body, attachment_path)
  VALUES (v_ticket.id, v_ticket.tenant_id, v_uid, v_role, v_name, v_body, p_attachment)
  RETURNING id INTO v_msg;

  UPDATE public.support_tickets SET
    last_message_at = now(),
    last_sender = v_role,
    last_preview = CASE WHEN v_body = '' THEN '📷 Imagem' ELSE left(v_body, 140) END,
    unread_admin = CASE WHEN v_role = 'tenant' THEN unread_admin + 1 ELSE unread_admin END,
    unread_tenant = CASE WHEN v_role = 'admin' THEN unread_tenant + 1 ELSE unread_tenant END,
    waiting_since = CASE WHEN v_role = 'tenant' THEN coalesce(waiting_since, now()) ELSE NULL END,
    first_response_at = CASE WHEN v_role = 'admin' THEN coalesce(first_response_at, now()) ELSE first_response_at END,
    updated_at = now()
  WHERE id = v_ticket.id;

  RETURN jsonb_build_object('ticket_id', v_ticket.id, 'message_id', v_msg);
END $$;

-- Marcar como lido
CREATE OR REPLACE FUNCTION public.support_mark_read(p_ticket_id uuid, p_as_admin boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_as_admin THEN
    IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem acesso'; END IF;
    UPDATE public.support_tickets SET unread_admin = 0 WHERE id = p_ticket_id;
  ELSE
    UPDATE public.support_tickets SET unread_tenant = 0
     WHERE id = p_ticket_id AND tenant_id IN (SELECT public.current_tenant_ids());
  END IF;
END $$;

-- Encerrar atendimento
CREATE OR REPLACE FUNCTION public.support_close(p_ticket_id uuid, p_as_admin boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_ticket public.support_tickets; v_role text;
BEGIN
  SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
  IF v_ticket.id IS NULL OR v_ticket.status <> 'open' THEN RETURN; END IF;
  IF p_as_admin THEN
    IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'admin';
  ELSE
    IF NOT (v_ticket.tenant_id IN (SELECT public.current_tenant_ids())) THEN RAISE EXCEPTION 'sem acesso'; END IF;
    v_role := 'tenant';
  END IF;
  INSERT INTO public.support_messages (ticket_id, tenant_id, sender_role, sender_name, body)
  VALUES (v_ticket.id, v_ticket.tenant_id, 'system', 'FestCore',
          CASE WHEN v_role = 'admin' THEN 'Atendimento encerrado pelo suporte.' ELSE 'Atendimento encerrado por você.' END);
  UPDATE public.support_tickets SET status = 'closed', closed_at = now(), closed_by = v_role, waiting_since = NULL,
         last_sender = 'system', last_message_at = now(), updated_at = now()
   WHERE id = v_ticket.id;
END $$;

REVOKE ALL ON FUNCTION public.support_send(uuid, text, text, uuid, boolean) FROM public, anon;
REVOKE ALL ON FUNCTION public.support_mark_read(uuid, boolean) FROM public, anon;
REVOKE ALL ON FUNCTION public.support_close(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.support_send(uuid, text, text, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_mark_read(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_close(uuid, boolean) TO authenticated;

-- Conversa em tempo real
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

-- Anexos (imagens) em pasta privada por empresa: <tenant_id>/<arquivo>
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('support', 'support', false, 8388608, ARRAY['image/png','image/jpeg','image/webp','image/gif','image/heic'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS support_files_read ON storage.objects;
CREATE POLICY support_files_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'support' AND (
    (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t) OR public.is_platform_admin()));
DROP POLICY IF EXISTS support_files_insert ON storage.objects;
CREATE POLICY support_files_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'support' AND (
    (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t) OR public.is_platform_admin()));


-- ===== 20260516700000_festcore_plan_audit.sql =====
-- Auditoria dos planos (15/11/2026)
-- 1) Orçamentos passa a ser do Impulso em diante
-- 2) Leitura de comprovantes por IA (ai_receipts) em TODOS os planos
-- 3) Site público sabe quando esconder a marca FestCore (whitelabel com plano pago ativo)
-- 4) Registro de uso de IA, com limite diário por empresa

UPDATE public.plans SET feature_ids = array_remove(feature_ids, 'tab_budgets') WHERE name = 'essencial';
UPDATE public.plans SET feature_ids = array_append(feature_ids, 'ai_receipts')
 WHERE name IN ('essencial','impulso','elite') AND NOT ('ai_receipts' = ANY (feature_ids));

CREATE TABLE IF NOT EXISTS public.ai_usage (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_tenant_day ON public.ai_usage (tenant_id, kind, created_at DESC);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_usage_read ON public.ai_usage;
CREATE POLICY ai_usage_read ON public.ai_usage FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin());

CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (
  id uuid, name text, slug text, logo_url text, phone text, email text,
  street text, number text, complement text, neighborhood text, city text, state text, cep text,
  settings jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'hide_branding', (t.plan_status IN ('active','past_due') AND 'whitelabel' = ANY (coalesce(p.feature_ids, '{}')))
         )) AS settings
  FROM public.tenants t
  LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.slug = p_slug AND t.is_active = true
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;


-- ===== 20260516800000_festcore_team_invites.sql =====
-- FestCore — Equipe de verdade: convites por link, limite de usuários do plano, lista e remoção.
-- Antes: o botão "Convidar" só mostrava uma mensagem e a lista não enxergava os outros membros.

CREATE TABLE IF NOT EXISTS public.tenant_invites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email       text NOT NULL,
  role        text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  token       text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','canceled')),
  invited_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at  timestamptz NOT NULL DEFAULT now() + interval '14 days',
  created_at  timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz
);
CREATE INDEX IF NOT EXISTS tenant_invites_tenant_idx ON public.tenant_invites (tenant_id, status);
ALTER TABLE public.tenant_invites ENABLE ROW LEVEL SECURITY;
-- Sem políticas: tudo passa pelas funções abaixo (security definer).

-- Limite de usuários: plano pago ativo → max_users_count; teste grátis → 15; sem plano → 1
CREATE OR REPLACE FUNCTION public.tenant_user_limit(p_tenant uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN t.plan_status = 'trial' AND t.trial_ends_at > now() THEN 15
    WHEN t.plan_status IN ('active','past_due') AND NOT coalesce(t.plan_expires_at < now(), false)
      THEN coalesce(p.max_users_count, 1)
    ELSE 1 END
  FROM public.tenants t LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.id = p_tenant;
$$;

CREATE OR REPLACE FUNCTION public.team_is_manager(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.tenant_members
                 WHERE tenant_id = p_tenant AND user_id = auth.uid() AND is_active AND role IN ('owner','admin'))
      OR public.is_platform_admin();
$$;

-- Lista de membros + convites pendentes (qualquer membro vê)
CREATE OR REPLACE FUNCTION public.team_list(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT (p_tenant IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Sem acesso a esta empresa';
  END IF;
  RETURN jsonb_build_object(
    'limit', public.tenant_user_limit(p_tenant),
    'can_manage', public.team_is_manager(p_tenant),
    'me', auth.uid(),
    'members', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', m.id, 'user_id', m.user_id, 'role', m.role, 'joined_at', m.joined_at,
               'email', u.email, 'name', coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)))
             ORDER BY (m.role = 'owner') DESC, m.joined_at)
      FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
      WHERE m.tenant_id = p_tenant AND m.is_active), '[]'::jsonb),
    'invites', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'role', i.role, 'token', i.token,
                                          'expires_at', i.expires_at, 'created_at', i.created_at)
             ORDER BY i.created_at DESC)
      FROM public.tenant_invites i
      WHERE i.tenant_id = p_tenant AND i.status = 'pending' AND i.expires_at > now()
        AND public.team_is_manager(p_tenant)), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.team_invite(p_tenant uuid, p_email text, p_role text DEFAULT 'member')
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_email text := lower(trim(p_email));
  v_used integer;
  v_token text;
BEGIN
  IF NOT public.team_is_manager(p_tenant) THEN RAISE EXCEPTION 'Só o dono ou um administrador pode convidar'; END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
  IF p_role NOT IN ('member','admin') THEN RAISE EXCEPTION 'Função inválida'; END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
             WHERE m.tenant_id = p_tenant AND m.is_active AND lower(u.email) = v_email) THEN
    RAISE EXCEPTION 'Essa pessoa já faz parte da equipe';
  END IF;

  -- Já existe convite aberto para esse e-mail: devolve o mesmo link
  SELECT token INTO v_token FROM public.tenant_invites
   WHERE tenant_id = p_tenant AND lower(email) = v_email AND status = 'pending' AND expires_at > now()
   LIMIT 1;
  IF v_token IS NOT NULL THEN
    UPDATE public.tenant_invites SET role = p_role WHERE token = v_token;
    RETURN v_token;
  END IF;

  SELECT (SELECT count(*) FROM public.tenant_members WHERE tenant_id = p_tenant AND is_active)
       + (SELECT count(*) FROM public.tenant_invites WHERE tenant_id = p_tenant AND status = 'pending' AND expires_at > now())
    INTO v_used;
  IF v_used >= public.tenant_user_limit(p_tenant) THEN
    RAISE EXCEPTION 'Limite de usuários do seu plano atingido';
  END IF;

  INSERT INTO public.tenant_invites (tenant_id, email, role, invited_by)
  VALUES (p_tenant, v_email, p_role, auth.uid())
  RETURNING token INTO v_token;
  RETURN v_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.team_invite_cancel(p_invite uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.tenant_invites WHERE id = p_invite;
  IF v_tenant IS NULL OR NOT public.team_is_manager(v_tenant) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  UPDATE public.tenant_invites SET status = 'canceled' WHERE id = p_invite AND status = 'pending';
END;
$$;

CREATE OR REPLACE FUNCTION public.team_remove(p_member uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_row public.tenant_members;
BEGIN
  SELECT * INTO v_row FROM public.tenant_members WHERE id = p_member;
  IF v_row.id IS NULL OR NOT public.team_is_manager(v_row.tenant_id) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF v_row.role = 'owner' THEN RAISE EXCEPTION 'O dono da conta não pode ser removido'; END IF;
  UPDATE public.tenant_members SET is_active = false WHERE id = p_member;
END;
$$;

-- Página do convite (pode ser aberta sem login): mostra só o necessário
CREATE OR REPLACE FUNCTION public.team_invite_info(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
           'tenant_name', t.name, 'logo_url', t.logo_url, 'email', i.email, 'role', i.role,
           'status', CASE WHEN i.status = 'pending' AND i.expires_at <= now() THEN 'expired' ELSE i.status END,
           'invited_by', coalesce(u.raw_user_meta_data->>'full_name', NULL))
  FROM public.tenant_invites i
  JOIN public.tenants t ON t.id = i.tenant_id
  LEFT JOIN auth.users u ON u.id = i.invited_by
  WHERE i.token = p_token;
$$;

CREATE OR REPLACE FUNCTION public.team_invite_accept(p_token text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.tenant_invites;
  v_slug text;
  v_used integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Entre na sua conta para aceitar o convite'; END IF;
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
  SELECT * INTO v_inv FROM public.tenant_invites WHERE token = p_token FOR UPDATE;
  IF v_inv.id IS NULL OR v_inv.status = 'canceled' THEN RAISE EXCEPTION 'Convite não encontrado ou cancelado'; END IF;
  SELECT slug INTO v_slug FROM public.tenants WHERE id = v_inv.tenant_id;

  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid AND is_active) THEN
    RETURN v_slug;  -- já é da equipe
  END IF;
  IF v_inv.status = 'accepted' THEN RAISE EXCEPTION 'Este convite já foi usado'; END IF;
  IF v_inv.expires_at <= now() THEN RAISE EXCEPTION 'Este convite venceu. Peça um novo link'; END IF;
  IF lower(v_inv.email) <> v_email THEN
    RAISE EXCEPTION 'Este convite é para %. Entre com esse e-mail.', v_inv.email;
  END IF;

  SELECT count(*) INTO v_used FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND is_active;
  IF v_used >= public.tenant_user_limit(v_inv.tenant_id) THEN
    RAISE EXCEPTION 'A equipe deste espaço já está no limite do plano';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid) THEN
    UPDATE public.tenant_members SET is_active = true, role = v_inv.role, joined_at = now()
     WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid;
  ELSE
    INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES (v_inv.tenant_id, v_uid, v_inv.role);
  END IF;
  UPDATE public.tenant_invites SET status = 'accepted', accepted_by = v_uid, accepted_at = now() WHERE id = v_inv.id;
  RETURN v_slug;
END;
$$;

-- Cadastro com confirmação de e-mail vindo de um convite: entra na equipe em vez de criar empresa
CREATE OR REPLACE FUNCTION public.complete_signup(p_company jsonb DEFAULT NULL::jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_company jsonb;
  v_invite text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Faça login para concluir o cadastro'; END IF;
  SELECT coalesce(p_company, raw_user_meta_data->'pending_company'), raw_user_meta_data->>'pending_invite'
    INTO v_company, v_invite FROM auth.users WHERE id = v_uid;
  IF p_company IS NULL AND v_invite IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE user_id = v_uid AND is_active) THEN
    BEGIN
      RETURN public.team_invite_accept(v_invite);
    EXCEPTION WHEN others THEN
      RETURN NULL;
    END;
  END IF;
  IF v_company IS NULL AND NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE user_id = v_uid) THEN
    RETURN NULL;
  END IF;
  RETURN public.create_tenant_for_user(v_uid, v_company);
END;
$function$;

REVOKE ALL ON FUNCTION public.tenant_user_limit(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_is_manager(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_list(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_invite(uuid, text, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_invite_cancel(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_remove(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.team_invite_accept(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.tenant_user_limit(uuid), public.team_is_manager(uuid), public.team_list(uuid),
  public.team_invite(uuid, text, text), public.team_invite_cancel(uuid), public.team_remove(uuid),
  public.team_invite_accept(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.team_invite_info(text) TO anon, authenticated;


-- ===== 20260516900000_festcore_site_media.sql =====
-- FestCore — Fotos e vídeos do espaço para o site público (tela "Site de reservas").
-- Bucket público para leitura; só membros da empresa enviam/apagam, sempre na pasta <tenant_id>/.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('site-media', 'site-media', true, 52428800,
        ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime','video/webm'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "site_media_read" ON storage.objects;
CREATE POLICY "site_media_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'site-media');

DROP POLICY IF EXISTS "site_media_insert" ON storage.objects;
CREATE POLICY "site_media_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-media' AND (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t));

DROP POLICY IF EXISTS "site_media_update" ON storage.objects;
CREATE POLICY "site_media_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'site-media' AND (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t));

DROP POLICY IF EXISTS "site_media_delete" ON storage.objects;
CREATE POLICY "site_media_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'site-media' AND (storage.foldername(name))[1] IN (SELECT t::text FROM public.current_tenant_ids() t));


-- ===== 20260517000000_festcore_reserved_slugs.sql =====
-- FestCore — Endereço público festcore.com.br/nome-do-espaco: nomes reservados não podem virar endereço de espaço.
CREATE OR REPLACE FUNCTION public.is_reserved_slug(p_slug text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(p_slug) = ANY (ARRAY[
    'app','api','www','admin','auth','login','cadastro','convite','redefinir-senha','termos','privacidade',
    'planos','precos','p','sign','assinar','agendar-visita','datas-eventos','orcamento','pagamento','contrato',
    'termo-chaves','visita','brand','icons','images','assets','static','manifest','sw','suporte','ajuda','blog',
    'site','festcore','dashboard','settings'
  ]);
$$;

CREATE OR REPLACE FUNCTION public.unique_tenant_slug(p_name text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_base text := left(coalesce(nullif(public.slugify_public(p_name), ''), 'espaco'), 40);
  v_slug text;
  i int := 2;
BEGIN
  IF public.is_reserved_slug(v_base) THEN v_base := 'espaco-' || v_base; END IF;
  v_slug := v_base;
  WHILE EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_slug) LOOP
    v_slug := v_base || '-' || i;
    i := i + 1;
  END LOOP;
  RETURN v_slug;
END;
$function$;


-- ===== 20260517100000_festcore_blocks_metrics_site.sql =====
-- ============================================================================
-- FestCore — bloqueio de datas, métricas do site e desenho do site público
--  1) date_blocks: a empresa bloqueia datas (manutenção, reserva própria...). A data some do
--     site público como livre e, se marcado, não aceita visitas.
--  2) site_sessions / site_events: medição própria e anônima do site de cada espaço (e da
--     apresentação do FestCore, com tenant_id nulo). Sem nome, telefone ou e-mail: só um código
--     aleatório do navegador. Grava só pela função track_site; lê pela site_metrics.
--  3) settings.site_design passa a ser entregue pela função pública (modelo, cores, textos e
--     blocos do site montado pela empresa ou pela IA).
--  4) Planos: relatório do contador e métricas do site só no Elite.
-- ============================================================================

-- ─── 1) Bloqueio de datas ───────────────────────────────────────────────────
create table if not exists public.date_blocks (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants (id) on delete cascade,
  user_id      uuid references auth.users (id) on delete set null,
  start_date   date not null,
  end_date     date not null,
  kind         text not null default 'manutencao' check (kind in ('manutencao', 'reserva_propria', 'outro')),
  note         text,
  block_visits boolean not null default true,
  created_at   timestamptz not null default now(),
  check (end_date >= start_date)
);
comment on table public.date_blocks is 'Datas bloqueadas pela empresa (manutenção, uso próprio). Aparecem como ocupadas no site público.';
create index if not exists date_blocks_tenant_dates_idx on public.date_blocks (tenant_id, start_date, end_date);

drop trigger if exists date_blocks_fill on public.date_blocks;
create trigger date_blocks_fill before insert on public.date_blocks
  for each row execute function public.fill_tenant_and_user();

alter table public.date_blocks enable row level security;
drop policy if exists "empresa vê bloqueios" on public.date_blocks;
drop policy if exists "empresa cria bloqueios" on public.date_blocks;
drop policy if exists "empresa altera bloqueios" on public.date_blocks;
drop policy if exists "empresa apaga bloqueios" on public.date_blocks;
create policy "empresa vê bloqueios" on public.date_blocks for select to authenticated
  using (tenant_id in (select public.current_tenant_ids()));
create policy "empresa cria bloqueios" on public.date_blocks for insert to authenticated
  with check (tenant_id in (select public.current_tenant_ids()));
create policy "empresa altera bloqueios" on public.date_blocks for update to authenticated
  using (tenant_id in (select public.current_tenant_ids()))
  with check (tenant_id in (select public.current_tenant_ids()));
create policy "empresa apaga bloqueios" on public.date_blocks for delete to authenticated
  using (tenant_id in (select public.current_tenant_ids()));
grant select, insert, update, delete on public.date_blocks to authenticated;

-- ─── 2) Métricas do site ────────────────────────────────────────────────────
create table if not exists public.site_sessions (
  id          uuid primary key,
  tenant_id   uuid references public.tenants (id) on delete cascade,   -- nulo = apresentação do FestCore
  visitor_id  uuid not null,
  started_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  channel     text not null default 'Direto',
  source      text,
  medium      text,
  campaign    text,
  referrer    text,
  landing     text,
  device      text,
  in_app      text,
  events      integer not null default 0
);
comment on table public.site_sessions is 'Visitas anônimas ao site de cada espaço (tenant_id) ou à apresentação do FestCore (tenant_id nulo).';

create table if not exists public.site_events (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.site_sessions (id) on delete cascade,
  tenant_id   uuid references public.tenants (id) on delete cascade,
  visitor_id  uuid not null,
  created_at  timestamptz not null default now(),
  name        text not null,
  step        text,
  props       jsonb
);
comment on table public.site_events is 'O que aconteceu em cada visita: página, data escolhida, visita agendada, clique no WhatsApp...';

create index if not exists site_sessions_tenant_started_idx on public.site_sessions (tenant_id, started_at);
create index if not exists site_events_tenant_at_idx on public.site_events (tenant_id, created_at);
create index if not exists site_events_session_idx on public.site_events (session_id);

alter table public.site_sessions enable row level security;
alter table public.site_events enable row level security;
revoke all on public.site_sessions, public.site_events from anon, authenticated;

create or replace function public.track_site(p jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sid    uuid;
  v_vid    uuid;
  v_tenant uuid;
  v_slug   text := nullif(left(p->>'slug', 80), '');
  v_meta   jsonb := coalesce(p->'meta', '{}'::jsonb);
  v_evs    jsonb := coalesce(p->'events', '[]'::jsonb);
  v_count  integer;
  v_owner  uuid;
  e        jsonb;
  v_name   text;
  v_props  jsonb;
begin
  begin
    v_sid := (p->>'sid')::uuid;
    v_vid := (p->>'vid')::uuid;
  exception when others then
    return;
  end;
  if v_sid is null or v_vid is null or jsonb_typeof(v_evs) <> 'array' then return; end if;
  if jsonb_array_length(v_evs) = 0 or jsonb_array_length(v_evs) > 30 or length(p::text) > 12000 then return; end if;

  if v_slug is not null then
    select t.id into v_tenant from public.tenants t where t.slug = v_slug and t.is_active = true;
    if v_tenant is null then return; end if;
  end if;

  insert into public.site_sessions as s (id, tenant_id, visitor_id, channel, source, medium, campaign, referrer, landing, device, in_app)
  values (
    v_sid, v_tenant, v_vid,
    coalesce(nullif(left(v_meta->>'channel', 40), ''), 'Direto'),
    nullif(left(v_meta->>'source', 60), ''),
    nullif(left(v_meta->>'medium', 60), ''),
    nullif(left(v_meta->>'campaign', 80), ''),
    nullif(left(v_meta->>'referrer', 120), ''),
    nullif(left(v_meta->>'landing', 120), ''),
    nullif(left(v_meta->>'device', 20), ''),
    nullif(left(v_meta->>'in_app', 20), '')
  )
  on conflict (id) do update set last_seen = now()
  returning s.events, s.tenant_id into v_count, v_owner;

  -- Uma visita pertence a um só site; mais de 600 eventos é robô.
  if v_owner is distinct from v_tenant or v_count > 600 then return; end if;

  for e in select * from jsonb_array_elements(v_evs) loop
    v_name := e->>'n';
    continue when v_name is null or v_name not in (
      'pagina', 'data', 'galeria', 'whatsapp', 'instagram', 'reservar', 'visita_aberta', 'visita_etapa',
      'visita_agendada', 'orcamento_aberto', 'orcamento_aprovado', 'contrato_aberto', 'contrato_assinado',
      'cta_teste', 'cadastro'
    );
    v_props := case when jsonb_typeof(e->'p') = 'object' then e->'p' else '{}'::jsonb end;
    if length(v_props::text) > 600 then v_props := '{}'::jsonb; end if;
    insert into public.site_events (session_id, tenant_id, visitor_id, name, step, props)
    values (v_sid, v_tenant, v_vid, v_name, nullif(left(e->>'s', 40), ''), nullif(v_props, '{}'::jsonb));
  end loop;

  update public.site_sessions set events = events + jsonb_array_length(v_evs), last_seen = now() where id = v_sid;
end;
$$;
revoke all on function public.track_site(jsonb) from public;
grant execute on function public.track_site(jsonb) to anon, authenticated;

-- Leitura para a tela de métricas (membros da empresa; nulo = apresentação, só admin da plataforma)
create or replace function public.site_metrics(p_tenant uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  out jsonb;
begin
  if p_tenant is null then
    if not exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()) then
      raise exception 'sem permissão';
    end if;
  elsif p_tenant not in (select public.current_tenant_ids()) then
    raise exception 'sem permissão';
  end if;

  with
  ev as (
    select e.*, s.channel, s.campaign, s.medium, s.device
    from public.site_events e
    join public.site_sessions s on s.id = e.session_id
    where e.tenant_id is not distinct from p_tenant and e.created_at >= p_from and e.created_at < p_to
  ),
  ses as (
    select distinct on (s.id) s.*
    from public.site_sessions s
    join ev on ev.session_id = s.id
  ),
  k as (
    select
      count(distinct visitor_id)                                                      as visitantes,
      count(distinct session_id)                                                      as visitas,
      count(distinct visitor_id) filter (where name = 'pagina' and step = 'datas')    as viram_datas,
      count(distinct visitor_id) filter (where name = 'data')                         as escolheram_data,
      count(distinct visitor_id) filter (where name = 'galeria')                      as viram_fotos,
      count(distinct visitor_id) filter (where name = 'visita_aberta')                as abriram_visita,
      count(distinct visitor_id) filter (where name = 'visita_agendada')              as agendaram_visita,
      count(*)                   filter (where name = 'whatsapp')                     as cliques_whatsapp,
      count(distinct visitor_id) filter (where name = 'whatsapp')                     as pessoas_whatsapp,
      count(distinct visitor_id) filter (where name = 'reservar')                     as clicaram_reservar,
      count(distinct session_id) filter (where name = 'orcamento_aberto')             as orcamentos_abertos,
      count(distinct session_id) filter (where name = 'contrato_assinado')            as contratos_assinados,
      count(distinct visitor_id) filter (where name = 'cta_teste')                    as clicaram_teste,
      count(distinct visitor_id) filter (where name = 'cadastro')                     as cadastros
    from ev
  )
  select jsonb_build_object(
    'kpis', (select to_jsonb(k) from k),
    'canais', coalesce((
      select jsonb_agg(c order by c.visitas desc)
      from (
        select s.channel as canal, count(*) as visitas, count(distinct s.visitor_id) as visitantes,
               (select count(distinct ev.visitor_id) from ev where ev.channel = s.channel and ev.name in ('visita_agendada', 'whatsapp', 'cadastro')) as contatos,
               coalesce((
                 select jsonb_agg(x order by x.visitas desc)
                 from (
                   select coalesce(s2.campaign, s2.medium) as nome, count(*) as visitas
                   from ses s2
                   where s2.channel = s.channel and coalesce(s2.campaign, s2.medium) is not null
                   group by 1
                 ) x
               ), '[]'::jsonb) as campanhas
        from ses s
        group by s.channel
      ) c
    ), '[]'::jsonb),
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'visitantes', v, 'contatos', r) order by dia)
      from (
        select (created_at at time zone 'America/Sao_Paulo')::date as dia,
               count(distinct visitor_id) as v,
               count(distinct visitor_id) filter (where name in ('visita_agendada', 'whatsapp', 'cadastro')) as r
        from ev group by 1
      ) d
    ), '[]'::jsonb),
    'aparelhos', coalesce((
      select jsonb_agg(jsonb_build_object('aparelho', coalesce(device, 'outro'), 'visitas', n) order by n desc)
      from (select device, count(*) as n from ses group by 1) a
    ), '[]'::jsonb),
    'no_app', coalesce((
      select jsonb_agg(jsonb_build_object('app', in_app, 'visitas', n) order by n desc)
      from (select in_app, count(*) as n from ses where in_app is not null group by 1) a
    ), '[]'::jsonb),
    'paginas', coalesce((
      select jsonb_agg(jsonb_build_object('pagina', step, 'visitantes', n) order by n desc)
      from (select step, count(distinct visitor_id) as n from ev where name = 'pagina' and step is not null group by 1) pg
    ), '[]'::jsonb),
    'datas_procuradas', coalesce((
      select jsonb_agg(jsonb_build_object('mes', mes, 'vezes', n) order by mes)
      from (select props->>'mes' as mes, count(*) as n from ev where name = 'data' and props ? 'mes' group by 1) dp
    ), '[]'::jsonb)
  ) into out;
  return out;
end;
$$;
revoke all on function public.site_metrics(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.site_metrics(uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.site_metrics_cleanup()
returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public.site_sessions where last_seen < now() - interval '13 months';
$$;
revoke all on function public.site_metrics_cleanup() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'festcore-metricas-limpeza';
    perform cron.schedule('festcore-metricas-limpeza', '40 7 * * *', 'select public.site_metrics_cleanup()');
  end if;
end $$;

-- ─── 3) Site público: entrega também o desenho do site (site_design) ─────────
create or replace function public.get_public_tenant_by_slug(p_slug text)
returns table(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text,
              complement text, neighborhood text, city text, state text, cep text, settings jsonb)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  select t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'site_design',   t.settings->'site_design',
           'hide_branding', (t.plan_status in ('active','past_due') and 'whitelabel' = any (coalesce(p.feature_ids, '{}')))
         )) as settings
  from public.tenants t
  left join public.plans p on p.id = t.plan_id
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;

-- ─── 4) Planos ───────────────────────────────────────────────────────────────
update public.plans
   set feature_ids = (select array_agg(distinct f) from unnest(feature_ids || array['report_accountant', 'site_metrics']) f)
 where name = 'elite';
update public.plans
   set features = '["Tudo do Impulso", "Relatório para o contador", "Métricas do site", "Consultor financeiro com IA", "Domínio próprio no site de reservas", "Suporte prioritário", "15 usuários"]'::jsonb
 where name = 'elite';
update public.plans
   set features = '["Tudo do Essencial", "Relatórios em PDF: financeiro do mês e locações futuras", "Orçamentos", "Site sem a marca FestCore", "Cartão de crédito no sinal", "5 usuários"]'::jsonb
 where name = 'impulso';

-- ─── 5) Datas bloqueadas para o site público (sem expor o motivo) ─────────────
create or replace function public.get_public_blocked_dates(p_slug text, p_from date, p_to date)
returns table(day date, block_visits boolean)
language sql stable security definer set search_path = public, pg_temp
as $$
  select d::date as day, bool_or(b.block_visits) as block_visits
  from public.tenants t
  join public.date_blocks b on b.tenant_id = t.id
  cross join lateral generate_series(greatest(b.start_date, p_from), least(b.end_date, p_to), interval '1 day') d
  where t.slug = p_slug and t.is_active = true and b.end_date >= p_from and b.start_date <= p_to
    and p_to - p_from <= 400
  group by 1;
$$;
revoke all on function public.get_public_blocked_dates(text, date, date) from public;
grant execute on function public.get_public_blocked_dates(text, date, date) to anon, authenticated;


-- ===== 20260517200000_festcore_recebimentos.sql =====
-- ============================================================================
-- FestCore — Etapa J: como o espaço recebe dos clientes
--  • Mercado Pago do espaço por "Conectar" (OAuth). Os tokens ficam só no servidor:
--    ninguém lê mercado_pago_settings pelo navegador (antes qualquer membro podia ler o token).
--  • Estado do login do Mercado Pago (mp_oauth_states), usado só pela função mp-oauth.
--  • payments_status: o que a tela Recebimentos precisa saber (sem tokens).
--  • mp_disconnect: o dono desliga a conta conectada.
--  • get_payment_options: o que o cliente vê na hora de pagar o sinal (pelo link secreto do contrato).
--  • Escolhas do espaço em tenants.settings.payments:
--      { pix: bool, card: bool, cash: bool,
--        pix_info: { key_type, key, beneficiary, city, bank }, cash_note }
-- ============================================================================

alter table public.mercado_pago_settings
  add column if not exists mp_user_id    text,
  add column if not exists mp_nickname   text,
  add column if not exists mp_email      text,
  add column if not exists refresh_token text,
  add column if not exists expires_at    timestamptz,
  add column if not exists live_mode     boolean,
  add column if not exists connected_via text,
  add column if not exists connected_by  uuid;

create unique index if not exists mercado_pago_settings_tenant_uidx on public.mercado_pago_settings (tenant_id) where tenant_id is not null;

-- Tokens só no servidor
drop policy if exists tenant_members_all on public.mercado_pago_settings;
alter table public.mercado_pago_settings enable row level security;
revoke all on public.mercado_pago_settings from anon, authenticated;

create table if not exists public.mp_oauth_states (
  state      text primary key,
  tenant_id  uuid not null references public.tenants (id) on delete cascade,
  user_id    uuid not null,
  return_to  text,
  created_at timestamptz not null default now()
);
alter table public.mp_oauth_states enable row level security;
revoke all on public.mp_oauth_states from anon, authenticated;

-- ─── Estado para a tela Recebimentos ───
create or replace function public.payments_status(p_tenant uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_mp record;
  v_settings jsonb;
  v_pix text;
begin
  if p_tenant not in (select public.current_tenant_ids())
     and not exists (select 1 from public.platform_admins where user_id = auth.uid()) then
    raise exception 'sem permissão';
  end if;
  select s.mp_nickname, s.mp_email, s.live_mode, s.updated_at, s.connected_via, (s.access_token is not null and s.access_token <> '') as has_token
    into v_mp
    from public.mercado_pago_settings s where s.tenant_id = p_tenant and s.is_active limit 1;
  select coalesce(t.settings, '{}'::jsonb) into v_settings from public.tenants t where t.id = p_tenant;
  -- chave Pix antiga (guardada por usuário) para quem ainda não salvou em Recebimentos
  select ps.pix_key into v_pix from public.pix_settings ps
   where ps.tenant_id = p_tenant or ps.user_id in (select tm.user_id from public.tenant_members tm where tm.tenant_id = p_tenant and tm.role in ('owner', 'admin'))
   order by (ps.tenant_id = p_tenant) desc nulls last, ps.updated_at desc nulls last limit 1;
  return jsonb_build_object(
    'mp', jsonb_build_object(
      'connected', coalesce(v_mp.has_token, false),
      'nickname', v_mp.mp_nickname, 'email', v_mp.mp_email, 'live_mode', v_mp.live_mode,
      'connected_at', v_mp.updated_at, 'via', v_mp.connected_via
    ),
    'legacy_pix_key', v_pix,
    'oauth_ready', true
  );
end;
$$;
revoke all on function public.payments_status(uuid) from public, anon;
grant execute on function public.payments_status(uuid) to authenticated;

create or replace function public.mp_disconnect(p_tenant uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.tenant_members tm where tm.tenant_id = p_tenant and tm.user_id = auth.uid() and tm.is_active and tm.role in ('owner', 'admin')) then
    raise exception 'Só o dono da conta pode desconectar o Mercado Pago.';
  end if;
  update public.mercado_pago_settings
     set is_active = false, access_token = null, refresh_token = null, public_key = null, updated_at = now()
   where tenant_id = p_tenant;
end;
$$;
revoke all on function public.mp_disconnect(uuid) from public, anon;
grant execute on function public.mp_disconnect(uuid) to authenticated;

-- ─── O que o cliente vê para pagar (pelo link secreto do contrato) ───
create or replace function public.get_payment_options(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_tenant uuid;
  v_user uuid;
  t record;
  pay jsonb;
  info jsonb;
  v_key text; v_bank text; v_name text;
  v_card boolean;
  v_mp boolean;
  v_plan_card boolean;
  v_whats text;
begin
  if coalesce(length(p_token), 0) < 8 then return null; end if;
  select c.tenant_id, cs.user_id into v_tenant, v_user
    from public.contract_signatures cs
    left join public.contracts c on c.id = cs.contract_id
   where cs.token = p_token limit 1;
  if v_tenant is null and v_user is not null then
    select tm.tenant_id into v_tenant from public.tenant_members tm where tm.user_id = v_user and tm.is_active limit 1;
  end if;
  if v_tenant is null then return null; end if;

  select tt.name, tt.city, tt.phone, coalesce(tt.settings, '{}'::jsonb) as settings, tt.plan_status, tt.trial_ends_at, tt.plan_expires_at, p.feature_ids
    into t
    from public.tenants tt left join public.plans p on p.id = tt.plan_id
   where tt.id = v_tenant;
  pay := coalesce(t.settings->'payments', '{}'::jsonb);
  info := coalesce(pay->'pix_info', '{}'::jsonb);

  v_key := nullif(trim(info->>'key'), '');
  v_bank := nullif(trim(info->>'bank'), '');
  v_name := nullif(trim(info->>'beneficiary'), '');
  if v_key is null then
    select ps.pix_key, ps.bank, ps.beneficiary_name into v_key, v_bank, v_name
      from public.pix_settings ps
     where (ps.tenant_id = v_tenant or ps.user_id = v_user
            or ps.user_id in (select tm.user_id from public.tenant_members tm where tm.tenant_id = v_tenant and tm.role in ('owner', 'admin')))
       and coalesce(ps.pix_key, '') <> ''
     order by (ps.tenant_id = v_tenant) desc nulls last, (ps.user_id = v_user) desc limit 1;
  end if;

  select exists (select 1 from public.mercado_pago_settings s where s.tenant_id = v_tenant and s.is_active and coalesce(s.access_token, '') <> '') into v_mp;
  v_plan_card := (t.plan_status = 'trial' and t.trial_ends_at > now())
              or (t.plan_status in ('active', 'past_due') and (t.plan_expires_at is null or t.plan_expires_at > now()) and 'integration_mercadopago' = any (coalesce(t.feature_ids, '{}')));
  v_card := v_mp and v_plan_card and coalesce((pay->>'card')::boolean, true);
  v_whats := regexp_replace(coalesce(t.settings->>'whatsapp', t.phone, ''), '\D', '', 'g');

  return jsonb_build_object(
    'pix', jsonb_build_object(
      'enabled', v_key is not null and coalesce((pay->>'pix')::boolean, true),
      'key', v_key, 'bank', v_bank, 'beneficiary', coalesce(v_name, t.name), 'city', coalesce(nullif(info->>'city', ''), t.city)
    ),
    'card', jsonb_build_object('enabled', v_card),
    'cash', jsonb_build_object('enabled', coalesce((pay->>'cash')::boolean, false) and v_whats <> '', 'note', pay->>'cash_note'),
    'whatsapp', nullif(v_whats, ''),
    'company', t.name
  );
end;
$$;
revoke all on function public.get_payment_options(text) from public;
grant execute on function public.get_payment_options(text) to anon, authenticated;


-- ===== 20260518000000_festcore_reserva_online =====
-- FestCore — Etapa L: reserva online pelo site do espaço.
-- O cliente escolhe data(s), tipo de festa e adicionais; o servidor confere se a data está livre (com trava),
-- calcula o valor pelas regras do espaço (preço por tipo de dia, datas especiais, várias diárias, adicionais),
-- cria cliente + contrato + link de assinatura e segura a data por X horas até assinar e pagar o sinal.

ALTER TABLE public.contracts           ADD COLUMN IF NOT EXISTS extras jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.contract_signatures ADD COLUMN IF NOT EXISTS extras jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.contract_signatures ADD COLUMN IF NOT EXISTS guest_count integer;
ALTER TABLE public.contract_signatures ADD COLUMN IF NOT EXISTS event_time text;

-- Dias ocupados de um espaço (contratos válidos, incluindo várias diárias, e bloqueios da agenda).
-- Reserva vencida (expired) ou cancelada libera a data; reserva aguardando assinatura dentro do prazo segura a data.
CREATE OR REPLACE FUNCTION public.tenant_busy_days(p_tenant uuid, p_from date, p_to date)
RETURNS TABLE(day date, kind text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT DISTINCT d::date, 'contrato'::text
  FROM public.contracts c
  CROSS JOIN LATERAL generate_series(c.event_date, COALESCE(c.event_date_end, c.event_date), interval '1 day') d
  WHERE c.tenant_id = p_tenant
    AND COALESCE(c.status, '') NOT IN ('cancelled', 'expired')
    AND NOT (c.reserved_until IS NOT NULL AND c.reserved_until < now() AND COALESCE(c.status, '') NOT IN ('signed', 'confirmed'))
    AND c.event_date <= p_to AND COALESCE(c.event_date_end, c.event_date) >= p_from
    AND d::date BETWEEN p_from AND p_to
  UNION
  SELECT DISTINCT d::date, 'bloqueio'::text
  FROM public.date_blocks b
  CROSS JOIN LATERAL generate_series(b.start_date, COALESCE(b.end_date, b.start_date), interval '1 day') d
  WHERE b.tenant_id = p_tenant
    AND b.start_date <= p_to AND COALESCE(b.end_date, b.start_date) >= p_from
    AND d::date BETWEEN p_from AND p_to;
$$;
REVOKE EXECUTE ON FUNCTION public.tenant_busy_days(uuid, date, date) FROM PUBLIC, anon, authenticated;

-- Valor de um dia pelas regras do site: data especial > valor do tipo de dia > "a partir de".
CREATE OR REPLACE FUNCTION public.site_price_for_day(p_ps jsonb, p_day date)
RETURNS numeric
LANGUAGE plpgsql IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_special jsonb;
  v_key text;
  v_val numeric;
BEGIN
  SELECT s INTO v_special FROM jsonb_array_elements(COALESCE(p_ps->'special_dates', '[]'::jsonb)) s
   WHERE s->>'date' = to_char(p_day, 'YYYY-MM-DD') LIMIT 1;
  IF v_special IS NOT NULL AND NULLIF(v_special->>'price', '') IS NOT NULL AND (v_special->>'price')::numeric > 0 THEN
    RETURN (v_special->>'price')::numeric;
  END IF;
  v_key := CASE extract(dow FROM p_day)::int WHEN 0 THEN 'sunday' WHEN 6 THEN 'saturday' WHEN 5 THEN 'friday' ELSE 'weekday' END;
  v_val := NULLIF(p_ps->'day_prices'->>v_key, '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  v_val := NULLIF(p_ps->>'price_from', '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  SELECT min(NULLIF(value, '')::numeric) INTO v_val FROM jsonb_each_text(COALESCE(p_ps->'day_prices', '{}'::jsonb)) WHERE NULLIF(value, '')::numeric > 0;
  RETURN v_val;
END;
$$;

CREATE OR REPLACE FUNCTION public.reserve_event(p_slug text, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_t public.tenants%ROWTYPE;
  v_s jsonb;
  v_ps jsonb;
  v_owner uuid;
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_start date;
  v_days int;
  v_max_days int;
  v_end date;
  v_months int;
  v_day date;
  v_price numeric;
  v_base numeric := 0;
  v_breakdown jsonb := '[]'::jsonb;
  v_extras jsonb := '[]'::jsonb;
  v_addon jsonb;
  v_addons_total numeric := 0;
  v_total numeric;
  v_dep_pct numeric;
  v_dep numeric;
  v_hours int;
  v_until timestamptz;
  v_name text := btrim(COALESCE(p->>'name', ''));
  v_phone text := regexp_replace(COALESCE(p->>'phone', ''), '\D', '', 'g');
  v_cpf text := regexp_replace(COALESCE(p->>'cpf', ''), '\D', '', 'g');
  v_email text := lower(btrim(COALESCE(p->>'email', '')));
  v_event_type text := left(btrim(COALESCE(p->>'event_type', '')), 60);
  v_guests int := LEAST(GREATEST(COALESCE(NULLIF(p->>'guests', '')::int, 0), 0), 5000);
  v_time text := left(btrim(COALESCE(p->>'event_time', '')), 40);
  v_client uuid;
  v_contract uuid;
  v_sig uuid;
  v_token text;
  v_slug text;
  v_rental text;
  v_busy date;
  v_addr text;
BEGIN
  -- Espaço ativo e com acesso (teste grátis válido ou plano em dia)
  SELECT * INTO v_t FROM public.tenants WHERE slug = p_slug AND is_active;
  IF v_t.id IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'error', 'Espaço não encontrado.'); END IF;
  IF COALESCE(v_t.access_blocked, false)
     OR NOT ((v_t.plan_status = 'trial' AND v_t.trial_ends_at > now())
          OR (v_t.plan_status IN ('active', 'past_due') AND (v_t.plan_expires_at IS NULL OR v_t.plan_expires_at > now() - interval '3 days'))) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'unavailable', 'error', 'A reserva pelo site está pausada. Fale com o espaço pelo WhatsApp.');
  END IF;
  v_s := CASE WHEN jsonb_typeof(v_t.settings) = 'object' THEN v_t.settings ELSE '{}'::jsonb END;
  v_ps := COALESCE(v_s->'public_site', '{}'::jsonb);
  IF COALESCE((v_ps->>'online_booking')::boolean, true) = false THEN
    RETURN jsonb_build_object('ok', false, 'code', 'disabled', 'error', 'Este espaço confirma as reservas pelo WhatsApp.');
  END IF;

  SELECT user_id INTO v_owner FROM public.tenant_members
   WHERE tenant_id = v_t.id AND is_active ORDER BY (role = 'owner') DESC, created_at LIMIT 1;
  IF v_owner IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'not_configured', 'error', 'Espaço sem responsável cadastrado.'); END IF;

  -- Dados do cliente
  IF length(v_name) < 3 OR position(' ' IN v_name) = 0 THEN RETURN jsonb_build_object('ok', false, 'code', 'name', 'error', 'Informe o nome completo.'); END IF;
  IF length(v_phone) NOT BETWEEN 10 AND 13 THEN RETURN jsonb_build_object('ok', false, 'code', 'phone', 'error', 'Informe um WhatsApp com DDD.'); END IF;
  IF length(v_cpf) <> 11 OR v_cpf ~ '^(\d)\1{10}$' THEN RETURN jsonb_build_object('ok', false, 'code', 'cpf', 'error', 'Informe um CPF válido (vai no contrato).'); END IF;
  IF v_email <> '' AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RETURN jsonb_build_object('ok', false, 'code', 'email', 'error', 'E-mail inválido.'); END IF;
  IF v_event_type = '' THEN v_event_type := 'Evento'; END IF;

  -- Datas
  BEGIN v_start := (p->>'date')::date; EXCEPTION WHEN others THEN v_start := NULL; END;
  IF v_start IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'Escolha uma data.'); END IF;
  v_max_days := LEAST(GREATEST(COALESCE(NULLIF(v_ps->>'max_days', '')::int, 1), 1), 7);
  v_days := LEAST(GREATEST(COALESCE(NULLIF(p->>'days', '')::int, 1), 1), v_max_days);
  v_end := v_start + (v_days - 1);
  v_months := LEAST(GREATEST(COALESCE(NULLIF(v_ps->>'booking_months', '')::int, 12), 1), 24);
  IF v_start < v_today THEN RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'Essa data já passou.'); END IF;
  IF v_end > (date_trunc('month', v_today) + make_interval(months => v_months) - interval '1 day')::date THEN
    RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'A agenda ainda não está aberta para essa data.');
  END IF;
  IF jsonb_typeof(v_ps->'event_days') = 'array' AND jsonb_array_length(v_ps->'event_days') > 0
     AND NOT (v_ps->'event_days' @> to_jsonb(extract(dow FROM v_start)::int)) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'date', 'error', 'O espaço não faz eventos nesse dia da semana.');
  END IF;

  -- Trava: duas pessoas reservando a mesma data ao mesmo tempo → só a primeira consegue
  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(v_t.id::text || ':' || v_day::text, 0));
  END LOOP;
  SELECT day INTO v_busy FROM public.tenant_busy_days(v_t.id, v_start, v_end) LIMIT 1;
  IF v_busy IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'taken', 'day', v_busy,
      'error', 'Que pena! ' || to_char(v_busy, 'DD/MM') || ' acabou de ser reservada. Escolha outra data.');
  END IF;

  -- Valor calculado aqui (o navegador só mostra)
  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    v_price := public.site_price_for_day(v_ps, v_day);
    IF v_price IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'code', 'no_price', 'error', 'O espaço passa o valor dessa data pelo WhatsApp.');
    END IF;
    v_base := v_base + v_price;
    v_breakdown := v_breakdown || jsonb_build_object('date', v_day, 'price', v_price);
  END LOOP;
  FOR v_addon IN
    SELECT a FROM jsonb_array_elements(COALESCE(v_ps->'addons', '[]'::jsonb)) a
     WHERE jsonb_typeof(p->'addons') = 'array' AND (p->'addons') ? (a->>'id')
  LOOP
    v_extras := v_extras || jsonb_build_object('name', left(v_addon->>'name', 60), 'price', GREATEST(COALESCE(NULLIF(v_addon->>'price', '')::numeric, 0), 0));
    v_addons_total := v_addons_total + GREATEST(COALESCE(NULLIF(v_addon->>'price', '')::numeric, 0), 0);
  END LOOP;
  v_total := v_base + v_addons_total;
  v_dep_pct := COALESCE(NULLIF(v_ps->>'deposit_percent', '')::numeric, 30);
  IF v_dep_pct <= 0 OR v_dep_pct > 100 THEN v_dep_pct := 30; END IF;
  v_dep := round(v_total * v_dep_pct / 100, 2);
  v_hours := LEAST(GREATEST(COALESCE(NULLIF(v_s->>'reservation_hours', '')::int, 24), 1), 168);
  v_until := now() + make_interval(hours => v_hours);
  v_rental := CASE WHEN v_days = 1 THEN 'Locação (1 dia)' ELSE 'Locação (' || v_days || ' dias)' END;

  -- Cliente: reaproveita pelo CPF ou WhatsApp dentro do espaço
  SELECT id INTO v_client FROM public.clients
   WHERE tenant_id = v_t.id
     AND (regexp_replace(COALESCE(cpf, ''), '\D', '', 'g') = v_cpf
          OR right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 11) = right(v_phone, 11))
   ORDER BY (regexp_replace(COALESCE(cpf, ''), '\D', '', 'g') = v_cpf) DESC, created_at DESC LIMIT 1;
  IF v_client IS NULL THEN
    INSERT INTO public.clients (user_id, tenant_id, name, phone, cpf, email, notes,
      address_street, address_number, address_complement, address_neighborhood, address_city, address_state, address_zip,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid)
    VALUES (v_owner, v_t.id, v_name, COALESCE(p->>'phone', v_phone), v_cpf, v_email, 'Reserva pelo site',
      left(btrim(COALESCE(p->>'street', '')), 120), left(btrim(COALESCE(p->>'number', '')), 20), left(btrim(COALESCE(p->>'complement', '')), 80),
      left(btrim(COALESCE(p->>'district', '')), 80), left(btrim(COALESCE(p->>'city', '')), 80), left(upper(btrim(COALESCE(p->>'state', ''))), 2), left(regexp_replace(COALESCE(p->>'cep', ''), '\D', '', 'g'), 8),
      left(COALESCE(p->>'utm_source', ''), 120), left(COALESCE(p->>'utm_medium', ''), 120), left(COALESCE(p->>'utm_campaign', ''), 200),
      left(COALESCE(p->>'utm_content', ''), 200), left(COALESCE(p->>'utm_term', ''), 200), left(COALESCE(p->>'fbclid', ''), 300))
    RETURNING id INTO v_client;
  ELSE
    UPDATE public.clients SET
      cpf = COALESCE(NULLIF(cpf, ''), v_cpf),
      email = COALESCE(NULLIF(email, ''), v_email),
      address_street = COALESCE(NULLIF(address_street, ''), left(btrim(COALESCE(p->>'street', '')), 120)),
      address_number = COALESCE(NULLIF(address_number, ''), left(btrim(COALESCE(p->>'number', '')), 20)),
      address_complement = COALESCE(NULLIF(address_complement, ''), left(btrim(COALESCE(p->>'complement', '')), 80)),
      address_neighborhood = COALESCE(NULLIF(address_neighborhood, ''), left(btrim(COALESCE(p->>'district', '')), 80)),
      address_city = COALESCE(NULLIF(address_city, ''), left(btrim(COALESCE(p->>'city', '')), 80)),
      address_state = COALESCE(NULLIF(address_state, ''), left(upper(btrim(COALESCE(p->>'state', ''))), 2)),
      address_zip = COALESCE(NULLIF(address_zip, ''), left(regexp_replace(COALESCE(p->>'cep', ''), '\D', '', 'g'), 8))
    WHERE id = v_client;
  END IF;

  INSERT INTO public.contracts (user_id, tenant_id, client_id, event_type, event_date, event_date_end, event_time, guest_count,
    total_value, deposit_percent, deposit_value, remaining_value, status, payment_status, rental_type, source, reserved_until, extras,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid)
  VALUES (v_owner, v_t.id, v_client, v_event_type, v_start, CASE WHEN v_days > 1 THEN v_end END, v_time, v_guests,
    v_total, v_dep_pct, v_dep, v_total, 'awaiting_signature', 'pending', v_rental, 'Site', v_until, v_extras,
    left(COALESCE(p->>'utm_source', ''), 120), left(COALESCE(p->>'utm_medium', ''), 120), left(COALESCE(p->>'utm_campaign', ''), 200),
    left(COALESCE(p->>'utm_content', ''), 200), left(COALESCE(p->>'utm_term', ''), 200), left(COALESCE(p->>'fbclid', ''), 300))
  RETURNING id INTO v_contract;

  -- Link de assinatura único (nome-do-cliente + 6 caracteres)
  v_addr := concat_ws(', ',
    NULLIF(concat_ws(', ', NULLIF(btrim(COALESCE(p->>'street', '')), ''), NULLIF(btrim(COALESCE(p->>'number', '')), '')), ''),
    NULLIF(btrim(COALESCE(p->>'complement', '')), ''), NULLIF(btrim(COALESCE(p->>'district', '')), ''),
    NULLIF(concat_ws(' - ', NULLIF(btrim(COALESCE(p->>'city', '')), ''), NULLIF(upper(btrim(COALESCE(p->>'state', ''))), '')), ''),
    CASE WHEN length(regexp_replace(COALESCE(p->>'cep', ''), '\D', '', 'g')) = 8 THEN 'CEP ' || (p->>'cep') END);
  v_slug := trim(both '-' FROM regexp_replace(lower(translate(v_name,
      'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')), '[^a-z0-9]+', '-', 'g'));
  v_slug := left(COALESCE(NULLIF(v_slug, ''), 'reserva'), 60) || '-' || substr(md5(v_contract::text || clock_timestamp()::text), 1, 6);

  INSERT INTO public.contract_signatures (contract_id, client_name, client_cpf, client_phone, client_address, event_date, event_type,
    total_value, deposit_percent, rental_type, event_date_end, user_id, tenant_id, slug, extras, guest_count, event_time)
  VALUES (v_contract, v_name, v_cpf, COALESCE(p->>'phone', v_phone), COALESCE(v_addr, ''), v_start::text, v_event_type,
    v_total, v_dep_pct, v_rental, CASE WHEN v_days > 1 THEN v_end::text END, v_owner, v_t.id, v_slug, v_extras, v_guests, v_time)
  RETURNING id, token INTO v_sig, v_token;

  RETURN jsonb_build_object('ok', true, 'contract_id', v_contract, 'slug', v_slug, 'token', v_token, 'tenant_id', v_t.id,
    'tenant_slug', v_t.slug, 'reserved_until', v_until, 'hours', v_hours, 'total', v_total, 'deposit', v_dep, 'deposit_percent', v_dep_pct,
    'days', v_breakdown, 'extras', v_extras, 'start', v_start, 'end', v_end, 'client_name', v_name);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.reserve_event(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_event(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.tenant_busy_days(uuid, date, date) TO service_role;

-- Datas ocupadas para o site público (sem dizer o motivo): contratos válidos + bloqueios
CREATE OR REPLACE FUNCTION public.get_public_busy_days(p_slug text, p_from date, p_to date)
RETURNS SETOF date
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT DISTINCT b.day FROM public.tenants t
  CROSS JOIN LATERAL public.tenant_busy_days(t.id, p_from, LEAST(p_to, p_from + 800)) b
  WHERE t.slug = p_slug AND t.is_active;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_busy_days(text, date, date) TO anon, authenticated;

-- O site público passa a receber o prazo da reserva e se a reserva online está disponível (plano/teste em dia)
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
 RETURNS TABLE(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text, complement text, neighborhood text, city text, state text, cep text, settings jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'site_design',   t.settings->'site_design',
           'reservation_hours', t.settings->'reservation_hours',
           'booking_ready', (not coalesce(t.access_blocked, false)) and (
                              (t.plan_status = 'trial' and t.trial_ends_at > now())
                              or (t.plan_status in ('active','past_due') and (t.plan_expires_at is null or t.plan_expires_at > now() - interval '3 days'))),
           'hide_branding', (t.plan_status in ('active','past_due') and 'whitelabel' = any (coalesce(p.feature_ids, '{}')))
         )) as settings
  from public.tenants t
  left join public.plans p on p.id = t.plan_id
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;


-- ===== 20260518100000_festcore_feriados =====
-- FestCore — Etapa M: feriados (nacionais calculados + locais do espaço em settings.public_site.holidays).
-- Feriado cobra o valor de "domingo e feriados" e conta como dia aberto para festa (o espaço pode desligar).

CREATE OR REPLACE FUNCTION public.br_easter(p_year int)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; mo int; dy int;
BEGIN
  a := p_year % 19; b := p_year / 100; c := p_year % 100; d := b / 4; e := b % 4;
  f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30;
  i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  mo := (h + l - 7 * m + 114) / 31; dy := ((h + l - 7 * m + 114) % 31) + 1;
  RETURN make_date(p_year, mo, dy);
END $$;

-- Nome do feriado no dia (nacional ou local do espaço), ou NULL
CREATE OR REPLACE FUNCTION public.br_holiday_name(p_ps jsonb, p_day date)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE y int := extract(year FROM p_day)::int; md text := to_char(p_day, 'MM-DD'); e date; v text;
BEGIN
  v := CASE md WHEN '01-01' THEN 'Ano Novo' WHEN '04-21' THEN 'Tiradentes' WHEN '05-01' THEN 'Dia do Trabalho'
    WHEN '09-07' THEN 'Independência' WHEN '10-12' THEN 'Nossa Senhora Aparecida' WHEN '11-02' THEN 'Finados'
    WHEN '11-15' THEN 'Proclamação da República' WHEN '11-20' THEN 'Consciência Negra' WHEN '12-25' THEN 'Natal' END;
  IF v IS NOT NULL THEN RETURN v; END IF;
  e := public.br_easter(y);
  IF p_day IN (e - 48, e - 47) THEN RETURN 'Carnaval'; END IF;
  IF p_day = e - 2 THEN RETURN 'Sexta-feira Santa'; END IF;
  IF p_day = e + 60 THEN RETURN 'Corpus Christi'; END IF;
  SELECT h->>'name' INTO v FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_ps->'holidays') = 'array' THEN p_ps->'holidays' ELSE '[]'::jsonb END) h
   WHERE (h->>'date') = to_char(p_day, 'YYYY-MM-DD')
      OR (COALESCE((h->>'yearly')::boolean, true) AND right(h->>'date', 5) = md)
   LIMIT 1;
  RETURN v;
END $$;

-- Preço do dia: data especial > feriado (valor de domingo) > tipo de dia > "a partir de"
CREATE OR REPLACE FUNCTION public.site_price_for_day(p_ps jsonb, p_day date)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_special jsonb;
  v_key text;
  v_val numeric;
BEGIN
  SELECT s INTO v_special FROM jsonb_array_elements(COALESCE(p_ps->'special_dates', '[]'::jsonb)) s
   WHERE s->>'date' = to_char(p_day, 'YYYY-MM-DD') LIMIT 1;
  IF v_special IS NOT NULL AND NULLIF(v_special->>'price', '') IS NOT NULL AND (v_special->>'price')::numeric > 0 THEN
    RETURN (v_special->>'price')::numeric;
  END IF;
  v_key := CASE extract(dow FROM p_day)::int WHEN 0 THEN 'sunday' WHEN 6 THEN 'saturday' WHEN 5 THEN 'friday' ELSE 'weekday' END;
  IF COALESCE((p_ps->>'holiday_as_sunday')::boolean, true) AND public.br_holiday_name(p_ps, p_day) IS NOT NULL
     AND NULLIF(p_ps->'day_prices'->>'sunday', '')::numeric > 0 THEN
    v_key := 'sunday';
  END IF;
  v_val := NULLIF(p_ps->'day_prices'->>v_key, '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  v_val := NULLIF(p_ps->>'price_from', '')::numeric;
  IF v_val IS NOT NULL AND v_val > 0 THEN RETURN v_val; END IF;
  SELECT min(NULLIF(value, '')::numeric) INTO v_val FROM jsonb_each_text(COALESCE(p_ps->'day_prices', '{}'::jsonb)) WHERE NULLIF(value, '')::numeric > 0;
  RETURN v_val;
END;
$$;

-- Reserva online: feriado conta como dia aberto (a menos que o espaço desligue "holidays_open")
DO $do$ DECLARE d text; BEGIN
  d := pg_get_functiondef('public.reserve_event(text,jsonb)'::regprocedure);
  IF position('holidays_open' IN d) = 0 THEN
    d := replace(d, $a$AND NOT (v_ps->'event_days' @> to_jsonb(extract(dow FROM v_start)::int)) THEN$a$,
                    $b$AND NOT (v_ps->'event_days' @> to_jsonb(extract(dow FROM v_start)::int))
     AND NOT (COALESCE((v_ps->>'holidays_open')::boolean, true) AND public.br_holiday_name(v_ps, v_start) IS NOT NULL) THEN$b$);
    IF position('holidays_open' IN d) = 0 THEN RAISE EXCEPTION 'reserve_event: trecho não encontrado'; END IF;
    EXECUTE d;
  END IF;
END $do$;


-- ===== 20260518200000_festcore_clientes_backup =====
-- FestCore — Etapa N: clientes sem duplicar (CPF e WhatsApp únicos por espaço) e backup automático diário.

-- ── Clientes sem duplicar ──
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS cpf_key text
  GENERATED ALWAYS AS (NULLIF(regexp_replace(COALESCE(cpf, ''), '\D', '', 'g'), '')) STORED;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS phone_key text
  GENERATED ALWAYS AS (CASE WHEN length(regexp_replace(COALESCE(phone, ''), '\D', '', 'g')) >= 10
                            THEN right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 11) END) STORED;
CREATE UNIQUE INDEX IF NOT EXISTS clients_tenant_cpf_uniq   ON public.clients (tenant_id, cpf_key)   WHERE cpf_key IS NOT NULL AND length(cpf_key) = 11;
CREATE UNIQUE INDEX IF NOT EXISTS clients_tenant_phone_uniq ON public.clients (tenant_id, phone_key) WHERE phone_key IS NOT NULL;

-- Cliente já cadastrado com o mesmo CPF ou WhatsApp (para o aviso antes de salvar)
CREATE OR REPLACE FUNCTION public.find_client_match(p_tenant uuid, p_cpf text, p_phone text, p_except uuid DEFAULT NULL)
RETURNS TABLE(id uuid, name text, match text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT c.id, c.name,
         CASE WHEN c.cpf_key = NULLIF(regexp_replace(COALESCE(p_cpf, ''), '\D', '', 'g'), '') THEN 'cpf' ELSE 'telefone' END
  FROM public.clients c
  WHERE c.tenant_id = p_tenant
    AND p_tenant IN (SELECT public.current_tenant_ids())
    AND (p_except IS NULL OR c.id <> p_except)
    AND ((length(regexp_replace(COALESCE(p_cpf, ''), '\D', '', 'g')) = 11 AND c.cpf_key = regexp_replace(p_cpf, '\D', '', 'g'))
      OR (length(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g')) >= 10 AND c.phone_key = right(regexp_replace(p_phone, '\D', '', 'g'), 11)))
  ORDER BY 3 LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.find_client_match(uuid, text, text, uuid) TO authenticated;

-- Possíveis repetidos já cadastrados: mesmo nome (sem acento/maiúsculas) dentro do espaço
CREATE OR REPLACE FUNCTION public.client_duplicates(p_tenant uuid)
RETURNS TABLE(keep_id uuid, keep_name text, drop_id uuid, drop_name text, reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  WITH c AS (
    SELECT id, name, created_at,
           lower(regexp_replace(translate(btrim(name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'), '\s+', ' ', 'g')) AS k,
           (SELECT count(*) FROM public.contracts x WHERE x.client_id = clients.id) AS n
    FROM public.clients
    WHERE tenant_id = p_tenant AND p_tenant IN (SELECT public.current_tenant_ids()) AND length(btrim(name)) >= 3
  )
  SELECT a.id, a.name, b.id, b.name, 'Mesmo nome'
  FROM c a JOIN c b ON a.k = b.k AND (a.n > b.n OR (a.n = b.n AND a.created_at < b.created_at) OR (a.n = b.n AND a.created_at = b.created_at AND a.id < b.id))
  LIMIT 50;
$$;
GRANT EXECUTE ON FUNCTION public.client_duplicates(uuid) TO authenticated;

-- Juntar dois cadastros: contratos, visitas e orçamentos passam para o que fica; dados vazios são completados
CREATE OR REPLACE FUNCTION public.merge_clients(p_keep uuid, p_drop uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE k public.clients%ROWTYPE; d public.clients%ROWTYPE; n_c int; n_v int; n_b int;
BEGIN
  SELECT * INTO k FROM public.clients WHERE id = p_keep;
  SELECT * INTO d FROM public.clients WHERE id = p_drop;
  IF k.id IS NULL OR d.id IS NULL OR k.id = d.id THEN RAISE EXCEPTION 'Clientes inválidos'; END IF;
  IF k.tenant_id IS DISTINCT FROM d.tenant_id OR k.tenant_id NOT IN (SELECT public.current_tenant_ids()) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = k.tenant_id AND user_id = auth.uid() AND is_active AND role IN ('owner', 'admin')) THEN
    RAISE EXCEPTION 'Só o dono ou um administrador pode juntar clientes';
  END IF;
  UPDATE public.contracts SET client_id = k.id WHERE client_id = d.id; GET DIAGNOSTICS n_c = ROW_COUNT;
  UPDATE public.visits    SET client_id = k.id WHERE client_id = d.id; GET DIAGNOSTICS n_v = ROW_COUNT;
  UPDATE public.budgets   SET client_id = k.id WHERE client_id = d.id; GET DIAGNOSTICS n_b = ROW_COUNT;
  DELETE FROM public.clients WHERE id = d.id;
  UPDATE public.clients SET
    cpf = COALESCE(NULLIF(cpf, ''), d.cpf, ''),
    phone = COALESCE(NULLIF(phone, ''), d.phone, ''),
    email = COALESCE(NULLIF(email, ''), d.email, ''),
    address = COALESCE(NULLIF(address, ''), d.address),
    address_street = COALESCE(NULLIF(address_street, ''), d.address_street),
    address_number = COALESCE(NULLIF(address_number, ''), d.address_number),
    address_complement = COALESCE(NULLIF(address_complement, ''), d.address_complement),
    address_neighborhood = COALESCE(NULLIF(address_neighborhood, ''), d.address_neighborhood),
    address_city = COALESCE(NULLIF(address_city, ''), d.address_city),
    address_state = COALESCE(NULLIF(address_state, ''), d.address_state),
    address_zip = COALESCE(NULLIF(address_zip, ''), d.address_zip),
    notes = CASE WHEN COALESCE(d.notes, '') = '' OR d.notes = notes THEN notes ELSE btrim(COALESCE(notes, '') || E'\n' || d.notes) END
  WHERE id = k.id;
  RETURN jsonb_build_object('contracts', n_c, 'visits', n_v, 'budgets', n_b);
END $$;
GRANT EXECUTE ON FUNCTION public.merge_clients(uuid, uuid) TO authenticated;

-- ── Backup automático ──
CREATE TABLE IF NOT EXISTS public.tenant_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'auto' CHECK (kind IN ('auto', 'manual')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  size_bytes integer NOT NULL DEFAULT 0,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS tenant_backups_tenant_idx ON public.tenant_backups (tenant_id, created_at DESC);
ALTER TABLE public.tenant_backups ENABLE ROW LEVEL SECURITY;
-- Ninguém lê direto: lista e download só pelas funções abaixo (dono/admin)
REVOKE ALL ON public.tenant_backups FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.tenant_snapshot(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT jsonb_build_object(
    'versao', 1,
    'gerado_em', now(),
    'espaco', (SELECT to_jsonb(t) - 'mercadopago_access_token' - 'google_calendar_token' - 'stripe_customer_id' - 'stripe_subscription_id' FROM public.tenants t WHERE t.id = p_tenant),
    'clientes', COALESCE((SELECT jsonb_agg(to_jsonb(x) - 'cpf_key' - 'phone_key' ORDER BY x.created_at) FROM public.clients x WHERE x.tenant_id = p_tenant), '[]'),
    'contratos', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.event_date) FROM public.contracts x WHERE x.tenant_id = p_tenant), '[]'),
    'assinaturas', COALESCE((SELECT jsonb_agg(to_jsonb(x) - 'token' ORDER BY x.created_at) FROM public.contract_signatures x WHERE x.tenant_id = p_tenant), '[]'),
    'pagamentos', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.date) FROM public.payments x WHERE x.tenant_id = p_tenant), '[]'),
    'entradas_avulsas', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.date) FROM public.manual_entries x WHERE x.tenant_id = p_tenant), '[]'),
    'despesas', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.date) FROM public.expenses x WHERE x.tenant_id = p_tenant), '[]'),
    'visitas', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.visit_date) FROM public.visits x WHERE x.tenant_id = p_tenant), '[]'),
    'orcamentos', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at) FROM public.budgets x WHERE x.tenant_id = p_tenant), '[]'),
    'itens_orcamento', COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM public.budget_items i JOIN public.budgets b ON b.id = i.budget_id WHERE b.tenant_id = p_tenant), '[]'),
    'bloqueios', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.start_date) FROM public.date_blocks x WHERE x.tenant_id = p_tenant), '[]'),
    'documentos', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM public.documents x WHERE x.tenant_id = p_tenant), '[]'),
    'funcionarios', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM public.employees x WHERE x.tenant_id = p_tenant), '[]')
  );
$$;
REVOKE EXECUTE ON FUNCTION public.tenant_snapshot(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tenant_backup_save(p_tenant uuid, p_kind text, p_user uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v jsonb; v_id uuid;
BEGIN
  v := public.tenant_snapshot(p_tenant);
  INSERT INTO public.tenant_backups (tenant_id, kind, created_by, data, size_bytes, counts)
  VALUES (p_tenant, p_kind, p_user, v, octet_length(v::text), jsonb_build_object(
    'clientes', jsonb_array_length(v->'clientes'), 'contratos', jsonb_array_length(v->'contratos'),
    'pagamentos', jsonb_array_length(v->'pagamentos'), 'visitas', jsonb_array_length(v->'visitas'),
    'despesas', jsonb_array_length(v->'despesas'), 'orcamentos', jsonb_array_length(v->'orcamentos')))
  RETURNING id INTO v_id;
  -- Guarda 30 dias de cópias automáticas (sempre ao menos as 7 mais novas) e as 10 manuais mais novas
  DELETE FROM public.tenant_backups b WHERE b.tenant_id = p_tenant AND b.kind = 'auto' AND b.created_at < now() - interval '30 days'
    AND b.id NOT IN (SELECT id FROM public.tenant_backups WHERE tenant_id = p_tenant AND kind = 'auto' ORDER BY created_at DESC LIMIT 7);
  DELETE FROM public.tenant_backups b WHERE b.tenant_id = p_tenant AND b.kind = 'manual'
    AND b.id NOT IN (SELECT id FROM public.tenant_backups WHERE tenant_id = p_tenant AND kind = 'manual' ORDER BY created_at DESC LIMIT 10);
  RETURN v_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.tenant_backup_save(uuid, text, uuid) FROM PUBLIC, anon, authenticated;

-- Cópia diária de todos os espaços com acesso (teste grátis válido ou plano em dia)
CREATE OR REPLACE FUNCTION public.run_daily_backups()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE t record; n int := 0;
BEGIN
  FOR t IN SELECT id FROM public.tenants WHERE is_active AND NOT COALESCE(access_blocked, false)
           AND ((plan_status = 'trial' AND trial_ends_at > now() - interval '30 days') OR plan_status IN ('active', 'past_due'))
  LOOP
    BEGIN
      PERFORM public.tenant_backup_save(t.id, 'auto', NULL);
      n := n + 1;
    EXCEPTION WHEN others THEN
      RAISE WARNING 'backup % falhou: %', t.id, SQLERRM;
    END;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.run_daily_backups() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_tenant_admin(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = p_tenant AND user_id = auth.uid() AND is_active AND role IN ('owner', 'admin'));
$$;

CREATE OR REPLACE FUNCTION public.backups_list(p_tenant uuid)
RETURNS TABLE(id uuid, kind text, created_at timestamptz, counts jsonb, size_bytes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT b.id, b.kind, b.created_at, b.counts, b.size_bytes FROM public.tenant_backups b
  WHERE b.tenant_id = p_tenant AND public.is_tenant_admin(p_tenant)
  ORDER BY b.created_at DESC LIMIT 60;
$$;

CREATE OR REPLACE FUNCTION public.backup_download(p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT b.data FROM public.tenant_backups b WHERE b.id = p_id AND public.is_tenant_admin(b.tenant_id);
$$;

CREATE OR REPLACE FUNCTION public.backup_now(p_tenant uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NOT public.is_tenant_admin(p_tenant) THEN RAISE EXCEPTION 'Só o dono ou um administrador pode fazer backup'; END IF;
  IF (SELECT count(*) FROM public.tenant_backups WHERE tenant_id = p_tenant AND kind = 'manual' AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'Limite de 5 cópias manuais por dia. As automáticas continuam todo dia.';
  END IF;
  RETURN public.tenant_backup_save(p_tenant, 'manual', auth.uid());
END $$;

GRANT EXECUTE ON FUNCTION public.is_tenant_admin(uuid), public.backups_list(uuid), public.backup_download(uuid), public.backup_now(uuid) TO authenticated;

DO $$ BEGIN PERFORM cron.unschedule('festcore-backup-diario'); EXCEPTION WHEN others THEN NULL; END $$;
SELECT cron.schedule('festcore-backup-diario', '15 6 * * *', 'SELECT public.run_daily_backups();');


-- ==== 20260518300000_festcore_pacotes_admin.sql ====
-- FestCore — Pacotes de datas (ex.: Réveillon 31/12 + 01/01, Natal 24/12 + 25/12) e avisos do admin no celular.

-- Pacote que contém o dia (em settings.public_site.packages [{id, name, date, days, price, yearly}]).
-- Devolve {name, start, end, days, price} da ocorrência que cobre p_day, ou NULL.
CREATE OR REPLACE FUNCTION public.site_package_at(p_ps jsonb, p_day date)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE pk jsonb; d date; y int; n int; s date;
BEGIN
  IF jsonb_typeof(p_ps->'packages') <> 'array' THEN RETURN NULL; END IF;
  FOR pk IN SELECT * FROM jsonb_array_elements(p_ps->'packages') LOOP
    BEGIN d := (pk->>'date')::date; EXCEPTION WHEN others THEN CONTINUE; END;
    n := LEAST(GREATEST(COALESCE(NULLIF(pk->>'days', '')::int, 2), 1), 7);
    IF COALESCE((pk->>'yearly')::boolean, true) THEN
      -- ocorrência deste ano ou do ano anterior (pacote que vira o ano, ex.: 31/12 → 01/01)
      FOREACH y IN ARRAY ARRAY[extract(year FROM p_day)::int, extract(year FROM p_day)::int - 1] LOOP
        BEGIN s := make_date(y, extract(month FROM d)::int, extract(day FROM d)::int); EXCEPTION WHEN others THEN CONTINUE; END;
        IF p_day BETWEEN s AND s + (n - 1) THEN
          RETURN jsonb_build_object('name', pk->>'name', 'start', s, 'end', s + (n - 1), 'days', n, 'price', NULLIF(pk->>'price', '')::numeric);
        END IF;
      END LOOP;
    ELSIF p_day BETWEEN d AND d + (n - 1) THEN
      RETURN jsonb_build_object('name', pk->>'name', 'start', d, 'end', d + (n - 1), 'days', n, 'price', NULLIF(pk->>'price', '')::numeric);
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

-- Reserva online: pacote reserva todos os dias juntos pelo valor do pacote; diária comum não pode pegar só parte de um pacote
DO $do$ DECLARE d text; BEGIN
  d := pg_get_functiondef('public.reserve_event(text,jsonb)'::regprocedure);
  IF position('site_package_at' IN d) = 0 THEN
    d := replace(d, $a$  v_addr text;
$a$, $b$  v_addr text;
  v_pkg jsonb;
  v_pk_day date;
$b$);
    -- logo depois de calcular v_days / v_end
    d := replace(d, $a$  v_end := v_start + (v_days - 1);
$a$, $b$  v_end := v_start + (v_days - 1);
  v_pkg := public.site_package_at(v_ps, v_start);
  IF v_pkg IS NOT NULL THEN
    IF (v_pkg->>'start')::date <> v_start THEN
      RETURN jsonb_build_object('ok', false, 'code', 'package', 'error',
        'Essa data faz parte do pacote ' || (v_pkg->>'name') || '. Reserve a partir de ' || to_char((v_pkg->>'start')::date, 'DD/MM') || '.');
    END IF;
    v_days := (v_pkg->>'days')::int;
    v_end := (v_pkg->>'end')::date;
  ELSE
    FOR v_pk_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
      IF public.site_package_at(v_ps, v_pk_day) IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'package', 'error',
          'O dia ' || to_char(v_pk_day, 'DD/MM') || ' faz parte de um pacote. Escolha menos dias ou reserve o pacote.');
      END IF;
    END LOOP;
  END IF;
$b$);
    -- valor: pacote usa o preço do pacote no lugar da soma das diárias
    d := replace(d, $a$  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    v_price := public.site_price_for_day(v_ps, v_day);$a$, $b$  IF v_pkg IS NOT NULL AND NULLIF(v_pkg->>'price', '')::numeric > 0 THEN
    v_base := (v_pkg->>'price')::numeric;
    v_breakdown := jsonb_build_array(jsonb_build_object('date', v_start, 'price', v_base, 'package', v_pkg->>'name'));
  END IF;
  FOR v_day IN SELECT generate_series(v_start, v_end, interval '1 day')::date LOOP
    EXIT WHEN v_pkg IS NOT NULL AND NULLIF(v_pkg->>'price', '')::numeric > 0;
    v_price := public.site_price_for_day(v_ps, v_day);$b$);
    d := replace(d, $a$  v_rental := CASE WHEN v_days = 1 THEN 'Locação (1 dia)' ELSE 'Locação (' || v_days || ' dias)' END;$a$,
                    $b$  v_rental := CASE WHEN v_pkg IS NOT NULL THEN 'Pacote ' || (v_pkg->>'name') || ' (' || v_days || ' dias)'
                    WHEN v_days = 1 THEN 'Locação (1 dia)' ELSE 'Locação (' || v_days || ' dias)' END;$b$);
    d := replace(d, $a$     AND NOT (COALESCE((v_ps->>'holidays_open')::boolean, true)$a$, $b$     AND v_pkg IS NULL AND NOT (COALESCE((v_ps->>'holidays_open')::boolean, true)$b$);
    IF position('AND v_pkg IS NULL AND NOT' IN d) = 0 THEN RAISE EXCEPTION 'reserve_event: dia da semana não encontrado'; END IF;
    IF position('EXIT WHEN v_pkg' IN d) = 0 OR position('Reserve a partir de' IN d) = 0 OR position('''Pacote '' ||' IN d) = 0 THEN
      RAISE EXCEPTION 'reserve_event: trecho não encontrado';
    END IF;
    EXECUTE d;
  END IF;
END $do$;

-- ── Avisos do administrador no celular (nova empresa, pagamento de assinatura) ──
INSERT INTO public.platform_settings (key, value)
SELECT 'admin_notify_secret', encode(gen_random_bytes(24), 'hex')
WHERE NOT EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'admin_notify_secret');

CREATE OR REPLACE FUNCTION public.admin_push(p_title text, p_body text, p_url text, p_tag text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_secret text;
BEGIN
  SELECT value INTO v_secret FROM public.platform_settings WHERE key = 'admin_notify_secret';
  IF v_secret IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := 'https://rpaqfkwyzhekumpqmtfd.supabase.co/functions/v1/manage-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('action', 'admin-notify', 'secret', v_secret, 'title', p_title, 'body', p_body, 'url', p_url, 'tag', p_tag)
  );
EXCEPTION WHEN others THEN
  RAISE WARNING 'admin_push: %', SQLERRM; -- aviso nunca atrapalha o cadastro ou o pagamento
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_push(text, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_admin_new_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  PERFORM public.admin_push('🎉 Nova empresa cadastrada', COALESCE(NEW.name, 'Sem nome') || COALESCE(' · ' || NULLIF(NEW.city, ''), '') || ' começou o teste grátis.',
                            '/admin?tab=companies', 'admin-tenant-' || NEW.id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS admin_new_tenant ON public.tenants;
CREATE TRIGGER admin_new_tenant AFTER INSERT ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.trg_admin_new_tenant();

CREATE OR REPLACE FUNCTION public.trg_admin_billing_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_name text; v_amount numeric;
BEGIN
  IF NEW.type <> 'invoice.paid' THEN RETURN NEW; END IF;
  v_amount := NULLIF(NEW.summary->>'amount', '')::numeric / 100;
  IF v_amount IS NULL OR v_amount <= 0 THEN RETURN NEW; END IF;
  SELECT name INTO v_name FROM public.tenants WHERE id = NEW.tenant_id;
  PERFORM public.admin_push('💰 Pagamento de assinatura', COALESCE(v_name, 'Empresa') || ' pagou ' ||
                            'R$ ' || replace(to_char(v_amount, 'FM999G999D00'), ',', '.') || CASE WHEN NEW.livemode THEN '' ELSE ' (teste)' END || '.',
                            '/admin?tab=payments', 'admin-pay-' || NEW.id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS admin_billing_event ON public.billing_events;
CREATE TRIGGER admin_billing_event AFTER INSERT ON public.billing_events FOR EACH ROW EXECUTE FUNCTION public.trg_admin_billing_event();

-- ── Métricas da apresentação do FestCore (tenant nulo) para o painel admin ──
CREATE OR REPLACE FUNCTION public.landing_metrics(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  WITH s AS (
    SELECT * FROM public.site_sessions WHERE tenant_id IS NULL AND started_at >= p_from AND started_at < p_to + 1
  ), e AS (
    SELECT * FROM public.site_events WHERE tenant_id IS NULL AND created_at >= p_from AND created_at < p_to + 1
  ), t AS (
    SELECT * FROM public.tenants WHERE created_at >= p_from AND created_at < p_to + 1
  )
  SELECT jsonb_build_object(
    'kpis', jsonb_build_object(
      'visitantes', (SELECT count(DISTINCT visitor_id) FROM s),
      'visitas', (SELECT count(*) FROM s),
      'cliques_teste', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cta_teste'),
      'cadastros', (SELECT count(*) FROM t),
      'pagantes', (SELECT count(*) FROM t WHERE stripe_first_paid_at IS NOT NULL)
    ),
    'dias', COALESCE((SELECT jsonb_agg(jsonb_build_object('dia', d::date, 'visitantes',
                (SELECT count(DISTINCT visitor_id) FROM s WHERE started_at::date = d::date),
                'cadastros', (SELECT count(*) FROM t WHERE created_at::date = d::date)) ORDER BY d)
              FROM generate_series(p_from, p_to, interval '1 day') d), '[]'),
    'canais', COALESCE((SELECT jsonb_agg(x ORDER BY (x->>'visitantes')::int DESC) FROM (
              SELECT jsonb_build_object('canal', COALESCE(channel, 'Direto'), 'visitantes', count(DISTINCT visitor_id)) x FROM s GROUP BY COALESCE(channel, 'Direto')) q), '[]'),
    'aparelhos', COALESCE((SELECT jsonb_agg(jsonb_build_object('aparelho', COALESCE(device, 'outro'), 'visitas', n)) FROM (
              SELECT device, count(*) n FROM s GROUP BY 1 ORDER BY 2 DESC) q), '[]'),
    'cta_locais', COALESCE((SELECT jsonb_agg(jsonb_build_object('local', COALESCE(step, 'sem local'), 'cliques', n)) FROM (
              SELECT step, count(*) n FROM e WHERE name = 'cta_teste' GROUP BY 1 ORDER BY 2 DESC LIMIT 8) q), '[]'),
    'campanhas', COALESCE((SELECT jsonb_agg(jsonb_build_object('campanha', campaign, 'fonte', source, 'visitantes', n)) FROM (
              SELECT campaign, source, count(DISTINCT visitor_id) n FROM s WHERE campaign IS NOT NULL AND campaign <> '' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 8) q), '[]')
  ) INTO v;
  RETURN v;
END $$;
GRANT EXECUTE ON FUNCTION public.landing_metrics(date, date) TO authenticated;


-- ==== 20260518400000_festcore_assinatura_pix.sql ====
-- FestCore — assinatura paga com Pix (Stripe, pagamento avulso mês a mês)
-- billing_method: 'card' (assinatura com renovação automática) ou 'pix' (paga cada período com Pix)
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS billing_method text,
  ADD COLUMN IF NOT EXISTS stripe_first_payment_intent text;


-- ==== 20260518500000_festcore_permissoes.sql ====
-- FestCore — Etapa P: permissões por tela para cada pessoa da equipe.
-- tenant_members.permissions: lista de telas liberadas (jsonb array). NULL = tudo (compatível com quem já estava na equipe).
-- Dono e administrador sempre veem tudo. Telas: agenda, visitas, clientes, orcamentos, contratos, financeiro,
-- relatorios, site, configuracoes. Sem "financeiro", o servidor também esconde despesas, entradas e equipe.

ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS permissions jsonb;
ALTER TABLE public.tenant_invites ADD COLUMN IF NOT EXISTS permissions jsonb;

CREATE OR REPLACE FUNCTION public.valid_screens(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
  SELECT p IS NULL OR (jsonb_typeof(p) = 'array' AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(p) x
    WHERE x NOT IN ('agenda','visitas','clientes','orcamentos','contratos','financeiro','relatorios','site','configuracoes')))
$$;

-- A pessoa logada pode ver esta tela nesta empresa?
CREATE OR REPLACE FUNCTION public.member_can(p_tenant uuid, p_screen text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT public.is_platform_admin() OR EXISTS (
    SELECT 1 FROM public.tenant_members m
     WHERE m.tenant_id = p_tenant AND m.user_id = auth.uid() AND m.is_active
       AND (m.role IN ('owner','admin') OR m.permissions IS NULL OR m.permissions ? p_screen))
$$;
REVOKE ALL ON FUNCTION public.member_can(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.member_can(uuid, text) TO authenticated;

-- Dados só do financeiro: quem não tem a tela "financeiro" não lê nem grava
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','manual_entries','employee_payments','employees'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_members_all ON public.%I', t);
    EXECUTE format($p$CREATE POLICY tenant_members_all ON public.%I FOR ALL TO authenticated
      USING (tenant_id IN (SELECT public.current_tenant_ids()) AND public.member_can(tenant_id, 'financeiro'))
      WITH CHECK (tenant_id IN (SELECT public.current_tenant_ids()) AND public.member_can(tenant_id, 'financeiro'))$p$, t);
  END LOOP;
END $$;

-- Lista da equipe com as permissões
CREATE OR REPLACE FUNCTION public.team_list(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
BEGIN
  IF NOT (p_tenant IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Sem acesso a esta empresa';
  END IF;
  RETURN jsonb_build_object(
    'limit', public.tenant_user_limit(p_tenant),
    'can_manage', public.team_is_manager(p_tenant),
    'me', auth.uid(),
    'members', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', m.id, 'user_id', m.user_id, 'role', m.role, 'joined_at', m.joined_at, 'permissions', m.permissions,
               'email', u.email, 'name', coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)))
             ORDER BY (m.role = 'owner') DESC, m.joined_at)
      FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
      WHERE m.tenant_id = p_tenant AND m.is_active), '[]'::jsonb),
    'invites', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'role', i.role, 'token', i.token, 'permissions', i.permissions,
                                          'expires_at', i.expires_at, 'created_at', i.created_at)
             ORDER BY i.created_at DESC)
      FROM public.tenant_invites i
      WHERE i.tenant_id = p_tenant AND i.status = 'pending' AND i.expires_at > now()
        AND public.team_is_manager(p_tenant)), '[]'::jsonb)
  );
END;
$function$;

-- Convite com permissões
DROP FUNCTION IF EXISTS public.team_invite(uuid, text, text);
CREATE OR REPLACE FUNCTION public.team_invite(p_tenant uuid, p_email text, p_role text DEFAULT 'member', p_perms jsonb DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_email text := lower(trim(p_email));
  v_used integer;
  v_token text;
  v_perms jsonb := CASE WHEN p_role = 'admin' THEN NULL ELSE p_perms END;
BEGIN
  IF NOT public.team_is_manager(p_tenant) THEN RAISE EXCEPTION 'Só o dono ou um administrador pode convidar'; END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
  IF p_role NOT IN ('member','admin') THEN RAISE EXCEPTION 'Função inválida'; END IF;
  IF NOT public.valid_screens(v_perms) THEN RAISE EXCEPTION 'Permissões inválidas'; END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_members m JOIN auth.users u ON u.id = m.user_id
             WHERE m.tenant_id = p_tenant AND m.is_active AND lower(u.email) = v_email) THEN
    RAISE EXCEPTION 'Essa pessoa já faz parte da equipe';
  END IF;
  SELECT token INTO v_token FROM public.tenant_invites
   WHERE tenant_id = p_tenant AND lower(email) = v_email AND status = 'pending' AND expires_at > now()
   LIMIT 1;
  IF v_token IS NOT NULL THEN
    UPDATE public.tenant_invites SET role = p_role, permissions = v_perms WHERE token = v_token;
    RETURN v_token;
  END IF;
  SELECT (SELECT count(*) FROM public.tenant_members WHERE tenant_id = p_tenant AND is_active)
       + (SELECT count(*) FROM public.tenant_invites WHERE tenant_id = p_tenant AND status = 'pending' AND expires_at > now())
    INTO v_used;
  IF v_used >= public.tenant_user_limit(p_tenant) THEN
    RAISE EXCEPTION 'Limite de usuários do seu plano atingido';
  END IF;
  INSERT INTO public.tenant_invites (tenant_id, email, role, invited_by, permissions)
  VALUES (p_tenant, v_email, p_role, auth.uid(), v_perms)
  RETURNING token INTO v_token;
  RETURN v_token;
END;
$function$;
REVOKE ALL ON FUNCTION public.team_invite(uuid, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_invite(uuid, text, text, jsonb) TO authenticated;

-- Aceitar convite leva as permissões junto
CREATE OR REPLACE FUNCTION public.team_invite_accept(p_token text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.tenant_invites;
  v_slug text;
  v_used integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Entre na sua conta para aceitar o convite'; END IF;
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
  SELECT * INTO v_inv FROM public.tenant_invites WHERE token = p_token FOR UPDATE;
  IF v_inv.id IS NULL OR v_inv.status = 'canceled' THEN RAISE EXCEPTION 'Convite não encontrado ou cancelado'; END IF;
  SELECT slug INTO v_slug FROM public.tenants WHERE id = v_inv.tenant_id;
  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid AND is_active) THEN
    RETURN v_slug;
  END IF;
  IF v_inv.status = 'accepted' THEN RAISE EXCEPTION 'Este convite já foi usado'; END IF;
  IF v_inv.expires_at <= now() THEN RAISE EXCEPTION 'Este convite venceu. Peça um novo link'; END IF;
  IF lower(v_inv.email) <> v_email THEN
    RAISE EXCEPTION 'Este convite é para %. Entre com esse e-mail.', v_inv.email;
  END IF;
  SELECT count(*) INTO v_used FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND is_active;
  IF v_used >= public.tenant_user_limit(v_inv.tenant_id) THEN
    RAISE EXCEPTION 'A equipe deste espaço já está no limite do plano';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid) THEN
    UPDATE public.tenant_members SET is_active = true, role = v_inv.role, permissions = v_inv.permissions, joined_at = now()
     WHERE tenant_id = v_inv.tenant_id AND user_id = v_uid;
  ELSE
    INSERT INTO public.tenant_members (tenant_id, user_id, role, permissions) VALUES (v_inv.tenant_id, v_uid, v_inv.role, v_inv.permissions);
  END IF;
  UPDATE public.tenant_invites SET status = 'accepted', accepted_by = v_uid, accepted_at = now() WHERE id = v_inv.id;
  RETURN v_slug;
END;
$function$;

-- Mudar função e telas de alguém da equipe (dono ou administrador)
CREATE OR REPLACE FUNCTION public.team_set_access(p_member uuid, p_role text, p_perms jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_row public.tenant_members;
BEGIN
  SELECT * INTO v_row FROM public.tenant_members WHERE id = p_member AND is_active;
  IF v_row.id IS NULL OR NOT public.team_is_manager(v_row.tenant_id) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF v_row.role = 'owner' THEN RAISE EXCEPTION 'O dono sempre tem acesso a tudo'; END IF;
  IF v_row.user_id = auth.uid() THEN RAISE EXCEPTION 'Você não pode mudar o seu próprio acesso'; END IF;
  IF p_role NOT IN ('member','admin') THEN RAISE EXCEPTION 'Função inválida'; END IF;
  IF NOT public.valid_screens(p_perms) THEN RAISE EXCEPTION 'Permissões inválidas'; END IF;
  UPDATE public.tenant_members SET role = p_role, permissions = CASE WHEN p_role = 'admin' THEN NULL ELSE p_perms END
   WHERE id = p_member;
END;
$function$;
REVOKE ALL ON FUNCTION public.team_set_access(uuid, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_set_access(uuid, text, jsonb) TO authenticated;


-- ==== 20260518600000_festcore_slugs_landing.sql ====
-- FestCore — Etapa U: endereços das páginas novas do site (segmentos e segurança) não podem virar nome de espaço.
CREATE OR REPLACE FUNCTION public.is_reserved_slug(p_slug text)
 RETURNS boolean LANGUAGE sql IMMUTABLE AS $function$
  SELECT lower(p_slug) = ANY (ARRAY[
    'app','api','www','admin','auth','login','cadastro','convite','redefinir-senha','termos','privacidade',
    'planos','precos','p','sign','assinar','agendar-visita','datas-eventos','orcamento','pagamento','contrato',
    'termo-chaves','visita','brand','icons','images','assets','static','manifest','sw','suporte','ajuda','blog',
    'site','festcore','dashboard','settings','para','seguranca','demonstracao','contato','sobre'
  ]);
$function$;


-- ════════ 20260519000000_festcore_central_ceo.sql (Central do CEO) ════════
-- FestCore — Central do CEO (Etapa 1: fundamentos).
-- Tudo aqui é da operação interna do FestCore (a empresa), separado dos dados dos espaços clientes.
-- Regras:
--   * Tabelas com prefixo hq_ e RLS: só admin da plataforma (is_platform_admin) lê e escreve.
--   * Uma única fonte de verdade para os indicadores: a função hq_metrics(de, até).
--   * Nada destrutivo: só cria objetos novos + um gatilho em tenants que nunca bloqueia a gravação.
-- Seguro para rodar mais de uma vez.

-- ───────────────────────── 1. Configurações da central ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_settings (key, value, description) VALUES
  ('cash_opening', '{"amount": null, "date": null}', 'Saldo de caixa inicial e a data dele (base do saldo atual).'),
  ('cac_limit', '{"amount": null}', 'CAC máximo aceitável (R$). Usado nos alertas.'),
  ('ai_daily_budget_usd', '{"amount": 2}', 'Limite diário de gasto com IA dos agentes (US$). Ao passar, os agentes param até o dia seguinte.'),
  ('ai_model', '{"model": "gpt-4o-mini"}', 'Modelo de IA usado pelos agentes.'),
  ('usd_brl', '{"rate": 5.5}', 'Cotação usada para mostrar o custo de IA em reais (ajuste quando quiser).')
ON CONFLICT (key) DO NOTHING;

-- ───────────────────────── 2. Financeiro: categorias, fornecedores, lançamentos ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_expense_categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  -- grupo para os indicadores:
  --   direct  = custo direto do serviço (entra na margem bruta)
  --   acquisition = vendas e marketing (entra no CAC)
  --   opex    = despesa operacional
  --   tax     = impostos e taxas sobre a receita (reduz a receita líquida)
  grp text NOT NULL CHECK (grp IN ('direct', 'acquisition', 'opex', 'tax')),
  variable boolean NOT NULL DEFAULT false,      -- custo variável (margem de contribuição); senão é fixo
  sort_order int NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_expense_categories (id, name, grp, variable, sort_order) VALUES
  ('infra',       'Hospedagem e infraestrutura', 'direct',      false, 10),
  ('database',    'Banco de dados',               'direct',      false, 20),
  ('domains',     'Domínios',                     'opex',        false, 30),
  ('apis',        'APIs',                         'direct',      true,  40),
  ('ai',          'Inteligência artificial',      'direct',      true,  50),
  ('dev_tools',   'Ferramentas de desenvolvimento','opex',       false, 60),
  ('mkt_tools',   'Ferramentas de marketing',     'acquisition', false, 70),
  ('paid_traffic','Tráfego pago',                 'acquisition', true,  80),
  ('content',     'Design e produção de conteúdo','acquisition', false, 90),
  ('commissions', 'Comissões comerciais',         'acquisition', true,  100),
  ('support',     'Atendimento e suporte',        'direct',      false, 110),
  ('payroll',     'Salários e prestadores',       'opex',        false, 120),
  ('taxes',       'Impostos',                     'tax',         true,  130),
  ('payment_fees','Taxas de pagamento',           'tax',         true,  140),
  ('accounting',  'Contabilidade',                'opex',        false, 150),
  ('other',       'Outras despesas',              'opex',        false, 160)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.hq_vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category_id text REFERENCES public.hq_expense_categories(id),
  website text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Despesas recorrentes (modelo): geram uma despesa por mês/ano automaticamente.
CREATE TABLE IF NOT EXISTS public.hq_recurring_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL,
  category_id text NOT NULL REFERENCES public.hq_expense_categories(id),
  vendor_id uuid REFERENCES public.hq_vendors(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  frequency text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly', 'yearly')),
  due_day int NOT NULL DEFAULT 5 CHECK (due_day BETWEEN 1 AND 28),
  start_date date NOT NULL DEFAULT current_date,
  end_date date,
  channel text,                                   -- canal de aquisição (CAC por canal), quando for marketing
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hq_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL,
  category_id text NOT NULL REFERENCES public.hq_expense_categories(id),
  vendor_id uuid REFERENCES public.hq_vendors(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  competence_date date NOT NULL DEFAULT current_date,   -- mês a que a despesa pertence (indicadores)
  due_date date,
  paid_at date,                                          -- vazio = a pagar
  channel text,
  recurring_id uuid REFERENCES public.hq_recurring_expenses(id) ON DELETE SET NULL,
  receipt_path text,                                     -- arquivo no bucket privado hq-receipts
  notes text,
  source text NOT NULL DEFAULT 'manual',                 -- manual | recurring | import
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recurring_id, competence_date)
);
CREATE INDEX IF NOT EXISTS hq_expenses_competence_idx ON public.hq_expenses (competence_date);
CREATE INDEX IF NOT EXISTS hq_expenses_due_idx ON public.hq_expenses (due_date) WHERE paid_at IS NULL;

-- Receitas fora da assinatura (implantação, serviços, outras) e ajustes manuais.
-- As assinaturas vêm sozinhas da Stripe (billing_events) — não lançar aqui para não contar em dobro.
CREATE TABLE IF NOT EXISTS public.hq_revenue_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('setup', 'service', 'subscription_manual', 'other')),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  channel text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  contracted_at date,            -- receita contratada
  invoiced_at date,              -- receita faturada
  received_at date,              -- dinheiro recebido
  expected_at date,              -- previsão de recebimento
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_revenue_received_idx ON public.hq_revenue_entries (received_at);

-- ───────────────────────── 3. Eventos de assinatura (base de churn, novos clientes e MRR histórico) ─────────────────────────
-- MRR normalizado de uma empresa num instante (mesma regra do painel: pagante = active/past_due e não vencido).
CREATE OR REPLACE FUNCTION public.hq_tenant_mrr(p_status text, p_plan uuid, p_cycle text, p_expires timestamptz, p_at timestamptz DEFAULT now())
RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_status IN ('active', 'past_due') AND (p_expires IS NULL OR p_expires > p_at) THEN
      COALESCE((SELECT CASE WHEN p_cycle = 'yearly' THEN COALESCE(pl.price_yearly, pl.price_monthly * 10) / 12.0 ELSE pl.price_monthly END
                FROM public.plans pl WHERE pl.id = p_plan), 0)
    ELSE 0 END::numeric(12,2);
$$;

CREATE TABLE IF NOT EXISTS public.hq_subscription_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,            -- signup | activation | expansion | contraction | churn | reactivation | status | reconcile | backfill
  from_status text,
  to_status text,
  plan_id uuid,
  mrr_before numeric(12,2) NOT NULL DEFAULT 0,
  mrr_after numeric(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS hq_sub_events_at_idx ON public.hq_subscription_events (at);
CREATE INDEX IF NOT EXISTS hq_sub_events_tenant_idx ON public.hq_subscription_events (tenant_id, at DESC);

CREATE OR REPLACE FUNCTION public.hq_classify(p_before numeric, p_after numeric, p_ever_paid boolean)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN p_before = 0 AND p_after > 0 THEN CASE WHEN p_ever_paid THEN 'reactivation' ELSE 'activation' END
    WHEN p_before > 0 AND p_after = 0 THEN 'churn'
    WHEN p_after > p_before THEN 'expansion'
    WHEN p_after < p_before THEN 'contraction'
    ELSE 'status' END;
$$;

-- Gatilho em tenants: registra mudanças de plano/situação. Nunca impede a gravação da empresa.
CREATE OR REPLACE FUNCTION public.hq_track_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  b numeric := 0; a numeric;
  ever boolean;
BEGIN
  BEGIN
    a := public.hq_tenant_mrr(NEW.plan_status, NEW.plan_id, NEW.billing_cycle, NEW.plan_expires_at);
    IF TG_OP = 'INSERT' THEN
      INSERT INTO public.hq_subscription_events (tenant_id, kind, to_status, plan_id, mrr_before, mrr_after)
      VALUES (NEW.id, CASE WHEN a > 0 THEN 'activation' ELSE 'signup' END, NEW.plan_status, NEW.plan_id, 0, a);
      RETURN NEW;
    END IF;
    IF NEW.plan_status IS NOT DISTINCT FROM OLD.plan_status AND NEW.plan_id IS NOT DISTINCT FROM OLD.plan_id
       AND NEW.billing_cycle IS NOT DISTINCT FROM OLD.billing_cycle AND NEW.plan_expires_at IS NOT DISTINCT FROM OLD.plan_expires_at THEN
      RETURN NEW;
    END IF;
    -- "antes" = último valor registrado (mais fiel que recalcular com o preço de hoje)
    SELECT e.mrr_after INTO b FROM public.hq_subscription_events e WHERE e.tenant_id = NEW.id ORDER BY e.at DESC, e.id DESC LIMIT 1;
    b := COALESCE(b, public.hq_tenant_mrr(OLD.plan_status, OLD.plan_id, OLD.billing_cycle, OLD.plan_expires_at));
    IF a = b AND NEW.plan_status IS NOT DISTINCT FROM OLD.plan_status THEN RETURN NEW; END IF;
    SELECT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = NEW.id AND e.mrr_after > 0) INTO ever;
    INSERT INTO public.hq_subscription_events (tenant_id, kind, from_status, to_status, plan_id, mrr_before, mrr_after)
    VALUES (NEW.id, public.hq_classify(b, a, ever), OLD.plan_status, NEW.plan_status, NEW.plan_id, b, a);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[hq_track_tenant] %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS hq_track_tenant_trg ON public.tenants;
CREATE TRIGGER hq_track_tenant_trg
  AFTER INSERT OR UPDATE OF plan_status, plan_id, billing_cycle, plan_expires_at ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.hq_track_tenant();

-- Vencimentos por tempo (Pix que não foi renovado, cartão sem aviso) não disparam o gatilho.
-- Esta conciliação compara o MRR de hoje com o último registrado e grava a diferença.
CREATE OR REPLACE FUNCTION public.hq_reconcile()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE n int := 0; r record; ever boolean;
BEGIN
  FOR r IN
    SELECT t.id, t.plan_status, t.plan_id,
           CASE WHEN t.is_active THEN public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) ELSE 0 END AS now_mrr,
           (SELECT e.mrr_after FROM public.hq_subscription_events e WHERE e.tenant_id = t.id ORDER BY e.at DESC, e.id DESC LIMIT 1) AS last_mrr,
           (SELECT e.to_status FROM public.hq_subscription_events e WHERE e.tenant_id = t.id ORDER BY e.at DESC, e.id DESC LIMIT 1) AS last_status
    FROM public.tenants t
  LOOP
    IF r.last_mrr IS NULL THEN
      INSERT INTO public.hq_subscription_events (tenant_id, kind, to_status, plan_id, mrr_before, mrr_after)
      VALUES (r.id, 'backfill', r.plan_status, r.plan_id, 0, r.now_mrr);
      n := n + 1;
    ELSIF r.last_mrr <> r.now_mrr THEN
      SELECT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = r.id AND e.mrr_after > 0) INTO ever;
      INSERT INTO public.hq_subscription_events (tenant_id, kind, from_status, to_status, plan_id, mrr_before, mrr_after)
      VALUES (r.id, public.hq_classify(r.last_mrr, r.now_mrr, ever), r.last_status, r.plan_status, r.plan_id, r.last_mrr, r.now_mrr);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END;
$$;

-- Ponto de partida: uma linha por empresa existente (data do cadastro; pagantes ativados no 1º pagamento).
INSERT INTO public.hq_subscription_events (tenant_id, at, kind, to_status, plan_id, mrr_before, mrr_after)
SELECT t.id, t.created_at, 'signup', 'trial', t.plan_id, 0, 0
FROM public.tenants t
WHERE NOT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = t.id);

INSERT INTO public.hq_subscription_events (tenant_id, at, kind, from_status, to_status, plan_id, mrr_before, mrr_after)
SELECT t.id, COALESCE(t.stripe_first_paid_at, t.updated_at, now()), 'activation', 'trial', t.plan_status, t.plan_id, 0,
       public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at)
FROM public.tenants t
WHERE public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) > 0
  AND NOT EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = t.id AND e.mrr_after > 0);

-- MRR num instante passado, reconstruído pelos eventos (último valor de cada empresa até aquele instante).
CREATE OR REPLACE FUNCTION public.hq_mrr_at(p_at timestamptz)
RETURNS TABLE (mrr numeric, paying int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  WITH last AS (
    SELECT DISTINCT ON (e.tenant_id) e.tenant_id, e.mrr_after
    FROM public.hq_subscription_events e
    WHERE e.at <= p_at
    ORDER BY e.tenant_id, e.at DESC, e.id DESC
  )
  SELECT COALESCE(sum(mrr_after), 0)::numeric(12,2), count(*) FILTER (WHERE mrr_after > 0)::int FROM last;
$$;

-- ───────────────────────── 4. Metas ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric text NOT NULL CHECK (metric IN (
    'new_paying', 'active_customers', 'mrr', 'revenue_received', 'signups', 'landing_visitors',
    'leads', 'demos', 'trial_conversion', 'churn_rate', 'operating_result', 'cac', 'custom')),
  period_type text NOT NULL CHECK (period_type IN ('week', 'month', 'quarter', 'year', 'milestone')),
  period_start date,                 -- vazio em marcos (milestone)
  target numeric(14,2) NOT NULL,
  label text,
  channel text,                      -- meta de aquisição por canal (opcional)
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Marcos de referência pedidos pelo CEO (ticket médio HIPOTÉTICO de R$ 129). Editáveis.
INSERT INTO public.hq_goals (metric, period_type, target, label, notes)
SELECT 'active_customers', 'milestone', x.n, x.n || ' clientes ativos', 'Referência: MRR estimado de R$ ' || to_char(x.n * 129, 'FM999G999') || ' com ticket médio hipotético de R$ 129.'
FROM (VALUES (10), (25), (50), (100), (150), (300), (500), (1000)) AS x(n)
WHERE NOT EXISTS (SELECT 1 FROM public.hq_goals WHERE period_type = 'milestone');

-- ───────────────────────── 5. Agentes, conversas, memória, tarefas, aprovações, custo de IA ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_agents (
  key text PRIMARY KEY,
  name text NOT NULL,
  department text NOT NULL,
  role text NOT NULL,
  objective text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  tools text[] NOT NULL DEFAULT '{}',
  -- o que o agente pode fazer sozinho (sempre interno) e o que precisa de aprovação (externo/sensível)
  can_do text[] NOT NULL DEFAULT '{}',
  needs_approval text[] NOT NULL DEFAULT '{}',
  stage int NOT NULL DEFAULT 1,              -- etapa do roteiro em que o agente fica completo
  color text NOT NULL DEFAULT '#5B50F0',
  enabled boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 100,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_agents (key, name, department, role, objective, tools, can_do, needs_approval, stage, color, sort_order) VALUES
 ('ceo', 'CEO Copilot', 'Diretoria', 'Assistente estratégico principal do CEO. Conhece indicadores, metas, decisões e encaminha perguntas aos especialistas.',
  'Ajudar o CEO a decidir com base nos dados reais e transformar metas em planos de execução.',
  ARRAY['metrics','goals','plan_goal','tasks','memory','consult_agent','request_action'], ARRAY['analisar','planejar','criar tarefas','registrar decisões'], ARRAY['gastos','mensagens externas','alterações financeiras'], 1, '#5B50F0', 10),
 ('cfo', 'CFO — Diretor financeiro', 'Financeiro', 'Responsável por receitas, custos, fluxo de caixa, lucro, projeções, CAC, LTV e saúde financeira.',
  'Mostrar quanto entra, quanto sai, quanto sobra e o que fazer com isso.',
  ARRAY['metrics','expenses','plan_goal','tasks','memory','request_action'], ARRAY['analisar','projetar','apontar anomalias'], ARRAY['lançar ou apagar valores','pagamentos'], 1, '#039855', 20),
 ('cmo', 'CMO — Diretor de marketing', 'Marketing', 'Responsável por posicionamento, campanhas, estratégia e crescimento.',
  'Trazer clientes com CAC saudável e mensagem certa para espaços de eventos.',
  ARRAY['metrics','goals','tasks','memory','request_action'], ARRAY['planejar campanhas','briefings'], ARRAY['publicar anúncios','gastar verba'], 4, '#DD2590', 30),
 ('traffic', 'Gestor de tráfego', 'Marketing', 'Responsável por Meta Ads, Google Ads, métricas e otimização.',
  'Reduzir CPL e CAC e escalar o que funciona.',
  ARRAY['metrics','tasks','memory','request_action'], ARRAY['analisar campanhas','sugerir testes'], ARRAY['alterar orçamento','publicar ou pausar anúncios'], 3, '#EF6820', 40),
 ('content', 'Diretor de conteúdo', 'Conteúdo', 'Responsável por Reels, posts, stories, roteiros, criativos e calendário editorial.',
  'Produzir conteúdo com capturas reais do produto e dores reais dos proprietários.',
  ARRAY['tasks','memory','request_action'], ARRAY['roteiros','ganchos','calendário'], ARRAY['publicar em redes'], 3, '#7A5AF8', 50),
 ('sales', 'Diretor comercial', 'Comercial', 'Responsável por prospecção, leads, funil, abordagens, demonstrações e conversões.',
  'Converter espaços de eventos em assinantes, começando por Minas Gerais.',
  ARRAY['metrics','goals','plan_goal','tasks','memory','request_action'], ARRAY['priorizar leads','escrever abordagens'], ARRAY['enviar mensagens a prospects'], 2, '#2E90FA', 60),
 ('market', 'Analista de mercado', 'Inteligência', 'Responsável por concorrentes, pesquisa, oportunidades e expansão.',
  'Acompanhar mercado e concorrência sempre com fonte e data.',
  ARRAY['tasks','memory'], ARRAY['pesquisar','comparar'], ARRAY[]::text[], 4, '#0E9384', 70),
 ('cs', 'Customer Success', 'Relacionamento', 'Responsável por ativação, uso, satisfação, retenção e prevenção de churn.',
  'Fazer cada espaço usar o FestCore no dia a dia e não cancelar.',
  ARRAY['metrics','tasks','memory','request_action'], ARRAY['apontar clientes em risco','sugerir intervenções'], ARRAY['enviar mensagens a clientes'], 4, '#F79009', 80),
 ('product', 'Consultor de produto', 'Produto', 'Responsável por problemas do SaaS, prioridades de melhoria e necessidades dos clientes.',
  'Priorizar o que aumenta ativação, retenção e conversão.',
  ARRAY['metrics','tasks','memory'], ARRAY['priorizar melhorias'], ARRAY[]::text[], 4, '#475467', 90)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.hq_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_key text NOT NULL REFERENCES public.hq_agents(key),
  title text NOT NULL DEFAULT 'Nova conversa',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_conv_updated_idx ON public.hq_conversations (updated_at DESC);

CREATE TABLE IF NOT EXISTS public.hq_messages (
  id bigserial PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES public.hq_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  agent_key text,
  content text NOT NULL,
  steps jsonb NOT NULL DEFAULT '[]',      -- o que o agente consultou (transparência)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_messages_conv_idx ON public.hq_messages (conversation_id, id);

-- Memória empresarial: objetivos, decisões, aprendizados, problemas, prioridades...
CREATE TABLE IF NOT EXISTS public.hq_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('objective', 'decision', 'priority', 'learning', 'problem', 'project', 'campaign', 'competitor', 'fact')),
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'ceo',      -- ceo | agent:<key> | system
  is_active boolean NOT NULL DEFAULT true,
  decided_at date,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.hq_memory (kind, title, content, source)
SELECT * FROM (VALUES
  ('objective', 'Foco comercial inicial', 'Somente empresas que alugam espaços para eventos (chácaras, sítios, salões de festas, espaços gourmet, festas infantis, casamentos, espaços com piscina e churrasqueira, casas de recepção). Buffets, decoradores, cerimonialistas e produtores ficam para expansão futura.', 'ceo'),
  ('decision', 'Planos e preços', 'Essencial R$ 89, Impulso R$ 129, Elite R$ 189 por mês. Anual com 2 meses grátis. Teste grátis de 7 dias sem cartão.', 'ceo'),
  ('decision', 'Autonomia controlada da IA', 'Agentes podem pesquisar, analisar, planejar, preparar e recomendar. Gastos, publicação de anúncios, envio de mensagens, pagamentos, exclusão de dados e alterações importantes exigem aprovação explícita do CEO.', 'ceo'),
  ('fact', 'Mercado (estimativa preliminar, não validada)', 'Pesquisa preliminar: ~29.556 estabelecimentos com CNAE principal 8230-0/02; ~89.279 com a atividade secundária (pode haver sobreposição); ~5.406 aberturas em 12 meses; MG ~3.576; BH ~573. Validar com dados oficiais atualizados antes de usar como fato.', 'ceo'),
  ('competitor', 'Concorrentes mapeados', 'LocaFesta, Servibox, Reservei, Atomatiza, Oni Plataforma, Trevena, MeEventos, Festero e CelebraApp. Festero é o concorrente direto mais próximo (buffets/casas de festa). Diferencial do FestCore: o cliente reserva sozinho pelo site do espaço, com contrato e Pix do sinal.', 'ceo'),
  ('priority', 'Primeira missão comercial', 'Pesquisar 100 espaços reais em Minas Gerais (BH e região metropolitana primeiro) e montar o funil de prospecção.', 'ceo')
) AS v(kind, title, content, source)
WHERE NOT EXISTS (SELECT 1 FROM public.hq_memory);

CREATE TABLE IF NOT EXISTS public.hq_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  agent_key text REFERENCES public.hq_agents(key),
  priority text NOT NULL DEFAULT 'P1' CHECK (priority IN ('P0', 'P1', 'P2', 'P3')),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done', 'canceled')),
  due_date date,
  goal_id uuid REFERENCES public.hq_goals(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'ceo',
  result text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);

-- Fila de aprovação: tudo o que um agente quer fazer fora do sistema ou que mexe em dinheiro.
CREATE TABLE IF NOT EXISTS public.hq_action_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_key text REFERENCES public.hq_agents(key),
  action_type text NOT NULL,          -- spend | publish_ad | send_message | payment | delete_data | financial_change | other
  title text NOT NULL,
  details text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}',
  estimated_cost numeric(12,2),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'executed', 'canceled')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  conversation_id uuid REFERENCES public.hq_conversations(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hq_ai_usage (
  id bigserial PRIMARY KEY,
  agent_key text,
  conversation_id uuid,
  model text NOT NULL,
  input_tokens int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  cost_usd numeric(12,6) NOT NULL DEFAULT 0,
  purpose text NOT NULL DEFAULT 'chat',   -- chat | delegation | report | image | video
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_ai_usage_at_idx ON public.hq_ai_usage (created_at);

-- ───────────────────────── 6. Auditoria ─────────────────────────
CREATE TABLE IF NOT EXISTS public.hq_audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor uuid DEFAULT auth.uid(),
  actor_kind text NOT NULL DEFAULT 'user',
  table_name text NOT NULL,
  action text NOT NULL,
  row_id text,
  before jsonb,
  after jsonb
);
CREATE INDEX IF NOT EXISTS hq_audit_at_idx ON public.hq_audit_log (at DESC);

CREATE OR REPLACE FUNCTION public.hq_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  BEGIN
    INSERT INTO public.hq_audit_log (actor, actor_kind, table_name, action, row_id, before, after)
    VALUES (auth.uid(), CASE WHEN auth.uid() IS NULL THEN 'system' ELSE 'user' END, TG_TABLE_NAME, TG_OP,
            COALESCE((to_jsonb(NEW) ->> 'id'), (to_jsonb(OLD) ->> 'id'), (to_jsonb(NEW) ->> 'key'), (to_jsonb(OLD) ->> 'key')),
            CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END,
            CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END);
  EXCEPTION WHEN OTHERS THEN RAISE WARNING '[hq_audit] %', SQLERRM;
  END;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION public.hq_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END; $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_settings','hq_expense_categories','hq_vendors','hq_recurring_expenses','hq_expenses','hq_revenue_entries',
                           'hq_goals','hq_agents','hq_memory','hq_tasks','hq_action_requests'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.hq_audit()', t || '_audit', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['hq_settings','hq_expenses','hq_revenue_entries','hq_goals','hq_agents','hq_memory','hq_tasks','hq_conversations'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_touch', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.hq_touch()', t || '_touch', t);
  END LOOP;
END $$;

-- ───────────────────────── 7. Segurança (RLS): só admin da plataforma ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_settings','hq_expense_categories','hq_vendors','hq_recurring_expenses','hq_expenses','hq_revenue_entries',
                           'hq_subscription_events','hq_goals','hq_agents','hq_conversations','hq_messages','hq_memory','hq_tasks',
                           'hq_action_requests','hq_ai_usage','hq_audit_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS hq_admin_all ON public.%I', t);
    IF t IN ('hq_subscription_events', 'hq_audit_log', 'hq_ai_usage') THEN
      -- somente leitura para o admin (escrita só pelo servidor/gatilhos)
      EXECUTE format('CREATE POLICY hq_admin_all ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin())', t);
    ELSE
      EXECUTE format('CREATE POLICY hq_admin_all ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin())', t);
    END IF;
  END LOOP;
END $$;

-- Comprovantes das despesas: bucket privado, só admin.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('hq-receipts', 'hq-receipts', false, 10485760)
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS hq_receipts_admin ON storage.objects;
CREATE POLICY hq_receipts_admin ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'hq-receipts' AND public.is_platform_admin())
  WITH CHECK (bucket_id = 'hq-receipts' AND public.is_platform_admin());

-- ───────────────────────── 8. Despesas recorrentes → lançamentos do mês ─────────────────────────
CREATE OR REPLACE FUNCTION public.hq_generate_recurring(p_until date DEFAULT (date_trunc('month', current_date) + interval '1 month - 1 day')::date)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE n int := 0; r record; m date; d date; k int;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'sem permissão'; END IF;
  FOR r IN SELECT * FROM public.hq_recurring_expenses WHERE is_active LOOP
    m := date_trunc('month', r.start_date)::date;
    k := 0;
    WHILE m <= p_until AND (r.end_date IS NULL OR m <= r.end_date) AND k < 240 LOOP
      IF r.frequency = 'monthly' OR (r.frequency = 'yearly' AND extract(month FROM m) = extract(month FROM r.start_date)) THEN
        d := m + (r.due_day - 1);
        INSERT INTO public.hq_expenses (description, category_id, vendor_id, amount, competence_date, due_date, channel, recurring_id, source, notes, created_by)
        VALUES (r.description, r.category_id, r.vendor_id, r.amount, m, d, r.channel, r.id, 'recurring', r.notes, NULL)
        ON CONFLICT (recurring_id, competence_date) DO NOTHING;
        IF FOUND THEN n := n + 1; END IF;
      END IF;
      m := (m + interval '1 month')::date;
      k := k + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END;
$$;

-- ───────────────────────── 9. Indicadores: fonte única de verdade ─────────────────────────
-- Devolve todos os números da central para o período [p_from, p_to] (datas no fuso de Brasília).
-- Cada indicador que não pode ser calculado volta como null e com o motivo em "missing".
CREATE OR REPLACE FUNCTION public.hq_metrics(p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  tz constant text := 'America/Sao_Paulo';
  t0 timestamptz := (p_from::timestamp AT TIME ZONE tz);
  t1 timestamptz := ((p_to + 1)::timestamp AT TIME ZONE tz);
  days int := (p_to - p_from) + 1;
  prev_from date := p_from - ((p_to - p_from) + 1);
  prev_to date := p_from - 1;
  -- receita
  mrr_now numeric; paying_now int; trials_now int; past_due_now int; expired_now int;
  mrr_start numeric; paying_start int;
  sub_received numeric := 0; other_received numeric := 0; refunds numeric := 0;
  contracted numeric := 0; invoiced numeric := 0; pending_entries numeric := 0;
  new_mrr numeric := 0; lost_mrr numeric := 0; contraction_mrr numeric := 0; expansion_mrr numeric := 0;
  new_paying int := 0; churned int := 0; reactivated int := 0;
  signups int := 0; visitors int := 0;
  -- custos
  exp_total numeric := 0; exp_direct numeric := 0; exp_acq numeric := 0; exp_opex numeric := 0; exp_tax numeric := 0;
  exp_variable numeric := 0; exp_fixed numeric := 0; exp_paid_in_period numeric := 0;
  exp_infra numeric := 0; exp_ai numeric := 0; exp_support numeric := 0; exp_mkt numeric := 0;
  ai_agents_usd numeric := 0;
  -- derivados
  gross_rev numeric; net_rev numeric; arpu numeric; churn_rate numeric; rev_churn numeric;
  gross_margin numeric; contrib_margin numeric; op_result numeric; cac numeric; lifetime numeric;
  ltv_simple numeric; ltv_churn numeric; payback numeric; breakeven numeric; trial_conv numeric;
  cohort_n int; cohort_paid int;
  missing jsonb := '{}'::jsonb;
  by_plan jsonb; by_channel jsonb; at_risk jsonb; series jsonb; exp_by_cat jsonb; settings jsonb;
  cash_open jsonb; cash_now numeric; payables numeric; receivables numeric;
  usd_brl numeric;
BEGIN
  IF NOT (public.is_platform_admin() OR auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Acesso restrito à administração do FestCore';
  END IF;
  IF p_to < p_from THEN RAISE EXCEPTION 'Período inválido'; END IF;

  PERFORM public.hq_reconcile();
  PERFORM public.hq_generate_recurring();

  -- Base de clientes agora
  SELECT COALESCE(sum(public.hq_tenant_mrr(plan_status, plan_id, billing_cycle, plan_expires_at)), 0),
         count(*) FILTER (WHERE public.hq_tenant_mrr(plan_status, plan_id, billing_cycle, plan_expires_at) > 0),
         count(*) FILTER (WHERE plan_status = 'trial' AND trial_ends_at > now()),
         count(*) FILTER (WHERE plan_status = 'past_due' AND (plan_expires_at IS NULL OR plan_expires_at > now())),
         count(*) FILTER (WHERE public.hq_tenant_mrr(plan_status, plan_id, billing_cycle, plan_expires_at) = 0 AND NOT (plan_status = 'trial' AND trial_ends_at > now()))
    INTO mrr_now, paying_now, trials_now, past_due_now, expired_now
  FROM public.tenants WHERE is_active;

  SELECT m.mrr, m.paying INTO mrr_start, paying_start FROM public.hq_mrr_at(t0) m;

  -- Movimento de MRR no período
  SELECT COALESCE(sum(mrr_after) FILTER (WHERE kind = 'activation'), 0),
         COALESCE(sum(mrr_before - mrr_after) FILTER (WHERE kind = 'churn'), 0),
         COALESCE(sum(mrr_before - mrr_after) FILTER (WHERE kind = 'contraction'), 0),
         COALESCE(sum(mrr_after - mrr_before) FILTER (WHERE kind IN ('expansion', 'reactivation')), 0),
         count(*) FILTER (WHERE kind = 'activation'),
         count(*) FILTER (WHERE kind = 'churn'),
         count(*) FILTER (WHERE kind = 'reactivation')
    INTO new_mrr, lost_mrr, contraction_mrr, expansion_mrr, new_paying, churned, reactivated
  FROM public.hq_subscription_events WHERE at >= t0 AND at < t1;

  -- Dinheiro recebido (Stripe, só modo real) e reembolsos
  SELECT COALESCE(sum((summary ->> 'amount')::numeric) / 100, 0) INTO sub_received
  FROM public.billing_events WHERE type = 'invoice.paid' AND livemode AND created_at >= t0 AND created_at < t1;
  SELECT COALESCE(sum(amount) / 100, 0) INTO refunds FROM public.billing_refunds WHERE created_at >= t0 AND created_at < t1;
  SELECT COALESCE(sum(amount) FILTER (WHERE received_at BETWEEN p_from AND p_to), 0),
         COALESCE(sum(amount) FILTER (WHERE contracted_at BETWEEN p_from AND p_to), 0),
         COALESCE(sum(amount) FILTER (WHERE invoiced_at BETWEEN p_from AND p_to), 0),
         COALESCE(sum(amount) FILTER (WHERE received_at IS NULL), 0)
    INTO other_received, contracted, invoiced, pending_entries
  FROM public.hq_revenue_entries;

  -- Aquisição
  SELECT count(*) INTO signups FROM public.tenants WHERE created_at >= t0 AND created_at < t1;
  SELECT count(DISTINCT visitor_id) INTO visitors FROM public.site_sessions WHERE tenant_id IS NULL AND started_at >= t0 AND started_at < t1;
  -- Conversão do teste: empresas cadastradas no período (com 7+ dias) que já pagaram alguma vez
  SELECT count(*), count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.hq_subscription_events e WHERE e.tenant_id = t.id AND e.mrr_after > 0))
    INTO cohort_n, cohort_paid
  FROM public.tenants t WHERE t.created_at >= t0 AND t.created_at < t1 AND t.created_at < now() - interval '7 days';

  -- Custos (competência)
  SELECT COALESCE(sum(e.amount), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'direct'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'acquisition'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'opex'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.grp = 'tax'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.variable), 0),
         COALESCE(sum(e.amount) FILTER (WHERE NOT c.variable AND c.grp <> 'tax'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id IN ('infra', 'database', 'domains', 'apis')), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id = 'ai'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id = 'support'), 0),
         COALESCE(sum(e.amount) FILTER (WHERE c.id IN ('paid_traffic', 'mkt_tools', 'content')), 0)
    INTO exp_total, exp_direct, exp_acq, exp_opex, exp_tax, exp_variable, exp_fixed, exp_infra, exp_ai, exp_support, exp_mkt
  FROM public.hq_expenses e JOIN public.hq_expense_categories c ON c.id = e.category_id
  WHERE e.competence_date BETWEEN p_from AND p_to;
  SELECT COALESCE(sum(amount), 0) INTO exp_paid_in_period FROM public.hq_expenses WHERE paid_at BETWEEN p_from AND p_to;
  SELECT COALESCE(sum(cost_usd), 0) INTO ai_agents_usd FROM public.hq_ai_usage WHERE created_at >= t0 AND created_at < t1;
  SELECT COALESCE((value ->> 'rate')::numeric, 5.5) INTO usd_brl FROM public.hq_settings WHERE key = 'usd_brl';

  -- Derivados
  gross_rev := sub_received + other_received;
  net_rev := gross_rev - refunds - exp_tax;
  arpu := CASE WHEN paying_now > 0 THEN round(mrr_now / paying_now, 2) END;
  IF arpu IS NULL THEN missing := missing || '{"arpu": "Ainda não há clientes pagantes."}'; END IF;

  churn_rate := CASE WHEN paying_start > 0 THEN round(churned::numeric / paying_start * 100, 2) END;
  IF churn_rate IS NULL THEN missing := missing || '{"churn_rate": "Não havia clientes pagantes no início do período."}'; END IF;
  rev_churn := CASE WHEN mrr_start > 0 THEN round((lost_mrr + contraction_mrr) / mrr_start * 100, 2) END;
  IF rev_churn IS NULL THEN missing := missing || '{"revenue_churn": "Não havia MRR no início do período."}'; END IF;

  gross_margin := CASE WHEN net_rev > 0 THEN round((net_rev - exp_direct) / net_rev * 100, 2) END;
  contrib_margin := CASE WHEN net_rev > 0 THEN round((net_rev - (exp_variable - exp_tax)) / net_rev * 100, 2) END;
  IF net_rev <= 0 THEN missing := missing || '{"gross_margin": "Sem receita líquida no período.", "contribution_margin": "Sem receita líquida no período."}'; END IF;
  op_result := gross_rev - refunds - exp_total;

  cac := CASE WHEN new_paying > 0 THEN round(exp_acq / new_paying, 2) END;
  IF cac IS NULL THEN missing := missing || jsonb_build_object('cac', CASE WHEN exp_acq > 0 THEN 'Houve investimento em aquisição, mas nenhum cliente novo pagante no período.' ELSE 'Sem clientes novos pagantes e sem custos de aquisição lançados no período.' END); END IF;

  -- Tempo de permanência: 1 / churn mensal (churn do período convertido para 30 dias)
  IF churn_rate IS NOT NULL AND churn_rate > 0 THEN
    lifetime := round(1 / ((churn_rate / 100) * 30.0 / days), 1);
  ELSE
    missing := missing || jsonb_build_object('lifetime', CASE WHEN churn_rate = 0 THEN 'Churn zero no período: o tempo de permanência não pode ser estimado por 1/churn (seria infinito).' ELSE 'Sem base de clientes no início do período.' END);
  END IF;
  IF arpu IS NOT NULL AND gross_margin IS NOT NULL AND lifetime IS NOT NULL THEN
    ltv_simple := round(arpu * (gross_margin / 100) * lifetime, 2);
    ltv_churn := round(arpu * (gross_margin / 100) / ((churn_rate / 100) * 30.0 / days), 2);
  ELSE
    missing := missing || '{"ltv": "Precisa de ARPU, margem bruta e churn maior que zero."}';
  END IF;
  IF cac IS NOT NULL AND arpu IS NOT NULL AND gross_margin IS NOT NULL AND arpu * gross_margin > 0 THEN
    payback := round(cac / (arpu * gross_margin / 100), 1);
  ELSE
    missing := missing || '{"payback": "Precisa de CAC, ARPU e margem bruta."}';
  END IF;
  IF contrib_margin IS NOT NULL AND contrib_margin > 0 THEN
    breakeven := round(exp_fixed / (contrib_margin / 100), 2);
  ELSE
    missing := missing || '{"breakeven": "Precisa de margem de contribuição positiva."}';
  END IF;
  trial_conv := CASE WHEN cohort_n > 0 THEN round(cohort_paid::numeric / cohort_n * 100, 1) END;
  IF trial_conv IS NULL THEN missing := missing || '{"trial_conversion": "Nenhuma empresa com 7+ dias cadastrada no período."}'; END IF;
  missing := missing || '{"leads": "Leads qualificados entram com o módulo de prospecção (Etapa 2).", "demos": "Demonstrações entram com o funil comercial (Etapa 2)."}';

  -- Receita por plano (MRR atual)
  SELECT COALESCE(jsonb_agg(x ORDER BY x.sort), '[]') INTO by_plan FROM (
    SELECT pl.name AS plan, pl.display_name AS label, pl.color, pl.sort_order AS sort,
           count(t.id) FILTER (WHERE public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) > 0) AS customers,
           COALESCE(sum(public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at)), 0) AS mrr,
           count(t.id) FILTER (WHERE t.plan_status = 'trial' AND t.trial_ends_at > now()) AS trials
    FROM public.plans pl LEFT JOIN public.tenants t ON t.plan_id = pl.id AND t.is_active
    WHERE pl.is_active GROUP BY pl.id
  ) x;

  -- Investimento em aquisição por canal
  SELECT COALESCE(jsonb_agg(x ORDER BY x.amount DESC), '[]') INTO by_channel FROM (
    SELECT COALESCE(NULLIF(e.channel, ''), 'Sem canal') AS channel, sum(e.amount) AS amount
    FROM public.hq_expenses e JOIN public.hq_expense_categories c ON c.id = e.category_id
    WHERE c.grp = 'acquisition' AND e.competence_date BETWEEN p_from AND p_to GROUP BY 1
  ) x;

  SELECT COALESCE(jsonb_agg(x ORDER BY x.amount DESC), '[]') INTO exp_by_cat FROM (
    SELECT c.id, c.name, c.grp, sum(e.amount) AS amount
    FROM public.hq_expenses e JOIN public.hq_expense_categories c ON c.id = e.category_id
    WHERE e.competence_date BETWEEN p_from AND p_to GROUP BY c.id
  ) x;

  -- Em risco: inadimplentes, Pix vencendo em 5 dias, testes acabando em 3 dias
  SELECT COALESCE(jsonb_agg(x ORDER BY x.at), '[]') INTO at_risk FROM (
    SELECT t.id, t.name, t.phone, 'past_due' AS reason, COALESCE(t.plan_expires_at, now()) AS at FROM public.tenants t
     WHERE t.is_active AND t.plan_status = 'past_due'
    UNION ALL
    SELECT t.id, t.name, t.phone, 'pix_due', t.plan_expires_at FROM public.tenants t
     WHERE t.is_active AND t.plan_status = 'active' AND t.billing_method = 'pix' AND t.plan_expires_at BETWEEN now() AND now() + interval '5 days'
    UNION ALL
    SELECT t.id, t.name, t.phone, 'trial_ending', t.trial_ends_at FROM public.tenants t
     WHERE t.is_active AND t.plan_status = 'trial' AND t.trial_ends_at BETWEEN now() AND now() + interval '3 days'
  ) x;

  -- Série mensal (últimos 12 meses): MRR no fim do mês, recebido, despesas, novos e cancelados
  SELECT COALESCE(jsonb_agg(s ORDER BY s.month), '[]') INTO series FROM (
    SELECT to_char(m, 'YYYY-MM') AS month,
           (SELECT mm.mrr FROM public.hq_mrr_at(LEAST(((m + interval '1 month')::timestamp AT TIME ZONE tz), now())) mm) AS mrr,
           (SELECT COALESCE(sum((b.summary ->> 'amount')::numeric) / 100, 0) FROM public.billing_events b
             WHERE b.type = 'invoice.paid' AND b.livemode AND b.created_at >= (m::timestamp AT TIME ZONE tz) AND b.created_at < ((m + interval '1 month')::timestamp AT TIME ZONE tz))
           + (SELECT COALESCE(sum(r.amount), 0) FROM public.hq_revenue_entries r WHERE r.received_at >= m::date AND r.received_at < (m + interval '1 month')::date) AS received,
           (SELECT COALESCE(sum(e.amount), 0) FROM public.hq_expenses e WHERE e.competence_date >= m::date AND e.competence_date < (m + interval '1 month')::date) AS expenses,
           (SELECT count(*) FROM public.hq_subscription_events e WHERE e.kind = 'activation' AND e.at >= (m::timestamp AT TIME ZONE tz) AND e.at < ((m + interval '1 month')::timestamp AT TIME ZONE tz)) AS new_paying,
           (SELECT count(*) FROM public.hq_subscription_events e WHERE e.kind = 'churn' AND e.at >= (m::timestamp AT TIME ZONE tz) AND e.at < ((m + interval '1 month')::timestamp AT TIME ZONE tz)) AS churned,
           (SELECT count(*) FROM public.tenants t WHERE t.created_at >= (m::timestamp AT TIME ZONE tz) AND t.created_at < ((m + interval '1 month')::timestamp AT TIME ZONE tz)) AS signups
    FROM generate_series(date_trunc('month', (now() AT TIME ZONE tz)) - interval '11 months', date_trunc('month', (now() AT TIME ZONE tz)), interval '1 month') AS m
  ) s;

  -- Caixa
  SELECT value INTO cash_open FROM public.hq_settings WHERE key = 'cash_opening';
  IF cash_open IS NOT NULL AND (cash_open ->> 'amount') IS NOT NULL AND (cash_open ->> 'date') IS NOT NULL THEN
    cash_now := (cash_open ->> 'amount')::numeric
      + (SELECT COALESCE(sum((b.summary ->> 'amount')::numeric) / 100, 0) FROM public.billing_events b WHERE b.type = 'invoice.paid' AND b.livemode AND (b.created_at AT TIME ZONE tz)::date >= (cash_open ->> 'date')::date)
      + (SELECT COALESCE(sum(r.amount), 0) FROM public.hq_revenue_entries r WHERE r.received_at >= (cash_open ->> 'date')::date)
      - (SELECT COALESCE(sum(f.amount) / 100, 0) FROM public.billing_refunds f WHERE (f.created_at AT TIME ZONE tz)::date >= (cash_open ->> 'date')::date)
      - (SELECT COALESCE(sum(e.amount), 0) FROM public.hq_expenses e WHERE e.paid_at >= (cash_open ->> 'date')::date);
  ELSE
    missing := missing || '{"cash": "Informe o saldo inicial do caixa em Financeiro → Fluxo de caixa."}';
  END IF;
  SELECT COALESCE(sum(amount), 0) INTO payables FROM public.hq_expenses WHERE paid_at IS NULL;
  receivables := pending_entries;

  SELECT jsonb_object_agg(key, value) INTO settings FROM public.hq_settings WHERE key IN ('cac_limit', 'cash_opening', 'ai_daily_budget_usd', 'usd_brl');

  RETURN jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to, 'days', days, 'prev_from', prev_from, 'prev_to', prev_to),
    'generated_at', now(),
    'revenue', jsonb_build_object(
      'mrr', mrr_now, 'arr', mrr_now * 12, 'mrr_start', mrr_start, 'arpu', arpu,
      'received', gross_rev, 'received_subscriptions', sub_received, 'received_other', other_received,
      'refunds', refunds, 'net', net_rev, 'contracted', contracted, 'invoiced', invoiced,
      'forecast_month', mrr_now + pending_entries,
      'new_mrr', new_mrr, 'expansion_mrr', expansion_mrr, 'contraction_mrr', contraction_mrr, 'lost_mrr', lost_mrr,
      'net_new_mrr', new_mrr + expansion_mrr - contraction_mrr - lost_mrr,
      'by_plan', by_plan),
    'customers', jsonb_build_object(
      'paying', paying_now, 'paying_start', paying_start, 'trials', trials_now, 'past_due', past_due_now, 'inactive', expired_now,
      'new_paying', new_paying, 'churned', churned, 'reactivated', reactivated, 'net_growth', new_paying + reactivated - churned),
    'acquisition', jsonb_build_object(
      'visitors', visitors, 'signups', signups, 'trials_started', signups, 'new_paying', new_paying,
      'trial_conversion', trial_conv, 'trial_cohort', cohort_n,
      'visitor_to_signup', CASE WHEN visitors > 0 THEN round(signups::numeric / visitors * 100, 1) END,
      'leads', NULL, 'qualified_leads', NULL, 'demos', NULL,
      'marketing_spend', exp_acq, 'cac', cac, 'by_channel', by_channel),
    'retention', jsonb_build_object(
      'churn_rate', churn_rate, 'revenue_churn', rev_churn, 'lifetime_months', lifetime,
      'ltv', ltv_simple, 'ltv_churn', ltv_churn, 'at_risk', at_risk),
    'operation', jsonb_build_object(
      'expenses', exp_total, 'expenses_paid', exp_paid_in_period, 'direct', exp_direct, 'acquisition', exp_acq, 'opex', exp_opex, 'tax', exp_tax,
      'variable', exp_variable, 'fixed', exp_fixed,
      'infra', exp_infra, 'ai', exp_ai, 'support', exp_support, 'marketing', exp_mkt,
      'ai_agents_usd', ai_agents_usd, 'ai_agents_brl', round(ai_agents_usd * usd_brl, 2),
      'operating_result', op_result, 'gross_margin', gross_margin, 'contribution_margin', contrib_margin,
      'breakeven_revenue', breakeven, 'payback_months', payback, 'by_category', exp_by_cat),
    'cash', jsonb_build_object('balance', cash_now, 'payables', payables, 'receivables', receivables),
    'series', series,
    'settings', settings,
    'missing', missing
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.hq_metrics(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hq_metrics(date, date) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.hq_reconcile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_generate_recurring(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hq_generate_recurring(date) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.hq_mrr_at(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_tenant_mrr(text, uuid, text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

-- Conciliação diária (vencimentos por tempo) + despesas recorrentes do mês. 04:20 no horário de Brasília.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'festcore-central-diaria';
    PERFORM cron.schedule('festcore-central-diaria', '20 7 * * *', 'SELECT public.hq_reconcile(); SELECT public.hq_generate_recurring();');
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.hq_audit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_track_tenant() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_touch() FROM PUBLIC, anon, authenticated;
-- ===== 20260519100000_festcore_planos_cobranca.sql =====
-- FestCore — Etapa S: plano Grátis, limites por plano e funções de cada plano.
-- Decisões do Eduardo (16/11): Grátis = agenda, clientes, contratos (até 3/mês, com assinatura digital), visitas,
-- financeiro simples, 1 usuário, sem site de reservas. Limites de contratos novos por mês: Essencial 30,
-- Impulso 100, Elite sem limite. Cartão no sinal (Mercado Pago) só no Elite. Teste grátis continua 7 dias.
-- Sem pagar (teste acabou, Pix venceu, cartão cancelado): a empresa cai no Grátis, sem perder dados.

ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS max_contracts_month integer;   -- NULL = sem limite
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true; -- aparece na tela de planos

UPDATE public.plans SET max_contracts_month = 30 WHERE name = 'essencial';
UPDATE public.plans SET max_contracts_month = 100 WHERE name = 'impulso';
UPDATE public.plans SET max_contracts_month = NULL WHERE name = 'elite';
-- Cartão no sinal só no Elite
UPDATE public.plans SET feature_ids = array_remove(feature_ids, 'integration_mercadopago') WHERE name = 'impulso';

INSERT INTO public.plans (name, display_name, price_monthly, price_yearly, feature_ids, max_users_count, max_contracts_month, color, description, sort_order, is_active, is_public)
SELECT 'gratis', 'Grátis', 0, 0,
       ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_agenda','custom_contract','notifications_pwa'],
       1, 3, '#667085', 'Para organizar o básico: agenda, clientes e até 3 contratos por mês. Sem site de reservas.', 0, true, false
WHERE NOT EXISTS (SELECT 1 FROM public.plans WHERE name = 'gratis');

-- Plano que vale agora para a empresa: teste em dia = tudo (Elite); pago em dia = o plano; senão = Grátis.
-- O pago tem 3 dias de tolerância depois do vencimento (igual ao site de reservas).
CREATE OR REPLACE FUNCTION public.effective_plan_id(p_tenant uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT CASE
    WHEN t.plan_status = 'trial' AND t.trial_ends_at > now() THEN (SELECT id FROM public.plans WHERE name = 'elite')
    WHEN t.plan_status IN ('active','past_due') AND t.plan_id IS NOT NULL
         AND (t.plan_expires_at IS NULL OR t.plan_expires_at > now() - interval '3 days') THEN t.plan_id
    ELSE (SELECT id FROM public.plans WHERE name = 'gratis') END
  FROM public.tenants t WHERE t.id = p_tenant
$$;

CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT CASE
    WHEN t.id IS NULL OR coalesce(t.access_blocked, false) THEN false
    WHEN t.plan_status = 'trial' AND t.trial_ends_at > now() THEN true
    ELSE coalesce((SELECT p_feature_id = ANY (p.feature_ids) FROM public.plans p WHERE p.id = public.effective_plan_id(t.id)), false) END
  FROM public.tenants t WHERE t.id = p_tenant_id
$$;

-- Contratos novos no mês (horário de Brasília); importados de fora não contam
CREATE OR REPLACE FUNCTION public.tenant_contracts_this_month(p_tenant uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT count(*)::int FROM public.contracts c
   WHERE c.tenant_id = p_tenant
     AND coalesce(c.source, '') <> 'Importado'
     AND (c.created_at AT TIME ZONE 'America/Sao_Paulo') >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')
$$;

-- Usuários: segue o plano que vale agora
CREATE OR REPLACE FUNCTION public.tenant_user_limit(p_tenant uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce((SELECT max_users_count FROM public.plans WHERE id = public.effective_plan_id(p_tenant)), 1)
$$;

-- Uso do plano (tela de planos, contratos e aviso de limite)
CREATE OR REPLACE FUNCTION public.plan_usage(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE p public.plans;
BEGIN
  IF NOT (p_tenant IN (SELECT public.current_tenant_ids()) OR public.is_platform_admin()) THEN RAISE EXCEPTION 'Sem acesso'; END IF;
  SELECT * INTO p FROM public.plans WHERE id = public.effective_plan_id(p_tenant);
  RETURN jsonb_build_object(
    'plan', p.name, 'plan_name', p.display_name,
    'contracts_month', public.tenant_contracts_this_month(p_tenant),
    'contracts_limit', p.max_contracts_month,
    'users', (SELECT count(*) FROM public.tenant_members WHERE tenant_id = p_tenant AND is_active),
    'users_limit', p.max_users_count,
    'site_enabled', coalesce('online_booking' = ANY (p.feature_ids), false)
  );
END $$;
REVOKE ALL ON FUNCTION public.plan_usage(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.plan_usage(uuid) TO authenticated;

-- Trava o limite de contratos novos por mês (vale para o painel e para o site)
CREATE OR REPLACE FUNCTION public.enforce_contract_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_limit integer; v_name text; v_used integer;
BEGIN
  IF NEW.tenant_id IS NULL OR coalesce(NEW.source, '') = 'Importado' THEN RETURN NEW; END IF;
  SELECT max_contracts_month, display_name INTO v_limit, v_name FROM public.plans WHERE id = public.effective_plan_id(NEW.tenant_id);
  IF v_limit IS NULL THEN RETURN NEW; END IF;
  v_used := public.tenant_contracts_this_month(NEW.tenant_id);
  IF v_used >= v_limit THEN
    RAISE EXCEPTION 'Limite do plano: o plano % permite % contratos novos por mês e este mês já foram %. Suba de plano para continuar.', v_name, v_limit, v_used
      USING ERRCODE = 'P0001', HINT = 'plan_limit_contracts';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_contract_limit ON public.contracts;
CREATE TRIGGER trg_contract_limit BEFORE INSERT ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.enforce_contract_limit();

-- Site público: diz se o site de reservas está ligado (só planos pagos em dia ou teste)
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
 RETURNS TABLE(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text, complement text, neighborhood text, city text, state text, cep text, settings jsonb)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
  select t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'site_design',   t.settings->'site_design',
           'reservation_hours', t.settings->'reservation_hours',
           'booking_ready', coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'site_enabled',  coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'hide_branding', coalesce(public.tenant_has_feature(t.id, 'whitelabel'), false) and t.plan_status in ('active','past_due')
         )) as settings
  from public.tenants t
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;

-- Funções internas: só o servidor chama
REVOKE EXECUTE ON FUNCTION public.effective_plan_id(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tenant_contracts_this_month(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_contract_limit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.effective_plan_id(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.tenant_contracts_this_month(uuid) TO service_role;

-- Reserva pelo site: só com o site incluído no plano; e respeita o limite de contratos do mês
DO $mig$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.reserve_event(text, jsonb)'::regprocedure) INTO d;
  d := replace(d, $a$IF COALESCE(v_t.access_blocked, false)
     OR NOT ((v_t.plan_status = 'trial' AND v_t.trial_ends_at > now())
          OR (v_t.plan_status IN ('active', 'past_due') AND (v_t.plan_expires_at IS NULL OR v_t.plan_expires_at > now() - interval '3 days'))) THEN$a$,
    $b$IF NOT COALESCE(public.tenant_has_feature(v_t.id, 'online_booking'), false) THEN$b$);
  d := replace(d, $a$  SELECT user_id INTO v_owner FROM public.tenant_members$a$,
    $b$  IF (SELECT max_contracts_month FROM public.plans WHERE id = public.effective_plan_id(v_t.id)) <= public.tenant_contracts_this_month(v_t.id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'unavailable', 'error', 'A reserva pelo site está pausada no momento. Fale com o espaço pelo WhatsApp.');
  END IF;

  SELECT user_id INTO v_owner FROM public.tenant_members$b$);
  IF position('tenant_has_feature(v_t.id' in d) = 0 OR position('tenant_contracts_this_month(v_t.id)' in d) = 0 THEN
    RAISE EXCEPTION 'reserve_event: trecho não encontrado';
  END IF;
  EXECUTE d;
END $mig$;


-- ════════ 20260519900000_festcore_central_comercial.sql (Central do CEO — comercial) ════════
-- FestCore — Central do CEO, Etapa 2: prospecção, funil comercial e pesquisas de mercado.
-- Só cria objetos novos (tabelas hq_*, só admin). hq_metrics passa a incluir leads, demonstrações e o funil.

CREATE TABLE IF NOT EXISTS public.hq_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text, neighborhood text, state text NOT NULL DEFAULT 'MG',
  space_type text,                 -- chacara | sitio | salao | gourmet | infantil | casamento | piscina | recepcao | outro
  instagram text, website text, phone text, email text,
  digital_presence text CHECK (digital_presence IN ('forte', 'media', 'limitada', 'nenhuma', 'nao_verificado')),
  online_booking boolean,          -- null = não verificado
  system_found text,               -- nome do sistema, se identificado publicamente
  manual_signals text,             -- sinais de processo manual (ex.: "datas pelo direct", "orçamento por PDF")
  classification text NOT NULL DEFAULT 'nao_verificado' CHECK (classification IN
    ('sistema_identificado', 'sistema_nao_identificado', 'operacao_manual', 'site_sem_reserva', 'presenca_limitada', 'nao_verificado')),
  score int CHECK (score BETWEEN 0 AND 100),
  stage text NOT NULL DEFAULT 'identified' CHECK (stage IN
    ('identified', 'researched', 'qualified', 'contacted', 'waiting', 'demo_scheduled', 'demo_done', 'trial', 'proposal', 'won', 'lost', 'followup')),
  source text,                     -- de onde veio a informação (URL ou descrição)
  researched_at date,
  next_action_at date,
  lost_reason text,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,   -- quando vira cliente
  notes text,
  created_by text NOT NULL DEFAULT 'ceo',   -- ceo | agent:<key>
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_prospects_stage_idx ON public.hq_prospects (stage);
CREATE UNIQUE INDEX IF NOT EXISTS hq_prospects_name_city_uq ON public.hq_prospects (lower(name), lower(coalesce(city, '')));

CREATE TABLE IF NOT EXISTS public.hq_prospect_events (
  id bigserial PRIMARY KEY,
  prospect_id uuid NOT NULL REFERENCES public.hq_prospects(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,              -- stage | note | message_draft | contact
  from_stage text, to_stage text,
  content text,
  actor text NOT NULL DEFAULT 'ceo'
);
CREATE INDEX IF NOT EXISTS hq_prospect_events_idx ON public.hq_prospect_events (prospect_id, at DESC);
CREATE INDEX IF NOT EXISTS hq_prospect_events_at_idx ON public.hq_prospect_events (at);

-- Pesquisas de mercado: todo achado externo com fonte e data.
CREATE TABLE IF NOT EXISTS public.hq_research (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,             -- concorrente | preco | funcionalidade | tendencia | regiao | estabelecimento | outro
  title text NOT NULL,
  summary text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]',   -- [{url, title}]
  researched_at timestamptz NOT NULL DEFAULT now(),
  agent_key text,
  query text,
  is_active boolean NOT NULL DEFAULT true
);

-- Histórico de etapa automático (o evento de INSERT roda depois, já com o id)
CREATE OR REPLACE FUNCTION public.hq_prospect_track_ins()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.hq_prospect_events (prospect_id, kind, to_stage, actor) VALUES (NEW.id, 'stage', NEW.stage, NEW.created_by);
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.hq_prospect_track()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.stage IS DISTINCT FROM OLD.stage THEN
    INSERT INTO public.hq_prospect_events (prospect_id, kind, from_stage, to_stage, actor)
    VALUES (NEW.id, 'stage', OLD.stage, NEW.stage, COALESCE(NULLIF(current_setting('hq.actor', true), ''), 'ceo'));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS hq_prospect_track_trg ON public.hq_prospects;
CREATE TRIGGER hq_prospect_track_trg BEFORE UPDATE ON public.hq_prospects FOR EACH ROW EXECUTE FUNCTION public.hq_prospect_track();
DROP TRIGGER IF EXISTS hq_prospect_track_ins_trg ON public.hq_prospects;
CREATE TRIGGER hq_prospect_track_ins_trg AFTER INSERT ON public.hq_prospects FOR EACH ROW EXECUTE FUNCTION public.hq_prospect_track_ins();
REVOKE EXECUTE ON FUNCTION public.hq_prospect_track() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hq_prospect_track_ins() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS hq_prospects_audit ON public.hq_prospects;
CREATE TRIGGER hq_prospects_audit AFTER INSERT OR UPDATE OR DELETE ON public.hq_prospects FOR EACH ROW EXECUTE FUNCTION public.hq_audit();
DROP TRIGGER IF EXISTS hq_research_audit ON public.hq_research;
CREATE TRIGGER hq_research_audit AFTER INSERT OR UPDATE OR DELETE ON public.hq_research FOR EACH ROW EXECUTE FUNCTION public.hq_audit();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_prospects', 'hq_prospect_events', 'hq_research'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS hq_admin_all ON public.%I', t);
    EXECUTE format('CREATE POLICY hq_admin_all ON public.%I FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin())', t);
  END LOOP;
END $$;

-- Agentes: Diretor comercial e Analista de mercado completos nesta etapa.
UPDATE public.hq_agents SET stage = 2,
  tools = ARRAY['metrics','goals','plan_goal','prospects','prospect_save','prospect_stage','draft_message','web_research','tasks','memory','request_action'],
  can_do = ARRAY['pesquisar e cadastrar espaços','classificar e pontuar','priorizar','escrever abordagens','mover no funil']
  WHERE key = 'sales';
UPDATE public.hq_agents SET stage = 2,
  tools = ARRAY['web_research','research_list','prospects','prospect_save','tasks','memory'],
  can_do = ARRAY['pesquisar na internet com fonte e data','acompanhar concorrentes','sugerir regiões']
  WHERE key = 'market';
UPDATE public.hq_agents SET tools = array_append(tools, 'prospects') WHERE key IN ('ceo', 'cmo', 'cfo') AND NOT ('prospects' = ANY(tools));

-- Indicadores: hq_metrics passa a completar leads, demonstrações e o funil (mesma fonte única).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'hq_metrics_base') THEN
    ALTER FUNCTION public.hq_metrics(date, date) RENAME TO hq_metrics_base;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_metrics_base(date, date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.hq_metrics(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  tz constant text := 'America/Sao_Paulo';
  t0 timestamptz := (p_from::timestamp AT TIME ZONE tz);
  t1 timestamptz := ((p_to + 1)::timestamp AT TIME ZONE tz);
  m jsonb; leads int; qualified int; contacted int; demos int; demos_sched int; won int; funnel jsonb; by_city jsonb; by_type jsonb; total int;
BEGIN
  m := public.hq_metrics_base(p_from, p_to);   -- confere permissão lá dentro
  SELECT count(*) INTO total FROM public.hq_prospects;
  SELECT count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'identified'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'qualified'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'contacted'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'demo_scheduled'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'demo_done'),
         count(DISTINCT prospect_id) FILTER (WHERE to_stage = 'won')
    INTO leads, qualified, contacted, demos_sched, demos, won
  FROM public.hq_prospect_events WHERE kind = 'stage' AND at >= t0 AND at < t1;
  SELECT COALESCE(jsonb_object_agg(stage, n), '{}') INTO funnel FROM (SELECT stage, count(*) n FROM public.hq_prospects GROUP BY stage) x;
  SELECT COALESCE(jsonb_object_agg(k, n), '{}') INTO by_city FROM (SELECT COALESCE(city, 'Sem cidade') k, count(*) n FROM public.hq_prospects GROUP BY 1) x;
  SELECT COALESCE(jsonb_object_agg(k, n), '{}') INTO by_type FROM (SELECT COALESCE(space_type, 'outro') k, count(*) n FROM public.hq_prospects GROUP BY 1) x;

  m := jsonb_set(m, '{acquisition,leads}', to_jsonb(leads));
  m := jsonb_set(m, '{acquisition,qualified_leads}', to_jsonb(qualified));
  m := jsonb_set(m, '{acquisition,demos}', to_jsonb(demos));
  m := m || jsonb_build_object('sales', jsonb_build_object(
    'total', total, 'new_in_period', leads, 'qualified', qualified, 'contacted', contacted,
    'demos_scheduled', demos_sched, 'demos_done', demos, 'won', won,
    'high_potential', (SELECT count(*) FROM public.hq_prospects WHERE score >= 70 AND stage NOT IN ('won', 'lost')),
    'to_research', (SELECT count(*) FROM public.hq_prospects WHERE stage = 'identified'),
    'followups_due', (SELECT count(*) FROM public.hq_prospects WHERE next_action_at <= current_date AND stage NOT IN ('won', 'lost')),
    'contact_to_demo', CASE WHEN contacted > 0 THEN round(demos_sched::numeric / contacted * 100, 1) END,
    'demo_to_won', CASE WHEN demos > 0 THEN round(won::numeric / demos * 100, 1) END,
    'funnel', funnel, 'by_city', by_city, 'by_type', by_type));
  m := jsonb_set(m, '{missing}', (m -> 'missing') - 'leads' - 'demos');
  RETURN m;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_metrics(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hq_metrics(date, date) TO authenticated, service_role;

ALTER TABLE public.hq_goals DROP CONSTRAINT IF EXISTS hq_goals_metric_check;
ALTER TABLE public.hq_goals ADD CONSTRAINT hq_goals_metric_check CHECK (metric IN (
  'new_paying', 'active_customers', 'mrr', 'revenue_received', 'signups', 'landing_visitors',
  'leads', 'demos', 'trial_conversion', 'churn_rate', 'operating_result', 'cac', 'custom', 'qualified_leads', 'contacts'));
-- Mercado Pago: guarda o code_verifier do PKCE durante o "Conectar Mercado Pago"
ALTER TABLE public.mp_oauth_states ADD COLUMN IF NOT EXISTS code_verifier text;
-- Assinatura do contrato: o site público passa a receber o modelo de contrato, as regras,
-- os destaques e as informações importantes do espaço (antes a página só via as regras padrão).
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
 RETURNS TABLE(id uuid, name text, slug text, logo_url text, phone text, email text, street text, number text, complement text, neighborhood text, city text, state text, cep text, settings jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select t.id, t.name, t.slug, t.logo_url, t.phone, t.email,
         t.street, t.number, t.complement, t.neighborhood, t.city, t.state, t.cep,
         jsonb_strip_nulls(jsonb_build_object(
           'whatsapp',      t.settings->'whatsapp',
           'instagram',     t.settings->'instagram',
           'facebook',      t.settings->'facebook',
           'tiktok',        t.settings->'tiktok',
           'youtube',       t.settings->'youtube',
           'website',       t.settings->'website',
           'slogan',        t.settings->'slogan',
           'description',   t.settings->'description',
           'primary_color', t.settings->'primary_color',
           'booking',       t.settings->'booking',
           'public_site',   t.settings->'public_site',
           'space_rules',   t.settings->'space_rules',
           'site_design',   t.settings->'site_design',
           'reservation_hours', t.settings->'reservation_hours',
           'contract_template',   t.settings->'contract_template',
           'contract_footer',     t.settings->'contract_footer',
           'contract_rules',      t.settings->'contract_rules',
           'contract_highlights', t.settings->'contract_highlights',
           'contract_notes',      t.settings->'contract_notes',
           'contract_event_times', t.settings->'contract_event_times',
           'booking_ready', coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'site_enabled',  coalesce(public.tenant_has_feature(t.id, 'online_booking'), false),
           'hide_branding', coalesce(public.tenant_has_feature(t.id, 'whitelabel'), false) and t.plan_status in ('active','past_due')
         )) as settings
  from public.tenants t
  where t.slug = p_slug and t.is_active = true
  limit 1;
$function$;


-- ════════ 20260521000000_festcore_meta_ads.sql (Etapa 3B — Meta Ads) ════════
-- FestCore — Etapa 3B: contas de anúncios e sincronização do Meta Ads (somente leitura).
-- Tokens só no servidor (tabela sem nenhuma política: o navegador não lê). Dados de anúncios: só admin.
-- Gasto informado pela Meta vai para hq_expenses sem duplicar (external_ref único).

-- Conexões (tokens): só o servidor lê.
CREATE TABLE IF NOT EXISTS public.hq_ad_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL DEFAULT 'meta',
  auth_kind text NOT NULL CHECK (auth_kind IN ('oauth', 'system_token')),
  access_token text NOT NULL,
  expires_at timestamptz,               -- null = não expira (usuário do sistema)
  scopes text[],
  fb_user_id text, fb_user_name text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_ad_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hq_ad_tokens FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.hq_ad_oauth_states (
  state text PRIMARY KEY,
  user_id uuid NOT NULL,
  return_to text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_ad_oauth_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hq_ad_oauth_states FROM anon, authenticated;

-- Contas de anúncios (admin lê; o servidor grava)
CREATE TABLE IF NOT EXISTS public.hq_ad_accounts (
  id text PRIMARY KEY,                  -- act_123
  platform text NOT NULL DEFAULT 'meta',
  token_id uuid REFERENCES public.hq_ad_tokens(id) ON DELETE SET NULL,
  name text, currency text, timezone text, account_status int,
  spend_cap numeric, amount_spent numeric,  -- na moeda da conta (a Meta manda em centavos; convertido)
  business_id text, business_name text,
  is_active boolean NOT NULL DEFAULT false, -- escolhida para sincronizar
  sync_status text NOT NULL DEFAULT 'idle' CHECK (sync_status IN ('idle', 'syncing', 'ok', 'error', 'token_expired', 'permission')),
  last_sync_at timestamptz, last_success_at timestamptz, last_error text,
  first_sync_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hq_ad_campaigns (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES public.hq_ad_accounts(id) ON DELETE CASCADE,
  name text, objective text, status text, effective_status text,
  daily_budget numeric, lifetime_budget numeric, buying_type text,
  created_time timestamptz, updated_time timestamptz, synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.hq_ad_sets (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES public.hq_ad_accounts(id) ON DELETE CASCADE,
  campaign_id text, name text, status text, effective_status text,
  optimization_goal text, billing_event text, bid_strategy text,
  daily_budget numeric, lifetime_budget numeric,
  targeting jsonb, audience_summary text, placements text,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.hq_ads (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES public.hq_ad_accounts(id) ON DELETE CASCADE,
  campaign_id text, adset_id text, name text, status text, effective_status text,
  creative_id text, format text, title text, body text, cta text, link_url text, thumbnail_url text,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hq_ad_sets_campaign_idx ON public.hq_ad_sets (campaign_id);
CREATE INDEX IF NOT EXISTS hq_ads_adset_idx ON public.hq_ads (adset_id);

-- Métricas diárias por nível (campanha, conjunto, anúncio), como a Meta informa.
CREATE TABLE IF NOT EXISTS public.hq_ad_insights_daily (
  level text NOT NULL CHECK (level IN ('campaign', 'adset', 'ad')),
  object_id text NOT NULL,
  date date NOT NULL,
  account_id text NOT NULL,
  campaign_id text, adset_id text,
  spend numeric NOT NULL DEFAULT 0,
  impressions bigint NOT NULL DEFAULT 0,
  reach bigint, frequency numeric,
  clicks bigint NOT NULL DEFAULT 0,
  link_clicks bigint NOT NULL DEFAULT 0,
  landing_page_views bigint NOT NULL DEFAULT 0,
  leads int NOT NULL DEFAULT 0,
  registrations int NOT NULL DEFAULT 0,
  trials int NOT NULL DEFAULT 0,
  purchases int NOT NULL DEFAULT 0,
  actions jsonb NOT NULL DEFAULT '[]',
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (level, object_id, date)
);
CREATE INDEX IF NOT EXISTS hq_ad_insights_date_idx ON public.hq_ad_insights_daily (date);
CREATE INDEX IF NOT EXISTS hq_ad_insights_campaign_idx ON public.hq_ad_insights_daily (campaign_id, date);

CREATE TABLE IF NOT EXISTS public.hq_ad_sync_runs (
  id bigserial PRIMARY KEY,
  account_id text, trigger text NOT NULL DEFAULT 'manual',
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
  status text NOT NULL DEFAULT 'running', since date, until date,
  counts jsonb NOT NULL DEFAULT '{}', error text, api_usage jsonb
);
CREATE INDEX IF NOT EXISTS hq_ad_sync_runs_idx ON public.hq_ad_sync_runs (started_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hq_ad_accounts', 'hq_ad_campaigns', 'hq_ad_sets', 'hq_ads', 'hq_ad_insights_daily', 'hq_ad_sync_runs'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS hq_admin_read ON public.%I', t);
    EXECUTE format('CREATE POLICY hq_admin_read ON public.%I FOR SELECT TO authenticated USING (public.is_platform_admin())', t);
  END LOOP;
END $$;

-- ── Financeiro: categoria "Marketing — Tráfego Pago" por plataforma + origem do lançamento ──
INSERT INTO public.hq_expense_categories (id, name, grp, variable, sort_order) VALUES
  ('meta_ads', 'Marketing — Tráfego Pago (Meta Ads)', 'acquisition', true, 78),
  ('google_ads', 'Marketing — Tráfego Pago (Google Ads)', 'acquisition', true, 79)
ON CONFLICT (id) DO NOTHING;
UPDATE public.hq_expense_categories SET name = 'Marketing — Tráfego Pago (outras plataformas)' WHERE id = 'paid_traffic';

ALTER TABLE public.hq_expenses ADD COLUMN IF NOT EXISTS external_ref text;
ALTER TABLE public.hq_expenses ADD COLUMN IF NOT EXISTS spend_basis text CHECK (spend_basis IN ('reported', 'billed'));
ALTER TABLE public.hq_expenses ADD COLUMN IF NOT EXISTS meta jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS hq_expenses_external_ref_uq ON public.hq_expenses (external_ref) WHERE external_ref IS NOT NULL;

-- Gasto diário por campanha (informado pela Meta) → despesa. Só muda quando o valor muda (sem poluir a auditoria).
CREATE OR REPLACE FUNCTION public.hq_ad_spend_to_expenses(p_account text, p_since date, p_until date)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE n int := 0; r record; acc record;
BEGIN
  SELECT * INTO acc FROM public.hq_ad_accounts WHERE id = p_account;
  FOR r IN
    SELECT i.object_id AS campaign_id, i.date, i.spend, c.name AS campaign_name
    FROM public.hq_ad_insights_daily i LEFT JOIN public.hq_ad_campaigns c ON c.id = i.object_id
    WHERE i.level = 'campaign' AND i.account_id = p_account AND i.date BETWEEN p_since AND p_until
  LOOP
    IF r.spend > 0 THEN
      INSERT INTO public.hq_expenses (description, category_id, amount, competence_date, due_date, paid_at, channel, source, external_ref, spend_basis, notes, meta, created_by)
      VALUES ('Meta Ads · ' || COALESCE(r.campaign_name, r.campaign_id), 'meta_ads', round(r.spend, 2), r.date, r.date, r.date, 'Meta Ads', 'meta_sync',
              'meta:' || r.campaign_id || ':' || r.date, 'reported',
              'Valor informado pela Meta (gasto da campanha no dia). A cobrança no cartão pode acontecer em outra data e agrupar dias.',
              jsonb_build_object('platform', 'meta', 'account_id', p_account, 'account_name', acc.name, 'campaign_id', r.campaign_id, 'currency', acc.currency), NULL)
      ON CONFLICT (external_ref) WHERE external_ref IS NOT NULL DO UPDATE
        SET amount = EXCLUDED.amount, description = EXCLUDED.description
        WHERE public.hq_expenses.amount IS DISTINCT FROM EXCLUDED.amount OR public.hq_expenses.description IS DISTINCT FROM EXCLUDED.description;
      IF FOUND THEN n := n + 1; END IF;
    ELSE
      DELETE FROM public.hq_expenses WHERE external_ref = 'meta:' || r.campaign_id || ':' || r.date AND amount > 0 AND source = 'meta_sync';
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_ad_spend_to_expenses(text, date, date) FROM PUBLIC, anon, authenticated;

-- ── Sincronização automática a cada 2 horas (chama a função hq-meta com segredo próprio) ──
INSERT INTO public.platform_settings (key, value)
SELECT 'hq_cron_secret', encode(gen_random_bytes(24), 'hex')
WHERE NOT EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'hq_cron_secret');

CREATE OR REPLACE FUNCTION public.hq_meta_sync_cron()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.hq_ad_accounts WHERE is_active) THEN RETURN; END IF;
  SELECT value INTO v FROM public.platform_settings WHERE key = 'hq_cron_secret';
  PERFORM net.http_post(
    url := 'https://rpaqfkwyzhekumpqmtfd.supabase.co/functions/v1/hq-meta',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hq-cron', v),
    body := jsonb_build_object('action', 'sync', 'trigger', 'cron'),
    timeout_milliseconds := 120000
  );
EXCEPTION WHEN others THEN RAISE WARNING 'hq_meta_sync_cron: %', SQLERRM;
END $$;
REVOKE EXECUTE ON FUNCTION public.hq_meta_sync_cron() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'festcore-meta-sync';
    PERFORM cron.schedule('festcore-meta-sync', '7 */2 * * *', 'SELECT public.hq_meta_sync_cron();');
  END IF;
END $$;


-- ===== 20260521100000_festcore_metricas_cadastro.sql =====
-- Métricas do site: filtro "Hoje" no fuso de Brasília e medição da tela de cadastro
-- (app.festcore.com.br/cadastro), para onde os anúncios podem levar direto.
-- Eventos novos (já aceitos por track_site): 'cadastro' com etapa 'aberto' | 'etapa-2' | 'enviado'.
CREATE OR REPLACE FUNCTION public.landing_metrics(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v jsonb;
  t0 timestamptz := p_from::timestamp AT TIME ZONE 'America/Sao_Paulo';        -- 00:00 de Brasília
  t1 timestamptz := (p_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  WITH s AS (
    SELECT *, (started_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia FROM public.site_sessions
    WHERE tenant_id IS NULL AND started_at >= t0 AND started_at < t1
  ), e AS (
    SELECT * FROM public.site_events
    WHERE tenant_id IS NULL AND created_at >= t0 AND created_at < t1
  ), t AS (
    SELECT *, (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia FROM public.tenants
    WHERE created_at >= t0 AND created_at < t1
  ), cad AS (   -- visitas em que a pessoa abriu a tela de cadastro
    SELECT DISTINCT ON (s.id) s.* FROM s JOIN e ON e.session_id = s.id AND e.name = 'cadastro' AND e.step = 'aberto'
  )
  SELECT jsonb_build_object(
    'kpis', jsonb_build_object(
      'visitantes', (SELECT count(DISTINCT visitor_id) FROM s),
      'visitas', (SELECT count(*) FROM s),
      'cliques_teste', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cta_teste'),
      'abriram_cadastro', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'aberto'),
      'cadastro_etapa2', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'etapa-2'),
      'cadastro_enviado', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'enviado'),
      'cadastro_direto', (SELECT count(DISTINCT visitor_id) FROM cad WHERE NOT coalesce(referrer ~* '(^|\.)festcore\.com\.br$', false)),
      'cadastro_do_site', (SELECT count(DISTINCT visitor_id) FROM cad WHERE coalesce(referrer ~* '(^|\.)festcore\.com\.br$', false)),
      'cadastros', (SELECT count(*) FROM t),
      'pagantes', (SELECT count(*) FROM t WHERE stripe_first_paid_at IS NOT NULL)
    ),
    'dias', COALESCE((SELECT jsonb_agg(jsonb_build_object('dia', d::date,
                'visitantes', (SELECT count(DISTINCT visitor_id) FROM s WHERE s.dia = d::date),
                'abriram_cadastro', (SELECT count(DISTINCT visitor_id) FROM cad WHERE cad.dia = d::date),
                'cadastros', (SELECT count(*) FROM t WHERE t.dia = d::date)) ORDER BY d)
              FROM generate_series(p_from, p_to, interval '1 day') d), '[]'),
    'canais', COALESCE((SELECT jsonb_agg(x ORDER BY (x->>'visitantes')::int DESC) FROM (
              SELECT jsonb_build_object('canal', COALESCE(channel, 'Direto'), 'visitantes', count(DISTINCT visitor_id)) x FROM s GROUP BY COALESCE(channel, 'Direto')) q), '[]'),
    'aparelhos', COALESCE((SELECT jsonb_agg(jsonb_build_object('aparelho', COALESCE(device, 'outro'), 'visitas', n)) FROM (
              SELECT device, count(*) n FROM s GROUP BY 1 ORDER BY 2 DESC) q), '[]'),
    'cta_locais', COALESCE((SELECT jsonb_agg(jsonb_build_object('local', COALESCE(step, 'sem local'), 'cliques', n)) FROM (
              SELECT step, count(*) n FROM e WHERE name = 'cta_teste' GROUP BY 1 ORDER BY 2 DESC LIMIT 8) q), '[]'),
    'campanhas', COALESCE((SELECT jsonb_agg(jsonb_build_object('campanha', campaign, 'fonte', source, 'visitantes', n)) FROM (
              SELECT campaign, source, count(DISTINCT visitor_id) n FROM s WHERE campaign IS NOT NULL AND campaign <> '' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 8) q), '[]'),
    'cadastro_origens', COALESCE((SELECT jsonb_agg(jsonb_build_object('origem', origem, 'pessoas', n)) FROM (
              SELECT COALESCE(NULLIF(campaign, '') || ' · ' || COALESCE(channel, 'Direto'), channel, 'Direto') origem, count(DISTINCT visitor_id) n
              FROM cad GROUP BY 1 ORDER BY 2 DESC LIMIT 8) q), '[]')
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.landing_metrics(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.landing_metrics(date, date) TO authenticated;


-- ===== 20260521200000_festcore_atribuicao.sql =====
-- Etapa 3C — rastreio e atribuição (base).
-- 1) A medição própria passa a guardar utm_content/term, fbclid/gclid e ids de campanha/conjunto/anúncio da Meta.
-- 2) Cada visita (site_sessions) já é um "toque"; o histórico de toques é o conjunto de visitas do mesmo visitante.
-- 3) Ao criar a empresa, liga o visitante anônimo à empresa (hq_acquisition): primeiro toque e último toque não direto.
-- 4) hq_utm_map liga o nome da campanha no link (utm_campaign) à campanha da Meta.
-- Nada aqui guarda nome, e-mail ou telefone do visitante: só o código aleatório do navegador.

-- ── 1. Colunas novas ──
ALTER TABLE public.site_sessions
  ADD COLUMN IF NOT EXISTS content text,
  ADD COLUMN IF NOT EXISTS term text,
  ADD COLUMN IF NOT EXISTS fbclid text,
  ADD COLUMN IF NOT EXISTS gclid text,
  ADD COLUMN IF NOT EXISTS meta_campaign_id text,
  ADD COLUMN IF NOT EXISTS meta_adset_id text,
  ADD COLUMN IF NOT EXISTS meta_ad_id text;
CREATE INDEX IF NOT EXISTS site_sessions_visitor_idx ON public.site_sessions (visitor_id, started_at);

CREATE OR REPLACE FUNCTION public.track_site(p jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
declare
  v_sid    uuid;
  v_vid    uuid;
  v_tenant uuid;
  v_slug   text := nullif(left(p->>'slug', 80), '');
  v_meta   jsonb := coalesce(p->'meta', '{}'::jsonb);
  v_evs    jsonb := coalesce(p->'events', '[]'::jsonb);
  v_count  integer;
  v_owner  uuid;
  e        jsonb;
  v_name   text;
  v_props  jsonb;
begin
  begin
    v_sid := (p->>'sid')::uuid;
    v_vid := (p->>'vid')::uuid;
  exception when others then
    return;
  end;
  if v_sid is null or v_vid is null or jsonb_typeof(v_evs) <> 'array' then return; end if;
  if jsonb_array_length(v_evs) = 0 or jsonb_array_length(v_evs) > 30 or length(p::text) > 12000 then return; end if;

  if v_slug is not null then
    select t.id into v_tenant from public.tenants t where t.slug = v_slug and t.is_active = true;
    if v_tenant is null then return; end if;
  end if;

  insert into public.site_sessions as s (id, tenant_id, visitor_id, channel, source, medium, campaign, referrer, landing, device, in_app,
                                          content, term, fbclid, gclid, meta_campaign_id, meta_adset_id, meta_ad_id)
  values (
    v_sid, v_tenant, v_vid,
    coalesce(nullif(left(v_meta->>'channel', 40), ''), 'Direto'),
    nullif(left(v_meta->>'source', 60), ''),
    nullif(left(v_meta->>'medium', 60), ''),
    nullif(left(v_meta->>'campaign', 80), ''),
    nullif(left(v_meta->>'referrer', 120), ''),
    nullif(left(v_meta->>'landing', 120), ''),
    nullif(left(v_meta->>'device', 20), ''),
    nullif(left(v_meta->>'in_app', 20), ''),
    nullif(left(v_meta->>'content', 80), ''),
    nullif(left(v_meta->>'term', 80), ''),
    nullif(left(v_meta->>'fbclid', 200), ''),
    nullif(left(v_meta->>'gclid', 200), ''),
    CASE WHEN v_meta->>'campaign_id' ~ '^[0-9]{5,25}$' THEN v_meta->>'campaign_id' END,
    CASE WHEN v_meta->>'adset_id'    ~ '^[0-9]{5,25}$' THEN v_meta->>'adset_id' END,
    CASE WHEN v_meta->>'ad_id'       ~ '^[0-9]{5,25}$' THEN v_meta->>'ad_id' END
  )
  on conflict (id) do update set last_seen = now()
  returning s.events, s.tenant_id into v_count, v_owner;

  if v_owner is distinct from v_tenant or v_count > 600 then return; end if;

  for e in select * from jsonb_array_elements(v_evs) loop
    v_name := e->>'n';
    continue when v_name is null or v_name not in (
      'pagina', 'data', 'galeria', 'whatsapp', 'instagram', 'reservar', 'visita_aberta', 'visita_etapa',
      'visita_agendada', 'orcamento_aberto', 'orcamento_aprovado', 'contrato_aberto', 'contrato_assinado',
      'cta_teste', 'cadastro'
    );
    v_props := case when jsonb_typeof(e->'p') = 'object' then e->'p' else '{}'::jsonb end;
    if length(v_props::text) > 600 then v_props := '{}'::jsonb; end if;
    insert into public.site_events (session_id, tenant_id, visitor_id, name, step, props)
    values (v_sid, v_tenant, v_vid, v_name, nullif(left(e->>'s', 40), ''), nullif(v_props, '{}'::jsonb));
  end loop;

  update public.site_sessions set events = events + jsonb_array_length(v_evs), last_seen = now() where id = v_sid;
end;
$$;
REVOKE ALL ON FUNCTION public.track_site(jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.track_site(jsonb) TO anon, authenticated;

-- ── 2. Mapa: campanha do link (utm_campaign) → campanha da Meta ──
CREATE TABLE IF NOT EXISTS public.hq_utm_map (
  utm_campaign     text PRIMARY KEY,
  meta_campaign_id text,
  note             text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_utm_map ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_utm_map_admin ON public.hq_utm_map;
CREATE POLICY hq_utm_map_admin ON public.hq_utm_map FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

DROP TRIGGER IF EXISTS hq_utm_map_audit ON public.hq_utm_map;
CREATE TRIGGER hq_utm_map_audit AFTER INSERT OR UPDATE OR DELETE ON public.hq_utm_map FOR EACH ROW EXECUTE FUNCTION public.hq_audit();

-- Campanha atual de testes: o link usa utm_campaign=teste7d_nov26.
INSERT INTO public.hq_utm_map (utm_campaign, meta_campaign_id, note)
SELECT 'teste7d_nov26', c.id, 'Ligação inicial (19/11/2026): campanha "Teste grátis 7 dias"'
FROM public.hq_ad_campaigns c WHERE c.name ILIKE '%teste grátis 7 dias%' ORDER BY c.created_time DESC NULLS LAST LIMIT 1
ON CONFLICT (utm_campaign) DO NOTHING;

-- Chave de agrupamento: campanha da Meta (pelo id do anúncio ou pelo mapa) ou o próprio nome do link.
CREATE OR REPLACE FUNCTION public.hq_attr_key(p_campaign text, p_ad text DEFAULT NULL, p_campaign_id text DEFAULT NULL)
RETURNS text LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce(
    p_campaign_id,
    (SELECT h.campaign_id FROM public.hq_ads h WHERE h.id = p_ad),
    (SELECT m.meta_campaign_id FROM public.hq_utm_map m WHERE m.utm_campaign = p_campaign AND m.meta_campaign_id IS NOT NULL),
    CASE WHEN nullif(p_campaign, '') IS NOT NULL THEN 'utm:' || p_campaign END
  );
$$;

-- ── 3. Aquisição por empresa ──
CREATE TABLE IF NOT EXISTS public.hq_acquisition (
  tenant_id     uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  visitor_id    uuid,
  linked_by     text NOT NULL DEFAULT 'none' CHECK (linked_by IN ('visitor', 'signup_attribution', 'none')),
  touches       integer NOT NULL DEFAULT 0,
  first_at      timestamptz, first_channel text, first_source text, first_medium text, first_campaign text, first_content text, first_term text, first_ad_id text, first_campaign_id text,
  last_at       timestamptz, last_channel  text, last_source  text, last_medium  text, last_campaign  text, last_content  text, last_term  text, last_ad_id  text, last_campaign_id  text,
  fbclid        text,
  linked_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hq_acquisition ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hq_acquisition_admin ON public.hq_acquisition;
CREATE POLICY hq_acquisition_admin ON public.hq_acquisition FOR SELECT TO authenticated USING (public.is_platform_admin());
REVOKE ALL ON public.hq_acquisition FROM anon;

-- Liga uma empresa ao visitante que a criou. Pode ser chamada de novo (idempotente).
CREATE OR REPLACE FUNCTION public.hq_link_acquisition(p_tenant uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_user uuid; v_meta jsonb; v_vid uuid; v_created timestamptz;
  f public.site_sessions%ROWTYPE; l public.site_sessions%ROWTYPE; n int := 0; v_attr jsonb; v_by text := 'none';
BEGIN
  SELECT created_at INTO v_created FROM public.tenants WHERE id = p_tenant;
  IF v_created IS NULL THEN RETURN; END IF;
  SELECT m.user_id INTO v_user FROM public.tenant_members m WHERE m.tenant_id = p_tenant AND m.role = 'owner' ORDER BY m.created_at LIMIT 1;
  IF v_user IS NOT NULL THEN
    SELECT raw_user_meta_data INTO v_meta FROM auth.users WHERE id = v_user;
    BEGIN v_vid := (v_meta->>'signup_visitor')::uuid; EXCEPTION WHEN others THEN v_vid := NULL; END;
    v_attr := CASE WHEN jsonb_typeof(v_meta->'signup_attribution') = 'object' THEN v_meta->'signup_attribution' END;
  END IF;

  IF v_vid IS NOT NULL THEN
    SELECT count(*) INTO n FROM public.site_sessions s WHERE s.visitor_id = v_vid AND s.tenant_id IS NULL AND s.started_at <= v_created;
    SELECT * INTO f FROM public.site_sessions s WHERE s.visitor_id = v_vid AND s.tenant_id IS NULL AND s.started_at <= v_created ORDER BY s.started_at ASC LIMIT 1;
    -- Último toque não direto: ignora visitas diretas e as que vieram do próprio site (o clique em "Testar grátis").
    SELECT * INTO l FROM public.site_sessions s WHERE s.visitor_id = v_vid AND s.tenant_id IS NULL AND s.started_at <= v_created
      AND s.channel NOT IN ('Direto', 'Site FestCore') ORDER BY s.started_at DESC LIMIT 1;
    IF f.id IS NOT NULL THEN v_by := 'visitor'; END IF;
  END IF;

  IF v_by = 'none' AND v_attr IS NOT NULL AND coalesce(v_attr->>'utm_source', v_attr->>'utm_campaign', v_attr->>'fbclid', v_attr->>'gclid') IS NOT NULL THEN
    v_by := 'signup_attribution';
  END IF;

  INSERT INTO public.hq_acquisition AS a (tenant_id, visitor_id, linked_by, touches,
      first_at, first_channel, first_source, first_medium, first_campaign, first_content, first_term, first_ad_id, first_campaign_id,
      last_at, last_channel, last_source, last_medium, last_campaign, last_content, last_term, last_ad_id, last_campaign_id, fbclid, linked_at)
  VALUES (p_tenant, v_vid, v_by, n,
      CASE WHEN v_by = 'visitor' THEN f.started_at WHEN v_by = 'signup_attribution' THEN nullif(v_attr->>'captured_at', '')::timestamptz END,
      CASE WHEN v_by = 'visitor' THEN f.channel WHEN v_by = 'signup_attribution' THEN public.hq_channel_of(v_attr->>'utm_source', v_attr->>'fbclid', v_attr->>'gclid') END,
      CASE WHEN v_by = 'visitor' THEN f.source ELSE left(v_attr->>'utm_source', 60) END,
      CASE WHEN v_by = 'visitor' THEN f.medium ELSE left(v_attr->>'utm_medium', 60) END,
      CASE WHEN v_by = 'visitor' THEN f.campaign ELSE left(v_attr->>'utm_campaign', 80) END,
      CASE WHEN v_by = 'visitor' THEN f.content ELSE left(v_attr->>'utm_content', 80) END,
      CASE WHEN v_by = 'visitor' THEN f.term ELSE left(v_attr->>'utm_term', 80) END,
      CASE WHEN v_by = 'visitor' THEN f.meta_ad_id END,
      CASE WHEN v_by = 'visitor' THEN f.meta_campaign_id END,
      CASE WHEN l.id IS NOT NULL THEN l.started_at WHEN v_by = 'signup_attribution' THEN nullif(v_attr->>'captured_at', '')::timestamptz END,
      CASE WHEN l.id IS NOT NULL THEN l.channel WHEN v_by = 'signup_attribution' THEN public.hq_channel_of(v_attr->>'utm_source', v_attr->>'fbclid', v_attr->>'gclid') END,
      CASE WHEN l.id IS NOT NULL THEN l.source WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_source', 60) END,
      CASE WHEN l.id IS NOT NULL THEN l.medium WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_medium', 60) END,
      CASE WHEN l.id IS NOT NULL THEN l.campaign WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_campaign', 80) END,
      CASE WHEN l.id IS NOT NULL THEN l.content WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_content', 80) END,
      CASE WHEN l.id IS NOT NULL THEN l.term WHEN v_by = 'signup_attribution' THEN left(v_attr->>'utm_term', 80) END,
      CASE WHEN l.id IS NOT NULL THEN l.meta_ad_id END,
      CASE WHEN l.id IS NOT NULL THEN l.meta_campaign_id END,
      CASE WHEN v_by = 'visitor' THEN coalesce(l.fbclid, f.fbclid) WHEN v_by = 'signup_attribution' THEN left(v_attr->>'fbclid', 200) END,
      now())
  ON CONFLICT (tenant_id) DO UPDATE SET
      visitor_id = EXCLUDED.visitor_id, linked_by = EXCLUDED.linked_by, touches = EXCLUDED.touches,
      first_at = EXCLUDED.first_at, first_channel = EXCLUDED.first_channel, first_source = EXCLUDED.first_source, first_medium = EXCLUDED.first_medium,
      first_campaign = EXCLUDED.first_campaign, first_content = EXCLUDED.first_content, first_term = EXCLUDED.first_term, first_ad_id = EXCLUDED.first_ad_id, first_campaign_id = EXCLUDED.first_campaign_id,
      last_at = EXCLUDED.last_at, last_channel = EXCLUDED.last_channel, last_source = EXCLUDED.last_source, last_medium = EXCLUDED.last_medium,
      last_campaign = EXCLUDED.last_campaign, last_content = EXCLUDED.last_content, last_term = EXCLUDED.last_term, last_ad_id = EXCLUDED.last_ad_id, last_campaign_id = EXCLUDED.last_campaign_id,
      fbclid = EXCLUDED.fbclid, linked_at = now();
END $$;
REVOKE ALL ON FUNCTION public.hq_link_acquisition(uuid) FROM public, anon, authenticated;

-- Canal a partir de utm_source/fbclid/gclid (mesma regra do navegador, para o caso sem visitante).
CREATE OR REPLACE FUNCTION public.hq_channel_of(p_source text, p_fbclid text, p_gclid text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN lower(coalesce(p_source, '')) ~ 'insta|(^|[^a-z])ig([^a-z]|$)' THEN 'Instagram'
    WHEN lower(coalesce(p_source, '')) ~ 'facebook|(^|[^a-z])fb([^a-z]|$)|meta' THEN 'Facebook'
    WHEN lower(coalesce(p_source, '')) ~ 'google' OR p_gclid IS NOT NULL THEN 'Google'
    WHEN lower(coalesce(p_source, '')) ~ 'tiktok' THEN 'TikTok'
    WHEN lower(coalesce(p_source, '')) ~ 'whats' THEN 'WhatsApp'
    WHEN p_fbclid IS NOT NULL THEN 'Facebook'
    WHEN nullif(p_source, '') IS NOT NULL THEN left(p_source, 40)
    ELSE 'Direto' END;
$$;

CREATE OR REPLACE FUNCTION public.hq_acquisition_trg() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NEW.role = 'owner' THEN
    BEGIN PERFORM public.hq_link_acquisition(NEW.tenant_id);
    EXCEPTION WHEN others THEN RAISE WARNING 'hq_link_acquisition falhou para %: %', NEW.tenant_id, SQLERRM; END;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.hq_acquisition_trg() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS hq_acquisition_on_member ON public.tenant_members;
CREATE TRIGGER hq_acquisition_on_member AFTER INSERT ON public.tenant_members FOR EACH ROW EXECUTE FUNCTION public.hq_acquisition_trg();

-- Empresas que já existiam: liga o que for possível (sem visitante, só a origem guardada no cadastro, se houver).
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT id FROM public.tenants LOOP
    BEGIN PERFORM public.hq_link_acquisition(r.id); EXCEPTION WHEN others THEN RAISE WARNING 'backfill % falhou: %', r.id, SQLERRM; END;
  END LOOP;
END $$;

-- ── 4. Painel de marketing (fonte única para a tela) ──
-- Gasto vem do que a Meta informa (hq_ad_insights_daily). Cadastros: empresas criadas no período.
-- Pagantes: empresas cujo primeiro pagamento caiu no período. Atribuição: primeiro toque e último toque não direto.
CREATE OR REPLACE FUNCTION public.hq_marketing(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v jsonb;
  t0 timestamptz := p_from::timestamp AT TIME ZONE 'America/Sao_Paulo';
  t1 timestamptz := (p_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
  d_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  WITH ins AS (
    SELECT i.object_id AS campaign_id, i.date, i.spend, i.impressions, i.link_clicks, i.landing_page_views, i.leads, i.registrations, i.trials, i.purchases
    FROM public.hq_ad_insights_daily i JOIN public.hq_ad_accounts a ON a.id = i.account_id AND a.is_active
    WHERE i.level = 'campaign'
  ), ins_p AS (SELECT * FROM ins WHERE date BETWEEN p_from AND p_to),
  s AS (
    SELECT s.*, public.hq_attr_key(s.campaign, s.meta_ad_id, s.meta_campaign_id) AS k FROM public.site_sessions s
    WHERE s.tenant_id IS NULL AND s.started_at >= t0 AND s.started_at < t1
  ), e AS (
    SELECT * FROM public.site_events WHERE tenant_id IS NULL AND created_at >= t0 AND created_at < t1
  ), tn AS (
    SELECT t.id, t.created_at, t.stripe_first_paid_at,
           CASE WHEN t.is_active THEN public.hq_tenant_mrr(t.plan_status, t.plan_id, t.billing_cycle, t.plan_expires_at) ELSE 0 END AS mrr,
           a.linked_by,
           public.hq_attr_key(a.first_campaign, a.first_ad_id, a.first_campaign_id) AS kf,
           public.hq_attr_key(a.last_campaign, a.last_ad_id, a.last_campaign_id) AS kl
    FROM public.tenants t LEFT JOIN public.hq_acquisition a ON a.tenant_id = t.id
  ), cad AS (SELECT * FROM tn WHERE created_at >= t0 AND created_at < t1),
  pag AS (SELECT * FROM tn WHERE stripe_first_paid_at >= t0 AND stripe_first_paid_at < t1),
  own AS (
    SELECT k, count(DISTINCT visitor_id) AS visitantes,
           count(DISTINCT visitor_id) FILTER (WHERE EXISTS (SELECT 1 FROM e WHERE e.session_id = s.id AND e.name = 'cadastro' AND e.step = 'aberto')) AS abriram_cadastro
    FROM s WHERE k IS NOT NULL GROUP BY k
  ), keys AS (
    SELECT campaign_id AS k FROM ins_p GROUP BY 1 HAVING sum(spend) > 0
    UNION SELECT k FROM own UNION SELECT kf FROM cad WHERE kf IS NOT NULL UNION SELECT kl FROM cad WHERE kl IS NOT NULL
    UNION SELECT kf FROM pag WHERE kf IS NOT NULL UNION SELECT kl FROM pag WHERE kl IS NOT NULL
  ), rows_ AS (
    SELECT k.k,
      CASE WHEN k.k LIKE 'utm:%' THEN substr(k.k, 5) ELSE coalesce((SELECT c.name FROM public.hq_ad_campaigns c WHERE c.id = k.k), k.k) END AS nome,
      (k.k NOT LIKE 'utm:%') AS na_meta,
      (SELECT c.effective_status FROM public.hq_ad_campaigns c WHERE c.id = k.k) AS status,
      (SELECT string_agg(m.utm_campaign, ', ') FROM public.hq_utm_map m WHERE m.meta_campaign_id = k.k) AS links,
      coalesce((SELECT sum(spend) FROM ins_p WHERE campaign_id = k.k), 0) AS gasto,
      coalesce((SELECT sum(impressions) FROM ins_p WHERE campaign_id = k.k), 0) AS impressoes,
      coalesce((SELECT sum(link_clicks) FROM ins_p WHERE campaign_id = k.k), 0) AS cliques,
      coalesce((SELECT sum(landing_page_views) FROM ins_p WHERE campaign_id = k.k), 0) AS lpv,
      coalesce((SELECT sum(leads) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_leads,
      coalesce((SELECT sum(registrations) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_cadastros,
      coalesce((SELECT sum(trials) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_testes,
      coalesce((SELECT sum(purchases) FROM ins_p WHERE campaign_id = k.k), 0) AS meta_compras,
      coalesce((SELECT visitantes FROM own WHERE own.k = k.k), 0) AS visitantes,
      coalesce((SELECT abriram_cadastro FROM own WHERE own.k = k.k), 0) AS abriram_cadastro,
      (SELECT count(*) FROM cad WHERE kf = k.k) AS cad_primeiro,
      (SELECT count(*) FROM cad WHERE kl = k.k) AS cad_ultimo,
      (SELECT count(*) FROM pag WHERE kf = k.k) AS pag_primeiro,
      (SELECT count(*) FROM pag WHERE kl = k.k) AS pag_ultimo,
      coalesce((SELECT sum(mrr) FROM pag WHERE kf = k.k), 0) AS mrr_primeiro,
      coalesce((SELECT sum(mrr) FROM pag WHERE kl = k.k), 0) AS mrr_ultimo
    FROM keys k
  )
  SELECT jsonb_build_object(
    'periodo', jsonb_build_object('de', p_from, 'ate', p_to),
    'gasto', jsonb_build_object(
      'hoje', coalesce((SELECT sum(spend) FROM ins WHERE date = d_today), 0),
      'ult7', coalesce((SELECT sum(spend) FROM ins WHERE date > d_today - 7), 0),
      'mes', coalesce((SELECT sum(spend) FROM ins WHERE date >= date_trunc('month', d_today)::date), 0),
      'acumulado', coalesce((SELECT sum(spend) FROM ins), 0),
      'periodo', coalesce((SELECT sum(spend) FROM ins_p), 0),
      'primeiro_dia', (SELECT min(date) FROM ins),
      'ultimo_dia', (SELECT max(date) FROM ins)
    ),
    'metricas', jsonb_build_object(
      'impressoes', coalesce((SELECT sum(impressions) FROM ins_p), 0),
      'cliques', coalesce((SELECT sum(link_clicks) FROM ins_p), 0),
      'visualizacoes_pagina_meta', coalesce((SELECT sum(landing_page_views) FROM ins_p), 0),
      'visitantes_site', (SELECT count(DISTINCT visitor_id) FROM s),
      'abriram_cadastro', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'aberto'),
      'enviaram_cadastro', (SELECT count(DISTINCT visitor_id) FROM e WHERE name = 'cadastro' AND step = 'enviado'),
      'cadastros', (SELECT count(*) FROM cad),
      'pagantes', (SELECT count(*) FROM pag),
      'mrr_novo', coalesce((SELECT sum(mrr) FROM pag), 0),
      'cadastros_sem_origem', (SELECT count(*) FROM cad WHERE kf IS NULL),
      'cadastros_com_origem', (SELECT count(*) FROM cad WHERE kf IS NOT NULL)
    ),
    'dias', coalesce((SELECT jsonb_agg(jsonb_build_object('dia', d::date,
        'gasto', coalesce((SELECT sum(spend) FROM ins_p WHERE ins_p.date = d::date), 0),
        'cadastros', (SELECT count(*) FROM cad WHERE (cad.created_at AT TIME ZONE 'America/Sao_Paulo')::date = d::date)) ORDER BY d)
      FROM generate_series(p_from, p_to, interval '1 day') d), '[]'),
    'campanhas', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.gasto DESC, r.cad_primeiro DESC) FROM rows_ r), '[]'),
    'mapa', coalesce((SELECT jsonb_agg(jsonb_build_object('utm_campaign', m.utm_campaign, 'meta_campaign_id', m.meta_campaign_id, 'note', m.note)) FROM public.hq_utm_map m), '[]'),
    'campanhas_meta', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.created_time DESC NULLS LAST) FROM public.hq_ad_campaigns c), '[]')
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.hq_marketing(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_marketing(date, date) TO authenticated;

-- Ligar um nome de campanha do link a uma campanha da Meta (só admin da plataforma).
CREATE OR REPLACE FUNCTION public.hq_set_utm_map(p_utm text, p_meta text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  IF nullif(btrim(p_utm), '') IS NULL THEN RAISE EXCEPTION 'Informe o nome da campanha do link'; END IF;
  IF p_meta IS NULL THEN DELETE FROM public.hq_utm_map WHERE utm_campaign = p_utm;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.hq_ad_campaigns WHERE id = p_meta) THEN RAISE EXCEPTION 'Campanha da Meta não encontrada'; END IF;
    INSERT INTO public.hq_utm_map (utm_campaign, meta_campaign_id) VALUES (p_utm, p_meta)
    ON CONFLICT (utm_campaign) DO UPDATE SET meta_campaign_id = EXCLUDED.meta_campaign_id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.hq_set_utm_map(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hq_set_utm_map(text, text) TO authenticated;
