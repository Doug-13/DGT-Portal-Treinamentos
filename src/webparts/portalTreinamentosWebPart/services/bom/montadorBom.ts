import {
  CAMERAS_BASE_DIGIFORT,
  CAMERAS_OCR,
  CAMERAS_VIDEO,
  CAMERA_OCR_PADRAO,
  CAMERA_VIDEO_PADRAO,
  COMPOSICAO_KITS,
  CONTROLADORES_PORTA,
  CONTROLADOR_PNE,
  ChaveItem,
  CategoriaItem,
  ESTRUTURAS,
  EstruturaBridgefy,
  IParametrosEstrutura,
  infoKit,
  parametrosDoKit,
  ICameraCatalogo,
  IComponenteKit,
  ISwitchCatalogo,
  ITENS,
  MARGEM_POE,
  PACKS_DIGIFORT,
  SWITCHES,
  SWITCH_CATRACA,
  SWITCH_PADRAO,
  idCamera,
  idSwitch
} from './catalogoKits';

import {
  FinalidadeServidor
} from './catalogoServidores';

import {
  IComplementosHH
} from '../hh/complementosHH';

import {
  IResumoValoresBom
} from '../hh/valoresProjeto';

import {
  FINALIDADES,
  IAvaliacaoServidor,
  IContagemCameras,
  ISelecaoServidor,
  TITULO_FINALIDADE,
  avaliarServidor
} from './seletorServidor';

import {
  ISelecaoSoftwaresBridgefy,
  itensSoftwaresBridgefy,
  normalizarSoftwaresBridgefy,
  softwaresBridgefyVazio
} from './softwaresBridgefyBom';

// ============================================================
// MONTADOR DE B.O.M. — REGRAS
//
// O usuário NÃO escolhe item por item. Informa, por ponto:
//   tipo de ponto · nº de câmeras/leitoras · nº de pontos iguais
// e as soluções de software. O montador devolve a lista completa
// (código CIGAM + quantidade) e as validações.
//
// Regra geral dos kits Bridgefy: kit-base + itens adicionais. A
// composição é calculada pelas regras abaixo — o resultado é igual
// aos kits cadastrados para as combinações que têm kit pronto.
//
// O kit-base (estrutura, suportes, adesivos, serviços, itens de
// porta) vem de COMPOSICAO_KITS, mantida na aba "Kits" do portal.
// Ficam AQUI só as regras que dependem das escolhas do ponto:
// câmeras, switch, fontes, licenças, controlador e a catraca.
// ============================================================

// Composições alternativas (rascunho da aba Kits), para simular um
// kit antes de gravar. Sem isto, vale COMPOSICAO_KITS.
export interface IOpcoesMontagem {
  composicoes?: Record<string, IComponenteKit[]>;
}

export type TipoPonto =
  | EstruturaBridgefy
  | 'portaEletroduto'
  | 'portaDutotec'
  | 'catraca';

export const TIPOS_PONTO: Array<{ tipo: TipoPonto; nome: string; grupo: 'Bridgefy' | 'Controle de acesso' }> = [
  { tipo: 'torre', nome: 'Torre Bridgefy', grupo: 'Bridgefy' },
  { tipo: 'box', nome: 'Bridgefy Box', grupo: 'Bridgefy' },
  { tipo: 'mini', nome: 'Bridgefy Mini (Wallfix)', grupo: 'Bridgefy' },
  { tipo: 'portaEletroduto', nome: 'Porta — eletroduto', grupo: 'Controle de acesso' },
  { tipo: 'portaDutotec', nome: 'Porta — dutotec', grupo: 'Controle de acesso' },
  { tipo: 'catraca', nome: 'Catraca — pedestal', grupo: 'Controle de acesso' }
];

export const ehBridgefy = (tipo: TipoPonto): tipo is EstruturaBridgefy =>
  tipo === 'torre' || tipo === 'box' || tipo === 'mini';

// Kit do ponto (configurado na aba Kits) ou o do próprio modelo.
export const chaveKitDoPonto = (ponto: { tipo: TipoPonto; kit?: string }): string =>
  ponto.kit && infoKit(ponto.kit) ? ponto.kit : ponto.tipo;

export const nomeKitDoPonto = (ponto: { tipo: TipoPonto; kit?: string }): string => {
  const info = infoKit(chaveKitDoPonto(ponto), ponto.tipo);
  return info ? info.nome : (TIPOS_PONTO.filter(t => t.tipo === ponto.tipo)[0] || { nome: ponto.tipo }).nome;
};

// Máx. de câmeras, OCR e sinalização do kit do ponto (Bridgefy).
export const parametrosDoPonto = (ponto: { tipo: TipoPonto; kit?: string }): IParametrosEstrutura | undefined =>
  ehBridgefy(ponto.tipo) ? parametrosDoKit(chaveKitDoPonto(ponto), ponto.tipo) : undefined;

export interface IPontoKit {
  id: string;
  nome: string;
  // Modelo de cálculo (regras do montador).
  tipo: TipoPonto;
  // Kit escolhido na Seleção de kit (aba Kits). Vazio = o kit do
  // sistema do próprio modelo (seleções antigas).
  kit?: string;
  // Pontos iguais a este.
  quantidade: number;

  // Bridgefy
  camerasVideo: number;
  camerasOcr: number;
  faixasPorOcr: number;
  modeloVideo: string;
  modeloOcr: string;
  switchId: string;
  comunicacaoBidirecional: boolean;
  // Instalação alta (torre, poste, via pública) — Face Detect exige zoom.
  pontoAlto: boolean;

  // Soluções NO PONTO (Bridgefy). Safe City e Safe Way nunca usam a
  // mesma câmera: vídeo atende Safe City/Smart Detect/Face Detect;
  // OCR/LPR atende Safe Way.
  safeCity: boolean;
  smartDetect: boolean;
  faceDetect: boolean;
  safeWay: boolean;

  // Controle de acesso
  usaWAccess: boolean;
  portaVidro: boolean;
  controladorPorta: string;
  catracas: number;
  catracasPne: number;

  // Itens do kit trocados ou cancelados à mão na Seleção de kit, com
  // o histórico completo (quem, quando, por quê). Nada é apagado:
  // desfazer só marca a alteração como desfeita.
  alteracoes?: IAlteracaoItemKit[];
}

// ------------------------------------------------------------
// Alterações manuais de itens do kit (substituir / cancelar)
// ------------------------------------------------------------

export interface IRefItemBom {
  codigo: string;
  descricao: string;
  categoria: CategoriaItem;
}

export type AcaoAlteracaoItem = 'substituir' | 'remover';

