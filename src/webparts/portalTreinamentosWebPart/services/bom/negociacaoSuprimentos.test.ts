import { ISelecaoKit, novoPonto, selecaoVazia } from './montadorBom';
import { gravarSelecaoDoTipo } from './partesTipoProjeto';
import { resultadoConsolidado } from './partesTipoProjeto';
import {
  alterarItemEmTodosOsPontos,
  pontosComItem,
  diferencasSuprimentos,
  gravarPrecosNegociados,
  marcarReferenciaSuprimentos,
  precoNegociado,
  resumoDiferencasSuprimentos,
  temNegociacao
} from './negociacaoSuprimentos';
import { papelDoElemento } from './fluxoBom';

const TIPOS = ['Aquisição', 'Locação 24 meses'];

const selecao = (qtdLocacao: number): ISelecaoKit =>
  gravarSelecaoDoTipo(
    gravarSelecaoDoTipo(undefined, 'Aquisição', TIPOS, { ...selecaoVazia(), pontos: [novoPonto('torre', 0)] }),
    'Locação 24 meses', TIPOS, { ...selecaoVazia(), pontos: [{ ...novoPonto('torre', 0), quantidade: qtdLocacao }] }
  );

describe('Negociação do Suprimentos', () => {
  it('sem referência não há alteração; com referência, nada mudou = sem alteração', () => {
    expect(diferencasSuprimentos(selecao(1), TIPOS).alterou).toBe(false);
    const ref = marcarReferenciaSuprimentos(selecao(1), TIPOS, 'Arquiteto', '2026-12-29T10:00:00Z');
    expect(temNegociacao(ref)).toBe(true);
    expect(diferencasSuprimentos(ref, TIPOS)).toEqual({ itens: [], precos: [], alterou: false });
  });

  it('preço negociado conta como alteração e não substitui o do CIGAM', () => {
    const ref = marcarReferenciaSuprimentos(selecao(1), TIPOS, 'Arquiteto');
    const comPreco = gravarPrecosNegociados(ref, { '3100050082': 80, '9999': undefined }, 'Supply');
    expect(precoNegociado(comPreco, '3100050082')).toBe(80);
    expect(precoNegociado(comPreco, '9999')).toBeUndefined();
    const dif = diferencasSuprimentos(comPreco, TIPOS);
    expect(dif.alterou).toBe(true);
    expect(dif.precos).toEqual([{ codigo: '3100050082', descricao: expect.any(String), antes: undefined, depois: 80 }]);
    // Mesmo valor de novo: mantém quem negociou e quando.
    const regravado = gravarPrecosNegociados(comPreco, { '3100050082': 80 }, 'Outro');
    expect((regravado.negociacao as NonNullable<ISelecaoKit['negociacao']>).precos['3100050082'].por).toBe('Supply');
  });

  it('troca de produto num ponto aparece por tipo de projeto', () => {
    const ref = marcarReferenciaSuprimentos(selecao(1), TIPOS, 'Arquiteto');
    const trocado = gravarSelecaoDoTipo(ref, 'Locação 24 meses', TIPOS, { ...selecaoVazia(), pontos: [{ ...novoPonto('torre', 0), quantidade: 2 }] });
    const dif = diferencasSuprimentos(trocado, TIPOS);
    expect(dif.alterou).toBe(true);
    expect(dif.itens.every(item => item.tipo === 'Locação 24 meses')).toBe(true);
    expect(dif.itens.some(item => item.depois === item.antes * 2)).toBe(true);
    expect(resumoDiferencasSuprimentos(dif, true)).toContain('[Locação 24 meses]');
    // Aprovado: vira a nova referência.
    expect(diferencasSuprimentos(marcarReferenciaSuprimentos(trocado, TIPOS, 'Arquiteto'), TIPOS).alterou).toBe(false);
  });

  it('troca pela Negociação de valores: vale em todos os pontos (de todos os tipos) que têm o item', () => {
    const base = marcarReferenciaSuprimentos(selecao(2), TIPOS, 'Arquiteto');
    const item = (resultadoConsolidado(base, TIPOS) as NonNullable<ReturnType<typeof resultadoConsolidado>>).itens.find(i => i.codigo && i.categoria === 'Câmera');
    expect(item).toBeDefined();
    if (!item) {
      return;
    }
    const pontos = pontosComItem(base, TIPOS, item);
    expect(pontos.map(p => p.tipo).sort()).toEqual(TIPOS.slice().sort());
    const { selecao: cancelada, pontos: n } = alterarItemEmTodosOsPontos(base, TIPOS, {
      acao: 'remover', removido: { codigo: item.codigo, descricao: item.descricao, categoria: item.categoria }, motivo: 'cliente já tem'
    }, 'Supply');
    expect(n).toBe(2);
    const depois = (resultadoConsolidado(cancelada, TIPOS) as NonNullable<ReturnType<typeof resultadoConsolidado>>).itens;
    expect(depois.some(i => i.codigo === item.codigo)).toBe(false);
    expect(diferencasSuprimentos(cancelada, TIPOS).itens.filter(d => d.codigo === item.codigo && d.depois === 0).length).toBe(2);
  });

  it('papéis: Suprimentos e a aprovação da Arquitetura; "Supply" não', () => {
    expect(papelDoElemento({ id: 'Activity_117645d', nome: 'Suprimentos', tipo: 'tarefaHumana' })).toBe('suprimentos');
    expect(papelDoElemento({ id: 'x', nome: 'Aprovar alterações do Suprimentos', tipo: 'tarefaHumana' })).toBe('aprovacaoSuprimentos');
    expect(papelDoElemento({ id: 'aprovacaoSuprimentos', nome: 'Qualquer', tipo: 'tarefaHumana' })).toBe('aprovacaoSuprimentos');
    expect(papelDoElemento({ id: 'Activity_09cfauk', nome: 'Supply', tipo: 'tarefaHumana' })).toBe('outra');
    expect(papelDoElemento({ id: 'g', nome: 'Suprimentos?', tipo: 'gateway' })).toBe('outra');
  });
});
