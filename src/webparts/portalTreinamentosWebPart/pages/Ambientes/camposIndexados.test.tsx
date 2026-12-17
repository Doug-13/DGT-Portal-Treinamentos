/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import CamposIndexadosAmbiente, {
  IServicoCamposIndexados
} from './CamposIndexadosAmbiente';

import {
  IRegistroIndexavel
} from '../../services/ambientes/AmbienteValoresService';

import {
  IFluxoMetadado
} from '../../models/Fluxo';

const metadados: IFluxoMetadado[] = [
  { chave: 'fornecedor', rotulo: 'Fornecedor', tipo: 'texto' },
  { chave: 'valor', rotulo: 'Valor', tipo: 'numero' },
  { chave: 'checklist', rotulo: 'Checklist', tipo: 'tabela', colunas: [{ chave: 'item', rotulo: 'Item', tipo: 'texto' }] },
  { chave: 'anexo', rotulo: 'Laudo', tipo: 'arquivo' }
];

const registros: IRegistroIndexavel[] = [
  { id: 'r1', ambienteId: 'a1', codigo: 'SOL-1', valores: { fornecedor: 'ACME' } },
  { id: 'r2', ambienteId: 'a1', codigo: 'SOL-2', valores: { valor: '10' } }
];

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

const servicoFalso = (existe: boolean): IServicoCamposIndexados & { chamadas: number } => {
  const servico = {
    chamadas: 0,
    verificar: async () => existe,
    reindexar: async (lista: unknown[], _m: unknown, aoProgredir?: (f: number, t: number) => void) => {
      servico.chamadas++;
      if (aoProgredir) { aoProgredir(lista.length, lista.length); }
      return { registros: lista.length, linhas: 2, erros: [] };
    }
  };
  return servico;
};

describe('Configuração do ambiente: valores dos campos para filtros e relatórios', () => {

  it('resume os campos gravados e regrava os registros (Administrador do Sistema)', async () => {
    const servico = servicoFalso(true);
    act(() => { ReactDOM.render(<CamposIndexadosAmbiente metadados={metadados} registros={registros} servico={servico} podeReindexar={true} />, raiz); });
    await esperar();
    expect(raiz.textContent).toContain('2 campo(s) com um valor por registro e 1 tabela(s) gravada(s) célula a célula (Checklist).');
    expect(raiz.textContent).toContain('Ficam só no registro: Laudo');
    const botao = Array.prototype.slice.call(raiz.querySelectorAll('button')).filter((b: HTMLButtonElement) => (b.textContent || '').indexOf('Reindexar registros (2)') >= 0)[0] as HTMLButtonElement;
    expect(botao).toBeTruthy();
    await act(async () => { botao.click(); await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(servico.chamadas).toBe(1);
    expect(raiz.textContent).toContain('2 registro(s) regravado(s), 2 valor(es) na tabela.');
  });

  it('sem a tabela: avisa que falta o script e não oferece reindexar', async () => {
    act(() => { ReactDOM.render(<CamposIndexadosAmbiente metadados={metadados} registros={registros} servico={servicoFalso(false)} podeReindexar={true} />, raiz); });
    await esperar();
    expect(raiz.textContent).toContain('ainda não existe');
    expect(raiz.textContent).not.toContain('Reindexar registros');
  });

  it('quem não é Administrador do Sistema não vê o botão', async () => {
    act(() => { ReactDOM.render(<CamposIndexadosAmbiente metadados={metadados} registros={registros} servico={servicoFalso(true)} podeReindexar={false} />, raiz); });
    await esperar();
    expect(raiz.textContent).not.toContain('Reindexar registros');
  });
});
