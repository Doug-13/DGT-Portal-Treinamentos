import {
  API_CHAMAR_INTEGRACAO,
  chamarIntegracaoDoScript
} from './chamarIntegracao';

import {
  IConfigScript,
  MODELO_SCRIPT_INTEGRACAO,
  integracaoLiberada,
  montarDocumentoScript,
  validarConfigScript
} from '../fluxo/scriptFluxo';

import {
  simularIntegracao
} from '../../components/fluxo/executarScriptIsolado';

import {
  interpretarPacote
} from '../pacoteProcesso/pacoteProcesso';

const configScript = (parcial: Partial<IConfigScript> = {}): IConfigScript => ({
  codigo: "return {};",
  camposSaida: [],
  integracoes: ['CIGAM--OPORTUNIDADE-NEW'],
  ...parcial
});

describe('DGT.integracao: regras do script', () => {

  it('só as integrações liberadas na tarefa (sem diferenciar maiúsculas)', () => {
    const config = configScript();
    expect(integracaoLiberada(config, 'cigam--oportunidade-new')).toBe(true);
    expect(integracaoLiberada(config, 'CIGAM-BOM')).toBe(false);
    expect(integracaoLiberada(configScript({ integracoes: undefined }), 'CIGAM--OPORTUNIDADE-NEW')).toBe(false);
  });

  it('validação: nome de integração no formato do cadastro', () => {
    expect(validarConfigScript('Criar oportunidade', configScript(), [])).toEqual([]);
    expect(validarConfigScript('Criar oportunidade', configScript({ integracoes: ['nome com espaço'] }), []))
      .toEqual([expect.stringContaining('Integração liberada inválida')]);
  });

  it('o documento isolado oferece DGT.integracao (pede ao portal, não chama nada sozinho)', () => {
    const documento = montarDocumentoScript('return {};');
    expect(documento).toContain("integracao: function (nome, corpo, opcoes) { return pedir('integracao'");
    expect(documento).not.toContain('x-webhook-token');
  });

  it('o exemplo usa a integração escolhida e bloqueia quando ela recusa', () => {
    const exemplo = MODELO_SCRIPT_INTEGRACAO('CIGAM--OPORTUNIDADE-NEW');
    expect(exemplo).toContain("DGT.integracao('CIGAM--OPORTUNIDADE-NEW'");
    expect(exemplo).toContain('return { erro:');
  });

  it('no teste do editor nada é enviado: devolve resposta simulada e mostra os dados no log', async () => {
    const log: string[] = [];
    const resposta = await simularIntegracao(texto => log.push(texto))({ nome: 'CIGAM--OPORTUNIDADE-NEW', corpo: { cliente: 'ACME' } });
    expect(resposta).toMatchObject({ ok: true, simulado: true, status: 0 });
    expect(log[0]).toContain('nada foi enviado');
    expect(log[0]).toContain('"cliente":"ACME"');
  });

  it('o pacote JSON mantém as integrações liberadas e a ação nativa da oportunidade', () => {
    const pacote = {
      formato: 'dgt-portal/pacote-processo@1',
      processo: { codigo: 'TST-INT', nome: 'Teste integração' },
      metadados: [{ chave: 'cigamOportunidade', rotulo: 'Oportunidade CIGAM', tipo: 'texto' }],
      fluxo: {
        elementos: [
          { id: 'inicio', tipo: 'inicio', nome: 'Início' },
          { id: 'enviar', tipo: 'tarefaSistema', nome: 'Enviar', acaoSistema: 'executarScript', script: { codigo: 'return {};', camposSaida: ['cigamOportunidade'], integracoes: ['cigam--oportunidade-new'] } },
          { id: 'nativa', tipo: 'tarefaSistema', nome: 'Nativa', acaoSistema: 'executarScript', script: { acaoNativa: 'criarOportunidadeCigam', codigo: '', camposSaida: ['cigamOportunidade'], parametros: { usuario: 'integracao', situacao: 'EA', unidadeNegocio: '001' } } },
          { id: 'fim', tipo: 'fim', nome: 'Fim' }
        ],
        transicoes: [
          { de: 'inicio', para: 'enviar' },
          { de: 'enviar', para: 'nativa' },
          { de: 'nativa', para: 'fim' }
        ]
      }
    };
    const resultado = interpretarPacote(JSON.stringify(pacote), { areas: [], usuarios: [], processos: [] });
    const elementos = resultado.pacote && resultado.pacote.definicao ? resultado.pacote.definicao.elementos : [];
    const enviar = elementos.filter(item => item.id === 'enviar')[0];
    const nativa = elementos.filter(item => item.id === 'nativa')[0];
    expect(enviar && enviar.script && enviar.script.integracoes).toEqual(['CIGAM--OPORTUNIDADE-NEW']);
    expect(nativa && nativa.script && nativa.script.acaoNativa).toBe('criarOportunidadeCigam');
  });
});

describe('DGT.integracao: chamada pela Custom API', () => {

  const pedido = { nome: 'CIGAM--OPORTUNIDADE-NEW', corpo: { cliente: 'ACME' } };
  const alvo = { registroId: '{ABC-123}', elementoId: 'criarOportunidade' };

  it('envia registro e tarefa da TELA, com os dados do script, e devolve a resposta', async () => {
    const chamadas: Array<{ nome: string; payload: Record<string, unknown> }> = [];
    const dataverse = {
      chamarCustomApiJson: async (nome: string, payload: Record<string, unknown>) => {
        chamadas.push({ nome, payload });
        return { ok: true, status: 200, dados: { oportunidade: '12345' }, texto: '{"oportunidade":"12345"}', mensagem: 'ok' };
      }
    };
    const resposta = await chamarIntegracaoDoScript(dataverse, alvo, pedido);
    expect(chamadas).toEqual([{
      nome: API_CHAMAR_INTEGRACAO,
      payload: { integracao: 'CIGAM--OPORTUNIDADE-NEW', registroId: 'ABC-123', elementoId: 'criarOportunidade', metodo: 'POST', caminho: '', corpo: { cliente: 'ACME' } }
    }]);
    expect(resposta).toEqual({ ok: true, status: 200, dados: { oportunidade: '12345' }, texto: '{"oportunidade":"12345"}', mensagem: 'ok' });
  });

  it('recusa do sistema de fora volta para o script decidir (ok = false)', async () => {
    const dataverse = { chamarCustomApiJson: async () => ({ ok: false, status: 422, dados: null, texto: 'inválido', mensagem: 'recusou (HTTP 422)' }) };
    const resposta = await chamarIntegracaoDoScript(dataverse, alvo, pedido);
    expect(resposta.ok).toBe(false);
    expect(resposta.status).toBe(422);
  });

  it('Custom API não instalada ou passo desativado: erro claro, nada enviado', async () => {
    await expect(chamarIntegracaoDoScript({ chamarCustomApiJson: async () => { throw new Error('Resource not found for the segment dgt_ChamarIntegracao'); } }, alvo, pedido))
      .rejects.toThrow('instalar-chamar-integracao.ps1');
    await expect(chamarIntegracaoDoScript({ chamarCustomApiJson: async () => ({}) }, alvo, pedido))
      .rejects.toThrow('ChamarIntegracaoPlugin');
  });

  it('integração não liberada na tarefa (recusada no servidor): a mensagem chega ao script', async () => {
    const dataverse = { chamarCustomApiJson: async () => { throw new Error('A integração X não está liberada na tarefa do fluxo deste registro.'); } };
    await expect(chamarIntegracaoDoScript(dataverse, alvo, pedido)).rejects.toThrow('não está liberada');
  });
});
