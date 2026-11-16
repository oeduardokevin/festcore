# Central do CEO — análise, arquitetura e roteiro

Atualizado em 16/11/2026. Etapa 1 (fundamentos) construída; banco e função de IA aguardando aplicação autorizada.

## 1. Como estava a área administrativa

- `/admin` (só `platform_admins`), arquivo `src/pages/AdminPanel.tsx`, menu lateral em ícones (abre ao passar o mouse) e barra flutuante no celular.
- Abas existentes: Visão geral (MRR simples calculado no navegador, recebido no mês, testes, conversão), Métricas do site (`landing_metrics`), Empresas, Mapa, Suporte, Pagamentos, Planos, Configurações (Stripe).
- Não havia: despesas da empresa FestCore, caixa, metas, CAC, churn, LTV, memória, agentes, aprovações ou custo de IA.

## 2. O que foi reaproveitado

- Visual Finora (`fc-tile`, `PillTabs`, `Sheet`, `Money`, esconder valores, tema claro/escuro) e o shell do admin (menu, topo, barra do celular).
- Dados: `tenants` (situação, plano, ciclo, método, vencimentos), `plans` (preços), `billing_events` (pagamentos Stripe/Pix), `billing_refunds`, `site_sessions` (visitantes da landing).
- Padrão de IA do `festcore-advisor` (ferramentas que leem dados reais, respostas em NDJSON).
- `is_platform_admin()` para todas as permissões; `pg_cron` para a conciliação diária.

## 3. Dados que já existem no banco (16/11)

| Dado | Situação real |
|---|---|
| Empresas | 1 (em teste grátis) |
| Pagamentos de assinatura (`billing_events`) | 0 |
| Reembolsos | 0 |
| Sessões da landing | 7 |
| Uso de IA dos espaços (`ai_usage`) | 0 |

Ou seja: hoje MRR, churn, CAC e LTV são zero ou não calculáveis — e a central mostra exatamente isso, com o motivo.

## 4. Indicadores calculáveis já

MRR, ARR, ARPU, assinantes ativos, em teste, inadimplentes, novos pagantes, cancelados, crescimento líquido, receita recebida, receita por plano, visitantes da landing, testes iniciados, conversão visitante→cadastro e teste→pagante, clientes em risco (pagamento falho, Pix vencendo, teste acabando). Com despesas lançadas: resultado, margens, CAC, payback, ponto de equilíbrio, caixa.

## 5. O que ainda precisa ser coletado

- **Despesas** da empresa (Vercel, Supabase, domínio, OpenAI, ferramentas, tráfego) e **saldo inicial do caixa** — telas prontas em Financeiro.
- **Leads qualificados e demonstrações** — entram com o funil comercial (Etapa 2).
- **Atribuição por canal** (receita por anúncio, ROAS) — depende das integrações de anúncios (Etapa 3).
- **Uso do sistema por cliente** (último acesso, configuração feita) para o Customer Success — Etapa 4.
- Dados de mercado (CNAE etc.) — estão na memória marcados como **estimativa não validada**.

## 6. Integrações

| Integração | Situação | Observação |
|---|---|---|
| Stripe | ✅ conectada | pagamentos já alimentam receita e eventos de assinatura |
| OpenAI | ⚠️ falta `OPENAI_API_KEY` | sem ela os agentes respondem "IA não ativada"; o resto da central funciona |
| Meta Ads (Marketing API) | ❌ | precisa de app Meta + token de sistema com `ads_read`; leitura é gratuita |
| Google Ads API | ❌ | precisa de developer token aprovado pelo Google (pode levar dias) |
| GA4 Data API | ❌ | conta de serviço com acesso de leitura à propriedade |
| Search Console API | ❌ | conta de serviço adicionada como usuário da propriedade |
| Geração de imagem/vídeo | ❌ | não prometido na interface até existir ferramenta conectada |

Todas as credenciais vão para os segredos do Supabase (nunca no navegador).

## 7. Agentes possíveis com a infraestrutura atual

- **Agora (Etapa 1):** CEO Copilot (com delegação), CFO — usam indicadores, despesas, metas, tarefas, memória e fila de aprovação.
- **Base pronta, completos depois:** Diretor comercial (Etapa 2, precisa do funil), Gestor de tráfego e Diretor de conteúdo (Etapa 3, precisam das integrações), CMO, Analista de mercado, Customer Success e Consultor de produto (Etapa 4). Já conversam e planejam com o contexto compartilhado, mas sem dados próprios dos departamentos.

## 8. Recursos que exigem serviços externos

OpenAI (agentes), Meta/Google (anúncios e analytics), pesquisa web com fontes e datas para o Analista de mercado (API de busca), geração de imagem/vídeo, envio de WhatsApp/e-mail (só com aprovação).

