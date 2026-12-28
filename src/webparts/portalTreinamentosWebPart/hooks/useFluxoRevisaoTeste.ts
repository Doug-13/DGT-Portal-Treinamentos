import {
  sincronizarVinculosTreinamentoDetalhado
} from '../services/referencias/ReferenciasDocumentoService';

import {
  AssinaturaService
} from '../services/assinatura/AssinaturaService';

import {
  IPedidoAssinatura,
  IResultadoConferencia,
  conferirAssinatura
} from '../services/assinatura/controleAssinatura';

import {
  IConfigAssinatura
} from '../services/fluxo/assinaturaFluxo';

import {
  executarScriptIsolado
} from '../components/fluxo/executarScriptIsolado';

import {
  deveAbrirNovaRevisao,
  separarInstanciaNovaRevisao
} from '../services/fluxo/novaRevisaoPeloEvento';

import {
  SubprocessoService
} from '../services/fluxo/subprocesso/SubprocessoService';

import * as React from 'react';

import {
  IDocumento,
  IDocumentoRevisao
} from '../models/Documento';

import {
  AcaoSistemaFluxo,
  IFluxoAtor,
  IFluxoDefinicao,
  IFluxoInstancia,
  IFluxoResponsavel,
  IResponsavelResolvido,
  ISubprocessoFilho
} from '../models/Fluxo';

import {
  IDocumentoProcessoVinculo,
  IProcesso
} from '../models/Processo';

import {
  IContextoAcesso
} from '../services/AutorizacaoService';

import {
  AreaAdminService,
  IUsuarioAreaAdmin
} from '../services/AreaAdminService';

import {
  DataverseService
} from '../services/DataverseService';

import {
  calcularPrazoRevisao,
  calcularProximaRevisao,
  estagioRevisao,
  obterRevisaoEmAndamento,
  obterRevisaoVigente,
  revisaoCancelada,
  STATUS_REVISAO_CANCELADA
} from '../services/DocumentoRevisaoFluxoService';

import {
  CHAVE_ARQUIVO_ANTERIOR,
  IResultadoRetorno,
  publicacaoPendente,
  subprocessoAguardando,
  assinaturaPendente,
  retornarUmPasso as simularRetornoUmPasso
} from '../services/fluxo/FluxoEngine';

import {
  compararRevisoes,
  revisaoInteira,
  rotuloRevisaoValido
} from '../utils/numeracaoRevisao';

import {
  RevisaoDocumentoAdminService
} from '../services/RevisaoDocumentoAdminService';

import {
  ehAdministrador
} from '../services/DocumentoVisibilidade';

import {
  ChaveModuloPortal
} from '../utils/modulosPortal';

import {
  CONTROLE_DOCUMENTAL
} from '../constants/controleDocumental';

import {
  DocumentoHistoricoService
} from '../services/DocumentoHistoricoService';

import {
  TreinamentoDocumentoControleService
} from '../services/TreinamentoDocumentoControleService';

import {
  controleDocumentalHabilitado
} from '../constants/controleDocumental';

import {
  obterPersistenciaFluxo
} from '../services/fluxo/persistenciaFluxo';

import {
  IContextoExecucaoFluxo
} from '../services/fluxo/FluxoService';

import {
  carregarUsuariosPortal,
  obterAutorDaRevisao
} from '../services/fluxo/AutorRevisaoService';

import {
  descreverResolvidoPartes,
  IParteResponsavel,
  papeisDoUsuario,
  resolverResponsaveis,
  textoDasPartes
} from '../services/fluxo/ResolvedorResponsaveis';

import {
  processoPrincipalDoDocumento,
  vinculosDoDocumento
} from '../services/processos/ProcessoService';

// ============================================================
// HOOK — FLUXO DE REVISÃO DO DOCUMENTO
//
// Documento → Processo (principal) → Fluxo publicado do processo
//           → Estado do fluxo nesta revisão
//
// Dois modos (constants/featureFlags.ts, FLUXO_PERSISTENCIA):
//   Dataverse → usuário REAL, responsáveis reais, publicação real,
//               status do documento atualizado, nada simulado.
//   Local     → modo de teste: navegador + usuários simulados.
// ============================================================


// Mesmo registro de revisão (ignora chaves e maiúsculas do GUID).
const mesmaRevisao = (a: string | undefined, b: string | undefined): boolean =>
  !!a && !!b &&
  a.replace(/[{}]/g, '').trim().toLowerCase() === b.replace(/[{}]/g, '').trim().toLowerCase();

export interface IAtorSimulado {
  chave: string;
  rotulo: string;
  descricao: string;
  ator: IFluxoAtor;
}

export interface IRevisaoAlvoFluxo {
  id: string;
  revisao: string;

  // true = não existe revisão em andamento; a simulação usa uma
  // revisão "virtual" (próximo número). Só no modo de teste.
  virtual: boolean;

  // true = sem revisão em andamento: mostra o fluxo da última revisão
  // (ex.: a vigente) só para consulta. Nunca inicia um fluxo novo.
  somenteConsulta?: boolean;

  // Status atual da revisão (dgt_status). Usado para não adotar o
  // fluxo do processo numa revisão que já andou no fluxo padrão.
  status?: string;
}

// Em que ponto a tela está:
//   semRevisao        → (Dataverse) não há revisão em andamento
//   semProcesso       → documento não vinculado a nenhum processo
//   escolherPrincipal → vinculado a vários; falta escolher qual governa
//   semFluxo          → o processo não tem fluxo publicado
//   foraDoFluxo       → a revisão já avançou no fluxo padrão (antigo)
//                       antes de o processo ter fluxo publicado: ela
//                       termina no fluxo padrão; a próxima segue o
//                       fluxo do processo
//   pronto            → fluxo em andamento ou concluído
export type SituacaoFluxoRevisao =
  | 'carregando'
  | 'semRevisao'
  | 'semProcesso'
  | 'escolherPrincipal'
  | 'semFluxo'
  | 'foraDoFluxo'
  | 'pronto'
  | 'erro';

export interface IUseFluxoRevisaoTeste {
  // true = modo de teste (navegador + simulação).
  local: boolean;

  // true = o usuário é Administrador do portal e NÃO é responsável
  // pela etapa atual: pode executá-la mesmo assim (registrado no
  // histórico como "Nome (Administrador)").
  atuandoComoAdministrador: boolean;

  // A revisão está parada numa etapa de publicação (status "Vigente")
  // sem ter sido publicada — ex.: depois de troca de processo ou de
  // versão do fluxo. concluirPublicacao() publica como o fluxo faria.
  publicacaoPendente: boolean;
  concluirPublicacao: () => Promise<boolean>;

  // Subprocesso em modo "aguardar": o fluxo está parado esperando os
  // documentos criados concluírem. verificarSubprocesso() confere os
  // filhos e segue se todos concluíram; liberarSubprocesso(motivo)
  // segue sem esperar (Administrador).
  subprocessoAguardando?: {
    elementoNome: string;
    filhos: ISubprocessoFilho[];
  };
  verificarSubprocesso: () => Promise<boolean>;
  podeLiberarSubprocesso: boolean;
  liberarSubprocesso: (motivo: string) => Promise<boolean>;

  // Fluxo parado em "Assinatura digital" (pedido no Power Automate).
  assinatura?: {
    nomeEtapa: string;
    pedido?: IPedidoAssinatura;
    config?: IConfigAssinatura;
    erros: string[];
    processando: boolean;
  };
  conferirAssinatura: () => Promise<void>;
  reenviarAssinatura: () => Promise<void>;
  liberarAssinatura: (motivo: string) => Promise<void>;

  situacao: SituacaoFluxoRevisao;
  processando: boolean;
  erro: string;
  errosAcao: string[];
  avisos: string[];
  avisoProcessos: string;
  revisaoAlvo?: IRevisaoAlvoFluxo;
  processos: IProcesso[];

  // Versão publicada do fluxo de cada processo (id → versão). Processo
  // fora do mapa = sem fluxo publicado = não pode ser escolhido.
  fluxosPublicados: Record<string, number>;

  vinculos: IDocumentoProcessoVinculo[];
  processoAtual?: IProcesso;

  // Fluxo publicado do processo do documento, só para VISUALIZAR quando
  // não há fluxo da revisão para mostrar (documento vigente sem revisão
  // em andamento, ou revisão que segue o fluxo padrão).
  definicaoProcesso?: IFluxoDefinicao;
  definicao?: IFluxoDefinicao;
  instancia?: IFluxoInstancia;
  atores: IAtorSimulado[];
  atorSelecionado?: IAtorSimulado;

