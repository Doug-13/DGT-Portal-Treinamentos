/* eslint-disable @typescript-eslint/no-explicit-any */
import Modeler from 'bpmn-js/lib/Modeler';
import BaseRenderer from 'diagram-js/lib/draw/BaseRenderer';
import {
  append as svgAppend,
  attr as svgAttr,
  create as svgCreate
} from 'tiny-svg';

import {
  IBpmnConexao,
  IBpmnForma,
  IBpmnSnapshot,
  TIPO_BPMN_EVENTO_NOTIFICACAO
} from '../../../services/fluxo/bpmn/bpmnConversao';

import {
  IElementoSelecionadoBpmn,
  IModelerFluxo
} from './IModelerFluxo';

import {
  ESTILOS_BPMN,
  VERSAO_ESTILOS_BPMN
} from './estilosBpmn';

// Estilos do bpmn-js: injetados na página uma única vez, como texto.
// (Importar os .css pelo webpack do SPFx quebra o "npm run start";
// veja scripts/gerar-estilos-bpmn.js.)
const ID_ESTILOS = `dgt-estilos-bpmn-${VERSAO_ESTILOS_BPMN}`;

const injetarEstilos = (): void => {

  if (document.getElementById(ID_ESTILOS)) {
    return;
  }

  const estilo =
    document.createElement('style');

  estilo.id = ID_ESTILOS;

  // Mesma regra de segurança (CSP) usada pelos estilos do SPFx.
  const nonce =
    (window as unknown as { CSPSettings?: { nonce?: string } }).CSPSettings?.nonce;

  if (nonce) {
    estilo.setAttribute('nonce', nonce);
  }
  estilo.appendChild(document.createTextNode(ESTILOS_BPMN));

  document.head.appendChild(estilo);
};

// ============================================================
// IMPLEMENTAÇÃO DO EDITOR COM bpmn-js
//
// Único arquivo que importa o bpmn-js diretamente.
// ============================================================

// ------------------------------------------------------------
// Paleta e menu de contexto: só os elementos suportados
// ------------------------------------------------------------

const PALETA_PERMITIDA: string[] = [
  'hand-tool',
  'lasso-tool',
  'space-tool',
  'global-connect-tool',
  'tool-separator',
  'create.start-event',
  // Evento intermediário = evento de revisão (círculo).
  'create.intermediate-event',
  'create.end-event',
  'create.exclusive-gateway',
  'create.task'
];

const CONTEXTO_BLOQUEADO: string[] = [
  'append.receive-task',
  'append.message-intermediate-event',
  'append.timer-intermediate-event',
  'append.condition-intermediate-event',
  'append.signal-intermediate-event',
  'append.compensation-activity'
];

// ------------------------------------------------------------
// Evento de revisão: círculo simples (mesmo formato do Início)
// com um "R" no centro. No BPMN ele é um evento intermediário
// (bpmn:IntermediateThrowEvent), que por padrão seria desenhado
// com borda dupla.
// ------------------------------------------------------------

const COR_EVENTO_REVISAO = '#202A44';

const ICONE_EVENTO_REVISAO =
  '<svg width="30" height="30" viewBox="0 0 26 26" aria-hidden="true">' +
  '<circle cx="13" cy="13" r="11" fill="none" stroke="currentColor" stroke-width="2" />' +
  '<text x="13" y="17.5" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" font-family="Arial, sans-serif">R</text>' +
  '</svg>';

const ehEventoRevisao = (
  elemento: any
): boolean =>
  !!elemento &&
  elemento.type === 'bpmn:IntermediateThrowEvent' &&
  !elemento.labelTarget &&
  !(
    elemento.businessObject &&
    elemento.businessObject.eventDefinitions &&
    elemento.businessObject.eventDefinitions.length > 0
  );

function RenderizadorEventoRevisao(this: any, eventBus: any, bpmnRenderer: any): void {
  (BaseRenderer as any).call(this, eventBus, 1500);
  this._bpmnRenderer = bpmnRenderer;
}

RenderizadorEventoRevisao.prototype = Object.create((BaseRenderer as any).prototype);
RenderizadorEventoRevisao.prototype.constructor = RenderizadorEventoRevisao;
RenderizadorEventoRevisao.$inject = ['eventBus', 'bpmnRenderer'];

RenderizadorEventoRevisao.prototype.canRender = function (elemento: any): boolean {
  return ehEventoRevisao(elemento);
};

