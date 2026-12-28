import {
  AadHttpClient,
  AadHttpClientResponse
} from '@microsoft/sp-http';

import {
  IEnvioAvaliacao,
  IResultadoAvaliacao
} from '../models/Avaliacao';

import {
  alteraColunaImutavel,
  motivoBloqueioRevisaoVigente
} from '../utils/revisaoVigenteImutavel';

// ============================================================
// TIPOS DATAVERSE
// ============================================================

export interface IDataverseRecord {
  [key: string]: unknown;
}

// Uma operação de executarLote().
export interface IOperacaoLote {
  metodo: 'POST' | 'PATCH' | 'DELETE';
  tabela: string;
  // PATCH e DELETE.
  id?: string;
  // POST e PATCH.
  dados?: Record<string, unknown>;
}

interface IDataverseResponse {
  value?: IDataverseRecord[];
}

// ============================================================
// SERVICE
// ============================================================

export class DataverseService {

  private readonly client:
    AadHttpClient;

  private readonly apiUrl:
    string;

  private readonly entitySetCache:
    Record<string, string> = {};

  // ==========================================================
  // CONSTRUCTOR
  // ==========================================================

  public constructor(
    client: AadHttpClient,
    apiUrl: string
  ) {

    this.client =
      client;

    this.apiUrl =
      apiUrl.replace(
        /\/$/,
        ''
      );
  }

  // ==========================================================
  // GET LISTA
  // ==========================================================

  private async get(
    endpoint: string
  ): Promise<IDataverseRecord[]> {

    const url =
      `${this.apiUrl}/${endpoint}`;

    const response:
      AadHttpClientResponse =
      await this.client.get(
        url,
        AadHttpClient.configurations.v1,
        {
          headers: {
            Accept:
              'application/json',

            'OData-MaxVersion':
              '4.0',

            'OData-Version':
              '4.0',

            Prefer:
              'odata.include-annotations="OData.Community.Display.V1.FormattedValue"'
          }
        }
      );

    if (!response.ok) {

      const detalhe =
        await response.text();

      throw new Error(
        `Dataverse retornou ${response.status} ${response.statusText}. ${detalhe}`
      );
    }

    const data =
      (await response.json()) as IDataverseResponse;

    return (
      data.value ||
      []
    );
  }

  // ============================================================
  // GESTÃO DE TRILHAS
  // ============================================================

