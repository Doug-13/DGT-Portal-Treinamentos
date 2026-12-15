import {
  bloqueioOportunidade,
  calcularEsfera,
  corDosDias,
  crmDaEsfera,
  dadosDaClassificacao,
  diasParaTermino,
  ehPendenteDeEsfera,
  ehPrazoIndeterminado,
  entraNaLista,
  exigeJustificativa,
  faixaDoContrato,
  observacaoEmUmaLinha,
  ordenarPorTermino,
  sincronizacaoAtrasada,
  sugestaoEsferaPorObjeto,
  ultimaOportunidade
} from './regrasContratos';

import {
  valorOData
} from './esquemaContratos';

import {
  ESPERADOS_NA_LISTA,
  HOJE,
  contrato,
  fixtureCt01
} from './fixtureContratos.test-util';

// ============================================================
// CONTRATOS — regras da lista, esfera e oportunidade (dados fictícios;
// códigos e datas da base de 08/12/2026).
// ============================================================

describe('CT-01 — lista em 08/12/2026', () => {
  const todos = fixtureCt01();
  const lista = ordenarPorTermino(todos.filter(c => entraNaLista(c, HOJE)));

  it('traz os 11 contratos do relatório, na ordem do término', () => {
    expect(lista.map(c => c.codigo)).toEqual(ESPERADOS_NA_LISTA.map(e => e.codigo));
  });

  it('com os mesmos dias para o término e a esfera esperada', () => {
    lista.forEach((c, i) => {
      expect(diasParaTermino(c.dataTermino, HOJE)).toBe(ESPERADOS_NA_LISTA[i].dias);
      expect(c.esfera).toBe(ESPERADOS_NA_LISTA[i].esfera);
    });
  });

  it('deixa fora renovação automática, mais de 180 dias e término igual ao início', () => {
    const fora = todos.filter(c => !entraNaLista(c, HOJE)).map(c => c.codigo);
    expect(fora).toEqual(['562023L', '10672024', 'LOC FRT']);
  });

  it('sugere Público pelo objeto 00019 nos sem esfera, sem definir a esfera', () => {
    ESPERADOS_NA_LISTA.filter(e => e.sugestao).forEach(e => {
      const c = lista.filter(x => x.codigo === e.codigo)[0];
      expect(sugestaoEsferaPorObjeto(c.objeto)).toBe(e.sugestao);
      expect(c.esfera).toBe('Sem esfera');
    });
  });

  it('4 pendências de classificação', () => {
    expect(todos.filter(c => ehPendenteDeEsfera(c, HOJE)).map(c => c.codigo))
      .toEqual(['2022500', '04951-22', '152921', '20210104']);
  });
});

describe('CT-02 e CT-03 — fora da lista', () => {
  it('renovação automática fica fora, mesmo vencendo em breve', () => {
    expect(entraNaLista(contrato('X1', '10', '000015', '2025-01-01', '2026-12-20', 1), HOJE)).toBe(false);
  });

  it('término igual ao início ou vazio = prazo indeterminado', () => {
    expect(ehPrazoIndeterminado('2024-01-01', '2024-01-01')).toBe(true);
    expect(ehPrazoIndeterminado('2024-01-01', '')).toBe(true);
    expect(ehPrazoIndeterminado('2024-01-01T00:00:00Z', '2024-01-01')).toBe(true);
    expect(ehPrazoIndeterminado('2024-01-01', '2026-12-20')).toBe(false);
    // Mesmo com a coluna desmarcada, a data decide.
    const c = contrato('X2', '15', '00026', '2026-12-20', '2026-12-20', 0, { prazoIndeterminado: false });
    expect(entraNaLista(c, HOJE)).toBe(false);
  });

  it('contrato que saiu do CIGAM ativo some da lista (CT-12)', () => {
    expect(entraNaLista(contrato('X3', '10', '000015', '2025-01-01', '2026-12-20', 0, { ativoCigam: false }), HOJE)).toBe(false);
  });
});

describe('Esfera', () => {
  it('10 = Público, 15 = Privado, outro ou vazio = Sem esfera', () => {
    expect(calcularEsfera('10', '')).toBe('Público');
    expect(calcularEsfera(' 010 ', '')).toBe('Público');
    expect(calcularEsfera('15', '')).toBe('Privado');
    expect(calcularEsfera('11', '')).toBe('Sem esfera');
    expect(calcularEsfera('', '')).toBe('Sem esfera');
    expect(calcularEsfera('PJ', '')).toBe('Sem esfera');
  });

  it('a classificação manual vale acima do tipo de empresa', () => {
    expect(calcularEsfera('', 'Privado')).toBe('Privado');
    expect(calcularEsfera('15', 'Público')).toBe('Público');
    expect(calcularEsfera('10', 'qualquer')).toBe('Público');
  });

  it('a classificação grava a manual e já recalcula a esfera', () => {
    expect(dadosDaClassificacao('', 'Público')).toEqual({ esferaManual: 'Público', esfera: 'Público' });
    expect(dadosDaClassificacao('15', '')).toEqual({ esferaManual: '', esfera: 'Privado' });
  });

  it('objeto só sugere: 00019 e 00027 Público, 00026 Privado', () => {
    expect(sugestaoEsferaPorObjeto('00019')).toBe('Público');
    expect(sugestaoEsferaPorObjeto('000027')).toBe('Público');
    expect(sugestaoEsferaPorObjeto('00026')).toBe('Privado');
    expect(sugestaoEsferaPorObjeto('000015')).toBeUndefined();
    expect(sugestaoEsferaPorObjeto('')).toBeUndefined();
  });

  it('CRM pela esfera', () => {
    expect(crmDaEsfera('Público')).toBe('Dynamics');
    expect(crmDaEsfera('Privado')).toBe('RD Station');
    expect(crmDaEsfera('Sem esfera')).toBeUndefined();
  });
});

