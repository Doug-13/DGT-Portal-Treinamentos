import * as React from 'react';

import { DocumentoWorkflowService } from '../services/DocumentoWorkflowService';

import {
  DataverseService
} from '../services/DataverseService';

import {
  DocumentoAdminService,
  IDocumentoAdmin,
  INovoDocumentoAdmin,
  INovoDocumentoCompleto,
  INovaRevisaoDocumento,
  INovaRevisaoDocumentoArquivo,
  IRevisaoAdmin
} from '../services/DocumentoAdminService';

import {
  SharePointDocumentoService
} from '../services/sharepoint/SharePointDocumentoService';

import {
  calcularProximaRevisao
} from '../services/DocumentoRevisaoFluxoService';

export interface IStatusDocumentoChoice {
  value: number;
  label: string;
}
export interface IUseGestaoDocumentos {
  statusDocumentos: IStatusDocumentoChoice[];
  documentos: IDocumentoAdmin[];
  documentoSelecionado?: IDocumentoAdmin;
  revisoes: IRevisaoAdmin[];
  carregando: boolean;
  processando: boolean;
  erro: string;

  // Relê a lista de documentos (ex.: depois de excluir um documento,
  // para o código liberado voltar a ser sugerido).
  recarregarDocumentos:
    () => Promise<void>;

  selecionarDocumento:
    (documento: IDocumentoAdmin) => Promise<void>;

  // Devolve o id do documento criado (para abrir direto nele).
  criarDocumentoCompleto:
    (
      dados:
        INovoDocumentoCompleto
    ) => Promise<string>;
  criarDocumento:
    (
      dados:
        INovoDocumentoAdmin
    ) => Promise<void>;
  criarRevisaoComArquivo:
    (
      dados:
        INovaRevisaoDocumentoArquivo
    ) => Promise<void>;
  criarRevisao:
    (dados: INovaRevisaoDocumento) => Promise<void>;

  limparSelecao:
    () => void;

  enviarRevisaoParaRevisao:
    (
      revisao:
        IRevisaoAdmin
    ) => Promise<void>;

  enviarRevisaoParaAprovacao:
    (
      revisao:
        IRevisaoAdmin
    ) => Promise<void>;

  devolverRevisaoParaElaboracao:
    (
      revisao:
        IRevisaoAdmin
    ) => Promise<void>;
}

