import {
  lerNonceDaPagina
} from '../../utils/nonceCsp';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  filtrarColunas,
  montarConsultaFonte
} from '../../services/fluxo/valorComponente';

import {
  IConfigScript,
  IEntradaScript,
  IResultadoScript,
  TEMPO_LIMITE_PADRAO,
  camposIgnoradosScript,
  filtrarSaidaScript,
  integracaoLiberada,
  normalizarNomeIntegracao,
  montarDocumentoScript,
  urlPermitida
} from '../../services/fluxo/scriptFluxo';

// ============================================================
// EXECUTOR DE SCRIPTS (navegador)
//
// Cria um <iframe sandbox="allow-scripts"> invisível, SEM
// allow-same-origin: o script não acessa o login, os cookies nem o
// portal. O portal atende a ponte:
//   consultar → só fontes liberadas (tabela + colunas), igualdade
//   http      → só HTTPS para endereços liberados, sem credenciais
//   log       → guardado para o teste
//   servidor  → só as ações que a TELA do registro oferece (ex.: B.O.M.
//               → lancarBomCigam). O script não escolhe o registro nem
//               vê credenciais: a ação roda no servidor (Custom API).
//   integracao→ só as integrações liberadas na tarefa; quem chama o
//               sistema de fora é o SERVIDOR (dgt_ChamarIntegracao), com
//               o segredo da integração. No teste do editor, simulado.
// Ao fim (ou no tempo limite) o quadro é removido.
// ============================================================

const LIMITE_LOG = 200;
const LIMITE_TEXTO = 200000;

interface IMensagemScript {
  canal?: string;
  tipo?: string;
  id?: number;
  fonte?: string;
  filtros?: Record<string, string | number | boolean>;
  url?: string;
  opcoes?: { metodo?: string; corpo?: unknown; caminho?: string };
  nome?: string;
  corpo?: unknown;
  texto?: string;
  acao?: string;
  dados?: Record<string, unknown>;
  resultado?: { valores?: unknown; mensagem?: unknown; erro?: unknown };
}

// Ações de servidor que a tela oferece ao script (nome → execução).
export type AcoesServidorScript = Record<string, (dados: Record<string, unknown>) => Promise<unknown>>;

// Chamada de integração (DGT.integracao). A tela do registro liga à
// Custom API; o editor liga a um simulador (nada é enviado).
export interface IPedidoIntegracaoScript {
  nome: string;
  corpo: unknown;
  metodo?: string;
  caminho?: string;
}
export type ChamarIntegracaoScript = (pedido: IPedidoIntegracaoScript) => Promise<unknown>;

// Simulador do teste do editor: não chama nada e mostra no log o que iria.
export const simularIntegracao = (log: (texto: string) => void): ChamarIntegracaoScript =>
  async pedido => {
    log(`[teste] DGT.integracao('${pedido.nome}'): nada foi enviado. Dados: ${JSON.stringify(pedido.corpo).substring(0, 800)}`);
    return { ok: true, status: 0, simulado: true, dados: null, texto: '', mensagem: 'Teste do editor: a integração não foi chamada.' };
  };

