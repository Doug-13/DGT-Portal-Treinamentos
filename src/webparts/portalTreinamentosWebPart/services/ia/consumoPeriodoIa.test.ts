import {
  agruparConsumoPorArea,
  ehMes,
  ehMesAtual,
  filtroConsumoPeriodo,
  limitesConsumoPeriodo,
  periodoMesAtual,
  rotuloPeriodo
} from './consumoPeriodoIa';

const HOJE = new Date(2026, 11, 10); // 10/12/2026, horário local

describe('consumoPeriodoIa — período', () => {

  it('padrão da aba: só o mês atual', () => {
    expect(periodoMesAtual(HOJE)).toEqual({ inicio: '2026-12', fim: '2026-12' });
    expect(ehMesAtual({ inicio: '2026-12', fim: '2026-12' }, HOJE)).toBe(true);
    expect(ehMesAtual({ inicio: '2026-11', fim: '2026-12' }, HOJE)).toBe(false);
  });

  it('mês de referência fixo: virar o mês com a janela aberta não confunde o período', () => {
    expect(ehMes({ inicio: '2026-12', fim: '2026-12' }, '2026-12')).toBe(true);
    expect(ehMes({ inicio: '2026-12', fim: '2026-12' }, '2027-01')).toBe(false);
  });

  it('rótulo do período', () => {
    expect(rotuloPeriodo({ inicio: '2026-12', fim: '2026-12' })).toBe('dez/2026');
    expect(rotuloPeriodo({ inicio: '2026-11', fim: '2027-02' })).toBe('nov/2026 a fev/2027');
  });

  it('virada de ano: do 1º dia de nov/2026 até o 1º dia de mar/2027 (exclusivo), em horário local', () => {
    const { inicio, fim } = limitesConsumoPeriodo({ inicio: '2026-11', fim: '2027-02' }, HOJE);
    expect(inicio.getTime()).toBe(new Date(2026, 10, 1).getTime());
    expect(fim.getTime()).toBe(new Date(2027, 2, 1).getTime());
    expect(filtroConsumoPeriodo(inicio, fim)).toBe(`createdon ge ${new Date(2026, 10, 1).toISOString()} and createdon lt ${new Date(2027, 2, 1).toISOString()}`);
  });

  it('nunca consulta mais de 24 meses', () => {
    const { inicio, fim } = limitesConsumoPeriodo({ inicio: '2023-01', fim: '2026-12' }, HOJE);
    const meses = (fim.getFullYear() * 12 + fim.getMonth()) - (inicio.getFullYear() * 12 + inicio.getMonth());
    expect(meses).toBe(24);
  });
});

describe('consumoPeriodoIa — agrupamento', () => {

  it('soma por área, "Sem área" à parte, ordena pelo custo e lista modelos sem preço', () => {
    const r = agruparConsumoPorArea([
      { dgt_areaid: '{AAA}', dgt_areanome: 'Arquitetura', dgt_custousd: 1.5, dgt_custobrl: 8, dgt_modeloia: 'm1', dgt_precoconfigurado: true },
      { dgt_areaid: 'aaa', dgt_areanome: 'Arquitetura', dgt_custousd: 0.5, dgt_custobrl: 2, dgt_modeloia: 'm1', dgt_precoconfigurado: true },
      { dgt_areaid: 'bbb', dgt_areanome: 'Comercial', dgt_custousd: 3, dgt_custobrl: 15, dgt_modeloia: 'm2', dgt_precoconfigurado: false },
      { dgt_areaid: '', dgt_custousd: 0.25, dgt_custobrl: 'x', dgt_modeloia: 'm2', dgt_precoconfigurado: false }
    ]);
    expect(r.porArea).toEqual([
      { areaId: 'bbb', areaNome: 'Comercial', chamadas: 1, custoUsd: 3, custoBrl: 15, semPreco: 1 },
      { areaId: 'aaa', areaNome: 'Arquitetura', chamadas: 2, custoUsd: 2, custoBrl: 10, semPreco: 0 },
      { areaId: '', areaNome: 'Sem área', chamadas: 1, custoUsd: 0.25, custoBrl: 0, semPreco: 1 }
    ]);
    expect(r.modelosSemPreco).toEqual(['m2']);
  });

  it('sem registros: vazio', () => {
    expect(agruparConsumoPorArea([])).toEqual({ porArea: [], modelosSemPreco: [] });
  });
});
