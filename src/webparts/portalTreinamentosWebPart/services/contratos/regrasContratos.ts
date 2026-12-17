import {
  ESFERA,
  Esfera,
  EsferaManual,
  JANELA_LISTA_DIAS,
  DIAS_AVISO,
  OBJETOS_SUGEREM_PRIVADO,
  OBJETOS_SUGEREM_PUBLICO,
  SITUACAO_OPORTUNIDADE,
  TIPO_EMPRESA_PRIVADO,
  TIPO_EMPRESA_PUBLICO,
  CRM,
  CrmDestino
} from './esquemaContratos';

import {
  IContrato,
  IContratoOportunidade,
  IContratoSincronizacao
} from './modeloContratos';

// ============================================================
// CONTRATOS — REGRAS (puras, testadas em regrasContratos.test.ts)
//
// A lista reproduz o relatório "Contratos de Cobrança próximos da data
// de término": natureza C e situação A no CIGAM (a sincronização só
// traz esses; dgt_ativocigam = false para quem saiu), SEM renovação
// automática, sem prazo indeterminado (término vazio ou igual ao
// início) e término até hoje + 180 dias, incluindo os vencidos.
//
// Datas: sempre data LOCAL, sem fuso (yyyy-mm-dd → meia-noite local),
// como diasAte em services/fornecedores/situacaoDocumental.ts.
// ============================================================

// Data local (sem hora) a partir de yyyy-mm-dd (ignora hora/fuso, se vier).
const dataLocal = (iso: string): Date | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
};

// yyyy-mm-dd de uma data (partes locais).
export const isoData = (data: Date): string => {
  const dois = (n: number): string => (n < 10 ? `0${n}` : String(n));
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
};

// Só a parte da data (yyyy-mm-dd) de um valor do Dataverse.
export const soData = (valor: string): string => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(valor || '');
  return m ? m[1] : '';
};

export const somarDias = (iso: string, dias: number): string => {
  const data = dataLocal(iso);
  if (!data) {
    return '';
  }
  data.setDate(data.getDate() + dias);
  return isoData(data);
};

// Dias até o término (negativo = vencido; undefined = sem data).
export const diasParaTermino = (termino: string, hoje: Date = new Date()): number | undefined => {
  const data = dataLocal(termino);
  if (!data) {
    return undefined;
  }
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((data.getTime() - base.getTime()) / 86400000);
};

// ------------------------------------------------------------
// Prazo indeterminado e esfera
// ------------------------------------------------------------

// Término vazio ou igual ao início = prazo indeterminado (fora da lista
// e do aviso, como no relatório atual).
export const ehPrazoIndeterminado = (inicio: string, termino: string): boolean => {
  const fim = soData(termino);
  return !fim || fim === soData(inicio);
};

// Número de um código do CIGAM ("010", " 10", "000015" → 10, 15).
const numeroCodigo = (valor: string): number | undefined => {
  const limpo = String(valor || '').trim();
  if (!/^\d+$/.test(limpo)) {
    return undefined;
  }
  return Number(limpo);
};

// Esfera pelo tipo de empresa do CIGAM: 10 = Público, 15 = Privado.
export const esferaDoTipoEmpresa = (tipoEmpresa: string): Esfera => {
  const n = numeroCodigo(tipoEmpresa);
  return n === TIPO_EMPRESA_PUBLICO ? ESFERA.publico : n === TIPO_EMPRESA_PRIVADO ? ESFERA.privado : ESFERA.sem;
};

// manual > tipo de empresa (10/15) > Sem esfera.
export const calcularEsfera = (tipoEmpresa: string, manual: EsferaManual | string | undefined): Esfera => {
  const m = String(manual || '').trim();
  if (m === ESFERA.publico || m === ESFERA.privado) {
    return m as Esfera;
  }
  return esferaDoTipoEmpresa(tipoEmpresa);
};

// O que a classificação manual grava (as DUAS colunas na mesma
// atualização: sem recalcular dgt_esfera, o aviso só sairia depois da
// próxima sincronização).
export const dadosDaClassificacao = (
  tipoEmpresa: string,
  manual: EsferaManual
): { esferaManual: EsferaManual; esfera: Esfera } => ({
  esferaManual: manual,
  esfera: calcularEsfera(tipoEmpresa, manual)
});

// Sugestão pelo objeto do contrato (só texto de ajuda em Pendências).
export const sugestaoEsferaPorObjeto = (objeto: string): Esfera | undefined => {
  const n = numeroCodigo(objeto);
  if (n === undefined) {
    return undefined;
  }
  if (OBJETOS_SUGEREM_PUBLICO.indexOf(n) >= 0) {
    return ESFERA.publico;
  }
  if (OBJETOS_SUGEREM_PRIVADO.indexOf(n) >= 0) {
    return ESFERA.privado;
  }
  return undefined;
};

// CRM da oportunidade pela esfera (Sem esfera = bloqueado).
export const crmDaEsfera = (esfera: Esfera): CrmDestino | undefined =>
  esfera === ESFERA.publico ? CRM.dynamics : esfera === ESFERA.privado ? CRM.rdStation : undefined;

// ------------------------------------------------------------
// Lista e faixas
// ------------------------------------------------------------

export type FaixaContrato = 'vencido' | 'ate70' | '71a180' | 'fora';

