-- add-tenant-id.sql
-- Adiciona a coluna tenant_id nas tabelas que estavam causando Erro 400 no painel

ALTER TABLE IF EXISTS employees ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id);
ALTER TABLE IF EXISTS employee_payments ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id);
ALTER TABLE IF EXISTS daily_whatsapp_contacts ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id);

-- Cria os índices para performance
CREATE INDEX IF NOT EXISTS idx_employees_tenant ON employees(tenant_id);
CREATE INDEX IF NOT EXISTS idx_employee_payments_tenant ON employee_payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_daily_whatsapp_contacts_tenant ON daily_whatsapp_contacts(tenant_id);
