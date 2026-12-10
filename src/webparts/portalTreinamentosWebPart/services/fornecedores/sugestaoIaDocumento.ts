import {
  IDocumentoFornecedor,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';

// ============================================================
// FORNECEDORES — SUGESTÃO DA IA NA CONFERÊNCIA (regras puras)
//
// No "Conferir" de um documento "A conferir", o botão "Sugerir com IA"
// baixa o arquivo (sessão do usuário no SharePoint), envia em base64 ao
// plugin (ação sugerirDocumentoIa) e preenche tipo e datas com o selo
// "Sugerido pela IA: confira". A analista SEMPRE confirma.
//
// Desligada por padrão: o plugin só responde com
// "iaConferenciaDocumentos": true na configuração do passo; sem isso o
// botão não aparece. Nada do arquivo nem da resposta vai para console,
// histórico ou Dataverse.
// ============================================================

export const LIMITE_BYTES_IA = 5 * 1024 * 1024;

export const MENSAGEM_ARQUIVO_GRANDE = 'Arquivo grande demais para a sugestão automática';

export const SELO_SUGESTAO_IA = 'Sugerido pela IA: confira';

export const ALERTA_CNPJ_IA = 'O CNPJ do documento não confere com o do fornecedor';

export type ConfiancaIa = 'alta' | 'media' | 'baixa';

export interface ISugestaoDocumentoIa {
  tipoId: string;        // '' = a IA não reconheceu um tipo da lista
  tipoNome: string;
  confianca: ConfiancaIa;
  dataEmissao: string;   // yyyy-mm-dd ou ''
  dataValidade: string;  // yyyy-mm-dd ou ''
  cnpjConfere: boolean | undefined;   // undefined = documento sem CNPJ
  observacao: string;
}

// PDF, JPG ou PNG (pela extensão); '' = não aceito.
export const mimeDoArquivo = (nome: string): string => {
  const n = (nome || '').trim().toLowerCase();
  if (/\.pdf$/.test(n)) { return 'application/pdf'; }
  if (/\.jpe?g$/.test(n)) { return 'image/jpeg'; }
  if (/\.png$/.test(n)) { return 'image/png'; }
  return '';
};

// Vazio = pode enviar.
export const validarArquivoIa = (nome: string, tamanho: number): string => {
  if (!mimeDoArquivo(nome)) {
    return 'A sugestão automática aceita só PDF, JPG ou PNG.';
  }
  if (!tamanho) {
    return 'Arquivo vazio.';
  }
  return tamanho > LIMITE_BYTES_IA ? MENSAGEM_ARQUIVO_GRANDE : '';
};

const nomeDoRecebido = (d: Pick<IDocumentoFornecedor, 'arquivoNome' | 'titulo'>): string =>
  d.arquivoNome || d.titulo || '';

// Botão "Sugerir com IA": configuração ligada, arquivo com link e de um
// tipo aceito.
export const mostrarBotaoSugestaoIa = (
  ativa: boolean,
  recebido: Pick<IDocumentoFornecedor, 'arquivoUrl' | 'arquivoNome' | 'titulo'>
): boolean =>
  ativa && !!(recebido.arquivoUrl || '').trim() && !!mimeDoArquivo(nomeDoRecebido(recebido));

// Link do arquivo → site e caminho no servidor. Link de compartilhamento
// ("/:b:/s/...") ou de outro domínio não tem como ser baixado: undefined.
export const caminhoDoArquivo = (url: string): { site: string; caminho: string } | undefined => {
  let u: URL;
  try {
    u = new URL((url || '').trim());
  } catch {
    return undefined;
  }
  if (u.protocol !== 'https:' || !/\.sharepoint\.com$/i.test(u.hostname)) {
    return undefined;
  }
  let caminho: string;
  try {
    caminho = decodeURIComponent(u.pathname);
  } catch {
    return undefined;
  }
  const m = /^\/(sites|teams)\/([^/]+)\/.+[^/]$/.exec(caminho);
  if (!m || caminho.indexOf('/_layouts/') >= 0 || caminho.indexOf('/:') >= 0) {
    return undefined;
  }
  return { site: `${u.origin}/${m[1]}/${m[2]}`, caminho };
};

// Base64 sem estourar a pilha em arquivos de alguns MB.
export const paraBase64 = (bytes: Uint8Array): string => {
  let binario = '';
  const passo = 0x8000;
  for (let i = 0; i < bytes.length; i += passo) {
    binario += String.fromCharCode.apply(undefined, Array.prototype.slice.call(bytes, i, i + passo) as number[]);
  }
  return btoa(binario);
};

const dataValida = (valor: unknown): string => {
  const v = typeof valor === 'string' ? valor.trim() : '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) { return ''; }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? v : '';
};

// Resposta do plugin → sugestão. Confere de novo no navegador: tipo só
// entre os ativos da empresa e datas válidas.
export const lerSugestao = (r: Record<string, unknown>, tipos: ITipoDocumentoFornecedor[]): ISugestaoDocumentoIa => {
  const id = typeof r.tipoId === 'string' ? r.tipoId.replace(/[{}]/g, '').toLowerCase() : '';
  const tipo = tipos.filter(t => t.ativo && t.aplicaA !== 'Colaborador' && t.id.toLowerCase() === id)[0];
  const confianca = r.confianca === 'alta' || r.confianca === 'media' ? r.confianca : 'baixa';
  const emissao = dataValida(r.dataEmissao);
  const validade = dataValida(r.dataValidade);
  return {
    tipoId: tipo ? tipo.id : '',
    tipoNome: tipo ? tipo.nome : '',
    confianca: tipo ? confianca : 'baixa',
    dataEmissao: emissao,
    dataValidade: validade && (!emissao || validade >= emissao) ? validade : '',
    cnpjConfere: r.cnpjConfere === true ? true : r.cnpjConfere === false ? false : undefined,
    observacao: typeof r.observacao === 'string' ? r.observacao.substring(0, 200) : ''
  };
};

// Mensagem simples para a tela: sem trechos longos (base64, JSON) e curta.
export const mensagemFalhaIa = (erro: unknown): string => {
  const bruto = erro instanceof Error ? erro.message : String(erro || '');
  const limpo = bruto
    .replace(/[A-Za-z0-9+/=]{60,}/g, '…')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 220);
  return `A sugestão automática não funcionou${limpo ? `: ${limpo}` : '.'} Faça a conferência manualmente.`;
};

// A analista confirmou COM a sugestão: algum campo final é o sugerido.
export const usouSugestao = (
  sugestao: ISugestaoDocumentoIa | undefined,
  final: { tipoId: string; emissao: string; vencimento: string }
): boolean =>
  !!sugestao && (
    (!!sugestao.tipoId && sugestao.tipoId === final.tipoId) ||
    (!!sugestao.dataEmissao && sugestao.dataEmissao === final.emissao) ||
    (!!sugestao.dataValidade && sugestao.dataValidade === final.vencimento));
