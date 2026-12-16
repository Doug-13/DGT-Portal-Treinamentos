import {
  IAnaliseGoNoGo,
  IBomRegistro,
  IDemandaBom
} from '../../services/bom/BomService';

import {
  IRegistroAlteracaoBom,
  ISelecaoKit,
  nomeKitDoPonto
} from '../../services/bom/montadorBom';

import { IResumoValoresBom } from '../../services/hh/valoresProjeto';

import { IComplementosHH } from '../../services/hh/complementosHH';

import { ILinhaBom, solucoesDoPonto } from './pdfBom';

// ============================================================
// JSON DO B.O.M. — formato "dgt-portal/bom@1"
//
// Monta o B.O.M. em um objeto pronto para lançamento via API
// (CIGAM, CRM ou outro integrador). Usa exatamente os mesmos
// dados da tela, do CSV e do PDF: depois do envio, a lista
// congelada; antes, o montador com o catálogo atual.
//
// Valores numéricos saem como número (ponto decimal), datas em
// ISO 8601 e campos sem valor como null — nunca strings vazias.
// ============================================================

export const FORMATO_JSON_BOM = 'dgt-portal/bom@1';

export interface IEntradaJsonBom {
  bom: IBomRegistro;
  demanda: IDemandaBom;
  analise?: IAnaliseGoNoGo;
  selecao?: ISelecaoKit;
  linhas: ILinhaBom[];
  valorTotal: number;
  semPreco: number;
  semCodigo: number;
  alertas: string[];
  enviado: boolean;
  congeladoEm?: string;
  dataEnvio?: string;
  historico: IRegistroAlteracaoBom[];
  resumoValores: IResumoValoresBom;
  totais: { pontos: number; camerasVideo: number; camerasOcr: number; leitoras: number };
}

const valor = (v: number | undefined): number | null =>
  v === undefined || v === null || isNaN(Number(v)) ? null : Math.round(Number(v) * 100) / 100;

const texto = (v: string | undefined | null): string | null => {
  const t = (v || '').trim();
  return t ? t : null;
};

