import {
  IAlertaBom,
  IParteTipoProjeto,
  IResultadoBom,
  ISelecaoKit,
  montarBom,
  normalizarSelecao,
  selecaoVazia
} from './montadorBom';

import {
  IResumoValoresBom,
  resumoValoresBom
} from '../hh/valoresProjeto';

import {
  pendenciasComplementos
} from '../hh/complementosHH';

import {
  MapaPrecos,
  totalizarItens
} from './valoresBom';

import {
  lerTiposProjeto
} from './tiposProjeto';

// ============================================================
// B.O.M. COM VÁRIOS TIPOS DE PROJETO
//
// Cada tipo marcado na demanda (ex.: Aquisição + Locação 60 meses) é
// uma PARTE do projeto, com a sua Seleção de kit (montada do zero) e o
// seu Cálculo de HH (integração e manutenção). O B.O.M. pronto mostra o
// compilado: os itens de todos os tipos e os valores somados, com o
// quadro de cada tipo.
//
// Onde fica cada parte (um só JSON, o mesmo da seleção de kit):
//   • a RAIZ da seleção é a parte do tipo "tipoProjeto" (sem ele, do
//     primeiro tipo) — B.O.M. antigos continuam iguais;
//   • os demais tipos ficam em "partes[tipo]".
// Tipo desmarcado: a parte fica guardada (nunca é apagada), só sai do
// compilado.
// ============================================================

// Tipos do B.O.M. (pelo menos um: '' quando a demanda não tem tipo).
export const tiposDoBom = (tipoProjetoDemanda: string | undefined): string[] => {
  const tipos = lerTiposProjeto(tipoProjetoDemanda);
  return tipos.length > 0 ? tipos : [''];
};

export const variosTipos = (tipos: string[]): boolean => tipos.length > 1;

// Um só tipo e a raiz é dele (ou ainda não tem dono): o B.O.M. funciona
// como sempre, sem partes.
const modoSimples = (raiz: ISelecaoKit | undefined, tipos: string[]): boolean =>
  !variosTipos(tipos) && (!raiz || !raiz.tipoProjeto || raiz.tipoProjeto === tipos[0]);

// A raiz da seleção é a parte deste tipo?
const raizEhDoTipo = (raiz: ISelecaoKit | undefined, tipo: string, tipos: string[]): boolean =>
  !raiz || !raiz.tipoProjeto
    ? tipo === tipos[0]
    : raiz.tipoProjeto === tipo;

// Seleção (formato normal) de um tipo. undefined = ainda não montada.
export const selecaoDoTipo = (
  raiz: ISelecaoKit | undefined,
  tipo: string,
  tipos: string[]
): ISelecaoKit | undefined => {
  if (modoSimples(raiz, tipos)) {
    return raiz;
  }
  if (raizEhDoTipo(raiz, tipo, tipos)) {
    if (!raiz) {
      return undefined;
    }
    const { partes, ...resto } = raiz;
    return partes === undefined ? raiz : (resto as ISelecaoKit);
  }
  const parte = raiz && raiz.partes ? raiz.partes[tipo] : undefined;
  if (!parte) {
    return undefined;
  }
  return {
    versao: 1,
    pontos: parte.pontos || [],
    softwares: parte.softwares,
    servidores: parte.servidores,
    complementosHH: parte.complementosHH,
    atualizadoEm: parte.atualizadoEm,
    atualizadoPor: parte.atualizadoPor
  };
};

// Grava a seleção de um tipo e devolve a nova raiz (o resto não muda).
export const gravarSelecaoDoTipo = (
  raiz: ISelecaoKit | undefined,
  tipo: string,
  tipos: string[],
  selecao: ISelecaoKit
): ISelecaoKit => {
  if (modoSimples(raiz, tipos)) {
    // A tela devolve a raiz inteira (com partes e envio); marca o dono.
    return { ...selecao, tipoProjeto: selecao.tipoProjeto || tipos[0] || undefined };
  }
  const base: ISelecaoKit = raiz || { ...selecaoVazia(), tipoProjeto: tipos[0] };
  if (raizEhDoTipo(raiz, tipo, tipos)) {
    return {
      ...base,
      pontos: selecao.pontos,
      softwares: selecao.softwares,
      servidores: selecao.servidores,
      complementosHH: selecao.complementosHH,
      atualizadoEm: selecao.atualizadoEm || base.atualizadoEm,
      atualizadoPor: selecao.atualizadoPor || base.atualizadoPor,
      tipoProjeto: tipo
    };
  }
  const parte: IParteTipoProjeto = {
    pontos: selecao.pontos,
    softwares: selecao.softwares,
    servidores: selecao.servidores,
    complementosHH: selecao.complementosHH,
    atualizadoEm: selecao.atualizadoEm,
    atualizadoPor: selecao.atualizadoPor
  };
  return {
    ...base,
    // Fixa de quem é a raiz (se a ordem dos tipos mudar, nada se mistura).
    tipoProjeto: base.tipoProjeto || tipos[0],
    partes: { ...(base.partes || {}), [tipo]: parte }
  };
};

// Tipos sem nenhum ponto na Seleção de kit.
export const tiposSemKit = (raiz: ISelecaoKit | undefined, tipos: string[]): string[] =>
  tipos.filter(tipo => {
    const selecao = selecaoDoTipo(raiz, tipo, tipos);
    return !selecao || selecao.pontos.length === 0;
  });

