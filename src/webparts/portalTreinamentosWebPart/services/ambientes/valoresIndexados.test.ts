import {
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  assinaturaLinha,
  campoGravado,
  identidadeLinha,
  linhasIndexadas,
  planoSincronizacao,
  TAMANHO_VALOR_TEXTO
} from './valoresIndexados';

import {
  AmbienteValoresService,
  TABELA_VALOR
} from './AmbienteValoresService';

import {
  DataverseService,
  IOperacaoLote
} from '../DataverseService';

import {
  interpretarPacote
} from '../pacoteProcesso/pacoteProcesso';

const USUARIO = '11111111-2222-3333-4444-555555555555';
const AREA = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

const metadados: IFluxoMetadado[] = [
  { chave: 'fornecedor', rotulo: 'Fornecedor', tipo: 'texto' },
  { chave: 'valor', rotulo: 'Valor estimado', tipo: 'numero' },
  { chave: 'abertura', rotulo: 'Data de abertura', tipo: 'data' },
  { chave: 'urgente', rotulo: 'Urgente?', tipo: 'simNao' },
  { chave: 'comprador', rotulo: 'Comprador', tipo: 'usuario' },
  { chave: 'area', rotulo: 'Área solicitante', tipo: 'area' },
  { chave: 'pop', rotulo: 'POP', tipo: 'documento' },
  { chave: 'secao', rotulo: 'Seção', tipo: 'titulo' },
  { chave: 'anexo', rotulo: 'Anexo', tipo: 'arquivo' },
  {
    chave: 'checklist', rotulo: 'Checklist', tipo: 'tabela', colunas: [
      { chave: 'item', rotulo: 'Item', tipo: 'texto' },
      { chave: 'resultado', rotulo: 'Resultado', tipo: 'lista', opcoes: ['C', 'NC'] },
      { chave: 'responsavel', rotulo: 'Responsável', tipo: 'usuario' },
      { chave: 'prazo', rotulo: 'Prazo', tipo: 'data' }
    ]
  }
];

const valores: Record<string, string> = {
  fornecedor: 'ACME Ltda',
  valor: '1.500,50',
  abertura: '2027-03-01',
  urgente: 'sim',
  comprador: JSON.stringify({ id: USUARIO, nome: 'Ana Souza', email: 'ana@dgt' }),
  area: JSON.stringify({ id: AREA, nome: 'Compras', sigla: 'CMP' }),
  pop: JSON.stringify([{ id: 'd1', codigo: 'POP-001', titulo: 'Compras' }]),
  anexo: '{"nome":"a.pdf","url":"x"}',
  checklist: JSON.stringify([
    { item: 'Extintores', resultado: 'NC', responsavel: JSON.stringify({ id: USUARIO, nome: 'Ana Souza' }), prazo: '10/04/2027' },
    { item: 'Sinalização', resultado: 'C', responsavel: '', prazo: '' }
  ])
};

const por = (linhas: ReturnType<typeof linhasIndexadas>, chave: string, linha?: number, coluna?: string): ReturnType<typeof linhasIndexadas>[number] =>
  linhas.filter(l => l.chave === chave && l.linha === linha && l.coluna === coluna)[0];

