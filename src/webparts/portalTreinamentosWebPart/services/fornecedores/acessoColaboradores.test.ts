// SharePoint simulado (antes dos imports, para o mock valer): a
// biblioteca do SharePoint só carrega no navegador.
jest.mock('../sharepoint/SharePointDocumentoService', () => ({
  SharePointDocumentoService: class {}
}));

import { FornecedoresService } from './FornecedoresService';
import { DataverseService } from '../DataverseService';
import {
  ehHistoricoDeColaborador,
  gravarPermissoes,
  lerNivelColaboradores,
  lerPermissoes,
  podeConsultasManuais,
  podeGerenciarPrestadores,
  podeGerenciarTipos,
  nivelColaboradoresEfetivo,
  podeVerColaboradores,
  podeVerCpfColaborador
} from './acessoColaboradores';

// ============================================================
// FORNECEDORES — quem vê os colaboradores dos terceiros (aba
// Acessos). Dados fictícios.
// ============================================================

const ID = '11111111-2222-3333-4444-555555555555';

describe('Acesso aos colaboradores (regras)', () => {

  it('lê o valor gravado; vazio ou desconhecido = padrão (sem CPF)', () => {
    expect(lerNivelColaboradores('nenhum')).toBe('nenhum');
    expect(lerNivelColaboradores('SemCpf')).toBe('semCpf');
    expect(lerNivelColaboradores('sem_cpf')).toBe('semCpf');
    expect(lerNivelColaboradores('Completo')).toBe('completo');
    expect(lerNivelColaboradores('')).toBe('semCpf');
    expect(lerNivelColaboradores('qualquer')).toBe('semCpf');
  });

  it('administrador vê tudo; sem regra vale o padrão', () => {
    expect(nivelColaboradoresEfetivo(true, 'nenhum')).toBe('completo');
    expect(nivelColaboradoresEfetivo(false, undefined)).toBe('semCpf');
    expect(nivelColaboradoresEfetivo(false, 'nenhum')).toBe('nenhum');
    expect(nivelColaboradoresEfetivo(false, 'completo')).toBe('completo');
  });

  it('dois níveis: seção e CPF', () => {
    expect(podeVerColaboradores('nenhum')).toBe(false);
    expect(podeVerColaboradores('semCpf')).toBe(true);
    expect(podeVerCpfColaborador('semCpf')).toBe(false);
    expect(podeVerCpfColaborador('completo')).toBe(true);
  });

  it('identifica as linhas do histórico sobre colaboradores', () => {
    expect(ehHistoricoDeColaborador('Colaborador cadastrado')).toBe(true);
    expect(ehHistoricoDeColaborador('Colaborador: documento renovado')).toBe(true);
    expect(ehHistoricoDeColaborador('Documento registrado')).toBe(false);
    expect(ehHistoricoDeColaborador('Documentos solicitados por e-mail')).toBe(false);
  });
});

describe('Permissões extras (tipos de documento, consultas manuais)', () => {

  it('lê só permissões conhecidas; valor inválido = nenhuma', () => {
    expect(lerPermissoes('["tiposDocumento","outra"]')).toEqual(['tiposDocumento']);
    expect(lerPermissoes('["consultasManuais","tiposDocumento"]')).toEqual(['tiposDocumento', 'consultasManuais']);
    expect(lerPermissoes('')).toEqual([]);
    expect(lerPermissoes('não é json')).toEqual([]);
    expect(lerPermissoes(undefined)).toEqual([]);
    expect(gravarPermissoes(['consultasManuais', 'tiposDocumento', 'consultasManuais'])).toBe('["tiposDocumento","consultasManuais"]');
  });

  it('administrador gerencia tipos sem marcar; consulta manual só com a marcação', () => {
    expect(podeGerenciarTipos(true, [])).toBe(true);
    expect(podeGerenciarTipos(false, [])).toBe(false);
    expect(podeGerenciarTipos(false, ['tiposDocumento'])).toBe(true);
    expect(podeConsultasManuais([])).toBe(false);
    expect(podeConsultasManuais(['consultasManuais'])).toBe(true);
    // Gestão de prestadores terceiros: administrador ou a permissão
    expect(podeGerenciarPrestadores(false, [])).toBe(false);
    expect(podeGerenciarPrestadores(false, ['prestadores'])).toBe(true);
    expect(podeGerenciarPrestadores(true, [])).toBe(true);
    expect(lerPermissoes('["prestadores","xyz"]')).toEqual(['prestadores']);
  });
});

