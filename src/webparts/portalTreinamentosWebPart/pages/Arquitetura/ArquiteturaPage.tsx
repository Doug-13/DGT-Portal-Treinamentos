import * as React from 'react';

import {
  SPHttpClient
} from '@microsoft/sp-http';
import * as ReactDOM from 'react-dom';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  IContextoAcesso
} from '../../services/AutorizacaoService';

import {
  AreaAdminService
} from '../../services/AreaAdminService';

import {
  BomService,
  EtapaBom,
  IAnaliseGoNoGo,
  IBomRegistro,
  ICriterioGoNoGo,
  IDemandaBom,
  IVisaoGeralBom,
  etapaCalculada
} from '../../services/bom/BomService';

import DadosDemandaEtapa, {
  IUsuarioOpcao
} from './DadosDemandaEtapa';

import MatrizGoNoGoEtapa from './MatrizGoNoGoEtapa';

import SelecaoKitEtapa from './SelecaoKitEtapa';

import {
  IBomEnviado,
  IRevisaoBomArquivada,
  ISelecaoKit,
  montarBom,
  normalizarSelecao
} from '../../services/bom/montadorBom';

import {
  ICatalogoKitsCarregado,
  garantirCatalogoKitsAplicado
} from '../../services/bom/KitsService';

import EtapaHHBom from './EtapaHHBom';

import {
  IComplementosHH,
  pendenciasComplementos
} from '../../services/hh/complementosHH';

import EtapaBomPronto from './EtapaBomPronto';
import EtapaSuprimentos, { ModoSuprimentos } from './EtapaSuprimentos';

import {
  diferencasSuprimentos,
  alterarItemEmTodosOsPontos,
  gravarPrecosNegociados,
  marcarReferenciaSuprimentos,
  precoNegociado,
  temNegociacao
} from '../../services/bom/negociacaoSuprimentos';

import {
  gravarSelecaoDoTipo,
  pendenciasHHPorTipo,
  resultadoConsolidado,
  selecaoConsolidadaParaTela,
  selecaoDoTipo,
  somarResumos,
  tiposDoBom,
  tiposSemKit,
  valoresPorTipo,
  variosTipos
} from '../../services/bom/partesTipoProjeto';

import {
  BomFluxoService,
  IDisponibilidadeFluxoBom,
  IEstadoFluxoBom,
  IExecucaoFluxoBom
} from '../../services/bom/BomFluxoService';

import {
  IEntradaValoresBom,
  CAMPOS_DAS_TELAS_BOM,
  PAPEIS_COM_TELA,
  PapelEtapaBom,
  abaDoPapel,
  configAvaliacaoDaDefinicao,
  etapaBomDaInstancia,
  papelAtual,
  papelDaEtapaLegada,
  papelDoElemento,
  situacaoFluxoBom,
  tarefaPendenteBom,
  valoresDoBom
} from '../../services/bom/fluxoBom';

import {
  IFluxoInstancia
} from '../../models/Fluxo';

import {
  obterElementoAtual
} from '../../services/fluxo/FluxoEngine';

import {
  IUsuarioAreaAdmin
} from '../../services/AreaAdminService';

import PainelFluxoOrcamento, { CamposLeituraFluxo } from '../Orcamento/PainelFluxoOrcamento';
import MenuAdministrador from '../../components/fluxo/MenuAdministradorFluxo';
import { estadoDaEtapa, etapasDoFluxo } from '../../services/ambientes/layoutAmbiente';

import HistoricoFluxoBom from './HistoricoFluxoBom';
import RodapeAcoes, { EncaixesRodapeContext } from './RodapeAcoes';
import RevisaoObsoletaBom from './RevisaoObsoletaBom';

import {
  SeloPrazo
} from '../Orcamento/orcamentoComum';

import {
  situacaoPrazo
} from '../../services/orcamento/diasUteis';

import {
  formatarMoeda,
  mapaPrecosDoCatalogo,
  totalizarItens,
  valorDoItem
} from '../../services/bom/valoresBom';
import { resumoValoresBom } from '../../services/hh/valoresProjeto';

import {
  COR,
  DECISAO,
  ETAPAS,
  FONTE,
  PASSOS,
  Selo,
  botao,
  campo,
  cartao,
  envioFechado,
  formatarData,
  formatarDataHora,
  formatarNumero
} from './arquiteturaComum';

import {
  AmbienteFluxoService
} from '../../services/ambientes/AmbienteFluxoService';

import {
  CHAVE_ABERTURA_BOM
} from '../../services/ambientes/bomDoSubprocesso';

import {
  consumirAberturaRegistro
} from '../../services/ambientes/aberturaRegistro';

// ============================================================
// ARQUITETURA DE SOLUÇÕES — "Da demanda ao B.O.M. pronto"
//
// Fase 1: Visão geral dos B.O.M., Novo B.O.M., etapa 1 (Dados da
// demanda) e etapa 2 (Matriz Go/No-Go).
// Fase 2: etapa 3 (Seleção de kit — montador de B.O.M.).
// Etapa 4 (Cálculo de HH): prévia com o HH vigente de cada área (menu Cálculo de HH).
// Etapa 5 (B.O.M. pronto): apresentação do B.O.M., saídas (CIGAM, CSV,
// PDF) e envio para aprovação, que congela a lista de itens.
// ============================================================

export interface IArquiteturaPageProps {
  dataverseService?: DataverseService;
  contexto?: IContextoAcesso;
  // Anexos do Go/No-Go (SharePoint).
  spHttpClient?: SPHttpClient;
  siteUrl?: string;
  // Abre Processos → Fluxos (editar o fluxo do B.O.M.).
  onAbrirProcessos?: () => void;
}

type Filtro = 'todos' | 'aguardando' | 'demandaGo' | 'bloqueados' | 'kit' | 'hhPronto' | 'enviados' | 'aprovados';

const FILTROS: Array<{ id: Filtro; rotulo: string; etapas: EtapaBom[] }> = [
  { id: 'todos', rotulo: 'Todos os B.O.M.', etapas: [] },
  // Fluxo do B.O.M.: etapa atual com pendência para o usuário.
  { id: 'aguardando', rotulo: 'Aguardando você', etapas: [] },
  { id: 'demandaGo', rotulo: 'Demanda ou Go/No-Go pendente', etapas: ['Dados da demanda', 'Go/No-Go pendente'] },
  { id: 'bloqueados', rotulo: 'Bloqueados ou encerrados no Go/No-Go', etapas: ['Bloqueado no Go/No-Go', 'Encerrado (NO-GO)'] },
  { id: 'kit', rotulo: 'Em seleção de kit', etapas: ['Seleção de kit', 'Suprimentos'] },
  { id: 'hhPronto', rotulo: 'HH ou B.O.M. pronto', etapas: ['Cálculo de HH', 'B.O.M. pronto'] },
  { id: 'enviados', rotulo: 'Aguardando aprovação', etapas: ['Enviado para aprovação'] },
  { id: 'aprovados', rotulo: 'Aprovados', etapas: ['Aprovado'] }
];

// ------------------------------------------------------------
// Identidade visual dos cards de resumo (fundo escuro tingido,
// ícone em bloco colorido, número grande e rótulo claro)
// ------------------------------------------------------------

const svgBase: React.SVGProps<SVGSVGElement> = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
};

const ICONE_FILTRO: Record<Filtro, React.ReactNode> = {
  todos: (
    <svg {...svgBase}>
      <line x1="9" y1="7" x2="19" y2="7" /><line x1="9" y1="12" x2="19" y2="12" /><line x1="9" y1="17" x2="19" y2="17" />
      <circle cx="5" cy="7" r=".8" fill="currentColor" /><circle cx="5" cy="12" r=".8" fill="currentColor" /><circle cx="5" cy="17" r=".8" fill="currentColor" />
    </svg>
  ),
  demandaGo: (
    <svg {...svgBase}>
      <line x1="12" y1="4" x2="12" y2="20" /><line x1="8" y1="20" x2="16" y2="20" /><line x1="5" y1="7" x2="19" y2="7" />
      <path d="M5 7l-3 6a3 3 0 0 0 6 0z" /><path d="M19 7l-3 6a3 3 0 0 0 6 0z" />
    </svg>
  ),
  bloqueados: (
    <svg {...svgBase}>
      <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  ),
  kit: (
    <svg {...svgBase}>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5" /><path d="M12 12v9" /><path d="M12 12L4 7.5" />
    </svg>
  ),
  hhPronto: (
    <svg {...svgBase}>
      <circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15.5 14" />
    </svg>
  ),
  enviados: (
    <svg {...svgBase}>
      <path d="M21 3L10 14" /><path d="M21 3l-7 18-4-7-7-4z" />
    </svg>
  ),
  aguardando: (
    <svg {...svgBase}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  ),
  aprovados: (
    <svg {...svgBase}>
      <circle cx="12" cy="12" r="9" /><polyline points="8 12.5 11 15.5 16.5 9" />
    </svg>
  )
};

const VISUAL_FILTRO: Record<Filtro, { fundo: string; icone: string }> = {
  todos:      { fundo: '#1E2A52', icone: '#5B8DEF' },
  demandaGo:  { fundo: '#3A2E1A', icone: '#F5A84A' },
  bloqueados: { fundo: '#3D1F2B', icone: '#F2707A' },
  kit:        { fundo: '#2E2152', icone: '#A57CF2' },
  hhPronto:   { fundo: '#1E2A52', icone: '#5B8DEF' },
  enviados:   { fundo: '#12343D', icone: '#38BDF8' },
  aguardando: { fundo: '#1E2A52', icone: '#F5A84A' },
  aprovados:  { fundo: '#0F3A2C', icone: '#1FCB8A' }
};

const guid = (valor?: string): string =>
  (valor || '').replace(/[{}]/g, '').trim().toLowerCase();

// ------------------------------------------------------------
// Indicador de progresso (1 a 5)
// ------------------------------------------------------------

// Cabeçalho do B.O.M. (painel claro): voltar, número, título,
// situação e as 5 etapas com marcador, linha de ligação e resumo.
// ------------------------------------------------------------

// Paleta clara, alinhada ao restante do portal (azul DGT).
const ESCURO = {
  painel: '#FFFFFF',
  borda: '#E2E8F0',
  texto: '#0B2D4D',
  texto2: '#64748B',
  trilho: '#E2E8F0',
  verde: '#13A06F',
  azul: '#0B5CAB',
  vermelho: '#D64545',
  laranja: '#D98A1F'
};

const IconeCheck: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="5 12.5 10 17.5 19 7.5" />
  </svg>
);

const IconeX: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
    <line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" />
  </svg>
);

type AbaBom = 'demanda' | 'gonogo' | 'kit' | 'hh' | 'pronto';

// Etapa da sequência do cabeçalho (lida do fluxo publicado).
interface IEtapaSequenciaBom {
  id: string;
  nome: string;
  estado: 'concluida' | 'atual' | 'futura';
  resumo: string;
  // Tela do módulo que a etapa abre (sem tela: mostra os campos dela).
  aba?: AbaBom;
  travada?: boolean;
}

const ABA_DO_PASSO: Record<number, AbaBom> = { 1: 'demanda', 2: 'gonogo', 3: 'kit', 4: 'hh', 5: 'pronto', 6: 'pronto', 7: 'pronto' };

// Etapa em que o B.O.M. está → aba que abre.
const abaDaEtapa = (etapa: EtapaBom): AbaBom =>
  etapa === 'Dados da demanda'
    ? 'demanda'
    : etapa === 'Go/No-Go pendente' || etapa === 'Bloqueado no Go/No-Go' || etapa === 'Encerrado (NO-GO)'
      ? 'gonogo'
      : etapa === 'Seleção de kit' || etapa === 'Suprimentos'
        ? 'kit'
        : etapa === 'B.O.M. pronto' || etapa === 'Enviado para aprovação' || etapa === 'Aprovado'
          ? 'pronto'
          : 'hh';

