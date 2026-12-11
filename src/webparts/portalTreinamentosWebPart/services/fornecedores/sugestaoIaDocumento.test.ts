import {
  DataverseService
} from '../DataverseService';

import {
  IDocumentoFornecedor,
  IFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';

import {
  caminhoDoArquivo,
  LIMITE_BYTES_IA,
  lerSugestao,
  MENSAGEM_ARQUIVO_GRANDE,
  mensagemFalhaIa,
  mimeDoArquivo,
  mostrarBotaoSugestaoIa,
  paraBase64,
  usouSugestao,
  validarArquivoIa
} from './sugestaoIaDocumento';

import {
  SugestaoIaFornecedorService
} from './SugestaoIaFornecedorService';

// ============================================================
// FORNECEDORES — sugestão da IA na conferência. Dados fictícios.
// ============================================================

const tipo = (id: string, extra: Partial<ITipoDocumentoFornecedor> = {}): ITipoDocumentoFornecedor => ({
  id, nome: `Tipo ${id}`, descricao: '', categorias: [], obrigatorio: true, exigeValidade: true,
  visibilidade: 'Interno', ordem: 1, ativo: true, ...extra
});

const TIPOS = [tipo('aaaa-1'), tipo('aaaa-2'), tipo('aaaa-col', { aplicaA: 'Colaborador' }), tipo('aaaa-off', { ativo: false })];

const recebido = (extra: Partial<IDocumentoFornecedor> = {}): IDocumentoFornecedor => ({
  id: 'doc-1', fornecedorId: 'f1', tipoId: '', tipoNome: '', titulo: 'cnd.pdf', emissao: '', vencimento: '',
  arquivoUrl: 'https://exemplo.sharepoint.com/sites/Fornecedores/Documentos%20Compartilhados/Fornecedores/Empresa/cnd.pdf',
  arquivoNome: 'cnd.pdf', observacoes: '', situacao: 'A conferir', registradoPor: '', criadoEm: '', ...extra
});

const fornecedor = { id: '{F1}', razaoSocial: 'Empresa Teste' } as unknown as IFornecedor;

describe('Sugestão da IA — arquivo', () => {

  it('aceita só PDF, JPG e PNG', () => {
    expect(mimeDoArquivo('Contrato.PDF')).toBe('application/pdf');
    expect(mimeDoArquivo('foto.jpeg')).toBe('image/jpeg');
    expect(mimeDoArquivo('foto.JPG')).toBe('image/jpeg');
    expect(mimeDoArquivo('print.png')).toBe('image/png');
    expect(mimeDoArquivo('ficha.docx')).toBe('');
  });

  it('limite de 5 MB', () => {
    expect(validarArquivoIa('a.pdf', LIMITE_BYTES_IA)).toBe('');
    expect(validarArquivoIa('a.pdf', LIMITE_BYTES_IA + 1)).toBe(MENSAGEM_ARQUIVO_GRANDE);
    expect(validarArquivoIa('a.pdf', 0)).toBe('Arquivo vazio.');
    expect(validarArquivoIa('a.xlsx', 100)).toMatch(/só PDF, JPG ou PNG/);
  });

  it('configuração desligada esconde o botão', () => {
    expect(mostrarBotaoSugestaoIa(false, recebido())).toBe(false);
    expect(mostrarBotaoSugestaoIa(true, recebido())).toBe(true);
    expect(mostrarBotaoSugestaoIa(true, recebido({ arquivoNome: 'planilha.xlsx' }))).toBe(false);
    expect(mostrarBotaoSugestaoIa(true, recebido({ arquivoUrl: '' }))).toBe(false);
  });

  it('link do SharePoint vira site e caminho; link de compartilhamento não', () => {
    expect(caminhoDoArquivo(recebido().arquivoUrl)).toEqual({
      site: 'https://exemplo.sharepoint.com/sites/Fornecedores',
      caminho: '/sites/Fornecedores/Documentos Compartilhados/Fornecedores/Empresa/cnd.pdf'
    });
    expect(caminhoDoArquivo(`${recebido().arquivoUrl}?web=1`)).toBeDefined();
    expect(caminhoDoArquivo('https://exemplo.sharepoint.com/:b:/s/Fornecedores/EabcXYZ')).toBeUndefined();
    expect(caminhoDoArquivo('https://outro.com/sites/x/a.pdf')).toBeUndefined();
    expect(caminhoDoArquivo('não é url')).toBeUndefined();
  });

  it('base64 de arquivo grande sem estourar a pilha', () => {
    const bytes = new Uint8Array(300000).map((_, i) => i % 256);
    const b64 = paraBase64(bytes);
    expect(b64.length).toBe(Math.ceil(bytes.length / 3) * 4);
    expect(paraBase64(new Uint8Array([77, 97, 110]))).toBe('TWFu');
  });
});

describe('Sugestão da IA — resposta', () => {

  it('tipo só entre os ativos da empresa; datas válidas', () => {
    const s = lerSugestao({ tipoId: '{AAAA-2}', confianca: 'alta', dataEmissao: '2026-11-01', dataValidade: '2027-04-30', cnpjConfere: true, observacao: 'ok' }, TIPOS);
    expect(s.tipoId).toBe('aaaa-2');
    expect(s.confianca).toBe('alta');
    expect(s.cnpjConfere).toBe(true);

    expect(lerSugestao({ tipoId: 'aaaa-col', confianca: 'alta' }, TIPOS).tipoId).toBe('');
    expect(lerSugestao({ tipoId: 'aaaa-off', confianca: 'alta' }, TIPOS).confianca).toBe('baixa');
    expect(lerSugestao({ tipoId: null, dataEmissao: '2026-02-30', dataValidade: 'amanhã' }, TIPOS)).toMatchObject({ tipoId: '', dataEmissao: '', dataValidade: '' });
    expect(lerSugestao({ dataEmissao: '2026-11-01', dataValidade: '2026-10-01' }, TIPOS).dataValidade).toBe('');
    expect(lerSugestao({ cnpjConfere: null }, TIPOS).cnpjConfere).toBeUndefined();
    expect(lerSugestao({ cnpjConfere: false }, TIPOS).cnpjConfere).toBe(false);
  });

  it('mensagem de falha curta e sem base64', () => {
    const m = mensagemFalhaIa(new Error(`erro ${'JVBERi0xLjQK'.repeat(20)} no plugin`));
    expect(m).not.toMatch(/JVBERi0xLjQKJVBERi0x/);
    expect(m).toMatch(/Faça a conferência manualmente/);
    expect(m.length).toBeLessThan(320);
  });

  it('histórico só quando a analista confirma com a sugestão', () => {
    const s = lerSugestao({ tipoId: 'aaaa-1', dataEmissao: '2026-11-01' }, TIPOS);
    expect(usouSugestao(s, { tipoId: 'aaaa-1', emissao: '2026-12-01', vencimento: '' })).toBe(true);
    expect(usouSugestao(s, { tipoId: 'aaaa-2', emissao: '2026-11-01', vencimento: '' })).toBe(true);
    expect(usouSugestao(s, { tipoId: 'aaaa-2', emissao: '2026-12-01', vencimento: '' })).toBe(false);
    expect(usouSugestao(undefined, { tipoId: 'aaaa-1', emissao: '', vencimento: '' })).toBe(false);
  });
});

describe('Sugestão da IA — chamada ao plugin', () => {

  const espionarConsole = (): jest.SpyInstance[] =>
    (['log', 'info', 'warn', 'error', 'debug'] as const).map(m => jest.spyOn(console, m).mockImplementation(() => undefined));

  afterEach(() => jest.restoreAllMocks());

  it('envia o arquivo em base64 e não escreve nada do conteúdo no console', async () => {
    const enviados: Array<Record<string, unknown>> = [];
    const dataverse = {
      chamarCustomApiJson: (_api: string, payload: Record<string, unknown>) => {
        enviados.push(payload);
        return Promise.resolve({ tipoId: 'aaaa-1', confianca: 'media', dataEmissao: '2026-11-01', dataValidade: null, cnpjConfere: false, observacao: '' });
      }
    } as unknown as DataverseService;
    const espioes = espionarConsole();

    const s = await new SugestaoIaFornecedorService(dataverse).sugerirComArquivo(
      fornecedor, recebido(), { nome: 'cnd.pdf', bytes: new Uint8Array([37, 80, 68, 70]) }, TIPOS);

    expect(s).toMatchObject({ tipoId: 'aaaa-1', confianca: 'media', cnpjConfere: false });
    expect(enviados[0]).toMatchObject({ acao: 'sugerirDocumentoIa', fornecedorId: 'f1', documentoId: 'doc-1', mimeType: 'application/pdf', conteudoBase64: 'JVBERg==' });
    espioes.forEach(e => expect(e).not.toHaveBeenCalled());
  });

  it('falha do plugin vira mensagem simples, sem o conteúdo', async () => {
    const dataverse = {
      chamarCustomApiJson: () => Promise.reject(new Error(`{"error":{"message":"A IA não respondeu a tempo. JVBERg==${'A'.repeat(80)}"}}`))
    } as unknown as DataverseService;
    const espioes = espionarConsole();

    await expect(new SugestaoIaFornecedorService(dataverse).sugerirComArquivo(
      fornecedor, recebido(), { nome: 'cnd.pdf', bytes: new Uint8Array([1, 2, 3]) }, TIPOS))
      .rejects.toThrow(/^A sugestão automática não funcionou: A IA não respondeu a tempo\./);
    espioes.forEach(e => expect(e).not.toHaveBeenCalled());
  });

  it('arquivo acima de 5 MB nem chega ao plugin', async () => {
    const chamar = jest.fn();
    const dataverse = { chamarCustomApiJson: chamar } as unknown as DataverseService;
    await expect(new SugestaoIaFornecedorService(dataverse).sugerirComArquivo(
      fornecedor, recebido(), { nome: 'cnd.pdf', bytes: new Uint8Array(LIMITE_BYTES_IA + 1) }, TIPOS))
      .rejects.toThrow(MENSAGEM_ARQUIVO_GRANDE);
    expect(chamar).not.toHaveBeenCalled();
  });

  it('baixa pelo site de Fornecedores: confere o tamanho antes e recusa link de outro site', async () => {
    const baixar = jest.fn(() => Promise.resolve(new Uint8Array([37, 80, 68, 70]).buffer));
    const arquivos = { urlSite: 'https://exemplo.sharepoint.com/sites/Fornecedores', tamanhoArquivo: jest.fn(() => Promise.resolve(4)), baixarArquivo: baixar };
    const enviados: Array<Record<string, unknown>> = [];
    const dataverse = {
      chamarCustomApiJson: (_api: string, payload: Record<string, unknown>) => { enviados.push(payload); return Promise.resolve({ tipoId: 'aaaa-1' }); }
    } as unknown as DataverseService;
    const servico = new SugestaoIaFornecedorService(dataverse, arquivos);

    await expect(servico.sugerir(fornecedor, recebido(), TIPOS)).resolves.toMatchObject({ tipoId: 'aaaa-1' });
    expect(arquivos.tamanhoArquivo).toHaveBeenCalledWith('/sites/Fornecedores/Documentos Compartilhados/Fornecedores/Empresa/cnd.pdf');
    expect(enviados[0].conteudoBase64).toBe('JVBERg==');

    await expect(servico.sugerir(fornecedor, recebido({ arquivoUrl: 'https://exemplo.sharepoint.com/sites/Outro/Docs/cnd.pdf' }), TIPOS))
      .rejects.toThrow(/não permite a leitura automática/);

    arquivos.tamanhoArquivo.mockImplementation(() => Promise.resolve(LIMITE_BYTES_IA + 1));
    baixar.mockClear();
    await expect(servico.sugerir(fornecedor, recebido(), TIPOS)).rejects.toThrow(MENSAGEM_ARQUIVO_GRANDE);
    expect(baixar).not.toHaveBeenCalled();
  });

  it('configuração desligada (ou DLL antiga) = sem botão', async () => {
    const desligada = { chamarCustomApiJson: () => Promise.resolve({ ativo: false }) } as unknown as DataverseService;
    const antiga = { chamarCustomApiJson: () => Promise.reject(new Error('acao deve ser ...')) } as unknown as DataverseService;
    const ligada = { chamarCustomApiJson: () => Promise.resolve({ ativo: true }) } as unknown as DataverseService;
    await expect(new SugestaoIaFornecedorService(desligada).ativa()).resolves.toBe(false);
    await expect(new SugestaoIaFornecedorService(antiga).ativa()).resolves.toBe(false);
    await expect(new SugestaoIaFornecedorService(ligada).ativa()).resolves.toBe(true);
  });
});
