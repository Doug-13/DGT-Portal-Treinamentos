import {
  DataverseService,
  IDataverseRecord
} from '../DataverseService';

import {
  COL_CONTRATO,
  COL_OPORTUNIDADE,
  COL_SINCRONIZACAO_CONTRATOS,
  ESFERA,
  Esfera,
  EsferaManual,
  MINUTOS_SEM_RESPOSTA_SINCRONIZACAO,
  PREFIXO_MOTIVO_VENCIMENTO,
  SITUACAO_OPORTUNIDADE,
  SITUACAO_SINCRONIZACAO,
  SituacaoSincronizacaoContratos,
  TABELAS_CONTRATOS,
  TIPO_EMAIL_VENCIMENTO,
  valorOData
} from './esquemaContratos';

import {
  IAvisoContratoFila,
  IContrato,
  IContratoOportunidade,
  IContratoSincronizacao,
  IDadosContratos
} from './modeloContratos';

import {
  bloqueioOportunidade,
  crmDaEsfera,
  dadosDaClassificacao,
  ehPendenteDeEsfera,
  exigeJustificativa,
  soData
} from './regrasContratos';

import {
  terminoDoMotivo
} from './avisoVencimento';

// ============================================================
// CONTRATOS — LEITURA E GRAVAÇÕES DA TELA
//
// Fase 1: a tela lê o Dataverse de verdade. Quem preenche dgt_contrato
// é o plugin SincronizarContratosCigamPlugin (fase 2); a tela só:
//   • classifica a esfera (administrador do módulo; grava
//     dgt_esferamanual E recalcula dgt_esfera na mesma atualização);
//   • registra a oportunidade (linha "Enviada"; a Custom API da fase 4
//     é quem fala com o CRM) — atrás da flag CONTRATOS_OPORTUNIDADE;
//   • pede a sincronização (linha "Pendente" em dgt_contratosincronizacao).
// Nada é excluído.
// ============================================================

const guid = (valor: unknown): string =>
  String(valor || '').replace(/[{}]/g, '').trim().toLowerCase();

const texto = (r: IDataverseRecord, campo: string): string => {
  const v = r[campo];
  return v === undefined || v === null ? '' : String(v);
};

const numero = (r: IDataverseRecord, campo: string): number | undefined => {
  const v = r[campo];
  if (v === undefined || v === null || v === '') {
    return undefined;
  }
  const n = Number(v);
  return isNaN(n) ? undefined : n;
};

const sim = (r: IDataverseRecord, campo: string): boolean =>
  r[campo] === true || r[campo] === 1 || r[campo] === 'true';

const ehTabelaInexistente = (erro: unknown): boolean => {
  const m = erro instanceof Error ? erro.message : String(erro || '');
  return /\b404\b|0x80060888|could not find|does not exist|não localizado/i.test(m);
};

const esferaValida = (valor: string): Esfera =>
  valor === ESFERA.publico || valor === ESFERA.privado ? valor : ESFERA.sem;

const manualValida = (valor: string): EsferaManual =>
  valor === 'Público' || valor === 'Privado' ? valor : '';

const SELECT_CONTRATO = Object.keys(COL_CONTRATO).map(k => (COL_CONTRATO as Record<string, string>)[k]).join(',');

const SELECT_OPORTUNIDADE = [
  COL_OPORTUNIDADE.id, COL_OPORTUNIDADE.contratoValor, COL_OPORTUNIDADE.crm, COL_OPORTUNIDADE.termino,
  COL_OPORTUNIDADE.situacao, COL_OPORTUNIDADE.idExterno, COL_OPORTUNIDADE.linkExterno, COL_OPORTUNIDADE.http,
  COL_OPORTUNIDADE.mensagem, COL_OPORTUNIDADE.justificativa, COL_OPORTUNIDADE.reenvio, COL_OPORTUNIDADE.solicitadoPor,
  COL_OPORTUNIDADE.criadoEm
].join(',');