export interface IAlteracaoItemKit {
  id: string;
  acao: AcaoAlteracaoItem;
  // Item do kit gerado que sai.
  removido: IRefItemBom;
  // Item que entra no lugar (só em "substituir").
  adicionado?: IRefItemBom;
  // Quantidade do novo item POR PONTO (antes de × pontos iguais).
  // Vazio = a mesma quantidade do item removido (acompanha o kit se
  // o número de câmeras mudar).
  quantidadePorPonto?: number;
  motivo: string;
  // Quem fez e quando (ISO).
  por: string;
  porId?: string;
  em: string;
  // Desfeita: continua no histórico, mas não vale mais.
  desfeita?: {
    por: string;
    porId?: string;
    em: string;
    motivo?: string;
  };
}

export type SituacaoAlteracao = 'aplicada' | 'naoAplicada' | 'desfeita';

// Alteração como ficou na montagem: quantidades já × pontos iguais.
export interface IAlteracaoAplicada {
  alteracao: IAlteracaoItemKit;
  situacao: SituacaoAlteracao;
  quantidadeRemovida: number;
  quantidadeAdicionada: number;
}

// Linha do histórico do projeto (B.O.M. pronto e envio congelado).
export interface IRegistroAlteracaoBom extends IAlteracaoAplicada {
  pontoId: string;
  pontoNome: string;
  kit: string;
}

// Safe City = nuvem (sem servidor). Digifort e Milestone = on-premise:
// servidor e licenças vêm do seletor de servidor.
export type VmsBom = 'safeCity' | 'digifort' | 'milestone';

export interface ISoftwaresKit {
  vms: VmsBom;
  smartDetect: boolean;
  faceDetect: boolean;
  // Obsoleto: o número de servidores agora sai do seletor de servidor.
  // Mantido para ler seleções antigas.
  digifortServidores: number;
  ipx: boolean;
  ipxPacotes: number;
  ipxIntegracao: boolean;
  waccessCadastros: number;
  waccessCanais: number;
  // Softwares Bridgefy do projeto (Data, GO, Ela Segura). Opcional:
  // seleções gravadas antes do bloco não têm o campo.
  bridgefy?: ISelecaoSoftwaresBridgefy;
}

export interface ISelecaoKit {
  versao: 1;
  pontos: IPontoKit[];
  softwares: ISoftwaresKit;
  // Seleção de servidor da central (gravação e analítico), com as
  // respostas para reabrir o rascunho onde parou.
  servidores?: Partial<Record<FinalidadeServidor, ISelecaoServidor>>;
  atualizadoEm?: string;
  atualizadoPor?: string;
  // Etapa 4 (Cálculo de HH): integração e contrato de manutenção.
  complementosHH?: IComplementosHH;
  // Etapa 5: lista congelada no envio para aprovação. Depois do envio,
  // o B.O.M. mostra este retrato, e não o catálogo atual da aba Kits.
  bomEnviado?: IBomEnviado;
  // Envios anteriores devolvidos pelo aprovador (fluxo ARQ-SOL): a
  // lista congelada sai de bomEnviado e fica guardada aqui, nunca é
  // apagada.
  enviosAnteriores?: Array<IBomEnviado & { devolvidoEm?: string; devolvidoPor?: string; motivo?: string }>;
  // Revisões substituídas (padrão dos documentos): quando o fluxo muda a
  // revisão (ex.: Rev.00A → Rev.00B), o retrato da anterior fica aqui,
  // só para consulta, marcado como obsoleto. Nunca é apagado.
  revisoesAnteriores?: IRevisaoBomArquivada[];
  // Vários tipos de projeto na demanda (ex.: Aquisição + Locação 60):
  // cada tipo tem a sua Seleção de kit e o seu Cálculo de HH. A raiz
  // (pontos, softwares, servidores, complementosHH) é a do tipo
  // "tipoProjeto" (sem ele: o primeiro tipo); os demais ficam em
  // "partes". Ver services/bom/partesTipoProjeto.ts.
  tipoProjeto?: string;
  partes?: Record<string, IParteTipoProjeto>;
  // Negociação do Suprimentos (edital): preços negociados por código e a
  // referência aprovada pela Arquitetura. Ver negociacaoSuprimentos.ts.
  negociacao?: INegociacaoSuprimentos;
}

export interface IPrecoNegociado {
  valor: number;
  em: string;
  por: string;
}

export interface IItemReferenciaSuprimentos {
  tipo: string;
  codigo: string;
  descricao: string;
  quantidade: number;
}

export interface INegociacaoSuprimentos {
  precos: Record<string, IPrecoNegociado>;
  // Kit e preços que a Arquitetura aprovou por último (ao concluir a
  // Seleção de kit ou ao aprovar as alterações do Suprimentos).
  referencia?: {
    itens: IItemReferenciaSuprimentos[];
    precos: Record<string, number>;
    em: string;
    por: string;
  };
}

export interface IParteTipoProjeto {
  pontos: IPontoKit[];
  softwares: ISoftwaresKit;
  servidores?: ISelecaoKit['servidores'];
  complementosHH?: IComplementosHH;
  atualizadoEm?: string;
  atualizadoPor?: string;
}

export interface IRevisaoBomArquivada {
  revisao: string;
  substituidaPor: string;
  substituidaEm: string;
  // Etapa do fluxo em que a revisão foi substituída.
  etapa?: string;
  demanda?: {
    nome: string;
    cliente: string;
    codigoCigam: string;
    municipio: string;
    uf: string;
    canal: string;
    modalidade: string;
    tipoProjeto: string;
    tipoEntrega: string;
    prazoEntrega: string;
    numeroCrm: string;
    escopo: string;
    solucoes: string[];
  };
  goNoGo?: {
    decisao: string;
    pontuacao: number;
    parecer: string;
    avaliador: string;
    data: string;
  };
  // Seleção de kit e HH como estavam (sem os históricos).
  pontos: IPontoKit[];
  complementosHH?: IComplementosHH;
  // Lista congelada da revisão (itens, valores do CIGAM e totais), quando
  // ela chegou a ser enviada para aprovação.
  bomEnviado?: IBomEnviado;
}

export interface IBomEnviado {
  em: string;
  por: string;
  // Revisão do B.O.M. no envio (ex.: Rev.00A): evidência de qual
  // revisão foi aprovada ou devolvida.
  revisao?: string;
  itens: IItemBom[];
  alertas: string[];
  totais: IResultadoBom['totais'];
  // Código CIGAM → valor unitário (R$) usado no envio.
  precos: Record<string, number>;
  valorTotal: number;
  // Itens trocados/cancelados nos kits, como estavam no envio.
  alteracoes?: IRegistroAlteracaoBom[];
  // Totais do projeto (itens + Implantação + Supply + integração +
  // manutenção), como estavam no envio.
  resumoValores?: IResumoValoresBom;
  // Vários tipos de projeto: valores de cada tipo no envio (o B.O.M.
  // enviado é a soma de todos).
  partes?: IParteBomEnviado[];
}