## 9. Custos estimados (referência; conferir preços atuais)

| Item | Estimativa |
|---|---|
| Agentes com `gpt-4o-mini` (US$ 0,15 / 0,60 por milhão de tokens) | ~US$ 0,004 por pergunta simples; ~US$ 0,015 quando o CEO Copilot consulta 3 especialistas. 30 perguntas/dia ≈ US$ 5–15/mês |
| Mesmos agentes com `gpt-4.1` | ~13× mais caro |
| Limite de segurança | US$ 2/dia por padrão (Agentes → Custos e limites) |
| APIs Meta Ads, GA4, Search Console, Google Ads | sem custo de uso (Google Ads exige aprovação) |
| Supabase / Vercel | sem mudança de plano para esta etapa |

O custo de cada chamada é gravado em `hq_ai_usage` (agente, tokens, US$) e aparece na operação como "Custo de IA".

## 10. Riscos técnicos

1. **Divergência de números** → resolvido com a função única `hq_metrics`; painel, CFO e Copilot leem a mesma coisa.
2. **Histórico de MRR** → antes não existia; agora `hq_subscription_events` (gatilho em `tenants` + conciliação diária). O histórico começa a contar a partir da instalação; antes disso só há o ponto de partida.
3. **Vencimentos por tempo** (Pix não renovado) não disparam gatilho → `hq_reconcile()` diário e a cada abertura da central.
4. **Gatilho em `tenants`** poderia atrapalhar o webhook da Stripe → o gatilho captura qualquer erro e nunca bloqueia a gravação.
5. **IA executando ações** → os agentes não têm ferramenta de execução externa; só criam pedidos em `hq_action_requests`.
6. **Custo de IA descontrolado** → limite diário + registro por chamada.
7. **Mistura de dados** → tabelas `hq_*` separadas, RLS só para admin da plataforma; nenhum espaço cliente lê nada disso.
8. **Amostra pequena** → taxas com poucos dados (ex.: 100% de conversão com 1 empresa) são reais, mas estatisticamente fracas; o planejador mostra a origem de cada taxa.

## Arquitetura implementada (Etapa 1)

```
tenants ──gatilho──▶ hq_subscription_events ─┐
billing_events / billing_refunds ────────────┤
site_sessions (landing) ─────────────────────┼─▶ hq_metrics(de, até)  ◀── painel (Comando, Financeiro, Metas)
hq_expenses / hq_recurring_expenses ─────────┤                         ◀── hq-copilot (CEO Copilot + especialistas)
hq_revenue_entries / hq_settings ────────────┘
hq_goals · hq_tasks · hq_memory · hq_action_requests · hq_conversations/messages · hq_ai_usage · hq_audit_log
```

- Migration: `supabase/migrations/20260519000000_festcore_central_ceo.sql` (idempotente, só cria objetos; testada duas vezes seguidas num Postgres local).
- Função: `supabase/functions/hq-copilot` (NDJSON; ferramentas: indicadores, despesas, metas, plano_de_meta, criar_tarefa, registrar_memoria, pedir_aprovacao, consultar_especialista).
- Telas: `src/pages/admin/hq/{CommandCenter,Finance,Goals,Agents}.tsx`, peças em `src/components/hq/ui.tsx`, regras e fórmulas em `src/lib/hq.ts` (testes em `src/test/hq.test.ts`).
- Navegação: grupo **Central do CEO** no topo do menu do admin (Comando, Financeiro, Metas, Agentes). A Central de comando passa a ser a primeira tela do `/admin`. No celular: Comando, Financeiro, Agentes, Suporte e Mais.

### Fórmulas (as mesmas no banco e nas explicações da tela)

- MRR = soma do valor mensal normalizado dos pagantes ativos (anual ÷ 12). ARR = MRR × 12. ARPU = MRR ÷ pagantes.
- Churn de clientes = cancelados no período ÷ pagantes no início × 100. Churn de receita = (MRR perdido + reduções) ÷ MRR inicial × 100.
- CAC = despesas das categorias de aquisição no período ÷ novos pagantes no período (também por canal).
- Receita líquida = recebido − reembolsos − impostos e taxas. Margem bruta = (líquida − custos diretos) ÷ líquida. Margem de contribuição = (líquida − variáveis) ÷ líquida.
- Permanência = 1 ÷ churn mensal (churn do período convertido a 30 dias). LTV = ARPU × margem bruta × permanência; versão por churn = ARPU × margem bruta ÷ churn mensal. Churn zero → "não calculável" (não infinito).
- Payback = CAC ÷ (ARPU × margem bruta). Ponto de equilíbrio = custos fixos ÷ margem de contribuição. Resultado operacional = recebido − reembolsos − despesas.

## Agente executor no computador — comparação

