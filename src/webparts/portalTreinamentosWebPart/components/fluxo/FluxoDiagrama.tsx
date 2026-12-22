import * as React from 'react';

import {
  DESCRICAO_TIPO_EVENTO_REVISAO
} from '../../utils/numeracaoRevisao';

import {
  IFluxoDefinicao,
  IFluxoElemento,
  IFluxoInstancia,
  IFluxoTransicao,
  StatusVisualElemento
} from '../../models/Fluxo';

import {
  statusVisualElemento
} from '../../services/fluxo/FluxoEngine';

import {
  tarefasMultiplasDaEtapa
} from '../../services/fluxo/multiploFluxo';

// ============================================================
// DIAGRAMA DO FLUXO (somente leitura)
//
// Desenha a definição em SVG e pinta cada etapa conforme o
// estado da revisão. Não usa bibliotecas externas: quando o
// fluxo passar a ser importado de um XML BPMN, este componente
// pode ser trocado pelo visualizador do bpmn-js sem afetar o
// restante da tela.
//
// Identidade visual DGT: sem verde/vermelho. A diferença entre
// estados é feita por contorno (cheio, espesso, tracejado) e
// pelo rótulo escrito em cada etapa.
// ============================================================

const COR_AZUL = '#202A44';
const COR_CIANO = '#05C3DD';
const COR_INDIGO = '#485CC7';
const COR_CINZA = '#888B8D';
const COR_CINZA_CLARO = '#D9D9D6';
const COR_FUNDO_CLARO = '#F2F2F2';
const COR_CIANO_CLARO = '#DFF6FA';

export interface IFluxoDiagramaProps {
  definicao: IFluxoDefinicao;

  // Sem instância = apenas visualizar a definição (ex.: no
  // módulo Processos), todas as etapas em estilo neutro.
  instancia?: IFluxoInstancia;

  // Etapa destacada (ex.: a que está sendo editada).
  elementoDestacadoId?: string;

  // Clique em uma etapa, decisão ou evento (ex.: ver a configuração
  // de uma versão publicada). Sem esta função o diagrama não reage.
  onClicarElemento?: (elementoId: string) => void;
}

interface IEstiloNo {
  fundo: string;
  contorno: string;
  espessura: number;
  tracejado?: string;
  texto: string;
  rotulo: string;
}

const estiloTarefa = (
  status: StatusVisualElemento
): IEstiloNo => {

  switch (status) {

    case 'concluido':
      return {
        fundo: COR_CIANO_CLARO,
        contorno: COR_AZUL,
        espessura: 2,
        texto: COR_AZUL,
        rotulo: 'CONCLUÍDA'
      };

    case 'atual':
      return {
        fundo: '#FFFFFF',
        contorno: COR_CIANO,
        espessura: 4,
        texto: COR_AZUL,
        rotulo: 'ETAPA ATUAL'
      };

    case 'naoPercorrido':
      return {
        fundo: COR_FUNDO_CLARO,
        contorno: COR_CINZA_CLARO,
        espessura: 2,
        tracejado: '6 5',
        texto: COR_AZUL,
        rotulo: 'NÃO PERCORRIDA'
      };

    case 'definicao':
      return {
        fundo: '#FFFFFF',
        contorno: COR_AZUL,
        espessura: 2,
        texto: COR_AZUL,
        rotulo: ''
      };

    default:
      return {
        fundo: '#FFFFFF',
        contorno: COR_CINZA,
        espessura: 2,
        tracejado: '6 5',
        texto: COR_AZUL,
        rotulo: ''
      };
  }
};