describe('Valores dos campos dos ambientes: linhas', () => {

  it('grava todos os campos de valor simples, com o valor na coluna do tipo', () => {
    const linhas = linhasIndexadas(metadados, valores);
    expect(por(linhas, 'fornecedor')).toMatchObject({ texto: 'ACME Ltda', rotulo: 'Fornecedor' });
    expect(por(linhas, 'valor')).toMatchObject({ texto: '1.500,50', numero: 1500.5 });
    expect(por(linhas, 'abertura')).toMatchObject({ texto: '01/03/2027', data: '2027-03-01' });
    expect(por(linhas, 'urgente').texto).toBe('Sim');
    expect(por(linhas, 'comprador')).toMatchObject({ texto: 'Ana Souza', usuarioId: USUARIO });
    expect(por(linhas, 'area')).toMatchObject({ texto: 'CMP — Compras', areaId: AREA });
    expect(por(linhas, 'pop').texto).toBe('POP-001 — Compras');
  });

  it('campos de tabela viram uma linha por célula preenchida, com linha e coluna', () => {
    const celulas = linhasIndexadas(metadados, valores).filter(l => l.chave === 'checklist');
    expect(celulas.map(l => `${l.linha}:${l.coluna}`)).toEqual(['1:item', '1:resultado', '1:responsavel', '1:prazo', '2:item', '2:resultado']);
    expect(por(celulas, 'checklist', 1, 'resultado')).toMatchObject({ texto: 'NC', rotuloColuna: 'Resultado', rotulo: 'Checklist', tipo: 'tabela' });
    expect(por(celulas, 'checklist', 1, 'responsavel')).toMatchObject({ texto: 'Ana Souza', usuarioId: USUARIO });
    expect(por(celulas, 'checklist', 1, 'prazo')).toMatchObject({ data: '2027-04-10', texto: '10/04/2027' });
  });

  it('título, arquivo, avaliação e componente ficam só no registro; vazio não gera linha', () => {
    const linhas = linhasIndexadas(metadados, valores);
    expect(linhas.some(l => l.chave === 'anexo' || l.chave === 'secao')).toBe(false);
    expect(campoGravado('avaliacao')).toBe(false);
    expect(campoGravado('componente')).toBe(false);
    expect(campoGravado('tabela')).toBe(true);
    expect(linhasIndexadas(metadados, { fornecedor: '  ', checklist: '[]' })).toEqual([]);
  });

  it('valor fora do formato não quebra: fica só o texto', () => {
    const linhas = linhasIndexadas(metadados, { valor: 'abc', abertura: 'amanhã', comprador: 'Fulano' });
    expect(linhas.map(l => [l.chave, l.texto])).toEqual([['valor', 'abc'], ['abertura', 'amanhã'], ['comprador', 'Fulano']]);
    expect(linhas[0].numero).toBeUndefined();
    expect(linhas[1].data).toBeUndefined();
    expect(linhas[2].usuarioId).toBeUndefined();
  });

  it('texto longo é cortado no tamanho da coluna', () => {
    const [linha] = linhasIndexadas([{ chave: 'a', rotulo: 'A', tipo: 'texto' }], { a: 'x'.repeat(1000) });
    expect(linha.texto.length).toBe(TAMANHO_VALOR_TEXTO);
  });
});

describe('Valores dos campos dos ambientes: plano de gravação', () => {

  it('cria o que falta, atualiza o que mudou, mantém o igual e remove o que saiu (inclusive linha de tabela)', () => {
    const novas = linhasIndexadas(metadados, { fornecedor: 'Nova', valor: '10', checklist: JSON.stringify([{ item: 'Extintores' }]) });
    const celula = novas.filter(l => l.chave === 'checklist')[0];
    const gravadas = [
      { id: 'g-forn', identidade: 'fornecedor||', assinatura: assinaturaLinha({ rotulo: 'Fornecedor', tipo: 'texto', texto: 'Antiga' }) },
      { id: 'g-valor', identidade: 'valor||', assinatura: assinaturaLinha(novas[1]) },
      { id: 'g-cel-1', identidade: identidadeLinha(celula), assinatura: assinaturaLinha(celula) },
      { id: 'g-cel-2', identidade: 'checklist|2|item', assinatura: 'x' },
      { id: 'g-dup', identidade: 'valor||', assinatura: 'x' }
    ];
    const plano = planoSincronizacao(gravadas, novas);
    expect(plano.criar).toEqual([]);
    expect(plano.atualizar.map(item => item.id)).toEqual(['g-forn']);
    expect(plano.excluir.sort()).toEqual(['g-cel-2', 'g-dup']);
  });
});

