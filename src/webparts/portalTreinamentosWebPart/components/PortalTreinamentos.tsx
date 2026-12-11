import * as React from 'react';

import Icones, { IconeChave } from './common/Icones';
import VersaoPortal from './common/VersaoPortal';
import MenuUsuario from './common/MenuUsuario';
import AvisosPortal from './common/AvisosPortal';
import SinoNotificacoes from './common/SinoNotificacoes';
import AdministrarIaModal from '../pages/Indicadores/AdministrarIaModal';
import AdministrarIntegracoesModal from '../pages/Administracao/AdministrarIntegracoesModal';

import {
  IEventoTreinamento,
  TreinamentoHistoricoService
} from '../services/TreinamentoHistoricoService';

import {
  IImpactoRemocao,
  IOpcoesRemocao,
  TreinamentoRemocaoService
} from '../services/TreinamentoRemocaoService';

import {
  IImpactoRemocaoModulo,
  ModuloRemocaoService
} from '../services/ModuloRemocaoService';

import {
  IModuloAdmin
} from '../services/ModuloAdminService';

import {
  AtribuicaoAreaService
} from '../services/AtribuicaoAreaService';
import styles from './PortalTreinamentos.module.scss';
import { IPortalTreinamentosProps } from './IPortalTreinamentosProps';
import logoDgt from '../assets/logo-dgt.png';
import { DataverseService, IDataverseRecord } from '../services/DataverseService';
import { UsuarioService } from '../services/UsuarioService';
import { TrilhaService } from '../services/TrilhaService';
import PortalRouter from './PortalRouter';
import { Pagina } from '../constants/routes';
import { descreverPerfil, podeAdministrarAcessos } from '../services/AutorizacaoService';
import { calcularResumoConformidade, IItemConformidade } from '../services/ConformidadeService';
import { areaNoEscopo, areasCatalogo, montarEscopoPessoas, noEscopoDeConteudo, pessoaNoEscopo } from '../utils/regrasAcesso';
import { podeAcessarRota } from '../services/RoutePermissionService';
import {
  obterModuloPagina,
  paginaEhTreinamentos,
  paginaEhDocumentos,
  paginaEhProcessos,
  paginaEhLicitacoes,
  paginaEhArquitetura
} from '../constants/moduleRoutes';
import { FEATURE_FLAGS } from '../constants/featureFlags';
import {
  diagnosticarErro
} from '../utils/diagnosticoDataverse';
import ModuloCabecalho, {
  CABECALHOS_MODULO
} from './layout/ModuloCabecalho';
import { ITreinamento, IHistorico, ICertificado } from '../models/Treinamento';
import { IDocumento, IDocumentoRevisao } from '../models/Documento';
import { DocumentoService } from '../services/DocumentoService';
import { DocumentoWorkflowService } from '../services/DocumentoWorkflowService';
import { IPublicarRevisao, IResultadoPublicacaoRevisao } from '../services/RevisaoDocumentoAdminService';
import { IColaborador } from '../models/Usuario';
import { ITrilha } from '../models/Trilha';
import { useModulos } from '../hooks/useModulos';
import { ProgressoTreinamentoService } from '../services/ProgressoTreinamentoService';
import { CertificadoService } from '../services/CertificadoService';
import { criarEnviarParaIaDataverse } from '../services/ia/enviarParaIaDataverse';
import { TreinamentoRevisaoService, revisaoNaData } from '../services/TreinamentoRevisaoService';
import { useModuloExecucao, IPerguntaRapidaExecucao } from '../hooks/useModuloExecucao';
import { IModuloTreinamento, StatusUsuarioModulo } from '../models/Modulo';
import { useUsuario } from '../hooks/useUsuario';
import { useAvaliacao } from '../hooks/useAvaliacao';
import {
  IEditarTreinamento,
  INovoTreinamento,
  ITreinamentoAdmin
} from '../services/TreinamentoAdminService';
import { useGestaoTreinamentos } from '../hooks/useGestaoTreinamentos';
import { useGestaoTrilhas } from '../hooks/useGestaoTrilhas';
import { useGestaoModulos } from '../hooks/useGestaoModulos';
import { useGestaoModuloConteudos } from '../hooks/useGestaoModuloConteudos';
import { useGestaoAvaliacoes } from '../hooks/useGestaoAvaliacoes';
import { useGestaoAtribuicoes } from '../hooks/useGestaoAtribuicoes';
import { useRevisaoDocumento } from '../hooks/useRevisaoDocumento';
import { useAutorizacao } from '../hooks/useAutorizacao';
import { useGestaoDocumentos } from '../hooks/useGestaoDocumentos';

import { useDocumentoTreinamentos } from '../hooks/useDocumentoTreinamentos';
import { useGestaoAreas } from '../hooks/useGestaoAreas';
import { useConformidade } from '../hooks/useConformidade';
import { obterMenuTreinamento, obterMenuDocumentos, obterMenuLicitacoes, obterMenuArquitetura } from '../services/MenuPermissionService';
import { IModuloImportJson, ImportacaoJsonEtapasService } from '../services/ImportacaoJsonEtapasService';
import { SharePointDocumentoService } from '../services/sharepoint/SharePointDocumentoService';
import { useCalendarEvents } from '../hooks/useCalendarEvents';
import { TreinamentoDocumentoControleService } from '../services/TreinamentoDocumentoControleService';
import { CONTROLE_DOCUMENTAL, controleDocumentalHabilitado } from '../constants/controleDocumental';
import { IAmbiente, IEdicaoAmbiente } from '../models/Ambiente';
import { AmbienteService, ambienteLiberado, podeCriarAmbiente, registrarAmbientesNoPortal } from '../services/ambientes/AmbienteService';
import { solicitarAberturaRegistro } from '../services/ambientes/aberturaRegistro';
import { solicitarAberturaContratos } from '../services/contratos/aberturaContratos';
import { moduloLiberado } from '../utils/modulosPortal';
import { IntegracaoEntradaService } from '../services/integracoes/IntegracaoEntradaService';
import { solicitarAberturaProcesso as abrirProcessoNoEditor } from '../services/processos/ProcessoService';
import AmbienteFormModal from '../pages/Ambientes/AmbienteFormModal';
import ImportarPacoteModal from '../pages/Processos/ImportarPacoteModal';
import ExcluirAmbienteModal from '../pages/Ambientes/ExcluirAmbienteModal';

type DataverseRecord =
  IDataverseRecord;

// ============================================================
// IMAGENS PADRÃO
// ============================================================

const imagensPadraoTreinamento:
  string[] = [

    'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=900&q=80',

    'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=900&q=80',

    'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=900&q=80',

    'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=900&q=80'
  ];

// ============================================================
// UTILITÁRIOS
// ============================================================

const obterTexto = (
  r: DataverseRecord,
  chaves: string[],
  padrao = ''
): string => {

  for (const chave of chaves) {

    const valor =
      r[chave];

    if (
      valor !== undefined &&
      valor !== null &&
      String(valor).trim() !== ''
    ) {
      return String(valor);
    }
  }

  return padrao;
};

const obterNumero = (
  r: DataverseRecord,
  chaves: string[],
  padrao = 0
): number => {

  for (const chave of chaves) {

    const valor =
      r[chave];

    if (
      valor !== undefined &&
      valor !== null &&
      valor !== ''
    ) {

      const numero =
        Number(valor);

      if (
        !Number.isNaN(numero)
      ) {
        return numero;
      }
    }
  }

  return padrao;
};

const obterBooleano = (
  r: DataverseRecord,
  chaves: string[],
  padrao = true
): boolean => {

  for (const chave of chaves) {

    const valor =
      r[chave];

    if (
      typeof valor === 'boolean'
    ) {
      return valor;
    }

    if (
      valor === 1 ||
      valor === '1' ||
      valor === 'true'
    ) {
      return true;
    }

    if (
      valor === 0 ||
      valor === '0' ||
      valor === 'false'
    ) {
      return false;
    }
  }

  return padrao;
};

const obterFormatado = (
  r: DataverseRecord,
  chave: string
): string =>

  obterTexto(
    r,
    [
      `${chave}@OData.Community.Display.V1.FormattedValue`
    ],
    ''
  );

const normalizarStatus = (
  valor: string,
  liberado = true
): ITreinamento['status'] => {

  const status =
    valor
      .toLowerCase()
      .normalize('NFD')
      .replace(
        /[\u0300-\u036f]/g,
        ''
      )
      .trim();

  if (
    status.includes('conclu') ||
    status.includes('aprov')
  ) {
    return 'Concluído';
  }

  if (
    status.includes('reprov')
  ) {
    return 'Reprovado';
  }

  if (
    status.includes('venc')
  ) {
    return 'Vencido';
  }

  if (
    status.includes('cancel')
  ) {
    return 'Cancelado';
  }

  if (
    status.includes('andamento') ||
    status.includes('iniciado')
  ) {
    return 'Em andamento';
  }

  if (
    status.includes('bloque') ||
    !liberado
  ) {
    return 'Bloqueado';
  }

  return 'Disponível';
};

const formatarData = (
  valor: string
): string => {

  if (!valor) {
    return '-';
  }

  const data =
    new Date(valor);

  return Number.isNaN(
    data.getTime()
  )
    ? valor
    : data.toLocaleDateString(
      'pt-BR'
    );
};

// ============================================================
// COMPONENTE
// ============================================================

