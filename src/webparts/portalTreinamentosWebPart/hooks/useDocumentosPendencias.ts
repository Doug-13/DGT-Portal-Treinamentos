import * as React from 'react';

import {
  estagioRevisao
} from '../services/DocumentoRevisaoFluxoService';

import {
  DataverseService,
  IDataverseRecord
} from '../services/DataverseService';

import {
  IContextoAcesso
} from '../services/AutorizacaoService';

import {
  IUsuarioAreaAdmin
} from '../services/AreaAdminService';

import {
  IDocumento
} from '../models/Documento';

import {
  ehAdministrador,
  obterMeusVinculos
} from '../services/DocumentoVisibilidade';

import {
  IFluxoDefinicao,
  IFluxoInstancia,
  IFluxoResponsavel,
  IResponsavelResolvido
} from '../models/Fluxo';

import {
  FEATURE_FLAGS,
  fluxoNoDataverse
} from '../constants/featureFlags';

import {
  resolverResponsaveis,
  usuarioAtende
} from '../services/fluxo/ResolvedorResponsaveis';

import {
  iniciarInstancia
} from '../services/fluxo/FluxoEngine';

import {
  obterAutorDaRevisao
} from '../services/fluxo/AutorRevisaoService';

import {
  obterPersistenciaFluxo
} from '../services/fluxo/persistenciaFluxo';

import {
  processoPrincipalDoDocumento
} from '../services/processos/ProcessoService';

import {
  REVISAO_FLUXO,
  TABELA_TAREFA_FLUXO,
  TAREFA
} from '../services/fluxo/dataverse/esquemaFluxo';

// ============================================================
// MINHAS PENDÊNCIAS DE DOCUMENTOS
//
//   Para elaborar → revisão em Elaboração de um documento pelo qual
//                   eu sou o responsável (ou da própria revisão).
//   Para aprovar  → revisão em Aprovação de um documento de uma área
//                   em que eu sou Gestor (ou sou Administrador).
//
// NUNCA é pendência:
//   • documento publicado sem revisão em andamento — o responsável
//     pode iniciar uma nova revisão, mas isso é uma possibilidade,
//     não uma tarefa;
//   • revisão cujo fluxo já foi CONCLUÍDO ou CANCELADO (antes ela era
//     confundida com "fluxo não iniciado" e voltava para a 1ª etapa);
//   • etapa "pendente" que sobrou numa revisão já vigente/encerrada.
// ============================================================

export type TipoPendenciaDocumento =
  | 'elaborar'
  | 'aprovar'
  // Etapa do fluxo do processo aguardando o usuário (dgt_tarefafluxo).
  | 'fluxo';

export interface IPendenciaDocumento {
  id: string;
  tipo: TipoPendenciaDocumento;
  documento: IDocumento;
  revisao: string;
  status: string;
  desde: string;
  diasParado: number;

  // tipo = 'fluxo'
  etapa?: string;
  prazo?: string;
}

export interface IUseDocumentosPendencias {
  pendencias: IPendenciaDocumento[];
  carregando: boolean;
  erro: string;
  recarregar: () => Promise<void>;
}

const guid = (
  valor?: unknown
): string =>
  String(valor || '')
    .replace(/[{}]/g, '')
    .trim()
    .toLowerCase();

const texto = (
  registro: IDataverseRecord,
  campo: string
): string => {
  const valor = registro[campo];

  return valor === undefined || valor === null
    ? ''
    : String(valor);
};

