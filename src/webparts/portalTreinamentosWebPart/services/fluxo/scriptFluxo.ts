import {
  atributoNonce
} from '../../utils/nonceCsp';

import {
  IFonteDadosComponente
} from './valorComponente';

// ============================================================
// TAREFA DE SISTEMA "EXECUTAR SCRIPT" (caixa com engrenagem)
//
// Quando o fluxo chega aqui, o MOTOR PARA, o script roda e só então o
// fluxo segue — assim decisões logo depois do script já enxergam os
// campos que ele preencheu (ex.: "CEP encontrado?").
//
// O script é o CORPO de uma função assíncrona, executado ISOLADO
// (iframe sandbox, sem acesso ao login). Recebe:
//   entrada.valores   → campos do registro/documento (texto)
//   entrada.registro  → { codigo, titulo }
//   entrada.usuario   → { id, nome }
//   DGT.consultar(fonte, { coluna: valor })  → linhas de fonte LIBERADA
//   DGT.http(url, { metodo, corpo })          → só endereços LIBERADOS
//   DGT.log(texto)                            → aparece no teste
//   DGT.servidor(acao, dados)                 → ação de SERVIDOR que a tela
//                                               do registro oferece (ex.: no
//                                               B.O.M., 'lancarBomCigam'). O
//                                               registro é fixado pela tela, não
//                                               pelo script; no teste do editor
//                                               não há ações (nada é gravado).
//   DGT.integracao(nome, corpo, { caminho, metodo })
//                                             → chama o sistema de uma INTEGRAÇÃO
//                                               liberada na tarefa (Integrações no
//                                               portal). Quem chama é o SERVIDOR
//                                               (Custom API dgt_ChamarIntegracao),
//                                               com o endereço e o segredo da
//                                               integração: o segredo nunca passa
//                                               pelo navegador. Devolve
//                                               { ok, status, dados, texto, mensagem }.
//                                               No teste do editor nada é enviado.
// e devolve:
//   return { valores: { campo: 'valor' }, mensagem: '...' }
//   return { erro: 'mensagem' }   → a ação NÃO é concluída
// Só os campos declarados em "campos que o script pode preencher" são
// gravados; o resto é ignorado.
// ============================================================

export const ACAO_SCRIPT = 'executarScript';

// AÇÃO NATIVA: em vez de JavaScript, a tarefa executa uma ação pronta
// do portal, direto (sem quadro isolado). Não depende da política de
// segurança (CSP) do SharePoint, que bloqueia scripts embutidos.
//   lancarBomCigam         → Custom API dgt_EnviarBomCigam (só no fluxo do B.O.M.)
//   criarOportunidadeCigam → Custom API dgt_CriarOportunidadeCigam (ambientes:
//                            cria a oportunidade no CIGAM com os códigos vindos
//                            do CRM e preenche o campo cigamOportunidade)
export type AcaoNativaScript = 'lancarBomCigam' | 'criarOportunidadeCigam';

// Campo que recebe o número da oportunidade criada no CIGAM.
export const CAMPO_OPORTUNIDADE_CIGAM = 'cigamOportunidade';

export const ehAcaoNativa = (valor: unknown): valor is AcaoNativaScript =>
  valor === 'lancarBomCigam' || valor === 'criarOportunidadeCigam';

export const ACOES_NATIVAS: Array<{ valor: AcaoNativaScript; rotulo: string; descricao: string }> = [
  {
    valor: 'lancarBomCigam',
    rotulo: 'Lançar B.O.M. no CIGAM',
    descricao: 'Cria a oportunidade e o pedido de venda no CIGAM com a lista congelada do B.O.M. (Integrações › CIGAM-BOM). Não lança duas vezes: se já foi lançado, só segue.'
  },
  {
    valor: 'criarOportunidadeCigam',
    rotulo: 'Criar oportunidade no CIGAM',
    descricao: 'Cria a oportunidade no CIGAM (API oficial, Integrações › CIGAM-OPORTUNIDADE) com cliente, contato e representante vindos do CRM, e grava o número no campo cigamOportunidade. Não cria duas vezes: se já existe, só segue.'
  }
];

export interface IParametrosLancarBomCigam {
  representante: string;
  unidadeNegocio: string;
  controle: string;
}

