# SEO: páginas não indexadas (registro semanal)

Fonte: Search Console > Indexação > Páginas (propriedade sc-domain:festcore.com.br).
Classificação: a) página real ainda não indexada · b) redirecionamento normal · c) URL estranha/que não devia existir · d) erro real numa página que devia ser indexada.
Páginas de SEO presas em "Detetada" ou "Rastreada" por mais de 4 semanas ficam marcadas com ⚠️.

## 2026-12-31

Relatório atualizado pelo Google em 27/12/2026. Ações manuais: nenhuma. Problemas de segurança: nenhum.

**Totais:** 32 indexadas · 10 não indexadas (primeira semana do registro, sem comparação).

| Motivo | Qtd |
|---|---|
| Página com redirecionamento | 2 |
| Soft 404 | 1 |
| Rastreada – atualmente não indexada | 5 |
| Detetada – atualmente não indexada | 2 |

| URL | Motivo | Último rastreio | Classe | Causa / observação | Feito |
|---|---|---|---|---|---|
| https://www.festcore.com.br/ | Redirecionamento | 23/12 | b | www → sem www | nada (esperado) |
| http://festcore.com.br/ | Redirecionamento | 23/12 | b | http → https | nada (esperado) |
| /regras-para-salao-de-festas-de-aluguel | Soft 404 | 25/12 | a | Página de SEO publicada em 23/12; HTML estático gerado (dist/) e 31 links internos. Na Inspeção de URL de 31/12 já aparece "O URL está no Google / página indexada": o relatório está atrasado. | nada; não cliquei em "Validar correção" (nenhuma correção feita) |
| /calculadora-valor-da-diaria-salao-de-festas | Rastreada | 29/12 | a | Publicada 23/12, 31 links internos | nada (tempo) |
| /agenda-online-para-salao-de-festas | Rastreada | 27/12 | a | Publicada 23/12, 31 links internos | nada (tempo) |
| /planilha-para-salao-de-festas | Rastreada | 27/12 | a | Publicada 23/12, 31 links internos | nada (tempo) |
| /planos | Rastreada | 27/12 | a | Rota do app (SPA), está no sitemap mas não tem HTML estático: o Google recebe o index.html com título/descrição da página inicial e só vê o conteúdo após rodar o JS | proposta abaixo |
| /para/salao-de-festas | Rastreada | 28/12 | a | Mesma situação de /planos (rota /para/:segmento, sem HTML estático) | proposta abaixo |
| /como-alugar-chacara-para-eventos | Detetada | N/A | a | Publicada 24/12, 31 links internos | nada (tempo) |
| /como-atender-clientes-do-salao-de-festas-pelo-whatsapp | Detetada | N/A | a | Publicada 23/12, 31 links internos | nada (tempo) |

**Nenhuma URL estranha (classe c) nem erro real (classe d) nesta semana.**

Propostas para o Eduardo decidir (não feitas):
1. Gerar HTML estático (título, descrição, canonical e texto) também para /planos e /para/* (5 páginas no sitemap), como já é feito nos guias. Hoje elas entregam o HTML da página inicial antes do JS.
2. O dist/ publica /stats.html (relatório de tamanho do bundle do build). Não aparece no Search Console, mas é arquivo interno acessível; dá para não gerá-lo no build de produção.
3. Risco conhecido: endereços inexistentes caem em `/:tenantSlug` e respondem 200 (podem virar "Soft 404"). Não mexi porque as páginas públicas dos espaços usam essa rota.
