// SharePoint simulado (antes dos imports, para o mock valer).
jest.mock('../sharepoint/SharePointDocumentoService', () => ({
  SharePointDocumentoService: class {}
}));

import { FornecedoresService } from './FornecedoresService';
import { DataverseService } from '../DataverseService';
import {
  ICicloHomologacao,
  IDeclaracoesFicha,
  IDocumentoFornecedor,
  IFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';
import {
  bloqueioEnvioJuridico,
  declaracoesAssinadasManualmente,
  exigeProcuracao,
  fichaAssinada,
  podeMarcarPoderesConferidos,
  poderesConferidos,
  qsaPedeConferencia,
  representanteMudou,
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

  // Caso real (dez/2026): ficha assinada durante a queda do webhook e
  // registrada à mão em Documentos.
  it('ficha registrada à mão (documento Vigente) libera o envio ao Jurídico', () => {
    const semAssinatura = forn({ declaracoes: { aceitas: false, representante: '', cargo: '', local: '', data: '', situacao: 'Aguardando assinatura' } });
    expect(bloqueioEnvioJuridico(semAssinatura, ciclo('Cadastro inicial'), 'analise-suprimentos', 'enviado', true)).toBe('');
    expect(bloqueioEnvioJuridico(semAssinatura, ciclo('Cadastro inicial'), 'analise-suprimentos', 'enviado', false)).toMatch(/registre a ficha assinada em Documentos/);
  });

  it('registro manual marca as declarações como assinadas (data = emissão, sem envelope)', () => {
    const aguardando: IDeclaracoesFicha = {
      aceitas: false, representante: 'Fulano de Tal', cargo: 'Sócio', local: 'Cidade', data: '2026-12-01',
      situacao: 'Aguardando assinatura', envelopeId: 'env-antigo', reenviadaEm: '2026-12-05'
    };
    const novo = declaracoesAssinadasManualmente(aguardando, '2026-12-10', { id: 'doc-1', url: 'https://x/ficha.pdf' });
    expect(novo).toBeDefined();
    expect(novo!.representante).toBe('Fulano de Tal');
    expect(novo!.aceitas).toBe(true);
    expect(novo!.envelopeId).toBeUndefined();
    expect(novo!.documentoId).toBe('doc-1');
    expect(novo!.origem).toBe('registro manual');
    const sd = situacaoDeclaracoes(novo);
    expect(sd.estado).toBe('assinadas');
    expect(sd.texto).toBe('Assinadas em 10/12/2026 (registro manual)');
    expect(fichaAssinada(forn({ declaracoes: novo }))).toBe(true);
    // sem declarações (cadastro feito no portal) também marca
    expect(situacaoDeclaracoes(declaracoesAssinadasManualmente(undefined, '2026-12-10', {})).estado).toBe('assinadas');
    // já assinadas pelo Clicksign: não mexe; emissão inválida: não mexe
    expect(declaracoesAssinadasManualmente({ ...aguardando, assinadoEm: '2026-12-08T14:30:00Z' }, '2026-12-10', {})).toBeUndefined();
    expect(declaracoesAssinadasManualmente(aguardando, '', {})).toBeUndefined();
  });

  it('registrar a ficha assinada em Documentos grava as declarações e o histórico', async () => {
    const atualizados: Array<Record<string, unknown>> = [];
    const historico: string[] = [];
    const dataverse = {
      criarRegistro: (tabela: string, dados: Record<string, unknown>) => {
        if (tabela.indexOf('historico') >= 0) { historico.push(String(dados.dgt_name)); }
        return Promise.resolve('11111111-1111-1111-1111-111111111111');
      },
      referenciaLookup: () => Promise.resolve('/x(1)'),
      atualizarRegistro: (_t: string, _id: string, dados: Record<string, unknown>) => { atualizados.push(dados); return Promise.resolve(); },
      listarRegistros: () => Promise.resolve([{ dgt_declaracoes: JSON.stringify({ aceitas: false, representante: 'Fulano', cargo: '', local: '', data: '', situacao: 'Aguardando assinatura' }) }])
    } as unknown as DataverseService;
    const servico = new FornecedoresService(dataverse);
    const tipo = { id: 't1', nome: 'Ficha cadastral assinada (SUP-CPL-01)', descricao: '', categorias: [], obrigatorio: true, exigeValidade: false, visibilidade: 'Interno', ordem: 100, ativo: true } as ITipoDocumentoFornecedor;
    await servico.registrarDocumento(forn({ status: 'Em homologação' }),
      { tipo, emissao: '2026-12-10', vencimento: '', linkArquivo: 'https://x/ficha.pdf', observacoes: '', titulo: '' } as never, [], 'Analista');
    const gravado = atualizados.filter(d => d.dgt_declaracoes)[0];
    expect(gravado).toBeDefined();
    expect(situacaoDeclaracoes(JSON.parse(String(gravado.dgt_declaracoes))).estado).toBe('assinadas');
    expect(historico).toContain('Ficha marcada como assinada (registro manual)');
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

  it('"Conferir" alerta sem exigir procuração; "Conferido" tira a exigência', () => {
    const procuracao: ITipoDocumentoFornecedor = {
      id: 't1', nome: 'Procuração / instrumento de poderes', descricao: '', categorias: [], obrigatorio: false,
      exigeValidade: false, visibilidade: 'Interno', ordem: 19, ativo: true
    };
    expect(exigeProcuracao(forn({ representanteQsa: 'Conferir' }))).toBe(false);
    expect(qsaPedeConferencia(forn({ representanteQsa: 'Conferir' }))).toBe(true);
    expect(calcularSituacao(forn({ representanteQsa: 'Conferir' }), [procuracao], []).faltando).toBe(0);
    expect(exigeProcuracao(forn({ representanteQsa: 'Conferido' }))).toBe(false);
    expect(poderesConferidos(forn({ representanteQsa: 'Conferido' }))).toBe(true);
    expect(calcularSituacao(forn({ representanteQsa: 'Conferido' }), [procuracao], []).faltando).toBe(0);
    // botão só quando há alerta
    expect(podeMarcarPoderesConferidos(forn({ representanteQsa: 'Não consta' }))).toBe(true);
    expect(podeMarcarPoderesConferidos(forn({ representanteQsa: 'Conferir' }))).toBe(true);
    expect(podeMarcarPoderesConferidos(forn({ representanteQsa: 'Consta' }))).toBe(false);
    expect(podeMarcarPoderesConferidos(forn({ representanteQsa: 'Conferido' }))).toBe(false);
  });

  it('marcar "Conferido" grava o valor e registra no histórico (sem nomes do QSA)', async () => {
    const atualizados: Array<Record<string, unknown>> = [];
    const historico: Array<Record<string, unknown>> = [];
    const dataverse = {
      atualizarRegistro: (_t: string, _id: string, dados: Record<string, unknown>) => { atualizados.push(dados); return Promise.resolve(); },
      criarRegistro: (_t: string, dados: Record<string, unknown>) => { historico.push(dados); return Promise.resolve('h'); },
      referenciaLookup: () => Promise.resolve('/x(1)')
    } as unknown as DataverseService;
    const servico = new FornecedoresService(dataverse);
    await servico.marcarPoderesConferidos(forn({ representanteQsa: 'Não consta' }), 'cláusula 7ª do contrato social', 'Analista');
    expect(atualizados).toEqual([{ dgt_representanteqsa: 'Conferido' }]);
    expect(historico[0].dgt_name).toBe('Poderes do representante conferidos');
    expect(String(historico[0].dgt_descricao)).toMatch(/"Não consta" → "Conferido"/);
    expect(historico[0].dgt_usuarionome).toBe('Analista');
  });

  it('trocar o representante limpa a comparação com o QSA (inclusive "Conferido")', async () => {
    expect(representanteMudou('João da Silva', ' joao  da silva ')).toBe(false);
    expect(representanteMudou('João da Silva', 'Pedro Souza')).toBe(true);

    const atualizados: Array<Record<string, unknown>> = [];
    const dataverse = {
      atualizarRegistro: (_t: string, _id: string, dados: Record<string, unknown>) => { atualizados.push(dados); return Promise.resolve(); },
      criarRegistro: () => Promise.resolve('h'),
      referenciaLookup: () => Promise.resolve('/x(1)')
    } as unknown as DataverseService;
    const servico = new FornecedoresService(dataverse);
    const dec = (representante: string): IDeclaracoesFicha => ({ aceitas: false, representante, cargo: 'Sócio', local: 'Porto Alegre', data: '2026-12-01' });
    const contato = { nome: '', email: '', telefone: '' };
    const anterior = forn({
      representanteQsa: 'Conferido', declaracoes: dec('João da Silva'),
      contatoComercial: contato, contatoFiscal: contato, contatoFinanceiro: contato, contatoIntegridade: contato
    } as Partial<IFornecedor>);

    await servico.atualizarFornecedor({ ...anterior, declaracoes: dec('Pedro Souza') }, anterior, 'Retificação do fornecedor', 'Analista');
    expect(atualizados[0].dgt_representanteqsa).toBe('');

    // só o cargo mudou: mantém
    await servico.atualizarFornecedor({ ...anterior, declaracoes: { ...dec('João da Silva'), cargo: 'Administrador' } }, anterior, 'Retificação', 'Analista');
    expect(atualizados[1].dgt_representanteqsa).toBeUndefined();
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

describe('Outros anexos (anexos avulsos)', () => {
  const tipoAvulso: ITipoDocumentoFornecedor = {
    id: 't-av', nome: 'Outros anexos', descricao: '', categorias: [], obrigatorio: false,
    exigeValidade: false, visibilidade: 'Interno', ordem: 200, ativo: true
  };
  const tipoComum: ITipoDocumentoFornecedor = { ...tipoAvulso, id: 't-cs', nome: 'Contrato social', ordem: 15 };
  const vigente = (id: string, tipoId: string): IDocumentoFornecedor => ({
    id, fornecedorId: 'f1', tipoId, tipoNome: '', titulo: 'Anterior', emissao: '2026-11-01', vencimento: '',
    arquivoUrl: '', arquivoNome: '', observacoes: '', situacao: 'Vigente' as const, registradoPor: '', criadoEm: ''
  });

  interface IMontado {
    servico: FornecedoresService;
    atualizados: Array<{ id: string; dados: Record<string, unknown> }>;
    criados: Array<{ tabela: string; dados: Record<string, unknown> }>;
  }
  const montar = (): IMontado => {
    const atualizados: Array<{ id: string; dados: Record<string, unknown> }> = [];
    const criados: Array<{ tabela: string; dados: Record<string, unknown> }> = [];
    const dataverse = {
      criarRegistro: (tabela: string, dados: Record<string, unknown>) => { criados.push({ tabela, dados }); return Promise.resolve('novo'); },
      atualizarRegistro: (_t: string, id: string, dados: Record<string, unknown>) => { atualizados.push({ id, dados }); return Promise.resolve(); },
      referenciaLookup: () => Promise.resolve('/x(1)')
    } as unknown as DataverseService;
    return { servico: new FornecedoresService(dataverse), atualizados, criados };
  };

  it('um anexo novo não substitui o anterior; os demais tipos continuam substituindo', async () => {
    const avulso = montar();
    await avulso.servico.registrarDocumento(forn(), {
      tipo: tipoAvulso, titulo: 'Proposta comercial 2026', emissao: '2026-12-10', vencimento: '', observacoes: '',
      linkArquivo: 'https://exemplo.sharepoint.com/proposta.pdf'
    }, [vigente('d1', 't-av'), vigente('d2', 't-av')], 'Analista');
    expect(avulso.atualizados).toEqual([]);
    const doc = avulso.criados.filter(c => c.tabela === 'dgt_fornecedordocumento')[0];
    expect(doc.dados.dgt_name).toBe('Proposta comercial 2026');
    const hist = avulso.criados.filter(c => c.tabela === 'dgt_fornecedorhistorico')[0];
    expect(hist.dados.dgt_name).toBe('Anexo adicionado');

    const comum = montar();
    await comum.servico.registrarDocumento(forn(), {
      tipo: tipoComum, titulo: 'Contrato social', emissao: '2026-12-10', vencimento: '', observacoes: '',
      linkArquivo: 'https://exemplo.sharepoint.com/cs.pdf'
    }, [vigente('d3', 't-cs')], 'Analista');
    expect(comum.atualizados).toEqual([{ id: 'd3', dados: { dgt_situacao: 'Substituído' } }]);
  });
});