export interface IParteBomEnviado {
  tipo: string;
  totais: IResultadoBom['totais'];
  itens: number;
  resumoValores: IResumoValoresBom;
}

export interface IItemBom {
  codigo: string;
  descricao: string;
  categoria: CategoriaItem;
  quantidade: number;
  origem: string;
  // Sem código no CIGAM: não orçável até ser cadastrado.
  pendente: boolean;
  // Entrou por substituição manual na Seleção de kit.
  substituto?: boolean;
  // Vários tipos de projeto: tipo (Aquisição, Locação…) a que o item pertence.
  tipoProjeto?: string;
}

export interface IAlertaBom {
  nivel: 'erro' | 'aviso';
  origem: string;
  mensagem: string;
}

export interface IResultadoBom {
  itens: IItemBom[];
  porPonto: Array<{ ponto: IPontoKit; itens: IItemBom[]; alteracoes?: IAlteracaoAplicada[] }>;
  alertas: IAlertaBom[];
  totais: {
    pontos: number;
    camerasVideo: number;
    camerasOcr: number;
    leitoras: number;
  };
}

// ------------------------------------------------------------
// Valores iniciais
// ------------------------------------------------------------

let contador = 0;

export const novoPonto = (tipo: TipoPonto, indice: number, kit?: string): IPontoKit => {
  contador++;
  const nomeTipo = (TIPOS_PONTO.find(t => t.tipo === tipo) || { nome: tipo }).nome;
  return {
    id: `p${Date.now().toString(36)}${contador}`,
    nome: `${nomeTipo} ${indice}`,
    tipo,
    ...(kit && kit !== tipo ? { kit } : {}),
    quantidade: 1,
    camerasVideo: tipo === 'torre' || tipo === 'box' || tipo === 'mini' ? 2 : 0,
    camerasOcr: 0,
    faixasPorOcr: 1,
    modeloVideo: idCamera(CAMERA_VIDEO_PADRAO),
    modeloOcr: idCamera(CAMERA_OCR_PADRAO),
    switchId: idSwitch(SWITCH_PADRAO),
    comunicacaoBidirecional: false,
    pontoAlto: tipo === 'torre' || tipo === 'mini',
    safeCity: true,
    smartDetect: false,
    faceDetect: false,
    safeWay: false,
    usaWAccess: true,
    portaVidro: false,
    controladorPorta: CONTROLADORES_PORTA[0].codigo,
    catracas: tipo === 'catraca' ? 1 : 0,
    catracasPne: 0
  };
};

export const softwaresPadrao = (): ISoftwaresKit => ({
  vms: 'safeCity',
  smartDetect: false,
  faceDetect: false,
  digifortServidores: 1,
  ipx: false,
  ipxPacotes: 1,
  ipxIntegracao: false,
  waccessCadastros: 0,
  waccessCanais: 0,
  bridgefy: softwaresBridgefyVazio()
});

export const selecaoVazia = (): ISelecaoKit => ({
  versao: 1,
  pontos: [],
  softwares: softwaresPadrao()
});

// ------------------------------------------------------------
// Auxiliares
// ------------------------------------------------------------

const inteiro = (valor: number, minimo = 0): number =>
  Math.max(minimo, Math.floor(Number(valor) || 0));

// Procura pelo id (código, ou modelo quando não há código) e, em
// seguida, pelo modelo: seleções gravadas antes de o equipamento
// receber o código CIGAM continuam encontrando o mesmo modelo.
export const cameraVideo = (id: string): ICameraCatalogo =>
  CAMERAS_VIDEO.find(c => idCamera(c) === id) || CAMERAS_VIDEO.find(c => c.modelo === id) || CAMERA_VIDEO_PADRAO;

export const cameraOcr = (id: string): ICameraCatalogo =>
  CAMERAS_OCR.find(c => idCamera(c) === id) || CAMERAS_OCR.find(c => c.modelo === id) || CAMERA_OCR_PADRAO;

export const switchDe = (id: string): ISwitchCatalogo =>
  SWITCHES.find(s => idSwitch(s) === id) || SWITCHES.find(s => s.modelo === id) || SWITCH_PADRAO;

class Lista {
  public readonly itens: IItemBom[] = [];
  public constructor(private readonly origem: string) {}

  public adicionar(chave: ChaveItem | string, quantidade: number): void {
    const base = ITENS[chave];
    if (!base) {
      // Chave sem cadastro (ex.: item removido do catálogo): entra
      // como pendente, para não sumir da lista sem aviso.
      this.livre('', `Item não cadastrado no catálogo (${chave})`, 'Infraestrutura', quantidade);
      return;
    }
    this.livre(base.codigo, base.descricao, base.categoria, quantidade);
  }

  public livre(codigo: string, descricao: string, categoria: CategoriaItem, quantidade: number): void {
    if (!(quantidade > 0)) {
      return;
    }
    const existente = this.itens.find(i => i.codigo === codigo && i.descricao === descricao);
    if (existente) {
      existente.quantidade += quantidade;
      return;
    }
    this.itens.push({ codigo, descricao, categoria, quantidade, origem: this.origem, pendente: !codigo });
  }
}

// ------------------------------------------------------------
// Kit-base: linhas da composição (aba Kits)
// ------------------------------------------------------------

export interface IContextoComposicao {
  camerasVideo: number;
  camerasOcr: number;
  comunicacaoBidirecional: boolean;
  portaVidro: boolean;
  usaWAccess: boolean;
}

export const fatorRegra = (
  componente: IComponenteKit,
  contexto: IContextoComposicao
): number => {
  const total = contexto.camerasVideo + contexto.camerasOcr;
  switch (componente.regra) {
    case 'porCamera': return total;
    case 'porCameraVideo': return contexto.camerasVideo;
    case 'porCameraOcr': return contexto.camerasOcr;
    case 'porCameraAlemPrimeira': return Math.max(0, total - 1);
    default: return 1;
  }
};

export const condicaoAtendida = (
  componente: IComponenteKit,
  contexto: IContextoComposicao
): boolean => {
  switch (componente.condicao) {
    case 'comunicacaoBidirecional': return contexto.comunicacaoBidirecional;
    case 'portaVidro': return contexto.portaVidro;
    case 'comWAccess': return contexto.usaWAccess;
    default: return true;
  }
};

