import {
  formatarOpcoesMarcadas
} from '../fluxo/valorListaMultipla';

import {
  IFluxoMetadado,
  TipoCampoFluxo
} from '../../models/Fluxo';

import {
  lerValorUsuario
} from '../fluxo/valorUsuario';

import {
  lerValorArea
} from '../fluxo/valorArea';

import {
  lerValorDocumentos,
  rotuloDocumento
} from '../fluxo/valorDocumento';

import {
  formatarValorArquivo
} from '../fluxo/valorArquivo';

import {
  lerLinhasTabela
} from '../fluxo/valoresTabela';

// ============================================================
// VALORES DOS CAMPOS DOS AMBIENTES NO BANCO (dgt_ambientevalor)
//
// Os valores do formulário de um registro ficam em JSON
// (dgt_ambienteregistro.dgt_valoresjson), que o Dataverse não indexa:
// não dá para filtrar, ordenar nem montar relatório por eles.
//
// Por isso TODOS os campos com valor são gravados também em
// dgt_ambientevalor, com o valor em coluna tipada:
//   • campo simples   → uma linha (Linha e Coluna vazias);
//   • campo de tabela → uma linha por CÉLULA preenchida
//                       (Linha = 1, 2, 3…; Coluna = chave da coluna).
// Ficam de fora só avaliação, componente, arquivo e título (têm
// estrutura própria e não um valor comparável).
//
// Nesta fase o JSON continua sendo a FONTE e a tabela é uma cópia
// recriável ("Reindexar registros"): por isso as linhas podem ser
// atualizadas e removidas sem perder histórico (o histórico do
// registro fica no estado do fluxo). Ver docs/ambientes.md.
//
// Este arquivo é puro (sem Dataverse): monta as linhas e o plano de
// gravação. A gravação fica em AmbienteValoresService.ts.
// ============================================================

// Tipos de campo gravados na tabela.
export const TIPOS_GRAVADOS: TipoCampoFluxo[] = [
  'texto',
  'textoLongo',
  'lista',
  'listaMultipla',
  'simNao',
  'flag',
  'numero',
  'data',
  'usuario',
  'area',
  'documento',
  'documentos',
  'tabela'
];

export const campoGravado = (
  tipo?: TipoCampoFluxo
): boolean =>
  !!tipo && TIPOS_GRAVADOS.indexOf(tipo) >= 0;

// Tamanho da coluna dgt_valortexto (ver criar-tabelas-ambientes.ps1).
export const TAMANHO_VALOR_TEXTO = 400;

export interface ILinhaValorIndexado {
  chave: string;
  rotulo: string;
  tipo: TipoCampoFluxo;
  // Campo de tabela: número da linha (1, 2, 3…) e coluna da célula.
  linha?: number;
  coluna?: string;
  rotuloColuna?: string;
  // Sempre preenchido: o valor legível (nome do usuário, dd/mm/aaaa…).
  texto: string;
  numero?: number;
  // aaaa-mm-dd
  data?: string;
  usuarioId?: string;
  areaId?: string;
}

type ValorConvertido = Pick<ILinhaValorIndexado, 'texto' | 'numero' | 'data' | 'usuarioId' | 'areaId'>;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const cortar = (
  valor: string
): string =>
  valor.length > TAMANHO_VALOR_TEXTO
    ? `${valor.substring(0, TAMANHO_VALOR_TEXTO - 1)}…`
    : valor;

// Número como o motor aceita ("1234.5", "1234,5" ou "1.234,50").
export const lerNumeroCampo = (
  valor: string
): number | undefined => {
  const texto = valor.trim();
  if (!texto) {
    return undefined;
  }
  const normalizado =
    texto.indexOf(',') >= 0
      ? texto.replace(/\./g, '').replace(',', '.')
      : texto;
  const numero = Number(normalizado);
  return isFinite(numero) ? numero : undefined;
};

// Data gravada pelo portal (aaaa-mm-dd…) ou digitada (dd/mm/aaaa).
export const lerDataCampo = (
  valor: string
): string | undefined => {
  const texto = valor.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : undefined;
};

const dataBr = (
  iso: string
): string => {
  const partes = iso.split('-');
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
};

