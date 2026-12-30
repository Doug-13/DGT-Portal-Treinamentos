import {
  CATEGORIA_PRESTADOR_EXTERNO,
  CATEGORIA_PRESTADOR_INTERNO,
  categoriaAtual,
  IColaboradorFornecedor
} from './modeloFornecedores';

import {
  cpfValido,
  normalizarCpf
} from './colaboradores';

// ============================================================
// FORNECEDORES — PLANILHA DE PRESTADORES TERCEIROS (regras puras)
//
// O fornecedor devolve a planilha do modelo (Nome, CPF, Função) por
// e-mail; o Fluxo 2 a registra como "A conferir". No portal, "Importar
// prestadores" lê o .xlsx NO NAVEGADOR (o CPF não passa pelo plugin nem
// vai para log), mostra a prévia e grava os prestadores. Depois o arquivo
// é apagado do SharePoint (decidido: o CPF só fica na coluna protegida).
// ============================================================

export const LIMITE_LINHAS_PLANILHA = 300;

export const ehPlanilhaXlsx = (nomeArquivo: string): boolean => /\.xlsx$/i.test((nomeArquivo || '').trim());

// Categorias com prestadores terceiros (a planilha vai anexada ao pedido).
export const ehCategoriaPrestador = (categoria: string): boolean => {
  const c = categoriaAtual(categoria);
  return c === CATEGORIA_PRESTADOR_EXTERNO || c === CATEGORIA_PRESTADOR_INTERNO;
};

