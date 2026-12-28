import { IFluxoMetadado } from '../../models/Fluxo';
import { calcularCardsCatalogo, conferirCardsCatalogo, formatarValorCard, normalizarCardsCatalogo, percentualComparado, ICardCatalogo } from './cardsCatalogo';
import { normalizarConfigCatalogo } from './catalogo';

const metadados = [
  { chave: 'vigenciaFim', rotulo: 'Fim da vigência', tipo: 'data' },
  {
    chave: 'itens', rotulo: 'Itens', tipo: 'tabela', colunas: [
      { chave: 'item', rotulo: 'Item', tipo: 'texto' },
      { chave: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' },
      { chave: 'valorUnitario', rotulo: 'Valor', tipo: 'numero' },
      { chave: 'atual', rotulo: 'Quantidade Atual', tipo: 'numero' },
      { chave: 'valorLinha', rotulo: 'Valor da linha', tipo: 'calculado', calculo: { a: 'quantidade', operacao: '*', b: 'valorUnitario' } }
    ]
  }
] as unknown as IFluxoMetadado[];

const cards: ICardCatalogo[] = normalizarCardsCatalogo([
  { id: 'total', rotulo: 'Valor total', calculo: 'somaProduto', campo: 'itens', colunaA: 'quantidade', colunaB: 'valorUnitario', formato: 'moeda' },
  { id: 'saldo', rotulo: 'Saldo', calculo: 'somaProduto', campo: 'itens', colunaA: 'atual', colunaASeVazia: 'quantidade', colunaB: 'valorUnitario', formato: 'moeda', compararCom: 'total', lista: true },
  { id: 'usado', rotulo: 'Usado', calculo: 'cards', cardA: 'total', operacao: '-', cardB: 'saldo', formato: 'moeda' },
  { id: 'pct', rotulo: '% disponível', calculo: 'cards', cardA: 'saldo', operacao: '/', cardB: 'total', formato: 'percentual' },
  { id: 'linhas', rotulo: 'Itens', calculo: 'contagem', campo: 'itens', formato: 'numero' },
  { id: 'calc', rotulo: 'Σ coluna calculada', calculo: 'somaColuna', campo: 'itens', colunaA: 'valorLinha', formato: 'moeda' },
  { id: 'fim', rotulo: 'Fim', calculo: 'campo', campo: 'vigenciaFim', formato: 'data' }
]);

const valores = {
  vigenciaFim: '2028-01-31',
  itens: JSON.stringify([
    { item: 'A', quantidade: '10', valorUnitario: '100', atual: '4' },
    { item: 'B', quantidade: '2', valorUnitario: '1.000,50' },
    {}
  ])
};

describe('Cards do catálogo', () => {
  it('calcula somas, "se vazia, usar", contas entre cards, contagem, calculadas e campo', () => {
    const r = calcularCardsCatalogo(cards, valores, metadados);
    expect(r.total.numero).toBe(3001);
    expect(r.saldo.numero).toBe(2401);
    expect(r.usado.numero).toBe(600);
    expect(r.pct.numero).toBeCloseTo(80.006, 2);
    expect(r.linhas.numero).toBe(2);
    expect(r.calc.numero).toBe(3001);
    expect(formatarValorCard(cards[0], r.total)).toBe('R$ 3.001,00');
    expect(formatarValorCard(cards[3], r.pct)).toBe('80%');
    expect(formatarValorCard(cards[6], r.fim)).toBe('31/01/2028');
    expect(percentualComparado(cards[1], r)).toBeCloseTo(80.006, 2);
  });

  it('confere a configuração e é mantida pelo normalizarConfigCatalogo', () => {
    expect(conferirCardsCatalogo(cards, metadados)).toEqual([]);
    const ruins = normalizarCardsCatalogo([{ id: 'x', rotulo: 'X', calculo: 'somaProduto', campo: 'vigenciaFim', formato: 'moeda' }, { id: 'y', calculo: 'cards', cardA: 'y', formato: 'numero' }]);
    const avisos = conferirCardsCatalogo(ruins, metadados).join(' | ');
    expect(avisos).toContain('precisa ser do tipo Tabela');
    expect(avisos).toContain('não pode usar ele mesmo');
    expect(normalizarConfigCatalogo({ cards } as never).cards).toHaveLength(7);
    expect(normalizarConfigCatalogo(undefined).cards).toBeUndefined();
  });

  it('conta circular entre cards não trava', () => {
    const ciclo = normalizarCardsCatalogo([
      { id: 'a', calculo: 'cards', cardA: 'b', cardB: 'b', formato: 'numero' },
      { id: 'b', calculo: 'cards', cardA: 'a', cardB: 'a', formato: 'numero' }
    ]);
    expect(isNaN(calcularCardsCatalogo(ciclo, {}).a.numero)).toBe(true);
  });
});