const SELECT_SINCRONIZACAO = Object.keys(COL_SINCRONIZACAO_CONTRATOS)
  .map(k => (COL_SINCRONIZACAO_CONTRATOS as Record<string, string>)[k]).join(',');

export const lerContrato = (r: IDataverseRecord): IContrato => ({
  id: guid(r[COL_CONTRATO.id]),
  codigo: texto(r, COL_CONTRATO.codigo),
  descricao: texto(r, COL_CONTRATO.descricao),
  unidade: texto(r, COL_CONTRATO.unidade),
  solucao: texto(r, COL_CONTRATO.solucao),
  projeto: texto(r, COL_CONTRATO.projeto),
  contratanteCodigo: texto(r, COL_CONTRATO.contratanteCodigo),
  contratanteNome: texto(r, COL_CONTRATO.contratanteNome),
  municipio: texto(r, COL_CONTRATO.municipio),
  uf: texto(r, COL_CONTRATO.uf),
  tipoEmpresaCigam: texto(r, COL_CONTRATO.tipoEmpresaCigam),
  objeto: texto(r, COL_CONTRATO.objeto),
  esferaManual: manualValida(texto(r, COL_CONTRATO.esferaManual)),
  esferaManualPor: texto(r, COL_CONTRATO.esferaManualPor),
  esferaManualEm: texto(r, COL_CONTRATO.esferaManualEm),
  esfera: esferaValida(texto(r, COL_CONTRATO.esfera)),
  dataInicio: soData(texto(r, COL_CONTRATO.dataInicio)),
  dataTermino: soData(texto(r, COL_CONTRATO.dataTermino)),
  prazoIndeterminado: sim(r, COL_CONTRATO.prazoIndeterminado),
  renovacaoAutomatica: sim(r, COL_CONTRATO.renovacaoAutomatica),
  valorParcela: numero(r, COL_CONTRATO.valorParcela),
  observacao: texto(r, COL_CONTRATO.observacao),
  ativoCigam: sim(r, COL_CONTRATO.ativoCigam),
  sincronizadoEm: texto(r, COL_CONTRATO.sincronizadoEm),
  avisoEm: texto(r, COL_CONTRATO.avisoEm),
  avisoTermino: soData(texto(r, COL_CONTRATO.avisoTermino))
});

const lerOportunidade = (r: IDataverseRecord): IContratoOportunidade => ({
  id: guid(r[COL_OPORTUNIDADE.id]),
  contratoId: guid(r[COL_OPORTUNIDADE.contratoValor]),
  crm: (texto(r, COL_OPORTUNIDADE.crm) as IContratoOportunidade['crm']) || '',
  termino: soData(texto(r, COL_OPORTUNIDADE.termino)),
  situacao: (texto(r, COL_OPORTUNIDADE.situacao) as IContratoOportunidade['situacao']) || '',
  idExterno: texto(r, COL_OPORTUNIDADE.idExterno),
  linkExterno: texto(r, COL_OPORTUNIDADE.linkExterno),
  http: texto(r, COL_OPORTUNIDADE.http),
  mensagem: texto(r, COL_OPORTUNIDADE.mensagem),
  justificativa: texto(r, COL_OPORTUNIDADE.justificativa),
  reenvio: sim(r, COL_OPORTUNIDADE.reenvio),
  solicitadoPor: texto(r, COL_OPORTUNIDADE.solicitadoPor),
  criadoEm: texto(r, COL_OPORTUNIDADE.criadoEm)
});

