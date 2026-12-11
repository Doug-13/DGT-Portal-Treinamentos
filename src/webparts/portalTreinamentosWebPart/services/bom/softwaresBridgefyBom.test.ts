import {
  ISoftwareCatalogo,
  aplicarSoftwaresBridgefy,
  restaurarSoftwaresBridgefyPadrao,
  softwaresBridgefyPadrao
} from './catalogoSoftwares';

import {
  ORIGENS_SOFTWARES_BRIDGEFY,
  PLANO_DATA_EXISTENTE,
  itensSoftwaresBridgefy,
  normalizarSoftwaresBridgefy,
  opcoesBridgefy,
  softwaresBridgefyVazio
} from './softwaresBridgefyBom';

import {
  ISelecaoKit,
  montarBom,
  normalizarSelecao,
  novoPonto,
  softwaresPadrao
} from './montadorBom';

const porRef = (ref: string, lista: ISoftwareCatalogo[] = softwaresBridgefyPadrao()): ISoftwareCatalogo =>
  lista.filter(s => s.referencia === ref)[0];

afterEach(() => restaurarSoftwaresBridgefyPadrao());

describe('softwaresBridgefyBom — opções', () => {

  it('Data: 3 pacotes (start + mensal), 16 adicionais; GO: despacho e 7 portes', () => {
    const o = opcoesBridgefy();
    expect(o.pacotesData.map(p => [p.referencia, p.nome, p.mensal && p.mensal.referencia, p.selecionavel])).toEqual([
      ['BD01', 'Basic', 'BD01-M', true],
      ['BD02', 'Business', 'BD02-M', true],
      ['BD03', 'Enterprise', 'BD03-M', true]
    ]);
    expect(o.adicionaisData).toHaveLength(16);
    expect(o.despacho && o.despacho.referencia).toBe('APP01-M');
    expect(o.portesElaSegura).toHaveLength(7);
  });

  it('Ela Segura indisponível enquanto nenhum porte tiver código', () => {
    expect(opcoesBridgefy().elaSeguraDisponivel).toBe(false);
    const lista = softwaresBridgefyPadrao().map(s => (s.referencia === 'Porte III' ? { ...s, codigoCigam: '9999999999', status: 'ok' as const, pendencia: null } : s));
    expect(opcoesBridgefy(lista).elaSeguraDisponivel).toBe(true);
  });

  it('desativado não aparece nas opções', () => {
    const lista = softwaresBridgefyPadrao().map(s => (s.referencia === 'BD04' ? { ...s, ativo: false } : s));
    expect(opcoesBridgefy(lista).adicionaisData.map(a => a.referencia)).not.toContain('BD04');
  });
});

