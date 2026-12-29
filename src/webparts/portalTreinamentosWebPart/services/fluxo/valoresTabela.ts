import {
  ehFlag,
  ehSimNao
} from './tipoFlag';

import {
  IColunaTabela,
  ModoColunaEtapa,
  OperacaoCalculoColuna
} from '../../models/Fluxo';

import {
  formatarValorUsuario,
  validarValorUsuario
} from './valorUsuario';

import {
  formatarValorDocumentos,
  validarValorDocumentos
} from './valorDocumento';

import {
  formatarValorArea,
  validarValorArea
} from './valorArea';

import {
  formatarValorArquivo,
  validarValorArquivo
} from './valorArquivo';

// ============================================================
// VALORES DE METADADOS DO TIPO TABELA
//
// O valor de um campo tabela é guardado como texto JSON: uma lista
// de linhas, cada linha um objeto { chaveDaColuna: valor }.
//   [{"item":"Parafuso","quantidade":"10"}, ...]
// ============================================================

export type LinhaTabela = Record<string, string>;

// ------------------------------------------------------------
// Colunas calculadas (tipo 'calculado'): A (operação) B
// ------------------------------------------------------------

export const OPERACOES_CALCULO: Array<{ valor: OperacaoCalculoColuna; rotulo: string }> = [
  { valor: '-', rotulo: '−' },
  { valor: '+', rotulo: '+' },
  { valor: '*', rotulo: '×' },
  { valor: '/', rotulo: '÷' }
];

const TIPOS_OPERANDO = ['numero', 'data', 'calculado'];

const lerNumeroCelula = (
  valor: string
): number | undefined => {
  const texto = (valor || '').trim().replace(/\s|R\$/g, '');
  if (!texto) {
    return undefined;
  }
  const normal = texto.indexOf(',') >= 0 ? texto.replace(/\./g, '').replace(',', '.') : texto;
  const numero = Number(normal);
  return Number.isNaN(numero) ? undefined : numero;
};

const lerDiaCelula = (
  valor: string
): number | undefined => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec((valor || '').trim());
  return partes ? Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3])) / 86400000 : undefined;
};

// Valor de uma coluna calculada numa linha ('' se faltar operando,
// divisão por zero ou configuração inválida). Grava com ponto
// decimal, como as colunas Número.
export const calcularCelula = (
  coluna: IColunaTabela,
  linha: LinhaTabela,
  colunas: IColunaTabela[],
  profundidade: number = 0
): string => {

  const calculo = coluna.calculo;
  if (coluna.tipo !== 'calculado' || !calculo || profundidade > 10) {
    return '';
  }

  const operando = (chave: string): { numero?: number; data: boolean } => {
    const origem = colunas.find(item => item.chave === chave);
    if (!origem || origem.chave === coluna.chave) {
      return { data: false };
    }
    if (origem.tipo === 'calculado') {
      return { numero: lerNumeroCelula(calcularCelula(origem, linha, colunas, profundidade + 1)), data: false };
    }
    if (origem.tipo === 'data') {
      return { numero: lerDiaCelula(linha[chave] || ''), data: true };
    }
    return { numero: origem.tipo === 'numero' ? lerNumeroCelula(linha[chave] || '') : undefined, data: false };
  };

  const a = operando(calculo.a);
  const b = operando(calculo.b);
  // Soma e subtração de números: coluna vazia vale 0 (ex.: Quantidade
  // − Aderida sem nenhuma adesão = Quantidade). As duas vazias = vazio.
  if ((calculo.operacao === '-' || calculo.operacao === '+') && !a.data && !b.data &&
    (a.numero !== undefined || b.numero !== undefined)) {
    a.numero = a.numero === undefined ? 0 : a.numero;
    b.numero = b.numero === undefined ? 0 : b.numero;
  }
  if (a.numero === undefined || b.numero === undefined) {
    return '';
  }
  // Datas: só a diferença em dias (Data − Data).
  if ((a.data || b.data) && !(a.data && b.data && calculo.operacao === '-')) {
    return '';
  }

  const resultado =
    calculo.operacao === '+' ? a.numero + b.numero
      : calculo.operacao === '*' ? a.numero * b.numero
        : calculo.operacao === '/' ? (b.numero === 0 ? NaN : a.numero / b.numero)
          : a.numero - b.numero;

  if (!Number.isFinite(resultado)) {
    return '';
  }
  const casas = typeof calculo.casas === 'number' && calculo.casas >= 0 && calculo.casas <= 6 ? calculo.casas : 2;
  return String(Number(resultado.toFixed(casas)));
};

