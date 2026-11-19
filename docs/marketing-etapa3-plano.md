# Etapa 3 — Departamento de marketing, Meta Ads e Diretor de crescimento

Análise de viabilidade e plano (16/11/2026). Situação atualizada em 19/11 no fim do documento.

## 1. Faz sentido para o FestCore?

**Sim, e no momento certo — desde que a ordem seja: medir antes de gastar.** Hoje o FestCore tem 1 empresa em teste e poucas visitas na landing. Isso significa que, nas primeiras semanas, quase todos os números de marketing vão mostrar zero ou "não calculável". O valor da etapa não está no painel bonito agora, e sim em garantir que, quando a primeira campanha rodar, cada real gasto fique ligado a visitante → cadastro → teste → assinatura → pagamento. Sem isso, o CAC por campanha nunca poderá ser calculado de verdade.

## 2. O que já existe e será reaproveitado

| Já existe | Como entra na Etapa 3 |
|---|---|
| Medição própria do site (`track.ts`, `site_sessions`, `site_events`, `landing_metrics`) com visitante anônimo e origem (utm_source/medium/campaign) | Vira a base do rastreamento. Falta guardar `utm_content`, `utm_term`, `fbclid`, ids de campanha/conjunto/anúncio e padronizar os nomes de evento |
| `attribution.ts`: primeiro toque guardado no navegador e enviado no cadastro (`signup_attribution`) | Passa a ser gravado numa tabela própria ligada à empresa, com primeiro toque **e** último toque não direto |
| Webhook da Stripe e `hq_subscription_events` (ativação, churn, reativação) | Dão os eventos `subscription_created/paid/renewed/cancelled` do lado do servidor — sem depender do navegador |
| `hq_expenses` com categoria "Tráfego pago" e canal | Recebe os gastos do Meta Ads automaticamente, sem duplicar |
| `hq_metrics` (fonte única) | Ganha o bloco `marketing` (gasto, CPL, custo por cadastro/teste, CAC por campanha, ROAS, MRR adquirido) |
| Fila de aprovação (`hq_action_requests`) | Vira também a "Aprovações de marketing", com campos próprios (atual × proposto, impacto, riscos) |
| Agentes CMO, Gestor de tráfego e Diretor de conteúdo (já criados, sem dados próprios) | Recebem as ferramentas de marketing; o CEO Copilot e o CFO passam a consultar os mesmos números |
| `pg_cron` + função `hq-copilot` + controle de custo de IA | Base das rotinas automáticas (diária, semanal, mensal) e do custo por relatório |
| Função `meta-conversion` (API de Conversões para o site de cada espaço) | Modelo para a API de Conversões da landing do próprio FestCore |
| Simulador de caixa (Financeiro → Projeções) | Base do "quanto posso investir com segurança" |

## 3. Integração com a Meta — o que a documentação oficial diz

- Para ler relatórios basta `ads_read`; para criar/alterar/pausar, `ads_management`. `business_management` só se for gerenciar ativos do Business Manager.
- **Conta de anúncios própria não exige App Review:** se o app só gerencia a sua conta, o acesso padrão a `ads_read`/`ads_management` é suficiente; acesso avançado só para contas de terceiros. O FestCore só vai ler a conta do próprio FestCore → sem revisão no início.
- Limite de chamadas no acesso padrão é menor, mas para 1 conta sincronizando a cada 1–3 h é suficiente.

**Como conectar (recomendado):** botão "Conectar Meta" com o login oficial da Meta (Facebook Login for Business) → escolher Business Manager → escolher a conta de anúncios. O token fica só no servidor (tabela sem acesso pelo navegador, como já é feito com o Mercado Pago). Alternativa ainda mais estável: token de **usuário do sistema** do Business Manager (não expira). A tela mostra os estados: não conectado, aguardando autorização, conectado, sincronizando, sincronizado, erro, token expirado, permissão insuficiente.

**O que você vai precisar fornecer:** um app da Meta do tipo Empresa com o produto Marketing API (App ID e App Secret como segredos no Supabase), ser administrador da conta de anúncios e o **ID do Pixel** do FestCore (pendência antiga, lembrete 7).

## 4. Pontos importantes da proposta (ChatGPT) que entram no plano

