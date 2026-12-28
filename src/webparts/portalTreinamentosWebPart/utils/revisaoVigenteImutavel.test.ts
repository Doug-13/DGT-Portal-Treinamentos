import {
  alteraColunaImutavel,
  ehStatusVigente,
  motivoBloqueioRevisaoVigente
} from './revisaoVigenteImutavel';

// Revisão vigente: status e número não mudam mais (só dgt_ativa).

describe('Revisão vigente é imutável', () => {
  it('reconhece Vigente com ou sem acento/maiúsculas', () => {
    expect(ehStatusVigente('Vigente')).toBe(true);
    expect(ehStatusVigente(' vigente ')).toBe(true);
    expect(ehStatusVigente('Em elaboração')).toBe(false);
    expect(ehStatusVigente(undefined)).toBe(false);
  });

  it('bloqueia voltar a vigente para Elaboração, Aprovação ou Cancelada', () => {
    ['Elaboração', 'Aprovação', 'Revisão', 'Cancelada'].forEach(novo => {
      expect(motivoBloqueioRevisaoVigente('Vigente', 'Rev.00', novo)).toMatch(/Rev\.00 já está vigente/);
    });
  });

  it('bloqueia trocar o número (sem status novo) de uma vigente', () => {
    expect(motivoBloqueioRevisaoVigente('Vigente', 'Rev.00')).toMatch(/crie uma nova revisão/);
  });

  it('permite: revisão em andamento, e regravar Vigente na própria vigente', () => {
    expect(motivoBloqueioRevisaoVigente('Elaboração', 'Rev.01', 'Aprovação')).toBe('');
    expect(motivoBloqueioRevisaoVigente('Aprovação', 'Rev.01')).toBe('');
    expect(motivoBloqueioRevisaoVigente('Vigente', 'Rev.00', 'Vigente')).toBe('');
  });

  it('só status e número contam como colunas protegidas', () => {
    expect(alteraColunaImutavel({ dgt_status: 1 })).toBe(true);
    expect(alteraColunaImutavel({ dgt_revisao: 'Rev.01' })).toBe(true);
    expect(alteraColunaImutavel({ dgt_ativa: false })).toBe(false);
    expect(alteraColunaImutavel({ dgt_arquivourl: '' })).toBe(false);
  });
});
