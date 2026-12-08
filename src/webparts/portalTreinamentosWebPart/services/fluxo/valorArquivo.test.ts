import { formatarValorArquivo, gravarValorArquivo, lerValorArquivo } from './valorArquivo';

describe('valorArquivo', () => {
  it('grava e lê o arquivo do campo', () => {
    const texto = gravarValorArquivo({ nome: 'Diagnóstico.docx', caminho: '/sites/p/Shared Documents/a/Diagnóstico.docx', url: 'https://x/Diagnóstico.docx?web=1' });
    expect(lerValorArquivo(texto)).toEqual({ nome: 'Diagnóstico.docx', caminho: '/sites/p/Shared Documents/a/Diagnóstico.docx', url: 'https://x/Diagnóstico.docx?web=1' });
    expect(formatarValorArquivo(texto)).toBe('Diagnóstico.docx');
  });

  it('ignora vazio e texto livre', () => {
    expect(lerValorArquivo('')).toBeUndefined();
    expect(lerValorArquivo('qualquer texto')).toBeUndefined();
    expect(gravarValorArquivo(undefined)).toBe('');
  });
});