export const gerarJsonBom = (e: IEntradaJsonBom): Record<string, unknown> => {
  const numero = e.bom.numero.replace(/^BOM\s*/i, '');
  return {
    formato: FORMATO_JSON_BOM,
    geradoEm: new Date().toISOString(),
    bom: {
      id: e.bom.id,
      numero,
      revisao: e.bom.revisao,
      etapa: e.bom.etapa,
      enviadoParaAprovacao: e.enviado,
      listaCongeladaEm: e.congeladoEm || null,
      dataEnvio: e.dataEnvio || null,
      responsavel: { id: texto(e.bom.responsavelId), nome: texto(e.bom.responsavelNome) },
      criadoEm: e.bom.criadoEm || null,
      atualizadoEm: e.bom.atualizadoEm || null
    },
    demanda: {
      id: e.bom.demandaId || null,
      numero: texto(e.demanda.numero),
      nome: texto(e.demanda.nome),
      cliente: texto(e.demanda.cliente),
      municipio: texto(e.demanda.municipio),
      uf: texto(e.demanda.uf),
      canal: texto(e.demanda.canal),
      modalidade: texto(e.demanda.modalidade),
      tipoProjeto: texto(e.demanda.tipoProjeto),
      tipoEntrega: texto(e.demanda.tipoEntrega),
      oportunidadeCrm: texto(e.demanda.numeroCrm),
      prazoEntrega: texto(e.demanda.prazoEntrega),
      escopo: texto(e.demanda.escopo)
    },
    goNoGo: e.analise
      ? {
        decisao: e.analise.decisao,
        pontuacao: e.analise.pontuacao,
        avaliador: texto(e.analise.avaliadorNome),
        data: texto(e.analise.data),
        parecer: texto(e.analise.parecer)
      }
      : null,
    totais: {
      pontos: e.totais.pontos,
      camerasVideo: e.totais.camerasVideo,
      camerasOcr: e.totais.camerasOcr,
      leitoras: e.totais.leitoras,
      linhasDeItens: e.linhas.length,
      itensSemPreco: e.semPreco,
      itensSemCodigo: e.semCodigo
    },
    valores: {
      moeda: 'BRL',
      valorItensCigam: valor(e.valorTotal),
      areas: (e.resumoValores.areas || []).map(a => ({
        chave: a.chave,
        nome: a.nome,
        percentual: a.pctFixo,
        valor: valor(a.valor)
      })),
      totalAreas: valor(e.resumoValores.totalAreas),
      integracao: valor(e.resumoValores.integracao),
      manutencao: valor(e.resumoValores.manutencao),
      totalProjeto: valor(e.resumoValores.total),
      calculadoEm: e.resumoValores.calculadoEm || null
    },
    pontos: (e.selecao ? e.selecao.pontos : []).map(p => ({
      id: p.id,
      nome: p.nome,
      kit: nomeKitDoPonto(p),
      quantidade: p.quantidade,
      camerasVideo: p.camerasVideo,
      camerasOcr: p.camerasOcr,
      solucoes: solucoesDoPonto(p)
    })),
    itens: e.linhas.map((l, i) => ({
      sequencia: i + 1,
      codigoCigam: l.pendente ? null : texto(l.codigo),
      descricao: l.descricao,
      categoria: l.categoria,
      quantidade: l.quantidade,
      valorUnitario: valor(l.valorUnitario),
      valorTotal: valor(l.total),
      origem: texto(l.origem),
      semCodigo: !!l.pendente,
      substituto: !!l.substituto
    })),
    alteracoesKit: e.historico.map(r => ({
      pontoId: r.pontoId,
      situacao: r.situacao,
      acao: r.alteracao.acao,
      removido: {
        codigo: texto(r.alteracao.removido.codigo),
        descricao: r.alteracao.removido.descricao,
        quantidade: r.quantidadeRemovida
      },
      adicionado: r.alteracao.adicionado
        ? {
          codigo: texto(r.alteracao.adicionado.codigo),
          descricao: r.alteracao.adicionado.descricao,
          quantidade: r.quantidadeAdicionada
        }
        : null,
      motivo: texto(r.alteracao.motivo),
      por: texto(r.alteracao.por),
      em: r.alteracao.em
    })),
    alertas: e.alertas
  };
};

export const nomeArquivoJsonBom = (bom: IBomRegistro): string =>
  `BOM ${bom.numero.replace(/^BOM\s*/i, '')} ${bom.revisao}.json`;

// ============================================================
// JSON NO MODELO DA API DO CIGAM (webhook MAAX)
//
// Regras definidas pela área (11/12/2026):
//   Conta controle: sempre 76 · Faturar: sempre "N" · Conta gerencial: 505
//   Tabela de preço (tipo de projeto da demanda):
//     Aquisição → 010 · Locação 12 → 012 · Locação 24 → 024
//     Locação 36, 48 e 60 → 036 (o prazo vai em vigencia_meses)
//   Tipo de operação:
//     Implantação, suprimentos, desenvolvimento (e materiais):
//       aquisição → 5102A · locação no RS → A5933 · fora do RS → 6933L
//     Manutenção:
//       aquisição ou locação no RS → 5933A · fora do RS → 6933F
// Campos ainda sem fonte saem como null.
// ============================================================

export const CONTA_CONTROLE_CIGAM = 76;
export const FATURAR_CIGAM = 'N';
export const CONTA_GERENCIAL_CIGAM = 505;

export interface ITipoProjetoCigam {
  locacao: boolean;
  meses?: number;          // vigência da locação
  tabelaPreco?: string;    // 010, 012, 024 ou 036
}

export const tipoProjetoCigam = (tipoProjeto: string | undefined): ITipoProjetoCigam | undefined => {
  const t = (tipoProjeto || '').toLowerCase();
  if (t.indexOf('aquisi') >= 0) {
    return { locacao: false, tabelaPreco: '010' };
  }
  const m = /loca[cç][aã]o\D*(\d+)/i.exec(tipoProjeto || '');
  if (!m) {
    return undefined;
  }
  const meses = Number(m[1]);
  const tabelaPreco = meses === 12 ? '012' : meses === 24 ? '024' : meses >= 36 ? '036' : undefined;
  return { locacao: true, meses, tabelaPreco };
};

