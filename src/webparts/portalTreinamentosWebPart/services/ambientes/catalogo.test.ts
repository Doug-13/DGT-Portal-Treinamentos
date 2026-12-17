import {
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  CONFIG_CATALOGO_PADRAO,
  alertasDoRegistro,
  calcularSaldo,
  conferirConfigCatalogo,
  conferirSaldoAoConcluir,
  formatarMoeda,
  lerNumero,
  normalizarConfigCatalogo
} from './catalogo';

import {
  layoutPadrao,
  normalizarLayout
} from './layoutAmbiente';

import {
  linhasColadas
} from '../../components/fluxo/TabelaCampoFluxo';

// ============================================================
// TESTES — apresentação "catálogo" (atas de registro de preço)
// ============================================================

const config = CONFIG_CATALOGO_PADRAO;

const metadados: IFluxoMetadado[] = [
  { chave: 'vigenciaFim', rotulo: 'Fim da vigência', tipo: 'data' },
  {
    chave: 'itens', rotulo: 'Itens', tipo: 'tabela',
    colunas: [
      { chave: 'numero', rotulo: 'Nº', tipo: 'texto' },
      { chave: 'item', rotulo: 'Item', tipo: 'texto' },
      { chave: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' },
      { chave: 'valorUnitario', rotulo: 'Valor unitário', tipo: 'numero' }
    ]
  },
  {
    chave: 'adesoes', rotulo: 'Adesões', tipo: 'tabela',
    colunas: [
      { chave: 'orgao', rotulo: 'Órgão', tipo: 'texto' },
      { chave: 'item', rotulo: 'Item', tipo: 'texto' },
      { chave: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' },
      { chave: 'valorUnitario', rotulo: 'Valor aderido', tipo: 'numero' }
    ]
  }
];

const itens = JSON.stringify([
  { item: 'Locação Câmera Bullet 4MP', quantidade: '240', valorUnitario: '162.3' },
  { item: 'Locação Câmera OCR', quantidade: '20', valorUnitario: '802' },
  { item: 'Firewall', quantidade: '1', valorUnitario: '1500' }
]);

const valores = (adesoes: Array<Record<string, string>> = []): Record<string, string> =>
  ({ vigenciaFim: '2027-03-31', itens, adesoes: JSON.stringify(adesoes) });

describe('Catálogo: regras', () => {

  it('lê números no formato brasileiro e com ponto', () => {
    expect(lerNumero('1.234,56')).toBe(1234.56);
    expect(lerNumero('162.3')).toBe(162.3);
    expect(lerNumero('R$ 1.500,00')).toBe(1500);
    expect(isNaN(lerNumero(''))).toBe(true);
    expect(formatarMoeda(39252)).toBe('R$ 39.252,00');
  });

  it('configuração: padrão, leitura tolerante e conferência com os metadados', () => {
    expect(normalizarConfigCatalogo(undefined)).toEqual(config);
    expect(normalizarConfigCatalogo({ consumo: { ...config.consumo, campo: '' } }).consumo.campo).toBe('');
    expect(conferirConfigCatalogo(config, metadados)).toEqual([]);
    const avisos = conferirConfigCatalogo(config, [{ chave: 'itens', rotulo: 'Itens', tipo: 'tabela', colunas: [] }]);
    expect(avisos.join(' | ')).toContain('coluna do item');
    expect(avisos.join(' | ')).toContain('"adesoes"');
    expect(avisos.join(' | ')).toContain('vigenciaFim');
  });

  it('calcula o saldo: quantidade menos o consumo do item (pelo nome, sem acento/maiúsculas)', () => {
    const saldo = calcularSaldo(config, valores([
      { orgao: 'Canoas', item: 'Locação Câmera OCR', quantidade: '5' },
      { orgao: 'Esteio', item: 'locação câmera ocr', quantidade: '3', valorUnitario: '780' },
      { orgao: 'Sapucaia', item: 'Firewall', quantidade: '1' }
    ]));
    const ocr = saldo.itens[1];
    expect(ocr.usada).toBe(8);
    expect(ocr.saldo).toBe(12);
    expect(ocr.valorUsado).toBe(5 * 802 + 3 * 780);
    expect(saldo.itens[2].situacao).toBe('esgotado');
    expect(saldo.consumos).toBe(3);
    expect(saldo.valorTotal).toBeCloseTo(240 * 162.3 + 20 * 802 + 1500, 2);
  });

  it('alertas de vigência e de saldo', () => {
    const comUso = valores([{ item: 'Firewall', quantidade: '1' }]);
    const perto = alertasDoRegistro(config, comUso, new Date(2027, 2, 1));
    expect(perto.map(item => item.texto)).toEqual(['Vigência termina em 30 dia(s) (31/03/2027)', '1 item(ns) sem saldo']);
    expect(alertasDoRegistro(config, valores(), new Date(2027, 3, 1))[0].texto).toBe('Vigência encerrada em 31/03/2027');
    expect(alertasDoRegistro(config, valores(), new Date(2026, 11, 17))).toEqual([]);
  });

  it('ao concluir a etapa: barra consumo acima da quantidade e item fora da tabela', () => {
    expect(conferirSaldoAoConcluir(config, valores([{ item: 'Locação Câmera OCR', quantidade: '20' }]))).toEqual([]);
    expect(conferirSaldoAoConcluir(config, valores([{ item: 'Locação Câmera OCR', quantidade: '21' }])))
      .toEqual(['"Locação Câmera OCR": adesões somam 21, acima da quantidade (20).']);
    expect(conferirSaldoAoConcluir(config, valores([{ item: 'Camera OCR', quantidade: '1' }])))
      .toEqual(['Adesões: o item "Camera OCR" não está na tabela de itens (confira o nome).']);
  });

  it('o layout guarda a apresentação catálogo e a configuração (e a lista continua padrão)', () => {
    const base = layoutPadrao(undefined);
    const comCatalogo = normalizarLayout({ ...base, apresentacao: 'catalogo', catalogo: { ...config, saldoBaixoPercentual: 20 } }, undefined);
    expect(comCatalogo.apresentacao).toBe('catalogo');
    expect(comCatalogo.catalogo && comCatalogo.catalogo.saldoBaixoPercentual).toBe(20);
    expect(normalizarLayout(base, undefined).apresentacao).toBeUndefined();
  });

  it('colar do Excel: tabulação ou ";", números brasileiros, pula o cabeçalho', () => {
    const colunas = (metadados[1].colunas || []);
    const colado = linhasColadas('Nº\tItem\tQuantidade\tValor unitário\n1\tVideowall\t10\t1.845,03\n\tDecoder\t2\t1300\n', colunas);
    expect(colado.erro).toBeUndefined();
    expect(colado.linhas).toEqual([
      { numero: '1', item: 'Videowall', quantidade: '10', valorUnitario: '1845.03' },
      { item: 'Decoder', quantidade: '2', valorUnitario: '1300' }
    ]);
    expect(linhasColadas('1;Item;dez;5', colunas).erro).toContain('"dez" não é um número');
  });
});
