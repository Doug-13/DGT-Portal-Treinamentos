// ============================================================
// CONECTOR DAS INTEGRAÇÕES (regras puras, sem acesso ao Dataverse)
//
// Cada integração (menu do usuário › Integrações) pode ter, em
// dgt_integracaoconfiguracao.dgt_configuracaojson, as regras do
// conector — sem código novo por integração:
//
//   entradas  um sistema de fora grava um pacote JSON em
//             dgt_integracaoentrada (rota = chave da entrada) e o
//             portal cria o registro no ambiente indicado, já com o
//             fluxo iniciado e os campos preenchidos.
//   saidas    quando um registro do ambiente indicado começa, muda de
//             etapa, conclui ou é cancelado, o plugin
//             IntegracaoSaidaPlugin chama o sistema de fora com o
//             corpo montado pelos marcadores ({codigo}, {campo:x}...).
//   autenticacao  Entra ID (aplicativo registrado): o segredo fica na
//             coluna protegida da integração, nunca neste JSON.
//
// Os nomes e marcadores DEVEM ser iguais aos de
//   server/DGT.Treinamentos.Plugins/IntegracaoConector.cs
// Documentação: docs/integracoes-conector.md
// ============================================================


// Etapa e botão: id/chave interno ou o nome/texto mostrado no editor.
const identificadorValido = (valor: string): boolean =>
  valor.length > 0 && valor.length <= 80 && !/[{}<>]/.test(valor) && !Array.from(valor).some(c => c.charCodeAt(0) < 32);

export type EventoSaida = 'inicio' | 'etapa' | 'concluido' | 'cancelado';

export const EVENTOS_SAIDA: EventoSaida[] = ['inicio', 'etapa', 'concluido', 'cancelado'];

export const METODOS_SAIDA = ['PATCH', 'POST', 'PUT'];

// Marcadores aceitos nas saídas (url e corpo). {campo:<chave>} lê um
// campo do registro (metadado do fluxo).
export const MARCADORES_SAIDA = [
  'codigo', 'titulo', 'situacao', 'situacaoChave', 'etapaAtual', 'evento', 'historico',
  'agora', 'link', 'registroId', 'url', 'ambiente', 'pastaAnexos'
];

export interface IAutenticacaoConector {
  tipo: 'entraId' | 'cabecalho' | 'nenhuma';
  tenantId?: string;
  clientId?: string;
  // Recurso do token (ex.: https://org.crm3.dynamics.com).
  recurso?: string;
  // tipo "cabecalho": nome do cabeçalho que leva o segredo.
  cabecalho?: string;
}

export type AcaoEntrada = 'criar' | 'avancar';

export interface IRotaEntrada {
  // Igual a dgt_integracaoentrada.dgt_rota.
  chave: string;
  // 'criar' (padrão): abre um registro novo no ambiente.
  // 'avancar': conclui a etapa de espera de um registro que já existe
  // (achado pelo campo "buscarPor" = dgt_idexterno do recebimento),
  // apertando o "botao" da "etapa" e gravando os "campos" recebidos.
  acao?: AcaoEntrada;
  buscarPor?: string;
  etapa?: string;
  botao?: string;
  // Chave do ambiente de destino (dgt_ambiente.dgt_chave).
  ambiente: string;
  // Sigla da área do registro.
  area?: string;
  // Modelos com {chave} dos dados recebidos.
  titulo?: string;
  descricao?: string;
  // Quem abre o registro ("Autor da revisão" no fluxo).
  solicitante?: { campoEmail?: string; padrao?: string };
  // Campos (do portal) cujo valor recebido é um e-mail a converter em
  // pessoa da plataforma (tipo "usuario").
  camposUsuario?: string[];
  // De/para: chave recebida → chave do campo no portal.
  // { "*": "*" } copia todas as chaves com o mesmo nome.
  campos?: Record<string, string>;
  // Mesmo identificador já recebido e com registro em andamento ou
  // concluído: "ignorar" (padrão) ou "criar" outro registro.
  duplicado?: 'ignorar' | 'criar';
}