RenderizadorEventoRevisao.prototype.drawShape = function (pai: SVGElement, elemento: any): SVGElement {

  const di =
    elemento.di || {};

  const corBorda =
    (di.get && di.get('color:border-color')) || COR_EVENTO_REVISAO;

  const corFundo =
    (di.get && di.get('color:background-color')) || '#FFFFFF';

  const raio =
    Math.min(elemento.width, elemento.height) / 2;

  const circulo =
    svgCreate('circle');

  svgAttr(circulo, {
    cx: elemento.width / 2,
    cy: elemento.height / 2,
    r: raio - 1,
    fill: corFundo,
    stroke: corBorda,
    'stroke-width': 2
  });

  svgAppend(pai, circulo);

  const letra =
    svgCreate('text');

  svgAttr(letra, {
    x: elemento.width / 2,
    y: elemento.height / 2 + 6,
    'text-anchor': 'middle',
    'font-size': 17,
    'font-weight': 700,
    'font-family': 'Arial, sans-serif',
    fill: corBorda
  });

  letra.textContent = 'R';

  svgAppend(pai, letra);

  return circulo;
};

RenderizadorEventoRevisao.prototype.getShapePath = function (this: any, elemento: any): string {
  return this._bpmnRenderer.getShapePath(elemento);
};

// O provedor devolve uma FUNÇÃO que recebe as entradas já montadas
// pelo bpmn-js e retorna só as permitidas (devolver um objeto apenas
// somaria entradas, sem remover as outras).
// Subprocesso: etapa automática que cria documentos em OUTRO fluxo.
// No BPMN é uma chamada de processo (bpmn:CallActivity, borda grossa).
const ICONE_SUBPROCESSO =
  '<svg width="30" height="30" viewBox="0 0 26 26" aria-hidden="true">' +
  '<rect x="2" y="5" width="22" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="3" />' +
  '<rect x="10" y="14" width="6" height="6" fill="none" stroke="currentColor" stroke-width="1.5" />' +
  '<path d="M13 15.5v3M11.5 17h3" stroke="currentColor" stroke-width="1.5" />' +
  '</svg>';

// Caneta (Assinatura digital).
const ICONE_ASSINATURA =
  '<svg width="30" height="30" viewBox="0 0 26 26" aria-hidden="true">' +
  '<path d="M5 19l2.5-.6L18.8 7.1a1.6 1.6 0 0 0 0-2.3l-.6-.6a1.6 1.6 0 0 0-2.3 0L4.6 15.5 4 18z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />' +
  '<path d="M3 22.5c2.5-1.6 4.5-1.6 6 0s3.5 1.6 6 0 4-1.2 6-.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />' +
  '</svg>';

// Caixa com engrenagem (Script).
const ICONE_SCRIPT =
  '<svg width="30" height="30" viewBox="0 0 26 26" aria-hidden="true">' +
  '<rect x="2" y="5" width="22" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" />' +
  '<circle cx="9" cy="11" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4" />' +
  '<path d="M9 7.4v1.2M9 13.4v1.2M5.4 11h1.2M11.4 11h1.2M6.5 8.5l.8.8M10.7 12.7l.8.8M6.5 13.5l.8-.8M10.7 9.3l.8-.8" stroke="currentColor" stroke-width="1.2" />' +
  '</svg>';

// Círculo com carta (Evento de notificação).
const ICONE_NOTIFICACAO =
  '<svg width="30" height="30" viewBox="0 0 26 26" aria-hidden="true">' +
  '<circle cx="13" cy="13" r="11" fill="none" stroke="currentColor" stroke-width="1.8" />' +
  '<rect x="7" y="9" width="12" height="8.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5" />' +
  '<path d="M7.3 9.4l5.7 4.5 5.7-4.5" fill="none" stroke="currentColor" stroke-width="1.5" />' +
  '</svg>';

// Evento intermediário com definição de mensagem = evento de notificação.
const ehEventoNotificacao = (
  elemento: any
): boolean =>
  !!elemento &&
  elemento.type === 'bpmn:IntermediateThrowEvent' &&
  !!elemento.businessObject &&
  Array.isArray(elemento.businessObject.eventDefinitions) &&
  elemento.businessObject.eventDefinitions.some(
    (definicao: any) => definicao && definicao.$type === 'bpmn:MessageEventDefinition'
  );

// Tipo gravado no retrato do desenho (diferencia os dois eventos).
const tipoDaForma = (
  elemento: any
): string =>
  ehEventoNotificacao(elemento)
    ? TIPO_BPMN_EVENTO_NOTIFICACAO
    : elemento.type;

