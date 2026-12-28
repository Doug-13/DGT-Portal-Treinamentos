import {
  ICicloHomologacao,
  IDeclaracoesFicha,
  IFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';

// ============================================================
// FORNECEDORES — regras do cadastro (puras, testadas):
//   • quem recebe envios (e-mail ao fornecedor, consultas pagas, ciclo);
//   • situação das declarações do item 8 (Clicksign);
//   • ficha assinada como pré-requisito do envio ao Jurídico no
//     ciclo "Cadastro inicial";
//   • representante legal x QSA da Receita (procuração);
//   • revisão periódica da base (validade do cadastro).
// ============================================================

// Fornecedor Suspenso ou inativo não recebe envios: "Solicitar
// documentos", consultas pagas (Receita, sanções, certidões) e abertura
// de ciclo. O plugin aplica a mesma regra nos lotes.
export const recebeEnvios = (f: Pick<IFornecedor, 'ativo' | 'status'>): boolean =>
  f.ativo !== false && f.status !== 'Suspenso';

export const MOTIVO_SEM_ENVIO = 'Fornecedor suspenso ou inativo: reative o cadastro antes.';

// Saiu de Suspenso/inativo para um estado que recebe envios: sugerir
// abrir um ciclo "Atualização periódica" (só sugere, não abre sozinho).
export const foiReativado = (
  antes: Pick<IFornecedor, 'ativo' | 'status'>,
  depois: Pick<IFornecedor, 'ativo' | 'status'>
): boolean => !recebeEnvios(antes) && recebeEnvios(depois);

export const MOTIVO_ATUALIZACAO_PERIODICA = 'Atualização periódica';

// ------------------------------------------------------------
// Declarações (item 8) e ficha assinada no Clicksign
// ------------------------------------------------------------

export type EstadoDeclaracoes = 'assinadas' | 'aguardando' | 'formulario' | 'naoAceitas' | 'semFicha';

export interface ISituacaoDeclaracoes {
  estado: EstadoDeclaracoes;
  texto: string;
  assinadoEm?: string;     // yyyy-mm-dd (Brasília)
  documentoUrl?: string;
  documentoId?: string;
}

const dataBr = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

// assinadoEm vem em UTC (ISO); a data mostrada é a de Brasília (UTC−3).
const dataBrasilia = (iso: string): string => {
  const t = Date.parse(iso || '');
  if (isNaN(t)) { return (iso || '').substring(0, 10); }
  const d = new Date(t - 3 * 3600 * 1000);
  const p = (n: number): string => (n < 10 ? '0' + n : String(n));
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
};

export const situacaoDeclaracoes = (d?: IDeclaracoesFicha): ISituacaoDeclaracoes => {
  if (!d) {
    return { estado: 'semFicha', texto: 'Ficha ainda não recebida' };
  }
  if (d.assinadoEm) {
    const data = dataBrasilia(d.assinadoEm);
    return {
      estado: 'assinadas',
      texto: `Assinadas em ${dataBr(data)} (${(d.origem || '').trim() || 'Clicksign'})`,
      assinadoEm: data,
      documentoUrl: d.documentoUrl || '',
      documentoId: d.documentoId || ''
    };
  }
  if (d.situacao === 'Aguardando assinatura') {
    const reenvio = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.reenviadaEm || '');
    return {
      estado: 'aguardando',
      texto: reenvio ? `Aguardando assinatura (reenviada em ${reenvio[3]}/${reenvio[2]})` : 'Aguardando assinatura'
    };
  }
  if (d.aceitas) {
    return { estado: 'formulario', texto: 'Aceitas no formulário (ficha antiga, sem assinatura no Clicksign)' };
  }
  return { estado: 'naoAceitas', texto: 'Declarações não aceitas' };
};

export const fichaAssinada = (f: Pick<IFornecedor, 'declaracoes'>): boolean =>
  situacaoDeclaracoes(f.declaracoes).estado === 'assinadas';

// Ficha assinada registrada à mão em Documentos (assinaturas durante a
// queda do webhook, tipo antigo): marca as declarações como assinadas.
// Data = emissão informada (meio-dia em Brasília, para a data exibida ser
// a mesma). undefined = já estavam assinadas (não mexe).
export const ORIGEM_REGISTRO_MANUAL = 'registro manual';
export const ORIGEM_CORRECAO_MANUAL = 'correção manual';

export const declaracoesAssinadasManualmente = (
  atual: IDeclaracoesFicha | undefined,
  emissao: string,
  documento: { id?: string; url?: string },
  origem: string = ORIGEM_REGISTRO_MANUAL
): IDeclaracoesFicha | undefined => {
  if (situacaoDeclaracoes(atual).estado === 'assinadas') { return undefined; }
  const dia = /^(\d{4}-\d{2}-\d{2})/.exec(emissao || '');
  if (!dia) { return undefined; }
  const base: IDeclaracoesFicha = { aceitas: false, representante: '', cargo: '', local: '', data: '' };
  const novo: IDeclaracoesFicha = {
    ...base,
    ...(atual || {}),
    aceitas: true,
    situacao: 'Assinadas',
    assinadoEm: `${dia[1]}T15:00:00Z`,
    origem
  };
  delete novo.envelopeId;
  if (documento.id) { novo.documentoId = documento.id; } else { delete novo.documentoId; }
  if (documento.url) { novo.documentoUrl = documento.url; } else { delete novo.documentoUrl; }
  return novo;
};

// Pré-requisito: no ciclo "Cadastro inicial", Suprimentos só envia ao
// Jurídico com a ficha assinada. Vazio = pode enviar.
export const MOTIVO_CADASTRO_INICIAL = 'Cadastro inicial';
export const ETAPA_ANALISE_SUPRIMENTOS = 'analise-suprimentos';