// Perguntas de integração/manutenção pendentes, por tipo.
export const pendenciasHHPorTipo = (raiz: ISelecaoKit | undefined, tipos: string[]): string[] =>
  tipos.reduce((lista: string[], tipo) => {
    const selecao = selecaoDoTipo(raiz, tipo, tipos);
    const pendencias = pendenciasComplementos(selecao ? selecao.complementosHH : undefined);
    return lista.concat(pendencias.map(texto => (variosTipos(tipos) ? `${tipo}: ${texto}` : texto)));
  }, []);

// ------------------------------------------------------------
// Compilado
// ------------------------------------------------------------

export interface IParteResultado {
  tipo: string;
  selecao: ISelecaoKit;
  resultado: IResultadoBom;
}

export interface IResultadoConsolidado extends IResultadoBom {
  partes: IParteResultado[];
}

const prefixo = (tipo: string, texto: string): string => (tipo ? `${tipo} · ${texto}` : texto);

// Itens, pontos e alertas de todos os tipos, com o tipo na origem.
export const resultadoConsolidado = (
  raiz: ISelecaoKit | undefined,
  tipos: string[]
): IResultadoConsolidado | undefined => {
  if (!raiz) {
    return undefined;
  }
  if (modoSimples(raiz, tipos)) {
    const resultado = montarBom(raiz);
    return { ...resultado, partes: [{ tipo: tipos[0], selecao: raiz, resultado }] };
  }
  const partes: IParteResultado[] = tipos
    .map(tipo => {
      const selecao = selecaoDoTipo(raiz, tipo, tipos);
      return selecao && selecao.pontos.length > 0
        ? { tipo, selecao: normalizarSelecao(selecao), resultado: montarBom(normalizarSelecao(selecao)) }
        : undefined;
    })
    .filter((item): item is IParteResultado => !!item);

  return {
    partes,
    itens: partes.reduce((lista, parte) =>
      lista.concat(parte.resultado.itens.map(item => ({ ...item, origem: prefixo(parte.tipo, item.origem), tipoProjeto: parte.tipo }))), [] as IResultadoBom['itens']),
    porPonto: partes.reduce((lista, parte) =>
      lista.concat(parte.resultado.porPonto.map(item => ({
        ...item,
        ponto: { ...item.ponto, id: `${parte.tipo}:${item.ponto.id}`, nome: prefixo(parte.tipo, item.ponto.nome) }
      }))), [] as IResultadoBom['porPonto']),
    alertas: partes.reduce((lista, parte) =>
      lista.concat(parte.resultado.alertas.map(alerta => ({ ...alerta, origem: prefixo(parte.tipo, alerta.origem) }))), [] as IAlertaBom[]),
    totais: partes.reduce((t, parte) => ({
      pontos: t.pontos + parte.resultado.totais.pontos,
      camerasVideo: t.camerasVideo + parte.resultado.totais.camerasVideo,
      camerasOcr: t.camerasOcr + parte.resultado.totais.camerasOcr,
      leitoras: t.leitoras + parte.resultado.totais.leitoras
    }), { pontos: 0, camerasVideo: 0, camerasOcr: 0, leitoras: 0 })
  };
};

// Seleção só para exibir o compilado (pontos de todos os tipos).
export const selecaoConsolidadaParaTela = (
  raiz: ISelecaoKit | undefined,
  tipos: string[]
): ISelecaoKit | undefined => {
  if (!raiz || modoSimples(raiz, tipos)) {
    return raiz;
  }
  const pontos = tipos.reduce((lista, tipo) => {
    const selecao = selecaoDoTipo(raiz, tipo, tipos);
    return lista.concat((selecao ? selecao.pontos : []).map(ponto => ({ ...ponto, id: `${tipo}:${ponto.id}`, nome: prefixo(tipo, ponto.nome) })));
  }, [] as ISelecaoKit['pontos']);
  return { ...raiz, pontos };
};

export interface IValoresDoTipo {
  tipo: string;
  totais: IResultadoBom['totais'];
  itens: number;
  resumoValores: IResumoValoresBom;
}

// Valores de cada tipo (itens × CIGAM + Implantação/Supply + integração
// + manutenção do próprio tipo).
export const valoresPorTipo = (
  consolidado: IResultadoConsolidado | undefined,
  precos: MapaPrecos | undefined
): IValoresDoTipo[] =>
  (consolidado ? consolidado.partes : []).map(parte => {
    const total = totalizarItens(parte.resultado.itens, precos);
    return {
      tipo: parte.tipo,
      totais: parte.resultado.totais,
      itens: parte.resultado.itens.length,
      resumoValores: resumoValoresBom(total.total, parte.selecao.complementosHH, total.semValor + total.semCodigo)
    };
  });

const centavos = (v: number): number => Math.round((Number(v) || 0) * 100) / 100;

// Soma dos resumos (compilado).
export const somarResumos = (resumos: IResumoValoresBom[]): IResumoValoresBom | undefined => {
  if (resumos.length === 0) {
    return undefined;
  }
  const areas = resumos[0].areas.map(area => ({
    ...area,
    valor: centavos(resumos.reduce((t, r) => t + ((r.areas.find(item => item.chave === area.chave) || { valor: 0 }).valor), 0))
  }));
  return {
    valorItens: centavos(resumos.reduce((t, r) => t + r.valorItens, 0)),
    itensSemPreco: resumos.reduce((t, r) => t + r.itensSemPreco, 0),
    areas,
    totalAreas: centavos(areas.reduce((t, a) => t + a.valor, 0)),
    integracao: centavos(resumos.reduce((t, r) => t + r.integracao, 0)),
    manutencao: centavos(resumos.reduce((t, r) => t + r.manutencao, 0)),
    total: centavos(resumos.reduce((t, r) => t + r.total, 0))
  };
};
