/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

import CardsCatalogo from './CardsCatalogo';
import PainelCatalogo from './PainelCatalogo';

import {
  IAmbienteRegistro
} from '../../../models/Ambiente';

import {
  IFluxoMetadado
} from '../../../models/Fluxo';

import {
  CONFIG_CATALOGO_PADRAO
} from '../../../services/ambientes/catalogo';

// ============================================================
// TESTE DA TELA — apresentação catálogo (cards e painel)
// ============================================================

const metadados: IFluxoMetadado[] = [
  { chave: 'municipio', rotulo: 'Município', tipo: 'texto' },
  { chave: 'vigenciaFim', rotulo: 'Fim da vigência', tipo: 'data' }
];

const valores = {
  municipio: 'Novo Hamburgo',
  vigenciaFim: '2020-01-31',
  itens: JSON.stringify([
    { item: 'Locação Câmera OCR', quantidade: '20', valorUnitario: '802' },
    { item: 'Firewall', quantidade: '1', valorUnitario: '1500' }
  ]),
  adesoes: JSON.stringify([{ orgao: 'Canoas', item: 'Firewall', quantidade: '1' }])
};

const registro: IAmbienteRegistro = {
  id: 'r1', ambienteId: 'a1', codigo: 'ATA-2026-0001', titulo: 'Ata RP 469/2024 — Novo Hamburgo', descricao: '',
  areaId: '', areaNome: '', solicitanteId: 'u1', solicitanteNome: 'Ana', situacao: 'emAndamento', etapaAtual: 'Ata vigente', etapaAtualId: 'vigente',
  valores, prazoEtapa: '', criadoEm: '2026-12-17T11:00:00Z', concluidoEm: ''
};

let raiz: HTMLDivElement;
beforeEach(() => { raiz = document.createElement('div'); document.body.appendChild(raiz); });
afterEach(() => { ReactDOM.unmountComponentAtNode(raiz); raiz.remove(); });

describe('Apresentação catálogo', () => {

  it('card mostra etapa do fluxo, campos escolhidos, saldo e alertas; clicar abre o registro', () => {
    const abertos: string[] = [];
    act(() => {
      ReactDOM.render(
        <CardsCatalogo
          registros={[registro]}
          config={CONFIG_CATALOGO_PADRAO}
          metadados={metadados}
          colunas={['codigo', 'titulo', 'campo:municipio', 'campo:vigenciaFim']}
          onAbrir={item => abertos.push(item.id)}
        />,
        raiz
      );
    });
    const texto = raiz.textContent || '';
    expect(texto).toContain('ATA-2026-0001');
    expect(texto).toContain('Etapa: Ata vigente');
    expect(texto).toContain('Município');
    expect(texto).toContain('Novo Hamburgo');
    expect(texto).toContain('31/01/2020');
    expect(texto).toContain('Saldo R$ 16.040,00');
    expect(texto).toContain('de R$ 17.540,00');
    expect(texto).toContain('Vigência encerrada em 31/01/2020');
    expect(texto).toContain('1 item(ns) sem saldo');
    act(() => { (raiz.querySelector('button') as HTMLButtonElement).click(); });
    expect(abertos).toEqual(['r1']);
  });

  it('painel do registro sem cards mostra os totais padrão e não mostra a tabela de itens', () => {
    act(() => {
      ReactDOM.render(<PainelCatalogo config={CONFIG_CATALOGO_PADRAO} valores={valores} />, raiz);
    });
    const texto = raiz.textContent || '';
    expect(texto).toContain('Usado em adesões');
    expect(texto).toContain('R$ 1.500,00');
    expect(raiz.querySelector('table')).toBeNull();
  });

  it('painel do registro mostra os cards configurados', () => {
    const config = {
      ...CONFIG_CATALOGO_PADRAO,
      cards: [
        { id: 'total', rotulo: 'Valor da ata', calculo: 'somaProduto' as const, campo: 'itens', colunaA: 'quantidade', colunaB: 'valorUnitario', formato: 'moeda' as const },
        { id: 'qtd', rotulo: 'Itens cadastrados', calculo: 'contagem' as const, campo: 'itens', formato: 'numero' as const, compararCom: 'total' }
      ]
    };
    act(() => {
      ReactDOM.render(<PainelCatalogo config={config} valores={valores} />, raiz);
    });
    const texto = raiz.textContent || '';
    expect(texto).toContain('Valor da ata');
    expect(texto).toContain('Itens cadastrados');
    expect(texto).not.toContain('Usado em adesões');
  });
});