export const bloqueioEnvioJuridico = (
  fornecedor: Pick<IFornecedor, 'declaracoes'>,
  ciclo: Pick<ICicloHomologacao, 'motivo'>,
  elementoAtual: string,
  resultadoAcao: string,
  // Há documento Vigente do tipo da ficha assinada (registrado à mão)?
  fichaRegistrada: boolean = false
): string => {
  if (elementoAtual !== ETAPA_ANALISE_SUPRIMENTOS || resultadoAcao !== 'enviado') { return ''; }
  if ((ciclo.motivo || '').trim() !== MOTIVO_CADASTRO_INICIAL) { return ''; }
  if (fichaAssinada(fornecedor) || fichaRegistrada) { return ''; }
  return 'A ficha ainda não foi assinada no Clicksign. No cadastro inicial, ela é pré-requisito para enviar ao Jurídico: aguarde a assinatura do representante legal (aba Ficha › item 8) ou registre a ficha assinada em Documentos.';
};

// ------------------------------------------------------------
// Poderes de quem assina (representante x QSA da Receita)
// ------------------------------------------------------------

// Valores de dgt_representanteqsa (gravados pelo plugin na consulta CNPJ,
// exceto "Conferido", que o analista marca no portal).
export const QSA_NAO_CONSTA = 'Não consta';
export const QSA_CONFERIR = 'Conferir';
export const QSA_CONFERIDO = 'Conferido';
export const NOME_TIPO_PROCURACAO = 'Procuração / instrumento de poderes';
export const ALERTA_PROCURACAO = 'Representante não consta no QSA: exigir procuração';
export const ALERTA_CONFERIR_QSA = 'Nome do representante parecido com um nome do QSA: conferir os poderes';

export const exigeProcuracao = (f: Pick<IFornecedor, 'representanteQsa'>): boolean =>
  (f.representanteQsa || '').trim() === QSA_NAO_CONSTA;

// Semelhança parcial: alerta para conferência manual, sem exigir procuração.
export const qsaPedeConferencia = (f: Pick<IFornecedor, 'representanteQsa'>): boolean =>
  (f.representanteQsa || '').trim() === QSA_CONFERIR;

export const poderesConferidos = (f: Pick<IFornecedor, 'representanteQsa'>): boolean =>
  (f.representanteQsa || '').trim() === QSA_CONFERIDO;

// O botão "Conferido: tem poderes" aparece quando há alerta (não consta ou conferir).
export const podeMarcarPoderesConferidos = (f: Pick<IFornecedor, 'representanteQsa'>): boolean =>
  exigeProcuracao(f) || qsaPedeConferencia(f);

const normalizarNomePessoa = (valor: string): string =>
  (valor || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

// Mudou a pessoa (não só acento, caixa ou espaços)?
export const representanteMudou = (antes: string, depois: string): boolean =>
  normalizarNomePessoa(antes) !== normalizarNomePessoa(depois);

const normalizarNome = (valor: string): string =>
  (valor || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

export const ehTipoProcuracao = (t: Pick<ITipoDocumentoFornecedor, 'nome'>): boolean =>
  normalizarNome(t.nome) === normalizarNome(NOME_TIPO_PROCURACAO);

// ------------------------------------------------------------
// Revisão periódica da base (validade do cadastro)
// ------------------------------------------------------------

// Validade padrão quando a homologação não informa: 6 meses a partir da
// conclusão. Alterar aqui muda o padrão (docs/fornecedores.md).
export const VALIDADE_PADRAO_CADASTRO_MESES = 6;
export const DIAS_AVISO_REVISAO = 30;

const iso = (d: Date): string => {
  const p = (n: number): string => (n < 10 ? '0' + n : String(n));
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const validadePadraoCadastro = (hoje: Date = new Date(), meses: number = VALIDADE_PADRAO_CADASTRO_MESES): string => {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() + meses, hoje.getDate());
  // 31/08 + 6 meses: fevereiro não tem 31 → último dia do mês.
  if (d.getDate() !== hoje.getDate()) { d.setDate(0); }
  return iso(d);
};

export type EstadoRevisao = 'vencida' | 'em30' | 'ok' | 'sem';

export interface ISituacaoRevisao {
  estado: EstadoRevisao;
  vence: string;   // yyyy-mm-dd
  dias: number;    // negativos = vencida há N dias
}

// Só cadastros ativos, homologados e que recebem envios entram na revisão.
export const situacaoRevisao = (
  f: Pick<IFornecedor, 'ativo' | 'status' | 'validadeCadastro'>,
  hoje: Date = new Date()
): ISituacaoRevisao => {
  const vence = (f.validadeCadastro || '').substring(0, 10);
  if (!recebeEnvios(f) || f.status !== 'Homologado' || !/^\d{4}-\d{2}-\d{2}$/.test(vence)) {
    return { estado: 'sem', vence, dias: 0 };
  }
  const [a, m, d] = vence.split('-').map(Number);
  const alvo = new Date(a, m - 1, d).getTime();
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  const dias = Math.round((alvo - base) / 86400000);
  return { estado: dias < 0 ? 'vencida' : dias <= DIAS_AVISO_REVISAO ? 'em30' : 'ok', vence, dias };
};

export const ROTULO_REVISAO: Record<EstadoRevisao, string> = {
  vencida: 'Revisão vencida',
  em30: `Revisão em até ${DIAS_AVISO_REVISAO} dias`,
  ok: 'Revisão em dia',
  sem: ''
};
