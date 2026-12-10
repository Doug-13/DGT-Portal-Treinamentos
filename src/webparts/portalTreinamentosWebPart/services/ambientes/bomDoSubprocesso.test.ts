import {
  corpoDemandaBom,
  idDoFilhoBom,
  situacaoDoBom
} from './bomDoSubprocesso';

// ============================================================
// TESTES — B.O.M. criado pela Proposta Técnica (sem Dataverse)
// ============================================================

describe('B.O.M. do subprocesso', () => {

  const dados = (valores: Record<string, string>) => ({
    titulo: 'B.O.M. — Videomonitoramento (OPO-2026-0020)',
    valores,
    responsavel: { id: 'u-1', nome: 'Arquiteto' },
    areaId: 'area-arq',
    origem: { codigo: 'PT-2026-0006', titulo: 'Proposta', elementoNome: 'Criar B.O.M.' }
  });

  it('leva os campos da Proposta Técnica para a demanda', () => {
    const { corpo, executivoId } = corpoDemandaBom(dados({
      cliente: 'Prefeitura de Exemplo', municipio: 'Exemplo', uf: 'RS', numeroCrm: 'OPO-2026-0020',
      canal: 'Público', modalidade: 'Proposta Técnica', dataEntrada: '2026-12-01T10:00:00Z', prazoEntrega: '2026-12-20',
      escopo: 'Escopo', executivoVendas: JSON.stringify({ id: '{AB12CD34-0000-0000-0000-000000000001}', nome: 'Vendedor' })
    }), '2026-12-08');
    expect(corpo.dgt_name).toBe('B.O.M. — Videomonitoramento (OPO-2026-0020)');
    expect(corpo.dgt_bom_numerocrm).toBe('OPO-2026-0020');
    expect(corpo.dgt_bom_uf).toBeDefined();
    expect(corpo.dgt_bom_modalidade).toBe(100000002);
    expect(corpo.dgt_bom_dataentrada).toBe('2026-12-01');
    expect(corpo.dgt_bom_prazoentrega).toBe('2026-12-20');
    expect(String(corpo.dgt_bom_observacaoetapa)).toContain('PT-2026-0006');
    expect(executivoId).toBe('ab12cd34-0000-0000-0000-000000000001');
  });

  it('opção fora da lista fica vazia; sem data de entrada usa hoje', () => {
    const { corpo, executivoId } = corpoDemandaBom(dados({ uf: 'XX', canal: '' }), '2026-12-08');
    expect(corpo.dgt_bom_uf).toBeUndefined();
    expect(corpo.dgt_bom_canal).toBeUndefined();
    expect(corpo.dgt_bom_dataentrada).toBe('2026-12-08');
    expect(executivoId).toBe('');
  });

  it('leva os códigos do CIGAM vindos do CRM; vazios não vão', () => {
    const { corpo } = corpoDemandaBom(dados({ cigamCliente: ' 000001 ', cigamOportunidade: '123', cigamRepresentante: '000002' }), '2026-12-08');
    expect(corpo.dgt_bom_codigocigam).toBe('000001');
    expect(corpo.dgt_bom_oportunidadecigam).toBe('123');
    expect(corpo.dgt_bom_representantecigam).toBe('000002');
    const vazio = corpoDemandaBom(dados({}), '2026-12-08').corpo;
    expect(vazio.dgt_bom_codigocigam).toBeUndefined();
    expect(vazio.dgt_bom_oportunidadecigam).toBeUndefined();
  });

  it('etapa do B.O.M. → situação do "aguardar"', () => {
    expect(situacaoDoBom('Aprovado', true)).toBe('concluido');
    expect(situacaoDoBom('Encerrado (NO-GO)', true)).toBe('cancelado');
    expect(situacaoDoBom('Seleção de kit', true)).toBe('emAndamento');
    expect(situacaoDoBom('Seleção de kit', false)).toBe('cancelado');
  });

  it('reconhece o id dos filhos B.O.M.', () => {
    expect(idDoFilhoBom('bom:{AB12CD34-0000-0000-0000-000000000001}')).toBe('ab12cd34-0000-0000-0000-000000000001');
    expect(idDoFilhoBom('ab12cd34-0000-0000-0000-000000000001')).toBe('');
  });
});