const estiloGateway = (
  status: StatusVisualElemento
): IEstiloNo => {

  switch (status) {

    case 'concluido':
      return { fundo: COR_AZUL, contorno: COR_AZUL, espessura: 0, texto: '#FFFFFF', rotulo: '' };

    case 'atual':
      return { fundo: COR_CIANO, contorno: COR_CIANO, espessura: 0, texto: COR_AZUL, rotulo: '' };

    case 'naoPercorrido':
      return { fundo: COR_FUNDO_CLARO, contorno: COR_CINZA_CLARO, espessura: 1, texto: COR_AZUL, rotulo: '' };

    case 'definicao':
      return { fundo: COR_AZUL, contorno: COR_AZUL, espessura: 0, texto: '#FFFFFF', rotulo: '' };

    default:
      return { fundo: COR_CINZA_CLARO, contorno: COR_CINZA_CLARO, espessura: 0, texto: COR_AZUL, rotulo: '' };
  }
};

const DESCRICAO_STATUS: Record<StatusVisualElemento, string> = {
  concluido: 'concluída',
  atual: 'etapa atual',
  pendente: 'pendente',
  naoPercorrido: 'não percorrida',
  definicao: 'etapa do fluxo'
};

const caminho = (
  transicao: IFluxoTransicao
): string =>
  transicao.pontos
    .map(
      (ponto, indice) =>
        `${indice === 0 ? 'M' : 'L'} ${ponto.x} ${ponto.y}`
    )
    .join(' ');

