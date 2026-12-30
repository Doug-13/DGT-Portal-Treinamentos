// Testes rodam no Node (Jest); o projeto não inclui @types/node.
declare const require: (modulo: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readFileSync: (caminho: string, codificacao: string) => string };
const path = require('path') as { join: (...partes: string[]) => string };

import {
  interpretarPacote
} from '../pacoteProcesso/pacoteProcesso';

import { ehAcaoDeDevolucao } from '../fluxo/FluxoEngine';

import {
  IColaboradorFornecedor,
  IDocumentoColaborador,
  ITipoDocumentoFornecedor
} from './modeloFornecedores';

import {
  documentosMarcados,
  situacaoColaborador
} from './colaboradores';

import {
  assuntoPedidoPrestadores,
  bloqueioEnvioPedidoPrestadores,
  corpoPedidoPrestadores,
  corpoPlanilhaPrestadores,
  gravarDocumentosExigidos,
  lerDocumentosExigidos,
  montarPedidoCompleto,
  montarPedidoFaltantes,
  pendenciasObrigatorias
} from './documentosPrestadores';

import {
  bloqueioConclusaoIntegracoes,
  ETAPAS_FLUXO_HOMOLOGACAO,
  etapaKanbanDoFluxo,
  RESULTADOS_PRESTADORES,
  textoIntegracoes
} from './homologacao';

import {
  corpoPedidoDocumentos
} from './pedidoDocumentos';

// ============================================================
// FORNECEDORES — documentos dos prestadores terceiros na homologação
// (etapas da Segurança). Dados fictícios; nenhum CPF real.
// ============================================================

const HOJE = new Date(2026, 11, 29);

const tipo = (id: string, nome: string, obrigatorio: boolean, ativo = true): ITipoDocumentoFornecedor => ({
  id, nome, descricao: '', categorias: [], obrigatorio, exigeValidade: true, visibilidade: 'Interno', ordem: 1, ativo, aplicaA: 'Colaborador'
});
const TIPOS = [tipo('t-aso', 'ASO', true), tipo('t-nr', 'NR aplicável', false), tipo('t-epi', 'Ficha de EPI', false), tipo('t-velho', 'Antigo', true, false)];

const prest = (id: string, nome: string, extra: Partial<IColaboradorFornecedor> = {}): IColaboradorFornecedor => ({
  id, fornecedorId: 'f1', nome, funcao: 'Eletricista', cpf: '', observacoes: '', ativo: true, criadoEm: '', ...extra
});

const doc = (colaboradorId: string, tipoId: string, nomeTipo: string, vencimento: string, norma = ''): IDocumentoColaborador => ({
  id: `${colaboradorId}-${tipoId}-${norma}`, colaboradorId, tipoId, tipo: nomeTipo, norma, emissao: '2026-01-10', vencimento,
  arquivoUrl: '', arquivoNome: '', observacoes: '', situacao: 'Vigente', registradoPor: '', criadoEm: ''
});

const FORN = { protocolo: 'FORN-2026-0099', razaoSocial: 'Empresa Exemplo <Ltda>' };

const pacote = (): string =>
  fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', '..', 'docs', 'exemplos', 'pacote-homologacao-fornecedor.json'), 'utf8');

