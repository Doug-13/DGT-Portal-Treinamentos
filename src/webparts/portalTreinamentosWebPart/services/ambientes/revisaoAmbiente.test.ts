import { controlaRevisao, layoutComRevisao, normalizarLayout, revisaoDoRegistro, REVISAO_INICIAL_REGISTRO } from './layoutAmbiente';
import { avisosFluxoAmbiente } from './compatibilidadeFluxoAmbiente';
import { IFluxoDefinicao } from '../../models/Fluxo';

describe('Ambientes com revisão dos registros', () => {
  it('liga e desliga a revisão no layout sem perder o resto', () => {
    const base = JSON.stringify({ versao: 1, visoes: [], colunas: ['codigo'], etapas: [], registro: {}, lista: {} });
    expect(controlaRevisao(base)).toBe(false);
    const ligado = layoutComRevisao(base, true);
    expect(controlaRevisao(ligado)).toBe(true);
    expect(JSON.parse(ligado).colunas).toEqual(['codigo']);
    expect(controlaRevisao(layoutComRevisao(ligado, false))).toBe(false);
    expect(controlaRevisao(layoutComRevisao('', true))).toBe(true);
  });

  it('normalizarLayout preserva a revisão', () => {
    const layout = normalizarLayout(JSON.parse(layoutComRevisao('', true)), undefined);
    expect(layout.revisao).toEqual({ ativa: true });
  });

  it('lê a revisão da instância ou dos valores', () => {
    expect(REVISAO_INICIAL_REGISTRO).toBe('Rev.00A');
    expect(revisaoDoRegistro({ valores: { __revisao: 'Rev.01' } })).toBe('Rev.01');
    expect(revisaoDoRegistro({ valores: {} }, 'Rev.02A')).toBe('Rev.02A');
    expect(revisaoDoRegistro({ valores: {} }, 'ATA-0001')).toBe('');
  });

  it('só avisa do evento de revisão quando o ambiente não controla revisão', () => {
    const definicao = { elementos: [{ id: 'e', tipo: 'eventoRevisao', nome: 'Fechar', tipoRevisao: 'fechar' }], transicoes: [] } as unknown as IFluxoDefinicao;
    expect(avisosFluxoAmbiente(definicao).length).toBe(1);
    expect(avisosFluxoAmbiente(definicao, true)).toEqual([]);
  });
});
