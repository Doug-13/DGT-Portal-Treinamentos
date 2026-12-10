// SharePoint simulado (antes dos imports, para o mock valer).
jest.mock('../sharepoint/SharePointDocumentoService', () => ({
  SharePointDocumentoService: class {}
}));

import { FornecedoresService } from './FornecedoresService';
import { DataverseService } from '../DataverseService';
import {
  ICicloHomologacao,
  IFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';
import {
  bloqueioEnvioJuridico,
  exigeProcuracao,
  fichaAssinada,
  foiReativado,
  recebeEnvios,
  situacaoDeclaracoes,
  situacaoRevisao,
  validadePadraoCadastro
} from './regrasCadastro';
import { calcularSituacao } from './situacaoDocumental';
import { dadosConclusaoPeloFluxo } from './homologacao';

// ============================================================
// FORNECEDORES — ficha assinada (Clicksign), suspensos/inativos,
// revisão periódica e procuração. Dados fictícios.
// ============================================================

const forn = (extra: Partial<IFornecedor> = {}): IFornecedor => ({
  id: 'f1', razaoSocial: 'Empresa Exemplo Ltda', status: 'Homologado', ativo: true, categoria: '',
  protocolo: 'FORN-2026-0001', emailPedidos: 'nf@exemplo.com.br', validadeCadastro: '',
  ...extra
} as unknown as IFornecedor);

const ciclo = (motivo: string): ICicloHomologacao => ({ motivo } as unknown as ICicloHomologacao);

describe('Quem recebe envios', () => {
  it('suspenso ou inativo não recebe', () => {
    expect(recebeEnvios(forn())).toBe(true);
    expect(recebeEnvios(forn({ status: 'Suspenso' }))).toBe(false);
    expect(recebeEnvios(forn({ ativo: false }))).toBe(false);
  });

  it('reativação é detectada para sugerir o ciclo', () => {
    expect(foiReativado(forn({ status: 'Suspenso' }), forn({ status: 'Homologado' }))).toBe(true);
    expect(foiReativado(forn({ ativo: false }), forn({ ativo: true }))).toBe(true);
    expect(foiReativado(forn(), forn())).toBe(false);
  });

  it('"Solicitar documentos" e "Abrir ciclo" recusam fornecedor suspenso', async () => {
    const criados: string[] = [];
    const dataverse = {
      criarRegistro: (tabela: string) => { criados.push(tabela); return Promise.resolve('x'); },
      referenciaLookup: () => Promise.resolve('/x(1)')
    } as unknown as DataverseService;
    const servico = new FornecedoresService(dataverse);
    await expect(servico.solicitarDocumentos(forn({ status: 'Suspenso' }), ['Contrato social'], '', 'Admin'))
      .rejects.toThrow(/suspenso ou inativo/);
    await expect(servico.iniciarCiclo(forn({ ativo: false }), [], 'Atualização periódica', 'Admin'))
      .rejects.toThrow(/suspenso ou inativo/);
    expect(criados).toHaveLength(0);
  });
});

describe('Declarações e ficha assinada', () => {
  it('situação: assinadas, aguardando, aceitas no formulário', () => {
    const base = { aceitas: false, representante: 'Fulano', cargo: '', local: '', data: '2026-12-01' };
    const assinadas = situacaoDeclaracoes({ ...base, aceitas: true, situacao: 'Assinadas', assinadoEm: '2026-12-08T14:30:00Z', documentoUrl: 'https://x/f.pdf' });
    expect(assinadas.estado).toBe('assinadas');
    expect(assinadas.texto).toBe('Assinadas em 08/12/2026 (Clicksign)');
    expect(situacaoDeclaracoes({ ...base, situacao: 'Aguardando assinatura' }).estado).toBe('aguardando');
    expect(situacaoDeclaracoes({ ...base, aceitas: true }).estado).toBe('formulario');
    expect(situacaoDeclaracoes(undefined).estado).toBe('semFicha');
  });

  it('ficha reenviada pelo portal mostra a data do reenvio', () => {
    const d = { aceitas: false, representante: 'Fulano', cargo: '', local: '', data: '2026-12-01', situacao: 'Aguardando assinatura', reenviadaEm: '2026-12-10' };
    expect(situacaoDeclaracoes(d).estado).toBe('aguardando');
    expect(situacaoDeclaracoes(d).texto).toBe('Aguardando assinatura (reenviada em 10/12)');
  });

  it('assinatura de madrugada (UTC) mostra a data de Brasília', () => {
    expect(situacaoDeclaracoes({ aceitas: true, representante: '', cargo: '', local: '', data: '', assinadoEm: '2026-12-09T01:30:00Z' }).texto)
      .toBe('Assinadas em 08/12/2026 (Clicksign)');
  });

  it('cadastro inicial: sem ficha assinada não envia ao Jurídico', () => {
    const semAssinatura = forn({ declaracoes: { aceitas: false, representante: '', cargo: '', local: '', data: '', situacao: 'Aguardando assinatura' } });
    const assinado = forn({ declaracoes: { aceitas: true, representante: '', cargo: '', local: '', data: '', assinadoEm: '2026-12-08T14:30:00Z' } });
    expect(fichaAssinada(assinado)).toBe(true);
    expect(bloqueioEnvioJuridico(semAssinatura, ciclo('Cadastro inicial'), 'analise-suprimentos', 'enviado')).toMatch(/não foi assinada/);
    expect(bloqueioEnvioJuridico(assinado, ciclo('Cadastro inicial'), 'analise-suprimentos', 'enviado')).toBe('');
    // outros motivos, outras etapas e a devolução não bloqueiam
    expect(bloqueioEnvioJuridico(semAssinatura, ciclo('Atualização periódica'), 'analise-suprimentos', 'enviado')).toBe('');
    expect(bloqueioEnvioJuridico(semAssinatura, ciclo('Cadastro inicial'), 'analise-suprimentos', 'devolvido')).toBe('');
    expect(bloqueioEnvioJuridico(semAssinatura, ciclo('Cadastro inicial'), 'analise-juridico', 'aprovado')).toBe('');
  });
});

describe('Representante x QSA (procuração)', () => {
  it('"Não consta" torna a procuração obrigatória', () => {
    const procuracao: ITipoDocumentoFornecedor = {
      id: 't1', nome: 'Procuração / instrumento de poderes', descricao: '', categorias: [], obrigatorio: false,
      exigeValidade: false, visibilidade: 'Interno', ordem: 19, ativo: true
    };
    expect(exigeProcuracao(forn({ representanteQsa: 'Não consta' }))).toBe(true);
    expect(exigeProcuracao(forn({ representanteQsa: 'Consta' }))).toBe(false);
    const com = calcularSituacao(forn({ representanteQsa: 'Não consta' }), [procuracao], []);
    const sem = calcularSituacao(forn({ representanteQsa: 'Consta' }), [procuracao], []);
    expect(com.faltando).toBe(1);
    expect(sem.faltando).toBe(0);
  });
});

describe('Revisão periódica da base', () => {
  const hoje = new Date(2026, 11, 8);

  it('vencida, em até 30 dias, em dia e fora da revisão', () => {
    expect(situacaoRevisao(forn({ validadeCadastro: '2026-12-01' }), hoje)).toEqual({ estado: 'vencida', vence: '2026-12-01', dias: -7 });
    expect(situacaoRevisao(forn({ validadeCadastro: '2027-01-07' }), hoje).estado).toBe('em30');
    expect(situacaoRevisao(forn({ validadeCadastro: '2027-01-08' }), hoje).estado).toBe('ok');
    expect(situacaoRevisao(forn({ validadeCadastro: '' }), hoje).estado).toBe('sem');
    expect(situacaoRevisao(forn({ validadeCadastro: '2026-12-01', status: 'Suspenso' }), hoje).estado).toBe('sem');
    expect(situacaoRevisao(forn({ validadeCadastro: '2026-12-01', status: 'Em homologação' }), hoje).estado).toBe('sem');
  });

  it('validade padrão: 6 meses (fim de mês ajustado)', () => {
    expect(validadePadraoCadastro(new Date(2026, 11, 8))).toBe('2027-06-08');
    expect(validadePadraoCadastro(new Date(2026, 7, 31))).toBe('2027-02-28');
  });

  it('aprovação pelo fluxo sem validade informada usa o padrão', () => {
    const c = { classificacaoRisco: 'Baixo', ressalvas: '', validadeCadastro: '', verificacoes: {}, responsavelSuprimentos: '', responsavelCompliance: '' } as unknown as ICicloHomologacao;
    expect(dadosConclusaoPeloFluxo(c, false, {}, 'Aprovado', '').validadeCadastro).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dadosConclusaoPeloFluxo(c, false, {}, 'Reprovado', 'motivo').validadeCadastro).toBe('');
    expect(dadosConclusaoPeloFluxo(c, false, { validadeCadastro: '2027-03-01' }, 'Aprovado', '').validadeCadastro).toBe('2027-03-01');
  });
});