  public async getTrilhasAdministrativas():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilha'
      );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_trilhaid',
        'dgt_name',
        'dgt_descricao',
        'dgt_ativa'
      ].join(',') +
      '&$orderby=dgt_name asc'
    );
  }

  public async getTodosTrilhaTreinamentos():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhatreinamento'
      );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_trilhatreinamentoid',
        'dgt_name',
        'dgt_ordem',
        'dgt_obrigatorio',
        'dgt_regraliberacao',
        'dgt_diasparaconclusao',
        'dgt_ativo',
        '_dgt_trilha_value',
        '_dgt_treinamento_value'
      ].join(',')
    );
  }

  public async getTrilhaTreinamentosAdmin(
    trilhaId:
      string
  ): Promise<IDataverseRecord[]> {

    if (
      !trilhaId
    ) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhatreinamento'
      );

    const id =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_trilhatreinamentoid',
        'dgt_name',
        'dgt_ordem',
        'dgt_obrigatorio',
        'dgt_regraliberacao',
        'dgt_diasparaconclusao',
        'dgt_ativo',
        '_dgt_trilha_value',
        '_dgt_treinamento_value'
      ].join(',') +
      `&$filter=_dgt_trilha_value eq ${id}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async criarTrilha(
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilha'
      );

    return this.postObject(
      entitySet,
      dados
    );
  }

  public async atualizarTrilha(
    trilhaId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (
      !trilhaId
    ) {

      throw new Error(
        'ID da trilha não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilha'
      );

    const id =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  public async criarTrilhaTreinamento(
    trilhaId:
      string,
    treinamentoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (
      !trilhaId ||
      !treinamentoId
    ) {

      throw new Error(
        'Trilha e treinamento são obrigatórios.'
      );
    }

    const [
      relacaoSet,
      trilhaSet,
      treinamentoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_trilhatreinamento'
        ),

        this.getEntitySetName(
          'dgt_trilha'
        ),

        this.getEntitySetName(
          'dgt_treinamento'
        )
      ]);

    const trilha =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const treinamento =
      treinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      relacaoSet,
      {
        ...dados,

        'dgt_Trilha@odata.bind':
          `/${trilhaSet}(${trilha})`,

        'dgt_Treinamento@odata.bind':
          `/${treinamentoSet}(${treinamento})`
      }
    );
  }

  public async atualizarTrilhaTreinamento(
    relacaoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (
      !relacaoId
    ) {

      throw new Error(
        'ID da relação Trilha/Treinamento não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhatreinamento'
      );

    const id =
      relacaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }
  // ==========================================================
  // GET OBJETO
  // ==========================================================

  private async getObject(
    endpoint: string
  ): Promise<IDataverseRecord> {

    const url =
      `${this.apiUrl}/${endpoint}`;

    const response:
      AadHttpClientResponse =
      await this.client.get(
        url,
        AadHttpClient.configurations.v1,
        {
          headers: {
            Accept:
              'application/json',

            'OData-MaxVersion':
              '4.0',

            'OData-Version':
              '4.0'
          }
        }
      );

    if (!response.ok) {

      const detalhe =
        await response.text();

      throw new Error(
        `Dataverse retornou ${response.status} ${response.statusText}. ${detalhe}`
      );
    }

    return (
      await response.json()
    ) as IDataverseRecord;
  }

  // ==========================================================
  // POST
  // ==========================================================

  private async postObject(
    endpoint: string,
    body: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const url =
      `${this.apiUrl}/${endpoint}`;

    const response:
      AadHttpClientResponse =
      await this.client.post(
        url,
        AadHttpClient.configurations.v1,
        {
          headers: {
            Accept:
              'application/json',

            'Content-Type':
              'application/json',

            'OData-MaxVersion':
              '4.0',

            'OData-Version':
              '4.0',

            Prefer:
              'return=representation'
          },

          body:
            JSON.stringify(
              body
            )
        }
      );

    if (!response.ok) {

      const detalhe =
        await response.text();

      throw new Error(
        `Dataverse retornou ${response.status} ${response.statusText}. ${detalhe}`
      );
    }

    const textoResposta =
      await response.text();

    if (!textoResposta) {
      return {};
    }

    return JSON.parse(
      textoResposta
    ) as IDataverseRecord;
  }

  // ==========================================================
  // PATCH
  // ==========================================================

  private async patch(
    endpoint: string,
    body: Record<string, unknown>
  ): Promise<void> {

    const url =
      `${this.apiUrl}/${endpoint}`;

    const response:
      AadHttpClientResponse =
      await this.client.fetch(
        url,
        AadHttpClient.configurations.v1,
        {
          method:
            'PATCH',

          headers: {
            Accept:
              'application/json',

            'Content-Type':
              'application/json; charset=utf-8',

            'OData-MaxVersion':
              '4.0',

            'OData-Version':
              '4.0'
          },

          body:
            JSON.stringify(
              body
            )
        }
      );

    if (!response.ok) {

      const detalhe =
        await response.text();

      throw new Error(
        `Dataverse retornou ${response.status} ${response.statusText}. ${detalhe}`
      );
    }
  }

  // ==========================================================
  // ENTITY SET NAME
  // ==========================================================

  // Nome do conjunto (entity set) de uma tabela — usado para montar
  // "@odata.bind" fora deste serviço (ex.: edição administrativa).
  public async obterNomeConjunto(
    logicalName: string
  ): Promise<string> {
    return this.getEntitySetName(logicalName);
  }

  private async getEntitySetName(
    logicalName: string
  ): Promise<string> {

    const existente =
      this.entitySetCache[
      logicalName
      ];

    if (existente) {
      return existente;
    }

    const metadata =
      await this.getObject(
        `EntityDefinitions(LogicalName='${logicalName}')?$select=EntitySetName`
      );

    const entitySetName =
      String(
        metadata.EntitySetName ||
        ''
      );

    if (!entitySetName) {

      throw new Error(
        `EntitySetName não localizado para ${logicalName}.`
      );
    }

    this.entitySetCache[
      logicalName
    ] =
      entitySetName;

    return entitySetName;
  }

  // ==========================================================
  // CHOICE / PICKLIST - RESOLVER LABEL PARA VALOR INTEIRO
  // ==========================================================


  public async getChoiceOptions(
    entityLogicalName:
      string,
    attributeLogicalName:
      string
  ): Promise<Array<{
    value: number;
    label: string;
  }>> {

    const endpoint =
      `EntityDefinitions(LogicalName='${entityLogicalName}')/` +
      `Attributes(LogicalName='${attributeLogicalName}')/` +
      'Microsoft.Dynamics.CRM.PicklistAttributeMetadata' +
      '?$select=LogicalName&$expand=OptionSet';

    const metadata =
      await this.getObject(
        endpoint
      );

    const optionSet =
      metadata.OptionSet as
        Record<string, unknown> |
        undefined;

    const options =
      optionSet &&
      Array.isArray(
        optionSet.Options
      )
        ? optionSet.Options as
          Array<Record<string, unknown>>
        : [];

    return options
      .map(
        option => {

          const rotulo =
            option.Label as
              Record<string, unknown> |
              undefined;

          const userLocalized =
            rotulo?.UserLocalizedLabel as
              Record<string, unknown> |
              undefined;

          const localizedLabels =
            Array.isArray(
              rotulo?.LocalizedLabels
            )
              ? rotulo?.LocalizedLabels as
                Array<Record<string, unknown>>
              : [];

          let label =
            userLocalized?.Label
              ? String(
                  userLocalized.Label
                )
              : '';

          if (
            !label &&
            localizedLabels.length >
              0 &&
            localizedLabels[0].Label
          ) {
            label =
              String(
                localizedLabels[0].Label
              );
          }

          return {
            value:
              Number(
                option.Value
              ),
            label
          };
        }
      )
      .filter(
        item =>
          item.label &&
          Number.isFinite(
            item.value
          )
      );
  }
  public async getChoiceOptionValue(
    entityLogicalName:
      string,
    attributeLogicalName:
      string,
    label:
      string
  ): Promise<number> {

    const endpoint =
      `EntityDefinitions(LogicalName='${entityLogicalName}')/` +
      `Attributes(LogicalName='${attributeLogicalName}')/` +
      'Microsoft.Dynamics.CRM.PicklistAttributeMetadata' +
      '?$select=LogicalName&$expand=OptionSet';

    const metadata =
      await this.getObject(
        endpoint
      );

    const optionSet =
      metadata.OptionSet as
        Record<string, unknown> |
        undefined;

    const options =
      optionSet &&
      Array.isArray(
        optionSet.Options
      )
        ? optionSet.Options as
          Array<Record<string, unknown>>
        : [];

    const procurado =
      label
        .trim()
        .toLocaleLowerCase();

    const encontrado =
      options.find(
        option => {

          const rotulo =
            option.Label as
              Record<string, unknown> |
              undefined;

          const userLocalized =
            rotulo?.UserLocalizedLabel as
              Record<string, unknown> |
              undefined;

          const localizedLabels =
            Array.isArray(
              rotulo?.LocalizedLabels
            )
              ? rotulo?.LocalizedLabels as
                Array<Record<string, unknown>>
              : [];

          const candidatos:
            string[] = [];

          if (
            userLocalized?.Label
          ) {
            candidatos.push(
              String(
                userLocalized.Label
              )
            );
          }

          localizedLabels.forEach(
            item => {
              if (
                item.Label
              ) {
                candidatos.push(
                  String(
                    item.Label
                  )
                );
              }
            }
          );

          return candidatos.some(
            item =>
              item
                .trim()
                .toLocaleLowerCase() ===
              procurado
          );
        }
      );

    if (
      !encontrado ||
      encontrado.Value ===
        undefined ||
      encontrado.Value ===
        null
    ) {
      throw new Error(
        `A opção "${label}" não existe no campo ${entityLogicalName}.${attributeLogicalName} do Dataverse.`
      );
    }

    return Number(
      encontrado.Value
    );
  }
  // ==========================================================
  // TREINAMENTOS
  // ==========================================================

  public async getTreinamentos():
    Promise<IDataverseRecord[]> {

    return this.get(
      'dgt_treinamentos'
    );
  }

  // ==========================================================
  // USUÁRIO TREINAMENTOS
  // ==========================================================

  public async getUsuarioTreinamentos():
    Promise<IDataverseRecord[]> {

    return this.get(
      'dgt_usuariotreinamentos'
    );
  }

  // ==========================================================
  // USUÁRIOS
  // ==========================================================

  public async getUsuarios():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_usuario'
      );

    return this.get(
      `${entitySet}` +
      '?$select=' +
      [
        'dgt_usuarioid',
        'dgt_name',
        'dgt_email',
        'dgt_upn',
        'dgt_ativo',
        'dgt_perfilacesso'
      ].join(',') +
      '&$filter=dgt_ativo eq true' +
      '&$orderby=dgt_name asc'
    );
  }

  // Perfil GLOBAL do portal (Funcionario / Editor / Gestor /
  // Administrador). Não confundir com o perfil NA ÁREA
  // (dgt_usuarioarea.dgt_perfilarea).
  public async atualizarUsuarioPerfilAcesso(
    usuarioId:
      string,
    perfil:
      string
  ): Promise<void> {

    if (!usuarioId) {
      throw new Error(
        'Usuário não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_usuario'
      );

    const id =
      usuarioId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      {
        dgt_perfilacesso:
          perfil
      }
    );
  }

  // ==========================================================
  // TRILHAS
  // ==========================================================

  public async getTrilhas():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilha'
      );

    return this.get(
      `${entitySet}` +
      '?$select=' +
      [
        'dgt_trilhaid',
        'dgt_name',
        'dgt_descricao',
        'dgt_ativa'
      ].join(',') +
      '&$filter=dgt_ativa eq true' +
      '&$orderby=dgt_name asc'
    );
  }

  // ==========================================================
  // TRILHA TREINAMENTOS
  // ==========================================================

  public async getTrilhaTreinamentos(
    trilhaId?: string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhatreinamento'
      );

    if (!trilhaId) {

      return this.get(
        entitySet
      );
    }

    const idLimpo =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}` +
      `?$filter=_dgt_trilha_value eq ${idLimpo}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  // ==========================================================
  // MÓDULOS DO TREINAMENTO
  // ==========================================================

  public async getModulosTreinamento(
    treinamentoId: string
  ): Promise<IDataverseRecord[]> {

    if (!treinamentoId) {
      return [];
    }

    const idLimpo =
      treinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const endpoint =
      'dgt_modulos' +
      '?$select=' +
      [
        'dgt_moduloid',
        'dgt_titulo',
        'dgt_descricao',
        'dgt_ordem',
        'dgt_duracaomin',
        'dgt_tipomodulo',
        'dgt_obrigatorio',
        'dgt_ativo',
        'dgt_urlconteudo',
        '_dgt_treinamento_value'
      ].join(',') +
      `&$filter=_dgt_treinamento_value eq ${idLimpo} and dgt_ativo eq true` +
      '&$orderby=dgt_ordem asc';

    return this.get(
      endpoint
    );
  }

  // ==========================================================
  // USUÁRIO MÓDULOS
  // ==========================================================

  public async getUsuarioModulos(
    usuarioTreinamentoId: string
  ): Promise<IDataverseRecord[]> {

    if (!usuarioTreinamentoId) {
      return [];
    }

    const idLimpo =
      usuarioTreinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const endpoint =
      'dgt_usuariomodulos' +
      '?$select=' +
      [
        'dgt_usuariomoduloid',
        'dgt_name',
        'dgt_status',
        'dgt_datainicio',
        'dgt_dataconclusao',
        'dgt_tempoutilizadoseg',
        'dgt_ativo',
        '_dgt_modulo_value',
        '_dgt_usuariotreinamento_value'
      ].join(',') +
      `&$filter=_dgt_usuariotreinamento_value eq ${idLimpo} and dgt_ativo eq true`;

    return this.get(
      endpoint
    );
  }

  // ==========================================================
  // INICIAR TREINAMENTO
  // ==========================================================

  public async iniciarUsuarioTreinamento(
    usuarioTreinamentoId: string
  ): Promise<void> {

    if (!usuarioTreinamentoId) {

      throw new Error(
        'ID da atribuição do treinamento não informado.'
      );
    }

    const idLimpo =
      usuarioTreinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `dgt_usuariotreinamentos(${idLimpo})`,
      {
        dgt_status:
          100000002
      }
    );
  }


  // ==========================================================
  // GARANTIR REGISTRO USUÁRIO MÓDULO
  // ==========================================================

  public async garantirUsuarioModulo(
    usuarioTreinamentoId:
      string,
    moduloId:
      string,
    moduloTitulo:
      string
  ): Promise<string> {

    const usuarioTreinamento =
      usuarioTreinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const modulo =
      moduloId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const existentes =
      await this.getUsuarioModulos(
        usuarioTreinamento
      );

    const existente =
      existentes.find(
        item =>
          String(
            item._dgt_modulo_value ||
            ''
          )
            .replace(
              /[{}]/g,
              ''
            )
            .trim()
            .toLowerCase() ===
          modulo.toLowerCase()
      );

    if (
      existente
    ) {

      return String(
        existente
          .dgt_usuariomoduloid ||
        ''
      )
        .replace(
          /[{}]/g,
          ''
        )
        .trim();
    }

    const [
      usuarioModuloSet,
      usuarioTreinamentoSet,
      moduloSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_usuariomodulo'
        ),

        this.getEntitySetName(
          'dgt_usuariotreinamento'
        ),

        this.getEntitySetName(
          'dgt_modulo'
        )
      ]);

    const criado =
      await this.postObject(
        usuarioModuloSet,
        {
          dgt_name:
            moduloTitulo ||
            'Módulo',

          dgt_status:
            100000000,

          dgt_ativo:
            true,

          'dgt_UsuarioTreinamento@odata.bind':
            `/${usuarioTreinamentoSet}(${usuarioTreinamento})`,

          'dgt_Modulo@odata.bind':
            `/${moduloSet}(${modulo})`
        }
      );

    const idCriado =
      String(
        criado
          .dgt_usuariomoduloid ||
        ''
      )
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    if (
      idCriado
    ) {
      return idCriado;
    }

    const recarregados =
      await this.getUsuarioModulos(
        usuarioTreinamento
      );

    const localizado =
      recarregados.find(
        item =>
          String(
            item._dgt_modulo_value ||
            ''
          )
            .replace(
              /[{}]/g,
              ''
            )
            .trim()
            .toLowerCase() ===
          modulo.toLowerCase()
      );

    const idLocalizado =
      String(
        localizado
          ?.dgt_usuariomoduloid ||
        ''
      )
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    if (
      !idLocalizado
    ) {
      throw new Error(
        'O progresso do módulo foi criado, mas o registro não pôde ser localizado.'
      );
    }

    return idLocalizado;
  }
  // ==========================================================
  // INICIAR MÓDULO
  // ==========================================================

  public async iniciarUsuarioModulo(
    usuarioModuloId: string
  ): Promise<void> {

    if (!usuarioModuloId) {

      throw new Error(
        'ID do registro Usuário Módulo não informado.'
      );
    }

    const idLimpo =
      usuarioModuloId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `dgt_usuariomodulos(${idLimpo})`,
      {
        dgt_status:
          100000001,

        dgt_datainicio:
          new Date()
            .toISOString()
      }
    );
  }

  // ==========================================================
  // CONCLUIR MÓDULO
  // ==========================================================

  public async concluirUsuarioModulo(
    usuarioModuloId: string
  ): Promise<void> {

    if (!usuarioModuloId) {

      throw new Error(
        'ID do registro Usuário Módulo não informado.'
      );
    }

    const idLimpo =
      usuarioModuloId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `dgt_usuariomodulos(${idLimpo})`,
      {
        dgt_status:
          100000002,

        dgt_dataconclusao:
          new Date()
            .toISOString()
      }
    );
  }

  // ==========================================================
  // AVALIAÇÕES
  // ==========================================================

  public async getAvaliacoesTreinamento(
    treinamentoId: string
  ): Promise<IDataverseRecord[]> {

    if (!treinamentoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_avaliacao'
      );

    const idLimpo =
      treinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_avaliacaoid',
        'dgt_name',
        'dgt_descricao',
        'dgt_notaminima',
        'dgt_quantidadequestoes',
        'dgt_tentativaspermitidas',
        'dgt_tempolimitemin',
        'dgt_sortearquestoes',
        'dgt_embaralharquestoes',
        'dgt_embaralharalternativas',
        'dgt_mostrarresultado',
        'dgt_mostrarrespostascorretas',
        'dgt_ativa',
        'createdon',
        '_dgt_treinamento_value'
      ].join(',') +
      `&$filter=_dgt_treinamento_value eq ${idLimpo} and dgt_ativa eq true` +
      // Mais recente primeiro: ordem estável quando há mais de uma.
      '&$orderby=createdon desc'
    );
  }

  // ==========================================================
  // QUESTÕES
  // ==========================================================

  public async getQuestoesAvaliacao(
    avaliacaoId: string
  ): Promise<IDataverseRecord[]> {

    if (!avaliacaoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_questao'
      );

    const idLimpo =
      avaliacaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_questaoid',
        'dgt_name',
        'dgt_enunciado',
        'dgt_ordem',
        'dgt_peso',
        'dgt_multiplasrespostas',
        'dgt_tipoquestao',
        'dgt_ativa',
        '_dgt_avaliacao_value'
      ].join(',') +
      `&$filter=_dgt_avaliacao_value eq ${idLimpo} and dgt_ativa eq true` +
      '&$orderby=dgt_ordem asc'
    );
  }

  // ==========================================================
  // ALTERNATIVAS
  // ==========================================================

  public async getAlternativasQuestao(
    questaoId: string
  ): Promise<IDataverseRecord[]> {

    if (!questaoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_alternativa'
      );

    const idLimpo =
      questaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    // A resposta correta nunca é enviada ao navegador.

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_alternativaid',
        'dgt_name',
        'dgt_ordem',
        'dgt_ativa',
        '_dgt_questao_value'
      ].join(',') +
      `&$filter=_dgt_questao_value eq ${idLimpo} and dgt_ativa eq true` +
      '&$orderby=dgt_ordem asc'
    );
  }

  // ==========================================================
  // TENTATIVAS DE AVALIAÇÃO
  // ==========================================================

  public async getTentativasUsuarioAvaliacao(
    usuarioTreinamentoId: string,
    avaliacaoId: string
  ): Promise<IDataverseRecord[]> {

    if (
      !usuarioTreinamentoId ||
      !avaliacaoId
    ) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_tentativa'
      );

    const usuarioId =
      usuarioTreinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const avaliacaoIdLimpo =
      avaliacaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_tentativaid',
        'dgt_numerotentativa',
        'dgt_status',
        'dgt_aprovado',
        'dgt_nota',
        'dgt_ativa',
        '_dgt_usuariotreinamento_value',
        '_dgt_avaliacao_value'
      ].join(',') +
      `&$filter=_dgt_usuariotreinamento_value eq ${usuarioId}` +
      ` and _dgt_avaliacao_value eq ${avaliacaoIdLimpo}` +
      ' and dgt_ativa eq true' +
      '&$orderby=dgt_numerotentativa desc'
    );
  }

  // ==========================================================
  // PROCESSAR AVALIAÇÃO
  // ==========================================================

  public async processarAvaliacao(
    payload: IEnvioAvaliacao
  ): Promise<IResultadoAvaliacao> {

    const resposta =
      await this.postObject(
        'dgt_ProcessarAvaliacao',
        {
          PayloadJson:
            JSON.stringify(
              payload
            )
        }
      );

    const resultadoJson =
      String(
        resposta.ResultadoJson ||
        ''
      );

    if (!resultadoJson) {

      throw new Error(
        'A Custom API não retornou o resultado da avaliação.'
      );
    }

    return JSON.parse(
      resultadoJson
    ) as IResultadoAvaliacao;
  }

  // ==========================================================
  // DOCUMENTOS
  // ==========================================================

  // Coluna opcional "Prazo da revisão" (dgt_prazorevisao). Enquanto
  // ela não existir no ambiente, a consulta é refeita sem ela para a
  // tela não quebrar. undefined = ainda não testado.
  private colunaPrazoRevisaoExiste?:
    boolean;

  public async getDocumentos():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_documento'
      );

    const campos = [
      'dgt_documentoid',
      'dgt_name',
      'dgt_codigo',
      'dgt_titulo',
      'dgt_descricao',
      'dgt_tipo',
      'dgt_status',
      'dgt_revisaoatual',
      'dgt_ativo',
      '_dgt_responsavel_value',
      '_dgt_area_value',
      'createdon'
    ];

    const consultar = (
      lista: string[]
    ): Promise<IDataverseRecord[]> =>
      this.get(
        `${entitySet}` +
        '?$select=' +
        lista.join(',') +
        '&$filter=dgt_ativo eq true' +
        '&$orderby=dgt_codigo asc'
      );

    if (this.colunaPrazoRevisaoExiste === false) {
      return consultar(campos);
    }

    try {
      const registros =
        await consultar([
          ...campos,
          'dgt_prazorevisao'
        ]);

      this.colunaPrazoRevisaoExiste = true;

      return registros;
    } catch (error) {

      const mensagem =
        error instanceof Error
          ? error.message
          : '';

      if (mensagem.indexOf('dgt_prazorevisao') < 0) {
        throw error;
      }

      console.warn(
        'Coluna dgt_prazorevisao não existe em dgt_documento. A coluna Prazo ficará vazia até ser criada.'
      );

      this.colunaPrazoRevisaoExiste = false;

      return consultar(campos);
    }
  }

  // Grava o prazo da próxima revisão (somente data: AAAA-MM-DD).
  // Retorna false, sem erro, se a coluna ainda não existir.
  public async atualizarPrazoRevisaoDocumento(
    documentoId: string,
    prazo: string
  ): Promise<boolean> {

    if (this.colunaPrazoRevisaoExiste === false) {
      return false;
    }

    try {
      const entitySet =
        await this.getEntitySetName(
          'dgt_documento'
        );

      const id =
        (documentoId || '')
          .replace(/[{}]/g, '')
          .trim();

      await this.patch(
        `${entitySet}(${id})`,
        {
          dgt_prazorevisao: prazo
        }
      );

      this.colunaPrazoRevisaoExiste = true;

      return true;
    } catch (error) {

      const mensagem =
        error instanceof Error
          ? error.message
          : '';

      if (mensagem.indexOf('dgt_prazorevisao') >= 0) {
        this.colunaPrazoRevisaoExiste = false;
        return false;
      }

      throw error;
    }
  }

  // ==========================================================
  // REVISÕES DO DOCUMENTO
  // ==========================================================

  public async getDocumentoRevisoes(
    documentoId: string
  ): Promise<IDataverseRecord[]> {

    if (!documentoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_documentorevisao'
      );

    const idLimpo =
      documentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}` +
      '?$select=' +
      [
        'dgt_documentorevisaoid',
        'dgt_name',
        'dgt_revisao',
        'dgt_datarevisao',
        'dgt_datavigencia',
        'dgt_arquivourl',
        'dgt_biblioteca',
        'dgt_sharepointitemid',
        'dgt_motivoalteracao',
        'dgt_descricaoalteracoes',
        'dgt_requerretreinamento',
        'dgt_justificativa',
        'dgt_status',
        'dgt_ativa',
        'dgt_dataaprovacao',
        'createdon',
        '_createdby_value',
        '_dgt_documento_value',
        '_dgt_responsavel_value',
        '_dgt_aprovadopor_value'
      ].join(',') +
      `&$filter=_dgt_documento_value eq ${idLimpo}` +
      '&$orderby=dgt_datarevisao desc'
    );
  }

  // ==========================================================
  // ACESSO GENÉRICO (usado pelo fluxo configurável)
  //
  // Leitura, criação e atualização de qualquer tabela pelo nome
  // lógico. A atualização aceita ETag (If-Match) para impedir que
  // duas pessoas sobrescrevam a mesma revisão ao mesmo tempo.
  // ==========================================================

  public async nomeConjunto(
    logicalName: string
  ): Promise<string> {
    return this.getEntitySetName(logicalName);
  }

  public async referenciaLookup(
    logicalName: string,
    id: string
  ): Promise<string> {
    const entitySet =
      await this.getEntitySetName(logicalName);

    return `/${entitySet}(${String(id).replace(/[{}]/g, '').trim()})`;
  }

  // Retira o valor de um lookup (DELETE .../navegacao/$ref).
  // Usado, por exemplo, para desvincular o processo de um documento.
  public async limparLookup(
    logicalName: string,
    id: string,
    navegacao: string
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(logicalName);

    const response: AadHttpClientResponse =
      await this.client.fetch(
        `${this.apiUrl}/${entitySet}(${String(id).replace(/[{}]/g, '').trim()})/${navegacao}/$ref`,
        AadHttpClient.configurations.v1,
        {
          method: 'DELETE',
          headers: {
            Accept: 'application/json',
            'OData-MaxVersion': '4.0',
            'OData-Version': '4.0'
          }
        }
      );

    // 404/204 = já estava vazio ou foi limpo.
    if (!response.ok && response.status !== 404) {
      const detalhe = await response.text();
      throw new Error(`Não foi possível limpar ${navegacao} (${response.status}). ${detalhe.substring(0, 300)}`);
    }
  }

  // Lê todas as páginas da consulta (segue @odata.nextLink).
  public async listarRegistros(
    logicalName: string,
    consulta: string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(logicalName);

    const registros: IDataverseRecord[] = [];

    let url: string | undefined =
      `${this.apiUrl}/${entitySet}${consulta ? `?${consulta.replace(/^\?/, '')}` : ''}`;

    let paginas = 0;

    while (url && paginas < 50) {

      paginas++;

      const response: AadHttpClientResponse =
        await this.client.get(
          url,
          AadHttpClient.configurations.v1,
          {
            headers: {
              Accept: 'application/json',
              'OData-MaxVersion': '4.0',
              'OData-Version': '4.0',
              Prefer: 'odata.include-annotations="OData.Community.Display.V1.FormattedValue",odata.maxpagesize=500'
            }
          }
        );

      if (!response.ok) {
        const detalhe = await response.text();
        throw new Error(
          `Dataverse retornou ${response.status} ${response.statusText} ao ler ${logicalName}. ${detalhe}`
        );
      }

      const dados =
        (await response.json()) as { value?: IDataverseRecord[]; '@odata.nextLink'?: string };

      (dados.value || []).forEach(registro => registros.push(registro));

      url = dados['@odata.nextLink'];
    }

    return registros;
  }

  public async obterRegistro(
    logicalName: string,
    id: string,
    select: string[]
  ): Promise<{ registro: IDataverseRecord; etag: string } | undefined> {

    const entitySet =
      await this.getEntitySetName(logicalName);

    const response: AadHttpClientResponse =
      await this.client.get(
        `${this.apiUrl}/${entitySet}(${String(id).replace(/[{}]/g, '').trim()})?$select=${select.join(',')}`,
        AadHttpClient.configurations.v1,
        {
          headers: {
            Accept: 'application/json',
            'OData-MaxVersion': '4.0',
            'OData-Version': '4.0',
            Prefer: 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"'
          }
        }
      );

    if (response.status === 404) {
      return undefined;
    }

    if (!response.ok) {
      const detalhe = await response.text();
      throw new Error(
        `Dataverse retornou ${response.status} ${response.statusText} ao ler ${logicalName}. ${detalhe}`
      );
    }

    const registro =
      (await response.json()) as IDataverseRecord;

    return {
      registro,
      etag: String(registro['@odata.etag'] || '')
    };
  }

  // Cria e devolve o id do novo registro.
  public async criarRegistro(
    logicalName: string,
    dados: Record<string, unknown>
  ): Promise<string> {

    const entitySet =
      await this.getEntitySetName(logicalName);

    const criado =
      await this.postObject(entitySet, dados);

    return String(criado[`${logicalName}id`] || '');
  }

  // Com etag: só grava se o registro não mudou desde a leitura.
  // Se mudou, lança um erro com codigo = 'CONFLITO'.
  public async atualizarRegistro(
    logicalName: string,
    id: string,
    dados: Record<string, unknown>,
    etag?: string
  ): Promise<string> {

    if (logicalName === 'dgt_documentorevisao' && alteraColunaImutavel(dados)) {
      await this.garantirRevisaoNaoVigente(id);
    }

    const entitySet =
      await this.getEntitySetName(logicalName);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json; charset=utf-8',
      'OData-MaxVersion': '4.0',
      'OData-Version': '4.0',
      Prefer: 'return=representation'
    };

    if (etag) {
      headers['If-Match'] = etag;
    }

    const response: AadHttpClientResponse =
      await this.client.fetch(
        `${this.apiUrl}/${entitySet}(${String(id).replace(/[{}]/g, '').trim()})?$select=${logicalName}id`,
        AadHttpClient.configurations.v1,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify(dados)
        }
      );

    if (response.status === 412) {
      const erro = new Error(
        'Outra pessoa alterou este registro enquanto você trabalhava. Recarregue a página e tente de novo.'
      ) as Error & { codigo?: string };
      erro.codigo = 'CONFLITO';
      throw erro;
    }

    if (!response.ok) {
      const detalhe = await response.text();
      throw new Error(
        `Dataverse retornou ${response.status} ${response.statusText} ao atualizar ${logicalName}. ${detalhe}`
      );
    }

    const texto =
      await response.text();

    if (!texto) {
      return '';
    }

    try {
      return String((JSON.parse(texto) as IDataverseRecord)['@odata.etag'] || '');
    } catch {
      return '';
    }
  }

  // ==========================================================
  // PROCESSOS (somente leitura)
  //
  // Usados pelo módulo Processos e pelo fluxo de revisão em
  // modo de teste. Estes métodos apenas LEEM o Dataverse.
  // ==========================================================

  public async getProcessos():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_processo'
      );

    return this.get(
      `${entitySet}` +
      '?$select=dgt_processoid,dgt_name,dgt_codigo,dgt_descricao,dgt_ativo' +
      '&$filter=dgt_ativo eq true' +
      '&$orderby=dgt_codigo asc'
    );
  }

  public async getDocumentoProcessos():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_documentoprocesso'
      );

    return this.get(
      `${entitySet}` +
      '?$select=dgt_documentoprocessoid,_dgt_documento_value,_dgt_processo_value,dgt_ativo' +
      '&$filter=dgt_ativo eq true'
    );
  }

  // ==========================================================
  // WORKFLOW DE REVISAO DOCUMENTAL
  // ==========================================================

  // Revisão vigente é imutável (status e número): lê o estado atual no
  // Dataverse e recusa a gravação com mensagem clara. Ver
  // utils/revisaoVigenteImutavel.ts.
  public async garantirRevisaoNaoVigente(
    documentoRevisaoId: string,
    statusNovo?: string
  ): Promise<void> {
    if (!documentoRevisaoId) {
      return;
    }
    const lido =
      await this.obterRegistro('dgt_documentorevisao', documentoRevisaoId, ['dgt_status', 'dgt_revisao']);
    if (!lido) {
      return;
    }
    const registro = lido.registro as Record<string, unknown>;
    const status =
      String(registro['dgt_status@OData.Community.Display.V1.FormattedValue'] || '');
    const motivo =
      motivoBloqueioRevisaoVigente(status, String(registro.dgt_revisao || ''), statusNovo);
    if (motivo) {
      throw new Error(motivo);
    }
  }

  public async alterarStatusDocumentoRevisao(
    documentoRevisaoId:
      string,

    status:
      string
  ): Promise<void> {

    if (!documentoRevisaoId) {
      throw new Error(
        'Revisão documental não informada.'
      );
    }

    if (!status.trim()) {
      throw new Error(
        'Status documental não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_documentorevisao'
      );

    const id =
      documentoRevisaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    // dgt_status é um Picklist: o Dataverse espera o valor numérico
    // da opção, não o rótulo em texto (ex.: "Aprovação").
    await this.garantirRevisaoNaoVigente(documentoRevisaoId, status.trim());

    const statusValor =
      await this.getChoiceOptionValue(
        'dgt_documentorevisao',
        'dgt_status',
        status.trim()
      );

    await this.patch(
      `${entitySet}(${id})`,
      {
        dgt_status:
          statusValor
      }
    );
  }
  // ==========================================================
  // TREINAMENTO DOCUMENTOS
  // ==========================================================

  public async getTreinamentoDocumentos(
    treinamentoId: string
  ): Promise<IDataverseRecord[]> {

    if (!treinamentoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_treinamentodocumento'
      );

    const idLimpo =
      treinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}` +
      '?$select=' +
      [
        'dgt_treinamentodocumentoid',
        'dgt_name',
        'dgt_obrigatorio',
        'dgt_observacao',
        'dgt_ordem',
        'dgt_ativo',
        '_dgt_documento_value',
        '_dgt_treinamento_value'
      ].join(',') +
      `&$filter=_dgt_treinamento_value eq ${idLimpo}` +
      ' and dgt_ativo eq true' +
      '&$orderby=dgt_ordem asc'
    );
  }

  // ==========================================================
  // GESTÃO DOCUMENTO / TREINAMENTOS
  // ==========================================================

  public async getTreinamentosDocumentoAdmin(
    documentoId:
      string
  ): Promise<IDataverseRecord[]> {

    if (
      !documentoId
    ) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_treinamentodocumento'
      );

    const id =
      documentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_treinamentodocumentoid',
        'dgt_name',
        'dgt_obrigatorio',
        'dgt_observacao',
        'dgt_ordem',
        'dgt_ativo',
        '_dgt_documento_value',
        '_dgt_treinamento_value'
      ].join(',') +
      '&$expand=dgt_Treinamento($select=dgt_treinamentoid,dgt_name,dgt_codigo,dgt_ativo)' +
      `&$filter=_dgt_documento_value eq ${id}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async criarTreinamentoDocumento(
    documentoId:
      string,

    treinamentoId:
      string,

    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (
      !documentoId ||
      !treinamentoId
    ) {
      throw new Error(
        'Documento e treinamento são obrigatórios.'
      );
    }

    const [
      relacaoSet,
      documentoSet,
      treinamentoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_treinamentodocumento'
        ),

        this.getEntitySetName(
          'dgt_documento'
        ),

        this.getEntitySetName(
          'dgt_treinamento'
        )
      ]);

    const documento =
      documentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const treinamento =
      treinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      relacaoSet,
      {
        ...dados,

        'dgt_Documento@odata.bind':
          `/${documentoSet}(${documento})`,

        'dgt_Treinamento@odata.bind':
          `/${treinamentoSet}(${treinamento})`
      }
    );
  }

  public async atualizarTreinamentoDocumento(
    relacaoId:
      string,

    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (
      !relacaoId
    ) {
      throw new Error(
        'Vínculo Documento/Treinamento não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_treinamentodocumento'
      );

    const id =
      relacaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }
  // ==========================================================
  // CRIAR TREINAMENTO
  // ==========================================================

  public async criarTreinamento(
    dados: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_treinamento'
      );

    return this.postObject(
      entitySet,
      dados
    );
  }

  // ==========================================================
  // ATUALIZAR TREINAMENTO
  // ==========================================================

  public async atualizarTreinamento(
    treinamentoId: string,
    dados: Record<string, unknown>
  ): Promise<void> {

    if (!treinamentoId) {

      throw new Error(
        'ID do treinamento não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_treinamento'
      );

    const idLimpo =
      treinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${idLimpo})`,
      dados
    );
  }
  // ============================================================
  // GESTÃO DE MÓDULOS
  // ============================================================

  public async getModulosTreinamentoAdmin(
    treinamentoId:
      string
  ): Promise<IDataverseRecord[]> {

    if (!treinamentoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_modulo'
      );

    const id =
      treinamentoId
        .replace(/[{}]/g, '')
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_moduloid',
        'dgt_titulo',
        'dgt_descricao',
        'dgt_ordem',
        'dgt_duracaomin',
        'dgt_tipomodulo',
        'dgt_obrigatorio',
        'dgt_ativo',
        'dgt_urlconteudo',
        '_dgt_treinamento_value'
      ].join(',') +
      `&$filter=_dgt_treinamento_value eq ${id}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async criarModulo(
    treinamentoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (!treinamentoId) {
      throw new Error(
        'Treinamento não informado.'
      );
    }

    const [
      moduloSet,
      treinamentoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_modulo'
        ),

        this.getEntitySetName(
          'dgt_treinamento'
        )
      ]);

    const treinamento =
      treinamentoId
        .replace(/[{}]/g, '')
        .trim();

    return this.postObject(
      moduloSet,
      {
        ...dados,

        'dgt_Treinamento@odata.bind':
          `/${treinamentoSet}(${treinamento})`
      }
    );
  }

  public async atualizarModulo(
    moduloId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (!moduloId) {
      throw new Error(
        'Módulo não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_modulo'
      );

    const id =
      moduloId
        .replace(/[{}]/g, '')
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  // ============================================================
  // GESTÃO DE AVALIAÇÕES
  // ============================================================

  public async getAvaliacoesTreinamentoAdmin(
    treinamentoId: string
  ): Promise<IDataverseRecord[]> {

    if (!treinamentoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_avaliacao'
      );

    const id =
      treinamentoId
        .replace(/[{}]/g, '')
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_avaliacaoid',
        'dgt_name',
        'dgt_descricao',
        'dgt_notaminima',
        'dgt_quantidadequestoes',
        'dgt_tentativaspermitidas',
        'dgt_tempolimitemin',
        'dgt_sortearquestoes',
        'dgt_embaralharquestoes',
        'dgt_embaralharalternativas',
        'dgt_mostrarresultado',
        'dgt_mostrarrespostascorretas',
        'dgt_ativa',
        '_dgt_treinamento_value'
      ].join(',') +
      `&$filter=_dgt_treinamento_value eq ${id}`
    );
  }

  public async criarAvaliacao(
    treinamentoId: string,
    dados: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      avaliacaoSet,
      treinamentoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_avaliacao'
        ),
        this.getEntitySetName(
          'dgt_treinamento'
        )
      ]);

    const id =
      treinamentoId
        .replace(/[{}]/g, '')
        .trim();

    return this.postObject(
      avaliacaoSet,
      {
        ...dados,

        'dgt_Treinamento@odata.bind':
          `/${treinamentoSet}(${id})`
      }
    );
  }

  public async atualizarAvaliacao(
    avaliacaoId: string,
    dados: Record<string, unknown>
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_avaliacao'
      );

    const id =
      avaliacaoId
        .replace(/[{}]/g, '')
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  // ============================================================
  // GESTÃO DE QUESTÕES
  // ============================================================

  public async getQuestoesAvaliacaoAdmin(
    avaliacaoId: string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_questao'
      );

    const id =
      avaliacaoId
        .replace(/[{}]/g, '')
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_questaoid',
        'dgt_name',
        'dgt_enunciado',
        'dgt_ordem',
        'dgt_peso',
        'dgt_multiplasrespostas',
        'dgt_ativa',
        '_dgt_avaliacao_value'
      ].join(',') +
      `&$filter=_dgt_avaliacao_value eq ${id}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async criarQuestao(
    avaliacaoId: string,
    dados: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      questaoSet,
      avaliacaoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_questao'
        ),
        this.getEntitySetName(
          'dgt_avaliacao'
        )
      ]);

    const id =
      avaliacaoId
        .replace(/[{}]/g, '')
        .trim();

    return this.postObject(
      questaoSet,
      {
        ...dados,

        'dgt_Avaliacao@odata.bind':
          `/${avaliacaoSet}(${id})`
      }
    );
  }

  public async atualizarQuestao(
    questaoId: string,
    dados: Record<string, unknown>
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_questao'
      );

    const id =
      questaoId
        .replace(/[{}]/g, '')
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  // ============================================================
  // GESTÃO DE ALTERNATIVAS
  // ============================================================

  public async getAlternativasQuestaoAdmin(
    questaoId: string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_alternativa'
      );

    const id =
      questaoId
        .replace(/[{}]/g, '')
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_alternativaid',
        'dgt_name',
        'dgt_ordem',
        'dgt_correta',
        'dgt_ativa',
        '_dgt_questao_value'
      ].join(',') +
      `&$filter=_dgt_questao_value eq ${id}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async criarAlternativa(
    questaoId: string,
    dados: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      alternativaSet,
      questaoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_alternativa'
        ),
        this.getEntitySetName(
          'dgt_questao'
        )
      ]);

    const id =
      questaoId
        .replace(/[{}]/g, '')
        .trim();

    return this.postObject(
      alternativaSet,
      {
        ...dados,

        'dgt_Questao@odata.bind':
          `/${questaoSet}(${id})`
      }
    );
  }

  public async atualizarAlternativa(
    alternativaId: string,
    dados: Record<string, unknown>
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_alternativa'
      );

    const id =
      alternativaId
        .replace(/[{}]/g, '')
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  // ============================================================
  // ATRIBUIÇÃO CENTRALIZADA
  // ============================================================

  // ==========================================================
  // CUSTOM API GENÉRICA: { PayloadJson } → { ResultadoJson }
  // (ex.: dgt_AcompanharLicitacao, dgt_AtualizarAcompanhamentos)
  // ==========================================================

  public async chamarCustomApiJson(
    nome: string,
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {

    const resposta =
      await this.postObject(
        nome,
        {
          PayloadJson:
            JSON.stringify(
              payload
            )
        }
      );

    const json =
      String(
        resposta.ResultadoJson ||
        ''
      );

    return json
      ? JSON.parse(json) as Record<string, unknown>
      : {};
  }

  // ==========================================================
  // IA DAS LICITAÇÕES (Custom API → plugin → Claude)
  // ==========================================================

  public async analisarLicitacaoIa(
    requisicao:
      Record<string, unknown>
  ): Promise<{
    texto: string;
    modelo?: string;
    tokensEntrada?: number;
    tokensSaida?: number;
    parada?: string;
  }> {

    const resposta =
      await this.postObject(
        'dgt_AnalisarLicitacaoIa',
        {
          PayloadJson:
            JSON.stringify(
              requisicao
            )
        }
      );

    const resultadoJson =
      String(
        resposta.ResultadoJson ||
        ''
      );

    if (!resultadoJson) {
      throw new Error(
        'A IA não respondeu: o passo do plugin AnalisarLicitacaoIaPlugin não está registrado, está desativado ou foi registrado como assíncrono. ' +
        'Rode scripts/dataverse/diagnosticar-ia.ps1 para ver o que corrigir.'
      );
    }

    return JSON.parse(
      resultadoJson
    ) as {
      texto: string;
      modelo?: string;
      tokensEntrada?: number;
      tokensSaida?: number;
      parada?: string;
    };
  }

  // ------------------------------------------------------------
  // IA dos dashboards (Custom API dgt_PerguntarDashboardIa)
  // O plugin PerguntarDashboardIaPlugin lê o escopo no registro do
  // dashboard, chama o Claude e registra a pergunta para auditoria.
  // ------------------------------------------------------------
  public async perguntarDashboardIa(
    requisicao:
      Record<string, unknown>
  ): Promise<{
    texto: string;
    modelo?: string;
    tokensEntrada?: number;
    tokensSaida?: number;
    parada?: string;
  }> {

    const resposta =
      await this.postObject(
        'dgt_PerguntarDashboardIa',
        {
          PayloadJson:
            JSON.stringify(
              requisicao
            )
        }
      );

    const resultadoJson =
      String(
        resposta.ResultadoJson ||
        ''
      );

    // Resposta vazia = a Custom API existe, mas nenhum plugin executou
    // (passo não registrado, assíncrono ou desativado).
    if (!resultadoJson) {
      throw new Error(
        'A IA não respondeu: o passo do plugin PerguntarDashboardIaPlugin não está registrado, está desativado ou foi registrado como assíncrono. ' +
        'Rode scripts/dataverse/diagnosticar-ia.ps1 para ver o que corrigir.'
      );
    }

    return JSON.parse(
      resultadoJson
    ) as {
      texto: string;
      modelo?: string;
      tokensEntrada?: number;
      tokensSaida?: number;
      parada?: string;
    };
  }

  // Custom API genérica que recebe PayloadJson e devolve ResultadoJson
  // (padrão das APIs de IA do portal, ex.: dgt_GerenciarIa).
  public async executarCustomApiJson(
    nome: string,
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {

    const resposta =
      await this.postObject(
        nome,
        {
          PayloadJson:
            JSON.stringify(
              payload
            )
        }
      );

    const resultadoJson =
      String(
        resposta.ResultadoJson ||
        ''
      );

    return resultadoJson
      ? JSON.parse(resultadoJson) as Record<string, unknown>
      : {};
  }

  public async processarAtribuicao(
    payload:
      Record<string, unknown>
  ): Promise<{
    sucesso: boolean;
    mensagem: string;
    usuarioTreinamentoId?: string;
    reutilizado?: boolean;
    criado?: boolean;
    liberado?: boolean;
  }> {

    const resposta =
      await this.postObject(
        'dgt_ProcessarAtribuicao',
        {
          PayloadJson:
            JSON.stringify(
              payload
            )
        }
      );

    const resultadoJson =
      String(
        resposta.ResultadoJson ||
        ''
      );

    if (!resultadoJson) {
      throw new Error(
        'A API de atribuição não retornou ResultadoJson.'
      );
    }

    return JSON.parse(
      resultadoJson
    ) as {
      sucesso: boolean;
      mensagem: string;
      usuarioTreinamentoId?: string;
      reutilizado?: boolean;
      criado?: boolean;
      liberado?: boolean;
    };
  }

  // ============================================================
  // BLOCO B - REVISÃO DOCUMENTAL
  // Adicionar dentro da classe DataverseService
  // ============================================================

  // ============================================================
  // ATRIBUIÇÃO POR ÁREA (regras em dgt_treinamentoarea)
  // O plugin AtribuirPorAreaPlugin atribui o treinamento a todos os
  // membros ativos da área, inclusive a quem entrar depois.
  // ============================================================

  public async getTreinamentoAreas():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_treinamentoarea'
      );

    const colunas = [
      'dgt_treinamentoareaid',
      'dgt_name',
      'dgt_prazodias',
      'dgt_ativo',
      '_dgt_treinamento_value',
      '_dgt_area_value',
      'createdon'
    ];

    const consultar = (lista: string[]): Promise<IDataverseRecord[]> =>
      this.get(
        `${entitySet}?$select=${lista.join(',')}&$orderby=createdon desc`
      );

    // dgt_usuariosexcluidos (pessoas que a regra NÃO atribui) é criada
    // pelo script criar-coluna-excecoes-regra-area.ps1. Enquanto ela
    // não existir no ambiente, a listagem continua funcionando sem ela.
    if (this.colunaExcecoesRegraArea !== false) {
      try {
        const registros =
          await consultar([...colunas, 'dgt_usuariosexcluidos']);
        this.colunaExcecoesRegraArea = true;
        return registros;
      } catch (erro) {
        console.warn(
          '[DataverseService] dgt_treinamentoarea.dgt_usuariosexcluidos indisponível; listando regras sem exceções.',
          erro
        );
        this.colunaExcecoesRegraArea = false;
      }
    }

    return consultar(colunas);
  }

  // undefined = ainda não verificado.
  private colunaExcecoesRegraArea: boolean | undefined;

  // A coluna de exceções da regra por área existe no ambiente?
  public async suportaExcecoesRegraArea(): Promise<boolean> {
    if (this.colunaExcecoesRegraArea === undefined) {
      await this.getTreinamentoAreas();
    }
    return this.colunaExcecoesRegraArea === true;
  }

  public async criarTreinamentoArea(
    treinamentoId: string,
    areaId: string,
    dados: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      entitySet,
      treinamentoSet,
      areaSet
    ] =
      await Promise.all([
        this.getEntitySetName('dgt_treinamentoarea'),
        this.getEntitySetName('dgt_treinamento'),
        this.getEntitySetName('dgt_area')
      ]);

    const limpar = (valor: string): string =>
      (valor || '').replace(/[{}]/g, '').trim();

    return this.postObject(
      entitySet,
      {
        ...dados,
        'dgt_Treinamento@odata.bind':
          `/${treinamentoSet}(${limpar(treinamentoId)})`,
        'dgt_Area@odata.bind':
          `/${areaSet}(${limpar(areaId)})`
      }
    );
  }

  public async atualizarTreinamentoArea(
    regraId: string,
    dados: Record<string, unknown>
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_treinamentoarea'
      );

    await this.patch(
      `${entitySet}(${(regraId || '').replace(/[{}]/g, '').trim()})`,
      dados
    );
  }

  // ============================================================
  // REMOÇÃO DE TREINAMENTO (somente Administrador)
  // Usado pelo TreinamentoRemocaoService para localizar e excluir a
  // estrutura de um treinamento que nunca foi atribuído.
  // ============================================================

  // Ids dos registros de "tabela" cujo lookup aponta para um dos ids.
  public async listarIdsPorLookup(
    tabela: string,
    lookup: string,
    ids: string[]
  ): Promise<string[]> {

    const limpos =
      ids
        .map(id => (id || '').replace(/[{}]/g, '').trim())
        .filter(id => !!id);

    if (!limpos.length) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        tabela
      );

    const resultado: string[] = [];

    // Em lotes, para não exceder o tamanho da URL.
    for (let i = 0; i < limpos.length; i += 20) {

      const filtro =
        limpos
          .slice(i, i + 20)
          .map(id => `_${lookup}_value eq ${id}`)
          .join(' or ');

      const registros =
        await this.get(
          `${entitySet}?$select=${tabela}id&$filter=${encodeURIComponent(filtro)}`
        );

      registros.forEach(registro => {
        const id = registro[`${tabela}id`];
        if (id) {
          resultado.push(String(id));
        }
      });
    }

    return resultado;
  }

  // ==========================================================
  // LOTE ($batch com um changeset): ou grava TODAS as operações,
  // ou nenhuma. Usado onde uma ação grava várias linhas que só fazem
  // sentido juntas (ex.: valores dos campos de um registro).
  // Máximo de 1000 operações por lote (limite do Dataverse).
  // ==========================================================

  public async executarLote(
    operacoes: IOperacaoLote[]
  ): Promise<void> {

    if (operacoes.length === 0) {
      return;
    }

    if (operacoes.length > 1000) {
      throw new Error(`Lote com ${operacoes.length} operações: o limite do Dataverse é 1000.`);
    }

    const marca = `${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
    const lote = `batch_${marca}`;
    const conjunto = `changeset_${marca}`;
    const partes: string[] = [];

    for (let indice = 0; indice < operacoes.length; indice++) {
      const operacao = operacoes[indice];
      const entitySet = await this.getEntitySetName(operacao.tabela);
      const id = (operacao.id || '').replace(/[{}]/g, '').trim();
      const url = operacao.metodo === 'POST' ? `${this.apiUrl}/${entitySet}` : `${this.apiUrl}/${entitySet}(${id})`;
      const linhas = [
        `--${conjunto}`,
        'Content-Type: application/http',
        'Content-Transfer-Encoding: binary',
        `Content-ID: ${indice + 1}`,
        '',
        `${operacao.metodo} ${url} HTTP/1.1`
      ];
      if (operacao.metodo === 'DELETE') {
        linhas.push('', '');
      } else {
        linhas.push('Content-Type: application/json; charset=utf-8', '', JSON.stringify(operacao.dados || {}));
      }
      partes.push(linhas.join('\r\n'));
    }

    const corpo = [
      `--${lote}`,
      `Content-Type: multipart/mixed; boundary=${conjunto}`,
      '',
      partes.join('\r\n'),
      `--${conjunto}--`,
      `--${lote}--`,
      ''
    ].join('\r\n');

    const response:
      AadHttpClientResponse =
      await this.client.post(
        `${this.apiUrl}/$batch`,
        AadHttpClient.configurations.v1,
        {
          headers: {
            Accept: 'application/json',
            'Content-Type': `multipart/mixed; boundary=${lote}`,
            'OData-MaxVersion': '4.0',
            'OData-Version': '4.0'
          },
          body: corpo
        }
      );

    const texto = await response.text();

    // Com changeset, a falha de uma operação desfaz todas e volta como
    // uma resposta de erro dentro do lote (o lote em si pode vir 200).
    const falha = /HTTP\/1\.1 ([45]\d\d)[^\r\n]*/.exec(texto);

    if (!response.ok || falha) {
      const detalhe = /"message"\s*:\s*"([^"]+)"/.exec(texto);
      throw new Error(
        `Dataverse recusou o lote (${falha ? falha[1] : response.status}): ${detalhe ? detalhe[1] : texto.substring(0, 300)}`
      );
    }
  }

  public async excluirRegistro(
    tabela: string,
    id: string
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        tabela
      );

    const url =
      `${this.apiUrl}/${entitySet}(${(id || '').replace(/[{}]/g, '').trim()})`;

    const response:
      AadHttpClientResponse =
      await this.client.fetch(
        url,
        AadHttpClient.configurations.v1,
        {
          method:
            'DELETE',

          headers: {
            Accept:
              'application/json',

            'OData-MaxVersion':
              '4.0',

            'OData-Version':
              '4.0'
          }
        }
      );

    if (!response.ok && response.status !== 404) {

      const detalhe =
        await response.text();

      throw new Error(
        `Dataverse retornou ${response.status} ao excluir ${tabela}. ${detalhe}`
      );
    }
  }

  public async processarRevisaoDocumento(
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {

    const resposta =
      await this.postObject(
        'dgt_ProcessarRevisaoDocumento',
        {
          PayloadJson:
            JSON.stringify(
              payload
            )
        }
      );

    const resultadoJson =
      String(
        resposta.ResultadoJson ||
        ''
      );

    if (!resultadoJson) {
      throw new Error(
        'A API de revisão documental não retornou ResultadoJson.'
      );
    }

    return JSON.parse(
      resultadoJson
    ) as Record<string, unknown>;
  }

  // ============================================================
  // AUTORIZAÇÃO - SUBSTITUIR o método getUsuarioAcessoPorEmail
  // ============================================================

  public async getUsuarioAcessoPorEmail(
    email: string
  ): Promise<IDataverseRecord[]> {

    if (!email.trim()) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_usuario'
      );

    const emailSeguro =
      email
        .trim()
        .replace(
          /'/g,
          "''"
        );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_usuarioid',
        'dgt_name',
        'dgt_email',
        'dgt_ativo',
        'dgt_perfilacesso'
      ].join(',') +
      `&$filter=dgt_email eq '${emailSeguro}'` +
      '&$top=1'
    );
  }
  // ============================================================
  // GESTÃO DOCUMENTAL ADMINISTRATIVA
  // ADICIONAR UMA ÚNICA VEZ DENTRO DA CLASSE DataverseService
  // ============================================================

  public async criarDocumentoAdmin(
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_documento'
      );

    return this.postObject(
      entitySet,
      dados
    );
  }
  public async getDocumentosAdmin():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_documento'
      );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_documentoid',
        'dgt_name',
        'dgt_codigo',
        'dgt_titulo',
        'dgt_descricao',
        'dgt_tipo',
        'dgt_revisaoatual',
        '_dgt_responsavel_value',
        'dgt_status',
        'dgt_ativo',
        '_dgt_area_value'
      ].join(',') +
      '&$expand=dgt_Area($select=dgt_areaid,dgt_name,dgt_sigla)' +
      '&$orderby=dgt_codigo asc'
    );
  }

  public async getAreaAdminPorNome(
    nome:
      string
  ): Promise<IDataverseRecord | undefined> {

    if (
      !nome.trim()
    ) {
      return undefined;
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_area'
      );

    const nomeSeguro =
      nome
        .trim()
        .replace(
          /'/g,
          "''"
        );

    const registros =
      await this.get(
        `${entitySet}?$select=` +
        [
          'dgt_areaid',
          'dgt_name',
          'dgt_sigla',
          'dgt_ativo'
        ].join(',') +
        `&$filter=dgt_name eq '${nomeSeguro}' and dgt_ativo eq true` +
        '&$top=1'
      );

    return registros.length > 0
      ? registros[0]
      : undefined;
  }

  public async criarDocumentoAdminComAreaEAprovador(
    areaId:
      string,

    aprovadorId:
      string,

    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (
      !areaId
    ) {
      throw new Error(
        'Área não informada para o documento.'
      );
    }

    if (
      !aprovadorId
    ) {
      throw new Error(
        'Aprovador não informado para o documento.'
      );
    }

    const [
      documentoSet,
      areaSet,
      usuarioSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_documento'
        ),

        this.getEntitySetName(
          'dgt_area'
        ),

        this.getEntitySetName(
          'dgt_usuario'
        )
      ]);

    const area =
      areaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const aprovador =
      aprovadorId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      documentoSet,
      {
        ...dados,

        'dgt_Area@odata.bind':
          `/${areaSet}(${area})`,

        'dgt_Responsavel@odata.bind':
          `/${usuarioSet}(${aprovador})`
      }
    );
  }
  public async criarDocumentoAdminComArea(
    areaId:
      string,

    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (
      !areaId
    ) {
      throw new Error(
        'Área não informada para o documento.'
      );
    }

    const [
      documentoSet,
      areaSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_documento'
        ),

        this.getEntitySetName(
          'dgt_area'
        )
      ]);

    const area =
      areaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      documentoSet,
      {
        ...dados,

        'dgt_Area@odata.bind':
          `/${areaSet}(${area})`
      }
    );
  }
  public async getRevisoesDocumentoAdmin(
    documentoId: string
  ): Promise<IDataverseRecord[]> {

    if (!documentoId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_documentorevisao'
      );

    const id =
      documentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_documentorevisaoid',
        'dgt_name',
        'dgt_revisao',
        'dgt_datarevisao',
        'dgt_datavigencia',
        'dgt_motivoalteracao',
        'dgt_descricaoalteracoes',
        'dgt_requerretreinamento',
        'dgt_justificativa',
        'dgt_status',
        'dgt_ativa',
        '_dgt_documento_value'
      ].join(',') +
      `&$filter=_dgt_documento_value eq ${id}` +
      '&$orderby=createdon desc'
    );
  }

  public async atualizarDocumentoRevisao(
    documentoRevisaoId:
      string,

    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (
      !documentoRevisaoId
    ) {
      throw new Error(
        'Revisão documental não informada.'
      );
    }

    if (alteraColunaImutavel(dados)) {
      await this.garantirRevisaoNaoVigente(documentoRevisaoId);
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_documentorevisao'
      );

    const id =
      documentoRevisaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }
  public async criarDocumentoRevisao(
    documentoId: string,
    dados: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (!documentoId) {
      throw new Error(
        'Documento não informado.'
      );
    }

    const revisoesSet =
      await this.getEntitySetName(
        'dgt_documentorevisao'
      );

    const documentosSet =
      await this.getEntitySetName(
        'dgt_documento'
      );

    const id =
      documentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      revisoesSet,
      {
        ...dados,
        'dgt_Documento@odata.bind':
          `/${documentosSet}(${id})`
      }
    );
  }
  public async processarReciclagem(
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {

    const resposta =
      await this.postObject(
        'dgt_ProcessarReciclagem',
        {
          PayloadJson:
            JSON.stringify(
              payload
            )
        }
      );

    const resultadoJson =
      String(
        resposta.ResultadoJson ||
        ''
      );

    if (!resultadoJson) {
      throw new Error(
        'A API de reciclagem não retornou ResultadoJson.'
      );
    }

    return JSON.parse(
      resultadoJson
    ) as Record<string, unknown>;
  }


  // ============================================================
  // GESTÃO DE ÁREAS
  // ============================================================

  public async getAreasAdmin():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_area'
      );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_areaid',
        'dgt_name',
        'dgt_sigla',
        'dgt_ativo'
      ].join(',') +
      '&$filter=dgt_ativo eq true' +
      '&$orderby=dgt_name asc'
    );
  }

  public async criarArea(
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_area'
      );

    return this.postObject(
      entitySet,
      dados
    );
  }

  public async atualizarArea(
    areaId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (!areaId) {
      throw new Error(
        'Área não informada.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_area'
      );

    const id =
      areaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  // ============================================================
  // USUÁRIOS POR ÁREA
  // ============================================================

  public async getUsuariosAreasAdmin():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_usuarioarea'
      );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_usuarioareaid',
        'dgt_name',
        'dgt_perfilarea',
        'dgt_ativo',
        '_dgt_usuario_value',
        '_dgt_area_value'
      ].join(',') +
      '&$orderby=createdon desc'
    );
  }

  public async criarUsuarioArea(
    usuarioId:
      string,
    areaId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (!usuarioId) {
      throw new Error(
        'Usuário não informado.'
      );
    }

    if (!areaId) {
      throw new Error(
        'Área não informada.'
      );
    }

    const [
      usuarioAreaSet,
      usuarioSet,
      areaSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_usuarioarea'
        ),

        this.getEntitySetName(
          'dgt_usuario'
        ),

        this.getEntitySetName(
          'dgt_area'
        )
      ]);

    const usuario =
      usuarioId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const area =
      areaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      usuarioAreaSet,
      {
        ...dados,

        'dgt_Usuario@odata.bind':
          `/${usuarioSet}(${usuario})`,

        'dgt_Area@odata.bind':
          `/${areaSet}(${area})`
      }
    );
  }

  public async atualizarUsuarioArea(
    vinculoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (!vinculoId) {
      throw new Error(
        'Vínculo usuário/área não informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_usuarioarea'
      );

    const id =
      vinculoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }


  // ============================================================
  // CONTEUDOS MODULARES
  // ============================================================

  public async getConteudosModuloAdmin(
    moduloId:
      string
  ): Promise<IDataverseRecord[]> {

    if (
      !moduloId
    ) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_moduloconteudo'
      );

    const id =
      moduloId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_moduloconteudoid',
        'dgt_name',
        'dgt_tipoconteudo',
        'dgt_titulo',
        'dgt_conteudo',
        'dgt_url',
        'dgt_ordem',
        'dgt_obrigatorio',
        'dgt_ativo',
        '_dgt_modulo_value'
      ].join(',') +
      `&$filter=_dgt_modulo_value eq ${id}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async criarConteudoModulo(
    moduloId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    if (
      !moduloId
    ) {
      throw new Error(
        'Modulo nao informado.'
      );
    }

    const [
      conteudoSet,
      moduloSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_moduloconteudo'
        ),

        this.getEntitySetName(
          'dgt_modulo'
        )
      ]);

    const id =
      moduloId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      conteudoSet,
      {
        ...dados,

        'dgt_Modulo@odata.bind':
          `/${moduloSet}(${id})`
      }
    );
  }

  public async atualizarConteudoModulo(
    conteudoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    if (
      !conteudoId
    ) {
      throw new Error(
        'Conteudo nao informado.'
      );
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_moduloconteudo'
      );

    const id =
      conteudoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }


  // ============================================================
  // PERGUNTAS RAPIDAS DO MODULO
  // ============================================================

  public async criarPerguntaRapidaModulo(
    conteudoModuloId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      perguntaSet,
      conteudoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_modulopergunta'
        ),

        this.getEntitySetName(
          'dgt_moduloconteudo'
        )
      ]);

    const id =
      conteudoModuloId
        .replace(
          /[{}]/g,
          ''
        );

    return this.postObject(
      perguntaSet,
      {
        ...dados,

        'dgt_ModuloConteudo@odata.bind':
          `/${conteudoSet}(${id})`
      }
    );
  }

  public async criarAlternativaPerguntaRapidaModulo(
    perguntaId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      alternativaSet,
      perguntaSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_moduloperguntaalternativa'
        ),

        this.getEntitySetName(
          'dgt_modulopergunta'
        )
      ]);

    const id =
      perguntaId
        .replace(
          /[{}]/g,
          ''
        );

    return this.postObject(
      alternativaSet,
      {
        ...dados,

        'dgt_ModuloPergunta@odata.bind':
          `/${perguntaSet}(${id})`
      }
    );
  }

  public async getPerguntaRapidaModulo(
    conteudoModuloId:
      string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_modulopergunta'
      );

    const id =
      conteudoModuloId
        .replace(
          /[{}]/g,
          ''
        );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_moduloperguntaid',
        'dgt_name',
        'dgt_enunciado',
        'dgt_tipopergunta',
        'dgt_exigiracerto',
        'dgt_mostrarfeedback',
        'dgt_feedbackacerto',
        'dgt_feedbackerro',
        'dgt_ativo',
        '_dgt_moduloconteudo_value'
      ].join(',') +
      `&$filter=_dgt_moduloconteudo_value eq ${id} and dgt_ativo eq true`
    );
  }

  public async getAlternativasPerguntaRapidaModulo(
    perguntaId:
      string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_moduloperguntaalternativa'
      );

    const id =
      perguntaId
        .replace(
          /[{}]/g,
          ''
        );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_moduloperguntaalternativaid',
        'dgt_texto',
        'dgt_correta',
        'dgt_ordem',
        'dgt_ativo',
        '_dgt_modulopergunta_value'
      ].join(',') +
      `&$filter=_dgt_modulopergunta_value eq ${id} and dgt_ativo eq true` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async registrarRespostaPerguntaRapida(
    perguntaId:
      string,
    usuarioTreinamentoId:
      string,
    respostaJson:
      string,
    correta:
      boolean,
    tentativa:
      number
  ): Promise<IDataverseRecord> {

    const [
      respostaSet,
      perguntaSet,
      usuarioTreinamentoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_moduloperguntaresposta'
        ),

        this.getEntitySetName(
          'dgt_modulopergunta'
        ),

        this.getEntitySetName(
          'dgt_usuariotreinamento'
        )
      ]);

    return this.postObject(
      respostaSet,
      {
        dgt_name:
          `Resposta ${new Date().toISOString()}`,

        dgt_respostajson:
          respostaJson,

        dgt_correta:
          correta,

        dgt_tentativa:
          tentativa,

        dgt_dataresposta:
          new Date()
            .toISOString(),

        'dgt_ModuloPergunta@odata.bind':
          `/${perguntaSet}(${perguntaId.replace(/[{}]/g, '')})`,

        'dgt_UsuarioTreinamento@odata.bind':
          `/${usuarioTreinamentoSet}(${usuarioTreinamentoId.replace(/[{}]/g, '')})`
      }
    );
  }


  // ============================================================
  // FLUXO DE TRILHAS
  // ============================================================

  public async getTrilhasFluxo():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilha'
      );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_trilhaid',
        'dgt_name',
        'dgt_codigo',
        'dgt_descricao',
        'dgt_observacoes',
        'dgt_ativa',
        'dgt_todasareas'
      ].join(',') +
      '&$orderby=dgt_name asc'
    );
  }

  public async criarTrilhaFluxo(
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilha'
      );

    return this.postObject(
      entitySet,
      dados
    );
  }

  public async atualizarTrilhaFluxo(
    trilhaId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilha'
      );

    const id =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  public async getTrilhaTreinamentosFluxo(
    trilhaId:
      string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhatreinamento'
      );

    const id =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_trilhatreinamentoid',
        'dgt_name',
        'dgt_ordem',
        'dgt_obrigatorio',
        'dgt_diasparaconclusao',
        'dgt_ativo',
        '_dgt_trilha_value',
        '_dgt_treinamento_value'
      ].join(',') +
      `&$filter=_dgt_trilha_value eq ${id}` +
      '&$orderby=dgt_ordem asc'
    );
  }

  public async criarTrilhaTreinamentoFluxo(
    trilhaId:
      string,
    treinamentoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      relacaoSet,
      trilhaSet,
      treinamentoSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_trilhatreinamento'
        ),

        this.getEntitySetName(
          'dgt_trilha'
        ),

        this.getEntitySetName(
          'dgt_treinamento'
        )
      ]);

    const trilha =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const treinamento =
      treinamentoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      relacaoSet,
      {
        ...dados,

        'dgt_Trilha@odata.bind':
          `/${trilhaSet}(${trilha})`,

        'dgt_Treinamento@odata.bind':
          `/${treinamentoSet}(${treinamento})`
      }
    );
  }

  public async atualizarTrilhaTreinamentoFluxo(
    relacaoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhatreinamento'
      );

    const id =
      relacaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  public async getTrilhaAreasFluxo(
    trilhaId:
      string
  ): Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhaarea'
      );

    const id =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_trilhaareaid',
        'dgt_name',
        'dgt_ativo',
        '_dgt_trilha_value',
        '_dgt_area_value'
      ].join(',') +
      `&$filter=_dgt_trilha_value eq ${id}`
    );
  }

  public async criarTrilhaAreaFluxo(
    trilhaId:
      string,
    areaId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const [
      relacaoSet,
      trilhaSet,
      areaSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_trilhaarea'
        ),

        this.getEntitySetName(
          'dgt_trilha'
        ),

        this.getEntitySetName(
          'dgt_area'
        )
      ]);

    const trilha =
      trilhaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    const area =
      areaId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    return this.postObject(
      relacaoSet,
      {
        ...dados,

        'dgt_Trilha@odata.bind':
          `/${trilhaSet}(${trilha})`,

        'dgt_Area@odata.bind':
          `/${areaSet}(${area})`
      }
    );
  }

  public async atualizarTrilhaAreaFluxo(
    relacaoId:
      string,
    dados:
      Record<string, unknown>
  ): Promise<void> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_trilhaarea'
      );

    const id =
      relacaoId
        .replace(
          /[{}]/g,
          ''
        )
        .trim();

    await this.patch(
      `${entitySet}(${id})`,
      dados
    );
  }

  // ============================================================
  // FLUXO DE NOVA REVISÃO (tela de detalhe do documento)
  // ============================================================

  // Cria uma revisão vinculando o Responsável (dgt_usuario). Se o
  // lookup não aceitar a tabela dgt_usuario, cria sem o vínculo em
  // vez de travar o fluxo.
  public async criarDocumentoRevisaoComResponsavel(
    documentoId: string,
    responsavelId: string,
    dados: Record<string, unknown>
  ): Promise<IDataverseRecord> {

    const responsavel =
      (responsavelId || '')
        .replace(/[{}]/g, '')
        .trim();

    if (!responsavel) {
      return this.criarDocumentoRevisao(
        documentoId,
        dados
      );
    }

    const usuarioSet =
      await this.getEntitySetName(
        'dgt_usuario'
      );

    try {
      return await this.criarDocumentoRevisao(
        documentoId,
        {
          ...dados,
          'dgt_Responsavel@odata.bind':
            `/${usuarioSet}(${responsavel})`
        }
      );
    } catch (error) {
      console.warn(
        'Não foi possível vincular o responsável à revisão. Criando sem o vínculo.',
        error
      );

      return this.criarDocumentoRevisao(
        documentoId,
        dados
      );
    }
  }

  // ============================================================
  // AUDITORIA DE NEGÓCIO (dgt_auditorianegocio)
  // Usada como histórico do documento — nunca é apagada.
  // ============================================================

  public async criarAuditoriaNegocio(
    dados: Record<string, unknown>,
    usuarioId?: string
  ): Promise<void> {

    const [
      auditoriaSet,
      usuarioSet
    ] =
      await Promise.all([
        this.getEntitySetName(
          'dgt_auditorianegocio'
        ),
        this.getEntitySetName(
          'dgt_usuario'
        )
      ]);

    const usuario =
      (usuarioId || '')
        .replace(/[{}]/g, '')
        .trim();

    if (usuario) {
      try {
        await this.postObject(
          auditoriaSet,
          {
            ...dados,
            'dgt_Usuario@odata.bind':
              `/${usuarioSet}(${usuario})`
          }
        );
        return;
      } catch (error) {
        console.warn(
          'Auditoria: não foi possível vincular o usuário. Gravando sem o vínculo.',
          error
        );
      }
    }

    await this.postObject(
      auditoriaSet,
      dados
    );
  }

  public async getAuditoriaNegocioPorRegistro(
    entidade: string,
    registroId: string
  ): Promise<IDataverseRecord[]> {

    if (!entidade || !registroId) {
      return [];
    }

    const entitySet =
      await this.getEntitySetName(
        'dgt_auditorianegocio'
      );

    const entidadeSegura =
      entidade.replace(/'/g, "''");

    const registroSeguro =
      registroId
        .replace(/[{}]/g, '')
        .trim()
        .toLowerCase()
        .replace(/'/g, "''");

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_auditorianegocioid',
        'dgt_name',
        'dgt_acao',
        'dgt_descricao',
        'dgt_dadosanteriores',
        'dgt_dadosnovos',
        'dgt_dataevento',
        'dgt_entidade',
        'dgt_origem',
        'dgt_registroid',
        '_dgt_usuario_value',
        '_createdby_value'
      ].join(',') +
      `&$filter=dgt_entidade eq '${entidadeSegura}'` +
      ` and dgt_registroid eq '${registroSeguro}'` +
      '&$orderby=dgt_dataevento desc' +
      '&$top=500'
    );
  }

  // ============================================================
  // REVISÕES EM ANDAMENTO (todas as que não estão Vigentes)
  // Usada no painel "Minhas pendências" da tela de Documentos.
  // ============================================================

  public async getDocumentoRevisoesEmAndamento():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_documentorevisao'
      );

    const vigente =
      await this.getChoiceOptionValue(
        'dgt_documentorevisao',
        'dgt_status',
        'Vigente'
      );

    // Revisões canceladas (retorno pelo administrador) não são
    // pendências. A opção "Cancelada" pode ainda não existir no
    // ambiente: nesse caso o filtro simplesmente não é aplicado.
    let filtroCancelada = '';

    try {
      const cancelada =
        await this.getChoiceOptionValue(
          'dgt_documentorevisao',
          'dgt_status',
          'Cancelada'
        );

      filtroCancelada = ` and dgt_status ne ${cancelada}`;
    } catch {
      filtroCancelada = '';
    }

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_documentorevisaoid',
        'dgt_revisao',
        'dgt_status',
        'dgt_datarevisao',
        'dgt_arquivourl',
        'dgt_motivoalteracao',
        'createdon',
        'modifiedon',
        '_dgt_documento_value',
        '_dgt_responsavel_value'
      ].join(',') +
      `&$filter=(dgt_status ne ${vigente}${filtroCancelada}) or dgt_status eq null` +
      '&$orderby=modifiedon asc' +
      '&$top=500'
    );
  }

  // ============================================================
  // ARQUIVOS DAS REVISÕES (para abrir o documento pela lista)
  // Uma única consulta traz o arquivo de todas as revisões; a tela
  // escolhe a vigente de cada documento.
  // ============================================================

  public async getArquivosRevisoesDocumentos():
    Promise<IDataverseRecord[]> {

    const entitySet =
      await this.getEntitySetName(
        'dgt_documentorevisao'
      );

    return this.get(
      `${entitySet}?$select=` +
      [
        'dgt_documentorevisaoid',
        'dgt_revisao',
        'dgt_status',
        'dgt_ativa',
        'dgt_arquivourl',
        '_dgt_documento_value'
      ].join(',') +
      '&$filter=dgt_arquivourl ne null' +
      '&$top=5000'
    );
  }

  // ============================================================
  // DIAGNÓSTICO DE CONEXÃO
  // Chamadas simples e isoladas, usadas pelo "Teste de conexão" da
  // tela de erro. Não usam cache de metadados de propósito.
  // ============================================================

  public get urlApi(): string {
    return this.apiUrl;
  }

  // GET bruto que devolve o JSON inteiro (WhoAmI não tem "value").
  public async getJsonDiagnostico(
    endpoint: string
  ): Promise<Record<string, unknown>> {

    const response:
      AadHttpClientResponse =
      await this.client.get(
        `${this.apiUrl}/${endpoint}`,
        AadHttpClient.configurations.v1,
        {
          headers: {
            Accept: 'application/json',
            'OData-MaxVersion': '4.0',
            'OData-Version': '4.0'
          }
        }
      );

    if (!response.ok) {
      const detalhe =
        await response.text();

      throw new Error(
        `Dataverse retornou ${response.status} ${response.statusText}. ${detalhe}`
      );
    }

    return (await response.json()) as Record<string, unknown>;
  }

  // Quem sou eu no Dataverse? Falha com 0x80072560 quando o usuário
  // não existe no ambiente.
  public async whoAmI(): Promise<{
    UserId: string;
    BusinessUnitId: string;
    OrganizationId: string;
  }> {

    const resultado =
      await this.getJsonDiagnostico('WhoAmI');

    return {
      UserId: String(resultado.UserId || ''),
      BusinessUnitId: String(resultado.BusinessUnitId || ''),
      OrganizationId: String(resultado.OrganizationId || '')
    };
  }

  // Nome, e-mail, status e unidade do usuário do sistema.
  public async getUsuarioSistemaDiagnostico(
    systemUserId: string
  ): Promise<Record<string, unknown>> {

    return this.getJsonDiagnostico(
      `systemusers(${systemUserId.replace(/[{}]/g, '')})` +
      '?$select=fullname,internalemailaddress,domainname,isdisabled,accessmode' +
      '&$expand=businessunitid($select=name)'
    );
  }

  // Security Roles diretas e equipes (Group Teams) do usuário.
  public async getPapeisEquipesDiagnostico(
    systemUserId: string
  ): Promise<{ papeis: string[]; equipes: string[] }> {

    const id =
      systemUserId.replace(/[{}]/g, '');

    const resultado =
      await this.getJsonDiagnostico(
        `systemusers(${id})` +
        '?$select=systemuserid' +
        '&$expand=systemuserroles_association($select=name),teammembership_association($select=name,teamtype)'
      );

    const lista = (
      valor: unknown
    ): string[] =>
      Array.isArray(valor)
        ? valor
          .map(item => String((item as Record<string, unknown>).name || ''))
          .filter(nome => !!nome)
        : [];

    return {
      papeis: lista(resultado.systemuserroles_association),
      equipes: lista(resultado.teammembership_association)
    };
  }

  // Consegue ler 1 registro da tabela? (testa a Security Role)
  public async testarLeituraTabela(
    logicalName: string,
    campoId: string
  ): Promise<number> {

    const entitySet =
      await this.getEntitySetName(logicalName);

    const registros =
      await this.get(
        `${entitySet}?$select=${campoId}&$top=1`
      );

    return registros.length;
  }

  // Existe cadastro de colaborador (dgt_usuario) com este e-mail?
  public async testarCadastroPortal(
    email: string
  ): Promise<{ encontrado: boolean; ativo: boolean; nome: string }> {

    const entitySet =
      await this.getEntitySetName('dgt_usuario');

    const emailSeguro =
      (email || '').trim().toLowerCase().replace(/'/g, "''");

    const registros =
      await this.get(
        `${entitySet}?$select=dgt_usuarioid,dgt_name,dgt_ativo` +
        `&$filter=dgt_email eq '${emailSeguro}'&$top=1`
      );

    if (registros.length === 0) {
      return { encontrado: false, ativo: false, nome: '' };
    }

    return {
      encontrado: true,
      ativo: registros[0].dgt_ativo !== false,
      nome: String(registros[0].dgt_name || '')
    };
  }

}