export interface ISaidaConector {
  chave: string;
  ambiente: string;
  eventos: EventoSaida[];
  metodo: string;
  url: string;
  corpo?: Record<string, string>;
}

export interface IConfiguracaoConector {
  autenticacao?: IAutenticacaoConector;
  linkPortal?: string;
  entradas?: IRotaEntrada[];
  saidas?: ISaidaConector[];
}

export interface IResultadoValidacaoConector {
  configuracao?: IConfiguracaoConector;
  erros: string[];
  avisos: string[];
}

const CHAVE_VALIDA = /^[a-z0-9][a-z0-9-]{1,59}$/;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const texto = (valor: unknown): string =>
  valor === undefined || valor === null ? '' : String(valor).trim();

const marcadores = (modelo: string): string[] => {
  const encontrados: string[] = [];
  const regex = /\{([^{}]+)\}/g;
  let achado = regex.exec(modelo);
  while (achado) {
    encontrados.push(achado[1].trim());
    achado = regex.exec(modelo);
  }
  return encontrados;
};

// Mesma regra do servidor (IntegracaoConector.ValidarRegras): nomes com
// cara de credencial fora de "corpo"/"campos" (lá são nomes de campos do
// sistema de fora) e tokens colados em qualquer valor.
const CHAVE_SECRETA = /(segredo|senha|password|secret|token|api[-_]?key|apikey|chave[-_]?api|cookie)/i;
const TOKEN_COLADO = /eyJ[A-Za-z0-9_-]{10,}\./;

const procurarSegredos = (valor: unknown, caminho: string, dentroDeMapa: boolean): string[] => {
  if (typeof valor === 'string') {
    return TOKEN_COLADO.test(valor)
      ? [`Há um token colado nas regras (${caminho || 'raiz'}). Credenciais ficam só em "Segredo".`]
      : [];
  }
  if (!valor || typeof valor !== 'object') {
    return [];
  }
  if (Array.isArray(valor)) {
    return valor.reduce<string[]>((lista, item, indice) => lista.concat(procurarSegredos(item, `${caminho}[${indice}]`, dentroDeMapa)), []);
  }
  const objeto = valor as Record<string, unknown>;
  return Object.keys(objeto).reduce<string[]>((lista, chave) => {
    const aqui = caminho ? `${caminho}.${chave}` : chave;
    const problemas = !dentroDeMapa && CHAVE_SECRETA.test(chave)
      ? [`Não coloque segredos nas regras ("${aqui}"): salve o segredo na aba Segredo (coluna protegida).`]
      : [];
    return lista.concat(problemas, procurarSegredos(objeto[chave], aqui, dentroDeMapa || chave === 'corpo' || chave === 'campos'));
  }, []);
};

const marcadorSaidaValido = (marcador: string): boolean =>
  MARCADORES_SAIDA.indexOf(marcador) >= 0 || /^campo:[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)?$/.test(marcador) ||
  /^parecerEtapa:[^{}<>]{1,80}$/.test(marcador);

// Chave de ambiente preenchida e sem o texto de exemplo (<...>).
const ambienteValido = (valor: unknown): boolean => !!texto(valor) && !/[<>]/.test(texto(valor));

