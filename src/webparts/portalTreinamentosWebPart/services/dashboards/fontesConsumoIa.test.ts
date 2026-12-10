import { CATALOGO_DASHBOARD, carregarFonte } from './fontesDashboard';
import { DataverseService } from '../DataverseService';

// ============================================================
// FONTE ia.consumo — período por ano ou por intervalo de meses
// Dataverse simulado (mesmo padrão de fontesModulos.test.ts): a tabela
// devolve registros fixos e as consultas ficam registradas.
//
// Fuso: os limites são calculados no horário LOCAL (como a tela
// Administrar IA). Os testes comparam com new Date(ano, mes, 1)
// .toISOString(), então passam em qualquer fuso. Em America/Sao_Paulo
// (UTC−3), 1º/11/2026 local = 2026-11-01T03:00:00.000Z.
// ============================================================

// Datas locais: 31/12 às 22h ainda é dezembro, mesmo que em UTC já seja janeiro.
const REGISTROS: Array<Record<string, unknown>> = [
  { createdon: new Date(2026, 10, 3, 9, 0).toISOString(), dgt_areaid: '{AREA-PRO}', dgt_areanome: 'PRO · PROCESSOS', dgt_origemarea: 'Uso', dgt_usuarionome: 'Usuário A', dgt_funcionalidade: 'Dashboard', dgt_modeloia: 'modelo-teste', dgt_tokensentrada: 100, dgt_tokenssaida: 50, dgt_custousd: 0.5, dgt_custobrl: 2.5 },
  { createdon: new Date(2026, 11, 31, 22, 0).toISOString(), dgt_areaid: 'area-ctl', dgt_areanome: 'CTL · CONTROLADORIA', dgt_origemarea: 'Principal', dgt_usuarionome: 'Usuário B', dgt_funcionalidade: 'Análise', dgt_modeloia: 'modelo-teste', dgt_tokensentrada: 10, dgt_tokenssaida: 5, dgt_custousd: 0.1, dgt_custobrl: 0.5 },
  { createdon: new Date(2027, 0, 5, 10, 0).toISOString(), dgt_areaid: 'area-pro', dgt_areanome: 'PRO · PROCESSOS', dgt_origemarea: 'Uso', dgt_usuarionome: 'Usuário A', dgt_funcionalidade: 'Dashboard', dgt_modeloia: 'modelo-teste', dgt_custousd: 0.2, dgt_custobrl: 1 },
  { createdon: undefined, dgt_usuarionome: 'Usuário C' }
];

const consultas: string[] = [];

const dataverse = {
  listarRegistros: async (tabela: string, consulta: string) => {
    consultas.push(`${tabela}?${consulta}`);
    return tabela === 'dgt_iaconsumo' ? REGISTROS : [];
  }
} as unknown as DataverseService;

beforeEach(() => { consultas.length = 0; });

describe('Fonte ia.consumo', () => {

  it('com início/fim que atravessam o ano: $filter de createdon pelo intervalo (fim exclusivo)', async () => {
    const inicio = new Date(2026, 10, 1);
    const fim = new Date(2027, 2, 1);
    const linhas = await carregarFonte('ia.consumo', { dataverse, ano: 2026, inicio, fim });
    expect(consultas).toHaveLength(1);
    expect(consultas[0].indexOf('dgt_iaconsumo?')).toBe(0);
    expect(consultas[0]).toContain(`&$filter=createdon ge ${inicio.toISOString()} and createdon lt ${fim.toISOString()}`);
    // anoMes separa jan/2027 de jan/2026; "mes" continua 1–12.
    expect(linhas.map(l => l.anoMes)).toEqual(['2026-11', '2026-12', '2027-01', undefined]);
    expect(linhas.map(l => l.mes)).toEqual([11, 12, 1, undefined]);
  });

  it('sem início/fim: ano inteiro no horário local, como a tela Administrar IA', async () => {
    await carregarFonte('ia.consumo', { dataverse, ano: 2026 });
    expect(consultas[0]).toContain(`createdon ge ${new Date(2026, 0, 1).toISOString()} and createdon lt ${new Date(2027, 0, 1).toISOString()}`);
    // Só inicio (sem fim): continua por ano.
    await carregarFonte('ia.consumo', { dataverse, ano: 2026, inicio: new Date(2026, 10, 1) });
    expect(consultas[1]).toContain(`createdon ge ${new Date(2026, 0, 1).toISOString()} and createdon lt ${new Date(2027, 0, 1).toISOString()}`);
  });

  it('filtro de área e campos declarados', async () => {
    const pro = await carregarFonte('ia.consumo', { dataverse, ano: 2026, areaIds: ['area-pro'], inicio: new Date(2026, 10, 1), fim: new Date(2027, 2, 1) });
    expect(pro.map(l => l.anoMes)).toEqual(['2026-11', '2027-01']);
    expect(pro[0]).toMatchObject({ area: 'PRO · PROCESSOS', custoUsd: 0.5, custoBrl: 2.5, chamadas: 1 });
    const fonte = CATALOGO_DASHBOARD.filter(f => f.id === 'ia.consumo')[0];
    expect(fonte.campos.filter(c => c.chave === 'anoMes')[0]).toMatchObject({ rotulo: 'Mês/ano', tipo: 'texto' });
    const todas = await carregarFonte('ia.consumo', { dataverse, ano: 2026 });
    todas.forEach(linha => Object.keys(linha).forEach(chave => {
      expect(`${chave}:${fonte.campos.some(c => c.chave === chave) ? 'ok' : 'não declarado'}`).toBe(`${chave}:ok`);
    }));
  });
});
