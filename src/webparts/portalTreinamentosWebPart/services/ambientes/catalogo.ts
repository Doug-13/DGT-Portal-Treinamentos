import {
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  LinhaTabela,
  lerLinhasTabela
} from '../fluxo/valoresTabela';

import {
  ICardCatalogo,
  conferirCardsCatalogo,
  normalizarCardsCatalogo
} from './cardsCatalogo';

// ============================================================
// APRESENTAÇÃO "CATÁLOGO" DE UM AMBIENTE
//
// O catálogo é só uma FORMA DE APRESENTAR um ambiente comum: os
// registros seguem o fluxo publicado (etapas, responsáveis, prazos,
// histórico, anexos — as mesmas regras de sempre) e os dados são os
// metadados do processo. O que muda:
//   - a lista mostra um CARD por registro (ex.: uma ata), com valor,
//     saldo, vigência, alertas e etapa atual;
//   - o registro aberto mostra um painel com os itens e o saldo.
//
// Dois metadados do tipo TABELA alimentam o saldo:
//   itens   → item, quantidade, valor unitário (ex.: itens da ata)
//   consumo → item, quantidade [, valor] (ex.: adesões/caronas)
// saldo do item = quantidade − soma do consumo do item (pelo nome).
//
// A configuração fica no layout do ambiente (Personalizar telas,
// dgt_layoutjson): layout.apresentacao = 'catalogo' e layout.catalogo.
// ============================================================

export interface IConfigCatalogo {
  itens: {
    campo: string;
    colunaItem: string;
    colunaQuantidade: string;
    colunaValor: string;
  };
  consumo: {
    // Vazio = sem consumo (saldo = quantidade).
    campo: string;
    colunaItem: string;
    colunaQuantidade: string;
    // Valor unitário de cada consumo (vazio = usa o valor do item).
    colunaValor: string;
    // Como o consumo é chamado na tela (ex.: "Adesões").
    rotulo: string;
  };
  vigencia: {
    // Campo data com o fim da vigência (vazio = sem controle).
    campo: string;
    alertaDias: number;
  };
  // Saldo até este % da quantidade = "saldo baixo".
  saldoBaixoPercentual: number;
  // Cards (indicadores) configurados pelo administrador. Com cards, o
  // registro e a lista mostram estes no lugar dos totais padrão.
  // Ver cardsCatalogo.ts.
  cards?: ICardCatalogo[];
}

export const CONFIG_CATALOGO_PADRAO: IConfigCatalogo = {
  itens: { campo: 'itens', colunaItem: 'item', colunaQuantidade: 'quantidade', colunaValor: 'valorUnitario' },
  consumo: { campo: 'adesoes', colunaItem: 'item', colunaQuantidade: 'quantidade', colunaValor: 'valorUnitario', rotulo: 'Adesões' },
  vigencia: { campo: 'vigenciaFim', alertaDias: 60 },
  saldoBaixoPercentual: 10
};

const texto = (valor: unknown): string =>
  valor === undefined || valor === null ? '' : String(valor).trim();

// ------------------------------------------------------------
// Configuração
// ------------------------------------------------------------

export const normalizarConfigCatalogo = (
  bruto: Partial<IConfigCatalogo> | undefined
): IConfigCatalogo => {
  const padrao = CONFIG_CATALOGO_PADRAO;
  const origem = bruto && typeof bruto === 'object' ? bruto : {};
  const itens = (origem.itens || {}) as Partial<IConfigCatalogo['itens']>;
  const consumo = (origem.consumo || {}) as Partial<IConfigCatalogo['consumo']>;
  const vigencia = (origem.vigencia || {}) as Partial<IConfigCatalogo['vigencia']>;
  const dias = Number(vigencia.alertaDias);
  const percentual = Number(origem.saldoBaixoPercentual);
  const valor = (atual: unknown, base: string): string => (atual === undefined ? base : texto(atual));
  const cards = normalizarCardsCatalogo(origem.cards);
  return {
    ...(cards.length > 0 ? { cards } : {}),
    itens: {
      campo: texto(itens.campo) || padrao.itens.campo,
      colunaItem: texto(itens.colunaItem) || padrao.itens.colunaItem,
      colunaQuantidade: texto(itens.colunaQuantidade) || padrao.itens.colunaQuantidade,
      colunaValor: texto(itens.colunaValor) || padrao.itens.colunaValor
    },
    consumo: {
      campo: valor(consumo.campo, padrao.consumo.campo),
      colunaItem: texto(consumo.colunaItem) || padrao.consumo.colunaItem,
      colunaQuantidade: texto(consumo.colunaQuantidade) || padrao.consumo.colunaQuantidade,
      colunaValor: valor(consumo.colunaValor, padrao.consumo.colunaValor),
      rotulo: texto(consumo.rotulo) || padrao.consumo.rotulo
    },
    vigencia: {
      campo: valor(vigencia.campo, padrao.vigencia.campo),
      alertaDias: isFinite(dias) && dias >= 0 ? Math.round(dias) : padrao.vigencia.alertaDias
    },
    saldoBaixoPercentual: isFinite(percentual) && percentual >= 0 && percentual <= 100 ? percentual : padrao.saldoBaixoPercentual
  };
};