1. **Otimizar pelo custo por cliente pagante, não pelo custo por lead.** Um anúncio com lead barato e zero assinante destrói o caixa. No futuro, otimizar pelo LTV.
2. **Painel de atribuição por campanha** (investimento, visitantes, testes, assinaturas pagas, CAC por campanha e CAC geral), deixando claro o modelo de atribuição e que a atribuição precisa ser validada.
3. **Dois modelos de atribuição:** primeiro contato e último contato não direto. Números da Meta (janelas da própria Meta) e números do FestCore aparecem **separados**, com a explicação da diferença.
4. **Gasto do Meta Ads vai sozinho para o Financeiro**, categoria "Marketing — Tráfego Pago" (Meta / Google / outras), sem duplicar, com conta, campanha e data. Separar **gasto informado pela plataforma** de **valor cobrado no cartão** (reconciliar quando houver acesso à cobrança).
5. **Rotinas:** sincronizar a cada 1–3 h (respeitando limites); análise diária de gastos, conversões e anomalias; comparação semanal com otimizações; reunião mensal (CAC, ROI, MRR adquirido, plano). Alerta imediato em anomalia.
6. **Três níveis de autonomia:** análise (livre), preparação (fila de aprovação), execução (só com aprovação ou regra configurada). **Execução financeira automática começa desligada.** Regras de proteção: orçamento diário/mensal máximo, limite por campanha, CAC e CPL máximos, limite de aumento, horários, campanhas autorizadas. Sem decisão automática com dados incompletos, gasto anormal ou sincronização falha.
7. **Orçamento de anúncios pelo caixa projetado**, não pelo saldo: considerar hospedagem, APIs, impostos, atendimento e demais compromissos.
8. **Funil com diagnóstico:** muitos cliques e poucas visitas → rastreamento/carregamento; muitas visitas e poucos cadastros → landing/oferta; muitos testes e poucas assinaturas → ativação/demonstração; assinaturas com cancelamento → qualidade da aquisição.
9. **Marketing + Comercial juntos:** qualidade do lead (Campanha A: 100 leads → 2 clientes; Campanha B: 35 → 7).
10. **Biblioteca de criativos e testes A/B** com hipótese, variável, critério de sucesso e sem declarar vencedor com amostra pequena.
11. **Posicionamento:** "Seu espaço de eventos com site próprio, reservas online e gestão completa em um único sistema." Fases: validação → conversão → escala, com o agente avaliando antes de recomendar a mudança de fase.
12. **Custo dos próprios agentes:** execuções, tokens, modelo, custo, tempo, erros, custo por relatório e por campanha preparada, com limites e alertas.
13. **Critério de pronto:** só é concluído com conta real conectada, campanhas e gastos reais sincronizados, eventos de conversão funcionando e despesas no financeiro sem duplicidade.

## 5. Plano em sub-etapas

| | Entrega | Depende de você? |
|---|---|---|
| **3A — Rastreamento e atribuição** | Eventos padronizados (page_view, landing_page_view, view_pricing, click_cta, sign_up iniciado/concluído, trial_started, checkout_started, subscription_created/paid/renewed/cancelled — os de assinatura gerados no servidor); guardar utm_content/term, fbclid, gclid e ids de campanha/conjunto/anúncio; histórico de toques por visitante e ligação visitante → empresa no cadastro; primeiro toque e último não direto; Pixel + API de Conversões na landing com o mesmo `event_id` (sem contar duas vezes); respeito à LGPD (aviso de cookies/consentimento para o Pixel). | Só o ID do Pixel (o resto funciona sem) |
| **3B — Contas de anúncios e sincronização Meta (somente leitura)** | Tela "Contas de anúncios", login oficial da Meta, escolha do Business Manager e da conta, várias contas no futuro; sincronização de conta, campanhas, conjuntos, anúncios e insights diários a cada 1–3 h (incremental, com retentativas e registro de falhas); data e hora da última sincronização; gasto diário → Financeiro sem duplicar. | App da Meta (App ID/Secret) e acesso de admin à conta de anúncios |
| **3C — Dashboard de marketing e painel de atribuição** | Investimentos (hoje, 7 dias, mês, acumulado, por campanha/anúncio/plataforma), aquisição, rentabilidade (CPL, custo por cadastro e por teste, CAC, ROAS, receita e MRR adquirido, payback), taxas entre etapas com diagnóstico automático, comparação de períodos, **painel de atribuição por campanha** e "quanto posso investir com segurança" pelo caixa projetado. | Não |
| **3D — Diretor de crescimento, aprovações e rotinas** | CMO e Gestor de tráfego com ferramentas sobre os dados reais; aba "Aprovações de marketing" (ação, campanha, justificativa, atual × proposto, resultado esperado, riscos, impacto); regras de proteção (execução desligada); rotinas diária/semanal/mensal no servidor com resumo, relatório e reunião mensal; alertas de anomalia; custo por rotina/relatório. | Não |
| **3E — Criativos e testes A/B** | Biblioteca com imagens, vídeos, roteiros e textos (ligada ao anúncio da Meta pelo id), métricas até assinatura e CAC; testes A/B com hipótese e critério; Diretor de conteúdo analisando ganchos, argumentos, formatos e CTAs. | Não |
| **3F — depois** | Execução autorizada na Meta (publicar, pausar, orçamento) por aprovação ou regra; Google Ads (exige developer token aprovado pelo Google), GA4 e Search Console. | Aprovações externas |