// Kit configurado sem composição gravada usa a do seu modelo.
export const composicaoDoKit = (
  kit: string,
  opcoes?: IOpcoesMontagem,
  modelo?: string
): IComponenteKit[] =>
  (opcoes && opcoes.composicoes && opcoes.composicoes[kit]) ||
  COMPOSICAO_KITS[kit] ||
  (modelo ? (opcoes && opcoes.composicoes && opcoes.composicoes[modelo]) || COMPOSICAO_KITS[modelo] : undefined) ||
  [];

const aplicarComposicao = (
  lista: Lista,
  ponto: IPontoKit,
  contexto: IContextoComposicao,
  opcoes: IOpcoesMontagem | undefined,
  avisar: (mensagem: string) => void
): void => {
  const chave = chaveKitDoPonto(ponto);
  const info = infoKit(chave, ponto.tipo);
  if (ponto.kit && !infoKit(ponto.kit)) {
    avisar(`O kit escolhido (${ponto.kit}) não existe mais no catálogo: usado o kit padrão do modelo.`);
  } else if (info && !info.ativo) {
    avisar(`O kit "${info.nome}" está desativado na aba Kits.`);
  }
  composicaoDoKit(chave, opcoes, ponto.tipo).forEach(componente => {
    if (!condicaoAtendida(componente, contexto)) {
      return;
    }
    const quantidade = (Number(componente.quantidade) || 0) * fatorRegra(componente, contexto);
    const item = ITENS[componente.chaveItem];
    if (quantidade > 0 && item && item.ativo === false) {
      avisar(`O kit usa "${item.descricao}", que está desativado no catálogo de kits.`);
    }
    lista.adicionar(componente.chaveItem, quantidade);
  });
};

// ------------------------------------------------------------
// Ponto Bridgefy (Torre, Box, Mini)
// ------------------------------------------------------------

const montarBridgefy = (
  ponto: IPontoKit,
  softwares: ISoftwaresKit,
  alertas: IAlertaBom[],
  opcoes?: IOpcoesMontagem
): IItemBom[] => {

  const tipo = ponto.tipo as EstruturaBridgefy;
  const chaveKit = chaveKitDoPonto(ponto);
  const estrutura = parametrosDoKit(chaveKit, tipo);
  const lista = new Lista(ponto.nome);
  const avisar = (nivel: 'erro' | 'aviso', mensagem: string): void => {
    alertas.push({ nivel, origem: ponto.nome, mensagem });
  };

  const nV = inteiro(ponto.camerasVideo);
  const nO = estrutura.aceitaOcr ? inteiro(ponto.camerasOcr) : 0;
  const total = nV + nO;
  const faixas = inteiro(ponto.faixasPorOcr, 1);
  const camVideo = cameraVideo(ponto.modeloVideo);
  const camOcr = cameraOcr(ponto.modeloOcr);
  const sw = switchDe(ponto.switchId);

  // ---- validações
  if (total === 0) {
    avisar('erro', 'Informe ao menos 1 câmera.');
  }
  if (total > estrutura.maxCameras) {
    avisar('erro', `${estrutura.nome} comporta até ${estrutura.maxCameras} câmeras (informadas: ${total}).`);
  }
  if (!estrutura.aceitaOcr && inteiro(ponto.camerasOcr) > 0) {
    avisar('erro', chaveKit === 'box' ? 'O Box não comporta câmera OCR/LPR (tamanho). Use Torre ou Mini.' : `${estrutura.nome} não comporta câmera OCR/LPR (parâmetro do kit na aba Kits).`);
  }
  if (ponto.safeWay && nO === 0) {
    avisar('erro', 'Safe Way marcado sem câmera OCR/LPR: informe as câmeras de leitura de placas.');
  }
  if (!ponto.safeWay && nO > 0) {
    avisar('aviso', 'Há câmeras OCR/LPR sem o Safe Way marcado: as licenças por faixa entram mesmo assim.');
  }
  if (nV > 0 && !ponto.safeCity && !ponto.faceDetect && softwares.vms === 'safeCity') {
    avisar('aviso', 'Câmeras de vídeo sem solução marcada (Safe City ou Face Detect): nenhuma licença de vídeo entra.');
  }
  if (ponto.faceDetect && nV > 0 && ponto.pontoAlto && !camVideo.zoomOptico) {
    avisar('aviso', `Face Detect em ponto alto: ${camVideo.modelo} não tem zoom óptico (necessário em ~90% dos casos).`);
  }
  if (nV > 0 && !camVideo.codigo) {
    avisar('aviso', `${camVideo.modelo}: ${camVideo.observacao || 'sem código CIGAM'}.`);
  }
  if (nO > 0 && faixas > 4 && camOcr.codigo === CAMERA_OCR_PADRAO.codigo) {
    avisar('aviso', 'A VIP 94180 monitora até 4 pistas.');
  }

  if (sw.poe) {
    const consumo = (nV * camVideo.consumoW + nO * camOcr.consumoW) * MARGEM_POE;
    if (consumo > sw.orcamentoW) {
      avisar('erro', `Orçamento PoE insuficiente: ${consumo.toFixed(1)} W necessários (com margem de 25%) e o ${sw.modelo.split(' —')[0]} entrega ${sw.orcamentoW} W.`);
    }
    if (total > sw.portasPoe) {
      avisar('erro', `O switch tem ${sw.portasPoe} portas PoE para ${total} câmeras.`);
    }
    if (tipo !== 'torre') {
      avisar('aviso', `Com switch PoE as fontes das câmeras saem. Confirmar a alimentação da sinalização (${estrutura.sinalizacao}).`);
    }
  }

  // ---- câmeras
  if (nV > 0) {
    lista.livre(camVideo.codigo, `Câmera ${camVideo.modelo}`, 'Câmera', nV);
  }
  if (nO > 0) {
    lista.livre(camOcr.codigo, `Câmera OCR/LPR ${camOcr.modelo}`, 'Câmera', nO);
  }

  // ---- switch e fontes
  lista.livre(sw.codigo, `Switch ${sw.modelo}`, 'Equipamento', 1);

  const fontes =
    sw.poe
      ? (tipo === 'torre' ? 1 : 0)              // só a do giroled
      : total + (tipo === 'torre' ? 1 : 0);     // Torre: +1 do giroled
  lista.adicionar('fonte12v35', fontes);

  // ---- kit-base (composição da aba Kits): estrutura, suportes,
  // serviços, adesivos e opcionais (ex.: comunicação bidirecional).
  aplicarComposicao(
    lista,
    ponto,
    {
      camerasVideo: nV,
      camerasOcr: nO,
      comunicacaoBidirecional: tipo === 'torre' && ponto.comunicacaoBidirecional,
      portaVidro: false,
      usaWAccess: false
    },
    opcoes,
    mensagem => avisar('aviso', mensagem)
  );

  // ---- licenças por câmera
  if (softwares.vms === 'safeCity' && ponto.safeCity) {
    lista.adicionar('licencaSafeCity', nV);
  }
  if (ponto.faceDetect) {
    lista.adicionar('licencaFaceDetect', nV);
  }
  // Safe Way: por FAIXA monitorada (mínimo 1 por câmera OCR).
  lista.adicionar('licencaSafeWay', nO * faixas);

  return lista.itens;
};

