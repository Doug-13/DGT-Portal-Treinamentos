/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import PainelInstanciasMultiplas from './PainelInstanciasMultiplas';
import { IFluxoElemento, IFluxoInstancia, IFluxoTarefa } from '../../models/Fluxo';

// Painel das instâncias da atividade múltipla.

const elemento: IFluxoElemento = {
  id: 'executar', tipo: 'tarefaHumana', nome: 'Executar plano', responsaveis: [], acoes: [], posicao: { x: 0, y: 0, largura: 1, altura: 1 },
  multiplo: { tabela: 'plano', colunaResponsavel: 'quem', visao: 'todas' },
  campos: [{ chave: 'evidencia', rotulo: 'Evidência', tipo: 'texto', obrigatorio: true }]
};

const tarefa = (chave: string, responsavelId: string, nome: string, status: 'pendente' | 'concluida'): IFluxoTarefa => ({
  id: `t-${chave}`, elementoId: 'executar', elementoNome: 'Executar plano', responsaveis: [], status, criadaEm: '2026-12-22T10:00:00Z',
  instancia: { chave, rotulo: `${chave} · Ação`, linha: 0, responsavelId, responsavelNome: nome }
});

const instancia = {
  elementoAtualId: 'executar', status: 'emAndamento', historico: [], percorridos: [], transicoesPercorridas: [],
  valores: { '__multiplo.executar': JSON.stringify({ A1: { evidencia: 'POP revisado' } }) },
  tarefas: [tarefa('A1', 'ana', 'Ana', 'concluida'), tarefa('A2', 'beto', 'Beto', 'pendente'), tarefa('A3', 'ana', 'Ana', 'pendente')]
} as unknown as IFluxoInstancia;

let raiz: HTMLDivElement;
beforeEach(() => { raiz = document.createElement('div'); document.body.appendChild(raiz); });
afterEach(() => { ReactDOM.unmountComponentAtNode(raiz); raiz.remove(); });

describe('Painel da atividade múltipla', () => {
  it('mostra o progresso, as respostas e o botão Responder só nas instâncias do usuário', () => {
    let escolhida = '';
    act(() => {
      ReactDOM.render(<PainelInstanciasMultiplas elemento={elemento} instancia={instancia} minhas={['A3']} usuarioId="ana" onSelecionar={c => { escolhida = c; }} veTudo={false} />, raiz);
    });
    const texto = raiz.textContent || '';
    expect(texto).toContain('1 de 3 concluídas');
    expect(texto).toContain('Evidência: POP revisado');
    expect(raiz.querySelectorAll('[data-instancia]')).toHaveLength(3);
    const botoes = Array.from(raiz.querySelectorAll('button')).filter(b => b.textContent === 'Responder');
    expect(botoes).toHaveLength(1);
    act(() => { botoes[0].click(); });
    expect(escolhida).toBe('A3');
  });

  it('visão "só a sua" esconde as instâncias dos outros', () => {
    const propria = { ...elemento, multiplo: { tabela: 'plano', colunaResponsavel: 'quem', visao: 'propria' as const } };
    act(() => {
      ReactDOM.render(<PainelInstanciasMultiplas elemento={propria} instancia={instancia} minhas={['A3']} usuarioId="ana" onSelecionar={() => undefined} veTudo={false} />, raiz);
    });
    expect(Array.from(raiz.querySelectorAll('[data-instancia]')).map(el => el.getAttribute('data-instancia'))).toEqual(['A1', 'A3']);
  });
});
