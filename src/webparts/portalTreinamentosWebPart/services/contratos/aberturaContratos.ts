// ============================================================
// CONTRATOS — ABRIR UMA ABA OU UM CONTRATO
//
// O link direto ?pagina=contratos&contrato=<código> (e-mail do aviso
// D-70) e o aviso no canto da tela ("contratos sem esfera") pedem para
// a página Contratos abrir um contrato ou a aba Pendências. O pedido
// fica guardado aqui até a página consumir (mesmo padrão de
// services/ambientes/aberturaRegistro.ts). Se a página já estiver
// aberta, o evento avisa na hora.
// ============================================================

export type AbaContratos = 'vencendo' | 'pendencias' | 'todos';

export interface IPedidoAberturaContratos {
  aba?: AbaContratos;
  contrato?: string;   // código do contrato
}

export const EVENTO_ABERTURA_CONTRATOS = 'dgt-contratos-abrir';

let pedido: IPedidoAberturaContratos | undefined;

export const solicitarAberturaContratos = (novo: IPedidoAberturaContratos): void => {
  pedido = { aba: novo.aba, contrato: novo.contrato ? String(novo.contrato).trim() : undefined };
  try {
    window.dispatchEvent(new Event(EVENTO_ABERTURA_CONTRATOS));
  } catch {
    // Navegador antigo: a página consome ao montar.
  }
};

// Devolve o pedido (e esquece).
export const consumirAberturaContratos = (): IPedidoAberturaContratos | undefined => {
  const atual = pedido;
  pedido = undefined;
  return atual;
};
