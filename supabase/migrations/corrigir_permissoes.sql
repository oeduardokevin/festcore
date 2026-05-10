-- ==========================================
-- SCRIPT DE CORREÇÃO DE PERMISSÕES DO SUPABASE
-- ==========================================

-- Garante que os papéis do Supabase podem usar o schema public
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;

-- Dá permissão em todas as tabelas atuais para os papéis da API
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, anon, authenticated, service_role;

-- Dá permissão em todas as rotinas e sequências (IDs automáticos)
GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, anon, authenticated, service_role;

-- Garante que as PRÓXIMAS tabelas criadas também terão permissão
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, anon, authenticated, service_role;