// ------------------------------------------------------------
// Pontos de porta
// ------------------------------------------------------------

const montarPorta = (
  ponto: IPontoKit,
  alertas: IAlertaBom[],
  opcoes?: IOpcoesMontagem
): IItemBom[] => {

  const lista = new Lista(ponto.nome);
  const controlador =
    CONTROLADORES_PORTA.find(c => c.codigo === ponto.controladorPorta) || CONTROLADORES_PORTA[0];

  lista.livre(controlador.codigo, `Controlador de acesso facial ${controlador.modelo}`, 'Equipamento', 1);

  // Kit-base da porta (composição da aba Kits). Serviço de
  // instalação, cabo UTP e licença de leitora entram só com W-Access.
  aplicarComposicao(
    lista,
    ponto,
    {
      camerasVideo: 0,
      camerasOcr: 0,
      comunicacaoBidirecional: false,
      portaVidro: ponto.portaVidro,
      usaWAccess: ponto.usaWAccess
    },
    opcoes,
    mensagem => alertas.push({ nivel: 'aviso', origem: ponto.nome, mensagem })
  );

  if (!ponto.usaWAccess) {
    alertas.push({ nivel: 'aviso', origem: ponto.nome, mensagem: 'Ponto sem W-Access: serviço de instalação e cabo UTP não entram (regra da planilha). Confirmar.' });
  }

  return lista.itens;
};

// ------------------------------------------------------------
// Ponto de catraca (pedestal)
// ------------------------------------------------------------

const montarCatraca = (
  ponto: IPontoKit,
  alertas: IAlertaBom[]
): IItemBom[] => {

  const lista = new Lista(ponto.nome);
  const comuns = inteiro(ponto.catracas);
  const pne = inteiro(ponto.catracasPne);
  const total = comuns + pne;

  if (total === 0) {
    alertas.push({ nivel: 'erro', origem: ponto.nome, mensagem: 'Informe ao menos 1 catraca.' });
  }

  // Entrada e saída: 2 leitoras por catraca (a CAP3100 já traz as 2;
  // a PNE leva 2 controladores SS 3532 MF W + 2 suportes SC 3000).
  const leitoras = 2 * total;

  if (leitoras > SWITCH_CATRACA.portasPoe) {
    alertas.push({ nivel: 'aviso', origem: ponto.nome, mensagem: `${leitoras} leitoras para as ${SWITCH_CATRACA.portasPoe} portas PoE do S1110F-P — rever o switch do ponto.` });
  }

  lista.adicionar('catracaCap3100', comuns);
  lista.adicionar('catracaPne', pne);
  lista.adicionar('suporteSc3000', 2 * pne);
  lista.livre(CONTROLADOR_PNE.codigo, `Controlador de acesso facial ${CONTROLADOR_PNE.modelo}`, 'Equipamento', 2 * pne);

  lista.livre(SWITCH_CATRACA.codigo, `Switch ${SWITCH_CATRACA.modelo}`, 'Equipamento', 1);
  lista.adicionar('miniRack', 1);
  lista.adicionar('tomadaExterna', total);
  lista.adicionar('tomadaC3', 1);
  lista.adicionar('caixaDistribuicao', 1);
  lista.adicionar('disjuntor40', 1);
  lista.adicionar('cabo4Azul', 30);
  lista.adicionar('cabo4Preto', 30);
  lista.adicionar('cabo25Azul', 30);
  lista.adicionar('caboUtp', 30 * leitoras);
  lista.adicionar('conectorRj45', 2 * leitoras);

  // 30 m de energia + 30 m de rede a cada 2 catracas = 20 barras de 3 m
  // (máx. 4 cabos UTP por eletroduto).
  const barras = Math.ceil(total / 2) * 20;
  const abracadeiras = 4 * barras;
  lista.adicionar('eletroduto34', barras);
  lista.adicionar('abracadeiraPvc34', abracadeiras);
  lista.adicionar('parafusoPhilips', abracadeiras);
  lista.adicionar('buchaPlastica', abracadeiras);

  lista.adicionar('servicoEletroduto', barras);
  lista.adicionar('servicoCatraca', total);
  lista.adicionar('servicoLeitora', leitoras);

  if (ponto.usaWAccess) {
    lista.adicionar('waccessLeitora', leitoras);
  }

  return lista.itens;
};

// ------------------------------------------------------------
// Digifort: base de 8 câmeras POR SERVIDOR + packs
// ------------------------------------------------------------

export const packsDigifort = (
  cameras: number,
  servidores: number
): Array<{ chave: ChaveItem; quantidade: number }> => {

  const s = inteiro(servidores, 1);
  const resultado: Record<string, number> = {};

  for (let i = 0; i < s; i++) {
    // Divide as câmeras entre os servidores (o primeiro leva a sobra).
    const doServidor = Math.floor(cameras / s) + (i < cameras % s ? 1 : 0);
    let faltam = Math.max(0, doServidor - CAMERAS_BASE_DIGIFORT);

    // Menor pack que cobre o que falta; se nenhum cobre, o maior.
    while (faltam > 0) {
      const cobrem = PACKS_DIGIFORT.filter(p => p.cameras >= faltam);
      const pack =
        cobrem.length > 0
          ? cobrem[cobrem.length - 1]
          : PACKS_DIGIFORT[0];
      resultado[pack.chave] = (resultado[pack.chave] || 0) + 1;
      faltam -= pack.cameras;
    }
  }

  return [
    { chave: 'digifortBase8' as ChaveItem, quantidade: s },
    ...PACKS_DIGIFORT
      .filter(p => resultado[p.chave])
      .map(p => ({ chave: p.chave, quantidade: resultado[p.chave] }))
  ];
};

// Seleções gravadas antes das soluções por ponto: completa os campos.
export const normalizarSelecao = (selecao: ISelecaoKit): ISelecaoKit => {
  const informado = { ...softwaresPadrao(), ...(selecao.softwares || {}) };
  const sw = { ...informado, bridgefy: normalizarSoftwaresBridgefy(informado.bridgefy) };
  return {
    ...selecao,
    softwares: sw,
    pontos: (selecao.pontos || []).map(p => {
      const base = novoPonto(p.tipo, 0);
      const completo = { ...base, ...p };
      const p2 = p as Partial<IPontoKit>;
      return {
        ...completo,
        safeCity: p2.safeCity !== undefined ? p2.safeCity : true,
        smartDetect: p2.smartDetect !== undefined ? p2.smartDetect : sw.smartDetect,
        faceDetect: p2.faceDetect !== undefined ? p2.faceDetect : sw.faceDetect,
        safeWay: p2.safeWay !== undefined ? p2.safeWay : (p.camerasOcr || 0) > 0
      };
    })
  };
};

