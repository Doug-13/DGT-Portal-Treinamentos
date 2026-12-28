/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import TabelaCampoFluxo from './TabelaCampoFluxo';

import {
  IColunaTabela,
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  AnexosAmbienteService,
  IAnexoRegistro
} from '../../services/ambientes/AnexosAmbienteService';

import {
  linhasIndexadas
} from '../../services/ambientes/valoresIndexados';

import {
  adaptarValor
} from '../../services/fluxo/subprocesso/mapeamentoSubprocesso';

import {
  gravarValorArquivo,
  lerValorArquivo,
  nomeArquivoLivre
} from '../../services/fluxo/valorArquivo';

import {
  lerLinhasTabela,
  validarTabela
} from '../../services/fluxo/valoresTabela';

// ============================================================
// TESTES — coluna do tipo Arquivo (ex.: Evidências da auditoria)
// ============================================================

const COLUNAS: IColunaTabela[] = [
  { chave: 'item', rotulo: 'Nº do item', tipo: 'numero', obrigatoria: true },
  { chave: 'descricao', rotulo: 'Descrição', tipo: 'texto' },
  { chave: 'arquivo', rotulo: 'Arquivo', tipo: 'arquivo', obrigatoria: true }
];

const arquivo = (nome: string): string =>
  gravarValorArquivo({ nome, caminho: `/sites/p/${nome}`, url: `https://x/sites/p/${nome}?web=1` });

// SharePoint de mentira: o envio só termina quando o teste libera.
const criarServico = (iniciais: string[]): { servico: AnexosAmbienteService; nomes: string[]; liberar: () => void } => {
  const nomes = iniciais.slice();
  const esperando: Array<() => void> = [];
  const servico = {
    listar: async (): Promise<IAnexoRegistro[]> =>
      nomes.map(nome => ({ nome, caminho: `/sites/p/${nome}`, url: `https://x/sites/p/${nome}?web=1`, tamanho: 1, modificadoEm: '', modificadoPor: '' })),
    enviar: async (_pasta: string, enviado: File): Promise<void> => {
      await new Promise<void>(resolve => { esperando.push(resolve); });
      nomes.push(enviado.name);
    }
  };
  return { servico: servico as unknown as AnexosAmbienteService, nomes, liberar: () => esperando.splice(0).forEach(item => item()) };
};

const esperar = async (): Promise<void> => {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
};