// Linhas com as colunas calculadas preenchidas.
export const aplicarCalculos = (
  linhas: LinhaTabela[],
  colunas: IColunaTabela[]
): LinhaTabela[] => {
  const calculadas = colunas.filter(coluna => coluna.tipo === 'calculado');
  if (calculadas.length === 0) {
    return linhas;
  }
  return linhas.map(linha => {
    const nova: LinhaTabela = { ...linha };
    calculadas.forEach(coluna => {
      const valor = calcularCelula(coluna, linha, colunas);
      if (valor) {
        nova[coluna.chave] = valor;
      } else {
        delete nova[coluna.chave];
      }
    });
    return nova;
  });
};

// Problemas na configuração das colunas calculadas.
export const conferirColunasCalculadas = (
  colunas: IColunaTabela[]
): string[] => {
  const erros: string[] = [];
  colunas.filter(coluna => coluna.tipo === 'calculado').forEach(coluna => {
    const calculo = coluna.calculo;
    if (!calculo || !calculo.a || !calculo.b) {
      erros.push(`a coluna calculada "${coluna.rotulo}" precisa das duas colunas do cálculo`);
      return;
    }
    if (OPERACOES_CALCULO.every(item => item.valor !== calculo.operacao)) {
      erros.push(`a coluna calculada "${coluna.rotulo}" tem operação inválida (use -, +, * ou /)`);
    }
    [calculo.a, calculo.b].forEach(chave => {
      const origem = colunas.find(item => item.chave === chave);
      if (!origem) {
        erros.push(`a coluna calculada "${coluna.rotulo}" usa a coluna "${chave}", que não existe`);
      } else if (origem.chave === coluna.chave) {
        erros.push(`a coluna calculada "${coluna.rotulo}" não pode usar ela mesma`);
      } else if (TIPOS_OPERANDO.indexOf(origem.tipo) < 0) {
        erros.push(`a coluna calculada "${coluna.rotulo}" só pode usar colunas Número, Data ou Calculado ("${origem.rotulo}" é ${origem.tipo})`);
      }
    });
    const tipoA = (colunas.find(item => item.chave === calculo.a) || { tipo: '' }).tipo;
    const tipoB = (colunas.find(item => item.chave === calculo.b) || { tipo: '' }).tipo;
    if ((tipoA === 'data' || tipoB === 'data') && !(tipoA === 'data' && tipoB === 'data' && calculo.operacao === '-')) {
      erros.push(`na coluna calculada "${coluna.rotulo}", datas só podem ser subtraídas de outra data (resultado em dias)`);
    }
    // Ciclo: A usa B que usa A...
    const visitar = (chave: string, caminho: string[]): boolean => {
      if (caminho.indexOf(chave) >= 0) {
        return true;
      }
      const atual = colunas.find(item => item.chave === chave);
      return !!(atual && atual.tipo === 'calculado' && atual.calculo &&
        (visitar(atual.calculo.a, caminho.concat(chave)) || visitar(atual.calculo.b, caminho.concat(chave))));
    };
    if (calculo.a !== coluna.chave && calculo.b !== coluna.chave &&
      (visitar(calculo.a, [coluna.chave]) || visitar(calculo.b, [coluna.chave]))) {
      erros.push(`a coluna calculada "${coluna.rotulo}" depende dela mesma (cálculo circular)`);
    }
  });
  return erros;
};

// ------------------------------------------------------------
// Linha de total (IColunaTabela.total)
// ------------------------------------------------------------

export const colunaAceitaTotal = (
  coluna: IColunaTabela
): boolean =>
  coluna.tipo === 'numero' || coluna.tipo === 'calculado';

// Alguma coluna mostra total?
export const temLinhaTotal = (
  colunas: IColunaTabela[]
): boolean =>
  colunas.some(coluna => !!coluna.total && colunaAceitaTotal(coluna));

// Soma da coluna nas linhas (vazias e inválidas não contam).
export const totalColuna = (
  coluna: IColunaTabela,
  linhas: LinhaTabela[]
): number => {
  const soma = linhas.reduce((acumulado, linha) => {
    const numero = lerNumeroCelula(linha[coluna.chave] || '');
    return acumulado + (numero === undefined ? 0 : numero);
  }, 0);
  return Number(soma.toFixed(6));
};

// Total formatado (1.234,56), ou '' se a coluna não totaliza.
export const formatarTotalColuna = (
  coluna: IColunaTabela,
  linhas: LinhaTabela[]
): string => {
  if (!coluna.total || !colunaAceitaTotal(coluna)) {
    return '';
  }
  const casas = coluna.tipo === 'calculado' && coluna.calculo && typeof coluna.calculo.casas === 'number' ? coluna.calculo.casas : 2;
  return totalColuna(coluna, linhas).toLocaleString('pt-BR', { maximumFractionDigits: casas });
};