const lerSincronizacao = (r: IDataverseRecord): IContratoSincronizacao => ({
  id: guid(r[COL_SINCRONIZACAO_CONTRATOS.id]),
  situacao: (texto(r, COL_SINCRONIZACAO_CONTRATOS.situacao) || SITUACAO_SINCRONIZACAO.pendente) as SituacaoSincronizacaoContratos,
  solicitadoPor: texto(r, COL_SINCRONIZACAO_CONTRATOS.solicitadoPor),
  solicitadoEm: texto(r, COL_SINCRONIZACAO_CONTRATOS.criadoEm),
  inicio: texto(r, COL_SINCRONIZACAO_CONTRATOS.inicio),
  fim: texto(r, COL_SINCRONIZACAO_CONTRATOS.fim),
  lidos: numero(r, COL_SINCRONIZACAO_CONTRATOS.lidos),
  criados: numero(r, COL_SINCRONIZACAO_CONTRATOS.criados),
  atualizados: numero(r, COL_SINCRONIZACAO_CONTRATOS.atualizados),
  desativados: numero(r, COL_SINCRONIZACAO_CONTRATOS.desativados),
  erro: texto(r, COL_SINCRONIZACAO_CONTRATOS.erro)
});

// Pedido Pendente/Em andamento recente (ainda pode ser processado).
export const sincronizacaoEmCurso = (s: IContratoSincronizacao | undefined, agora: number = Date.now()): boolean => {
  if (!s || (s.situacao !== SITUACAO_SINCRONIZACAO.pendente && s.situacao !== SITUACAO_SINCRONIZACAO.emAndamento)) {
    return false;
  }
  const inicio = s.solicitadoEm ? new Date(s.solicitadoEm).getTime() : NaN;
  return isNaN(inicio) || agora - inicio < MINUTOS_SEM_RESPOSTA_SINCRONIZACAO * 60000;
};

export class ContratosService {

  private readonly dataverse: DataverseService;

  public constructor(dataverse: DataverseService) {
    this.dataverse = dataverse;
  }

  // ---------------- leitura ----------------

  public async carregar(): Promise<IDadosContratos> {
    let contratos: IContrato[];
    try {
      const regs = await this.dataverse.listarRegistros(
        TABELAS_CONTRATOS.contrato,
        `$select=${SELECT_CONTRATO}&$filter=${COL_CONTRATO.ativoCigam} eq true&$orderby=${COL_CONTRATO.dataTermino} asc`
      );
      contratos = regs.map(lerContrato);
    } catch (erro) {
      if (ehTabelaInexistente(erro)) {
        return { disponivel: false, contratos: [], oportunidades: [], oportunidadesDisponivel: false, sincronizacaoDisponivel: false };
      }
      throw erro;
    }

    let oportunidades: IContratoOportunidade[] = [];
    let oportunidadesDisponivel = true;
    try {
      oportunidades = (await this.dataverse.listarRegistros(
        TABELAS_CONTRATOS.oportunidade,
        `$select=${SELECT_OPORTUNIDADE}&$orderby=createdon desc`
      )).map(lerOportunidade);
    } catch (erro) {
      if (!ehTabelaInexistente(erro)) {
        throw erro;
      }
      oportunidadesDisponivel = false;
    }

    let sincronizacaoDisponivel = true;
    let sincronizacoes: { ultima?: IContratoSincronizacao; ultimaConcluida?: IContratoSincronizacao } = {};
    try {
      sincronizacoes = await this.ultimasSincronizacoes();
    } catch (erro) {
      if (!ehTabelaInexistente(erro)) {
        throw erro;
      }
      sincronizacaoDisponivel = false;
    }

    return {
      disponivel: true,
      contratos,
      oportunidades,
      oportunidadesDisponivel,
      ultimaSincronizacao: sincronizacoes.ultima,
      ultimaConcluida: sincronizacoes.ultimaConcluida,
      sincronizacaoDisponivel
    };
  }

