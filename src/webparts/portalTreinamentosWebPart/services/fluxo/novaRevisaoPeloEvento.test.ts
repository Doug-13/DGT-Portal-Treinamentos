import { IFluxoInstancia } from '../../models/Fluxo';
import {
  deveAbrirNovaRevisao,
  revisaoValida,
  separarInstanciaNovaRevisao
} from './novaRevisaoPeloEvento';

// Revisão sem letra = documento válido: o Evento de revisão abre um
// NOVO registro; rascunho (com letra) é renumerado no próprio registro.

describe('Evento de revisão sobre documento válido', () => {
  it('sem letra é válido; com letra é rascunho', () => {
    expect(revisaoValida('Rev.00')).toBe(true);
    expect(revisaoValida('Rev.12')).toBe(true);
    expect(revisaoValida('Rev.01A')).toBe(false);
    expect(revisaoValida('Atualização')).toBe(false);
  });

  it('abre novo registro só quando a gravada é válida e o número muda', () => {
    expect(deveAbrirNovaRevisao('Rev.00', 'Rev.01A')).toBe(true);
    expect(deveAbrirNovaRevisao('Rev.00', 'Rev.00A')).toBe(true);
    expect(deveAbrirNovaRevisao('Rev.01A', 'Rev.01B')).toBe(false);
    expect(deveAbrirNovaRevisao('Rev.01B', 'Rev.01')).toBe(false);
    expect(deveAbrirNovaRevisao('Rev.00', 'Rev.00')).toBe(false);
  });

  it('divide a instância: a nova segue no fluxo; a anterior fica encerrada no evento, com o número antigo', () => {
    const instancia = {
      revisaoId: 'r0', documentoId: 'd', revisao: 'Rev.01A', fluxoId: 'f', fluxoVersao: 1, status: 'emAndamento',
      elementoAtualId: 'elaborar', valores: { x: '1' }, percorridos: [], transicoesPercorridas: [],
      tarefas: [
        { id: 't1', elementoId: 'aprovar', elementoNome: 'Aprovar', status: 'concluida' },
        { id: 't2', elementoId: 'elaborar', elementoNome: 'Elaborar', status: 'pendente' }
      ],
      historico: [
        { id: 'h3', data: 'd3', elementoId: 'elaborar', elementoNome: 'Elaborar', acaoChave: 'chegada', acaoRotulo: 'Chegou', resultado: '', executadoPorId: 'sistema', executadoPorNome: 'Sistema', sistema: true, revisao: 'Rev.01A' },
        { id: 'h2', data: 'd2', elementoId: 'evento', elementoNome: 'Nova revisão', acaoChave: 'proximaRevisao', acaoRotulo: 'Rev.00 → Rev.01A', resultado: 'concluido', executadoPorId: 'sistema', executadoPorNome: 'Sistema', sistema: true, revisao: 'Rev.01A' },
        { id: 'h1', data: 'd1', elementoId: 'aprovar', elementoNome: 'Aprovar', acaoChave: 'aprovar', acaoRotulo: 'Aprovar', resultado: 'aprovado', executadoPorId: 'u', executadoPorNome: 'U', sistema: false, revisao: 'Rev.00' }
      ]
    } as unknown as IFluxoInstancia;

    const { nova, anterior } = separarInstanciaNovaRevisao(instancia, { novoRevisaoId: 'r1', rotuloAnterior: 'Rev.00', agora: 'agora' });

    expect(nova.revisaoId).toBe('r1');
    expect(nova.revisao).toBe('Rev.01A');
    expect(nova.status).toBe('emAndamento');
    expect(nova.tarefas.map(t => t.id)).toEqual(['t2']);
    expect(nova.historico.map(h => h.id).slice(0, 2)).toEqual(['h3', 'h2']);
    expect(nova.historico[2].acaoRotulo).toMatch(/Nova revisão Rev\.01A aberta a partir da Rev\.00/);
    expect(nova.valores).toEqual({ x: '1' });

    expect(anterior.revisaoId).toBe('r0');
    expect(anterior.revisao).toBe('Rev.00');
    expect(anterior.status).toBe('concluido');
    expect(anterior.elementoAtualId).toBe('evento');
    expect(anterior.tarefas.map(t => t.id)).toEqual(['t1']);
    expect(anterior.historico[0].acaoRotulo).toMatch(/continua na nova revisão Rev\.01A/);
    expect(anterior.historico.map(h => h.id).slice(1)).toEqual(['h2', 'h1']);
    expect(instancia.revisaoId).toBe('r0');
  });
});
