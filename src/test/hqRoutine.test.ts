import { describe, it, expect } from 'vitest';
import { periodsFor, buildNumbers, buildPrompt, hasData, compactSnap } from '../../supabase/functions/hq-routine/report';

const snap = (over: any = {}) => ({
  periodo: { de: '2026-11-12', ate: '2026-11-18' },
  marketing: { gasto: { periodo: 62.26 }, metricas: { cliques: 40, visitantes_site: 25, abriram_cadastro: 3, cadastros: 1, cadastros_sem_origem: 0, pagantes: 0, mrr_novo: 0 }, campanhas: [{ nome: 'Teste 7d', na_meta: true, gasto: 62.26, visitantes: 25, cad_primeiro: 1, cad_ultimo: 1, pag_primeiro: 0, pag_ultimo: 0, k: 'x', links: [] }] },
  marketing_anterior: { gasto: { periodo: 0 }, metricas: {} },
  alertas: [], regras: {}, dados_meta_problema: null, financeiro: {}, ...over,
});

describe('periodsFor', () => {
  it('diária = ontem vs anteontem', () => {
    const p = periodsFor('daily', '2026-11-19');
    expect([p.from, p.to, p.pfrom, p.pto]).toEqual(['2026-11-18', '2026-11-18', '2026-11-17', '2026-11-17']);
  });
  it('semanal = 7 dias fechados vs 7 anteriores', () => {
    const p = periodsFor('weekly', '2026-11-23');
    expect([p.from, p.to, p.pfrom, p.pto]).toEqual(['2026-11-16', '2026-11-22', '2026-11-09', '2026-11-15']);
  });
  it('mensal = mês anterior completo, inclusive virada de ano e fevereiro', () => {
    const a = periodsFor('monthly', '2026-12-01');
    expect([a.from, a.to, a.pfrom, a.pto]).toEqual(['2026-11-01', '2026-11-30', '2026-10-01', '2026-10-31']);
    const b = periodsFor('monthly', '2026-01-01');
    expect([b.from, b.to, b.pfrom, b.pto]).toEqual(['2025-12-01', '2025-12-31', '2025-11-01', '2025-11-30']);
    const c = periodsFor('monthly', '2026-03-01');
    expect([c.to, c.pfrom, c.pto]).toEqual(['2026-02-28', '2026-01-01', '2026-01-31']);
  });
});

describe('relatório', () => {
  it('hasData: sem gasto nem visita = não gera IA', () => {
    expect(hasData(snap())).toBe(true);
    expect(hasData(snap({ marketing: { gasto: { periodo: 0 }, metricas: {} } }))).toBe(false);
  });
  it('números sem pagante mostram CAC "—" e não inventam valor', () => {
    const t = buildNumbers('weekly', snap());
    expect(t).toContain('R$ 62,26');
    expect(t).toMatch(/CAC: — \(sem pagante/);
  });
  it('avisa quando os dados da Meta estão atrasados', () => {
    expect(buildNumbers('daily', snap({ dados_meta_problema: 'Sincronização parada.' }))).toContain('Dados incompletos');
  });
  it('prompt proíbe inventar e executar, e limita sugestões', () => {
    const { system, user } = buildPrompt('monthly', snap());
    expect(system).toMatch(/APENAS os números/);
    expect(system).toMatch(/NÃO executa nada na Meta/);
    expect(system).toContain('Plano para o próximo mês');
    expect(user).toContain('Visitantes no período: 25');
  });
  it('prompt barra mudança de verba quando os dados da Meta têm problema', () => {
    expect(buildPrompt('daily', snap({ dados_meta_problema: 'parada' })).system).toMatch(/Não recomende mudar verba/);
  });
  it('compactSnap remove links e chaves internas das campanhas', () => {
    const c: any = compactSnap(snap());
    expect(c.marketing.campanhas[0].links).toBeUndefined();
    expect(c.marketing.campanhas[0].k).toBeUndefined();
  });
});