// Fórmula legível: "Quantidade − Consumido".
export const descreverCalculo = (
  coluna: IColunaTabela,
  colunas: IColunaTabela[]
): string => {
  const calculo = coluna.calculo;
  if (!calculo) {
    return '';
  }
  const nome = (chave: string): string => (colunas.find(item => item.chave === chave) || { rotulo: chave }).rotulo;
  const operacao = (OPERACOES_CALCULO.find(item => item.valor === calculo.operacao) || { rotulo: calculo.operacao }).rotulo;
  return `${nome(calculo.a)} ${operacao} ${nome(calculo.b)}`;
};

export const lerLinhasTabela = (
  valor: string | undefined
): LinhaTabela[] => {

  if (!valor) {
    return [];
  }

  try {
    const dados =
      JSON.parse(valor) as unknown;

    if (!Array.isArray(dados)) {
      return [];
    }

    return dados
      .filter(linha => !!linha && typeof linha === 'object')
      .map(
        linha => {
          const resultado: LinhaTabela = {};

          Object.keys(linha as Record<string, unknown>).forEach(
            chave => {
              const celula = (linha as Record<string, unknown>)[chave];
              resultado[chave] = celula === undefined || celula === null ? '' : String(celula);
            }
          );

          return resultado;
        }
      );
  } catch {
    return [];
  }
};

export const gravarLinhasTabela = (
  linhas: LinhaTabela[]
): string =>
  linhas.length === 0
    ? ''
    : JSON.stringify(linhas);

// Linha sem nenhum valor preenchido não conta.
export const linhasPreenchidas = (
  linhas: LinhaTabela[]
): LinhaTabela[] =>
  linhas.filter(
    linha => Object.keys(linha).some(chave => (linha[chave] || '').trim() !== '')
  );

export const validarCelula = (
  coluna: IColunaTabela,
  valor: string
): string | undefined => {

  const texto =
    (valor || '').trim();

  // Calculada: o portal preenche; nada a validar.
  if (coluna.tipo === 'calculado') {
    return undefined;
  }

  // Flag: vazio = desmarcada; obrigatória = precisa estar marcada.
  if (ehFlag(coluna.tipo)) {
    return coluna.obrigatoria && texto !== 'sim' ? `marque "${coluna.rotulo}"` : undefined;
  }

  if (!texto) {
    return coluna.obrigatoria
      ? `preencha "${coluna.rotulo}"`
      : undefined;
  }

  if (coluna.tipo === 'numero' && Number.isNaN(Number(texto.replace(',', '.')))) {
    return `"${coluna.rotulo}" precisa ser um número`;
  }

  if (coluna.tipo === 'data' && !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return `"${coluna.rotulo}" precisa ser uma data`;
  }

  if (coluna.tipo === 'lista' && coluna.opcoes && coluna.opcoes.indexOf(texto) < 0) {
    return `"${coluna.rotulo}" precisa ser uma das opções`;
  }

  if (ehSimNao(coluna.tipo) && texto !== 'sim' && texto !== 'nao') {
    return `"${coluna.rotulo}" precisa ser Sim ou Não`;
  }

  // Tipos com valor JSON (mesmas regras dos metadados).
  const erroJson =
    coluna.tipo === 'usuario'
      ? validarValorUsuario(coluna.rotulo, texto)
      : coluna.tipo === 'documento' || coluna.tipo === 'documentos'
        ? validarValorDocumentos(coluna.rotulo, coluna.tipo, texto)
        : coluna.tipo === 'area'
          ? validarValorArea(coluna.rotulo, texto)
          : coluna.tipo === 'arquivo'
            ? validarValorArquivo(coluna.rotulo, texto)
            : '';

  if (erroJson) {
    // Sem o ponto final (o chamador monta a frase).
    return erroJson.replace(/\.$/, '');
  }

  return undefined;
};

// ------------------------------------------------------------
// Colunas por etapa (IFluxoCampo.modoColunas)
// ------------------------------------------------------------

// Coluna com a obrigatoriedade DESTA etapa ("obrigatoria"/"opcional").
const comObrigatoriedadeDaEtapa = (
  coluna: IColunaTabela,
  modo: ModoColunaEtapa | undefined
): IColunaTabela =>
  modo === 'obrigatoria' ? { ...coluna, obrigatoria: true }
    : modo === 'opcional' ? { ...coluna, obrigatoria: false }
      : coluna;

