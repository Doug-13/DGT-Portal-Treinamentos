import { DataverseService } from '../DataverseService';

import {
  CAMPO_OPORTUNIDADE_CIGAM,
  IResultadoScript
} from '../fluxo/scriptFluxo';

// ============================================================
// OPORTUNIDADE NO CIGAM (tarefa nativa "Criar oportunidade no CIGAM")
//
// O portal NÃO fala com o CIGAM: chama a Custom API
// dgt_CriarOportunidadeCigam. O plugin lê os valores GRAVADOS do
// registro (cigamCliente, cigamContato, cigamRepresentante… vindos do
// CRM), faz o login com a senha guardada em Integrações ›
// CIGAM-OPORTUNIDADE e cria a oportunidade. Nenhuma credencial passa
// pelo navegador. Não cria duas vezes (o plugin devolve o número já
// criado para o mesmo registro).
// ============================================================

export const API_OPORTUNIDADE_CIGAM = 'dgt_CriarOportunidadeCigam';

export interface IParametrosOportunidadeCigam {
  usuario: string;
  situacao: string;
  unidadeNegocio: string;
  eventoGerador: string;
}

export const criarOportunidadeCigam = async (
  dataverse: DataverseService,
  registroId: string,
  parametros: Record<string, string>,
  valores: Record<string, string>
): Promise<IResultadoScript> => {
  const log: string[] = [];
  const atual = String(valores[CAMPO_OPORTUNIDADE_CIGAM] || '').trim();
  if (atual) {
    return { valores: {}, erros: [], mensagem: `oportunidade ${atual} já criada no CIGAM; nada foi reenviado.`, log };
  }
  const p = (chave: string, padrao: string): string => String(parametros[chave] || padrao).trim();
  const entrada: IParametrosOportunidadeCigam = {
    usuario: p('usuario', ''),
    situacao: p('situacao', 'EA').toUpperCase(),
    unidadeNegocio: p('unidadeNegocio', '001'),
    eventoGerador: p('eventoGerador', 'LEAD').toUpperCase()
  };
  try {
    const r = await dataverse.chamarCustomApiJson(API_OPORTUNIDADE_CIGAM, {
      registroId: String(registroId || '').replace(/[{}]/g, ''),
      ...entrada
    });
    if (!r || Object.keys(r).length === 0) {
      return {
        valores: {},
        erros: [`a Custom API ${API_OPORTUNIDADE_CIGAM} respondeu vazio: o passo do plugin CriarOportunidadeCigamPlugin não está registrado ou está desativado. Nada foi criado no CIGAM.`],
        log
      };
    }
    const codigo = String(r.codigo || '').trim();
    if (r.ok !== true || !codigo) {
      return { valores: {}, erros: [String(r.mensagem || 'o CIGAM não devolveu o número da oportunidade.')], log };
    }
    return { valores: { [CAMPO_OPORTUNIDADE_CIGAM]: codigo }, erros: [], mensagem: String(r.mensagem || `oportunidade ${codigo} criada no CIGAM`), log };
  } catch (erro) {
    const texto = erro instanceof Error ? erro.message : String(erro);
    if (/dgt_CriarOportunidadeCigam/i.test(texto) && /not found|não encontrad|Resource not found|404/i.test(texto)) {
      return { valores: {}, erros: ['a integração da oportunidade com o CIGAM ainda não foi instalada (DGT_Portal_OportunidadeCigam.ps1).'], log };
    }
    return { valores: {}, erros: [texto], log };
  }
};
