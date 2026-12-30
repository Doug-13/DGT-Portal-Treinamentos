import {
  AcaoAlteracaoItem,
  IItemReferenciaSuprimentos,
  INegociacaoSuprimentos,
  IPrecoNegociado,
  IRefItemBom,
  ISelecaoKit,
  mesmoItem,
  montarBom,
  normalizarSelecao,
  novoIdAlteracao
} from './montadorBom';

import { gravarSelecaoDoTipo, resultadoConsolidado, selecaoDoTipo } from './partesTipoProjeto';

// ============================================================
// NEGOCIAÇÃO DO SUPRIMENTOS (edital / licitação)
//
// Depois da Seleção de kit, o Suprimentos negocia com os fornecedores:
//   • troca produtos por ponto (na própria Seleção de kit, que registra
//     quem trocou no histórico do ponto);
//   • informa o preço negociado de cada código. O preço do CIGAM NÃO é
//     substituído: as telas mostram os dois (antigo e novo) e os
//     cálculos continuam com o do CIGAM.
//
// Qualquer alteração em relação à REFERÊNCIA (o kit e os preços que a
// Arquitetura aprovou por último) manda o B.O.M. para a Arquitetura
// aprovar; reprovado, volta ao Suprimentos. Aprovado, a referência passa
// a ser o kit atual e o fluxo segue para o Cálculo de HH.
// ============================================================

const negociacaoDe = (selecao?: ISelecaoKit): INegociacaoSuprimentos =>
  (selecao && selecao.negociacao) || { precos: {} };

const centavos = (valor: number): number => Math.round((Number(valor) || 0) * 100) / 100;

// Itens atuais, por tipo de projeto, somando o mesmo código no tipo.
export const itensParaReferencia = (selecao: ISelecaoKit | undefined, tipos: string[]): IItemReferenciaSuprimentos[] => {
  const consolidado = resultadoConsolidado(selecao, tipos);
  const mapa: Record<string, IItemReferenciaSuprimentos> = {};
  (consolidado ? consolidado.itens : []).forEach(item => {
    const tipo = item.tipoProjeto || tipos[0] || '';
    const codigo = item.codigo || `sem código: ${item.descricao}`;
    const chave = `${tipo}|${codigo}`;
    if (mapa[chave]) {
      mapa[chave].quantidade += item.quantidade;
    } else {
      mapa[chave] = { tipo, codigo, descricao: item.descricao, quantidade: item.quantidade };
    }
  });
  return Object.keys(mapa).map(chave => mapa[chave]);
};

const valoresNegociados = (negociacao: INegociacaoSuprimentos): Record<string, number> => {
  const valores: Record<string, number> = {};
  Object.keys(negociacao.precos || {}).forEach(codigo => { valores[codigo] = centavos(negociacao.precos[codigo].valor); });
  return valores;
};

// Marca o kit e os preços atuais como aprovados pela Arquitetura.
export const marcarReferenciaSuprimentos = (
  selecao: ISelecaoKit,
  tipos: string[],
  por: string,
  agora: string = new Date().toISOString()
): ISelecaoKit => {
  const negociacao = negociacaoDe(selecao);
  return {
    ...selecao,
    negociacao: {
      ...negociacao,
      referencia: { itens: itensParaReferencia(selecao, tipos), precos: valoresNegociados(negociacao), em: agora, por }
    }
  };
};

// Grava os preços negociados (valor vazio ou zero = sem negociação).
export const gravarPrecosNegociados = (
  selecao: ISelecaoKit,
  valores: Record<string, number | undefined>,
  por: string,
  agora: string = new Date().toISOString()
): ISelecaoKit => {
  const negociacao = negociacaoDe(selecao);
  const precos: Record<string, IPrecoNegociado> = {};
  Object.keys(valores).forEach(codigo => {
    const valor = valores[codigo];
    if (valor === undefined || !(valor > 0)) {
      return;
    }
    const anterior = negociacao.precos[codigo];
    precos[codigo] = anterior && centavos(anterior.valor) === centavos(valor)
      ? anterior
      : { valor: centavos(valor), em: agora, por };
  });
  return { ...selecao, negociacao: { ...negociacao, precos } };
};

