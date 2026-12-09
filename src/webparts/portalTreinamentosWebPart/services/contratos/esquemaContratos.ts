// ============================================================
// CONTRATOS — ESQUEMA NO DATAVERSE
//
// Nomes lógicos das 3 tabelas do módulo e das colunas, e os valores
// gravados como TEXTO (o portal não usa colunas de Escolha: situação e
// status são texto, como em Fornecedores). Os nomes DEVEM ser iguais
// aos de scripts/dataverse/criar-tabelas-contratos.ps1.
//
//   dgt_contrato               espelho do contrato de cobrança do CIGAM
//                              (chave alternativa dgt_chave_contrato em
//                              dgt_name = código do contrato) + estado
//                              no portal (esfera manual, aviso D-70)
//   dgt_contratooportunidade   uma linha por tentativa de oportunidade
//   dgt_contratosincronizacao  uma linha por execução da sincronização
//
// O código do contrato tem "/", "." e espaço (ex.: 039/2020, 01.2021,
// LOC FRT): NUNCA montar URL com a chave (dgt_contratos(dgt_name='…')).
// A leitura é sempre por $filter com o valor escapado (valorOData).
// ============================================================

export const TABELAS_CONTRATOS = {
  contrato: 'dgt_contrato',
  oportunidade: 'dgt_contratooportunidade',
  sincronizacao: 'dgt_contratosincronizacao'
};

export const COL_CONTRATO = {
  id: 'dgt_contratoid',
  codigo: 'dgt_name',
  descricao: 'dgt_descricao',
  unidade: 'dgt_unidade',
  solucao: 'dgt_solucao',
  projeto: 'dgt_projeto',
  contratanteCodigo: 'dgt_contratantecodigo',
  contratanteNome: 'dgt_contratantenome',
  municipio: 'dgt_municipio',
  uf: 'dgt_uf',
  tipoEmpresaCigam: 'dgt_tipoempresacigam',
  objeto: 'dgt_objeto',
  esferaManual: 'dgt_esferamanual',
  esferaManualPor: 'dgt_esferamanualpor',
  esferaManualEm: 'dgt_esferamanualem',
  esfera: 'dgt_esfera',
  dataInicio: 'dgt_datainicio',
  dataTermino: 'dgt_datatermino',
  prazoIndeterminado: 'dgt_prazoindeterminado',
  renovacaoAutomatica: 'dgt_renovacaoautomatica',
  valorParcela: 'dgt_valorparcela',
  observacao: 'dgt_observacao',
  ativoCigam: 'dgt_ativocigam',
  sincronizadoEm: 'dgt_sincronizadoem',
  avisoEm: 'dgt_avisoem',
  avisoTermino: 'dgt_avisotermino'
};

export const CHAVE_ALTERNATIVA_CONTRATO = 'dgt_chave_contrato';

export const COL_OPORTUNIDADE = {
  id: 'dgt_contratooportunidadeid',
  nome: 'dgt_name',
  // Lookup: leitura em _dgt_contrato_value; gravação em dgt_Contrato@odata.bind.
  contratoValor: '_dgt_contrato_value',
  contratoBind: 'dgt_Contrato@odata.bind',
  crm: 'dgt_crm',
  termino: 'dgt_termino',
  situacao: 'dgt_situacao',
  idExterno: 'dgt_idexterno',
  linkExterno: 'dgt_linkexterno',
  http: 'dgt_http',
  mensagem: 'dgt_mensagem',
  justificativa: 'dgt_justificativa',
  reenvio: 'dgt_reenvio',
  solicitadoPor: 'dgt_solicitadopor',
  criadoEm: 'createdon'
};

export const COL_SINCRONIZACAO_CONTRATOS = {
  id: 'dgt_contratosincronizacaoid',
  nome: 'dgt_name',
  situacao: 'dgt_situacao',
  solicitadoPor: 'dgt_solicitadopor',
  inicio: 'dgt_inicio',
  fim: 'dgt_fim',
  lidos: 'dgt_lidos',
  criados: 'dgt_criados',
  atualizados: 'dgt_atualizados',
  desativados: 'dgt_desativados',
  erro: 'dgt_erro',
  criadoEm: 'createdon'
};

// ------------------------------------------------------------
// Valores (texto)
// ------------------------------------------------------------

export type Esfera = 'Público' | 'Privado' | 'Sem esfera';
export type EsferaManual = '' | 'Público' | 'Privado';

export const ESFERA: { publico: Esfera; privado: Esfera; sem: Esfera } = {
  publico: 'Público',
  privado: 'Privado',
  sem: 'Sem esfera'
};

// Tipo de empresa do contratante no CIGAM (GEEMPRES.Tipo_de_empresa).
export const TIPO_EMPRESA_PUBLICO = 10;
export const TIPO_EMPRESA_PRIVADO = 15;

// Objeto do contrato (CTCONTRA.Cd_objeto) — só SUGESTÃO na aba
// Pendências; nunca define a esfera sozinho.
export const OBJETOS_SUGEREM_PUBLICO = [19, 27];
export const OBJETOS_SUGEREM_PRIVADO = [26];

export type CrmDestino = 'Dynamics' | 'RD Station';

export const CRM: { dynamics: CrmDestino; rdStation: CrmDestino } = {
  dynamics: 'Dynamics',
  rdStation: 'RD Station'
};

export type SituacaoOportunidade = 'Enviada' | 'Criada' | 'Erro';

export const SITUACAO_OPORTUNIDADE: { enviada: SituacaoOportunidade; criada: SituacaoOportunidade; erro: SituacaoOportunidade } = {
  enviada: 'Enviada',
  criada: 'Criada',
  erro: 'Erro'
};

// "Em andamento" é opcional: o plugin da fase 2 pode marcar ao começar.
export type SituacaoSincronizacaoContratos = 'Pendente' | 'Em andamento' | 'Concluída' | 'Erro';

export const SITUACAO_SINCRONIZACAO: {
  pendente: SituacaoSincronizacaoContratos;
  emAndamento: SituacaoSincronizacaoContratos;
  concluida: SituacaoSincronizacaoContratos;
  erro: SituacaoSincronizacaoContratos;
} = {
  pendente: 'Pendente',
  emAndamento: 'Em andamento',
  concluida: 'Concluída',
  erro: 'Erro'
};

// Fila de e-mails do portal (dgt_implemail) — gravada pelo fluxo D-70.
export const TIPO_EMAIL_VENCIMENTO = 'contratoVencimento';
export const PREFIXO_MOTIVO_VENCIMENTO = 'contrato-venc';

// ------------------------------------------------------------
// Regras de prazo
// ------------------------------------------------------------

// Lista: término até hoje + 180 dias (inclui os vencidos).
export const JANELA_LISTA_DIAS = 180;

// Aviso por e-mail: 70 dias antes do término.
export const DIAS_AVISO = 70;

// Pedido de sincronização Pendente/Em andamento sem resposta há mais
// que isto é tratado como travado: o portal libera um novo pedido.
export const MINUTOS_SEM_RESPOSTA_SINCRONIZACAO = 30;

// Valor para $filter: aspas simples dobradas e codificado para a URL
// (o código do contrato pode ter "/", "&", "#", "+" e espaço).
export const valorOData = (valor: string): string =>
  encodeURIComponent(String(valor || '').replace(/'/g, "''"));
