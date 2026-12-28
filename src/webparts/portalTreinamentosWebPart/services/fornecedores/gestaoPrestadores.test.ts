import {
  IColaboradorFornecedor,
  IDocumentoColaborador,
  IFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';
import {
  agruparPorEmpresa,
  faixaDoDocumento,
  filtrarItensGestao,
  montarItensGestao,
  ordenarPorVencimento,
  tiposNosItens
} from './gestaoPrestadores';

// ============================================================
// FORNECEDORES — gestão de prestadores terceiros (técnico de
// segurança). Dados fictícios; nenhum CPF.
// ============================================================

const HOJE = new Date(2026, 11, 24);

const tipo = (id: string, nome: string, obrigatorio: boolean): ITipoDocumentoFornecedor => ({
  id, nome, descricao: '', categorias: [], obrigatorio, exigeValidade: true, visibilidade: 'Interno', ordem: 1, ativo: true, aplicaA: 'Colaborador'
});
const TIPOS = [tipo('t-aso', 'ASO', true), tipo('t-nr', 'NR aplicável', false), tipo('t-int', 'Integração', true)];

const forn = (id: string, nome: string, ativo = true): Pick<IFornecedor, 'id' | 'razaoSocial' | 'protocolo' | 'ativo'> =>
  ({ id, razaoSocial: nome, protocolo: `FORN-2026-${id}`, ativo });
const prest = (id: string, fornecedorId: string, nome: string, ativo = true): Pick<IColaboradorFornecedor, 'id' | 'fornecedorId' | 'nome' | 'funcao' | 'ativo'> =>
  ({ id, fornecedorId, nome, funcao: 'Técnico', ativo });
const doc = (colaboradorId: string, tipoId: string, nomeTipo: string, vencimento: string, norma = ''): IDocumentoColaborador => ({
  id: `${colaboradorId}-${tipoId}-${norma}`, colaboradorId, tipoId, tipo: nomeTipo, norma, emissao: '2026-01-10', vencimento,
  arquivoUrl: 'https://x/doc.pdf', arquivoNome: '', observacoes: '', situacao: 'Vigente', registradoPor: '', criadoEm: '2026-01-10T00:00:00Z'
});

describe('Gestão de prestadores terceiros', () => {
  it('faixas: vencido/faltando, até 30 dias, em dia, sem validade', () => {
    expect(faixaDoDocumento(true, '', HOJE).faixa).toBe('vencido');
    expect(faixaDoDocumento(false, '2026-12-20', HOJE)).toEqual({ faixa: 'vencido', dias: -4, situacao: 'Vencido há 4 dia(s)' });
    expect(faixaDoDocumento(false, '2026-12-24', HOJE).situacao).toBe('Vence hoje');
    expect(faixaDoDocumento(false, '2027-01-23', HOJE).faixa).toBe('atencao');
    expect(faixaDoDocumento(false, '2027-01-24', HOJE).faixa).toBe('ok');
    expect(faixaDoDocumento(false, '', HOJE)).toEqual({ faixa: 'ok', situacao: 'Sem validade' });
  });

  const fornecedores = [forn('0001', 'Alfa Serviços'), forn('0002', 'Beta Manutenção'), forn('0003', 'Gama Inativa', false)];
  const prestadores = [
    prest('p1', '0001', 'Ana Exemplo'),
    prest('p2', '0001', 'Bruno Exemplo'),
    prest('p3', '0002', 'Carla Exemplo'),
    prest('p4', '0002', 'Davi Desligado', false),
    prest('p5', '0003', 'Eva Exemplo')
  ];
  const documentos = [
    doc('p1', 't-aso', 'ASO', '2026-12-01'),                 // vencido
    doc('p1', 't-int', 'Integração', '2027-06-01'),          // ok
    doc('p1', 't-nr', 'NR aplicável', '2027-01-10', 'NR-35'), // atenção
    doc('p2', 't-aso', 'ASO', '2027-08-01'),                 // ok; Integração faltando
    doc('p3', 't-aso', 'ASO', '2027-03-01'),
    doc('p3', 't-int', 'Integração', '2027-03-01'),
    doc('p4', 't-aso', 'ASO', '2026-01-01'),                 // prestador inativo: fora
    doc('p5', 't-aso', 'ASO', '2026-01-01')                  // fornecedor inativo: fora
  ];
  const itens = montarItensGestao(fornecedores, prestadores, documentos, TIPOS, HOJE);

  it('só prestadores ativos de fornecedores ativos; obrigatório sem documento = Faltando', () => {
    expect(itens.map(i => i.prestadorId).filter((v, i, a) => a.indexOf(v) === i).sort()).toEqual(['p1', 'p2', 'p3']);
    const faltando = itens.filter(i => i.faltando);
    expect(faltando.map(i => [i.prestadorNome, i.tipo])).toEqual([['Bruno Exemplo', 'Integração']]);
    expect(itens.filter(i => i.norma === 'NR-35')[0].faixa).toBe('atencao');
    // nenhum campo de CPF no item
    expect(Object.keys(itens[0]).some(k => /cpf/i.test(k))).toBe(false);
  });

  it('lista corrida: faltando e vencidos primeiro; filtros', () => {
    const ordenados = ordenarPorVencimento(itens);
    expect(ordenados[0].faltando).toBe(true);
    expect(ordenados[1].situacao).toMatch(/^Vencido/);
    expect(filtrarItensGestao(itens, { venceEmDias: 30 }).map(i => i.situacao).sort()).toEqual(['Faltando', 'Vence em 17 dia(s)', 'Vencido há 23 dia(s)']);
    expect(filtrarItensGestao(itens, { soVencidos: true })).toHaveLength(2);
    expect(filtrarItensGestao(itens, { fornecedorId: '0002' }).every(i => i.fornecedorNome === 'Beta Manutenção')).toBe(true);
    expect(filtrarItensGestao(itens, { tipo: 'NR-35' })).toHaveLength(1);
    expect(filtrarItensGestao(itens, { prestador: 'bru' }).every(i => i.prestadorNome === 'Bruno Exemplo')).toBe(true);
    expect(tiposNosItens(itens)).toEqual(['ASO', 'Integração', 'NR-35']);
  });

  it('por empresa: pior faixa primeiro, com contagens', () => {
    const grupos = agruparPorEmpresa(itens);
    expect(grupos.map(g => g.fornecedorNome)).toEqual(['Alfa Serviços', 'Beta Manutenção']);
    expect(grupos[0].faixa).toBe('vencido');
    expect(grupos[0].vencidos).toBe(2);
    expect(grupos[0].atencao).toBe(1);
    expect(grupos[1].faixa).toBe('ok');
  });
});
