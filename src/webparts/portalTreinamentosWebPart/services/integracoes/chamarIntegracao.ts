import { DataverseService } from '../DataverseService';

import {
  IPedidoIntegracaoScript
} from '../../components/fluxo/executarScriptIsolado';

// ============================================================
// DGT.integracao (tarefa "Executar script" de um AMBIENTE)
//
// O portal NÃO fala com o sistema de fora: chama a Custom API
// dgt_ChamarIntegracao. O plugin confere que a tarefa do fluxo deste
// registro libera a integração, lê o endereço e o segredo em
// Integrações (coluna protegida) e faz a chamada. Nenhuma credencial
// passa pelo navegador.
//
// O registro e a tarefa são SEMPRE os da tela (nunca vêm do script).
// Resposta para o script: { ok, status, dados, texto, mensagem }.
// ============================================================

export const API_CHAMAR_INTEGRACAO = 'dgt_ChamarIntegracao';

export interface IRespostaIntegracao {
  ok: boolean;
  status: number;
  dados: unknown;
  texto: string;
  mensagem: string;
}

export const chamarIntegracaoDoScript = async (
  dataverse: Pick<DataverseService, 'chamarCustomApiJson'>,
  alvo: { registroId: string; elementoId: string },
  pedido: IPedidoIntegracaoScript
): Promise<IRespostaIntegracao> => {

  let r: Record<string, unknown>;
  try {
    r = await dataverse.chamarCustomApiJson(API_CHAMAR_INTEGRACAO, {
      integracao: pedido.nome,
      registroId: String(alvo.registroId || '').replace(/[{}]/g, ''),
      elementoId: alvo.elementoId,
      metodo: pedido.metodo || 'POST',
      caminho: pedido.caminho || '',
      corpo: pedido.corpo === undefined ? {} : pedido.corpo
    });
  } catch (erro) {
    const texto = erro instanceof Error ? erro.message : String(erro);
    if (/dgt_ChamarIntegracao/i.test(texto) && /not found|não encontrad|Resource not found|404/i.test(texto)) {
      throw new Error('a chamada de integrações pelo script ainda não foi instalada no Dataverse (instalar-chamar-integracao.ps1).');
    }
    throw new Error(texto);
  }

  if (!r || Object.keys(r).length === 0) {
    throw new Error(`a Custom API ${API_CHAMAR_INTEGRACAO} respondeu vazio: o passo do plugin ChamarIntegracaoPlugin não está registrado ou está desativado. Nada foi enviado.`);
  }

  return {
    ok: r.ok === true,
    status: Number(r.status || 0),
    dados: r.dados === undefined ? null : r.dados,
    texto: String(r.texto || ''),
    mensagem: String(r.mensagem || '')
  };
};