// Valida o JSON do conector (tela Integrações). Vazio = sem conector.
export const validarConfiguracaoConector = (
  json: string
): IResultadoValidacaoConector => {
  const erros: string[] = [];
  const avisos: string[] = [];
  const bruto = (json || '').trim();

  if (!bruto) {
    return { configuracao: {}, erros, avisos };
  }

  let dados: IConfiguracaoConector;
  try {
    dados = JSON.parse(bruto) as IConfiguracaoConector;
  } catch (falha) {
    return { erros: [`O texto não é um JSON válido: ${falha instanceof Error ? falha.message : String(falha)}`], avisos };
  }

  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    return { erros: ['O conector precisa ser um objeto JSON ({ ... }).'], avisos };
  }

  procurarSegredos(dados, '', false).forEach(problema => {
    if (erros.indexOf(problema) < 0) {
      erros.push(problema);
    }
  });

  const auth = dados.autenticacao;
  if (auth) {
    if (['entraId', 'cabecalho', 'nenhuma'].indexOf(auth.tipo) < 0) {
      erros.push('autenticacao.tipo deve ser "entraId", "cabecalho" ou "nenhuma".');
    }
    if (auth.tipo === 'entraId') {
      if (!GUID.test(texto(auth.tenantId))) {
        erros.push('autenticacao.tenantId: informe o id do locatário (GUID).');
      }
      if (!GUID.test(texto(auth.clientId))) {
        erros.push('autenticacao.clientId: informe o id do aplicativo registrado (GUID).');
      }
      if (!/^https:\/\/[^\s?#]+$/.test(texto(auth.recurso))) {
        erros.push('autenticacao.recurso: informe o endereço https do sistema (ex.: https://org.crm3.dynamics.com).');
      }
    }
    if (auth.tipo === 'cabecalho' && !/^[A-Za-z0-9-]{2,60}$/.test(texto(auth.cabecalho))) {
      erros.push('autenticacao.cabecalho: informe o nome do cabeçalho que leva o segredo (ex.: x-api-key).');
    }
  }

  if (dados.linkPortal !== undefined && texto(dados.linkPortal) && !/^https:\/\/[^\s]+$/.test(texto(dados.linkPortal))) {
    avisos.push('linkPortal: use o endereço https da página do portal; sem ele, o marcador {link} sai vazio.');
  }

  const chavesEntrada: string[] = [];
  (dados.entradas || []).forEach((rota, indice) => {
    const onde = `entradas[${indice}]`;
    if (!rota || typeof rota !== 'object') {
      erros.push(`${onde}: precisa ser um objeto.`);
      return;
    }
    if (!CHAVE_VALIDA.test(texto(rota.chave))) {
      erros.push(`${onde}.chave: use letras minúsculas, números e hífen (ex.: proposta-tecnica).`);
    } else if (chavesEntrada.indexOf(rota.chave) >= 0) {
      erros.push(`${onde}.chave: "${rota.chave}" repetida.`);
    } else {
      chavesEntrada.push(rota.chave);
    }
    if (!ambienteValido(rota.ambiente)) {
      erros.push(`${onde}.ambiente: escolha o ambiente de destino (o texto <...> é só do exemplo).`);
    }
    const avancar = rota.acao === 'avancar';
    if (rota.acao && ['criar', 'avancar'].indexOf(rota.acao) < 0) {
      erros.push(`${onde}.acao: use "criar" ou "avancar".`);
    }
    if (avancar) {
      if (!/^[a-z][A-Za-z0-9]{0,49}$/.test(texto(rota.buscarPor))) {
        erros.push(`${onde}.buscarPor: informe a chave do campo que identifica o registro (ex.: idOportunidadeCrm), ou registroPortal / codigoPortal (id ou código do registro no portal).`);
      }
      if (!identificadorValido(texto(rota.etapa))) {
        erros.push(`${onde}.etapa: informe a etapa de espera do fluxo, pelo nome que aparece no desenho (ex.: Aguardando CIGAM) ou pelo id.`);
      }
      if (!identificadorValido(texto(rota.botao))) {
        erros.push(`${onde}.botao: informe o botão da etapa de espera, pelo texto do botão (ex.: Oportunidade criada) ou pela chave.`);
      }
    } else if (!texto(rota.area)) {
      avisos.push(`${onde}.area: sem área, o responsável "Gestor da área" do fluxo fica sem ninguém.`);
    }
    if (rota.campos && (typeof rota.campos !== 'object' || Array.isArray(rota.campos))) {
      erros.push(`${onde}.campos: use um objeto { "chaveRecebida": "chaveNoPortal" } ou { "*": "*" }.`);
    }
    if (rota.camposUsuario && !Array.isArray(rota.camposUsuario)) {
      erros.push(`${onde}.camposUsuario: use uma lista de chaves.`);
    }
    if (rota.duplicado && ['ignorar', 'criar'].indexOf(rota.duplicado) < 0) {
      erros.push(`${onde}.duplicado: use "ignorar" ou "criar".`);
    }
  });

  const chavesSaida: string[] = [];
  (dados.saidas || []).forEach((saida, indice) => {
    const onde = `saidas[${indice}]`;
    if (!saida || typeof saida !== 'object') {
      erros.push(`${onde}: precisa ser um objeto.`);
      return;
    }
    if (!CHAVE_VALIDA.test(texto(saida.chave))) {
      erros.push(`${onde}.chave: use letras minúsculas, números e hífen.`);
    } else if (chavesSaida.indexOf(saida.chave) >= 0) {
      erros.push(`${onde}.chave: "${saida.chave}" repetida.`);
    } else {
      chavesSaida.push(saida.chave);
    }
    if (!ambienteValido(saida.ambiente)) {
      erros.push(`${onde}.ambiente: escolha o ambiente cujos registros disparam a saída (o texto <...> é só do exemplo).`);
    }
    if (!Array.isArray(saida.eventos) || saida.eventos.length === 0 || saida.eventos.some(evento => EVENTOS_SAIDA.indexOf(evento) < 0)) {
      erros.push(`${onde}.eventos: escolha entre ${EVENTOS_SAIDA.join(', ')}.`);
    }
    if (METODOS_SAIDA.indexOf(texto(saida.metodo).toUpperCase()) < 0) {
      erros.push(`${onde}.metodo: use ${METODOS_SAIDA.join(', ')}.`);
    }
    const url = texto(saida.url);
    if (!/^(https:\/\/|\{url\})/.test(url)) {
      erros.push(`${onde}.url: comece com https:// ou com {url} (endereço salvo na integração).`);
    }
    if (url.indexOf('?') >= 0) {
      erros.push(`${onde}.url: sem parâmetros (?). Segredos nunca vão na URL.`);
    }
    marcadores(url).concat(...Object.keys(saida.corpo || {}).map(chave => marcadores(texto((saida.corpo || {})[chave]))))
      .filter(marcador => !marcadorSaidaValido(marcador))
      .forEach(marcador => erros.push(`${onde}: marcador {${marcador}} desconhecido. Use ${MARCADORES_SAIDA.map(m => `{${m}}`).join(', ')} ou {campo:<chave>} ou {parecerEtapa:<nome da etapa>}.`));
    if (saida.corpo && (typeof saida.corpo !== 'object' || Array.isArray(saida.corpo))) {
      erros.push(`${onde}.corpo: use um objeto { "campoLá": "{marcador}" }.`);
    }
  });

  if ((dados.saidas || []).length > 0 && !auth) {
    avisos.push('Há saídas sem "autenticacao": o envio sai sem credencial.');
  }

  return { configuracao: erros.length === 0 ? dados : undefined, erros, avisos };
};

