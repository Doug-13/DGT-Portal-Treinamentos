import {
  DataverseService
} from '../DataverseService';

import {
  BIND_BOM,
  BOM,
  DEMANDA,
  DEMANDA_RESPONSAVEL,
  OPCOES_BOM,
  TABELAS_BOM,
  textoOpcao,
  valorOpcao,
  REVISAO_INICIAL_BOM
} from '../bom/esquemaBom';

import {
  PROCESSO_BOM
} from '../bom/fluxoBom';

import {
  lerValorUsuario
} from '../fluxo/valorUsuario';

import {
  SituacaoRegistroAmbiente
} from '../../models/Ambiente';

import {
  IDadosBomFilho,
  PREFIXO_FILHO_BOM
} from './subprocessoAmbiente';

// ============================================================
// SUBPROCESSO DE UM AMBIENTE → B.O.M. DA ARQUITETURA DE SOLUÇÕES
//
// O módulo B.O.M. não é um ambiente: os dados ficam em dgt_bom_demanda
// e dgt_bom_bom, e o fluxo de aprovação (processo ARQ-SOL) começa
// quando a Arquitetura abre o B.O.M. no módulo. Aqui:
//   • ehProcessoBom      → o fluxo escolhido no subprocesso é o ARQ-SOL?
//   • corpoDemandaBom    → valores mapeados → colunas da demanda (puro);
//   • criarBomDoSubprocesso → demanda + responsável + B.O.M. (Rev.00A);
//   • situacoesDosBoms   → etapa do B.O.M. → situação do "aguardar"
//     (Aprovado = concluído; Encerrado (NO-GO) = cancelado).
// ============================================================

// Pedido de abertura de um B.O.M. (mesmo mecanismo de aberturaRegistro).
export const CHAVE_ABERTURA_BOM = '__bom';

const guid = (valor?: string): string =>
  String(valor || '').replace(/[{}]/g, '').trim().toLowerCase();

export const idDoFilhoBom = (documentoId: string): string =>
  documentoId.indexOf(PREFIXO_FILHO_BOM) === 0 ? guid(documentoId.substring(PREFIXO_FILHO_BOM.length)) : '';

