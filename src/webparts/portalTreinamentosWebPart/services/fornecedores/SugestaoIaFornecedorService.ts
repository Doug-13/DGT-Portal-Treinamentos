import {
  DataverseService
} from '../DataverseService';

import {
  API_CONSULTAR_FORNECEDOR,
  IDocumentoFornecedor,
  IFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';

import {
  caminhoDoArquivo,
  ISugestaoDocumentoIa,
  lerSugestao,
  mensagemFalhaIa,
  mimeDoArquivo,
  paraBase64,
  validarArquivoIa
} from './sugestaoIaDocumento';

// ============================================================
// FORNECEDORES — SUGESTÃO DA IA NA CONFERÊNCIA (chamadas)
//
// 1. ativa(): pergunta ao plugin se a configuração está ligada
//    (estadoIaConferencia); uma vez por sessão.
// 2. sugerir(): baixa o arquivo pela sessão do usuário (o
//    SharePointDocumentoService do site de Fornecedores — este arquivo
//    não importa @microsoft/sp-http, para os testes rodarem no Node),
//    confere tipo e tamanho (até 5 MB), envia ao plugin em base64 e
//    devolve a sugestão já conferida.
// Nada do arquivo, do base64 ou da resposta vai para o console.
// ============================================================

const limparGuid = (valor: string): string => (valor || '').replace(/[{}]/g, '').trim().toLowerCase();

// Mensagem do plugin (InvalidPluginExecutionException) sem o envelope do Dataverse.
const mensagemDoPlugin = (erro: unknown): string => {
  const bruto = erro instanceof Error ? erro.message : String(erro || '');
  const json = /\{[\s\S]*\}/.exec(bruto);
  if (json) {
    try {
      const d = JSON.parse(json[0]) as { error?: { message?: string } };
      if (d.error && d.error.message) {
        return d.error.message;
      }
    } catch {
      return bruto;
    }
  }
  return bruto;
};

// Leitura de arquivos do site de Fornecedores (SharePointDocumentoService).
export interface IArquivosSharePoint {
  urlSite: string;
  tamanhoArquivo: (caminhoServidor: string) => Promise<number>;
  baixarArquivo: (caminhoServidor: string) => Promise<ArrayBuffer>;
}

export class SugestaoIaFornecedorService {

  private readonly dataverse: DataverseService;
  private readonly arquivos?: IArquivosSharePoint;
  private estado?: Promise<boolean>;

  public constructor(dataverse: DataverseService, arquivos?: IArquivosSharePoint) {
    this.dataverse = dataverse;
    this.arquivos = arquivos;
  }

  // false também quando o plugin ainda não tem a ação (DLL antiga).
  public ativa(): Promise<boolean> {
    if (!this.estado) {
      this.estado = this.dataverse.chamarCustomApiJson(API_CONSULTAR_FORNECEDOR, { acao: 'estadoIaConferencia' })
        .then(r => r.ativo === true)
        .catch(() => false);
    }
    return this.estado;
  }

  public async sugerir(
    fornecedor: IFornecedor,
    recebido: IDocumentoFornecedor,
    tipos: ITipoDocumentoFornecedor[]
  ): Promise<ISugestaoDocumentoIa> {
    const arquivo = await this.baixar(recebido);
    return this.sugerirComArquivo(fornecedor, recebido, arquivo, tipos);
  }

  // Separado do download para os testes.
  public async sugerirComArquivo(
    fornecedor: IFornecedor,
    recebido: IDocumentoFornecedor,
    arquivo: { nome: string; bytes: Uint8Array },
    tipos: ITipoDocumentoFornecedor[]
  ): Promise<ISugestaoDocumentoIa> {
    const problema = validarArquivoIa(arquivo.nome, arquivo.bytes.length);
    if (problema) {
      throw new Error(problema);
    }
    let resposta: Record<string, unknown>;
    try {
      resposta = await this.dataverse.chamarCustomApiJson(API_CONSULTAR_FORNECEDOR, {
        acao: 'sugerirDocumentoIa',
        fornecedorId: limparGuid(fornecedor.id),
        documentoId: limparGuid(recebido.id),
        arquivoNome: arquivo.nome.substring(0, 255),
        conteudoBase64: paraBase64(arquivo.bytes),
        mimeType: mimeDoArquivo(arquivo.nome)
      });
    } catch (erro) {
      throw new Error(mensagemFalhaIa(mensagemDoPlugin(erro)));
    }
    return lerSugestao(resposta, tipos);
  }

  private async baixar(recebido: IDocumentoFornecedor): Promise<{ nome: string; bytes: Uint8Array }> {
    const nome = recebido.arquivoNome || recebido.titulo || '';
    const local = caminhoDoArquivo(recebido.arquivoUrl);
    // Só arquivos do site de Fornecedores (onde o Fluxo 2 grava os anexos).
    if (!this.arquivos || !local || local.site.toLowerCase() !== this.arquivos.urlSite.replace(/\/$/, '').toLowerCase()) {
      throw new Error(mensagemFalhaIa('o link do arquivo não permite a leitura automática'));
    }

    let bytes: Uint8Array;
    try {
      // Tamanho antes de baixar (não baixa 50 MB para recusar depois).
      const problema = validarArquivoIa(nome, await this.arquivos.tamanhoArquivo(local.caminho));
      if (problema) {
        throw new Error(problema);
      }
      bytes = new Uint8Array(await this.arquivos.baixarArquivo(local.caminho));
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro || '');
      throw new Error(/^(Arquivo|A sugestão automática aceita)/.test(motivo) ? motivo : mensagemFalhaIa(motivo));
    }
    return { nome, bytes };
  }
}
