import {
  AmbienteService,
  BUSCAR_POR_CODIGO,
  BUSCAR_POR_REGISTRO
} from '../ambientes/AmbienteService';

import {
  DataverseService
} from '../DataverseService';

import {
  IAmbiente
} from '../../models/Ambiente';

import {
  validarConfiguracaoConector
} from './conectorIntegracao';

import {
  mesmoIdentificador
} from '../ambientes/AmbienteFluxoService';

// Retorno de integrações (Entrada "avancar"): achar o registro pelo id
// ou pelo código dele no portal, além de um campo do formulário.

const ambiente = { id: 'amb-1', chave: 'proposta-tecnica', nome: 'Proposta Técnica' } as unknown as IAmbiente;

const consultas: string[] = [];
const dataverse = {
  listarRegistros: async (_tabela: string, consulta: string) => { consultas.push(consulta); return []; }
} as unknown as DataverseService;

beforeEach(() => { consultas.length = 0; });

describe('Retorno de integrações: buscarPor', () => {

  it('registroPortal procura pelo id do registro (sem abrir o JSON dos campos)', async () => {
    await new AmbienteService(dataverse).buscarEmAndamentoPorValor(ambiente, BUSCAR_POR_REGISTRO, '{11111111-2222-3333-4444-555555555555}');
    expect(consultas[0]).toContain("dgt_ambienteregistroid eq 11111111-2222-3333-4444-555555555555");
    expect(consultas[0]).toContain("dgt_situacao eq 'emAndamento'");
    expect(consultas[0]).not.toContain('contains(');
  });

  it('registroPortal com valor que não é id: não consulta nada', async () => {
    const r = await new AmbienteService(dataverse).buscarEmAndamentoPorValor(ambiente, BUSCAR_POR_REGISTRO, "x' or 1 eq 1");
    expect(r).toEqual([]);
    expect(consultas).toEqual([]);
  });

  it('codigoPortal procura pelo código (aspas escapadas)', async () => {
    await new AmbienteService(dataverse).buscarEmAndamentoPorValor(ambiente, BUSCAR_POR_CODIGO, "PT-2026-0001'");
    expect(consultas[0]).toContain("dgt_codigo eq 'PT-2026-0001'''");
  });

  it('campo do formulário continua como antes (contains no JSON)', async () => {
    await new AmbienteService(dataverse).buscarEmAndamentoPorValor(ambiente, 'idOportunidadeCrm', 'abc');
    expect(consultas[0]).toContain('contains(dgt_valoresjson');
  });

  it('a regra de retorno da oportunidade CIGAM é aceita pelo conector', () => {
    const regras = {
      entradas: [{
        chave: 'oportunidade-criada', acao: 'avancar', ambiente: 'proposta-tecnica',
        buscarPor: 'registroPortal', etapa: 'Aguardando CIGAM', botao: 'Oportunidade criada',
        campos: { cigamOportunidade: 'cigamOportunidade' }
      }]
    };
    expect(validarConfiguracaoConector(JSON.stringify(regras)).erros).toEqual([]);
  });

  it('etapa e botão sem valor ou com marcador são recusados', () => {
    const regras = { entradas: [{ chave: 'x', acao: 'avancar', ambiente: 'proposta-tecnica', buscarPor: 'registroPortal', etapa: '', botao: '{campo:x}', campos: {} }] };
    const erros = validarConfiguracaoConector(JSON.stringify(regras)).erros.join(' ');
    expect(erros).toContain('.etapa');
    expect(erros).toContain('.botao');
  });
});

describe('Retorno de integrações: etapa e botão pelo nome', () => {
  it('aceita o id interno ou o nome do editor, sem acento e sem diferenciar maiúsculas', () => {
    expect(mesmoIdentificador('elem-8f2a', 'elem-8f2a', 'Aguardando CIGAM')).toBe(true);
    expect(mesmoIdentificador('aguardando  cigam', 'elem-8f2a', 'Aguardando CIGAM')).toBe(true);
    expect(mesmoIdentificador('Oportunidade Criáda', 'acao1', 'Oportunidade criada')).toBe(true);
    expect(mesmoIdentificador('Aguardando CRM', 'elem-8f2a', 'Aguardando CIGAM')).toBe(false);
    expect(mesmoIdentificador('', 'elem-8f2a', '')).toBe(false);
  });
});
