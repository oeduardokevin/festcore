-- fix-rls.sql
-- Este script corrige a política de segurança (RLS) da tabela tenants
-- Permitindo que o dono (owner) da conta consiga atualizar as configurações da empresa

-- 1. Remove políticas antigas conflitantes de UPDATE (se existirem)
DROP POLICY IF EXISTS "Usuários podem atualizar seus próprios tenants" ON tenants;
DROP POLICY IF EXISTS "Enable update for users based on email" ON tenants;
DROP POLICY IF EXISTS "Tenants update policy" ON tenants;
DROP POLICY IF EXISTS "tenant_members_update_tenant" ON tenants;
DROP POLICY IF EXISTS "Owners can update their tenants" ON tenants;

-- 2. Cria a política correta vinculando a tabela tenants à tabela tenant_members
CREATE POLICY "Owners can update their tenants"
ON tenants
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM tenant_members
    WHERE tenant_members.tenant_id = tenants.id
      AND tenant_members.user_id = auth.uid()
      AND tenant_members.role = 'owner'
  )
);