// Valor recebido → texto do campo do portal (mesmo formato do fluxo:
// data AAAA-MM-DD, Sim/Não = sim/nao, números com ponto).
export const valorParaCampo = (
  valor: unknown
): string => {
  if (valor === undefined || valor === null) {
    return '';
  }
  if (typeof valor === 'boolean') {
    return valor ? 'sim' : 'nao';
  }
  if (typeof valor === 'number') {
    return isFinite(valor) ? String(valor) : '';
  }
  if (Array.isArray(valor)) {
    return valor.map(item => valorParaCampo(item)).filter(item => !!item).join(', ');
  }
  if (typeof valor === 'object') {
    return JSON.stringify(valor);
  }
  const textoValor = String(valor).trim();
  // Data e hora ISO → só a data (campos do tipo data).
  const data = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}/.exec(textoValor);
  return data ? data[1] : textoValor;
};

// Dados recebidos → valores iniciais dos campos do registro.
export const mapearValores = (
  rota: IRotaEntrada,
  dados: Record<string, unknown>
): Record<string, string> => {
  const campos = rota.campos && Object.keys(rota.campos).length > 0 ? rota.campos : { '*': '*' };
  const valores: Record<string, string> = {};
  const copiarTudo = campos['*'] === '*';

  if (copiarTudo) {
    Object.keys(dados || {}).forEach(chave => {
      if (/^[a-z][A-Za-z0-9]*$/.test(chave)) {
        const valor = valorParaCampo(dados[chave]);
        if (valor) {
          valores[chave] = valor;
        }
      }
    });
  }

  Object.keys(campos).filter(chave => chave !== '*').forEach(externo => {
    const destino = texto(campos[externo]);
    if (!destino) {
      // "chave": "" → não levar.
      delete valores[externo];
      return;
    }
    const valor = valorParaCampo((dados || {})[externo]);
    if (copiarTudo && destino !== externo) {
      delete valores[externo];
    }
    if (valor) {
      valores[destino] = valor;
    }
  });

  return valores;
};

