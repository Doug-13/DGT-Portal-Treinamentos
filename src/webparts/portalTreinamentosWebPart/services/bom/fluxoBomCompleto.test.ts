// Testes rodam no Node (Jest); o projeto não inclui @types/node.
declare const require: (modulo: string) => unknown;
declare const __dirname: string;
declare const process: { env: Record<string, string | undefined> };
const fs = require('fs') as {
  readFileSync: (caminho: string, codificacao: string) => string;
  writeFileSync: (caminho: string, conteudo: string, codificacao: string) => void;
  mkdirSync: (caminho: string, opcoes: { recursive: boolean }) => void;
};
const path = require('path') as { join: (...partes: string[]) => string };

import {
  IFluxoAtor,
  IFluxoDefinicao,
  IFluxoElemento,
  IFluxoInstancia
} from '../../models/Fluxo';

import { interpretarPacote } from '../pacoteProcesso/pacoteProcesso';
import { aplicarMetadadosNaDefinicao } from '../processos/MetadadosProcessoService';

import {
  continuarAposScriptNaInstancia,
  executarAcao,
  iniciarInstancia,
  scriptPendente
} from '../fluxo/FluxoEngine';

import { filtrarSaidaScript } from '../fluxo/scriptFluxo';

import {
  IAnaliseGoNoGo,
  IBomRegistro,
  IDemandaBom
} from './BomService';

import {
  IBomEnviado,
  ISelecaoKit,
  novoPonto,
  selecaoVazia
} from './montadorBom';

import {
  configAvaliacaoDaDefinicao,
  etapaBomDaInstancia,
  papelAtual,
  situacaoFluxoBom,
  valoresDoBom
} from './fluxoBom';

import {
  gravarSelecaoDoTipo,
  resultadoConsolidado,
  somarResumos,
  tiposDoBom,
  valoresPorTipo
} from './partesTipoProjeto';

import { totalizarItens } from './valoresBom';

import { etapasDoFluxo } from '../ambientes/layoutAmbiente';

import {
  gravarPrecosNegociados,
  marcarReferenciaSuprimentos
} from './negociacaoSuprimentos';

// ============================================================
// TESTE PONTA A PONTA — fluxo ARQ-SOL (pacote v22)
//
// Percorre o fluxo publicado como o módulo Arquitetura faz: os valores
// de cada etapa saem de valoresDoBom (dados reais da demanda, da
// seleção de kit com dois tipos de projeto e do B.O.M. enviado) e os
// scripts do fluxo (margem, "já passou por suprimentos", recálculo)
// rodam com o código do próprio pacote. O lançamento no CIGAM (ação
// de servidor) é simulado.
//
// Com RELATORIO_FLUXO=1, grava temp/relatorio-fluxo-arq-sol.json com
// cada passo de cada cenário (base do relatório do fluxo).
// ============================================================

const raiz = path.join(__dirname, '..', '..', '..', '..', '..');
const PACOTE = fs.readFileSync(path.join(raiz, 'docs', 'exemplos', 'pacote-arq-sol-v22.json'), 'utf8');

const montarDefinicao = (): IFluxoDefinicao => {
  const resultado = interpretarPacote(PACOTE, {
    areas: [
      { id: 'a-arq', sigla: 'ARQ', nome: 'Arquitetura de Soluções' },
      { id: 'a-suy', sigla: 'SUY', nome: 'Supply' },
      { id: 'a-ctl', sigla: 'CTL', nome: 'Controladoria' }
    ],
    usuarios: [
      { id: 'u-auto', nome: 'Automação Processos', email: 'automacao.processos@dgt.com.br' },
      { id: 'u-douglas', nome: 'Douglas', email: 'douglas.mello@dgt.com.br' }
    ],
    processos: []
  });
  expect(resultado.erros).toEqual([]);
  expect(resultado.errosPublicacao).toEqual([]);
  const pacote = resultado.pacote as NonNullable<typeof resultado.pacote>;
  return aplicarMetadadosNaDefinicao(
    { ...(pacote.definicao as IFluxoDefinicao), id: 'fluxo-arq', versao: 21, status: 'publicado', processoId: 'p-arq' },
    pacote.metadados
  );
};