export interface IDiferencaItem {
  tipo: string;
  codigo: string;
  descricao: string;
  antes: number;
  depois: number;
}

export interface IDiferencaPreco {
  codigo: string;
  descricao: string;
  antes?: number;
  depois?: number;
}

export interface IDiferencasSuprimentos {
  itens: IDiferencaItem[];
  precos: IDiferencaPreco[];
  alterou: boolean;
}

// O que mudou em relação à referência aprovada pela Arquitetura.
export const diferencasSuprimentos = (selecao: ISelecaoKit | undefined, tipos: string[]): IDiferencasSuprimentos => {
  const negociacao = negociacaoDe(selecao);
  const referencia = negociacao.referencia;
  if (!selecao || !referencia) {
    return { itens: [], precos: [], alterou: false };
  }
  const atuais = itensParaReferencia(selecao, tipos);
  const chave = (item: IItemReferenciaSuprimentos): string => `${item.tipo}|${item.codigo}`;
  const antes: Record<string, IItemReferenciaSuprimentos> = {};
  referencia.itens.forEach(item => { antes[chave(item)] = item; });
  const depois: Record<string, IItemReferenciaSuprimentos> = {};
  atuais.forEach(item => { depois[chave(item)] = item; });

  const itens: IDiferencaItem[] = [];
  Object.keys({ ...antes, ...depois }).forEach(k => {
    const a = antes[k];
    const d = depois[k];
    const qa = a ? a.quantidade : 0;
    const qd = d ? d.quantidade : 0;
    if (qa !== qd) {
      const base = (d || a) as IItemReferenciaSuprimentos;
      itens.push({ tipo: base.tipo, codigo: base.codigo, descricao: base.descricao, antes: qa, depois: qd });
    }
  });

  const descricaoDe: Record<string, string> = {};
  atuais.concat(referencia.itens).forEach(item => { descricaoDe[item.codigo] = descricaoDe[item.codigo] || item.descricao; });
  const novos = valoresNegociados(negociacao);
  const precos: IDiferencaPreco[] = [];
  Object.keys({ ...referencia.precos, ...novos }).forEach(codigo => {
    const a = referencia.precos[codigo];
    const d = novos[codigo];
    if (a !== d) {
      precos.push({ codigo, descricao: descricaoDe[codigo] || codigo, antes: a, depois: d });
    }
  });

  const ordem = (x: { tipo?: string; descricao: string }, y: { tipo?: string; descricao: string }): number =>
    (x.tipo || '').localeCompare(y.tipo || '') || x.descricao.localeCompare(y.descricao);
  itens.sort(ordem);
  precos.sort(ordem);
  return { itens, precos, alterou: itens.length > 0 || precos.length > 0 };
};

const moedaTexto = (valor?: number): string =>
  valor === undefined ? '—' : `R$ ${valor.toFixed(2).replace('.', ',')}`;

// Texto para o fluxo (campo "Alterações do Suprimentos").
export const resumoDiferencasSuprimentos = (diferencas: IDiferencasSuprimentos, variosTiposProjeto: boolean): string => {
  if (!diferencas.alterou) {
    return 'Sem alterações em relação ao kit aprovado pela Arquitetura.';
  }
  const linhas: string[] = [];
  if (diferencas.itens.length > 0) {
    linhas.push(`Itens alterados (${diferencas.itens.length}):`);
    diferencas.itens.forEach(item => {
      const tipo = variosTiposProjeto && item.tipo ? `[${item.tipo}] ` : '';
      const mudanca = item.antes === 0 ? `incluído (${item.depois})` : item.depois === 0 ? `retirado (era ${item.antes})` : `${item.antes} → ${item.depois}`;
      linhas.push(`• ${tipo}${item.codigo} ${item.descricao}: ${mudanca}`);
    });
  }
  if (diferencas.precos.length > 0) {
    linhas.push(`Preços negociados (${diferencas.precos.length}):`);
    diferencas.precos.forEach(preco => {
      linhas.push(`• ${preco.codigo} ${preco.descricao}: ${moedaTexto(preco.antes)} → ${moedaTexto(preco.depois)}`);
    });
  }
  return linhas.join('\n');
};