// ------------------------------------------------------------
// Servidor da central: câmeras dos pontos e avaliação do seletor
// ------------------------------------------------------------

// V = câmeras de vídeo × pontos iguais; L = câmeras LPR × pontos
// iguais; porteiros = itens do porteiro (comunicação bidirecional)
// que os kits colocam nos pontos.
export const contarCamerasServidor = (selecaoEntrada: ISelecaoKit): IContagemCameras => {
  const selecao = normalizarSelecao(selecaoEntrada);
  const modelos: Record<string, { modelo: string; mp?: number; quantidade: number }> = {};
  let video = 0;
  let lpr = 0;
  let porteiros = 0;

  selecao.pontos.filter(p => ehBridgefy(p.tipo)).forEach(p => {
    const qtd = inteiro(p.quantidade, 1);
    const nV = inteiro(p.camerasVideo);
    const nO = (parametrosDoPonto(p) || ESTRUTURAS[p.tipo as EstruturaBridgefy]).aceitaOcr ? inteiro(p.camerasOcr) : 0;
    video += nV * qtd;
    lpr += nO * qtd;
    if (nV > 0) {
      const cam = cameraVideo(p.modeloVideo);
      const atual = modelos[cam.modelo] || { modelo: cam.modelo, mp: cam.resolucaoMp, quantidade: 0 };
      atual.quantidade += nV * qtd;
      modelos[cam.modelo] = atual;
    }
    const contexto: IContextoComposicao = {
      camerasVideo: nV,
      camerasOcr: nO,
      comunicacaoBidirecional: p.comunicacaoBidirecional,
      portaVidro: p.portaVidro,
      usaWAccess: p.usaWAccess
    };
    composicaoDoKit(chaveKitDoPonto(p), undefined, p.tipo)
      .filter(c => c.chaveItem === 'porteiroHikvision' && condicaoAtendida(c, contexto))
      .forEach(c => { porteiros += (Number(c.quantidade) || 0) * fatorRegra(c, contexto) * qtd; });
  });

  return { video, lpr, porteiros, modelosVideo: Object.keys(modelos).map(k => modelos[k]) };
};

export const avaliarServidorDoProjeto = (
  selecaoEntrada: ISelecaoKit,
  finalidade: FinalidadeServidor
): IAvaliacaoServidor => {
  const selecao = normalizarSelecao(selecaoEntrada);
  return avaliarServidor({
    finalidade,
    vms: selecao.softwares.vms,
    ipx: selecao.softwares.ipx,
    estado: selecao.servidores ? selecao.servidores[finalidade] : undefined,
    contagem: contarCamerasServidor(selecao)
  });
};

// Licença do Digifort pelo código do fabricante (DGFEN…).
const chaveLicencaDgfen = (codigo: string): string | undefined =>
  Object.keys(ITENS).filter(chave => chave.indexOf('digifort') === 0 && ITENS[chave].descricao.indexOf(codigo) >= 0)[0];

// Nome do kit cadastrado (base) + adicionais, para exibição.
export const kitsAplicados = (ponto: IPontoKit): string[] => {
  if (!ehBridgefy(ponto.tipo)) {
    return [nomeKitDoPonto(ponto)];
  }

  const nV = inteiro(ponto.camerasVideo);
  const parametros = parametrosDoKit(chaveKitDoPonto(ponto), ponto.tipo);
  const nO = parametros.aceitaOcr ? inteiro(ponto.camerasOcr) : 0;

  // Kit configurado na aba Kits: o nome dele, sem os kits prontos.
  if (chaveKitDoPonto(ponto) !== ponto.tipo) {
    return [nomeKitDoPonto(ponto)];
  }

  const bases: Record<EstruturaBridgefy, Array<{ v: number; o: number; nome: string }>> = {
    torre: [
      { v: 2, o: 1, nome: 'Torre Bridgefy c/ 1 OCR + 2 VMS' },
      { v: 2, o: 0, nome: 'Torre Bridgefy Safe City' },
      { v: 0, o: 1, nome: 'Torre Bridgefy Safe Way' }
    ],
    box: [{ v: 2, o: 0, nome: 'Bridgefy Box' }],
    mini: [
      { v: 1, o: 1, nome: 'Bridgefy Mini c/ 1 OCR + 1 VMS' },
      { v: 2, o: 0, nome: 'Bridgefy Mini c/ 2 VMS' },
      { v: 0, o: 1, nome: 'Bridgefy Mini c/ 1 OCR' }
    ]
  };

  const base = bases[ponto.tipo].find(b => b.v <= nV && b.o <= nO);
  if (!base) {
    return [`${parametros.nome} (sob medida)`];
  }

  const extras: string[] = [];
  if (nV - base.v > 0) {
    extras.push(`+${nV - base.v} câm. adicional vídeo`);
  }
  if (nO - base.o > 0) {
    extras.push(`+${nO - base.o} câm. adicional OCR/LPR`);
  }
  return [base.nome, ...extras];
};

// ------------------------------------------------------------
// Alterações manuais (substituir / cancelar item do kit)
// ------------------------------------------------------------

let contadorAlteracao = 0;

export const novoIdAlteracao = (): string => {
  contadorAlteracao++;
  return `a${Date.now().toString(36)}${contadorAlteracao}`;
};

// O mesmo item: pelo código CIGAM; sem código, pela descrição.
export const mesmoItem = (a: { codigo: string; descricao: string }, b: { codigo: string; descricao: string }): boolean =>
  a.codigo ? a.codigo === b.codigo : !b.codigo && a.descricao === b.descricao;

export const alteracaoAtiva = (a: IAlteracaoItemKit): boolean => !a.desfeita;

