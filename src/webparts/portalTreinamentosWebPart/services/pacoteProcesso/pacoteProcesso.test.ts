// Testes rodam no Node (Jest); o projeto não inclui @types/node.
declare const require: (modulo: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readFileSync: (caminho: string, codificacao: string) => string };
const path = require('path') as { join: (...partes: string[]) => string };

import {
  FORMATO_PACOTE,
  IReferenciasPacote,
  aplicarNoProcesso,
  exportarPacote,
  interpretarPacote
} from './pacoteProcesso';

import {
  definicaoParaBpmnXml
} from '../fluxo/bpmn/bpmnConversao';

import {
  executarAcao,
  iniciarInstancia
} from '../fluxo/FluxoEngine';

import {
  IFluxoDefinicao,
  IFluxoInstancia
} from '../../models/Fluxo';

import {
  calcularSaldo,
  conferirSaldoAoConcluir
} from '../ambientes/catalogo';

// ============================================================
// TESTES — pacote de processo (JSON gerado por IA)
// Usa os MESMOS exemplos da documentação (docs/exemplos): se o
// formato mudar e a documentação ficar errada, o build acusa.
// ============================================================

// lib-commonjs/webparts/portalTreinamentosWebPart/services/pacoteProcesso → raiz
const exemplo = (nome: string): string =>
  fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', '..', 'docs', 'exemplos', nome), 'utf8');

const referencias: IReferenciasPacote = {
  areas: [
    { id: 'a-qua', sigla: 'QUA', nome: 'Qualidade' },
    { id: 'a-com', sigla: 'COM', nome: 'Compras' }
  ],
  usuarios: [{ id: 'u-ana', email: 'ana@dgt.com.br', nome: 'Ana' }],
  processos: [{ id: 'p-pda', codigo: 'QUA-PDA', nome: 'Plano de ação' }]
};

