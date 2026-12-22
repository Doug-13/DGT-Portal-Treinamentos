/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import PainelPropriedadesFluxo from './PainelPropriedadesFluxo';

import { IFluxoMetadado } from '../../models/Fluxo';

import { IConfigElemento, configPadraoElemento } from '../../services/fluxo/bpmn/bpmnConversao';

// ============================================================
// Colunas nesta etapa: Obrigatória / Editável / Somente leitura /
// Não exibir — inclusive partindo do campo "Somente leitura".
// ============================================================

const COLUNAS = [
  { chave: 'n', rotulo: 'Nº', tipo: 'numero' as const, obrigatoria: true },
  { chave: 'item', rotulo: 'Item verificado', tipo: 'texto' as const, obrigatoria: true },
  { chave: 'resultado', rotulo: 'Resultado', tipo: 'lista' as const, opcoes: ['C', 'NC'], obrigatoria: true },
  { chave: 'evidencia', rotulo: 'Evidência', tipo: 'texto' as const }
];

const METADADOS: IFluxoMetadado[] = [{ chave: 'checklist', rotulo: 'Checklist', tipo: 'tabela', colunas: COLUNAS }];

let ultima: IConfigElemento | undefined;

const Teste: React.FC<{ somenteLeitura: boolean }> = ({ somenteLeitura }) => {
  const [config, setConfig] = React.useState<IConfigElemento>({
    ...configPadraoElemento('tarefaHumana'),
    campos: [{ chave: 'checklist', rotulo: 'Checklist', tipo: 'tabela', obrigatorio: false, somenteLeitura: somenteLeitura || undefined, colunas: COLUNAS }]
  });
  return (
    <PainelPropriedadesFluxo
      secao="campos"
      selecionado={{ id: 'a1', tipoBpmn: 'bpmn:UserTask', nome: 'Auditoria', conexao: false }}
      tipo="tarefaHumana"
      editavel={true}
      configElemento={config}
      onAlterarElemento={novo => { ultima = novo; setConfig(novo); }}
      onAlterarTransicao={() => undefined}
      resultadosDisponiveis={[]}
      metadados={METADADOS}
      onRenomear={() => undefined}
      saidas={[]}
      onAlterarSaida={() => undefined}
      onDefinirPadraoSaida={() => undefined}
      onRenomearSaida={() => undefined}
      onSelecionarSaida={() => undefined}
    />
  );
};

let raiz: HTMLDivElement;
beforeEach(() => { raiz = document.createElement('div'); document.body.appendChild(raiz); ultima = undefined; });
afterEach(() => { ReactDOM.unmountComponentAtNode(raiz); raiz.remove(); });

const abrir = (somenteLeitura: boolean): void => {
  act(() => { ReactDOM.render(<Teste somenteLeitura={somenteLeitura} />, raiz); });
  act(() => { (raiz.querySelector('button[aria-label="Configurar as colunas de Checklist nesta etapa"]') as HTMLButtonElement).click(); });
};

const escolher = (rotulo: string, valor: string): void => {
  const select = raiz.querySelector(`select[aria-label="Coluna ${rotulo} nesta etapa"]`) as HTMLSelectElement;
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    setter.call(select, valor);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

const opcoes = (rotulo: string): string[] =>
  Array.from((raiz.querySelector(`select[aria-label="Coluna ${rotulo} nesta etapa"]`) as HTMLSelectElement).options).map(o => o.textContent || '');

describe('Colunas nesta etapa (editor)', () => {
  it('oferece as quatro opções e grava só o que muda do padrão', () => {
    abrir(false);
    expect(opcoes('Resultado')).toEqual(['Obrigatória', 'Editável', 'Somente leitura', 'Não exibir']);
    escolher('Nº', 'leitura');
    escolher('Resultado', 'editavel');
    escolher('Evidência', 'obrigatoria');
    expect(ultima && ultima.campos[0].modoColunas).toEqual({ n: 'leitura', resultado: 'opcional', evidencia: 'obrigatoria' });
  });

  it('campo "Somente leitura": liberar uma coluna deixa o campo Opcional e as outras só leitura', () => {
    abrir(true);
    expect(opcoes('Resultado')).toEqual(['Obrigatória', 'Editável', 'Somente leitura', 'Não exibir']);
    escolher('Resultado', 'obrigatoria');
    const campo = ultima ? ultima.campos[0] : undefined;
    expect(campo && campo.somenteLeitura).toBeUndefined();
    expect(campo && campo.modoColunas).toEqual({ n: 'leitura', item: 'leitura', evidencia: 'leitura' });
    escolher('Evidência', 'editavel');
    expect(ultima && ultima.campos[0].modoColunas).toEqual({ n: 'leitura', item: 'leitura' });
  });
});