export type NaturezaHoras = 'implantacao' | 'manutencao';

export const tipoOperacaoCigam = (
  tipo: ITipoProjetoCigam | undefined,
  uf: string | undefined,
  natureza: NaturezaHoras
): string | null => {
  if (!tipo) {
    return null;
  }
  const noRs = (uf || '').trim().toUpperCase() === 'RS';
  if (natureza === 'manutencao') {
    return !tipo.locacao || noRs ? '5933A' : '6933F';
  }
  if (!tipo.locacao) {
    return '5102A';
  }
  return noRs ? 'A5933' : '6933L';
};

export interface IEntradaJsonCigam {
  bom: IBomRegistro;
  demanda: IDemandaBom;
  linhas: ILinhaBom[];
  // Dados do último lançamento, quando houver (representante etc.).
  representante?: string;
  unidadeNegocio?: string;
  controle?: string;
  // Totais do projeto (Implantação, Supply, Integração, Manutenção).
  horas?: IHorasPapelCigam[];
}

// Papel no CIGAM de cada composição dos Totais do projeto.
export const PAPEIS_CIGAM: Record<ChavePapelCigam, number> = { implantacao: 3, supply: 11, manutencao: 18, integracao: 36 };

// ------------------------------------------------------------
// HORAS DOS PAPÉIS (só a quantidade de horas vai ao CIGAM)
//
// Cálculo sugerido = valor do Totais do projeto ÷ valor-hora,
// arredondado para 1 casa. O usuário pode alterar o valor-hora ou
// digitar as horas (manual). Integração usa as horas informadas no
// Cálculo de HH. Valores-hora padrão = premissas do Cálculo de HH
// (Analista de Projetos R$ 90/h e Suprimentos R$ 50/h).
// ------------------------------------------------------------

export type ChavePapelCigam = 'implantacao' | 'supply' | 'integracao' | 'manutencao';

export interface IHorasPapelCigam {
  chave: ChavePapelCigam;
  papel: number;
  nome: string;
  valor: number;           // R$ do Totais do projeto
  valorHora: number;       // R$/h usado no cálculo
  horasCalculadas: number;
  horasManuais?: number;   // preenchido = substitui o cálculo
  natureza: NaturezaHoras;
}

export const VALOR_HORA_PADRAO: Record<ChavePapelCigam, number> = {
  implantacao: 90,
  supply: 50,
  integracao: 350,
  manutencao: 90
};

const umaCasa = (v: number): number => Math.round((Number(v) || 0) * 10) / 10;

export const horasDoPapel = (h: IHorasPapelCigam): number =>
  h.horasManuais !== undefined && h.horasManuais !== null && !isNaN(h.horasManuais)
    ? umaCasa(h.horasManuais)
    : h.horasCalculadas;

export const calcularHorasCigam = (
  r: IResumoValoresBom | undefined,
  complementos: IComplementosHH | undefined,
  anteriores?: IHorasPapelCigam[]
): IHorasPapelCigam[] => {
  if (!r) {
    return [];
  }
  const area = (trecho: string): number =>
    (r.areas || []).filter(a => (a.nome || a.chave || '').toLowerCase().indexOf(trecho) >= 0)
      .reduce((t, a) => t + (a.valor || 0), 0);
  const integ = complementos && complementos.integracao && complementos.integracao.tem ? complementos.integracao : undefined;
  const base: { chave: ChavePapelCigam; nome: string; valor: number; natureza: NaturezaHoras; horasFixas?: number; valorHoraFixo?: number }[] = [
    { chave: 'implantacao', nome: 'Implantação', valor: area('implant'), natureza: 'implantacao' },
    { chave: 'supply', nome: 'Supply', valor: area('supply'), natureza: 'implantacao' },
    { chave: 'integracao', nome: 'Integração', valor: r.integracao || 0, natureza: 'implantacao',
      horasFixas: integ ? Number(integ.horas) || 0 : undefined, valorHoraFixo: integ ? Number(integ.valorHora) || undefined : undefined },
    { chave: 'manutencao', nome: 'Manutenção', valor: r.manutencao || 0, natureza: 'manutencao' }
  ];
  return base.filter(b => b.valor > 0).map(b => {
    const ant = (anteriores || []).filter(a => a.chave === b.chave)[0];
    const valorHora = ant && ant.valorHora > 0 ? ant.valorHora : (b.valorHoraFixo || VALOR_HORA_PADRAO[b.chave]);
    const horasCalculadas = b.horasFixas !== undefined && !(ant && ant.valorHora !== (b.valorHoraFixo || 0))
      ? b.horasFixas
      : umaCasa(valorHora > 0 ? b.valor / valorHora : 0);
    return {
      chave: b.chave,
      papel: PAPEIS_CIGAM[b.chave],
      nome: b.nome,
      valor: Math.round(b.valor * 100) / 100,
      valorHora,
      horasCalculadas,
      horasManuais: ant ? ant.horasManuais : undefined,
      natureza: b.natureza
    };
  });
};

