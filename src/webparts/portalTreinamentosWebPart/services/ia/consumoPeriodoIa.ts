import {
  IIntervaloMeses,
  anoMesDe,
  limitesDoIntervalo,
  rotuloAnoMes
} from '../dashboards/dashboardModelo';

// ============================================================
// ADMINISTRAR IA — CONSUMO POR PERÍODO
//
// A aba "Limites e consumo" mostra o consumo por área no período
// escolhido (de um mês a outro, até 24 meses, como o painel de Consumo
// de IA). O limite e o uso do limite continuam sendo do MÊS ATUAL: o
// limite é mensal e o bloqueio vale até o mês seguinte.
//
// Funções puras (sem Dataverse), usadas pelo IaAdminService e pela tela.
// ============================================================

export interface IConsumoArea {
  areaId: string;
  areaNome: string;
  chamadas: number;
  custoUsd: number;
  custoBrl: number;
  semPreco: number;
}

export interface IResultadoConsumo {
  porArea: IConsumoArea[];
  modelosSemPreco: string[];
  // A leitura do Dataverse para em 50 páginas de 500 (25.000 linhas,
  // DataverseService.listarRegistros): com isso ou mais, os totais
  // podem estar incompletos.
  truncado?: boolean;
}

export const LIMITE_LINHAS_CONSULTA = 25000;

const guid = (valor?: unknown): string =>
  String(valor || '').replace(/[{}]/g, '').trim().toLowerCase();

const texto = (registro: Record<string, unknown>, campo: string): string => {
  const valor = registro[campo];
  return valor === undefined || valor === null ? '' : String(valor);
};

const numero = (valor: unknown): number => {
  const n = Number(valor);
  return isFinite(n) ? n : 0;
};

// Período padrão da aba: só o mês atual (o que a tela sempre mostrou).
export const periodoMesAtual = (hoje: Date = new Date()): IIntervaloMeses => {
  const mes = anoMesDe(hoje);
  return { inicio: mes, fim: mes };
};

// O período é exatamente o mês informado ("2026-12")?
export const ehMes = (periodo: IIntervaloMeses, mes: string): boolean =>
  periodo.inicio === mes && periodo.fim === mes;

export const ehMesAtual = (periodo: IIntervaloMeses, hoje: Date = new Date()): boolean =>
  ehMes(periodo, anoMesDe(hoje));

// "dez/2026" ou "nov/2026 a fev/2027".
export const rotuloPeriodo = (periodo: IIntervaloMeses): string =>
  periodo.inicio === periodo.fim
    ? rotuloAnoMes(periodo.inicio)
    : `${rotuloAnoMes(periodo.inicio)} a ${rotuloAnoMes(periodo.fim)}`;

// $filter do período em dgt_iaconsumo: do 1º dia do mês inicial até o
// 1º dia do mês seguinte ao final (exclusivo), em horário local.
export const filtroConsumoPeriodo = (inicio: Date, fim: Date): string =>
  `createdon ge ${inicio.toISOString()} and createdon lt ${fim.toISOString()}`;

export const limitesConsumoPeriodo = (periodo: IIntervaloMeses, hoje: Date = new Date()): { inicio: Date; fim: Date } =>
  limitesDoIntervalo(periodo, hoje);

// Soma os registros de consumo por área (sem área = "Sem área").
export const agruparConsumoPorArea = (registros: Array<Record<string, unknown>>): IResultadoConsumo => {
  const mapa: { [chave: string]: IConsumoArea } = {};
  const semPreco: string[] = [];
  registros.forEach(registro => {
    const areaId = guid(texto(registro, 'dgt_areaid'));
    const chave = areaId || 'sem-area';
    if (!mapa[chave]) {
      mapa[chave] = { areaId, areaNome: texto(registro, 'dgt_areanome') || 'Sem área', chamadas: 0, custoUsd: 0, custoBrl: 0, semPreco: 0 };
    }
    mapa[chave].chamadas += 1;
    mapa[chave].custoUsd += numero(registro.dgt_custousd);
    mapa[chave].custoBrl += numero(registro.dgt_custobrl);
    if (registro.dgt_precoconfigurado === false) {
      mapa[chave].semPreco += 1;
      const modelo = texto(registro, 'dgt_modeloia');
      if (modelo && semPreco.indexOf(modelo) < 0) {
        semPreco.push(modelo);
      }
    }
  });
  return {
    porArea: Object.keys(mapa).map(chave => mapa[chave]).sort((a, b) => b.custoUsd - a.custoUsd),
    modelosSemPreco: semPreco
  };
};
