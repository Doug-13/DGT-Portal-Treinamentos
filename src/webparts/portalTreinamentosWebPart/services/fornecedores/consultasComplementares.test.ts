// SharePoint simulado (antes dos imports, para o mock valer).
jest.mock('../sharepoint/SharePointDocumentoService', () => ({
  SharePointDocumentoService: class {}
}));

import { FornecedoresService } from './FornecedoresService';
import { DataverseService } from '../DataverseService';
import {
  CONSULTAS_COMPLEMENTARES,
  CONSULTAS_MANUAIS,
  IFornecedor,
  ROTULO_CONSULTA,
  TEXTO_LEGAL_CONSULTA_CRIMINAL,
  TIPOS_CONSULTA_RESTRITA,
  consultaEmAtencao
} from './modeloFornecedores';

// ============================================================
// FORNECEDORES — consultas complementares e consulta manual
// (antecedentes criminais). Dados fictícios.
// ============================================================

const ID = '11111111-2222-3333-4444-555555555555';

const forn = (extra: Partial<IFornecedor> = {}): IFornecedor => ({
  id: ID, razaoSocial: 'Empresa Exemplo Ltda', status: 'Em homologação', ativo: true, categoria: '', ...extra
} as unknown as IFornecedor);

describe('Consultas complementares (portal)', () => {

  it('cada consulta nova tem rótulo e tipo de até 20 caracteres (dgt_tipo)', () => {
    [...CONSULTAS_COMPLEMENTARES.map(c => c.tipo), ...TIPOS_CONSULTA_RESTRITA].forEach(t => {
      expect(ROTULO_CONSULTA[t]).toBeTruthy();
      expect(t.length).toBeLessThanOrEqual(20);
    });
  });

  it('destaca "Consta", IE irregular, "Verificar" e "Não emitida"; não destaca "Não consta" nem "Não se aplica"', () => {
    expect(consultaEmAtencao('Consta')).toBe(true);
    expect(consultaEmAtencao('Atenção: IE SUSPENSA')).toBe(true);
    expect(consultaEmAtencao('Verificar')).toBe(true);
    expect(consultaEmAtencao('Não emitida – conferir')).toBe(true);
    expect(consultaEmAtencao('Não consta')).toBe(false);
    expect(consultaEmAtencao('Nada consta')).toBe(false);
    expect(consultaEmAtencao('Não se aplica')).toBe(false);
    expect(consultaEmAtencao('Só processos encerrados')).toBe(false);
  });

  it('texto legal fixo da consulta criminal', () => {
    expect(TEXTO_LEGAL_CONSULTA_CRIMINAL).toBe(
      'Consulta de dado pessoal de natureza criminal. Use só para sócios/representantes do fornecedor em homologação, com a base legal validada pelo Jurídico.');
    expect(CONSULTAS_MANUAIS[0].parametros.map(p => p.chave)).toEqual(['nome', 'nascimento', 'cpf']);
  });
});

describe('Consultas restritas e consulta manual (serviço)', () => {

  it('sem a permissão, as consultas restritas nem são lidas', async () => {
    const consultas: string[] = [];
    const dataverse = {
      listarRegistros: (_t: string, consulta: string) => { consultas.push(consulta); return Promise.resolve([]); }
    } as unknown as DataverseService;
    const servico = new FornecedoresService(dataverse);
    await servico.listarConsultas(ID);
    expect(consultas[0]).toContain("dgt_tipo ne 'ANTECEDENTES_PF'");
    await servico.listarConsultas(ID, true);
    expect(consultas[1]).not.toContain('ANTECEDENTES_PF');
  });

  it('manda os parâmetros só na chamada; sem envio de arquivos, avisa e mantém o resultado', async () => {
    const chamadas: Array<Record<string, unknown>> = [];
    const gravados: Array<Record<string, unknown>> = [];
    const dataverse = {
      chamarCustomApiJson: (_api: string, corpo: Record<string, unknown>) => {
        chamadas.push(corpo);
        return Promise.resolve({ ok: true, consultaId: 'c1', resultado: 'Nada consta', arquivoBase64: 'JVBERi0=', arquivoExtensao: '.pdf' });
      },
      criarRegistro: (_t: string, dados: Record<string, unknown>) => { gravados.push(dados); return Promise.resolve('x'); },
      atualizarRegistro: (_t: string, _id: string, dados: Record<string, unknown>) => { gravados.push(dados); return Promise.resolve(); }
    } as unknown as DataverseService;
    const servico = new FornecedoresService(dataverse);
    const r = await servico.consultaManual(forn(), 'antecedentes_pf', { nome: 'Pessoa Ficticia', nascimento: '1980-05-10', cpf: '529.982.247-25' });
    expect(chamadas[0].acao).toBe('consultaManual');
    expect(chamadas[0].codigo).toBe('antecedentes_pf');
    expect(r.ok).toBe(true);
    expect(r.resultado).toBe('Nada consta');
    // Nada foi gravado pelo portal com o CPF (o PDF não subiu: sem SharePoint aqui).
    expect(JSON.stringify(gravados)).not.toContain('529.982.247-25');
    expect(r.avisos.join(' ')).toMatch(/PDF não foi salvo/);
  });

  it('fornecedor suspenso não consulta', async () => {
    const servico = new FornecedoresService({} as unknown as DataverseService);
    await expect(servico.consultaManual(forn({ status: 'Suspenso' }), 'antecedentes_pf', {})).rejects.toThrow(/suspenso ou inativo/);
  });
});