const normalizar = (
  valor: string
): string =>
  (valor || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const diasDesde = (
  data: string
): number => {

  const inicio =
    new Date(data).getTime();

  if (!inicio) {
    return 0;
  }

  return Math.max(
    0,
    Math.floor(
      (Date.now() - inicio) / 86400000
    )
  );
};

interface IEtapaAtualFluxo {
  tarefaId: string;
  etapa: string;
  responsaveis: IFluxoResponsavel[];
  valores: Record<string, string>;
  criadaEm?: string;
  prazo?: string;
}

// Lê a etapa pendente do estado do fluxo de cada revisão em andamento.
const carregarEtapasAtuais = async (
  dataverse: DataverseService
): Promise<Record<string, IEtapaAtualFluxo>> => {

  const lidos =
    await dataverse.listarRegistros(
      'dgt_documentorevisao',
      `$select=dgt_documentorevisaoid,${REVISAO_FLUXO.estadoJson}` +
      `&$filter=dgt_situacaofluxo ne null and dgt_situacaofluxo ne 'concluido' and dgt_situacaofluxo ne 'cancelado'`
    );

  const mapa: Record<string, IEtapaAtualFluxo> = {};

  lidos.forEach(registro => {
    let instancia: IFluxoInstancia | undefined;
    try {
      instancia = JSON.parse(texto(registro, REVISAO_FLUXO.estadoJson) || 'null') as IFluxoInstancia | undefined;
    } catch {
      instancia = undefined;
    }
    if (!instancia || !Array.isArray(instancia.tarefas)) {
      return;
    }
    const pendente =
      instancia.tarefas.find(item => item.status === 'pendente');
    if (!pendente) {
      return;
    }
    mapa[guid(texto(registro, 'dgt_documentorevisaoid'))] = {
      tarefaId: pendente.id,
      etapa: pendente.elementoNome,
      responsaveis: pendente.responsaveis || [],
      valores: instancia.valores || {},
      criadaEm: pendente.criadaEm,
      prazo: pendente.prazo
    };
  });

  return mapa;
};

export const useDocumentosPendencias = (
  dataverse: DataverseService | undefined,
  documentos: IDocumento[],
  contexto: IContextoAcesso | undefined,
  usuariosAreas: IUsuarioAreaAdmin[]
): IUseDocumentosPendencias => {

  const [registros, setRegistros] =
    React.useState<IDataverseRecord[]>([]);

  // Pendências do fluxo do processo (modo Dataverse).
  const [tarefas, setTarefas] =
    React.useState<IDataverseRecord[]>([]);

  // Revisões que já têm o fluxo iniciado (dgt_situacaofluxo preenchido).
  const [revisoesComFluxo, setRevisoesComFluxo] =
    React.useState<string[]>([]);

  // Revisões cujo fluxo já terminou (concluído ou cancelado): nunca
  // geram pendência, nem pela regra antiga.
  const [revisoesEncerradas, setRevisoesEncerradas] =
    React.useState<string[]>([]);

  // Autor (quem criou) de cada revisão governada pelo fluxo.
  // A leitura do fluxo (tarefas ou situação das revisões) falhou.
  // Sem saber quem governa cada revisão, a regra antiga de
  // aprovação NÃO é aplicada (falha fechada).
  const [fluxoIndisponivel, setFluxoIndisponivel] =
    React.useState(false);

  const [autores, setAutores] =
    React.useState<Record<string, string>>({});

  // Revisões governadas por um processo cujo fluxo ainda não começou
  // (ninguém abriu a aba "Fluxo de revisão"): a pendência é a 1ª etapa.
  const [etapasIniciais, setEtapasIniciais] =
    React.useState<Record<string, { etapa: string; responsaveis: IResponsavelResolvido[] }>>({});

  // Etapa pendente lida do ESTADO do fluxo da revisão
  // (dgt_estadofluxojson) — a mesma fonte da tela do documento. Os
  // responsáveis são resolvidos na hora, com os vínculos atuais, em vez
  // de confiar só na cópia gravada em dgt_tarefafluxo (que pode estar
  // vazia ou desatualizada).
  const [etapasAtuais, setEtapasAtuais] =
    React.useState<Record<string, IEtapaAtualFluxo>>({});

  const [carregando, setCarregando] =
    React.useState(false);

  const [erro, setErro] =
    React.useState('');

  const recarregar =
    React.useCallback(
      async (): Promise<void> => {

        if (!dataverse || !contexto) {
          setRegistros([]);
          return;
        }

        setCarregando(true);
        setErro('');

        // Descobre quais revisões seguem o fluxo de um processo.
        const carregarGovernadas = async (
          lidos: IDataverseRecord[]
        ): Promise<{
          comFluxo: string[];
          encerradas: string[];
          iniciais: Record<string, { etapa: string; responsaveis: IResponsavelResolvido[] }>;
        }> => {

          const situacoes =
            await dataverse.listarRegistros(
              'dgt_documentorevisao',
              '$select=dgt_documentorevisaoid,dgt_situacaofluxo&$filter=dgt_situacaofluxo ne null'
            );

          const situacaoDe = (
            registro: IDataverseRecord
          ): string =>
            texto(registro, 'dgt_situacaofluxo').trim().toLowerCase();

          // Só fluxos EM ANDAMENTO governam a revisão.
          const comFluxo =
            situacoes
              .filter(registro => {
                const situacao = situacaoDe(registro);
                return !!situacao && situacao !== 'concluido' && situacao !== 'cancelado';
              })
              .map(registro => guid(texto(registro, 'dgt_documentorevisaoid')));

          // Fluxo CONCLUÍDO ou CANCELADO: a revisão já percorreu o fluxo.
          // Não pode ser tratada como "fluxo ainda não iniciado".
          const encerradas =
            situacoes
              .filter(registro => {
                const situacao = situacaoDe(registro);
                return situacao === 'concluido' || situacao === 'cancelado';
              })
              .map(registro => guid(texto(registro, 'dgt_documentorevisaoid')));

          const semFluxo =
            lidos.filter(registro => {
              const id = guid(texto(registro, 'dgt_documentorevisaoid'));
              return comFluxo.indexOf(id) < 0 && encerradas.indexOf(id) < 0;
            });

          if (semFluxo.length === 0) {
            return { comFluxo, encerradas, iniciais: {} };
          }

          const persistencia =
            obterPersistenciaFluxo(dataverse);

          const dadosProcessos =
            await persistencia.processos.carregar(false, []);

          const publicadas: Record<string, Promise<IFluxoDefinicao | undefined>> = {};

          const iniciais: Record<string, { etapa: string; responsaveis: IResponsavelResolvido[] }> = {};

          for (const registro of semFluxo) {

            // Revisão que já saiu da Elaboração pelo fluxo padrão segue
            // nele até o fim: a pendência continua sendo a do fluxo
            // padrão (ex.: aprovação do Gestor), não a 1ª etapa do
            // fluxo do processo publicado depois.
            if (
              estagioRevisao(
                texto(registro, 'dgt_status@OData.Community.Display.V1.FormattedValue')
              ) !== 'elaboracao'
            ) {
              continue;
            }

            const documentoId =
              guid(texto(registro, '_dgt_documento_value'));

            const processoId =
              processoPrincipalDoDocumento(documentoId, dadosProcessos.vinculos);

            if (!processoId) {
              continue;
            }

            if (!publicadas[processoId]) {
              publicadas[processoId] = persistencia.catalogo.versaoPublicada(processoId);
            }

            const definicao =
              await publicadas[processoId];

            if (!definicao) {
              continue;
            }

            // Simula o início (sem gravar) só para saber a 1ª etapa.
            const simulacao =
              iniciarInstancia(definicao, {
                revisaoId: guid(texto(registro, 'dgt_documentorevisaoid')),
                documentoId,
                revisao: texto(registro, 'dgt_revisao'),
                ator: { id: '', nome: '', papeisTeste: [] },
                simulado: true
              });

            const tarefa =
              simulacao.instancia
                ? simulacao.instancia.tarefas.find(item => item.status === 'pendente')
                : undefined;

            if (!tarefa) {
              continue;
            }

            const documento =
              documentos.find(item => guid(item.id) === documentoId);

            iniciais[guid(texto(registro, 'dgt_documentorevisaoid'))] = {
              etapa: tarefa.elementoNome,
              responsaveis: resolverResponsaveis(
                tarefa.responsaveis,
                {
                  revisaoResponsavelId:
                    (await obterAutorDaRevisao(dataverse, texto(registro, 'dgt_documentorevisaoid'))) ||
                    texto(registro, '_dgt_responsavel_value'),
                  documentoAreaId: documento ? documento.areaId : undefined
                }
              )
            };
          }

          return { comFluxo, encerradas, iniciais };
        };

        try {
          const registrosLidos =
            await dataverse.getDocumentoRevisoesEmAndamento();

          // Tudo é lido primeiro e gravado no estado DE UMA VEZ no fim.
          // Antes, as revisões apareciam como pendência pela regra antiga
          // e, segundos depois, sumiam quando chegavam os dados do fluxo.
          let tarefasFinal: IDataverseRecord[] = [];
          let autoresFinal: Record<string, string> = {};
          let comFluxoFinal: string[] = [];
          let encerradasFinal: string[] = [];
          let iniciaisFinal: Record<string, { etapa: string; responsaveis: IResponsavelResolvido[] }> = {};
          let tarefasDisponiveis = true;
          let leituraFluxoFalhou = false;
          let atuaisFinal: Record<string, IEtapaAtualFluxo> = {};

          if (FEATURE_FLAGS.FLUXO_CONFIGURAVEL_TESTE && fluxoNoDataverse()) {
            try {
              const tarefasLidas =
                await dataverse.listarRegistros(
                  TABELA_TAREFA_FLUXO,
                  `$select=${TAREFA.id},${TAREFA.revisaoValor},${TAREFA.etapaNome},${TAREFA.responsaveisJson},${TAREFA.prazo},${TAREFA.criadoEm}` +
                  `&$filter=${TAREFA.situacao} eq 'pendente'`
                );

              tarefasFinal = tarefasLidas;

              // Autor = quem criou a revisão (resolvido sempre na hora,
              // inclusive para pendências gravadas antes desta regra).
              const idsRevisoes =
                tarefasLidas
                  .map(tarefa => guid(texto(tarefa, TAREFA.revisaoValor)))
                  .concat(registrosLidos.map(registro => guid(texto(registro, 'dgt_documentorevisaoid'))))
                  .filter((id, indice, lista) => !!id && lista.indexOf(id) === indice);

              const mapa: Record<string, string> = {};

              await Promise.all(
                idsRevisoes.map(
                  async id => {
                    const autor = await obterAutorDaRevisao(dataverse, id);
                    if (autor) {
                      mapa[id] = autor;
                    }
                  }
                )
              );

              autoresFinal = mapa;
            } catch (erroTarefas) {
              // Tabela ainda não criada: segue só com as pendências antigas.
              console.error(erroTarefas);
              tarefasFinal = [];
              tarefasDisponiveis = false;
              leituraFluxoFalhou = true;
            }

            try {
              atuaisFinal = await carregarEtapasAtuais(dataverse);
            } catch (erroEstado) {
              // Sem o estado, vale a cópia gravada em dgt_tarefafluxo.
              console.error(erroEstado);
              atuaisFinal = {};
            }

            try {
              const governadas = await carregarGovernadas(registrosLidos);
              comFluxoFinal = governadas.comFluxo;
              encerradasFinal = governadas.encerradas;
              iniciaisFinal = governadas.iniciais;
            } catch (erroFluxo) {
              console.error(erroFluxo);
              comFluxoFinal = [];
              leituraFluxoFalhou = true;
              encerradasFinal = [];
              iniciaisFinal = {};
            }

            // Revisão com fluxo encerrado mas status diferente de
            // "Vigente"/"Cancelada" indica que a publicação não chegou a
            // atualizar o status. Fica registrado para conferência.
            const encerradasForaDeVigencia =
              registrosLidos
                .filter(registro => encerradasFinal.indexOf(guid(texto(registro, 'dgt_documentorevisaoid'))) >= 0)
                .map(registro =>
                  `${texto(registro, '_dgt_documento_value@OData.Community.Display.V1.FormattedValue')} ${texto(registro, 'dgt_revisao')} ` +
                  `(status: ${texto(registro, 'dgt_status@OData.Community.Display.V1.FormattedValue') || 'vazio'})`
                );

            if (encerradasForaDeVigencia.length > 0) {
              console.warn(
                '[Pendências] Revisões com fluxo encerrado (não geram pendência), mas com status diferente de Vigente/Cancelada:',
                encerradasForaDeVigencia
              );
            }

            // Fluxo "em andamento" sem nenhuma etapa pendente gravada é
            // um estado inconsistente: em vez de a revisão sumir das
            // pendências de todos, ela volta para a regra antiga.
            if (tarefasDisponiveis) {

              const comTarefa =
                tarefasFinal.map(tarefa => guid(texto(tarefa, TAREFA.revisaoValor)));

              const orfas =
                comFluxoFinal.filter(id => comTarefa.indexOf(id) < 0);

              if (orfas.length > 0) {
                // Continuam governadas pelo fluxo: a regra antiga daria a
                // aprovação ao gestor da área do documento, passando por
                // cima das etapas configuradas. Fica o alerta para corrigir.
                console.warn(
                  '[Pendências] Revisões com fluxo em andamento mas sem etapa pendente (sem pendência até corrigir o fluxo):',
                  orfas
                );
              }
            }
          }

          // Diagnóstico (F12 → Console): revisões cuja pendência vem do
          // fluxo do processo, com a etapa e os responsáveis gravados.
          const diagnostico =
            registrosLidos
              .map(registro => {
                const id = guid(texto(registro, 'dgt_documentorevisaoid'));
                const etapas = tarefasFinal
                  .filter(tarefa => guid(texto(tarefa, TAREFA.revisaoValor)) === id)
                  .map(tarefa => `${texto(tarefa, TAREFA.etapaNome)} → ${texto(tarefa, TAREFA.responsaveisJson)}`);
                const inicial = iniciaisFinal[id];
                return etapas.length > 0 || inicial
                  ? {
                    revisao: `${texto(registro, '_dgt_documento_value@OData.Community.Display.V1.FormattedValue')} ${texto(registro, 'dgt_revisao')}`,
                    status: texto(registro, 'dgt_status@OData.Community.Display.V1.FormattedValue'),
                    etapas: etapas.length > 0 ? etapas : [`${inicial.etapa} (fluxo ainda não iniciado)`]
                  }
                  : undefined;
              })
              .filter(item => !!item);

          if (diagnostico.length > 0) {
            console.info('[Pendências] Revisões que seguem o fluxo do processo:', diagnostico);
          }

          setRegistros(registrosLidos);
          setTarefas(tarefasFinal);
          setAutores(autoresFinal);
          setRevisoesComFluxo(comFluxoFinal);
          setRevisoesEncerradas(encerradasFinal);
          setFluxoIndisponivel(leituraFluxoFalhou);
          setEtapasIniciais(iniciaisFinal);
          setEtapasAtuais(atuaisFinal);

        } catch (e) {
          console.error(e);
          setErro(
            'Não foi possível carregar suas pendências de documentos.'
          );
        } finally {
          setCarregando(false);
        }
      },
      [
        dataverse,
        contexto,
        documentos
      ]
    );

  // Recarrega também quando a lista de documentos muda (ex.: depois
  // de voltar do detalhe onde uma revisão foi enviada/aprovada).
  React.useEffect(
    () => {
      recarregar()
        .catch(
          (error: unknown) =>
            console.error(error)
        );
    },
    [
      recarregar,
      documentos
    ]
  );

  const pendencias =
    React.useMemo(
      (): IPendenciaDocumento[] => {

        if (!contexto) {
          return [];
        }

        const meuId =
          guid(contexto.usuarioId);

        const admin =
          ehAdministrador(contexto);

        const areasOndeSouGestor =
          obterMeusVinculos(
            contexto,
            usuariosAreas
          )
            .filter(
              vinculo =>
                vinculo.perfil === 'Gestor' ||
                vinculo.perfil === 'Administrador da área'
            )
            .map(
              vinculo => guid(vinculo.areaId)
            );

        const lista: IPendenciaDocumento[] = [];

        // Revisões governadas pelo fluxo do processo: a pendência vem
        // da etapa (dgt_tarefafluxo ou 1ª etapa ainda não iniciada),
        // nunca do status antigo nem do "Responsável" do documento.
        const governadas: string[] =
          revisoesComFluxo
            .concat(revisoesEncerradas)
            .concat(Object.keys(etapasIniciais))
            .concat(tarefas.map(tarefa => guid(texto(tarefa, TAREFA.revisaoValor))));

        Object.keys(etapasIniciais).forEach(
          revisaoId => {

            const inicial =
              etapasIniciais[revisaoId];

            if (!inicial.responsaveis.some(item => usuarioAtende(item, meuId, usuariosAreas))) {
              return;
            }

            const registro =
              registros.find(item => guid(texto(item, 'dgt_documentorevisaoid')) === revisaoId);

            const documento =
              registro
                ? documentos.find(item => guid(item.id) === guid(texto(registro, '_dgt_documento_value')))
                : undefined;

            if (!registro || !documento) {
              return;
            }

            const desde =
              texto(registro, 'createdon') || texto(registro, 'modifiedon');

            lista.push({
              id: revisaoId,
              tipo: 'fluxo',
              documento,
              revisao: texto(registro, 'dgt_revisao'),
              status: texto(registro, 'dgt_status@OData.Community.Display.V1.FormattedValue') || '',
              desde,
              diasParado: diasDesde(desde),
              etapa: inicial.etapa
            });
          }
        );

        // Etapa pendente lida do estado do fluxo: mesma regra da tela do
        // documento (responsáveis resolvidos agora, com os vínculos e
        // metadados atuais). Quem aparece como responsável lá recebe a
        // pendência aqui.
        Object.keys(etapasAtuais).forEach(
          revisaoId => {

            if (revisoesEncerradas.indexOf(revisaoId) >= 0) {
              return;
            }

            const atual =
              etapasAtuais[revisaoId];

            const registro =
              registros.find(item => guid(texto(item, 'dgt_documentorevisaoid')) === revisaoId);

            const documento =
              registro
                ? documentos.find(item => guid(item.id) === guid(texto(registro, '_dgt_documento_value')))
                : undefined;

            if (!registro || !documento) {
              console.warn('[Pendências] Etapa pendente sem revisão/documento carregado:', revisaoId, atual.etapa);
              return;
            }

            const resolvidos =
              resolverResponsaveis(
                atual.responsaveis,
                {
                  revisaoResponsavelId:
                    autores[revisaoId] || texto(registro, '_dgt_responsavel_value'),
                  documentoAreaId: documento.areaId,
                  valores: atual.valores
                }
              );

            if (!resolvidos.some(item => usuarioAtende(item, meuId, usuariosAreas))) {
              return;
            }

            const desde =
              atual.criadaEm || texto(registro, 'modifiedon');

            lista.push({
              id: guid(atual.tarefaId) || revisaoId,
              tipo: 'fluxo',
              documento,
              revisao: texto(registro, 'dgt_revisao'),
              status: texto(registro, 'dgt_status@OData.Community.Display.V1.FormattedValue') || '',
              desde,
              diasParado: diasDesde(desde),
              etapa: atual.etapa,
              prazo: atual.prazo
            });
          }
        );

        tarefas.forEach(
          tarefa => {

            const revisaoId =
              guid(texto(tarefa, TAREFA.revisaoValor));

            // Etapa "pendente" que sobrou num fluxo já encerrado.
            if (revisoesEncerradas.indexOf(revisaoId) >= 0) {
              return;
            }

            // Já tratada acima pelo estado do fluxo.
            if (etapasAtuais[revisaoId]) {
              return;
            }

            const registro =
              registros.find(item => guid(texto(item, 'dgt_documentorevisaoid')) === revisaoId);

            const documento =
              registro
                ? documentos.find(item => guid(item.id) === guid(texto(registro, '_dgt_documento_value')))
                : undefined;

            if (!registro || !documento) {
              return;
            }

            let responsaveis: IResponsavelResolvido[] = [];

            try {
              responsaveis = JSON.parse(texto(tarefa, TAREFA.responsaveisJson) || '[]') as IResponsavelResolvido[];
            } catch {
              responsaveis = [];
            }

            // Responsável "Autor da revisão" sem pessoa gravada: usa
            // quem criou a revisão.
            responsaveis =
              responsaveis.map(
                item =>
                  autores[revisaoId] &&
                  (item.papelTeste === 'autor' || (item.papelTeste || '').indexOf('autorRevisao') === 0)
                    ? { ...item, usuarioId: autores[revisaoId] }
                    : item
              );

            // Só quem é responsável da etapa recebe a pendência.
            const minha =
              responsaveis.some(item => usuarioAtende(item, meuId, usuariosAreas));

            if (!minha) {
              return;
            }

            const desde =
              texto(tarefa, TAREFA.criadoEm);

            lista.push({
              id: guid(texto(tarefa, TAREFA.id)),
              tipo: 'fluxo',
              documento,
              revisao: texto(registro, 'dgt_revisao'),
              status: texto(registro, 'dgt_status@OData.Community.Display.V1.FormattedValue') || '',
              desde,
              diasParado: diasDesde(desde),
              etapa: texto(tarefa, TAREFA.etapaNome),
              prazo: texto(tarefa, TAREFA.prazo) || undefined
            });
          }
        );

        registros.forEach(
          registro => {

            if (governadas.indexOf(guid(texto(registro, 'dgt_documentorevisaoid'))) >= 0) {
              return;
            }


            const documento =
              documentos.find(
                item =>
                  guid(item.id) ===
                  guid(texto(registro, '_dgt_documento_value'))
              );

            if (!documento) {
              return;
            }

            const status =
              texto(
                registro,
                'dgt_status@OData.Community.Display.V1.FormattedValue'
              ) || 'Elaboração';

            const estagio =
              normalizar(status);

            const desde =
              texto(registro, 'modifiedon') ||
              texto(registro, 'createdon');

            const base = {
              id: guid(texto(registro, 'dgt_documentorevisaoid')),
              documento,
              revisao: texto(registro, 'dgt_revisao'),
              status,
              desde,
              diasParado: diasDesde(desde)
            };

            if (estagio === 'aprovacao') {

              // Sem a leitura do fluxo não dá para saber se a revisão é
              // governada por ele: só o administrador vê.
              if (fluxoIndisponivel && !admin) {
                return;
              }

              if (
                admin ||
                areasOndeSouGestor.indexOf(guid(documento.areaId)) >= 0
              ) {
                lista.push({
                  ...base,
                  tipo: 'aprovar'
                });
              }

              return;
            }

            const souResponsavel =
              !!meuId &&
              (
                guid(documento.responsavelId) === meuId ||
                guid(texto(registro, '_dgt_responsavel_value')) === meuId
              );

            if (souResponsavel) {
              lista.push({
                ...base,
                tipo: 'elaborar'
              });
            }
          }
        );

        // Mais antigas primeiro — são as mais urgentes.
        return lista.sort(
          (a, b) => b.diasParado - a.diasParado
        );
      },
      [
        registros,
        tarefas,
        autores,
        revisoesComFluxo,
        revisoesEncerradas,
        fluxoIndisponivel,
        etapasIniciais,
        etapasAtuais,
        documentos,
        contexto,
        usuariosAreas
      ]
    );

  return {
    pendencias,
    carregando,
    erro,
    recarregar
  };
};