export const useGestaoDocumentos = (
  dataverse: DataverseService,
  sharePoint: SharePointDocumentoService
): IUseGestaoDocumentos => {


  const [
    statusDocumentos,
    setStatusDocumentos
  ] =
    React.useState<
      IStatusDocumentoChoice[]
    >([]);

  React.useEffect(
    () => {

      const carregarStatus =
        async (): Promise<void> => {

          try {

            const opcoes =
              await dataverse
                .getChoiceOptions(
                  'dgt_documento',
                  'dgt_status'
                );

            setStatusDocumentos(
              opcoes
            );

          } catch {

            setStatusDocumentos(
              []
            );
          }
        };

      carregarStatus()
        .catch(
          () => undefined
        );
    },
    [
      dataverse
    ]
  );
  const [
    documentos,
    setDocumentos
  ] =
    React.useState<
      IDocumentoAdmin[]
    >([]);

  const [
    documentoSelecionado,
    setDocumentoSelecionado
  ] =
    React.useState<
      IDocumentoAdmin | undefined
    >(undefined);

  const [
    revisoes,
    setRevisoes
  ] =
    React.useState<
      IRevisaoAdmin[]
    >([]);

  const [
    carregando,
    setCarregando
  ] =
    React.useState(
      true
    );

  const [
    processando,
    setProcessando
  ] =
    React.useState(
      false
    );

  const [
    erro,
    setErro
  ] =
    React.useState('');

  const service =
    React.useMemo(
      () =>
        new DocumentoAdminService(
          dataverse
        ),
      [
        dataverse
      ]
    );
  const workflowService =
    React.useMemo(
      () =>
        new DocumentoWorkflowService(
          dataverse
        ),
      [
        dataverse
      ]
    );

  const carregarDocumentos =
    React.useCallback(
      async (): Promise<void> => {

        setCarregando(true);
        setErro('');

        try {
          setDocumentos(
            await service
              .listarDocumentos()
          );
        } catch (e) {
          setErro(
            e instanceof Error
              ? e.message
              : 'Erro ao carregar documentos.'
          );
        } finally {
          setCarregando(false);
        }
      },
      [
        service
      ]
    );

  const selecionarDocumento =
    React.useCallback(
      async (
        documento:
          IDocumentoAdmin
      ): Promise<void> => {

        setDocumentoSelecionado(
          documento
        );

        setCarregando(true);
        setErro('');

        try {
          setRevisoes(
            await service
              .listarRevisoes(
                documento.id
              )
          );
        } catch (e) {
          setErro(
            e instanceof Error
              ? e.message
              : 'Erro ao carregar revisões.'
          );
        } finally {
          setCarregando(false);
        }
      },
      [
        service
      ]
    );

  const criarDocumentoCompleto =
    React.useCallback(
      async (
        dados:
          INovoDocumentoCompleto
      ): Promise<string> => {

        setProcessando(
          true
        );

        setErro('');

        try {

          if (
            !dados.arquivo
          ) {
            throw new Error(
              'Selecione o arquivo do documento.'
            );
          }

          // 0) Código livre ANTES do arquivo: com sequencial digitado,
          //    um código repetido sobrescreveria o arquivo de outro
          //    documento na mesma pasta.
          await service
            .garantirCodigoDisponivel(
              dados.codigo
            );

          // 1) Arquivo PRIMEIRO: se o envio falhar, nada é criado no
          //    Dataverse (antes ficava um documento sem revisão).
          //
          //    O código é novo (o próximo livre no Dataverse), então um
          //    arquivo que já exista nesta pasta é sobra de uma tentativa
          //    anterior que não chegou ao fim — pode ser substituído.
          const upload =
            await sharePoint
              .uploadArquivo(
                dados.area,
                dados.codigo,
                dados.revisaoInicial,
                dados.arquivo,
                true
              );

          // 2) Documento e revisão no Dataverse.
          const documentoCriado =
            await service
              .criarDocumento(
                dados
              );

          if (
            !documentoCriado.id
          ) {
            throw new Error(
              'O documento foi criado, mas o Dataverse não retornou o ID.'
            );
          }

          await service
            .criarRevisao({
              documentoId:
                documentoCriado.id,

              revisao:
                dados.revisaoInicial,

              dataRevisao:
                new Date()
                  .toISOString(),

              arquivoUrl:
                upload.arquivoUrl,

              responsavel:
                dados.responsavel,

              motivoAlteracao:
                'Criação inicial do documento',

              descricaoAlteracoes:
                'Primeira revisão cadastrada no Portal DGT.',

              requerRetreinamento:
                false,

              justificativa:
                'Não se aplica à criação inicial do documento.'
            });

          setDocumentos(
            await service
              .listarDocumentos()
          );

          return documentoCriado.id;

        } catch (e) {

          const mensagem =
            e instanceof Error
              ? e.message
              : 'Erro ao criar documento completo.';

          setErro(
            mensagem
          );

          throw e;

        } finally {

          setProcessando(
            false
          );
        }
      },
      [
        service,
        sharePoint
      ]
    );
  const criarDocumento =
    React.useCallback(
      async (
        dados:
          INovoDocumentoAdmin
      ): Promise<void> => {

        setProcessando(
          true
        );

        setErro('');

        try {

          await service
            .criarDocumento(
              dados
            );

          setDocumentos(
            await service
              .listarDocumentos()
          );

        } catch (e) {

          const mensagem =
            e instanceof Error
              ? e.message
              : 'Erro ao criar documento.';

          setErro(
            mensagem
          );

          throw e;

        } finally {

          setProcessando(
            false
          );
        }
      },
      [
        service
      ]
    );
  const criarRevisaoComArquivo =
    React.useCallback(
      async (
        dados:
          INovaRevisaoDocumentoArquivo
      ): Promise<void> => {

        if (
          !documentoSelecionado
        ) {
          throw new Error(
            'Selecione o documento.'
          );
        }

        if (
          !dados.arquivo
        ) {
          throw new Error(
            'Selecione o arquivo da nova revisão.'
          );
        }

        setProcessando(
          true
        );

        setErro('');

        try {

          // Número da revisão: sempre calculado pelas revisões do
          // documento (Rev.00 → Rev.01A), nunca digitado.
          const numeroRevisao =
            calcularProximaRevisao(
              await service.listarRevisoes(documentoSelecionado.id)
            );

          // Revisão nova: um arquivo já existente na pasta dela só pode
          // ser sobra de uma tentativa anterior que falhou.
          const upload =
            await sharePoint
              .uploadArquivo(
                documentoSelecionado.area,
                documentoSelecionado.codigo,
                numeroRevisao,
                dados.arquivo,
                true
              );

          await service
            .criarRevisao({
              ...dados,

              revisao:
                numeroRevisao,

              arquivoUrl:
                upload.arquivoUrl,

              requerRetreinamento:
                false,

              justificativa:
                'Definido na publicação da revisão.'
            });

          setRevisoes(
            await service
              .listarRevisoes(
                documentoSelecionado.id
              )
          );

        } catch (e) {

          const mensagem =
            e instanceof Error
              ? e.message
              : 'Erro ao criar nova revisão.';

          setErro(
            mensagem
          );

          throw e;

        } finally {

          setProcessando(
            false
          );
        }
      },
      [
        documentoSelecionado,
        service,
        sharePoint
      ]
    );
  const criarRevisao =
    React.useCallback(
      async (
        dados:
          INovaRevisaoDocumento
      ): Promise<void> => {

        setProcessando(true);
        setErro('');

        try {
          await service
            .criarRevisao(
              dados
            );

          if (
            documentoSelecionado
          ) {
            setRevisoes(
              await service
                .listarRevisoes(
                  documentoSelecionado.id
                )
            );
          }
        } catch (e) {
          const mensagem =
            e instanceof Error
              ? e.message
              : 'Erro ao criar revisão.';

          setErro(
            mensagem
          );

          throw e;
        } finally {
          setProcessando(false);
        }
      },
      [
        documentoSelecionado,
        service
      ]
    );

  const recarregarRevisoesSelecionadas =
    React.useCallback(
      async (): Promise<void> => {

        if (!documentoSelecionado) {
          return;
        }

        setRevisoes(
          await service
            .listarRevisoes(
              documentoSelecionado.id
            )
        );
      },
      [
        documentoSelecionado,
        service
      ]
    );

  const enviarRevisaoParaRevisao =
    React.useCallback(
      async (
        revisao:
          IRevisaoAdmin
      ): Promise<void> => {

        setProcessando(true);
        setErro('');

        try {
          await workflowService
            .enviarParaRevisao(
              revisao.id,
              revisao.status
            );

          await recarregarRevisoesSelecionadas();
        }
        catch (e) {
          const mensagem =
            e instanceof Error
              ? e.message
              : 'Erro ao enviar revisão para análise.';

          setErro(mensagem);
          throw e;
        }
        finally {
          setProcessando(false);
        }
      },
      [
        workflowService,
        recarregarRevisoesSelecionadas
      ]
    );

  const enviarRevisaoParaAprovacao =
    React.useCallback(
      async (
        revisao:
          IRevisaoAdmin
      ): Promise<void> => {

        setProcessando(true);
        setErro('');

        try {
          await workflowService
            .enviarParaAprovacao(
              revisao.id,
              revisao.status
            );

          await recarregarRevisoesSelecionadas();
        }
        catch (e) {
          const mensagem =
            e instanceof Error
              ? e.message
              : 'Erro ao enviar revisão para aprovação.';

          setErro(mensagem);
          throw e;
        }
        finally {
          setProcessando(false);
        }
      },
      [
        workflowService,
        recarregarRevisoesSelecionadas
      ]
    );

  const devolverRevisaoParaElaboracao =
    React.useCallback(
      async (
        revisao:
          IRevisaoAdmin
      ): Promise<void> => {

        setProcessando(true);
        setErro('');

        try {
          await workflowService
            .devolverParaElaboracao(
              revisao.id,
              revisao.status
            );

          await recarregarRevisoesSelecionadas();
        }
        catch (e) {
          const mensagem =
            e instanceof Error
              ? e.message
              : 'Erro ao devolver revisão para elaboração.';

          setErro(mensagem);
          throw e;
        }
        finally {
          setProcessando(false);
        }
      },
      [
        workflowService,
        recarregarRevisoesSelecionadas
      ]
    );
  const limparSelecao =
    React.useCallback(
      (): void => {
        setDocumentoSelecionado(
          undefined
        );
        setRevisoes([]);
      },
      []
    );

  React.useEffect(
    () => {
      carregarDocumentos()
        .catch(
          (
            error:
              unknown
          ) =>
            console.error(
              error
            )
        );
    },
    [
      carregarDocumentos
    ]
  );

  return {
    statusDocumentos,
    documentos,
    criarRevisaoComArquivo,
    criarDocumentoCompleto,
    criarDocumento,
    documentoSelecionado,
    revisoes,
    carregando,
    processando,
    erro,
    selecionarDocumento,
    recarregarDocumentos: carregarDocumentos,
    criarRevisao,
    enviarRevisaoParaRevisao,
    enviarRevisaoParaAprovacao,
    devolverRevisaoParaElaboracao,
    limparSelecao
  };
};