  // A mais recente (qualquer situação) e a última Concluída (CT-13: a
  // tela mostra a última sincronização válida e avisa se a mais recente
  // deu erro).
  public async ultimasSincronizacoes(): Promise<{ ultima?: IContratoSincronizacao; ultimaConcluida?: IContratoSincronizacao }> {
    const [recentes, concluidas] = await Promise.all([
      this.dataverse.listarRegistros(
        TABELAS_CONTRATOS.sincronizacao,
        `$select=${SELECT_SINCRONIZACAO}&$orderby=createdon desc&$top=1`),
      this.dataverse.listarRegistros(
        TABELAS_CONTRATOS.sincronizacao,
        `$select=${SELECT_SINCRONIZACAO}&$filter=${COL_SINCRONIZACAO_CONTRATOS.situacao} eq '${valorOData(SITUACAO_SINCRONIZACAO.concluida)}'&$orderby=createdon desc&$top=1`)
    ]);
    return {
      ultima: recentes[0] ? lerSincronizacao(recentes[0]) : undefined,
      ultimaConcluida: concluidas[0] ? lerSincronizacao(concluidas[0]) : undefined
    };
  }

  // Pendências de esfera (aviso no canto da tela): leitura leve, só dos
  // ativos sem esfera. Tabela inexistente = nenhuma.
  public async listarPendentesDeEsfera(hoje: Date = new Date()): Promise<IContrato[]> {
    try {
      const regs = await this.dataverse.listarRegistros(
        TABELAS_CONTRATOS.contrato,
        `$select=${SELECT_CONTRATO}&$filter=${COL_CONTRATO.ativoCigam} eq true and ${COL_CONTRATO.esfera} eq '${valorOData(ESFERA.sem)}'`
      );
      return regs.map(lerContrato).filter(c => ehPendenteDeEsfera(c, hoje));
    } catch (erro) {
      if (ehTabelaInexistente(erro)) {
        return [];
      }
      throw erro;
    }
  }

  // Contrato pelo código (link direto ?pagina=contratos&contrato=<código>).
  // Sempre por $filter: o código tem "/", "." e espaço.
  public async obterPorCodigo(codigo: string): Promise<IContrato | undefined> {
    const valor = String(codigo || '').trim();
    if (!valor) {
      return undefined;
    }
    const regs = await this.dataverse.listarRegistros(
      TABELAS_CONTRATOS.contrato,
      `$select=${SELECT_CONTRATO}&$filter=${COL_CONTRATO.codigo} eq '${valorOData(valor)}'&$top=1`
    );
    return regs[0] ? lerContrato(regs[0]) : undefined;
  }

  public async listarOportunidades(contratoId: string): Promise<IContratoOportunidade[]> {
    try {
      return (await this.dataverse.listarRegistros(
        TABELAS_CONTRATOS.oportunidade,
        `$select=${SELECT_OPORTUNIDADE}&$filter=${COL_OPORTUNIDADE.contratoValor} eq ${guid(contratoId)}&$orderby=createdon desc`
      )).map(lerOportunidade);
    } catch (erro) {
      if (ehTabelaInexistente(erro)) {
        return [];
      }
      throw erro;
    }
  }

  // Avisos D-70 já gravados na fila para este contrato (todos os
  // términos). Quem não lê a fila (sem permissão) vê só a data gravada
  // no contrato: devolve disponivel = false.
  public async listarAvisos(codigo: string): Promise<{ disponivel: boolean; avisos: IAvisoContratoFila[] }> {
    try {
      const regs = await this.dataverse.listarRegistros(
        'dgt_implemail',
        '$select=dgt_implemailid,dgt_para,dgt_motivo,dgt_status,createdon' +
        `&$filter=dgt_tipo eq '${TIPO_EMAIL_VENCIMENTO}' and startswith(dgt_motivo,'${valorOData(`${PREFIXO_MOTIVO_VENCIMENTO}:${codigo}:`)}')` +
        '&$orderby=createdon desc'
      );
      return {
        disponivel: true,
        avisos: regs.map(r => ({
          id: guid(r.dgt_implemailid),
          para: texto(r, 'dgt_para'),
          motivo: texto(r, 'dgt_motivo'),
          termino: terminoDoMotivo(texto(r, 'dgt_motivo')),
          status: texto(r, 'dgt_status'),
          criadoEm: texto(r, 'createdon')
        }))
      };
    } catch {
      return { disponivel: false, avisos: [] };
    }
  }

