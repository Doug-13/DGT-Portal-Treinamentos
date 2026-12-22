import {
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  aplicarCalculos,
  lerLinhasTabela,
  linhasPreenchidas
} from '../fluxo/valoresTabela';

// ============================================================
// CARDS (INDICADORES) DO CATÁLOGO
//
// O administrador cria os cards em Personalizar telas › Apresentação:
// cada card tem um nome, um CÁLCULO e um FORMATO. Eles aparecem no
// alto do registro e, os marcados "na lista", no card de cada registro
// da visão geral.
//
// Cálculos:
//   campo       → valor de um campo do registro (ex.: Fim da vigência)
//   somaColuna  → Σ de uma coluna de tabela (ex.: Σ Quantidade Atual)
//   somaProduto → Σ (coluna A × coluna B) por linha
//                 (ex.: Σ Quantidade Atual × Valor unitário = saldo R$)
//   contagem    → nº de linhas preenchidas de uma tabela
//   cards       → card A (operação) card B (ex.: Total − Saldo;
//                 Saldo ÷ Total em % )
//
// Nas somas, "se vazia, usar" troca a coluna A por outra na linha em
// que ela estiver vazia (ex.: Quantidade Atual vazia → Quantidade).
// ============================================================

export type CalculoCardCatalogo = 'campo' | 'somaColuna' | 'somaProduto' | 'contagem' | 'cards';

export type FormatoCardCatalogo = 'numero' | 'moeda' | 'percentual' | 'data' | 'texto';

export type OperacaoCardCatalogo = '-' | '+' | '*' | '/';

export interface ICardCatalogo {
  id: string;
  rotulo: string;
  calculo: CalculoCardCatalogo;
  // campo: o campo; somas e contagem: a tabela.
  campo?: string;
  colunaA?: string;
  // Coluna usada na linha em que a colunaA está vazia.
  colunaASeVazia?: string;
  // somaProduto: a coluna que multiplica.
  colunaB?: string;
  // cards: ids dos outros cards.
  cardA?: string;
  operacao?: OperacaoCardCatalogo;
  cardB?: string;
  formato: FormatoCardCatalogo;
  casas?: number;
  // Mostra "de <valor do outro card>" e uma barra (este ÷ outro).
  compararCom?: string;
  // Aparece no card do registro na visão geral.
  lista?: boolean;
}

export const CALCULOS_CARD: Array<{ valor: CalculoCardCatalogo; rotulo: string }> = [
  { valor: 'somaProduto', rotulo: 'Soma de coluna × coluna (tabela)' },
  { valor: 'somaColuna', rotulo: 'Soma de uma coluna (tabela)' },
  { valor: 'contagem', rotulo: 'Quantidade de linhas (tabela)' },
  { valor: 'campo', rotulo: 'Valor de um campo' },
  { valor: 'cards', rotulo: 'Conta entre dois cards' }
];

export const FORMATOS_CARD: Array<{ valor: FormatoCardCatalogo; rotulo: string }> = [
  { valor: 'moeda', rotulo: 'Moeda (R$)' },
  { valor: 'numero', rotulo: 'Número' },
  { valor: 'percentual', rotulo: 'Percentual (%)' },
  { valor: 'data', rotulo: 'Data' },
  { valor: 'texto', rotulo: 'Texto' }
];

export const OPERACOES_CARD: Array<{ valor: OperacaoCardCatalogo; rotulo: string }> = [
  { valor: '-', rotulo: '−' },
  { valor: '+', rotulo: '+' },
  { valor: '*', rotulo: '×' },
  { valor: '/', rotulo: '÷' }
];

const texto = (valor: unknown): string =>
  valor === undefined || valor === null ? '' : String(valor).trim();

const numero = (valor: unknown): number => {
  const bruto = texto(valor).replace(/\s|R\$/g, '');
  if (!bruto) {
    return NaN;
  }
  const n = Number(bruto.indexOf(',') >= 0 ? bruto.replace(/\./g, '').replace(',', '.') : bruto);
  return isFinite(n) ? n : NaN;
};

// ------------------------------------------------------------
// Configuração
// ------------------------------------------------------------

export const novoCardCatalogo = (
  existentes: ICardCatalogo[]
): ICardCatalogo => {
  let indice = existentes.length + 1;
  while (existentes.some(card => card.id === `card${indice}`)) {
    indice++;
  }
  return { id: `card${indice}`, rotulo: `Card ${indice}`, calculo: 'somaProduto', formato: 'moeda' };
};