describe('Coluna Arquivo', () => {

  let caixa: HTMLDivElement;
  let atual = '';

  const Tela: React.FC<{ inicial: string; servico?: AnexosAmbienteService; somenteLeitura?: boolean }> = props => {
    const [valor, setValor] = React.useState(props.inicial);
    atual = valor;
    return (
      <TabelaCampoFluxo
        id="t"
        rotulo="Evidências"
        colunas={COLUNAS}
        valor={valor}
        somenteLeitura={props.somenteLeitura}
        onAlterar={setValor}
        destinoArquivos={props.servico ? { servico: props.servico, pasta: '/p' } : undefined}
      />
    );
  };

  const escolher = (indice: number, nome: string): void => {
    const entrada = caixa.querySelectorAll('input[type="file"]')[indice] as HTMLInputElement;
    Object.defineProperty(entrada, 'files', { configurable: true, value: [new File(['x'], nome, { type: 'image/png' })] });
    act(() => { entrada.dispatchEvent(new Event('change', { bubbles: true })); });
  };

  const digitar = (rotulo: string, texto: string): void => {
    const entrada = caixa.querySelector(`input[aria-label="${rotulo}"]`) as HTMLInputElement;
    const definir = (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') as PropertyDescriptor).set as (valor: string) => void;
    act(() => { definir.call(entrada, texto); entrada.dispatchEvent(new Event('input', { bubbles: true })); });
  };

  beforeEach(() => { caixa = document.createElement('div'); document.body.appendChild(caixa); });
  afterEach(() => { ReactDOM.unmountComponentAtNode(caixa); caixa.remove(); });

  it('envia na linha e mostra o link', async () => {
    const sp = criarServico([]);
    act(() => { ReactDOM.render(<Tela inicial='[{"item":"7"},{"item":"10"}]' servico={sp.servico} />, caixa); });
    escolher(1, 'planilha.xlsx');
    await esperar();
    sp.liberar();
    await esperar();
    const linhas = lerLinhasTabela(atual);
    expect(linhas[0].arquivo).toBeUndefined();
    expect((lerValorArquivo(linhas[1].arquivo) || { nome: '' }).nome).toBe('planilha.xlsx');
    const link = caixa.querySelector('a') as HTMLAnchorElement;
    expect(link.href).toBe('https://x/sites/p/planilha.xlsx?web=1');
    expect(link.target).toBe('_blank');
  });

  it('nome repetido na pasta é numerado, sem sobrescrever', async () => {
    const sp = criarServico(['image.png']);
    act(() => { ReactDOM.render(<Tela inicial='[{"item":"7"}]' servico={sp.servico} />, caixa); });
    escolher(0, 'image.png');
    await esperar();
    sp.liberar();
    await esperar();
    expect(sp.nomes).toEqual(['image.png', 'image (2).png']);
    expect((lerValorArquivo(lerLinhasTabela(atual)[0].arquivo) || { nome: '' }).nome).toBe('image (2).png');
  });

  it('o que foi digitado durante o envio não se perde e a linha não pode ser removida', async () => {
    const sp = criarServico([]);
    act(() => { ReactDOM.render(<Tela inicial='[{"item":"7"}]' servico={sp.servico} />, caixa); });
    escolher(0, 'a.png');
    await esperar();
    const remover = caixa.querySelector('button[aria-label="Remover a linha 1"]') as HTMLButtonElement;
    expect(remover.disabled).toBe(true);
    digitar('Descrição, linha 1', 'digitado durante o envio');
    sp.liberar();
    await esperar();
    const linha = lerLinhasTabela(atual)[0];
    expect(linha.descricao).toBe('digitado durante o envio');
    expect((lerValorArquivo(linha.arquivo) || { nome: '' }).nome).toBe('a.png');
    expect(remover.disabled).toBe(false);
  });

  it('só leitura: link para abrir, sem botão de envio', () => {
    act(() => { ReactDOM.render(<Tela inicial={JSON.stringify([{ item: '7', arquivo: arquivo('a.png') }])} somenteLeitura={true} />, caixa); });
    expect((caixa.querySelector('a') as HTMLAnchorElement).textContent).toContain('a.png');
    expect(caixa.querySelector('input[type="file"]')).toBeNull();
  });

  it('regras: obrigatória, valor inválido, nome livre, índice e subprocesso', () => {
    expect(validarTabela('Evidências', COLUNAS, '[{"item":"7"}]', false)).toEqual(['Evidências, linha 1: preencha "Arquivo".']);
    expect(validarTabela('Evidências', COLUNAS, '[{"item":"7","arquivo":"texto solto"}]', false).length).toBe(1);
    expect(validarTabela('Evidências', COLUNAS, JSON.stringify([{ item: '7', arquivo: arquivo('a.png') }]), false)).toEqual([]);

    expect(nomeArquivoLivre('a.png', [])).toBe('a.png');
    expect(nomeArquivoLivre('A.png', ['a.png', 'a (2).png'])).toBe('A (3).png');
    const longo = nomeArquivoLivre(`${'x'.repeat(130)}.png`, []);
    expect(longo.length).toBe(120);
    expect(longo.substring(116)).toBe('.png');

    const tabela: IFluxoMetadado = { chave: 'evid', rotulo: 'Evidências', tipo: 'tabela', colunas: COLUNAS } as IFluxoMetadado;
    const indexadas = linhasIndexadas([tabela], { evid: JSON.stringify([{ item: '7', arquivo: arquivo('a.png') }]) });
    expect(indexadas.filter(item => item.coluna === 'arquivo').map(item => item.texto)).toEqual(['a.png']);

    expect(adaptarValor(arquivo('a.png'), { chave: 'x', rotulo: 'X', tipo: 'arquivo' } as IFluxoMetadado)).toBe(arquivo('a.png'));
    expect(adaptarValor(arquivo('a.png'), { chave: 'x', rotulo: 'X', tipo: 'texto' } as IFluxoMetadado)).toBe('a.png — https://x/sites/p/a.png?web=1');
  });
});