// Colunas que aparecem na etapa (todas, menos as ocultas), já com a
// obrigatoriedade da etapa.
export const colunasVisiveis = (
  colunas: IColunaTabela[],
  modoColunas?: Record<string, ModoColunaEtapa>
): IColunaTabela[] =>
  colunas
    .filter(coluna => !modoColunas || modoColunas[coluna.chave] !== 'oculta')
    .map(coluna => comObrigatoriedadeDaEtapa(coluna, modoColunas && modoColunas[coluna.chave]));

// Colunas que podem ser alteradas (e validadas) na etapa: sem modo,
// "obrigatoria" ou "opcional".
export const colunasEditaveis = (
  colunas: IColunaTabela[],
  modoColunas?: Record<string, ModoColunaEtapa>
): IColunaTabela[] =>
  colunas
    .filter(coluna => !modoColunas || !modoColunas[coluna.chave] || modoColunas[coluna.chave] === 'obrigatoria' || modoColunas[coluna.chave] === 'opcional')
    .map(coluna => comObrigatoriedadeDaEtapa(coluna, modoColunas && modoColunas[coluna.chave]));

export const MODOS_COLUNA_ETAPA: ModoColunaEtapa[] = ['oculta', 'leitura', 'obrigatoria', 'opcional'];

// Só os modos válidos de colunas que existem (o resto é descartado).
export const limparModoColunas = (
  colunas: IColunaTabela[],
  modoColunas?: Record<string, unknown>
): Record<string, ModoColunaEtapa> | undefined => {
  if (!modoColunas) {
    return undefined;
  }
  const limpo: Record<string, ModoColunaEtapa> = {};
  Object.keys(modoColunas).forEach(chave => {
    const modo = modoColunas[chave];
    const coluna = colunas.find(item => item.chave === chave);
    if (!coluna || MODOS_COLUNA_ETAPA.indexOf(modo as ModoColunaEtapa) < 0) {
      return;
    }
    // "obrigatoria" numa coluna já obrigatória (ou "opcional" numa que
    // não é) é o padrão: não grava.
    if ((modo === 'obrigatoria' && coluna.obrigatoria) || (modo === 'opcional' && !coluna.obrigatoria)) {
      return;
    }
    limpo[chave] = modo as ModoColunaEtapa;
  });
  return Object.keys(limpo).length > 0 ? limpo : undefined;
};

export const validarTabela = (
  rotulo: string,
  colunas: IColunaTabela[],
  valor: string,
  obrigatorio: boolean
): string[] => {

  const erros: string[] = [];

  const linhas =
    linhasPreenchidas(lerLinhasTabela(valor));

  if (obrigatorio && linhas.length === 0) {
    erros.push(`Adicione pelo menos uma linha em "${rotulo}".`);
  }

  linhas.forEach(
    (linha, indice) => {
      colunas.forEach(
        coluna => {
          const erro =
            validarCelula(coluna, linha[coluna.chave] || '');

          if (erro) {
            erros.push(`${rotulo}, linha ${indice + 1}: ${erro}.`);
          }
        }
      );
    }
  );

  return erros;
};

export const formatarCelula = (
  coluna: IColunaTabela,
  valor: string
): string => {

  if (!valor) {
    return '';
  }

  if (ehSimNao(coluna.tipo)) {
    return valor === 'sim' ? 'Sim' : 'Não';
  }

  if (coluna.tipo === 'calculado') {
    const numero = Number(valor);
    const casas = coluna.calculo && typeof coluna.calculo.casas === 'number' ? coluna.calculo.casas : 2;
    return Number.isNaN(numero) ? valor : numero.toLocaleString('pt-BR', { maximumFractionDigits: casas });
  }

  if (coluna.tipo === 'data') {
    const partes = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : valor;
  }
  if (coluna.tipo === 'usuario') {
    return formatarValorUsuario(valor);
  }
  if (coluna.tipo === 'documento' || coluna.tipo === 'documentos') {
    return formatarValorDocumentos(valor);
  }
  if (coluna.tipo === 'area') {
    return formatarValorArea(valor);
  }
  if (coluna.tipo === 'arquivo') {
    return formatarValorArquivo(valor);
  }

  return valor;
};

export const resumoTabela = (
  valor: string
): string => {

  const quantidade =
    linhasPreenchidas(lerLinhasTabela(valor)).length;

  return quantidade === 0
    ? ''
    : `${quantidade} linha${quantidade === 1 ? '' : 's'}`;
};