export const normalizarCardsCatalogo = (
  bruto: unknown
): ICardCatalogo[] => {
  if (!Array.isArray(bruto)) {
    return [];
  }
  const ids: string[] = [];
  return bruto
    .filter(item => item && typeof item === 'object')
    .slice(0, 12)
    .map((item, posicao) => {
      const origem = item as Partial<ICardCatalogo>;
      let id = texto(origem.id).replace(/[^A-Za-z0-9_-]/g, '') || `card${posicao + 1}`;
      while (ids.indexOf(id) >= 0) {
        id = `${id}x`;
      }
      ids.push(id);
      const calculo = CALCULOS_CARD.some(c => c.valor === origem.calculo) ? origem.calculo as CalculoCardCatalogo : 'somaColuna';
      const formato = FORMATOS_CARD.some(f => f.valor === origem.formato) ? origem.formato as FormatoCardCatalogo : 'numero';
      const casas = Number(origem.casas);
      const card: ICardCatalogo = {
        id,
        // Sem trim: o nome é normalizado a cada tecla no editor.
        rotulo: origem.rotulo === undefined || origem.rotulo === null ? `Card ${posicao + 1}` : String(origem.rotulo).substring(0, 60),
        calculo,
        formato
      };
      const opcional = (chave: keyof ICardCatalogo): void => {
        const valor = texto(origem[chave]);
        if (valor) {
          (card as unknown as Record<string, string>)[chave] = valor;
        }
      };
      ['campo', 'colunaA', 'colunaASeVazia', 'colunaB', 'cardA', 'cardB', 'compararCom'].forEach(chave => opcional(chave as keyof ICardCatalogo));
      if (calculo === 'cards') {
        card.operacao = OPERACOES_CARD.some(o => o.valor === origem.operacao) ? origem.operacao : '-';
      }
      if (isFinite(casas) && casas >= 0 && casas <= 6 && texto(origem.casas) !== '') {
        card.casas = Math.round(casas);
      }
      if (origem.lista) {
        card.lista = true;
      }
      return card;
    });
};

// Problemas da configuração (o card aparece com "—" mesmo assim).
export const conferirCardsCatalogo = (
  cards: ICardCatalogo[],
  metadados: IFluxoMetadado[]
): string[] => {
  const avisos: string[] = [];
  cards.forEach(card => {
    const nome = `Card "${card.rotulo}"`;
    if (card.calculo === 'cards') {
      [card.cardA, card.cardB].forEach(id => {
        if (!id) {
          avisos.push(`${nome}: escolha os dois cards da conta.`);
        } else if (id === card.id) {
          avisos.push(`${nome}: não pode usar ele mesmo.`);
        } else if (!cards.some(item => item.id === id)) {
          avisos.push(`${nome}: usa um card que não existe mais.`);
        }
      });
    } else {
      const meta = metadados.find(item => item.chave === card.campo);
      if (!card.campo) {
        avisos.push(`${nome}: escolha o ${card.calculo === 'campo' ? 'campo' : 'campo do tipo tabela'}.`);
      } else if (!meta) {
        avisos.push(`${nome}: o campo "${card.campo}" não existe nos Metadados.`);
      } else if (card.calculo !== 'campo' && meta.tipo !== 'tabela') {
        avisos.push(`${nome}: "${meta.rotulo}" precisa ser do tipo Tabela.`);
      } else if (card.calculo === 'somaColuna' || card.calculo === 'somaProduto') {
        const colunas = (meta.colunas || []).map(item => item.chave);
        const exigidas = card.calculo === 'somaProduto' ? [card.colunaA, card.colunaB] : [card.colunaA];
        exigidas.forEach(chave => {
          if (!chave) {
            avisos.push(`${nome}: escolha a${card.calculo === 'somaProduto' ? 's duas colunas' : ' coluna'} da soma.`);
          } else if (colunas.indexOf(chave) < 0) {
            avisos.push(`${nome}: a tabela "${meta.rotulo}" não tem a coluna "${chave}".`);
          }
        });
        if (card.colunaASeVazia && colunas.indexOf(card.colunaASeVazia) < 0) {
          avisos.push(`${nome}: a tabela "${meta.rotulo}" não tem a coluna "${card.colunaASeVazia}".`);
        }
      }
    }
    if (card.compararCom && !cards.some(item => item.id === card.compararCom && item.id !== card.id)) {
      avisos.push(`${nome}: "comparar com" aponta para um card que não existe.`);
    }
  });
  return avisos.filter((aviso, posicao) => avisos.indexOf(aviso) === posicao);
};

// ------------------------------------------------------------
// Cálculo
// ------------------------------------------------------------

export interface IValorCard {
  // Número do card (NaN = sem valor) ou o texto/data do campo.
  numero: number;
  texto: string;
}

