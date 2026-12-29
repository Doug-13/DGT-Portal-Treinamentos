import { OPCOES_BOM } from './esquemaBom';

// ============================================================
// TIPO DE PROJETO COM VÁRIAS OPÇÕES (Dados da demanda do B.O.M.)
//
// Na demanda, o tipo de projeto é um texto com as opções marcadas,
// separadas por "; " (ex.: "Aquisição; Locação 60 meses"), na ordem
// das opções. No Dataverse:
//   • dgt_bom_tiposprojeto  → todas as marcadas (texto);
//   • dgt_bom_tipoprojeto   → só a PRIMEIRA (coluna de escolha antiga,
//                             mantida para relatórios e integrações).
// ============================================================

const ORDEM = (): string[] => Object.keys(OPCOES_BOM.tipoProjeto);

export const lerTiposProjeto = (texto: string | undefined): string[] =>
  (texto || '').split(';').map(item => item.trim()).filter((item, indice, lista) => !!item && lista.indexOf(item) === indice);

export const juntarTiposProjeto = (tipos: string[]): string => {
  const ordem = ORDEM();
  return tipos
    .filter((item, indice) => !!item && tipos.indexOf(item) === indice)
    .sort((a, b) => (ordem.indexOf(a) < 0 ? 999 : ordem.indexOf(a)) - (ordem.indexOf(b) < 0 ? 999 : ordem.indexOf(b)))
    .join('; ');
};

export const alternarTipoProjeto = (texto: string | undefined, opcao: string): string => {
  const atuais = lerTiposProjeto(texto);
  return juntarTiposProjeto(atuais.indexOf(opcao) >= 0 ? atuais.filter(item => item !== opcao) : atuais.concat([opcao]));
};

export const primeiroTipoProjeto = (texto: string | undefined): string => lerTiposProjeto(texto)[0] || '';

// Valor para o fluxo: uma opção = texto simples (vale para Lista e para
// Lista de várias opções); várias = lista JSON (Lista de várias opções).
export const tipoProjetoParaFluxo = (texto: string | undefined): string => {
  const tipos = lerTiposProjeto(texto);
  return tipos.length > 1 ? JSON.stringify(tipos) : (tipos[0] || '');
};