// Modelo com {chave} dos dados recebidos (título e descrição).
export const montarTextoEntrada = (
  modelo: string,
  dados: Record<string, unknown>
): string =>
  (modelo || '')
    .replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (_trecho, chave: string) => valorParaCampo((dados || {})[chave]))
    .replace(/\s+/g, ' ')
    .replace(/^[\s—–-]+|[\s—–-]+$/g, '')
    .trim();

// Exemplo mostrado na tela (botão "Usar exemplo do CRM").
export const exemploConectorCrm = (
  urlCrm: string
): IConfiguracaoConector => ({
  autenticacao: { tipo: 'entraId', tenantId: '00000000-0000-0000-0000-000000000000', clientId: '00000000-0000-0000-0000-000000000000', recurso: urlCrm || 'https://org.crm.dynamics.com' },
  linkPortal: 'https://empresa.sharepoint.com/sites/portal/SitePages/Portal.aspx',
  entradas: [
    {
      chave: 'proposta-tecnica',
      ambiente: 'proposta-tecnica',
      area: 'ARQ',
      titulo: '{oportunidade} — {cliente}',
      descricao: 'Aberta pelo CRM (oportunidade {numeroCrm}).',
      solicitante: { campoEmail: 'executivoEmail', padrao: '' },
      camposUsuario: ['executivoVendas'],
      campos: { '*': '*' },
      duplicado: 'ignorar'
    }
  ],
  saidas: [
    {
      chave: 'situacao-proposta',
      ambiente: 'proposta-tecnica',
      eventos: ['inicio', 'etapa', 'concluido', 'cancelado'],
      metodo: 'PATCH',
      url: '{url}/api/data/v9.2/opportunities({campo:idOportunidadeCrm})',
      corpo: {
        dgt_portalregistroid: '{registroId}',
        dgt_portalcodigo: '{codigo}',
        dgt_portalsituacao: '{situacao}',
        dgt_portaletapa: '{etapaAtual}',
        dgt_portallink: '{link}',
        dgt_portalatualizadoem: '{agora}'
      }
    }
  ]
});

// ------------------------------------------------------------
// Cadastro de integrações (tela Integrações › Nova integração)
// ------------------------------------------------------------

// Mesmo formato do servidor: MAIÚSCULAS, números e hífen (ex.: ERP-CIGAM).
export const NOME_INTEGRACAO = /^[A-Z0-9][A-Z0-9-]{2,39}$/;

export const validarNomeIntegracao = (
  nome: string,
  existentes: string[]
): string => {
  const valor = (nome || '').trim();
  if (!NOME_INTEGRACAO.test(valor)) {
    return 'Use 3 a 40 letras MAIÚSCULAS, números e hífen (ex.: ERP-CIGAM).';
  }
  return existentes.some(item => item.toUpperCase() === valor)
    ? `Já existe a integração ${valor}.`
    : '';
};

export type ModeloIntegracao = 'vazia' | 'dataverse' | 'webhook' | 'recebimento';