const semAcento = (valor: string): string =>
  (valor || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

// Valor de célula do ExcelJS → texto (texto, número, rich text,
// hyperlink, fórmula com resultado, data).
export const textoCelula = (valor: unknown): string => {
  if (valor === null || valor === undefined) {
    return '';
  }
  if (typeof valor === 'string') {
    return valor.trim();
  }
  if (typeof valor === 'number') {
    // CPF digitado como número: sem notação científica nem casas decimais.
    return Number.isInteger(valor) ? valor.toFixed(0) : String(valor);
  }
  if (typeof valor === 'boolean') {
    return valor ? 'Sim' : 'Não';
  }
  if (valor instanceof Date) {
    return valor.toISOString().substring(0, 10);
  }
  const o = valor as { richText?: Array<{ text?: string }>; text?: unknown; result?: unknown };
  if (Array.isArray(o.richText)) {
    return o.richText.map(r => r.text || '').join('').trim();
  }
  if (o.text !== undefined) {
    return textoCelula(o.text);
  }
  if (o.result !== undefined) {
    return textoCelula(o.result);
  }
  return '';
};

export interface ILinhaPlanilha {
  linha: number;      // número da linha no Excel (1 = primeira)
  nome: string;
  cpf: string;        // só dígitos (zeros à esquerda recompostos)
  funcao: string;
}

type Coluna = 'nome' | 'cpf' | 'funcao';

const colunaDoTitulo = (titulo: string): Coluna | undefined => {
  const t = semAcento(titulo).replace(/[*:]/g, '').trim();
  if (!t) { return undefined; }
  if (t === 'cpf' || t.indexOf('cpf') === 0) { return 'cpf'; }
  if (t === 'nome' || t.indexOf('nome') === 0) { return 'nome'; }
  if (t.indexOf('funcao') === 0 || t.indexOf('cargo') === 0) { return 'funcao'; }
  return undefined;
};

// O Excel apaga zeros à esquerda quando o CPF vira número: 8 a 10
// dígitos SEM pontuação são completados até 11. Com pontuação, fica
// como veio (a validação acusa).
export const cpfDaCelula = (valor: string): string => {
  const bruto = (valor || '').trim();
  if (/^\d{8,10}$/.test(bruto)) {
    return `00000000000${bruto}`.slice(-11);
  }
  const digitos = bruto.replace(/\D/g, '');
  // Mais de 11 dígitos não é cortado (cortar poderia virar um CPF válido de outra pessoa).
  return digitos.length > 11 ? digitos : normalizarCpf(digitos);
};

// Procura a linha de títulos (Nome e CPF obrigatórios) nas 15 primeiras
// linhas de cada aba, na ordem; usa a primeira aba que tiver. Linhas
// totalmente vazias são ignoradas.
export const lerLinhasPlanilha = (abas: string[][][]): { linhas: ILinhaPlanilha[]; erro: string } => {
  for (const aba of abas) {
    for (let i = 0; i < Math.min(aba.length, 15); i++) {
      const mapa: Partial<Record<Coluna, number>> = {};
      (aba[i] || []).forEach((celula, indice) => {
        const coluna = colunaDoTitulo(celula);
        if (coluna && mapa[coluna] === undefined) {
          mapa[coluna] = indice;
        }
      });
      if (mapa.nome === undefined || mapa.cpf === undefined) {
        continue;
      }
      const linhas: ILinhaPlanilha[] = [];
      for (let j = i + 1; j < aba.length; j++) {
        const linha = aba[j] || [];
        const nome = (linha[mapa.nome] || '').replace(/\s+/g, ' ').trim();
        const cpfBruto = (linha[mapa.cpf] || '').trim();
        const funcao = mapa.funcao !== undefined ? (linha[mapa.funcao] || '').replace(/\s+/g, ' ').trim() : '';
        if (!nome && !cpfBruto && !funcao) {
          continue;
        }
        linhas.push({ linha: j + 1, nome, cpf: cpfDaCelula(cpfBruto), funcao });
      }
      if (linhas.length > LIMITE_LINHAS_PLANILHA) {
        return { linhas: [], erro: `A planilha tem ${linhas.length} linhas; o limite é ${LIMITE_LINHAS_PLANILHA}. Divida em mais de um arquivo.` };
      }
      return { linhas, erro: linhas.length === 0 ? 'A planilha não tem nenhum prestador preenchido abaixo dos títulos.' : '' };
    }
  }
  return { linhas: [], erro: 'Não achei as colunas "Nome" e "CPF" (use o modelo da DGT: Nome, CPF, Função).' };
};

export type AcaoImportacao = 'novo' | 'atualizar' | 'reativar' | 'igual' | 'erro';

export interface IItemImportacao extends ILinhaPlanilha {
  acao: AcaoImportacao;
  motivo: string;
  existenteId?: string;
}

const pareceCpf = (texto: string): boolean => /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(texto || '');

// Cada linha → o que acontece na importação. Chave = CPF. Prestador já
// cadastrado sem CPF e com o mesmo nome recebe o CPF ("atualizar").
export const analisarImportacao = (
  linhas: ILinhaPlanilha[],
  existentes: Array<Pick<IColaboradorFornecedor, 'id' | 'nome' | 'funcao' | 'cpf' | 'ativo'>>
): IItemImportacao[] => {
  const vistos: Record<string, number> = {};
  return linhas.map(l => {
    const base = { ...l, funcao: l.funcao.substring(0, 120), nome: l.nome.substring(0, 200) };
    if (!base.nome) {
      return { ...base, acao: 'erro' as const, motivo: 'Nome vazio' };
    }
    if (!base.cpf) {
      return { ...base, acao: 'erro' as const, motivo: 'CPF vazio' };
    }
    if (!cpfValido(base.cpf)) {
      return { ...base, acao: 'erro' as const, motivo: 'CPF inválido (confira os dígitos)' };
    }
    if (pareceCpf(base.funcao) || pareceCpf(base.nome)) {
      return { ...base, acao: 'erro' as const, motivo: 'Número parecido com CPF fora da coluna CPF' };
    }
    if (vistos[base.cpf]) {
      return { ...base, acao: 'erro' as const, motivo: `CPF repetido na planilha (linha ${vistos[base.cpf]})` };
    }
    vistos[base.cpf] = base.linha;

    const porCpf = existentes.filter(e => e.cpf && e.cpf === base.cpf)[0];
    const porNome = porCpf ? undefined : existentes.filter(e => !e.cpf && semAcento(e.nome) === semAcento(base.nome))[0];
    const existente = porCpf || porNome;
    if (!existente) {
      return { ...base, acao: 'novo' as const, motivo: '' };
    }
    const funcaoMuda = !!base.funcao && base.funcao !== existente.funcao;
    const nomeMuda = base.nome !== existente.nome;
    if (!existente.ativo) {
      return { ...base, acao: 'reativar' as const, motivo: 'Estava desativado', existenteId: existente.id };
    }
    if (porNome) {
      return { ...base, acao: 'atualizar' as const, motivo: 'Já cadastrado sem CPF: recebe o CPF', existenteId: existente.id };
    }
    if (funcaoMuda || nomeMuda) {
      return {
        ...base, acao: 'atualizar' as const,
        motivo: [nomeMuda ? 'nome' : '', funcaoMuda ? 'função' : ''].filter(Boolean).join(' e ') + ' diferente do cadastro',
        existenteId: existente.id
      };
    }
    return { ...base, acao: 'igual' as const, motivo: 'Já cadastrado, sem mudança', existenteId: existente.id };
  });
};

export const resumoImportacao = (itens: IItemImportacao[]): Record<AcaoImportacao, number> => {
  const r: Record<AcaoImportacao, number> = { novo: 0, atualizar: 0, reativar: 0, igual: 0, erro: 0 };
  itens.forEach(i => { r[i.acao]++; });
  return r;
};
