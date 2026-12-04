import * as React from 'react';

import ResponsaveisResumo from '../../components/fluxo/ResponsaveisResumo';

import {
  ehAdministrador
} from '../../services/DocumentoVisibilidade';

import {
  IDocumento,
  IDocumentoEvento,
  IDocumentoRevisao
} from '../../models/Documento';

import PageHeader from
  '../../components/layout/PageHeader';

import EmptyState from
  '../../components/common/EmptyState';

import {
  IContextoAcesso
} from '../../services/AutorizacaoService';

import {
  IUsuarioAreaAdmin
} from '../../services/AreaAdminService';

import {
  IPublicarRevisao,
  IResultadoPublicacaoRevisao
} from '../../services/RevisaoDocumentoAdminService';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  SharePointDocumentoService
} from '../../services/sharepoint/SharePointDocumentoService';

import {
  calcularProximaRevisao,
  estagioRevisao,
  obterRevisaoEmAndamento,
  obterRevisaoVigente
} from '../../services/DocumentoRevisaoFluxoService';

import {
  useDocumentoRevisaoFluxo
} from '../../hooks/useDocumentoRevisaoFluxo';

import PublicarRevisaoModal from
  '../Gestao/PublicarRevisaoModal';

import ResultadoPublicacaoRevisaoCard from
  '../Gestao/ResultadoPublicacaoRevisaoCard';

import ExcluirDocumentoModal from './ExcluirDocumentoModal';

import {
  DocumentoExclusaoService
} from '../../services/DocumentoExclusaoService';

import RevisaoEditorModal, {
  IRevisaoEditorDados
} from './RevisaoEditorModal';

import DocumentoHistoricoTab from
  './DocumentoHistoricoTab';

import {
  compararRevisoes
} from '../../utils/numeracaoRevisao';

import {
  formatarDataCurta,
  vencimentoDocumento
} from '../../utils/vencimentoDocumento';

import PreviaDocumentoModal from
  './PreviaDocumentoModal';

import {
  urlParaAbrir
} from './DocumentosTabelaCelulas';

import AcoesFluxoRevisao from
  './AcoesFluxoRevisao';

import DocumentoReferenciasTab from
  './DocumentoReferenciasTab';

import EdicaoAdministradorModal from
  './EdicaoAdministradorModal';

import FluxoRevisaoTab from
  './FluxoRevisaoTab';


import {
  FEATURE_FLAGS,
  fluxoNoDataverse
} from '../../constants/featureFlags';

import {
  IRevisaoSegueFluxo,
  useRevisaoSegueFluxo
} from '../../hooks/useRevisaoSegueFluxo';

export interface IDocumentoDetalhePageProps {
  documento?: IDocumento;

  revisoes:
    IDocumentoRevisao[];

  carregando:
    boolean;

  erro:
    string;

  // Usados para o fluxo de aprovação: só o Gestor da área do
  // documento (ou um Administrador) pode aprovar e publicar.
  contexto?:
    IContextoAcesso;

  usuariosAreas:
    IUsuarioAreaAdmin[];

  processando:
    boolean;

  // Serviços para criar/editar revisões e gravar o histórico. Se não
  // forem informados, a tela funciona como antes (só leitura + fluxo
  // básico pelos callbacks abaixo).
  dataverseService?:
    DataverseService;

  sharePointDocumentoService?:
    SharePointDocumentoService;

  onRecarregarRevisoes?:
    () => Promise<void>;

  // Mantido por compatibilidade — a etapa "Revisão" não existe mais.
  onEnviarRevisao:
    (
      revisao:
        IDocumentoRevisao
    ) => Promise<void>;

  onEnviarAprovacao:
    (
      revisao:
        IDocumentoRevisao
    ) => Promise<void>;

  onDevolverElaboracao:
    (
      revisao:
        IDocumentoRevisao
    ) => Promise<void>;

  processandoPublicacao:
    boolean;

  erroPublicacao:
    string;

  resultadoPublicacao?:
    IResultadoPublicacaoRevisao;

  onPublicarRevisao:
    (
      dados:
        IPublicarRevisao
    ) => Promise<IResultadoPublicacaoRevisao>;

  onLimparResultadoPublicacao:
    () => void;

  // Abre o processo do documento no módulo Processos (modo de teste).
  onAbrirProcesso?:
    (
      processoId: string
    ) => void;

  onVoltar:
    () => void;

  // Depois de excluir o documento (recarrega as listas).
  onDocumentoExcluido?:
    () => Promise<void> | void;

  // Abre outro documento pelo id (links dos documentos referenciados).
  // Devolve false quando o documento não foi encontrado.
  onAbrirDocumento?:
    (documentoId: string) => Promise<boolean> | void;
}

// ============================================================
// IDENTIDADE VISUAL
// ============================================================

const COR_AZUL = '#202A44';
const COR_CIANO = '#05C3DD';
const COR_INDIGO = '#485CC7';

// ============================================================
// UTILITÁRIOS
// ============================================================

const formatarData = (
  valor?: string
): string => {

  if (!valor) {
    return '-';
  }

  // Colunas "Somente data" vêm como "AAAA-MM-DD". new Date() lê isso
  // como meia-noite UTC, que no Brasil vira o dia ANTERIOR. Formata
  // direto do texto para não deslocar a data.
  const somenteData =
    valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (somenteData) {
    return `${somenteData[3]}/${somenteData[2]}/${somenteData[1]}`;
  }

  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime()
    )
  ) {
    return valor;
  }

  return data.toLocaleDateString(
    'pt-BR'
  );
};

const estiloSeta = (
  desabilitado: boolean
): React.CSSProperties => ({
  width: '28px',
  height: '28px',
  borderRadius: '50%',
  border: '1px solid #D9D9D6',
  background: '#FFFFFF',
  color: '#202A44',
  fontSize: '18px',
  lineHeight: '24px',
  fontWeight: 700,
  padding: 0,
  cursor: desabilitado ? 'not-allowed' : 'pointer',
  opacity: desabilitado ? 0.35 : 1
});

const valorOuTraco = (
  valor?: string
): string =>
  valor && valor.trim() && valor.trim() !== '-'
    ? valor
    : '-';

// ============================================================
// COMPONENTES AUXILIARES
// ============================================================

const Informacao:
  React.FC<{
    titulo: string;
    valor: string;
  }> = ({
    titulo,
    valor
  }) => (

    <div>
      <span
        style={{
          display: 'block',
          color: '#64748b',
          fontSize: '12px'
        }}
      >
        {titulo}
      </span>

      <strong
        style={{
          display: 'block',
          marginTop: '3px',
          color: '#334155',
          fontSize: '13px'
        }}
      >
        {valor}
      </strong>
    </div>
  );

// Item da barra de resumo (rótulo pequeno + valor).
const ItemResumo:
  React.FC<{
    titulo: string;
    children: React.ReactNode;
  }> = ({
    titulo,
    children
  }) => (

    <div
      style={{
        minWidth: 0,
        padding: '2px 0'
      }}
    >
      <span
        style={{
          display: 'block',
          color: '#64748b',
          fontSize: '11.5px',
          marginBottom: '4px'
        }}
      >
        {titulo}
      </span>

      <div
        style={{
          color: COR_AZUL,
          fontSize: '13.5px',
          fontWeight: 600,
          lineHeight: 1.4
        }}
      >
        {children}
      </div>
    </div>
  );

// ============================================================
// PROCESSO VINCULADO (item do resumo)
//
// Mostra o processo do documento (dgt_documentoprocesso) e a etapa
// do fluxo de revisão em que ele está. Quando não há processo, ou
// há vários sem principal, leva para a aba "Fluxo de revisão",
// onde o vínculo é feito.
// ============================================================

const estiloEtapa = (
  tipo: 'ativo' | 'neutro' | 'atencao'
): React.CSSProperties => ({
  display: 'inline-block',
  marginTop: '5px',
  padding: '2px 8px',
  borderRadius: '10px',
  fontSize: '11.5px',
  fontWeight: 700,
  lineHeight: 1.4,
  color: tipo === 'atencao' ? COR_INDIGO : COR_AZUL,
  background:
    tipo === 'ativo'
      ? '#E6F9FC'
      : tipo === 'atencao'
        ? '#E8EAF8'
        : '#F2F2F2',
  border:
    tipo === 'ativo'
      ? `1px solid ${COR_CIANO}`
      : '1px solid transparent'
});

const estiloLinkResumo: React.CSSProperties = {
  padding: 0,
  border: 0,
  background: 'transparent',
  color: COR_INDIGO,
  fontSize: '12.5px',
  fontWeight: 700,
  textDecoration: 'underline',
  cursor: 'pointer',
  textAlign: 'left'
};