function FiltroPaleta(this: any, palette: any, create: any, elementFactory: any): void {
  this._create = create;
  this._elementFactory = elementFactory;
  palette.registerProvider(500, this);
}

FiltroPaleta.$inject = ['palette', 'create', 'elementFactory'];

FiltroPaleta.prototype.getPaletteEntries = function (this: any): (entradas: Record<string, unknown>) => Record<string, unknown> {

  const create = this._create;
  const elementFactory = this._elementFactory;

  const criarAssinatura = (evento: any): void => {
    const forma = elementFactory.createShape({ type: 'bpmn:ServiceTask' });
    forma.businessObject.name = 'Assinatura digital';
    create.start(evento, forma);
  };

  // Evento de notificação: o bpmn-js desenha o círculo com a carta.
  const criarNotificacao = (evento: any): void => {
    const forma = elementFactory.createShape({
      type: 'bpmn:IntermediateThrowEvent',
      eventDefinitionType: 'bpmn:MessageEventDefinition'
    });
    forma.businessObject.name = 'Notificação';
    create.start(evento, forma);
  };

  const criarScript = (evento: any): void => {
    const forma = elementFactory.createShape({ type: 'bpmn:ServiceTask' });
    forma.businessObject.name = 'Script';
    create.start(evento, forma);
  };

  const criarSubprocesso = (evento: any): void => {
    const forma = elementFactory.createShape({ type: 'bpmn:CallActivity' });
    create.start(evento, forma);
  };

  return (entradas: Record<string, unknown>) => {
    const filtradas: Record<string, unknown> = {};

    Object.keys(entradas).forEach(
      chave => {
        if (PALETA_PERMITIDA.indexOf(chave) >= 0) {
          filtradas[chave] = entradas[chave];
        }

        // Ícone próprio do evento de revisão (círculo com "R").
        if (chave === 'create.intermediate-event' && filtradas[chave]) {
          filtradas[chave] = {
            ...(filtradas[chave] as Record<string, unknown>),
            className: '',
            html: `<div class="entry" draggable="true" style="display:flex;align-items:center;justify-content:center">${ICONE_EVENTO_REVISAO}</div>`
          };
        }
      }
    );

    // Evento de notificação (círculo com carta). Duplo clique abre a
    // configuração: destinatários, canais e texto.
    filtradas['create.notificacao'] = {
      group: 'event',
      title: 'Notificação (envia e-mail, Teams ou aviso no portal ao passar)',
      html: `<div class="entry" draggable="true" style="display:flex;align-items:center;justify-content:center;color:#202A44">${ICONE_NOTIFICACAO}</div>`,
      action: {
        dragstart: criarNotificacao,
        click: criarNotificacao
      }
    };

    // Assinatura digital (tarefa de sistema "assinaturaDigital").
    filtradas['create.assinatura'] = {
      group: 'activity',
      title: 'Assinatura digital (Clicksign)',
      html: `<div class="entry" draggable="true" style="display:flex;align-items:center;justify-content:center;color:#202A44">${ICONE_ASSINATURA}</div>`,
      action: {
        dragstart: criarAssinatura,
        click: criarAssinatura
      }
    };

    // Script: caixa com engrenagem (tarefa de sistema "Executar script").
    filtradas['create.script'] = {
      group: 'activity',
      title: 'Script (consulta banco ou API e preenche campos)',
      html: `<div class="entry" draggable="true" style="display:flex;align-items:center;justify-content:center;color:#202A44">${ICONE_SCRIPT}</div>`,
      action: {
        dragstart: criarScript,
        click: criarScript
      }
    };

    filtradas['create.subprocesso'] = {
      group: 'activity',
      title: 'Subprocesso (cria documentos em outro fluxo)',
      html: `<div class="entry" draggable="true" style="display:flex;align-items:center;justify-content:center;color:#202A44">${ICONE_SUBPROCESSO}</div>`,
      action: {
        dragstart: criarSubprocesso,
        click: criarSubprocesso
      }
    };

    return filtradas;
  };
};

// Evento interno: pedir para abrir a configuração de um elemento.
const EVENTO_CONFIGURAR = 'dgt.configurar';

function FiltroContexto(this: any, contextPad: any, eventBus: any): void {
  this._eventBus = eventBus;
  contextPad.registerProvider(500, this);
}

FiltroContexto.$inject = ['contextPad', 'eventBus'];

