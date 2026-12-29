import {
  ISelecaoKit,
  montarBom,
  novoPonto,
  selecaoVazia
} from './montadorBom';

import {
  gravarSelecaoDoTipo,
  pendenciasHHPorTipo,
  resultadoConsolidado,
  selecaoConsolidadaParaTela,
  selecaoDoTipo,
  somarResumos,
  tiposDoBom,
  tiposSemKit,
  valoresPorTipo
} from './partesTipoProjeto';

import {
  envelopeCalculoHH,
  envelopeSelecaoKit
} from './fluxoBom';

// Vários tipos de projeto: cada tipo com a sua Seleção de kit e o seu
// HH; o B.O.M. pronto soma tudo.

const comPontos = (quantidade: number): ISelecaoKit => ({
  ...selecaoVazia(),
  pontos: [{ ...novoPonto('torre', 0), quantidade }]
});

const TIPOS = ['Aquisição', 'Locação 60 meses'];

describe('B.O.M. com vários tipos de projeto', () => {
  it('um só tipo: a seleção funciona como sempre (sem partes)', () => {
    const tipos = tiposDoBom('Aquisição');
    const selecao = comPontos(2);
    expect(selecaoDoTipo(selecao, 'Aquisição', tipos)).toBe(selecao);
    const gravada = gravarSelecaoDoTipo(selecao, 'Aquisição', tipos, comPontos(3));
    expect(gravada.partes).toBeUndefined();
    expect(gravada.pontos[0].quantidade).toBe(3);
    expect(tiposDoBom('')).toEqual(['']);
  });

  it('cada tipo é montado do zero e guardado na sua parte', () => {
    const antiga = comPontos(2);
    // A raiz antiga vira a parte do primeiro tipo.
    expect(selecaoDoTipo(antiga, 'Aquisição', TIPOS)).toEqual(antiga);
    expect(selecaoDoTipo(antiga, 'Locação 60 meses', TIPOS)).toBeUndefined();
    expect(tiposSemKit(antiga, TIPOS)).toEqual(['Locação 60 meses']);

    const comLocacao = gravarSelecaoDoTipo(antiga, 'Locação 60 meses', TIPOS, comPontos(5));
    expect(comLocacao.tipoProjeto).toBe('Aquisição');
    expect(comLocacao.pontos[0].quantidade).toBe(2);
    expect((selecaoDoTipo(comLocacao, 'Locação 60 meses', TIPOS) as ISelecaoKit).pontos[0].quantidade).toBe(5);
    expect(tiposSemKit(comLocacao, TIPOS)).toEqual([]);

    // Alterar a Aquisição não mexe na Locação.
    const aquisicao = selecaoDoTipo(comLocacao, 'Aquisição', TIPOS) as ISelecaoKit;
    const nova = gravarSelecaoDoTipo(comLocacao, 'Aquisição', TIPOS, { ...aquisicao, pontos: comPontos(1).pontos });
    expect(nova.pontos[0].quantidade).toBe(1);
    expect((selecaoDoTipo(nova, 'Locação 60 meses', TIPOS) as ISelecaoKit).pontos[0].quantidade).toBe(5);
  });

  it('tipo desmarcado: a parte fica guardada e a ordem nova não mistura', () => {
    const raiz = gravarSelecaoDoTipo(comPontos(2), 'Locação 60 meses', TIPOS, comPontos(5));
    // Só Locação marcada: lê a parte da Locação, não a raiz (Aquisição).
    const soLocacao = ['Locação 60 meses'];
    expect((selecaoDoTipo(raiz, 'Locação 60 meses', soLocacao) as ISelecaoKit).pontos[0].quantidade).toBe(5);
    const gravada = gravarSelecaoDoTipo(raiz, 'Locação 60 meses', soLocacao, comPontos(7));
    expect(gravada.pontos[0].quantidade).toBe(2);
    expect((gravada.partes as Record<string, { pontos: Array<{ quantidade: number }> }>)['Locação 60 meses'].pontos[0].quantidade).toBe(7);
  });

  it('compilado: itens e totais somados, cada item com o tipo na origem', () => {
    const raiz = gravarSelecaoDoTipo(comPontos(2), 'Locação 60 meses', TIPOS, comPontos(3));
    const consolidado = resultadoConsolidado(raiz, TIPOS);
    const sozinho = montarBom(comPontos(2));
    expect(consolidado).toBeDefined();
    if (!consolidado) {
      return;
    }
    expect(consolidado.partes.map(parte => parte.tipo)).toEqual(TIPOS);
    expect(consolidado.totais.pontos).toBe(5);
    expect(consolidado.itens.length).toBe(sozinho.itens.length * 2);
    expect(consolidado.itens[0].origem.indexOf('Aquisição · ')).toBe(0);
    // Cada item sabe a que tipo pertence (B.O.M. pronto agrupa por tipo).
    expect(consolidado.itens.filter(item => item.tipoProjeto === 'Aquisição').length).toBe(sozinho.itens.length);
    expect(consolidado.itens.filter(item => item.tipoProjeto === 'Locação 60 meses').length).toBe(sozinho.itens.length);
    const tela = selecaoConsolidadaParaTela(raiz, TIPOS) as ISelecaoKit;
    expect(tela.pontos.length).toBe(2);
    expect(tela.pontos[1].nome.indexOf('Locação 60 meses · ')).toBe(0);
  });

  it('valores por tipo e total geral = soma dos tipos', () => {
    const raiz = gravarSelecaoDoTipo(comPontos(2), 'Locação 60 meses', TIPOS, comPontos(3));
    const consolidado = resultadoConsolidado(raiz, TIPOS);
    const precos: Record<string, number> = {};
    (consolidado ? consolidado.itens : []).forEach(item => { if (item.codigo) { precos[item.codigo] = 10; } });
    const partes = valoresPorTipo(consolidado, precos);
    expect(partes.length).toBe(2);
    const soma = somarResumos(partes.map(parte => parte.resumoValores));
    expect(soma).toBeDefined();
    if (!soma) {
      return;
    }
    expect(soma.total).toBeCloseTo(partes[0].resumoValores.total + partes[1].resumoValores.total, 2);
    expect(soma.valorItens).toBeCloseTo(partes[0].resumoValores.valorItens + partes[1].resumoValores.valorItens, 2);
    expect(partes[1].resumoValores.valorItens).toBeGreaterThan(partes[0].resumoValores.valorItens);
  });

  it('fluxo: falta de kit ou de respostas em qualquer tipo deixa a etapa inválida', () => {
    const soAquisicao = comPontos(2);
    const kit = JSON.parse(envelopeSelecaoKit(soAquisicao, TIPOS)) as { valido: boolean; erros: string[] };
    expect(kit.valido).toBe(false);
    expect(kit.erros[0]).toContain('Locação 60 meses');

    const completa = gravarSelecaoDoTipo(soAquisicao, 'Locação 60 meses', TIPOS, comPontos(3));
    expect(pendenciasHHPorTipo(completa, TIPOS).some(texto => texto.indexOf('Locação 60 meses: ') === 0)).toBe(true);
    expect(JSON.parse(envelopeCalculoHH(completa, TIPOS)).valido).toBe(false);
    expect(envelopeSelecaoKit(undefined, TIPOS)).toBe('');
  });
});
