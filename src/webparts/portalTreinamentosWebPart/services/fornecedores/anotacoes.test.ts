// SharePoint simulado (antes dos imports, para o mock valer).
jest.mock('../sharepoint/SharePointDocumentoService', () => ({
  SharePointDocumentoService: class {}
}));

import { FornecedoresService } from './FornecedoresService';
import { DataverseService } from '../DataverseService';
import {
  IAnotacaoFornecedor,
  anotacoesDoHistorico,
  ehLinhaDeAnotacao,
  podeAlterarAnotacao,
  textoEditado,
  textoReferencia,
  textoSemMarcaEdicao
} from './anotacoes';

// ============================================================
// FORNECEDORES — anotações e referências (linhas do histórico).
// Dados fictícios.
// ============================================================

const ID = '11111111-2222-3333-4444-555555555555';

describe('Anotações (regras)', () => {

  it('lista só as ativas, mais novas primeiro', () => {
    const lista = anotacoesDoHistorico([
      { id: 'a', acao: 'Anotação', descricao: 'antiga', usuario: 'Ana', quando: '2026-12-01T10:00:00Z' },
      { id: 'b', acao: 'Referência', descricao: 'Empresa: X', usuario: 'Bia', quando: '2026-12-10T10:00:00Z' },
      { id: 'c', acao: 'Anotação (excluída)', descricao: 'apagada', usuario: 'Ana', quando: '2026-12-11T10:00:00Z' },
      { id: 'd', acao: 'Documento registrado', descricao: '', usuario: 'Ana', quando: '2026-12-12T10:00:00Z' }
    ]);
    expect(lista.map(a => a.id)).toEqual(['b', 'a']);
    expect(ehLinhaDeAnotacao('Anotação (excluída)')).toBe(true);
    expect(ehLinhaDeAnotacao('Anotação editada')).toBe(false);
  });

  it('monta a referência só com o que foi preenchido', () => {
    expect(textoReferencia({ empresa: ' Empresa Exemplo ', contato: 'Compras', observacao: '' })).toBe('Empresa: Empresa Exemplo · Contato: Compras');
  });

  it('editar e excluir: autor (pelo nome) ou administrador', () => {
    const a = { autor: 'José Exemplo' };
    expect(podeAlterarAnotacao(a, 'jose  exemplo', false)).toBe(true);
    expect(podeAlterarAnotacao(a, 'Outra Pessoa', false)).toBe(false);
    expect(podeAlterarAnotacao(a, 'Outra Pessoa', true)).toBe(true);
    expect(podeAlterarAnotacao({ autor: '' }, '', false)).toBe(false);
  });

  it('marca de edição: só a última fica', () => {
    const uma = textoEditado('Texto novo', 'Ana', new Date(2026, 11, 15));
    expect(uma).toBe('Texto novo\n(editada em 15/12/2026 por Ana)');
    expect(textoSemMarcaEdicao(uma)).toBe('Texto novo');
    expect(textoEditado(uma, 'Bia', new Date(2026, 11, 16))).toBe('Texto novo\n(editada em 16/12/2026 por Bia)');
  });
});

describe('Anotações (serviço)', () => {

  interface IMontado {
    servico: FornecedoresService;
    criados: Array<{ tabela: string; dados: Record<string, unknown> }>;
    atualizados: Array<{ id: string; dados: Record<string, unknown> }>;
  }
  const montar = (): IMontado => {
    const criados: Array<{ tabela: string; dados: Record<string, unknown> }> = [];
    const atualizados: Array<{ id: string; dados: Record<string, unknown> }> = [];
    const dataverse = {
      criarRegistro: (tabela: string, dados: Record<string, unknown>) => { criados.push({ tabela, dados }); return Promise.resolve('n'); },
      atualizarRegistro: (_t: string, id: string, dados: Record<string, unknown>) => { atualizados.push({ id, dados }); return Promise.resolve(); },
      referenciaLookup: () => Promise.resolve('/x(1)')
    } as unknown as DataverseService;
    return { servico: new FornecedoresService(dataverse), criados, atualizados };
  };

  const anotacao: IAnotacaoFornecedor = { id: 'h1', tipo: 'Anotação', texto: 'Reunião ok', autor: 'Ana', quando: '2026-12-01T10:00:00Z' };

  it('grava no histórico com o tipo no nome e bloqueia CPF no texto', async () => {
    const { servico, criados } = montar();
    await servico.criarAnotacao(ID, 'Referência', 'Empresa: Empresa Exemplo', 'Ana');
    expect(criados[0].tabela).toBe('dgt_fornecedorhistorico');
    expect(criados[0].dados.dgt_name).toBe('Referência');
    expect(criados[0].dados.dgt_usuarionome).toBe('Ana');
    await expect(servico.criarAnotacao(ID, 'Anotação', 'CPF do sócio 123.456.789-09', 'Ana')).rejects.toThrow(/CPF/);
    await expect(servico.criarAnotacao(ID, 'Anotação', '   ', 'Ana')).rejects.toThrow(/Escreva/);
  });

  it('só o autor ou o administrador edita; excluir marca a linha, não apaga', async () => {
    const { servico, atualizados, criados } = montar();
    await expect(servico.editarAnotacao(ID, anotacao, 'novo', 'Bia', false)).rejects.toThrow(/Só quem escreveu/);
    await servico.editarAnotacao(ID, anotacao, 'Reunião remarcada', 'Ana', false);
    expect(String(atualizados[0].dados.dgt_descricao)).toMatch(/^Reunião remarcada\n\(editada em .* por Ana\)$/);
    expect(criados[0].dados.dgt_name).toBe('Anotação editada');

    await servico.excluirAnotacao(ID, anotacao, 'Admin', true);
    expect(atualizados[1]).toEqual({ id: 'h1', dados: { dgt_name: 'Anotação (excluída)' } });
    expect(criados[1].dados.dgt_name).toBe('Anotação excluída');
  });
});
