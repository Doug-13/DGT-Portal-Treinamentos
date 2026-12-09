import {
  assuntoDoEmail,
  avisadoNoTerminoAtual,
  dataPrevistaDoAviso,
  destinatariosPorEsfera,
  motivoDaFila,
  precisaDeAviso,
  terminoDoMotivo
} from './avisoVencimento';

import {
  dadosDaClassificacao
} from './regrasContratos';

import {
  IContrato
} from './modeloContratos';

import {
  HOJE,
  contrato,
  fixtureCt01
} from './fixtureContratos.test-util';

// ============================================================
// CONTRATOS — aviso D-70 (regra do fluxo "DGT - Contratos - Aviso
// D-70", escrita aqui para ficar testada). Dados fictícios.
// ============================================================

// O que o fluxo faz depois de gravar a fila.
const marcarAvisado = (c: IContrato): IContrato => ({ ...c, avisoEm: '2026-12-08T10:00:00Z', avisoTermino: c.dataTermino });

const porCodigo = (lista: IContrato[], codigo: string): IContrato => lista.filter(c => c.codigo === codigo)[0];

describe('CT-01 — quem recebe aviso em 08/12/2026', () => {
  const todos = fixtureCt01();

  it('os 5 com esfera e término em até 70 dias (inclui vencidos)', () => {
    expect(todos.filter(c => precisaDeAviso(c, HOJE)).map(c => c.codigo))
      .toEqual(['EME27325', '210726', '039/2020', '01.2021', '01/2021']);
  });

  it('não avisa quem está a mais de 70 dias', () => {
    expect(precisaDeAviso(porCodigo(todos, '263/2022'), HOJE)).toBe(false);
    expect(precisaDeAviso(porCodigo(todos, '002/2023'), HOJE)).toBe(false);
  });

  it('não avisa os 4 sem esfera até a classificação', () => {
    ['2022500', '04951-22', '152921', '20210104'].forEach(codigo =>
      expect(precisaDeAviso(porCodigo(todos, codigo), HOJE)).toBe(false));
  });

  it('não avisa renovação automática, > 180 dias nem prazo indeterminado', () => {
    ['562023L', '10672024', 'LOC FRT'].forEach(codigo =>
      expect(precisaDeAviso(porCodigo(todos, codigo), HOJE)).toBe(false));
  });
});

describe('CT-04 e CT-05 — destinatários (papéis, sem e-mails)', () => {
  it('Público: as 2 responsáveis', () => {
    expect(destinatariosPorEsfera('Público')).toEqual(['publico1', 'publico2']);
  });

  it('Privado: a responsável pelos privados', () => {
    expect(destinatariosPorEsfera('Privado')).toEqual(['privado']);
  });

  it('Sem esfera: ninguém', () => {
    expect(destinatariosPorEsfera('Sem esfera')).toEqual([]);
  });

  it('motivo da fila por contrato e término', () => {
    expect(motivoDaFila('039/2020', '2027-01-01')).toBe('contrato-venc:039/2020:2027-01-01');
    expect(motivoDaFila(' 01.2021 ', '2027-02-09T00:00:00Z')).toBe('contrato-venc:01.2021:2027-02-09');
    expect(terminoDoMotivo('contrato-venc:039/2020:2027-01-01')).toBe('2027-01-01');
    expect(terminoDoMotivo('outro')).toBe('');
  });

  it('assunto do e-mail', () => {
    const c = contrato('039/2020', '10', '000015', '2020-07-02', '2027-01-01', 0, { contratanteNome: 'Prefeitura Exemplo' });
    expect(assuntoDoEmail(c)).toBe('Contrato 039/2020 — Prefeitura Exemplo vence em 01/01/2027');
  });
});

describe('CT-06 — fluxo roda duas vezes no mesmo dia', () => {
  it('depois de gravar dgt_avisotermino, não avisa de novo', () => {
    const c = contrato('039/2020', '10', '000015', '2020-07-02', '2027-01-01', 0);
    expect(precisaDeAviso(c, HOJE)).toBe(true);
    const avisado = marcarAvisado(c);
    expect(avisadoNoTerminoAtual(avisado)).toBe(true);
    expect(precisaDeAviso(avisado, HOJE)).toBe(false);
  });
});

describe('CT-07 — término alterado no CIGAM (aditivo)', () => {
  const avisado = marcarAvisado(contrato('01.2021', '10', '000015', '2021-01-20', '2027-02-09', 0));

  it('novo término a mais de 70 dias: ainda sem aviso', () => {
    const aditivo = { ...avisado, dataTermino: '2028-02-09' };
    expect(precisaDeAviso(aditivo, HOJE)).toBe(false);
  });

  it('novo término chega a 70 dias: novo aviso', () => {
    const aditivo = { ...avisado, dataTermino: '2028-02-09' };
    expect(precisaDeAviso(aditivo, new Date(2027, 10, 30))).toBe(false);   // 71 dias
    expect(precisaDeAviso(aditivo, new Date(2027, 11, 1))).toBe(true);     // 70 dias
  });
});

describe('CT-09 — pendência resolvida como Público', () => {
  it('o aviso sai na execução seguinte', () => {
    const c = porCodigo(fixtureCt01(), '152921');
    expect(precisaDeAviso(c, HOJE)).toBe(false);
    const classificado: IContrato = { ...c, ...dadosDaClassificacao(c.tipoEmpresaCigam, 'Público') };
    expect(classificado.esfera).toBe('Público');
    expect(precisaDeAviso(classificado, HOJE)).toBe(true);
    expect(destinatariosPorEsfera(classificado.esfera)).toEqual(['publico1', 'publico2']);
  });
});

describe('Data prevista do aviso', () => {
  it('término − 70 dias quando ainda não chegou', () => {
    expect(dataPrevistaDoAviso('2027-03-31', HOJE)).toEqual({ quando: 'data', data: '2027-01-20' });
  });

  it('já passou (ou é hoje): na próxima execução', () => {
    expect(dataPrevistaDoAviso('2027-01-01', HOJE)).toEqual({ quando: 'proxima' });
    expect(dataPrevistaDoAviso('2027-02-16', HOJE)).toEqual({ quando: 'proxima' });   // 70 dias = hoje
  });
});