export interface IModeloIntegracao {
  id: ModeloIntegracao;
  titulo: string;
  descricao: string;
}

export const MODELOS_INTEGRACAO: IModeloIntegracao[] = [
  { id: 'vazia', titulo: 'Só endereço e segredo', descricao: 'Para um plugin ou fluxo dedicado (como o CIGAM-BOM). Sem entradas e saídas no conector.' },
  { id: 'dataverse', titulo: 'Dynamics 365 / Dataverse', descricao: 'Outro ambiente Microsoft: aplicativo registrado no Entra ID; recebe pacotes e devolve a situação.' },
  { id: 'webhook', titulo: 'Sistema com API e chave', descricao: 'Chamada https com a chave num cabeçalho (ex.: x-api-key) quando o registro conclui.' },
  { id: 'recebimento', titulo: 'Só recebe pacotes', descricao: 'O sistema de fora grava em Recebimentos e o portal abre o registro. Nada sai do portal.' }
];

const AMBIENTE_EXEMPLO = 'chave-do-ambiente';

// Regras iniciais de cada modelo (o administrador completa na tela).
export const regrasDoModelo = (
  modelo: ModeloIntegracao,
  url: string
): IConfiguracaoConector | undefined => {
  const entrada: IRotaEntrada = {
    chave: 'abrir-registro', ambiente: AMBIENTE_EXEMPLO, area: '', titulo: '{titulo}', descricao: '',
    solicitante: { campoEmail: 'email', padrao: '' }, camposUsuario: [], campos: { '*': '*' }, duplicado: 'ignorar'
  };
  switch (modelo) {
    case 'dataverse':
      return {
        autenticacao: { tipo: 'entraId', tenantId: '', clientId: '', recurso: url },
        linkPortal: '',
        entradas: [entrada],
        saidas: [{
          chave: 'devolver-situacao', ambiente: AMBIENTE_EXEMPLO, eventos: ['inicio', 'etapa', 'concluido', 'cancelado'], metodo: 'PATCH',
          url: '{url}/api/data/v9.2/<tabelas>({campo:idOrigem})',
          corpo: { '<coluna situação>': '{situacao}', '<coluna etapa>': '{etapaAtual}', '<coluna link>': '{link}' }
        }]
      };
    case 'webhook':
      return {
        autenticacao: { tipo: 'cabecalho', cabecalho: 'x-api-key' },
        linkPortal: '',
        entradas: [],
        saidas: [{
          chave: 'avisar-conclusao', ambiente: AMBIENTE_EXEMPLO, eventos: ['concluido'], metodo: 'POST', url: '{url}',
          corpo: { codigo: '{codigo}', titulo: '{titulo}', situacao: '{situacao}', link: '{link}', concluidoEm: '{agora}' }
        }]
      };
    case 'recebimento':
      return { autenticacao: { tipo: 'nenhuma' }, linkPortal: '', entradas: [entrada], saidas: [] };
    default:
      return undefined;
  }
};

export interface IResumoConector {
  entradas: number;
  saidas: number;
  autenticacao: string;
  valido: boolean;
}

// Resumo para a lista de integrações.
export const resumoConector = (
  json: string
): IResumoConector => {
  if (!(json || '').trim()) {
    return { entradas: 0, saidas: 0, autenticacao: '', valido: true };
  }
  const resultado = validarConfiguracaoConector(json);
  let dados: IConfiguracaoConector = {};
  try {
    dados = JSON.parse(json) as IConfiguracaoConector;
  } catch {
    return { entradas: 0, saidas: 0, autenticacao: '', valido: false };
  }
  const tipo = dados.autenticacao ? dados.autenticacao.tipo : '';
  return {
    entradas: Array.isArray(dados.entradas) ? dados.entradas.length : 0,
    saidas: Array.isArray(dados.saidas) ? dados.saidas.length : 0,
    autenticacao: tipo === 'entraId' ? 'Entra ID' : tipo === 'cabecalho' ? 'Chave no cabeçalho' : tipo === 'nenhuma' ? 'Sem credencial' : '',
    valido: resultado.erros.length === 0
  };
};