FiltroContexto.prototype.getContextPadEntries = function (this: any, elemento: any): (entradas: Record<string, unknown>) => Record<string, unknown> {

  const eventBus = this._eventBus;

  return (entradas: Record<string, unknown>) => {

    CONTEXTO_BLOQUEADO.forEach(chave => { delete entradas[chave]; });

    if (entradas['append.intermediate-event']) {
      entradas['append.intermediate-event'] = {
        ...(entradas['append.intermediate-event'] as Record<string, unknown>),
        className: '',
        html: `<div class="entry" style="display:flex;align-items:center;justify-content:center;color:#202A44">${ICONE_EVENTO_REVISAO}</div>`
      };
    }

    // Botão "Configurar" no menu do elemento (abre o modal).
    if (elemento && elemento.type !== 'label') {
      entradas['dgt.configurar'] = {
        group: 'edit',
        html: '<div class="entry" style="display:flex;align-items:center;justify-content:center;font-size:17px;line-height:1;color:#202A44">⚙</div>',
        title: 'Configurar',
        action: {
          click: () => eventBus.fire(EVENTO_CONFIGURAR, { element: elemento })
        }
      };
    }

    return entradas;
  };
};

// Duplo clique abre a configuração (no lugar da edição do texto
// direto no desenho; o nome é editado no modal).
function DuploCliqueConfigura(this: any, eventBus: any): void {
  eventBus.on('element.dblclick', 1500, (evento: any) => {

    let elemento = evento && evento.element;

    if (elemento && elemento.type === 'label' && elemento.labelTarget) {
      elemento = elemento.labelTarget;
    }

    if (!elemento || elemento.type === 'bpmn:Process' || elemento.type === 'bpmn:Collaboration') {
      return;
    }

    eventBus.fire(EVENTO_CONFIGURAR, { element: elemento });

    // Impede a edição do texto direto no desenho.
    return false;
  });
}

DuploCliqueConfigura.$inject = ['eventBus'];

// ------------------------------------------------------------
// Tradução dos textos do editor
// ------------------------------------------------------------

const TRADUCOES: Record<string, string> = {
  'Activate hand tool': 'Mover a tela',
  'Activate lasso tool': 'Selecionar vários',
  'Activate create/remove space tool': 'Abrir/fechar espaço',
  'Activate global connect tool': 'Ligar elementos',
  'Create start event': 'Início',
  'Create end event': 'Fim',
  'Create intermediate/boundary event': 'Evento de revisão',
  'Append intermediate/boundary event': 'Adicionar evento de revisão',
  'Intermediate throw event': 'Evento de revisão',
  'Create gateway': 'Decisão',
  'Create task': 'Etapa',
  'Append task': 'Adicionar etapa',
  'Append end event': 'Adicionar fim',
  'Append gateway': 'Adicionar decisão',
  'Add text annotation': 'Adicionar anotação',
  'Change element': 'Trocar tipo',
  'Connect to other element': 'Ligar a outro elemento',
  'Connect using association': 'Ligar anotação',
  'Delete': 'Excluir',
  'Task': 'Etapa (tarefa)',
  'User task': 'Etapa com responsável',
  'Manual task': 'Etapa manual',
  'Service task': 'Tarefa de sistema',
  'Script task': 'Tarefa de sistema (script)',
  'Exclusive gateway': 'Decisão (exclusiva)',
  'Start event': 'Início',
  'End event': 'Fim',
  'Call activity': 'Subprocesso (cria documentos em outro fluxo)'
};

const traduzir = (
  texto: string,
  substituicoes?: Record<string, string>
): string => {
  const base = TRADUCOES[texto] || texto;

  return base.replace(
    /{([^}]+)}/g,
    (_trecho: string, chave: string) =>
      substituicoes && substituicoes[chave] !== undefined
        ? substituicoes[chave]
        : `{${chave}}`
  );
};

const moduloPersonalizado = {
  __init__: ['filtroPaleta', 'filtroContexto', 'duploCliqueConfigura', 'renderizadorEventoRevisao'],
  renderizadorEventoRevisao: ['type', RenderizadorEventoRevisao],
  filtroPaleta: ['type', FiltroPaleta],
  filtroContexto: ['type', FiltroContexto],
  duploCliqueConfigura: ['type', DuploCliqueConfigura],
  translate: ['value', traduzir]
};

// ------------------------------------------------------------
// Fábrica
// ------------------------------------------------------------

