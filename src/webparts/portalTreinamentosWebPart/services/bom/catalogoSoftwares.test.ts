import {
  ISoftwareCatalogo,
  ROTULO_SEM_CODIGO,
  SEED_SOFTWARES,
  agruparSoftwares,
  chaveSoftware,
  chavesPadraoSubstituidas,
  codigoParaTela,
  dadosDoSoftware,
  faixaPopulacao,
  rotuloStatus,
  softwareDoItem,
  softwareSelecionavel,
  softwaresBridgefyPadrao
} from './catalogoSoftwares';

describe('catalogoSoftwares — seed', () => {

  it('tem os 30 itens: 8 do GO (7 Ela Segura + 1 despacho) e 22 do Data', () => {
    const lista = softwaresBridgefyPadrao();
    expect(lista).toHaveLength(30);
    expect(lista.filter(s => s.solucao === 'GO')).toHaveLength(8);
    expect(lista.filter(s => s.solucao === 'GO' && s.modulo === 'Ela Segura')).toHaveLength(7);
    expect(lista.filter(s => s.solucao === 'GO' && s.modulo === 'Despacho de ocorrência')).toHaveLength(1);
    expect(lista.filter(s => s.solucao === 'Data')).toHaveLength(22);
  });

  it('códigos CIGAM são texto de 10 dígitos, exatamente como no seed', () => {
    const lista = softwaresBridgefyPadrao();
    lista.forEach((s, i) => {
      expect(s.codigoCigam).toBe(SEED_SOFTWARES[i].codigoCigam);
      if (s.codigoCigam !== null) {
        expect(typeof s.codigoCigam).toBe('string');
        expect(s.codigoCigam).toMatch(/^\d{10}$/);
      }
    });
    expect(lista.filter(s => s.referencia === 'BD01')[0].codigoCigam).toBe('3300990022');
    expect(lista.filter(s => s.referencia === 'APP01-M')[0].codigoCigam).toBe('3300990048');
  });

  it('códigos CIGAM não se repetem', () => {
    const codigos = softwaresBridgefyPadrao().map(s => s.codigoCigam).filter(c => c !== null);
    expect(new Set(codigos).size).toBe(codigos.length);
  });

  it('os 4 BD12 ficam separados, com chaves diferentes (código CIGAM como desempate)', () => {
    const bd12 = softwaresBridgefyPadrao().filter(s => s.referencia === 'BD12');
    expect(bd12).toHaveLength(4);
    expect(bd12.map(s => s.chave)).toEqual([
      'software:data:bd12:6200050043',
      'software:data:bd12:6200050044',
      'software:data:bd12:6200050046',
      'software:data:bd12:6200050049'
    ]);
    bd12.forEach(s => expect(s.status).toBe('pendente_definicao'));
  });

  it('todas as chaves são únicas e cabem em dgt_chave (200)', () => {
    const chaves = softwaresBridgefyPadrao().map(s => s.chave);
    expect(new Set(chaves).size).toBe(30);
    chaves.forEach(c => expect(c.length).toBeLessThanOrEqual(200));
    expect(chaves).toContain('software:go:porte-i');
    expect(chaves).toContain('software:data:bd01-m');
    expect(chaves).toContain('software:go:app01-m');
  });

  it('Ela Segura: 7 portes sem código, aguardando código, com faixa de população em números', () => {
    const portes = softwaresBridgefyPadrao().filter(s => s.modulo === 'Ela Segura');
    expect(portes.map(s => [s.referencia, s.populacaoMin, s.populacaoMax])).toEqual([
      ['Porte I', 0, 20000],
      ['Porte II', 20001, 50000],
      ['Porte III', 50001, 100000],
      ['Porte IV', 100001, 200000],
      ['Porte V', 200001, 500000],
      ['Porte VI', 500001, 1000000],
      ['Porte VII', 1000001, null]
    ]);
    portes.forEach(s => {
      expect(s.codigoCigam).toBeNull();
      expect(s.status).toBe('aguardando_codigo');
      expect(s.tipoCobranca).toBeUndefined();
      expect(s.pendencia).toContain('7 ou 14');
    });
  });

  it('Data e despacho não têm faixa de população', () => {
    softwaresBridgefyPadrao().filter(s => s.modulo !== 'Ela Segura').forEach(s => {
      expect(s.populacaoMin).toBeNull();
      expect(s.populacaoMax).toBeNull();
    });
  });

  it('pendências conhecidas estão marcadas', () => {
    const por = (ref: string): ISoftwareCatalogo => softwaresBridgefyPadrao().filter(s => s.referencia === ref)[0];
    expect(por('BD08').status).toBe('corrigir_descricao_cigam');
    ['BD14', 'BD15', 'BD16', 'APP01-M'].forEach(ref => expect(por(ref).status).toBe('pendente_definicao'));
    softwaresBridgefyPadrao().forEach(s => {
      if (s.status === 'ok') {
        expect(s.pendencia).toBeNull();
      } else {
        expect(s.pendencia).toBeTruthy();
      }
    });
  });

  it('nenhum campo de preço, custo ou margem', () => {
    const proibidos = /preco|custo|margem|valor/i;
    softwaresBridgefyPadrao().forEach(s => {
      Object.keys(s).forEach(k => expect(k).not.toMatch(proibidos));
    });
  });
});

