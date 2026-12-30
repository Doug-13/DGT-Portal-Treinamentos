import {
  analisarImportacao,
  cpfDaCelula,
  ehCategoriaPrestador,
  ehPlanilhaXlsx,
  lerLinhasPlanilha,
  LIMITE_LINHAS_PLANILHA,
  resumoImportacao,
  textoCelula
} from './planilhaPrestadores';

// ============================================================
// FORNECEDORES — planilha de prestadores terceiros (importação).
// CPFs FICTÍCIOS, gerados só para passar no dígito verificador.
// ============================================================

// Gera um CPF fictício válido a partir de 9 dígitos.
const cpfFicticio = (base: string): string => {
  const digito = (b: string, peso: number): number => {
    let soma = 0;
    for (let i = 0; i < b.length; i++) { soma += Number(b.charAt(i)) * (peso - i); }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = digito(base, 10);
  return `${base}${d1}${digito(`${base}${d1}`, 11)}`;
};

const CPF_A = cpfFicticio('123456789');
const CPF_B = cpfFicticio('987654321');
const CPF_ZERO = cpfFicticio('012345678');   // começa com zero

describe('Planilha de prestadores — leitura', () => {

  it('só .xlsx; só categorias de prestador', () => {
    expect(ehPlanilhaXlsx('Prestadores.XLSX')).toBe(true);
    expect(ehPlanilhaXlsx('prestadores.xls')).toBe(false);
    expect(ehPlanilhaXlsx('lista.csv')).toBe(false);
    expect(ehCategoriaPrestador('Prestador de serviço externo (campo)')).toBe(true);
    expect(ehCategoriaPrestador('Terceirizado em campo')).toBe(true);
    expect(ehCategoriaPrestador('Prestador de serviço interno')).toBe(true);
    expect(ehCategoriaPrestador('Material')).toBe(false);
  });

  it('célula do ExcelJS vira texto (número sem notação científica, rich text, fórmula)', () => {
    expect(textoCelula(12345678901)).toBe('12345678901');
    expect(textoCelula({ richText: [{ text: 'Maria ' }, { text: 'Souza' }] })).toBe('Maria Souza');
    expect(textoCelula({ formula: 'A1', result: 'Eletricista' })).toBe('Eletricista');
    expect(textoCelula(null)).toBe('');
  });

  it('CPF: recompõe zeros que o Excel apagou; mais de 11 dígitos não é cortado', () => {
    expect(cpfDaCelula(CPF_ZERO.substring(1))).toBe(CPF_ZERO);
    expect(cpfDaCelula(`${CPF_A.substring(0, 3)}.${CPF_A.substring(3, 6)}.${CPF_A.substring(6, 9)}-${CPF_A.substring(9)}`)).toBe(CPF_A);
    expect(cpfDaCelula(`${CPF_A}9`)).toBe(`${CPF_A}9`);
  });

  it('acha os títulos (com acento e asterisco) depois de linhas de instrução; ignora linhas vazias', () => {
    const abas = [
      [['Instruções']],
      [
        ['Planilha de prestadores — DGT'],
        [],
        ['Nome completo *', 'CPF *', 'Função / cargo'],
        ['  Maria   Souza ', CPF_A, 'Eletricista'],
        ['', '', ''],
        ['João Lima', CPF_B]
      ]
    ];
    const r = lerLinhasPlanilha(abas);
    expect(r.erro).toBe('');
    expect(r.linhas).toEqual([
      { linha: 4, nome: 'Maria Souza', cpf: CPF_A, funcao: 'Eletricista' },
      { linha: 6, nome: 'João Lima', cpf: CPF_B, funcao: '' }
    ]);
  });

  it('erros: sem colunas, sem linhas, acima do limite', () => {
    expect(lerLinhasPlanilha([[['A', 'B'], ['1', '2']]]).erro).toMatch(/Nome.*CPF/);
    expect(lerLinhasPlanilha([[['Nome', 'CPF']]]).erro).toMatch(/nenhum prestador/);
    const muitas = [['Nome', 'CPF']].concat(Array.from({ length: LIMITE_LINHAS_PLANILHA + 1 }, (_, i) => [`P${i}`, CPF_A]));
    expect(lerLinhasPlanilha([muitas]).erro).toMatch(/limite/);
  });
});

describe('Planilha de prestadores — análise da importação', () => {

  const existentes = [
    { id: 'e1', nome: 'Maria Souza', funcao: 'Eletricista', cpf: CPF_A, ativo: true },
    { id: 'e2', nome: 'Carlos Antigo', funcao: 'Ajudante', cpf: CPF_ZERO, ativo: false },
    { id: 'e3', nome: 'José Sem Cpf', funcao: '', cpf: '', ativo: true }
  ];

  it('novo, igual, atualizar, reativar, completa CPF de quem estava sem; erros por linha', () => {
    const itens = analisarImportacao([
      { linha: 2, nome: 'Maria Souza', cpf: CPF_A, funcao: 'Eletricista' },
      { linha: 3, nome: 'Maria Souza', cpf: CPF_A, funcao: 'Supervisora' },
      { linha: 4, nome: 'Carlos Antigo', cpf: CPF_ZERO, funcao: '' },
      { linha: 5, nome: 'jose sem cpf', cpf: CPF_B, funcao: 'Pedreiro' },
      { linha: 6, nome: '', cpf: CPF_B, funcao: '' },
      { linha: 7, nome: 'Fulano', cpf: '', funcao: '' },
      { linha: 8, nome: 'Beltrano', cpf: '11111111111', funcao: '' },
      { linha: 9, nome: 'Ciclano', cpf: cpfFicticio('555666777'), funcao: `CPF ${CPF_B}` }
    ], existentes);
    expect(itens.map(i => [i.linha, i.acao, i.existenteId || ''])).toEqual([
      [2, 'igual', 'e1'],
      [3, 'erro', ''],
      [4, 'reativar', 'e2'],
      [5, 'atualizar', 'e3'],
      [6, 'erro', ''],
      [7, 'erro', ''],
      [8, 'erro', ''],
      [9, 'erro', '']
    ]);
    expect(itens[1].motivo).toMatch(/repetido na planilha \(linha 2\)/);
    expect(itens[7].motivo).toMatch(/fora da coluna CPF/);
    // A mensagem de erro nunca repete o CPF.
    itens.forEach(i => expect(i.motivo).not.toContain(CPF_A));
    expect(resumoImportacao(itens)).toEqual({ novo: 0, atualizar: 1, reativar: 1, igual: 1, erro: 5 });
  });

  it('cadastrado com função diferente → atualizar; desconhecido → novo', () => {
    const itens = analisarImportacao([
      { linha: 2, nome: 'Maria Souza', cpf: CPF_A, funcao: 'Supervisora' },
      { linha: 3, nome: 'Nova Pessoa', cpf: CPF_B, funcao: 'Técnica' }
    ], existentes);
    expect(itens.map(i => [i.acao, i.motivo])).toEqual([['atualizar', 'função diferente do cadastro'], ['novo', '']]);
  });
});