  // ---------------- gravações ----------------

  // Classificação manual (aba Pendências, só administrador do módulo —
  // conferido na tela). Grava a manual e já recalcula dgt_esfera.
  public async classificarEsfera(contrato: IContrato, esfera: EsferaManual, usuarioNome: string): Promise<void> {
    if (esfera !== ESFERA.publico && esfera !== ESFERA.privado) {
      throw new Error('Escolha Público ou Privado.');
    }
    const dados = dadosDaClassificacao(contrato.tipoEmpresaCigam, esfera);
    await this.dataverse.atualizarRegistro(TABELAS_CONTRATOS.contrato, contrato.id, {
      [COL_CONTRATO.esferaManual]: dados.esferaManual,
      [COL_CONTRATO.esfera]: dados.esfera,
      [COL_CONTRATO.esferaManualPor]: String(usuarioNome || '').substring(0, 200),
      [COL_CONTRATO.esferaManualEm]: new Date().toISOString()
    });
  }

  // Registra o pedido de oportunidade ("Enviada"). Na fase 4 a Custom
  // API dgt_CriarOportunidadeContrato faz isto no servidor e chama o CRM;
  // até lá o botão fica atrás da flag CONTRATOS_OPORTUNIDADE.
  public async registrarOportunidade(
    contrato: IContrato,
    oportunidades: IContratoOportunidade[],
    justificativa: string,
    usuarioNome: string
  ): Promise<void> {
    const bloqueio = bloqueioOportunidade(contrato);
    if (bloqueio) {
      throw new Error(bloqueio);
    }
    const crm = crmDaEsfera(contrato.esfera);
    if (!crm) {
      throw new Error('Contrato sem esfera.');
    }
    const reenvio = exigeJustificativa(oportunidades, contrato.dataTermino);
    const motivo = String(justificativa || '').trim();
    if (reenvio && motivo.length < 5) {
      throw new Error('Já existe oportunidade para este término: informe a justificativa (mínimo 5 caracteres).');
    }
    await this.dataverse.criarRegistro(TABELAS_CONTRATOS.oportunidade, {
      [COL_OPORTUNIDADE.nome]: `Renovação ${contrato.codigo} — ${contrato.contratanteNome}`.substring(0, 200),
      [COL_OPORTUNIDADE.contratoBind]: await this.dataverse.referenciaLookup(TABELAS_CONTRATOS.contrato, contrato.id),
      [COL_OPORTUNIDADE.crm]: crm,
      [COL_OPORTUNIDADE.termino]: soData(contrato.dataTermino),
      [COL_OPORTUNIDADE.situacao]: SITUACAO_OPORTUNIDADE.enviada,
      [COL_OPORTUNIDADE.justificativa]: motivo.substring(0, 2000),
      [COL_OPORTUNIDADE.reenvio]: reenvio,
      [COL_OPORTUNIDADE.solicitadoPor]: String(usuarioNome || '').substring(0, 200)
    });
  }

  // "Sincronizar agora" (administrador do módulo): cria a linha
  // Pendente. Quem processa é o plugin da fase 2 (Create assíncrono).
  public async pedirSincronizacao(usuarioNome: string): Promise<void> {
    const { ultima } = await this.ultimasSincronizacoes();
    if (sincronizacaoEmCurso(ultima)) {
      throw new Error('Já existe uma sincronização pendente ou em andamento. Aguarde terminar.');
    }
    await this.dataverse.criarRegistro(TABELAS_CONTRATOS.sincronizacao, {
      [COL_SINCRONIZACAO_CONTRATOS.nome]: `Contratos — ${new Date().toLocaleString('pt-BR')}`.substring(0, 200),
      [COL_SINCRONIZACAO_CONTRATOS.situacao]: SITUACAO_SINCRONIZACAO.pendente,
      [COL_SINCRONIZACAO_CONTRATOS.solicitadoPor]: String(usuarioNome || '').substring(0, 200)
    });
  }
}