const PortalTreinamentos:
  React.FC<IPortalTreinamentosProps> = ({

    userName,
    userEmail,
    siteUrl,
    spHttpClient,
    dataverseClient,
    dataverseApiUrl,
    graphClient

  }) => {

    // ==========================================================
    // ESTADOS
    // ==========================================================

    // Menu lateral recolhido (só ícones). A preferência fica
    // guardada no navegador do usuário.
    const CHAVE_MENU_RECOLHIDO = 'dgtPortal.menuRecolhido';

    const [
      menuRecolhido,
      setMenuRecolhido
    ] =
      React.useState<boolean>(() => {
        try {
          return window.localStorage.getItem(CHAVE_MENU_RECOLHIDO) === '1';
        } catch {
          return false;
        }
      });

    React.useEffect(() => {
      try {
        window.localStorage.setItem(CHAVE_MENU_RECOLHIDO, menuRecolhido ? '1' : '0');
      } catch {
        // Navegador sem armazenamento: apenas não lembra a preferência.
      }
    }, [menuRecolhido]);

    const [
      paginaAtual,
      setPaginaAtual
    ] =
      React.useState<Pagina>(
        'inicio'
      );
    const [
      fluxoCriacaoTreinamentoId,
      setFluxoCriacaoTreinamentoId
    ] =
      React.useState('');

    const [
      treinamentoSelecionado,
      setTreinamentoSelecionado
    ] =
      React.useState<
        ITreinamento | null
      >(null);
    const [
      moduloSelecionadoExecucao,
      setModuloSelecionadoExecucao
    ] =
      React.useState<
        IModuloTreinamento | undefined
      >(
        undefined
      );

    // Módulo já concluído aberto para revisão: o colaborador
    // relê o conteúdo e refaz as verificações sem gravar nada.
    const [
      moduloEmRevisao,
      setModuloEmRevisao
    ] =
      React.useState(
        false
      );

    // Muda a cada abertura/"Refazer" para reiniciar a tela do
    // módulo (respostas marcadas voltam ao zero).
    const [
      versaoModuloExecucao,
      setVersaoModuloExecucao
    ] =
      React.useState(
        0
      );

    const [
      carregandoDataverse,
      setCarregandoDataverse
    ] =
      React.useState(true);

    const [
      erroDataverse,
      setErroDataverse
    ] =
      React.useState('');

    const [
      conectadoDataverse,
      setConectadoDataverse
    ] =
      React.useState(false);

    const [
      meusTreinamentos,
      setMeusTreinamentos
    ] =
      React.useState<
        ITreinamento[]
      >([]);

    const [
      historico,
      setHistorico
    ] =
      React.useState<
        IHistorico[]
      >([]);

    const [
      certificados,
      setCertificados
    ] =
      React.useState<
        ICertificado[]
      >([]);

    const [
      trilhasUsuario,
      setTrilhasUsuario
    ] =
      React.useState<
        ITrilha[]
      >([]);

    const [
      colaboradores,
      setColaboradores
    ] =
      React.useState<
        IColaborador[]
      >([]);

    const [
      iniciandoTreinamento,
      setIniciandoTreinamento
    ] =
      React.useState(false);

    const [
      erroExecucaoTreinamento,
      setErroExecucaoTreinamento
    ] =
      React.useState('');

    const [
      documentos,
      setDocumentos
    ] =
      React.useState<
        IDocumento[]
      >([]);

    const [
      documentoSelecionado,
      setDocumentoSelecionado
    ] =
      React.useState<
        IDocumento | undefined
      >(undefined);

    const [
      revisoesDocumento,
      setRevisoesDocumento
    ] =
      React.useState<
        IDocumentoRevisao[]
      >([]);

    const [
      carregandoRevisoes,
      setCarregandoRevisoes
    ] =
      React.useState(false);

    const [
      erroRevisoes,
      setErroRevisoes
    ] =
      React.useState('');


    // ==========================================================
    // SERVICES
    // ==========================================================

    const dataverseService =
      React.useMemo(
        () =>
          new DataverseService(
            dataverseClient,
            dataverseApiUrl
          ),
        [
          dataverseClient,
          dataverseApiUrl
        ]
      );

    // ==========================================================
    // AMBIENTES DINÂMICOS (+ Adicionar ambiente)
    //
    // Lidos de dgt_ambiente ao abrir o portal. Os ativos entram no
    // registro de módulos (amb:<chave>), por isso aparecem no menu e em
    // Usuários e acessos como os módulos fixos. Sem as tabelas, a lista
    // fica vazia e o portal funciona como antes.
    // ==========================================================

    const ambienteService =
      React.useMemo(
        () => new AmbienteService(dataverseService),
        [dataverseService]
      );

    const [ambientes, setAmbientes] =
      React.useState<IAmbiente[]>([]);

    const [ambientesDisponivel, setAmbientesDisponivel] =
      React.useState<boolean>(false);

    const [avisoAmbientes, setAvisoAmbientes] =
      React.useState<string>('');

    const [ambienteAtualChave, setAmbienteAtualChave] =
      React.useState<string>('');

    // undefined = fechado; { ambiente: undefined } = novo.
    const [formAmbiente, setFormAmbiente] =
      React.useState<{ ambiente?: IAmbiente } | undefined>(undefined);

    const [processandoAmbiente, setProcessandoAmbiente] =
      React.useState<boolean>(false);

    // Importar pacote JSON (atalho do "+ Adicionar ambiente").
    const [importarPacoteAberto, setImportarPacoteAberto] =
      React.useState<boolean>(false);

    const [ambienteImportadoChave, setAmbienteImportadoChave] =
      React.useState<string>('');

    // Exclusão de ambiente desativado (aberta pelo "+ Adicionar ambiente").
    const [ambienteParaExcluir, setAmbienteParaExcluir] =
      React.useState<IAmbiente | undefined>(undefined);

    const aplicarAmbientes =
      React.useCallback(
        (lista: IAmbiente[]): void => {
          registrarAmbientesNoPortal(lista);
          setAmbientes(lista);
        },
        []
      );

    const carregarAmbientes =
      React.useCallback(
        async (): Promise<void> => {
          const resultado = await ambienteService.listar();
          setAmbientesDisponivel(resultado.disponivel);
          setAvisoAmbientes(resultado.aviso);
          if (resultado.aviso) {
            console.warn('[Ambientes]', resultado.aviso);
          }
          aplicarAmbientes(resultado.ambientes);
        },
        [ambienteService, aplicarAmbientes]
      );

    React.useEffect(
      () => {
        carregarAmbientes().catch(erro => console.error('[Ambientes]', erro));
      },
      [carregarAmbientes]
    );

    const ambienteAtual =
      ambientes.filter(item => item.ativo && item.chave === ambienteAtualChave)[0];

    const salvarAmbiente =
      async (dados: IEdicaoAmbiente): Promise<string[]> => {

        const original =
          formAmbiente ? formAmbiente.ambiente : undefined;

        setProcessandoAmbiente(true);

        try {
          const resultado =
            original
              ? await ambienteService.atualizar(original, dados, ambientes)
              : await ambienteService.criar(dados, ambientes);

          if (!resultado.ok || !resultado.ambiente) {
            return resultado.erros;
          }

          const gravado = resultado.ambiente;

          const lista =
            (original
              ? ambientes.map(item => (item.id === gravado.id ? gravado : item))
              : ambientes.concat(gravado))
              .slice()
              .sort((x, y) => x.ordem - y.ordem || x.nome.localeCompare(y.nome));

          aplicarAmbientes(lista);
          setFormAmbiente(undefined);

          if (gravado.ativo) {
            // Novo (ou editado): abre o ambiente; o Administrador
            // segue para a aba Configuração e desenha o fluxo.
            setAmbienteAtualChave(gravado.chave);
            setPaginaAtual('ambiente');
            window.scrollTo(0, 0);
          } else if (ambienteAtualChave === gravado.chave) {
            setPaginaAtual('inicio');
          }

          return [];
        } catch (erro) {
          return [erro instanceof Error ? erro.message : String(erro)];
        } finally {
          setProcessandoAmbiente(false);
        }
      };

    // Atribuição por área (regras dgt_treinamentoarea).
    const atribuicaoAreaService =
      React.useMemo(
        () =>
          new AtribuicaoAreaService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    // Histórico do treinamento (somente leitura).
    const treinamentoHistoricoService =
      React.useMemo(
        () =>
          new TreinamentoHistoricoService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    const carregarHistoricoTreinamento =
      React.useCallback(
        (
          treinamentoId:
            string
        ): Promise<IEventoTreinamento[]> =>
          treinamentoHistoricoService
            .listar(
              treinamentoId
            ),
        [
          treinamentoHistoricoService
        ]
      );

    const usuarioService =
      React.useMemo(
        () =>
          new UsuarioService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    const trilhaService =
      React.useMemo(
        () =>
          new TrilhaService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    const documentoService =
      React.useMemo(
        () =>
          new DocumentoService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    // Usado pela tela de detalhe do documento (colaborador/gestor) para
    // as transições Elaboração → Revisão → Aprovação, sem depender do
    // hook de administração (que atualiza uma lista de revisões diferente).
    const documentoWorkflowService =
      React.useMemo(
        () =>
          new DocumentoWorkflowService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );


    const sharePointDocumentoService =
      React.useMemo(
        () =>
          new SharePointDocumentoService(
            spHttpClient,
            siteUrl
          ),
        [
          spHttpClient,
          siteUrl
        ]
      );
    const importacaoJsonEtapasService =
      React.useMemo(
        () =>
          new ImportacaoJsonEtapasService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );


    // ==========================================================
    // HOOKS
    // ==========================================================

    const usuario =
      useUsuario(
        userName,
        userEmail,
        siteUrl
      );

    const modulos =
      useModulos(
        dataverseService
      );
    const moduloExecucao =
      useModuloExecucao(
        dataverseService
      );

    const avaliacao =
      useAvaliacao(
        dataverseService
      );

    // IA das licitações: Claude via Custom API do Dataverse
    // (a chave fica no plugin, nunca no portal).
    const enviarParaIa =
      React.useMemo(
        () =>
          criarEnviarParaIaDataverse(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    const gestaoTreinamentos =
      useGestaoTreinamentos(
        dataverseService
      );

    const gestaoTrilhas =
      useGestaoTrilhas(
        dataverseService
      );


    const gestaoModulos =
      useGestaoModulos(
        dataverseService
      );

    const gestaoModuloConteudos =
      useGestaoModuloConteudos(
        dataverseService
      );

    const gestaoAvaliacoes =
      useGestaoAvaliacoes(
        dataverseService
      );

    const gestaoAtribuicoes =
      useGestaoAtribuicoes(
        dataverseService
      );

    const gestaoDocumentos =
      useGestaoDocumentos(
        dataverseService,
        sharePointDocumentoService
      );


    const documentoTreinamentos =
      useDocumentoTreinamentos(
        dataverseService
      );
    const gestaoAreas =
      useGestaoAreas(
        dataverseService
      );

    const revisaoDocumento =
      useRevisaoDocumento(
        dataverseService
      );

    const autorizacao =
      useAutorizacao(
        dataverseService,
        userEmail
      );

    // ==========================================================
    // INTEGRAÇÕES (conector): link direto e recebimentos
    // ==========================================================
    // ?ambiente=<chave>&registro=<id> abre o registro (ex.: botão do
    // CRM). Os recebimentos pendentes dos ambientes liberados viram
    // registros enquanto o portal está aberto (a cada 5 minutos).
    // Ver docs/integracoes-conector.md.
    // ==========================================================

    const linkDiretoUsado =
      React.useRef(false);

    React.useEffect(
      () => {
        const contexto = autorizacao.contexto;
        if (linkDiretoUsado.current || !contexto || ambientes.length === 0) {
          return;
        }
        linkDiretoUsado.current = true;
        const parametros = new URLSearchParams(window.location.search);
        const chave = (parametros.get('ambiente') || '').trim();
        const registro = (parametros.get('registro') || '').trim();
        const ambiente = ambientes.filter(item => item.ativo && item.chave === chave)[0];
        if (!chave || !ambiente || !ambienteLiberado(contexto, ambiente)) {
          return;
        }
        if (registro) {
          solicitarAberturaRegistro(chave, registro);
        }
        setAmbienteAtualChave(chave);
        setPaginaAtual('ambiente');
      },
      [autorizacao.contexto, ambientes]
    );

    // ?pagina=contratos&contrato=<código> (e-mail do aviso D-70 dos
    // Contratos): abre a página e o detalhe do contrato. Só com o módulo
    // "contratos" liberado; uso único por carga; não mexe no link de
    // ambientes acima.
    const linkContratosUsado =
      React.useRef(false);

    React.useEffect(
      () => {
        const contexto = autorizacao.contexto;
        if (linkContratosUsado.current || !contexto) {
          return;
        }
        linkContratosUsado.current = true;
        const parametros = new URLSearchParams(window.location.search);
        if ((parametros.get('pagina') || '').trim() !== 'contratos' ||
          !moduloLiberado(contexto.perfil, contexto.modulosPermitidos, 'contratos')) {
          return;
        }
        const codigo = (parametros.get('contrato') || '').trim();
        if (codigo) {
          solicitarAberturaContratos({ contrato: codigo });
        }
        setPaginaAtual('contratos');
      },
      [autorizacao.contexto]
    );

    React.useEffect(
      () => {
        const contexto = autorizacao.contexto;
        if (!contexto || ambientes.length === 0) {
          return undefined;
        }
        const liberados = ambientes.filter(item => item.ativo && ambienteLiberado(contexto, item));
        const servicoEntradas = new IntegracaoEntradaService(dataverseService);
        const executar = (): void => {
          servicoEntradas
            .processarPendentes(contexto, liberados)
            .then(resumo => {
              if (resumo.processados.length > 0) {
                console.info('[Integrações] Registros recebidos:', resumo.processados.map(item => item.codigo).join(', '));
              }
            })
            .catch(() => undefined);
        };
        executar();
        const intervalo = window.setInterval(executar, 5 * 60 * 1000);
        return () => window.clearInterval(intervalo);
      },
      [autorizacao.contexto, ambientes, dataverseService]
    );

    const conformidade =
      useConformidade(
        dataverseService
      );

    // ==========================================================
    // RECORTE DE PESSOAS PELAS ÁREAS DO USUÁRIO
    // ==========================================================
    // Gestor e Editor de área veem e atribuem apenas para pessoas
    // das suas áreas (Administrador e Gestor/Editor global: todos).
    // Regra em utils/regrasAcesso.ts.
    // ==========================================================

    const escopoPessoas =
      React.useMemo(
        () =>
          montarEscopoPessoas(
            autorizacao.contexto?.escopoAreas,
            gestaoAreas.usuariosAreas
          ),
        [
          autorizacao.contexto,
          gestaoAreas.usuariosAreas
        ]
      );

    const conformidadeVisivel =
      React.useMemo(
        () => {

          type AreasUsuario = NonNullable<IItemConformidade['areas']>;
          const porUsuario = new Map<string, AreasUsuario>();
          const porEmail = new Map<string, AreasUsuario>();
          const escopoAreas = autorizacao.contexto?.escopoAreas;

          gestaoAreas.usuariosAreas.forEach(vinculo => {
            if (!vinculo.ativo || !vinculo.areaId || !areaNoEscopo(escopoAreas, vinculo.areaId)) {
              return;
            }

            const area = { id: vinculo.areaId.toLowerCase(), nome: vinculo.areaNome };
            const usuarioId = vinculo.usuarioId.toLowerCase();
            const email = vinculo.usuarioEmail.trim().toLowerCase();

            const areasUsuario = porUsuario.get(usuarioId) || [];
            areasUsuario.push(area);
            porUsuario.set(usuarioId, areasUsuario);

            if (email) {
              const areasEmail = porEmail.get(email) || [];
              areasEmail.push(area);
              porEmail.set(email, areasEmail);
            }
          });

          const itens = conformidade.itens
            .filter(item => pessoaNoEscopo(escopoPessoas, {
              id: item.usuarioId,
              nome: item.usuario,
              email: item.usuarioEmail || item.usuario
            }))
            .map(item => {
              const email = (item.usuarioEmail || item.usuario).trim().toLowerCase();
              const vinculos = item.usuarioId
                ? porUsuario.get(item.usuarioId.toLowerCase())
                : porEmail.get(email);
              const areas = Array.from(new Map((vinculos || []).map(area => [area.id, area])).values());
              areas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
              return { ...item, areas };
            });

          return {
            itens,
            resumo: escopoPessoas ? calcularResumoConformidade(itens) : conformidade.resumo
          };
        },
        [
          autorizacao.contexto?.escopoAreas,
          gestaoAreas.usuariosAreas,
          escopoPessoas,
          conformidade.itens,
          conformidade.resumo
        ]
      );

    const calendario =
      useCalendarEvents(
        graphClient,
        15
      );
    const perfilExibicao =
      autorizacao.contexto
        ? descreverPerfil(autorizacao.contexto)
        : 'Colaborador';

    // Menu do nome do usuário (Meu perfil, Usuários e acessos...).
    const [telaCheia, setTelaCheia] = React.useState(true);

    const [menuUsuarioAberto, setMenuUsuarioAberto] =
      React.useState<boolean>(false);

    // Administrar IA (chave, preços, limites e áreas) — menu do usuário.
    const [administrandoIa, setAdministrandoIa] =
      React.useState<boolean>(false);

    const [administrandoIntegracoes, setAdministrandoIntegracoes] =
      React.useState<boolean>(false);

    const menuUsuarioRef =
      React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
      if (!menuUsuarioAberto) {
        return undefined;
      }
      const fechar = (evento: MouseEvent): void => {
        if (menuUsuarioRef.current && !menuUsuarioRef.current.contains(evento.target as Node)) {
          setMenuUsuarioAberto(false);
        }
      };
      const tecla = (evento: KeyboardEvent): void => {
        if (evento.key === 'Escape') {
          setMenuUsuarioAberto(false);
        }
      };
      document.addEventListener('mousedown', fechar);
      document.addEventListener('keydown', tecla);
      return () => {
        document.removeEventListener('mousedown', fechar);
        document.removeEventListener('keydown', tecla);
      };
    }, [menuUsuarioAberto]);

    // ==========================================================
    // CARREGAR PORTAL
    // ==========================================================

    React.useEffect(() => {

      const carregar =
        async (): Promise<void> => {

          setCarregandoDataverse(
            true
          );

          setErroDataverse('');

          try {

            // ==================================================
            // TREINAMENTOS + ATRIBUIÇÕES
            // ==================================================

            const [
              dadosTreinamentos,
              dadosAtribuicoes
            ] =
              await Promise.all([
                dataverseService
                  .getTreinamentos(),

                dataverseService
                  .getUsuarioTreinamentos()
              ]);

            // ==================================================
            // CATÁLOGO
            // ==================================================

            // Catálogo completo (inclusive treinamentos desativados):
            // usado para identificar as atribuições e montar
            // histórico/certificados com nome, código e carga corretos.
            const catalogoCompleto:
              ITreinamento[] =
              dadosTreinamentos
                .map(
                  (
                    r,
                    indice
                  ) => {

                    const minutos =
                      obterNumero(
                        r,
                        [
                          'dgt_cargahorariamin'
                        ],
                        0
                      );

                    const carga =
                      minutos >= 60
                        ? (
                          minutos %
                            60 ===
                            0
                            ? `${minutos / 60}h`
                            : `${Math.floor(
                              minutos /
                              60
                            )}h ${minutos % 60}min`
                        )
                        : (
                          minutos > 0
                            ? `${minutos}min`
                            : 'Carga horária não informada'
                        );

                    const validade =
                      obterNumero(
                        r,
                        [
                          'dgt_validademeses'
                        ],
                        0
                      );

                    const notaMinima =
                      obterNumero(
                        r,
                        [
                          'dgt_notaminima'
                        ],
                        0
                      );

                    const imagemUrl =
                      obterTexto(
                        r,
                        [
                          'dgt_imagemurl'
                        ],
                        ''
                      );

                    return {

                      id:
                        obterTexto(
                          r,
                          [
                            'dgt_treinamentoid'
                          ],
                          `treinamento-${indice}`
                        ),

                      nome:
                        obterTexto(
                          r,
                          [
                            'dgt_nome',
                            'dgt_name'
                          ],
                          'Treinamento'
                        ),

                      codigo:
                        obterTexto(
                          r,
                          [
                            'dgt_codigo'
                          ],
                          ''
                        ),

                      descricao:
                        obterTexto(
                          r,
                          [
                            'dgt_descricao'
                          ],
                          ''
                        ),

                      status: 'Disponível' as ITreinamento['status'],

                      progresso:
                        0,

                      cargaHoraria:
                        carga,

                      validadeMeses:
                        validade > 0
                          ? validade
                          : undefined,

                      notaMinima:
                        notaMinima,

                      cargaHorariaMin:
                        minutos,

                      ativo:
                        obterBooleano(
                          r,
                          [
                            'dgt_ativo'
                          ],
                          true
                        ),

                      imagem:
                        imagemUrl ||
                        imagensPadraoTreinamento[
                        indice %
                        imagensPadraoTreinamento.length
                        ],

                      imagemUrl:
                        imagemUrl
                    };
                  }
                );

            // Catálogo de treinamentos ativos (comportamento anterior).
            const catalogo:
              ITreinamento[] =
              catalogoCompleto
                .filter(
                  item =>
                    item.ativo
                );

            // ==================================================
            // ATRIBUIÇÕES DO USUÁRIO LOGADO
            // ==================================================

            const email =
              userEmail
                .trim()
                .toLowerCase();

            const nome =
              userName
                .trim()
                .toLowerCase();

            // Atribuições desativadas (dgt_ativo = Não) ficam fora
            // da tela: é assim que se corrige uma duplicidade sem
            // apagar o histórico.
            const atribuicoes =
              dadosAtribuicoes.filter(
                r => {

                  if (
                    r.dgt_ativo ===
                    false
                  ) {
                    return false;
                  }

                  const emailRegistro =
                    obterTexto(
                      r,
                      [
                        'dgt_usuarioemail',
                        'dgt_email'
                      ],
                      ''
                    )
                      .trim()
                      .toLowerCase();

                  const usuarioRegistro =
                    obterTexto(
                      r,
                      [
                        '_dgt_usuario_value@OData.Community.Display.V1.FormattedValue',
                        'dgt_usuario'
                      ],
                      ''
                    )
                      .trim()
                      .toLowerCase();

                  return (
                    emailRegistro ===
                    email ||
                    usuarioRegistro ===
                    nome ||
                    usuarioRegistro ===
                    email
                  );
                }
              );

            // ==================================================
            // TREINAMENTOS DO USUÁRIO
            // ==================================================

            const treinamentosUsuario:
              ITreinamento[] =
              atribuicoes.map(
                (
                  a,
                  indice
                ) => {

                  const lookup =
                    obterTexto(
                      a,
                      [
                        '_dgt_treinamento_value'
                      ],
                      ''
                    )
                      .replace(
                        /[{}]/g,
                        ''
                      )
                      .toLowerCase();

                  const nomeLookup =
                    obterTexto(
                      a,
                      [
                        '_dgt_treinamento_value@OData.Community.Display.V1.FormattedValue'
                      ],
                      ''
                    );

                  const item =
                    catalogoCompleto.find(
                      t =>
                        t.id
                          .replace(
                            /[{}]/g,
                            ''
                          )
                          .toLowerCase() ===
                        lookup
                    ) ||
                    catalogoCompleto.find(
                      t =>
                        t.nome
                          .trim()
                          .toLowerCase() ===
                        nomeLookup
                          .trim()
                          .toLowerCase()
                    );

                  const liberado =
                    obterBooleano(
                      a,
                      [
                        'dgt_liberado'
                      ],
                      true
                    );

                  const status =
                    normalizarStatus(
                      obterFormatado(
                        a,
                        'dgt_status'
                      ) ||
                      obterTexto(
                        a,
                        [
                          'dgt_status'
                        ],
                        ''
                      ),
                      liberado
                    );

                  return {

                    id:
                      item?.id ||
                      lookup ||
                      `atribuicao-${indice}`,

                    usuarioTreinamentoId:
                      obterTexto(
                        a,
                        [
                          'dgt_usuariotreinamentoid'
                        ],
                        ''
                      ),

                    nome:
                      item?.nome ||
                      nomeLookup ||
                      'Treinamento',

                    codigo:
                      item?.codigo ||
                      '',

                    descricao:
                      item?.descricao ||
                      '',

                    status,

                    // Valor provisório: o percentual real (pelos
                    // módulos concluídos) é aplicado logo abaixo,
                    // em "PROGRESSO REAL". Antes era fixo em 50%.
                    progresso:
                      status ===
                        'Concluído'
                        ? 100
                        : 0,

                    cargaHoraria:
                      item?.cargaHoraria ||
                      '-',

                    validadeMeses:
                      item
                        ?.validadeMeses,

                    notaMinima:
                      item
                        ?.notaMinima,

                    cargaHorariaMin:
                      item
                        ?.cargaHorariaMin,

                    ativo:
                      item?.ativo ??
                      true,

                    imagem:
                      item?.imagem ||
                      imagensPadraoTreinamento[
                      indice %
                      imagensPadraoTreinamento.length
                      ],

                    imagemUrl:
                      item?.imagemUrl,

                    // Revisão em que foi treinado (gravada na
                    // conclusão) e data de conclusão — a revisão
                    // vigente é preenchida logo abaixo.
                    revisaoTreinada:
                      obterTexto(
                        a,
                        [
                          'dgt_revisaotreinada'
                        ],
                        ''
                      ) || undefined,

                    dataConclusaoIso:
                      obterTexto(
                        a,
                        [
                          'dgt_dataconclusao'
                        ],
                        ''
                      ) || undefined
                  };
                }
              );

            // ==================================================
            // HISTÓRICO
            // ==================================================

            const historicoUsuario:
              IHistorico[] =
              atribuicoes.map(
                (
                  a,
                  indice
                ) => {

                  const lookup =
                    obterTexto(
                      a,
                      [
                        '_dgt_treinamento_value'
                      ],
                      ''
                    )
                      .replace(
                        /[{}]/g,
                        ''
                      )
                      .toLowerCase();

                  const item =
                    catalogoCompleto.find(
                      t =>
                        t.id
                          .replace(
                            /[{}]/g,
                            ''
                          )
                          .toLowerCase() ===
                        lookup
                    );

                  const nota =
                    obterNumero(
                      a,
                      [
                        'dgt_nota'
                      ],
                      -1
                    );

                  return {

                    id:
                      obterTexto(
                        a,
                        [
                          'dgt_usuariotreinamentoid'
                        ],
                        `historico-${indice}`
                      ),

                    treinamento:
                      item?.nome ||
                      obterTexto(
                        a,
                        [
                          '_dgt_treinamento_value@OData.Community.Display.V1.FormattedValue'
                        ],
                        'Treinamento'
                      ),

                    trilha:
                      obterTexto(
                        a,
                        [
                          '_dgt_trilha_value@OData.Community.Display.V1.FormattedValue'
                        ],
                        '-'
                      ),

                    status:
                      normalizarStatus(
                        obterFormatado(
                          a,
                          'dgt_status'
                        ) ||
                        obterTexto(
                          a,
                          [
                            'dgt_status'
                          ],
                          ''
                        ),

                        obterBooleano(
                          a,
                          [
                            'dgt_liberado'
                          ],
                          true
                        )
                      ),

                    conclusao:
                      formatarData(
                        obterTexto(
                          a,
                          [
                            'dgt_dataconclusao'
                          ],
                          ''
                        )
                      ),

                    nota:
                      nota >= 0
                        ? `${nota}%`
                        : '-',

                    validade:
                      formatarData(
                        obterTexto(
                          a,
                          [
                            'dgt_datavalidade'
                          ],
                          ''
                        )
                      )
                  };
                }
              );

            // ==================================================
            // CERTIFICADOS
            // ==================================================

            const certificadosUsuario:
              ICertificado[] =
              treinamentosUsuario
                .filter(
                  t =>
                    t.status ===
                    'Concluído'
                )
                .map(
                  (
                    t,
                    indice
                  ) => {

                    const a =
                      atribuicoes.find(
                        x =>
                          obterTexto(
                            x,
                            [
                              'dgt_usuariotreinamentoid'
                            ],
                            ''
                          ) ===
                          t.usuarioTreinamentoId
                      );

                    return {

                      id:
                        t.usuarioTreinamentoId ||
                        `cert-${indice}`,

                      treinamentoId:
                        t.id,

                      dataConclusaoIso:
                        a
                          ? obterTexto(
                            a,
                            [
                              'dgt_dataconclusao'
                            ],
                            ''
                          )
                          : '',

                      treinamento:
                        t.nome,

                      codigo:
                        t.codigo,

                      conclusao:
                        a
                          ? formatarData(
                            obterTexto(
                              a,
                              [
                                'dgt_dataconclusao'
                              ],
                              ''
                            )
                          )
                          : '-',

                      validade:
                        a
                          ? formatarData(
                            obterTexto(
                              a,
                              [
                                'dgt_datavalidade'
                              ],
                              ''
                            )
                          )
                          : '-',

                      cargaHoraria:
                        t.cargaHoraria
                    };
                  }
                );

            // ==================================================
            // EQUIPE + TRILHAS
            // ==================================================

            const [
              dadosEquipe,
              dadosTrilhas,
              dadosDocumentos
            ] =
              await Promise.all([

                usuarioService
                  .getEquipe(),

                trilhaService
                  .carregarTrilhasUsuario(
                    atribuicoes,
                    catalogo,
                    userEmail
                  ),

                documentoService
                  .getDocumentos()
              ]);

            // ==================================================
            // ATUALIZAR ESTADO
            // ==================================================

            // ==================================================
            // PROGRESSO REAL (módulos concluídos)
            // ==================================================
            // Se a consulta falhar, os cartões ficam com 0% (ou
            // 100% se concluído) — nunca com um valor inventado.

            try {

              const progressoPorAtribuicao =
                await new ProgressoTreinamentoService(
                  dataverseService
                ).calcular(
                  treinamentosUsuario
                    .filter(
                      t =>
                        t.status !==
                        'Concluído'
                    )
                    .map(
                      t => ({
                        usuarioTreinamentoId:
                          t.usuarioTreinamentoId ||
                          '',
                        treinamentoId:
                          t.id
                      })
                    )
                );

              treinamentosUsuario.forEach(
                t => {

                  const chave =
                    (
                      t.usuarioTreinamentoId ||
                      ''
                    )
                      .replace(
                        /[{}]/g,
                        ''
                      )
                      .toLowerCase();

                  const real =
                    progressoPorAtribuicao[
                    chave
                    ];

                  if (
                    t.status !==
                    'Concluído' &&
                    real !==
                    undefined
                  ) {
                    t.progresso =
                      real;
                  }
                }
              );

            } catch (erroProgresso) {

              console.warn(
                '[Treinamentos] Não foi possível calcular o progresso pelos módulos:',
                erroProgresso
              );
            }

            // ==================================================
            // REVISÃO DO TREINAMENTO NO CARD
            // ==================================================
            // Vigente = maior revisão (Rev.00 se nunca revisado).
            // Concluído sem revisão gravada: a vigente na data da
            // conclusão (mesma regra do certificado). Se a tabela de
            // revisões não existir, o card simplesmente não mostra.

            try {

              const revisoesTreinamentos =
                await new TreinamentoRevisaoService(
                  dataverseService
                ).listarPorTreinamento(
                  treinamentosUsuario.map(
                    t => t.id
                  )
                );

              treinamentosUsuario.forEach(
                t => {

                  const lista =
                    revisoesTreinamentos[
                    t.id
                      .replace(
                        /[{}]/g,
                        ''
                      )
                      .toLowerCase()
                    ] ||
                    [];

                  t.revisaoAtual =
                    lista.length > 0
                      ? lista[0].rotulo
                      : 'Rev.00';

                  if (
                    t.status ===
                    'Concluído' &&
                    !t.revisaoTreinada
                  ) {
                    t.revisaoTreinada =
                      revisaoNaData(
                        lista,
                        t.dataConclusaoIso ||
                        ''
                      );
                  }
                }
              );

            } catch (erroRevisoesTreinamentos) {

              console.warn(
                '[Treinamentos] Revisões do treinamento indisponíveis:',
                erroRevisoesTreinamentos
              );
            }

            // Treinamento desativado: some de "Meus treinamentos"
            // (e das telas que usam esta lista). O certificado e o
            // histórico continuam, pois vêm de certificadosUsuario e
            // historicoUsuario, montados com todas as atribuições.
            setMeusTreinamentos(
              treinamentosUsuario
                .filter(
                  t =>
                    t.ativo !==
                    false
                )
            );

            setHistorico(
              historicoUsuario
            );

            // ==================================================
            // PDF DOS CERTIFICADOS (dgt_certificado + SharePoint)
            // ==================================================
            // Se falhar, a tela mostra os certificados sem o PDF
            // (com o aviso de "em geração").

            try {

              const arquivos =
                await new CertificadoService(
                  dataverseService,
                  spHttpClient,
                  siteUrl
                ).carregarPorAtribuicao(
                  certificadosUsuario.map(
                    c =>
                      c.id
                  )
                );

              certificadosUsuario.forEach(
                c => {

                  const arquivo =
                    arquivos[
                    c.id
                      .replace(
                        /[{}]/g,
                        ''
                      )
                      .toLowerCase()
                    ];

                  c.situacaoArquivo =
                    arquivo
                      ? arquivo.situacao
                      : 'gerando';

                  if (
                    arquivo
                  ) {
                    c.numero =
                      arquivo.numero;
                    c.emissao =
                      arquivo.emissao
                        ? formatarData(
                          arquivo.emissao
                        )
                        : '';
                    c.arquivoUrl =
                      arquivo.arquivoUrl;
                    c.downloadUrl =
                      arquivo.downloadUrl;
                    c.previewUrl =
                      arquivo.previewUrl;
                  }
                }
              );

            } catch (erroCertificados) {

              console.warn(
                '[Certificados] Não foi possível localizar os PDFs:',
                erroCertificados
              );
            }

            // ==================================================
            // REVISÃO DO TREINAMENTO NO CERTIFICADO (só na tela)
            // ==================================================
            // Revisão vigente na data de conclusão (Rev.00 se o
            // treinamento nunca foi revisado). Se a tabela de
            // revisões ainda não existir, o campo fica oculto.

            try {

              const revisoes =
                await new TreinamentoRevisaoService(
                  dataverseService
                ).listarPorTreinamento(
                  certificadosUsuario
                    .map(
                      c =>
                        c.treinamentoId ||
                        ''
                    )
                );

              certificadosUsuario.forEach(
                c => {

                  const lista =
                    revisoes[
                    (
                      c.treinamentoId ||
                      ''
                    )
                      .replace(
                        /[{}]/g,
                        ''
                      )
                      .toLowerCase()
                    ] ||
                    [];

                  c.revisao =
                    revisaoNaData(
                      lista,
                      c.dataConclusaoIso ||
                      ''
                    );

                  c.revisaoAtual =
                    lista.length > 0
                      ? lista[0].rotulo
                      : 'Rev.00';
                }
              );

            } catch (erroRevisoes) {

              console.warn(
                '[Certificados] Revisões do treinamento indisponíveis:',
                erroRevisoes
              );
            }

            setCertificados(
              certificadosUsuario
            );

            setColaboradores(
              dadosEquipe
            );

            setTrilhasUsuario(
              dadosTrilhas
            );
            setDocumentos(
              dadosDocumentos
            );

            setConectadoDataverse(
              true
            );

          } catch (e) {

            setConectadoDataverse(
              false
            );

            setErroDataverse(
              e instanceof Error
                ? e.message
                : 'Erro ao carregar o Dataverse.'
            );

          } finally {

            setCarregandoDataverse(
              false
            );
          }
        };

      carregar().catch(
        (
          error: unknown
        ) => {

          console.error(
            'Erro ao carregar dados do portal:',
            error
          );
        }
      );

    }, [
      dataverseService,
      usuarioService,
      trilhaService,
      documentoService,
      userEmail,
      userName
    ]);

    // ==========================================================
    // SALVAR NOVO TREINAMENTO
    // ==========================================================

    // Controle documental: cada treinamento é controlado por um
    // documento (mesmo código, tipo TRN) que segue o fluxo do processo
    // de treinamentos. Ver constants/controleDocumental.ts.
    const controleDocumentalService =
      React.useMemo(
        () =>
          controleDocumentalHabilitado()
            ? new TreinamentoDocumentoControleService(
              dataverseService
            )
            : undefined,
        [
          dataverseService
        ]
      );

    // Editor por área só vê (e mantém) os treinamentos das áreas em
    // que é Editor. Admin/Editor global: todos. (Memorizado: evita
    // recarregar as telas que dependem da lista a cada render.)
    const treinamentosNoEscopo =
      React.useMemo(
        () =>
          gestaoTreinamentos.treinamentos.filter(
            treinamento =>
              noEscopoDeConteudo(
                autorizacao.contexto?.areasConteudo,
                treinamento.areaId
              )
          ),
        [
          gestaoTreinamentos.treinamentos,
          autorizacao.contexto
        ]
      );

    // Catálogo: Gestor vê só os treinamentos das áreas dele (sem isso
    // ele não sabe quais cursos existem na área). Admin/Editor global:
    // todos.
    const escopoCatalogo =
      React.useMemo(
        () =>
          areasCatalogo(
            autorizacao.contexto
          ),
        [
          autorizacao.contexto
        ]
      );

    const treinamentosCatalogo =
      React.useMemo(
        () =>
          gestaoTreinamentos.treinamentos.filter(
            treinamento =>
              noEscopoDeConteudo(
                escopoCatalogo,
                treinamento.areaId
              )
          ),
        [
          gestaoTreinamentos.treinamentos,
          escopoCatalogo
        ]
      );

    // Nomes das áreas do recorte (aviso no topo do catálogo).
    const areasCatalogoNomes =
      React.useMemo(
        (): string[] => {
          if (!escopoCatalogo) {
            return [];
          }
          const nomes: string[] = [];
          (autorizacao.contexto?.vinculosArea || []).forEach(v => {
            const igual = escopoCatalogo.some(id => id.replace(/[{}]/g, '').toLowerCase() === v.areaId.replace(/[{}]/g, '').toLowerCase());
            if (igual && v.areaNome && nomes.indexOf(v.areaNome) < 0) {
              nomes.push(v.areaNome);
            }
          });
          return nomes;
        },
        [
          escopoCatalogo,
          autorizacao.contexto
        ]
      );

    // Documentos de controle dos treinamentos (tipo TRN): ficam FORA
    // do módulo Documentos — a gestão deles é feita na Gestão de
    // treinamentos (fluxo de revisão, pendências e análise).
    const ehDocumentoControle =
      (
        documento:
          IDocumento
      ): boolean =>
        controleDocumentalHabilitado() &&
        (documento.tipo || '').trim().toUpperCase() ===
        CONTROLE_DOCUMENTAL.TIPO_DOCUMENTO;

    const documentosVisiveis =
      React.useMemo(
        () =>
          documentos.filter(
            documento =>
              !ehDocumentoControle(
                documento
              )
          ),
        [
          documentos
        ]
      );

    const documentosControle =
      React.useMemo(
        () =>
          documentos.filter(
            ehDocumentoControle
          ),
        [
          documentos
        ]
      );

    const documentosAdministrativosVisiveis =
      React.useMemo(
        () =>
          gestaoDocumentos.documentos.filter(
            documento =>
              !(
                controleDocumentalHabilitado() &&
                (documento.tipo || '').trim().toUpperCase() ===
                CONTROLE_DOCUMENTAL.TIPO_DOCUMENTO
              )
          ),
        [
          gestaoDocumentos.documentos
        ]
      );

    const recarregarDocumentos =
      React.useCallback(
        async (): Promise<void> => {
          try {
            setDocumentos(
              await documentoService.getDocumentos()
            );
          } catch (error) {
            console.error(
              'Não foi possível recarregar os documentos:',
              error
            );
          }

          // Lista da Gestão (usada para sugerir o próximo código).
          try {
            await gestaoDocumentos.recarregarDocumentos();
          } catch (error) {
            console.error(error);
          }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [
          documentoService,
          gestaoDocumentos.recarregarDocumentos
        ]
      );

    // Análise do treinamento a abrir ao entrar na Gestão.
    const [
      analiseTreinamentoId,
      setAnaliseTreinamentoId
    ] =
      React.useState('');

    const salvarNovoTreinamento =
      React.useCallback(
        async (
          dados:
            INovoTreinamento
        ): Promise<void> => {

          // ======================================================
          // 0. PRÉ-REQUISITOS — todo treinamento nasce vinculado ao
          //    fluxo de treinamentos. Sem tipo TRN, sem o processo
          //    TRE-001 ou sem fluxo publicado, NADA é criado.
          // ======================================================

          if (
            controleDocumentalService
          ) {
            await controleDocumentalService
              .verificarPreRequisitos();
          }

          // ======================================================
          // 1. CRIAR TREINAMENTO
          //    Com controle documental, o treinamento nasce INATIVO:
          //    só fica ativo quando o fluxo publicar a revisão.
          // ======================================================

          const treinamentoCriado =
            await gestaoTreinamentos
              .criar(
                controleDocumentalService
                  ? {
                    ...dados,
                    ativo: false
                  }
                  : dados
              );

          if (
            !treinamentoCriado ||
            !treinamentoCriado.id
          ) {

            throw new Error(
              'O treinamento foi criado, mas não foi possível identificar o registro criado.'
            );
          }

          // ======================================================
          // 1.1 DOCUMENTO DE CONTROLE (Rev.00A em Elaboração,
          //     vinculado ao processo de treinamentos) — OBRIGATÓRIO.
          //     Se falhar, a criação é desfeita: não pode existir
          //     treinamento fora do fluxo.
          // ======================================================

          if (
            controleDocumentalService
          ) {
            try {
              const controle =
                await controleDocumentalService
                  .garantirDocumentoControle(
                    treinamentoCriado.id,
                    {
                      id:
                        autorizacao.contexto?.usuarioId ||
                        '',
                      nome:
                        autorizacao.contexto?.nome ||
                        userName
                    },
                    {
                      exigirFluxo:
                        true
                    }
                  );

              if (
                controle.avisos.length > 0
              ) {
                window.alert(
                  controle.avisos.join('\n\n')
                );
              }
            } catch (erroControle) {
              console.error(
                erroControle
              );

              try {
                await controleDocumentalService
                  .desfazerCriacao(
                    treinamentoCriado.id
                  );
              } catch (erroDesfazer) {
                console.error(
                  'Não foi possível desfazer a criação do treinamento:',
                  erroDesfazer
                );
              }

              await gestaoTreinamentos
                .carregar();

              throw new Error(
                'O treinamento NÃO foi criado: não foi possível vinculá-lo ao fluxo de treinamentos. ' +
                (
                  erroControle instanceof Error
                    ? erroControle.message
                    : ''
                )
              );
            }
          }

          // ======================================================
          // 2. GUARDAR O TREINAMENTO DO FLUXO
          // ======================================================

          setFluxoCriacaoTreinamentoId(
            treinamentoCriado.id
          );

          // ======================================================
          // 3. SELECIONAR AUTOMATICAMENTE NOS MÓDULOS
          // ======================================================

          await gestaoModulos
            .selecionarTreinamento(
              treinamentoCriado.id
            );

          // ======================================================
          // 4. AVANÇAR PARA ETAPA 2
          // ======================================================

          setPaginaAtual(
            'gestaoModulos'
          );

          window.scrollTo(
            0,
            0
          );

        },
        [
          autorizacao.contexto,
          controleDocumentalService,
          gestaoModulos,
          gestaoTreinamentos,
          userName
        ]
      );
    // ==========================================================
    // AVANÇAR FLUXO DE CRIAÇÃO PARA AVALIAÇÃO
    // ==========================================================

    const avancarFluxoTreinamentoParaAvaliacao =
      React.useCallback(
        async (): Promise<void> => {

          if (
            !fluxoCriacaoTreinamentoId
          ) {
            throw new Error(
              'O treinamento em criação não foi identificado.'
            );
          }

          await gestaoAvaliacoes
            .selecionarTreinamento(
              fluxoCriacaoTreinamentoId
            );

          setPaginaAtual(
            'gestaoAvaliacoes'
          );

          window.scrollTo(
            0,
            0
          );

        },
        [
          fluxoCriacaoTreinamentoId,
          gestaoAvaliacoes
        ]
      );

    // ==========================================================
    // IMPORTAÇÃO JSON POR ETAPA
    // ==========================================================

    // Só lê e valida o arquivo (não grava nada). Usado para abrir
    // a tela de prévia, onde o usuário revisa e ajusta antes de salvar.
    const analisarModulosJson =
      React.useCallback(
        async (
          arquivo:
            File
        ): Promise<IModuloImportJson> => {

          if (
            !gestaoModulos.treinamentoId
          ) {
            throw new Error(
              'Treinamento não selecionado.'
            );
          }

          return importacaoJsonEtapasService
            .analisarModulosArquivo(
              arquivo
            );
        },
        [
          gestaoModulos,
          importacaoJsonEtapasService
        ]
      );

    // Chamado a partir da tela de prévia, com os dados já
    // revisados/ajustados pelo usuário. Só aqui é gravado no Dataverse.
    const confirmarImportacaoModulosJson =
      React.useCallback(
        async (
          dados:
            IModuloImportJson
        ): Promise<string> => {

          if (
            !gestaoModulos.treinamentoId
          ) {
            throw new Error(
              'Treinamento não selecionado.'
            );
          }

          const mensagem =
            await importacaoJsonEtapasService
              .importarModulosDados(
                gestaoModulos.treinamentoId,
                dados
              );

          await gestaoModulos
            .selecionarTreinamento(
              gestaoModulos.treinamentoId
            );

          return mensagem;
        },
        [
          gestaoModulos,
          importacaoJsonEtapasService
        ]
      );

    // Etapa de edição dos módulos: atualiza TODOS os módulos por JSON.
    const atualizarModulosEmLote =
      React.useCallback(
        async (
          dados:
            IModuloImportJson,
          destinos:
            string[]
        ): Promise<string> => {

          if (
            !gestaoModulos.treinamentoId
          ) {
            throw new Error(
              'Treinamento não selecionado.'
            );
          }

          const mensagem =
            await importacaoJsonEtapasService
              .atualizarModulosEmLote(
                gestaoModulos.treinamentoId,
                dados,
                destinos
              );

          await gestaoModulos
            .selecionarTreinamento(
              gestaoModulos.treinamentoId
            );

          return mensagem;
        },
        [
          gestaoModulos,
          importacaoJsonEtapasService
        ]
      );

    // Etapa de edição dos módulos: atualiza UM módulo por JSON.
    const atualizarModuloJson =
      React.useCallback(
        async (
          moduloId:
            string,
          dados:
            IModuloImportJson
        ): Promise<string> => {

          if (
            !gestaoModulos.treinamentoId
          ) {
            throw new Error(
              'Treinamento não selecionado.'
            );
          }

          const mensagem =
            await importacaoJsonEtapasService
              .atualizarModuloDados(
                gestaoModulos.treinamentoId,
                moduloId,
                dados
              );

          await gestaoModulos
            .selecionarTreinamento(
              gestaoModulos.treinamentoId
            );

          return mensagem;
        },
        [
          gestaoModulos,
          importacaoJsonEtapasService
        ]
      );

    const importarAvaliacaoJson =
      React.useCallback(
        async (
          arquivo:
            File
        ): Promise<string> => {

          if (
            !gestaoAvaliacoes.treinamentoId
          ) {
            throw new Error(
              'Treinamento não selecionado.'
            );
          }

          const mensagem =
            await importacaoJsonEtapasService
              .importarAvaliacaoArquivo(
                gestaoAvaliacoes.treinamentoId,
                arquivo
              );

          await gestaoAvaliacoes
            .selecionarTreinamento(
              gestaoAvaliacoes.treinamentoId
            );

          return mensagem;
        },
        [
          gestaoAvaliacoes,
          importacaoJsonEtapasService
        ]
      );

    // ==========================================================
    // ABRIR TREINAMENTO EXISTENTE NO FLUXO COMPLETO DE EDIÇÃO
    // ==========================================================

    const abrirFluxoEdicaoTreinamento =
      React.useCallback(
        async (
          treinamento:
            ITreinamentoAdmin
        ): Promise<void> => {

          if (
            !treinamento ||
            !treinamento.id
          ) {
            throw new Error(
              'Treinamento não identificado.'
            );
          }

          // O mesmo ID passa a controlar o assistente de edição.
          // Dessa forma, a etapa 1 abre os dados existentes e
          // as etapas 2 e 3 carregam módulos e avaliação do mesmo registro.
          setFluxoCriacaoTreinamentoId(
            treinamento.id
          );

          // Pré-carrega módulos e avaliação para que a linha do tempo
          // possa navegar imediatamente entre as três etapas.
          try {

            await gestaoModulos
              .selecionarTreinamento(
                treinamento.id
              );

          } catch (error) {

            console.error(
              'Não foi possível pré-carregar os módulos:',
              error
            );
          }

          try {

            await gestaoAvaliacoes
              .selecionarTreinamento(
                treinamento.id
              );

          } catch (error) {

            console.error(
              'Não foi possível pré-carregar a avaliação:',
              error
            );
          }

          setPaginaAtual(
            'novoTreinamento'
          );

          window.scrollTo(
            0,
            0
          );
        },
        [
          gestaoAvaliacoes,
          gestaoModulos
        ]
      );

    // ==========================================================
    // NAVEGAÇÃO ENTRE AS ETAPAS DO FLUXO
    // ==========================================================

    const navegarEtapaFluxoTreinamento =
      React.useCallback(
        (
          etapa:
            1 | 2 | 3
        ): void => {

          if (
            !fluxoCriacaoTreinamentoId
          ) {
            return;
          }

          if (
            etapa ===
            1
          ) {

            setPaginaAtual(
              'novoTreinamento'
            );

            window.scrollTo(
              0,
              0
            );

            return;
          }

          if (
            etapa ===
            2
          ) {

            void gestaoModulos
              .selecionarTreinamento(
                fluxoCriacaoTreinamentoId
              )
              .then(
                () => {

                  setPaginaAtual(
                    'gestaoModulos'
                  );

                  window.scrollTo(
                    0,
                    0
                  );
                }
              )
              .catch(
                (
                  error:
                    unknown
                ) =>
                  console.error(
                    'Erro ao abrir módulos:',
                    error
                  )
              );

            return;
          }

          void gestaoAvaliacoes
            .selecionarTreinamento(
              fluxoCriacaoTreinamentoId
            )
            .then(
              () => {

                setPaginaAtual(
                  'gestaoAvaliacoes'
                );

                window.scrollTo(
                  0,
                  0
                );
              }
            )
            .catch(
              (
                error:
                  unknown
              ) =>
                console.error(
                  'Erro ao abrir avaliação:',
                  error
                )
            );
        },
        [
          fluxoCriacaoTreinamentoId,
          gestaoAvaliacoes,
          gestaoModulos
        ]
      );

    // ==========================================================
    // ATUALIZAR ETAPA 1 E VOLTAR PARA MÓDULOS
    // ==========================================================

    const atualizarTreinamentoFluxo =
      React.useCallback(
        async (
          dados:
            IEditarTreinamento
        ): Promise<void> => {

          let dadosGravar =
            dados;

          // Controle documental: sem revisão publicada o treinamento
          // não pode ser ativado pela edição (só pela publicação).
          if (
            controleDocumentalService &&
            dados.ativo
          ) {
            const controle =
              await controleDocumentalService
                .obterPorTreinamento(
                  dados.id
                );

            // Sem documento de controle (fora do fluxo) ou sem revisão
            // publicada: não pode ser ativado pela edição.
            if (
              !controle ||
              !controle.vigente
            ) {
              dadosGravar = {
                ...dados,
                ativo: false
              };
            }
          }

          await gestaoTreinamentos
            .editar(
              dadosGravar
            );

          await gestaoModulos
            .selecionarTreinamento(
              dados.id
            );

          setPaginaAtual(
            'gestaoModulos'
          );

          window.scrollTo(
            0,
            0
          );
        },
        [
          controleDocumentalService,
          gestaoModulos,
          gestaoTreinamentos
        ]
      );

    // ==========================================================
    // SALVAR E ENCERRAR A CRIAÇÃO
    // ==========================================================

    const concluirFluxoCriacaoTreinamento =
      React.useCallback(
        async (): Promise<void> => {

          if (
            !fluxoCriacaoTreinamentoId
          ) {
            throw new Error(
              'O treinamento em criação não foi identificado.'
            );
          }

          if (
            gestaoAvaliacoes.avaliacoes.length ===
            0
          ) {
            throw new Error(
              'Cadastre ou importe pelo menos uma avaliação antes de encerrar.'
            );
          }

          const treinamentoId =
            fluxoCriacaoTreinamentoId;

          setFluxoCriacaoTreinamentoId(
            ''
          );

          // Controle documental: o treinamento segue o fluxo do processo
          // de treinamentos DENTRO da Gestão de treinamentos. Abre a
          // análise do treinamento para o autor concluir a 1ª etapa.
          if (
            controleDocumentalService
          ) {
            try {
              const controle =
                await controleDocumentalService
                  .obterPorTreinamento(
                    treinamentoId
                  );

              if (
                controle &&
                !controle.vigente
              ) {
                await recarregarDocumentos();

                setAnaliseTreinamentoId(
                  treinamentoId
                );

                window.alert(
                  `Treinamento salvo em ${controle.revisaoEmAndamento ? controle.revisaoEmAndamento.revisao : CONTROLE_DOCUMENTAL.REVISAO_INICIAL}. ` +
                  'Conclua a etapa atual do fluxo para enviá-lo à revisão. ' +
                  'O treinamento fica inativo até a publicação.'
                );
              }
            } catch (erroControle) {
              console.error(
                erroControle
              );
            }
          }

          setPaginaAtual(
            'gestao'
          );

          window.scrollTo(
            0,
            0
          );
        },
        [
          controleDocumentalService,
          fluxoCriacaoTreinamentoId,
          gestaoAvaliacoes.avaliacoes,
          recarregarDocumentos
        ]
      );

    // ==========================================================
    // NAVEGAÇÃO
    // ==========================================================

    const navegar =
      React.useCallback(
        (
          pagina: Pagina
        ): void => {

          // "Novo treinamento" pela navegação (botão, aba, atalho) é
          // SEMPRE um cadastro novo: esquece o treinamento que estava
          // sendo editado/criado. A edição e as etapas do assistente
          // usam setPaginaAtual diretamente e mantêm o treinamento.
          if (pagina === 'novoTreinamento') {
            setFluxoCriacaoTreinamentoId('');
          }

          setPaginaAtual(
            pagina
          );

          window.scrollTo(
            0,
            0
          );
        },
        []
      );

    // ==========================================================
    // REMOÇÃO DE TREINAMENTO (somente Administrador)
    // ==========================================================

    const treinamentoRemocaoService =
      React.useMemo(
        () =>
          new TreinamentoRemocaoService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    const analisarRemocaoTreinamento =
      React.useCallback(
        (
          treinamento:
            ITreinamentoAdmin
        ): Promise<IImpactoRemocao> =>
          treinamentoRemocaoService
            .analisar(
              treinamento.id
            ),
        [
          treinamentoRemocaoService
        ]
      );

    const removerTreinamento =
      React.useCallback(
        async (
          treinamento:
            ITreinamentoAdmin,
          aoProgredir:
            (mensagem: string) => void,
          opcoes?:
            IOpcoesRemocao
        ): Promise<void> => {

          await treinamentoRemocaoService
            .remover(
              treinamento.id,
              aoProgredir,
              {
                ...(opcoes || {}),
                usuarioNome:
                  autorizacao.contexto?.nome ||
                  userName
              }
            );

          await gestaoTreinamentos
            .carregar();
        },
        [
          autorizacao.contexto,
          gestaoTreinamentos,
          treinamentoRemocaoService,
          userName
        ]
      );

    // ==========================================================
    // REMOÇÃO DE MÓDULO (somente Administrador)
    // ==========================================================

    const moduloRemocaoService =
      React.useMemo(
        () =>
          new ModuloRemocaoService(
            dataverseService
          ),
        [
          dataverseService
        ]
      );

    const analisarRemocaoModulo =
      React.useCallback(
        (
          modulo:
            IModuloAdmin
        ): Promise<IImpactoRemocaoModulo> =>
          moduloRemocaoService
            .analisar(
              modulo.id
            ),
        [
          moduloRemocaoService
        ]
      );

    const removerModulo =
      React.useCallback(
        async (
          modulo:
            IModuloAdmin
        ): Promise<void> => {

          await moduloRemocaoService
            .remover(
              modulo
            );

          await gestaoModulos
            .selecionarTreinamento(
              modulo.treinamentoId
            );
        },
        [
          gestaoModulos,
          moduloRemocaoService
        ]
      );

    // ==========================================================
    // MODO DE TESTE (visão do colaborador, sem registros)
    // ==========================================================

    const [
      treinamentoEmTesteId,
      setTreinamentoEmTesteId
    ] =
      React.useState('');

    // Página para onde voltar ao sair do teste (Catálogo ou Gestão).
    const paginaAntesDoTeste =
      React.useRef<Pagina>(
        'catalogoTreinamentos'
      );

    const testarTreinamento =
      React.useCallback(
        (
          treinamento:
            ITreinamentoAdmin
        ): void => {

          paginaAntesDoTeste.current =
            paginaAtual === 'gestao'
              ? 'gestao'
              : 'catalogoTreinamentos';

          setTreinamentoEmTesteId(
            treinamento.id
          );

          navegar(
            'testeTreinamento'
          );
        },
        [
          navegar,
          paginaAtual
        ]
      );

    const sairModoTeste =
      React.useCallback(
        (): void => {

          setTreinamentoEmTesteId('');

          navegar(
            paginaAntesDoTeste.current
          );
        },
        [
          navegar
        ]
      );

    // ==========================================================
    // PROGRESSO AO VIVO
    // ==========================================================
    // Ao iniciar/concluir módulos, o percentual do treinamento
    // aberto é atualizado também na tela inicial e em "Meus
    // treinamentos", sem precisar recarregar o portal.
    // ==========================================================

    const usuarioTreinamentoAbertoId =
      treinamentoSelecionado
        ?.usuarioTreinamentoId ||
      '';

    const progressoModulosAberto =
      modulos.progresso;

    const modulosCarregados =
      !modulos.carregando &&
      modulos.modulos.length >
      0;

    React.useEffect(
      () => {

        if (
          !usuarioTreinamentoAbertoId ||
          !modulosCarregados
        ) {
          return;
        }

        setMeusTreinamentos(
          lista => {

            let mudou =
              false;

            const nova =
              lista.map(
                t => {

                  if (
                    t.usuarioTreinamentoId !==
                    usuarioTreinamentoAbertoId ||
                    t.status ===
                    'Concluído' ||
                    t.progresso ===
                    progressoModulosAberto
                  ) {
                    return t;
                  }

                  mudou =
                    true;

                  return {
                    ...t,
                    progresso:
                      progressoModulosAberto
                  };
                }
              );

            return mudou
              ? nova
              : lista;
          }
        );
      },
      [
        usuarioTreinamentoAbertoId,
        progressoModulosAberto,
        modulosCarregados
      ]
    );

    // ==========================================================
    // ABRIR TREINAMENTO
    // ==========================================================

    const abrirTreinamento =
      React.useCallback(
        async (
          treinamento:
            ITreinamento
        ): Promise<void> => {

          if (
            treinamento.status ===
            'Bloqueado'
          ) {
            return;
          }

          setTreinamentoSelecionado(
            treinamento
          );

          setErroExecucaoTreinamento(
            ''
          );

          navegar(
            'executarTreinamento'
          );

          await modulos.carregar(
            treinamento.id,
            treinamento
              .usuarioTreinamentoId
          );
        },
        [
          modulos,
          navegar
        ]
      );

    // ==========================================================
    // INICIAR TREINAMENTO
    // ==========================================================

    const iniciarTreinamento =
      React.useCallback(
        async (): Promise<void> => {

          if (
            !treinamentoSelecionado
              ?.usuarioTreinamentoId
          ) {

            setErroExecucaoTreinamento(
              'A atribuição deste treinamento não foi localizada.'
            );

            return;
          }

          setIniciandoTreinamento(
            true
          );

          setErroExecucaoTreinamento(
            ''
          );

          try {

            await dataverseService
              .iniciarUsuarioTreinamento(
                treinamentoSelecionado
                  .usuarioTreinamentoId
              );

            const atualizado:
              ITreinamento = {

              ...treinamentoSelecionado,

              status:
                'Em andamento'
            };

            setTreinamentoSelecionado(
              atualizado
            );

            setMeusTreinamentos(
              lista =>
                lista.map(
                  t =>
                    t.usuarioTreinamentoId ===
                      atualizado.usuarioTreinamentoId
                      ? atualizado
                      : t
                )
            );

            await modulos.carregar(
              atualizado.id,
              atualizado
                .usuarioTreinamentoId
            );

          } catch (e) {

            setErroExecucaoTreinamento(
              e instanceof Error
                ? e.message
                : 'Erro ao iniciar treinamento.'
            );

          } finally {

            setIniciandoTreinamento(
              false
            );
          }
        },
        [
          dataverseService,
          treinamentoSelecionado,
          modulos
        ]
      );


    const abrirDocumento =
      React.useCallback(
        async (
          documento: IDocumento
        ): Promise<void> => {

          setDocumentoSelecionado(
            documento
          );

          setCarregandoRevisoes(
            true
          );

          setErroRevisoes('');

          navegar(
            'documentoDetalhe'
          );

          try {

            const revisoes =
              await documentoService
                .getRevisoesDocumento(
                  documento.id
                );

            setRevisoesDocumento(
              revisoes
            );

          } catch (e) {

            setRevisoesDocumento(
              []
            );

            setErroRevisoes(
              e instanceof Error
                ? e.message
                : 'Erro ao carregar revisões.'
            );

          } finally {

            setCarregandoRevisoes(
              false
            );
          }
        },
        [
          documentoService,
          navegar
        ]
      );

    // Depois de criar um documento: recarrega a lista (a tela inicial
    // de Documentos já mostra o novo) e abre o documento direto.
    const abrirDocumentoPorId =
      React.useCallback(
        async (
          documentoId: string
        ): Promise<boolean> => {

          const id =
            documentoId.replace(/[{}]/g, '').toLowerCase();

          try {
            const lista =
              await documentoService.getDocumentos();

            setDocumentos(lista);

            const documento =
              lista.find(item => (item.id || '').replace(/[{}]/g, '').toLowerCase() === id);

            if (!documento) {
              return false;
            }

            await abrirDocumento(documento);
            return true;

          } catch (error) {
            console.error('Não foi possível abrir o documento criado:', error);
            return false;
          }
        },
        [documentoService, abrirDocumento]
      );

    // ==========================================================
    // FLUXO DE APROVAÇÃO — tela de detalhe do documento
    // (Elaboração → Revisão → Aprovação → Vigente)
    // ==========================================================

    const recarregarRevisoesDoDocumentoSelecionado =
      React.useCallback(
        async (): Promise<void> => {

          if (
            !documentoSelecionado
          ) {
            return;
          }

          setRevisoesDocumento(
            await documentoService
              .getRevisoesDocumento(
                documentoSelecionado.id
              )
          );
        },
        [
          documentoSelecionado,
          documentoService
        ]
      );

    const enviarRevisaoDocumentoParaRevisao =
      React.useCallback(
        async (
          revisao:
            IDocumentoRevisao
        ): Promise<void> => {

          await documentoWorkflowService
            .enviarParaRevisao(
              revisao.id,
              revisao.status
            );

          await recarregarRevisoesDoDocumentoSelecionado();
        },
        [
          documentoWorkflowService,
          recarregarRevisoesDoDocumentoSelecionado
        ]
      );

    const enviarRevisaoDocumentoParaAprovacao =
      React.useCallback(
        async (
          revisao:
            IDocumentoRevisao
        ): Promise<void> => {

          await documentoWorkflowService
            .enviarParaAprovacao(
              revisao.id,
              revisao.status
            );

          await recarregarRevisoesDoDocumentoSelecionado();
        },
        [
          documentoWorkflowService,
          recarregarRevisoesDoDocumentoSelecionado
        ]
      );

    const devolverRevisaoDocumentoParaElaboracao =
      React.useCallback(
        async (
          revisao:
            IDocumentoRevisao
        ): Promise<void> => {

          await documentoWorkflowService
            .devolverParaElaboracao(
              revisao.id,
              revisao.status
            );

          await recarregarRevisoesDoDocumentoSelecionado();
        },
        [
          documentoWorkflowService,
          recarregarRevisoesDoDocumentoSelecionado
        ]
      );

    const publicarRevisaoDocumentoSelecionado =
      React.useCallback(
        async (
          dados:
            IPublicarRevisao
        ): Promise<IResultadoPublicacaoRevisao> => {

          const resultado =
            await revisaoDocumento.publicar(
              dados
            );

          await recarregarRevisoesDoDocumentoSelecionado();

          return resultado;
        },
        [
          revisaoDocumento,
          recarregarRevisoesDoDocumentoSelecionado
        ]
      );

    // ==========================================================
    // ABRIR MÓDULO
    // ==========================================================

    const abrirModuloExecucao =
      React.useCallback(
        async (
          modulo:
            IModuloTreinamento
        ): Promise<void> => {

          if (
            !treinamentoSelecionado
              ?.usuarioTreinamentoId
          ) {

            setErroExecucaoTreinamento(
              'A atribuição deste treinamento não foi localizada.'
            );

            return;
          }

          setErroExecucaoTreinamento(
            ''
          );

          const revisao =
            modulo.statusModulo ===
            StatusUsuarioModulo.Concluido;

          if (
            modulo.statusModulo ===
            StatusUsuarioModulo.NaoIniciado
          ) {

            await modulos
              .iniciar(
                modulo
              );
          }

          setModuloSelecionadoExecucao(
            modulo
          );

          setModuloEmRevisao(
            revisao
          );

          setVersaoModuloExecucao(
            v =>
              v + 1
          );

          // Em revisão o id da atribuição NÃO é passado: as
          // respostas ficam só na tela (nada é gravado), como no
          // modo de teste dos administradores.
          await moduloExecucao
            .carregar(
              modulo.id,
              revisao
                ? ''
                : treinamentoSelecionado
                  .usuarioTreinamentoId
            );

          navegar(
            'executarModulo'
          );
        },
        [
          moduloExecucao,
          modulos,
          navegar,
          treinamentoSelecionado
        ]
      );

    // ==========================================================
    // CONCLUIR MÓDULO ABERTO
    // ==========================================================

    const concluirModuloExecucao =
      React.useCallback(
        async (): Promise<void> => {

          if (
            !moduloSelecionadoExecucao
          ) {
            return;
          }

          // Revisão de módulo já concluído: nada a gravar.
          if (
            moduloEmRevisao
          ) {

            setModuloSelecionadoExecucao(
              undefined
            );

            setModuloEmRevisao(
              false
            );

            moduloExecucao
              .limpar();

            navegar(
              'executarTreinamento'
            );

            return;
          }

          // Proteção: só conclui quando o próprio módulo libera
          // (perguntas obrigatórias respondidas etc.).
          if (
            !moduloExecucao
              .podeConcluir
          ) {
            return;
          }

          await modulos
            .concluir(
              moduloSelecionadoExecucao
            );

          setModuloSelecionadoExecucao(
            undefined
          );

          moduloExecucao
            .limpar();

          navegar(
            'executarTreinamento'
          );
        },
        [
          moduloExecucao,
          moduloSelecionadoExecucao,
          moduloEmRevisao,
          modulos,
          navegar
        ]
      );

    // ==========================================================
    // REFAZER (revisão de módulo concluído)
    // ==========================================================

    const refazerModuloRevisao =
      React.useCallback(
        async (): Promise<void> => {

          if (
            !moduloSelecionadoExecucao
          ) {
            return;
          }

          setVersaoModuloExecucao(
            v =>
              v + 1
          );

          await moduloExecucao
            .carregar(
              moduloSelecionadoExecucao.id,
              ''
            );

          window.scrollTo(
            0,
            0
          );
        },
        [
          moduloExecucao,
          moduloSelecionadoExecucao
        ]
      );
    // ==========================================================
    // INICIAR AVALIAÇÃO
    // ==========================================================

    const iniciarAvaliacao =
      React.useCallback(
        async (): Promise<void> => {

          if (
            !treinamentoSelecionado
          ) {

            setErroExecucaoTreinamento(
              'Nenhum treinamento foi selecionado.'
            );

            return;
          }

          if (
            !treinamentoSelecionado
              .usuarioTreinamentoId
          ) {

            setErroExecucaoTreinamento(
              'A atribuição deste treinamento não foi localizada.'
            );

            return;
          }

          const carregou =
            await avaliacao.carregar(

              treinamentoSelecionado
                .id,

              treinamentoSelecionado
                .usuarioTreinamentoId
            );

          if (carregou) {

            setErroExecucaoTreinamento(
              ''
            );

            navegar(
              'avaliacao'
            );

            return;
          }

          // Mostra o motivo real (permissão, avaliação inexistente,
          // sem questões, limite de tentativas...).
          setErroExecucaoTreinamento(
            avaliacao.ultimoErro() ||
            'Não foi possível abrir a avaliação. Verifique a configuração da avaliação no Dataverse.'
          );
        },
        [
          avaliacao,
          navegar,
          treinamentoSelecionado
        ]
      );

    // ==========================================================
    // ENVIAR AVALIAÇÃO
    // ==========================================================

    const enviarAvaliacao =
      React.useCallback(
        (
          respostas:
            Record<
              string,
              string[]
            >
        ): void => {

          if (
            !treinamentoSelecionado
              ?.usuarioTreinamentoId
          ) {

            setErroExecucaoTreinamento(
              'A atribuição deste treinamento não foi localizada.'
            );

            return;
          }

          avaliacao
            .enviar(
              treinamentoSelecionado
                .usuarioTreinamentoId,
              respostas
            )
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
          avaliacao,
          treinamentoSelecionado
        ]
      );

    // ==========================================================
    // ABAS - CONTROLADAS POR PERFIL
    // ==========================================================

    const abasTreinamento =
      React.useMemo(
        () =>
          obterMenuTreinamento(
            autorizacao.contexto
          ),
        [
          autorizacao.contexto
        ]
      );

    const abasDocumentos =
      React.useMemo(
        () =>
          obterMenuDocumentos(
            autorizacao.contexto
          ),
        [
          autorizacao.contexto
        ]
      );

    // Módulo Licitações: só aparece no menu para quem tem
    // permissão em pelo menos uma das abas.
    const abasArquitetura =
      React.useMemo(
        () =>
          obterMenuArquitetura(
            autorizacao.contexto
          ),
        [
          autorizacao.contexto
        ]
      );

    const abasLicitacoes =
      React.useMemo(
        () =>
          obterMenuLicitacoes(
            autorizacao.contexto
          ),
        [
          autorizacao.contexto
        ]
      );

    // ==========================================================
    // MENU INTRANET
    // ==========================================================
    const moduloAtual =
      obterModuloPagina(
        paginaAtual
      );

    // Item do menu lateral em destaque. Os itens "avulsos" (módulo
    // 'outro': Indicadores, RH, Sistemas, Comunicados, Sobre) só
    // ficam ativos quando a própria página está aberta — antes,
    // abrir Indicadores destacava todos eles de uma vez.
    const itemMenuAtivo =
      (item: { modulo: string; pagina?: Pagina; ambienteChave?: string }): boolean =>
        item.ambienteChave
          ? paginaAtual === 'ambiente' && ambienteAtualChave === item.ambienteChave
          : item.modulo === 'outro'
            ? !!item.pagina && item.pagina === paginaAtual
            : moduloAtual === item.modulo;

    const menuIntranet:
      Array<{
        label:
        string;

        icon:
        IconeChave;

        pagina?:
        Pagina;

        modulo:
        'inicio' |
        'treinamentos' |
        'documentos' |
        'processos' |
        'licitacoes' |
        'arquitetura' |
        'outro';

        // Destaque "NOVO" ao lado do nome no menu lateral
        novo?:
        boolean;

        // Item de um ambiente dinâmico (chave do ambiente).
        ambienteChave?:
        string;
      }> = [

        {
          label:
            'Início',

          icon:
            'home' as IconeChave,

          pagina:
            'inicio',

          modulo:
            'inicio'
        },

        {
          label:
            'Treinamentos',

          icon:
            'graduationCap' as IconeChave,

          pagina:
            'treinamentosVisaoGeral',

          modulo:
            'treinamentos'
        },

        {
          label:
            'Documentos',

          icon:
            'fileText' as IconeChave,

          pagina:
            'documentos',

          modulo:
            'documentos'
        },

        {
          label:
            'Processos',

          icon:
            'workflow' as IconeChave,

          // Módulo em teste: só navega com a feature flag ligada.
          pagina:
            FEATURE_FLAGS.FLUXO_CONFIGURAVEL_TESTE
              ? 'processos'
              : undefined,

          modulo:
            FEATURE_FLAGS.FLUXO_CONFIGURAVEL_TESTE
              ? 'processos'
              : 'outro'
        },

        // Licitações (PNCP) — visível só para perfis autorizados
        ...(
          abasLicitacoes.length > 0
            ? [
              {
                label:
                  'Licitações',

                icon:
                  'gavel' as IconeChave,

                pagina:
                  abasLicitacoes[0].pagina,

                modulo:
                  'licitacoes' as const,

                novo:
                  true
              }
            ]
            : []
        ),

        // Arquitetura de Soluções — visível só com o módulo liberado
        ...(
          abasArquitetura.length > 0
            ? [
              {
                label:
                  'Arquitetura de Soluções',

                icon:
                  'building' as IconeChave,

                pagina:
                  abasArquitetura[0].pagina,

                modulo:
                  'arquitetura' as const,

                novo:
                  true
              }
            ]
            : []
        ),

        // Ambientes dinâmicos (+ Adicionar ambiente) — cada um visível
        // só para quem tem o módulo "amb:<chave>" liberado.
        ...ambientes
          .filter(item => item.ativo)
          .map(item => ({
            label:
              item.nome,

            icon:
              (Icones[item.icone] ? item.icone : 'workflow') as IconeChave,

            pagina:
              'ambiente' as Pagina,

            modulo:
              'outro' as const,

            ambienteChave:
              item.chave
          })),

        // Kits (catálogo do B.O.M.) — visível só com o módulo "kits"
        // liberado (o filtro do menu usa podeAcessarRota).
        {
          label:
            'Kits',

          icon:
            'package' as IconeChave,

          pagina:
            'kits',

          modulo:
            'outro',

          novo:
            true
        },

        // Fornecedores — visível só com o módulo "fornecedores" liberado.
        {
          label:
            'Fornecedores',

          icon:
            'briefcase' as IconeChave,

          pagina:
            'fornecedores',

          modulo:
            'outro',

          novo:
            true
        },

        // Contratos — visível só com o módulo "contratos" liberado.
        {
          label:
            'Contratos',

          icon:
            'fileText' as IconeChave,

          pagina:
            'contratos',

          modulo:
            'outro',

          novo:
            true
        },

        // Implantações — visível só com o módulo "implantacoes" liberado.
        {
          label:
            'Implantações',

          icon:
            'building' as IconeChave,

          pagina:
            'implantacoes',

          modulo:
            'outro',

          novo:
            true
        },

        // Cálculo de HH — visível só com o módulo "hh" liberado.
        {
          label:
            'Cálculo de HH',

          icon:
            'clock' as IconeChave,

          pagina:
            'calculoHH',

          modulo:
            'outro',

          novo:
            true
        },

        // Planejamento orçamentário — Gestor e Administrador (o item
        // some do menu para quem não pode acessar a rota).
        {
          label:
            'Planejamento orçamentário',

          icon:
            'wallet' as IconeChave,

          pagina:
            'planejamentoOrcamentario',

          modulo:
            'outro',

          novo:
            true
        },

        {
          label:
            'Indicadores',

          icon:
            'barChart' as IconeChave,

          pagina:
            'indicadores',

          modulo:
            'outro',

          novo:
            true
        },

        {
          label:
            'RH e Pessoas',

          icon:
            'users' as IconeChave,

          pagina:
            'rhPessoas',

          modulo:
            'outro',

          novo:
            true
        },

        {
          label:
            'Sistemas',

          icon:
            'grid' as IconeChave,

          modulo:
            'outro'
        },

        {
          label:
            'Comunicados',

          icon:
            'megaphone' as IconeChave,

          modulo:
            'outro'
        },

        {
          label:
            'Sobre a DGT',

          icon:
            'info' as IconeChave,

          pagina:
            'suporte',

          modulo:
            'outro'
        }
      ];
    // ==========================================================
    // RENDER
    // ==========================================================

    return (

      <div
        className={
          telaCheia ? `${styles.portal} ${styles.portalTelaCheia}` : styles.portal
        }
      >

        {/* SIDEBAR */}

        <aside
          className={
            menuRecolhido
              ? `${styles.sidebar} ${styles.sidebarRecolhida}`
              : styles.sidebar
          }
        >

          <div
            className={
              styles.sidebarLogo
            }
          >
            <img
              src={logoDgt}
              alt="DGT"
            />

            <button
              type="button"
              className={
                styles.sidebarToggle
              }
              title={
                menuRecolhido
                  ? 'Expandir menu'
                  : 'Recolher menu'
              }
              aria-label={
                menuRecolhido
                  ? 'Expandir menu'
                  : 'Recolher menu'
              }
              aria-expanded={!menuRecolhido}
              onClick={() =>
                setMenuRecolhido(atual => !atual)
              }
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {
                  menuRecolhido
                    ? <polyline points="9 6 15 12 9 18" />
                    : <polyline points="15 6 9 12 15 18" />
                }
              </svg>
            </button>
          </div>

          <nav
            className={
              styles.intranetMenu
            }
            aria-label="Módulos da Intranet DGT"
          >

            {menuIntranet
              .filter(
                item => {
                  // Ambiente: só aparece com o módulo liberado (e nunca
                  // antes de as permissões serem lidas).
                  if (item.ambienteChave) {
                    const ambiente = ambientes.filter(amb => amb.chave === item.ambienteChave)[0];
                    return !!ambiente && ambienteLiberado(autorizacao.contexto, ambiente);
                  }
                  return (
                    !autorizacao.contexto ||
                    !item.pagina ||
                    item.modulo === 'inicio' ||
                    podeAcessarRota(item.pagina, autorizacao.contexto)
                  );
                }
              )
              .map(
                item => (

                  <button
                    key={
                      item.ambienteChave
                        ? `amb:${item.ambienteChave}`
                        : item.label
                    }
                    type="button"
                    className={
                      itemMenuAtivo(item)
                        ? styles.intranetMenuActive
                        : styles.intranetMenuItem
                    }
                    title={
                      menuRecolhido
                        ? item.label
                        : undefined
                    }
                    aria-label={item.label}
                    aria-current={
                      itemMenuAtivo(item)
                        ? 'page'
                        : undefined
                    }
                    onClick={() => {

                      if (
                        item.ambienteChave
                      ) {
                        setAmbienteAtualChave(
                          item.ambienteChave
                        );
                      }

                      if (
                        item.pagina
                      ) {
                        navegar(
                          item.pagina
                        );
                      }
                    }}
                  >

                    <span
                      className={
                        styles.intranetIcon
                      }
                      aria-hidden="true"
                    >
                      {
                        React.createElement(
                          Icones[item.icon]
                        )
                      }
                    </span>

                    <span
                      className={
                        styles.intranetLabel
                      }
                    >
                      {item.label}
                    </span>

                    {
                      item.novo &&
                      (
                        <span
                          className={
                            styles.intranetNovo
                          }
                          aria-label="Novo"
                          title="Novo"
                        >
                          NOVO
                        </span>
                      )
                    }

                  </button>
                )
              )}

            {
              // Somente o Administrador global cria ambientes.
              podeCriarAmbiente(autorizacao.contexto) &&
              (
                <button
                  type="button"
                  className={
                    styles.intranetMenuAdicionar
                  }
                  title={
                    ambientesDisponivel
                      ? 'Criar um novo ambiente (ex.: Licitações, Compras) com fluxo próprio'
                      : avisoAmbientes || 'As tabelas de ambientes ainda não existem no Dataverse.'
                  }
                  onClick={() =>
                    setFormAmbiente({})
                  }
                >
                  <span
                    className={
                      styles.intranetIcon
                    }
                    aria-hidden="true"
                  >
                    +
                  </span>

                  <span
                    className={
                      styles.intranetLabel
                    }
                  >
                    Adicionar ambiente
                  </span>
                </button>
              )
            }

          </nav>

          <div
            className={
              styles.sidebarWords
            }
            aria-hidden="true"
          >
            <strong>
              CONHECIMENTO
            </strong>

            <strong>
              PROCESSOS
            </strong>

            <strong>
              PESSOAS
            </strong>

            <strong>
              RESULTADOS
            </strong>
          </div>

        </aside>

        {/* EXCLUIR AMBIENTE DESATIVADO */}

        {
          ambienteParaExcluir &&
          (
            <ExcluirAmbienteModal
              ambiente={ambienteParaExcluir}
              todos={ambientes}
              dataverseService={dataverseService}
              onFechar={() => {
                setAmbienteParaExcluir(undefined);
                carregarAmbientes().catch(erro => console.error('[Ambientes]', erro));
              }}
            />
          )
        }

        {/* IMPORTAR PACOTE JSON (processo + fluxo + ambiente) */}

        {
          importarPacoteAberto &&
          (
            <ImportarPacoteModal
              dataverseService={dataverseService}
              ambientes={ambientes}
              onAbrirAmbiente={chave => {
                setImportarPacoteAberto(false);
                setAmbienteImportadoChave('');
                setAmbienteAtualChave(chave);
                setPaginaAtual('ambiente');
                window.scrollTo(0, 0);
              }}
              onConcluido={resultado => {
                carregarAmbientes().catch(erro => console.error('[Ambientes]', erro));
                setAmbienteImportadoChave(resultado.ambiente ? resultado.ambiente.chave : '');
              }}
              onFechar={() => {
                setImportarPacoteAberto(false);
                // Abre o ambiente recém-criado.
                if (ambienteImportadoChave) {
                  setAmbienteAtualChave(ambienteImportadoChave);
                  setPaginaAtual('ambiente');
                  setAmbienteImportadoChave('');
                }
              }}
            />
          )
        }

        {/* ADICIONAR / EDITAR AMBIENTE (Administrador) */}

        {
          formAmbiente &&
          (
            <AmbienteFormModal
              ambiente={formAmbiente.ambiente}
              existentes={ambientes}
              disponivel={ambientesDisponivel}
              avisoIndisponivel={avisoAmbientes}
              processando={processandoAmbiente}
              carregarFluxos={() => ambienteService.listarFluxos(ambientes)}
              onSalvar={salvarAmbiente}
              onImportarJson={() => {
                setFormAmbiente(undefined);
                setImportarPacoteAberto(true);
              }}
              onReativar={alvo => {
                setProcessandoAmbiente(true);
                ambienteService.reativar(alvo)
                  .then(() => carregarAmbientes())
                  .then(() => {
                    setFormAmbiente(undefined);
                    setAmbienteAtualChave(alvo.chave);
                    setPaginaAtual('ambiente');
                  })
                  .catch(erro => window.alert(`Não foi possível reativar: ${erro instanceof Error ? erro.message : String(erro)}`))
                  .then(() => setProcessandoAmbiente(false))
                  .catch(() => undefined);
              }}
              onExcluir={alvo => {
                setFormAmbiente(undefined);
                setAmbienteParaExcluir(alvo);
              }}
              onFechar={() => setFormAmbiente(undefined)}
            />
          )
        }

        {/* WORKSPACE */}

        <div
          className={
            styles.workspace
          }
        >

          {/* HEADER */}

          <header
            className={
              styles.globalHeader
            }
          >

            {
              FEATURE_FLAGS.CABECALHO_BUSCA_GLOBAL
                ? (
                  <label
                    className={
                      styles.globalSearch
                    }
                  >
                    <Icones.search />

                    <input
                      type="search"
                      placeholder="Pesquisar pessoas, documentos, treinamentos, processos..."
                      aria-label="Pesquisar na Intranet DGT"
                    />
                  </label>
                )
                : <span className={styles.headerEspaco} />
            }

            <div
              className={
                styles.headerActions
              }
            >

              <button
                type="button"
                className={styles.headerIcon}
                aria-label={telaCheia ? 'Sair da tela cheia' : 'Tela cheia'}
                title={telaCheia ? 'Sair da tela cheia' : 'Tela cheia'}
                onClick={() => setTelaCheia(atual => !atual)}
              >
                {telaCheia ? <Icones.shrink /> : <Icones.expand />}
              </button>

              {/* Notificações (avisos do portal, com não lidas) */}
              <SinoNotificacoes
                email={autorizacao.contexto ? autorizacao.contexto.email : ''}
                classeBotao={styles.headerIcon}
                onNavegar={pagina => navegar(pagina as Pagina)}
                onAbrirDocumento={abrirDocumentoPorId}
              />

              {/* Versão do portal + Novidades */}
              <VersaoPortal />

              <span
                className={
                  carregandoDataverse
                    ? `${styles.connection} ${styles.connectionPendente}`
                    : conectadoDataverse
                      ? styles.connection
                      : `${styles.connection} ${styles.connectionErro}`
                }
                role="status"
                title={
                  erroDataverse || autorizacao.erro
                    ? `${diagnosticarErro(erroDataverse || autorizacao.erro).titulo} — abra qualquer página para ver o diagnóstico completo.`
                    : undefined
                }
              >

                {
                  carregandoDataverse
                    ? 'Conectando...'
                    : conectadoDataverse
                      ? 'Dataverse conectado'
                      : 'Dataverse indisponível'
                }

              </span>

              {
                FEATURE_FLAGS.CABECALHO_ATALHOS_SEM_ACAO &&
                (
                  <>
                    <button
                      type="button"
                      className={
                        styles.headerIcon
                      }
                      title="Notificações"
                      aria-label="Notificações"
                    >
                      <Icones.bell />
                    </button>

                    <button
                      type="button"
                      className={
                        styles.headerIcon
                      }
                      title="Aplicativos"
                      aria-label="Aplicativos"
                    >
                      <Icones.grid />
                    </button>
                  </>
                )
              }

              <div
                ref={menuUsuarioRef}
                style={{ position: 'relative' }}
              >
                <div
                  className={
                    styles.userBox
                  }
                  role="button"
                  tabIndex={0}
                  aria-haspopup="menu"
                  aria-expanded={menuUsuarioAberto}
                  title="Meu perfil e acessos"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setMenuUsuarioAberto(!menuUsuarioAberto)}
                  onKeyDown={evento => {
                    if (evento.key === 'Enter' || evento.key === ' ') {
                      evento.preventDefault();
                      setMenuUsuarioAberto(!menuUsuarioAberto);
                    }
                  }}
                >

                  <div
                    className={
                      styles.avatar
                    }
                  >

                    {
                      usuario.fotoUsuario &&
                        !usuario.erroFotoUsuario
                        ? (

                          <img
                            src={
                              usuario.fotoUsuario
                            }
                            alt={
                              userName
                            }
                            onError={
                              usuario.registrarErroFoto
                            }
                          />

                        ) : (

                          <span>
                            {
                              usuario.primeiroNome
                                .charAt(0)
                                .toUpperCase()
                            }
                          </span>
                        )
                    }

                  </div>

                  <div
                    className={
                      styles.userText
                    }
                  >

                    <strong>
                      {
                        usuario.primeiroNome
                      }
                    </strong>

                    <span>
                      {
                        autorizacao.carregando
                          ? 'Carregando perfil...'
                          : perfilExibicao
                      }
                    </span>

                  </div>

                  <span
                    className={
                      styles.chevron
                    }
                    aria-hidden="true"
                  >
                    <Icones.chevronDown />
                  </span>

                </div>

                {
                  menuUsuarioAberto && (
                    <MenuUsuario
                      nome={autorizacao.contexto?.nome || usuario.primeiroNome}
                      email={autorizacao.contexto?.email || ''}
                      perfil={autorizacao.contexto?.perfil || 'Funcionario'}
                      fotoUrl={usuario.fotoUsuario && !usuario.erroFotoUsuario ? usuario.fotoUsuario : undefined}
                      inicial={(usuario.primeiroNome || '?').charAt(0).toUpperCase()}
                      vinculos={autorizacao.contexto?.vinculosArea || []}
                      itens={
                        [
                          { chave: 'meuPerfil' as Pagina, rotulo: 'Meu perfil', descricao: 'Seus dados, papéis e o que você acessa', icone: 'perfil' as const, visivel: true },
                          { chave: 'usuariosAcessos' as Pagina, rotulo: 'Usuários e acessos', descricao: 'Cadastro, perfis e módulos liberados', icone: 'usuarios' as const, visivel: podeAdministrarAcessos(autorizacao.contexto) },
                          { chave: 'gestaoAreas' as Pagina, rotulo: 'Áreas e acessos', descricao: 'Áreas, equipes e papéis por área', icone: 'areas' as const, visivel: autorizacao.contexto?.perfil === 'Administrador' },
                          { chave: 'administrarIa', rotulo: 'Administrar IA', descricao: 'Chave, consumo, limites e áreas da IA', icone: 'ia' as const, visivel: autorizacao.contexto?.perfil === 'Administrador' },
                          { chave: 'administrarIntegracoes', rotulo: 'Integrações', descricao: 'Endereços e segredos dos sistemas externos', icone: 'ia' as const, visivel: autorizacao.contexto?.perfil === 'Administrador' }
                        ]
                          .filter(item => item.visivel)
                          .map(item => ({
                            chave: item.chave,
                            rotulo: item.rotulo,
                            descricao: item.descricao,
                            icone: item.icone,
                            onClick: () => {
                              setMenuUsuarioAberto(false);
                              if (item.chave === 'administrarIa') {
                                setAdministrandoIa(true);
                              } else if (item.chave === 'administrarIntegracoes') {
                                setAdministrandoIntegracoes(true);
                              } else {
                                navegar(item.chave as Pagina);
                              }
                            }
                          }))
                      }
                    />
                  )
                }
              </div>

            </div>

          </header>

          {/* Administrar IA (aberto pelo menu do usuário, de qualquer tela). */}
          {administrandoIa && (
            <AdministrarIaModal
              dataverseService={dataverseService}
              onFechar={() => setAdministrandoIa(false)}
            />
          )}

          {/* Integrações (aberto pelo menu do usuário, só Administrador). */}
          {administrandoIntegracoes && (
            <AdministrarIntegracoesModal
              dataverseService={dataverseService}
              onFechar={() => setAdministrandoIntegracoes(false)}
            />
          )}

          {/* Avisos no canto da tela (configuráveis em Meu perfil). */}
          <AvisosPortal
            dataverseService={dataverseService}
            contexto={autorizacao.contexto}
            onNavegar={pagina => navegar(pagina as Pagina)}
            onAbrirDocumento={abrirDocumentoPorId}
          />

          {/* CONTEÚDO */}

          <main
            id="dgt-conteudo"
            className={
              styles.page
            }
          >
            {/* CABEÇALHO PADRÃO DO MÓDULO (hero + abas) */}

            {
              paginaEhTreinamentos(
                paginaAtual
              ) &&
              (
                <ModuloCabecalho
                  config={CABECALHOS_MODULO.treinamentos}
                  abas={abasTreinamento}
                  paginaAtual={paginaAtual}
                  navegar={navegar}
                  paginasFilhas={{
                    executarTreinamento: 'treinamentos',
                    executarModulo: 'treinamentos',
                    avaliacao: 'treinamentos'
                  }}
                />
              )
            }

            {
              paginaEhDocumentos(
                paginaAtual
              ) &&
              (
                <ModuloCabecalho
                  config={CABECALHOS_MODULO.documentos}
                  abas={abasDocumentos}
                  paginaAtual={paginaAtual}
                  navegar={navegar}
                  paginasFilhas={{
                    documentoDetalhe: 'documentos'
                  }}
                />
              )
            }

            {
              paginaEhProcessos(
                paginaAtual
              ) &&
              (
                <ModuloCabecalho
                  config={CABECALHOS_MODULO.processos}
                  abas={[
                    {
                      pagina: 'processos',
                      label: 'Processos',
                      icon: 'workflow'
                    },
                    {
                      pagina: 'fluxos',
                      label: 'Fluxos',
                      icon: 'settings'
                    },
                    {
                      pagina: 'desenhosProcesso',
                      label: 'Desenhos',
                      icon: 'workflow'
                    }
                  ]}
                  paginaAtual={paginaAtual}
                  navegar={navegar}
                />
              )
            }

            {
              paginaEhArquitetura(
                paginaAtual
              ) &&
              (
                <ModuloCabecalho
                  config={CABECALHOS_MODULO.arquitetura}
                  abas={abasArquitetura}
                  paginaAtual={paginaAtual}
                  navegar={navegar}
                />
              )
            }

            {
              paginaEhLicitacoes(
                paginaAtual
              ) &&
              (
                <ModuloCabecalho
                  config={CABECALHOS_MODULO.licitacoes}
                  abas={abasLicitacoes}
                  paginaAtual={paginaAtual}
                  navegar={navegar}
                />
              )
            }


            {/* ROUTER */}

            <div
              className={
                styles.content
              }
            >

              <PortalRouter

                pagina={
                  paginaAtual
                }

                // Ambientes dinâmicos
                ambienteAtual={
                  ambienteAtual
                }

                onDesenharFluxoAmbiente={processoId => {
                  abrirProcessoNoEditor(processoId);
                  navegar('fluxos');
                }}

                onAmbientesAlterados={() => {
                  carregarAmbientes().catch(erro => console.error('[Ambientes]', erro));
                }}

                ambientes={ambientes}

                onAmbienteExcluido={() => {
                  setAmbienteAtualChave('');
                  setPaginaAtual('inicio');
                  carregarAmbientes().catch(erro => console.error('[Ambientes]', erro));
                }}

                onAbrirAmbiente={chave => {
                  setAmbienteAtualChave(chave);
                  setPaginaAtual('ambiente');
                  window.scrollTo(0, 0);
                }}

                onLayoutAmbienteSalvo={(ambienteId, layoutJson) =>
                  aplicarAmbientes(
                    ambientes.map(item => (item.id === ambienteId ? { ...item, layoutJson } : item))
                  )
                }

                onEditarAmbiente={
                  ambienteAtual && podeCriarAmbiente(autorizacao.contexto)
                    ? () => setFormAmbiente({ ambiente: ambienteAtual })
                    : undefined
                }

                // Licitações: análise por IA (Claude via Dataverse).
                enviarParaIa={
                  enviarParaIa
                }

                // RH e Pessoas: leitura da biblioteca Certificados.
                spHttpClient={
                  spHttpClient
                }

                siteUrl={
                  siteUrl
                }

                primeiroNome={
                  usuario.primeiroNome
                }

                treinamentos={
                  meusTreinamentos
                }

                treinamentoSelecionado={
                  treinamentoSelecionado
                }

                documentos={
                  documentosVisiveis
                }

                documentosControle={
                  documentosControle
                }

                recarregarDocumentos={
                  recarregarDocumentos
                }

                analiseTreinamentoId={
                  analiseTreinamentoId
                }

                limparAnaliseTreinamento={() =>
                  setAnaliseTreinamentoId(
                    ''
                  )
                }

                documentoSelecionado={
                  documentoSelecionado
                }

                revisoesDocumento={
                  revisoesDocumento
                }

                carregandoRevisoes={
                  carregandoRevisoes
                }

                erroRevisoes={
                  erroRevisoes
                }

                processandoFluxoDocumento={
                  revisaoDocumento.processando
                }

                onEnviarRevisaoDocumento={
                  enviarRevisaoDocumentoParaRevisao
                }

                onEnviarAprovacaoDocumento={
                  enviarRevisaoDocumentoParaAprovacao
                }

                onDevolverElaboracaoDocumento={
                  devolverRevisaoDocumentoParaElaboracao
                }

                onPublicarRevisaoDocumento={
                  publicarRevisaoDocumentoSelecionado
                }

                dataverseService={
                  dataverseService
                }

                sharePointDocumentoService={
                  sharePointDocumentoService
                }

                onRecarregarRevisoesDocumento={
                  recarregarRevisoesDoDocumentoSelecionado
                }

                abrirDocumentoPorId={abrirDocumentoPorId}

                abrirDocumento={documento => {

                  abrirDocumento(
                    documento
                  ).catch(
                    (
                      error:
                        unknown
                    ) =>
                      console.error(
                        error
                      )
                  );
                }}

                historico={
                  historico
                }

                certificados={
                  certificados
                }

                colaboradores={
                  colaboradores.filter(
                    colaborador =>
                      pessoaNoEscopo(
                        escopoPessoas,
                        colaborador
                      )
                  )
                }

                trilhas={
                  trilhasUsuario
                }

                carregandoDataverse={
                  carregandoDataverse
                }

                erroDataverse={
                  erroDataverse
                }
                eventosCalendario={
                  calendario.eventos
                }

                carregandoCalendario={
                  calendario.carregando
                }

                erroCalendario={
                  calendario.erro
                }

                modulos={
                  modulos.modulos
                }

                carregandoModulos={
                  modulos.carregando
                }

                erroModulos={
                  modulos.erro
                }

                erroExecucao={
                  erroExecucaoTreinamento
                }

                processandoModuloId={
                  modulos.processandoModuloId
                }

                iniciandoTreinamento={
                  iniciandoTreinamento
                }

                progressoModulos={
                  modulos.progresso
                }

                avaliacaoLiberada={
                  modulos.avaliacaoLiberada
                }
                moduloSelecionadoExecucao={
                  moduloSelecionadoExecucao
                }

                conteudosModuloExecucao={
                  moduloExecucao.conteudos
                }

                carregandoModuloExecucao={
                  moduloExecucao.carregando
                }

                erroModuloExecucao={
                  moduloExecucao.erro
                }

                podeConcluirModuloExecucao={
                  moduloExecucao.podeConcluir
                }

                moduloEmRevisao={
                  moduloEmRevisao
                }

                versaoModuloExecucao={
                  versaoModuloExecucao
                }

                refazerModuloRevisao={() => {

                  refazerModuloRevisao()
                    .catch(
                      (
                        error:
                          unknown
                      ) =>
                        console.error(
                          error
                        )
                    );
                }}

                navegar={
                  navegar
                }

                abrirTreinamento={(
                  t: ITreinamento
                ) => {

                  abrirTreinamento(
                    t
                  ).catch(
                    (
                      error:
                        unknown
                    ) =>
                      console.error(
                        error
                      )
                  );
                }}

                iniciarTreinamento={() => {

                  iniciarTreinamento()
                    .catch(
                      (
                        error:
                          unknown
                      ) =>
                        console.error(
                          error
                        )
                    );
                }}

                iniciarModulo={
                  m => {

                    modulos
                      .iniciar(m)
                      .catch(
                        (
                          error:
                            unknown
                        ) =>
                          console.error(
                            error
                          )
                      );
                  }
                }

                concluirModulo={
                  m => {

                    modulos
                      .concluir(m)
                      .catch(
                        (
                          error:
                            unknown
                        ) =>
                          console.error(
                            error
                          )
                      );
                  }
                }
                abrirModulo={
                  m => {

                    abrirModuloExecucao(
                      m
                    ).catch(
                      (
                        error:
                          unknown
                      ) =>
                        console.error(
                          error
                        )
                    );
                  }
                }

                responderPerguntaModulo={
                  (
                    pergunta:
                      IPerguntaRapidaExecucao,
                    alternativaIds:
                      string[]
                  ) =>
                    moduloExecucao
                      .responderPergunta(
                        pergunta,
                        alternativaIds
                      )
                }

                concluirModuloExecucao={
                  concluirModuloExecucao
                }

                iniciarAvaliacao={() => {

                  iniciarAvaliacao()
                    .catch(
                      (
                        error:
                          unknown
                      ) =>
                        console.error(
                          error
                        )
                    );
                }}

                avaliacao={
                  avaliacao.avaliacao
                }

                carregandoAvaliacao={
                  avaliacao.carregando
                }

                erroAvaliacao={
                  avaliacao.erro
                }

                tentativasAvaliacao={
                  avaliacao.tentativas
                }

                envioAvaliacaoPreparado={
                  avaliacao.envioPreparado
                }

                resultadoAvaliacao={
                  avaliacao.resultado
                }

                processandoAvaliacao={
                  avaliacao.processando
                }

                enviarAvaliacao={
                  enviarAvaliacao
                }

                salvarNovoTreinamento={
                  salvarNovoTreinamento
                }

                fluxoCriacaoTreinamentoId={
                  fluxoCriacaoTreinamentoId
                }

                avancarFluxoTreinamentoParaAvaliacao={
                  avancarFluxoTreinamentoParaAvaliacao
                }

                navegarEtapaFluxoTreinamento={
                  navegarEtapaFluxoTreinamento
                }

                atualizarTreinamentoFluxo={
                  atualizarTreinamentoFluxo
                }

                carregarHistoricoTreinamento={
                  carregarHistoricoTreinamento
                }

                treinamentoEmTesteId={
                  treinamentoEmTesteId
                }

                analisarRemocaoTreinamento={
                  analisarRemocaoTreinamento
                }

                removerTreinamento={
                  removerTreinamento
                }

                testarTreinamento={
                  testarTreinamento
                }

                sairModoTeste={
                  sairModoTeste
                }

                atribuicaoAreaService={
                  atribuicaoAreaService
                }

                concluirFluxoCriacaoTreinamento={
                  concluirFluxoCriacaoTreinamento
                }

                treinamentosAdministrativos={
                  treinamentosNoEscopo
                }

                treinamentosCatalogo={
                  treinamentosCatalogo
                }

                catalogoRecortado={
                  !!escopoCatalogo
                }

                areasCatalogoNomes={
                  areasCatalogoNomes
                }

                carregandoGestaoTreinamentos={
                  gestaoTreinamentos.carregando
                }

                erroGestaoTreinamentos={
                  gestaoTreinamentos.erro
                }

                processandoTreinamentoId={
                  gestaoTreinamentos.processandoId
                }

                abrirFluxoEdicaoTreinamento={
                  abrirFluxoEdicaoTreinamento
                }

                definirTreinamentoAtivo={
                  gestaoTreinamentos.definirAtivo
                }
                trilhasAdministrativas={
                  gestaoTrilhas.trilhas
                }

                trilhaAdministrativaSelecionada={
                  gestaoTrilhas.trilhaSelecionada
                }

                treinamentosTrilhaAdministrativa={
                  gestaoTrilhas.treinamentosTrilha
                }

                areasTrilhaAdministrativa={
                  gestaoTrilhas.areasTrilha
                }

                carregandoGestaoTrilhas={
                  gestaoTrilhas.carregando
                }

                carregandoConteudoTrilha={
                  gestaoTrilhas.carregandoConteudo
                }

                processandoGestaoTrilhas={
                  gestaoTrilhas.processando
                }

                erroGestaoTrilhas={
                  gestaoTrilhas.erro
                }

                selecionarTrilhaAdministrativa={
                  gestaoTrilhas.selecionarTrilha
                }

                limparTrilhaAdministrativa={
                  gestaoTrilhas.limparSelecao
                }

                criarTrilhaAdministrativa={
                  gestaoTrilhas.criarTrilha
                }

                editarTrilhaAdministrativa={
                  gestaoTrilhas.editarTrilha
                }

                definirTrilhaAtiva={
                  gestaoTrilhas.definirTrilhaAtiva
                }

                salvarTreinamentosTrilha={
                  gestaoTrilhas.salvarTreinamentos
                }

                salvarAreasTrilha={
                  gestaoTrilhas.salvarAreas
                }



                modulosAdministrativos={
                  gestaoModulos.modulos
                }

                treinamentoModuloSelecionadoId={
                  gestaoModulos.treinamentoId
                }

                carregandoGestaoModulos={
                  gestaoModulos.carregando
                }

                processandoGestaoModulos={
                  gestaoModulos.processando
                }

                erroGestaoModulos={
                  gestaoModulos.erro
                }

                selecionarTreinamentoModulo={
                  gestaoModulos.selecionarTreinamento
                }

                criarModuloAdministrativo={
                  gestaoModulos.criar
                }

                editarModuloAdministrativo={
                  gestaoModulos.editar
                }

                definirModuloAtivo={
                  gestaoModulos.definirAtivo
                }

                reordenarModulos={
                  gestaoModulos.reordenar
                }

                analisarRemocaoModulo={
                  analisarRemocaoModulo
                }

                removerModulo={
                  removerModulo
                }

                analisarModulosJson={
                  analisarModulosJson
                }

                confirmarImportacaoModulosJson={
                  confirmarImportacaoModulosJson
                }

                atualizarModuloJson={
                  atualizarModuloJson
                }

                atualizarModulosEmLote={
                  atualizarModulosEmLote
                }

                moduloConteudoSelecionadoId={
                  gestaoModuloConteudos.moduloId
                }

                conteudosModuloAdministrativos={
                  gestaoModuloConteudos.conteudos
                }

                carregandoConteudosModulo={
                  gestaoModuloConteudos.carregando
                }

                processandoConteudosModulo={
                  gestaoModuloConteudos.processando
                }

                erroConteudosModulo={
                  gestaoModuloConteudos.erro
                }

                selecionarModuloConteudo={
                  gestaoModuloConteudos.selecionarModulo
                }

                limparModuloConteudo={
                  gestaoModuloConteudos.limpar
                }

                criarConteudoModulo={
                  gestaoModuloConteudos.criar
                }

                editarConteudoModulo={
                  gestaoModuloConteudos.editar
                }

                definirConteudoModuloAtivo={
                  gestaoModuloConteudos.definirAtivo
                }

                moverConteudoModuloAcima={
                  gestaoModuloConteudos.moverAcima
                }

                moverConteudoModuloAbaixo={
                  gestaoModuloConteudos.moverAbaixo
                }

                reposicionarConteudoModulo={
                  gestaoModuloConteudos.reposicionar
                }

                avaliacoesAdministrativas={
                  gestaoAvaliacoes.avaliacoes
                }

                questoesAdministrativas={
                  gestaoAvaliacoes.questoes
                }

                alternativasAdministrativas={
                  gestaoAvaliacoes.alternativas
                }

                treinamentoAvaliacaoSelecionadoId={
                  gestaoAvaliacoes.treinamentoId
                }

                avaliacaoAdministrativaSelecionada={
                  gestaoAvaliacoes.avaliacaoSelecionada
                }

                questaoAdministrativaSelecionada={
                  gestaoAvaliacoes.questaoSelecionada
                }

                carregandoGestaoAvaliacoes={
                  gestaoAvaliacoes.carregando
                }

                processandoGestaoAvaliacoes={
                  gestaoAvaliacoes.processando
                }

                erroGestaoAvaliacoes={
                  gestaoAvaliacoes.erro
                }

                selecionarTreinamentoAvaliacao={
                  gestaoAvaliacoes.selecionarTreinamento
                }

                selecionarAvaliacaoAdministrativa={
                  gestaoAvaliacoes.selecionarAvaliacao
                }

                selecionarQuestaoAdministrativa={
                  gestaoAvaliacoes.selecionarQuestao
                }

                criarAvaliacaoAdministrativa={
                  gestaoAvaliacoes.criarAvaliacao
                }

                editarAvaliacaoAdministrativa={
                  gestaoAvaliacoes.editarAvaliacao
                }

                definirAvaliacaoAtiva={
                  gestaoAvaliacoes.definirAvaliacaoAtiva
                }

                criarQuestaoAdministrativa={
                  gestaoAvaliacoes.criarQuestao
                }

                criarQuestaoCompletaAdministrativa={
                  gestaoAvaliacoes.criarQuestaoCompleta
                }

                editarQuestaoAdministrativa={
                  gestaoAvaliacoes.editarQuestao
                }

                definirQuestaoAtiva={
                  gestaoAvaliacoes.definirQuestaoAtiva
                }

                criarAlternativaAdministrativa={
                  gestaoAvaliacoes.criarAlternativa
                }

                editarAlternativaAdministrativa={
                  gestaoAvaliacoes.editarAlternativa
                }

                definirAlternativaAtiva={
                  gestaoAvaliacoes.definirAlternativaAtiva
                }

                importarAvaliacaoJson={
                  importarAvaliacaoJson
                }

                usuariosAtribuicao={
                  gestaoAtribuicoes.usuarios.filter(
                    usuario =>
                      pessoaNoEscopo(
                        escopoPessoas,
                        usuario
                      )
                  )
                }

                trilhasAtribuicao={
                  gestaoAtribuicoes.trilhas
                }

                carregandoAtribuicoes={
                  gestaoAtribuicoes.carregando
                }

                processandoAtribuicao={
                  gestaoAtribuicoes.processando
                }

                erroAtribuicao={
                  gestaoAtribuicoes.erro
                }

                resultadoAtribuicao={
                  gestaoAtribuicoes.resultado
                }

                processarAtribuicao={
                  gestaoAtribuicoes.atribuir
                }

                limparResultadoAtribuicao={
                  gestaoAtribuicoes.limparResultado
                }

                contextoAcesso={
                  autorizacao.contexto
                }

                carregandoAutorizacao={
                  autorizacao.carregando
                }

                erroAutorizacao={
                  autorizacao.erro
                }

                usuarioEmail={
                  userEmail
                }

                onRecarregarAutorizacao={() => {
                  autorizacao.recarregar()
                    .catch(
                      (error: unknown) =>
                        console.error(error)
                    );
                }}

                areasAdministrativas={
                  gestaoAreas.areas
                }

                usuariosDisponiveisArea={
                  gestaoAreas.usuarios
                }

                usuariosAreasAdministrativos={
                  gestaoAreas.usuariosAreas
                }

                carregandoGestaoAreas={
                  gestaoAreas.carregando
                }

                processandoGestaoAreas={
                  gestaoAreas.processando
                }

                erroGestaoAreas={
                  gestaoAreas.erro
                }

                criarAreaAdministrativa={
                  gestaoAreas.criarArea
                }

                editarAreaAdministrativa={
                  gestaoAreas.editarArea
                }

                definirAreaAtiva={
                  gestaoAreas.definirAreaAtiva
                }

                vincularUsuarioArea={
                  gestaoAreas.vincularUsuario
                }

                editarUsuarioArea={
                  gestaoAreas.editarUsuarioArea
                }

                definirUsuarioAreaAtivo={
                  gestaoAreas.definirUsuarioAreaAtivo
                }

                statusDocumentos={
                  gestaoDocumentos.statusDocumentos
                }

                documentosAdministrativos={
                  documentosAdministrativosVisiveis
                }

                documentoAdministrativoSelecionado={
                  gestaoDocumentos.documentoSelecionado
                }

                revisoesAdministrativas={
                  gestaoDocumentos.revisoes
                }
                treinamentosDocumentoAdministrativos={
                  documentoTreinamentos.vinculos
                }

                carregandoTreinamentosDocumento={
                  documentoTreinamentos.carregando
                }

                processandoTreinamentosDocumento={
                  documentoTreinamentos.processando
                }

                erroTreinamentosDocumento={
                  documentoTreinamentos.erro
                }

                vincularTreinamentoDocumento={(
                  documentoId,
                  treinamentoId,
                  obrigatorio,
                  ordem,
                  observacao
                ) =>
                  documentoTreinamentos
                    .vincular(
                      documentoId,
                      treinamentoId,
                      obrigatorio,
                      ordem,
                      observacao
                    )
                }

                desativarTreinamentoDocumento={(
                  documentoId,
                  relacaoId
                ) =>
                  documentoTreinamentos
                    .desativar(
                      documentoId,
                      relacaoId
                    )
                }

                carregandoGestaoDocumentos={
                  gestaoDocumentos.carregando
                }

                processandoGestaoDocumentos={
                  gestaoDocumentos.processando
                }

                erroGestaoDocumentos={
                  gestaoDocumentos.erro
                }

                selecionarDocumentoAdministrativo={
                  async documento => {

                    await gestaoDocumentos
                      .selecionarDocumento(
                        documento
                      );

                    await documentoTreinamentos
                      .carregar(
                        documento.id
                      );
                  }
                }

                criarDocumentoAdministrativo={
                  gestaoDocumentos.criarDocumentoCompleto
                }
                criarRevisaoAdministrativa={
                  gestaoDocumentos.criarRevisaoComArquivo
                }

                enviarRevisaoParaRevisao={
                  gestaoDocumentos
                    .enviarRevisaoParaRevisao
                }

                enviarRevisaoParaAprovacao={
                  gestaoDocumentos
                    .enviarRevisaoParaAprovacao
                }

                devolverRevisaoParaElaboracao={
                  gestaoDocumentos
                    .devolverRevisaoParaElaboracao
                }
                limparDocumentoAdministrativo={
                  () => {
                    gestaoDocumentos
                      .limparSelecao();

                    documentoTreinamentos
                      .limpar();
                  }
                }

                processandoPublicacao={
                  revisaoDocumento.processando
                }

                erroPublicacao={
                  revisaoDocumento.erro
                }

                resultadoPublicacao={
                  revisaoDocumento.resultado
                }

                publicarRevisao={
                  revisaoDocumento.publicar
                }

                limparResultadoPublicacao={
                  revisaoDocumento.limparResultado
                }

                itensConformidade={
                  conformidadeVisivel.itens
                }

                resumoConformidade={
                  conformidadeVisivel.resumo
                }

                carregandoConformidade={
                  conformidade.carregando || gestaoAreas.carregando
                }

                erroConformidade={
                  conformidade.erro || gestaoAreas.erro
                }
              />

            </div>

          </main>

        </div>

      </div>
    );
  };

export default PortalTreinamentos;