const ator = (definicao: IFluxoDefinicao, nome = 'Arquiteto'): IFluxoAtor => ({
  id: 'u-resp',
  nome,
  papeisTeste: definicao.elementos.reduce((lista, e) => lista.concat(e.responsaveis.map(r => r.papelTeste)), [] as string[])
});

// ------------------------------------------------------------
// Dados do módulo
// ------------------------------------------------------------

const bomBase: IBomRegistro = {
  id: 'b1', numero: 'BOM 001', demandaId: 'd1', revisao: 'RV00', responsavelId: 'u-resp',
  responsavelNome: 'Arquiteto', etapa: 'Dados da demanda', criadoEm: '2026-12-01', atualizadoEm: '2026-12-01'
};

const demandaBase = (extra: Partial<IDemandaBom> = {}): IDemandaBom => ({
  id: 'd1', numero: 'D-001', nome: 'Videomonitoramento', cliente: 'Prefeitura Exemplo', codigoCigam: '',
  municipio: 'Cidade Exemplo', uf: 'RS', numeroCrm: '', canal: 'Público', modalidade: 'Edital / licitação',
  executivoVendasId: '', dataEntrada: '2026-12-01', prazoEntrega: '2027-02-26', statusDemanda: 'Em andamento',
  observacaoEtapa: '', tipoEntrega: '', solucoes: ['Safe City'], tipoProjeto: 'Aquisição; Locação 24 meses',
  escopo: '', linkEdital: '', origem: 'Portal', cadastroCompleto: true,
  responsaveis: [{ usuarioId: 'u-resp', nome: 'Arquiteto', principal: true, ativo: true }],
  ...extra
});

const usuarios = [{ id: 'u-resp', nome: 'Arquiteto' }];

const respostasHH = {
  integracao: { tem: false, horas: 0, valorHora: 0, bdi: 0 },
  manutencao: { tem: true, pontos: 2, valorPonto: 96.92 }
};

// Seleção com uma parte por tipo de projeto (cada uma montada do zero).
const selecaoDosTipos = (tipos: string[]): ISelecaoKit =>
  tipos.reduce((raizSel: ISelecaoKit | undefined, tipo, i) => gravarSelecaoDoTipo(raizSel, tipo, tipos, {
    ...selecaoVazia(),
    pontos: [{ ...novoPonto('torre', 0), quantidade: i + 1 }],
    complementosHH: respostasHH
  }), undefined) as ISelecaoKit;

// Preço fictício (R$ 100) para todo item com código.
const precosDe = (selecao: ISelecaoKit, tipos: string[]): Record<string, number> => {
  const precos: Record<string, number> = {};
  const consolidado = resultadoConsolidado(selecao, tipos);
  (consolidado ? consolidado.itens : []).forEach(item => {
    if (item.codigo && !item.pendente) { precos[item.codigo] = 100; }
  });
  return precos;
};

// O que a tela "B.O.M. pronto" congela no envio.
const congelar = (selecao: ISelecaoKit, tipos: string[], precos: Record<string, number>): ISelecaoKit => {
  const consolidado = resultadoConsolidado(selecao, tipos) as NonNullable<ReturnType<typeof resultadoConsolidado>>;
  const partes = valoresPorTipo(consolidado, precos);
  const total = totalizarItens(consolidado.itens, precos);
  const enviado: IBomEnviado = {
    em: '2026-12-10T12:00:00.000Z', por: 'Arquiteto', itens: consolidado.itens, alertas: [], totais: consolidado.totais,
    precos, valorTotal: total.total, alteracoes: [],
    resumoValores: somarResumos(partes.map(parte => parte.resumoValores)),
    partes: partes.length > 1 ? partes : undefined
  };
  return { ...selecao, bomEnviado: enviado };
};

