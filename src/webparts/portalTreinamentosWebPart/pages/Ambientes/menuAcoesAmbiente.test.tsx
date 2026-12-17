/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import MenuAcoesAmbiente from './MenuAcoesAmbiente';

// ============================================================
// TESTES — menu ⋮ da Visão geral do ambiente
// ============================================================

let raiz: HTMLDivElement;

beforeEach(() => {
  raiz = document.createElement('div');
  document.body.appendChild(raiz);
});

afterEach(() => {
  ReactDOM.unmountComponentAtNode(raiz);
  raiz.remove();
});

const botaoMenu = (): HTMLButtonElement => raiz.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement;
const itens = (): HTMLButtonElement[] => Array.prototype.slice.call(raiz.querySelectorAll('[role="menuitem"]'));
const clicar = (el: Element): void => { act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); };

describe('Menu ⋮ do ambiente', () => {

  it('começa fechado e abre com os itens na ordem', () => {
    act(() => {
      ReactDOM.render(<MenuAcoesAmbiente itens={[
        { rotulo: '⟳ Atualizar', aoEscolher: () => undefined },
        { rotulo: '▦ Personalizar telas', aoEscolher: () => undefined },
        { rotulo: '⚙ Configuração', aoEscolher: () => undefined }
      ]} />, raiz);
    });
    expect(itens()).toHaveLength(0);
    expect(botaoMenu().getAttribute('aria-expanded')).toBe('false');
    clicar(botaoMenu());
    expect(botaoMenu().getAttribute('aria-expanded')).toBe('true');
    expect(itens().map(i => i.textContent)).toEqual(['⟳ Atualizar', '▦ Personalizar telas', '⚙ Configuração']);
  });

  it('escolher um item chama a ação e fecha o menu', () => {
    const atualizar = jest.fn();
    act(() => { ReactDOM.render(<MenuAcoesAmbiente itens={[{ rotulo: '⟳ Atualizar', aoEscolher: atualizar }]} />, raiz); });
    clicar(botaoMenu());
    clicar(itens()[0]);
    expect(atualizar).toHaveBeenCalledTimes(1);
    expect(itens()).toHaveLength(0);
  });

  it('item desabilitado não dispara a ação', () => {
    const atualizar = jest.fn();
    act(() => { ReactDOM.render(<MenuAcoesAmbiente itens={[{ rotulo: '⟳ Atualizar', desabilitado: true, aoEscolher: atualizar }]} />, raiz); });
    clicar(botaoMenu());
    expect(itens()[0].disabled).toBe(true);
    clicar(itens()[0]);
    expect(atualizar).not.toHaveBeenCalled();
  });

  it('fecha com Esc e com clique fora', () => {
    act(() => { ReactDOM.render(<MenuAcoesAmbiente itens={[{ rotulo: '⟳ Atualizar', aoEscolher: () => undefined }]} />, raiz); });
    clicar(botaoMenu());
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(itens()).toHaveLength(0);
    clicar(botaoMenu());
    act(() => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(itens()).toHaveLength(0);
  });
});