// Confere a configuração contra os metadados do processo. Devolve
// avisos (o catálogo aparece mesmo assim, mostrando o que falta).
export const conferirConfigCatalogo = (
  config: IConfigCatalogo,
  metadados: IFluxoMetadado[]
): string[] => {
  const avisos: string[] = [];
  const conferirTabela = (campo: string, nome: string, colunas: Array<{ chave: string; nome: string }>): void => {
    const tabela = metadados.find(item => item.chave === campo);
    if (!tabela) {
      avisos.push(`Falta o campo ${nome} "${campo}" (tipo Tabela) nos Metadados do processo.`);
      return;
    }
    if (tabela.tipo !== 'tabela') {
      avisos.push(`O campo ${nome} "${campo}" precisa ser do tipo Tabela.`);
      return;
    }
    const existentes = (tabela.colunas || []).map(item => item.chave);
    colunas
      .filter(coluna => !!coluna.chave && existentes.indexOf(coluna.chave) < 0)
      .forEach(coluna => avisos.push(`A tabela "${tabela.rotulo}" não tem a coluna ${coluna.nome} ("${coluna.chave}").`));
  };
  conferirTabela(config.itens.campo, 'de itens', [
    { chave: config.itens.colunaItem, nome: 'do item' },
    { chave: config.itens.colunaQuantidade, nome: 'da quantidade' },
    { chave: config.itens.colunaValor, nome: 'do valor unitário' }
  ]);
  if (config.consumo.campo) {
    conferirTabela(config.consumo.campo, `de ${config.consumo.rotulo.toLowerCase()}`, [
      { chave: config.consumo.colunaItem, nome: 'do item' },
      { chave: config.consumo.colunaQuantidade, nome: 'da quantidade' },
      { chave: config.consumo.colunaValor, nome: 'do valor' }
    ]);
  }
  conferirCardsCatalogo(config.cards || [], metadados).forEach(aviso => avisos.push(aviso));
  if (config.vigencia.campo) {
    const vigencia = metadados.find(item => item.chave === config.vigencia.campo);
    if (!vigencia) {
      avisos.push(`Falta o campo de fim da vigência "${config.vigencia.campo}" (tipo Data) nos Metadados do processo.`);
    } else if (vigencia.tipo !== 'data') {
      avisos.push(`O campo de fim da vigência "${config.vigencia.campo}" precisa ser do tipo Data.`);
    }
  }
  return avisos;
};

// ------------------------------------------------------------
// Números e datas
// ------------------------------------------------------------

// "1.234,56" · "1234,56" · "1234.56" · "162.3" → número (NaN se vazio).
export const lerNumero = (
  valor: unknown
): number => {
  const bruto = texto(valor).replace(/\s|R\$/g, '');
  if (!bruto) {
    return NaN;
  }
  const normal = bruto.indexOf(',') >= 0
    ? bruto.replace(/\./g, '').replace(',', '.')
    : bruto;
  const numero = Number(normal);
  return isFinite(numero) ? numero : NaN;
};

const numeroOuZero = (valor: unknown): number => {
  const numero = lerNumero(valor);
  return isNaN(numero) ? 0 : numero;
};