describe('Marcação dos documentos por prestador', () => {

  it('lê e grava a marcação sem repetir (tipo + norma); vazio/inválido = nunca marcado', () => {
    expect(lerDocumentosExigidos('')).toBeUndefined();
    expect(lerDocumentosExigidos('não é json')).toBeUndefined();
    expect(lerDocumentosExigidos('{"a":1}')).toBeUndefined();
    expect(lerDocumentosExigidos('[]')).toEqual([]);
    expect(lerDocumentosExigidos('[{"tipoId":"{T-ASO}","obrigatorio":true},{"obrigatorio":true},{"tipoId":"t-nr","norma":" NR-35 "}]'))
      .toEqual([{ tipoId: 't-aso', obrigatorio: true }, { tipoId: 't-nr', obrigatorio: false, norma: 'NR-35' }]);
    const gravado = gravarDocumentosExigidos([
      { tipoId: 't-nr', obrigatorio: false, norma: 'NR 35' },
      { tipoId: 't-nr', obrigatorio: true, norma: 'nr-35' },
      { tipoId: 't-aso', obrigatorio: true }
    ]);
    expect(JSON.parse(gravado)).toEqual([{ tipoId: 't-nr', obrigatorio: true, norma: 'NR 35' }, { tipoId: 't-aso', obrigatorio: true }]);
  });

  it('marcação vira documentos: tipo inativo fica de fora; NR com norma vira a norma', () => {
    const m = documentosMarcados([
      { tipoId: 't-aso', obrigatorio: true },
      { tipoId: 't-nr', obrigatorio: true, norma: 'nr 10' },
      { tipoId: 't-velho', obrigatorio: true }
    ], TIPOS);
    expect(m.map(x => [x.chave, x.rotulo, x.obrigatorio])).toEqual([['t-aso', 'ASO', true], ['t-nr|NR-10', 'NR-10', true]]);
  });

  it('com marcação, os obrigatórios do prestador são os marcados (não os "obrigatórios para todos")', () => {
    // Regra antiga: ASO é obrigatório para todos.
    expect(situacaoColaborador([], TIPOS, HOJE).faltandoObrigatorios).toEqual(['ASO']);
    // Marcado: só NR-35 obrigatório; ASO não marcado não é pendência.
    const s = situacaoColaborador([], TIPOS, HOJE, [{ tipoId: 't-nr', obrigatorio: true, norma: 'NR-35' }, { tipoId: 't-epi', obrigatorio: false }]);
    expect(s.faltandoObrigatorios).toEqual(['NR-35']);
    expect(s.pendente).toBe(true);
    // Marcado nada se aplica.
    expect(situacaoColaborador([], TIPOS, HOJE, []).pendente).toBe(false);
    // NR-35 vigente resolve.
    expect(situacaoColaborador([doc('p1', 't-nr', 'NR aplicável', '2027-06-01', 'NR-35')], TIPOS, HOJE,
      [{ tipoId: 't-nr', obrigatorio: true, norma: 'nr 35' }]).pendente).toBe(false);
  });
});