const analiseDe = (definicao: IFluxoDefinicao, decisao: IAnaliseGoNoGo['decisao'], parecer = ''): IAnaliseGoNoGo => {
  const config = configAvaliacaoDaDefinicao(definicao);
  return {
    id: `a-${decisao}`, data: '2026-12-02', avaliadorNome: 'Arquiteto',
    pontuacao: decisao === 'GO' ? 88 : decisao === 'GO com restrição' ? 70 : 40,
    decisao, parecer, liberaKit: decisao === 'GO' || !!parecer,
    notas: (config ? config.criterios : []).map((criterio, i) => ({
      criterioId: `c${i}`, criterioNome: criterio.rotulo, peso: criterio.peso, nota: 4, pontos: 0, justificativa: ''
    }))
  };
};

// ------------------------------------------------------------
// Registro de cada passo (relatório)
// ------------------------------------------------------------

interface IPassoRelatorio {
  cenario: string;
  ordem: number;
  etapa: string;
  elementoId: string;
  tipo: string;
  responsaveis: string;
  acao: string;
  ok: boolean;
  erros: string[];
  preenchidos: Record<string, string>;
  logScript: string[];
  depois: string;
  etapaBom: string;
  situacao: string;
  revisao: string;
  notificacoes: number;
  observacao?: string;
}

const relatorio: IPassoRelatorio[] = [];

const descreverResponsaveis = (elemento?: IFluxoElemento): string =>
  (elemento ? elemento.responsaveis : []).map(r => {
    const ref = r as unknown as Record<string, string>;
    switch (r.tipo) {
      case 'area': return `área ${ref.referenciaNome || ref.referenciaId || ''}`.trim();
      case 'gestorArea': return 'gestor da área';
      case 'campoUsuario': return `campo ${ref.campo || ''}`.trim();
      case 'usuario': return `usuário ${ref.referenciaNome || ref.referenciaId || ''}`.trim();
      default: return r.tipo;
    }
  }).join(' · ') || '—';

class Cenario {
  public instancia: IFluxoInstancia;
  private ordem = 0;

  constructor(public nome: string, public definicao: IFluxoDefinicao, public contexto: {
    demanda: IDemandaBom; bom: IBomRegistro; selecao?: ISelecaoKit; analise?: IAnaliseGoNoGo; precos?: Record<string, number>;
  }) {
    const inicio = iniciarInstancia(definicao, { revisaoId: 'b1', documentoId: 'd1', revisao: 'RV00', ator: ator(definicao), simulado: true });
    expect(inicio.ok).toBe(true);
    this.instancia = inicio.instancia as IFluxoInstancia;
  }

  public elementoAtual(): IFluxoElemento | undefined {
    return this.definicao.elementos.find(e => e.id === this.instancia.elementoAtualId);
  }

  // Valores que o módulo envia (como ArquiteturaPage.entradaValores).
  public valoresModulo(extra: Record<string, string> = {}): Record<string, string> {
    const c = this.contexto;
    const tipos = tiposDoBom(c.demanda.tipoProjeto);
    const consolidado = c.selecao ? resultadoConsolidado(c.selecao, tipos) : undefined;
    const custo = c.selecao && c.selecao.bomEnviado
      ? c.selecao.bomEnviado.valorTotal
      : consolidado ? totalizarItens(consolidado.itens, c.precos).total : undefined;
    return {
      ...valoresDoBom({
        bom: c.bom, demanda: c.demanda, analise: c.analise, usuarios, selecao: c.selecao, custoProjeto: custo,
        precos: c.precos, configGoNoGo: configAvaliacaoDaDefinicao(this.definicao)
      }),
      ...extra
    };
  }

