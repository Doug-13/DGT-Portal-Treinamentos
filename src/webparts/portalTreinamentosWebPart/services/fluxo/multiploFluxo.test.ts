import { IColunaTabela, IFluxoDefinicao, IFluxoInstancia } from '../../models/Fluxo';
import { atorPodeAgirNaEtapa, executarAcao, iniciarInstancia, obterElementoAtual } from './FluxoEngine';
import {
  CHAVE_INSTANCIA_EXECUCAO,
  conferirConfigMultiplo,
  instanciasDaTabela,
  lerRespostasMultiplo,
  papeisDeInstanciaDoUsuario,
  tabelaDoResponsavel,
  tarefasMultiplasDaEtapa,
  tarefasMultiplasPendentes
} from './multiploFluxo';
import { validarDefinicao } from './FluxoValidacao';
import { definicaoParaBpmnXml } from './bpmn/bpmnConversao';

// ============================================================
// Atividade múltipla: uma instância por ação do plano 5W2H.
// ============================================================

const COLUNAS: IColunaTabela[] = [
  { chave: 'id', rotulo: 'Identificador', tipo: 'texto' },
  { chave: 'oque', rotulo: 'O quê', tipo: 'texto' },
  { chave: 'quem', rotulo: 'Quem', tipo: 'usuario' }
];

const usuario = (id: string, nome: string): string => JSON.stringify({ id, nome });

const pos = { x: 0, y: 0, largura: 10, altura: 10 };
const concluir = [{ chave: 'concluir', rotulo: 'Concluir', resultado: 'concluido', principal: true, exigeComentario: false }];
const autor = [{ tipo: 'autorRevisao' as const, descricao: 'Autor', papelTeste: 'autor' }];

const definicao: IFluxoDefinicao = {
  id: 'f', nome: 'NC', versao: 1, status: 'publicado', processoId: 'p', tiposDocumento: [], larguraDiagrama: 10, alturaDiagrama: 10,
  metadados: [
    { chave: 'plano', rotulo: 'Plano de ação 5W2H', tipo: 'tabela', colunas: COLUNAS },
    { chave: 'evidencia', rotulo: 'Evidência', tipo: 'textoLongo' }
  ],
  elementos: [
    { id: 'inicio', tipo: 'inicio', nome: 'Início', responsaveis: [], acoes: [], campos: [], posicao: pos },
    { id: 'planejar', tipo: 'tarefaHumana', nome: 'Planejar', responsaveis: autor, acoes: concluir, posicao: pos,
      campos: [{ chave: 'plano', rotulo: 'Plano de ação 5W2H', tipo: 'tabela', obrigatorio: true, colunas: COLUNAS }] },
    { id: 'executar', tipo: 'tarefaHumana', nome: 'Executar plano', responsaveis: autor, acoes: concluir, posicao: pos,
      multiplo: { tabela: 'plano', colunaResponsavel: 'quem', colunaIdentificador: 'id', colunaDescricao: 'oque', visao: 'todas' },
      campos: [
        { chave: 'plano', rotulo: 'Plano de ação 5W2H', tipo: 'tabela', obrigatorio: false, somenteLeitura: true, colunas: COLUNAS },
        { chave: 'evidencia', rotulo: 'Evidência', tipo: 'textoLongo', obrigatorio: true }
      ] },
    { id: 'fim', tipo: 'fim', nome: 'Fim', responsaveis: [], acoes: [], campos: [], posicao: pos }
  ],
  transicoes: [
    { id: 't1', origemId: 'inicio', destinoId: 'planejar', tipoCondicao: 'sempre', padrao: false, excecao: false, pontos: [] },
    { id: 't2', origemId: 'planejar', destinoId: 'executar', tipoCondicao: 'sempre', padrao: false, excecao: false, pontos: [] },
    { id: 't3', origemId: 'executar', destinoId: 'fim', tipoCondicao: 'sempre', padrao: false, excecao: false, pontos: [] }
  ]
};

const coordenador = { id: 'coord', nome: 'Coordenador', papeisTeste: ['autor'] };
const ana = { id: 'u-ana', nome: 'Ana', papeisTeste: [] };
const beto = { id: 'U-BETO', nome: 'Beto', papeisTeste: [] };

const plano = JSON.stringify([
  { id: 'A1', oque: 'Incluir no POP', quem: usuario('u-ana', 'Ana') },
  { id: 'A2', oque: 'Bloquear no CRM', quem: usuario('{u-beto}', 'Beto') },
  { id: 'A3', oque: 'Treinar equipe', quem: usuario('u-ana', 'Ana') },
  { id: '', oque: 'Sem responsável' }
]);

const ateExecutar = (tabela: string): IFluxoInstancia => {
  const inicio = iniciarInstancia(definicao, { revisaoId: 'r', documentoId: 'r', revisao: 'NC-1', ator: coordenador, simulado: true }).instancia as IFluxoInstancia;
  const r = executarAcao(definicao, inicio, { acaoChave: 'concluir', comentario: '', valores: { plano: tabela }, ator: coordenador });
  expect(r.erros).toEqual([]);
  return r.instancia as IFluxoInstancia;
};

