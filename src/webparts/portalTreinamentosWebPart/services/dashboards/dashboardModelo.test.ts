import {
  Linha,
  agregar,
  agrupar,
  aplicarFiltro,
  alturaDoGrafico,
  catalogoDoPainel,
  linhasDaReferencia,
  linhasEmbutidas,
  anoInicialDoDashboard,
  colunasDoItem,
  aplicarFiltrosTela,
  farolDe,
  ordenarGrupos,
  paginasDoDashboard,
  validarDashboard,
  ajustarIntervalo,
  anoMesDe,
  intervaloPadrao,
  limitesDoIntervalo,
  mesesNoIntervalo
} from './dashboardModelo';

import {
  CATALOGO_DASHBOARD
} from './fontesDashboard';

import {
  EXEMPLOS_DASHBOARD
} from './exemplosDashboard';

// ============================================================
// TESTES — dashboards do portal (formato dgt-portal/dashboard@1)
// Os exemplos da skill "dashboard-dgt" (exemplosDashboard.ts) precisam
// ser válidos contra o catálogo de fontes.
// ============================================================

describe('Dashboards do portal', () => {

  it('os exemplos da skill são válidos', () => {
    const nomes = Object.keys(EXEMPLOS_DASHBOARD);
    expect(nomes.length).toBeGreaterThanOrEqual(2);
    nomes.forEach(nome => {
      const resultado = validarDashboard(JSON.stringify(EXEMPLOS_DASHBOARD[nome]), CATALOGO_DASHBOARD);
      expect({ nome, erros: resultado.erros }).toEqual({ nome, erros: [] });
    });
  });

  it('aponta fonte, campo e agregação inválidos', () => {
    const resultado = validarDashboard({
      formato: 'dgt-portal/dashboard@1',
      titulo: 'Teste',
      secoes: [{
        titulo: 'S',
        itens: [
          { tipo: 'cartao', titulo: 'A', fonte: 'nao.existe', medida: 'x' },
          { tipo: 'cartao', titulo: 'B', fonte: 'orcamento.linhas', medida: 'conta', agregacao: 'soma' },
          { tipo: 'grafico', grafico: 'pizza', titulo: 'C', fonte: 'orcamento.linhas', dimensao: 'mes', series: [{ medida: 'orcado' }] }
        ]
      }]
    }, CATALOGO_DASHBOARD);
    expect(resultado.erros.join(' | ')).toContain('fonte "nao.existe" não existe');
    expect(resultado.erros.join(' | ')).toContain('"conta" não é numérico');
    expect(resultado.erros.join(' | ')).toContain('grafico "pizza" inválido');
  });

  it('filtra, agrupa e agrega', () => {
    const linhas: Linha[] = [
      { area: 'PRO', mes: 1, orcado: 100, status: 'Vencido' },
      { area: 'PRO', mes: 2, orcado: 50, status: 'Em dia' },
      { area: 'CTL', mes: 1, orcado: 30, status: 'Vencido' }
    ];
    expect(agregar(aplicarFiltro(linhas, { area: 'PRO' }), { medida: 'orcado' })).toBe(150);
    expect(agregar(aplicarFiltro(linhas, { status: ['Vencido', 'Vence em 30 dias'] }), { medida: '*', agregacao: 'contagem' })).toBe(2);
    expect(agregar(linhas, { medida: 'area', agregacao: 'contagemDistinta' })).toBe(2);
    expect(agrupar(linhas, ['mes']).map(grupo => agregar(grupo.linhas, { medida: 'orcado' }))).toEqual([130, 50]);
  });

  it('farol: verde ≥ 80%, amarelo 70–79%, vermelho < 70% (custos: menor é melhor)', () => {
    expect(farolDe(85, 100).farol).toBe('verde');
    expect(farolDe(75, 100).farol).toBe('amarelo');
    expect(farolDe(60, 100).farol).toBe('vermelho');
    // Custo executado −120 para orçado −100: estourou (100/120 = 83%) → verde no limite; −150 → vermelho.
    expect(farolDe(-150, -100, 'menor').farol).toBe('vermelho');
  });

  it('páginas: agrupa as seções em abas, na ordem; sem "pagina" fica uma página só', () => {
    const controladoria = EXEMPLOS_DASHBOARD.controladoria;
    expect(paginasDoDashboard(controladoria).map(p => p.titulo))
      .toEqual(['Visão geral', 'Resultado (DRE)', 'Por área', 'Desvios', 'Aprovações']);
    expect(paginasDoDashboard(EXEMPLOS_DASHBOARD['orcamento-area']).map(p => p.titulo)).toEqual(['Visão geral']);
    const misto = {
      ...controladoria,
      secoes: [
        { titulo: 'A', itens: controladoria.secoes[0].itens },
        { titulo: 'B', pagina: 'Detalhe', itens: controladoria.secoes[0].itens },
        { titulo: 'C', itens: controladoria.secoes[0].itens }
      ]
    };
    expect(paginasDoDashboard(misto).map(p => `${p.titulo}:${p.secoes.map(x => x.secao.titulo).join('')}`))
      .toEqual(['Visão geral:A', 'Detalhe:BC']);
  });

  it('páginas: "pagina" vazia ou longa demais é recusada', () => {
    const base = EXEMPLOS_DASHBOARD.controladoria;
    const vazia = { ...base, secoes: [{ ...base.secoes[0], pagina: ' ' }] };
    const longa = { ...base, secoes: [{ ...base.secoes[0], pagina: 'x'.repeat(41) }] };
    expect(validarDashboard(JSON.stringify(vazia), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/pagina/);
    expect(validarDashboard(JSON.stringify(longa), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/40 caracteres/);
  });

  it('ordenar "nenhum" mantém a ordem da fonte (ex.: linhas da DRE)', () => {
    const itens = [{ rotulo: 'Receita', valor: 10 }, { rotulo: 'Custos', valor: -5 }, { rotulo: 'Lucro', valor: 5 }];
    expect(ordenarGrupos(itens, 'nenhum').map(i => i.rotulo)).toEqual(['Receita', 'Custos', 'Lucro']);
    expect(ordenarGrupos(itens, 'valor desc').map(i => i.rotulo)).toEqual(['Receita', 'Lucro', 'Custos']);
  });

  it('ano padrão: orçamento abre no ano seguinte a partir de julho; os demais, no ano atual', () => {
    const novembro = new Date(2026, 10, 13);
    const marco = new Date(2026, 2, 10);
    expect(anoInicialDoDashboard(EXEMPLOS_DASHBOARD.controladoria, novembro)).toBe(2027);
    expect(anoInicialDoDashboard(EXEMPLOS_DASHBOARD.controladoria, marco)).toBe(2026);
    expect(anoInicialDoDashboard(EXEMPLOS_DASHBOARD.treinamentos, novembro)).toBe(2026);
    const fixo = { ...EXEMPLOS_DASHBOARD.treinamentos, filtros: { ano: true, area: true, anoPadrao: 2025 } };
    expect(anoInicialDoDashboard(fixo, novembro)).toBe(2025);
    const proximo = { ...EXEMPLOS_DASHBOARD.treinamentos, filtros: { ano: true, anoPadrao: 'proximo' as const } };
    expect(anoInicialDoDashboard(proximo, marco)).toBe(2027);
    const invalido = { ...EXEMPLOS_DASHBOARD.treinamentos, filtros: { ano: true, anoPadrao: 'ontem' } };
    expect(validarDashboard(JSON.stringify(invalido), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/anoPadrao/);
  });

  it('filtros da tela: período só nas fontes com mês; campo só nas fontes que têm o campo', () => {
    const dados = {
      'treinamentos.atribuicoes': [{ mes: 1, status: 'A', atribuicoes: 1 }, { mes: 6, status: 'B', atribuicoes: 1 }, { status: 'A', atribuicoes: 1 }],
      'documentos.documentos': [{ mes: 2, status: 'A', documentos: 1 }, { mes: 11, status: 'B', documentos: 1 }],
      'orcamento.planilhas': [{ situacao: 'X', planilhas: 1 }]
    };
    const r = aplicarFiltrosTela(dados, { mesInicio: 1, mesFim: 3, campos: { status: 'A' } }, CATALOGO_DASHBOARD);
    // Período parcial: sai a linha de junho e a sem mês; status A mantém só as "A".
    expect(r['treinamentos.atribuicoes']).toEqual([{ mes: 1, status: 'A', atribuicoes: 1 }]);
    expect(r['documentos.documentos']).toEqual([{ mes: 2, status: 'A', documentos: 1 }]);
    // Fonte sem "status" e sem "mes": não é afetada.
    expect(r['orcamento.planilhas']).toHaveLength(1);
    // Sem filtros: tudo igual.
    expect(aplicarFiltrosTela(dados, {}, CATALOGO_DASHBOARD)['treinamentos.atribuicoes']).toHaveLength(3);
  });

  it('filtros.intervalo: deve ser boolean; avisa período ignorado e fontes que só filtram por ano', () => {
    const consumo = EXEMPLOS_DASHBOARD['consumo-ia'];
    expect(consumo.filtros && consumo.filtros.intervalo).toBe(true);
    const valido = validarDashboard(JSON.stringify(consumo), CATALOGO_DASHBOARD);
    expect([valido.erros, valido.avisos]).toEqual([[], []]);
    const texto = { ...consumo, filtros: { intervalo: 'sim' } };
    expect(validarDashboard(JSON.stringify(texto), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/filtros\.intervalo deve ser true ou false/);
    const desligado = { ...consumo, filtros: { intervalo: false, periodo: true } };
    const semIntervalo = validarDashboard(JSON.stringify(desligado), CATALOGO_DASHBOARD);
    expect([semIntervalo.erros, semIntervalo.avisos]).toEqual([[], []]);
    // Com intervalo: o seletor de período some; fonte sem intervalo usa o ano do mês inicial.
    const comPeriodo = { ...EXEMPLOS_DASHBOARD.treinamentos, filtros: { intervalo: true, periodo: true } };
    const resultado = validarDashboard(JSON.stringify(comPeriodo), CATALOGO_DASHBOARD);
    expect(resultado.erros).toEqual([]);
    expect(resultado.avisos.join(' ')).toMatch(/filtros\.periodo é ignorado/);
    expect(resultado.avisos.join(' ')).toMatch(/treinamentos\.atribuicoes.*ano do mês inicial/);
  });

  it('intervalo de meses: padrão de 12 meses, fim ≥ início, no máximo 24 meses, atravessando o ano', () => {
    // Padrão: os últimos 12 meses, com o mês atual.
    expect(intervaloPadrao(new Date(2026, 11, 10))).toEqual({ inicio: '2026-01', fim: '2026-12' });
    expect(intervaloPadrao(new Date(2027, 1, 15))).toEqual({ inicio: '2026-03', fim: '2027-02' });
    expect(anoMesDe(new Date(2026, 11, 31, 22, 30))).toBe('2026-12');
    expect(mesesNoIntervalo({ inicio: '2026-11', fim: '2027-02' })).toBe(4);
    // Válido: não muda e não avisa.
    expect(ajustarIntervalo({ inicio: '2026-11', fim: '2027-02' }, 'fim')).toEqual({ inicio: '2026-11', fim: '2027-02' });
    // Fim antes do início: move o lado que a pessoa não mexeu.
    expect(ajustarIntervalo({ inicio: '2027-03', fim: '2027-02' }, 'inicio')).toMatchObject({ inicio: '2027-03', fim: '2027-03', aviso: expect.stringMatching(/não pode ser anterior/) });
    expect(ajustarIntervalo({ inicio: '2027-03', fim: '2027-02' }, 'fim')).toMatchObject({ inicio: '2027-02', fim: '2027-02' });
    // Mais de 24 meses: corta em 24, contando os dois meses das pontas.
    const longoFim = ajustarIntervalo({ inicio: '2024-01', fim: '2026-12' }, 'fim');
    expect(longoFim).toMatchObject({ inicio: '2025-01', fim: '2026-12', aviso: expect.stringMatching(/No máximo 24 meses/) });
    expect(mesesNoIntervalo(longoFim)).toBe(24);
    expect(ajustarIntervalo({ inicio: '2024-01', fim: '2026-12' }, 'inicio')).toMatchObject({ inicio: '2024-01', fim: '2025-12' });
    expect(ajustarIntervalo({ inicio: '2025-01', fim: '2026-12' }, 'inicio').aviso).toBeUndefined();
    // Mês inválido: volta ao padrão.
    expect(ajustarIntervalo({ inicio: '2026-13', fim: '2027-02' }, 'inicio', new Date(2026, 11, 10))).toMatchObject({ inicio: '2026-01', fim: '2026-12' });
  });

  it('intervalo de meses: limites no horário local, fim exclusivo (1º dia do mês seguinte)', () => {
    // Comparação com datas locais: passa em qualquer fuso.
    const limites = limitesDoIntervalo({ inicio: '2026-11', fim: '2027-02' });
    expect(limites.inicio.getTime()).toBe(new Date(2026, 10, 1).getTime());
    expect(limites.fim.getTime()).toBe(new Date(2027, 2, 1).getTime());
    // Dezembro → 1º de janeiro do ano seguinte.
    expect(limitesDoIntervalo({ inicio: '2026-12', fim: '2026-12' }).fim.getTime()).toBe(new Date(2027, 0, 1).getTime());
    // Nunca passa de 24 meses, mesmo que chegue um intervalo sem ajuste.
    const limitado = limitesDoIntervalo({ inicio: '2020-01', fim: '2026-12' });
    expect(limitado.fim.getTime()).toBe(new Date(2022, 0, 1).getTime());
  });

  it('filtros.campos: só campos de texto de fontes usadas, no máximo 4', () => {
    const base = EXEMPLOS_DASHBOARD.treinamentos;
    const ok = { ...base, filtros: { ano: true, periodo: true, campos: ['status', 'origem'] } };
    expect(validarDashboard(JSON.stringify(ok), CATALOGO_DASHBOARD).erros).toEqual([]);
    const numerico = { ...base, filtros: { campos: ['nota'] } };
    expect(validarDashboard(JSON.stringify(numerico), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/"nota" não é um campo de texto/);
    const demais = { ...base, filtros: { campos: ['status', 'origem', 'trilha', 'usuario', 'area'] } };
    expect(validarDashboard(JSON.stringify(demais), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/no máximo 4/);
  });

  it('tamanho contínuo: larguraGrade (3–12) e alturaPx (160–800) têm prioridade; antigos continuam valendo', () => {
    expect(colunasDoItem({})).toBe(6);
    expect(colunasDoItem({ largura: 2 })).toBe(12);
    expect(colunasDoItem({ largura: 2, larguraGrade: 8 })).toBe(8);
    expect(alturaDoGrafico({})).toBe(280);
    expect(alturaDoGrafico({ altura: 'alta' })).toBe(380);
    expect(alturaDoGrafico({ altura: 'alta', alturaPx: 520 })).toBe(520);
    const base = EXEMPLOS_DASHBOARD.treinamentos;
    const grafico = base.secoes[0].itens.filter(item => item.tipo === 'grafico')[0];
    const comTamanho = (extra: Record<string, unknown>): string => JSON.stringify({
      ...base,
      secoes: base.secoes.map((secao, i) => (i !== 0 ? secao : { ...secao, itens: secao.itens.map(item => (item === grafico ? { ...item, ...extra } : item)) }))
    });
    expect(validarDashboard(comTamanho({ larguraGrade: 9, alturaPx: 420 }), CATALOGO_DASHBOARD).erros).toEqual([]);
    expect(validarDashboard(comTamanho({ larguraGrade: 2 }), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/larguraGrade/);
    expect(validarDashboard(comTamanho({ alturaPx: 1200 }), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/alturaPx/);
  });

  it('fontes embutidas: dados no JSON, validados, com filtro de ano', () => {
    const painel = {
      formato: 'dgt-portal/dashboard@1',
      titulo: 'Plano de ações',
      fontesEmbutidas: [{
        id: 'planilha.acoes', nome: 'Plano de ações', descricao: '',
        campos: [{ chave: 'situacao', rotulo: 'Situação', tipo: 'texto', valores: ['Concluído', 'Atrasado'] }, { chave: 'acoes', rotulo: 'Ações', tipo: 'numero' }, { chave: 'ano', rotulo: 'Ano', tipo: 'numero' }],
        linhas: [{ situacao: 'Concluído', acoes: 1, ano: 2026 }, { situacao: 'Atrasado', acoes: 1, ano: 2026 }, { situacao: 'Concluído', acoes: 1, ano: 2025 }]
      }],
      secoes: [{ titulo: 'Ações', itens: [{ tipo: 'cartao', titulo: 'Concluídas', fonte: 'planilha.acoes', medida: 'acoes', agregacao: 'soma', filtro: { situacao: 'Concluído' }, comparar: { medida: 'acoes', rotulo: 'Total' } }] }]
    };
    const v = validarDashboard(JSON.stringify(painel), CATALOGO_DASHBOARD);
    expect(v.erros).toEqual([]);
    expect(catalogoDoPainel(v.definicao, CATALOGO_DASHBOARD).some(f => f.id === 'planilha.acoes')).toBe(true);
    expect(linhasEmbutidas(v.definicao!, 'planilha.acoes', 2026)).toHaveLength(2);
    expect(linhasEmbutidas(v.definicao!, 'orcamento.dre', 2026)).toBeUndefined();
    // Valor fora da lista fechada no filtro é recusado, como nas fontes do portal.
    const filtroRuim = JSON.parse(JSON.stringify(painel));
    filtroRuim.secoes[0].itens[0].filtro = { situacao: 'Talvez' };
    expect(validarDashboard(JSON.stringify(filtroRuim), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/Talvez/);
    // id fora do padrão e campos não declarados.
    const ruim = JSON.parse(JSON.stringify(painel));
    ruim.fontesEmbutidas[0].id = 'acoes';
    expect(validarDashboard(JSON.stringify(ruim), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/planilha\./);
    const extra = JSON.parse(JSON.stringify(painel));
    extra.fontesEmbutidas[0].linhas.push({ situacao: 'Concluído', acoes: 1, ano: 2026, dono: 'X' });
    expect(validarDashboard(JSON.stringify(extra), CATALOGO_DASHBOARD).erros.join(' ')).toMatch(/não declarados: dono/);
  });

  it('farol: mesma medida compara com o total sem o filtro do cartão; comparar.filtro manda', () => {
    const linhas = [{ s: 'C', n: 1 }, { s: 'C', n: 1 }, { s: 'A', n: 1 }, { s: 'A', n: 1 }];
    const concluidas = { medida: 'n', filtro: { s: 'C' }, comparar: { medida: 'n' } };
    expect(linhasDaReferencia(linhas, concluidas)).toHaveLength(4);
    // Medida diferente (executado × orçado): mesmo filtro do cartão.
    expect(linhasDaReferencia(linhas, { medida: 'x', filtro: { s: 'C' }, comparar: { medida: 'n' } })).toHaveLength(2);
    // Filtro explícito da referência.
    expect(linhasDaReferencia(linhas, { ...concluidas, comparar: { medida: 'n', filtro: { s: 'A' } } })).toHaveLength(2);
  });
});
