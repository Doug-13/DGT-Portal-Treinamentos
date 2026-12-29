import {
  alternarTipoProjeto,
  juntarTiposProjeto,
  lerTiposProjeto,
  primeiroTipoProjeto,
  tipoProjetoParaFluxo
} from './tiposProjeto';

// Tipo de projeto da demanda com várias opções ("A; B").

describe('Tipo de projeto com várias opções', () => {
  it('marca e desmarca mantendo a ordem das opções', () => {
    const um = alternarTipoProjeto('', 'Locação 60 meses');
    const dois = alternarTipoProjeto(um, 'Aquisição');
    expect(dois).toBe('Aquisição; Locação 60 meses');
    expect(alternarTipoProjeto(dois, 'Aquisição')).toBe('Locação 60 meses');
    expect(lerTiposProjeto(dois)).toEqual(['Aquisição', 'Locação 60 meses']);
    expect(primeiroTipoProjeto(dois)).toBe('Aquisição');
    expect(juntarTiposProjeto(['Locação 12 meses', 'Aquisição', 'Aquisição'])).toBe('Aquisição; Locação 12 meses');
  });

  it('valor antigo (uma opção) continua igual', () => {
    expect(lerTiposProjeto('Locação 12 meses')).toEqual(['Locação 12 meses']);
    expect(tipoProjetoParaFluxo('Locação 12 meses')).toBe('Locação 12 meses');
  });

  it('para o fluxo: várias opções viram lista JSON', () => {
    expect(tipoProjetoParaFluxo('Aquisição; Locação 60 meses')).toBe('["Aquisição","Locação 60 meses"]');
    expect(tipoProjetoParaFluxo('')).toBe('');
  });
});