describe('Pedido ao fornecedor e faltantes', () => {

  const maria = prest('p1', 'Maria Souza', { documentosExigidos: [{ tipoId: 't-aso', obrigatorio: true }, { tipoId: 't-epi', obrigatorio: false }] });
  const joao = prest('p2', 'João Lima', { documentosExigidos: [{ tipoId: 't-nr', obrigatorio: true, norma: 'NR-35' }] });
  const novo = prest('p3', 'Ana Dias');               // sem marcação
  const inativo = prest('p4', 'Zé Antigo', { ativo: false, documentosExigidos: [{ tipoId: 't-aso', obrigatorio: true }] });

  it('pedido completo: todos os marcados ainda não recebidos, por prestador ativo, em ordem de nome', () => {
    const pedido = montarPedidoCompleto([maria, joao, novo, inativo], [], TIPOS, HOJE);
    expect(pedido.map(p => [p.nome, p.documentos.map(d => `${d.rotulo}${d.obrigatorio ? '' : '?'}`)])).toEqual([
      ['João Lima', ['NR-35']],
      ['Maria Souza', ['ASO', 'Ficha de EPI?']]
    ]);
  });

  it('faltantes: o recebido válido sai; o vencido volta como "Vencido"; sem marcação usa a regra geral', () => {
    const docs = [doc('p1', 't-aso', 'ASO', '2026-12-01'), doc('p2', 't-nr', 'NR aplicável', '2027-08-01', 'NR-35')];
    const faltam = montarPedidoFaltantes([maria, joao, novo], docs, TIPOS, HOJE);
    expect(faltam.map(p => [p.nome, p.documentos.map(d => `${d.rotulo}:${d.situacao}`)])).toEqual([
      ['Ana Dias', ['ASO:Faltando']],
      ['Maria Souza', ['ASO:Vencido', 'Ficha de EPI:Faltando']]
    ]);
    // Trava da conclusão: só os obrigatórios.
    expect(pendenciasObrigatorias([maria, joao, novo], docs, TIPOS, HOJE)).toEqual(['Ana Dias: ASO', 'Maria Souza: ASO (vencido)']);
  });

  it('envio do pedido exige prestadores, todos marcados e algo a pedir', () => {
    expect(bloqueioEnvioPedidoPrestadores([], [])).toMatch(/Importar prestadores/);
    expect(bloqueioEnvioPedidoPrestadores([maria, novo], montarPedidoCompleto([maria, novo], [], TIPOS, HOJE))).toMatch(/Sem marcação: Ana Dias/);
    expect(bloqueioEnvioPedidoPrestadores([prest('p5', 'X', { documentosExigidos: [] })], [])).toMatch(/Nenhum documento a pedir/);
    expect(bloqueioEnvioPedidoPrestadores([maria, inativo], montarPedidoCompleto([maria], [], TIPOS, HOJE))).toBe('');
  });

  it('e-mail: protocolo no assunto, nome de cada prestador, nada de CPF, HTML escapado', () => {
    const pedido = montarPedidoCompleto([maria, joao], [], TIPOS, HOJE);
    expect(assuntoPedidoPrestadores(FORN, false)).toBe('[FORN-2026-0099] Documentos dos prestadores terceiros — Empresa Exemplo <Ltda>');
    expect(assuntoPedidoPrestadores(FORN, true)).toMatch(/^\[FORN-2026-0099\] Documentos pendentes/);
    const corpo = corpoPedidoPrestadores(FORN, pedido, false);
    expect(corpo).toContain('Maria Souza');
    expect(corpo).toContain('NR-35');
    expect(corpo).toContain('(se houver)');
    expect(corpo).toContain('Empresa Exemplo &lt;Ltda&gt;');
    expect(corpo).not.toMatch(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/);
    // Faltantes: cordial e só o que falta.
    const faltantes = corpoPedidoPrestadores(FORN, montarPedidoFaltantes([maria], [doc('p1', 't-aso', 'ASO', '2027-12-01')], TIPOS, HOJE), true);
    expect(faltantes).toMatch(/Obrigado pelo envio/);
    expect(faltantes).toContain('Ficha de EPI');
    expect(faltantes).not.toContain('>ASO<');
  });

  it('planilha: e-mail próprio e parágrafo no "Solicitar documentos"', () => {
    expect(corpoPlanilhaPrestadores(FORN)).toMatch(/nome, o CPF e a função/);
    expect(corpoPedidoDocumentos({ ...FORN } as never, ['Contrato social'], '', true)).toMatch(/Planilha de prestadores terceiros/);
    expect(corpoPedidoDocumentos({ ...FORN } as never, ['Contrato social'], '')).not.toMatch(/Planilha de prestadores/);
  });
});