const renderizarTransicao = (
  transicao: IFluxoTransicao,
  percorrida: boolean
): React.ReactElement => {

  const cor =
    transicao.excecao
      ? COR_INDIGO
      : percorrida
        ? COR_AZUL
        : COR_CINZA;

  const marcador =
    transicao.excecao
      ? 'dgt-fluxo-seta-excecao'
      : percorrida
        ? 'dgt-fluxo-seta-percorrida'
        : 'dgt-fluxo-seta-pendente';

  return (
    <g key={transicao.id}>
      <path
        d={caminho(transicao)}
        fill="none"
        stroke={cor}
        strokeWidth={percorrida ? 2.5 : 1.5}
        strokeDasharray={transicao.excecao ? '6 6' : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        markerEnd={`url(#${marcador})`}
      />
      {
        transicao.rotulo &&
        transicao.rotuloPosicao && (
          <text
            x={transicao.rotuloPosicao.x}
            y={transicao.rotuloPosicao.y + 12}
            fontSize={13}
            fill={transicao.excecao ? COR_INDIGO : COR_AZUL}
            fontFamily="Barlow, Arial, sans-serif"
          >
            {transicao.rotulo}
          </text>
        )
      }
    </g>
  );
};

// Nome fora do símbolo (eventos e decisões pequenos, como os
// desenhados no editor BPMN).
const rotuloExterno = (
  elemento: IFluxoElemento
): React.ReactElement => {

  const { x, y, largura, altura } =
    elemento.posicao;

  const caixa =
    elemento.rotuloPosicao ||
    {
      x: x + largura / 2 - 60,
      y: y + altura + 4,
      largura: 120,
      altura: 32
    };

  return (
    <foreignObject
      x={caixa.x - 10}
      y={caixa.y}
      width={Math.max(caixa.largura + 20, 60)}
      height={Math.max(caixa.altura + 6, 20)}
    >
      <div
        style={{
          width: '100%',
          textAlign: 'center',
          fontFamily: 'Barlow, Arial, sans-serif',
          fontSize: '12px',
          lineHeight: '14px',
          fontWeight: 600,
          color: COR_AZUL
        }}
      >
        {elemento.nome}
      </div>
    </foreignObject>
  );
};

const renderizarElemento = (
  elemento: IFluxoElemento,
  status: StatusVisualElemento,
  destacado: boolean,
  // Atividade múltipla em andamento: "2 de 3 concluídas".
  progressoMultiplo?: string
): React.ReactElement => {

  const { x, y, largura, altura } =
    elemento.posicao;

  const titulo =
    `${elemento.nome} — ${DESCRICAO_STATUS[status]}`;

  const pequeno =
    largura < 90;

  if (
    elemento.tipo === 'inicio' ||
    elemento.tipo === 'fim'
  ) {

    const preenchido =
      elemento.tipo === 'inicio' ||
      status === 'concluido';

    return (
      <g key={elemento.id}>
        <title>{titulo}</title>
        <circle
          cx={x + largura / 2}
          cy={y + altura / 2}
          r={largura / 2 - (elemento.tipo === 'fim' ? 2 : 0)}
          fill={preenchido ? COR_AZUL : '#FFFFFF'}
          stroke={COR_AZUL}
          strokeWidth={elemento.tipo === 'fim' ? 4 : 0}
        />
        {
          largura >= 44
            ? (
              <text
                x={x + largura / 2}
                y={y + altura / 2 + 4}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill={preenchido ? '#FFFFFF' : COR_AZUL}
                fontFamily="Barlow, Arial, sans-serif"
              >
                {elemento.nome}
              </text>
            )
            : rotuloExterno(elemento)
        }
      </g>
    );
  }

  // Evento de revisão: círculo simples com "R" (mesmo formato do
  // Início), nome abaixo.
  if (elemento.tipo === 'eventoRevisao') {

    const atual =
      status === 'atual';

    const percorrido =
      status === 'concluido';

    return (
      <g key={elemento.id}>
        <title>{`${titulo} · ${DESCRICAO_TIPO_EVENTO_REVISAO[elemento.tipoRevisao || 'revisao']}`}</title>
        <circle
          cx={x + largura / 2}
          cy={y + altura / 2}
          r={largura / 2 - 1}
          fill={percorrido ? COR_CIANO_CLARO : '#FFFFFF'}
          stroke={atual ? COR_CIANO : COR_AZUL}
          strokeWidth={2}
        />
        <text
          x={x + largura / 2}
          y={y + altura / 2 + 5}
          textAnchor="middle"
          fontSize={14}
          fontWeight={700}
          fill={COR_AZUL}
          fontFamily="Barlow, Arial, sans-serif"
        >
          R
        </text>
        {rotuloExterno(elemento)}
      </g>
    );
  }

  // Evento de notificação: círculo duplo com carta (evento de mensagem
  // do BPMN), nome abaixo. Não para o fluxo.
  if (elemento.tipo === 'eventoNotificacao') {

    const atual =
      status === 'atual';

    const percorrido =
      status === 'concluido';

    const cx = x + largura / 2;
    const cy = y + altura / 2;
    const raio = largura / 2 - 1;

    return (
      <g key={elemento.id}>
        <title>{`${titulo} · Envia notificação`}</title>
        <circle cx={cx} cy={cy} r={raio} fill={percorrido ? COR_CIANO_CLARO : '#FFFFFF'} stroke={atual ? COR_CIANO : COR_AZUL} strokeWidth={1.6} />
        <circle cx={cx} cy={cy} r={raio - 3} fill="none" stroke={atual ? COR_CIANO : COR_AZUL} strokeWidth={1.2} />
        <rect x={cx - 8} y={cy - 5.5} width={16} height={11} rx={1} fill={COR_AZUL} />
        <path d={`M${cx - 8} ${cy - 5}l8 6 8-6`} fill="none" stroke="#FFFFFF" strokeWidth={1.3} />
        {rotuloExterno(elemento)}
      </g>
    );
  }

  if (elemento.tipo === 'gateway') {

    const estilo =
      estiloGateway(status);

    const pontos = [
      `${x + largura / 2},${y}`,
      `${x + largura},${y + altura / 2}`,
      `${x + largura / 2},${y + altura}`,
      `${x},${y + altura / 2}`
    ].join(' ');

    return (
      <g key={elemento.id}>
        <title>{titulo}</title>
        <polygon
          points={pontos}
          fill={estilo.fundo}
          stroke={estilo.contorno}
          strokeWidth={estilo.espessura}
        />
        {
          pequeno
            ? rotuloExterno(elemento)
            : (
              <foreignObject
                x={x + largura * 0.2}
                y={y + altura * 0.25}
                width={largura * 0.6}
                height={altura * 0.5}
              >
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    fontFamily: 'Barlow, Arial, sans-serif',
                    fontSize: '12px',
                    lineHeight: '14px',
                    fontWeight: 600,
                    color: estilo.texto
                  }}
                >
                  {elemento.nome}
                </div>
              </foreignObject>
            )
        }
      </g>
    );
  }

  const estiloBase =
    estiloTarefa(status);

  const estiloElemento: IEstiloNo =
    destacado
      ? { ...estiloBase, contorno: COR_CIANO, espessura: 4, tracejado: undefined, rotulo: 'EM EDIÇÃO' }
      : estiloBase;

  // Subprocesso (chamada de processo no BPMN): borda grossa e o
  // marcador "+" embaixo.
  const subprocesso =
    elemento.tipo === 'subprocesso';

  const estilo: IEstiloNo =
    subprocesso
      ? { ...estiloElemento, espessura: Math.max(estiloElemento.espessura, 4) }
      : estiloElemento;

  return (
    <g key={elemento.id}>
      <title>{subprocesso && elemento.subprocesso && elemento.subprocesso.fluxoNome ? `${titulo} · cria documentos no fluxo "${elemento.subprocesso.fluxoNome}"` : titulo}</title>
      <rect
        x={x}
        y={y}
        width={largura}
        height={altura}
        rx={8}
        ry={8}
        fill={estilo.fundo}
        stroke={estilo.contorno}
        strokeWidth={estilo.espessura}
        strokeDasharray={estilo.tracejado}
      />
      {
        // Atividade múltipla: marcador BPMN de instâncias paralelas (|||).
        elemento.tipo === 'tarefaHumana' && elemento.multiplo && (
          <g aria-label="Atividade múltipla (uma instância por linha)">
            <title>{`Atividade múltipla: uma instância por linha da tabela${progressoMultiplo ? ` · ${progressoMultiplo}` : ''}`}</title>
            <path d={`M${x + largura / 2 - 5} ${y + altura - 15}v11M${x + largura / 2} ${y + altura - 15}v11M${x + largura / 2 + 5} ${y + altura - 15}v11`} stroke={estilo.contorno} strokeWidth={2} />
          </g>
        )
      }
      {
        subprocesso && (
          <g>
            <rect x={x + largura / 2 - 7} y={y + altura - 16} width={14} height={14} fill="none" stroke={estilo.contorno} strokeWidth={1.5} />
            <path d={`M${x + largura / 2} ${y + altura - 13}v8M${x + largura / 2 - 4} ${y + altura - 9}h8`} stroke={estilo.contorno} strokeWidth={1.5} />
          </g>
        )
      }
      <foreignObject
        x={x + 4}
        y={y + 4}
        width={largura - 8}
        height={altura - 8}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            fontFamily: 'Barlow, Arial, sans-serif',
            color: estilo.texto,
            fontSize: largura < 120 ? '12px' : '13px',
            lineHeight: largura < 120 ? '14px' : '16px',
            overflow: 'hidden'
          }}
        >
          <strong>{elemento.nome}</strong>
          {
            elemento.subtitulo && (
              <span>{elemento.subtitulo}</span>
            )
          }
          {
            progressoMultiplo && (
              <span style={{ marginTop: '2px', fontSize: '10.5px', fontWeight: 700 }}>{progressoMultiplo}</span>
            )
          }
          {
            estilo.rotulo && (
              <span
                style={{
                  marginTop: '2px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '.06em'
                }}
              >
                {estilo.rotulo}
              </span>
            )
          }
        </div>
      </foreignObject>
    </g>
  );
};

