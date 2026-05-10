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