const papeisDoProjeto = (
  horas: IHorasPapelCigam[] | undefined,
  tipo: ITipoProjetoCigam | undefined,
  uf: string | undefined
): Record<string, unknown>[] =>
  (horas || []).map(h => ({
    papel: h.papel,
    quantidade: horasDoPapel(h),
    contaControle: CONTA_CONTROLE_CIGAM,
    tipoOperacao: tipoOperacaoCigam(tipo, uf, h.natureza),
    unidadeMedida: 'HR'
  }));

const dataIso = (v: string | undefined): string | null => {
  const t = (v || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.substring(0, 10) : null;
};

export const gerarJsonCigam = (e: IEntradaJsonCigam): Record<string, unknown> => {
  const numero = e.bom.numero.replace(/^BOM\s*/i, '');
  const titulo = [e.demanda.cliente || e.demanda.nome, e.demanda.tipoProjeto]
    .map(t => (t || '').trim()).filter(Boolean).join(' - ').toUpperCase();
  const tipo = tipoProjetoCigam(e.demanda.tipoProjeto);
  const operacaoMaterial = tipoOperacaoCigam(tipo, e.demanda.uf, 'implantacao');

  // Agrupa os materiais por categoria do B.O.M., somando o mesmo código.
  const grupos: { descricao: string; materiais: Record<string, unknown>[] }[] = [];
  e.linhas.forEach(l => {
    const descricao = (l.categoria || 'OUTROS').toUpperCase();
    let grupo = grupos.filter(g => g.descricao === descricao)[0];
    if (!grupo) {
      grupo = { descricao, materiais: [] };
      grupos.push(grupo);
    }
    const codigo = l.pendente ? null : texto(l.codigo);
    const existente = codigo ? grupo.materiais.filter(m => m.material === codigo)[0] : undefined;
    if (existente) {
      existente.quantidade = Number(existente.quantidade) + l.quantidade;
      return;
    }
    grupo.materiais.push({
      material: codigo,
      quantidade: l.quantidade,
      contaControle: CONTA_CONTROLE_CIGAM,
      tipoOperacao: operacaoMaterial,
      faturar: FATURAR_CIGAM
    });
  });

  return {
    bom: `BOM-${numero}`,
    revisao: e.bom.revisao,
    titulo: titulo || null,
    unidade_negocio: e.unidadeNegocio || '001',
    cliente_cigam: texto(e.demanda.codigoCigam),
    representante: texto(e.representante),
    controle: e.controle || 'NA',
    previsao_venda: dataIso(e.demanda.prazoEntrega),
    condicao_pagamento: null,
    tabela_preco: tipo && tipo.tabelaPreco ? tipo.tabelaPreco : null,
    modalidade: tipo && tipo.locacao ? 'L' : null,
    vigencia_meses: tipo && tipo.meses ? tipo.meses : null,
    validade_dias: null,
    conta_gerencial: CONTA_GERENCIAL_CIGAM,
    previsao_inicio: null,
    linhas: [
      { descricao: 'HH', papeis: papeisDoProjeto(e.horas, tipo, e.demanda.uf) },
      ...grupos
    ]
  };
};

export const nomeArquivoJsonCigam = (bom: IBomRegistro): string =>
  `BOM ${bom.numero.replace(/^BOM\s*/i, '')} ${bom.revisao} CIGAM.json`;