// ------------------------------------------------------------
// Editor visual das regras (tela Integrações › Regras)
//
// A tela edita listas de pares (de/para e corpo) em vez de objetos,
// para que renomear uma chave enquanto se digita não reordene nada.
// paraEdicao/deEdicao convertem nos dois sentidos.
// ------------------------------------------------------------

export interface IParCampo {
  de: string;
  para: string;
}

export interface IEntradaEdicao {
  acao: AcaoEntrada;
  buscarPor: string;
  etapa: string;
  botao: string;
  chave: string;
  ambiente: string;
  area: string;
  titulo: string;
  descricao: string;
  campoEmail: string;
  padrao: string;
  // Chaves separadas por vírgula.
  camposUsuario: string;
  copiarTudo: boolean;
  pares: IParCampo[];
  duplicado: 'ignorar' | 'criar';
}

export interface ISaidaEdicao {
  chave: string;
  ambiente: string;
  eventos: EventoSaida[];
  metodo: string;
  url: string;
  corpo: IParCampo[];
}

export interface IConectorEdicao {
  tipo: '' | 'entraId' | 'cabecalho' | 'nenhuma';
  tenantId: string;
  clientId: string;
  recurso: string;
  cabecalho: string;
  linkPortal: string;
  entradas: IEntradaEdicao[];
  saidas: ISaidaEdicao[];
}

const pares = (mapa: Record<string, string> | undefined): IParCampo[] =>
  Object.keys(mapa || {}).map(chave => ({ de: chave, para: texto((mapa || {})[chave]) }));

const mapa = (lista: IParCampo[], inicial?: Record<string, string>): Record<string, string> => {
  const resultado: Record<string, string> = { ...(inicial || {}) };
  lista.filter(par => texto(par.de)).forEach(par => { resultado[texto(par.de)] = texto(par.para); });
  return resultado;
};

export const entradaEmBranco = (ambiente = ''): IEntradaEdicao => ({
  acao: 'criar', buscarPor: '', etapa: '', botao: '',
  chave: '', ambiente, area: '', titulo: '{titulo}', descricao: '', campoEmail: 'email', padrao: '',
  camposUsuario: '', copiarTudo: true, pares: [], duplicado: 'ignorar'
});

export const saidaEmBranco = (ambiente = ''): ISaidaEdicao => ({
  chave: '', ambiente, eventos: ['concluido'], metodo: 'POST', url: '{url}',
  corpo: [{ de: 'codigo', para: '{codigo}' }, { de: 'situacao', para: '{situacao}' }]
});

export const paraEdicao = (
  configuracao: IConfiguracaoConector | undefined
): IConectorEdicao => {
  const dados = configuracao || {};
  const auth = dados.autenticacao;
  return {
    tipo: auth ? auth.tipo : '',
    tenantId: texto(auth && auth.tenantId),
    clientId: texto(auth && auth.clientId),
    recurso: texto(auth && auth.recurso),
    cabecalho: texto(auth && auth.cabecalho),
    linkPortal: texto(dados.linkPortal),
    entradas: (dados.entradas || []).map(rota => {
      const campos = rota.campos || { '*': '*' };
      const copiarTudo = !rota.campos || Object.keys(rota.campos).length === 0 || campos['*'] === '*';
      const semCuringa: Record<string, string> = {};
      Object.keys(campos).filter(chave => chave !== '*').forEach(chave => { semCuringa[chave] = campos[chave]; });
      return {
        acao: rota.acao === 'avancar' ? 'avancar' : 'criar',
        buscarPor: texto(rota.buscarPor),
        etapa: texto(rota.etapa),
        botao: texto(rota.botao),
        chave: texto(rota.chave),
        ambiente: texto(rota.ambiente),
        area: texto(rota.area),
        titulo: texto(rota.titulo),
        descricao: texto(rota.descricao),
        campoEmail: texto(rota.solicitante && rota.solicitante.campoEmail),
        padrao: texto(rota.solicitante && rota.solicitante.padrao),
        camposUsuario: (rota.camposUsuario || []).join(', '),
        copiarTudo,
        pares: pares(semCuringa),
        duplicado: rota.duplicado === 'criar' ? 'criar' : 'ignorar'
      };
    }),
    saidas: (dados.saidas || []).map(saida => ({
      chave: texto(saida.chave),
      ambiente: texto(saida.ambiente),
      eventos: (saida.eventos || []).slice(),
      metodo: texto(saida.metodo).toUpperCase() || 'PATCH',
      url: texto(saida.url),
      corpo: pares(saida.corpo)
    }))
  };
};

