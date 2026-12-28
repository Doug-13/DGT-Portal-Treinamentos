/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import EditorScript, {
  IIntegracaoOpcao
} from './EditorScript';

import {
  IConfigScript
} from '../../services/fluxo/scriptFluxo';

let raiz: HTMLDivElement;

beforeEach(() => {
  raiz = document.createElement('div');
  document.body.appendChild(raiz);
});

afterEach(() => {
  ReactDOM.unmountComponentAtNode(raiz);
  raiz.remove();
});

const esperar = async (): Promise<void> => {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
};

const integracoes: IIntegracaoOpcao[] = [
  { nome: 'CIGAM--OPORTUNIDADE-NEW', descricao: 'Webhook MAAX', ativa: true },
  { nome: 'CLICKSIGN', descricao: 'Assinatura', ativa: true }
];

describe('Editor do script: integrações liberadas', () => {

  it('lista as integrações cadastradas e libera a escolhida na tarefa', async () => {
    let config: IConfigScript = { codigo: 'return {};', camposSaida: [] };
    const render = (): void => {
      ReactDOM.render(
        <EditorScript
          config={config}
          editavel={true}
          nomeTarefa="Criar oportunidade"
          metadados={[]}
          carregarIntegracoes={async () => integracoes}
          onAlterar={novo => { config = novo; render(); }}
        />,
        raiz
      );
    };
    act(() => { render(); });
    await esperar();

    const caixa = raiz.querySelector('input[aria-label="Liberar integração CIGAM--OPORTUNIDADE-NEW"]') as HTMLInputElement;
    expect(caixa).toBeTruthy();
    expect(raiz.querySelector('input[aria-label="Liberar integração CLICKSIGN"]')).toBeTruthy();
    expect(raiz.textContent).toContain("await DGT.integracao('NOME'");

    act(() => { caixa.click(); });
    expect(config.integracoes).toEqual(['CIGAM--OPORTUNIDADE-NEW']);
    expect(raiz.textContent).toContain('Usar exemplo (integração)');

    act(() => { (raiz.querySelector('input[aria-label="Liberar integração CIGAM--OPORTUNIDADE-NEW"]') as HTMLInputElement).click(); });
    expect(config.integracoes).toEqual([]);
  });

  it('campo marcado que não existe mais aparece para desmarcar', async () => {
    let config: IConfigScript = { codigo: 'return {};', camposSaida: ['aInformacaoDocumentada'] };
    const render = (): void => {
      ReactDOM.render(
        <EditorScript
          config={config}
          editavel={true}
          nomeTarefa="Script"
          metadados={[{ chave: 'informacaoDocumentada', rotulo: 'Informação documentada', tipo: 'tabela', colunas: [] }]}
          carregarIntegracoes={async () => []}
          onAlterar={novo => { config = novo; render(); }}
        />,
        raiz
      );
    };
    act(() => { render(); });
    await esperar();
    expect(raiz.textContent).toContain('não existe nos metadados');
    act(() => { (raiz.querySelector('input[aria-label="Desmarcar aInformacaoDocumentada, que não existe mais"]') as HTMLInputElement).click(); });
    expect(config.camposSaida).toEqual([]);
    expect(raiz.textContent).not.toContain('não existe nos metadados');
  });

  it('sem acesso à lista: o campo vira texto livre, em maiúsculas', async () => {
    let config: IConfigScript = { codigo: 'return {};', camposSaida: [] };
    act(() => {
      ReactDOM.render(
        <EditorScript
          config={config}
          editavel={true}
          nomeTarefa="Criar oportunidade"
          metadados={[]}
          carregarIntegracoes={async () => { throw new Error('sem permissão'); }}
          onAlterar={novo => { config = novo; }}
        />,
        raiz
      );
    });
    await esperar();
    const campo = raiz.querySelector('input[aria-label="Integrações liberadas"]') as HTMLInputElement;
    expect(campo).toBeTruthy();
    expect(raiz.textContent).toContain('Não foi possível listar as integrações (sem permissão)');
    // React controla o valor: dispara o evento de alteração nativo.
    const definir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    act(() => {
      if (definir && definir.set) { definir.set.call(campo, 'cigam--oportunidade-new, clicksign'); }
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(config.integracoes).toEqual(['CIGAM--OPORTUNIDADE-NEW', 'CLICKSIGN']);
  });
});
