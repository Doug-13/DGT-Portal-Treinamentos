import {
  IDocumentoFornecedor,
  IFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';

import {
  calcularSituacao,
  ISituacaoDocumental
} from './situacaoDocumental';

import {
  deveAvancarPorConferencia,
  ETAPAS_FLUXO_HOMOLOGACAO,
  pendenciasObrigatorias
} from './homologacao';

// ============================================================
// FORNECEDORES — avanço automático ao fim da conferência
// (deveAvancarPorConferencia). Dados fictícios.
// ============================================================

const hoje = new Date(2026, 10, 10); // 10/11/2026

const fornecedor = (extra: Partial<IFornecedor> = {}): IFornecedor => ({
  id: 'f1', razaoSocial: 'Empresa Teste', nomeFantasia: '', cnpj: '', categoria: 'Serviços',
  criticidade: '', status: 'Em homologação', uf: '', cidade: '', endereco: '',
  inscricaoEstadual: '', inscricaoMunicipal: '', regimeTributario: '',
  situacaoCadastral: '', dataSituacao: '', dataAbertura: '', naturezaJuridica: '', porte: '', cnaePrincipal: '',
  contatoComercial: { nome: '', email: '', telefone: '' },
  contatoFiscal: { nome: '', email: '', telefone: '' },
  contatoFinanceiro: { nome: '', email: '', telefone: '' },
  observacoes: '', ultimaConsultaCnpj: '', ultimaConsultaSancoes: '', resultadoSancoes: 'Não consultado',
  ativo: true, criadoEm: '',
  protocolo: '', origem: 'Portal', tipoSolicitacao: '', fichaRecebidaEm: '', cep: '', telefone: '', site: '',
  emailPedidos: '', porteDeclarado: '', categoriaFornecimento: '', descricaoFornecimento: '',
  contatoIntegridade: { nome: '', email: '', telefone: '' },
  faixaFaturamento: '', anexoSimples: '', previsaoMudancaRegime: '', bancarioConferido: false,
  questionario: {}, certificacoes: '', detalhamentoPositivas: '',
  classificacaoRisco: '', resultadoHomologacao: '', ressalvas: '', validadeCadastro: '', verificacoes: {},
  responsavelSuprimentos: '', responsavelCompliance: '',
  ultimaConsultaCertidoes: '', resultadoCertidoes: 'Não consultado', vencimentoCertidoes: '', assinaturaStatus: '',
  ...extra
});

const tipo = (id: string, extra: Partial<ITipoDocumentoFornecedor> = {}): ITipoDocumentoFornecedor => ({
  id, nome: id, descricao: '', categorias: [], obrigatorio: true, exigeValidade: true,
  visibilidade: 'Interno', ordem: 1, ativo: true, ...extra
});

const doc = (tipoId: string, vencimento: string): IDocumentoFornecedor => ({
  id: `${tipoId}-${vencimento}`, fornecedorId: 'f1', tipoId, tipoNome: tipoId, titulo: '', emissao: '2026-01-01',
  vencimento, arquivoUrl: '', arquivoNome: '', observacoes: '', situacao: 'Vigente', registradoPor: '', criadoEm: ''
});

const TIPOS = [
  tipo('Contrato social', { exigeValidade: false }),
  tipo('CND federal'),
  tipo('Certificado ISO', { obrigatorio: false })
];

const situacao = (documentos: IDocumentoFornecedor[], tipos: ITipoDocumentoFornecedor[] = TIPOS): ISituacaoDocumental =>
  calcularSituacao(fornecedor(), tipos, documentos, hoje);

const completa = (): ISituacaoDocumental => situacao([doc('Contrato social', ''), doc('CND federal', '2027-03-01')]);

describe('Avanço automático ao fim da conferência', () => {

  it('avança em Ficha recebida e em Documentos pendentes sem pendência obrigatória', () => {
    [ETAPAS_FLUXO_HOMOLOGACAO.fichaRecebida, ETAPAS_FLUXO_HOMOLOGACAO.documentosPendentes].forEach(etapa => {
      const d = deveAvancarPorConferencia({ etapaAtualId: etapa, aConferirRestantes: 0, situacao: completa() });
      expect(d.avancar).toBe(true);
      expect(d.motivo).toBe('avancar');
    });
  });

  it('não avança enquanto restar arquivo "A conferir"', () => {
    const d = deveAvancarPorConferencia({ etapaAtualId: ETAPAS_FLUXO_HOMOLOGACAO.documentosPendentes, aConferirRestantes: 1, situacao: completa() });
    expect(d.avancar).toBe(false);
    expect(d.motivo).toBe('aConferir');
    expect(d.faltam).toEqual([]);
  });

  it('não avança com obrigatório faltando e diz o que falta', () => {
    const d = deveAvancarPorConferencia({
      etapaAtualId: ETAPAS_FLUXO_HOMOLOGACAO.fichaRecebida,
      aConferirRestantes: 0,
      situacao: situacao([doc('Contrato social', '')])
    });
    expect(d.avancar).toBe(false);
    expect(d.motivo).toBe('pendencias');
    expect(d.faltam).toEqual(['CND federal']);
  });

  it('não avança com obrigatório vencido', () => {
    const d = deveAvancarPorConferencia({
      etapaAtualId: ETAPAS_FLUXO_HOMOLOGACAO.documentosPendentes,
      aConferirRestantes: 0,
      situacao: situacao([doc('Contrato social', ''), doc('CND federal', '2026-11-01')])
    });
    expect(d.avancar).toBe(false);
    expect(d.faltam).toEqual(['CND federal (vencido)']);
  });

  it('avança com opcional vencido (só obrigatório segura)', () => {
    const s = situacao([doc('Contrato social', ''), doc('CND federal', '2027-03-01'), doc('Certificado ISO', '2026-10-01')]);
    expect(s.vencidos).toBe(1);   // o opcional continua aparecendo como pendência na aba Documentos
    expect(pendenciasObrigatorias(s)).toEqual([]);
    expect(deveAvancarPorConferencia({ etapaAtualId: ETAPAS_FLUXO_HOMOLOGACAO.fichaRecebida, aConferirRestantes: 0, situacao: s }).avancar).toBe(true);
  });

  it('obrigatório "a vencer" não segura o avanço', () => {
    const s = situacao([doc('Contrato social', ''), doc('CND federal', '2026-11-20')]);
    expect(s.aVencer).toBe(1);
    expect(deveAvancarPorConferencia({ etapaAtualId: ETAPAS_FLUXO_HOMOLOGACAO.fichaRecebida, aConferirRestantes: 0, situacao: s }).avancar).toBe(true);
  });

  it('não avança em Análise Suprimentos (nem em outra etapa)', () => {
    [ETAPAS_FLUXO_HOMOLOGACAO.analiseSuprimentos, ETAPAS_FLUXO_HOMOLOGACAO.analiseJuridico, 'outra-etapa'].forEach(etapa => {
      const d = deveAvancarPorConferencia({ etapaAtualId: etapa, aConferirRestantes: 0, situacao: completa() });
      expect(d.avancar).toBe(false);
      expect(d.motivo).toBe('etapa');
    });
  });

  it('ciclo sem instância do fluxo: não avança e não dá erro', () => {
    expect(() => deveAvancarPorConferencia({ etapaAtualId: undefined, aConferirRestantes: 0, situacao: completa() })).not.toThrow();
    const d = deveAvancarPorConferencia({ etapaAtualId: '', aConferirRestantes: 0, situacao: completa() });
    expect(d.avancar).toBe(false);
    expect(d.motivo).toBe('semFluxo');
  });

  it('documento de colaborador não conta (só a situação da empresa)', () => {
    const tipos = [...TIPOS, tipo('ASO', { aplicaA: 'Colaborador' })];
    const d = deveAvancarPorConferencia({
      etapaAtualId: ETAPAS_FLUXO_HOMOLOGACAO.documentosPendentes,
      aConferirRestantes: 0,
      situacao: situacao([doc('Contrato social', ''), doc('CND federal', '2027-03-01')], tipos)
    });
    expect(d.avancar).toBe(true);
  });
});
