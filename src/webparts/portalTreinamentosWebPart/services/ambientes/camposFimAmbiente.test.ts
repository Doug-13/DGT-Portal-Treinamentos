import { IFluxoDefinicao } from '../../models/Fluxo';
import { camposDoFimPublicado } from './camposFimAmbiente';

// Registro encerrado: os metadados do Fim (só consulta) vêm da versão
// publicada, mesmo que o registro tenha começado numa versão anterior.

const def = (fins: Array<{ id: string; campos?: string[] }>, versao: number): IFluxoDefinicao => ({
  id: 'f', processoId: 'p', versao, nome: 'Auditoria', status: 'publicado', metadados: [], transicoes: [],
  elementos: [
    { id: 'inicio', tipo: 'inicio', nome: 'Início' },
    { id: 'tarefa', tipo: 'tarefaHumana', nome: 'Executar', campos: [{ chave: 'x', rotulo: 'X', tipo: 'texto' }] },
    ...fins.map(fim => ({ id: fim.id, tipo: 'fim', nome: 'Fim', campos: fim.campos ? fim.campos.map(chave => ({ chave, rotulo: chave, tipo: 'texto', somenteLeitura: true })) : undefined }))
  ]
} as unknown as IFluxoDefinicao);

const chavesDoFim = (d: IFluxoDefinicao, id: string): string[] =>
  ((d.elementos.find(el => el.id === id) || { campos: [] }).campos || []).map(campo => campo.chave);

describe('Campos do Fim em registro encerrado', () => {
  it('versão antiga sem campos no Fim recebe os do Fim publicado (mesmo id)', () => {
    const resultado = camposDoFimPublicado(def([{ id: 'fim' }], 3), def([{ id: 'fim', campos: ['auditor', 'conclusao'] }], 5));
    expect(chavesDoFim(resultado, 'fim')).toEqual(['auditor', 'conclusao']);
    expect(resultado.versao).toBe(3);
    expect(chavesDoFim(resultado, 'tarefa')).toEqual(['x']);
  });

  it('Fim com outro id: um Fim sem campos recebe os de todos os Fins publicados', () => {
    const resultado = camposDoFimPublicado(def([{ id: 'fimAntigo' }], 1), def([{ id: 'fimA', campos: ['a'] }, { id: 'fimB', campos: ['a', 'b'] }], 2));
    expect(chavesDoFim(resultado, 'fimAntigo')).toEqual(['a', 'b']);
  });

  it('sem versão publicada ou sem campos publicados: nada muda', () => {
    const antiga = def([{ id: 'fim', campos: ['manter'] }], 1);
    expect(camposDoFimPublicado(antiga, undefined)).toBe(antiga);
    expect(camposDoFimPublicado(antiga, def([{ id: 'fim' }], 2))).toBe(antiga);
  });
});