const ProcessoDoDocumento:
  React.FC<{
    info: IRevisaoSegueFluxo;
    revisaoEmAndamento: string;
    revisaoVigente: string;
    onAbrirProcesso?: (processoId: string) => void;
    onIrParaFluxo: () => void;
  }> = ({
    info,
    revisaoEmAndamento,
    revisaoVigente,
    onAbrirProcesso,
    onIrParaFluxo
  }) => {

    if (info.verificando && !info.situacao && !info.processoNome) {
      return <span style={{ color: '#64748B', fontWeight: 500 }}>Verificando…</span>;
    }

    if (info.situacao === 'erro') {
      return (
        <span style={{ color: '#64748B', fontWeight: 500 }}>
          Não foi possível ler os processos
        </span>
      );
    }

    if (info.situacao === 'semProcesso') {
      return (
        <div>
          <span>Não vinculado</span>
          <br />
          <button type="button" style={estiloLinkResumo} onClick={onIrParaFluxo}>
            Vincular a um fluxo
          </button>
        </div>
      );
    }

    if (info.situacao === 'variosProcessos') {
      return (
        <div>
          <span>{info.totalProcessos} fluxos vinculados</span>
          <br />
          <button type="button" style={estiloLinkResumo} onClick={onIrParaFluxo}>
            Definir o fluxo principal
          </button>
        </div>
      );
    }

    if (info.situacao === 'processoIndisponivel') {
      return (
        <div>
          <span>Fluxo inativo ou sem acesso</span>
          <br />
          <button type="button" style={estiloLinkResumo} onClick={onIrParaFluxo}>
            Ver vínculo
          </button>
        </div>
      );
    }

    const nome =
      [info.processoCodigo, info.processoNome]
        .filter(item => !!item && !!item.trim())
        .join(' — ') || '-';

    const versao =
      info.fluxoVersao ? ` · fluxo v${info.fluxoVersao}` : '';

    let etapa: { texto: string; tipo: 'ativo' | 'neutro' | 'atencao'; dica: string } | undefined;

    switch (info.situacao) {

      case 'emAndamento':
        etapa = info.etapaAtual
          ? {
            texto: `Etapa: ${info.etapaAtual}${revisaoEmAndamento ? ` (${revisaoEmAndamento})` : ''}`,
            tipo: 'ativo',
            dica: `Etapa atual do fluxo de revisão${versao}.`
          }
          : {
            texto: 'Fluxo em andamento',
            tipo: 'ativo',
            dica: `Revisão em andamento no fluxo do processo${versao}.`
          };
        break;

      case 'aguardandoInicio':
        etapa = {
          texto: `Aguardando início${info.etapaAtual ? ` · 1ª etapa: ${info.etapaAtual}` : ''}`,
          tipo: 'ativo',
          dica: 'O fluxo começa ao abrir a aba "Fluxo de revisão".'
        };
        break;

      case 'concluido':
        etapa = {
          texto: `Fluxo concluído${revisaoVigente ? ` · ${revisaoVigente} vigente` : ''}`,
          tipo: 'neutro',
          dica:
            [
              info.ultimaEtapa ? `Última etapa: ${info.ultimaEtapa}.` : '',
              info.concluidoEm ? `Concluído em ${formatarDataCurta(info.concluidoEm)}.` : '',
              versao ? `Fluxo${versao.replace(' · fluxo', '')}.` : ''
            ].filter(item => !!item).join(' ')
        };
        break;

      case 'semRevisaoEmAndamento':
        etapa = {
          texto: 'Sem revisão em andamento',
          tipo: 'neutro',
          dica: `A próxima revisão seguirá o fluxo publicado do processo${versao}.`
        };
        break;

      case 'semFluxoPublicado':
        etapa = revisaoEmAndamento
          ? {
            texto: 'Sem fluxo publicado · documento não avança',
            tipo: 'atencao',
            dica:
              `A ${revisaoEmAndamento} não pode ser enviada enquanto o processo não tiver fluxo publicado. ` +
              'Publique o fluxo no módulo Processos; a revisão passa a segui-lo automaticamente.'
          }
          : {
            texto: 'Fluxo sem versão publicada',
            tipo: 'atencao',
            dica: 'Publique o fluxo no módulo Processos para que as revisões o sigam.'
          };
        break;

      case 'foraDoFluxo':
        etapa = {
          texto: info.etapaAtual
            ? `Etapa: ${info.etapaAtual} · fluxo padrão${revisaoEmAndamento ? ` (${revisaoEmAndamento})` : ''}`
            : `Fluxo padrão${revisaoEmAndamento ? ` (${revisaoEmAndamento})` : ''}`,
          tipo: 'atencao',
          dica:
            'Esta revisão já avançou no fluxo padrão antes de o processo ter fluxo publicado e será concluída nele. ' +
            `A próxima revisão seguirá o fluxo do processo${versao}.`
        };
        break;

      default:
        etapa = undefined;
    }

    return (
      <div>
        {
          onAbrirProcesso && info.processoId
            ? (
              <button
                type="button"
                title="Abrir o fluxo (Processos → Fluxos)"
                onClick={() => onAbrirProcesso(info.processoId)}
                style={{
                  ...estiloLinkResumo,
                  color: COR_AZUL,
                  fontSize: '13.5px',
                  fontWeight: 600,
                  textDecoration: 'none',
                  borderBottom: `1px dashed ${COR_CIANO}`
                }}
              >
                {nome}
              </button>
            )
            : <span>{nome}</span>
        }

        {
          info.totalProcessos > 1 && (
            <span style={{ marginLeft: '6px', color: '#64748B', fontSize: '11.5px', fontWeight: 500 }}>
              (principal · +{info.totalProcessos - 1})
            </span>
          )
        }

        {
          etapa && (
            <div>
              <span style={estiloEtapa(etapa.tipo)} title={etapa.dica}>
                {etapa.texto}
              </span>
            </div>
          )
        }
      </div>
    );
  };

const BlocoTexto:
  React.FC<{
    titulo: string;
    texto: string;
  }> = ({
    titulo,
    texto
  }) => (

    <div>
      <span
        style={{
          display: 'block',
          color: '#64748b',
          fontSize: '12px'
        }}
      >
        {titulo}
      </span>

      <p
        style={{
          margin: '3px 0 0',
          color: '#334155',
          fontSize: '13px',
          lineHeight: 1.5,
          whiteSpace: 'pre-wrap'
        }}
      >
        {texto}
      </p>
    </div>
  );

// Selo de status exibido no canto de cada revisão.
const seloStatus = (
  revisao: IDocumentoRevisao,
  vigenteAtualId: string
): { texto: string; cor: string; fundo: string } => {

  const estagio =
    estagioRevisao(revisao.status);

  if (estagio === 'vigente') {
    return revisao.id === vigenteAtualId
      ? { texto: 'Vigente', cor: '#107C10', fundo: '#E7F6EC' }
      : { texto: 'Obsoleta', cor: '#B42318', fundo: '#FDE7E9' };
  }

  if (estagio === 'cancelada') {
    return { texto: 'Cancelada', cor: '#5E6670', fundo: '#F2F2F2' };
  }

  if (estagio === 'aprovacao') {
    return { texto: 'Aguardando aprovação', cor: '#B45309', fundo: '#FFF4E5' };
  }

  if (estagio === 'revisao') {
    return { texto: 'Revisão (legado)', cor: '#0F6CBD', fundo: '#E8F2FF' };
  }

  return { texto: 'Em elaboração', cor: COR_INDIGO, fundo: '#E8EAF8' };
};

// Último evento de reprovação desta revisão, se ele for o evento de
// fluxo mais recente (ou seja, a revisão ainda não foi reenviada).
const obterReprovacaoPendente = (
  revisao: IDocumentoRevisao,
  eventos: IDocumentoEvento[]
): IDocumentoEvento | undefined => {

  const doFluxo =
    eventos.filter(
      evento =>
        evento.revisaoId === revisao.id &&
        (
          evento.tipo === 'REPROVADA' ||
          evento.tipo === 'ENVIADA_APROVACAO'
        )
    );

  // eventos já vêm do mais recente para o mais antigo
  return doFluxo.length > 0 &&
    doFluxo[0].tipo === 'REPROVADA'
    ? doFluxo[0]
    : undefined;
};

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================

type Aba = 'revisoes' | 'historico' | 'fluxo' | 'referencias';

