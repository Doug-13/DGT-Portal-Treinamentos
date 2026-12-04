import {
  DataverseService,
  IDataverseRecord
} from '../DataverseService';

// ============================================================
// INTEGRAÇÕES (menu do usuário › Integrações, só Administrador)
//
// Mesmo padrão da Administração da IA (IaAdminService):
//   dgt_integracaoconfiguracao  uma linha por integração (ex.: CIGAM-BOM):
//                               endereço, ambiente, final do segredo e
//                               quem/quando trocou. O SEGREDO (dgt_segredo)
//                               é coluna protegida e NUNCA é lido aqui:
//                               salvar, verificar e remover passam pela
//                               Custom API dgt_GerenciarIntegracao.
//
// Script: scripts/dataverse/criar-integracoes-configuracao.ps1
// ============================================================

export const INTEGRACAO_API_GERENCIAR = 'dgt_GerenciarIntegracao';
const TABELA = 'dgt_integracaoconfiguracao';

export interface IIntegracao {
  id: string;
  nome: string;
  descricao: string;
  url: string;
  ambiente: string;
  segredoFinal: string;
  segredoAtualizadoEm: string;
  segredoAtualizadoPor: string;
  // Regras do conector (entradas e saídas). Vazio se a coluna ainda não existe.
  configuracaoJson: string;
  conectorDisponivel: boolean;
  // Desativada: entradas esperam na fila e saídas param (nada é apagado).
  ativa: boolean;
  configuracaoAtualizadaEm: string;
  configuracaoAtualizadaPor: string;
}

// Listas das telas de regras (ambientes e áreas ativos).
export interface IReferenciasIntegracao {
  ambientes: Array<{ chave: string; nome: string }>;
  areas: Array<{ sigla: string; nome: string }>;
}

// Recebimentos (dgt_integracaoentrada) e falhas de envio (dgt_erroautomacao,
// fluxo "Integração <nome>"), só para acompanhar na tela Integrações (Administrador).
export interface IRecebimentoIntegracao {
  id: string;
  rota: string;
  idExterno: string;
  situacao: string;
  mensagem: string;
  registroCodigo: string;
  tentativas: number;
  criadoEm: string;
  processadoEm: string;
}

export interface IFalhaEnvioIntegracao {
  id: string;
  etapa: string;
  mensagem: string;
  detalhes: string;
  tratativa: string;
  ocorridoEm: string;
}

export interface IResultadoIntegracao {
  ok: boolean;
  mensagem: string;
  segredoFinal?: string;
}

export type AcaoIntegracao =
  | 'criar' | 'salvarDados' | 'salvarEndereco' | 'salvarSegredo' | 'salvarConfiguracao'
  | 'verificar' | 'removerSegredo' | 'desativar' | 'reativar';

export interface IValoresIntegracao {
  segredo?: string;
  url?: string;
  ambiente?: string;
  descricao?: string;
  configuracaoJson?: string;
}

const texto = (registro: IDataverseRecord, campo: string): string => {
  const valor = registro[campo];
  return valor === undefined || valor === null ? '' : String(valor);
};

const mensagemDeErro = (erro: unknown): string => {
  const bruto = erro instanceof Error ? erro.message : String(erro);
  const json = /\{[\s\S]*\}/.exec(bruto);
  if (json) {
    try {
      const dados = JSON.parse(json[0]) as { error?: { message?: string } };
      if (dados.error && dados.error.message) {
        return dados.error.message.substring(0, 400);
      }
    } catch {
      // usa o texto bruto
    }
  }
  if (/\b404\b|Resource not found|0x80060888|Could not find/i.test(bruto)) {
    return 'As integrações ainda não foram criadas no Dataverse (rode scripts/dataverse/criar-integracoes-configuracao.ps1).';
  }
  if (/\b403\b|prv|privilege/i.test(bruto)) {
    return 'Sem permissão: é preciso Ler e Gravar em "Configuração de integração" (perfil de Administrador).';
  }
  return bruto.substring(0, 400);
};

export class IntegracaoAdminService {

  constructor(private readonly dataverse: DataverseService) { }

