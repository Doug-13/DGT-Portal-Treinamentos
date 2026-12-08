import {
  exemploConectorCrm,
  MODELOS_INTEGRACAO,
  deEdicao,
  paraEdicao,
  mapearValores,
  montarTextoEntrada,
  regrasDoModelo,
  resumoConector,
  validarConfiguracaoConector,
  validarNomeIntegracao,
  valorParaCampo
} from './conectorIntegracao';

describe('conector das integrações — validação', () => {

  it('aceita o exemplo do CRM', () => {
    const exemplo = exemploConectorCrm('https://org.crm3.dynamics.com');
    exemplo.autenticacao!.tenantId = '11111111-2222-3333-4444-555555555555';
    exemplo.autenticacao!.clientId = '66666666-7777-8888-9999-000000000000';
    const resultado = validarConfiguracaoConector(JSON.stringify(exemplo));
    expect(resultado.erros).toEqual([]);
    expect(resultado.configuracao).toBeDefined();
  });

  it('vazio = sem conector', () => {
    expect(validarConfiguracaoConector('').erros).toEqual([]);
  });

  it('recusa segredo no JSON', () => {
    const resultado = validarConfiguracaoConector('{"autenticacao":{"tipo":"cabecalho","cabecalho":"x-api-key"},"segredo":"abc"}');
    expect(resultado.erros.some(erro => /segredo/i.test(erro))).toBe(true);
  });

  it('recusa marcador desconhecido e parâmetros na URL', () => {
    const resultado = validarConfiguracaoConector(JSON.stringify({
      saidas: [{ chave: 'a', ambiente: 'x', eventos: ['etapa'], metodo: 'PATCH', url: 'https://x/api?token=1', corpo: { campo: '{inexistente}' } }]
    }));
    expect(resultado.erros.some(erro => /\?/.test(erro))).toBe(true);
    expect(resultado.erros.some(erro => /\{inexistente\}/.test(erro))).toBe(true);
  });

  it('recusa evento e chave inválidos', () => {
    const resultado = validarConfiguracaoConector(JSON.stringify({
      entradas: [{ chave: 'Com Espaço', ambiente: '' }],
      saidas: [{ chave: 'ok', ambiente: 'x', eventos: ['qualquer'], metodo: 'GET', url: '{url}/a' }]
    }));
    expect(resultado.erros.length).toBeGreaterThanOrEqual(4);
  });
});

describe('conector das integrações — valores recebidos', () => {

  it('converte tipos para o formato dos campos', () => {
    expect(valorParaCampo(true)).toBe('sim');
    expect(valorParaCampo(false)).toBe('nao');
    expect(valorParaCampo(1500.5)).toBe('1500.5');
    expect(valorParaCampo('2026-12-04T15:00:00Z')).toBe('2026-12-04');
    expect(valorParaCampo(['A', 'B'])).toBe('A, B');
    expect(valorParaCampo(null)).toBe('');
  });

  it('copia as chaves iguais e aplica o de/para', () => {
    const valores = mapearValores(
      { chave: 'x', ambiente: 'y', campos: { '*': '*', nomeCrm: 'oportunidade', ignorar: '' } },
      { cliente: 'Prefeitura', nomeCrm: 'Câmeras', ignorar: 'n', valorEstimado: 1000, 'Chave Ruim': 'x' }
    );
    expect(valores).toEqual({ cliente: 'Prefeitura', oportunidade: 'Câmeras', valorEstimado: '1000' });
  });

  it('só o de/para quando não há "*"', () => {
    const valores = mapearValores({ chave: 'x', ambiente: 'y', campos: { a: 'b' } }, { a: '1', c: '2' });
    expect(valores).toEqual({ b: '1' });
  });

  it('monta o título com os dados recebidos', () => {
    expect(montarTextoEntrada('{oportunidade} — {cliente}', { oportunidade: 'Câmeras', cliente: 'Prefeitura de X' })).toBe('Câmeras — Prefeitura de X');
    expect(montarTextoEntrada('{oportunidade} — {cliente}', { cliente: 'Prefeitura de X' })).toBe('Prefeitura de X');
  });
});

describe('conector das integrações — cadastro', () => {

  it('valida o nome da integração', () => {
    expect(validarNomeIntegracao('ERP-CIGAM', ['CIGAM-BOM'])).toBe('');
    expect(validarNomeIntegracao('erp', [])).not.toBe('');
    expect(validarNomeIntegracao('CIGAM-BOM', ['CIGAM-BOM'])).toMatch(/Já existe/);
  });

  it('aceita nomes de campos com "token" no corpo, mas não na autenticação', () => {
    const corpo = validarConfiguracaoConector(JSON.stringify({
      autenticacao: { tipo: 'cabecalho', cabecalho: 'x-api-key' },
      saidas: [{ chave: 'aviso', ambiente: 'x', eventos: ['concluido'], metodo: 'POST', url: '{url}', corpo: { tokenSituacao: '{situacao}' } }]
    }));
    expect(corpo.erros).toEqual([]);
    const auth = validarConfiguracaoConector('{"autenticacao":{"tipo":"cabecalho","cabecalho":"x-api-key","apiKey":"abc"}}');
    expect(auth.erros.some(erro => /segredo/i.test(erro))).toBe(true);
    const colado = validarConfiguracaoConector('{"linkPortal":"https://x/eyJabcdefghijklmnop.abc"}');
    expect(colado.erros.some(erro => /token colado/i.test(erro))).toBe(true);
  });

  it('modelos geram regras que só faltam completar', () => {
    expect(MODELOS_INTEGRACAO.length).toBe(4);
    expect(regrasDoModelo('vazia', '')).toBeUndefined();
    const webhook = regrasDoModelo('webhook', 'https://api.exemplo.com/pedidos');
    expect(validarConfiguracaoConector(JSON.stringify(webhook)).erros).toEqual([]);
    const dataverse = validarConfiguracaoConector(JSON.stringify(regrasDoModelo('dataverse', 'https://org.crm.dynamics.com')));
    expect(dataverse.erros.some(erro => /tenantId/.test(erro))).toBe(true);
  });

  it('resume entradas, saídas e autenticação', () => {
    expect(resumoConector('')).toEqual({ entradas: 0, saidas: 0, autenticacao: '', valido: true });
    const resumo = resumoConector(JSON.stringify(regrasDoModelo('webhook', 'https://x')));
    expect(resumo.saidas).toBe(1);
    expect(resumo.autenticacao).toBe('Chave no cabeçalho');
    expect(resumo.valido).toBe(true);
  });
});

