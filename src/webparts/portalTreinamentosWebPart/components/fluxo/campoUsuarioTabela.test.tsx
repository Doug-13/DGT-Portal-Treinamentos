/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import CampoUsuarioFluxo from './CampoUsuarioFluxo';

// ============================================================
// Usuário dentro de tabela: a lista abre flutuando (portal no body,
// position fixed) para não ser cortada pela rolagem da tabela.
// ============================================================

const USUARIOS = [
  { id: 'u1', nome: 'Vaneska Weber', email: 'vaneska@dgt.com.br' },
  { id: 'u2', nome: 'Ana Souza', email: 'ana@dgt.com.br' }
];

let raiz: HTMLDivElement;
beforeEach(() => { raiz = document.createElement('div'); raiz.style.overflowX = 'auto'; document.body.appendChild(raiz); });
afterEach(() => { ReactDOM.unmountComponentAtNode(raiz); raiz.remove(); });

describe('Campo de usuário na tabela', () => {
  it('lista flutuante fora da tabela e escolha funciona', () => {
    let valor = '';
    act(() => {
      ReactDOM.render(<CampoUsuarioFluxo id="c" valor="" usuarios={USUARIOS} listaFlutuante={true} onAlterar={novo => { valor = novo; }} />, raiz);
    });
    const entrada = raiz.querySelector('input') as HTMLInputElement;
    act(() => { entrada.focus(); entrada.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); });
    const lista = document.body.querySelector('ul[role="listbox"]') as HTMLUListElement;
    expect(lista).toBeTruthy();
    expect(raiz.contains(lista)).toBe(false);
    expect(lista.style.position).toBe('fixed');
    const opcao = Array.from(lista.querySelectorAll('li[role="option"]')).find(li => (li.textContent || '').indexOf('Vaneska') >= 0) as HTMLLIElement;
    act(() => { opcao.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(valor).toContain('Vaneska Weber');
  });

  it('sem listaFlutuante a lista continua dentro do campo', () => {
    act(() => {
      ReactDOM.render(<CampoUsuarioFluxo id="c" valor="" usuarios={USUARIOS} onAlterar={() => undefined} />, raiz);
    });
    const entrada = raiz.querySelector('input') as HTMLInputElement;
    act(() => { entrada.focus(); entrada.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); });
    const lista = raiz.querySelector('ul[role="listbox"]') as HTMLUListElement;
    expect(lista).toBeTruthy();
    expect(lista.style.position).toBe('absolute');
  });
});