// Valores de todos os cards de um registro.
export const calcularCardsCatalogo = (
  cards: ICardCatalogo[],
  valores: Record<string, string>,
  metadados?: IFluxoMetadado[]
): Record<string, IValorCard> => {
  const resultado: Record<string, IValorCard> = {};
  const linhasDe = (campo: string): Array<Record<string, string>> => {
    const meta = (metadados || []).find(item => item.chave === campo);
    const linhas = linhasPreenchidas(lerLinhasTabela(valores[campo] || ''));
    return meta && meta.colunas ? aplicarCalculos(linhas, meta.colunas) : linhas;
  };

  const calcular = (card: ICardCatalogo, caminho: string[]): IValorCard => {
    if (resultado[card.id]) {
      return resultado[card.id];
    }
    if (caminho.indexOf(card.id) >= 0) {
      return { numero: NaN, texto: '' };
    }
    let valor: IValorCard = { numero: NaN, texto: '' };
    if (card.calculo === 'campo' && card.campo) {
      const bruto = texto(valores[card.campo]);
      valor = { numero: numero(bruto), texto: bruto };
    } else if ((card.calculo === 'somaColuna' || card.calculo === 'somaProduto') && card.campo && card.colunaA) {
      let soma = 0;
      let algum = false;
      linhasDe(card.campo).forEach(linha => {
        let a = numero(linha[card.colunaA as string]);
        if (isNaN(a) && card.colunaASeVazia) {
          a = numero(linha[card.colunaASeVazia]);
        }
        const b = card.calculo === 'somaProduto' ? numero(linha[card.colunaB || '']) : 1;
        if (!isNaN(a) && !isNaN(b)) {
          soma += a * b;
          algum = true;
        }
      });
      valor = { numero: algum ? Number(soma.toFixed(6)) : 0, texto: '' };
    } else if (card.calculo === 'contagem' && card.campo) {
      valor = { numero: linhasDe(card.campo).length, texto: '' };
    } else if (card.calculo === 'cards') {
      const a = cards.find(item => item.id === card.cardA);
      const b = cards.find(item => item.id === card.cardB);
      const va = a ? calcular(a, caminho.concat(card.id)).numero : NaN;
      const vb = b ? calcular(b, caminho.concat(card.id)).numero : NaN;
      const conta =
        card.operacao === '+' ? va + vb
          : card.operacao === '*' ? va * vb
            : card.operacao === '/' ? (vb === 0 ? NaN : va / vb)
              : va - vb;
      // Percentual de uma divisão: 0,25 → 25%.
      const ajustado = card.operacao === '/' && card.formato === 'percentual' ? conta * 100 : conta;
      valor = { numero: isFinite(ajustado) ? Number(ajustado.toFixed(6)) : NaN, texto: '' };
    }
    resultado[card.id] = valor;
    return valor;
  };

  cards.forEach(card => calcular(card, []));
  return resultado;
};

const formatarBr = (valor: number, casas: number, minimo: number = 0): string =>
  valor.toLocaleString('pt-BR', { minimumFractionDigits: minimo, maximumFractionDigits: casas });

export const formatarValorCard = (
  card: ICardCatalogo,
  valor: IValorCard | undefined
): string => {
  if (!valor) {
    return '—';
  }
  if (card.formato === 'data') {
    const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor.texto);
    return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : (valor.texto || '—');
  }
  if (card.formato === 'texto') {
    return valor.texto || (isNaN(valor.numero) ? '—' : formatarBr(valor.numero, 2));
  }
  if (isNaN(valor.numero)) {
    return '—';
  }
  const casas = card.casas;
  if (card.formato === 'moeda') {
    return `R$ ${formatarBr(valor.numero, casas === undefined ? 2 : casas, casas === undefined ? 2 : casas)}`;
  }
  if (card.formato === 'percentual') {
    return `${formatarBr(valor.numero, casas === undefined ? 1 : casas)}%`;
  }
  return formatarBr(valor.numero, casas === undefined ? 2 : casas);
};

// Percentual deste card em relação ao "comparar com" (0–100+), ou
// undefined quando não há comparação.
export const percentualComparado = (
  card: ICardCatalogo,
  valores: Record<string, IValorCard>
): number | undefined => {
  if (!card.compararCom) {
    return undefined;
  }
  const atual = valores[card.id];
  const referencia = valores[card.compararCom];
  if (!atual || !referencia || isNaN(atual.numero) || isNaN(referencia.numero) || referencia.numero === 0) {
    return undefined;
  }
  return (atual.numero / referencia.numero) * 100;
};
