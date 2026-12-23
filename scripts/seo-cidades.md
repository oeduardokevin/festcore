# Fila de páginas por cidade (SEO local)

Começa só depois que a fila de `scripts/seo-backlog.md` acabar. A tarefa diária pega a primeira cidade `[ ]`,
pesquisa, escreve e publica, e marca `[x] AAAA-MM-DD`. Se não houver conteúdo próprio suficiente, marca `[-]` e pula.

## Por que tanto cuidado
O Google pune "doorway pages": várias páginas quase iguais que só trocam o nome da cidade para pegar buscas locais.
Para não correr esse risco:
- **Ritmo:** no máximo 1 página de cidade por dia (o total do dia, somando outras páginas, nunca passa de 2).
- **Conteúdo próprio de verdade em cada cidade**, tirado de pesquisa na web feita no dia (fontes oficiais de preferência: prefeitura, governo do estado, IBGE). Nunca inventar. Exemplos do que pode entrar:
  - em que região/estado fica e cidades vizinhas atendidas na mesma região;
  - feriados municipais (data e nome, conferidos no site da prefeitura ou em lei municipal) e o que isso muda na agenda e no preço;
  - festas e épocas fortes da região (ex.: festas juninas no Nordeste), só se forem fatos conhecidos e verificáveis;
  - onde pedir alvará e informações de funcionamento (nome do órgão da prefeitura, sem inventar link ou procedimento);
  - perfil de festas comuns na cidade, só se houver fonte;
  - espaços que usam o FestCore na cidade (só os que existem de verdade e com site público ativo).
- Pelo menos 3 seções com informação local única; o resto pode explicar o FestCore com texto escrito para aquela cidade (não copiar parágrafos de outra página de cidade).
- **Nada de números inventados** (população, quantidade de salões, preços médios) — só com fonte, e citando a fonte no texto.
- As páginas de cidade **não aparecem no menu nem no rodapé**. Ficam acessíveis só pela página /cidades (link discreto em /guias) e pelo sitemap. Isso mantém o site organizado sem criar páginas "escondidas" demais.
- Se o Search Console mostrar muitas páginas de cidade como "Rastreada, mas não indexada" ou houver aviso de ação manual, **pausar as cidades** e avisar o Eduardo.

## Formato no seo-pages.json
`group: "cidade"`, `city: "Belo Horizonte"`, `uf: "MG"`, slug `sistema-para-salao-de-festas-em-<cidade-sem-acento>` (ex.: `sistema-para-salao-de-festas-em-belo-horizonte`), `menu` = nome da cidade.
metaTitle ex.: "Sistema para salão de festas em Belo Horizonte | FestCore". `related`: 2 páginas gerais + até 2 cidades vizinhas já publicadas.

## Prioridade 1 — região onde o FestCore já tem clientes (MG, Grande BH)
- [ ] Belo Horizonte — MG
- [ ] Santa Luzia — MG
- [ ] Ribeirão das Neves — MG
- [ ] Contagem — MG
- [ ] Betim — MG
- [ ] Vespasiano — MG
- [ ] Sabará — MG
- [ ] Lagoa Santa — MG
- [ ] Ibirité — MG
- [ ] Nova Lima — MG

## Prioridade 2 — capitais
- [ ] São Paulo — SP
- [ ] Rio de Janeiro — RJ
- [ ] Brasília — DF
- [ ] Salvador — BA
- [ ] Fortaleza — CE
- [ ] Curitiba — PR
- [ ] Recife — PE
- [ ] Goiânia — GO
- [ ] Porto Alegre — RS
- [ ] Belém — PA
- [ ] Manaus — AM
- [ ] São Luís — MA
- [ ] Maceió — AL
- [ ] Campo Grande — MS
- [ ] Natal — RN
- [ ] Teresina — PI
- [ ] João Pessoa — PB
- [ ] Cuiabá — MT
- [ ] Aracaju — SE
- [ ] Florianópolis — SC
- [ ] Vitória — ES
- [ ] Porto Velho — RO
- [ ] Macapá — AP
- [ ] Rio Branco — AC
- [ ] Boa Vista — RR
- [ ] Palmas — TO

## Prioridade 3 — cidades grandes e de alto potencial (regiões metropolitanas e polos do interior)
- [ ] Juiz de Fora — MG
- [ ] Uberlândia — MG
- [ ] Montes Claros — MG
- [ ] Uberaba — MG
- [ ] Governador Valadares — MG
- [ ] Ipatinga — MG
- [ ] Sete Lagoas — MG
- [ ] Divinópolis — MG
- [ ] Guarulhos — SP
- [ ] Campinas — SP
- [ ] São Bernardo do Campo — SP
- [ ] Santo André — SP
- [ ] Osasco — SP
- [ ] São José dos Campos — SP
- [ ] Ribeirão Preto — SP
- [ ] Sorocaba — SP
- [ ] Mauá — SP
- [ ] São José do Rio Preto — SP
- [ ] Mogi das Cruzes — SP
- [ ] Santos — SP
- [ ] Diadema — SP
- [ ] Jundiaí — SP
- [ ] Piracicaba — SP
- [ ] Carapicuíba — SP
- [ ] Bauru — SP
- [ ] Itaquaquecetuba — SP
- [ ] Franca — SP
- [ ] Praia Grande — SP
- [ ] Taubaté — SP
- [ ] Limeira — SP
- [ ] Suzano — SP
- [ ] São Gonçalo — RJ
- [ ] Duque de Caxias — RJ
- [ ] Nova Iguaçu — RJ
- [ ] Niterói — RJ
- [ ] Belford Roxo — RJ
- [ ] Campos dos Goytacazes — RJ
- [ ] São João de Meriti — RJ
- [ ] Petrópolis — RJ
- [ ] Volta Redonda — RJ
- [ ] Joinville — SC
- [ ] Blumenau — SC
- [ ] Chapecó — SC
- [ ] Itajaí — SC
- [ ] Londrina — PR
- [ ] Maringá — PR
- [ ] Ponta Grossa — PR
- [ ] Cascavel — PR
- [ ] Foz do Iguaçu — PR
- [ ] São José dos Pinhais — PR
- [ ] Caxias do Sul — RS
- [ ] Canoas — RS
- [ ] Pelotas — RS
- [ ] Santa Maria — RS
- [ ] Gravataí — RS
- [ ] Novo Hamburgo — RS
- [ ] Aparecida de Goiânia — GO
- [ ] Anápolis — GO
- [ ] Feira de Santana — BA
- [ ] Vitória da Conquista — BA
- [ ] Camaçari — BA
- [ ] Jaboatão dos Guararapes — PE
- [ ] Olinda — PE
- [ ] Caruaru — PE
- [ ] Petrolina — PE
- [ ] Paulista — PE
- [ ] Caucaia — CE
- [ ] Juazeiro do Norte — CE
- [ ] Campina Grande — PB
- [ ] Mossoró — RN
- [ ] Imperatriz — MA
- [ ] Arapiraca — AL
- [ ] Ananindeua — PA
- [ ] Santarém — PA
- [ ] Serra — ES
- [ ] Vila Velha — ES
- [ ] Cariacica — ES
- [ ] Várzea Grande — MT
- [ ] Rondonópolis — MT
- [ ] Dourados — MS

Depois desta lista: só acrescentar novas cidades se as páginas já publicadas estiverem sendo indexadas e trazendo visitas (ver Search Console → Desempenho). Não criar páginas para todas as 5.570 cidades: isso seria conteúdo em massa e arrisca punição.