  // Quem pode executar a etapa atual (nomes reais no Dataverse).
  responsaveisEtapaAtual: string[];
  // Os mesmos, em partes (lista completa de nomes para "e mais N").
  responsaveisEtapaAtualDetalhe: IParteResponsavel[][];

  selecionarAtor: (chave: string) => void;
  vincularProcesso: (processoId: string) => Promise<void>;
  escolherPrincipal: (processoId: string) => Promise<void>;

  // ---- Retorno de UM passo (somente administrador) ----
  // true = o usuário pode voltar a revisão uma etapa.
  podeRetornar: boolean;
  // Prévia (simulação, nada gravado) do que o retorno faria.
  previaRetorno?: IResultadoRetorno;
  retornarUmPasso: (justificativa: string) => Promise<boolean>;
  executar: (
    acaoChave: string,
    comentario: string,
    valores: Record<string, string>
  ) => Promise<boolean>;
  reiniciar: () => Promise<void>;
  recarregar: () => Promise<void>;
  limparErros: () => void;
}

// Vínculos usuário × área: lidos uma vez por sessão.
const cacheVinculos: Array<{ dataverse: DataverseService; vinculos: Promise<IUsuarioAreaAdmin[]> }> = [];

const carregarVinculosUsuarios = (
  dataverse?: DataverseService
): Promise<IUsuarioAreaAdmin[]> => {

  if (!dataverse) {
    return Promise.resolve([]);
  }

  const existente =
    cacheVinculos.find(item => item.dataverse === dataverse);

  if (existente) {
    return existente.vinculos;
  }

  const vinculos =
    new AreaAdminService(dataverse)
      .listarUsuariosArea()
      .catch(
        (error: unknown) => {
          console.error(error);
          return [] as IUsuarioAreaAdmin[];
        }
      );

  cacheVinculos.push({ dataverse, vinculos });

  return vinculos;
};

const dataIso = (
  dias: number
): string => {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  return data.toISOString().slice(0, 10);
};

// Papéis simulados (modo de teste): um usuário fictício por responsável.
const papeisDaDefinicao = (
  definicao: IFluxoDefinicao | undefined
): Array<{ papelTeste: string; tipo: string; descricao: string }> => {

  const lista: Array<{ papelTeste: string; tipo: string; descricao: string }> = [];

  if (!definicao) {
    return lista;
  }

  definicao.elementos.forEach(
    elemento => {
      elemento.responsaveis.forEach(
        responsavel => {
          if (
            responsavel.papelTeste &&
            !lista.some(item => item.papelTeste === responsavel.papelTeste)
          ) {
            lista.push({
              papelTeste: responsavel.papelTeste,
              tipo: responsavel.tipo,
              descricao: responsavel.descricao
            });
          }
        }
      );
    }
  );

  return lista;
};