describe('Pacote de processo (JSON)', () => {

  it('aceita campo "titulo" (seção) e tarefa Script que preenche a tabela do checklist', () => {
    const resultado = interpretarPacote(exemplo('pacote-auditoria-checklist.json'), { ...referencias, areas: referencias.areas.concat({ id: 'a-pro', sigla: 'PRO', nome: 'Processos' }) });
    expect(resultado.erros).toEqual([]);
    expect(resultado.errosPublicacao).toEqual([]);
  });

  it('Plano de ação: importa sem erros e pronto para publicar', () => {
    const resultado = interpretarPacote(exemplo('pacote-plano-de-acao.json'), referencias);
    expect(resultado.erros).toEqual([]);
    expect(resultado.errosPublicacao).toEqual([]);
    const definicao = resultado.pacote ? resultado.pacote.definicao : undefined;
    expect(definicao && definicao.elementos.length).toBe(4);
    // Layout automático: todos com posição e tamanho.
    expect(definicao && definicao.elementos.every(el => el.posicao.largura > 0 && el.posicao.x > 0)).toBe(true);
    // Gera BPMN para o editor visual.
    expect(definicao ? definicaoParaBpmnXml(definicao) : '').toContain('bpmn:userTask id="executar"');
  });

  it('Auditoria: resolve subprocesso (pelo código), responsável por campo e filtro de linhas', () => {
    const resultado = interpretarPacote(exemplo('pacote-auditoria.json'), referencias);
    expect(resultado.erros).toEqual([]);
    expect(resultado.errosPublicacao).toEqual([]);
    const definicao = resultado.pacote ? resultado.pacote.definicao : undefined;
    const sub = definicao ? definicao.elementos.find(el => el.id === 'abrirAcoes') : undefined;
    expect(sub && sub.subprocesso && sub.subprocesso.fluxoId).toBe('p-pda');
    expect(sub && sub.subprocesso && sub.subprocesso.aguardar).toBe('todos');
    expect(sub && sub.subprocesso && sub.subprocesso.filtroLinhas).toEqual({ coluna: 'conforme', valores: ['nao'] });
    const executar = definicao ? definicao.elementos.find(el => el.id === 'executar') : undefined;
    expect(executar && executar.responsaveis[0].referenciaId).toBe('auditorLider');
    // Campo herda rótulo e tipo do metadado.
    expect(executar && executar.campos[0].tipo).toBe('tabela');
    expect(resultado.pacote && resultado.pacote.processo && resultado.pacote.processo.areaId).toBe('a-qua');
  });

  it('Auditoria sem o Plano de ação no portal: avisa para importar antes', () => {
    const resultado = interpretarPacote(exemplo('pacote-auditoria.json'), { ...referencias, processos: [] });
    expect(resultado.erros.join(' ')).toMatch(/QUA-PDA/);
  });

  it('Compras: ambiente com telas ligadas às etapas do fluxo', () => {
    const resultado = interpretarPacote(exemplo('pacote-solicitacao-compra.json'), referencias);
    expect(resultado.erros).toEqual([]);
    expect(resultado.errosPublicacao).toEqual([]);
    const ambiente = resultado.pacote ? resultado.pacote.ambiente : undefined;
    expect(ambiente && ambiente.prefixoCodigo).toBe('COM');
    expect(ambiente && ambiente.layout && ambiente.layout.etapas.filter(e => e.visivel).map(e => e.rotulo))
      .toEqual(['Solicitação', 'Gestor', 'Diretoria', 'Pedido']);
    const comprar = resultado.pacote && resultado.pacote.definicao ? resultado.pacote.definicao.elementos.find(el => el.id === 'comprar') : undefined;
    expect(comprar && comprar.responsaveis[0].referenciaId).toBe('a-com');
  });

  it('erros claros para o que a IA costuma errar', () => {
    expect(interpretarPacote('{ nao é json', referencias).erros[0]).toMatch(/JSON válido/);
    expect(interpretarPacote({ processo: {} }, referencias).erros[0]).toMatch(/formato/);

    const base = JSON.parse(exemplo('pacote-plano-de-acao.json'));
    base.fluxo.elementos[1].campos.push({ chave: 'naoDeclarado' });
    base.fluxo.elementos[1].responsaveis.push({ tipo: 'area', area: 'XYZ' }, { tipo: 'usuario', email: 'ninguem@dgt.com.br' });
    base.fluxo.transicoes.push({ de: 'executar', para: 'sumiu' });
    const erros = interpretarPacote(base, referencias).erros.join('\n');
    expect(erros).toMatch(/naoDeclarado/);
    expect(erros).toMatch(/XYZ/);
    expect(erros).toMatch(/ninguem@dgt.com.br/);
    expect(erros).toMatch(/sumiu/);
  });

  it('exporta e reimporta (ida e volta) mantendo o desenho', () => {
    const primeiro = interpretarPacote(exemplo('pacote-solicitacao-compra.json'), referencias);
    const pacote = primeiro.pacote;
    expect(pacote).toBeDefined();
    if (!pacote || !pacote.processo || !pacote.definicao) { return; }
    const definicaoOriginal = pacote.definicao;
    const exportado = exportarPacote({
      processo: { ...pacote.processo },
      metadados: pacote.metadados,
      definicao: pacote.definicao,
      ambiente: { nome: 'Compras', prefixoCodigo: 'COM', rotuloRegistro: 'Solicitação' },
      layout: pacote.ambiente ? pacote.ambiente.layout : undefined
    }, referencias);
    expect(exportado.formato).toBe(FORMATO_PACOTE);
    expect(exportado.processo && exportado.processo.area).toBe('COM');
    const segundo = interpretarPacote(JSON.stringify(exportado), referencias);
    expect(segundo.erros).toEqual([]);
    const a = definicaoOriginal.elementos.map(el => `${el.id}@${el.posicao.x},${el.posicao.y}`);
    const definicaoReimportada = segundo.pacote ? segundo.pacote.definicao : undefined;
    const b = definicaoReimportada ? definicaoReimportada.elementos.map(el => `${el.id}@${el.posicao.x},${el.posicao.y}`) : [];
    expect(b).toEqual(a);
    expect(definicaoReimportada && definicaoReimportada.transicoes.length).toBe(definicaoOriginal.transicoes.length);
  });

  it('sem fluxo: ambiente usa um fluxo existente (ambiente.fluxo) ou escolhido na tela', () => {
    const soAmbiente = {
      formato: FORMATO_PACOTE,
      ambiente: {
        nome: 'Planos de ação', prefixoCodigo: 'PDA', rotuloRegistro: 'Plano', fluxo: 'QUA-PDA',
        telas: { etapas: [{ id: 'executar', rotulo: 'Execução' }] }
      }
    };
    const resultado = interpretarPacote(soAmbiente, referencias);
    expect(resultado.erros).toEqual([]);
    const pacote = resultado.pacote;
    expect(pacote && pacote.processo).toBeUndefined();
    expect(pacote && pacote.definicao).toBeUndefined();
    expect(pacote && pacote.ambiente && pacote.ambiente.processoExistenteId).toBe('p-pda');
    // Etapas das telas ficam pelos ids informados (validadas no fluxo real).
    expect(pacote && pacote.ambiente && pacote.ambiente.layout && pacote.ambiente.layout.etapas[0].elementoId).toBe('executar');

    // Sem "ambiente.fluxo": válido — o fluxo é escolhido na importação.
    expect(interpretarPacote({ ...soAmbiente, ambiente: { ...soAmbiente.ambiente, fluxo: undefined } }, referencias).erros).toEqual([]);
    // Código inexistente: erro com a lista de códigos.
    expect(interpretarPacote({ ...soAmbiente, ambiente: { ...soAmbiente.ambiente, fluxo: 'NAO-EXISTE' } }, referencias).erros.join(' ')).toMatch(/QUA-PDA/);
  });

  it('processo sem fluxo: cria só processo e campos; fluxo sem processo é erro', () => {
    const soProcesso = { formato: FORMATO_PACOTE, processo: { codigo: 'ADM-X', nome: 'Processo X' }, metadados: [{ chave: 'campoA', rotulo: 'A', tipo: 'texto' }] };
    const resultado = interpretarPacote(soProcesso, referencias);
    expect(resultado.erros).toEqual([]);
    expect(resultado.pacote && resultado.pacote.definicao).toBeUndefined();
    expect(resultado.pacote && resultado.pacote.metadados.length).toBe(1);

    const semProcesso = JSON.parse(exemplo('pacote-plano-de-acao.json'));
    delete semProcesso.processo;
    delete semProcesso.metadados;
    expect(interpretarPacote(semProcesso, referencias).erros.join(' ')).toMatch(/precisa de "processo"/);
  });

  it('todos os exemplos da documentação são válidos', () => {
    ['pacote-plano-de-acao.json', 'pacote-auditoria.json', 'pacote-solicitacao-compra.json', 'pacote-ambiente-fluxo-existente.json', 'pacote-arquitetura-bom.json', 'pacote-arquitetura-solucoes-fluxo.json', 'pacote-nao-conformidades.json']
      .forEach(nome => {
        const resultado = interpretarPacote(exemplo(nome), referencias);
        expect({ nome, erros: resultado.erros, publicacao: resultado.errosPublicacao }).toEqual({ nome, erros: [], publicacao: [] });
      });
  });

  it('plano de ação por subprocesso: filho e pai (com retornos) são válidos', () => {
    const refs = {
      ...referencias,
      areas: referencias.areas.concat({ id: 'a-pro', sigla: 'PRO', nome: 'Processos' }),
      processos: referencias.processos.concat({ id: 'p-pa', codigo: 'PRO-PA', nome: 'Plano de ação' })
    };
    ['pacote-plano-de-acao-nc.json', 'pacote-nc-com-plano-de-acao.json'].forEach(nome => {
      const resultado = interpretarPacote(exemplo(nome), refs);
      expect({ nome, erros: resultado.erros, avisos: resultado.avisos, publicacao: resultado.errosPublicacao }).toEqual({ nome, erros: [], avisos: [], publicacao: [] });
    });
    const pai = interpretarPacote(exemplo('pacote-nc-com-plano-de-acao.json'), refs);
    expect(JSON.stringify(pai.pacote)).toContain('"retornos"');
    const ruim = JSON.parse(exemplo('pacote-nc-com-plano-de-acao.json'));
    ruim.fluxo.elementos[3].subprocesso.retornos.push({ origem: 'xx', destino: 'naoExiste' });
    const erros = interpretarPacote(ruim, refs).erros.join(' ');
    expect(erros).toContain('retornos[5].origem');
    expect(erros).toContain('não é coluna da tabela de origem');
  });

  it('área não encontrada lista as siglas cadastradas', () => {
    const base = JSON.parse(exemplo('pacote-solicitacao-compra.json'));
    base.fluxo.elementos[5].responsaveis = [{ tipo: 'area', area: 'XPTO' }];
    expect(interpretarPacote(base, referencias).erros.join(' ')).toMatch(/Siglas cadastradas: QUA, COM/);
  });

  it('editor: o JSON é aplicado no processo aberto (mesmo de outro código ou sem processo)', () => {
    const deOutro = aplicarNoProcesso(exemplo('pacote-plano-de-acao.json'), { codigo: 'QUA-PDA2', nome: 'Plano de ação v2' });
    expect(deOutro.aviso).toMatch(/QUA-PDA; ele será aplicado em QUA-PDA2/);
    const resultado = interpretarPacote(deOutro.entrada, referencias);
    expect(resultado.erros).toEqual([]);
    expect(resultado.pacote && resultado.pacote.processo && resultado.pacote.processo.codigo).toBe('QUA-PDA2');

    const semProcesso = JSON.parse(exemplo('pacote-plano-de-acao.json'));
    delete semProcesso.processo;
    const aplicado = aplicarNoProcesso(JSON.stringify(semProcesso), { codigo: 'QUA-PDA', nome: 'Plano de ação' });
    expect(aplicado.aviso).toBe('');
    expect(interpretarPacote(aplicado.entrada, referencias).erros).toEqual([]);

    expect(aplicarNoProcesso('{ quebrado', { codigo: 'X', nome: 'X' }).entrada).toBe('{ quebrado');
  });

  it('Atas de registro de preço: ambiente com fluxo na apresentação catálogo (cadastrar → vigente ⇄ adesão/revisão → encerrar)', () => {
    const resultado = interpretarPacote(exemplo('catalogo-atas.pacote.json'), referencias);
    expect(resultado.erros).toEqual([]);
    expect(resultado.avisos).toEqual([]);
    expect(resultado.errosPublicacao).toEqual([]);
    const pacote = resultado.pacote as NonNullable<typeof resultado.pacote>;
    const layout = (pacote.ambiente as NonNullable<typeof pacote.ambiente>).layout as NonNullable<NonNullable<typeof pacote.ambiente>['layout']>;
    expect(layout.apresentacao).toBe('catalogo');
    const config = layout.catalogo as NonNullable<typeof layout.catalogo>;
    expect(config.consumo.campo).toBe('adesoes');
    expect(layout.revisao).toEqual({ ativa: true });

    // O fluxo roda como em qualquer ambiente, com o laço da adesão.
    const definicao = { ...(pacote.definicao as IFluxoDefinicao), id: 'f', processoId: 'p', versao: 1, status: 'publicado', metadados: pacote.metadados } as IFluxoDefinicao;
    const ator = { id: 'u1', nome: 'Ana', papeisTeste: ['autorRevisao'] };
    const elementoPorNome = (nome: string): string => (definicao.elementos.find(item => item.nome === nome) as { id: string }).id;
    let instancia = iniciarInstancia(definicao, { revisaoId: 'r', documentoId: 'r', revisao: 'Rev.00A', ator, simulado: false }).instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe(elementoPorNome('Cadastrar ata'));
    const itens = JSON.stringify([{ item: 'Firewall', quantidade: '1', valorUnitario: '1500' }]);
    const passo1 = executarAcao(definicao, instancia, { acaoChave: 'cadastrada', comentario: '', valores: { municipio: 'Novo Hamburgo', vigenciaFim: '2027-03-31', itens }, ator });
    expect((passo1 as unknown as { erros?: string[] }).erros || []).toEqual([]);
    instancia = passo1.instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe(elementoPorNome('Ata vigente'));
    expect(instancia.revisao).toBe('Rev.00');
    instancia = executarAcao(definicao, instancia, { acaoChave: 'registrarAdesao', comentario: '', valores: {}, ator }).instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe(elementoPorNome('Registrar adesão'));
    const adesoes = JSON.stringify([{ data: '2026-12-17', orgao: 'Canoas', item: 'Firewall', quantidade: '1' }]);
    expect(conferirSaldoAoConcluir(config, { itens, adesoes })).toEqual([]);
    instancia = executarAcao(definicao, instancia, { acaoChave: 'adesaoRegistrada', comentario: '', valores: { adesoes }, ator }).instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe(elementoPorNome('Ata vigente'));
    expect(calcularSaldo(config, { itens, adesoes }).itens[0].situacao).toBe('esgotado');
    expect(instancia.revisao).toBe('Rev.00');

    // Revisão: abre Rev.01A ao entrar, fecha Rev.01 ao concluir.
    instancia = executarAcao(definicao, instancia, { acaoChave: 'revisar', comentario: '', valores: {}, ator }).instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe(elementoPorNome('Revisar ata'));
    expect(instancia.revisao).toBe('Rev.01A');
    instancia = executarAcao(definicao, instancia, { acaoChave: 'revisada', comentario: 'Reajuste', valores: { municipio: 'Novo Hamburgo', vigenciaFim: '2027-06-30', itens }, ator }).instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe(elementoPorNome('Ata vigente'));
    expect(instancia.revisao).toBe('Rev.01');
    instancia = executarAcao(definicao, instancia, { acaoChave: 'encerrar', comentario: 'Vigência encerrada', valores: {}, ator }).instancia as IFluxoInstancia;
    expect(instancia.status).toBe('concluido');
  });
});
