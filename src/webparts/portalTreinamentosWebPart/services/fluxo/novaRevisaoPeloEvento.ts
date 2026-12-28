import {
  IFluxoHistorico,
  IFluxoInstancia
} from '../../models/Fluxo';

import {
  interpretarRevisao
} from '../../utils/numeracaoRevisao';

// ------------------------------------------------------------
// EVENTO DE REVISÃO SOBRE UM DOCUMENTO VÁLIDO → NOVO REGISTRO
//
// Revisão SEM letra (Rev.00, Rev.01) é documento válido (publicado):
// nunca muda de número nem de status. Quando o fluxo chega num Evento
// de revisão e a revisão dele é válida, o evento abre um NOVO registro
// de revisão (ex.: Rev.01A) e o fluxo continua nele. O registro atual
// fica como está; o fluxo dele termina ali, com um passo no histórico
// apontando para a nova revisão.
//
// Revisão COM letra (rascunho: Rev.01A, Rev.01B) continua sendo
// renumerada no próprio registro (rodadas de elaboração, 01B → 01).
// ------------------------------------------------------------

// Rótulo de revisão válido e sem letra (documento válido).
export const revisaoValida = (rotulo: string | undefined): boolean => {
  const interpretado = interpretarRevisao(rotulo);
  return !!interpretado && !interpretado.sub;
};

// O evento deve abrir um novo registro (em vez de renumerar este)?
export const deveAbrirNovaRevisao = (
  rotuloGravado: string | undefined,
  rotuloNovo: string | undefined
): boolean =>
  !!rotuloNovo &&
  (rotuloGravado || '').trim().toLowerCase() !== rotuloNovo.trim().toLowerCase() &&
  revisaoValida(rotuloGravado);

const ACOES_EVENTO_REVISAO = ['novaRevisao', 'novaSubRevisao', 'proximaRevisao'];

const idPasso = (): string =>
  `hist-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;

export interface ISeparacaoNovaRevisao {
  // Continua o fluxo no novo registro.
  nova: IFluxoInstancia;
  // Fluxo do registro atual, encerrado no evento.
  anterior: IFluxoInstancia;
}

// Divide a instância (já depois do evento) em duas: a do registro atual,
// encerrada no evento, e a do novo registro, que segue no fluxo.
export const separarInstanciaNovaRevisao = (
  instancia: IFluxoInstancia,
  opcoes: { novoRevisaoId: string; rotuloAnterior: string; agora: string }
): ISeparacaoNovaRevisao => {
  const copia = (): IFluxoInstancia => JSON.parse(JSON.stringify(instancia)) as IFluxoInstancia;
  const historico = instancia.historico || [];
  // Passo do evento mais recente (o histórico vem do mais novo para o mais antigo).
  const indiceEvento = historico.findIndex(passo => passo.sistema && ACOES_EVENTO_REVISAO.indexOf(passo.acaoChave) >= 0);
  const evento: IFluxoHistorico | undefined = indiceEvento >= 0 ? historico[indiceEvento] : undefined;
  const rotuloNovo = instancia.revisao;

  const passo = (revisao: string, rotulo: string): IFluxoHistorico => ({
    id: idPasso(),
    data: opcoes.agora,
    elementoId: evento ? evento.elementoId : instancia.elementoAtualId,
    elementoNome: evento ? evento.elementoNome : 'Evento de revisão',
    acaoChave: 'abrirNovaRevisao',
    acaoRotulo: rotulo,
    resultado: 'concluido',
    executadoPorId: 'sistema',
    executadoPorNome: 'Sistema',
    sistema: true,
    revisao
  });

  const nova = copia();
  nova.revisaoId = opcoes.novoRevisaoId;
  nova.historico = [
    ...JSON.parse(JSON.stringify(indiceEvento >= 0 ? historico.slice(0, indiceEvento + 1) : historico.slice(0, 1))) as IFluxoHistorico[],
    passo(rotuloNovo, `Nova revisão ${rotuloNovo} aberta a partir da ${opcoes.rotuloAnterior} (documento válido, não alterado)`)
  ];
  nova.tarefas = (instancia.tarefas || []).filter(tarefa => tarefa.status === 'pendente');

  const anterior = copia();
  anterior.revisao = opcoes.rotuloAnterior;
  anterior.status = 'concluido';
  anterior.concluidoEm = opcoes.agora;
  if (evento) {
    anterior.elementoAtualId = evento.elementoId;
  }
  anterior.tarefas = (instancia.tarefas || []).filter(tarefa => tarefa.status !== 'pendente');
  anterior.historico = [
    passo(opcoes.rotuloAnterior, `Fluxo continua na nova revisão ${rotuloNovo}; a ${opcoes.rotuloAnterior} não foi alterada`),
    ...JSON.parse(JSON.stringify(indiceEvento >= 0 ? historico.slice(indiceEvento) : historico)) as IFluxoHistorico[]
  ].map(item => item.acaoChave === 'abrirNovaRevisao' ? item : { ...item, revisao: item.revisao === rotuloNovo ? opcoes.rotuloAnterior : item.revisao });

  return { nova, anterior };
};
