import { AssistenteImplantacoes } from './AssistenteImplantacoes';
import { BaseImplantacoes } from './BaseImplantacoes';
import { DataverseService } from '../DataverseService';
import {
  acharPessoa,
  extrairPropostas,
  gravacaoDaProposta,
  IFonteAcoes,
  validarProposta
} from './acoesAssistente';

// ============================================================
// IMPLANTAÇÕES — ações do Assistente IA: a IA só PROPÕE; o painel
// confere, a pessoa confirma e a gravação usa a base. Dados fictícios.
// ============================================================

const HOJE = '2026-12-08';

type Reg = Record<string, unknown>;

const dados = (): { atividades: Record<string, Reg>; acoes: Reg[] } => ({
  atividades: {
    a1: { grupo: 3, titulo: 'Instalação de Rack', inicioReal: '', fimReal: '', resp: 'Implantação', obs: '' },
    a2: { grupo: 3, titulo: 'Ativação', inicioReal: '2026-12-01', fimReal: '', resp: 'Fernando Voigt', obs: 'aguardando link' },
    a3: { grupo: 3, titulo: 'Ajuste', inicioReal: '2026-11-20', fimReal: '2026-11-25', resp: '' },
    s1: { grupo: 1, titulo: 'Item de sprint' }
  },
  acoes: [{ t: 'Cobrar o link da operadora', r: 'Leonardo Sauter', d: '2026-12-05' }, { t: 'Enviar boletim', r: '', d: '', ok: '2026-12-01' }]
});

const fonte = (d = dados()): IFonteAcoes => ({
  existeProjeto: pid => pid === 'p1',
  nomeProjeto: () => '11121 - Estacionamento Exemplo',
  atividade: (_pid, id) => (d.atividades[id] && Number(d.atividades[id].grupo) === 3 ? d.atividades[id] : undefined),
  acoes: () => d.acoes,
  pessoas: () => ['Fernando Voigt', 'Fernanda Lima', 'Leonardo Sauter', 'Gilson Nunes', 'Implantação']
});

describe('Linha PROPOR', () => {
  it('separa o texto das ações', () => {
    const r = extrairPropostas('Vou concluir a atividade.\nPROPOR: {"acoes":[{"tipo":"concluir_atividade","projeto":"p1","atividade":"a1"}]}');
    expect(r.texto).toBe('Vou concluir a atividade.');
    expect(r.brutas).toHaveLength(1);
    expect(r.invalida).toBe(false);
  });

  it('sem a linha: texto inteiro, nenhuma ação; JSON quebrado é avisado', () => {
    expect(extrairPropostas('Tudo no prazo.').brutas).toHaveLength(0);
    expect(extrairPropostas('Texto\nPROPOR: {acoes: [').invalida).toBe(true);
  });
});

