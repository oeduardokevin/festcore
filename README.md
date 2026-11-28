# FestCore — CRM SaaS Multiempresa para Espaços de Festas

Plataforma SaaS multiempresa (multi-tenant) para gestão de espaços de festas e eventos: agenda de visitas e reservas, CRM de clientes, contratos, financeiro, cobrança recorrente e portal de autoatendimento para cada empresa cliente.

## Funcionalidades

- **Multiempresa (multi-tenant)** — cada cliente do SaaS opera com seus próprios dados isolados
- **CRM de clientes** com funil de visitas e negociações
- **Agenda** de visitas e eventos
- **Financeiro** com cobrança recorrente (billing) e relatórios
- **Portal público** por empresa (site + formulário de contato/reserva)
- **Onboarding** guiado para novas empresas assinantes
- **PWA** — instalável, funciona como aplicativo
- **Central de suporte** integrada
- Área administrativa própria (HQ) para gestão do SaaS como um todo

## Stack técnica

| Camada | Tecnologia |
|---|---|
| Frontend | React + TypeScript + Vite |
| UI | Tailwind CSS + shadcn/ui |
| Backend / Banco de dados | Supabase (Postgres, Auth, RLS) |
| Deploy | Vercel |
| Testes | Vitest + Playwright (E2E) |

## Estrutura do projeto

```
src/
  components/
    admin/        componentes do painel por empresa
    hq/            painel interno de gestão do SaaS
    billing/       cobrança e assinaturas
    financial/      módulo financeiro
    agenda/         agenda de visitas e eventos
    clients/        CRM de clientes
    onboarding/     fluxo de ativação de novas empresas
    support/        central de suporte
    public/, site/  páginas públicas por empresa
  pages/            roteamento (admin, landing, público, legal)
  integrations/supabase/  cliente e tipos gerados do Supabase
  contexts/, hooks/, lib/ estado global, hooks e regras de negócio
supabase/           schema e políticas de segurança (RLS) versionados
```

## Rodando localmente

Pré-requisitos: Node.js 18+ e um projeto [Supabase](https://supabase.com).

```bash
npm install
cp .env.example .env.local   # preencha com as credenciais do seu projeto Supabase
npm run dev
```

| Comando | Descrição |
|---|---|
| `npm run dev` | ambiente de desenvolvimento |
| `npm run build` | build de produção |
| `npm run lint` | lint do código |
| `npm run test` | testes unitários (Vitest) |

## Segurança

Isolamento entre empresas e controle de acesso aplicados via Row Level Security diretamente no banco de dados Postgres, não apenas no frontend.

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](./LICENSE).

---

Desenvolvido por **Eduardo Kevin** — [GitHub](https://github.com/oeduardokevin)