export const ROTULO_FAIXA: Record<Exclude<FaixaContrato, 'fora'>, string> = {
  vencido: 'Vencidos',
  ate70: 'Até 70 dias',
  '71a180': '71 a 180 dias'
};

// vencido (< 0) · até 70 (0 a 70) · 71 a 180 · fora (> 180 ou sem data).
export const faixaDoContrato = (dias: number | undefined): FaixaContrato => {
  if (dias === undefined) {
    return 'fora';
  }
  if (dias < 0) {
    return 'vencido';
  }
  if (dias <= DIAS_AVISO) {
    return 'ate70';
  }
  if (dias <= JANELA_LISTA_DIAS) {
    return '71a180';
  }
  return 'fora';
};

export type CorDias = 'vermelho' | 'amarelo' | 'azul';

// ≤ 0 vermelho · 1 a 70 amarelo · > 70 azul.
export const corDosDias = (dias: number): CorDias =>
  dias <= 0 ? 'vermelho' : dias <= DIAS_AVISO ? 'amarelo' : 'azul';

export const contratoIndeterminado = (c: Pick<IContrato, 'prazoIndeterminado' | 'dataInicio' | 'dataTermino'>): boolean =>
  c.prazoIndeterminado || ehPrazoIndeterminado(c.dataInicio, c.dataTermino);

export const entraNaLista = (
  c: Pick<IContrato, 'ativoCigam' | 'prazoIndeterminado' | 'renovacaoAutomatica' | 'dataInicio' | 'dataTermino'>,
  hoje: Date = new Date()
): boolean => {
  if (!c.ativoCigam || c.renovacaoAutomatica || contratoIndeterminado(c)) {
    return false;
  }
  const dias = diasParaTermino(c.dataTermino, hoje);
  return dias !== undefined && dias <= JANELA_LISTA_DIAS;
};

// Ordem da aba Vencendo: término do mais antigo ao mais distante
// (empate: código do contrato).
export const ordenarPorTermino = <T extends Pick<IContrato, 'dataTermino' | 'codigo'>>(lista: T[]): T[] =>
  lista.slice().sort((a, b) =>
    soData(a.dataTermino).localeCompare(soData(b.dataTermino)) || a.codigo.localeCompare(b.codigo));

// Pendência de classificação: está na lista e sem esfera.
export const ehPendenteDeEsfera = (c: IContrato, hoje: Date = new Date()): boolean =>
  c.esfera === ESFERA.sem && entraNaLista(c, hoje);

// ------------------------------------------------------------
// Oportunidade
// ------------------------------------------------------------

// Já existe oportunidade Enviada ou Criada para o término atual?
// Então uma nova exige justificativa (e fica marcada como reenvio).
export const exigeJustificativa = (
  oportunidades: Array<Pick<IContratoOportunidade, 'termino' | 'situacao'>>,
  terminoAtual: string
): boolean => {
  const termino = soData(terminoAtual);
  return !!termino && oportunidades.some(o =>
    soData(o.termino) === termino &&
    (o.situacao === SITUACAO_OPORTUNIDADE.enviada || o.situacao === SITUACAO_OPORTUNIDADE.criada));
};

// Oportunidade mais recente (para a coluna da lista).
export const ultimaOportunidade = <T extends Pick<IContratoOportunidade, 'criadoEm'>>(lista: T[]): T | undefined =>
  lista.slice().sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)))[0];

// Motivo do bloqueio do botão "Criar oportunidade" (vazio = liberado).
export const bloqueioOportunidade = (c: Pick<IContrato, 'esfera' | 'dataTermino' | 'ativoCigam'>): string => {
  if (!c.ativoCigam) {
    return 'Contrato não está mais ativo no CIGAM.';
  }
  if (c.esfera === ESFERA.sem) {
    return 'Contrato sem esfera: classifique como Público ou Privado na aba Pendências.';
  }
  if (!soData(c.dataTermino)) {
    return 'Contrato sem data de término.';
  }
  return '';
};

// Observação do CIGAM: quebras de linha viram " | " (como a sincronização grava).
export const observacaoEmUmaLinha = (texto: string): string =>
  String(texto || '').replace(/\s*(\r\n|\r|\n)+\s*/g, ' | ').trim();

// ------------------------------------------------------------
// Sincronização diária (MaaxBot → fluxo "DGT - Contratos - Receber do
// MaaxBot", por volta das 06h). O MaaxBot só confirma que os dados
// chegaram ao fluxo; por isso a tela avisa quando a última sincronização
// concluída ficou velha (nenhuma nas últimas HORAS_SINCRONIZACAO_ATRASADA).
// ------------------------------------------------------------

export const HORARIO_SINCRONIZACAO = '06h';
export const HORAS_SINCRONIZACAO_ATRASADA = 30;

export const sincronizacaoAtrasada = (
  concluida: Pick<IContratoSincronizacao, 'fim' | 'solicitadoEm'> | undefined,
  agora: number = Date.now()
): boolean => {
  if (!concluida) {
    return true;
  }
  const quando = new Date(concluida.fim || concluida.solicitadoEm).getTime();
  return isNaN(quando) || agora - quando > HORAS_SINCRONIZACAO_ATRASADA * 3600000;
};
