import {
  IFluxoDefinicao,
  IFluxoInstancia
} from '../../models/Fluxo';

import {
  executarAcao,
  formatarValorCampo,
  iniciarInstancia
} from './FluxoEngine';

import { ehSimNao, valorFlag } from './tipoFlag';
import { validarTabela } from './valoresTabela';

// Flag (caixa de marcação): grava "sim"/"nao" como o Sim/Não;
// desmarcada = "nao"; obrigatória = precisa estar marcada.

const definicao = (obrigatoria: boolean): IFluxoDefinicao => ({
  id: 'f', processoId: 'p', versao: 1, nome: 'Teste', status: 'publicado',
  metadados: [
    { chave: 'locacao', rotulo: 'Locação', tipo: 'flag' },
    { chave: 'aceite', rotulo: 'Li e concordo', tipo: 'flag' }
  ],
  elementos: [
    { id: 'inicio', tipo: 'inicio', nome: 'Início', campos: [], acoes: [], responsaveis: [] },
    {
      id: 'dados', tipo: 'tarefaHumana', nome: 'Dados', responsaveis: [{ tipo: 'autorRevisao', descricao: 'Autor', papelTeste: 'autor' }],
      acoes: [{ chave: 'concluir', rotulo: 'Concluir', resultado: 'concluido', principal: true, exigeComentario: false }],
      campos: [
        { chave: 'locacao', rotulo: 'Locação', tipo: 'flag', obrigatorio: false },
        { chave: 'aceite', rotulo: 'Li e concordo', tipo: 'flag', obrigatorio: obrigatoria }
      ]
    },
    { id: 'fim', tipo: 'fim', nome: 'Fim', campos: [], acoes: [], responsaveis: [] }
  ],
  transicoes: [
    { id: 't1', origemId: 'inicio', destinoId: 'dados', tipoCondicao: 'sempre', padrao: true },
    { id: 't2', origemId: 'dados', destinoId: 'fim', tipoCondicao: 'sempre', padrao: true }
  ]
} as unknown as IFluxoDefinicao);

const iniciar = (d: IFluxoDefinicao): IFluxoInstancia =>
  iniciarInstancia(d, { revisaoId: 'r', documentoId: 'd', revisao: '', ator: { id: 'a', nome: 'A', papeisTeste: ['autor'] }, simulado: true }).instancia as IFluxoInstancia;

const concluir = (d: IFluxoDefinicao, valores: Record<string, string>): ReturnType<typeof executarAcao> =>
  executarAcao(d, iniciar(d), { acaoChave: 'concluir', comentario: '', valores, ator: { id: 'a', nome: 'A', papeisTeste: ['autor'] } });

describe('Tipo flag (caixa de marcação)', () => {
  it('vale como Sim/Não; vazio conta como desmarcada', () => {
    expect(ehSimNao('flag')).toBe(true);
    expect(valorFlag('')).toBe('nao');
    expect(valorFlag('sim')).toBe('sim');
    expect(formatarValorCampo('flag', 'sim')).toBe('Sim');
  });

  it('desmarcada (nunca tocada) é gravada como "nao"', () => {
    const r = concluir(definicao(false), { locacao: 'sim' });
    expect(r.erros).toEqual([]);
    const valores = (r.instancia as IFluxoInstancia).valores;
    expect(valores.locacao).toBe('sim');
    expect(valores.aceite).toBe('nao');
  });

  it('obrigatória precisa estar marcada', () => {
    expect(concluir(definicao(true), {}).erros).toEqual(['Marque: Li e concordo']);
    expect(concluir(definicao(true), { aceite: 'nao' }).erros).toEqual(['Marque: Li e concordo']);
    expect(concluir(definicao(true), { aceite: 'sim' }).erros).toEqual([]);
  });

  it('coluna flag na tabela: vazio é válido; obrigatória exige marcada', () => {
    const colunas = [{ chave: 'item', rotulo: 'Item', tipo: 'texto' as const }, { chave: 'ok', rotulo: 'Conferido', tipo: 'flag' as const, obrigatoria: true }];
    expect(validarTabela('Itens', colunas, JSON.stringify([{ item: 'A', ok: '' }]), false).join(' ')).toMatch(/marque "Conferido"/);
    expect(validarTabela('Itens', colunas, JSON.stringify([{ item: 'A', ok: 'sim' }]), false)).toEqual([]);
  });
});