describe('As 6 operações', () => {
  it('concluir atividade: término e início (se faltar) na data; já concluída não', () => {
    const p = validarProposta({ tipo: 'concluir_atividade', projeto: 'p1', atividade: 'a1' }, fonte(), HOJE);
    expect(p.erro).toBeUndefined();
    expect(p.descricao).toContain('Instalação de Rack');
    const g = gravacaoDaProposta(p, fonte(), HOJE);
    expect(g).toEqual({ caminho: 'projetos/p1/atividades/a1', campos: { inicioReal: HOJE, fimReal: HOJE, pctReal: 100 } });
    expect(validarProposta({ tipo: 'concluir_atividade', projeto: 'p1', atividade: 'a3' }, fonte(), HOJE).erro).toMatch(/Já concluída/);
  });

  it('concluir mantém o início que já existe e recusa data futura', () => {
    const p = validarProposta({ tipo: 'concluir_atividade', projeto: 'p1', atividade: 'a2', data: '2026-12-07' }, fonte(), HOJE);
    expect(gravacaoDaProposta(p, fonte(), HOJE)).toEqual({ caminho: 'projetos/p1/atividades/a2', campos: { inicioReal: '2026-12-01', fimReal: '2026-12-07', pctReal: 100 } });
    expect(validarProposta({ tipo: 'concluir_atividade', projeto: 'p1', atividade: 'a1', data: '2026-12-31' }, fonte(), HOJE).erro).toMatch(/até hoje/);
  });

  it('iniciar atividade (só se ainda não iniciada)', () => {
    const p = validarProposta({ tipo: 'iniciar_atividade', projeto: 'p1', atividade: 'a1', data: '2026-12-08' }, fonte(), HOJE);
    expect(gravacaoDaProposta(p, fonte(), HOJE)).toEqual({ caminho: 'projetos/p1/atividades/a1', campos: { inicioReal: '2026-12-08', pctReal: 50 } });
    expect(validarProposta({ tipo: 'iniciar_atividade', projeto: 'p1', atividade: 'a2' }, fonte(), HOJE).erro).toMatch(/já está registrado/);
  });

  it('atribuir responsável: nome cadastrado; ambíguo e desconhecido não', () => {
    const p = validarProposta({ tipo: 'atribuir_responsavel', projeto: 'p1', atividade: 'a1', responsavel: 'gilson' }, fonte(), HOJE);
    expect(gravacaoDaProposta(p, fonte(), HOJE)).toEqual({ caminho: 'projetos/p1/atividades/a1', campos: { resp: 'Gilson Nunes' } });
    expect(validarProposta({ tipo: 'atribuir_responsavel', projeto: 'p1', atividade: 'a1', responsavel: 'Fern' }, fonte(), HOJE).erro).toMatch(/mais de uma pessoa/);
    expect(validarProposta({ tipo: 'atribuir_responsavel', projeto: 'p1', atividade: 'a1', responsavel: 'Fulano Inexistente' }, fonte(), HOJE).erro).toMatch(/não está cadastrado/);
    expect(validarProposta({ tipo: 'atribuir_responsavel', projeto: 'p1', atividade: 'a2', responsavel: 'Fernando Voigt' }, fonte(), HOJE).erro).toMatch(/já é o responsável/);
  });

  it('observação é acrescentada à que já existe', () => {
    const p = validarProposta({ tipo: 'observacao_atividade', projeto: 'p1', atividade: 'a2', texto: 'link ativado' }, fonte(), HOJE);
    expect(gravacaoDaProposta(p, fonte(), HOJE)).toEqual({ caminho: 'projetos/p1/atividades/a2', campos: { obs: 'aguardando link | link ativado' } });
  });

  it('criar ação da carteira com responsável e prazo', () => {
    const p = validarProposta({ tipo: 'criar_acao', projeto: 'p1', texto: 'Agendar vistoria', responsavel: 'Leonardo', prazo: '2026-12-15' }, fonte(), HOJE);
    expect(p.erro).toBeUndefined();
    const g = gravacaoDaProposta(p, fonte(), HOJE) as unknown as { caminho: string; campos: { acoes: Reg[] } };
    expect(g.caminho).toBe('projetos/p1/config/projeto');
    expect(g.campos.acoes).toHaveLength(3);
    expect(g.campos.acoes[2]).toEqual({ t: 'Agendar vistoria', r: 'Leonardo Sauter', d: '2026-12-15' });
  });

  it('concluir ação pelo índice; já realizada não', () => {
    const p = validarProposta({ tipo: 'concluir_acao', projeto: 'p1', acao: 0 }, fonte(), HOJE);
    const g = gravacaoDaProposta(p, fonte(), HOJE) as unknown as { campos: { acoes: Reg[] } };
    expect(g.campos.acoes[0]).toEqual({ t: 'Cobrar o link da operadora', r: 'Leonardo Sauter', d: '2026-12-05', ok: HOJE });
    expect(validarProposta({ tipo: 'concluir_acao', projeto: 'p1', acao: 1 }, fonte(), HOJE).erro).toMatch(/já foi realizada/);
  });

  it('fora da lista, projeto ou atividade inexistente e item que não é da execução', () => {
    expect(validarProposta({ tipo: 'excluir_atividade', projeto: 'p1', atividade: 'a1' }, fonte(), HOJE).erro).toMatch(/não é permitida/);
    expect(validarProposta({ tipo: 'concluir_atividade', projeto: 'px', atividade: 'a1' }, fonte(), HOJE).erro).toMatch(/Projeto/);
    expect(validarProposta({ tipo: 'concluir_atividade', projeto: 'p1', atividade: 'zz' }, fonte(), HOJE).erro).toMatch(/não encontrada/);
    expect(validarProposta({ tipo: 'concluir_atividade', projeto: 'p1', atividade: 's1' }, fonte(), HOJE).erro).toMatch(/não encontrada/);
  });

  it('na confirmação, revalida com os dados atuais', () => {
    const d = dados();
    const p = validarProposta({ tipo: 'concluir_atividade', projeto: 'p1', atividade: 'a1' }, fonte(d), HOJE);
    d.atividades.a1.fimReal = '2026-12-08';   // alguém concluiu pela tela antes
    expect(gravacaoDaProposta(p, fonte(d), HOJE)).toEqual({ erro: expect.stringMatching(/Já concluída/) });
  });

  it('pessoa: igual sem acento/maiúsculas tem prioridade sobre o parecido', () => {
    expect(acharPessoa('implantacao', ['Implantação', 'Implantação 2'])).toEqual({ nome: 'Implantação' });
  });
});