  private registrar(elemento: IFluxoElemento | undefined, acao: string, ok: boolean, erros: string[],
    preenchidos: Record<string, string> = {}, logScript: string[] = [], observacao?: string): void {
    const depois = this.elementoAtual();
    relatorio.push({
      cenario: this.nome,
      ordem: ++this.ordem,
      etapa: elemento ? elemento.nome || elemento.id : '—',
      elementoId: elemento ? elemento.id : '',
      tipo: elemento ? elemento.tipo : '',
      responsaveis: descreverResponsaveis(elemento),
      acao, ok, erros, preenchidos, logScript,
      depois: this.instancia.status === 'concluido' ? `fim (${depois ? depois.nome : ''})` : (depois ? depois.nome || depois.id : '—'),
      etapaBom: etapaBomDaInstancia(this.instancia),
      situacao: situacaoFluxoBom(this.instancia),
      revisao: this.instancia.revisao,
      notificacoes: (this.instancia.notificacoesSolicitadas || []).length,
      observacao
    });
  }

  // Ação humana. Antes, tenta sem os dados da tela para registrar o
  // que a etapa exige (campos obrigatórios / comentário).
  public agir(acaoChave: string, valores: Record<string, string> = {}, comentario = '', observacao?: string): string[] {
    const elemento = this.elementoAtual();
    const acao = elemento ? elemento.acoes.find(a => a.chave === acaoChave) : undefined;
    const rotulo = acao ? acao.rotulo : acaoChave;
    const r = executarAcao(this.definicao, this.instancia, { acaoChave, comentario, valores, ator: ator(this.definicao) });
    if (!r.ok || !r.instancia) {
      this.registrar(elemento, rotulo, false, r.erros, {}, [], observacao);
      return r.erros;
    }
    this.instancia = r.instancia;
    this.registrar(elemento, rotulo, true, [], {}, [], observacao);
    return this.rodarScripts();
  }

  // Scripts do fluxo, com o código do pacote (como FluxoService.rodarScripts).
  public rodarScripts(): string[] {
    for (let rodada = 0; rodada < 10; rodada++) {
      const script = scriptPendente(this.definicao, this.instancia);
      if (!script || !script.script) {
        return [];
      }
      const log: string[] = [];
      let saida: Record<string, string> = {};
      let mensagem = '';
      const config = script.script;
      if (config.acaoNativa === 'lancarBomCigam') {
        log.push('(simulado) Custom API dgt_EnviarBomCigam: lançamento aceito');
        mensagem = 'lançado no CIGAM (simulado)';
      } else {
        const valores = { ...this.instancia.valores, ...this.valoresModulo() };
        const DGT = { log: (m: string) => log.push(String(m)) };
        // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
        const retorno = new Function('entrada', 'DGT', config.codigo)({ valores, registro: { codigo: 'BOM 001' } }, DGT) as
          { valores?: Record<string, unknown>; erro?: string; mensagem?: string } | undefined;
        if (!retorno || retorno.erro) {
          const erros = [`Script "${script.nome}": ${retorno && retorno.erro ? retorno.erro : 'sem retorno'}`];
          this.registrar(script, 'Executar script', false, erros, {}, log);
          return erros;
        }
        saida = filtrarSaidaScript(config, retorno.valores);
        mensagem = retorno.mensagem || '';
      }
      continuarAposScriptNaInstancia(this.definicao, this.instancia, { valores: saida, mensagem });
      const resumo: Record<string, string> = {};
      Object.keys(saida).forEach(k => { resumo[k] = saida[k].length > 120 ? `${saida[k].substring(0, 117)}...` : saida[k]; });
      this.registrar(script, `Executar script${mensagem ? ` — ${mensagem}` : ''}`, true, [], resumo, log);
    }
    return ['scripts em ciclo'];
  }
}

// Seleção sem a lista congelada (o que liberarListaCongelada faz).
const semEnvio = (selecao: ISelecaoKit): ISelecaoKit => {
  const copia = { ...selecao };
  delete copia.bomEnviado;
  return copia;
};