| | A. Só dentro do CRM | B. Agente local próprio (script/serviço) | C. Híbrido com o app Claude no computador (recomendado) |
|---|---|---|---|
| O que faz | analisa, planeja, cria tarefas | mexe em arquivos, planilhas, editores | CRM decide e aprova; o Claude no computador executa tarefas aprovadas numa pasta autorizada |
| Segurança | alta | depende do que for programado; risco de chave de serviço na máquina | acesso só às pastas que você liberar, confirmação antes de ações externas |
| Custo | só IA por uso | desenvolvimento + manutenção contínua | o plano do Claude que você já usa |
| Manutenção | baixa | alta (atualizações, SO, credenciais) | baixa |

**Recomendação (Etapa 5):** C. Uma pasta "FestCore Marketing" liberada no app; uma função `hq-executor` com token próprio por aparelho que só **lê tarefas aprovadas** e **grava o resultado** (nunca a chave de serviço do Supabase no computador); tudo registrado em `hq_audit_log`. Nada de acesso irrestrito ao computador ou às contas.

## Roteiro com prioridades

**P0 — Etapa 1 (construída nesta entrega)**
- Central de comando (visão executiva, leitura automática, filtros de período, comparação com o período anterior, explicação de cada indicador).
- Financeiro: despesas (categorias configuráveis, fornecedores, vencimento, comprovante privado, recorrentes), outras receitas (contratada/faturada/recebida), DRE simplificada, indicadores com fórmula, fluxo de caixa, contas a pagar/receber, fôlego, simulador 3/6/12 meses com 3 cenários.
- Metas (semana, mês, trimestre, ano, marcos de clientes) com progresso real e plano de execução que vira tarefas.
- CEO Copilot com delegação aos especialistas, memória empresarial, tarefas, fila de aprovação, custo e limite de IA, auditoria.

**P1 — Etapa 2: crescimento comercial** — prospecção dos 100 espaços de MG (cadastro com fonte e data, classificação "sistema identificado / não identificado publicamente / …", pontuação 0–100), funil de 12 etapas, mensagens de WhatsApp/e-mail redigidas pela IA e enviadas só com aprovação, CAC e conversão por etapa, relatórios comerciais.

**P2 — Etapa 3: marketing** — integrações Meta Ads, GA4, Search Console, Google Ads (leitura primeiro), dashboard de campanhas, gestor de tráfego com dados reais, estúdio de conteúdo e calendário editorial.

**P3 — Etapas 4 e 5** — Customer Success com sinais de uso, analista de mercado com pesquisa datada, consultor de produto, reunião executiva semanal automática (agendada), relatórios mensais/trimestrais, alertas no celular, agente executor local.

## Situação (16/11, 08h50)

- ✅ Banco aplicado em produção (tabelas `hq_*`, gatilho, `hq_metrics`, conciliação diária `festcore-central-diaria`). Conferido: não admin não enxerga nenhuma linha; os números reais batem (1 empresa em teste, MRR 0).
- ✅ Função `hq-copilot` publicada (v1). `GET` responde `ai_configured: true` — a chave da OpenAI está no Supabase.
- ✅ Branch `central-ceo` juntada na `main` (commit `2e8b802`), em cima da Etapa T. Build e testes passaram.
- Pendente (Eduardo): fazer a primeira pergunta ao CEO Copilot no ar (confirma IA de ponta a ponta), lançar as despesas recorrentes e o saldo inicial do caixa.

## Etapa 2 — comercial e agentes (16/11, publicada)

- Banco: `hq_prospects` (espaços com fonte, classificação, pontuação 0–100, 12 etapas), `hq_prospect_events` (histórico automático), `hq_research` (pesquisas com links e data). `hq_metrics` agora traz `sales` (funil, por cidade/tipo, alto potencial, follow-ups vencidos, conversões) e preenche leads/demonstrações. Migração `20260519900000_festcore_central_comercial.sql`.
- Agentes: **Diretor comercial** (listar/salvar espaços, mover no funil, escrever abordagem → fila de aprovação, pesquisar na internet) e **Analista de mercado** (pesquisa na internet com fontes e data, pesquisas salvas). CEO Copilot, CFO e CMO enxergam o funil. `hq-copilot` v2.
- Tela **Comercial**: funil em colunas ou lista, filtros, indicadores, ficha com pontuação sugerida (regras visíveis), histórico e "Escrever abordagem com IA"; aba **Pesquisas de mercado**.
- Mensagens nunca saem sozinhas: aprovada, a fila mostra o botão que abre o WhatsApp/e-mail com o texto para o CEO enviar.
- Custo da pesquisa na internet: tokens + ~US$ 0,025 por busca (ajustável no segredo `HQ_WEB_SEARCH_USD`), registrado em `hq_ai_usage`.
- Não feito por decisão do CEO: pesquisa dos 100 espaços de MG.