export const deEdicao = (
  edicao: IConectorEdicao
): IConfiguracaoConector => {
  const configuracao: IConfiguracaoConector = {};
  if (edicao.tipo === 'entraId') {
    configuracao.autenticacao = { tipo: 'entraId', tenantId: texto(edicao.tenantId), clientId: texto(edicao.clientId), recurso: texto(edicao.recurso) };
  } else if (edicao.tipo === 'cabecalho') {
    configuracao.autenticacao = { tipo: 'cabecalho', cabecalho: texto(edicao.cabecalho) };
  } else if (edicao.tipo === 'nenhuma') {
    configuracao.autenticacao = { tipo: 'nenhuma' };
  }
  if (texto(edicao.linkPortal)) {
    configuracao.linkPortal = texto(edicao.linkPortal);
  }
  configuracao.entradas = edicao.entradas.map(entrada => {
    const rota: IRotaEntrada = { chave: texto(entrada.chave), ambiente: texto(entrada.ambiente) };
    if (entrada.acao === 'avancar') {
      rota.acao = 'avancar';
      rota.buscarPor = texto(entrada.buscarPor);
      rota.etapa = texto(entrada.etapa);
      rota.botao = texto(entrada.botao);
    }
    if (texto(entrada.area)) { rota.area = texto(entrada.area); }
    if (texto(entrada.titulo)) { rota.titulo = texto(entrada.titulo); }
    if (texto(entrada.descricao)) { rota.descricao = texto(entrada.descricao); }
    if (texto(entrada.campoEmail) || texto(entrada.padrao)) {
      rota.solicitante = { campoEmail: texto(entrada.campoEmail), padrao: texto(entrada.padrao) };
    }
    const usuarios = entrada.camposUsuario.split(/[,;\s]+/).map(item => item.trim()).filter(item => !!item);
    if (usuarios.length) { rota.camposUsuario = usuarios; }
    rota.campos = mapa(entrada.pares, entrada.copiarTudo ? { '*': '*' } : undefined);
    rota.duplicado = entrada.duplicado;
    return rota;
  });
  configuracao.saidas = edicao.saidas.map(saida => ({
    chave: texto(saida.chave),
    ambiente: texto(saida.ambiente),
    eventos: EVENTOS_SAIDA.filter(evento => saida.eventos.indexOf(evento) >= 0),
    metodo: texto(saida.metodo).toUpperCase(),
    url: texto(saida.url),
    corpo: mapa(saida.corpo)
  }));
  return configuracao;
};

export const ROTULO_EVENTO: Record<EventoSaida, string> = {
  inicio: 'Começou (1ª etapa)',
  etapa: 'Mudou de etapa',
  concluido: 'Concluiu',
  cancelado: 'Foi cancelado'
};

export const ROTULO_MARCADOR: Record<string, string> = {
  codigo: 'Código do registro',
  titulo: 'Título',
  situacao: 'Situação (Em andamento / Concluído / Cancelado)',
  situacaoChave: 'Situação (chave)',
  etapaAtual: 'Etapa atual',
  evento: 'Evento que disparou',
  agora: 'Data e hora (UTC)',
  link: 'Link do registro no portal',
  registroId: 'Id do registro no portal',
  url: 'Endereço salvo na integração',
  ambiente: 'Chave do ambiente',
  pastaAnexos: 'Pasta de anexos do registro (SharePoint)'
};