describe('conector das integrações — editor visual', () => {

  it('ida e volta mantém as regras do CRM', () => {
    const exemplo = exemploConectorCrm('https://org.crm3.dynamics.com');
    expect(deEdicao(paraEdicao(exemplo))).toEqual(exemplo);
  });

  it('de/para sem curinga e corpo sem linhas vazias', () => {
    const edicao = paraEdicao(undefined);
    edicao.tipo = 'nenhuma';
    edicao.entradas.push({
      acao: 'criar', buscarPor: '', etapa: '', botao: '', chave: 'pedido', ambiente: 'amb', area: '', titulo: '', descricao: '', campoEmail: '', padrao: '',
      camposUsuario: 'responsavel, aprovador', copiarTudo: false, pares: [{ de: 'numero', para: 'numeroPedido' }, { de: '', para: 'x' }], duplicado: 'criar'
    });
    const regras = deEdicao(edicao);
    expect(regras.entradas && regras.entradas[0].campos).toEqual({ numero: 'numeroPedido' });
    expect(regras.entradas && regras.entradas[0].camposUsuario).toEqual(['responsavel', 'aprovador']);
    expect(regras.autenticacao).toEqual({ tipo: 'nenhuma' });
  });
});

describe('conector das integrações — entrada avançar', () => {

  it('valida a entrada do tipo avancar', () => {
    const ok = validarConfiguracaoConector(JSON.stringify({
      entradas: [{ chave: 'deip-enviada', acao: 'avancar', ambiente: 'proposta-tecnica', buscarPor: 'idOportunidadeCrm', etapa: 'aguardaDeip', botao: 'liberadoCrm', campos: { deip: 'deip' } }]
    }));
    expect(ok.erros).toEqual([]);
    expect(ok.avisos.some(aviso => /area/.test(aviso))).toBe(false);
    const sem = validarConfiguracaoConector(JSON.stringify({ entradas: [{ chave: 'deip-enviada', acao: 'avancar', ambiente: 'x' }] }));
    expect(sem.erros.length).toBe(3);
  });

  it('editor visual mantém a entrada avancar', () => {
    const regras = { entradas: [{ chave: 'deip-enviada', acao: 'avancar' as const, ambiente: 'proposta-tecnica', buscarPor: 'idOportunidadeCrm', etapa: 'aguardaDeip', botao: 'liberadoCrm', campos: { deip: 'deip' } }] };
    const volta = deEdicao(paraEdicao(regras));
    const entrada = (volta.entradas || [])[0];
    expect(entrada.acao).toBe('avancar');
    expect(entrada.etapa).toBe('aguardaDeip');
    expect(entrada.botao).toBe('liberadoCrm');
    expect(entrada.campos).toEqual({ deip: 'deip' });
  });

  it('aceita o marcador {pastaAnexos} nas saídas', () => {
    const r = validarConfiguracaoConector(JSON.stringify({
      autenticacao: { tipo: 'nenhuma' },
      saidas: [{ chave: 'arquivo', ambiente: 'x', eventos: ['etapa'], metodo: 'PATCH', url: '{url}', corpo: { pasta: '{pastaAnexos}' } }]
    }));
    expect(r.erros).toEqual([]);
  });
});

describe('conector das integrações — marcadores e ambiente', () => {

  it('aceita {campo:x.y} e recusa o ambiente de exemplo', () => {
    const ok = validarConfiguracaoConector(JSON.stringify({
      autenticacao: { tipo: 'nenhuma' },
      saidas: [{ chave: 'arquivo', ambiente: 'proposta-tecnica', eventos: ['etapa'], metodo: 'PATCH', url: '{url}', corpo: { link: '{campo:arquivoDiagnosticoTecnico.url}' } }]
    }));
    expect(ok.erros).toEqual([]);
    const exemplo = validarConfiguracaoConector(JSON.stringify({
      autenticacao: { tipo: 'nenhuma' },
      saidas: [{ chave: 'arquivo', ambiente: '<chave do ambiente Proposta Técnica>', eventos: ['etapa'], metodo: 'PATCH', url: '{url}' }]
    }));
    expect(exemplo.erros.some(erro => /exemplo/.test(erro))).toBe(true);
  });
});
