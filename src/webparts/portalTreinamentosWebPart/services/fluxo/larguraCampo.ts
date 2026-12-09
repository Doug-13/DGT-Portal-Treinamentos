import {
  IFluxoCampo,
  LarguraCampo
} from '../../models/Fluxo';

// ------------------------------------------------------------
// LARGURA DOS CAMPOS NA TELA DA ETAPA
//
// A tela usa uma grade de 12 colunas. Cada campo ocupa uma fração da
// linha; quando não cabe mais, o próximo vai para a linha de baixo.
// Ex.: metade + metade = uma linha com dois campos; inteira = sozinho.
//
// Se NENHUM campo do grupo tiver largura definida, a tela continua
// com o layout automático de antes (nada muda nos fluxos existentes).
// ------------------------------------------------------------

// Ordem usada no editor. 'auto' é o primeiro (índice 0 = padrão).
export const LARGURAS_CAMPO: LarguraCampo[] = [
  'auto',
  'inteira',
  'tresQuartos',
  'doisTercos',
  'metade',
  'terco',
  'quarto'
];

export const ROTULO_LARGURA: Record<LarguraCampo, string> = {
  auto: 'Automática',
  inteira: 'Linha inteira',
  tresQuartos: '3/4 da linha',
  doisTercos: '2/3 da linha',
  metade: 'Metade (2 por linha)',
  terco: '1/3 (3 por linha)',
  quarto: '1/4 (4 por linha)'
};

const COLUNAS: Record<Exclude<LarguraCampo, 'auto'>, number> = {
  inteira: 12,
  tresQuartos: 9,
  doisTercos: 8,
  metade: 6,
  terco: 4,
  quarto: 3
};

// Tipos que, no modo automático, sempre ocupam a linha inteira.
export const TIPOS_LARGOS = ['tabela', 'textoLongo', 'avaliacao', 'componente', 'titulo'];

// O grupo usa a grade de 12 colunas quando algum campo tem largura.
export const usaGradeDefinida = (campos: Array<Pick<IFluxoCampo, 'largura'>>): boolean =>
  campos.some(campo => !!campo.largura && campo.largura !== 'auto');

// Quantas das 12 colunas o campo ocupa (quando a grade é definida).
// Campo sem largura: linha inteira para os tipos largos, metade para
// os demais.
export const colunasDoCampo = (campo: Pick<IFluxoCampo, 'largura' | 'tipo'>): number => {
  if (campo.largura && campo.largura !== 'auto') {
    return COLUNAS[campo.largura];
  }
  return TIPOS_LARGOS.indexOf(campo.tipo) >= 0 ? 12 : 6;
};
