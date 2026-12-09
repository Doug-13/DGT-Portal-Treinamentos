import {
  DIAS_AVISO,
  ESFERA,
  Esfera,
  PREFIXO_MOTIVO_VENCIMENTO
} from './esquemaContratos';

import {
  IContrato
} from './modeloContratos';

import {
  contratoIndeterminado,
  diasParaTermino,
  soData,
  somarDias,
  isoData
} from './regrasContratos';

// ============================================================
// CONTRATOS — AVISO D-70 (regra pura, testada em avisoVencimento.test.ts)
//
// O envio é do Power Automate ("DGT - Contratos - Aviso D-70",
// docs/contratos.md): o fluxo lista dgt_contrato, grava uma linha por
// destinatária na fila dgt_implemail e marca dgt_avisoem /
// dgt_avisotermino. Estas funções são a MESMA regra, escrita aqui para
// ficar testada e documentada num lugar só:
//   • ativo no CIGAM, sem prazo indeterminado, sem renovação automática;
//   • esfera definida (Sem esfera espera a classificação);
//   • término até hoje + 70 dias — inclui os vencidos e quem entrou na
//     lista já com menos de 70 dias (o aviso sai na primeira execução);
//   • um aviso por contrato e TÉRMINO: dgt_avisotermino vazio ou
//     diferente do término atual (aditivo = novo término = novo aviso).
//
// Destinatários: só PAPÉIS. Os e-mails ficam em variáveis do fluxo,
// nunca no código do portal.
// ============================================================

export type PapelDestinatario = 'publico1' | 'publico2' | 'privado';

export const ROTULO_PAPEL: Record<PapelDestinatario, string> = {
  publico1: 'Responsável 1 pelos contratos públicos',
  publico2: 'Responsável 2 pelos contratos públicos',
  privado: 'Responsável pelos contratos privados'
};

export const destinatariosPorEsfera = (esfera: Esfera): PapelDestinatario[] =>
  esfera === ESFERA.publico ? ['publico1', 'publico2'] : esfera === ESFERA.privado ? ['privado'] : [];

type ContratoAviso = Pick<IContrato,
  'ativoCigam' | 'prazoIndeterminado' | 'renovacaoAutomatica' | 'dataInicio' | 'dataTermino' | 'esfera' | 'avisoTermino'>;

// O contrato está na regra do aviso, sem olhar a data (para a coluna
// "Aviso": previsto ou já enviado).
export const contratoComAviso = (c: ContratoAviso): boolean =>
  c.ativoCigam &&
  !c.renovacaoAutomatica &&
  !contratoIndeterminado(c) &&
  c.esfera !== ESFERA.sem &&
  !!soData(c.dataTermino);

// Já foi avisado para o término atual?
export const avisadoNoTerminoAtual = (c: Pick<IContrato, 'avisoTermino' | 'dataTermino'>): boolean =>
  !!soData(c.avisoTermino) && soData(c.avisoTermino) === soData(c.dataTermino);

export const precisaDeAviso = (c: ContratoAviso, hoje: Date = new Date()): boolean => {
  if (!contratoComAviso(c) || avisadoNoTerminoAtual(c)) {
    return false;
  }
  const dias = diasParaTermino(c.dataTermino, hoje);
  return dias !== undefined && dias <= DIAS_AVISO;
};

export type PrevisaoAviso =
  | { quando: 'data'; data: string }     // término − 70 dias (yyyy-mm-dd)
  | { quando: 'proxima' };               // a data já passou: sai na próxima execução

// Quando o aviso deve sair (para contratos que ainda não foram avisados).
export const dataPrevistaDoAviso = (termino: string, hoje: Date = new Date()): PrevisaoAviso => {
  const data = somarDias(soData(termino), -DIAS_AVISO);
  return data && data > isoData(hoje) ? { quando: 'data', data } : { quando: 'proxima' };
};

// dgt_motivo da linha na fila: contrato-venc:<código>:<aaaa-mm-dd>.
export const motivoDaFila = (codigo: string, termino: string): string =>
  `${PREFIXO_MOTIVO_VENCIMENTO}:${String(codigo || '').trim()}:${soData(termino)}`;

// Término dentro de um motivo da fila: sempre o último pedaço (assim
// funciona mesmo se um código de contrato tiver ":").
export const terminoDoMotivo = (motivo: string): string => {
  const partes = String(motivo || '').split(':');
  return partes.length >= 3 ? soData(partes[partes.length - 1]) : '';
};

const dataBr = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

// Assunto do e-mail: "Contrato <contrato> — <contratante> vence em <dd/mm/aaaa>".
export const assuntoDoEmail = (c: Pick<IContrato, 'codigo' | 'contratanteNome' | 'dataTermino'>): string =>
  `Contrato ${String(c.codigo || '').trim()} — ${String(c.contratanteNome || '').trim()} vence em ${dataBr(c.dataTermino)}`;