const marcador = (
  id: string,
  cor: string
): React.ReactElement => (
  <marker
    id={id}
    viewBox="0 0 10 10"
    refX={8}
    refY={5}
    markerWidth={6}
    markerHeight={6}
    orient="auto-start-reverse"
  >
    <path d="M 0 0 L 10 5 L 0 10 z" fill={cor} />
  </marker>
);

const FluxoDiagrama: React.FC<IFluxoDiagramaProps> = ({
  definicao,
  instancia,
  elementoDestacadoId,
  onClicarElemento
}) => {

  const percorrida = (
    transicaoId: string
  ): boolean =>
    instancia
      ? instancia.transicoesPercorridas.indexOf(transicaoId) >= 0
      : true;

  // Atividade múltipla na etapa atual: quantas instâncias concluídas.
  const progresso = (elemento: IFluxoElemento): string | undefined => {
    if (!instancia || !elemento.multiplo || instancia.elementoAtualId !== elemento.id || instancia.status === 'concluido') {
      return undefined;
    }
    const daEtapa = tarefasMultiplasDaEtapa(instancia, elemento.id);
    return daEtapa.length > 0
      ? `${daEtapa.filter(tarefa => tarefa.status === 'concluida').length} de ${daEtapa.length} concluídas`
      : undefined;
  };

  const status = (
    elementoId: string
  ): StatusVisualElemento =>
    instancia
      ? statusVisualElemento(instancia, elementoId)
      : 'definicao';

  const transicoesNormais =
    definicao.transicoes.filter(
      transicao => !transicao.excecao
    );

  const transicoesExcecao =
    definicao.transicoes.filter(
      transicao => transicao.excecao
    );

  const atual =
    instancia
      ? definicao.elementos.find(
        elemento => elemento.id === instancia.elementoAtualId
      )
      : undefined;

  const descricao =
    !instancia
      ? `Fluxo ${definicao.nome}, versão ${definicao.versao}.`
      : instancia.status === 'concluido'
        ? `Fluxo ${definicao.nome} concluído.`
        : `Fluxo ${definicao.nome}. Etapa atual: ${atual ? atual.nome : '-'}.`;

  return (
    <div
      style={{
        overflowX: 'auto',
        width: '100%'
      }}
    >
      <svg
        role="img"
        aria-label={descricao}
        viewBox={`0 0 ${definicao.larguraDiagrama} ${definicao.alturaDiagrama}`}
        width={definicao.larguraDiagrama}
        height={definicao.alturaDiagrama}
        style={{
          display: 'block',
          margin: '0 auto',
          maxWidth: 'none'
        }}
      >
        <defs>
          {marcador('dgt-fluxo-seta-percorrida', COR_AZUL)}
          {marcador('dgt-fluxo-seta-pendente', COR_CINZA)}
          {marcador('dgt-fluxo-seta-excecao', COR_INDIGO)}
        </defs>

        {
          transicoesExcecao.map(
            transicao =>
              renderizarTransicao(
                transicao,
                percorrida(transicao.id)
              )
          )
        }

        {
          transicoesNormais.map(
            transicao =>
              renderizarTransicao(
                transicao,
                percorrida(transicao.id)
              )
          )
        }

        {
          definicao.elementos.map(
            elemento =>
              onClicarElemento
                ? (
                  <g
                    key={`clique-${elemento.id}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`Ver configuração de ${elemento.nome}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onClicarElemento(elemento.id)}
                    onKeyDown={evento => {
                      if (evento.key === 'Enter' || evento.key === ' ') {
                        evento.preventDefault();
                        onClicarElemento(elemento.id);
                      }
                    }}
                  >
                    {
                      renderizarElemento(
                        elemento,
                        status(elemento.id),
                        elemento.id === elementoDestacadoId,
                        progresso(elemento)
                      )
                    }
                  </g>
                )
                : renderizarElemento(
                  elemento,
                  status(elemento.id),
                  elemento.id === elementoDestacadoId,
                  progresso(elemento)
                )
          )
        }
      </svg>
    </div>
  );
};

export default FluxoDiagrama;