// Aplica, na ordem em que foram feitas, as alterações ativas sobre
// os itens de UM ponto (quantidades de um ponto, antes de × iguais).
// Alteração cujo item já não está no kit (a configuração mudou)
// não é aplicada e vira aviso — não some sem explicação.
export const aplicarAlteracoes = (
  ponto: IPontoKit,
  itensEntrada: IItemBom[],
  alertas: IAlertaBom[]
): { itens: IItemBom[]; alteracoes: IAlteracaoAplicada[] } => {

  const itens = itensEntrada.map(i => ({ ...i }));
  const alteracoes: IAlteracaoAplicada[] = [];

  (ponto.alteracoes || []).forEach(alteracao => {
    if (!alteracaoAtiva(alteracao)) {
      alteracoes.push({ alteracao, situacao: 'desfeita', quantidadeRemovida: 0, quantidadeAdicionada: 0 });
      return;
    }

    const indice = itens.findIndex(i => !i.substituto && mesmoItem(alteracao.removido, i));
    if (indice < 0) {
      alertas.push({
        nivel: 'aviso',
        origem: ponto.nome,
        mensagem: `${alteracao.acao === 'substituir' ? 'Substituição' : 'Cancelamento'} de “${alteracao.removido.descricao}” não aplicada: o item não está mais no kit deste ponto (a configuração mudou). Desfaça ou refaça a alteração.`
      });
      alteracoes.push({ alteracao, situacao: 'naoAplicada', quantidadeRemovida: 0, quantidadeAdicionada: 0 });
      return;
    }

    const removido = itens[indice];
    itens.splice(indice, 1);

    let quantidadeAdicionada = 0;
    if (alteracao.acao === 'substituir' && alteracao.adicionado) {
      const novo = alteracao.adicionado;
      quantidadeAdicionada = alteracao.quantidadePorPonto !== undefined && alteracao.quantidadePorPonto !== null
        ? inteiro(alteracao.quantidadePorPonto)
        : removido.quantidade;
      if (quantidadeAdicionada > 0) {
        const existente = itens.find(i => mesmoItem(novo, i));
        if (existente) {
          existente.quantidade += quantidadeAdicionada;
          existente.substituto = true;
        } else {
          itens.push({
            codigo: novo.codigo,
            descricao: novo.descricao,
            categoria: novo.categoria,
            quantidade: quantidadeAdicionada,
            origem: ponto.nome,
            pendente: !novo.codigo,
            substituto: true
          });
        }
      }
    }

    alteracoes.push({ alteracao, situacao: 'aplicada', quantidadeRemovida: removido.quantidade, quantidadeAdicionada });
  });

  return { itens, alteracoes };
};

// Itens que podem entrar no lugar de outro: catálogo da aba Kits
// (ativos), câmeras, switches e controladores — com a descrição
// igual à que o montador usa, para somar com linhas iguais.
export const catalogoParaSubstituicao = (): IRefItemBom[] => {
  const lista: IRefItemBom[] = [];
  const incluir = (ref: IRefItemBom): void => {
    if (!ref.descricao || lista.some(r => mesmoItem(ref, r) && r.descricao === ref.descricao)) {
      return;
    }
    lista.push(ref);
  };
  CAMERAS_VIDEO.forEach(c => incluir({ codigo: c.codigo, descricao: `Câmera ${c.modelo}`, categoria: 'Câmera' }));
  CAMERAS_OCR.forEach(c => incluir({ codigo: c.codigo, descricao: `Câmera OCR/LPR ${c.modelo}`, categoria: 'Câmera' }));
  SWITCHES.forEach(sw => incluir({ codigo: sw.codigo, descricao: `Switch ${sw.modelo}`, categoria: 'Equipamento' }));
  CONTROLADORES_PORTA.concat([CONTROLADOR_PNE]).forEach(c =>
    incluir({ codigo: c.codigo, descricao: `Controlador de acesso facial ${c.modelo}`, categoria: 'Equipamento' }));
  Object.keys(ITENS).forEach(chave => {
    const item = ITENS[chave];
    if (item.ativo !== false) {
      incluir({ codigo: item.codigo, descricao: item.descricao, categoria: item.categoria });
    }
  });
  return lista.sort((a, b) => a.descricao.localeCompare(b.descricao));
};

// Histórico de todas as alterações do projeto (mais recentes primeiro).
export const historicoAlteracoes = (resultado: IResultadoBom): IRegistroAlteracaoBom[] => {
  const linhas: IRegistroAlteracaoBom[] = [];
  resultado.porPonto.forEach(grupo => {
    (grupo.alteracoes || []).forEach(a => linhas.push({
      ...a,
      pontoId: grupo.ponto.id,
      pontoNome: grupo.ponto.nome,
      kit: nomeKitDoPonto(grupo.ponto)
    }));
  });
  const momento = (r: IRegistroAlteracaoBom): string =>
    r.alteracao.desfeita ? r.alteracao.desfeita.em : r.alteracao.em;
  return linhas.sort((a, b) => momento(b).localeCompare(momento(a)));
};

// ------------------------------------------------------------
// Montagem completa
// ------------------------------------------------------------