describe('softwaresBridgefyBom — itens', () => {

  it('nada marcado: nenhum item, nenhum alerta', () => {
    expect(itensSoftwaresBridgefy(softwaresBridgefyVazio())).toEqual({ itens: [], alertas: [] });
    expect(itensSoftwaresBridgefy(undefined)).toEqual({ itens: [], alertas: [] });
  });

  it('Data com pacote Business: start e mensal, 1 de cada, com o código como texto', () => {
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: 'BD02' });
    expect(r.itens).toEqual([
      { codigo: '3300990023', descricao: 'Licença BD02 — Business (start)', quantidade: 1 },
      { codigo: '3300990039', descricao: 'Licença BD02-M — Business (mensal)', quantidade: 1 }
    ]);
    expect(r.alertas.filter(a => a.nivel === 'erro')).toEqual([]);
  });

  it('Data sem pacote: erro (bloqueia concluir)', () => {
    const r = itensSoftwaresBridgefy({ data: true });
    expect(r.alertas.some(a => a.nivel === 'erro' && /Escolha o pacote/.test(a.mensagem))).toBe(true);
  });

  it('Data com plano ativo: só os adicionais, com a quantidade informada; pendência vira aviso', () => {
    const bd05 = porRef('BD05');
    const bd14 = porRef('BD14');
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: PLANO_DATA_EXISTENTE, dataAdicionais: { [bd05.chave]: 2, [bd14.chave]: 40 } });
    expect(r.itens).toEqual([
      { codigo: '6200050038', descricao: 'Aba com 4 indicadores', quantidade: 2 },
      { codigo: '6200050051', descricao: 'Infraestrutura Cloud', quantidade: 40 }
    ]);
    expect(r.alertas).toEqual([
      { nivel: 'aviso', origem: 'Bridgefy Data', mensagem: `Infraestrutura Cloud: ${bd14.pendencia}` }
    ]);
  });

  it('os 4 BD12 são escolhidos separadamente', () => {
    const bd12 = softwaresBridgefyPadrao().filter(s => s.referencia === 'BD12');
    const adicionais: Record<string, number> = {};
    bd12.forEach((s, i) => { adicionais[s.chave] = i + 1; });
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: PLANO_DATA_EXISTENTE, dataAdicionais: adicionais });
    expect(r.itens.map(i => [i.codigo, i.quantidade])).toEqual([
      ['6200050043', 1], ['6200050044', 2], ['6200050046', 3], ['6200050049', 4]
    ]);
    // A pendência de cada BD12 é avisada uma vez por item.
    expect(r.alertas.filter(a => a.nivel === 'aviso')).toHaveLength(4);
  });

  it('plano ativo sem adicional: aviso', () => {
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: PLANO_DATA_EXISTENTE });
    expect(r.itens).toEqual([]);
    expect(r.alertas.some(a => a.nivel === 'aviso' && /pelo menos um adicional/.test(a.mensagem))).toBe(true);
  });

  it('GO: app de despacho × usuários, com a pendência do APP01-M como aviso', () => {
    const r = itensSoftwaresBridgefy({ go: true, goUsuariosDespacho: 15 });
    expect(r.itens).toEqual([{ codigo: '3300990048', descricao: 'App de despacho por usuário (mensal)', quantidade: 15 }]);
    expect(r.alertas.filter(a => a.nivel === 'erro')).toEqual([]);
    expect(r.alertas.some(a => /SAFEWAY/.test(a.mensagem))).toBe(true);
  });

  it('R4: Ela Segura sem código nunca entra no B.O.M. (erro)', () => {
    const porte = porRef('Porte II');
    const r = itensSoftwaresBridgefy({ go: true, elaSegura: true, elaSeguraPorte: porte.chave });
    expect(r.itens).toEqual([]);
    expect(r.alertas.some(a => a.nivel === 'erro' && a.origem === 'Bridgefy Ela Segura' && /aguardando código/.test(a.mensagem))).toBe(true);
  });

  it('Ela Segura com código (depois do cadastro, só dado): 1 licença do porte', () => {
    const lista = softwaresBridgefyPadrao().map(s => (s.referencia === 'Porte II' ? { ...s, codigoCigam: '1234567890', status: 'ok' as const, pendencia: null } : s));
    aplicarSoftwaresBridgefy(lista);
    const r = itensSoftwaresBridgefy({ go: true, elaSegura: true, elaSeguraPorte: porRef('Porte II', lista).chave });
    expect(r.itens).toEqual([{ codigo: '1234567890', descricao: 'Bridgefy Ela Segura — Porte II (20.001 a 50.000 hab.)', quantidade: 1 }]);
    expect(r.alertas.filter(a => a.nivel === 'erro')).toEqual([]);
  });

  it('Ela Segura sem porte: erro; Ela Segura sem GO: ignorado', () => {
    expect(itensSoftwaresBridgefy({ go: true, elaSegura: true }).alertas.some(a => a.nivel === 'erro' && /porte/.test(a.mensagem))).toBe(true);
    expect(itensSoftwaresBridgefy({ go: false, elaSegura: true, elaSeguraPorte: porRef('Porte I').chave })).toEqual({ itens: [], alertas: [] });
  });

  it('desmarcar a solução ignora o que estava preenchido nela', () => {
    expect(itensSoftwaresBridgefy({ data: false, dataPacote: 'BD01', go: false, goUsuariosDespacho: 10 })).toEqual({ itens: [], alertas: [] });
  });

  it('adicional desativado depois de escolhido: erro, não entra', () => {
    const lista = softwaresBridgefyPadrao().map(s => (s.referencia === 'BD04' ? { ...s, ativo: false } : s));
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: PLANO_DATA_EXISTENTE, dataAdicionais: { [porRef('BD04').chave]: 1 } }, lista);
    expect(r.itens).toEqual([]);
    expect(r.alertas.some(a => a.nivel === 'erro' && /desativado/.test(a.mensagem))).toBe(true);
  });

  it('adicional com chave que não existe mais: erro (bloqueia concluir)', () => {
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: PLANO_DATA_EXISTENTE, dataAdicionais: { 'software:data:bd99': 3 } });
    expect(r.itens).toEqual([]);
    expect(r.alertas.some(a => a.nivel === 'erro' && /não está mais no catálogo/.test(a.mensagem))).toBe(true);
  });

  it('BD12 ganhou sufixo depois de gravada a seleção: acha pelo código CIGAM da chave antiga', () => {
    const lista = softwaresBridgefyPadrao().map(s => (s.codigoCigam === '6200050046' ? { ...s, referencia: 'BD12-C', chave: 'software:data:bd12-c' } : s));
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: PLANO_DATA_EXISTENTE, dataAdicionais: { 'software:data:bd12:6200050046': 40 } }, lista);
    expect(r.itens).toEqual([{ codigo: '6200050046', descricao: 'Desenvolvimento de pipeline de coleta e tratamento de dados', quantidade: 40 }]);
    expect(r.alertas.filter(a => a.nivel === 'erro')).toEqual([]);
  });

  it('status diferente de ok sem texto de pendência também gera aviso', () => {
    const lista = softwaresBridgefyPadrao().map(s => (s.referencia === 'BD04' ? { ...s, status: 'corrigir_descricao_cigam' as const, pendencia: null } : s));
    const r = itensSoftwaresBridgefy({ data: true, dataPacote: PLANO_DATA_EXISTENTE, dataAdicionais: { [porRef('BD04').chave]: 1 } }, lista);
    expect(r.alertas).toEqual([{ nivel: 'aviso', origem: 'Bridgefy Data', mensagem: 'Pack com 2 indicadores: Corrigir descrição no CIGAM' }]);
  });

  it('pacote bloqueado diz o motivo (mensal fora do catálogo)', () => {
    const lista = softwaresBridgefyPadrao().filter(s => s.referencia !== 'BD03-M');
    const bd03 = opcoesBridgefy(lista).pacotesData.filter(p => p.referencia === 'BD03')[0];
    expect(bd03.selecionavel).toBe(false);
    expect(bd03.motivoBloqueio).toMatch(/BD03-M/);
  });

  it('origens dos alertas são só as do bloco (não colidem com pontos "Bridgefy Box 1")', () => {
    const r = itensSoftwaresBridgefy({ data: true, go: true, elaSegura: true });
    r.alertas.forEach(a => expect(ORIGENS_SOFTWARES_BRIDGEFY).toContain(a.origem));
    expect(ORIGENS_SOFTWARES_BRIDGEFY).not.toContain('Bridgefy Box 1');
  });

  it('normaliza quantidades inválidas e tira o Ela Segura sem GO', () => {
    expect(normalizarSoftwaresBridgefy({ go: false, elaSegura: true, goUsuariosDespacho: -3, dataAdicionais: { a: 2.7, b: -1, c: 0 } })).toEqual({
      ...softwaresBridgefyVazio(),
      dataAdicionais: { a: 2 }
    });
  });
});

