// ============================================================
// FORNECEDORES — ANOTAÇÕES E REFERÊNCIAS (cálculo puro, testável)
//
// Notas datadas no detalhe do fornecedor (texto livre, quem escreveu,
// quando), mais novas primeiro. Ficam na tabela de histórico
// (dgt_fornecedorhistorico), sem coluna nova:
//   dgt_name         "Anotação" | "Referência"
//                    (+ " (excluída)" quando excluída)
//   dgt_descricao    o texto; a referência vira
//                    "Empresa: … · Contato: … · Observação: …"
//   dgt_usuarionome  autor
//   createdon        data
//
// Editar e excluir: só o autor (pelo nome gravado) ou o administrador
// do módulo. Excluir não apaga a linha (o histórico é trilha de
// auditoria e a função de segurança não tem "Excluir"): só a marca
// como excluída, e ela some da lista.
// ============================================================

import { IHistoricoFornecedor } from './modeloFornecedores';

export type TipoAnotacao = 'Anotação' | 'Referência';

export const TIPOS_ANOTACAO: TipoAnotacao[] = ['Anotação', 'Referência'];

export const SUFIXO_EXCLUIDA = ' (excluída)';

export const AVISO_ANOTACOES =
  'Não registre CPF, dados bancários nem dados pessoais sensíveis (saúde, religião, opinião política etc.).';

export interface IAnotacaoFornecedor {
  id: string;
  tipo: TipoAnotacao;
  texto: string;
  autor: string;
  quando: string;
}

export interface IReferenciaComercial {
  empresa: string;
  contato: string;
  observacao: string;
}

// Linha ATIVA de anotação/referência (as excluídas ficam de fora).
export const ehAnotacao = (acao: string): boolean =>
  TIPOS_ANOTACAO.indexOf((acao || '').trim() as TipoAnotacao) >= 0;

// Qualquer linha de anotação, ativa ou excluída (some da aba Histórico,
// que mostra só "Anotação editada/excluída").
export const ehLinhaDeAnotacao = (acao: string): boolean => {
  const a = (acao || '').trim();
  return ehAnotacao(a) || TIPOS_ANOTACAO.some(t => a === `${t}${SUFIXO_EXCLUIDA}`);
};

export const anotacoesDoHistorico = (linhas: IHistoricoFornecedor[]): IAnotacaoFornecedor[] =>
  linhas
    .filter(h => ehAnotacao(h.acao))
    .map(h => ({ id: h.id, tipo: h.acao.trim() as TipoAnotacao, texto: h.descricao, autor: h.usuario, quando: h.quando }))
    .sort((a, b) => (b.quando || '').localeCompare(a.quando || ''));

const limpar = (v: string): string => (v || '').replace(/\s+/g, ' ').trim();

export const textoReferencia = (r: IReferenciaComercial): string =>
  [
    limpar(r.empresa) ? `Empresa: ${limpar(r.empresa)}` : '',
    limpar(r.contato) ? `Contato: ${limpar(r.contato)}` : '',
    limpar(r.observacao) ? `Observação: ${limpar(r.observacao)}` : ''
  ].filter(Boolean).join(' · ');

const normalizarNome = (v: string): string =>
  (v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

export const podeAlterarAnotacao = (a: Pick<IAnotacaoFornecedor, 'autor'>, usuarioNome: string, administra: boolean): boolean =>
  administra || (!!normalizarNome(a.autor) && normalizarNome(a.autor) === normalizarNome(usuarioNome));

const MARCA_EDICAO = /\n?\(editada em [^)]*\)\s*$/;

const dataBr = (d: Date): string => {
  const p = (n: number): string => (n < 10 ? `0${n}` : String(n));
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
};

// Texto sem a marca de edição (para abrir no editor).
export const textoSemMarcaEdicao = (texto: string): string => (texto || '').replace(MARCA_EDICAO, '');

// Texto editado com a marca "(editada em dd/mm/aaaa por X)" (só a última).
export const textoEditado = (novoTexto: string, quem: string, quando: Date = new Date()): string =>
  `${textoSemMarcaEdicao(novoTexto).trim()}\n(editada em ${dataBr(quando)} por ${limpar(quem) || '—'})`;
