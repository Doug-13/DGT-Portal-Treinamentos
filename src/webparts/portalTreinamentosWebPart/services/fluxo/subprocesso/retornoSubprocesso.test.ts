import { IConfigSubprocesso, ISubprocessoFilho } from '../../../models/Fluxo';
import { aplicarRetornosSubprocesso, assinaturaDaLinhaSubprocesso, linhasDoSubprocesso } from './regrasSubprocesso';

// Retorno para o pai: respostas dos registros filhos voltam para a linha
// de origem do 5W2H.

const config: IConfigSubprocesso = {
  fluxoId: 'f', origem: 'tabela', campoTabela: 'plano', campoReferencias: 'acoes', tipoDocumento: 'PA',
  titulo: '{pai.codigo} — {coluna:id}', autor: 'coluna:quem', mapeamentos: [], aguardar: 'todos',
  retornos: [
    { origem: 'situacao', destino: 'status' },
    { origem: 'concluidoEm', destino: 'dataImplementacao' },
    { origem: 'campo:evidencia', destino: 'evidencia' },
    { origem: 'codigo', destino: 'registro' }
  ]
};

const plano = JSON.stringify([
  { id: 'A1', oque: 'Migrar prazos', quem: '{"id":"u1","nome":"Ana"}' },
  {},
  { id: 'A2', oque: 'Atualizar POP', quem: '{"id":"u2","nome":"Jéssica"}' }
]);

const filho = (linha: number): ISubprocessoFilho => {
  const item = linhasDoSubprocesso(config, { plano })[linha - 1];
  return { documentoId: `d${linha}`, codigo: `PA-${linha}`, titulo: '', assinatura: item.assinatura, linha, criadoEm: '2026-12-23', concluido: true, concluidoEm: '2026-12-30T12:00:00Z' };
};

describe('Retorno do subprocesso para o pai', () => {
  it('grava situação, data, campo e código na linha de origem de cada filho', () => {
    const mudancas = aplicarRetornosSubprocesso(config, { plano }, [
      { filho: filho(2), codigo: 'PA-2026-0002', situacao: 'concluido', valores: { evidencia: 'POP rev.04 publicado' } },
      { filho: filho(1), codigo: 'PA-2026-0001', situacao: 'cancelado', valores: {} }
    ]);
    const linhas = JSON.parse(mudancas.plano);
    expect(linhas[0]).toMatchObject({ id: 'A1', status: 'Cancelado', dataImplementacao: '2026-12-30', registro: 'PA-2026-0001' });
    expect(linhas[2]).toMatchObject({ id: 'A2', status: 'Concluído', evidencia: 'POP rev.04 publicado', registro: 'PA-2026-0002' });
    // Sem mudança: nada a gravar.
    expect(aplicarRetornosSubprocesso(config, { plano: mudancas.plano }, [
      { filho: filho(2), codigo: 'PA-2026-0002', situacao: 'concluido', valores: { evidencia: 'POP rev.04 publicado' } }
    ])).toEqual({});
  });

  it('as colunas do retorno não mudam a assinatura (a linha não vira registro novo)', () => {
    const linha = { id: 'A1', oque: 'Migrar prazos' };
    expect(assinaturaDaLinhaSubprocesso(config, { ...linha, status: 'Concluído', evidencia: 'x' })).toBe(assinaturaDaLinhaSubprocesso(config, linha));
    expect(assinaturaDaLinhaSubprocesso(config, { ...linha, oque: 'Outra' })).not.toBe(assinaturaDaLinhaSubprocesso(config, linha));
  });

  it('origem única grava no campo do pai; sem retornos nada muda', () => {
    const unico: IConfigSubprocesso = { ...config, origem: 'unico', retornos: [{ origem: 'campo:parecer', destino: 'parecerFinal' }] };
    expect(aplicarRetornosSubprocesso(unico, {}, [{ filho: filho(1), codigo: 'X', situacao: 'concluido', valores: { parecer: 'ok' } }])).toEqual({ parecerFinal: 'ok' });
    expect(aplicarRetornosSubprocesso({ ...config, retornos: [] }, { plano }, [{ filho: filho(1), codigo: 'X', situacao: 'concluido', valores: {} }])).toEqual({});
  });
});
