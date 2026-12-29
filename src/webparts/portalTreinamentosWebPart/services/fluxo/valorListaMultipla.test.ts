import {
  IFluxoDefinicao,
  IFluxoInstancia
} from '../../models/Fluxo';

import {
  campoVisivel,
  executarAcao,
  formatarValorCampo,
  iniciarInstancia
} from './FluxoEngine';

import { filtrarSaidaScript } from './scriptFluxo';

import {
  alternarOpcao,
  lerOpcoesMarcadas,
  valorAtendeCondicao
} from './valorListaMultipla';

// Lista (várias opções): grava ["A","B"]; condições valem por "contém".

const OPCOES = ['Aquisição', 'Locação 12 meses', 'Locação 60 meses'];

const definicao = (): IFluxoDefinicao => ({
  id: 'f', processoId: 'p', versao: 1, nome: 'Teste', status: 'publicado',
  metadados: [{ chave: 'tipoProjeto', rotulo: 'Tipo de projeto', tipo: 'listaMultipla', opcoes: OPCOES }],
  elementos: [
    { id: 'inicio', tipo: 'inicio', nome: 'Início', campos: [], acoes: [], responsaveis: [] },
    {
      id: 'dados', tipo: 'tarefaHumana', nome: 'Dados', responsaveis: [{ tipo: 'autorRevisao', descricao: 'Autor', papelTeste: 'autor' }],
      acoes: [{ chave: 'concluir', rotulo: 'Concluir', resultado: 'concluido', principal: true, exigeComentario: false }],
      campos: [{ chave: 'tipoProjeto', rotulo: 'Tipo de projeto', tipo: 'listaMultipla', opcoes: OPCOES, obrigatorio: true }]
    },
    { id: 'gw', tipo: 'gateway', nome: 'Tem locação de 60?', campos: [], acoes: [], responsaveis: [] },
    { id: 'locacao', tipo: 'tarefaHumana', nome: 'Locação', responsaveis: [{ tipo: 'autorRevisao', descricao: 'Autor', papelTeste: 'autor' }], acoes: [], campos: [] },
    { id: 'fim', tipo: 'fim', nome: 'Fim', campos: [], acoes: [], responsaveis: [] }
  ],
  transicoes: [
    { id: 't1', origemId: 'inicio', destinoId: 'dados', tipoCondicao: 'sempre', padrao: true },
    { id: 't2', origemId: 'dados', destinoId: 'gw', tipoCondicao: 'sempre', padrao: true },
    { id: 't3', origemId: 'gw', destinoId: 'locacao', tipoCondicao: 'campo', campo: 'tipoProjeto', valorEsperado: 'Locação 60 meses' },
    { id: 't4', origemId: 'gw', destinoId: 'fim', tipoCondicao: 'sempre', padrao: true }
  ]
} as unknown as IFluxoDefinicao);

const ator = { id: 'a', nome: 'A', papeisTeste: ['autor'] };
const concluir = (valores: Record<string, string>): ReturnType<typeof executarAcao> => {
  const d = definicao();
  const instancia = iniciarInstancia(d, { revisaoId: 'r', documentoId: 'd', revisao: '', ator, simulado: true }).instancia as IFluxoInstancia;
  return executarAcao(d, instancia, { acaoChave: 'concluir', comentario: '', valores, ator });
};

describe('Lista (várias opções)', () => {
  it('lê, grava em ordem e alterna opções', () => {
    expect(lerOpcoesMarcadas('["Locação 60 meses","Aquisição"]')).toEqual(['Locação 60 meses', 'Aquisição']);
    expect(lerOpcoesMarcadas('A; B')).toEqual(['A', 'B']);
    const um = alternarOpcao('', 'Locação 60 meses', true, OPCOES);
    const dois = alternarOpcao(um, 'Aquisição', true, OPCOES);
    expect(dois).toBe('["Aquisição","Locação 60 meses"]');
    expect(alternarOpcao(dois, 'Aquisição', false, OPCOES)).toBe('["Locação 60 meses"]');
    expect(alternarOpcao('["Aquisição"]', 'Aquisição', false, OPCOES)).toBe('');
    expect(formatarValorCampo('listaMultipla', dois)).toBe('Aquisição; Locação 60 meses');
  });

  it('condição e regra de exibição valem por "contém"; texto comum continua igual', () => {
    expect(valorAtendeCondicao('["Aquisição","Locação 60 meses"]', 'Locação 60 meses')).toBe(true);
    expect(valorAtendeCondicao('["Aquisição"]', 'Locação 60 meses')).toBe(false);
    expect(valorAtendeCondicao('Aquisição', 'Aquisição')).toBe(true);
    expect(campoVisivel({ mostrarQuando: { campo: 'tipoProjeto', valor: 'Aquisição' } }, { tipoProjeto: '["Aquisição","Locação 12 meses"]' })).toBe(true);
  });

  it('obrigatória exige ao menos uma; opção inexistente é recusada; decisão segue por "contém"', () => {
    expect(concluir({}).erros).toEqual(['Preencha: Tipo de projeto']);
    expect(concluir({ tipoProjeto: '["Outra"]' }).erros.join(' ')).toMatch(/Outra não é opção/);
    const comLocacao = concluir({ tipoProjeto: '["Aquisição","Locação 60 meses"]' });
    expect(comLocacao.erros).toEqual([]);
    expect((comLocacao.instancia as IFluxoInstancia).elementoAtualId).toBe('locacao');
    const semLocacao = concluir({ tipoProjeto: '["Aquisição"]' });
    expect((semLocacao.instancia as IFluxoInstancia).elementoAtualId).toBe('fim');
  });

  it('script devolve lista de textos → grava a lista JSON', () => {
    const config = { codigo: '', camposSaida: ['tipoProjeto', 'itens'] } as unknown as Parameters<typeof filtrarSaidaScript>[0];
    const saida = filtrarSaidaScript(config, { tipoProjeto: ['Aquisição'], itens: [{ a: 1 }] });
    expect(saida.tipoProjeto).toBe('["Aquisição"]');
    expect(saida.itens).toBe('[{"a":"1"}]');
  });
});