export const montarBom = (
  selecaoEntrada: ISelecaoKit,
  opcoes?: IOpcoesMontagem
): IResultadoBom => {

  const alertas: IAlertaBom[] = [];
  const porPonto: IResultadoBom['porPonto'] = [];
  const selecao = normalizarSelecao(selecaoEntrada);
  const softwares = selecao.softwares;

  let camerasVideo = 0;
  let camerasOcr = 0;
  let leitoras = 0;
  let pontosAcesso = 0;
  let pontos = 0;

  selecao.pontos.forEach(ponto => {

    const qtd = inteiro(ponto.quantidade, 1);

    const itensGerados =
      ehBridgefy(ponto.tipo)
        ? montarBridgefy(ponto, softwares, alertas, opcoes)
        : ponto.tipo === 'catraca'
          ? montarCatraca(ponto, alertas)
          : montarPorta(ponto, alertas, opcoes);

    // Trocas e cancelamentos feitos à mão na Seleção de kit.
    const { itens: itensUm, alteracoes } = aplicarAlteracoes(ponto, itensGerados, alertas);

    porPonto.push({
      ponto,
      itens: itensUm.map(i => ({ ...i, quantidade: i.quantidade * qtd })),
      alteracoes: alteracoes.map(a => ({
        ...a,
        quantidadeRemovida: a.quantidadeRemovida * qtd,
        quantidadeAdicionada: a.quantidadeAdicionada * qtd
      }))
    });

    pontos += qtd;

    if (ehBridgefy(ponto.tipo)) {
      camerasVideo += inteiro(ponto.camerasVideo) * qtd;
      camerasOcr += ((parametrosDoPonto(ponto) || ESTRUTURAS[ponto.tipo]).aceitaOcr ? inteiro(ponto.camerasOcr) : 0) * qtd;
    } else {
      pontosAcesso += qtd;
      leitoras += (ponto.tipo === 'catraca' ? 2 * (inteiro(ponto.catracas) + inteiro(ponto.catracasPne)) : 1) * qtd;
    }
  });

  // ---- softwares do projeto
  const projeto = new Lista('Softwares do projeto');

  // ---- servidores da central (gravação e analítico): seletor de
  // servidor. As licenças de VMS (Digifort, Milestone) vêm daqui —
  // não há mais cálculo pela contagem de câmeras (evita licença em dobro).
  const central = new Lista('Servidores da central');
  FINALIDADES.forEach(finalidade => {
    const av = avaliarServidorDoProjeto(selecao, finalidade);
    const origem = TITULO_FINALIDADE[finalidade];
    if (av.status === 'naoSeAplica' || av.status === 'nuvem' || av.status === 'semCameras') {
      return;
    }
    if (av.status === 'concluido' || av.status === 'revisar') {
      av.itens.forEach(item => {
        if (item.chaveItem && item.chaveItem.indexOf('dgfen:') === 0) {
          const chave = chaveLicencaDgfen(item.descricao);
          if (chave) {
            central.adicionar(chave, item.quantidade);
          } else {
            central.livre('', `Digifort Enterprise — ${item.descricao} (código a levantar)`, 'Licença', item.quantidade);
          }
        } else if (item.chaveItem) {
          central.adicionar(item.chaveItem, item.quantidade);
        } else {
          central.livre(item.codigo, item.descricao, item.categoria, item.quantidade);
        }
      });
      av.alertas
        .filter(a => a.nivel !== 'info')
        .forEach(a => alertas.push({ nivel: a.nivel === 'bloqueio' ? 'erro' : 'aviso', origem, mensagem: a.texto }));
      if (av.status === 'revisar') {
        alertas.push({ nivel: 'aviso', origem, mensagem: av.mensagem });
      }
      return;
    }
    alertas.push({
      nivel: 'erro',
      origem,
      mensagem: av.status === 'pendente'
        ? `Seleção pendente: ${(av.alertas.filter(a => a.nivel === 'bloqueio')[0] || { texto: av.mensagem }).texto}`
        : finalidade === 'gravacao'
          ? 'Conclua a seleção do servidor: é ela que gera o servidor e as licenças do VMS.'
          : 'Conclua a seleção do servidor de analítico.'
    });
  });

  if (softwares.ipx) {
    if (softwares.vms !== 'digifort') {
      alertas.push({ nivel: 'erro', origem: 'IPX Analytics', mensagem: 'O IPX roda sobre o Digifort: selecione o Digifort como VMS.' });
    }
    projeto.adicionar('ipxAnalytics', camerasVideo * inteiro(softwares.ipxPacotes, 1));
    if (softwares.ipxIntegracao) {
      projeto.adicionar('ipxIntegracao', 1);
    }
  }

  if (pontosAcesso > 0 && selecao.pontos.some(p => !ehBridgefy(p.tipo) && p.usaWAccess)) {
    const cadastros = inteiro(softwares.waccessCadastros);
    const canais = inteiro(softwares.waccessCanais);
    if (cadastros === 0) {
      alertas.push({ nivel: 'aviso', origem: 'W-Access', mensagem: 'Informe o número de cadastros de face (1 licença a cada 1000).' });
    }
    if (canais === 0) {
      alertas.push({ nivel: 'aviso', origem: 'W-Access', mensagem: 'Informe os canais de visualização (1 licença a cada 2 conexões).' });
    }
    projeto.adicionar('waccess1000', Math.ceil(cadastros / 1000));
    projeto.adicionar('waccess2Conexoes', Math.ceil(canais / 2));
    alertas.push({ nivel: 'aviso', origem: 'W-Access', mensagem: 'O licenciamento varia conforme a cotação da Invenzi — confirmar neste projeto.' });
  }

  // Softwares Bridgefy do projeto (Data, GO, Ela Segura).
  const bridgefy = itensSoftwaresBridgefy(softwares.bridgefy);
  bridgefy.itens.forEach(i => projeto.livre(i.codigo, i.descricao, 'Licença', i.quantidade));
  bridgefy.alertas.forEach(a => alertas.push(a));

  if (selecao.pontos.some(p => ehBridgefy(p.tipo) && p.faceDetect)) {
    alertas.push({ nivel: 'aviso', origem: 'Face Detect', mensagem: 'Licença ainda cadastrada como "Smart Face" no CIGAM — código a levantar.' });
  }

  if (softwares.vms === 'safeCity' && selecao.pontos.length > 0) {
    // v1: licença de 30 dias para os dois canais.
    alertas.push({ nivel: 'aviso', origem: 'Safe City', mensagem: 'Licença de 30 dias (3300990057) usada nos dois canais nesta versão.' });
  }

  if (projeto.itens.length > 0) {
    porPonto.push({ ponto: { ...novoPonto('torre', 0), id: 'softwares', nome: 'Softwares do projeto', quantidade: 1 }, itens: projeto.itens });
  }

  if (central.itens.length > 0) {
    porPonto.push({ ponto: { ...novoPonto('torre', 0), id: 'servidores', nome: 'Servidores da central', quantidade: 1 }, itens: central.itens });
  }

  // ---- consolidação (mesmo código + descrição)
  const consolidado: IItemBom[] = [];

  porPonto.forEach(grupo => {
    grupo.itens.forEach(i => {
      const existente = consolidado.find(c => c.codigo === i.codigo && c.descricao === i.descricao);
      if (existente) {
        existente.quantidade += i.quantidade;
        existente.substituto = existente.substituto || i.substituto;
        if (existente.origem.indexOf(i.origem) < 0) {
          existente.origem = `${existente.origem}; ${i.origem}`;
        }
      } else {
        consolidado.push({ ...i });
      }
    });
  });

  const ordemCategoria: CategoriaItem[] = ['Estrutura', 'Câmera', 'Equipamento', 'Infraestrutura', 'Licença', 'Serviço', 'Identificação'];
  consolidado.sort((a, b) =>
    ordemCategoria.indexOf(a.categoria) - ordemCategoria.indexOf(b.categoria) ||
    a.descricao.localeCompare(b.descricao));

  if (consolidado.some(i => i.pendente)) {
    alertas.push({ nivel: 'aviso', origem: 'CIGAM', mensagem: 'Há itens sem código no CIGAM (marcados como pendentes): não são orçáveis até o cadastro.' });
  }

  return {
    itens: consolidado,
    porPonto,
    alertas,
    totais: { pontos, camerasVideo, camerasOcr, leitoras }
  };
};

// CSV (separador ;) para levar a lista à planilha/CIGAM.
export const csvDoBom = (resultado: IResultadoBom): string => {
  const linhas = [['Código', 'Descrição', 'Categoria', 'Quantidade', 'Origem', 'Pendente']];
  resultado.itens.forEach(i => linhas.push([
    i.codigo, i.descricao, i.categoria, String(i.quantidade), i.origem, i.pendente ? 'Sim' : ''
  ]));
  return linhas
    .map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'))
    .join('\r\n');
};