describe('catalogoSoftwares — regras', () => {

  it('R4: sem código não pode ser selecionado; desativado também não', () => {
    const lista = softwaresBridgefyPadrao();
    lista.filter(s => s.modulo === 'Ela Segura').forEach(s => expect(softwareSelecionavel(s)).toBe(false));
    expect(softwareSelecionavel(lista.filter(s => s.referencia === 'BD01')[0])).toBe(true);
    expect(softwareSelecionavel({ codigoCigam: '3300990022', ativo: false })).toBe(false);
    expect(softwareSelecionavel({ codigoCigam: '   ', ativo: true })).toBe(false);
  });

  it('sem código mostra "Aguardando código (Suprimentos)"', () => {
    expect(ROTULO_SEM_CODIGO).toBe('Aguardando código (Suprimentos)');
    expect(codigoParaTela({ codigoCigam: null })).toBe(ROTULO_SEM_CODIGO);
    expect(codigoParaTela({ codigoCigam: '6200050041' })).toBe('6200050041');
    expect(rotuloStatus('aguardando_codigo')).toBe(ROTULO_SEM_CODIGO);
    expect(rotuloStatus('corrigir_descricao_cigam')).toBe('Corrigir descrição no CIGAM');
  });

  it('agrupa por solução → módulo → grupo; Data em Pacote (start) → Pacote (mensal) → Adicional', () => {
    const grupos = agruparSoftwares(softwaresBridgefyPadrao());
    expect(grupos.map(g => `${g.solucao}|${g.modulo}|${g.grupo}`)).toEqual([
      'GO|Ela Segura|Licença por porte',
      'GO|Despacho de ocorrência|Adicional por usuário',
      'Data|Data|Pacote (start)',
      'Data|Data|Pacote (mensal)',
      'Data|Data|Adicional'
    ]);
    expect(grupos[2].itens.map(s => s.referencia)).toEqual(['BD01', 'BD02', 'BD03']);
    expect(grupos[3].itens.map(s => s.referencia)).toEqual(['BD01-M', 'BD02-M', 'BD03-M']);
    expect(grupos[4].itens).toHaveLength(16);
  });

  it('agrupa na ordem certa mesmo com a entrada embaralhada', () => {
    const embaralhada = softwaresBridgefyPadrao().slice().reverse();
    const grupos = agruparSoftwares(embaralhada);
    expect(grupos.filter(g => g.solucao === 'Data').map(g => g.grupo)).toEqual(['Pacote (start)', 'Pacote (mensal)', 'Adicional']);
    expect(grupos[0].solucao).toBe('GO');
  });

  it('chave inclui o tipo de cobrança quando existir (R7, sem migração destrutiva)', () => {
    expect(chaveSoftware({ solucao: 'GO', referencia: 'Porte I', codigoCigam: null })).toBe('software:go:porte-i');
    expect(chaveSoftware({ solucao: 'GO', referencia: 'Porte I', codigoCigam: null, tipoCobranca: 'implantacao' })).toBe('software:go:porte-i:implantacao');
    expect(chaveSoftware({ solucao: 'GO', referencia: 'Porte I', codigoCigam: '1234567890', tipoCobranca: 'mensalidade' }, true)).toBe('software:go:porte-i:mensalidade:1234567890');
  });

  it('faixa de população em texto', () => {
    expect(faixaPopulacao({ populacaoMin: 0, populacaoMax: 20000 })).toBe('Até 20.000 hab.');
    expect(faixaPopulacao({ populacaoMin: 20001, populacaoMax: 50000 })).toBe('20.001 a 50.000 hab.');
    expect(faixaPopulacao({ populacaoMin: 1000001, populacaoMax: null })).toBe('Acima de 1.000.000 hab.');
    expect(faixaPopulacao({ populacaoMin: null, populacaoMax: null })).toBe('');
  });
});