describe('Atividade múltipla', () => {

  it('cria uma instância por linha com responsável, cada uma para o seu usuário', () => {
    const instancia = ateExecutar(plano);
    expect(instancia.elementoAtualId).toBe('executar');
    const pendentes = tarefasMultiplasPendentes(instancia);
    expect(pendentes.map(t => t.instancia && t.instancia.rotulo)).toEqual(['A1 · Incluir no POP', 'A2 · Bloquear no CRM', 'A3 · Treinar equipe']);
    expect(pendentes[1].responsaveis[0]).toMatchObject({ tipo: 'usuario', referenciaId: 'u-beto' });
    expect(papeisDeInstanciaDoUsuario(instancia, 'u-beto')).toHaveLength(1);
    const elemento = obterElementoAtual(definicao, instancia);
    expect(atorPodeAgirNaEtapa(elemento, instancia, beto)).toBe(true);
    expect(atorPodeAgirNaEtapa(elemento, instancia, coordenador)).toBe(false);
  });

  it('cada um conclui a sua; a etapa só segue quando todas forem concluídas', () => {
    let instancia = ateExecutar(plano);

    // Beto não responde a instância da Ana.
    let r = executarAcao(definicao, instancia, { acaoChave: 'concluir', comentario: '', valores: { evidencia: 'x', [CHAVE_INSTANCIA_EXECUCAO]: 'A1' }, ator: beto });
    expect(r.erros.join(' ')).toContain('não é responsável pela instância "A1');

    // Ana tem duas: precisa escolher.
    r = executarAcao(definicao, instancia, { acaoChave: 'concluir', comentario: '', valores: { evidencia: 'x' }, ator: ana });
    expect(r.erros.join(' ')).toContain('Escolha qual instância');

    // Campo obrigatório da instância.
    r = executarAcao(definicao, instancia, { acaoChave: 'concluir', comentario: '', valores: { [CHAVE_INSTANCIA_EXECUCAO]: 'A1' }, ator: ana });
    expect(r.ok).toBe(false);

    r = executarAcao(definicao, instancia, { acaoChave: 'concluir', comentario: '', valores: { evidencia: 'POP revisado', [CHAVE_INSTANCIA_EXECUCAO]: 'A1' }, ator: ana });
    expect(r.erros).toEqual([]);
    instancia = r.instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe('executar');
    expect(tarefasMultiplasPendentes(instancia)).toHaveLength(2);
    expect(instancia.historico[0].instanciaRotulo).toBe('A1 · Incluir no POP');
    expect(instancia.valores.evidencia).toBeUndefined();

    // Beto tem uma só: não precisa escolher.
    r = executarAcao(definicao, instancia, { acaoChave: 'concluir', comentario: '', valores: { evidencia: 'Regra no CRM' }, ator: beto });
    expect(r.erros).toEqual([]);
    instancia = r.instancia as IFluxoInstancia;
    expect(instancia.elementoAtualId).toBe('executar');

    r = executarAcao(definicao, instancia, { acaoChave: 'concluir', comentario: '', valores: { evidencia: 'Lista de presença', [CHAVE_INSTANCIA_EXECUCAO]: 'A3' }, ator: ana });
    expect(r.erros).toEqual([]);
    instancia = r.instancia as IFluxoInstancia;
    expect(instancia.status).toBe('concluido');
    expect(lerRespostasMultiplo(instancia.valores, 'executar')).toEqual({
      A1: { evidencia: 'POP revisado' }, A2: { evidencia: 'Regra no CRM' }, A3: { evidencia: 'Lista de presença' }
    });
    expect(tarefasMultiplasDaEtapa(instancia, 'executar').every(t => t.status === 'concluida')).toBe(true);
  });

  it('sem linhas com responsável vira tarefa comum', () => {
    const instancia = ateExecutar(JSON.stringify([{ id: 'A1', oque: 'Sem dono' }]));
    expect(tarefasMultiplasPendentes(instancia)).toHaveLength(0);
    const r = executarAcao(definicao, instancia, { acaoChave: 'concluir', comentario: '', valores: { evidencia: 'feito' }, ator: coordenador });
    expect(r.erros).toEqual([]);
    expect((r.instancia as IFluxoInstancia).status).toBe('concluido');
  });

  it('identificador repetido, visão própria, validação e marcador no desenho', () => {
    const repetido = JSON.stringify([{ id: 'A1', quem: usuario('a', 'A') }, { id: 'A1', quem: usuario('b', 'B') }]);
    expect(instanciasDaTabela({ tabela: 'plano', colunaResponsavel: 'quem', colunaIdentificador: 'id', visao: 'todas' }, { plano: repetido }).map(i => i.chave)).toEqual(['A1', 'A1-2']);
    expect(JSON.parse(tabelaDoResponsavel({ tabela: 'plano', colunaResponsavel: 'quem', visao: 'propria' }, plano, 'U-ANA'))).toHaveLength(2);

    expect(conferirConfigMultiplo('X', { tabela: 'plano', colunaResponsavel: 'oque', visao: 'todas' }, definicao.metadados || []).join(' ')).toContain('precisa ser do tipo Usuário');
    expect(conferirConfigMultiplo('X', { tabela: 'evidencia', colunaResponsavel: 'quem', visao: 'todas' }, definicao.metadados || []).join(' ')).toContain('não é uma tabela');
    expect(validarDefinicao(definicao).filter(erro => erro.indexOf('múltipla') >= 0)).toEqual([]);

    expect(definicaoParaBpmnXml(definicao)).toContain('<bpmn:multiInstanceLoopCharacteristics id="executar_multi" />');
  });
});