  // Lista as integrações (ativas e desativadas) SEM o segredo: a coluna
  // protegida nunca é pedida. Colunas novas são opcionais (scripts antigos).
  public async listar(): Promise<IIntegracao[]> {
    const base = 'dgt_integracaoconfiguracaoid,dgt_name,dgt_descricao,dgt_url,dgt_ambiente,dgt_segredofinal,dgt_segredoatualizadoem,dgt_segredoatualizadopor,statecode';
    const tentativas = [
      { colunas: `${base},dgt_configuracaojson,dgt_configuracaoatualizadaem,dgt_configuracaoatualizadapor`, conector: true },
      { colunas: `${base},dgt_configuracaojson`, conector: true },
      { colunas: base, conector: false }
    ];
    let ultimoErro: unknown;
    for (const tentativa of tentativas) {
      try {
        const registros = await this.dataverse.listarRegistros(TABELA, `$select=${tentativa.colunas}&$orderby=dgt_name`);
        return registros.map(registro => ({
          id: texto(registro, 'dgt_integracaoconfiguracaoid'),
          nome: texto(registro, 'dgt_name'),
          descricao: texto(registro, 'dgt_descricao'),
          url: texto(registro, 'dgt_url'),
          ambiente: texto(registro, 'dgt_ambiente'),
          segredoFinal: texto(registro, 'dgt_segredofinal'),
          segredoAtualizadoEm: texto(registro, 'dgt_segredoatualizadoem'),
          segredoAtualizadoPor: texto(registro, 'dgt_segredoatualizadopor'),
          configuracaoJson: texto(registro, 'dgt_configuracaojson'),
          conectorDisponivel: tentativa.conector,
          ativa: Number(registro.statecode || 0) === 0,
          configuracaoAtualizadaEm: texto(registro, 'dgt_configuracaoatualizadaem'),
          configuracaoAtualizadaPor: texto(registro, 'dgt_configuracaoatualizadapor')
        }));
      } catch (erro) {
        ultimoErro = erro;
      }
    }
    throw new Error(mensagemDeErro(ultimoErro));
  }

  public async listarReferencias(): Promise<IReferenciasIntegracao> {
    const [ambientes, areas] = await Promise.all([
      this.dataverse.listarRegistros('dgt_ambiente', '$select=dgt_chave,dgt_name&$filter=dgt_ativo eq true&$orderby=dgt_name').catch(() => [] as IDataverseRecord[]),
      this.dataverse.listarRegistros('dgt_area', '$select=dgt_sigla,dgt_name&$filter=dgt_ativo eq true&$orderby=dgt_name').catch(() => [] as IDataverseRecord[])
    ]);
    return {
      ambientes: ambientes.map(item => ({ chave: texto(item, 'dgt_chave'), nome: texto(item, 'dgt_name') })).filter(item => !!item.chave),
      areas: areas.map(item => ({ sigla: texto(item, 'dgt_sigla').trim(), nome: texto(item, 'dgt_name') })).filter(item => !!item.sigla)
    };
  }

  public async gerenciar(
    acao: AcaoIntegracao,
    integracao: string,
    valores?: IValoresIntegracao
  ): Promise<IResultadoIntegracao> {
    const payload: Record<string, unknown> = { acao, integracao };
    const v = valores || {};
    if (acao === 'salvarSegredo') {
      payload.segredo = (v.segredo || '').trim();
    }
    if (acao === 'salvarEndereco' || acao === 'criar') {
      payload.url = (v.url || '').trim();
      payload.ambiente = (v.ambiente || '').trim();
    }
    if (acao === 'salvarDados' || acao === 'criar') {
      payload.descricao = (v.descricao || '').trim();
    }
    if (acao === 'salvarConfiguracao' || acao === 'criar') {
      payload.configuracaoJson = (v.configuracaoJson || '').trim();
    }
    try {
      const resultado = await this.dataverse.executarCustomApiJson(INTEGRACAO_API_GERENCIAR, payload);
      if (Object.keys(resultado).length === 0) {
        throw new Error(
          'A Custom API dgt_GerenciarIntegracao respondeu vazio: o passo do plugin GerenciarIntegracaoPlugin não está registrado, está desativado ou é assíncrono.'
        );
      }
      return {
        ok: resultado.ok === true,
        mensagem: String(resultado.mensagem || ''),
        segredoFinal: resultado.segredoFinal ? String(resultado.segredoFinal) : undefined
      };
    } catch (erro) {
      const mensagem = mensagemDeErro(erro);
      if (/respondeu vazio/.test(mensagem)) {
        throw new Error(mensagem);
      }
      throw new Error(/não foi encontrad|not found|404/i.test(mensagem)
        ? `A Custom API ${INTEGRACAO_API_GERENCIAR} ainda não existe ou o passo do plugin não foi registrado.`
        : mensagem);
    } finally {
      // Não guarda o segredo em memória além da chamada.
      delete payload.segredo;
    }
  }

