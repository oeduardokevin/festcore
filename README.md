# FestCore — Multi-tenant SaaS CRM for Event Venues

Multi-tenant SaaS platform to run party and event venues: visit and booking schedule, client CRM, contracts, finance, recurring billing and a self-service portal for every customer company.

🔗 Live at **[festcore.com.br](https://festcore.com.br)**

## Features

- **Multi-tenant**: every SaaS customer works with its own isolated data
- **Client CRM** with a visits and negotiation pipeline
- **Scheduling** for visits and events
- **Finance** with recurring billing and reports
- **Public portal** per company (website + contact/booking form)
- **Guided onboarding** for new subscriber companies
- **PWA**: installable, works like a native app
- **Built-in support center**
- Internal admin area (HQ) to manage the whole SaaS

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript + Vite |
| UI | Tailwind CSS + shadcn/ui |
| Backend / Database | Supabase (Postgres, Auth, RLS) |
| Deploy | Vercel |
| Tests | Vitest + Playwright (E2E) |

## Project structure

```
src/
  components/
    admin/          per-company dashboard components
    hq/             internal SaaS management panel
    billing/        billing and subscriptions
    financial/      finance module
    agenda/         visits and events schedule
    clients/        client CRM
    onboarding/     new company activation flow
    support/        support center
    public/, site/  public pages per company
  pages/            routing (admin, landing, public, legal)
  integrations/supabase/  Supabase client and generated types
  contexts/, hooks/, lib/ global state, hooks and business rules
supabase/           versioned schema and security policies (RLS)
```

## Running locally

Requirements: Node.js 18+ and a [Supabase](https://supabase.com) project.

```bash
npm install
cp .env.example .env.local   # fill in your Supabase project credentials
npm run dev
```

| Command | Description |
|---|---|
| `npm run dev` | development server |
| `npm run build` | production build |
| `npm run lint` | code linting |
| `npm run test` | unit tests (Vitest) |

## Security

Tenant isolation and access control are enforced with Row Level Security directly in the Postgres database, not only in the frontend.

## License

Distributed under the MIT License. See [LICENSE](./LICENSE).

---

Built by **Eduardo Kevin** (oeduardokvn) · [Portfolio](https://oeduardokvn.vercel.app) · [GitHub](https://github.com/oeduardokevin) · [LinkedIn](https://www.linkedin.com/in/eduardo-kevin/)