// ------------------------------------------------------------
// Serviço (Dataverse simulado)
// ------------------------------------------------------------

const dataverseFalso = (opcoes: { linhas?: Array<Record<string, unknown>>; semTabela?: boolean; lookupInvalido?: boolean } = {}): { dv: DataverseService; lotes: IOperacaoLote[][]; leituras: number } => {
  const estado = { lotes: [] as IOperacaoLote[][], leituras: 0 };
  const falso = {
    listarRegistros: async (tabela: string) => {
      estado.leituras++;
      if (opcoes.semTabela) {
        throw new Error(`EntitySetName não localizado para ${tabela}.`);
      }
      return opcoes.linhas || [];
    },
    executarLote: async (operacoes: IOperacaoLote[]) => {
      if (opcoes.lookupInvalido && operacoes.some(op => !!op.dados && !!op.dados['dgt_Usuario@odata.bind'])) {
        throw new Error('Dataverse recusou o lote (404): dgt_usuario Does Not Exist');
      }
      estado.lotes.push(operacoes);
    },
    referenciaLookup: async (tabela: string, id: string) => `/${tabela}s(${id})`
  };
  return {
    dv: falso as unknown as DataverseService,
    get lotes() { return estado.lotes; },
    get leituras() { return estado.leituras; }
  };
};

const registro = { id: 'reg-1', ambienteId: 'amb-1', codigo: 'AUD-2027-0001', valores };

