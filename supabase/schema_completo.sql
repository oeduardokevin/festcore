-- ================================================================
-- FestCore CRM — SCHEMA COMPLETO (dreamy-germain)
-- Cole e execute INTEIRO no Supabase SQL Editor.
-- Idempotente: seguro para rodar múltiplas vezes.
-- Baseado em TODAS as 54 migrations do projeto dreamy-germain.
-- ================================================================

-- ────────────────────────────────────────────────────────────────
-- EXTENSÕES
-- ────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ================================================================
-- BLOCO 1 — TABELAS MULTI-TENANT
-- ================================================================

-- Plans
CREATE TABLE IF NOT EXISTS public.plans (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text        NOT NULL,
  display_name    text        NOT NULL,
  price_monthly   numeric(10,2) NOT NULL DEFAULT 0,
  features        jsonb       NOT NULL DEFAULT '[]',
  feature_ids     text[]      NOT NULL DEFAULT '{}',
  max_users       int         NOT NULL DEFAULT 1,
  max_users_count int         NOT NULL DEFAULT 1,
  is_default      boolean     DEFAULT false,
  is_active       boolean     NOT NULL DEFAULT true,
  color           text        DEFAULT '#5B50F0',
  description     text,
  sort_order      int         DEFAULT 0,
  created_at      timestamptz DEFAULT now()
);

-- Tenants (empresas)
CREATE TABLE IF NOT EXISTS public.tenants (
  id                        uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name                      text        NOT NULL,
  slug                      text        UNIQUE NOT NULL,
  cnpj                      text,
  phone                     text,
  email                     text,
  logo_url                  text,
  cep                       text,
  street                    text,
  number                    text,
  complement                text,
  neighborhood              text,
  city                      text,
  state                     text,
  latitude                  numeric(10,8),
  longitude                 numeric(11,8),
  plan_id                   uuid        REFERENCES public.plans(id),
  plan_status               text        NOT NULL DEFAULT 'trial',
  trial_ends_at             timestamptz DEFAULT (now() + interval '7 days'),
  plan_expires_at           timestamptz,
  google_calendar_enabled   boolean     DEFAULT false,
  google_calendar_token     jsonb,
  mercadopago_enabled       boolean     DEFAULT false,
  mercadopago_access_token  text,
  mercadopago_public_key    text,
  settings                  jsonb       DEFAULT '{}',
  access_blocked            boolean     DEFAULT false,
  access_blocked_reason     text,
  is_active                 boolean     DEFAULT true,
  created_at                timestamptz DEFAULT now(),
  updated_at                timestamptz DEFAULT now()
);

-- Tenant members
CREATE TABLE IF NOT EXISTS public.tenant_members (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role        text        NOT NULL DEFAULT 'member',
  is_active   boolean     DEFAULT true,
  joined_at   timestamptz DEFAULT now(),
  UNIQUE(tenant_id, user_id)
);

-- Platform admins
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  created_at timestamptz DEFAULT now()
);

-- Tenant onboarding
CREATE TABLE IF NOT EXISTS public.tenant_onboarding (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE UNIQUE,
  completed                boolean     DEFAULT false,
  completed_at             timestamptz,
  completed_steps          text[]      DEFAULT '{}',
  plan_upgraded_at         timestamptz,
  upgrade_onboarding_shown boolean     DEFAULT false,
  created_at               timestamptz DEFAULT now(),
  updated_at               timestamptz DEFAULT now()
);

-- System features
CREATE TABLE IF NOT EXISTS public.system_features (
  id          text  PRIMARY KEY,
  name        text  NOT NULL,
  description text,
  category    text  NOT NULL,
  sort_order  int   DEFAULT 0
);

-- ================================================================
-- BLOCO 2 — TABELAS DA APLICAÇÃO
-- ================================================================

-- Clients
CREATE TABLE IF NOT EXISTS public.clients (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name                 text        NOT NULL,
  cpf                  text        NOT NULL DEFAULT '',
  phone                text        NOT NULL DEFAULT '',
  email                text        NOT NULL DEFAULT '',
  address              text        NOT NULL DEFAULT '',
  address_street       text        NOT NULL DEFAULT '',
  address_number       text        NOT NULL DEFAULT '',
  address_complement   text        NOT NULL DEFAULT '',
  address_neighborhood text        NOT NULL DEFAULT '',
  address_city         text        NOT NULL DEFAULT '',
  address_state        text        NOT NULL DEFAULT '',
  address_zip          text        NOT NULL DEFAULT '',
  notes                text        NOT NULL DEFAULT '',
  utm_source           text        NOT NULL DEFAULT '',
  utm_medium           text        NOT NULL DEFAULT '',
  utm_campaign         text        NOT NULL DEFAULT '',
  utm_content          text        NOT NULL DEFAULT '',
  utm_term             text        NOT NULL DEFAULT '',
  fbclid               text        NOT NULL DEFAULT '',
  meta_campaign_id     text        NOT NULL DEFAULT '',
  meta_adset_id        text        NOT NULL DEFAULT '',
  meta_ad_id           text        NOT NULL DEFAULT '',
  tenant_id            uuid        REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at           timestamptz NOT NULL DEFAULT now()
);

-- Contracts
CREATE TABLE IF NOT EXISTS public.contracts (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id                uuid        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  event_type               text        NOT NULL,
  event_date               date        NOT NULL,
  event_date_end           date,
  event_time               text        NOT NULL DEFAULT '',
  guest_count              integer     NOT NULL DEFAULT 0,
  total_value              numeric     NOT NULL DEFAULT 0,
  deposit_percent          numeric     NOT NULL DEFAULT 30,
  deposit_value            numeric     NOT NULL DEFAULT 0,
  remaining_value          numeric     NOT NULL DEFAULT 0,
  status                   text        NOT NULL DEFAULT 'awaiting_documents',
  payment_status           text        NOT NULL DEFAULT 'pending',
  rental_type              text        NOT NULL DEFAULT 'Locação (1 dia)',
  source                   text        NOT NULL DEFAULT '',
  visit_id                 uuid        REFERENCES public.visits(id) ON DELETE SET NULL,
  google_event_id          text,
  mp_preference_id         text        NOT NULL DEFAULT '',
  mp_payment_id            text        NOT NULL DEFAULT '',
  mp_external_reference    text        NOT NULL DEFAULT '',
  mp_payment_status        text        NOT NULL DEFAULT '',
  payment_choice           text        NOT NULL DEFAULT '',
  payment_method_selected  text        NOT NULL DEFAULT '',
  payment_due_date         date,
  payment_followup_required boolean    NOT NULL DEFAULT false,
  event_status             text        NOT NULL DEFAULT 'pending',
  reserved_until           timestamptz,
  utm_source               text        NOT NULL DEFAULT '',
  utm_medium               text        NOT NULL DEFAULT '',
  utm_campaign             text        NOT NULL DEFAULT '',
  utm_content              text        NOT NULL DEFAULT '',
  utm_term                 text        NOT NULL DEFAULT '',
  fbclid                   text        NOT NULL DEFAULT '',
  meta_campaign_id         text        NOT NULL DEFAULT '',
  meta_adset_id            text        NOT NULL DEFAULT '',
  meta_ad_id               text        NOT NULL DEFAULT '',
  tenant_id                uuid        REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at               timestamptz NOT NULL DEFAULT now(),
  cancelled_at             timestamptz,
  cancelled_by             text
);

