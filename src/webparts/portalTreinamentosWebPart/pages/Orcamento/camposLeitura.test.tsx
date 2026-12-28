/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import { IFluxoCampo } from '../../models/Fluxo';
import { CamposLeituraFluxo } from './PainelFluxoOrcamento';

// Etapa anterior / Fim: campos com o desenho da tela de preenchimento
// (rótulo em cima, caixa de campo, largura do metadado), sem edição.

let raiz: HTMLDivElement;
beforeEach(() => { raiz = document.createElement('div'); document.body.appendChild(raiz); });
afterEach(() => { ReactDOM.unmountComponentAtNode(raiz); raiz.remove(); });

const desenhar = (campos: IFluxoCampo[], valores: Record<string, string>): void => {
  act(() => { ReactDOM.render(<CamposLeituraFluxo campos={campos} valores={valores} />, raiz); });
};
const coluna = (chave: string): string => ((raiz.querySelector(`[data-campo="${chave}"]`) as HTMLElement).style.gridColumn || '');

describe('Campos somente leitura', () => {
  it('respeita a largura configurada (linha inteira, metade, 1/3) e não tem campos editáveis', () => {
    desenhar([
      { chave: 'secao', rotulo: 'Execução', tipo: 'titulo' },
      { chave: 'processo', rotulo: 'Processo auditado', tipo: 'texto', largura: 'inteira' },
      { chave: 'data', rotulo: 'Data da auditoria', tipo: 'data', largura: 'metade' },
      { chave: 'horario', rotulo: 'Horário', tipo: 'texto', largura: 'metade' },
      { chave: 'setor', rotulo: 'Setor', tipo: 'texto', largura: 'terco' }
    ] as IFluxoCampo[], { processo: 'Suporte – Atendimento de chamados', data: '2026-12-22', horario: '14:00 / 15:30' });
    expect(coluna('processo')).toMatch(/span 12/);
    expect(coluna('data')).toMatch(/span 6/);
    expect(coluna('setor')).toMatch(/span 4/);
    expect(raiz.textContent).toMatch(/EXECUÇÃO|Execução/);
    expect(raiz.textContent).toMatch(/Processo auditado.*Suporte – Atendimento de chamados/);
    expect(raiz.textContent).toMatch(/22\/12\/2026/);
    expect(raiz.querySelectorAll('input, textarea, select').length).toBe(0);
  });

  it('sem largura definida: layout automático, texto longo na linha inteira; regra de exibição vale', () => {
    desenhar([
      { chave: 'registro', rotulo: 'Registro da execução', tipo: 'textoLongo' },
      { chave: 'curto', rotulo: 'Curto', tipo: 'texto' },
      { chave: 'condicional', rotulo: 'Só com sim', tipo: 'texto', mostrarQuando: { campo: 'curto', valor: 'sim' } }
    ] as unknown as IFluxoCampo[], { registro: 'Verificados 5 chamados', curto: 'nao' });
    expect(coluna('registro')).toBe('1 / -1');
    expect(coluna('curto')).toBe('');
    expect(raiz.querySelector('[data-campo="condicional"]')).toBeNull();
    expect(raiz.textContent).toMatch(/Verificados 5 chamados/);
  });
});