describe('AmbienteValoresService', () => {

  beforeEach(() => {
    // A descoberta de "tabela ausente" é por sessão: zera entre os testes.
    (AmbienteValoresService as unknown as { tabelaAusente: boolean }).tabelaAusente = false;
  });

  it('grava o registro inteiro num lote único, com vínculos de registro, ambiente, usuário e área', async () => {
    const falso = dataverseFalso();
    const aviso = await new AmbienteValoresService(falso.dv).sincronizar(registro, metadados);
    expect(aviso).toBe('');
    expect(falso.lotes.length).toBe(1);
    const lote = falso.lotes[0];
    expect(lote.length).toBe(linhasIndexadas(metadados, valores).length);
    expect(lote.every(op => op.metodo === 'POST' && op.tabela === TABELA_VALOR)).toBe(true);
    const comprador = lote.filter(op => op.dados && op.dados.dgt_chave === 'comprador')[0].dados as Record<string, unknown>;
    expect(comprador).toMatchObject({
      dgt_name: 'AUD-2027-0001 · Comprador',
      dgt_valortexto: 'Ana Souza',
      dgt_linha: null,
      dgt_coluna: null,
      'dgt_Registro@odata.bind': '/dgt_ambienteregistros(reg-1)',
      'dgt_Ambiente@odata.bind': '/dgt_ambientes(amb-1)',
      'dgt_Usuario@odata.bind': `/dgt_usuarios(${USUARIO})`
    });
    const celula = lote.filter(op => op.dados && op.dados.dgt_chave === 'checklist' && op.dados.dgt_coluna === 'resultado' && op.dados.dgt_linha === 1)[0].dados as Record<string, unknown>;
    expect(celula).toMatchObject({ dgt_name: 'AUD-2027-0001 · Checklist 1 · Resultado', dgt_rotulocoluna: 'Resultado', dgt_valortexto: 'NC' });
  });

  it('não regrava o que não mudou e remove o que foi esvaziado', async () => {
    const falso = dataverseFalso({
      linhas: [
        { dgt_ambientevalorid: 'g1', dgt_chave: 'fornecedor', dgt_rotulo: 'Fornecedor', dgt_tipocampo: 'texto', dgt_valortexto: 'ACME Ltda' },
        { dgt_ambientevalorid: 'g2', dgt_chave: 'valor', dgt_rotulo: 'Valor estimado', dgt_tipocampo: 'numero', dgt_valortexto: '9', dgt_valornumero: 9 },
        { dgt_ambientevalorid: 'g3', dgt_chave: 'checklist', dgt_linha: 3, dgt_coluna: 'item', dgt_valortexto: 'Linha removida' }
      ]
    });
    await new AmbienteValoresService(falso.dv).sincronizar({ ...registro, valores: { fornecedor: 'ACME Ltda' } }, metadados);
    expect(falso.lotes.length).toBe(1);
    expect(falso.lotes[0].map(op => `${op.metodo}:${op.id || ''}`).sort()).toEqual(['DELETE:g2', 'DELETE:g3']);
  });

  it('nada mudou: nenhuma gravação', async () => {
    const falso = dataverseFalso({ linhas: [{ dgt_ambientevalorid: 'g1', dgt_chave: 'fornecedor', dgt_rotulo: 'Fornecedor', dgt_tipocampo: 'texto', dgt_valortexto: 'ACME Ltda' }] });
    await new AmbienteValoresService(falso.dv).sincronizar({ ...registro, valores: { fornecedor: 'ACME Ltda' } }, metadados);
    expect(falso.lotes).toEqual([]);
  });

  it('tabela ausente: não bloqueia, não avisa e não tenta de novo', async () => {
    const falso = dataverseFalso({ semTabela: true });
    const servico = new AmbienteValoresService(falso.dv);
    expect(await servico.sincronizar(registro, metadados)).toBe('');
    expect(await servico.sincronizar(registro, metadados)).toBe('');
    expect(falso.leituras).toBe(1);
    expect(AmbienteValoresService.disponivel).toBe(false);
  });

  it('usuário que não existe mais: regrava o lote sem os vínculos, com o nome legível', async () => {
    const falso = dataverseFalso({ lookupInvalido: true });
    const aviso = await new AmbienteValoresService(falso.dv).sincronizar(registro, metadados);
    expect(aviso).toBe('');
    expect(falso.lotes.length).toBe(1);
    const comprador = falso.lotes[0].filter(op => op.dados && op.dados.dgt_chave === 'comprador')[0].dados as Record<string, unknown>;
    expect(comprador.dgt_valortexto).toBe('Ana Souza');
    expect(comprador['dgt_Usuario@odata.bind']).toBeUndefined();
  });

  it('reindexar remove linhas de campos que saíram do processo e conta o resultado', async () => {
    const falso = dataverseFalso({ linhas: [{ dgt_ambientevalorid: 'velho', dgt_chave: 'campoExcluido' }] });
    const progresso: number[] = [];
    const r = await new AmbienteValoresService(falso.dv).reindexar([{ ...registro, valores: { fornecedor: 'X' } }], [{ chave: 'fornecedor', rotulo: 'Fornecedor', tipo: 'texto' }], feitos => progresso.push(feitos));
    expect(r).toEqual({ registros: 1, linhas: 1, erros: [] });
    expect(falso.lotes[0].map(op => op.metodo).sort()).toEqual(['DELETE', 'POST']);
    expect(progresso).toEqual([1]);
  });
});

describe('Pacote JSON', () => {

  it('mantém a largura dos campos na importação', () => {
    const resultado = interpretarPacote(JSON.stringify({
      formato: 'dgt-portal/pacote-processo@1',
      processo: { codigo: 'TST-LRG', nome: 'Teste largura' },
      metadados: [
        { chave: 'fornecedor', rotulo: 'Fornecedor', tipo: 'texto', largura: 'metade' },
        { chave: 'obs', rotulo: 'Obs', tipo: 'texto', largura: 'qualquer' }
      ]
    }), { areas: [], usuarios: [], processos: [] });
    expect(resultado.erros).toEqual([]);
    const lidos = resultado.pacote ? resultado.pacote.metadados : [];
    expect(lidos.map(m => m.largura)).toEqual(['metade', undefined]);
  });
});