// Converte um valor (de campo ou de célula) para as colunas tipadas.
// Valor fora do formato não quebra: fica só o texto.
export const converterValor = (
  tipo: string,
  bruto: string
): ValorConvertido => {
  switch (tipo) {
    case 'numero':
      return { texto: cortar(bruto), numero: lerNumeroCampo(bruto) };
    case 'data': {
      const data = lerDataCampo(bruto);
      return { texto: data ? dataBr(data) : cortar(bruto), data };
    }
    case 'listaMultipla':
      return { texto: cortar(formatarOpcoesMarcadas(bruto) || bruto) };
    case 'flag':
    case 'simNao': {
      const v = bruto.toLowerCase();
      return { texto: v === 'sim' ? 'Sim' : v === 'nao' || v === 'não' ? 'Não' : cortar(bruto) };
    }
    case 'usuario': {
      const usuario = lerValorUsuario(bruto);
      return usuario
        ? { texto: cortar(usuario.nome || usuario.email || usuario.id), usuarioId: GUID.test(usuario.id) ? usuario.id : undefined }
        : { texto: cortar(bruto) };
    }
    case 'area': {
      const area = lerValorArea(bruto);
      return area
        ? {
          texto: cortar(area.sigla && area.nome ? `${area.sigla} — ${area.nome}` : (area.nome || area.sigla || area.id)),
          areaId: GUID.test(area.id) ? area.id : undefined
        }
        : { texto: cortar(bruto) };
    }
    case 'documento':
    case 'documentos': {
      const documentos = lerValorDocumentos(bruto);
      return { texto: cortar(documentos.length > 0 ? documentos.map(rotuloDocumento).join('; ') : bruto) };
    }
    // Arquivo numa célula de tabela: só o nome (o endereço fica no registro).
    case 'arquivo':
      return { texto: cortar(formatarValorArquivo(bruto)) };
    default:
      return { texto: cortar(bruto) };
  }
};

// Linhas de um registro: uma por campo simples com valor e uma por
// célula preenchida dos campos de tabela. Vazio não gera linha.
export const linhasIndexadas = (
  metadados: IFluxoMetadado[] | undefined,
  valores: Record<string, string> | undefined
): ILinhaValorIndexado[] => {

  const resultado: ILinhaValorIndexado[] = [];
  const vistos: string[] = [];

  (metadados || [])
    .filter(meta => campoGravado(meta.tipo))
    .forEach(meta => {

      if (vistos.indexOf(meta.chave) >= 0) {
        return;
      }
      vistos.push(meta.chave);

      const bruto = String((valores || {})[meta.chave] || '').trim();
      if (!bruto) {
        return;
      }

      const base = { chave: meta.chave, rotulo: meta.rotulo || meta.chave, tipo: meta.tipo };

      if (meta.tipo !== 'tabela') {
        resultado.push({ ...base, ...converterValor(meta.tipo, bruto) });
        return;
      }

      const colunas = meta.colunas || [];
      lerLinhasTabela(bruto).forEach((linhaTabela, indice) => {
        colunas.forEach(coluna => {
          const celula = String(linhaTabela[coluna.chave] || '').trim();
          if (!celula) {
            return;
          }
          resultado.push({
            ...base,
            linha: indice + 1,
            coluna: coluna.chave,
            rotuloColuna: coluna.rotulo || coluna.chave,
            ...converterValor(coluna.tipo, celula)
          });
        });
      });
    });

  return resultado;
};

// ------------------------------------------------------------
// Plano de gravação: compara as linhas gravadas com as novas.
// ------------------------------------------------------------

// Identidade de uma linha: campo + (linha e coluna, nas tabelas).
export const identidadeLinha = (
  linha: { chave: string; linha?: number; coluna?: string }
): string =>
  `${linha.chave}|${linha.linha || ''}|${linha.coluna || ''}`;

export interface ILinhaGravada {
  id: string;
  // identidadeLinha() do que está gravado.
  identidade: string;
  // assinaturaLinha() do que está gravado.
  assinatura: string;
}

export interface IPlanoSincronizacao {
  criar: ILinhaValorIndexado[];
  atualizar: Array<{ id: string; linha: ILinhaValorIndexado }>;
  excluir: string[];
}

export const assinaturaLinha = (
  linha: Partial<ILinhaValorIndexado>
): string =>
  JSON.stringify([
    linha.rotulo || '',
    linha.tipo || '',
    linha.rotuloColuna || '',
    linha.texto || '',
    linha.numero === undefined || linha.numero === null ? '' : Number(linha.numero),
    (linha.data || '').substring(0, 10),
    (linha.usuarioId || '').toLowerCase(),
    (linha.areaId || '').toLowerCase()
  ]);

export const planoSincronizacao = (
  gravadas: ILinhaGravada[],
  novas: ILinhaValorIndexado[]
): IPlanoSincronizacao => {

  const plano: IPlanoSincronizacao = { criar: [], atualizar: [], excluir: [] };
  const usadas: string[] = [];

  novas.forEach(linha => {
    const identidade = identidadeLinha(linha);
    const existente = gravadas.find(item => item.identidade === identidade && usadas.indexOf(item.id) < 0);
    if (!existente) {
      plano.criar.push(linha);
      return;
    }
    usadas.push(existente.id);
    if (existente.assinatura !== assinaturaLinha(linha)) {
      plano.atualizar.push({ id: existente.id, linha });
    }
  });

  // Campo esvaziado, linha de tabela removida, campo excluído do
  // processo ou linha duplicada: sai da tabela.
  gravadas
    .filter(item => usadas.indexOf(item.id) < 0)
    .forEach(item => plano.excluir.push(item.id));

  return plano;
};

// Campos de uma definição que vão para a tabela (tela de configuração).
export const metadadosGravados = (
  metadados: IFluxoMetadado[] | undefined
): IFluxoMetadado[] =>
  (metadados || []).filter(meta => campoGravado(meta.tipo));