const CabecalhoBom: React.FC<{
  bom: IBomRegistro;
  demanda: IDemandaBom;
  etapa: EtapaBom;
  ultima: IAnaliseGoNoGo | undefined;
  aba: AbaBom;
  onAba: (aba: AbaBom) => void;
  onVoltar: () => void;
  // Revisões anteriores (obsoletas) e a escolhida para consulta ('' = atual).
  revisoesAnteriores?: string[];
  revisaoVista?: string;
  onRevisao?: (revisao: string) => void;
  // Sequência lida do FLUXO publicado (etapas com pessoas, na ordem do
  // processo): muda sozinha quando o fluxo muda. Sem fluxo, os passos fixos.
  sequencia?: IEtapaSequenciaBom[];
  etapaVista?: string;
  onEtapaFluxo?: (etapa: IEtapaSequenciaBom) => void;
  // Botões à direita do título (ex.: menu ⋮ do administrador).
  acoes?: React.ReactNode;
}> = ({ bom, demanda, etapa, ultima, aba, onAba, onVoltar, revisoesAnteriores = [], revisaoVista = '', onRevisao, sequencia, etapaVista, onEtapaFluxo, acoes }) => {

  const atual = ETAPAS[etapa].passo;
  const bloqueado = etapa === 'Bloqueado no Go/No-Go' || etapa === 'Encerrado (NO-GO)';

  const titulo =
    demanda.nome && demanda.nome !== 'Nova demanda (sem título)'
      ? demanda.nome
      : 'Nova demanda (sem título)';

  const meta = [
    ETAPAS[etapa].texto,
    demanda.canal,
    demanda.modalidade,
    bom.responsavelNome ? `Resp.: ${bom.responsavelNome}` : '',
    demanda.prazoEntrega ? `Prazo ${formatarData(demanda.prazoEntrega)}` : ''
  ].filter(Boolean).join(' · ');

  const resumo = (passo: number): string => {
    if (passo === 1) {
      if (atual > 1) {
        return [demanda.cliente, demanda.municipio].filter(Boolean).join(' · ') || 'Concluída';
      }
      return 'Em preenchimento';
    }
    if (passo === 2) {
      if (ultima) {
        return `${DECISAO[ultima.decisao].texto} · ${formatarNumero(ultima.pontuacao)} pts`;
      }
      return atual >= 2 ? 'Análise pendente' : 'Aguardando a demanda';
    }
    if (passo === 3) {
      return atual > 3 ? 'Concluída' : etapa === 'Suprimentos' ? 'Com Suprimentos' : atual === 3 ? 'Em montagem' : 'Aguardando o Go/No-Go';
    }
    if (passo === 4) {
      return atual >= 4 ? 'Prévia com o HH vigente' : 'Aguardando o kit';
    }
    if (passo === 6) {
      return atual > 6 ? 'Aprovado' : atual === 6 ? 'Aguardando aprovação' : 'Após o envio';
    }
    if (passo === 7) {
      return etapa === 'Aprovado' ? 'Concluído' : 'Após a aprovação';
    }
    if (atual > 5) {
      return 'Enviado para aprovação';
    }
    return atual === 5 ? 'Pronto para envio' : atual === 4 ? 'Disponível para revisão' : 'Aguardando o kit';
  };

  return (
    <div
      style={{
        background: ESCURO.painel,
        border: `1px solid ${ESCURO.borda}`,
        borderRadius: '14px',
        padding: '14px 18px 16px',
        marginBottom: '16px',
        color: ESCURO.texto,
        boxShadow: '0 2px 10px rgba(11,45,77,.06)'
      }}
    >
      {/* Linha 1: voltar, número, título e situação */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={onVoltar}
          style={{
            padding: '7px 12px',
            borderRadius: '8px',
            border: '1px solid #CBD5E1',
            background: '#FFFFFF',
            color: ESCURO.azul,
            fontFamily: FONTE,
            fontSize: '12.5px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          ← Visão geral
        </button>

        <span
          style={{
            padding: '5px 10px',
            borderRadius: '8px',
            background: '#EEF4FA',
            color: ESCURO.texto,
            fontSize: '12.5px',
            fontWeight: 700,
            letterSpacing: '.02em'
          }}
          title={`${bom.revisao} · ${demanda.numero}`}
        >
          BOM {bom.numero.replace(/^BOM\s*/i, '')}
        </span>

        {/* Revisão do B.O.M. (padrão dos documentos: Rev.00A em trabalho).
            Com revisões anteriores, vira um seletor: a anterior abre só
            para consulta, marcada como obsoleta. */}
        {bom.revisao && revisoesAnteriores.length === 0 && (
          <span
            title="Revisão do B.O.M. — muda nos eventos de revisão do fluxo"
            style={{
              padding: '6px 10px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700,
              background: '#E6F7FB', color: '#0B6E85', border: '1px solid #9ADDEB', letterSpacing: '.02em'
            }}
          >
            {bom.revisao}
          </span>
        )}
        {bom.revisao && revisoesAnteriores.length > 0 && (
          <select
            aria-label="Revisão do B.O.M."
            title="Revisão do B.O.M. — escolha uma anterior para consultar (obsoleta)"
            value={revisaoVista}
            onChange={evento => { if (onRevisao) { onRevisao(evento.target.value); } }}
            style={{
              padding: '6px 8px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', fontFamily: FONTE,
              background: revisaoVista ? '#FDE7E9' : '#E6F7FB',
              color: revisaoVista ? '#B42318' : '#0B6E85',
              border: `1px solid ${revisaoVista ? '#B42318' : '#9ADDEB'}`
            }}
          >
            <option value="">{bom.revisao} · atual</option>
            {revisoesAnteriores.slice().reverse().map(r => (
              <option key={r} value={r}>{r} · obsoleta</option>
            ))}
          </select>
        )}

        <strong style={{ fontSize: '15px', color: ESCURO.texto }}>{titulo}</strong>

        <span style={{ fontSize: '12.5px', color: ESCURO.texto2, flex: 1, minWidth: '160px' }}>{meta}</span>

        {acoes}
      </div>

      {/* Linha 2: etapas do fluxo publicado */}
      {sequencia && sequencia.length > 0 && (
        <div role="list" aria-label="Sequência de atividades do fluxo" style={{ display: 'flex', alignItems: 'center', marginTop: '14px', overflowX: 'auto', paddingBottom: '6px' }}>
          {sequencia.map((item, indice) => {
            const concluida = item.estado === 'concluida';
            const corrente = item.estado === 'atual';
            const marcada = etapaVista === item.id || (!etapaVista && !!item.aba && item.aba === aba && corrente);
            const corBorda = item.travada ? ESCURO.vermelho : corrente ? ESCURO.azul : concluida ? ESCURO.verde : '#CBD5E1';
            return (
              <React.Fragment key={item.id}>
                <button
                  type="button"
                  role="listitem"
                  data-estado={item.estado}
                  aria-current={corrente ? 'step' : undefined}
                  title={`${indice + 1}. ${item.nome} — ${concluida ? 'concluída' : corrente ? 'etapa atual' : 'a fazer'}`}
                  onClick={() => { if (onEtapaFluxo) { onEtapaFluxo(item); } }}
                  style={{
                    display: 'flex', alignItems: 'flex-start', gap: '8px', flex: '0 0 auto',
                    width: corrente ? '200px' : '170px', padding: corrente ? '9px 11px' : '7px 10px', borderRadius: '10px',
                    border: `${corrente ? 2 : 1}px solid ${corBorda}`,
                    background: corrente ? ESCURO.azul : concluida ? '#E7F6EC' : '#F7F9FB',
                    boxShadow: corrente ? '0 4px 12px rgba(11,92,171,.25)' : marcada ? `0 0 0 3px ${concluida ? 'rgba(16,124,16,.18)' : 'rgba(100,116,139,.18)'}` : 'none',
                    cursor: 'pointer', fontFamily: FONTE, textAlign: 'left'
                  }}
                >
                  <span style={{
                    width: '24px', height: '24px', borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: item.travada ? ESCURO.vermelho : corrente ? '#FFFFFF' : concluida ? ESCURO.verde : '#E2E8F0',
                    color: item.travada ? '#FFFFFF' : corrente ? ESCURO.azul : concluida ? '#FFFFFF' : ESCURO.texto2,
                    fontSize: '12px', fontWeight: 800
                  }}>
                    {item.travada ? <IconeX /> : concluida ? <IconeCheck /> : indice + 1}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <strong style={{
                      display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                      fontSize: corrente ? '13px' : '12.5px', lineHeight: '16px',
                      color: corrente ? '#FFFFFF' : concluida ? '#0E5A12' : ESCURO.texto2
                    }}>
                      {item.nome}
                    </strong>
                    <span style={{ display: 'block', marginTop: '2px', fontSize: '11px', fontWeight: 600, color: corrente ? '#DCEBFA' : item.travada ? ESCURO.vermelho : concluida ? ESCURO.verde : ESCURO.texto2 }}>
                      {item.resumo}
                    </span>
                  </span>
                </button>
                {indice < sequencia.length - 1 && (
                  <span aria-hidden="true" style={{ flex: '0 0 18px', height: '2px', margin: '0 4px', borderRadius: '2px', background: concluida ? ESCURO.verde : ESCURO.trilho }} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Linha 2 (sem fluxo): passos fixos do módulo */}
      {!(sequencia && sequencia.length > 0) && (
      <div style={{ display: 'flex', alignItems: 'center', marginTop: '16px', overflowX: 'auto', gap: 0 }}>
        {
          PASSOS.map((item, indice) => {
            // Última etapa (B.O.M. aprovado) conta como concluída.
            const concluido = atual > item.passo || (etapa === 'Aprovado' && item.passo === 7);
            const corrente = atual === item.passo;
            const travado = bloqueado && item.passo === 2;
            const clicavel =
              item.passo === 1 ||
              (item.passo === 2 && atual >= 2) ||
              (item.passo === 3 && atual >= 3 && !bloqueado) ||
              (item.passo === 4 && atual >= 4) ||
              (item.passo === 5 && atual >= 4) ||
              (item.passo >= 6 && atual >= item.passo);
            // Etapas 5 a 7 abrem a mesma tela (B.O.M. pronto); destaca a corrente.
            const selecionado = ABA_DO_PASSO[item.passo] === aba &&
              (aba !== 'pronto' || item.passo === Math.min(Math.max(atual, 5), 7));

            const corMarcador =
              travado ? ESCURO.vermelho
                : concluido ? ESCURO.verde
                  : corrente ? ESCURO.azul
                    : '#EEF2F6';

            const linhaConcluida = atual > item.passo;

            return (
              <React.Fragment key={item.passo}>
                <button
                  type="button"
                  disabled={!clicavel}
                  onClick={() => onAba(ABA_DO_PASSO[item.passo])}
                  title={item.passo === 5 && atual < 4 ? 'Disponível depois de concluir a seleção de kit.' : undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    flexShrink: 0,
                    padding: '6px 8px',
                    borderRadius: '10px',
                    border: 0,
                    background: selecionado ? '#EEF6FF' : 'transparent',
                    cursor: clicavel ? 'pointer' : 'default',
                    fontFamily: FONTE,
                    textAlign: 'left'
                  }}
                >
                  <span
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '50%',
                      flexShrink: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: corMarcador,
                      color: concluido || corrente || travado ? '#FFFFFF' : ESCURO.texto2,
                      fontSize: '13px',
                      fontWeight: 800,
                      boxShadow: corrente && !concluido ? '0 0 0 4px rgba(11,92,171,.15)' : 'none'
                    }}
                  >
                    {travado ? <IconeX /> : concluido ? <IconeCheck /> : item.passo}
                  </span>

                  <span>
                    <strong
                      style={{
                        display: 'block',
                        fontSize: '13px',
                        color: concluido || corrente || travado ? ESCURO.texto : ESCURO.texto2,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {item.nome}
                    </strong>
                    <span
                      style={{
                        display: 'block',
                        marginTop: '2px',
                        fontSize: '11.5px',
                        color: travado ? ESCURO.vermelho : ESCURO.texto2,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {resumo(item.passo)}
                    </span>
                  </span>
                </button>

                {
                  indice < PASSOS.length - 1 && (
                    <span
                      aria-hidden="true"
                      style={{
                        flex: 1,
                        minWidth: '28px',
                        height: '2px',
                        margin: '0 6px',
                        borderRadius: '2px',
                        background: linhaConcluida ? ESCURO.verde : ESCURO.trilho
                      }}
                    />
                  )
                }
              </React.Fragment>
            );
          })
        }
      </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------
// Novo B.O.M. (modal)
// ------------------------------------------------------------

const NovoBomModal: React.FC<{
  demandasLivres: IDemandaBom[];
  usuarios: IUsuarioOpcao[];
  responsavelPadrao: string;
  salvando: boolean;
  onCriar: (demandaId: string | undefined, responsavelId: string) => void;
  onFechar: () => void;
}> = ({ demandasLivres, usuarios, responsavelPadrao, salvando, onCriar, onFechar }) => {

  const [demanda, setDemanda] = React.useState<string>('nova');
  const [responsavel, setResponsavel] = React.useState<string>(responsavelPadrao);

  return ReactDOM.createPortal(
    <div role="dialog" aria-modal="true" aria-label="Novo B.O.M." onClick={() => { if (!salvando) { onFechar(); } }}
      style={{ position: 'fixed', inset: 0, zIndex: 2147483000, background: 'rgba(32,42,68,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', fontFamily: FONTE }}>
      <div onClick={e => e.stopPropagation()} style={{ width: 'min(520px, 100%)', background: '#FFFFFF', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ background: COR.azul, color: '#FFFFFF', padding: '14px 18px', fontSize: '17px', fontWeight: 700 }}>Novo B.O.M.</div>
        <div style={{ padding: '16px 18px' }}>
          <p style={{ marginTop: 0, fontSize: '13px', color: COR.texto2 }}>
            O B.O.M. nasce na etapa <strong>Dados da demanda</strong>, revisão <strong>RV00</strong>, com o próximo número da sequência.
          </p>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '5px' }} htmlFor="nb-dem">Demanda</label>
          <select id="nb-dem" style={campo} value={demanda} onChange={e => setDemanda(e.target.value)}>
            <option value="nova">+ Nova demanda (preencher os dados)</option>
            {demandasLivres.map(item => <option key={item.id} value={item.id}>{item.nome} · já cadastrada</option>)}
          </select>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, margin: '12px 0 5px' }} htmlFor="nb-resp">Responsável pelo B.O.M.</label>
          <select id="nb-resp" style={campo} value={responsavel} onChange={e => setResponsavel(e.target.value)}>
            <option value="">Selecione…</option>
            {usuarios.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', padding: '12px 18px', background: COR.fundo, borderTop: `1px solid ${COR.borda}` }}>
          <button type="button" style={botao('secundario', salvando)} disabled={salvando} onClick={onFechar}>Cancelar</button>
          <button type="button" style={botao('principal', salvando || !responsavel)} disabled={salvando || !responsavel} onClick={() => onCriar(demanda === 'nova' ? undefined : demanda, responsavel)}>
            {salvando ? 'Criando…' : 'Criar B.O.M.'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ------------------------------------------------------------
// Página
// ------------------------------------------------------------

const ArquiteturaPage: React.FC<IArquiteturaPageProps> = ({
  dataverseService,
  contexto,
  spHttpClient,
  siteUrl,
  onAbrirProcessos
}) => {

  const servico = React.useMemo(() => (dataverseService ? new BomService(dataverseService) : undefined), [dataverseService]);
  const areas = React.useMemo(() => (dataverseService ? new AreaAdminService(dataverseService) : undefined), [dataverseService]);

  const [visao, setVisao] = React.useState<IVisaoGeralBom | undefined>(undefined);
  const [usuarios, setUsuarios] = React.useState<IUsuarioOpcao[]>([]);
  const [membrosArea, setMembrosArea] = React.useState<string[]>([]);
  const [areaArqId, setAreaArqId] = React.useState<string>('');
  const [criterios, setCriterios] = React.useState<ICriterioGoNoGo[]>([]);

  const [carregando, setCarregando] = React.useState<boolean>(true);
  const [salvando, setSalvando] = React.useState<boolean>(false);
  const [erro, setErro] = React.useState<string>('');
  const [mensagem, setMensagem] = React.useState<string>('');

  const [filtro, setFiltro] = React.useState<Filtro>('todos');
  const [busca, setBusca] = React.useState<string>('');
  const [novoAberto, setNovoAberto] = React.useState<boolean>(false);

  // Aberto por um link (ex.: B.O.M. da Proposta Técnica em um ambiente).
  const [bomId, setBomId] = React.useState<string>(() => consumirAberturaRegistro(CHAVE_ABERTURA_BOM) || '');
  const [aba, setAba] = React.useState<AbaBom>('demanda');
  // Dentro de cada etapa: o conteúdo da etapa ou o histórico do B.O.M.
  const [vistaBom, setVistaBom] = React.useState<'etapa' | 'historico'>('etapa');
  // Revisão anterior aberta para consulta ('' = revisão atual).
  const [revisaoVista, setRevisaoVista] = React.useState<string>('');
  // Menu ⋮ do Administrador do Sistema (como nos ambientes).
  const [modoEdicaoAdmin, setModoEdicaoAdmin] = React.useState(false);
  const [modoExecucaoAdmin, setModoExecucaoAdmin] = React.useState(false);
  // Etapa da sequência aberta para consulta (etapas sem tela no módulo).
  const [etapaVista, setEtapaVista] = React.useState('');
  // Etapa Suprimentos: "Negociação" (padrão) ou "Ver detalhes" (kit por tipo).
  const [vistaSuprimentos, setVistaSuprimentos] = React.useState<'negociacao' | 'detalhes'>('negociacao');
  React.useEffect(() => { setRevisaoVista(''); }, [bomId]);
  // Rodapé único de ações (fluxo + etapa), sempre no fim da tela.
  const [encaixeFluxo, setEncaixeFluxo] = React.useState<HTMLElement | null>(null);
  const [encaixeComentario, setEncaixeComentario] = React.useState<HTMLElement | null>(null);
  const [encaixeEtapa, setEncaixeEtapa] = React.useState<HTMLElement | null>(null);
  const encaixesRodape = React.useMemo(
    () => ({ fluxo: encaixeFluxo, comentario: encaixeComentario, etapa: encaixeEtapa }),
    [encaixeFluxo, encaixeComentario, encaixeEtapa]
  );
  React.useEffect(() => { setVistaBom('etapa'); }, [aba, bomId]);

  // Etapa 3 — seleção de kit do B.O.M. aberto.
  const [selecaoKit, setSelecaoKit] = React.useState<ISelecaoKit | undefined>(undefined);
  const [kitSemColuna, setKitSemColuna] = React.useState(false);
  const [kitCarregado, setKitCarregado] = React.useState('');
  // Etapa 4 — integração e contrato de manutenção (rascunho na tela).
  // Respostas alteradas e ainda não salvas, por tipo de projeto.
  const [complementosEditados, setComplementosEditados] = React.useState<Record<string, IComplementosHH | undefined>>({});
  const complementosAlterados = Object.keys(complementosEditados).length > 0;
  // Vários tipos de projeto: aba (tipo) aberta na Seleção de kit e no HH.
  const [tipoAtivo, setTipoAtivo] = React.useState('');
  // Seleção de kit de cada tipo ainda não salva (trocar de aba não perde;
  // Salvar/Concluir grava todos os tipos de uma vez).
  const [rascunhosKit, setRascunhosKit] = React.useState<Record<string, ISelecaoKit>>({});
  const [analises, setAnalises] = React.useState<IAnaliseGoNoGo[]>([]);

  // Fluxo do B.O.M. (processo ARQ-SOL, motor de fluxos).
  const fluxoServico = React.useMemo(
    () => (dataverseService && servico ? new BomFluxoService(dataverseService, servico) : undefined),
    [dataverseService, servico]
  );
  const [fluxoDisp, setFluxoDisp] = React.useState<IDisponibilidadeFluxoBom | undefined>(undefined);
  const [estadosFluxo, setEstadosFluxo] = React.useState<{ [bomId: string]: IFluxoInstancia }>({});
  const [vinculos, setVinculos] = React.useState<IUsuarioAreaAdmin[]>([]);
  const [estadoFluxo, setEstadoFluxo] = React.useState<IEstadoFluxoBom | undefined>(undefined);
  const [fluxoCarregadoDe, setFluxoCarregadoDe] = React.useState<string>('');
  const [avisoFluxo, setAvisoFluxo] = React.useState<string>('');
  // Criação do processo/fluxo em Processos (Administrador).
  const [criandoFluxo, setCriandoFluxo] = React.useState(false);
  const [publicarAgora, setPublicarAgora] = React.useState(true);
  const [passosCriacao, setPassosCriacao] = React.useState<Array<{ ok: boolean; texto: string }>>([]);

  const avisar = (texto: string): void => {
    setMensagem(texto);
    window.setTimeout(() => setMensagem(''), texto.length > 90 ? 9000 : 4000);
  };

  const carregar = React.useCallback(async (): Promise<void> => {
    if (!servico || !areas) {
      setErro('Dataverse não conectado.');
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro('');
    try {
      const [dados, listaUsuarios, listaAreas, vinculos, listaCriterios] = await Promise.all([
        servico.carregarVisaoGeral(),
        areas.listarUsuarios(),
        areas.listarAreas(),
        areas.listarUsuariosArea(),
        servico.carregarCriterios()
      ]);
      const arq = listaAreas.find(area => /^arq$/i.test(area.sigla || '') || /arquitetura/i.test(area.nome));
      setAreaArqId(arq ? arq.id : '');
      setMembrosArea(arq ? vinculos.filter(v => v.ativo && guid(v.areaId) === guid(arq.id)).map(v => guid(v.usuarioId)) : []);
      setUsuarios(listaUsuarios.map(item => ({ id: guid(item.id), nome: item.nome })).sort((a, b) => a.nome.localeCompare(b.nome)));
      setCriterios(listaCriterios);
      setVinculos(vinculos);
      if (fluxoServico) {
        fluxoServico.definirContexto(arq ? arq.id : '', vinculos);
        const [disponibilidade, estados] = await Promise.all([fluxoServico.verificar(), fluxoServico.lerEstados()]);
        setFluxoDisp(disponibilidade);
        setEstadosFluxo(estados);
      }
      setVisao(dados);
    } catch (error) {
      setErro(`Não foi possível carregar a Arquitetura de Soluções: ${(error as Error).message}. Confira se as tabelas dgt_bom_* existem e se o seu perfil de segurança permite lê-las.`);
    } finally {
      setCarregando(false);
    }
  }, [servico, areas, fluxoServico]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  // Catálogo de kits (aba Kits): aplica o que está gravado no
  // Dataverse antes de montar o B.O.M. Sem tabela ou sem permissão,
  // o montador segue com o catálogo padrão do sistema.
  const [, setVersaoCatalogo] = React.useState(0);
  // Valores do CIGAM por código (aba Kits), para o B.O.M. pronto.
  const [precos, setPrecos] = React.useState<Record<string, number>>({});
  const [dataEnvio, setDataEnvio] = React.useState('');

  const lerPrecos = (catalogo: ICatalogoKitsCarregado): Record<string, number> => mapaPrecosDoCatalogo(catalogo.itens);

  React.useEffect(() => {
    garantirCatalogoKitsAplicado(dataverseService)
      .then(catalogo => {
        if (catalogo) {
          setPrecos(lerPrecos(catalogo));
          setVersaoCatalogo(v => v + 1);
        }
      })
      .catch(() => undefined);
  }, [dataverseService]);

  const bom = visao && bomId ? visao.boms.find(item => item.id === bomId) : undefined;
  const demanda = visao && bom ? visao.demandas.find(item => item.id === bom.demandaId) : undefined;
  // Tipos de projeto da demanda: cada um com a sua Seleção de kit e HH.
  const tiposBom = tiposDoBom(demanda ? demanda.tipoProjeto : undefined);
  const tipoAberto = tiposBom.indexOf(tipoAtivo) >= 0 ? tipoAtivo : tiposBom[0];
  const selecaoDoTipoAberto = selecaoDoTipo(selecaoKit, tipoAberto, tiposBom);
  // Raiz com os rascunhos de todas as abas aplicados.
  const selecaoComRascunhos = (raiz: ISelecaoKit | undefined): ISelecaoKit | undefined =>
    Object.keys(rascunhosKit)
      .filter(tipo => tiposBom.indexOf(tipo) >= 0)
      .reduce((atual: ISelecaoKit | undefined, tipo) => gravarSelecaoDoTipo(atual, tipo, tiposBom, rascunhosKit[tipo]), raiz);
  // Tipos com alteração não salva (diferente do que está gravado).
  const tiposComRascunho = tiposBom.filter(tipo => {
    const rascunho = rascunhosKit[tipo];
    if (!rascunho) {
      return false;
    }
    const gravada = selecaoDoTipo(selecaoKit, tipo, tiposBom);
    const resumo = (item?: ISelecaoKit): string =>
      item ? JSON.stringify({ p: item.pontos, s: item.softwares, v: item.servidores }) : '';
    return resumo(rascunho) !== resumo(gravada ? normalizarSelecao(gravada) : undefined);
  });
  // Negociação do Suprimentos: sem referência (B.O.M. que chegou ao
  // Suprimentos antes desta versão), o kit gravado agora vira a referência.
  const comReferenciaSuprimentos = (nova: ISelecaoKit, nome: string): ISelecaoKit => {
    if (selecaoKit && selecaoKit.negociacao && selecaoKit.negociacao.referencia) {
      return { ...nova, negociacao: { precos: {}, ...nova.negociacao, referencia: selecaoKit.negociacao.referencia } };
    }
    const base = marcarReferenciaSuprimentos(selecaoKit || nova, tiposBom, nome);
    return { ...nova, negociacao: { precos: {}, ...nova.negociacao, referencia: (base.negociacao as NonNullable<ISelecaoKit['negociacao']>).referencia } };
  };

  // Seleção inicial da aba aberta: o rascunho dela (se houver) ou a
  // gravada. Só muda ao trocar de aba ou ao gravar (a tela não reinicia
  // a cada alteração).
  const inicialKitAba = React.useMemo(
    () => rascunhosKit[tipoAberto] || selecaoDoTipoAberto,
    [tipoAberto, selecaoKit]
  );
  // Abas dos tipos de projeto (só com mais de um tipo). "marcados" =
  // tipos com pendência (aparecem com um aviso na aba).
  const abasTipos = (marcados: string[], legenda: string): JSX.Element | undefined => (
    variosTipos(tiposBom)
      ? (
        <div style={{ ...cartao, padding: '12px 14px' }}>
          <div style={{ fontSize: '12px', color: COR.texto2, marginBottom: '8px' }}>{legenda}</div>
          <div role="tablist" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {tiposBom.map(tipo => {
              const ativo = tipo === tipoAberto;
              const pendente = marcados.indexOf(tipo) >= 0;
              return (
                <button
                  key={tipo}
                  type="button"
                  role="tab"
                  aria-selected={ativo}
                  onClick={() => setTipoAtivo(tipo)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    border: `1px solid ${ativo ? COR.azul : COR.borda}`,
                    background: ativo ? COR.azul : '#FFFFFF',
                    color: ativo ? '#FFFFFF' : COR.azul,
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  {tipo}
                  {pendente && <span style={{ marginLeft: '6px', color: ativo ? '#FFD27A' : '#B45309' }} title="Pendente">●</span>}
                </button>
              );
            })}
          </div>
        </div>
      )
      : undefined
  );

  // Seleção com as respostas de HH ainda não salvas aplicadas.
  const selecaoComRespostas = (nome: string): ISelecaoKit | undefined =>
    Object.keys(complementosEditados).reduce((raiz: ISelecaoKit | undefined, tipo) => {
      const doTipo = selecaoDoTipo(raiz, tipo, tiposBom);
      if (!doTipo) {
        return raiz;
      }
      return gravarSelecaoDoTipo(raiz, tipo, tiposBom, {
        ...doTipo,
        complementosHH: { ...complementosEditados[tipo], atualizadoEm: new Date().toISOString(), atualizadoPor: nome }
      });
    }, selecaoKit);

  // Ao abrir um B.O.M., carrega o histórico das análises.
  React.useEffect(() => {
    if (!servico || !demanda) {
      setAnalises([]);
      return;
    }
    servico.carregarAnalises(demanda.id).then(setAnalises).catch(error => setErro((error as Error).message));
  }, [servico, demanda ? demanda.id : '']);

  const etapaSemFluxo = (item: IBomRegistro): EtapaBom =>
    visao
      ? etapaCalculada(visao.demandas.find(d => d.id === item.demandaId), visao.ultimaAnalise[item.demandaId], item.etapa)
      : item.etapa;

  // Com o fluxo ativo, a etapa é a do fluxo (a do B.O.M. aberto é a
  // mais recente; as demais vêm da lista).
  const fluxoAtivo = !!fluxoDisp && fluxoDisp.ativo;

  const etapaDe = (item: IBomRegistro): EtapaBom => {
    if (fluxoAtivo && estadoFluxo && item.id === bomId) {
      return etapaBomDaInstancia(estadoFluxo.instancia);
    }
    const instancia = fluxoAtivo ? estadosFluxo[item.id] : undefined;
    return instancia ? etapaBomDaInstancia(instancia) : etapaSemFluxo(item);
  };

  // ----------------------------------------------------------
  // Fluxo do B.O.M. aberto
  // ----------------------------------------------------------

  const ultimaDoBom = visao && demanda ? visao.ultimaAnalise[demanda.id] : undefined;

  // Dados atuais do módulo como valores dos campos do fluxo.
  const entradaValores = (): IEntradaValoresBom | undefined => {
    if (!bom || !demanda) {
      return undefined;
    }
    const selecao = selecaoKit && kitCarregado === bom.id ? selecaoKit : undefined;
    const resultadoKit = selecao && !selecao.bomEnviado ? resultadoConsolidado(selecao, tiposBom) : undefined;
    const custo =
      selecao && selecao.bomEnviado
        ? selecao.bomEnviado.valorTotal
        : resultadoKit ? totalizarItens(resultadoKit.itens, precos).total : undefined;
    return {
      bom,
      demanda,
      analise: ultimaDoBom,
      usuarios,
      selecao,
      custoProjeto: custo,
      precos,
      configGoNoGo: configAvaliacaoDaDefinicao(estadoFluxo ? estadoFluxo.definicao : undefined)
    };
  };

  // Campos que o fluxo tem e as telas do módulo não preenchem (metadados
  // novos incluídos no editor do fluxo): aparecem no painel do fluxo e
  // vão junto quando a etapa é concluída pelo botão da tela.
  const extrasPainel = React.useRef<Record<string, string>>({});
  // Lugar dentro de "Identificação" (Dados da demanda) onde o painel
  // desenha esses campos.
  const [encaixeDemanda, setEncaixeDemanda] = React.useState<HTMLDivElement | null>(null);

  const valoresTela: Record<string, string> = React.useMemo(() => {
    const entrada = entradaValores();
    return entrada ? valoresDoBom(entrada) : {};
  }, [bom, demanda, ultimaDoBom, usuarios, selecaoKit, kitCarregado, precos, estadoFluxo]);

  // Carrega (ou inicia) o fluxo ao abrir um B.O.M.
  React.useEffect(() => {
    setEstadoFluxo(undefined);
    setAvisoFluxo('');
    setFluxoCarregadoDe('');
    if (!fluxoServico || !bom || !demanda || !fluxoAtivo) {
      return;
    }
    let vivo = true;
    (async () => {
      let estado = await fluxoServico.carregar(bom.id);
      // Versão nova do fluxo publicada: o B.O.M. passa para ela, na
      // mesma etapa (o processo segue sempre o fluxo publicado).
      if (estado && contexto && contexto.usuarioId && estado.instancia.status === 'emAndamento') {
        const entrada = entradaValores();
        const atualizacao = await fluxoServico.atualizarVersao(bom, contexto, entrada ? valoresDoBom(entrada) : undefined);
        if (atualizacao.atualizado) {
          estado = await fluxoServico.carregar(bom.id);
          if (vivo) {
            avisar(atualizacao.mensagem);
          }
        } else if (atualizacao.mensagem && vivo) {
          setAvisoFluxo(atualizacao.mensagem);
        }
      }
      if (!estado && contexto && contexto.usuarioId) {
        const entrada = entradaValores();
        const resultado =
          await fluxoServico.iniciar(
            bom,
            contexto,
            entrada ? valoresDoBom(entrada) : {},
            papelDaEtapaLegada(etapaSemFluxo(bom), ultimaDoBom)
          );
        if (!resultado.ok && vivo) {
          setAvisoFluxo(`O fluxo deste B.O.M. não foi iniciado: ${resultado.erros.join(' ')}`);
        }
        estado = resultado.estado;
        if (resultado.ok && vivo) {
          setEstadosFluxo(await fluxoServico.lerEstados());
        }
      }
      if (vivo) {
        setEstadoFluxo(estado);
        setFluxoCarregadoDe(bom.id);
      }
    })().catch(error => {
      if (vivo) {
        setAvisoFluxo(`Não foi possível ler o fluxo deste B.O.M.: ${(error as Error).message}`);
        setFluxoCarregadoDe(bom.id);
      }
    });
    return () => { vivo = false; };
  }, [fluxoServico, bomId, fluxoAtivo, demanda ? demanda.id : '']);

  // Fluxo ativo: TODA alteração passa pelo fluxo. Sem a instância (não
  // iniciada ou ilegível), nada é alterado — a tela fica só para consulta.
  const comFluxo = fluxoAtivo;
  const elementoFluxo = estadoFluxo ? obterElementoAtual(estadoFluxo.definicao, estadoFluxo.instancia) : undefined;
  const papelFluxo: PapelEtapaBom | undefined =
    estadoFluxo && estadoFluxo.instancia.status === 'emAndamento' ? papelDoElemento(elementoFluxo) : undefined;
  const podeAgirFluxo =
    !!estadoFluxo && !!bom && !!fluxoServico && fluxoServico.podeAgir(estadoFluxo, bom, contexto, valoresTela);
  // Fluxo ativo, mas o estado deste B.O.M. ainda está carregando: a
  // tela espera (ninguém age fora do fluxo).
  const fluxoCarregando = fluxoAtivo && !!bom && fluxoCarregadoDe !== bom.id;

  // Administrador do Sistema em "Editar/Executar como administrador"
  // (menu ⋮): as telas do módulo da etapa atual ficam liberadas.
  const adminNaTela =
    !!contexto && contexto.perfil === 'Administrador' &&
    !!estadoFluxo && estadoFluxo.instancia.status === 'emAndamento' &&
    (modoEdicaoAdmin || modoExecucaoAdmin);

  // A tela da etapa pode ser alterada? Sem fluxo: regra antiga.
  const editavel = (papel: PapelEtapaBom): boolean =>
    !comFluxo || (!!estadoFluxo && papelFluxo === papel && (podeAgirFluxo || adminNaTela));

  const avisoEdicao = (papel: PapelEtapaBom): string =>
    !estadoFluxo
      ? (comFluxo ? 'O fluxo deste B.O.M. não está disponível (veja o aviso acima): os dados ficam só para consulta.' : '')
      : estadoFluxo.instancia.status !== 'emAndamento'
        ? 'O fluxo deste B.O.M. foi concluído: os dados ficam só para consulta.'
        : papelFluxo !== papel
          ? `Esta etapa não está em andamento (etapa atual: ${elementoFluxo ? elementoFluxo.nome : '—'}). Para alterá-la, use as ações de devolução do fluxo.`
          : 'Somente os responsáveis pela etapa atual podem alterar estes dados.';

  // Executa uma ação do fluxo (botão da tela ou do painel).
  const acaoFluxo = async (
    opcoes: Omit<IExecucaoFluxoBom, 'bom' | 'contexto' | 'comentario' | 'valores'> & {
      comentario?: string;
      valores?: IExecucaoFluxoBom['valores'];
      sucesso: string;
      mostrarErro?: boolean;
    }
  ): Promise<string[]> => {
    if (!fluxoServico || !bom || !contexto) {
      return ['O fluxo do B.O.M. não está disponível.'];
    }
    // Administrador sem ser responsável: os botões de conclusão das telas
    // não avançam o fluxo (a ação administrativa exige justificativa).
    if (adminNaTela && !podeAgirFluxo && !opcoes.comoAdministrador) {
      const texto = modoEdicaoAdmin
        ? 'Em "Editar como administrador" os dados das telas são só salvos. Para concluir a etapa, use "Executar ação como administrador" (menu ⋮) e o botão da etapa no painel do fluxo, com o comentário.'
        : 'Para concluir como administrador, use o botão da etapa no painel do fluxo, no topo da página, com o comentário (justificativa).';
      setErro(texto);
      window.scrollTo(0, 0);
      return [texto];
    }
    setSalvando(true);
    setErro('');
    try {
      const { sucesso, mostrarErro, comentario, valores, ...resto } = opcoes;
      const extras = { ...extrasPainel.current };
      const resultado =
        await fluxoServico.executar({
          ...resto,
          bom,
          contexto,
          comentario: comentario || '',
          valores: async () => ({ ...extras, ...(await (valores || (() => valoresTela))()) })
        });
      if (!resultado.ok) {
        if (mostrarErro !== false) {
          setErro(resultado.erros.join(' '));
        }
        return resultado.erros;
      }
      if (resultado.estado) {
        setEstadoFluxo(resultado.estado);
        const situacao = situacaoFluxoBom(resultado.estado.instancia);
        const proxima =
          situacao === 'encerrado' ? 'gonogo' : situacao === 'aprovado' ? 'pronto' : abaDoPapel(papelAtual(resultado.estado.instancia));
        if (proxima) {
          setAba(proxima);
        }
      }
      // B.O.M. aprovado ou encerrado: quem esperava por ele (ex.: Proposta
      // Técnica em "Criar B.O.M.") segue no fluxo do ambiente.
      const avisosPais: string[] = [];
      if (dataverseService && resultado.estado) {
        const fim = situacaoFluxoBom(resultado.estado.instancia);
        if (fim === 'aprovado' || fim === 'encerrado') {
          try {
            (await new AmbienteFluxoService(dataverseService).retomarPaisDoBom(bom.id, contexto))
              .forEach(item => avisosPais.push(item));
          } catch (falha) {
            avisosPais.push(`Não foi possível avisar o registro que originou este B.O.M.: ${(falha as Error).message}`);
          }
        }
      }
      // A lista de itens pode ter sido liberada (devolução): relê.
      setKitCarregado('');
      await carregar();
      const todosAvisos = resultado.avisos.concat(avisosPais);
      // Diz para onde o fluxo foi. Atividade sem tela no módulo (ex.:
      // Suprimentos, Supply, Controladoria): a tela atual fica só para
      // consulta e a tarefa aparece no painel do fluxo, no topo.
      let destino = '';
      if (resultado.estado && resultado.estado.instancia.status === 'emAndamento') {
        const proximo = obterElementoAtual(resultado.estado.definicao, resultado.estado.instancia);
        if (proximo) {
          destino = abaDoPapel(papelDoElemento(proximo))
            ? ` Etapa atual: ${proximo.nome}.`
            : ` Etapa atual: ${proximo.nome} — acompanhe e conclua no painel do fluxo, no topo da página.`;
        }
      }
      avisar(`${sucesso}${destino}${todosAvisos.length > 0 ? ` ${todosAvisos.join(' ')}` : ''}`);
      setModoExecucaoAdmin(false);
      setEtapaVista('');
      window.scrollTo(0, 0);
      return [];
    } catch (error) {
      const texto = (error as Error).message || String(error);
      if (opcoes.mostrarErro !== false) {
        setErro(texto);
      }
      return [texto];
    } finally {
      setSalvando(false);
    }
  };

  // Revisões anteriores (obsoletas) do B.O.M.: lidas em qualquer etapa,
  // ao abrir o B.O.M. e sempre que a revisão muda.
  const [revisoesArquivadas, setRevisoesArquivadas] = React.useState<IRevisaoBomArquivada[]>([]);
  const revisaoDoBom = bom ? bom.revisao : '';
  React.useEffect(() => {
    setRevisoesArquivadas([]);
    if (!servico || !bomId) {
      return;
    }
    servico.lerSelecaoKit(bomId)
      .then(lida => setRevisoesArquivadas(lida && lida !== 'semColuna' && lida.revisoesAnteriores ? lida.revisoesAnteriores : []))
      .catch(() => undefined);
  }, [servico, bomId, revisaoDoBom]);

  // Carrega a seleção de kit ao abrir a etapa 3 ou 4.
  React.useEffect(() => {
    if (!servico || !bomId || (aba !== 'kit' && aba !== 'hh' && aba !== 'pronto') || kitCarregado === bomId) {
      return;
    }
    servico.lerSelecaoKit(bomId)
      .then(lida => {
        setKitSemColuna(lida === 'semColuna');
        setSelecaoKit(lida && lida !== 'semColuna' ? lida : undefined);
        setKitCarregado(bomId);
      })
      .catch(error => setErro((error as Error).message));
  }, [servico, bomId, aba, kitCarregado]);

  React.useEffect(() => {
    setComplementosEditados({});
    setRascunhosKit({});
  }, [selecaoKit]);

  // Data de envio do B.O.M. aberto (etapa 5).
  React.useEffect(() => {
    setDataEnvio('');
    if (servico && bomId && aba === 'pronto') {
      servico.lerDataEnvio(bomId).then(setDataEnvio).catch(() => undefined);
    }
  }, [servico, bomId, aba]);

  const abrirBom = (item: IBomRegistro): void => {
    setBomId(item.id);
    const etapa = etapaDe(item);
    setAba(abaDaEtapa(etapa));
    window.scrollTo(0, 0);
  };

  const executar = async (acao: () => Promise<void>, sucesso: string): Promise<void> => {
    setSalvando(true);
    setErro('');
    try {
      await acao();
      await carregar();
      avisar(sucesso);
    } catch (error) {
      setErro((error as Error).message || String(error));
      throw error;
    } finally {
      setSalvando(false);
    }
  };

  // ----------------------------------------------------------
  // Tela do B.O.M.
  // ----------------------------------------------------------

  if (bom && demanda && servico) {

    const etapa = etapaDe(bom);
    const ultima = visao ? visao.ultimaAnalise[demanda.id] : undefined;

    // Sequência do cabeçalho lida do fluxo publicado: as etapas com
    // pessoas, na ordem do processo (a mesma regra dos ambientes). Uma
    // etapa nova no fluxo aparece aqui sem mexer no módulo.
    const situacaoAtual = estadoFluxo ? situacaoFluxoBom(estadoFluxo.instancia) : undefined;
    const sequenciaFluxo: IEtapaSequenciaBom[] | undefined = estadoFluxo
      ? etapasDoFluxo(estadoFluxo.definicao).map(elemento => {
        const estadoEtapa = estadoDaEtapa(elemento.id, estadoFluxo.instancia);
        const papel = papelDoElemento(elemento);
        const resumo =
          papel === 'goNoGo' && estadoEtapa === 'concluida' && ultima
            ? `${DECISAO[ultima.decisao].texto} · ${formatarNumero(ultima.pontuacao)} pts`
            : estadoEtapa === 'atual' ? 'Etapa atual' : estadoEtapa === 'concluida' ? 'Concluída' : 'A fazer';
        return {
          id: elemento.id,
          nome: elemento.nome,
          estado: estadoEtapa,
          resumo,
          aba: abaDoPapel(papel),
          travada: papel === 'bloqueado' && estadoEtapa === 'atual'
        };
      }).concat(estadoFluxo.instancia.status === 'concluido'
        ? [{
          id: '__fim',
          nome: situacaoAtual === 'encerrado' ? 'Demanda encerrada (NO-GO)' : 'B.O.M. aprovado',
          estado: 'concluida' as const,
          resumo: 'Fluxo concluído',
          aba: situacaoAtual === 'encerrado' ? 'gonogo' as const : 'pronto' as const,
          travada: situacaoAtual === 'encerrado'
        }]
        : [])
      : undefined;
    const elementoVisto = estadoFluxo && etapaVista ? estadoFluxo.definicao.elementos.find(item => item.id === etapaVista) : undefined;
    const adminSistema = !!contexto && contexto.perfil === 'Administrador';
    const fluxoEmAndamento = !!estadoFluxo && estadoFluxo.instancia.status === 'emAndamento';
    const execucaoAdmin = modoExecucaoAdmin && adminSistema && fluxoEmAndamento;
    const edicaoAdmin = modoEdicaoAdmin && adminSistema && fluxoEmAndamento;

    return (
      <EncaixesRodapeContext.Provider value={encaixesRodape}>
      <section style={{ fontFamily: FONTE }}>
        <CabecalhoBom
          bom={bom}
          demanda={demanda}
          etapa={etapa}
          ultima={ultima}
          aba={aba}
          onAba={setAba}
          onVoltar={() => { setBomId(''); setModoEdicaoAdmin(false); setModoExecucaoAdmin(false); setEtapaVista(''); window.scrollTo(0, 0); }}
          revisoesAnteriores={revisoesArquivadas.map(r => r.revisao)}
          revisaoVista={revisaoVista}
          onRevisao={setRevisaoVista}
          sequencia={sequenciaFluxo}
          etapaVista={etapaVista}
          onEtapaFluxo={item => {
            if (item.aba && item.estado !== 'futura') {
              setEtapaVista('');
              setAba(item.aba);
              return;
            }
            setEtapaVista(item.id === etapaVista || item.id === '__fim' ? '' : item.id);
          }}
          acoes={adminSistema && fluxoEmAndamento ? (
            <MenuAdministrador
              desabilitado={salvando}
              onEditar={() => { setModoExecucaoAdmin(false); setModoEdicaoAdmin(true); window.scrollTo(0, 0); }}
              onExecutar={() => { setModoEdicaoAdmin(false); setModoExecucaoAdmin(true); window.scrollTo(0, 0); }}
            />
          ) : undefined}
        />

        {/* Etapa da sequência aberta para consulta (o que ela pede / o que foi preenchido). */}
        {elementoVisto && estadoFluxo && (() => {
          const estadoEtapa = estadoDaEtapa(elementoVisto.id, estadoFluxo.instancia);
          const passo = estadoFluxo.instancia.historico.filter(item => item.elementoId === elementoVisto.id && !item.sistema).slice(-1)[0];
          return (
            <div style={{ ...cartao, borderColor: '#9ADDEB' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '10px', marginBottom: '10px' }}>
                <strong style={{ fontSize: '15px', color: COR.azul }}>{elementoVisto.nome}</strong>
                <span style={{ fontSize: '12.5px', color: COR.texto2 }}>
                  {estadoEtapa === 'concluida'
                    ? `Concluída${passo ? ` por ${passo.executadoPorNome} em ${formatarDataHora(passo.data)}` : ''}`
                    : estadoEtapa === 'atual'
                      ? 'Etapa atual — campos e botões no painel do fluxo, logo abaixo.'
                      : 'Ainda não alcançada — estes campos serão pedidos nela.'}
                </span>
                <button type="button" onClick={() => setEtapaVista('')} style={{ marginLeft: 'auto', border: 0, background: 'transparent', color: '#0874CE', fontWeight: 700, cursor: 'pointer', fontFamily: FONTE, fontSize: '12.5px' }}>
                  Fechar
                </button>
              </div>
              {elementoVisto.instrucoes && (
                <div style={{ fontSize: '12.5px', color: COR.texto2, marginBottom: '10px', whiteSpace: 'pre-line' }}>{elementoVisto.instrucoes}</div>
              )}
              {(elementoVisto.campos || []).length > 0
                ? (
                  <CamposLeituraFluxo
                    campos={elementoVisto.campos || []}
                    valores={estadoFluxo.instancia.valores}
                    usuarios={usuarios}
                    dataverseService={dataverseService}
                    idPrefixo={`bom-etapa-${elementoVisto.id}`}
                  />
                )
                : <div style={{ fontSize: '12.5px', color: COR.texto2 }}>Esta etapa não tem campos próprios.</div>}
            </div>
          );
        })()}

        {revisaoVista && revisoesArquivadas.filter(r => r.revisao === revisaoVista).map(arquivo => (
          <RevisaoObsoletaBom
            key={arquivo.revisao}
            numeroBom={bom.numero.replace(/^BOM\s*/i, '')}
            revisaoAtual={bom.revisao}
            arquivo={arquivo}
            onVoltar={() => setRevisaoVista('')}
          />
        ))}

        {/* Revisão atual (fica escondida enquanto uma obsoleta é consultada) */}
        <div style={{ display: revisaoVista ? 'none' : 'contents' }}>

        {mensagem && <div role="status" style={{ ...cartao, background: '#E7F6EC', borderColor: '#107C10', color: '#107C10', fontWeight: 700, padding: '10px 14px' }}>✓ {mensagem}</div>}
        {erro && <div role="alert" style={{ ...cartao, background: '#FDE7E9', borderColor: '#B42318', color: COR.azul, padding: '10px 14px', fontSize: '13px' }}>{erro}</div>}

        {avisoFluxo && <div role="alert" style={{ ...cartao, background: '#FFF4E5', borderColor: '#B45309', color: '#7C2D12', padding: '10px 14px', fontSize: '13px' }}>{avisoFluxo}</div>}

        {fluxoCarregando && <div style={{ ...cartao, color: COR.texto2, fontSize: '13px' }}>Carregando o fluxo do B.O.M.…</div>}

        {
          estadoFluxo && fluxoServico && (() => {
            const situacao = situacaoFluxoBom(estadoFluxo.instancia);
            const comTela = !!papelFluxo && PAPEIS_COM_TELA.indexOf(papelFluxo) >= 0;
            const principal = comTela && elementoFluxo ? elementoFluxo.acoes.find(item => item.principal) : undefined;
            const ROTULO_TELA: Partial<Record<PapelEtapaBom, string>> = {
              demanda: 'Concluir e ir para o Go/No-Go',
              goNoGo: 'Registrar análise',
              kit: 'Concluir seleção de kit',
              suprimentos: 'Concluir negociação',
              hh: 'Avançar para B.O.M. pronto',
              bomPronto: 'Enviar para aprovação'
            };
            return (
              <div style={{ marginBottom: '16px' }}>
                {edicaoAdmin && !podeAgirFluxo && (
                  <div data-edicao-admin="true" style={{ marginBottom: '10px', padding: '10px 12px', borderRadius: '8px', background: '#FFF7E6', border: '1px solid #F5C26B', fontSize: '12.5px', color: '#7A4B00' }}>
                    <strong>Editando como administrador.</strong> As telas do módulo desta etapa (abaixo) também ficam liberadas: use os botões de salvar de cada tela. Para concluir a etapa, use "Executar ação como administrador" no menu ⋮.{' '}
                    <button type="button" onClick={() => setModoEdicaoAdmin(false)} style={{ border: 0, background: 'transparent', color: '#0874CE', fontWeight: 700, cursor: 'pointer', fontFamily: FONTE, fontSize: '12.5px', padding: 0 }}>
                      Sair da edição
                    </button>
                  </div>
                )}
                {execucaoAdmin && !podeAgirFluxo && (
                  <div data-execucao-admin="true" style={{ marginBottom: '10px', padding: '10px 12px', borderRadius: '8px', background: '#FFF7E6', border: '1px solid #F5C26B', fontSize: '12.5px', color: '#7A4B00' }}>
                    <strong>Executando como administrador.</strong> Os botões da etapa estão liberados no painel abaixo e as telas do módulo desta etapa podem ser alteradas e salvas. A ação fica no histórico em seu nome, marcada como administrativa; o comentário é obrigatório e serve de justificativa.{' '}
                    <button type="button" onClick={() => setModoExecucaoAdmin(false)} style={{ border: 0, background: 'transparent', color: '#0874CE', fontWeight: 700, cursor: 'pointer', fontFamily: FONTE, fontSize: '12.5px', padding: 0 }}>
                      Sair do modo administrador
                    </button>
                  </div>
                )}
                <PainelFluxoOrcamento
                  estado={estadoFluxo}
                  dadosResponsaveis={fluxoServico.dadosResponsaveis(bom, { ...estadoFluxo.instancia.valores, ...valoresTela })}
                  vinculos={vinculos}
                  usuarios={usuarios}
                  podeAgir={podeAgirFluxo || execucaoAdmin}
                  modoEdicaoAdmin={edicaoAdmin}
                  onSalvarAdmin={async (valoresAdmin, comentarioAdmin) => {
                    if (!contexto) {
                      return ['Sem conexão com o Dataverse.'];
                    }
                    setSalvando(true);
                    try {
                      const resultado = await fluxoServico.editarComoAdministrador(bom, contexto, valoresAdmin, comentarioAdmin);
                      if (!resultado.ok) {
                        return resultado.erros;
                      }
                      if (resultado.estado) {
                        setEstadoFluxo(resultado.estado);
                      }
                      setModoEdicaoAdmin(false);
                      await carregar();
                      avisar(`Edição administrativa salva. O B.O.M. continua na mesma etapa.${resultado.avisos.length > 0 ? ` ${resultado.avisos.join(' ')}` : ''}`);
                      return [];
                    } catch (falha) {
                      return [(falha as Error).message || String(falha)];
                    } finally {
                      setSalvando(false);
                    }
                  }}
                  onCancelarEdicaoAdmin={() => setModoEdicaoAdmin(false)}
                  processando={salvando}
                  diagramaAberto={false}
                  rotuloFluxo="Fluxo do B.O.M."
                  ocultarHistorico
                  textoConcluido={situacao === 'encerrado' ? '✕ Demanda encerrada no Go/No-Go — fluxo concluído' : '✓ B.O.M. aprovado — fluxo concluído'}
                  valoresExternos={valoresTela}
                  // Etapas com tela no módulo: os campos são preenchidos lá.
                  // Parecer da restrição / bloqueio: o painel mostra o parecer.
                  camposOcultos={comTela || papelFluxo === 'aprovacao' ? CAMPOS_DAS_TELAS_BOM : ['goNoGo']}
                  onValoresAlterados={novos => { extrasPainel.current = novos; }}
                  encaixeCampos={papelFluxo === 'demanda' && aba === 'demanda' ? encaixeDemanda : undefined}
                  acoesOcultas={principal && !execucaoAdmin ? [principal.chave] : []}
                  // Etapas com tela: a tela já explica a etapa e tem o botão.
                  ocultarInstrucoes={comTela}
                  observacaoAcoesOcultas={
                    principal && papelFluxo && !comTela
                      ? `Para concluir esta etapa, use “${ROTULO_TELA[papelFluxo] || principal.rotulo}” na tela abaixo: os dados são gravados e a etapa avança no mesmo clique.`
                      : undefined
                  }
                  dataverseService={dataverseService}
                  encaixeAcoes={encaixeFluxo}
                  encaixeComentario={encaixeComentario}
                  comentarioSobDemanda
                  onExecutar={(acaoChave, comentario, valoresPainel) => {
                    // Arquitetura aprova as alterações do Suprimentos: o kit
                    // atual passa a ser a referência aprovada.
                    const acao = elementoFluxo ? elementoFluxo.acoes.find(item => item.chave === acaoChave) : undefined;
                    const aprovaSuprimentos = papelFluxo === 'aprovacaoSuprimentos' && !!acao && acao.resultado === 'aprovado' && !!selecaoKit;
                    const nome = contexto && contexto.nome ? contexto.nome : '';
                    const anterior = selecaoKit;
                    const aprovada = aprovaSuprimentos && selecaoKit ? marcarReferenciaSuprimentos(selecaoKit, tiposBom, nome) : undefined;
                    // Administrador agindo fora da sua responsabilidade:
                    // justificativa obrigatória e ação marcada no histórico.
                    const comoAdministrador = execucaoAdmin && !podeAgirFluxo;
                    if (comoAdministrador && !(comentario || '').trim()) {
                      return Promise.resolve(['Informe no comentário a justificativa da ação executada como administrador.']);
                    }
                    return acaoFluxo({
                      acaoChave,
                      comentario,
                      comoAdministrador: comoAdministrador || undefined,
                      valores: () => ({ ...valoresTela, ...valoresPainel }),
                      preparar: aprovada ? async () => {
                        await servico.salvarSelecaoKit(bom.id, aprovada, nome);
                        setSelecaoKit(aprovada);
                      } : undefined,
                      desfazer: aprovada && anterior ? async () => {
                        await servico.salvarSelecaoKit(bom.id, anterior, nome);
                        setSelecaoKit(anterior);
                      } : undefined,
                      sucesso: comoAdministrador
                        ? 'Ação executada como administrador e registrada no histórico.'
                        : aprovada ? 'Alterações do Suprimentos aprovadas.' : 'Ação registrada no fluxo do B.O.M.',
                      mostrarErro: false
                    });
                  }}
                />
              </div>
            );
          })()
        }

        {/* Abas: conteúdo da etapa | Histórico */}
        {!fluxoCarregando && (
          <div role="tablist" aria-label="Conteúdo do B.O.M." style={{ display: 'flex', gap: '4px', borderBottom: `1px solid ${COR.borda}`, marginBottom: '14px' }}>
            {([
              { chave: 'etapa' as const, rotulo: ({ demanda: 'Dados da demanda', gonogo: 'Matriz Go/No-Go', kit: 'Seleção de kit', hh: 'Cálculo de HH', pronto: 'B.O.M. pronto' } as Record<AbaBom, string>)[aba] },
              { chave: 'historico' as const, rotulo: `Histórico${estadoFluxo ? ` (${estadoFluxo.instancia.historico.length})` : ''}` }
            ]).map(item => {
              const ativa = vistaBom === item.chave;
              return (
                <button
                  key={item.chave}
                  type="button"
                  role="tab"
                  aria-selected={ativa}
                  onClick={() => setVistaBom(item.chave)}
                  style={{
                    padding: '9px 16px', border: 0, background: 'transparent', cursor: 'pointer', fontFamily: FONTE,
                    fontSize: '13.5px', fontWeight: 700, color: ativa ? COR.azul : COR.texto2,
                    borderBottom: ativa ? '3px solid #0F6CBD' : '3px solid transparent', marginBottom: '-1px'
                  }}
                >
                  {item.rotulo}
                </button>
              );
            })}
          </div>
        )}

        {
          !fluxoCarregando && vistaBom === 'etapa' && aba === 'demanda' && (
            <DadosDemandaEtapa
              demanda={demanda}
              usuarios={usuarios}
              membrosArea={membrosArea}
              canalTravado={analises.length > 0}
              salvando={salvando}
              somenteLeitura={comFluxo && !editavel('demanda')}
              avisoSomenteLeitura={avisoEdicao('demanda')}
              rotuloConcluir={comFluxo ? 'Concluir e ir para o Go/No-Go →' : undefined}
              encaixeCampos={comFluxo ? setEncaixeDemanda : undefined}
              onSalvar={async (dados, responsaveis, principal, concluir) => {
                if (comFluxo) {
                  if (!editavel('demanda')) {
                    setErro(avisoEdicao('demanda'));
                    return;
                  }
                  if (!concluir) {
                    await executar(() => servico.salvarDemanda(dados, responsaveis, principal), 'Rascunho salvo.');
                    return;
                  }
                  const nomeDe = (id: string): string => {
                    const achado = usuarios.find(item => item.id === guid(id));
                    return achado ? achado.nome : '';
                  };
                  const demandaNova: IDemandaBom = {
                    ...dados,
                    responsaveis: responsaveis.map(id => ({ usuarioId: guid(id), nome: nomeDe(id), principal: guid(id) === guid(principal), ativo: true }))
                  };
                  const entrada = entradaValores();
                  await acaoFluxo({
                    papelEsperado: 'demanda',
                    valores: () => (entrada ? valoresDoBom({ ...entrada, demanda: demandaNova }) : {}),
                    preparar: () => servico.salvarDemanda(dados, responsaveis, principal),
                    sucesso: 'Dados da demanda concluídos.'
                  });
                  return;
                }
                await executar(async () => {
                  await servico.salvarDemanda(dados, responsaveis, principal);
                  const novaEtapa = etapaCalculada(dados, ultima, bom.etapa);
                  if (novaEtapa !== bom.etapa) {
                    await servico.atualizarEtapa(bom.id, novaEtapa);
                  }
                }, concluir ? 'Dados da demanda concluídos.' : 'Rascunho salvo.');
                if (concluir) {
                  setAba('gonogo');
                  window.scrollTo(0, 0);
                }
              }}
            />
          )
        }

        {
          !fluxoCarregando && vistaBom === 'etapa' && aba === 'gonogo' && (
            !demanda.cadastroCompleto
              ? (
                <div style={{ ...cartao, textAlign: 'center' }}>
                  <h3 style={{ margin: '0 0 6px', color: COR.azul }}>🔒 Conclua os dados da demanda</h3>
                  <p style={{ fontSize: '13px', color: COR.texto2 }}>A Matriz Go/No-Go é liberada depois que os campos obrigatórios da demanda forem preenchidos.</p>
                </div>
              )
              : (
                <>
                  <MatrizGoNoGoEtapa
                    criterios={criterios}
                    analises={analises}
                    salvando={salvando}
                    bomCriadoEm={bom.criadoEm}
                    bomResponsavel={bom.responsavelNome}
                    numeroBom={bom.numero}
                    spHttpClient={spHttpClient}
                    siteUrl={siteUrl}
                    somenteLeitura={comFluxo && !editavel('goNoGo')}
                    avisoSomenteLeitura={avisoEdicao('goNoGo')}
                    onRegistrar={async (notas, justificativas, parecer) => {
                      if (!contexto || !contexto.usuarioId) {
                        setErro('Não foi possível identificar o seu usuário para registrar a análise.');
                        return;
                      }
                      if (comFluxo) {
                        if (!editavel('goNoGo')) {
                          setErro(avisoEdicao('goNoGo'));
                          return;
                        }
                        // A análise é registrada (histórico do módulo) e o
                        // resultado já calculado — GO, GO com restrição ou
                        // NO-GO — decide o caminho do fluxo.
                        let nova: IAnaliseGoNoGo | undefined;
                        await acaoFluxo({
                          papelEsperado: 'goNoGo',
                          valoresDependemDoPreparo: true,
                          preparar: async () => {
                            nova = await servico.registrarAnalise({
                              demandaId: demanda.id,
                              bomId: bom.id,
                              avaliadorId: contexto.usuarioId as string,
                              criterios,
                              notas,
                              justificativas,
                              parecer
                            });
                            setAnalises(await servico.carregarAnalises(demanda.id));
                          },
                          valores: () => {
                            const entrada = entradaValores();
                            return entrada ? valoresDoBom({ ...entrada, analise: nova || entrada.analise }) : {};
                          },
                          sucesso: 'Análise Go/No-Go registrada.'
                        });
                        return;
                      }
                      await executar(async () => {
                        await servico.registrarAnalise({
                          demandaId: demanda.id,
                          bomId: bom.id,
                          avaliadorId: contexto.usuarioId as string,
                          criterios,
                          notas,
                          justificativas,
                          parecer
                        });
                        setAnalises(await servico.carregarAnalises(demanda.id));
                      }, 'Análise Go/No-Go registrada.');
                    }}
                  />
                  {
                    (comFluxo ? ETAPAS[etapa].passo >= 3 && etapa !== 'Encerrado (NO-GO)' : ultima && ultima.liberaKit) && (
                      <div style={{ ...cartao, background: '#E8F2FF', borderColor: '#0F6CBD', fontSize: '13px', color: COR.azul }}>
                        <strong>Seleção de kit liberada.</strong> Monte os pontos e as soluções do projeto na etapa 3 (barra de etapas acima).
                      </div>
                    )
                  }
                </>
              )
          )
        }

        {
          !fluxoCarregando && vistaBom === 'etapa' && aba === 'kit' && (
            kitCarregado !== bom.id
              ? <div style={{ ...cartao, color: COR.texto2 }}>Carregando a seleção de kit...</div>
              : (
                <>
                {/* Etapa Suprimentos (e aprovação das alterações): duas abas —
                    a negociação e o kit por tipo de projeto, só em "Ver detalhes". */}
                {(papelFluxo === 'suprimentos' || papelFluxo === 'aprovacaoSuprimentos') && (
                  <div role="tablist" aria-label="Etapa Suprimentos" style={{ display: 'flex', gap: '4px', borderBottom: `2px solid ${COR.borda}`, marginBottom: '14px' }}>
                    {([['negociacao', 'Negociação de valores'], ['detalhes', variosTipos(tiposBom) ? `Ver detalhes · ${tiposBom.join(', ')}` : 'Ver detalhes do kit']] as Array<['negociacao' | 'detalhes', string]>).map(([chave, rotulo]) => (
                      <button
                        key={chave}
                        type="button"
                        role="tab"
                        aria-selected={vistaSuprimentos === chave}
                        onClick={() => setVistaSuprimentos(chave)}
                        style={{
                          padding: '9px 16px', border: 0, marginBottom: '-2px', background: 'transparent', cursor: 'pointer', fontFamily: FONTE,
                          fontSize: '13px', fontWeight: 700, color: vistaSuprimentos === chave ? COR.azul : COR.texto2,
                          borderBottom: `3px solid ${vistaSuprimentos === chave ? '#0874CE' : 'transparent'}`
                        }}
                      >
                        {rotulo}
                        {chave === 'detalhes' && tiposComRascunho.length > 0 && <span style={{ marginLeft: '6px', color: '#B45309' }} title="Trocas não salvas">●</span>}
                      </button>
                    ))}
                  </div>
                )}
                {!((papelFluxo === 'suprimentos' || papelFluxo === 'aprovacaoSuprimentos') && vistaSuprimentos === 'detalhes') && (() => {
                  // Negociação com Suprimentos: na etapa do Suprimentos, na
                  // aprovação da Arquitetura e, depois, para consulta.
                  const modo: ModoSuprimentos | undefined =
                    papelFluxo === 'suprimentos' ? (editavel('suprimentos') ? 'negociar' : 'consulta')
                      : papelFluxo === 'aprovacaoSuprimentos' ? 'aprovar'
                        : temNegociacao(selecaoKit) ? 'consulta' : undefined;
                  if (!modo) {
                    return undefined;
                  }
                  const nome = contexto && contexto.nome ? contexto.nome : '';
                  return (
                    <EtapaSuprimentos
                      selecao={selecaoKit}
                      tipos={tiposBom}
                      precos={precos}
                      modo={modo}
                      salvando={salvando}
                      trocasNaoSalvas={tiposComRascunho.length > 0}
                      usuarioNome={nome}
                      avisoSomenteLeitura={papelFluxo === 'suprimentos' && modo === 'consulta'
                        ? 'Somente os responsáveis pela etapa Suprimentos podem negociar e trocar itens. Administrador do Sistema: use o menu ⋮ → "Editar como administrador".'
                        : undefined}
                      onAlterarValor={async (codigo, valor) => {
                        if (!selecaoKit) {
                          return;
                        }
                        const atuais: Record<string, number | undefined> = {};
                        const gravados = selecaoKit.negociacao ? selecaoKit.negociacao.precos : {};
                        Object.keys(gravados).forEach(chave => { atuais[chave] = gravados[chave].valor; });
                        atuais[codigo] = valor;
                        const nova = gravarPrecosNegociados(comReferenciaSuprimentos(selecaoKit, nome), atuais, nome);
                        await executar(async () => {
                          await servico.salvarSelecaoKit(bom.id, nova, nome);
                          setSelecaoKit(nova);
                        }, valor === undefined ? 'Preço negociado retirado: vale o preço do CIGAM.' : 'Preço negociado gravado.');
                      }}
                      onAlterarItem={async (item, dados) => {
                        if (!selecaoKit) {
                          return;
                        }
                        if (dados.acao === 'remover') {
                          setErro('Na etapa Suprimentos o item não pode ser cancelado: troque-o por outro ou altere o valor.');
                          return;
                        }
                        if (tiposComRascunho.length > 0) {
                          setErro('Há trocas não salvas na aba "Ver detalhes": salve-as antes de trocar itens pela Negociação de valores.');
                          window.scrollTo(0, 0);
                          return;
                        }
                        const { selecao: trocada, pontos } = alterarItemEmTodosOsPontos(
                          comReferenciaSuprimentos(selecaoKit, nome),
                          tiposBom,
                          {
                            acao: dados.acao,
                            removido: { codigo: item.codigo, descricao: item.descricao, categoria: item.categoria },
                            adicionado: dados.adicionado,
                            quantidadePorPonto: dados.quantidadePorPonto,
                            motivo: dados.motivo
                          },
                          nome,
                          contexto && contexto.usuarioId ? contexto.usuarioId : undefined
                        );
                        let nova = trocada;
                        // Preço negociado do item que entrou (opcional).
                        if (dados.adicionado && dados.adicionado.codigo && dados.valorNegociado !== undefined) {
                          const atuais: Record<string, number | undefined> = {};
                          const gravados = nova.negociacao ? nova.negociacao.precos : {};
                          Object.keys(gravados).forEach(chave => { atuais[chave] = gravados[chave].valor; });
                          atuais[dados.adicionado.codigo] = dados.valorNegociado;
                          nova = gravarPrecosNegociados(nova, atuais, nome);
                        }
                        await executar(async () => {
                          await servico.salvarSelecaoKit(bom.id, nova, nome);
                          setSelecaoKit(nova);
                        }, `${dados.acao === 'remover' ? 'Item cancelado' : 'Item substituído'} em ${pontos} ponto(s). Fica no histórico de cada ponto (aba Ver detalhes).`);
                      }}
                      onSalvar={async valoresPrecos => {
                        if (!selecaoKit) {
                          return;
                        }
                        const nova = gravarPrecosNegociados(comReferenciaSuprimentos(selecaoKit, nome), valoresPrecos, nome);
                        await executar(async () => {
                          await servico.salvarSelecaoKit(bom.id, nova, nome);
                          setSelecaoKit(nova);
                        }, 'Preços negociados salvos.');
                      }}
                      onConcluir={async valoresPrecos => {
                        if (!selecaoKit) {
                          return;
                        }
                        const nova = gravarPrecosNegociados(comReferenciaSuprimentos(selecaoKit, nome), valoresPrecos, nome);
                        const alterou = diferencasSuprimentos(nova, tiposBom).alterou;
                        const entrada = entradaValores();
                        await acaoFluxo({
                          papelEsperado: 'suprimentos',
                          valores: () => (entrada ? valoresDoBom({ ...entrada, selecao: nova }) : {}),
                          preparar: async () => {
                            await servico.salvarSelecaoKit(bom.id, nova, nome);
                            setSelecaoKit(nova);
                          },
                          sucesso: alterou
                            ? 'Negociação concluída: as alterações foram para a Arquitetura aprovar.'
                            : 'Negociação concluída sem alterações.'
                        });
                      }}
                    />
                  );
                })()}
                {!((papelFluxo === 'suprimentos' || papelFluxo === 'aprovacaoSuprimentos') && vistaSuprimentos === 'negociacao') && (<>
                {abasTipos(
                  Array.from(new Set([...tiposSemKit(selecaoComRascunhos(selecaoKit), tiposBom), ...tiposComRascunho])),
                  tiposComRascunho.length > 0
                    ? `Cada tipo de projeto tem a sua seleção de kit, montada do zero. Alterações ainda não salvas em: ${tiposComRascunho.join(', ')} — Salvar ou Concluir grava todos os tipos.`
                    : 'Cada tipo de projeto tem a sua seleção de kit, montada do zero. Troque de aba à vontade: Salvar ou Concluir grava todos os tipos de uma vez; para concluir, todos precisam de pontos.'
                )}
                <SelecaoKitEtapa
                  key={`kit-${tipoAberto}`}
                  selecaoInicial={inicialKitAba}
                  onAlterar={variosTipos(tiposBom) || papelFluxo === 'suprimentos'
                    ? (alterada => setRascunhosKit(atual => ({ ...atual, [tipoAberto]: alterada })))
                    : undefined}
                  semConcluir={papelFluxo === 'suprimentos'}
                  rotuloSalvar={papelFluxo === 'suprimentos' ? 'Salvar trocas de produto' : undefined}
                  negociacao={papelFluxo === 'suprimentos' && editavel('suprimentos') && selecaoKit ? {
                    cigamDe: codigo => valorDoItem(precos, codigo),
                    negociadoDe: codigo => precoNegociado(selecaoKit, codigo),
                    // "Alterar valor" (ou o valor do item que entrou na troca):
                    // grava o preço negociado na hora; as trocas seguem no
                    // rascunho até "Salvar trocas de produto".
                    onAlterarValor: (codigo, valor) => {
                      const nome = contexto && contexto.nome ? contexto.nome : '';
                      const atuais: Record<string, number | undefined> = {};
                      const precosAtuais = selecaoKit.negociacao ? selecaoKit.negociacao.precos : {};
                      Object.keys(precosAtuais).forEach(chave => { atuais[chave] = precosAtuais[chave].valor; });
                      atuais[codigo] = valor;
                      const nova = gravarPrecosNegociados(comReferenciaSuprimentos(selecaoKit, nome), atuais, nome);
                      executar(async () => {
                        await servico.salvarSelecaoKit(bom.id, nova, nome);
                        setSelecaoKit(nova);
                      }, valor === undefined ? 'Preço negociado retirado: vale o preço do CIGAM.' : 'Preço negociado gravado.').catch(() => undefined);
                    }
                  } : undefined}
                  semColuna={kitSemColuna}
                  canal={demanda.canal}
                  salvando={salvando}
                  somenteLeitura={envioFechado(etapa) || (comFluxo && !editavel('kit') && !editavel('suprimentos'))}
                  usuarioNome={contexto && contexto.nome ? contexto.nome : ''}
                  usuarioId={contexto && contexto.usuarioId ? contexto.usuarioId : undefined}
                  precos={precos}
                  onSalvar={async (selecaoTela, concluir) => {
                    // A seleção da aba e os rascunhos das outras abas entram
                    // cada um na parte do seu tipo; o resto fica.
                    const selecao = gravarSelecaoDoTipo(selecaoComRascunhos(selecaoKit), tipoAberto, tiposBom, selecaoTela);
                    const faltando = concluir ? tiposSemKit(selecao, tiposBom) : [];
                    if (faltando.length > 0) {
                      await executar(async () => {
                        await servico.salvarSelecaoKit(bom.id, selecao, contexto && contexto.nome ? contexto.nome : '');
                        setSelecaoKit(selecao);
                      }, 'Seleção de kit salva.');
                      setTipoAtivo(faltando[0]);
                      setErro(`Monte também a seleção de kit de: ${faltando.join(', ')}.`);
                      window.scrollTo(0, 0);
                      return;
                    }
                    if (comFluxo) {
                      const nome = contexto && contexto.nome ? contexto.nome : '';
                      // Suprimentos: troca produtos por ponto e só salva
                      // (a negociação é concluída no quadro acima).
                      if (!editavel('kit') && editavel('suprimentos')) {
                        // Os preços negociados ficam como estão gravados (a
                        // tela do kit só troca produtos).
                        const comRef = comReferenciaSuprimentos({ ...selecao, negociacao: selecaoKit ? selecaoKit.negociacao : selecao.negociacao }, nome);
                        await executar(async () => {
                          await servico.salvarSelecaoKit(bom.id, comRef, nome);
                          setSelecaoKit(comRef);
                        }, 'Trocas de produto salvas.');
                        return;
                      }
                      if (!editavel('kit')) {
                        setErro(avisoEdicao('kit'));
                        return;
                      }
                      if (!concluir) {
                        await executar(async () => {
                          await servico.salvarSelecaoKit(bom.id, selecao, nome);
                          setSelecaoKit(selecao);
                        }, 'Seleção de kit salva.');
                        return;
                      }
                      const entrada = entradaValores();
                      // O kit concluído é a referência da negociação do Suprimentos.
                      const comRef = marcarReferenciaSuprimentos(selecao, tiposBom, nome);
                      await acaoFluxo({
                        papelEsperado: 'kit',
                        valores: () => (entrada ? valoresDoBom({ ...entrada, selecao: comRef }) : {}),
                        preparar: async () => {
                          await servico.salvarSelecaoKit(bom.id, comRef, nome);
                          setSelecaoKit(comRef);
                        },
                        sucesso: 'Seleção de kit concluída.'
                      });
                      return;
                    }
                    await executar(async () => {
                      await servico.salvarSelecaoKit(bom.id, selecao, contexto && contexto.nome ? contexto.nome : '');
                      setSelecaoKit(selecao);
                      if (concluir && ETAPAS[etapa].passo <= 3) {
                        await servico.atualizarEtapa(bom.id, 'Cálculo de HH');
                      }
                    }, concluir ? 'Seleção de kit concluída.' : 'Seleção de kit salva.');
                    if (concluir) {
                      setAba('hh');
                      window.scrollTo(0, 0);
                    }
                  }}
                />
                </>)}
                </>
              )
          )
        }

        {
          !fluxoCarregando && vistaBom === 'etapa' && aba === 'hh' && (
            <>
              {abasTipos(
                (() => {
                  const comRespostas = selecaoComRespostas('');
                  return tiposBom.filter(tipo => {
                    const doTipo = selecaoDoTipo(comRespostas, tipo, tiposBom);
                    return !doTipo || doTipo.pontos.length === 0 || pendenciasComplementos(doTipo.complementosHH).length > 0;
                  });
                })(),
                'Cada tipo de projeto tem o seu Cálculo de HH (integração e manutenção sobre os itens do próprio tipo). O total do projeto é a soma, no B.O.M. pronto.'
              )}
              {(() => {
                // Valor dos itens da Seleção de kit (preços do CIGAM): base
                // da alocação de horas e dos % fixos de Implantação/Supply.
                const resultadoKit = selecaoDoTipoAberto ? montarBom(selecaoDoTipoAberto) : undefined;
                const valores = resultadoKit ? totalizarItens(resultadoKit.itens, precos) : undefined;
                return (
              <EtapaHHBom
                dataverseService={dataverseService}
                resumoKit={resultadoKit}
                custoInicial={valores ? valores.total : 0}
                custoFixo={!!valores}
                notaCusto="total dos itens da Seleção de kit, valores do CIGAM"
                itensSemPreco={valores ? valores.semValor + valores.semCodigo : 0}
                key={`hh-${tipoAberto}`}
                complementos={tipoAberto in complementosEditados
                  ? complementosEditados[tipoAberto]
                  : selecaoDoTipoAberto ? selecaoDoTipoAberto.complementosHH : undefined}
                somenteLeitura={envioFechado(etapa) || !selecaoDoTipoAberto || ETAPAS[etapa].passo < 4 || (comFluxo && !editavel('hh'))}
                onAlterarComplementos={c => setComplementosEditados(atual => ({ ...atual, [tipoAberto]: c }))}
              />
                );
              })()}
              {
                selecaoKit && tiposSemKit(selecaoKit, tiposBom).length < tiposBom.length && ETAPAS[etapa].passo >= 4 && (() => {
                  const enviado = envioFechado(etapa) || (comFluxo && !editavel('hh'));
                  // Todos os tipos: kit montado e perguntas respondidas.
                  const semKit = variosTipos(tiposBom) ? tiposSemKit(selecaoKit, tiposBom) : [];
                  const pendencias = [
                    ...semKit.map(tipo => `${tipo}: monte a Seleção de kit.`),
                    ...pendenciasHHPorTipo(selecaoComRespostas(''), tiposBom)
                  ];
                  const avancarNoFluxo = comFluxo && editavel('hh');
                  // Grava as respostas na seleção de kit (mesmo JSON do B.O.M.).
                  const salvarComplementos = async (): Promise<void> => {
                    if (!complementosAlterados || enviado) {
                      return;
                    }
                    const nome = contexto && contexto.nome ? contexto.nome : '';
                    const selecao = selecaoComRespostas(nome);
                    if (!selecao) {
                      return;
                    }
                    await servico.salvarSelecaoKit(bom.id, selecao, nome);
                    setSelecaoKit(selecao);
                  };
                  return (
                    <RodapeAcoes>
                      {!enviado && pendencias.length > 0 && (
                        <span style={{ fontSize: '12.5px', color: '#B45309', marginRight: 'auto' }}>{pendencias.join(' ')}</span>
                      )}
                      {!enviado && complementosAlterados && (
                        <span style={{ fontSize: '12.5px', color: '#B45309', fontWeight: 700 }}>Alterações não salvas</span>
                      )}
                      {!enviado && (
                        <button
                          type="button"
                          style={botao('secundario', salvando || !complementosAlterados)}
                          disabled={salvando || !complementosAlterados}
                          onClick={() => {
                            executar(salvarComplementos, 'Respostas de integração e manutenção salvas.')
                              .then(() => setAba('hh'))
                              .catch(() => undefined);
                          }}
                        >
                          Salvar respostas
                        </button>
                      )}
                      {(!comFluxo || avancarNoFluxo) && (
                      <button
                        type="button"
                        style={botao('principal', salvando || (!enviado && pendencias.length > 0))}
                        disabled={salvando || (!enviado && pendencias.length > 0)}
                        title={!enviado && pendencias.length > 0 ? 'Responda as perguntas de integração e manutenção' : undefined}
                        onClick={() => {
                          (async () => {
                            if (comFluxo) {
                              if (!avancarNoFluxo) {
                                setAba('pronto');
                                window.scrollTo(0, 0);
                                return;
                              }
                              const nome = contexto && contexto.nome ? contexto.nome : '';
                              const selecaoNova: ISelecaoKit = (complementosAlterados ? selecaoComRespostas(nome) : selecaoKit) || selecaoKit;
                              const entrada = entradaValores();
                              // Total do projeto no histórico (vale também para fluxos
                              // publicados antes do campo "Total do projeto").
                              // Vários tipos: soma do total de cada tipo.
                              const somaTipos = variosTipos(tiposBom)
                                ? somarResumos(valoresPorTipo(resultadoConsolidado(selecaoNova, tiposBom), precos).map(parte => parte.resumoValores))
                                : undefined;
                              const totalHH = somaTipos
                                ? somaTipos.total
                                : entrada && entrada.custoProjeto !== undefined
                                  ? resumoValoresBom(entrada.custoProjeto, selecaoNova.complementosHH).total
                                  : undefined;
                              await acaoFluxo({
                                papelEsperado: 'hh',
                                comentario: totalHH !== undefined
                                  ? `Total do projeto: ${formatarMoeda(totalHH)} (itens + Implantação + Supply + integração + manutenção)`
                                  : undefined,
                                valores: () => (entrada ? valoresDoBom({ ...entrada, selecao: selecaoNova }) : {}),
                                preparar: async () => {
                                  if (complementosAlterados) {
                                    await servico.salvarSelecaoKit(bom.id, selecaoNova, nome);
                                    setSelecaoKit(selecaoNova);
                                  }
                                },
                                sucesso: 'B.O.M. pronto para revisão e envio.'
                              });
                              return;
                            }
                            if (complementosAlterados || ETAPAS[etapa].passo === 4) {
                              await executar(async () => {
                                await salvarComplementos();
                                if (ETAPAS[etapa].passo === 4) {
                                  await servico.atualizarEtapa(bom.id, 'B.O.M. pronto');
                                }
                              }, ETAPAS[etapa].passo === 4 ? 'B.O.M. pronto para revisão e envio.' : 'Respostas de integração e manutenção salvas.');
                            }
                            setAba('pronto');
                            window.scrollTo(0, 0);
                          })().catch(() => undefined);
                        }}
                      >
                        Avançar para B.O.M. pronto →
                      </button>
                      )}
                    </RodapeAcoes>
                  );
                })()
              }
            </>
          )
        }

        {
          !fluxoCarregando && vistaBom === 'etapa' && aba === 'pronto' && (
            kitCarregado !== bom.id
              ? <div style={{ ...cartao, color: COR.texto2 }}>Carregando o B.O.M....</div>
              : (
                <EtapaBomPronto
                  bom={{ ...bom, etapa }}
                  demanda={demanda}
                  analise={
                    // Parecer dado na etapa "Parecer da restrição" do fluxo.
                    ultima && !ultima.parecer && estadoFluxo && estadoFluxo.instancia.valores.parecer
                      ? { ...ultima, parecer: estadoFluxo.instancia.valores.parecer }
                      : ultima
                  }
                  selecao={selecaoConsolidadaParaTela(selecaoKit, tiposBom)}
                  resultado={(() => {
                    // Compilado de todos os tipos de projeto; tipo sem kit bloqueia o envio.
                    const consolidado = selecaoKit && !selecaoKit.bomEnviado ? resultadoConsolidado(selecaoKit, tiposBom) : undefined;
                    if (!consolidado || !variosTipos(tiposBom)) {
                      return consolidado;
                    }
                    const faltando = tiposSemKit(selecaoKit, tiposBom);
                    return {
                      ...consolidado,
                      alertas: [
                        ...faltando.map(tipo => ({ nivel: 'erro' as const, origem: tipo, mensagem: 'tipo de projeto sem Seleção de kit' })),
                        ...consolidado.alertas
                      ]
                    };
                  })()}
                  partesTipo={variosTipos(tiposBom) && selecaoKit && !selecaoKit.bomEnviado
                    ? valoresPorTipo(resultadoConsolidado(selecaoKit, tiposBom), precos)
                    : undefined}
                  precos={precos}
                  dataverseService={dataverseService}
                  dataEnvio={dataEnvio}
                  salvando={salvando}
                  podeEnviar={!comFluxo || editavel('bomPronto')}
                  /* Com fluxo, o CIGAM é lançado pela tarefa "Lançar no CIGAM" depois da aprovação: o botão manual vira só consulta. */
                  lancamentoPeloFluxo={comFluxo}
                  tituloSituacao={
                    etapa === 'Aprovado'
                      ? `✓ BOM ${bom.numero.replace(/^BOM\s*/i, '')} ${bom.revisao} aprovado`
                      : etapa === 'Enviado para aprovação' && comFluxo
                        ? `BOM ${bom.numero.replace(/^BOM\s*/i, '')} ${bom.revisao} aguardando aprovação`
                        : undefined
                  }
                  textoSituacao={
                    comFluxo && estadoFluxo && estadoFluxo.instancia.status === 'concluido' && estadoFluxo.instancia.concluidoEm
                      ? `Aprovado em ${formatarData(estadoFluxo.instancia.concluidoEm.substring(0, 10))}.`
                      : undefined
                  }
                  onEnviar={async (congelado: IBomEnviado) => {
                    if (!selecaoKit) {
                      return;
                    }
                    const nome = contexto && contexto.nome ? contexto.nome : '';
                    const selecao: ISelecaoKit = { ...selecaoKit, bomEnviado: { ...congelado, por: nome, revisao: bom.revisao } };
                    if (comFluxo) {
                      if (!editavel('bomPronto')) {
                        setErro(avisoEdicao('bomPronto'));
                        return;
                      }
                      const anterior = selecaoKit;
                      const entrada = entradaValores();
                      await acaoFluxo({
                        papelEsperado: 'bomPronto',
                        valores: () => (entrada ? valoresDoBom({ ...entrada, selecao, itensConferidos: true }) : {}),
                        // Congela a lista; se o fluxo recusar, volta como estava.
                        preparar: async () => {
                          await servico.enviarParaAprovacao(bom.id, selecao, nome);
                          setSelecaoKit(selecao);
                          setDataEnvio(await servico.lerDataEnvio(bom.id));
                        },
                        desfazer: async () => {
                          await servico.salvarSelecaoKit(bom.id, anterior, nome);
                          await servico.atualizarEtapa(bom.id, 'B.O.M. pronto');
                          setSelecaoKit(anterior);
                        },
                        sucesso: `BOM ${bom.numero.replace(/^BOM\s*/i, '')} enviado para aprovação.`
                      });
                      return;
                    }
                    await executar(async () => {
                      await servico.enviarParaAprovacao(bom.id, selecao, nome);
                      setSelecaoKit(selecao);
                      setDataEnvio(await servico.lerDataEnvio(bom.id));
                    }, `BOM ${bom.numero.replace(/^BOM\s*/i, '')} enviado para aprovação.`);
                    window.scrollTo(0, 0);
                  }}
                />
              )
          )
        }

        {
          !fluxoCarregando && vistaBom === 'historico' && estadoFluxo && (
            <HistoricoFluxoBom instancia={estadoFluxo.instancia} />
          )
        }

        {/* Rodapé de ações: comentário (quando aberto) e botões do fluxo e da etapa */}
        <div
          style={{
            position: 'sticky', bottom: 0, zIndex: 10, marginTop: '16px',
            display: vistaBom === 'historico' ? 'none' : 'block',
            background: '#FFFFFF', border: `1px solid ${COR.borda}`, borderRadius: '14px',
            padding: '10px 14px', boxShadow: '0 -6px 20px rgba(32,42,68,.08)'
          }}
        >
          <div ref={setEncaixeComentario} />
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
            <div ref={setEncaixeFluxo} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginRight: 'auto' }} />
            <div ref={setEncaixeEtapa} style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }} />
          </div>
        </div>
        </div>
      </section>
      </EncaixesRodapeContext.Provider>
    );
  }

  // ----------------------------------------------------------
  // Visão geral dos B.O.M.
  // ----------------------------------------------------------

  const linhas =
    visao
      ? visao.boms.map(item => ({
        bom: item,
        demanda: visao.demandas.find(d => d.id === item.demandaId),
        etapa: etapaDe(item),
        analise: visao.ultimaAnalise[item.demandaId]
      }))
      : [];

  const meuId = contexto && contexto.usuarioId ? contexto.usuarioId : '';

  const aguardaVoce = (item: IBomRegistro): boolean => {
    const instancia = fluxoAtivo ? estadosFluxo[item.id] : undefined;
    return !!instancia && !!fluxoServico && fluxoServico.aguardaUsuario(instancia, meuId);
  };

  const noFiltro = (f: Filtro, l: { bom: IBomRegistro; etapa: EtapaBom }): boolean => {
    if (f === 'aguardando') {
      return aguardaVoce(l.bom);
    }
    const def = FILTROS.find(item => item.id === f);
    return !def || def.etapas.length === 0 || def.etapas.indexOf(l.etapa) >= 0;
  };

  const contar = (f: Filtro): number =>
    linhas.filter(l => noFiltro(f, l)).length;

  const termo = busca.trim().toLowerCase();
  const filtroAtual = FILTROS.find(item => item.id === filtro) as typeof FILTROS[number];

  const visiveis =
    linhas.filter(l =>
      noFiltro(filtroAtual.id, l) &&
      (!termo || `${l.bom.numero} ${l.demanda ? l.demanda.nome : ''} ${l.demanda ? l.demanda.cliente : ''} ${l.bom.responsavelNome}`.toLowerCase().indexOf(termo) >= 0)
    );

  const demandasLivres =
    visao ? visao.demandas.filter(d => !visao.boms.some(b => b.demandaId === d.id)) : [];

  const meuUsuario = contexto && contexto.usuarioId ? guid(contexto.usuarioId) : '';

  return (
    <section style={{ fontFamily: FONTE }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: '22px', color: COR.azul }}>Visão geral dos B.O.M.</h1>
        <span style={{ fontSize: '12px', color: COR.texto2 }}>{linhas.length} B.O.M.</span>
      </div>
      <p style={{ margin: '4px 0 16px', fontSize: '13px', color: COR.texto2 }}>
        Todos os B.O.M. da Arquitetura de Soluções. Clique em um B.O.M. para abrir a etapa em que ele está.
      </p>

      {mensagem && <div role="status" style={{ ...cartao, background: '#E7F6EC', borderColor: '#107C10', color: '#107C10', fontWeight: 700, padding: '10px 14px' }}>✓ {mensagem}</div>}
      {erro && <div role="alert" style={{ ...cartao, background: '#FDE7E9', borderColor: '#B42318', color: COR.azul, padding: '10px 14px', fontSize: '13px' }}>{erro}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '12px',
          marginBottom: '16px',
          padding: '12px',
          borderRadius: '16px',
          background: '#141A33'
        }}
      >
        {
          FILTROS.map(item => {
            const visual = VISUAL_FILTRO[item.id];
            const ativo = filtro === item.id;

            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => setFiltro(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  minHeight: '92px',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontFamily: FONTE,
                  background: visual.fundo,
                  border: ativo ? '1.5px solid rgba(255,255,255,.85)' : '1.5px solid transparent',
                  boxShadow: ativo ? '0 6px 18px rgba(0,0,0,.28)' : 'none',
                  transition: 'border-color .15s, box-shadow .15s'
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '44px',
                    height: '44px',
                    flexShrink: 0,
                    borderRadius: '10px',
                    background: visual.icone,
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {ICONE_FILTRO[item.id]}
                </span>

                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', fontSize: '26px', lineHeight: 1.1, color: '#FFFFFF' }}>
                    {contar(item.id)}
                  </strong>
                  <span style={{ display: 'block', marginTop: '4px', fontSize: '12px', lineHeight: 1.35, color: '#D7DEEA' }}>
                    {item.rotulo}
                  </span>
                </span>
              </button>
            );
          })
        }
      </div>

      <div style={{ ...cartao, padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', padding: '12px 14px', borderBottom: `1px solid ${COR.borda}`, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '14px', color: COR.azul }}>B.O.M. criados</strong>
          <span style={{ flex: 1 }} />
          <input aria-label="Buscar B.O.M." style={{ ...campo, maxWidth: '280px' }} placeholder="Buscar nº, demanda, cliente ou responsável" value={busca} onChange={e => setBusca(e.target.value)} />
          <button type="button" style={botao('principal', !servico)} disabled={!servico} onClick={() => setNovoAberto(true)}>+ Novo B.O.M.</button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '860px' }}>
            <thead>
              <tr>
                {['B.O.M.', 'Demanda', 'Responsável', 'Etapa atual', 'Prazo da etapa', 'Go/No-Go', 'Atualizado', ''].map(coluna => (
                  <th key={coluna} style={{ textAlign: 'left', padding: '10px 12px', fontSize: '12px', color: COR.texto2, background: '#F8FAFC', borderBottom: `1px solid ${COR.borda}` }}>{coluna}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {carregando && <tr><td colSpan={8} style={{ padding: '18px', fontSize: '13px', color: COR.texto2 }}>Carregando…</td></tr>}
              {
                !carregando && visiveis.map(l => {
                  const est = ETAPAS[l.etapa];
                  return (
                    <tr key={l.bom.id} onClick={() => abrirBom(l.bom)} style={{ cursor: 'pointer' }}>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}` }}>
                        <strong style={{ fontSize: '13px' }}>BOM {l.bom.numero.replace(/^BOM\s*/i, '')}</strong>
                        <div style={{ fontSize: '11.5px', color: COR.texto2 }}>{l.bom.revisao} · criado {formatarData(l.bom.criadoEm)}</div>
                      </td>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}` }}>
                        <strong style={{ fontSize: '13px' }}>{l.demanda ? l.demanda.nome : '—'}</strong>
                        <div style={{ fontSize: '11.5px', color: COR.texto2 }}>
                          {l.demanda && l.demanda.cliente ? `${l.demanda.cliente} · ` : ''}{l.demanda ? (l.demanda.canal || 'Canal a definir') : ''}{l.demanda && l.demanda.modalidade ? ` · ${l.demanda.modalidade}` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}`, fontSize: '13px' }}>{l.bom.responsavelNome}</td>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}` }}>
                        <span style={{ fontSize: '11px', color: COR.texto2, marginRight: '6px' }}>{est.passo}/{PASSOS.length}</span>
                        <Selo texto={est.texto} cor={est.cor} fundo={est.fundo} />
                        {aguardaVoce(l.bom) && <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#B45309', marginTop: '3px' }}>● Aguardando você</div>}
                      </td>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}` }}>
                        {(() => {
                          const instancia = fluxoAtivo ? estadosFluxo[l.bom.id] : undefined;
                          const tarefa = instancia ? tarefaPendenteBom(instancia) : undefined;
                          return tarefa && tarefa.prazo
                            ? <SeloPrazo prazo={tarefa.prazo} situacao={situacaoPrazo(tarefa.prazo, tarefa.criadaEm)} />
                            : <span style={{ fontSize: '12px', color: COR.texto2 }}>—</span>;
                        })()}
                      </td>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}` }}>
                        {l.analise ? <Selo texto={`${DECISAO[l.analise.decisao].texto} · ${formatarNumero(l.analise.pontuacao)}`} cor={DECISAO[l.analise.decisao].cor} fundo={DECISAO[l.analise.decisao].fundo} /> : <span style={{ fontSize: '12px', color: COR.texto2 }}>Sem análise</span>}
                      </td>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}`, fontSize: '12.5px' }}>{formatarData(l.bom.atualizadoEm)}</td>
                      <td style={{ padding: '10px 12px', borderBottom: `1px solid ${COR.borda}`, textAlign: 'right' }}>
                        <button type="button" style={botao(l.etapa === 'Bloqueado no Go/No-Go' ? 'secundario' : 'principal')} onClick={e => { e.stopPropagation(); abrirBom(l.bom); }}>
                          {l.etapa === 'Dados da demanda' ? 'Preencher' : l.etapa === 'Bloqueado no Go/No-Go' ? 'Revisar' : 'Abrir etapa'} →
                        </button>
                      </td>
                    </tr>
                  );
                })
              }
              {!carregando && visiveis.length === 0 && <tr><td colSpan={8} style={{ padding: '22px', textAlign: 'center', fontSize: '13px', color: COR.texto2 }}>Nenhum B.O.M. neste filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <p style={{ fontSize: '12px', color: COR.texto2 }}>
        Etapas: 1 · Dados da demanda · 2 · Matriz Go/No-Go · 3 · Seleção de kit · 4 · Cálculo de HH · 5 · B.O.M. pronto → aprovação.
        {fluxoAtivo && fluxoDisp && fluxoDisp.processo ? ` Responsáveis, prazos e aprovações seguem o fluxo publicado do processo ${fluxoDisp.processo.codigo || fluxoDisp.processo.nome}.` : ''}
      </p>

      {
        fluxoDisp && contexto && (contexto.perfil === 'Administrador' || (contexto.modulosAdministrados || []).indexOf('arquitetura') >= 0) && (
          fluxoDisp.ativo
            ? (
              <div style={{ ...cartao, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '12.5px', padding: '10px 14px' }}>
                <span style={{ color: COR.texto2, flex: 1, minWidth: '240px' }}>
                  Fluxo do B.O.M.: processo <strong style={{ color: COR.azul }}>{fluxoDisp.processo ? `${fluxoDisp.processo.codigo} — ${fluxoDisp.processo.nome}` : ''}</strong>.
                  Para mudar etapas, responsáveis, prazos ou ações: Processos → Fluxos → abra o processo → nova versão → publicar.
                  B.O.M. em andamento continuam na versão em que começaram.
                </span>
                {onAbrirProcessos && <button type="button" style={botao('secundario')} onClick={onAbrirProcessos}>Abrir em Processos →</button>}
                {
                  fluxoDisp.fluxoSemDecisoes && fluxoServico && (
                    <div style={{ flexBasis: '100%', marginTop: '6px', padding: '10px 12px', borderRadius: '8px', background: '#FFF4E5', color: '#7C2D12' }}>
                      <strong>O fluxo publicado (v{fluxoDisp.versaoPublicada}) tem atividades com mais de uma saída sem decisão.</strong>{' '}
                      Atualize para o modelo em que cada atividade tem uma saída e uma decisão distribui os caminhos. É criada uma nova versão;
                      a atual fica no histórico e os B.O.M. em andamento passam para a nova versão na mesma etapa ao serem abertos.
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px' }}>
                        <button
                          type="button"
                          style={botao('principal', criandoFluxo)}
                          disabled={criandoFluxo}
                          onClick={() => {
                            if (!window.confirm('Criar uma nova versão do fluxo ARQ-SOL com o modelo padrão (com decisões)? Alterações feitas à mão na versão atual não são levadas; um rascunho existente é substituído. As versões publicadas ficam no histórico.')) {
                              return;
                            }
                            setCriandoFluxo(true);
                            setPassosCriacao([]);
                            fluxoServico.criarFluxoEmProcessos(publicarAgora, true)
                              .then(resultado => {
                                setPassosCriacao(resultado.passos);
                                return carregar();
                              })
                              .catch(error => setPassosCriacao([{ ok: false, texto: (error as Error).message }]))
                              .then(() => setCriandoFluxo(false))
                              .catch(() => undefined);
                          }}
                        >
                          {criandoFluxo ? 'Atualizando…' : 'Atualizar o fluxo em Processos'}
                        </button>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                          <input type="checkbox" checked={publicarAgora} disabled={criandoFluxo} onChange={e => setPublicarAgora(e.target.checked)} />
                          Publicar agora (sem marcar, fica como rascunho para revisar no editor)
                        </label>
                      </div>
                    </div>
                  )
                }
                {
                  passosCriacao.length > 0 && (
                    <ul style={{ flexBasis: '100%', margin: '6px 0 0', paddingLeft: '18px' }}>
                      {passosCriacao.map((passo, indice) => (
                        <li key={indice} style={{ color: passo.ok ? '#107C10' : '#B42318' }}>{passo.ok ? '✓' : '✕'} {passo.texto}</li>
                      ))}
                    </ul>
                  )
                }
              </div>
            )
            : (
              <div role="status" style={{ ...cartao, background: '#FFF4E5', borderColor: '#B45309', color: '#7C2D12', fontSize: '12.5px', padding: '12px 14px' }}>
                <strong style={{ display: 'block', fontSize: '13.5px', marginBottom: '6px' }}>Fluxo de aprovação do B.O.M. inativo</strong>
                <div style={{ display: 'grid', gap: '3px', marginBottom: '8px' }}>
                  <span>{fluxoDisp.processoEncontrado ? '✓' : '✕'} Processo {fluxoDisp.processo ? `${fluxoDisp.processo.codigo} — ${fluxoDisp.processo.nome}` : 'ARQ-SOL'} em Processos</span>
                  <span>{fluxoDisp.fluxoPublicado ? '✓' : '✕'} Fluxo publicado{fluxoDisp.temRascunho && !fluxoDisp.fluxoPublicado ? ' (há um rascunho: abra em Processos e publique)' : ''}</span>
                  <span>{fluxoDisp.colunaCriada ? '✓' : '✕'} Coluna do estado do fluxo no B.O.M. (scripts/dataverse/criar-fluxo-bom.ps1)</span>
                </div>
                <div style={{ marginBottom: '8px' }}>{fluxoDisp.motivo}</div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {
                    !fluxoDisp.fluxoPublicado && !fluxoDisp.temRascunho && fluxoServico && (
                      <>
                        <button
                          type="button"
                          style={botao('principal', criandoFluxo)}
                          disabled={criandoFluxo}
                          onClick={() => {
                            const texto = fluxoDisp.processoEncontrado
                              ? 'Criar o fluxo padrão do B.O.M. no processo existente? Os campos do processo são mantidos; nada é apagado.'
                              : 'Criar o processo ARQ-SOL com os campos e o fluxo padrão do B.O.M. em Processos? Nenhum ambiente é criado.';
                            if (!window.confirm(texto)) {
                              return;
                            }
                            setCriandoFluxo(true);
                            setPassosCriacao([]);
                            fluxoServico.criarFluxoEmProcessos(publicarAgora)
                              .then(resultado => {
                                setPassosCriacao(resultado.passos);
                                return carregar();
                              })
                              .catch(error => setPassosCriacao([{ ok: false, texto: (error as Error).message }]))
                              .then(() => setCriandoFluxo(false))
                              .catch(() => undefined);
                          }}
                        >
                          {criandoFluxo ? 'Criando…' : 'Criar o fluxo em Processos'}
                        </button>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                          <input type="checkbox" checked={publicarAgora} disabled={criandoFluxo} onChange={e => setPublicarAgora(e.target.checked)} />
                          Publicar agora (sem marcar, fica como rascunho para revisar no editor)
                        </label>
                      </>
                    )
                  }
                  {onAbrirProcessos && (fluxoDisp.processoEncontrado || passosCriacao.length > 0) && (
                    <button type="button" style={botao('secundario')} onClick={onAbrirProcessos}>Abrir em Processos →</button>
                  )}
                </div>
                {
                  passosCriacao.length > 0 && (
                    <ul style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
                      {passosCriacao.map((passo, indice) => (
                        <li key={indice} style={{ color: passo.ok ? '#107C10' : '#B42318' }}>{passo.ok ? '✓' : '✕'} {passo.texto}</li>
                      ))}
                    </ul>
                  )
                }
              </div>
            )
        )
      }

      {
        novoAberto && servico && (
          <NovoBomModal
            demandasLivres={demandasLivres}
            usuarios={usuarios.filter(u => membrosArea.length === 0 || membrosArea.indexOf(u.id) >= 0 || u.id === meuUsuario)}
            responsavelPadrao={meuUsuario}
            salvando={salvando}
            onFechar={() => setNovoAberto(false)}
            onCriar={(demandaId, responsavelId) => {
              let novoId = '';
              executar(async () => {
                novoId = await servico.criarBom({ demandaId, responsavelId, areaId: areaArqId || undefined });
              }, 'B.O.M. criado.')
                .then(() => {
                  setNovoAberto(false);
                  if (novoId) {
                    setBomId(guid(novoId));
                    setAba('demanda');
                  }
                })
                .catch(() => undefined);
            }}
          />
        )
      }
    </section>
  );
};

export default ArquiteturaPage;
