import {
  CrmDestino,
  Esfera,
  EsferaManual,
  SituacaoOportunidade,
  SituacaoSincronizacaoContratos
} from './esquemaContratos';

// ============================================================
// CONTRATOS — MODELO (o que a tela usa)
//
// Datas "somente data" (início, término, término avisado) chegam do
// Dataverse como yyyy-mm-dd e ficam assim; datas com hora (aviso em,
// sincronizado em) ficam no ISO do Dataverse.
// ============================================================

export interface IContrato {
  id: string;
  codigo: string;               // Cd_contrato (chave alternativa)
  descricao: string;
  unidade: string;
  solucao: string;
  projeto: string;
  contratanteCodigo: string;
  contratanteNome: string;
  municipio: string;
  uf: string;
  tipoEmpresaCigam: string;     // "10" Público, "15" Privado, outro/vazio = Sem esfera
  objeto: string;               // Cd_objeto (só sugestão de esfera)
  esferaManual: EsferaManual;   // definida na aba Pendências
  esferaManualPor: string;
  esferaManualEm: string;
  esfera: Esfera;               // manual > tipo de empresa > Sem esfera
  dataInicio: string;           // yyyy-mm-dd
  dataTermino: string;          // yyyy-mm-dd
  prazoIndeterminado: boolean;
  renovacaoAutomatica: boolean;
  valorParcela?: number;
  observacao: string;
  ativoCigam: boolean;
  sincronizadoEm: string;
  avisoEm: string;              // quando o aviso D-70 foi gravado na fila
  avisoTermino: string;         // término que gerou o aviso (yyyy-mm-dd)
}

export interface IContratoOportunidade {
  id: string;
  contratoId: string;
  crm: CrmDestino | '';
  termino: string;              // término do contrato no clique (yyyy-mm-dd)
  situacao: SituacaoOportunidade | '';
  idExterno: string;
  linkExterno: string;
  http: string;
  mensagem: string;
  justificativa: string;
  reenvio: boolean;
  solicitadoPor: string;
  criadoEm: string;
}

export interface IContratoSincronizacao {
  id: string;
  situacao: SituacaoSincronizacaoContratos;
  solicitadoPor: string;
  solicitadoEm: string;         // createdon
  inicio: string;
  fim: string;
  lidos?: number;
  criados?: number;
  atualizados?: number;
  desativados?: number;
  erro: string;
}

// Linha da fila de e-mails (dgt_implemail) de um aviso D-70 já gravado.
export interface IAvisoContratoFila {
  id: string;
  para: string;
  motivo: string;
  termino: string;              // tirado do motivo (contrato-venc:<código>:<término>)
  status: string;               // Pendente / Enviado / Falha
  criadoEm: string;
}

export interface IDadosContratos {
  disponivel: boolean;          // false = tabelas ainda não criadas
  contratos: IContrato[];       // ativos no CIGAM
  oportunidades: IContratoOportunidade[];
  oportunidadesDisponivel: boolean;
  ultimaSincronizacao?: IContratoSincronizacao;   // a mais recente (qualquer situação)
  ultimaConcluida?: IContratoSincronizacao;       // a última Concluída
  sincronizacaoDisponivel: boolean;
}