const NOME_ELEMENTO = (c: Cenario): string => {
  const e = c.elementoAtual();
  return e ? e.id : '';
};

// ------------------------------------------------------------
// Cenários
// ------------------------------------------------------------

describe('Fluxo ARQ-SOL completo (pacote v22, dados do módulo)', () => {

  afterAll(() => {
    if (process.env.RELATORIO_FLUXO) {
      const pasta = path.join(raiz, 'temp');
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(path.join(pasta, 'relatorio-fluxo-arq-sol.json'), JSON.stringify(relatorio, undefined, 2), 'utf8');
    }
  });

  it('A · Público / Edital / GO / Aquisição + Locação 24 meses: Supply, Controladoria, aprovação e CIGAM', () => {
    const definicao = montarDefinicao();
    const tipos = ['Aquisição', 'Locação 24 meses'];
    const c = new Cenario('A · Edital, GO, dois tipos', definicao, { demanda: demandaBase(), bom: bomBase });

    // Dados da demanda: tentativa sem dados mostra o que é obrigatório.
    c.agir('concluir', {}, '', 'tentativa sem os dados da demanda');
    expect(NOME_ELEMENTO(c)).toBe('demanda');
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('goNoGo');

    c.contexto.analise = analiseDe(definicao, 'GO');
    expect(c.agir('registrar', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('kit');

    // Seleção de kit: sem o tipo Locação montado, a etapa não conclui.
    const soAquisicao = gravarSelecaoDoTipo(undefined, 'Aquisição', tipos, { ...selecaoVazia(), pontos: [novoPonto('torre', 0)] });
    c.contexto.selecao = soAquisicao;
    c.contexto.precos = precosDe(soAquisicao, tipos);
    const faltaTipo = c.agir('concluir', c.valoresModulo(), '', 'só a Aquisição montada');
    expect(faltaTipo.join(' ')).toContain('Locação 24 meses');

    // O kit concluído vira a referência da negociação (como a tela faz).
    c.contexto.selecao = marcarReferenciaSuprimentos(selecaoDosTipos(tipos), tipos, 'Arquiteto');
    c.contexto.precos = precosDe(c.contexto.selecao, tipos);
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    // Edital: passa pela notificação e pela negociação do Suprimentos.
    expect(NOME_ELEMENTO(c)).toBe('Activity_117645d');
    expect(etapaBomDaInstancia(c.instancia)).toBe('Suprimentos');
    expect(papelAtual(c.instancia)).toBe('suprimentos');
    expect(c.instancia.notificacoesSolicitadas && c.instancia.notificacoesSolicitadas.length).toBeGreaterThan(0);

    // Suprimentos negocia um preço: vai para a Arquitetura aprovar.
    const codigo = Object.keys(c.contexto.precos)[0];
    c.contexto.selecao = gravarPrecosNegociados(c.contexto.selecao, { [codigo]: 80 }, 'Supply');
    expect(c.agir('concluir', c.valoresModulo(), '', 'preço negociado')).toEqual([]);
    expect(c.instancia.valores.alteracoesSuprimentos).toBe('Sim');
    expect(c.instancia.valores.resumoSuprimentos).toContain(codigo);
    expect(NOME_ELEMENTO(c)).toBe('aprovacaoSuprimentos');
    expect(papelAtual(c.instancia)).toBe('aprovacaoSuprimentos');

    // Arquitetura devolve (comentário obrigatório): volta ao Suprimentos.
    expect(c.agir('devolverSuprimentos', {}, '', 'devolução sem comentário').length).toBeGreaterThan(0);
    expect(c.agir('devolverSuprimentos', {}, 'Rever o preço da câmera')).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('Activity_117645d');

    // Suprimentos troca produto num ponto (mais uma torre na Locação).
    c.contexto.selecao = gravarSelecaoDoTipo(c.contexto.selecao, 'Locação 24 meses', tipos, {
      ...selecaoVazia(), pontos: [{ ...novoPonto('torre', 0), quantidade: 3 }], complementosHH: respostasHH
    });
    expect(c.agir('concluir', c.valoresModulo(), '', 'troca de produto')).toEqual([]);
    expect(c.instancia.valores.resumoSuprimentos).toContain('Locação 24 meses');
    expect(NOME_ELEMENTO(c)).toBe('aprovacaoSuprimentos');

    // Arquitetura aprova: o kit atual vira a referência e segue ao HH.
    c.contexto.selecao = marcarReferenciaSuprimentos(c.contexto.selecao, tipos, 'Arquiteto');
    expect(c.agir('aprovar', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('hh');

    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('bomPronto');

    // Envio: congela a lista; o script da margem roda em seguida.
    c.contexto.selecao = congelar(c.contexto.selecao, tipos, c.contexto.precos);
    const errosEnvio = c.agir('enviar', c.valoresModulo({ itensConferidos: 'sim' }));
    expect(errosEnvio).toEqual([]);
    expect(c.instancia.valores.enviarSupply).toBe('Sim');
    expect(NOME_ELEMENTO(c)).toBe('Activity_09cfauk');
    // Em análise fora do módulo: a etapa do B.O.M. não volta para "Dados da demanda".
    expect(etapaBomDaInstancia(c.instancia)).toBe('Enviado para aprovação');
    // A lista congelada chega ao script da margem (custo = valor do CIGAM).
    expect(JSON.parse(c.instancia.valores.analiseBom || '[]').length).toBeGreaterThan(0);

    // Supply: altera valores → volta para a Arquitetura revisar.
    const analise = JSON.parse(c.instancia.valores.analiseBom || '[]') as Array<Record<string, string>>;
    const comValor = analise.map(l => ({ ...l, valorUnitario: String(Number(l.custoUnitario || 0) * 2.2 || 50) }));
    c.agir('concluir', { analiseBom: JSON.stringify(comValor) }, '', 'sem responder "Houve alterações?"');
    expect(NOME_ELEMENTO(c)).toBe('Activity_09cfauk');
    expect(c.agir('concluir', { analiseBom: JSON.stringify(comValor), houveAlteracoes: 'Sim' })).toEqual([]);
    expect(c.instancia.valores.jaPassouSuprimentos).toBe('Sim');
    expect(NOME_ELEMENTO(c)).toBe('bomPronto');

    // De volta ao B.O.M. pronto, a lista é liberada (BomFluxoService) e
    // a Arquitetura revisa e envia de novo (nova lista congelada).
    c.contexto.selecao = congelar(semEnvio(c.contexto.selecao), tipos, c.contexto.precos);
    // Reenvio: análise refeita MANTENDO os valores do Supply; não volta ao Supply.
    expect(c.agir('enviar', c.valoresModulo({ itensConferidos: 'sim' }))).toEqual([]);
    expect(c.instancia.valores.enviarSupply).toBe('Não');
    expect(Number(c.instancia.valores.faturamentoAnalise)).toBeGreaterThan(0);
    const margem = Number(c.instancia.valores.margemLiquida);
    expect(NOME_ELEMENTO(c)).toBe(margem >= 30 ? 'aprovacao' : 'Activity_05we09l');
    if (NOME_ELEMENTO(c) === 'Activity_05we09l') {
      expect(c.agir('concluir', {})).toEqual([]);
    }
    expect(NOME_ELEMENTO(c)).toBe('aprovacao');
    expect(situacaoFluxoBom(c.instancia)).toBe('aguardandoAprovacao');

    expect(c.agir('aprovar', {})).toEqual([]);
    expect(c.instancia.status).toBe('concluido');
    expect(situacaoFluxoBom(c.instancia)).toBe('aprovado');
  });

  it('B · Privado / Proposta comercial: pula Go/No-Go e Supply; margem abaixo de 30% vai à Controladoria', () => {
    const definicao = montarDefinicao();
    const tipos = ['Aquisição'];
    const c = new Cenario('B · Privado, um tipo', definicao, {
      demanda: demandaBase({ canal: 'Privado', modalidade: 'Proposta Comercial', tipoProjeto: 'Aquisição' }), bom: bomBase
    });
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('kit');
    c.contexto.selecao = selecaoDosTipos(tipos);
    c.contexto.precos = precosDe(c.contexto.selecao, tipos);
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('hh');
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    c.contexto.selecao = congelar(c.contexto.selecao, tipos, c.contexto.precos);
    expect(c.agir('enviar', c.valoresModulo({ itensConferidos: 'sim' }))).toEqual([]);
    // Sem valor unitário de venda ainda: margem 0 → Controladoria.
    expect(c.instancia.valores.margemAcima30).toBe('Não');
    expect(NOME_ELEMENTO(c)).toBe('Activity_05we09l');
    const analise = JSON.parse(c.instancia.valores.analiseBom || '[]') as Array<Record<string, string>>;
    const comValor = analise.map(l => ({ ...l, valorUnitario: String((Number(l.custoUnitario) || 10) * 3) }));
    expect(c.agir('concluir', { analiseBom: JSON.stringify(comValor) }, '', 'Controladoria preenche o valor unitário')).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('aprovacao');
    expect(c.agir('devolverKit', {}, '', 'devolução sem comentário').length).toBeGreaterThan(0);
    expect(c.agir('devolverKit', {}, 'Trocar a torre por Box')).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('kit');
  });

  it('F · Devolução na aprovação: sub-revisão, reenvio e aprovação fecham a revisão', () => {
    const definicao = montarDefinicao();
    const tipos = ['Aquisição'];
    const c = new Cenario('F · Devolução e reaprovação', definicao, {
      demanda: demandaBase({ canal: 'Privado', modalidade: 'Proposta Comercial', tipoProjeto: 'Aquisição' }), bom: bomBase
    });
    c.agir('concluir', c.valoresModulo());
    c.contexto.selecao = selecaoDosTipos(tipos);
    c.contexto.precos = precosDe(c.contexto.selecao, tipos);
    c.agir('concluir', c.valoresModulo());
    c.agir('concluir', c.valoresModulo());
    c.contexto.selecao = congelar(c.contexto.selecao, tipos, c.contexto.precos);
    c.agir('enviar', c.valoresModulo({ itensConferidos: 'sim' }));
    const comValor = (JSON.parse(c.instancia.valores.analiseBom || '[]') as Array<Record<string, string>>)
      .map(l => ({ ...l, valorUnitario: String((Number(l.custoUnitario) || 10) * 4) }));
    c.agir('concluir', { analiseBom: JSON.stringify(comValor) }, '', 'Controladoria preenche o valor unitário');
    expect(NOME_ELEMENTO(c)).toBe('aprovacao');
    expect(c.agir('devolverHH', {}, 'Rever manutenção')).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('hh');
    const revisaoDevolvida = c.instancia.revisao;
    expect(revisaoDevolvida).not.toBe('RV00');
    c.contexto.selecao = semEnvio(c.contexto.selecao);
    c.agir('concluir', c.valoresModulo());
    c.contexto.selecao = congelar(c.contexto.selecao, tipos, c.contexto.precos);
    c.agir('enviar', c.valoresModulo({ itensConferidos: 'sim' }));
    if (NOME_ELEMENTO(c) === 'Activity_05we09l') {
      c.agir('concluir', {}, '', 'Controladoria confere de novo');
    }
    expect(NOME_ELEMENTO(c)).toBe('aprovacao');
    expect(c.agir('aprovar', {})).toEqual([]);
    expect(c.instancia.status).toBe('concluido');
    relatorio[relatorio.length - 1].observacao = `revisão: RV00 → ${revisaoDevolvida} (devolução) → ${c.instancia.revisao} (aprovação)`;
  });

  it('G · Edital sem alterações do Suprimentos: segue direto ao Cálculo de HH', () => {
    const definicao = montarDefinicao();
    const tipos = ['Aquisição'];
    const c = new Cenario('G · Suprimentos sem alteração', definicao, {
      demanda: demandaBase({ tipoProjeto: 'Aquisição' }), bom: bomBase
    });
    c.agir('concluir', c.valoresModulo());
    c.contexto.analise = analiseDe(definicao, 'GO');
    c.agir('registrar', c.valoresModulo());
    c.contexto.selecao = marcarReferenciaSuprimentos(selecaoDosTipos(tipos), tipos, 'Arquiteto');
    c.contexto.precos = precosDe(c.contexto.selecao, tipos);
    c.agir('concluir', c.valoresModulo());
    expect(NOME_ELEMENTO(c)).toBe('Activity_117645d');
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    expect(c.instancia.valores.alteracoesSuprimentos).toBe('Não');
    expect(NOME_ELEMENTO(c)).toBe('hh');
  });

  it('Sequência do cabeçalho vem do fluxo publicado (inclui as etapas novas, na ordem)', () => {
    const nomes = etapasDoFluxo(montarDefinicao()).map(e => e.nome);
    const pos = (nome: string): number => nomes.indexOf(nome);
    expect(pos('Seleção de kit')).toBeGreaterThan(-1);
    expect(pos('Suprimentos')).toBeGreaterThan(pos('Seleção de kit'));
    expect(pos('Aprovar alterações do Suprimentos')).toBeGreaterThan(pos('Suprimentos'));
    expect(pos('Cálculo de HH')).toBeGreaterThan(pos('Suprimentos'));
    expect(nomes.some(n => /aprova/i.test(n))).toBe(true);
  });

  it('C · GO com restrição: parecer obrigatório para liberar o kit', () => {
    const definicao = montarDefinicao();
    const c = new Cenario('C · GO com restrição', definicao, { demanda: demandaBase(), bom: bomBase });
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    c.contexto.analise = analiseDe(definicao, 'GO com restrição');
    expect(c.agir('registrar', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('restricao');
    expect(c.agir('liberar', {}, '', 'sem parecer').length).toBeGreaterThan(0);
    expect(c.agir('liberar', { parecer: 'Liberado com prazo estendido' })).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('kit');
  });

  it('D · NO-GO: bloqueia e encerra com comentário', () => {
    const definicao = montarDefinicao();
    const c = new Cenario('D · NO-GO', definicao, { demanda: demandaBase(), bom: bomBase });
    expect(c.agir('concluir', c.valoresModulo())).toEqual([]);
    c.contexto.analise = analiseDe(definicao, 'NO-GO');
    expect(c.agir('registrar', c.valoresModulo())).toEqual([]);
    expect(NOME_ELEMENTO(c)).toBe('bloqueado');
    expect(c.agir('encerrar', {}, '', 'sem comentário').length).toBeGreaterThan(0);
    expect(c.agir('encerrar', {}, 'Cliente desistiu')).toEqual([]);
    expect(c.instancia.status).toBe('concluido');
    expect(situacaoFluxoBom(c.instancia)).toBe('encerrado');
  });

  it('E · Canal vazio: a demanda não conclui (o desvio "Público" depende do canal)', () => {
    const definicao = montarDefinicao();
    const c = new Cenario('E · Canal não informado', definicao, { demanda: demandaBase({ canal: '' }), bom: bomBase });
    expect(c.agir('concluir', c.valoresModulo(), '', 'demanda sem canal')).toEqual(['Preencha: Canal']);
    expect(NOME_ELEMENTO(c)).toBe('demanda');
  });
});