describe('Assistente: propõe e só grava ao confirmar', () => {
  const montarBase = (): { base: BaseImplantacoes; gravados: Array<{ caminho: string; campos: Reg }> } => {
    const d = dados();
    const gravados: Array<{ caminho: string; campos: Reg }> = [];
    const baldes: Record<string, Reg> = {
      raiz: { projetos: { p1: { nome: '11121 - Estacionamento Exemplo' } }, acessoUsuarios: { u1: { nome: 'Gilson Nunes' } } },
      p1: { atividades: d.atividades, config: { projeto: { nome: '11121 - Estacionamento Exemplo', acoes: d.acoes }, stakeholders: {} } }
    };
    const base = {
      balde: (id: string) => baldes[id === 'main' || id === '_root' ? 'raiz' : id] || {},
      doc: (caminho: string) => ({ update: (campos: Reg) => { gravados.push({ caminho, campos }); return Promise.resolve(); } })
    } as unknown as BaseImplantacoes;
    return { base, gravados };
  };

  const dataverse = (texto: string): DataverseService => ({
    analisarLicitacaoIa: () => Promise.resolve({ texto, parada: 'end_turn' }),
    listarRegistros: () => Promise.resolve([])
  } as unknown as DataverseService);

  it('a resposta traz a proposta conferida e nada é gravado', async () => {
    const { base, gravados } = montarBase();
    const ia = new AssistenteImplantacoes(dataverse('Proponho concluir.\nPROPOR: {"acoes":[{"tipo":"concluir_atividade","projeto":"p1","atividade":"a1","data":"2026-12-08"}]}'), base);
    const r = await ia.responderCompleto({ pergunta: 'Feche a instalação de rack do 11121' });
    expect(r.texto).toBe('Proponho concluir.');
    expect(r.propostas).toHaveLength(1);
    expect(r.propostas[0].descricao).toContain('Instalação de Rack');
    expect(gravados).toHaveLength(0);
  });

  it('executar grava com permissão e recusa sem ela', async () => {
    const { base, gravados } = montarBase();
    const ia = new AssistenteImplantacoes(dataverse(''), base);
    const p = validarProposta({ tipo: 'atribuir_responsavel', projeto: 'p1', atividade: 'a1', responsavel: 'Gilson' }, fonte(), HOJE);
    expect(await ia.executarProposta(p, false)).toEqual({ ok: false, mensagem: expect.stringMatching(/não pode editar/) });
    expect(gravados).toHaveLength(0);
    expect((await ia.executarProposta(p, true)).ok).toBe(true);
    expect(gravados).toEqual([{ caminho: 'projetos/p1/atividades/a1', campos: { resp: 'Gilson Nunes' } }]);
  });
});
