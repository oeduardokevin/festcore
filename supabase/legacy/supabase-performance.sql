-- supabase-performance.sql
-- Este arquivo contem as recomendações de INDEX para melhorar a performance das queries
-- Otimização focada no isolamento por company_id / tenant_id e em ordenações comuns.

-- 1. Index para isolamento SaaS (Múltiplas Empresas)
-- Todos os select(), update() e delete() utilizam o tenant_id como filtro primário.
CREATE INDEX IF NOT EXISTS idx_clients_tenant_id ON clients(tenant_id);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant_id ON contracts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_visits_tenant_id ON visits(tenant_id);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant_id ON expenses(tenant_id);
CREATE INDEX IF NOT EXISTS idx_company_settings_tenant_id ON company_settings(tenant_id);

-- 2. Index Composto (Filtro por tenant + Order By created_at)
-- Ideal para as queries do formato: .eq("tenant_id", id).order("created_at", { ascending: false })
CREATE INDEX IF NOT EXISTS idx_clients_tenant_created ON clients(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant_created ON contracts(tenant_id, created_at DESC);

-- 3. Index para Consultas Específicas
-- Para dashboard que busca status específico de contrato:
CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(tenant_id, status);

-- Para a agenda (busca por data do evento):
CREATE INDEX IF NOT EXISTS idx_contracts_event_date ON contracts(tenant_id, event_date);
CREATE INDEX IF NOT EXISTS idx_visits_visit_date ON visits(tenant_id, visit_date);

-- Para relações entre tabelas (Joins internos no Supabase ou Foreign Keys lookup)
CREATE INDEX IF NOT EXISTS idx_contracts_client_id ON contracts(client_id);
CREATE INDEX IF NOT EXISTS idx_visits_client_id ON visits(client_id);

-- 4. Index para Auth e Tenant Members
-- Quando o usuário faz login, o TenantContext busca em tenant_members por user_id e is_active
CREATE INDEX IF NOT EXISTS idx_tenant_members_user_active ON tenant_members(user_id, is_active);

-- FIM. Executar no SQL Editor do Supabase.