describe('Faixas e cores', () => {
  it('faixa: vencido, até 70, 71 a 180, fora', () => {
    expect(faixaDoContrato(-1)).toBe('vencido');
    expect(faixaDoContrato(0)).toBe('ate70');
    expect(faixaDoContrato(70)).toBe('ate70');
    expect(faixaDoContrato(71)).toBe('71a180');
    expect(faixaDoContrato(180)).toBe('71a180');
    expect(faixaDoContrato(181)).toBe('fora');
    expect(faixaDoContrato(undefined)).toBe('fora');
  });

  it('cor: ≤ 0 vermelho, 1 a 70 amarelo, > 70 azul', () => {
    expect(corDosDias(-95)).toBe('vermelho');
    expect(corDosDias(0)).toBe('vermelho');
    expect(corDosDias(1)).toBe('amarelo');
    expect(corDosDias(70)).toBe('amarelo');
    expect(corDosDias(71)).toBe('azul');
  });

  it('dias em data local, sem fuso', () => {
    expect(diasParaTermino('2026-12-08', new Date(2026, 11, 8, 23, 59))).toBe(0);
    expect(diasParaTermino('2026-12-09T00:00:00Z', new Date(2026, 11, 8, 0, 1))).toBe(1);
    expect(diasParaTermino('', HOJE)).toBeUndefined();
  });
});

describe('CT-08 e CT-11 — oportunidade', () => {
  it('sem esfera: botão bloqueado com o motivo', () => {
    const c = contrato('2022500', '', '000015', '2023-09-22', '2026-12-14', 0);
    expect(bloqueioOportunidade(c)).toMatch(/sem esfera/i);
    expect(bloqueioOportunidade(contrato('039/2020', '10', '000015', '2020-07-02', '2027-01-01', 0))).toBe('');
  });

  it('segunda oportunidade no mesmo término exige justificativa', () => {
    expect(exigeJustificativa([], '2027-01-01')).toBe(false);
    expect(exigeJustificativa([{ termino: '2027-01-01', situacao: 'Enviada' }], '2027-01-01')).toBe(true);
    expect(exigeJustificativa([{ termino: '2027-01-01', situacao: 'Criada' }], '2027-01-01T00:00:00Z')).toBe(true);
    // Erro não conta; outro término (aditivo) também não.
    expect(exigeJustificativa([{ termino: '2027-01-01', situacao: 'Erro' }], '2027-01-01')).toBe(false);
    expect(exigeJustificativa([{ termino: '2026-01-01', situacao: 'Criada' }], '2027-01-01')).toBe(false);
  });

  it('última oportunidade é a mais recente', () => {
    const lista = [
      { id: 'a', criadoEm: '2026-12-01T10:00:00Z' },
      { id: 'b', criadoEm: '2026-12-05T10:00:00Z' }
    ];
    expect((ultimaOportunidade(lista) || { id: '' }).id).toBe('b');
    expect(ultimaOportunidade([])).toBeUndefined();
  });
});

describe('Utilitários', () => {
  it('observação em uma linha', () => {
    expect(observacaoEmUmaLinha('CONTRATO NÃO SERÁ RENOVADO\r\nVer aditivo\n\nFim')).toBe('CONTRATO NÃO SERÁ RENOVADO | Ver aditivo | Fim');
  });

  it('valor para $filter com / . espaço e aspas', () => {
    expect(valorOData('039/2020')).toBe('039%2F2020');
    expect(valorOData('LOC FRT')).toBe('LOC%20FRT');
    expect(valorOData("A'B&C")).toBe("A''B%26C");
  });
});

describe('sincronização diária (MaaxBot)', () => {
  const agora = new Date(2026, 11, 15, 9, 0).getTime();
  it('sem sincronização concluída: atrasada', () => {
    expect(sincronizacaoAtrasada(undefined, agora)).toBe(true);
  });
  it('a de hoje às 06h não está atrasada', () => {
    expect(sincronizacaoAtrasada({ fim: new Date(2026, 11, 15, 6, 5).toISOString(), solicitadoEm: '' }, agora)).toBe(false);
  });
  it('a de ontem às 06h ainda não (27 horas)', () => {
    expect(sincronizacaoAtrasada({ fim: new Date(2026, 11, 14, 6, 5).toISOString(), solicitadoEm: '' }, agora)).toBe(false);
  });
  it('mais de 30 horas sem sincronizar: atrasada', () => {
    expect(sincronizacaoAtrasada({ fim: new Date(2026, 11, 14, 2, 0).toISOString(), solicitadoEm: '' }, agora)).toBe(true);
  });
  it('sem fim, usa a data do pedido', () => {
    expect(sincronizacaoAtrasada({ fim: '', solicitadoEm: new Date(2026, 11, 15, 6, 0).toISOString() }, agora)).toBe(false);
  });
});