// Preço negociado de um código (ou undefined).
export const precoNegociado = (selecao: ISelecaoKit | undefined, codigo: string): number | undefined => {
  const preco = negociacaoDe(selecao).precos[codigo];
  return preco ? preco.valor : undefined;
};

export const temNegociacao = (selecao?: ISelecaoKit): boolean =>
  !!selecao && !!selecao.negociacao && (Object.keys(selecao.negociacao.precos || {}).length > 0 || !!selecao.negociacao.referencia);

// ------------------------------------------------------------
// Troca/cancelamento a partir da Negociação de valores (por código):
// a alteração é registrada em TODOS os pontos (de todos os tipos de
// projeto) cujo kit tem o item — o mesmo registro que a Seleção de kit
// faz ponto a ponto (quem, quando, motivo; pode ser desfeita).
// ------------------------------------------------------------

export interface IPontoComItem {
  tipo: string;
  pontoId: string;
  nomePonto: string;
  // Quantidade do item em UM ponto (antes de × pontos iguais).
  quantidadePorPonto: number;
  pontosIguais: number;
}

export const pontosComItem = (
  selecao: ISelecaoKit | undefined,
  tipos: string[],
  item: { codigo: string; descricao: string }
): IPontoComItem[] => {
  const lista: IPontoComItem[] = [];
  tipos.forEach(tipo => {
    const doTipo = selecaoDoTipo(selecao, tipo, tipos);
    if (!doTipo || doTipo.pontos.length === 0) {
      return;
    }
    montarBom(normalizarSelecao(doTipo)).porPonto.forEach(grupo => {
      const achado = grupo.itens.find(i => mesmoItem(i, item));
      if (achado) {
        const iguais = Math.max(1, grupo.ponto.quantidade);
        lista.push({ tipo, pontoId: grupo.ponto.id, nomePonto: grupo.ponto.nome, quantidadePorPonto: achado.quantidade / iguais, pontosIguais: iguais });
      }
    });
  });
  return lista;
};

export interface IAlteracaoEmTodosOsPontos {
  acao: AcaoAlteracaoItem;
  removido: IRefItemBom;
  adicionado?: IRefItemBom;
  quantidadePorPonto?: number;
  motivo: string;
}

export const alterarItemEmTodosOsPontos = (
  selecao: ISelecaoKit,
  tipos: string[],
  dados: IAlteracaoEmTodosOsPontos,
  por: string,
  porId?: string,
  agora: string = new Date().toISOString()
): { selecao: ISelecaoKit; pontos: number } => {
  const alvo = pontosComItem(selecao, tipos, dados.removido);
  let raiz = selecao;
  tipos.forEach(tipo => {
    const ids = alvo.filter(p => p.tipo === tipo).map(p => p.pontoId);
    if (ids.length === 0) {
      return;
    }
    const doTipo = selecaoDoTipo(raiz, tipo, tipos) as ISelecaoKit;
    const pontos = doTipo.pontos.map(ponto => ids.indexOf(ponto.id) < 0 ? ponto : {
      ...ponto,
      alteracoes: [...(ponto.alteracoes || []), {
        id: novoIdAlteracao(),
        acao: dados.acao,
        removido: dados.removido,
        ...(dados.adicionado ? { adicionado: dados.adicionado } : {}),
        ...(dados.quantidadePorPonto !== undefined ? { quantidadePorPonto: dados.quantidadePorPonto } : {}),
        motivo: dados.motivo,
        por,
        ...(porId ? { porId } : {}),
        em: agora
      }]
    });
    raiz = gravarSelecaoDoTipo(raiz, tipo, tipos, { ...doTipo, pontos });
  });
  return { selecao: raiz, pontos: alvo.length };
};
