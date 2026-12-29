// ============================================================
// FLAG (caixa de marcação)
//
// Campo de marcar/desmarcar. Grava o mesmo valor do Sim/Não ("sim" ou
// "nao"), então vale em regras de exibição, decisões, scripts,
// subprocesso e relatórios exatamente como um Sim/Não. Só a tela muda:
// uma caixa de marcação em vez de duas opções.
//
//   • desmarcada = "nao" (gravado ao concluir a etapa);
//   • obrigatória = precisa estar MARCADA (ex.: "Li e concordo").
// ============================================================

// Tipos com valor "sim"/"nao".
export const ehSimNao = (tipo: string | undefined): boolean =>
  tipo === 'simNao' || tipo === 'flag';

export const ehFlag = (tipo: string | undefined): boolean => tipo === 'flag';

// Valor da flag para a tela e para as regras: vazio conta como desmarcada.
export const valorFlag = (valor: string | undefined): 'sim' | 'nao' =>
  (valor || '').trim().toLowerCase() === 'sim' ? 'sim' : 'nao';