const resumo = (
  elemento: any
): IElementoSelecionadoBpmn | undefined => {

  if (!elemento || elemento.type === 'label' || elemento.type === 'bpmn:Process') {
    return undefined;
  }

  return {
    id: elemento.id,
    tipoBpmn: tipoDaForma(elemento),
    nome: (elemento.businessObject && elemento.businessObject.name) || '',
    conexao: !!elemento.waypoints,
    origemId: elemento.source ? elemento.source.id : undefined,
    destinoId: elemento.target ? elemento.target.id : undefined
  };
};

export const criarModelerFluxo = (
  container: HTMLElement
): IModelerFluxo => {

  injetarEstilos();

  const modeler: any =
    new Modeler({
      container,
      additionalModules: [moduloPersonalizado]
    });

  const servico = (nome: string): any => modeler.get(nome);

  return {

    async importar(xml: string): Promise<string[]> {
      const resultado = await modeler.importXML(xml);
      servico('canvas').zoom('fit-viewport', 'auto');
      return ((resultado && resultado.warnings) || []).map(
        (aviso: any) => String((aviso && aviso.message) || aviso)
      );
    },

    async exportarXml(): Promise<string> {
      const resultado = await modeler.saveXML({ format: true });
      return resultado.xml || '';
    },

    snapshot(): IBpmnSnapshot {

      const formas: IBpmnForma[] = [];
      const conexoes: IBpmnConexao[] = [];

      servico('elementRegistry').getAll().forEach(
        (elemento: any) => {

          if (!elemento || elemento.type === 'label' || !elemento.businessObject) {
            return;
          }

          if (elemento.type === 'bpmn:Process' || elemento.type === 'bpmn:Collaboration') {
            return;
          }

          const nome =
            (elemento.businessObject.name || '').trim();

          const rotulo =
            elemento.label && elemento.label.width
              ? {
                x: elemento.label.x,
                y: elemento.label.y,
                largura: elemento.label.width,
                altura: elemento.label.height
              }
              : undefined;

          if (elemento.waypoints) {
            conexoes.push({
              id: elemento.id,
              tipo: elemento.type,
              nome,
              origemId: elemento.source ? elemento.source.id : '',
              destinoId: elemento.target ? elemento.target.id : '',
              pontos: elemento.waypoints.map((ponto: any) => ({ x: ponto.x, y: ponto.y })),
              rotulo
            });
            return;
          }

          formas.push({
            id: elemento.id,
            tipo: tipoDaForma(elemento),
            nome,
            x: elemento.x,
            y: elemento.y,
            largura: elemento.width,
            altura: elemento.height,
            rotulo
          });
        }
      );

      return { formas, conexoes };
    },

    elemento(id: string): IElementoSelecionadoBpmn | undefined {
      return resumo(servico('elementRegistry').get(id));
    },

    renomear(id: string, nome: string): void {
      const elemento = servico('elementRegistry').get(id);

      if (elemento) {
        servico('modeling').updateLabel(elemento, nome);
      }
    },

    marcarMultiplo(id: string, ativo: boolean): void {
      const elemento = servico('elementRegistry').get(id);
      const negocio = elemento && elemento.businessObject;
      if (!negocio || !!negocio.loopCharacteristics === ativo) {
        return;
      }
      servico('modeling').updateProperties(elemento, {
        loopCharacteristics: ativo
          ? servico('bpmnFactory').create('bpmn:MultiInstanceLoopCharacteristics')
          : undefined
      });
    },

    selecionar(id: string): void {
      const elemento = servico('elementRegistry').get(id);

      if (elemento) {
        servico('selection').select(elemento);
      }
    },

    aoSelecionar(callback: (elemento: IElementoSelecionadoBpmn | undefined) => void): void {
      servico('eventBus').on(
        'selection.changed',
        (evento: any) => {
          const selecionados = (evento && evento.newSelection) || [];
          callback(selecionados.length === 1 ? resumo(selecionados[0]) : undefined);
        }
      );
    },

    aoConfigurar(callback: (elemento: IElementoSelecionadoBpmn) => void): void {
      servico('eventBus').on(
        EVENTO_CONFIGURAR,
        (evento: any) => {
          const info = resumo(evento && evento.element);
          if (info) {
            callback(info);
          }
        }
      );
    },

    aoAlterar(callback: () => void): void {
      servico('eventBus').on('commandStack.changed', () => callback());
    },

    ajustarNaTela(): void {
      servico('canvas').zoom('fit-viewport', 'auto');
    },

    aproximar(passo: number): void {
      servico('zoomScroll').stepZoom(passo);
    },

    desfazer(): void {
      servico('commandStack').undo();
    },

    refazer(): void {
      servico('commandStack').redo();
    },

    destruir(): void {
      modeler.destroy();
    }
  };
};