const DocumentoDetalhePage:
  React.FC<IDocumentoDetalhePageProps> = ({

    documento,
    revisoes,
    carregando,
    erro,
    contexto,
    usuariosAreas,
    processando,
    dataverseService,
    sharePointDocumentoService,
    onRecarregarRevisoes,
    onEnviarAprovacao,
    onDevolverElaboracao,
    processandoPublicacao,
    erroPublicacao,
    resultadoPublicacao,
    onPublicarRevisao,
    onLimparResultadoPublicacao,
    onAbrirProcesso,
    onVoltar,
    onDocumentoExcluido,
    onAbrirDocumento

  }) => {

    // Exclusão do documento (administrador; libera o código).
    const [
      mostrarExclusao,
      setMostrarExclusao
    ] = React.useState(false);

    // Edição como administrador (documento completamente editável).
    const [
      mostrarEdicaoAdmin,
      setMostrarEdicaoAdmin
    ] = React.useState(false);

    // Remonta a aba do fluxo depois da edição administrativa (relê os
    // metadados e a tramitação).
    const [
      versaoEdicaoAdmin,
      setVersaoEdicaoAdmin
    ] = React.useState(0);

    const servicoExclusao =
      React.useMemo(
        () =>
          dataverseService
            ? new DocumentoExclusaoService(dataverseService, sharePointDocumentoService)
            : undefined,
        [dataverseService, sharePointDocumentoService]
      );

    const [aba, setAba] =
      React.useState<Aba>('revisoes');

    // Ao trocar de documento (ex.: link de um documento referenciado),
    // volta para a aba Revisão.
    React.useEffect(
      () => {
        setAba('revisoes');
      },
      [documento ? documento.id : undefined]
    );

    // Link dos documentos referenciados.
    const abrirDocumentoReferenciado =
      onAbrirDocumento
        ? (documentoId: string): void => {
          Promise.resolve(onAbrirDocumento(documentoId))
            .then(abriu => {
              if (abriu === false) {
                window.alert('Documento não encontrado ou sem permissão de acesso.');
              }
            })
            .catch(falha => console.error(falha));
        }
        : undefined;

    const [
      revisaoParaPublicar,
      setRevisaoParaPublicar
    ] =
      React.useState<
        IDocumentoRevisao | undefined
      >(undefined);

    const [
      revisaoParaReprovar,
      setRevisaoParaReprovar
    ] =
      React.useState<
        IDocumentoRevisao | undefined
      >(undefined);

    const [
      motivoReprovacao,
      setMotivoReprovacao
    ] =
      React.useState('');

    const [
      editor,
      setEditor
    ] =
      React.useState<
        | { modo: 'criar' }
        | { modo: 'editar'; revisao: IDocumentoRevisao }
        | undefined
      >(undefined);

    const [
      erroLegado,
      setErroLegado
    ] =
      React.useState('');

    // Revisão cujo arquivo está sendo pré-visualizado.
    const [
      revisaoEmPrevia,
      setRevisaoEmPrevia
    ] =
      React.useState<
        IDocumentoRevisao | undefined
      >(undefined);

    const fecharPrevia =
      React.useCallback(
        () => setRevisaoEmPrevia(undefined),
        []
      );

    const usuarioFluxo =
      React.useMemo(
        () => ({
          id: contexto?.usuarioId || '',
          nome: contexto?.nome || contexto?.email || ''
        }),
        [
          contexto
        ]
      );

    const recarregar =
      React.useCallback(
        async (): Promise<void> => {
          if (onRecarregarRevisoes) {
            await onRecarregarRevisoes();
          }
        },
        [
          onRecarregarRevisoes
        ]
      );

    const fluxo =
      useDocumentoRevisaoFluxo(
        dataverseService,
        sharePointDocumentoService,
        documento,
        revisoes,
        usuarioFluxo,
        recarregar
      );

    const fluxoDisponivel =
      !!dataverseService &&
      !!sharePointDocumentoService;

    const ocupado =
      processando ||
      fluxo.processando;

    // Gestores ativos da área deste documento — são os únicos que
    // podem aprovar e publicar, além de um Administrador.
    const gestoresDaArea =
      React.useMemo(
        () => {

          if (
            !documento?.areaId
          ) {
            return [];
          }

          return usuariosAreas.filter(
            vinculo =>
              vinculo.areaId === documento.areaId &&
              vinculo.perfil === 'Gestor' &&
              vinculo.ativo
          );
        },
        [
          documento,
          usuariosAreas
        ]
      );

    const podeAprovar =
      React.useMemo(
        () => {

          if (
            ehAdministrador(contexto)
          ) {
            return true;
          }

          const email =
            (contexto?.email || '')
              .trim()
              .toLowerCase();

          if (
            !email
          ) {
            return false;
          }

          return gestoresDaArea.some(
            vinculo =>
              vinculo.usuarioEmail
                .trim()
                .toLowerCase() === email
          );
        },
        [
          contexto,
          gestoresDaArea
        ]
      );

    // Quem pode abrir e editar revisões: quem gerencia documentos,
    // quem aprova na área, ou o responsável pelo documento.
    const podeEditar =
      React.useMemo(
        () => {

          if (!contexto) {
            return false;
          }

          if (
            contexto.podeGerenciarDocumentos ||
            podeAprovar
          ) {
            return true;
          }

          const responsavel =
            (documento?.responsavelId || '')
              .replace(/[{}]/g, '')
              .toLowerCase();

          const usuario =
            (contexto.usuarioId || '')
              .replace(/[{}]/g, '')
              .toLowerCase();

          return !!responsavel && responsavel === usuario;
        },
        [
          contexto,
          podeAprovar,
          documento
        ]
      );

    const revisaoVigente =
      React.useMemo(
        () => obterRevisaoVigente(revisoes),
        [revisoes]
      );

    const revisaoEmAndamento =
      React.useMemo(
        () => obterRevisaoEmAndamento(revisoes),
        [revisoes]
      );

    // Revisão governada pelo fluxo do processo (modo Dataverse): os
    // botões do fluxo fixo antigo dão lugar à aba "Fluxo de revisão".
    const [versaoFluxo, setVersaoFluxo] = React.useState<number>(0);
    const segueFluxo = useRevisaoSegueFluxo(
      documento,
      revisaoEmAndamento ? revisaoEmAndamento.id : undefined,
      dataverseService,
      versaoFluxo,
      revisaoVigente ? revisaoVigente.id : undefined,
      revisaoEmAndamento ? (revisaoEmAndamento.status || '') : undefined,
      contexto ? contexto.usuarioId : undefined
    );

    // Ao sair da aba "Fluxo de revisão" relê o processo do documento:
    // o vínculo (ou o processo principal) pode ter sido alterado lá.
    const abaAnterior =
      React.useRef<Aba>(aba);

    React.useEffect(
      () => {
        if (abaAnterior.current === 'fluxo' && aba !== 'fluxo') {
          setVersaoFluxo(atual => atual + 1);
        }
        abaAnterior.current = aba;
      },
      [aba]
    );

    const proximaRevisao =
      React.useMemo(
        () => calcularProximaRevisao(revisoes),
        [revisoes]
      );

    // ==========================================================
    // REVISÃO EXIBIDA (lista suspensa)
    // Mostra uma revisão por vez. Padrão: a vigente. As anteriores
    // podem ser consultadas, mas aparecem com a tarja de OBSOLETA.
    // ==========================================================

    const [
      revisaoSelecionadaId,
      setRevisaoSelecionadaId
    ] =
      React.useState('');

    // Depois de criar uma nova revisão, seleciona ela automaticamente
    // assim que a lista for recarregada.
    const selecionarEmAndamentoAoRecarregar =
      React.useRef(false);

    React.useEffect(
      () => {

        if (
          selecionarEmAndamentoAoRecarregar.current &&
          revisaoEmAndamento
        ) {
          selecionarEmAndamentoAoRecarregar.current = false;
          setRevisaoSelecionadaId(revisaoEmAndamento.id);
          return;
        }

        const existe =
          revisoes.some(
            revisao => revisao.id === revisaoSelecionadaId
          );

        if (!existe) {
          setRevisaoSelecionadaId(
            revisaoVigente?.id ||
            revisaoEmAndamento?.id ||
            (revisoes.length > 0 ? revisoes[0].id : '')
          );
        }
      },
      [
        revisoes,
        revisaoVigente,
        revisaoEmAndamento,
        revisaoSelecionadaId
      ]
    );

    // Lista dos números anteriores desta revisão (aberta/fechada).
    const [mostrarNumeros, setMostrarNumeros] =
      React.useState<boolean>(false);

    // Voltou para outro documento → recomeça pela vigente.
    React.useEffect(
      () => {
        setRevisaoSelecionadaId('');
        setMostrarNumeros(false);
        // Abrir outro documento (ou um recém-criado) sempre começa pela
        // aba Revisão, onde está a etapa atual do fluxo.
        setAba('revisoes');
      },
      [
        documento?.id
      ]
    );

    const revisaoExibida =
      revisoes.find(
        revisao => revisao.id === revisaoSelecionadaId
      ) ||
      revisaoVigente ||
      revisaoEmAndamento ||
      revisoes[0];

    // Navegação ‹ › entre as revisões (registros) do documento, da
    // mais antiga para a mais recente.
    const revisoesEmOrdem =
      revisoes
        .slice()
        .sort((a, b) => compararRevisoes(a.revisao, b.revisao));

    const posicaoExibida =
      revisaoExibida
        ? revisoesEmOrdem.findIndex(item => item.id === revisaoExibida.id)
        : -1;

    // Números que ESTA revisão já teve (00A → 00B → 00 → 01A...),
    // tirados dos passos do fluxo, do mais antigo para o mais recente.
    const numerosAnteriores = (
      revisao: IDocumentoRevisao
    ): Array<{ rotulo: string; data: string; origem: string }> => {

      const id =
        (revisao.id || '').replace(/[{}]/g, '').toLowerCase();

      const passos =
        fluxo.eventos
          .filter(
            evento =>
              evento.tipo === 'FLUXO' &&
              !!evento.revisaoNoMomento &&
              (evento.revisaoId || '').replace(/[{}]/g, '').toLowerCase() === id
          )
          // Os eventos chegam do mais recente para o mais antigo. Inverte
          // ANTES de ordenar: passos com a mesma data/hora (a ação e o
          // evento automático que ela gerou, ex.: "Reprovar" e "Nova
          // sub-revisão") ficam na ordem em que aconteceram. Sem isso a
          // trilha mostrava 00A → 00B → 00A → 00B → 00 → 00B.
          .slice()
          .reverse()
          .sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime());

      const lista: Array<{ rotulo: string; data: string; origem: string }> = [];

      passos.forEach(
        passo => {
          const rotulo = passo.revisaoNoMomento as string;
          if (lista.length === 0 || lista[lista.length - 1].rotulo !== rotulo) {
            lista.push({ rotulo, data: passo.data, origem: passo.titulo });
          }
        }
      );

      return lista;
    };

    // Revisão vigente que tornou esta obsoleta: a vigente de menor
    // número acima dela.
    const obterSubstituta = (
      revisao: IDocumentoRevisao
    ): IDocumentoRevisao | undefined =>
      revisoes
        .filter(
          item =>
            estagioRevisao(item.status) === 'vigente' &&
            compararRevisoes(item.revisao, revisao.revisao) > 0
        )
        .sort(
          (a, b) =>
            compararRevisoes(a.revisao, b.revisao)
        )[0];

    // ==========================================================
    // AÇÕES
    // ==========================================================

    const salvarEditor =
      async (
        dados: IRevisaoEditorDados
      ): Promise<boolean> => {

        if (!editor) {
          return false;
        }

        const ok =
          editor.modo === 'criar'
            ? await fluxo.criarNovaRevisao(dados)
            : await fluxo.editarRevisao(
              editor.revisao,
              dados
            );

        if (ok) {
          if (editor.modo === 'criar') {
            selecionarEmAndamentoAoRecarregar.current = true;
          }

          setEditor(undefined);
          setAba('revisoes');
        }

        return ok;
      };

    // Revisão cujos metadados a edição administrativa ajusta: a em
    // andamento ou, sem ela, a mais recente (não cancelada).
    const revisaoParaEdicaoAdmin: IDocumentoRevisao | undefined =
      revisaoEmAndamento ||
      revisoes
        .filter(item => estagioRevisao(item.status) !== 'cancelada')
        .slice()
        .sort((a, b) => compararRevisoes(b.revisao, a.revisao))[0];

    // Regra normal (sem o privilégio de administrador).
    const podeAbrirParaEditarPelaEtapa = (
      revisao: IDocumentoRevisao | undefined
    ): boolean => {

      if (!revisao || !podeEditar || !revisaoEmAndamento || revisao.id !== revisaoEmAndamento.id) {
        return false;
      }

      return segueFluxo.segue
        ? segueFluxo.permiteEditarDocumento
        : estagioRevisao(revisao.status) === 'elaboracao';
    };

    // ==========================================================
    // ABRIR O ARQUIVO PARA EDIÇÃO
    // Só a revisão em andamento, na etapa que permite editar:
    //   • fluxo do processo → opção da etapa (padrão: Elaboração);
    //   • fluxo padrão      → só em Elaboração.
    // Vigente, obsoleta e cancelada: só pré-visualização, sem
    // "Abrir documento" nem "Abrir em nova aba" (não oferece download).
    // ==========================================================
    const podeAbrirParaEditar = (
      revisao: IDocumentoRevisao | undefined
    ): boolean => {

      // Administrador: pode abrir o arquivo de qualquer revisão para
      // edição, em qualquer etapa (edição como administrador).
      if (revisao && revisao.arquivoUrl && ehAdministrador(contexto)) {
        return true;
      }

      return podeAbrirParaEditarPelaEtapa(revisao);
    };

    // Documento vinculado a processo SEM fluxo publicado: não avança
    // (o processo precisa ser publicado antes).
    const nomeProcessoVinculado =
      [segueFluxo.processoCodigo, segueFluxo.processoNome]
        .filter(item => !!item && !!item.trim())
        .join(' — ');

    const bloqueioSemFluxo =
      segueFluxo.situacao === 'semFluxoPublicado'
        ? `O processo “${nomeProcessoVinculado || 'vinculado'}” ainda não tem fluxo publicado. ` +
          'O processo precisa ser publicado no módulo Processos para que este documento possa avançar.'
        : '';

    const enviarParaAprovacao =
      (
        revisao: IDocumentoRevisao
      ): void => {

        setErroLegado('');

        if (bloqueioSemFluxo) {
          setErroLegado(bloqueioSemFluxo);
          return;
        }

        const acao: Promise<unknown> =
          fluxoDisponivel
            ? fluxo.enviarParaAprovacao(revisao)
            : onEnviarAprovacao(revisao);

        acao.catch(
          (error: unknown) => {
            console.error(error);
            setErroLegado(
              error instanceof Error
                ? error.message
                : 'Erro ao enviar para aprovação.'
            );
          }
        );
      };

    const irParaElaboracao =
      (
        revisao: IDocumentoRevisao
      ): void => {

        setErroLegado('');

        onDevolverElaboracao(revisao)
          .catch(
            (error: unknown) => {
              console.error(error);
              setErroLegado(
                error instanceof Error
                  ? error.message
                  : 'Erro ao mover a revisão para elaboração.'
              );
            }
          );
      };

    const confirmarReprovacao =
      (): void => {

        const revisao =
          revisaoParaReprovar;

        const motivo =
          motivoReprovacao.trim();

        if (!revisao || !motivo) {
          return;
        }

        setRevisaoParaReprovar(undefined);
        setErroLegado('');

        const acao: Promise<unknown> =
          fluxoDisponivel
            ? fluxo.reprovar(revisao, motivo)
            : onDevolverElaboracao(revisao);

        acao.catch(
          (error: unknown) => {
            console.error(error);
            setErroLegado(
              error instanceof Error
                ? error.message
                : 'Erro ao reprovar a revisão.'
            );
          }
        );
      };

    // ==========================================================
    // RENDER
    // ==========================================================

    if (!documento) {

      return (
        <section>

          <PageHeader
            titulo="Documento"
            subtitulo="Documento não localizado."
            acao={
              <button
                type="button"
                onClick={onVoltar}
              >
                Voltar
              </button>
            }
          />

        </section>
      );
    }

    const statusDocumento =
      revisaoVigente
        ? 'Vigente'
        : revisaoEmAndamento
          ? (seloStatus(revisaoEmAndamento, '').texto)
          : valorOuTraco(documento.status);

    const vigenteAtualId =
      revisaoVigente?.id || '';

    const estiloAba = (
      ativa: boolean
    ): React.CSSProperties => ({
      padding: '10px 16px',
      border: 0,
      borderBottom: ativa
        ? `3px solid ${COR_CIANO}`
        : '3px solid transparent',
      background: 'transparent',
      color: ativa ? COR_AZUL : '#64748B',
      fontSize: '13.5px',
      fontWeight: ativa ? 800 : 600,
      cursor: 'pointer'
    });

    const mensagemErro =
      fluxo.erro ||
      erroLegado;

    return (
      <section>

        <PageHeader
          titulo={
            `${documento.codigo} - ${documento.titulo}`
          }
          subtitulo={
            documento.descricao ||
            [documento.tipo, documento.area]
              .filter(item => !!item && item.trim() && item.trim() !== '-')
              .join(' · ')
          }
          acao={
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {
                dataverseService &&
                ehAdministrador(contexto) && (
                  <button
                    type="button"
                    onClick={() => setMostrarEdicaoAdmin(true)}
                    title="Editar dados do documento e todos os metadados da revisão, em qualquer etapa (fica no histórico)"
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: 0,
                      background: COR_AZUL,
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer'
                    }}
                  >
                    🛡 Editar como administrador
                  </button>
                )
              }
              {
                // Só administrador e só documento que nunca foi
                // vigente (o modal confere as demais condições).
                servicoExclusao &&
                ehAdministrador(contexto) &&
                !revisoes.some(item => estagioRevisao(item.status) === 'vigente') && (
                  <button
                    type="button"
                    onClick={() => setMostrarExclusao(true)}
                    title="Excluir este documento criado por engano e liberar o código para reutilização"
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: `1px solid ${COR_INDIGO}`,
                      background: '#FFFFFF',
                      color: COR_INDIGO,
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer'
                    }}
                  >
                    Excluir documento
                  </button>
                )
              }
              <button
                type="button"
                onClick={onVoltar}
              >
                Voltar
              </button>
            </div>
          }
        />

        {
          mostrarEdicaoAdmin && dataverseService && (
            <EdicaoAdministradorModal
              dataverseService={dataverseService}
              documento={documento}
              revisaoId={revisaoParaEdicaoAdmin ? revisaoParaEdicaoAdmin.id : undefined}
              revisaoRotulo={revisaoParaEdicaoAdmin ? revisaoParaEdicaoAdmin.revisao : undefined}
              usuarioId={contexto ? contexto.usuarioId : ''}
              usuarioNome={contexto ? contexto.nome : ''}
              onAbrirDocumento={abrirDocumentoReferenciado}
              onFechar={alterou => {
                setMostrarEdicaoAdmin(false);
                if (alterou) {
                  // Recarrega a lista de documentos (dados do cadastro)
                  // e o fluxo da revisão (metadados e histórico).
                  Promise.resolve(onDocumentoExcluido ? onDocumentoExcluido() : undefined)
                    .catch((error: unknown) => console.error(error));
                  setVersaoEdicaoAdmin(atual => atual + 1);
                  setVersaoFluxo(atual => atual + 1);
                }
              }}
            />
          )
        }

        {
          mostrarExclusao && servicoExclusao && (
            <ExcluirDocumentoModal
              servico={servicoExclusao}
              documento={documento}
              revisoes={revisoes}
              usuario={{ id: contexto ? contexto.usuarioId : '', nome: contexto ? contexto.nome : '' }}
              onCancelar={() => setMostrarExclusao(false)}
              onExcluido={resultado => {
                setMostrarExclusao(false);
                window.alert(
                  `Documento excluído. O código ${resultado.codigoLiberado} está livre para um novo documento.` +
                  (resultado.avisos.length > 0 ? `\n\nAtenção:\n- ${resultado.avisos.join('\n- ')}` : '')
                );
                Promise.resolve(onDocumentoExcluido ? onDocumentoExcluido() : undefined)
                  .catch((error: unknown) => console.error(error))
                  .then(() => onVoltar())
                  .catch((error: unknown) => console.error(error));
              }}
            />
          )
        }

        {/* RESUMO — uma linha com o essencial */}

        {
          (() => {

            const seloAndamento =
              revisaoEmAndamento
                ? seloStatus(revisaoEmAndamento, vigenteAtualId)
                : undefined;

            const seloGeral =
              revisaoVigente
                ? seloStatus(revisaoVigente, vigenteAtualId)
                : seloAndamento;

            return (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '16px 24px',
                  alignItems: 'start',
                  marginBottom: '18px',
                  padding: '14px 18px',
                  background: '#FFFFFF',
                  border: '1px solid #E5E7EB',
                  borderLeft: `4px solid ${revisaoEmAndamento ? COR_CIANO : '#E5E7EB'}`,
                  borderRadius: '12px'
                }}
              >
                <ItemResumo titulo="Situação">
                  {
                    seloGeral
                      ? (
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '20px',
                            background: seloGeral.fundo,
                            color: seloGeral.cor,
                            fontSize: '12px',
                            fontWeight: 700
                          }}
                        >
                          {statusDocumento}
                        </span>
                      )
                      : statusDocumento
                  }
                </ItemResumo>

                <ItemResumo titulo="Criado em">
                  {formatarDataCurta(documento.criadoEm)}
                </ItemResumo>

                <ItemResumo titulo="Vencimento (revisão periódica)">
                  {
                    (() => {
                      const vencimento = vencimentoDocumento(documento);
                      if (!vencimento) {
                        return '-';
                      }
                      const hoje = new Date();
                      hoje.setHours(0, 0, 0, 0);
                      const [ano, mes, dia] = vencimento.data.split('-').map(Number);
                      const dias = Math.round((new Date(ano, mes - 1, dia).getTime() - hoje.getTime()) / 86400000);
                      const aviso =
                        dias < 0
                          ? { texto: `vencido há ${Math.abs(dias)} dia(s)`, cor: '#B42318', fundo: '#FDE7E9' }
                          : dias <= 30
                            ? { texto: dias === 0 ? 'vence hoje' : `vence em ${dias} dia(s)`, cor: '#B45309', fundo: '#FFF4E5' }
                            : undefined;
                      return (
                        <span
                          title={
                            vencimento.origem === 'criacao'
                              ? '1 ano após a criação do documento (ainda sem publicação).'
                              : '1 ano após a vigência da última revisão publicada.'
                          }
                        >
                          {formatarDataCurta(vencimento.data)}
                          {
                            aviso && (
                              <span style={{ marginLeft: '6px', padding: '1px 7px', borderRadius: '8px', background: aviso.fundo, color: aviso.cor, fontSize: '11px', fontWeight: 700 }}>
                                {aviso.texto}
                              </span>
                            )
                          }
                        </span>
                      );
                    })()
                  }
                </ItemResumo>

                <ItemResumo titulo="Revisão vigente">
                  {
                    revisaoVigente
                      ? `${revisaoVigente.revisao} · desde ${formatarData(revisaoVigente.dataVigencia || revisaoVigente.dataAprovacao)}`
                      : 'Ainda não publicada'
                  }
                </ItemResumo>

                {
                  // Só quando há uma revisão nova sobre uma vigente;
                  // sem vigente, a "Situação" já diz o mesmo.
                  revisaoEmAndamento &&
                  revisaoVigente &&
                  seloAndamento &&
                  (
                    <ItemResumo titulo="Nova revisão">
                      {revisaoEmAndamento.revisao} · {seloAndamento.texto.toLowerCase()}
                    </ItemResumo>
                  )
                }

                {
                  // Processo ao qual o documento pertence e etapa do
                  // fluxo em que ele está (com ou sem revisão aberta).
                  FEATURE_FLAGS.FLUXO_CONFIGURAVEL_TESTE &&
                  (
                    <ItemResumo titulo="Fluxo de revisão">
                      <ProcessoDoDocumento
                        info={segueFluxo}
                        revisaoEmAndamento={revisaoEmAndamento ? revisaoEmAndamento.revisao : ''}
                        revisaoVigente={revisaoVigente ? revisaoVigente.revisao : ''}
                        onAbrirProcesso={onAbrirProcesso}
                        onIrParaFluxo={() => setAba('fluxo')}
                      />
                    </ItemResumo>
                  )
                }

                {
                  // Revisão no fluxo: quem responde pela ETAPA ATUAL
                  // (criador, usuário, área ou gestor da área).
                  revisaoEmAndamento &&
                  (segueFluxo.segue || segueFluxo.situacao === 'foraDoFluxo') &&
                  segueFluxo.responsaveisAtuais.length > 0
                    ? (
                      <ItemResumo titulo={`Responsável${segueFluxo.etapaAtual ? ` — ${segueFluxo.etapaAtual}` : ''}`}>
                        <ResponsaveisResumo grupos={segueFluxo.responsaveisAtuaisDetalhe} />
                      </ItemResumo>
                    )
                    : (
                      <ItemResumo titulo="Responsável pelo documento">
                        {valorOuTraco(documento.responsavel)}
                      </ItemResumo>
                    )
                }
              </div>
            );
          })()
        }

        {
          // Aviso de configuração — só aparece quando impede a aprovação
          // no fluxo antigo (documentos que não seguem o fluxo do processo).
          contexto &&
          !segueFluxo.segue &&
          revisaoEmAndamento &&
          contexto.perfil !== 'Administrador' &&
          (!documento.areaId || gestoresDaArea.length === 0) &&
          (
            <div
              style={{
                marginBottom: '18px',
                padding: '10px 14px',
                borderRadius: '10px',
                border: `1px solid ${COR_INDIGO}`,
                background: '#E8EAF8',
                fontSize: '12.5px',
                color: COR_AZUL,
                lineHeight: 1.5
              }}
            >
              <strong>! Ninguém pode aprovar este documento ainda.</strong>{' '}
              {
                !documento.areaId
                  ? 'O documento não tem área definida.'
                  : (
                    <>
                      A área não tem Gestor cadastrado em{' '}
                      <strong>Gestão → Áreas e acessos</strong>.
                    </>
                  )
              }
            </div>
          )
        }

        {
          // CHAMADA PARA NOVA REVISÃO — só quando não há outra em
          // andamento e já existe uma revisão vigente para partir dela.
          fluxoDisponivel &&
          podeEditar &&
          !carregando &&
          revisaoVigente &&
          !revisaoEmAndamento &&
          (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
                flexWrap: 'wrap',
                marginBottom: '18px',
                padding: '14px 16px',
                borderRadius: '12px',
                background: '#E6F9FC',
                border: `1px solid ${COR_CIANO}`
              }}
            >
              <div
                style={{
                  color: COR_AZUL,
                  fontSize: '13px',
                  lineHeight: 1.5
                }}
              >
                <strong>
                  Precisa alterar este documento?
                </strong>
                <br />
                Crie a <strong>{proximaRevisao}</strong> em Elaboração. A{' '}
                <strong>{revisaoVigente.revisao}</strong> continua vigente até a nova ser aprovada.
              </div>

              <button
                type="button"
                disabled={ocupado}
                onClick={() => {
                  fluxo.limparMensagens();
                  setEditor({ modo: 'criar' });
                }}
                style={{
                  padding: '10px 16px',
                  border: 0,
                  borderRadius: '8px',
                  background: COR_AZUL,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: ocupado ? 'not-allowed' : 'pointer'
                }}
              >
                + Criar nova revisão ({proximaRevisao})
              </button>
            </div>
          )
        }

        {
          mensagemErro &&
          !editor &&
          (
            <div
              style={{
                padding: '12px 14px',
                marginBottom: '18px',
                background: '#fde7e9',
                color: '#a4262c',
                borderRadius: '10px',
                fontSize: '13px'
              }}
            >
              {mensagemErro}
            </div>
          )
        }

        {
          fluxo.aviso &&
          (
            <div
              style={{
                padding: '12px 14px',
                marginBottom: '18px',
                background: '#FFF4E5',
                color: '#8A5300',
                borderRadius: '10px',
                fontSize: '13px'
              }}
            >
              {fluxo.aviso}
            </div>
          )
        }

        {erro && (
          <div
            style={{
              padding: '14px',
              marginBottom: '18px',
              background: '#fde7e9',
              color: '#a4262c',
              borderRadius: '10px'
            }}
          >
            {erro}
          </div>
        )}

        {/* ABAS */}

        <div
          style={{
            display: 'flex',
            gap: '4px',
            borderBottom: '1px solid #E2E8F0',
            marginBottom: '18px'
          }}
        >
          <button
            type="button"
            style={estiloAba(aba === 'revisoes')}
            onClick={() => setAba('revisoes')}
          >
            Revisão
          </button>

          <button
            type="button"
            style={estiloAba(aba === 'historico')}
            onClick={() => setAba('historico')}
          >
            Histórico ({fluxo.eventos.length})
          </button>

          <button
            type="button"
            style={estiloAba(aba === 'referencias')}
            onClick={() => setAba('referencias')}
            title="Documentos que este documento referencia, que o referenciam e treinamentos vinculados"
          >
            Referências
          </button>

          {
            FEATURE_FLAGS.FLUXO_CONFIGURAVEL_TESTE && (
              <button
                type="button"
                style={estiloAba(aba === 'fluxo')}
                onClick={() => setAba('fluxo')}
                title={
                  fluxoNoDataverse()
                    ? 'Fluxo de revisão definido no processo do documento'
                    : 'Simulação do fluxo configurável — nada é gravado no Dataverse'
                }
              >
                {fluxoNoDataverse() ? 'Fluxo de revisão' : 'Fluxo (teste)'}
              </button>
            )
          }
        </div>

        {
          aba === 'referencias'
            ? (
              <DocumentoReferenciasTab
                documento={documento}
                dataverseService={dataverseService}
                onAbrirDocumento={abrirDocumentoReferenciado}
                podeAdministrar={ehAdministrador(contexto)}
              />
            )
            : aba === 'fluxo' &&
          FEATURE_FLAGS.FLUXO_CONFIGURAVEL_TESTE
            ? (
              <FluxoRevisaoTab
                key={`fluxo-aba-${versaoEdicaoAdmin}`}
                documento={documento}
                revisoes={revisoes}
                contexto={contexto}
                dataverseService={dataverseService}
                onAbrirProcesso={onAbrirProcesso}
                onRevisaoAlterada={async () => { if (onRecarregarRevisoes) { await onRecarregarRevisoes(); } setVersaoFluxo(atual => atual + 1); }}
                onAnexarArquivo={fluxoDisponivel ? fluxo.anexarArquivo : undefined}
                erroAnexo={fluxo.erro}
                onAbrirDocumento={abrirDocumentoReferenciado}
              />
            )
            : aba === 'historico'
            ? (
              fluxoDisponivel
                ? (
                  <DocumentoHistoricoTab
                    eventos={fluxo.eventos}
                    carregando={fluxo.carregandoHistorico}
                    erro={fluxo.erroHistorico}
                    onRecarregar={() => {
                      fluxo.recarregarHistorico()
                        .catch(
                          (error: unknown) =>
                            console.error(error)
                        );
                    }}
                  />
                )
                : (
                  <EmptyState
                    titulo="Histórico indisponível"
                    descricao="Os serviços de histórico não foram carregados nesta tela."
                  />
                )
            )
            : carregando
              ? (
                <div
                  style={{
                    padding: '30px',
                    textAlign: 'center'
                  }}
                >
                  Carregando revisões...
                </div>
              )
              : revisoes.length === 0
                ? (
                  <EmptyState
                    titulo="Nenhuma revisão localizada"
                    descricao="As revisões deste documento serão exibidas aqui."
                  />
                )
                : (
                  <div
                    style={{
                      display: 'grid',
                      gap: '14px'
                    }}
                  >
                    {/* LISTA SUSPENSA DE REVISÕES — só com mais de uma */}

                    {revisoes.length > 1 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        flexWrap: 'wrap',
                        padding: '12px 16px',
                        background: '#FFFFFF',
                        border: '1px solid #E5E7EB',
                        borderRadius: '12px'
                      }}
                    >
                      <label
                        htmlFor="dgt-seletor-revisao"
                        style={{
                          color: COR_AZUL,
                          fontSize: '13px',
                          fontWeight: 700
                        }}
                      >
                        Revisão exibida
                      </label>

                      <select
                        id="dgt-seletor-revisao"
                        value={revisaoExibida ? revisaoExibida.id : ''}
                        onChange={event =>
                          setRevisaoSelecionadaId(event.target.value)
                        }
                        style={{
                          minWidth: '260px',
                          padding: '8px 12px',
                          border: `1px solid ${COR_AZUL}`,
                          borderRadius: '8px',
                          background: '#FFFFFF',
                          color: COR_AZUL,
                          fontSize: '13px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {
                          revisoes.map(
                            revisao => (
                              <option
                                key={revisao.id}
                                value={revisao.id}
                              >
                                {`${revisao.revisao} — ${seloStatus(revisao, vigenteAtualId).texto}`}
                              </option>
                            )
                          )
                        }
                      </select>

                      <span
                        style={{
                          color: '#64748B',
                          fontSize: '12px'
                        }}
                      >
                        {revisoes.length} {revisoes.length === 1 ? 'revisão' : 'revisões'} no histórico
                      </span>

                    </div>
                    )}

                    {
                      // Revisão em andamento enquanto outra (ex.: a
                      // vigente) está na tela. Destaque em amarelo para
                      // quem precisa agir; aviso discreto para os demais.
                      revisaoEmAndamento &&
                      revisaoExibida &&
                      revisaoExibida.id !== revisaoEmAndamento.id &&
                      (() => {
                        const agir = segueFluxo.souResponsavelAtual;
                        const etapa = segueFluxo.etapaAtual;
                        return (
                          <div
                            role={agir ? 'alert' : undefined}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              flexWrap: 'wrap',
                              padding: agir ? '14px 16px' : '10px 14px',
                              border: agir ? '1px solid #F59E0B' : '1px solid #CBD5E1',
                              borderLeft: agir ? '6px solid #F59E0B' : '4px solid #94A3B8',
                              borderRadius: '10px',
                              background: agir ? '#FEF3C7' : '#F8FAFC',
                              color: agir ? '#78350F' : '#334155'
                            }}
                          >
                            <span aria-hidden="true" style={{ fontSize: agir ? '20px' : '16px' }}>
                              {agir ? '⚠' : 'ℹ'}
                            </span>

                            <div style={{ flex: '1 1 320px', fontSize: '13.5px', lineHeight: 1.45 }}>
                              {
                                agir
                                  ? (
                                    <>
                                      <strong>
                                        Você tem uma ação pendente na {revisaoEmAndamento.revisao}
                                        {etapa ? ` (etapa: ${etapa})` : ''}.
                                      </strong>
                                      <br />
                                      Você está vendo a {revisaoExibida.revisao}. A revisão para analisar é a {revisaoEmAndamento.revisao}.
                                    </>
                                  )
                                  : (
                                    <>
                                      Existe uma nova revisão em andamento: <strong>{revisaoEmAndamento.revisao}</strong>
                                      {' '}({seloStatus(revisaoEmAndamento, vigenteAtualId).texto.toLowerCase()}).
                                    </>
                                  )
                              }
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setRevisaoSelecionadaId(revisaoEmAndamento.id)
                              }
                              style={{
                                padding: agir ? '9px 16px' : '7px 12px',
                                border: agir ? '1px solid #B45309' : `1px solid ${COR_AZUL}`,
                                borderRadius: '8px',
                                background: agir ? '#B45309' : '#FFFFFF',
                                color: agir ? '#FFFFFF' : COR_AZUL,
                                fontSize: '13px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {agir ? `Abrir ${revisaoEmAndamento.revisao} para analisar →` : `Ver ${revisaoEmAndamento.revisao} →`}
                            </button>
                          </div>
                        );
                      })()
                    }

                    {(revisaoExibida ? [revisaoExibida] : []).map(
                      revisao => {

                        const selo =
                          seloStatus(
                            revisao,
                            vigenteAtualId
                          );

                        const estagio =
                          estagioRevisao(
                            revisao.status
                          );

                        const reprovacao =
                          estagio === 'elaboracao'
                            ? obterReprovacaoPendente(
                              revisao,
                              fluxo.eventos
                            )
                            : undefined;

                        const emAndamento =
                          estagio !== 'vigente' &&
                          estagio !== 'cancelada';

                        const substituida =
                          estagio === 'vigente' &&
                          revisao.id !== vigenteAtualId;

                        return (
                          <article
                            key={revisao.id}
                            style={{
                              padding: '20px',
                              background: '#ffffff',
                              border: substituida
                                ? '1px solid #F3B4AE'
                                : emAndamento
                                  ? `1px solid ${COR_CIANO}`
                                  : '1px solid #e5e7eb',
                              borderRadius: '14px',
                              overflow: 'hidden'
                            }}
                          >
                            {
                              // TARJA: revisão OBSOLETA
                              substituida &&
                              (
                                <div
                                  role="alert"
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '12px',
                                    flexWrap: 'wrap',
                                    margin: '-20px -20px 18px',
                                    padding: '12px 20px',
                                    background: '#B42318',
                                    color: '#FFFFFF'
                                  }}
                                >
                                  <div
                                    style={{
                                      fontSize: '13px',
                                      lineHeight: 1.5
                                    }}
                                  >
                                    <strong
                                      style={{
                                        display: 'block',
                                        fontSize: '14px',
                                        letterSpacing: '.4px',
                                        textTransform: 'uppercase'
                                      }}
                                    >
                                      ⚠ Revisão obsoleta — não utilizar
                                    </strong>
                                    {
                                      (() => {
                                        const substituta =
                                          obterSubstituta(revisao);

                                        return substituta
                                          ? `Substituída pela ${substituta.revisao} em ${formatarData(substituta.dataVigencia || substituta.dataAprovacao)}. `
                                          : '';
                                      })()
                                    }
                                    Disponível apenas para consulta do histórico.
                                    {
                                      revisaoVigente &&
                                      ` A revisão vigente é a ${revisaoVigente.revisao}.`
                                    }
                                  </div>

                                  {
                                    revisaoVigente &&
                                    (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRevisaoSelecionadaId(revisaoVigente.id)
                                        }
                                        style={{
                                          padding: '8px 14px',
                                          border: '1px solid #FFFFFF',
                                          borderRadius: '8px',
                                          background: '#FFFFFF',
                                          color: '#B42318',
                                          fontSize: '12.5px',
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        Ver revisão vigente ({revisaoVigente.revisao})
                                      </button>
                                    )
                                  }
                                </div>
                              )
                            }

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                gap: '20px',
                                flexWrap: 'wrap'
                              }}
                            >
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  {
                                    revisoesEmOrdem.length > 1 && (
                                      <button
                                        type="button"
                                        title="Revisão anterior"
                                        aria-label="Revisão anterior"
                                        disabled={posicaoExibida <= 0}
                                        onClick={() => setRevisaoSelecionadaId(revisoesEmOrdem[posicaoExibida - 1].id)}
                                        style={estiloSeta(posicaoExibida <= 0)}
                                      >
                                        ‹
                                      </button>
                                    )
                                  }

                                  <h3
                                    style={{
                                      margin: 0,
                                      color: '#1f2937'
                                    }}
                                  >
                                    Revisão {revisao.revisao}
                                  </h3>

                                  {
                                    revisoesEmOrdem.length > 1 && (
                                      <>
                                        <button
                                          type="button"
                                          title="Próxima revisão"
                                          aria-label="Próxima revisão"
                                          disabled={posicaoExibida >= revisoesEmOrdem.length - 1}
                                          onClick={() => setRevisaoSelecionadaId(revisoesEmOrdem[posicaoExibida + 1].id)}
                                          style={estiloSeta(posicaoExibida >= revisoesEmOrdem.length - 1)}
                                        >
                                          ›
                                        </button>
                                        <span style={{ fontSize: '12px', color: '#64748b' }}>
                                          {posicaoExibida + 1} de {revisoesEmOrdem.length}
                                        </span>
                                      </>
                                    )
                                  }

                                  {
                                    numerosAnteriores(revisao).length > 1 && (
                                      <button
                                        type="button"
                                        aria-expanded={mostrarNumeros}
                                        onClick={() => setMostrarNumeros(!mostrarNumeros)}
                                        style={{
                                          border: '1px solid #D9D9D6',
                                          background: mostrarNumeros ? '#EDF0F5' : '#FFFFFF',
                                          color: '#202A44',
                                          borderRadius: '999px',
                                          padding: '3px 10px',
                                          fontSize: '12px',
                                          fontWeight: 600,
                                          cursor: 'pointer'
                                        }}
                                      >
                                        {mostrarNumeros ? '▾' : '▸'} Números anteriores ({numerosAnteriores(revisao).length - 1})
                                      </button>
                                    )
                                  }
                                </div>

                                {
                                  mostrarNumeros && numerosAnteriores(revisao).length > 1 && (
                                    <ol
                                      style={{
                                        listStyle: 'none',
                                        margin: '10px 0 0',
                                        padding: '10px 12px',
                                        background: '#F7F9FB',
                                        border: '1px solid #E5E7EB',
                                        borderRadius: '10px',
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        gap: '6px'
                                      }}
                                    >
                                      {
                                        numerosAnteriores(revisao).map(
                                          (item, indice, lista) => (
                                            <li
                                              key={`${item.rotulo}-${indice}`}
                                              title={`${formatarData(item.data)} · ${item.origem}`}
                                              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                            >
                                              <span
                                                style={{
                                                  padding: '2px 8px',
                                                  borderRadius: '6px',
                                                  fontSize: '12px',
                                                  fontWeight: 700,
                                                  background: indice === lista.length - 1 ? '#202A44' : '#FFFFFF',
                                                  color: indice === lista.length - 1 ? '#FFFFFF' : '#202A44',
                                                  border: '1px solid #202A44'
                                                }}
                                              >
                                                {item.rotulo}
                                              </span>
                                              {indice < lista.length - 1 && <span style={{ color: '#94a3b8' }}>→</span>}
                                            </li>
                                          )
                                        )
                                      }
                                    </ol>
                                  )
                                }

                                <span
                                  style={{
                                    display: 'block',
                                    marginTop: '5px',
                                    color: '#64748b',
                                    fontSize: '13px'
                                  }}
                                >
                                  {
                                    estagio === 'vigente'
                                      ? `Vigente desde ${formatarData(revisao.dataVigencia || revisao.dataAprovacao)}`
                                      : `Criada em ${formatarData(revisao.criadoEm || revisao.dataRevisao)}` +
                                        (revisaoVigente
                                          ? ` · até a aprovação, vale a ${revisaoVigente.revisao}`
                                          : ' · passa a valer quando for aprovada')
                                  }
                                </span>
                              </div>

                              <span
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '20px',
                                  background: selo.fundo,
                                  color: selo.cor,
                                  fontWeight: 700,
                                  fontSize: '12px',
                                  height: 'fit-content'
                                }}
                              >
                                {selo.texto}
                              </span>
                            </div>

                            {
                              (() => {

                                const autor =
                                  valorOuTraco(revisao.responsavel) !== '-'
                                    ? valorOuTraco(revisao.responsavel)
                                    : valorOuTraco(revisao.criadoPor);

                                // Em andamento com fluxo: o responsável da
                                // etapa já aparece no quadro do fluxo abaixo.
                                const mostrarAutor =
                                  autor !== '-' &&
                                  !(emAndamento && segueFluxo.segue);

                                const itens: Array<{ titulo: string; valor: string }> = [];

                                if (mostrarAutor) {
                                  itens.push({ titulo: estagio === 'vigente' ? 'Elaborada por' : 'Autor', valor: autor });
                                }

                                if (valorOuTraco(revisao.aprovadoPor) !== '-') {
                                  itens.push({ titulo: 'Aprovada por', valor: revisao.aprovadoPor as string });
                                }

                                if (estagio === 'vigente') {
                                  itens.push({
                                    titulo: 'Retreinamento',
                                    valor: revisao.requerRetreinamento ? 'Obrigatório' : 'Não requerido'
                                  });
                                }

                                if (itens.length === 0) {
                                  return null;
                                }

                                return (
                                  <div
                                    style={{
                                      display: 'grid',
                                      gridTemplateColumns:
                                        'repeat(auto-fit, minmax(180px, 1fr))',
                                      gap: '12px',
                                      marginTop: '16px'
                                    }}
                                  >
                                    {
                                      itens.map(item => (
                                        <Informacao
                                          key={item.titulo}
                                          titulo={item.titulo}
                                          valor={item.valor}
                                        />
                                      ))
                                    }
                                  </div>
                                );
                              })()
                            }

                            {
                              reprovacao &&
                              (
                                <div
                                  style={{
                                    marginTop: '16px',
                                    padding: '12px 14px',
                                    background: '#FDE7E9',
                                    color: '#A4262C',
                                    borderRadius: '9px',
                                    fontSize: '13px',
                                    lineHeight: 1.5
                                  }}
                                >
                                  <strong>
                                    Reprovada por {reprovacao.usuario} em {formatarData(reprovacao.data)}:
                                  </strong>
                                  <br />
                                  {reprovacao.motivo || reprovacao.descricao}
                                </div>
                              )
                            }

                            {
                              (revisao.motivoAlteracao || revisao.descricaoAlteracoes || revisao.justificativa) && (
                                <div
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                                    gap: '14px 24px',
                                    marginTop: '16px'
                                  }}
                                >
                                  {revisao.motivoAlteracao && (
                                    <BlocoTexto
                                      titulo="Motivo da alteração"
                                      texto={revisao.motivoAlteracao}
                                    />
                                  )}

                                  {revisao.descricaoAlteracoes && (
                                    <BlocoTexto
                                      titulo="Alterações realizadas"
                                      texto={revisao.descricaoAlteracoes}
                                    />
                                  )}

                                  {revisao.justificativa && (
                                    <BlocoTexto
                                      titulo="Justificativa"
                                      texto={revisao.justificativa}
                                    />
                                  )}
                                </div>
                              )
                            }

                            {/* Retreinamento já aparece nos campos acima. */}

                            <div
                              style={{
                                display: 'flex',
                                gap: '10px',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                marginTop: '18px'
                              }}
                            >
                              {
                                revisao.arquivoUrl
                                  ? (
                                    <>
                                    <button
                                      type="button"
                                      onClick={() => setRevisaoEmPrevia(revisao)}
                                      title="Ver o arquivo aqui mesmo, sem abrir"
                                      style={{
                                        display: 'inline-block',
                                        padding: '9px 14px',
                                        border: `1px solid ${COR_AZUL}`,
                                        background: '#FFFFFF',
                                        color: COR_AZUL,
                                        borderRadius: '8px',
                                        fontWeight: 700,
                                        fontSize: '13px',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      👁 Pré-visualizar
                                    </button>

                                    {
                                      podeAbrirParaEditar(revisao)
                                        ? (
                                          <a
                                            href={urlParaAbrir(revisao.arquivoUrl)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            title={
                                              podeAbrirParaEditarPelaEtapa(revisao)
                                                ? 'Abre o arquivo no Office online para edição (permitido nesta etapa)'
                                                : 'Edição como administrador: a etapa não permite edição, mas o administrador pode alterar o arquivo. A alteração não gera nova revisão.'
                                            }
                                            style={{
                                              display: 'inline-block',
                                              padding: '9px 14px',
                                              background: COR_INDIGO,
                                              color: '#ffffff',
                                              borderRadius: '8px',
                                              textDecoration: 'none',
                                              fontWeight: 600,
                                              fontSize: '13px'
                                            }}
                                          >
                                            {
                                              podeAbrirParaEditarPelaEtapa(revisao)
                                                ? '✎ Abrir documento para edição'
                                                : '🛡 Abrir para edição (administrador)'
                                            }
                                          </a>
                                        )
                                        : (
                                          <span
                                            title={
                                              emAndamento
                                                ? 'A etapa atual não permite editar o documento: apenas visualização.'
                                                : 'Revisão publicada: apenas visualização, sem download.'
                                            }
                                            style={{
                                              color: '#64748B',
                                              fontSize: '12px'
                                            }}
                                          >
                                            {
                                              emAndamento
                                                ? 'Edição não permitida nesta etapa · somente visualização'
                                                : 'Somente visualização'
                                            }
                                          </span>
                                        )
                                    }
                                    </>
                                  )
                                  : (
                                    <span
                                      style={{
                                        color: '#94A3B8',
                                        fontSize: '12.5px'
                                      }}
                                    >
                                      Nenhum arquivo anexado a esta revisão.
                                    </span>
                                  )
                              }
                            </div>

                            {
                              emAndamento &&
                              (
                                <div
                                  style={{
                                    marginTop: '18px',
                                    paddingTop: '16px',
                                    borderTop: '1px solid #E2E8F0'
                                  }}
                                >
                                  {
                                    segueFluxo.segue
                                      ? (
                                        <FluxoRevisaoTab
                                          key={`fluxo-etapa-${versaoEdicaoAdmin}`}
                                          compacto={true}
                                          documento={documento}
                                          revisoes={revisoes}
                                          contexto={contexto}
                                          dataverseService={dataverseService}
                                          onAbrirProcesso={onAbrirProcesso}
                                          onVerFluxoCompleto={() => setAba('fluxo')}
                                          onRevisaoAlterada={async () => { if (onRecarregarRevisoes) { await onRecarregarRevisoes(); } setVersaoFluxo(atual => atual + 1); }}
                                          onAnexarArquivo={fluxoDisponivel ? fluxo.anexarArquivo : undefined}
                                          erroAnexo={fluxo.erro}
                                          onAbrirDocumento={abrirDocumentoReferenciado}
                                        />
                                      )
                                      : (
                                  <AcoesFluxoRevisao
                                    revisao={revisao}
                                    processando={ocupado}
                                    podeAprovar={podeAprovar && !segueFluxo.bloquearAcoesAntigas}
                                    podeEditar={podeEditar && fluxoDisponivel}
                                    onEditar={() => {
                                      fluxo.limparMensagens();
                                      setEditor({ modo: 'editar', revisao });
                                    }}
                                    onEnviarAprovacao={() =>
                                      enviarParaAprovacao(revisao)
                                    }
                                    onIrParaElaboracao={() =>
                                      irParaElaboracao(revisao)
                                    }
                                    onAbrirPublicar={() =>
                                      setRevisaoParaPublicar(revisao)
                                    }
                                    onAbrirReprovar={() => {
                                      setMotivoReprovacao('');
                                      setRevisaoParaReprovar(revisao);
                                    }}
                                    bloqueioEnvio={bloqueioSemFluxo || undefined}
                                    onAbrirProcesso={
                                      onAbrirProcesso && segueFluxo.processoId
                                        ? () => onAbrirProcesso(segueFluxo.processoId)
                                        : undefined
                                    }
                                  />
                                      )
                                  }
                                </div>
                              )
                            }
                          </article>
                        );
                      }
                    )}
                  </div>
                )
        }

        {/* PRÉ-VISUALIZAÇÃO DO ARQUIVO */}

        <PreviaDocumentoModal
          aberto={!!revisaoEmPrevia}
          permitirAbrir={podeAbrirParaEditar(revisaoEmPrevia)}
          url={revisaoEmPrevia?.arquivoUrl || ''}
          titulo={`${documento.codigo} - ${documento.titulo}`}
          revisao={revisaoEmPrevia ? `Revisão ${revisaoEmPrevia.revisao}` : ''}
          siteUrl={sharePointDocumentoService?.urlSite}
          obsoleta={
            !!revisaoEmPrevia &&
            estagioRevisao(revisaoEmPrevia.status) === 'vigente' &&
            revisaoEmPrevia.id !== vigenteAtualId
          }
          rascunho={
            !!revisaoEmPrevia &&
            estagioRevisao(revisaoEmPrevia.status) !== 'vigente' &&
            estagioRevisao(revisaoEmPrevia.status) !== 'cancelada'
          }
          onFechar={fecharPrevia}
        />

        {/* MODAL: CRIAR / EDITAR REVISÃO */}

        <RevisaoEditorModal
          aberto={!!editor}
          modo={editor ? editor.modo : 'criar'}
          revisaoNumero={
            editor && editor.modo === 'editar'
              ? editor.revisao.revisao
              : proximaRevisao
          }
          revisaoBase={revisaoVigente}
          revisao={
            editor && editor.modo === 'editar'
              ? editor.revisao
              : undefined
          }
          processando={fluxo.processando}
          erro={fluxo.erro}
          onCancelar={() => {
            setEditor(undefined);
            fluxo.limparMensagens();
          }}
          onSalvar={salvarEditor}
        />

        {/* MODAL: REPROVAR */}

        {
          revisaoParaReprovar &&
          (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 10600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '20px',
                background: 'rgba(15,23,42,.55)'
              }}
            >
              <div
                style={{
                  width: '100%',
                  maxWidth: '420px',
                  padding: '22px',
                  background: '#FFFFFF',
                  borderRadius: '14px'
                }}
              >
                <strong style={{ display: 'block', marginBottom: '6px', color: '#0B2D4D' }}>
                  Reprovar a revisão {revisaoParaReprovar.revisao}
                </strong>

                <p style={{ margin: '0 0 12px', color: '#64748B', fontSize: '13px', lineHeight: 1.5 }}>
                  Explique o que precisa ser ajustado. A revisão volta para Elaboração e o motivo fica registrado no histórico.
                </p>

                <textarea
                  rows={4}
                  value={motivoReprovacao}
                  onChange={event => setMotivoReprovacao(event.target.value)}
                  placeholder="Ex.: faltou detalhar o passo 3, corrigir o responsável..."
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    border: '1px solid #CBD5E1',
                    borderRadius: '8px',
                    fontSize: '13px'
                  }}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
                  <button
                    type="button"
                    onClick={() => setRevisaoParaReprovar(undefined)}
                    style={{
                      padding: '9px 14px',
                      border: '1px solid #CBD5E1',
                      borderRadius: '8px',
                      background: '#FFFFFF',
                      color: '#1F2937',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Cancelar
                  </button>

                  <button
                    type="button"
                    disabled={!motivoReprovacao.trim() || ocupado}
                    onClick={confirmarReprovacao}
                    style={{
                      padding: '9px 14px',
                      border: 0,
                      borderRadius: '8px',
                      background: motivoReprovacao.trim() ? '#B42318' : '#E8A6A0',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      cursor: motivoReprovacao.trim() ? 'pointer' : 'not-allowed'
                    }}
                  >
                    Confirmar reprovação
                  </button>
                </div>
              </div>
            </div>
          )
        }

        {/* MODAL: APROVAR / PUBLICAR */}

        <PublicarRevisaoModal
          aberto={
            !!revisaoParaPublicar
          }
          documentoRevisaoId={
            revisaoParaPublicar?.id ||
            ''
          }
          revisao={
            revisaoParaPublicar?.revisao ||
            ''
          }
          ehPrimeiraRevisao={
            !revisaoVigente
          }
          requerRetreinamento={
            revisaoParaPublicar?.requerRetreinamento ||
            false
          }
          processando={
            processandoPublicacao
          }
          onCancelar={() =>
            setRevisaoParaPublicar(undefined)
          }
          onPublicar={
            async dados => {

              const revisaoPublicada =
                revisaoParaPublicar;

              const resultado =
                await onPublicarRevisao(dados);

              setRevisaoParaPublicar(
                undefined
              );

              if (
                revisaoPublicada &&
                resultado &&
                resultado.sucesso !== false
              ) {
                await fluxo.registrarPublicacao(
                  {
                    ...revisaoPublicada,
                    requerRetreinamento: dados.requerRetreinamento,
                    justificativa: dados.justificativa,
                    // Base do prazo da próxima revisão periódica.
                    dataVigencia: dados.dataVigencia || revisaoPublicada.dataVigencia
                  },
                  resultado
                );
              }

              return resultado;
            }
          }
        />

        {
          erroPublicacao &&
          !revisaoParaPublicar &&
          (
            <div
              style={{
                marginTop: '16px',
                padding: '12px 14px',
                borderRadius: '8px',
                background: '#FDE7E9',
                color: '#A4262C'
              }}
            >
              {erroPublicacao}
            </div>
          )
        }

        {
          resultadoPublicacao &&
          (
            <div
              style={{
                marginTop: '16px'
              }}
            >
              <ResultadoPublicacaoRevisaoCard
                resultado={
                  resultadoPublicacao
                }
                onFechar={
                  onLimparResultadoPublicacao
                }
              />
            </div>
          )
        }

      </section>
    );
  };

export default DocumentoDetalhePage;