export interface IConfigScript {
  // Vazio/ausente = script em JavaScript (codigo).
  acaoNativa?: AcaoNativaScript;
  // Parâmetros da ação nativa (lancarBomCigam: representante, unidade, controle).
  parametros?: Record<string, string>;
  codigo: string;
  // Metadados que o script pode preencher.
  camposSaida: string[];
  // Leitura do Dataverse (mesma regra do componente HTML).
  fontes?: IFonteDadosComponente[];
  // Endereços de API liberados (ex.: "viacep.com.br").
  hostsPermitidos?: string[];
  // Integrações (Integrações no portal) que o script pode chamar com
  // DGT.integracao(nome, corpo). Ex.: ["CIGAM--OPORTUNIDADE-NEW"].
  integracoes?: string[];
  // Tempo máximo (s). Padrão 20.
  tempoLimiteSegundos?: number;
}

export interface IEntradaScript {
  valores: Record<string, string>;
  // id: o do registro no portal (para o sistema de fora devolver no
  // retorno — Entrada "avancar" com buscarPor = registroPortal).
  registro: { codigo: string; titulo: string; id?: string };
  usuario: { id: string; nome: string };
}

export interface IResultadoScript {
  valores: Record<string, string>;
  erros: string[];
  mensagem?: string;
  log: string[];
  // Campos que o script devolveu mas não estão marcados em "Campos que
  // o script pode preencher" (não são gravados).
  ignorados?: string[];
}

// Chaves devolvidas pelo script que não serão gravadas.
export const camposIgnoradosScript = (
  config: IConfigScript,
  valores: unknown
): string[] =>
  valores && typeof valores === 'object' && !Array.isArray(valores)
    ? Object.keys(valores as Record<string, unknown>).filter(chave => (config.camposSaida || []).indexOf(chave) < 0)
    : [];

export const TEMPO_LIMITE_PADRAO = 20;

export const MODELO_SCRIPT_CEP = `// Exemplo: consulta o CEP (ViaCEP) e preenche o endereço.
// Campos usados: cep (entrada) → logradouro, bairro, cidade, uf, cepEncontrado (saída).
const cep = (entrada.valores.cep || '').replace(/\\D/g, '');
if (cep.length !== 8) {
  return { valores: { cepEncontrado: 'nao' }, mensagem: 'CEP inválido' };
}
const resposta = await DGT.http('https://viacep.com.br/ws/' + cep + '/json/');
const dados = resposta.dados || {};
if (!resposta.ok || dados.erro) {
  return { valores: { cepEncontrado: 'nao' }, mensagem: 'CEP não encontrado' };
}
DGT.log('Endereço: ' + dados.logradouro + ', ' + dados.localidade);
return {
  valores: {
    logradouro: dados.logradouro || '',
    bairro: dados.bairro || '',
    cidade: dados.localidade || '',
    uf: dados.uf || '',
    cepEncontrado: 'sim'
  },
  mensagem: 'Endereço preenchido pelo CEP'
};`;

export const MODELO_SCRIPT_INTEGRACAO = (nome: string): string => `// Exemplo: envia os dados do registro para a integração ${nome}
// e guarda o número devolvido. Ajuste os campos ao que o sistema espera.
const resposta = await DGT.integracao('${nome}', {
  registro: entrada.registro.codigo,
  cliente: entrada.valores.cliente,
  oportunidade: entrada.valores.oportunidade,
  valorEstimado: entrada.valores.valorEstimado
});
DGT.log('HTTP ' + resposta.status + ': ' + resposta.texto);
if (!resposta.ok) {
  return { erro: resposta.mensagem || 'A integração recusou os dados.' };
}
const dados = resposta.dados || {};
return {
  valores: { cigamOportunidade: String(dados.oportunidade || dados.numero || '') },
  mensagem: 'Enviado para ${nome}'
};`;

// Nome de integração (Integrações no portal): MAIÚSCULAS, números e hífen.
const NOME_INTEGRACAO = /^[A-Z0-9][A-Z0-9-]{2,39}$/;

export const normalizarNomeIntegracao = (nome: unknown): string =>
  String(nome || '').trim().toUpperCase();

export const integracaoLiberada = (
  config: IConfigScript,
  nome: unknown
): boolean => {
  const alvo = normalizarNomeIntegracao(nome);
  return !!alvo && (config.integracoes || []).some(item => normalizarNomeIntegracao(item) === alvo);
};

// ------------------------------------------------------------
// Endereços liberados
// ------------------------------------------------------------

const HOST_VALIDO = /^([a-z0-9-]+\.)+[a-z]{2,}$/;