describe('Etapas da Segurança no SUP-HOM', () => {

  it('kanban: colunas próprias para as duas etapas novas', () => {
    expect(etapaKanbanDoFluxo(ETAPAS_FLUXO_HOMOLOGACAO.solicitacaoDocsPrestadores, '', false)).toBe('Docs prestadores');
    expect(etapaKanbanDoFluxo(ETAPAS_FLUXO_HOMOLOGACAO.aguardandoEnvioPrestadores, '', false)).toBe('Aguardando envio');
    expect(etapaKanbanDoFluxo('x', 'Documentos dos prestadores', false)).toBe('Docs prestadores');
  });

  it('"Integrações concluídas" com obrigatório faltando só passa com justificativa', () => {
    const { integracoes } = ETAPAS_FLUXO_HOMOLOGACAO;
    const { integracoesConcluidas, solicitarFaltantes } = RESULTADOS_PRESTADORES;
    expect(bloqueioConclusaoIntegracoes(integracoes, integracoesConcluidas, {}, ['Maria: ASO'])).toMatch(/Justificativa \(pendências dos prestadores\)/);
    expect(bloqueioConclusaoIntegracoes(integracoes, integracoesConcluidas, { justificativaPendenciasPrestadores: '  ' }, ['Maria: ASO'])).not.toBe('');
    expect(bloqueioConclusaoIntegracoes(integracoes, integracoesConcluidas, { justificativaPendenciasPrestadores: 'ASO agendado' }, ['Maria: ASO'])).toBe('');
    expect(bloqueioConclusaoIntegracoes(integracoes, integracoesConcluidas, {}, [])).toBe('');
    expect(bloqueioConclusaoIntegracoes(integracoes, solicitarFaltantes, {}, ['Maria: ASO'])).toBe('');
    expect(textoIntegracoes({ encaminharIntegracoes: 'Sim', justificativaPendenciasPrestadores: 'ASO agendado' })).toMatch(/pendências de documentos dos prestadores: ASO agendado$/);
  });

  it('pacote: Sim → Solicitação docs → Aguardando envio → Integração; faltantes volta sem ser devolução', () => {
    const resultado = interpretarPacote(pacote(), {
      areas: [{ id: 'a-sup', sigla: 'SUY', nome: 'Supply' }, { id: 'a-jur', sigla: 'JUR', nome: 'Jurídico' }, { id: 'a-seg', sigla: 'SEG', nome: 'Segurança' }],
      usuarios: [],
      processos: []
    });
    expect({ erros: resultado.erros, publicacao: resultado.errosPublicacao }).toEqual({ erros: [], publicacao: [] });

    const json = JSON.parse(pacote()) as {
      metadados: Array<{ chave: string }>;
      fluxo: {
        elementos: Array<{ id: string; responsaveis?: Array<{ area?: string }>; acoes?: Array<{ chave: string; rotulo: string; resultado: string; exigeComentario?: boolean }>; campos?: Array<{ chave: string }> }>;
        transicoes: Array<{ de: string; para: string; quando?: { resultado?: string } }>;
      };
    };
    const destino = (de: string, resultadoAcao: string): string[] =>
      json.fluxo.transicoes.filter(t => t.de === de && t.quando && t.quando.resultado === resultadoAcao).map(t => t.para);
    const el = (id: string): { responsaveis?: Array<{ area?: string }>; acoes?: Array<{ chave: string; rotulo: string; resultado: string; exigeComentario?: boolean }>; campos?: Array<{ chave: string }> } =>
      json.fluxo.elementos.filter(e => e.id === id)[0];

    expect(destino('solicitacao-docs-prestadores', 'pedidoEnviado')).toEqual(['aguardando-envio-prestadores']);
    expect(destino('solicitacao-docs-prestadores', 'semPrestadores')).toEqual(['integracoes']);
    expect(destino('aguardando-envio-prestadores', 'documentosRecebidos')).toEqual(['integracoes']);
    expect(destino('integracoes', 'solicitarFaltantes')).toEqual(['aguardando-envio-prestadores']);
    expect(destino('integracoes', 'integracoesConcluidas')).toEqual(['homologado']);

    ['solicitacao-docs-prestadores', 'aguardando-envio-prestadores', 'integracoes'].forEach(id =>
      expect((el(id).responsaveis || []).map(r => r.area)).toEqual(['SEG']));

    // Nenhuma ação das etapas da SEG é devolução (o motor só aceitaria
    // voltar para etapa já percorrida); "Não há prestadores" pede comentário.
    ['solicitacao-docs-prestadores', 'aguardando-envio-prestadores', 'integracoes'].forEach(id =>
      (el(id).acoes || []).forEach(a => expect({ id, chave: a.chave, devolucao: ehAcaoDeDevolucao(a) }).toEqual({ id, chave: a.chave, devolucao: false })));
    expect((el('solicitacao-docs-prestadores').acoes || []).filter(a => a.resultado === 'semPrestadores')[0].exigeComentario).toBe(true);

    expect(json.metadados.some(m => m.chave === 'justificativaPendenciasPrestadores')).toBe(true);
    expect((el('integracoes').campos || []).map(c => c.chave)).toEqual(['justificativaPendenciasPrestadores']);
    // A ação que conclui continua com o mesmo resultado (ciclos antigos).
    expect((el('integracoes').acoes || []).map(a => a.resultado)).toContain(RESULTADOS_PRESTADORES.integracoesConcluidas);
  });
});