**Ordem recomendada:** 3A → 3B → 3C → 3D → 3E → 3F. A 3A vem primeiro porque não depende de nada externo e precisa estar rodando antes de qualquer verba.

**Custos estimados:** APIs da Meta sem custo; rotinas dos agentes ~US$ 0,01–0,05 por dia com `gpt-4o-mini` (dentro do limite diário já configurado).

## 6. Etapas que continuam pendentes depois da Etapa 3

- **Etapa 4 — Multiagentes completos:** CMO (estratégia), Customer Success (sinais de uso e churn), Consultor de produto, Diretor de conteúdo completo, Analista de mercado com relatórios periódicos.
- **Etapa 5 — Automação e escala:** agente executor no computador (híbrido com o app Claude, pasta autorizada), relatórios automáticos, reunião executiva semanal, alertas inteligentes, projeções.
- **Missão comercial adiada:** pesquisa dos 100 espaços em Minas Gerais (adiada pelo CEO em 16/11 por consumo de tokens).

## 7. Situação (19/11/2026)

- **3A — feita em parte (outro chat, 16/11):** Pixel `2086619251973167` só na apresentação, com aviso de cookies; API de Conversões (`fc-capi`) com o mesmo `event_id`; StartTrial no cadastro; domínio verificado; campanha "Teste grátis 7 dias" em rascunho (conta act_1183871157633383). **Falta da 3A** (fazer no começo da 3C): guardar `utm_content`/`utm_term`/`fbclid`/ids de anúncio na medição própria, histórico de toques, ligação visitante → empresa no servidor, primeiro toque e último não direto, eventos de assinatura padronizados. Pendente do Eduardo: segredo `META_CAPI_TOKEN`.
- **3B — construída (branch `central-marketing`), aguardando autorização para aplicar no banco e publicar:** tabelas `hq_ad_*` (token só no servidor), função `hq-meta` (login oficial da Meta ou token de usuário do sistema; escolha de portfólio/conta; sincronização incremental de conta, campanhas, conjuntos, anúncios e métricas diárias com retentativas e estados), sincronização automática a cada 2 h, gasto diário por campanha → despesa "Marketing — Tráfego Pago (Meta Ads)" sem duplicar (valor informado pela Meta), tela Marketing (Contas de anúncios, Campanhas, Conjuntos e anúncios, comparação, última sincronização). Testes: banco numa cópia local (sem duplicar, só atualiza quando muda), build e tela com dados de exemplo. **Não testado com a conta real** (precisa da autorização e das credenciais).
- **Credenciais da Meta (escolher um):** `META_APP_ID` + `META_APP_SECRET` (login oficial; URL de retorno `https://rpaqfkwyzhekumpqmtfd.supabase.co/functions/v1/hq-meta`) **ou** `META_SYSTEM_TOKEN` (usuário do sistema com `ads_read` na conta "FestCore - Anúncios"; não expira). Opcional: `META_GRAPH_VERSION` (padrão v25.0).
- Próximas: 3C (com o restante da 3A) → 3D → 3E → 3F; depois Etapas 4 e 5 e a pesquisa dos 100 espaços.