export const normalizarHost = (host: string): string =>
  (host || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

// HTTPS e host liberado (o próprio ou um subdomínio dele).
export const urlPermitida = (
  url: string,
  hosts: string[]
): { ok: boolean; motivo?: string } => {
  const casamento = /^https:\/\/([^/:?#]+)(?::\d+)?([/?#].*)?$/i.exec((url || '').trim());
  if (!casamento) {
    return { ok: false, motivo: 'Use um endereço https:// completo.' };
  }
  const host = casamento[1].toLowerCase();
  const liberados = (hosts || []).map(normalizarHost).filter(item => !!item);
  const permitido = liberados.some(item => host === item || host.substring(host.length - item.length - 1) === `.${item}`);
  return permitido
    ? { ok: true }
    : { ok: false, motivo: `O endereço "${host}" não está liberado neste script (liberados: ${liberados.join(', ') || 'nenhum'}).` };
};

// ------------------------------------------------------------
// Validação da configuração (publicação e pacote JSON)
// ------------------------------------------------------------

export const validarConfigScript = (
  nome: string,
  config: IConfigScript | undefined,
  metadados: Array<{ chave: string; tipo: string }>
): string[] => {
  if (config && config.acaoNativa) {
    if (config.acaoNativa === 'lancarBomCigam') {
      const p = config.parametros || {};
      const faltando = [
        !(p.representante || '').trim() ? 'representante' : '',
        !(p.unidadeNegocio || '').trim() ? 'unidade de negócio' : '',
        !(p.controle || '').trim() ? 'controle' : ''
      ].filter(Boolean);
      return faltando.length > 0
        ? [`Tarefa "${nome}": informe ${faltando.join(', ')} para lançar no CIGAM.`]
        : [];
    }
    if (config.acaoNativa === 'criarOportunidadeCigam') {
      const p = config.parametros || {};
      const faltando = [
        !(p.usuario || '').trim() ? 'o usuário de integração do CIGAM' : '',
        !(p.situacao || '').trim() ? 'a situação (controle)' : '',
        !(p.unidadeNegocio || '').trim() ? 'a unidade de negócio' : ''
      ].filter(Boolean);
      const erros = faltando.length > 0
        ? [`Tarefa "${nome}": informe ${faltando.join(', ')} para criar a oportunidade no CIGAM.`]
        : [];
      if (!metadados.some(item => item.chave === CAMPO_OPORTUNIDADE_CIGAM)) {
        erros.push(`Tarefa "${nome}": o processo precisa do campo ${CAMPO_OPORTUNIDADE_CIGAM} (texto) para guardar o número da oportunidade.`);
      }
      return erros;
    }
    return [`Tarefa "${nome}": ação "${config.acaoNativa}" desconhecida.`];
  }
  if (!config || !(config.codigo || '').trim()) {
    return [`Escreva o script da tarefa "${nome}".`];
  }
  const erros: string[] = [];
  if (config.codigo.length > 50000) {
    erros.push(`O script da tarefa "${nome}" passa de 50 mil caracteres.`);
  }
  // camposSaida vazio é válido: script só de verificação (devolve
  // { erro } para bloquear a ação, ou nada para seguir).
  (config.camposSaida || []).forEach(chave => {
    const campo = metadados.find(item => item.chave === chave);
    if (!campo) {
      erros.push(`O script "${nome}" preenche o campo "${chave}", que não existe nos metadados.`);
    } else if (['componente', 'avaliacao'].indexOf(campo.tipo) >= 0) {
      erros.push(`O script "${nome}" não pode preencher o campo "${chave}" (tipo ${campo.tipo}).`);
    }
  });
  (config.hostsPermitidos || []).forEach(host => {
    if (!HOST_VALIDO.test(normalizarHost(host))) {
      erros.push(`Endereço liberado inválido no script "${nome}": "${host}" (ex.: viacep.com.br).`);
    }
  });
  (config.integracoes || []).forEach(integracao => {
    if (!NOME_INTEGRACAO.test(normalizarNomeIntegracao(integracao))) {
      erros.push(`Integração liberada inválida no script "${nome}": "${integracao}" (use o nome cadastrado em Integrações, ex.: CIGAM-BOM).`);
    }
  });
  const tempo = config.tempoLimiteSegundos;
  if (tempo !== undefined && !(tempo >= 1 && tempo <= 60)) {
    erros.push(`Tempo limite do script "${nome}" deve ser de 1 a 60 segundos.`);
  }
  return erros;
};

// Só os campos declarados; valores sempre como texto.
export const filtrarSaidaScript = (
  config: IConfigScript,
  valores: unknown
): Record<string, string> => {
  const saida: Record<string, string> = {};
  if (!valores || typeof valores !== 'object') {
    return saida;
  }
  const objeto = valores as Record<string, unknown>;
  (config.camposSaida || []).forEach(chave => {
    if (objeto[chave] === undefined || objeto[chave] === null) {
      return;
    }
    const valor = objeto[chave];
    // Lista de várias opções devolvida como lista de textos: ["A","B"].
    if (Array.isArray(valor) && valor.every(item => typeof item === 'string')) {
      saida[chave] = valor.length > 0 ? JSON.stringify(valor) : '';
      return;
    }
    // Tabela devolvida como lista de linhas: cada célula vira texto.
    if (Array.isArray(valor)) {
      saida[chave] = JSON.stringify(valor.map(linha => {
        const texto: Record<string, string> = {};
        if (linha && typeof linha === 'object') {
          Object.keys(linha as Record<string, unknown>).forEach(coluna => {
            const celula = (linha as Record<string, unknown>)[coluna];
            if (celula !== undefined && celula !== null) {
              texto[coluna] = typeof celula === 'string' ? celula : String(celula);
            }
          });
        }
        return texto;
      }));
      return;
    }
    saida[chave] = typeof valor === 'string' ? valor : typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
  });
  return saida;
};

// ------------------------------------------------------------
// Documento isolado (iframe sandbox) que roda o script
// ------------------------------------------------------------

// nonce: o da política de scripts do SharePoint (utils/nonceCsp.ts).
// Sem ele, o SharePoint bloqueia os scripts do quadro e o portal só vê
// o tempo limite.
export const montarDocumentoScript = (codigo: string, nonce: string = ''): string => {
  const atributo = atributoNonce(nonce);
  // "</script" no código do usuário fecharia a tag.
  const seguro = (codigo || '').replace(/<\/script/gi, '<\\/script');
  // Erro de SINTAXE no script impede o bloco inteiro de rodar: sem este
  // aviso o portal só veria o tempo limite. window.onerror (num bloco
  // separado) devolve a mensagem e a linha do script do usuário.
  const avisoErro = `<script${atributo}>
window.onerror = function (msg, src, linha) {
  var l = Number(linha || 0) - __DESLOCAMENTO__;
  parent.postMessage({ canal: 'dgt-script', tipo: 'fim', resultado: { erro: 'Erro no script' + (l > 0 ? ' (linha ' + l + ')' : '') + ': ' + String(msg) } }, '*');
  return true;
};
</script>`;
  const documento = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${avisoErro}<script${atributo}>
(function () {
  var pendentes = {}, sequencia = 0;
  function enviar(m) { m.canal = 'dgt-script'; parent.postMessage(m, '*'); }
  function pedir(tipo, dados) {
    return new Promise(function (ok, erro) {
      var id = ++sequencia; pendentes[id] = { ok: ok, erro: erro };
      dados.tipo = tipo; dados.id = id; enviar(dados);
    });
  }
  window.addEventListener('message', function (e) {
    var m = e.data;
    if (!m || m.canal !== 'dgt-portal-script') { return; }
    if (m.tipo === 'iniciar') { executar(m.entrada); return; }
    if (m.tipo === 'resposta' && pendentes[m.id]) {
      var p = pendentes[m.id]; delete pendentes[m.id];
      if (m.ok) { p.ok(m.dados); } else { p.erro(new Error(m.erro || 'Falha')); }
    }
  });
  var DGT = {
    consultar: function (fonte, filtros) { return pedir('consultar', { fonte: fonte, filtros: filtros || {} }); },
    http: function (url, opcoes) { return pedir('http', { url: url, opcoes: opcoes || {} }); },
    servidor: function (acao, dados) { return pedir('servidor', { acao: String(acao || ''), dados: dados || {} }); },
    integracao: function (nome, corpo, opcoes) { return pedir('integracao', { nome: String(nome || ''), corpo: corpo === undefined ? {} : corpo, opcoes: opcoes || {} }); },
    log: function (texto) { enviar({ tipo: 'log', texto: String(texto) }); }
  };
  function executar(entrada) {
    var corpo = async function (entrada, DGT) {
${seguro}
    };
    Promise.resolve()
      .then(function () { return corpo(entrada, DGT); })
      .then(function (r) { enviar({ tipo: 'fim', resultado: r || {} }); })
      .catch(function (e) { enviar({ tipo: 'fim', resultado: { erro: (e && e.message) || String(e) } }); });
  }
  enviar({ tipo: 'pronto' });
})();
</script></body></html>`;
  // Linha 1 do script do usuário = linhas do documento antes dele + 1.
  const antes = documento.substring(0, documento.indexOf(seguro === '' ? '\n    };' : seguro));
  const deslocamento = antes.split('\n').length - 1;
  return documento.replace('__DESLOCAMENTO__', String(deslocamento));
};