describe('montarBom — softwares Bridgefy do projeto', () => {

  const selecao = (bridgefy: Partial<ReturnType<typeof softwaresBridgefyVazio>>): ISelecaoKit => ({
    versao: 1,
    pontos: [{ ...novoPonto('torre', 1), camerasVideo: 2 }],
    softwares: { ...softwaresPadrao(), bridgefy: { ...softwaresBridgefyVazio(), ...bridgefy } }
  });

  it('itens entram em "Softwares do projeto" e na lista consolidada', () => {
    const r = montarBom(selecao({ data: true, dataPacote: 'BD01', go: true, goUsuariosDespacho: 5 }));
    const grupo = r.porPonto.filter(g => g.ponto.id === 'softwares')[0];
    expect(grupo.itens.map(i => [i.codigo, i.quantidade, i.categoria, i.origem])).toEqual([
      ['3300990022', 1, 'Licença', 'Softwares do projeto'],
      ['3300990038', 1, 'Licença', 'Softwares do projeto'],
      ['3300990048', 5, 'Licença', 'Softwares do projeto']
    ]);
    expect(r.itens.filter(i => i.codigo === '3300990048')[0].quantidade).toBe(5);
    expect(r.itens.some(i => i.pendente && /Bridgefy|Licença BD/.test(i.descricao))).toBe(false);
  });

  it('Ela Segura sem código gera erro no B.O.M. e nenhum item', () => {
    const r = montarBom(selecao({ go: true, elaSegura: true, elaSeguraPorte: porRef('Porte I').chave }));
    expect(r.itens.some(i => /Ela Segura/.test(i.descricao))).toBe(false);
    expect(r.alertas.some(a => a.nivel === 'erro' && a.origem === 'Bridgefy Ela Segura')).toBe(true);
  });

  it('seleção gravada antes do bloco continua montando igual (sem softwares Bridgefy)', () => {
    const antiga = { versao: 1, pontos: [{ ...novoPonto('torre', 1), camerasVideo: 2 }], softwares: { vms: 'safeCity' } } as unknown as ISelecaoKit;
    const n = normalizarSelecao(antiga);
    expect(n.softwares.bridgefy).toEqual(softwaresBridgefyVazio());
    expect(montarBom(antiga).porPonto.some(g => g.ponto.id === 'softwares')).toBe(false);
  });
});