describe('Acesso aos colaboradores (serviço)', () => {

  interface IMontado {
    servico: FornecedoresService;
    consultas: Array<{ tabela: string; consulta: string }>;
    criados: Array<{ tabela: string; dados: Record<string, unknown> }>;
    atualizados: Array<{ id: string; dados: Record<string, unknown> }>;
  }

  const montar = (registros: Array<Record<string, unknown>> = [], falha?: Error): IMontado => {
    const consultas: IMontado['consultas'] = [];
    const criados: IMontado['criados'] = [];
    const atualizados: IMontado['atualizados'] = [];
    const dataverse = {
      listarRegistros: (tabela: string, consulta: string) => {
        consultas.push({ tabela, consulta });
        return falha ? Promise.reject(falha) : Promise.resolve(registros);
      },
      criarRegistro: (tabela: string, dados: Record<string, unknown>) => { criados.push({ tabela, dados }); return Promise.resolve('novo'); },
      atualizarRegistro: (_t: string, id: string, dados: Record<string, unknown>) => { atualizados.push({ id, dados }); return Promise.resolve(); }
    } as unknown as DataverseService;
    return { servico: new FornecedoresService(dataverse), consultas, criados, atualizados };
  };

  it('"Vê sem CPF" não pede o CPF ao Dataverse', async () => {
    const { servico, consultas } = montar();
    // Só as listas do fornecedor (a sondagem da coluna de marcação não conta).
    const listas = (): string[] => consultas.filter(c => c.consulta.indexOf('_dgt_fornecedor_value eq') >= 0).map(c => c.consulta);
    await servico.listarColaboradores(ID, false);
    expect(listas()[0]).not.toContain('dgt_cpf');
    // Com a coluna da marcação, ela é lida junto.
    expect(listas()[0]).toContain('dgt_documentosexigidos');
    await servico.listarColaboradores(ID, true);
    expect(listas()[1]).toContain('dgt_cpf');
  });

  it('lê o nível da pessoa; sem tabela = sem regra', async () => {
    const { servico, consultas } = montar([{ dgt_fornecedoracessoid: 'a1', dgt_usuarioid: ID, dgt_nivelcolaboradores: 'nenhum' }]);
    expect(await servico.nivelColaboradoresDoUsuario(ID)).toBe('nenhum');
    expect(consultas[0].consulta).toContain(`dgt_usuarioid eq '${ID}'`);

    const semTabela = montar([], new Error('404 Resource not found for the segment dgt_fornecedoracessos'));
    expect(await semTabela.servico.nivelColaboradoresDoUsuario(ID)).toBeUndefined();
  });

  it('lê e grava as permissões; sem a coluna no Dataverse, lê sem ela e não quebra', async () => {
    const { servico, criados, consultas } = montar([{ dgt_fornecedoracessoid: 'a1', dgt_usuarioid: ID, dgt_nivelcolaboradores: 'semCpf', dgt_permissoes: '["tiposDocumento"]' }]);
    const acesso = await servico.acessoDoUsuario(ID);
    expect(acesso && acesso.permissoes).toEqual(['tiposDocumento']);
    expect(consultas[0].consulta).toContain('dgt_permissoes');
    await servico.definirAcessoColaboradores({ id: ID, nome: 'Pessoa Exemplo' }, 'semCpf', undefined, 'Admin', ['tiposDocumento']);
    expect(criados[0].dados.dgt_permissoes).toBe('["tiposDocumento"]');

    // coluna ainda não criada: a primeira leitura falha, a segunda vai sem ela
    const consultas2: string[] = [];
    const dataverse = {
      listarRegistros: (_t: string, consulta: string) => {
        consultas2.push(consulta);
        return consulta.indexOf('dgt_permissoes') >= 0
          ? Promise.reject(new Error("Could not find a property named 'dgt_permissoes' on type 'Microsoft.Dynamics.CRM.dgt_fornecedoracesso'."))
          : Promise.resolve([{ dgt_fornecedoracessoid: 'a1', dgt_usuarioid: ID, dgt_nivelcolaboradores: 'nenhum' }]);
      },
      criarRegistro: () => Promise.resolve('x')
    } as unknown as DataverseService;
    const semColuna = new FornecedoresService(dataverse);
    const r = await semColuna.listarAcessosColaboradores();
    expect(r.permissoesDisponiveis).toBe(false);
    expect(r.acessos[0].permissoes).toEqual([]);
    expect(r.acessos[0].nivel).toBe('nenhum');
    await expect(semColuna.definirAcessoColaboradores({ id: ID, nome: 'P' }, 'nenhum', undefined, 'Admin', ['tiposDocumento']))
      .rejects.toThrow(/dgt_permissoes/);
    // o nível continua gravável sem a coluna
    await semColuna.definirAcessoColaboradores({ id: ID, nome: 'P' }, 'nenhum', undefined, 'Admin');
  });

  it('id inválido não vira filtro', async () => {
    const { servico, consultas } = montar();
    expect(await servico.nivelColaboradoresDoUsuario("x' or 1 eq 1")).toBeUndefined();
    expect(consultas).toHaveLength(0);
  });

  it('cria a regra ou atualiza a existente', async () => {
    const { servico, criados, atualizados } = montar();
    await servico.definirAcessoColaboradores({ id: ID, nome: 'Pessoa Exemplo' }, 'completo', undefined, 'Admin Exemplo');
    expect(criados[0].tabela).toBe('dgt_fornecedoracesso');
    expect(criados[0].dados).toEqual({ dgt_name: 'Pessoa Exemplo', dgt_usuarioid: ID, dgt_nivelcolaboradores: 'completo', dgt_alteradopor: 'Admin Exemplo' });

    await servico.definirAcessoColaboradores({ id: ID, nome: 'Pessoa Exemplo' }, 'nenhum',
      { id: 'a1', usuarioId: ID, usuarioNome: 'Pessoa Exemplo', nivel: 'completo', permissoes: [], alteradoPor: '', alteradoEm: '' }, 'Admin Exemplo');
    expect(atualizados[0].id).toBe('a1');
    expect(atualizados[0].dados.dgt_nivelcolaboradores).toBe('nenhum');
  });

  it('lista só quem tem o módulo Fornecedores e marca os administradores', async () => {
    const dataverse = {
      getUsuarios: () => Promise.resolve([
        { dgt_usuarioid: '00000000-0000-0000-0000-000000000001', dgt_name: 'Com módulo', dgt_email: 'a@exemplo.com', dgt_perfilacesso: 'Colaborador' },
        { dgt_usuarioid: '00000000-0000-0000-0000-000000000002', dgt_name: 'Sem módulo', dgt_email: 'b@exemplo.com', dgt_perfilacesso: 'Colaborador' },
        { dgt_usuarioid: '00000000-0000-0000-0000-000000000003', dgt_name: 'Admin do módulo', dgt_email: 'c@exemplo.com', dgt_perfilacesso: 'Colaborador' },
        { dgt_usuarioid: '00000000-0000-0000-0000-000000000004', dgt_name: 'Admin do portal', dgt_email: 'd@exemplo.com', dgt_perfilacesso: 'Administrador' }
      ]),
      listarRegistros: () => Promise.resolve([
        { dgt_usuarioid: '00000000-0000-0000-0000-000000000001', dgt_modulosacesso: '["treinamentos","fornecedores"]' },
        { dgt_usuarioid: '00000000-0000-0000-0000-000000000002', dgt_modulosacesso: '["treinamentos"]' },
        { dgt_usuarioid: '00000000-0000-0000-0000-000000000003', dgt_modulosacesso: '["fornecedores","admin:fornecedores"]' }
      ])
    } as unknown as DataverseService;
    const lista = await new FornecedoresService(dataverse).listarUsuariosDoModulo();
    expect(lista.map(u => [u.nome, u.administra])).toEqual([
      ['Com módulo', false],
      ['Admin do módulo', true],
      ['Admin do portal', true]
    ]);
  });
});