export const formatarNumero = (
  valor: number,
  casas?: number
): string => {
  if (!isFinite(valor)) {
    return '—';
  }
  const fixas = casas === undefined
    ? (Math.round(valor) === valor ? 0 : 2)
    : casas;
  const [inteiro, fracao] = Math.abs(valor).toFixed(fixas).split('.');
  const milhar = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${valor < 0 ? '-' : ''}${milhar}${fracao ? `,${fracao}` : ''}`;
};

export const formatarMoeda = (
  valor: number
): string =>
  `R$ ${formatarNumero(valor, 2)}`;

// "2027-03-31" ou "31/03/2027" → Date (meia-noite local); undefined.
export const lerData = (
  valor: unknown
): Date | undefined => {
  const bruto = texto(valor);
  let ano = 0;
  let mes = 0;
  let dia = 0;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(bruto);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(bruto);
  if (iso) {
    ano = Number(iso[1]); mes = Number(iso[2]); dia = Number(iso[3]);
  } else if (br) {
    ano = Number(br[3]); mes = Number(br[2]); dia = Number(br[1]);
  } else {
    return undefined;
  }
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia ? data : undefined;
};

const dois = (numero: number): string => (numero < 10 ? `0${numero}` : String(numero));

export const formatarData = (
  valor: unknown
): string => {
  const data = valor instanceof Date ? valor : lerData(valor);
  return data ? `${dois(data.getDate())}/${dois(data.getMonth() + 1)}/${data.getFullYear()}` : '';
};

const diasEntre = (de: Date, ate: Date): number =>
  Math.round((new Date(ate.getFullYear(), ate.getMonth(), ate.getDate()).getTime() -
    new Date(de.getFullYear(), de.getMonth(), de.getDate()).getTime()) / 86400000);

// ------------------------------------------------------------
// Saldo
// ------------------------------------------------------------

export type SituacaoSaldo = 'ok' | 'baixo' | 'esgotado' | 'excedido';

export interface ISaldoItem {
  linha: LinhaTabela;
  item: string;
  quantidade: number;
  valorUnitario: number;
  usada: number;
  saldo: number;
  // 0–100 (quantidade 0 = 0).
  percentualSaldo: number;
  valorTotal: number;
  valorUsado: number;
  valorSaldo: number;
  situacao: SituacaoSaldo;
}

export interface ISaldoCatalogo {
  itens: ISaldoItem[];
  valorTotal: number;
  valorUsado: number;
  valorSaldo: number;
  // Linhas de consumo preenchidas.
  consumos: number;
  // Itens citados no consumo que não existem na tabela de itens.
  itensOrfaos: string[];
}

export const normalizarItem = (nome: string): string =>
  texto(nome)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

export const calcularSaldo = (
  config: IConfigCatalogo,
  valores: Record<string, string>
): ISaldoCatalogo => {
  const linhasItens = lerLinhasTabela(valores[config.itens.campo])
    .filter(linha => !!texto(linha[config.itens.colunaItem]));

  const precoPorItem: Record<string, number> = {};
  linhasItens.forEach(linha => {
    precoPorItem[normalizarItem(linha[config.itens.colunaItem])] = numeroOuZero(linha[config.itens.colunaValor]);
  });

  const usadoPorItem: Record<string, { quantidade: number; valor: number; nome: string }> = {};
  let consumos = 0;
  if (config.consumo.campo) {
    lerLinhasTabela(valores[config.consumo.campo]).forEach(linha => {
      const nome = texto(linha[config.consumo.colunaItem]);
      const quantidade = numeroOuZero(linha[config.consumo.colunaQuantidade]);
      if (!nome || quantidade === 0) {
        return;
      }
      consumos++;
      const chave = normalizarItem(nome);
      const proprio = config.consumo.colunaValor ? lerNumero(linha[config.consumo.colunaValor]) : NaN;
      const unitario = isNaN(proprio) ? (precoPorItem[chave] || 0) : proprio;
      const atual = usadoPorItem[chave] || { quantidade: 0, valor: 0, nome };
      atual.quantidade += quantidade;
      atual.valor += quantidade * unitario;
      usadoPorItem[chave] = atual;
    });
  }

  const conhecidos: string[] = [];
  const itens = linhasItens.map(linha => {
    const item = texto(linha[config.itens.colunaItem]);
    const chave = normalizarItem(item);
    conhecidos.push(chave);
    const quantidade = numeroOuZero(linha[config.itens.colunaQuantidade]);
    const valorUnitario = numeroOuZero(linha[config.itens.colunaValor]);
    const uso = usadoPorItem[chave] || { quantidade: 0, valor: 0 };
    const saldo = quantidade - uso.quantidade;
    const percentualSaldo = quantidade > 0 ? Math.max(0, (saldo / quantidade) * 100) : 0;
    const situacao: SituacaoSaldo =
      saldo < 0 ? 'excedido'
        : saldo === 0 ? 'esgotado'
          : percentualSaldo <= config.saldoBaixoPercentual ? 'baixo'
            : 'ok';
    return {
      linha,
      item,
      quantidade,
      valorUnitario,
      usada: uso.quantidade,
      saldo,
      percentualSaldo,
      valorTotal: quantidade * valorUnitario,
      valorUsado: uso.valor,
      valorSaldo: saldo * valorUnitario,
      situacao
    };
  });

  return {
    itens,
    valorTotal: itens.reduce((soma, item) => soma + item.valorTotal, 0),
    valorUsado: itens.reduce((soma, item) => soma + item.valorUsado, 0),
    valorSaldo: itens.reduce((soma, item) => soma + item.valorSaldo, 0),
    consumos,
    itensOrfaos: Object.keys(usadoPorItem)
      .filter(chave => conhecidos.indexOf(chave) < 0)
      .map(chave => usadoPorItem[chave].nome)
  };
};

// ------------------------------------------------------------
// Alertas (vigência e saldo)
// ------------------------------------------------------------

export interface IAlertaCatalogo {
  tipo: 'vigencia' | 'saldo';
  nivel: 'alerta' | 'erro';
  texto: string;
}

export const alertasDoRegistro = (
  config: IConfigCatalogo,
  valores: Record<string, string>,
  hoje: Date
): IAlertaCatalogo[] => {
  const alertas: IAlertaCatalogo[] = [];
  if (config.vigencia.campo) {
    const fim = lerData(valores[config.vigencia.campo]);
    if (fim) {
      const dias = diasEntre(hoje, fim);
      if (dias < 0) {
        alertas.push({ tipo: 'vigencia', nivel: 'erro', texto: `Vigência encerrada em ${formatarData(fim)}` });
      } else if (dias <= config.vigencia.alertaDias) {
        alertas.push({
          tipo: 'vigencia',
          nivel: 'alerta',
          texto: dias === 0 ? `Vigência termina hoje (${formatarData(fim)})` : `Vigência termina em ${dias} dia(s) (${formatarData(fim)})`
        });
      }
    }
  }
  const saldo = calcularSaldo(config, valores);
  const excedidos = saldo.itens.filter(item => item.situacao === 'excedido').length;
  const esgotados = saldo.itens.filter(item => item.situacao === 'esgotado').length;
  const baixos = saldo.itens.filter(item => item.situacao === 'baixo').length;
  if (excedidos > 0) {
    alertas.push({ tipo: 'saldo', nivel: 'erro', texto: `${excedidos} item(ns) com uso acima da quantidade` });
  }
  if (saldo.itensOrfaos.length > 0) {
    alertas.push({ tipo: 'saldo', nivel: 'erro', texto: `${saldo.itensOrfaos.length} item(ns) em ${config.consumo.rotulo.toLowerCase()} fora da tabela de itens` });
  }
  if (esgotados > 0) {
    alertas.push({ tipo: 'saldo', nivel: 'erro', texto: `${esgotados} item(ns) sem saldo` });
  }
  if (baixos > 0) {
    alertas.push({ tipo: 'saldo', nivel: 'alerta', texto: `${baixos} item(ns) com saldo baixo (até ${formatarNumero(config.saldoBaixoPercentual)}%)` });
  }
  return alertas;
};

// ------------------------------------------------------------
// Conferência antes de concluir uma etapa
// ------------------------------------------------------------

// Os valores que a etapa vai gravar deixam o saldo coerente? Um item do
// consumo precisa existir na tabela de itens e nenhum item pode ficar
// com uso acima da quantidade. Devolve os erros (vazio = pode seguir).
export const conferirSaldoAoConcluir = (
  config: IConfigCatalogo,
  valores: Record<string, string>
): string[] => {
  const erros: string[] = [];
  const saldo = calcularSaldo(config, valores);
  saldo.itensOrfaos.forEach(nome =>
    erros.push(`${config.consumo.rotulo}: o item "${nome}" não está na tabela de itens (confira o nome).`));
  saldo.itens
    .filter(item => item.situacao === 'excedido')
    .forEach(item => erros.push(
      `"${item.item}": ${config.consumo.rotulo.toLowerCase()} somam ${formatarNumero(item.usada)}, acima da quantidade (${formatarNumero(item.quantidade)}).`
    ));
  const nomes = saldo.itens.map(item => normalizarItem(item.item));
  nomes
    .filter((nome, indice) => nomes.indexOf(nome) !== indice)
    .filter((nome, indice, lista) => lista.indexOf(nome) === indice)
    .forEach(nome => erros.push(`Há mais de um item chamado "${(saldo.itens.find(item => normalizarItem(item.item) === nome) as ISaldoItem).item}" na tabela de itens.`));
  return erros;
};
