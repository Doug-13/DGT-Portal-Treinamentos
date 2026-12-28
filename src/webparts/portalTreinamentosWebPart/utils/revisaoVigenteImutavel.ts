// ------------------------------------------------------------
// REVISÃO VIGENTE É IMUTÁVEL
//
// Depois de publicada (status Vigente), a revisão não volta para
// Elaboração/Revisão/Aprovação, não é cancelada e não muda de número.
// Ela só deixa de ser a ativa quando outra revisão é publicada
// (dgt_ativa = Não) — o status continua Vigente no histórico.
// Qualquer mudança no documento exige uma NOVA revisão.
// ------------------------------------------------------------

const normalizar = (valor: string): string =>
  (valor || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export const ehStatusVigente = (status: string | undefined): boolean =>
  normalizar(status || '') === 'vigente';

// Colunas que não mudam numa revisão vigente.
export const COLUNAS_IMUTAVEIS_REVISAO_VIGENTE = ['dgt_status', 'dgt_revisao'];

// A gravação mexe no status ou no número da revisão?
export const alteraColunaImutavel = (dados: Record<string, unknown>): boolean =>
  COLUNAS_IMUTAVEIS_REVISAO_VIGENTE.some(coluna => Object.prototype.hasOwnProperty.call(dados, coluna));

// Mensagem do bloqueio (vazio = pode gravar).
export const motivoBloqueioRevisaoVigente = (
  statusAtual: string | undefined,
  rotulo: string | undefined,
  statusNovo?: string
): string => {
  if (!ehStatusVigente(statusAtual)) {
    return '';
  }
  if (statusNovo !== undefined && ehStatusVigente(statusNovo)) {
    return '';
  }
  return `A revisão ${rotulo || ''} já está vigente: o status e o número dela não podem mais ser alterados. ` +
    'Para mudar o documento, crie uma nova revisão.';
};