describe('catalogoSoftwares — item gravado ⇄ software', () => {

  const comoItem = (s: ISoftwareCatalogo): { chave: string; codigo: string; descricao: string; ativo: boolean; atributos: { software?: unknown } } => ({
    chave: s.chave,
    codigo: s.codigoCigam || '',
    descricao: s.nome,
    ativo: s.ativo,
    atributos: JSON.parse(JSON.stringify({ software: dadosDoSoftware(s) }))
  });

  it('ida e volta pelo JSON preserva todos os campos (código continua texto)', () => {
    softwaresBridgefyPadrao().forEach(s => {
      expect(softwareDoItem(comoItem(s))).toEqual(s);
    });
  });

  it('código vazio na tabela volta como null', () => {
    const porte = softwaresBridgefyPadrao()[0];
    expect(softwareDoItem({ ...comoItem(porte), codigo: '' }).codigoCigam).toBeNull();
  });

  it('código preservado com zeros à esquerda (nunca vira número)', () => {
    const s = softwareDoItem({ chave: 'software:x:y', codigo: '0012345678', descricao: 'X', ativo: true, atributos: { software: { solucao: 'Data', status: 'ok' } } });
    expect(s.codigoCigam).toBe('0012345678');
  });

  it('atributos ausentes ou inválidos não quebram a tela', () => {
    const s = softwareDoItem({ chave: 'software:x', codigo: '', descricao: 'Sem dados', ativo: true, atributos: {} });
    expect(s.status).toBe('aguardando_codigo');
    expect(s.solucao).toBe('Outros');
    expect(s.populacaoMin).toBeNull();
    const t = softwareDoItem({ chave: 'software:y', codigo: '6200050037', descricao: 'Y', ativo: true, atributos: { software: { status: 'qualquer', tipoCobranca: 'x' } } });
    expect(t.status).toBe('ok');
    expect(t.tipoCobranca).toBeUndefined();
  });

  it('tipoCobranca gravado na tabela é lido (R7)', () => {
    const s = softwareDoItem({ chave: 'software:go:porte-i:implantacao', codigo: '', descricao: 'Porte I — implantação', ativo: true, atributos: { software: { solucao: 'GO', modulo: 'Ela Segura', referencia: 'Porte I', tipoCobranca: 'implantacao', status: 'aguardando_codigo' } } });
    expect(s.tipoCobranca).toBe('implantacao');
  });
});

describe('catalogoSoftwares — padrão × gravado', () => {

  it('item do padrão com o mesmo código de um gravado de outra chave sai (BD12 → BD12-A)', () => {
    const gravado = { chave: 'software:data:bd12:6200050043', solucao: 'Data', codigoCigam: '6200050043' };
    const padraoNovo = { chave: 'software:data:bd12-a', solucao: 'Data', codigoCigam: '6200050043' };
    expect(chavesPadraoSubstituidas([padraoNovo], [gravado])).toEqual(['software:data:bd12-a']);
  });

  it('mesma chave não entra na lista (a regra geral já resolve: o gravado vence)', () => {
    const item = { chave: 'software:data:bd01', solucao: 'Data', codigoCigam: '3300990022' };
    expect(chavesPadraoSubstituidas([item], [item])).toEqual([]);
  });

  it('sem código, ou código de outra solução, não substitui', () => {
    expect(chavesPadraoSubstituidas(
      [{ chave: 'software:go:porte-i:implantacao', solucao: 'GO', codigoCigam: null }],
      [{ chave: 'software:go:porte-i', solucao: 'GO', codigoCigam: null }]
    )).toEqual([]);
    expect(chavesPadraoSubstituidas(
      [{ chave: 'software:data:bd01', solucao: 'Data', codigoCigam: '3300990022' }],
      [{ chave: 'software:go:x', solucao: 'GO', codigoCigam: '3300990022' }]
    )).toEqual([]);
  });

  it('o seed inteiro, já gravado com as mesmas chaves, não perde nenhum item', () => {
    const lista = softwaresBridgefyPadrao();
    expect(chavesPadraoSubstituidas(lista, lista)).toEqual([]);
  });
});
