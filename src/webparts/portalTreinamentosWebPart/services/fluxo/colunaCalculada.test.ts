import { IColunaTabela } from '../../models/Fluxo';
import { aplicarCalculos, calcularCelula, conferirColunasCalculadas, descreverCalculo, formatarCelula, formatarTotalColuna, temLinhaTotal, validarTabela } from './valoresTabela';

const colunas: IColunaTabela[] = [
  { chave: 'item', rotulo: 'Item', tipo: 'texto' },
  { chave: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' },
  { chave: 'consumido', rotulo: 'Consumido', tipo: 'numero' },
  { chave: 'saldo', rotulo: 'Saldo', tipo: 'calculado', calculo: { a: 'quantidade', operacao: '-', b: 'consumido' } },
  { chave: 'valor', rotulo: 'Valor unitário', tipo: 'numero' },
  { chave: 'total', rotulo: 'Valor do saldo', tipo: 'calculado', calculo: { a: 'saldo', operacao: '*', b: 'valor' } },
  { chave: 'inicio', rotulo: 'Início', tipo: 'data' },
  { chave: 'fim', rotulo: 'Fim', tipo: 'data' },
  { chave: 'dias', rotulo: 'Dias', tipo: 'calculado', calculo: { a: 'fim', operacao: '-', b: 'inicio', casas: 0 } }
];

describe('Coluna calculada (tabela)', () => {
  it('calcula A − B, encadeia calculadas e subtrai datas em dias', () => {
    const linha = { item: 'Firewall', quantidade: '10', consumido: '3', valor: '1.500,50', inicio: '2026-12-01', fim: '2026-12-31' };
    expect(calcularCelula(colunas[3], linha, colunas)).toBe('7');
    expect(calcularCelula(colunas[5], linha, colunas)).toBe('10503.5');
    expect(calcularCelula(colunas[8], linha, colunas)).toBe('30');
  });

  it('fica vazia sem operando ou com divisão por zero', () => {
    // Soma/subtração: vazia vale 0; as duas vazias = vazio.
    expect(calcularCelula(colunas[3], { quantidade: '10' }, colunas)).toBe('10');
    expect(calcularCelula(colunas[3], {}, colunas)).toBe('');
    expect(calcularCelula(colunas[5], { valor: '10' }, colunas)).toBe('');
    const divisao: IColunaTabela = { chave: 'd', rotulo: 'D', tipo: 'calculado', calculo: { a: 'quantidade', operacao: '/', b: 'consumido' } };
    expect(calcularCelula(divisao, { quantidade: '10', consumido: '0' }, colunas.concat(divisao))).toBe('');
  });

  it('aplicarCalculos grava o resultado e remove o que ficou vazio', () => {
    const [linha] = aplicarCalculos([{ quantidade: '5', consumido: '2', saldo: '99' }], colunas);
    expect(linha.saldo).toBe('3');
    const [vazia] = aplicarCalculos([{ item: 'x', saldo: '99' }], colunas);
    expect(vazia.saldo).toBeUndefined();
  });

  it('formata, descreve e não exige preenchimento', () => {
    expect(formatarCelula(colunas[5], '10503.5')).toBe('10.503,5');
    expect(descreverCalculo(colunas[3], colunas)).toBe('Quantidade − Consumido');
    expect(validarTabela('Itens', colunas, JSON.stringify([{ item: 'A', saldo: 'x' }]), true)).toEqual([]);
  });

  it('confere a configuração', () => {
    expect(conferirColunasCalculadas(colunas)).toEqual([]);
    const ruins: IColunaTabela[] = [
      { chave: 'item', rotulo: 'Item', tipo: 'texto' },
      { chave: 'x', rotulo: 'X', tipo: 'calculado', calculo: { a: 'y', operacao: '-', b: 'item' } },
      { chave: 'y', rotulo: 'Y', tipo: 'calculado', calculo: { a: 'x', operacao: '+', b: 'x' } },
      { chave: 'z', rotulo: 'Z', tipo: 'calculado' }
    ];
    const erros = conferirColunasCalculadas(ruins).join(' | ');
    expect(erros).toContain('só pode usar colunas Número');
    expect(erros).toContain('circular');
    expect(erros).toContain('precisa das duas colunas');
  });
});

describe('Linha de total da tabela', () => {
  it('soma colunas Número e Calculado marcadas', () => {
    
    const cols: IColunaTabela[] = [
      { chave: 'item', rotulo: 'Item', tipo: 'texto', total: true },
      { chave: 'q', rotulo: 'Qtd', tipo: 'numero', total: true },
      { chave: 'v', rotulo: 'Valor', tipo: 'numero' },
      { chave: 't', rotulo: 'Total', tipo: 'calculado', total: true, calculo: { a: 'q', operacao: '*', b: 'v' } }
    ];
    const linhas = aplicarCalculos([{ item: 'A', q: '2', v: '1.000,50' }, { item: 'B', q: '3', v: '10' }, { item: 'C' }], cols);
    expect(temLinhaTotal(cols)).toBe(true);
    expect(formatarTotalColuna(cols[1], linhas)).toBe('5');
    expect(formatarTotalColuna(cols[3], linhas)).toBe('2.031');
    expect(formatarTotalColuna(cols[0], linhas)).toBe('');
    expect(formatarTotalColuna(cols[2], linhas)).toBe('');
    expect(temLinhaTotal([cols[0], cols[2]])).toBe(false);
  });
});