export const executarScriptIsolado = (
  config: IConfigScript,
  entrada: IEntradaScript,
  dataverseService?: DataverseService,
  acoesServidor?: AcoesServidorScript,
  chamarIntegracao?: ChamarIntegracaoScript | 'simular'
): Promise<IResultadoScript> =>
  config.acaoNativa
    // Ação nativa não roda no quadro isolado: quem a executa é a tela do
    // registro (ex.: BomFluxoService). Chegar aqui = tela sem suporte.
    ? Promise.resolve<IResultadoScript>({
      valores: {},
      erros: [acoesServidor
        ? `a ação "${config.acaoNativa}" não está disponível nesta tela.`
        : `a ação "${config.acaoNativa}" não roda no teste do editor: teste pelo registro em Homologação.`],
      log: []
    })
    : new Promise<IResultadoScript>(resolve => {

    const log: string[] = [];
    const quadro = document.createElement('iframe');
    quadro.setAttribute('sandbox', 'allow-scripts');
    quadro.setAttribute('aria-hidden', 'true');
    quadro.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden;';
    // Com o nonce da página: o SharePoint bloqueia script embutido sem ele.
    quadro.srcdoc = montarDocumentoScript(config.codigo, lerNonceDaPagina());

    let terminado = false;
    let relogio = 0;
    // Tempo limite conta só o tempo do SCRIPT. Enquanto uma ação de
    // servidor (DGT.servidor, ex.: lançar no CIGAM) roda, o relógio fica
    // PAUSADO: quem limita a ação é o próprio servidor (plugin do
    // Dataverse, no máximo 2 min; chamada HTTP do plugin, 30 s). Cortar
    // aqui faria o fluxo parar sem saber se o servidor concluiu.
    let restanteMs = 0;
    let iniciadoEm = 0;
    let acoesEmAndamento = 0;
    const segundosLimite = config.tempoLimiteSegundos || TEMPO_LIMITE_PADRAO;
    // Definido abaixo; declarado aqui para "terminar" poder removê-lo.
    let ouvir: (evento: MessageEvent) => void = () => undefined;

    const terminar = (resultado: IResultadoScript): void => {
      if (terminado) {
        return;
      }
      terminado = true;
      window.clearTimeout(relogio);
      window.removeEventListener('message', ouvir);
      if (quadro.parentNode) {
        quadro.parentNode.removeChild(quadro);
      }
      resolve(resultado);
    };

    const armarRelogio = (): void => {
      iniciadoEm = Date.now();
      relogio = window.setTimeout(
        () => terminar({ valores: {}, erros: [`passou do tempo limite (${segundosLimite} s, sem contar as ações de servidor).`], log }),
        Math.max(0, restanteMs)
      );
    };
    const pausarRelogio = (): void => {
      if (acoesEmAndamento === 0) {
        window.clearTimeout(relogio);
        restanteMs -= Date.now() - iniciadoEm;
      }
      acoesEmAndamento++;
    };
    const retomarRelogio = (): void => {
      acoesEmAndamento = Math.max(0, acoesEmAndamento - 1);
      if (acoesEmAndamento === 0 && !terminado) {
        armarRelogio();
      }
    };

    const responder = (mensagem: Record<string, unknown>): void => {
      if (quadro.contentWindow) {
        quadro.contentWindow.postMessage({ canal: 'dgt-portal-script', ...mensagem }, '*');
      }
    };

    ouvir = (evento: MessageEvent): void => {
      if (evento.source !== quadro.contentWindow) {
        return;
      }
      const m = evento.data as IMensagemScript;
      if (!m || m.canal !== 'dgt-script') {
        return;
      }

      if (m.tipo === 'pronto') {
        responder({ tipo: 'iniciar', entrada });
        return;
      }

      if (m.tipo === 'log') {
        if (log.length < LIMITE_LOG) {
          log.push(String(m.texto || '').substring(0, 1000));
        }
        return;
      }

      if (m.tipo === 'consultar') {
        const fonte = (config.fontes || []).find(item => item.nome === m.fonte);
        if (!fonte || !dataverseService) {
          responder({ tipo: 'resposta', id: m.id, ok: false, erro: fonte ? 'Sem conexão com o Dataverse.' : `Fonte "${m.fonte}" não está liberada neste script.` });
          return;
        }
        const { consulta, erros } = montarConsultaFonte(fonte, m.filtros);
        if (erros.length > 0) {
          responder({ tipo: 'resposta', id: m.id, ok: false, erro: erros.join(' ') });
          return;
        }
        dataverseService.listarRegistros(fonte.tabela, consulta)
          .then(linhas => responder({ tipo: 'resposta', id: m.id, ok: true, dados: filtrarColunas(fonte, linhas.slice(0, 5000)) }))
          .catch((erro: unknown) => responder({ tipo: 'resposta', id: m.id, ok: false, erro: erro instanceof Error ? erro.message : String(erro) }));
        return;
      }

      if (m.tipo === 'http') {
        const url = String(m.url || '');
        const permissao = urlPermitida(url, config.hostsPermitidos || []);
        if (!permissao.ok) {
          responder({ tipo: 'resposta', id: m.id, ok: false, erro: permissao.motivo });
          return;
        }
        const metodo = String((m.opcoes && m.opcoes.metodo) || 'GET').toUpperCase() === 'POST' ? 'POST' : 'GET';
        const corpo = m.opcoes && m.opcoes.corpo !== undefined ? JSON.stringify(m.opcoes.corpo) : undefined;
        fetch(url, {
          method: metodo,
          credentials: 'omit',
          headers: corpo ? { Accept: 'application/json', 'Content-Type': 'application/json' } : { Accept: 'application/json' },
          body: metodo === 'POST' ? corpo : undefined
        })
          .then(resposta => resposta.text().then(texto => {
            let dados: unknown;
            try { dados = JSON.parse(texto); } catch { dados = undefined; }
            responder({ tipo: 'resposta', id: m.id, ok: true, dados: { status: resposta.status, ok: resposta.ok, dados, texto: texto.substring(0, LIMITE_TEXTO) } });
          }))
          .catch((erro: unknown) => responder({
            tipo: 'resposta',
            id: m.id,
            ok: false,
            erro: `Falha ao chamar ${url}: ${erro instanceof Error ? erro.message : String(erro)} (a API precisa aceitar chamadas do navegador — CORS).`
          }));
        return;
      }

      if (m.tipo === 'servidor') {
        const nome = String(m.acao || '');
        const executarAcao = acoesServidor && Object.prototype.hasOwnProperty.call(acoesServidor, nome)
          ? acoesServidor[nome]
          : undefined;
        if (!executarAcao) {
          responder({
            tipo: 'resposta',
            id: m.id,
            ok: false,
            erro: acoesServidor
              ? `A ação "${nome}" não está disponível nesta tela.`
              : `Ações de servidor ("${nome}") não rodam no teste do editor: teste pelo registro em Homologação.`
          });
          return;
        }
        pausarRelogio();
        executarAcao(m.dados && typeof m.dados === 'object' ? m.dados : {})
          .then(dados => { retomarRelogio(); responder({ tipo: 'resposta', id: m.id, ok: true, dados }); })
          .catch((erro: unknown) => { retomarRelogio(); responder({ tipo: 'resposta', id: m.id, ok: false, erro: erro instanceof Error ? erro.message : String(erro) }); });
        return;
      }

      if (m.tipo === 'integracao') {
        const nome = normalizarNomeIntegracao(m.nome);
        if (!integracaoLiberada(config, nome)) {
          responder({ tipo: 'resposta', id: m.id, ok: false, erro: `A integração "${nome}" não está liberada nesta tarefa.` });
          return;
        }
        const chamar =
          chamarIntegracao === 'simular'
            ? simularIntegracao(texto => { if (log.length < LIMITE_LOG) { log.push(texto.substring(0, 1000)); } })
            : chamarIntegracao;
        if (!chamar) {
          responder({ tipo: 'resposta', id: m.id, ok: false, erro: `Integrações (DGT.integracao) não estão disponíveis nesta tela: use a tarefa num ambiente.` });
          return;
        }
        const opcoes = m.opcoes && typeof m.opcoes === 'object' ? m.opcoes : {};
        pausarRelogio();
        chamar({
          nome,
          corpo: m.corpo === undefined ? {} : m.corpo,
          metodo: opcoes.metodo ? String(opcoes.metodo) : undefined,
          caminho: opcoes.caminho ? String(opcoes.caminho) : undefined
        })
          .then(dados => { retomarRelogio(); responder({ tipo: 'resposta', id: m.id, ok: true, dados }); })
          .catch((erro: unknown) => { retomarRelogio(); responder({ tipo: 'resposta', id: m.id, ok: false, erro: erro instanceof Error ? erro.message : String(erro) }); });
        return;
      }

      if (m.tipo === 'fim') {
        const r = m.resultado || {};
        if (r.erro) {
          terminar({ valores: {}, erros: [String(r.erro).substring(0, 500)], log });
          return;
        }
        terminar({
          valores: filtrarSaidaScript(config, r.valores),
          ignorados: camposIgnoradosScript(config, r.valores),
          erros: [],
          mensagem: r.mensagem ? String(r.mensagem).substring(0, 300) : undefined,
          log
        });
      }
    };

    restanteMs = segundosLimite * 1000;
    armarRelogio();

    window.addEventListener('message', ouvir);
    document.body.appendChild(quadro);
  });