  // Regras do conector: validadas na tela e de novo no servidor (Custom API,
  // que também registra quem e quando mudou). Plugin antigo, sem a ação
  // "salvarConfiguracao": grava direto (validação só da tela).
  public async salvarConfiguracao(integracao: IIntegracao, json: string): Promise<IResultadoIntegracao> {
    try {
      return await this.gerenciar('salvarConfiguracao', integracao.nome, { configuracaoJson: json });
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      if (!/Ação inválida/i.test(mensagem)) {
        throw erro;
      }
      try {
        await this.dataverse.atualizarRegistro(TABELA, integracao.id, { dgt_configuracaojson: json });
        return { ok: true, mensagem: 'Regras salvas (atualize o plugin GerenciarIntegracaoPlugin para validar também no servidor).' };
      } catch (falha) {
        throw new Error(mensagemDeErro(falha));
      }
    }
  }

  public async listarRecebimentos(integracao: string): Promise<IRecebimentoIntegracao[]> {
    const registros = await this.dataverse.listarRegistros(
      'dgt_integracaoentrada',
      `$select=dgt_integracaoentradaid,dgt_rota,dgt_idexterno,dgt_situacao,dgt_mensagem,dgt_registrocodigo,dgt_tentativas,createdon,dgt_processadoem` +
      `&$filter=dgt_integracao eq '${integracao.replace(/'/g, "''")}'&$orderby=createdon desc&$top=20`
    );
    return registros.slice(0, 20).map(registro => ({
      id: texto(registro, 'dgt_integracaoentradaid'),
      rota: texto(registro, 'dgt_rota'),
      idExterno: texto(registro, 'dgt_idexterno'),
      situacao: texto(registro, 'dgt_situacao') || 'pendente',
      mensagem: texto(registro, 'dgt_mensagem'),
      registroCodigo: texto(registro, 'dgt_registrocodigo'),
      tentativas: Number(registro.dgt_tentativas || 0),
      criadoEm: texto(registro, 'createdon'),
      processadoEm: texto(registro, 'dgt_processadoem')
    }));
  }

  // Volta um recebimento com erro para a fila (o histórico fica na mensagem).
  public async reprocessar(id: string): Promise<void> {
    await this.dataverse.atualizarRegistro('dgt_integracaoentrada', id, { dgt_situacao: 'pendente' });
  }

  // Falhas das saídas: gravadas pelo IntegracaoSaidaPlugin em Erro de Automação.
  public async listarFalhasEnvio(integracao: string): Promise<IFalhaEnvioIntegracao[]> {
    const registros = await this.dataverse.listarRegistros(
      'dgt_erroautomacao',
      `$select=dgt_erroautomacaoid,dgt_etapa,dgt_mensagemerro,dgt_detalhes,dgt_statustratativa,dgt_dataocorrencia,createdon` +
      `&$filter=dgt_fluxo eq 'Integração ${integracao.replace(/'/g, "''")}'&$orderby=createdon desc&$top=20`
    );
    return registros.slice(0, 20).map(registro => ({
      id: texto(registro, 'dgt_erroautomacaoid'),
      etapa: texto(registro, 'dgt_etapa'),
      mensagem: texto(registro, 'dgt_mensagemerro'),
      detalhes: texto(registro, 'dgt_detalhes'),
      tratativa: texto(registro, 'dgt_statustratativa@OData.Community.Display.V1.FormattedValue'),
      ocorridoEm: texto(registro, 'dgt_dataocorrencia') || texto(registro, 'createdon')
    }));
  }

}