export const useFluxoRevisaoTeste = (
  documento: IDocumento | undefined,
  revisoes: IDocumentoRevisao[],
  contexto: IContextoAcesso | undefined,
  dataverseService?: DataverseService,
  onRevisaoAlterada?: () => Promise<void>
): IUseFluxoRevisaoTeste => {

  // Documento de controle de treinamento (TRN) → administrador do módulo
  // Treinamentos; demais → administrador do módulo Documentos.
  const moduloDoFluxo: ChaveModuloPortal =
    documento && String(documento.tipo || '').toUpperCase() === CONTROLE_DOCUMENTAL.TIPO_DOCUMENTO
      ? 'treinamentos'
      : 'documentos';

  const persistencia =
    React.useMemo(
      () => obterPersistenciaFluxo(dataverseService),
      [dataverseService]
    );

  const local =
    persistencia.local;

  const servico =
    persistencia.servico;

  const [situacao, setSituacao] =
    React.useState<SituacaoFluxoRevisao>('carregando');

  const [instancia, setInstancia] =
    React.useState<IFluxoInstancia | undefined>(undefined);

  const [definicao, setDefinicao] =
    React.useState<IFluxoDefinicao | undefined>(undefined);

  const [definicaoProcesso, setDefinicaoProcesso] =
    React.useState<IFluxoDefinicao | undefined>(undefined);

  const [processos, setProcessos] =
    React.useState<IProcesso[]>([]);

  const [vinculos, setVinculos] =
    React.useState<IDocumentoProcessoVinculo[]>([]);

  const [fluxosPublicados, setFluxosPublicados] =
    React.useState<Record<string, number>>({});

  // Autor da revisão = quem a criou (dgt_usuario), ver AutorRevisaoService.
  const [autorId, setAutorId] =
    React.useState<string | undefined>(undefined);

  const autorIdRef =
    React.useRef<string | undefined>(undefined);

  const [usuariosPortal, setUsuariosPortal] =
    React.useState<Array<{ id: string; nome: string }>>([]);

  const [vinculosUsuarios, setVinculosUsuarios] =
    React.useState<IUsuarioAreaAdmin[]>([]);

  const [processoAtualId, setProcessoAtualId] =
    React.useState<string | undefined>(undefined);

  const [avisoProcessos, setAvisoProcessos] =
    React.useState<string>('');

  const [processando, setProcessando] =
    React.useState<boolean>(false);

  const [erro, setErro] =
    React.useState<string>('');

  const [errosAcao, setErrosAcao] =
    React.useState<string[]>([]);

  const [avisos, setAvisos] =
    React.useState<string[]>([]);

  const [atorChave, setAtorChave] =
    React.useState<string>('eu');

  const revisaoEmAndamento =
    React.useMemo(
      () => obterRevisaoEmAndamento(revisoes || []),
      [revisoes]
    );

  const revisaoAlvo: IRevisaoAlvoFluxo | undefined =
    React.useMemo(
      () => {

        if (!documento) {
          return undefined;
        }

        if (revisaoEmAndamento) {
          return {
            id: revisaoEmAndamento.id,
            revisao: revisaoEmAndamento.revisao,
            virtual: false,
            status: revisaoEmAndamento.status
          };
        }

        // No Dataverse não há revisão "virtual": é preciso criar a
        // revisão (aba Revisão) para começar o fluxo. Enquanto isso, a
        // aba mostra o fluxo da última revisão, só para consulta.
        if (!local) {
          const ultima =
            (revisoes || [])
              .filter(item => !revisaoCancelada(item))
              .slice()
              .sort((a, b) => compararRevisoes(b.revisao, a.revisao))[0];
          return ultima
            ? {
              id: ultima.id,
              revisao: ultima.revisao,
              virtual: false,
              somenteConsulta: true
            }
            : undefined;
        }

        return {
          id: `virtual-${documento.id}`,
          revisao: calcularProximaRevisao(revisoes || []),
          virtual: true
        };
      },
      [documento, revisaoEmAndamento, revisoes, local]
    );

  const dadosResponsaveis =
    React.useMemo(
      () => ({
        revisaoResponsavelId: autorId || (revisaoEmAndamento ? revisaoEmAndamento.responsavelId : undefined),
        documentoAreaId: documento ? documento.areaId : undefined,
        // Metadados preenchidos (responsável "Usuário do campo").
        valores: instancia ? instancia.valores : undefined
      }),
      [revisaoEmAndamento, documento, autorId, instancia]
    );

  // Papéis do usuário REAL só na etapa pendente. Antes os papéis eram
  // coletados no fluxo inteiro e comparados pela chave (papelTeste):
  // quem era responsável numa etapa (ex.: "Gestor da área do
  // documento" na Aprovação) podia agir em outra etapa cuja chave
  // fosse igual (ex.: Revisão técnica). Sem etapa pendente (fluxo
  // ainda não iniciado), vale o fluxo inteiro, como antes.
  const papeisReaisNaEtapaAtual =
    React.useMemo(
      (): string[] => {

        if (!definicao) {
          return [];
        }

        const pendente =
          instancia ? instancia.tarefas.find(item => item.status === 'pendente') : undefined;

        const elemento =
          pendente ? definicao.elementos.find(item => item.id === pendente.elementoId) : undefined;

        const escopo =
          elemento ? { ...definicao, elementos: [elemento] } : definicao;

        return papeisDoUsuario(escopo, contexto, dadosResponsaveis, vinculosUsuarios);
      },
      [definicao, instancia, contexto, dadosResponsaveis, vinculosUsuarios]
    );

  // Administrador agindo numa etapa da qual NÃO é responsável.
  const atuandoComoAdministrador =
    React.useMemo(
      (): boolean => {

        if (local || !definicao || !instancia || !ehAdministrador(contexto, moduloDoFluxo)) {
          return false;
        }

        const pendente =
          instancia.tarefas.find(item => item.status === 'pendente');

        const elemento =
          pendente
            ? definicao.elementos.find(item => item.id === pendente.elementoId)
            : undefined;

        if (!elemento) {
          return false;
        }

        const reais =
          papeisReaisNaEtapaAtual;

        return !elemento.responsaveis.some(
          responsavel => reais.indexOf(responsavel.papelTeste) >= 0
        );
      },
      [local, definicao, instancia, contexto, papeisReaisNaEtapaAtual]
    );

  const atores: IAtorSimulado[] =
    React.useMemo(
      () => {

        const nomeReal =
          contexto?.nome ||
          contexto?.email ||
          'Usuário atual';

        // ---- Dataverse: só o usuário real ----
        if (!local) {

          const papeis =
            papeisReaisNaEtapaAtual;

          // Administrador do portal: pode executar QUALQUER etapa do
          // fluxo. Quando age numa etapa da qual não é responsável, o
          // nome vai ao histórico como "Nome (Administrador)".
          if (
            ehAdministrador(contexto, moduloDoFluxo) &&
            definicao
          ) {
            const todos =
              papeisDaDefinicao(definicao)
                .map(papel => papel.papelTeste);

            return [
              {
                chave: 'eu',
                rotulo: nomeReal,
                descricao: '',
                ator: {
                  id: contexto?.usuarioId || '',
                  nome: atuandoComoAdministrador
                    ? `${nomeReal} (Administrador)`
                    : nomeReal,
                  papeisTeste: papeis.concat(
                    todos.filter(papel => papeis.indexOf(papel) < 0)
                  )
                }
              }
            ];
          }

          return [
            {
              chave: 'eu',
              rotulo: nomeReal,
              descricao: '',
              ator: {
                id: contexto?.usuarioId || '',
                nome: nomeReal,
                papeisTeste: papeis
              }
            }
          ];
        }

        // ---- Teste: usuário real (pelas regras disponíveis) + simulados ----
        const papeis =
          papeisDaDefinicao(definicao);

        const papeisReais =
          definicao
            ? papeisDoUsuario(definicao, contexto, dadosResponsaveis, vinculosUsuarios)
            : [];

        return [
          {
            chave: 'eu',
            rotulo: `Eu (${nomeReal})`,
            descricao:
              papeisReais.length > 0
                ? `Seu acesso real permite agir como: ${papeis.filter(papel => papeisReais.indexOf(papel.papelTeste) >= 0).map(papel => papel.descricao).join(', ')}.`
                : 'Com seu acesso real você não é responsável por nenhuma etapa deste fluxo. Use um usuário simulado.',
            ator: {
              id: contexto?.usuarioId || 'usuario-atual',
              nome: nomeReal,
              papeisTeste: papeisReais
            }
          },
          ...papeis.map(
            papel => ({
              chave: papel.papelTeste,
              rotulo: `${papel.descricao} (simulado)`,
              descricao: `Pode executar as etapas de "${papel.descricao}".`,
              ator: {
                id: `simulado-${papel.papelTeste}`,
                nome: `${papel.descricao} (simulado)`,
                papeisTeste: [papel.papelTeste]
              }
            })
          )
        ];
      },
      [contexto, definicao, dadosResponsaveis, vinculosUsuarios, local, atuandoComoAdministrador, papeisReaisNaEtapaAtual]
    );

  const atorSelecionado =
    atores.find(item => item.chave === atorChave) || atores[0];

  const contextoExecucao = (
    definicaoAtual: IFluxoDefinicao | undefined
  ): IContextoExecucaoFluxo => ({
    rotuloRevisao: documento && revisaoAlvo ? `${documento.codigo} ${revisaoAlvo.revisao}` : undefined,

    // Tarefa "Executar script": roda isolada e preenche campos.
    executarScript: async (elemento, instancia) =>
      elemento.script
        ? executarScriptIsolado(
          elemento.script,
          {
            valores: instancia.valores,
            registro: { codigo: documento ? documento.codigo : '', titulo: documento ? documento.titulo : '' },
            usuario: { id: contexto ? contexto.usuarioId : '', nome: contexto ? contexto.nome : '' }
          },
          dataverseService
        )
        : { valores: {}, erros: ['o script não está configurado.'], log: [] },

    // Usa o autor já identificado (ref), mesmo que o estado ainda
    // não tenha sido atualizado na tela.
    resolverResponsaveis: (responsaveis: IFluxoResponsavel[], valores?: Record<string, string>): IResponsavelResolvido[] =>
      resolverResponsaveis(
        responsaveis,
        {
          ...dadosResponsaveis,
          revisaoResponsavelId: autorIdRef.current || dadosResponsaveis.revisaoResponsavelId,
          valores: valores || dadosResponsaveis.valores
        },
        // Hierarquia: grava na pendência quem responde agora (avisos).
        vinculosUsuarios
      ),

    // Publicação REAL (só no Dataverse; no teste é apenas simulada).
    executarAcoesSistema: local || !dataverseService
      ? undefined
      : async (acoes: AcaoSistemaFluxo[], novaInstancia: IFluxoInstancia): Promise<void> => {

        // A revisão DESTE fluxo (não a "em andamento" da tela, que pode
        // ser outra). Sem ela na lista, lê do Dataverse.
        const daLista: IDocumentoRevisao | undefined =
          (revisoes || []).find(item => mesmaRevisao(item.id, novaInstancia.revisaoId));

        const lidoAlvo =
          await dataverseService.obterRegistro(
            'dgt_documentorevisao',
            novaInstancia.revisaoId,
            ['dgt_revisao', 'dgt_arquivourl']
          );

        // Número gravado agora (fonte da verdade para "documento válido").
        const rotuloGravado =
          lidoAlvo
            ? String((lidoAlvo.registro as Record<string, unknown>).dgt_revisao || '')
            : (daLista ? daLista.revisao : '');

        // Revisão em que as tarefas abaixo gravam (troca para a nova
        // revisão quando o evento abre um registro novo).
        const destino: { alvo: IDocumentoRevisao } = {
          alvo: daLista || {
            id: novaInstancia.revisaoId,
            revisao: rotuloGravado,
            arquivoUrl: lidoAlvo ? String((lidoAlvo.registro as Record<string, unknown>).dgt_arquivourl || '') : ''
          } as IDocumentoRevisao
        };

        // 1) Evento de revisão.
        //    • Revisão SEM letra (documento válido, ex.: Rev.00): nunca é
        //      alterada — abre um NOVO registro (ex.: Rev.01A) e o fluxo
        //      continua nele (services/fluxo/novaRevisaoPeloEvento.ts).
        //    • Rascunho COM letra (Rev.01A): grava o novo número no próprio
        //      registro (01A → 01B, 01B → 01), ANTES de publicar.
        const renumerou =
          acoes.some(acao => acao === 'novaRevisao' || acao === 'novaSubRevisao' || acao === 'proximaRevisao');

        let abriuNovaRevisao = false;

        if (renumerou && deveAbrirNovaRevisao(rotuloGravado, novaInstancia.revisao)) {

          const repetida =
            (revisoes || []).find(
              item =>
                !revisaoCancelada(item) &&
                (item.revisao || '').trim().toLowerCase() === novaInstancia.revisao.trim().toLowerCase()
            );

          if (repetida) {
            throw new Error(
              `o documento já possui a revisão ${repetida.revisao}. A ${rotuloGravado} é um documento válido e não é alterada; conclua ou cancele a ${repetida.revisao} antes.`
            );
          }

          const statusElaboracao =
            await dataverseService.getChoiceOptionValue('dgt_documentorevisao', 'dgt_status', 'Elaboração');

          const motivo =
            `Aberta pelo fluxo "${definicaoAtual ? definicaoAtual.nome : 'do processo'}" (evento de revisão) a partir da ${rotuloGravado}.`;

          const criada =
            await dataverseService.criarDocumentoRevisaoComResponsavel(
              documento ? documento.id : novaInstancia.documentoId,
              (contexto && contexto.usuarioId) || autorIdRef.current || '',
              {
                dgt_name: `${documento ? documento.codigo : 'Documento'} - ${novaInstancia.revisao}`.substring(0, 100),
                dgt_revisao: novaInstancia.revisao,
                dgt_datarevisao: dataIso(0),
                dgt_motivoalteracao: motivo,
                dgt_descricaoalteracoes: motivo,
                dgt_requerretreinamento: false,
                dgt_justificativa: '',
                dgt_status: statusElaboracao,
                // Só vira a ativa quando for publicada.
                dgt_ativa: false
              }
            );

          const novoId =
            String(criada.dgt_documentorevisaoid || '').replace(/[{}]/g, '').toLowerCase();

          if (!novoId) {
            throw new Error('a nova revisão não pôde ser criada no Dataverse.');
          }

          const separada =
            separarInstanciaNovaRevisao(novaInstancia, {
              novoRevisaoId: novoId,
              rotuloAnterior: rotuloGravado,
              agora: new Date().toISOString()
            });

          // Fluxo do registro atual: encerrado no evento (número e status
          // dele não mudam).
          await persistencia.repositorio.salvar(
            separada.anterior,
            {
              fluxoRegistroId: definicaoAtual ? definicaoAtual.registroId : undefined,
              rotuloRevisao: `${documento ? documento.codigo : ''} ${rotuloGravado}`.trim()
            }
          );

          // A gravação seguinte (FluxoService) vai para o novo registro.
          Object.keys(novaInstancia).forEach(chave => { delete (novaInstancia as unknown as Record<string, unknown>)[chave]; });
          Object.assign(novaInstancia, separada.nova);

          if (documento) {
            await new DocumentoHistoricoService(dataverseService)
              .registrarSemInterromper({
                documentoId: documento.id,
                tipo: 'REVISAO_CRIADA',
                titulo: 'Nova revisão criada pelo fluxo',
                descricao: `Revisão ${separada.nova.revisao} aberta pelo evento de revisão. A ${rotuloGravado} é um documento válido e não foi alterada.`,
                revisao: { id: novoId, revisao: separada.nova.revisao } as IDocumentoRevisao,
                statusNovo: 'Elaboração',
                motivo,
                usuarioId: contexto ? contexto.usuarioId : undefined,
                usuarioNome: contexto ? contexto.nome : 'Sistema'
              });
          }

          destino.alvo = { id: novoId, revisao: separada.nova.revisao, arquivoUrl: '', responsavelId: contexto ? contexto.usuarioId : undefined } as IDocumentoRevisao;
          abriuNovaRevisao = true;

        } else if (
          renumerou &&
          novaInstancia.revisao &&
          novaInstancia.revisao !== rotuloGravado
        ) {
          await dataverseService.atualizarRegistro(
            'dgt_documentorevisao',
            destino.alvo.id,
            {
              dgt_revisao: novaInstancia.revisao,
              dgt_name: `${documento ? documento.codigo : 'Documento'} - ${novaInstancia.revisao}`.substring(0, 100)
            }
          );
        }

        // 2) Evento de revisão com "Remover o arquivo": a revisão segue
        //    SEM arquivo e o novo é anexado numa etapa seguinte. O
        //    arquivo anterior NÃO é apagado do SharePoint (continua no
        //    histórico como "dados anteriores"). Nova revisão já nasce
        //    sem arquivo: nada a remover.
        if (
          !abriuNovaRevisao &&
          acoes.indexOf('removerArquivoRevisao') >= 0 &&
          destino.alvo.arquivoUrl
        ) {
          // Guarda o endereço removido no estado do fluxo: se um
          // administrador voltar um passo, o arquivo é restaurado.
          Object.assign(
            novaInstancia.valores,
            { [CHAVE_ARQUIVO_ANTERIOR]: destino.alvo.arquivoUrl }
          );

          await dataverseService.garantirRevisaoNaoVigente(destino.alvo.id);

          await dataverseService.atualizarRegistro(
            'dgt_documentorevisao',
            destino.alvo.id,
            {
              dgt_arquivourl: ''
            }
          );

          if (documento) {
            await new DocumentoHistoricoService(dataverseService)
              .registrarSemInterromper({
                documentoId: documento.id,
                tipo: 'ARQUIVO_SUBSTITUIDO',
                titulo: 'Arquivo da revisão removido pelo fluxo',
                descricao: 'O novo arquivo será anexado numa etapa seguinte. O arquivo anterior continua no SharePoint.',
                revisao: destino.alvo,
                dadosAnteriores: {
                  arquivoUrl: destino.alvo.arquivoUrl
                },
                usuarioId: contexto ? contexto.usuarioId : undefined,
                usuarioNome: contexto ? contexto.nome : 'Sistema'
              });
          }
        }

        // 3) Subprocesso: cria os documentos filhos (outro fluxo) e grava
        //    as referências no campo do pai ANTES de o estado ser
        //    gravado. Nunca interrompe a ação: erros ficam no histórico.
        if (
          acoes.indexOf('criarSubprocessos') >= 0 &&
          documento
        ) {
          try {
            const definicaoSubprocesso =
              definicaoAtual || await servico.definicaoDaInstancia(novaInstancia);

            if (definicaoSubprocesso) {
              await new SubprocessoService(dataverseService)
                .executarPendentes(
                  definicaoSubprocesso,
                  novaInstancia,
                  {
                    documento: {
                      id: documento.id,
                      codigo: documento.codigo,
                      titulo: documento.titulo,
                      areaId: documento.areaId || ''
                    },
                    revisaoId: destino.alvo.id,
                    autorPaiId: autorIdRef.current || destino.alvo.responsavelId,
                    usuarioId: contexto ? contexto.usuarioId : '',
                    usuarioNome: contexto ? contexto.nome : 'Sistema'
                  }
                );
            }
          } catch (error) {
            console.error('Subprocesso: falha ao criar os documentos filhos:', error);
          }
        }

        const publicar =
          acoes.filter(acao => acao === 'publicarComRetreinamento' || acao === 'publicarSemRetreinamento');

        if (publicar.length === 0) {
          return;
        }

        const comRetreinamento =
          publicar.indexOf('publicarComRetreinamento') >= 0;

        const valores =
          novaInstancia.valores;

        // Rótulo fora do padrão (ex.: "Atualização") viraria "Rev.00" e
        // duplicaria a revisão vigente: bloqueia com mensagem clara.
        const rotuloParaPublicar =
          novaInstancia.revisao || destino.alvo.revisao;

        if (!rotuloRevisaoValido(rotuloParaPublicar)) {
          throw new Error(
            `o número desta revisão ("${rotuloParaPublicar}") não está no formato Rev.00 / Rev.01A. Peça a um administrador para corrigir o número da revisão antes de publicar.`
          );
        }

        // A publicação tira a letra que tiver sobrado (Rev.00B → Rev.00).
        novaInstancia.revisao =
          revisaoInteira(rotuloParaPublicar);

        const mesmoNumero =
          (revisoes || []).find(
            item =>
              item.id !== destino.alvo.id &&
              !revisaoCancelada(item) &&
              (item.revisao || '').trim().toLowerCase() === novaInstancia.revisao.toLowerCase()
          );

        if (mesmoNumero) {
          throw new Error(
            `o documento já possui a revisão ${mesmoNumero.revisao}. Verifique o evento de revisão do fluxo (deveria abrir a próxima revisão, ex.: Rev.01A).`
          );
        }

        const resultadoPublicacao =
          await new RevisaoDocumentoAdminService(dataverseService)
          .publicar({
            documentoRevisaoId: destino.alvo.id,
            requerRetreinamento: comRetreinamento,
            justificativa:
              (valores.justificativaRetreinamento || '').trim() ||
              `Publicada pelo fluxo "${definicaoAtual ? definicaoAtual.nome : 'do processo'}" sem retreinamento.`,
            dataVigencia: dataIso(0),
            dataLimite:
              comRetreinamento
                ? ((valores.prazoRetreinamento || '').trim() || dataIso(30))
                : undefined
          });

        // Documento de controle de TREINAMENTO: ativa o treinamento na
        // primeira publicação e registra a revisão no histórico dele.
        // Nunca interrompe a publicação (já concluída acima).
        if (documento && controleDocumentalHabilitado()) {
          try {
            await new TreinamentoDocumentoControleService(dataverseService)
              .aoPublicarRevisao(
                documento.id,
                destino.alvo.id,
                resultadoPublicacao,
                contexto ? contexto.nome : ''
              );
          } catch (error) {
            console.error('Revisão publicada, mas o treinamento vinculado não foi atualizado:', error);
          }
        }

        // Nova revisão vigente → o prazo da próxima revisão periódica
        // recomeça (vigência + 12 meses). Sem a coluna, apenas não grava.
        if (documento) {
          try {
            await dataverseService.atualizarPrazoRevisaoDocumento(
              documento.id,
              calcularPrazoRevisao(dataIso(0))
            );
          } catch (error) {
            console.error('Não foi possível definir o prazo da próxima revisão:', error);
          }
        }
      }
  });

  // Status do documento (dgt_status) conforme a etapa atual.
  const atualizarStatusDocumento = async (
    definicaoAtual: IFluxoDefinicao,
    instanciaAtual: IFluxoInstancia
  ): Promise<void> => {

    if (local || !dataverseService || instanciaAtual.status === 'concluido') {
      return;
    }

    // Sempre a revisão DESTE fluxo (pode ser uma revisão recém-aberta
    // pelo evento de revisão, ainda fora da lista da tela).
    const daLista =
      (revisoes || []).find(item => mesmaRevisao(item.id, instanciaAtual.revisaoId));

    const etapa =
      definicaoAtual.elementos.find(item => item.id === instanciaAtual.elementoAtualId);

    if (!etapa || etapa.tipo !== 'tarefaHumana') {
      return;
    }

    // Automático: a 1ª etapa do fluxo é Elaboração; as demais, Aprovação.
    const inicio =
      definicaoAtual.elementos.find(item => item.tipo === 'inicio');

    const primeira =
      inicio
        ? definicaoAtual.transicoes.find(item => item.origemId === inicio.id)
        : undefined;

    const status =
      etapa.statusDocumento ||
      (primeira && primeira.destinoId === etapa.id ? 'Elaboração' : 'Aprovação');

    const normalizar = (valor: string): string =>
      (valor || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (daLista && normalizar(daLista.status || '') === normalizar(status)) {
      return;
    }

    await dataverseService.alterarStatusDocumentoRevisao(instanciaAtual.revisaoId, status);
  };

  const carregar =
    React.useCallback(
      async (
        forcarReleitura: boolean = false
      ): Promise<void> => {

        if (!documento) {
          setSituacao('erro');
          setErro('Documento não carregado.');
          return;
        }

        setSituacao('carregando');
        setErro('');

        try {

          const [dados, usuariosAreas, usuarios, autor] =
            await Promise.all([
              persistencia.processos.carregar(
                forcarReleitura,
                [{ id: documento.id, codigo: documento.codigo }]
              ),
              carregarVinculosUsuarios(dataverseService),
              carregarUsuariosPortal(dataverseService),
              local
                ? Promise.resolve(undefined)
                : obterAutorDaRevisao(dataverseService, revisaoEmAndamento ? revisaoEmAndamento.id : undefined)
            ]);

          autorIdRef.current = autor;
          setAutorId(autor);
          setUsuariosPortal(usuarios.map(item => ({ id: item.id, nome: item.nome })));

          setProcessos(dados.processos);
          setVinculos(dados.vinculos);
          setAvisoProcessos(dados.aviso);
          setVinculosUsuarios(usuariosAreas);
          setDefinicaoProcesso(undefined);

          // Fluxo publicado do processo principal, só para visualizar.
          const carregarFluxoDoProcesso = async (): Promise<void> => {
            const principal =
              processoPrincipalDoDocumento(documento.id, dados.vinculos);
            if (!principal) {
              return;
            }
            setProcessoAtualId(principal);
            try {
              setDefinicaoProcesso(await persistencia.catalogo.versaoPublicada(principal));
            } catch (erroFluxo) {
              console.error(erroFluxo);
            }
          };

          if (!revisaoAlvo) {
            setInstancia(undefined);
            setDefinicao(undefined);
            await carregarFluxoDoProcesso();
            setSituacao('semRevisao');
            return;
          }

          // 1) Revisão já tem fluxo? Ele vale até o fim, mesmo que o
          //    processo ou o fluxo do processo mudem depois.
          const existente =
            await servico.obter(revisaoAlvo.id);

          if (existente) {

            const definicaoExistente =
              await servico.definicaoDaInstancia(existente);

            setInstancia(existente);
            setDefinicao(definicaoExistente);
            setProcessoAtualId(existente.processoId);

            if (!definicaoExistente) {
              setErro(`A versão ${existente.fluxoVersao} do fluxo usada por esta revisão não foi encontrada.`);
              setSituacao('erro');
              return;
            }

            setSituacao('pronto');
            return;
          }

          setInstancia(undefined);
          setDefinicao(undefined);

          // Só consulta (sem revisão em andamento) e a última revisão
          // não teve fluxo: nada a mostrar; nunca inicia fluxo aqui.
          if (revisaoAlvo.somenteConsulta) {
            await carregarFluxoDoProcesso();
            setSituacao('semRevisao');
            return;
          }

          // 2) Qual processo governa o documento?
          const doDocumento =
            vinculosDoDocumento(documento.id, dados.vinculos);

          if (doDocumento.length === 0) {
            setProcessoAtualId(undefined);
            setSituacao('semProcesso');
            return;
          }

          const principalId =
            processoPrincipalDoDocumento(documento.id, dados.vinculos);

          if (!principalId) {
            setProcessoAtualId(undefined);
            setSituacao('escolherPrincipal');
            return;
          }

          setProcessoAtualId(principalId);

          const processo =
            dados.processos.find(item => item.id === principalId);

          if (!processo) {
            setSituacao('semProcesso');
            return;
          }

          // 3) TRAVA: revisão que já saiu da Elaboração pelo fluxo
          //    padrão (ex.: "Enviar para aprovação do Gestor") não é
          //    puxada para o fluxo do processo no meio do caminho.
          //    Iniciar aqui recolocaria a revisão na 1ª etapa e
          //    sobrescreveria o status (ex.: Aprovação → Elaboração),
          //    perdendo o envio já feito — só por abrir esta aba.
          if (
            !revisaoAlvo.virtual &&
            estagioRevisao(revisaoAlvo.status || '') !== 'elaboracao'
          ) {
            await carregarFluxoDoProcesso();
            setSituacao('foraDoFluxo');
            return;
          }

          // 4) Inicia com a versão publicada do fluxo do processo.
          const resultado =
            await servico.iniciar(
              processo,
              {
                revisaoId: revisaoAlvo.id,
                documentoId: documento.id,
                revisao: revisaoAlvo.revisao,
                ator: {
                  id: contexto?.usuarioId || 'usuario-atual',
                  nome: contexto?.nome || contexto?.email || 'Usuário atual',
                  papeisTeste: []
                },
                simulado: local
              },
              contextoExecucao(undefined)
            );

          if (!resultado.ok || !resultado.instancia) {
            setSituacao('semFluxo');
            return;
          }

          const definicaoNova =
            await servico.definicaoDaInstancia(resultado.instancia);

          setInstancia(resultado.instancia);
          setDefinicao(definicaoNova);
          setAvisos(resultado.avisos || []);
          setSituacao('pronto');

          if (definicaoNova) {
            await atualizarStatusDocumento(definicaoNova, resultado.instancia);
          }

        } catch (error) {

          console.error(error);

          const codigo =
            (error as { codigo?: string }).codigo;

          setErro(
            codigo === 'CONFLITO'
              ? (error as Error).message
              : local
                ? 'Não foi possível carregar a simulação do fluxo.'
                : 'Não foi possível carregar o fluxo desta revisão do Dataverse. Confira se as tabelas do fluxo foram criadas e se o seu perfil tem permissão.'
          );
          setSituacao('erro');
        }
      },
      [documento, revisaoAlvo, persistencia, dataverseService, contexto, local, dadosResponsaveis]
    );

  React.useEffect(
    () => {
      carregar()
        .catch(
          (error: unknown) => console.error(error)
        );
    },
    [documento?.id, revisaoAlvo?.id, persistencia]
  );

  const pendenteDePublicacao =
    !local && publicacaoPendente(definicao, instancia);

  // ----------------------------------------------------------
  // Subprocesso em modo "aguardar"
  // ----------------------------------------------------------

  const pedidoAguardando =
    local ? undefined : subprocessoAguardando(definicao, instancia);

  // Situação dos filhos lida na última conferência (o pedido gravado só
  // é atualizado quando o fluxo é retomado).
  const [filhosConferidos, setFilhosConferidos] =
    React.useState<{ pedidoId: string; filhos: ISubprocessoFilho[] } | undefined>(undefined);

  const conferenciaFeita =
    React.useRef<string>('');

  const aplicarRetomada =
    async (novaInstancia: IFluxoInstancia, avisosRetomada: string[]): Promise<void> => {
      setInstancia(novaInstancia);
      setAvisos(avisosRetomada);
      const definicaoAtual = await servico.definicaoDaInstancia(novaInstancia);
      if (definicaoAtual) {
        setDefinicao(definicaoAtual);
        try {
          await atualizarStatusDocumento(definicaoAtual, novaInstancia);
        } catch (error) {
          console.error(error);
        }
      }
      if (onRevisaoAlterada) {
        await onRevisaoAlterada();
      }
    };

  const retomarSubprocesso =
    async (forcarComentario?: string): Promise<boolean> => {

      if (!revisaoAlvo || !atorSelecionado || !dataverseService || !pedidoAguardando) {
        return false;
      }

      const subprocessos = new SubprocessoService(dataverseService);

      const resultado =
        await servico.retomarSubprocesso(
          revisaoAlvo.id,
          atorSelecionado.ator,
          async pedido => {
            const todos = await subprocessos.avaliarFilhos(pedido);
            setFilhosConferidos({ pedidoId: pedido.id, filhos: pedido.filhos.map(item => ({ ...item })) });
            return todos;
          },
          contextoExecucao(definicao),
          forcarComentario
        );

      if (resultado.ok && resultado.instancia) {
        await aplicarRetomada(resultado.instancia, resultado.avisos || []);
        return true;
      }

      if (forcarComentario !== undefined && resultado.erros.length > 0) {
        setErrosAcao(resultado.erros);
      }

      return false;
    };

  // Ao abrir o documento parado no subprocesso: confere os filhos uma
  // vez (cobre o caso de o aviso do último filho ter falhado).
  React.useEffect(
    () => {
      const chave =
        pedidoAguardando && revisaoAlvo ? `${revisaoAlvo.id}:${pedidoAguardando.id}` : '';

      if (!chave || conferenciaFeita.current === chave || !atorSelecionado) {
        return;
      }

      conferenciaFeita.current = chave;

      retomarSubprocesso()
        .catch(error => console.error('Subprocesso: falha ao conferir os documentos:', error));
    },
    [pedidoAguardando ? pedidoAguardando.id : '', revisaoAlvo?.id, !!atorSelecionado]
  );

  // ---------- Assinatura digital ----------
  const [estadoAssinatura, setEstadoAssinatura] =
    React.useState<IResultadoConferencia & { processando: boolean }>({ liberado: false, erros: [], processando: false });
  const assinaturaConferida = React.useRef('');
  const pendenteAssinatura = local ? undefined : assinaturaPendente(definicao, instancia);

  const conferirAssinaturaDoc =
    async (): Promise<void> => {
      if (!revisaoAlvo || !dataverseService || !pendenteAssinatura) {
        return;
      }
      setEstadoAssinatura(atual => ({ ...atual, processando: true, erros: [] }));
      try {
        const resultado = await conferirAssinatura({
          definicao,
          instancia,
          repositorio: new AssinaturaService(dataverseService),
          usuarios: async () =>
            (await new AreaAdminService(dataverseService).listarUsuarios())
              .map(item => ({ id: item.id, nome: item.nome, email: item.email })),
          alvo: {
            origem: 'documento',
            alvoId: revisaoAlvo.id,
            codigo: documento ? `${documento.codigo} ${revisaoAlvo.revisao}` : revisaoAlvo.revisao,
            titulo: documento ? documento.titulo : '',
            solicitante: contexto ? contexto.nome : '',
            arquivos: async config => {
              if (config.documento !== 'arquivoRevisao') {
                return { arquivos: [], erro: 'Em documentos, a assinatura usa o arquivo da revisão: no fluxo, escolha "O que é assinado" = Arquivo da revisão.' };
              }
              const arquivoUrl = revisaoEmAndamento ? revisaoEmAndamento.arquivoUrl : undefined;
              if (!arquivoUrl) {
                return { arquivos: [], erro: 'A revisão não tem arquivo anexado para assinar.' };
              }
              const nome = decodeURIComponent((arquivoUrl.split('?')[0].split('/').pop() || 'documento.pdf'));
              return { arquivos: [{ nome, url: arquivoUrl }] };
            }
          },
          concluir: async (chave, situacao, valores) => {
            const r = await servico.concluirAssinatura(revisaoAlvo.id, chave, { situacao, valores }, contextoExecucao(definicao));
            if (r.ok && r.instancia) {
              await aplicarRetomada(r.instancia, r.avisos || []);
              return [];
            }
            return r.erros;
          }
        });
        setEstadoAssinatura({ ...resultado, processando: false });
      } catch (error) {
        setEstadoAssinatura(atual => ({ ...atual, processando: false, erros: [error instanceof Error ? error.message : String(error)] }));
      }
    };

  React.useEffect(
    () => {
      const chave = pendenteAssinatura ? pendenteAssinatura.chave : '';
      if (!chave || assinaturaConferida.current === chave) {
        return;
      }
      assinaturaConferida.current = chave;
      conferirAssinaturaDoc().catch(error => console.error('Assinatura: falha ao conferir:', error));
    },
    [pendenteAssinatura ? pendenteAssinatura.chave : '', revisaoAlvo?.id]
  );

  const reenviarAssinatura =
    async (): Promise<void> => {
      const pedido = estadoAssinatura.pedido;
      if (!pedido || !dataverseService) {
        return;
      }
      try {
        await new AssinaturaService(dataverseService).reenviar(pedido.id);
        await conferirAssinaturaDoc();
      } catch (error) {
        setEstadoAssinatura(atual => ({ ...atual, erros: [error instanceof Error ? error.message : String(error)] }));
      }
    };

  const liberarAssinatura =
    async (motivo: string): Promise<void> => {
      if (!revisaoAlvo || !atorSelecionado || !pendenteAssinatura) {
        return;
      }
      const config = pendenteAssinatura.elemento.assinatura;
      setEstadoAssinatura(atual => ({ ...atual, processando: true }));
      const r = await servico.concluirAssinatura(
        revisaoAlvo.id,
        pendenteAssinatura.chave,
        {
          situacao: 'cancelado',
          valores: config && config.campoSituacao ? { [config.campoSituacao]: 'cancelado' } : {},
          comentario: motivo,
          ator: atorSelecionado.ator
        },
        contextoExecucao(definicao)
      );
      if (r.ok && r.instancia) {
        await aplicarRetomada(r.instancia, r.avisos || []);
        setEstadoAssinatura({ liberado: true, erros: [], processando: false });
      } else {
        setEstadoAssinatura(atual => ({ ...atual, processando: false, erros: r.erros }));
      }
    };

  const verificarSubprocesso =
    async (): Promise<boolean> => {
      setProcessando(true);
      setErrosAcao([]);
      try {
        const retomou = await retomarSubprocesso();
        if (!retomou) {
          setAvisos(['Ainda há documentos do subprocesso em andamento.']);
        }
        return retomou;
      } catch (error) {
        setErrosAcao([`Erro ao conferir o subprocesso: ${error instanceof Error ? error.message : String(error)}`]);
        return false;
      } finally {
        setProcessando(false);
      }
    };

  const liberarSubprocessoAdmin =
    async (motivo: string): Promise<boolean> => {
      if (!(motivo || '').trim()) {
        setErrosAcao(['Informe o motivo para liberar sem esperar os documentos.']);
        return false;
      }
      setProcessando(true);
      setErrosAcao([]);
      try {
        return await retomarSubprocesso(motivo.trim());
      } catch (error) {
        setErrosAcao([`Erro ao liberar o subprocesso: ${error instanceof Error ? error.message : String(error)}`]);
        return false;
      } finally {
        setProcessando(false);
      }
    };

  const subprocessoAguardandoInfo =
    pedidoAguardando
      ? {
        elementoNome: pedidoAguardando.elementoNome,
        filhos:
          filhosConferidos && filhosConferidos.pedidoId === pedidoAguardando.id
            ? filhosConferidos.filhos
            : pedidoAguardando.filhos
      }
      : undefined;

  const concluirPublicacao =
    async (): Promise<boolean> => {

      if (!revisaoAlvo || !atorSelecionado) {
        return false;
      }

      setProcessando(true);
      setErrosAcao([]);
      setAvisos([]);

      try {
        const resultado =
          await servico.concluirPublicacaoPendente(
            revisaoAlvo.id,
            atorSelecionado.ator,
            contextoExecucao(definicao)
          );

        if (!resultado.ok || !resultado.instancia) {
          setErrosAcao(resultado.erros);
          return false;
        }

        setInstancia(resultado.instancia);
        setAvisos(resultado.avisos || []);

        const definicaoAtual =
          await servico.definicaoDaInstancia(resultado.instancia);

        if (definicaoAtual) {
          setDefinicao(definicaoAtual);
          try {
            await atualizarStatusDocumento(definicaoAtual, resultado.instancia);
          } catch (error) {
            console.error(error);
            setAvisos(atual => atual.concat('O status do documento não pôde ser atualizado.'));
          }
        }

        if (onRevisaoAlterada) {
          await onRevisaoAlterada();
        }

        return true;
      } catch (error) {
        console.error(error);
        setErrosAcao([`Erro ao concluir a publicação: ${error instanceof Error ? error.message : String(error)}`]);
        return false;
      } finally {
        setProcessando(false);
      }
    };

  const executar =
    async (
      acaoChave: string,
      comentario: string,
      valores: Record<string, string>
    ): Promise<boolean> => {

      if (!revisaoAlvo || !atorSelecionado) {
        return false;
      }

      setProcessando(true);
      setErrosAcao([]);
      setAvisos([]);

      try {

        const resultado =
          await servico.executar(
            revisaoAlvo.id,
            {
              acaoChave,
              comentario,
              valores,
              ator: atorSelecionado.ator
            },
            contextoExecucao(definicao)
          );

        if (!resultado.ok || !resultado.instancia) {
          setErrosAcao(resultado.erros);
          return false;
        }

        setInstancia(resultado.instancia);
        setAvisos(resultado.avisos || []);

        const definicaoAtual =
          await servico.definicaoDaInstancia(resultado.instancia);

        if (definicaoAtual) {
          setDefinicao(definicaoAtual);

          try {
            await atualizarStatusDocumento(definicaoAtual, resultado.instancia);
          } catch (error) {
            console.error(error);
            setAvisos(atual => atual.concat('O status do documento não pôde ser atualizado.'));
          }
        }

        // Documento criado por um subprocesso que acabou de concluir o
        // fluxo: avisa o documento de origem (que pode estar esperando
        // todos os documentos para seguir).
        if (
          !local &&
          dataverseService &&
          resultado.instancia.status === 'concluido' &&
          resultado.instancia.origemSubprocesso
        ) {
          const origem = resultado.instancia.origemSubprocesso;
          const retomou =
            await new SubprocessoService(dataverseService).avisarPai(
              origem,
              { id: atorSelecionado.ator.id, nome: atorSelecionado.ator.nome }
            );
          if (retomou) {
            setAvisos(atual => atual.concat(`${origem.codigo}: todos os documentos do subprocesso foram concluídos e ele seguiu para a próxima etapa.`));
          }
        }

        // Referências a treinamentos (documento ↔ treinamento) viram
        // vínculo em dgt_treinamentodocumento. Falha aqui não desfaz a
        // ação: só avisa.
        if (!local && dataverseService && documento) {
          try {
            const sincronizacao =
              await sincronizarVinculosTreinamentoDetalhado(
                dataverseService,
                { id: documento.id, codigo: documento.codigo, tipo: documento.tipo },
                resultado.instancia.valores,
                revisaoAlvo.revisao
              );

            const criados = sincronizacao.criados;

            if (sincronizacao.avisos.length > 0 || sincronizacao.desativados > 0) {
              setAvisos(atual => atual.concat(
                sincronizacao.avisos,
                sincronizacao.desativados > 0
                  ? [`${sincronizacao.desativados} vínculo(s) automático(s) que não correspondiam às referências foram desativados.`]
                  : []
              ));
            }

            if (criados > 0) {
              setAvisos(atual => atual.concat(
                criados === 1
                  ? '1 vínculo entre documento e treinamento foi criado pelas referências.'
                  : `${criados} vínculos entre documentos e treinamentos foram criados pelas referências.`
              ));
            }
          } catch (error) {
            console.error(error);
            setAvisos(atual => atual.concat('Os vínculos entre documentos e treinamentos não puderam ser atualizados.'));
          }
        }

        if (!local && onRevisaoAlterada) {
          await onRevisaoAlterada();
        }

        return true;

      } catch (error) {

        console.error(error);

        setErrosAcao([
          (error as { codigo?: string }).codigo === 'CONFLITO'
            ? (error as Error).message
            : `Erro ao executar a ação: ${error instanceof Error ? error.message : String(error)}`
        ]);

        return false;

      } finally {
        setProcessando(false);
      }
    };

  const reiniciar =
    async (): Promise<void> => {

      if (!revisaoAlvo || !local) {
        return;
      }

      await servico.reiniciar(revisaoAlvo.id);

      setErrosAcao([]);

      await carregar();
    };

  // Versão publicada de cada processo — só quando a aba mostra a
  // escolha de processo (evita leituras desnecessárias no resto).
  React.useEffect(
    () => {

      if (
        situacao !== 'semProcesso' &&
        situacao !== 'escolherPrincipal'
      ) {
        return;
      }

      let cancelado = false;

      const mapa: Record<string, number> = {};

      Promise.all(
        processos.map(
          async processo => {
            try {
              const publicada =
                await persistencia.catalogo.versaoPublicada(processo.id);

              if (publicada) {
                mapa[processo.id] = publicada.versao;
              }
            } catch (error) {
              console.error(error);
            }
          }
        )
      )
        .then(
          () => {
            if (!cancelado) {
              setFluxosPublicados(mapa);
            }
          }
        )
        .catch((error: unknown) => console.error(error));

      return () => {
        cancelado = true;
      };
    },
    [situacao, processos, persistencia]
  );

  // Só processo com fluxo publicado pode governar a revisão.
  const exigirFluxoPublicado =
    async (
      processoId: string
    ): Promise<boolean> => {

      const publicada =
        await persistencia.catalogo.versaoPublicada(processoId);

      if (!publicada) {
        const processo =
          processos.find(item => item.id === processoId);

        setErro(
          `O processo “${processo ? processo.nome : processoId}” ainda não tem fluxo publicado. ` +
          'Publique o fluxo no módulo Processos antes de vincular documentos a ele.'
        );
        return false;
      }

      return true;
    };

  const vincularProcesso =
    async (
      processoId: string
    ): Promise<void> => {

      if (!documento) {
        return;
      }

      if (!(await exigirFluxoPublicado(processoId))) {
        return;
      }

      try {
        await persistencia.processos.vincularDocumento(documento.id, processoId, vinculos);
        await persistencia.processos.definirPrincipal(
          documento.id,
          processoId,
          (await persistencia.processos.carregar(true, [{ id: documento.id, codigo: documento.codigo }])).vinculos
        );
      } catch (error) {
        console.error(error);
        setErro(error instanceof Error ? error.message : 'Não foi possível vincular o processo.');
      }

      await carregar(true);
    };

  const escolherPrincipal =
    async (
      processoId: string
    ): Promise<void> => {

      if (!documento) {
        return;
      }

      if (!(await exigirFluxoPublicado(processoId))) {
        return;
      }

      try {
        await persistencia.processos.definirPrincipal(documento.id, processoId, vinculos);
      } catch (error) {
        console.error(error);
        setErro(error instanceof Error ? error.message : 'Não foi possível definir o processo principal.');
      }

      await carregar(true);
    };

  // ==========================================================
  // RETORNO DE UM PASSO (somente administrador)
  // ==========================================================

  const revisaoVigente =
    React.useMemo(
      () => obterRevisaoVigente(revisoes || []),
      [revisoes]
    );

  const nomeAdministrador =
    `${contexto?.nome || contexto?.email || 'Administrador'} (Administrador)`;

  const podeRetornar =
    ehAdministrador(contexto, moduloDoFluxo) &&
    !!revisaoAlvo &&
    !revisaoAlvo.somenteConsulta &&
    !!instancia &&
    instancia.status === 'emAndamento' &&
    !!definicao;

  // Cancelar a revisão (voltar para a vigente) só no Dataverse e só
  // quando existe revisão vigente.
  const permitirCancelarRevisao =
    !local &&
    !!revisaoVigente &&
    !!revisaoEmAndamento;

  const previaRetorno: IResultadoRetorno | undefined =
    React.useMemo(
      () =>
        podeRetornar && instancia && definicao
          ? simularRetornoUmPasso(
            definicao,
            instancia,
            {
              ator: { id: '', nome: nomeAdministrador, papeisTeste: [] },
              justificativa: 'prévia',
              permitirCancelarRevisao,
              revisaoVigente: revisaoVigente ? revisaoVigente.revisao : undefined
            }
          )
          : undefined,
      [podeRetornar, instancia, definicao, nomeAdministrador, permitirCancelarRevisao, revisaoVigente]
    );

  const retornarUmPasso =
    async (
      justificativa: string
    ): Promise<boolean> => {

      if (!podeRetornar || !revisaoAlvo || !previaRetorno || !previaRetorno.ok) {
        setErrosAcao(previaRetorno ? previaRetorno.erros : ['Retorno não disponível.']);
        return false;
      }

      setProcessando(true);
      setErrosAcao([]);
      setAvisos([]);

      try {

        // Cancelar a revisão exige a opção "Cancelada" em dgt_status.
        // Confere ANTES de gravar qualquer coisa.
        if (previaRetorno.modo === 'revisao' && dataverseService) {
          try {
            await dataverseService.getChoiceOptionValue(
              'dgt_documentorevisao',
              'dgt_status',
              STATUS_REVISAO_CANCELADA
            );
          } catch {
            setErrosAcao([
              'Para voltar à revisão vigente, o status "Cancelada" precisa existir na coluna Status da tabela Revisão do Documento. ' +
              'Rode o script scripts/dataverse/adicionar-status-cancelada-revisao.ps1 e tente novamente. Nada foi alterado.'
            ]);
            return false;
          }
        }

        // Cancelamento: o status "Cancelada" é gravado ANTES do estado do
        // fluxo. Se o fluxo não puder ser gravado, o status volta ao que
        // era — a revisão nunca fica cancelada pela metade.
        const statusOriginal =
          (revisaoEmAndamento && revisaoEmAndamento.status) || 'Elaboração';

        const cancelandoRevisao =
          previaRetorno.modo === 'revisao' &&
          !local &&
          !!dataverseService &&
          !!revisaoEmAndamento;

        const desfazerCancelamento = async (): Promise<void> => {
          if (cancelandoRevisao && dataverseService && revisaoEmAndamento) {
            try {
              await dataverseService.alterarStatusDocumentoRevisao(revisaoEmAndamento.id, statusOriginal);
            } catch (error) {
              console.error('Não foi possível desfazer o status Cancelada:', error);
            }
          }
        };

        if (cancelandoRevisao && dataverseService && revisaoEmAndamento) {
          await dataverseService.alterarStatusDocumentoRevisao(
            revisaoEmAndamento.id,
            STATUS_REVISAO_CANCELADA
          );
        }

        let resultado: IResultadoRetorno;

        try {
          resultado =
          await servico.retornarUmPasso(
            revisaoAlvo.id,
            {
              ator: {
                id: contexto?.usuarioId || 'usuario-atual',
                nome: nomeAdministrador,
                papeisTeste: []
              },
              justificativa,
              // Só cancela se a prévia mostrada ao usuário também era
              // cancelamento (protege contra mudança no meio-tempo).
              permitirCancelarRevisao: permitirCancelarRevisao && previaRetorno.modo === 'revisao',
              revisaoVigente: revisaoVigente ? revisaoVigente.revisao : undefined,
              modoEsperado: previaRetorno.modo,
              destinoEsperadoId: previaRetorno.destinoId
            },
            contextoExecucao(definicao)
          );
        } catch (error) {
          await desfazerCancelamento();
          throw error;
        }

        if (!resultado.ok || !resultado.instancia) {
          await desfazerCancelamento();
          setErrosAcao(
            resultado.erros.length > 0
              ? resultado.erros
              : ['Não foi possível voltar a etapa.']
          );
          return false;
        }

        const avisosRetorno: string[] =
          (resultado.avisos || []).slice();

        if (!local && dataverseService && revisaoEmAndamento && documento) {

          if (resultado.modo !== 'revisao') {

            const alteracoes: Record<string, unknown> = {};

            if (resultado.rotuloRestaurado) {
              alteracoes.dgt_revisao = resultado.rotuloRestaurado;
              alteracoes.dgt_name =
                `${documento.codigo} - ${resultado.rotuloRestaurado}`.substring(0, 100);
            }

            if (resultado.arquivoRestaurarUrl) {
              alteracoes.dgt_arquivourl = resultado.arquivoRestaurarUrl;
            }

            if (Object.keys(alteracoes).length > 0) {
              try {
                await dataverseService.atualizarRegistro(
                  'dgt_documentorevisao',
                  revisaoEmAndamento.id,
                  alteracoes
                );
              } catch (error) {
                console.error(error);
                avisosRetorno.push(
                  'A etapa foi retornada, mas o número/arquivo da revisão não pôde ser restaurado. Confira a revisão.'
                );
              }
            }

            if (resultado.arquivoRemovidoNoTrecho && !resultado.arquivoRestaurarUrl) {
              avisosRetorno.push(
                'O arquivo tinha sido removido pelo evento de revisão e não pôde ser restaurado automaticamente. ' +
                'Anexe-o novamente (o anterior continua no SharePoint e no Histórico).'
              );
            }

            const definicaoAtual =
              await servico.definicaoDaInstancia(resultado.instancia);

            if (definicaoAtual) {
              try {
                await atualizarStatusDocumento(definicaoAtual, resultado.instancia);
              } catch (error) {
                console.error(error);
                avisosRetorno.push('O status do documento não pôde ser atualizado.');
              }
            }
          }

          // Histórico do documento: sempre marcado como alteração do
          // administrador, com a justificativa.
          const avisoHistorico =
            await new DocumentoHistoricoService(dataverseService)
              .registrarSemInterromper({
                documentoId: documento.id,
                tipo: 'OUTRO',
                titulo:
                  resultado.modo === 'revisao'
                    ? `Revisão ${revisaoEmAndamento.revisao} cancelada (alterado por administrador)`
                    : `Etapa retornada (alterado por administrador)`,
                descricao:
                  resultado.modo === 'revisao'
                    ? `Retorno de "${resultado.etapaOrigem}" para ${resultado.etapaDestino}. ` +
                      `O documento volta para a revisão vigente. Justificativa: ${justificativa.trim()}`
                    : `Retorno de "${resultado.etapaOrigem}" para "${resultado.etapaDestino}".` +
                      (resultado.rotuloRestaurado ? ` Número da revisão: ${resultado.rotuloAnterior} → ${resultado.rotuloRestaurado}.` : '') +
                      ` Justificativa: ${justificativa.trim()}`,
                revisao: revisaoEmAndamento,
                statusAnterior: revisaoEmAndamento.status,
                statusNovo:
                  resultado.modo === 'revisao'
                    ? STATUS_REVISAO_CANCELADA
                    : (resultado.statusDestino || undefined),
                motivo: justificativa.trim(),
                usuarioId: contexto ? contexto.usuarioId : undefined,
                usuarioNome: nomeAdministrador
              });

          if (avisoHistorico) {
            avisosRetorno.push(avisoHistorico);
          }
        }

        setInstancia(resultado.instancia);
        setAvisos(avisosRetorno);

        if (!local && onRevisaoAlterada) {
          await onRevisaoAlterada();
        }

        return true;

      } catch (error) {

        console.error(error);

        setErrosAcao([
          (error as { codigo?: string }).codigo === 'CONFLITO'
            ? (error as Error).message
            : `Erro ao voltar a etapa: ${error instanceof Error ? error.message : String(error)}`
        ]);

        return false;

      } finally {
        setProcessando(false);
      }
    };

  // Quem pode executar a etapa atual.
  const responsaveisEtapaAtualDetalhe: IParteResponsavel[][] =
    instancia && instancia.status !== 'concluido'
      ? (() => {
        const tarefa =
          instancia.tarefas.find(item => item.status === 'pendente');

        if (!tarefa) {
          return [];
        }

        // Sempre resolve com os dados atuais (autor = quem criou a
        // revisão), também para pendências gravadas antes desta regra.
        const resolvidos =
          resolverResponsaveis(tarefa.responsaveis, dadosResponsaveis);

        return resolvidos.map(item => descreverResolvidoPartes(item, vinculosUsuarios, usuariosPortal));
      })()
      : [];

  const responsaveisEtapaAtual: string[] =
    responsaveisEtapaAtualDetalhe.map(textoDasPartes);

  return {
    local,
    situacao,
    processando,
    erro,
    errosAcao,
    avisos,
    avisoProcessos,
    revisaoAlvo,
    processos,
    fluxosPublicados,
    vinculos: documento
      ? vinculosDoDocumento(documento.id, vinculos)
      : [],
    processoAtual: processos.find(item => item.id === processoAtualId),
    definicaoProcesso,
    definicao,
    instancia,
    atores,
    atorSelecionado,
    atuandoComoAdministrador,
    publicacaoPendente: pendenteDePublicacao,
    concluirPublicacao,
    subprocessoAguardando: subprocessoAguardandoInfo,
    verificarSubprocesso,
    podeLiberarSubprocesso: !local && ehAdministrador(contexto, moduloDoFluxo),
    assinatura: pendenteAssinatura
      ? {
        nomeEtapa: pendenteAssinatura.elemento.nome,
        pedido: estadoAssinatura.pedido,
        config: estadoAssinatura.config || pendenteAssinatura.elemento.assinatura,
        erros: estadoAssinatura.erros,
        processando: estadoAssinatura.processando
      }
      : undefined,
    conferirAssinatura: conferirAssinaturaDoc,
    reenviarAssinatura,
    liberarAssinatura,
    liberarSubprocesso: liberarSubprocessoAdmin,
    responsaveisEtapaAtual,
    responsaveisEtapaAtualDetalhe,
    selecionarAtor: (chave: string) => {
      setAtorChave(chave);
      setErrosAcao([]);
    },
    vincularProcesso,
    escolherPrincipal,
    podeRetornar,
    previaRetorno,
    retornarUmPasso,
    executar,
    reiniciar,
    recarregar: () => carregar(true),
    limparErros: () => setErrosAcao([])
  };
};