const data = (valor?: string): string | null => {
  const texto = (valor || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(texto) ? texto.substring(0, 10) : null;
};

// Colunas da demanda a partir dos valores mapeados no subprocesso.
// Opções fora da lista do módulo ficam vazias (a Arquitetura completa).
export const corpoDemandaBom = (
  dados: IDadosBomFilho,
  hoje: string
): { corpo: Record<string, unknown>; executivoId: string } => {
  const v = dados.valores;
  const executivo = lerValorUsuario(v.executivoVendas || '');
  const corpo: Record<string, unknown> = {
    [DEMANDA.nome]: dados.titulo.substring(0, 200),
    [DEMANDA.cliente]: (v.cliente || '').trim(),
    [DEMANDA.municipio]: (v.municipio || '').trim(),
    [DEMANDA.numeroCrm]: (v.numeroCrm || '').trim(),
    [DEMANDA.escopo]: v.escopo || '',
    [DEMANDA.observacaoEtapa]: `Criado por ${dados.origem.codigo} (${dados.origem.elementoNome}).`,
    [DEMANDA.origem]: valorOpcao(OPCOES_BOM.origem, 'Portal'),
    [DEMANDA.statusDemanda]: valorOpcao(OPCOES_BOM.statusDemanda, 'Na fila'),
    [DEMANDA.tipoEntrega]: valorOpcao(OPCOES_BOM.tipoEntrega, 'BOM — Bill of Materials'),
    [DEMANDA.cadastroCompleto]: false,
    [DEMANDA.ativo]: true,
    [DEMANDA.dataEntrada]: data(v.dataEntrada) || hoje
  };
  const opcionais: Array<[string, number | null]> = [
    [DEMANDA.uf, valorOpcao(OPCOES_BOM.uf, (v.uf || '').trim())],
    [DEMANDA.canal, valorOpcao(OPCOES_BOM.canal, (v.canal || '').trim())],
    [DEMANDA.modalidade, valorOpcao(OPCOES_BOM.modalidade, (v.modalidade || '').trim())]
  ];
  // Códigos do CIGAM vindos do CRM: só vão quando preenchidos (as colunas
  // oportunidade/representante existem a partir do DGT_Portal_OportunidadeCigam.ps1).
  const codigos: Array<[string, string]> = [
    [DEMANDA.codigoCigam, (v.cigamCliente || '').trim()],
    [DEMANDA.oportunidadeCigam, (v.cigamOportunidade || '').trim()],
    [DEMANDA.representanteCigam, (v.cigamRepresentante || '').trim()]
  ];
  codigos.forEach(([coluna, valor]) => {
    if (valor) {
      corpo[coluna] = valor.substring(0, 20);
    }
  });
  opcionais.forEach(([coluna, valor]) => {
    if (valor !== null) {
      corpo[coluna] = valor;
    }
  });
  const prazo = data(v.prazoEntrega);
  if (prazo) {
    corpo[DEMANDA.prazoEntrega] = prazo;
  }
  return { corpo, executivoId: executivo && executivo.id ? guid(executivo.id) : '' };
};

// Etapa do B.O.M. → situação usada pelo "aguardar" do subprocesso.
export const situacaoDoBom = (etapa: string, ativo: boolean): SituacaoRegistroAmbiente => {
  if (etapa === 'Aprovado') {
    return 'concluido';
  }
  if (etapa === 'Encerrado (NO-GO)' || !ativo) {
    return 'cancelado';
  }
  return 'emAndamento';
};

export const ehProcessoBom = async (
  dataverse: DataverseService,
  processoId: string
): Promise<boolean> => {
  if (!/^[0-9a-f-]{36}$/.test(guid(processoId))) {
    return false;
  }
  try {
    const lido = await dataverse.obterRegistro('dgt_processo', guid(processoId), ['dgt_codigo']);
    const codigo = lido ? String(lido.registro.dgt_codigo || '').trim().toUpperCase() : '';
    return PROCESSO_BOM.CODIGOS.indexOf(codigo) >= 0;
  } catch {
    return false;
  }
};

export const criarBomDoSubprocesso = async (
  dataverse: DataverseService,
  dados: IDadosBomFilho
): Promise<{ id: string; codigo: string; titulo: string }> => {
  const { corpo, executivoId } = corpoDemandaBom(dados, new Date().toISOString().substring(0, 10));
  if (dados.areaId) {
    corpo[BIND_BOM.demandaArea] = await dataverse.referenciaLookup('dgt_area', guid(dados.areaId));
  }
  if (executivoId) {
    corpo[BIND_BOM.demandaExecutivo] = await dataverse.referenciaLookup('dgt_usuario', executivoId);
  }
  const demandaId = guid(await dataverse.criarRegistro(TABELAS_BOM.demanda, corpo));

  await dataverse.criarRegistro(TABELAS_BOM.demandaResponsavel, {
    dgt_name: 'Responsável',
    [BIND_BOM.responsavelDemanda]: await dataverse.referenciaLookup(TABELAS_BOM.demanda, demandaId),
    [BIND_BOM.responsavelUsuario]: await dataverse.referenciaLookup('dgt_usuario', guid(dados.responsavel.id)),
    [DEMANDA_RESPONSAVEL.principal]: true,
    [DEMANDA_RESPONSAVEL.ativo]: true
  });

  const bomId = guid(await dataverse.criarRegistro(TABELAS_BOM.bom, {
    [BIND_BOM.bomDemanda]: await dataverse.referenciaLookup(TABELAS_BOM.demanda, demandaId),
    [BIND_BOM.bomResponsavel]: await dataverse.referenciaLookup('dgt_usuario', guid(dados.responsavel.id)),
    [BOM.revisao]: REVISAO_INICIAL_BOM,
    [BOM.etapa]: valorOpcao(OPCOES_BOM.etapa, 'Dados da demanda'),
    [BOM.ativo]: true
  }));

  // Número gerado pelo Dataverse (autonumeração), para o histórico e o CRM.
  let codigo = '';
  try {
    const lido = await dataverse.obterRegistro(TABELAS_BOM.bom, bomId, [BOM.numero]);
    codigo = lido ? String(lido.registro[BOM.numero] || '') : '';
  } catch {
    codigo = '';
  }
  return { id: bomId, codigo: codigo || 'B.O.M.', titulo: dados.titulo };
};

// Situação atual dos B.O.M. (ids sem o prefixo).
export const situacoesDosBoms = async (
  dataverse: DataverseService,
  ids: string[]
): Promise<Record<string, { situacao: SituacaoRegistroAmbiente; etapa: string; codigo: string }>> => {
  const resultado: Record<string, { situacao: SituacaoRegistroAmbiente; etapa: string; codigo: string }> = {};
  const validos = ids.map(guid).filter(id => /^[0-9a-f-]{36}$/.test(id));
  if (validos.length === 0) {
    return resultado;
  }
  const linhas = await dataverse.listarRegistros(
    TABELAS_BOM.bom,
    `$select=${BOM.id},${BOM.numero},${BOM.etapa},${BOM.ativo}&$filter=${validos.map(id => `${BOM.id} eq ${id}`).join(' or ')}`
  );
  linhas.forEach(linha => {
    const etapa = textoOpcao(OPCOES_BOM.etapa, linha[BOM.etapa]);
    resultado[guid(String(linha[BOM.id]))] = {
      situacao: situacaoDoBom(etapa, linha[BOM.ativo] !== false),
      etapa,
      codigo: String(linha[BOM.numero] || '')
    };
  });
  return resultado;
};