-- Payments
CREATE TABLE IF NOT EXISTS public.payments (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contract_id uuid        NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  amount      numeric     NOT NULL DEFAULT 0,
  date        date        NOT NULL,
  description text        NOT NULL DEFAULT '',
  tenant_id   uuid        REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Documents
CREATE TABLE IF NOT EXISTS public.documents (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contract_id uuid        NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  name        text        NOT NULL,
  type        text        NOT NULL DEFAULT 'other',
  file_name   text        NOT NULL DEFAULT '',
  tenant_id   uuid        REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description         text        NOT NULL,
  category            text        NOT NULL DEFAULT 'Outros',
  subcategory         text        NOT NULL DEFAULT '',
  amount              numeric     NOT NULL DEFAULT 0,
  date                date        NOT NULL,
  due_date            date,
  payment_method      text        NOT NULL DEFAULT 'pix',
  is_fixed            boolean     NOT NULL DEFAULT false,
  paid                boolean     NOT NULL DEFAULT false,
  paid_date           date,
  parent_expense_id   uuid        REFERENCES public.expenses(id) ON DELETE CASCADE,
  installment_number  integer,
  total_installments  integer,
  employee_id         uuid        REFERENCES public.employees(id) ON DELETE SET NULL,
  tenant_id           uuid        REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at          timestamptz NOT NULL DEFAULT now()
);

-- Manual entries
CREATE TABLE IF NOT EXISTS public.manual_entries (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description    text        NOT NULL,
  category       text        NOT NULL DEFAULT 'Outro',
  amount         numeric     NOT NULL DEFAULT 0,
  date           date        NOT NULL,
  payment_method text        NOT NULL DEFAULT 'Pix',
  notes          text        NOT NULL DEFAULT '',
  tenant_id      uuid        REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Contract signatures
CREATE TABLE IF NOT EXISTS public.contract_signatures (
  id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id             uuid        REFERENCES public.contracts(id) ON DELETE CASCADE,
  budget_id               uuid        REFERENCES public.budgets(id) ON DELETE CASCADE,
  token                   text        NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  slug                    text,
  client_name             text        NOT NULL,
  client_cpf              text,
  client_phone            text,
  client_address          text        DEFAULT '',
  event_date              text        NOT NULL,
  event_date_end          text,
  event_type              text        NOT NULL,
  rental_type             text        DEFAULT 'Locação (1 dia)',
  total_value             numeric     NOT NULL DEFAULT 0,
  deposit_percent         numeric     NOT NULL DEFAULT 0,
  payment_choice          text        NOT NULL DEFAULT '',
  payment_method_selected text        NOT NULL DEFAULT '',
  payment_due_date        text,
  status                  text        NOT NULL DEFAULT 'pending',
  signed_at               timestamptz,
  signed_ip               text,
  sent_at                 timestamptz,
  sent_to_phone           text,
  user_id                 uuid        NOT NULL,
  created_at              timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_contract_signatures_slug ON public.contract_signatures(slug) WHERE slug IS NOT NULL;

-- Signature audit logs
CREATE TABLE IF NOT EXISTS public.signature_audit_logs (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id      uuid        NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  client_name      text        NOT NULL,
  client_cpf       text,
  signed_file_name text        NOT NULL,
  signature_type   text        NOT NULL DEFAULT 'rubrica_manual',
  signed_at        timestamptz NOT NULL,
  read_confirmed   boolean     NOT NULL DEFAULT true,
  signer_ip        text,
  device_type      text,
  operating_system text,
  browser          text,
  user_agent       text,
  pdf_hash         text,
  contract_version integer     NOT NULL DEFAULT 1,
  user_id          uuid        NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Google settings
CREATE TABLE IF NOT EXISTS public.google_settings (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL UNIQUE,
  access_token     text,
  refresh_token    text,
  token_expires_at timestamptz,
  calendar_id      text        DEFAULT 'primary',
  calendar_name    text        DEFAULT 'primary',
  connected_at     timestamptz,
  connected_email  text,
  is_connected     boolean     NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Google sync logs
CREATE TABLE IF NOT EXISTS public.google_sync_logs (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid        NOT NULL,
  contract_id     uuid,
  action          text        NOT NULL,
  status          text        NOT NULL DEFAULT 'success',
  message         text,
  google_event_id text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Visits
CREATE TABLE IF NOT EXISTS public.visits (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid        NOT NULL,
  client_name         text        NOT NULL,
  client_phone        text        NOT NULL,
  interest_event_date date,
  visit_date          date        NOT NULL,
  visit_time          time        NOT NULL,
  notes               text        DEFAULT '',
  status              text        NOT NULL DEFAULT 'Agendada',
  google_event_id     text,
  lead_source         text        NOT NULL DEFAULT 'Orgânico',
  guest_count         integer     NOT NULL DEFAULT 0,
  event_type_desired  text        NOT NULL DEFAULT '',
  event_value         numeric     NOT NULL DEFAULT 0,
  deposit_percent     numeric     NOT NULL DEFAULT 0,
  client_id           uuid        REFERENCES public.clients(id) ON DELETE SET NULL,
  utm_source          text        NOT NULL DEFAULT '',
  utm_medium          text        NOT NULL DEFAULT '',
  utm_campaign        text        NOT NULL DEFAULT '',
  utm_content         text        NOT NULL DEFAULT '',
  utm_term            text        NOT NULL DEFAULT '',
  fbclid              text        NOT NULL DEFAULT '',
  meta_campaign_id    text        NOT NULL DEFAULT '',
  meta_adset_id       text        NOT NULL DEFAULT '',
  meta_ad_id          text        NOT NULL DEFAULT '',
  confirmation_slug   text,
  confirmation_token  text        DEFAULT encode(extensions.gen_random_bytes(16), 'hex'),
  confirmed_at        timestamptz,
  tenant_id           uuid        REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_visits_confirmation_slug ON public.visits(confirmation_slug) WHERE confirmation_slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visits_confirmation_token ON public.visits(confirmation_token) WHERE confirmation_token IS NOT NULL;

-- Leads
CREATE TABLE IF NOT EXISTS public.leads (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL,
  name             text        NOT NULL,
  phone            text        NOT NULL DEFAULT '',
  interest_date    date,
  last_interaction timestamptz DEFAULT now(),
  tags             text[]      DEFAULT '{}',
  origin           text        NOT NULL DEFAULT 'WhatsApp',
  stage            text        NOT NULL DEFAULT 'novo_lead',
  notes            text        DEFAULT '',
  human_mode       boolean     NOT NULL DEFAULT false,
  contract_id      uuid        REFERENCES public.contracts(id),
  visit_id         uuid        REFERENCES public.visits(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Lead status history
CREATE TABLE IF NOT EXISTS public.lead_status_history (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id    uuid        NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  from_stage text,
  to_stage   text        NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  user_id    uuid        NOT NULL
);

-- WhatsApp templates
CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL,
  template_key text        NOT NULL,
  template_text text       NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, template_key)
);

-- Pix settings
CREATE TABLE IF NOT EXISTS public.pix_settings (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL UNIQUE,
  pix_key          text        NOT NULL DEFAULT '',
  bank             text        NOT NULL DEFAULT '',
  beneficiary_name text        NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Pipeline stages
CREATE TABLE IF NOT EXISTS public.pipeline_stages (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid        NOT NULL,
  stage_key            text        NOT NULL,
  label                text        NOT NULL,
  color                text        NOT NULL DEFAULT 'bg-blue-500/15 text-blue-600 border-blue-500/30',
  sort_order           integer     NOT NULL DEFAULT 0,
  is_active            boolean     NOT NULL DEFAULT true,
  is_system            boolean     NOT NULL DEFAULT false,
  default_template_key text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, stage_key)
);

-- WhatsApp connection
CREATE TABLE IF NOT EXISTS public.whatsapp_connection (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL,
  waha_url         text        NOT NULL DEFAULT '',
  waha_api_key     text        NOT NULL DEFAULT '',
  session_name     text        NOT NULL DEFAULT 'default',
  status           text        NOT NULL DEFAULT 'disconnected',
  connected_phone  text,
  connected_at     timestamptz,
  disconnected_at  timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- WhatsApp messages
CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL,
  lead_id     uuid        NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  direction   text        NOT NULL DEFAULT 'in',
  body        text        NOT NULL DEFAULT '',
  timestamp   timestamptz NOT NULL DEFAULT now(),
  status      text        NOT NULL DEFAULT 'sent',
  raw_payload jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Stage automation rules
CREATE TABLE IF NOT EXISTS public.stage_automation_rules (
  id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid        NOT NULL,
  stage_id                uuid        NOT NULL REFERENCES public.pipeline_stages(id) ON DELETE CASCADE,
  auto_message_template_key text,
  auto_send               boolean     NOT NULL DEFAULT false,
  followup_after_hours    integer,
  followup_template_key   text,
  enabled                 boolean     NOT NULL DEFAULT true,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

-- WhatsApp logs
CREATE TABLE IF NOT EXISTS public.whatsapp_logs (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL,
  event_type text        NOT NULL DEFAULT 'info',
  message    text        NOT NULL DEFAULT '',
  details    jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Company settings
CREATE TABLE IF NOT EXISTS public.company_settings (
  id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid        NOT NULL,
  company_name            text        NOT NULL DEFAULT '',
  cnpj                    text        NOT NULL DEFAULT '',
  phone                   text        NOT NULL DEFAULT '',
  email                   text        NOT NULL DEFAULT '',
  address                 text        NOT NULL DEFAULT '',
  default_bank            text        NOT NULL DEFAULT '',
  default_pix_key         text        NOT NULL DEFAULT '',
  default_entry_category  text        NOT NULL DEFAULT 'Aluguel extra',
  default_expense_category text       NOT NULL DEFAULT 'Outros',
  auto_receipt            boolean     NOT NULL DEFAULT false,
  auto_confirm_payment    boolean     NOT NULL DEFAULT false,
  tenant_id               uuid        REFERENCES public.tenants(id),
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

-- Daily WhatsApp contacts
CREATE TABLE IF NOT EXISTS public.daily_whatsapp_contacts (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL,
  contact_date  date        NOT NULL,
  contact_count integer     NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, contact_date)
);

-- Push config
CREATE TABLE IF NOT EXISTS public.push_config (
  id                  text  PRIMARY KEY DEFAULT 'default',
  vapid_public_key    text  NOT NULL,
  vapid_private_key_jwk text NOT NULL,
  created_at          timestamptz DEFAULT now()
);

-- Push subscriptions
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id         uuid  PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid  NOT NULL,
  endpoint   text  NOT NULL,
  p256dh     text  NOT NULL,
  auth       text  NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(endpoint)
);

-- Budget items catalog
CREATE TABLE IF NOT EXISTS public.budget_items_catalog (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name                text        NOT NULL,
  category            text        NOT NULL DEFAULT '',
  supplier            text        NOT NULL DEFAULT '',
  default_unit_price  numeric     NOT NULL DEFAULT 0,
  default_percentage  numeric     NOT NULL DEFAULT 0,
  unit_label          text        NOT NULL DEFAULT 'unidade',
  is_active           boolean     NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Budgets
CREATE TABLE IF NOT EXISTS public.budgets (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id        uuid        REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name      text        NOT NULL,
  client_phone     text        NOT NULL DEFAULT '',
  event_type       text        NOT NULL DEFAULT '',
  event_date       date,
  guest_count      integer     NOT NULL DEFAULT 0,
  notes            text        NOT NULL DEFAULT '',
  status           text        NOT NULL DEFAULT 'draft',
  global_percentage numeric    NOT NULL DEFAULT 0,
  deposit_value    numeric     NOT NULL DEFAULT 0,
  subtotal         numeric     NOT NULL DEFAULT 0,
  additional_total numeric     NOT NULL DEFAULT 0,
  final_total      numeric     NOT NULL DEFAULT 0,
  public_token     text        NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  pdf_url          text,
  contract_id      uuid        REFERENCES public.contracts(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Budget items
CREATE TABLE IF NOT EXISTS public.budget_items (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_id          uuid        NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  catalog_item_id    uuid        REFERENCES public.budget_items_catalog(id) ON DELETE SET NULL,
  name               text        NOT NULL,
  category           text        NOT NULL DEFAULT '',
  supplier           text        NOT NULL DEFAULT '',
  unit_price         numeric     NOT NULL DEFAULT 0,
  quantity           numeric     NOT NULL DEFAULT 1,
  unit_label         text        NOT NULL DEFAULT 'unidade',
  line_total         numeric     NOT NULL DEFAULT 0,
  percentage_applied numeric     NOT NULL DEFAULT 0,
  additional_value   numeric     NOT NULL DEFAULT 0,
  final_value        numeric     NOT NULL DEFAULT 0,
  sort_order         integer     NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- Budget logs
CREATE TABLE IF NOT EXISTS public.budget_logs (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_id  uuid        NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  action     text        NOT NULL,
  old_status text,
  new_status text,
  notes      text        NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Booking schedule settings
CREATE TABLE IF NOT EXISTS public.booking_schedule_settings (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL,
  allowed_days  integer[]   NOT NULL DEFAULT '{2,4}',
  start_hour    integer     NOT NULL DEFAULT 9,
  end_hour      integer     NOT NULL DEFAULT 20,
  blocked_hours integer[]   NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Meta pixel settings (tabela mantida, mas funcionalidade removida do frontend)
CREATE TABLE IF NOT EXISTS public.meta_pixel_settings (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL,
  pixel_enabled    boolean     NOT NULL DEFAULT false,
  capi_enabled     boolean     NOT NULL DEFAULT false,
  pixel_id         text        NOT NULL DEFAULT '',
  access_token     text        NOT NULL DEFAULT '',
  conversion_event text        NOT NULL DEFAULT 'Lead',
  send_value       boolean     NOT NULL DEFAULT false,
  value_source     text        NOT NULL DEFAULT 'total',
  whatsapp_number  text        NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Meta event logs
CREATE TABLE IF NOT EXISTS public.meta_event_logs (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL,
  event_name    text        NOT NULL DEFAULT '',
  event_id      text        NOT NULL DEFAULT '',
  status        text        NOT NULL DEFAULT 'sent',
  error_message text,
  payload       jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Employees
CREATE TABLE IF NOT EXISTS public.employees (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL,
  name          text        NOT NULL,
  phone         text        NOT NULL DEFAULT '',
  roles         text[]      NOT NULL DEFAULT '{}',
  payment_value numeric     NOT NULL DEFAULT 0,
  payment_type  text        NOT NULL DEFAULT 'por_contrato',
  is_active     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Employee payments
CREATE TABLE IF NOT EXISTS public.employee_payments (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL,
  employee_id uuid        NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  amount      numeric     NOT NULL DEFAULT 0,
  date        date        NOT NULL,
  description text        NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Mercado Pago settings
CREATE TABLE IF NOT EXISTS public.mercado_pago_settings (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid        NOT NULL,
  access_token   text        NOT NULL DEFAULT '',
  public_key     text        NOT NULL DEFAULT '',
  client_id      text        NOT NULL DEFAULT '',
  client_secret  text        NOT NULL DEFAULT '',
  success_url    text        NOT NULL DEFAULT '',
  failure_url    text        NOT NULL DEFAULT '',
  pending_url    text        NOT NULL DEFAULT '',
  webhook_url    text        NOT NULL DEFAULT '',
  webhook_secret text        NOT NULL DEFAULT '',
  is_active      boolean     NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- Mercado Pago payment logs
CREATE TABLE IF NOT EXISTS public.mp_payment_logs (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL,
  contract_id   uuid        NOT NULL,
  mp_payment_id text        NOT NULL DEFAULT '',
  status        text        NOT NULL DEFAULT '',
  amount        numeric     NOT NULL DEFAULT 0,
  raw_payload   jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Key delivery terms
CREATE TABLE IF NOT EXISTS public.key_delivery_terms (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid        NOT NULL,
  contract_id       uuid        NOT NULL,
  client_name       text        NOT NULL,
  client_cpf        text        NOT NULL DEFAULT '',
  event_type        text        NOT NULL DEFAULT '',
  event_date        date        NOT NULL,
  event_time        text        NOT NULL DEFAULT '',
  delivery_datetime timestamptz NOT NULL DEFAULT now(),
  signature_image   text,
  rubric_image      text,
  pdf_url           text,
  status            text        NOT NULL DEFAULT 'pending',
  signed_at         timestamptz,
  signed_ip         text,
  user_agent        text,
  token             text        NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- Event checkouts
CREATE TABLE IF NOT EXISTS public.event_checkouts (
  id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid        NOT NULL,
  contract_id             uuid        NOT NULL,
  client_name             text        NOT NULL,
  event_date              date        NOT NULL,
  event_time_contracted   text        NOT NULL DEFAULT '',
  checkout_time           timestamptz NOT NULL DEFAULT now(),
  delay_minutes           integer     NOT NULL DEFAULT 0,
  fine_amount             numeric     NOT NULL DEFAULT 0,
  fine_status             text        NOT NULL DEFAULT 'pending',
  checklist_clean         boolean     NOT NULL DEFAULT false,
  checklist_no_damage     boolean     NOT NULL DEFAULT false,
  checklist_trash         boolean     NOT NULL DEFAULT false,
  checklist_equipment     boolean     NOT NULL DEFAULT false,
  observations            text        NOT NULL DEFAULT '',
  client_signature        text,
  staff_signature         text,
  token                   text        NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

-- Cash balance adjustments
CREATE TABLE IF NOT EXISTS public.cash_balance_adjustments (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid        NOT NULL,
  balance         numeric     NOT NULL DEFAULT 0,
  adjustment_date date        NOT NULL DEFAULT CURRENT_DATE,
  notes           text        NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ================================================================
-- BLOCO 3 — ENABLE RLS em todas as tabelas
-- ================================================================
ALTER TABLE public.plans                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_onboarding       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_features         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contracts               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_entries          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_signatures     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signature_audit_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_settings         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_sync_logs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_status_history     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_templates      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pix_settings            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_stages         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_connection     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stage_automation_rules  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_whatsapp_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_config             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_items_catalog    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_items            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_logs             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_schedule_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_pixel_settings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_event_logs         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_payments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mercado_pago_settings   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mp_payment_logs         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.key_delivery_terms      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_checkouts         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_balance_adjustments ENABLE ROW LEVEL SECURITY;

-- ================================================================
-- BLOCO 4 — FUNÇÃO AUXILIAR: is_tenant_member
-- ================================================================
CREATE OR REPLACE FUNCTION public.tenant_has_no_members(p_tenant_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = p_tenant_id);
$$;

-- ================================================================
-- BLOCO 5 — RLS: TABELAS MULTI-TENANT
-- ================================================================

-- PLANS
DROP POLICY IF EXISTS "plans_select_public"       ON public.plans;
DROP POLICY IF EXISTS "plans_all_admins"          ON public.plans;
DROP POLICY IF EXISTS "Anyone can read plans"     ON public.plans;
DROP POLICY IF EXISTS "Anyone can read active plans" ON public.plans;
DROP POLICY IF EXISTS "Platform admins manage plans" ON public.plans;
CREATE POLICY "plans_select_public" ON public.plans FOR SELECT USING (is_active = true);
CREATE POLICY "plans_all_admins"    ON public.plans FOR ALL   USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- TENANTS
DROP POLICY IF EXISTS "tenants_select_members"           ON public.tenants;
DROP POLICY IF EXISTS "tenants_insert_authenticated"     ON public.tenants;
DROP POLICY IF EXISTS "tenants_update_owners"            ON public.tenants;
DROP POLICY IF EXISTS "tenants_delete_admins"            ON public.tenants;
DROP POLICY IF EXISTS "tenants_all_platform_admins"      ON public.tenants;
DROP POLICY IF EXISTS "Tenant members can view their tenant"    ON public.tenants;
DROP POLICY IF EXISTS "Platform admins can view all tenants"    ON public.tenants;
DROP POLICY IF EXISTS "Authenticated users can create tenants"  ON public.tenants;
CREATE POLICY "tenants_select_members"       ON public.tenants FOR SELECT USING (id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "tenants_insert_authenticated" ON public.tenants FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "tenants_update_owners"        ON public.tenants FOR UPDATE USING (id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true AND role IN ('owner','admin')) OR auth.uid() IN (SELECT user_id FROM public.platform_admins));
CREATE POLICY "tenants_all_platform_admins"  ON public.tenants FOR ALL   USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- TENANT_MEMBERS
DROP POLICY IF EXISTS "tenant_members_select_self"   ON public.tenant_members;
DROP POLICY IF EXISTS "tenant_members_insert_owner"  ON public.tenant_members;
DROP POLICY IF EXISTS "tenant_members_all_admins"    ON public.tenant_members;
DROP POLICY IF EXISTS "tenant_members_update_owners" ON public.tenant_members;
DROP POLICY IF EXISTS "Users can view their own memberships"  ON public.tenant_members;
DROP POLICY IF EXISTS "Users can create first own membership" ON public.tenant_members;
CREATE POLICY "tenant_members_select_self"   ON public.tenant_members FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "tenant_members_insert_owner"  ON public.tenant_members FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND role = 'owner' AND public.tenant_has_no_members(tenant_id));
CREATE POLICY "tenant_members_all_admins"    ON public.tenant_members FOR ALL   USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));
CREATE POLICY "tenant_members_update_owners" ON public.tenant_members FOR UPDATE USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true AND role IN ('owner','admin')));

-- PLATFORM_ADMINS
DROP POLICY IF EXISTS "platform_admins_select" ON public.platform_admins;
CREATE POLICY "platform_admins_select" ON public.platform_admins FOR SELECT USING (true);

-- TENANT_ONBOARDING
DROP POLICY IF EXISTS "onboarding_select_members" ON public.tenant_onboarding;
DROP POLICY IF EXISTS "onboarding_insert_members" ON public.tenant_onboarding;
DROP POLICY IF EXISTS "onboarding_update_members" ON public.tenant_onboarding;
DROP POLICY IF EXISTS "onboarding_delete_members" ON public.tenant_onboarding;
DROP POLICY IF EXISTS "Members can manage their onboarding" ON public.tenant_onboarding;
CREATE POLICY "onboarding_select_members" ON public.tenant_onboarding FOR SELECT USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "onboarding_insert_members" ON public.tenant_onboarding FOR INSERT TO authenticated WITH CHECK (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "onboarding_update_members" ON public.tenant_onboarding FOR UPDATE USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "onboarding_delete_members" ON public.tenant_onboarding FOR DELETE USING (tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- SYSTEM_FEATURES
DROP POLICY IF EXISTS "system_features_select_all" ON public.system_features;
DROP POLICY IF EXISTS "system_features_all_admins" ON public.system_features;
DROP POLICY IF EXISTS "Anyone can read system features" ON public.system_features;
DROP POLICY IF EXISTS "Platform admins manage features" ON public.system_features;
CREATE POLICY "system_features_select_all" ON public.system_features FOR SELECT USING (true);
CREATE POLICY "system_features_all_admins" ON public.system_features FOR ALL   USING (auth.uid() IN (SELECT user_id FROM public.platform_admins));

-- ================================================================
-- BLOCO 6 — RLS: TABELAS DA APLICAÇÃO (final state)
-- ================================================================

-- Helper inline: tm_check = membro ativo do tenant OU próprio user_id
-- CLIENTS
DROP POLICY IF EXISTS "Users can view own clients"       ON public.clients;
DROP POLICY IF EXISTS "Users can insert own clients"     ON public.clients;
DROP POLICY IF EXISTS "Users can update own clients"     ON public.clients;
DROP POLICY IF EXISTS "Users can delete own clients"     ON public.clients;
DROP POLICY IF EXISTS "Tenant members can view clients"  ON public.clients;
DROP POLICY IF EXISTS "Tenant members can insert clients" ON public.clients;
DROP POLICY IF EXISTS "Tenant members can update clients" ON public.clients;
DROP POLICY IF EXISTS "Tenant members can delete clients" ON public.clients;
CREATE POLICY "clients_select" ON public.clients FOR SELECT TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "clients_insert" ON public.clients FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "clients_update" ON public.clients FOR UPDATE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "clients_delete" ON public.clients FOR DELETE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- CONTRACTS
DROP POLICY IF EXISTS "Users can view own contracts"        ON public.contracts;
DROP POLICY IF EXISTS "Users can insert own contracts"      ON public.contracts;
DROP POLICY IF EXISTS "Users can update own contracts"      ON public.contracts;
DROP POLICY IF EXISTS "Users can delete own contracts"      ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can view contracts"   ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can insert contracts" ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can update contracts" ON public.contracts;
DROP POLICY IF EXISTS "Tenant members can delete contracts" ON public.contracts;
CREATE POLICY "contracts_select" ON public.contracts FOR SELECT TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "contracts_insert" ON public.contracts FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "contracts_update" ON public.contracts FOR UPDATE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "contracts_delete" ON public.contracts FOR DELETE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- PAYMENTS
DROP POLICY IF EXISTS "Users can view own payments"        ON public.payments;
DROP POLICY IF EXISTS "Users can insert own payments"      ON public.payments;
DROP POLICY IF EXISTS "Users can update own payments"      ON public.payments;
DROP POLICY IF EXISTS "Users can delete own payments"      ON public.payments;
DROP POLICY IF EXISTS "Tenant members can view payments"   ON public.payments;
DROP POLICY IF EXISTS "Tenant members can insert payments" ON public.payments;
DROP POLICY IF EXISTS "Tenant members can update payments" ON public.payments;
DROP POLICY IF EXISTS "Tenant members can delete payments" ON public.payments;
CREATE POLICY "payments_select" ON public.payments FOR SELECT TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "payments_insert" ON public.payments FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "payments_update" ON public.payments FOR UPDATE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "payments_delete" ON public.payments FOR DELETE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- DOCUMENTS
DROP POLICY IF EXISTS "Users can view own documents"        ON public.documents;
DROP POLICY IF EXISTS "Users can insert own documents"      ON public.documents;
DROP POLICY IF EXISTS "Users can update own documents"      ON public.documents;
DROP POLICY IF EXISTS "Users can delete own documents"      ON public.documents;
DROP POLICY IF EXISTS "Tenant members can view documents"   ON public.documents;
DROP POLICY IF EXISTS "Tenant members can insert documents" ON public.documents;
DROP POLICY IF EXISTS "Tenant members can update documents" ON public.documents;
DROP POLICY IF EXISTS "Tenant members can delete documents" ON public.documents;
CREATE POLICY "documents_select" ON public.documents FOR SELECT TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "documents_insert" ON public.documents FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "documents_update" ON public.documents FOR UPDATE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "documents_delete" ON public.documents FOR DELETE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- EXPENSES
DROP POLICY IF EXISTS "Users can view own expenses"        ON public.expenses;
DROP POLICY IF EXISTS "Users can insert own expenses"      ON public.expenses;
DROP POLICY IF EXISTS "Users can update own expenses"      ON public.expenses;
DROP POLICY IF EXISTS "Users can delete own expenses"      ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can view expenses"   ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can insert expenses" ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can update expenses" ON public.expenses;
DROP POLICY IF EXISTS "Tenant members can delete expenses" ON public.expenses;
CREATE POLICY "expenses_select" ON public.expenses FOR SELECT TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "expenses_insert" ON public.expenses FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "expenses_update" ON public.expenses FOR UPDATE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "expenses_delete" ON public.expenses FOR DELETE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- MANUAL_ENTRIES
DROP POLICY IF EXISTS "Users can view own manual_entries"        ON public.manual_entries;
DROP POLICY IF EXISTS "Users can insert own manual_entries"      ON public.manual_entries;
DROP POLICY IF EXISTS "Users can update own manual_entries"      ON public.manual_entries;
DROP POLICY IF EXISTS "Users can delete own manual_entries"      ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can view manual_entries"   ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can insert manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can update manual_entries" ON public.manual_entries;
DROP POLICY IF EXISTS "Tenant members can delete manual_entries" ON public.manual_entries;
CREATE POLICY "manual_entries_select" ON public.manual_entries FOR SELECT TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "manual_entries_insert" ON public.manual_entries FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "manual_entries_update" ON public.manual_entries FOR UPDATE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "manual_entries_delete" ON public.manual_entries FOR DELETE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));

-- VISITS
DROP POLICY IF EXISTS "Users can view own visits"      ON public.visits;
DROP POLICY IF EXISTS "Users can insert own visits"    ON public.visits;
DROP POLICY IF EXISTS "Users can update own visits"    ON public.visits;
DROP POLICY IF EXISTS "Users can delete own visits"    ON public.visits;
DROP POLICY IF EXISTS "Tenant members can view visits" ON public.visits;
DROP POLICY IF EXISTS "Tenant members can insert visits" ON public.visits;
DROP POLICY IF EXISTS "Tenant members can update visits" ON public.visits;
DROP POLICY IF EXISTS "Tenant members can delete visits" ON public.visits;
DROP POLICY IF EXISTS "Public can read visits by slug"    ON public.visits;
DROP POLICY IF EXISTS "Public can confirm visits by token" ON public.visits;
CREATE POLICY "visits_select"       ON public.visits FOR SELECT TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "visits_insert"       ON public.visits FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "visits_update"       ON public.visits FOR UPDATE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "visits_delete"       ON public.visits FOR DELETE TO authenticated USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid() AND is_active = true));
CREATE POLICY "visits_public_slug"  ON public.visits FOR SELECT TO anon USING (confirmation_slug IS NOT NULL);
CREATE POLICY "visits_public_confirm" ON public.visits FOR UPDATE TO anon USING (confirmation_token IS NOT NULL) WITH CHECK (confirmation_token IS NOT NULL);

-- CONTRACT_SIGNATURES
DROP POLICY IF EXISTS "Users can manage their own signatures"     ON public.contract_signatures;
DROP POLICY IF EXISTS "Sign via token restricted"                 ON public.contract_signatures;
DROP POLICY IF EXISTS "Public can read pending signatures by token" ON public.contract_signatures;
DROP POLICY IF EXISTS "Public can read signatures by token"       ON public.contract_signatures;
DROP POLICY IF EXISTS "Read own signatures"                       ON public.contract_signatures;
CREATE POLICY "contract_sigs_owner"      ON public.contract_signatures FOR ALL  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "contract_sigs_anon_read"  ON public.contract_signatures FOR SELECT TO anon USING (true);
CREATE POLICY "contract_sigs_anon_sign"  ON public.contract_signatures FOR UPDATE USING (status = 'pending') WITH CHECK (status = 'signed');

-- SIGNATURE_AUDIT_LOGS
DROP POLICY IF EXISTS "Owner can view audit logs" ON public.signature_audit_logs;
CREATE POLICY "sig_audit_select" ON public.signature_audit_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- GOOGLE_SETTINGS
DROP POLICY IF EXISTS "Users can manage own google settings" ON public.google_settings;
CREATE POLICY "google_settings_all" ON public.google_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- GOOGLE_SYNC_LOGS
DROP POLICY IF EXISTS "Users can view own sync logs"   ON public.google_sync_logs;
DROP POLICY IF EXISTS "Service can insert sync logs"   ON public.google_sync_logs;
CREATE POLICY "google_logs_select" ON public.google_sync_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "google_logs_insert" ON public.google_sync_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- LEADS
DROP POLICY IF EXISTS "Users can view own leads"   ON public.leads;
DROP POLICY IF EXISTS "Users can insert own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can update own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can delete own leads" ON public.leads;
CREATE POLICY "leads_select" ON public.leads FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "leads_insert" ON public.leads FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "leads_update" ON public.leads FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "leads_delete" ON public.leads FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- LEAD_STATUS_HISTORY
DROP POLICY IF EXISTS "Users can view own lead history"   ON public.lead_status_history;
DROP POLICY IF EXISTS "Users can insert own lead history" ON public.lead_status_history;
CREATE POLICY "lead_hist_select" ON public.lead_status_history FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "lead_hist_insert" ON public.lead_status_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- WHATSAPP_TEMPLATES
DROP POLICY IF EXISTS "Users can manage own templates" ON public.whatsapp_templates;
CREATE POLICY "wa_templates_all" ON public.whatsapp_templates FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- PIX_SETTINGS
DROP POLICY IF EXISTS "Users can manage own pix settings" ON public.pix_settings;
CREATE POLICY "pix_settings_all" ON public.pix_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- PIPELINE_STAGES
DROP POLICY IF EXISTS "Users can view own pipeline stages"   ON public.pipeline_stages;
DROP POLICY IF EXISTS "Users can insert own pipeline stages" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Users can update own pipeline stages" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Users can delete own pipeline stages" ON public.pipeline_stages;
CREATE POLICY "pipeline_select" ON public.pipeline_stages FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "pipeline_insert" ON public.pipeline_stages FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "pipeline_update" ON public.pipeline_stages FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "pipeline_delete" ON public.pipeline_stages FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- WHATSAPP_CONNECTION
DROP POLICY IF EXISTS "Users can manage own whatsapp connection" ON public.whatsapp_connection;
CREATE POLICY "wa_conn_all" ON public.whatsapp_connection FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- WHATSAPP_MESSAGES
DROP POLICY IF EXISTS "Users can manage own messages" ON public.whatsapp_messages;
CREATE POLICY "wa_msg_all" ON public.whatsapp_messages FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- STAGE_AUTOMATION_RULES
DROP POLICY IF EXISTS "Users can manage own automation rules" ON public.stage_automation_rules;
CREATE POLICY "automation_all" ON public.stage_automation_rules FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- WHATSAPP_LOGS
DROP POLICY IF EXISTS "Users can view own whatsapp logs"   ON public.whatsapp_logs;
DROP POLICY IF EXISTS "Users can insert own whatsapp logs" ON public.whatsapp_logs;
CREATE POLICY "wa_logs_select" ON public.whatsapp_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "wa_logs_insert" ON public.whatsapp_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- COMPANY_SETTINGS
DROP POLICY IF EXISTS "Users can manage own company settings" ON public.company_settings;
CREATE POLICY "company_settings_all" ON public.company_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- DAILY_WHATSAPP_CONTACTS
DROP POLICY IF EXISTS "Users can manage own daily contacts" ON public.daily_whatsapp_contacts;
CREATE POLICY "daily_wa_all" ON public.daily_whatsapp_contacts FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- PUSH_SUBSCRIPTIONS
DROP POLICY IF EXISTS "Users manage own push subs" ON public.push_subscriptions;
CREATE POLICY "push_subs_all" ON public.push_subscriptions FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- BUDGET_ITEMS_CATALOG
DROP POLICY IF EXISTS "Users can manage own catalog items" ON public.budget_items_catalog;
CREATE POLICY "catalog_all" ON public.budget_items_catalog FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- BUDGETS
DROP POLICY IF EXISTS "Users can manage own budgets"    ON public.budgets;
DROP POLICY IF EXISTS "Public can read budgets by token" ON public.budgets;
CREATE POLICY "budgets_owner" ON public.budgets FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- BUDGET_ITEMS
DROP POLICY IF EXISTS "Users can manage own budget items" ON public.budget_items;
DROP POLICY IF EXISTS "Public can read budget items"      ON public.budget_items;
CREATE POLICY "budget_items_owner" ON public.budget_items FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- BUDGET_LOGS
DROP POLICY IF EXISTS "Users can manage own budget logs" ON public.budget_logs;
CREATE POLICY "budget_logs_all" ON public.budget_logs FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- BOOKING_SCHEDULE_SETTINGS
DROP POLICY IF EXISTS "Users can manage own booking schedule" ON public.booking_schedule_settings;
DROP POLICY IF EXISTS "Public can read booking schedule"      ON public.booking_schedule_settings;
CREATE POLICY "booking_owner"  ON public.booking_schedule_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "booking_public" ON public.booking_schedule_settings FOR SELECT TO anon USING (true);

-- META_PIXEL_SETTINGS
DROP POLICY IF EXISTS "Users can manage own meta pixel settings" ON public.meta_pixel_settings;
CREATE POLICY "meta_pixel_all" ON public.meta_pixel_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- META_EVENT_LOGS
DROP POLICY IF EXISTS "Users can manage own meta event logs" ON public.meta_event_logs;
CREATE POLICY "meta_logs_all" ON public.meta_event_logs FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- EMPLOYEES
DROP POLICY IF EXISTS "Users can manage own employees" ON public.employees;
CREATE POLICY "employees_all" ON public.employees FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- EMPLOYEE_PAYMENTS
DROP POLICY IF EXISTS "Users can manage own employee payments" ON public.employee_payments;
CREATE POLICY "employee_payments_all" ON public.employee_payments FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- MERCADO_PAGO_SETTINGS
DROP POLICY IF EXISTS "Users can manage own mp settings" ON public.mercado_pago_settings;
CREATE POLICY "mp_settings_all" ON public.mercado_pago_settings FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- MP_PAYMENT_LOGS
DROP POLICY IF EXISTS "Users can view own mp logs"   ON public.mp_payment_logs;
DROP POLICY IF EXISTS "Service can insert mp logs"   ON public.mp_payment_logs;
CREATE POLICY "mp_logs_select" ON public.mp_payment_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "mp_logs_insert" ON public.mp_payment_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- KEY_DELIVERY_TERMS
DROP POLICY IF EXISTS "Users can manage own key delivery terms"  ON public.key_delivery_terms;
DROP POLICY IF EXISTS "Public can read key delivery terms by token" ON public.key_delivery_terms;
CREATE POLICY "kdt_owner"  ON public.key_delivery_terms FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "kdt_public" ON public.key_delivery_terms FOR SELECT TO anon USING (true);

-- EVENT_CHECKOUTS
DROP POLICY IF EXISTS "Users can manage own event checkouts" ON public.event_checkouts;
DROP POLICY IF EXISTS "Public can read event checkouts"      ON public.event_checkouts;
CREATE POLICY "checkouts_owner"  ON public.event_checkouts FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "checkouts_public" ON public.event_checkouts FOR SELECT TO anon USING (true);

-- CASH_BALANCE_ADJUSTMENTS
DROP POLICY IF EXISTS "Users can view own cash adjustments"   ON public.cash_balance_adjustments;
DROP POLICY IF EXISTS "Users can insert own cash adjustments" ON public.cash_balance_adjustments;
DROP POLICY IF EXISTS "Users can update own cash adjustments" ON public.cash_balance_adjustments;
DROP POLICY IF EXISTS "Users can delete own cash adjustments" ON public.cash_balance_adjustments;
CREATE POLICY "cash_adj_select" ON public.cash_balance_adjustments FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "cash_adj_insert" ON public.cash_balance_adjustments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "cash_adj_update" ON public.cash_balance_adjustments FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "cash_adj_delete" ON public.cash_balance_adjustments FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ================================================================
-- BLOCO 7 — STORAGE (bucket de documentos)
-- ================================================================
INSERT INTO storage.buckets (id, name, public) VALUES ('documents', 'documents', false) ON CONFLICT DO NOTHING;

DROP POLICY IF EXISTS "Users can upload documents"    ON storage.objects;
DROP POLICY IF EXISTS "Users can view own documents"  ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own documents" ON storage.objects;

CREATE POLICY "Users can upload documents" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users can view own documents" ON storage.objects FOR SELECT USING (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users can delete own documents" ON storage.objects FOR DELETE USING (bucket_id = 'documents' AND auth.uid()::text = (storage.foldername(name))[1]);

-- ================================================================
-- BLOCO 8 — GRANTS
-- ================================================================
GRANT SELECT ON public.plans            TO anon, authenticated;
GRANT SELECT ON public.system_features  TO anon, authenticated;
GRANT ALL    ON public.tenants          TO authenticated;
GRANT ALL    ON public.tenant_members   TO authenticated;
GRANT ALL    ON public.tenant_onboarding TO authenticated;
GRANT SELECT ON public.platform_admins  TO authenticated;

-- ================================================================
-- BLOCO 9 — TRIGGERS / FUNÇÕES AUXILIARES
-- ================================================================

-- updated_at genérico
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

-- Google settings trigger
CREATE OR REPLACE FUNCTION public.update_google_settings_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS update_google_settings_updated_at ON public.google_settings;
CREATE TRIGGER update_google_settings_updated_at BEFORE UPDATE ON public.google_settings FOR EACH ROW EXECUTE FUNCTION public.update_google_settings_updated_at();

-- Visits trigger
CREATE OR REPLACE FUNCTION public.update_visits_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS update_visits_updated_at ON public.visits;
CREATE TRIGGER update_visits_updated_at BEFORE UPDATE ON public.visits FOR EACH ROW EXECUTE FUNCTION public.update_visits_updated_at();

DROP TRIGGER IF EXISTS update_leads_updated_at ON public.leads;
CREATE TRIGGER update_leads_updated_at BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.update_visits_updated_at();

DROP TRIGGER IF EXISTS update_whatsapp_templates_updated_at ON public.whatsapp_templates;
CREATE TRIGGER update_whatsapp_templates_updated_at BEFORE UPDATE ON public.whatsapp_templates FOR EACH ROW EXECUTE FUNCTION public.update_visits_updated_at();

DROP TRIGGER IF EXISTS update_pix_settings_updated_at ON public.pix_settings;
CREATE TRIGGER update_pix_settings_updated_at BEFORE UPDATE ON public.pix_settings FOR EACH ROW EXECUTE FUNCTION public.update_visits_updated_at();

-- ================================================================
-- BLOCO 10 — FUNÇÕES PÚBLICAS (SECURITY DEFINER)
-- ================================================================

-- Lookup público de tenant por slug
CREATE OR REPLACE FUNCTION public.get_public_tenant_by_slug(p_slug text)
RETURNS TABLE (id uuid, name text, slug text, logo_url text, phone text, email text, city text, state text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.name, t.slug, t.logo_url, t.phone, t.email, t.city, t.state
  FROM public.tenants t WHERE t.slug = p_slug AND t.is_active = true LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_tenant_by_slug(text) TO anon, authenticated;

-- Verificar se tenant tem feature
CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id uuid, p_feature_id text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_plan_features  text[];
  v_trial_active   boolean;
  v_access_blocked boolean;
BEGIN
  SELECT p.feature_ids, (t.plan_status = 'trial' AND t.trial_ends_at > now()), t.access_blocked
  INTO v_plan_features, v_trial_active, v_access_blocked
  FROM public.tenants t LEFT JOIN public.plans p ON p.id = t.plan_id
  WHERE t.id = p_tenant_id;
  IF v_access_blocked  THEN RETURN false; END IF;
  IF v_trial_active    THEN RETURN true;  END IF;
  IF v_plan_features IS NULL THEN RETURN p_feature_id = ANY(ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits']); END IF;
  RETURN p_feature_id = ANY(v_plan_features);
END;
$$;

-- Busca orçamento por token (pública)
CREATE OR REPLACE FUNCTION public.get_budget_by_token(p_token text)
RETURNS TABLE (id uuid, client_name text, client_phone text, event_type text, event_date date,
  guest_count integer, notes text, status text, global_percentage numeric, deposit_value numeric,
  subtotal numeric, additional_total numeric, final_total numeric, public_token text,
  created_at timestamptz, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.id, b.client_name, b.client_phone, b.event_type, b.event_date, b.guest_count, b.notes,
         b.status, b.global_percentage, b.deposit_value, b.subtotal, b.additional_total, b.final_total,
         b.public_token, b.created_at, b.updated_at
  FROM public.budgets b WHERE b.public_token = p_token LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_budget_by_token(text) TO anon, authenticated;

-- Busca itens de orçamento por token (pública)
CREATE OR REPLACE FUNCTION public.get_budget_items_by_token(p_token text)
RETURNS TABLE (id uuid, budget_id uuid, name text, quantity numeric, unit_label text,
  final_value numeric, category text, sort_order integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.budget_id, i.name, i.quantity, i.unit_label, i.final_value, i.category, i.sort_order
  FROM public.budget_items i JOIN public.budgets b ON b.id = i.budget_id
  WHERE b.public_token = p_token ORDER BY i.sort_order;
$$;
GRANT EXECUTE ON FUNCTION public.get_budget_items_by_token(text) TO anon, authenticated;

-- ================================================================
-- BLOCO 11 — VIEW DE TRIAL STATUS
-- ================================================================
CREATE OR REPLACE VIEW public.tenants_trial_status AS
SELECT id, name, plan_status, trial_ends_at,
  (trial_ends_at < now()) AS trial_expired,
  GREATEST(0, EXTRACT(DAY FROM (trial_ends_at - now()))::int) AS trial_days_left,
  (trial_ends_at BETWEEN now() AND now() + interval '2 days') AS expiring_soon,
  access_blocked
FROM public.tenants WHERE plan_status = 'trial';

-- ================================================================
-- BLOCO 12 — REALTIME
-- ================================================================
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.contract_signatures;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.visits;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.contracts;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.key_delivery_terms;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.event_checkouts;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ================================================================
-- BLOCO 13 — ÍNDICES DE PERFORMANCE
-- ================================================================
CREATE INDEX IF NOT EXISTS idx_tenant_members_user_id      ON public.tenant_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant_id    ON public.tenant_members(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenants_slug                ON public.tenants(slug);
CREATE INDEX IF NOT EXISTS idx_tenants_plan_id             ON public.tenants(plan_id);
CREATE INDEX IF NOT EXISTS idx_clients_tenant_id           ON public.clients(tenant_id);
CREATE INDEX IF NOT EXISTS idx_clients_user_id             ON public.clients(user_id);
CREATE INDEX IF NOT EXISTS idx_clients_phone               ON public.clients(phone);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant_id         ON public.contracts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_contracts_user_id           ON public.contracts(user_id);
CREATE INDEX IF NOT EXISTS idx_contracts_client_id         ON public.contracts(client_id);
CREATE INDEX IF NOT EXISTS idx_contracts_event_date        ON public.contracts(event_date);
CREATE INDEX IF NOT EXISTS idx_visits_tenant_id            ON public.visits(tenant_id);
CREATE INDEX IF NOT EXISTS idx_visits_user_id              ON public.visits(user_id);
CREATE INDEX IF NOT EXISTS idx_visits_visit_date           ON public.visits(visit_date);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant_id          ON public.expenses(tenant_id);
CREATE INDEX IF NOT EXISTS idx_expenses_user_id            ON public.expenses(user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_due_date           ON public.expenses(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_expenses_is_fixed           ON public.expenses(user_id, is_fixed);
CREATE INDEX IF NOT EXISTS idx_expenses_paid               ON public.expenses(user_id, paid);
CREATE INDEX IF NOT EXISTS idx_expenses_parent             ON public.expenses(parent_expense_id) WHERE parent_expense_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_tenant_id          ON public.payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_payments_contract_id        ON public.payments(contract_id);
CREATE INDEX IF NOT EXISTS idx_leads_user_id               ON public.leads(user_id);
CREATE INDEX IF NOT EXISTS idx_leads_stage                 ON public.leads(user_id, stage);
CREATE INDEX IF NOT EXISTS idx_lead_history_lead_id        ON public.lead_status_history(lead_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_msgs_lead          ON public.whatsapp_messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_budgets_user_id             ON public.budgets(user_id);
CREATE INDEX IF NOT EXISTS idx_budgets_public_token        ON public.budgets(public_token);
CREATE INDEX IF NOT EXISTS idx_budget_items_budget_id      ON public.budget_items(budget_id);
CREATE INDEX IF NOT EXISTS idx_cash_balance_user_date      ON public.cash_balance_adjustments(user_id, adjustment_date DESC);
CREATE INDEX IF NOT EXISTS idx_contract_sigs_user          ON public.contract_signatures(user_id);
CREATE INDEX IF NOT EXISTS idx_contract_sigs_contract      ON public.contract_signatures(contract_id);

-- ================================================================
-- BLOCO 14 — SYSTEM_FEATURES (sem Meta Pixel)
-- ================================================================
DELETE FROM public.system_features WHERE id = 'integration_meta_pixel';

INSERT INTO public.system_features (id, name, description, category, sort_order) VALUES
('tab_clients',               'Clientes',               'Acesso à aba de clientes',              'core', 1),
('tab_contracts',             'Contratos',              'Acesso à aba de contratos',             'core', 2),
('tab_financial',             'Financeiro',             'Acesso ao módulo financeiro',            'core', 3),
('tab_visits',                'Visitas',                'Acesso à aba de visitas',               'core', 4),
('tab_budgets',               'Orçamentos',             'Acesso à aba de orçamentos',            'core', 5),
('tab_agenda',                'Agenda',                 'Acesso à agenda de eventos',            'core', 6),
('tab_reports',               'Relatórios',             'Acesso aos relatórios',                 'core', 7),
('tab_marketing',             'Marketing',              'Acesso ao módulo de marketing',         'core', 8),
('tab_financial_ai',          'IA Financeira',          'Acesso à IA de análise financeira',     'advanced', 9),
('integration_google_calendar','Google Agenda',         'Integração com Google Agenda',          'integration', 10),
('integration_mercadopago',   'Mercado Pago',           'Integração com Mercado Pago',           'integration', 11),
('notifications_pwa',         'Notificações PWA',       'Notificações push no app',              'advanced', 12),
('notifications_email',       'Notificações Email',     'Notificações por e-mail',               'advanced', 13),
('whitelabel',                'Whitelabel',             'Logo própria nas páginas públicas',     'advanced', 14),
('custom_contract',           'Contrato personalizado', 'Template de contrato personalizado',    'advanced', 15),
('multi_user',                'Multi-usuário',          'Mais de 1 usuário por empresa',         'advanced', 16)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name, description = EXCLUDED.description,
  category = EXCLUDED.category, sort_order = EXCLUDED.sort_order;

-- ================================================================
-- BLOCO 15 — PLANOS (sem Meta Pixel)
-- ================================================================
UPDATE public.plans
SET
  feature_ids = array_remove(feature_ids, 'integration_meta_pixel'),
  features = COALESCE((SELECT jsonb_agg(f) FROM jsonb_array_elements(features) f WHERE f::text NOT ILIKE '%pixel%'), '[]')
WHERE 'integration_meta_pixel' = ANY(feature_ids) OR features::text ILIKE '%pixel%';

INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, is_default, color, description, sort_order, features) VALUES
('free','Free',0.00,ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits'],1,true,'#6B7280','Para começar a organizar seu espaço',0,'["Clientes", "Contratos", "Financeiro", "Visitas", "1 usuário"]')
ON CONFLICT DO NOTHING;

INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features) VALUES
('starter','Starter',97.00,ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda','tab_reports','notifications_email'],2,'#5B50F0','Para espaços que estão crescendo',1,'["Clientes", "Contratos", "Financeiro", "Visitas", "Orçamentos", "Agenda", "Relatórios", "2 usuários"]')
ON CONFLICT DO NOTHING;

INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features) VALUES
('pro','Pro',197.00,ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda','tab_reports','tab_marketing','tab_financial_ai','integration_google_calendar','integration_mercadopago','notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],5,'#7A5AF8','Para espaços profissionais',2,'["Tudo do Starter", "Marketing", "IA Financeira", "Google Agenda", "Mercado Pago", "Notificações PWA", "Whitelabel", "5 usuários"]')
ON CONFLICT DO NOTHING;

INSERT INTO public.plans (name, display_name, price_monthly, feature_ids, max_users_count, color, description, sort_order, features) VALUES
('enterprise','Enterprise',397.00,ARRAY['tab_clients','tab_contracts','tab_financial','tab_visits','tab_budgets','tab_agenda','tab_reports','tab_marketing','tab_financial_ai','integration_google_calendar','integration_mercadopago','notifications_pwa','notifications_email','whitelabel','custom_contract','multi_user'],999,'#0F1117','Para redes e franquias',3,'["Tudo do Pro", "Usuários ilimitados", "Suporte dedicado"]')
ON CONFLICT DO NOTHING;

-- ================================================================
-- BLOCO 16 — BACKFILL tenant_id em dados legados
-- ================================================================
UPDATE public.clients c SET tenant_id = tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = c.user_id AND tm.is_active = true AND c.tenant_id IS NULL;
UPDATE public.contracts c SET tenant_id = tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = c.user_id AND tm.is_active = true AND c.tenant_id IS NULL;
UPDATE public.visits v SET tenant_id = tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = v.user_id AND tm.is_active = true AND v.tenant_id IS NULL;
UPDATE public.expenses e SET tenant_id = tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = e.user_id AND tm.is_active = true AND e.tenant_id IS NULL;
UPDATE public.manual_entries me SET tenant_id = tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = me.user_id AND tm.is_active = true AND me.tenant_id IS NULL;
UPDATE public.payments p SET tenant_id = tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = p.user_id AND tm.is_active = true AND p.tenant_id IS NULL;
UPDATE public.documents d SET tenant_id = tm.tenant_id FROM public.tenant_members tm WHERE tm.user_id = d.user_id AND tm.is_active = true AND d.tenant_id IS NULL;

-- ================================================================
-- BLOCO 17 — REALTIME: restringir ao authenticated
-- ================================================================
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users can read realtime messages"  ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated users can write realtime messages" ON realtime.messages;
CREATE POLICY "Authenticated users can read realtime messages"  ON realtime.messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can write realtime messages" ON realtime.messages FOR INSERT TO authenticated WITH CHECK (true);

-- ================================================================
SELECT 'FestCore CRM — schema_completo.sql aplicado com sucesso! 🎉' AS resultado;
-- ================================================================
