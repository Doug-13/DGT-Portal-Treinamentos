import {
  DataverseService
} from '../DataverseService';

import {
  IContextoAcesso
} from '../AutorizacaoService';

import {
  IAmbiente
} from '../../models/Ambiente';

import {
  AmbienteService
} from '../ambientes/AmbienteService';

import {
  AmbienteFluxoService
} from '../ambientes/AmbienteFluxoService';

import {
  IRotaEntrada,
  mapearValores,
  montarTextoEntrada
} from './conectorIntegracao';

// ============================================================
// RECEBIMENTOS DAS INTEGRAÇÕES (entradas do conector)
//
// Um sistema de fora (ex.: o CRM) grava um pacote em
// dgt_integracaoentrada. Quando alguém com o ambiente de destino
// liberado está com o portal aberto, este serviço:
//   1. pede à Custom API dgt_ProcessarEntradaIntegracao (roda como
//      SYSTEM) os recebimentos pendentes desses ambientes — a API
//      reserva cada um (ninguém mais pega o mesmo) e devolve as regras
//      da entrada, sem nada da configuração secreta;
//   2. cria o registro no ambiente, com o solicitante e a área da regra;
//   3. inicia o fluxo com os campos já preenchidos;
//   4. devolve o resultado à API (processado / erro).
// Entrada do tipo "avancar": em vez de criar, acha o registro em
// andamento pelo campo "buscarPor" (= id de origem) e conclui a etapa de
// espera ("etapa"/"botao"), gravando os campos recebidos. Registro em
// outra etapa → "ignorado", com o motivo.
// Nada é apagado: o recebimento guarda o resultado e o registro criado.
// ============================================================

export const API_PROCESSAR_ENTRADA = 'dgt_ProcessarEntradaIntegracao';

export interface IEntradaReservada {
  entradaId: string;
  integracao: string;
  idExterno: string;
  rota: IRotaEntrada;
  dados: Record<string, unknown>;
}

export interface IResumoProcessamento {
  processados: Array<{ integracao: string; codigo: string; ambiente: string }>;
  erros: Array<{ integracao: string; idExterno: string; mensagem: string }>;
}

const guid = (valor?: string): string =>
  String(valor || '').replace(/[{}]/g, '').trim().toLowerCase();

const mensagem = (erro: unknown): string =>
  (erro instanceof Error ? erro.message : String(erro)).substring(0, 1500);

const aspas = (valor: string): string => valor.replace(/'/g, "''");

// Evita repetir a consulta a cada troca de página.
const INTERVALO_MS = 3 * 60 * 1000;

// Texto do histórico para os avisos conhecidos (os demais: 'Aviso "<chave>" recebido').
const ROTULOS_AVISO: Record<string, string> = {
  'deip-enviada': 'DEIP enviada pelo vendedor para a avaliação da Arquitetura',
  'apresentacao-concluida': 'Apresentação de Soluções concluída no CRM'
};

// Ações de entrada que ESTE portal sabe executar. O servidor só entrega a
// cada portal as entradas que ele entende (portal antigo não recebe "avancar").
export const RECURSOS_ENTRADA = ['criar', 'avancar'];
let ultimaExecucao = 0;
let emExecucao = false;

export class IntegracaoEntradaService {

  constructor(private readonly dataverse: DataverseService) { }

  // Processa os pendentes dos ambientes liberados ao usuário.
  // forcar = ignora o intervalo (ex.: botão "Processar agora").
  public processarPendentes(
    contexto: IContextoAcesso,
    ambientesLiberados: IAmbiente[],
    forcar = false
  ): Promise<IResumoProcessamento> {
    if (emExecucao || ambientesLiberados.length === 0 || (!forcar && Date.now() - ultimaExecucao < INTERVALO_MS)) {
      return Promise.resolve({ processados: [], erros: [] });
    }

    emExecucao = true;
    ultimaExecucao = Date.now();

    return this.executar(contexto, ambientesLiberados).then(
      resumo => { emExecucao = false; return resumo; },
      falha => { emExecucao = false; throw falha; }
    );
  }

  private async executar(
    contexto: IContextoAcesso,
    ambientesLiberados: IAmbiente[]
  ): Promise<IResumoProcessamento> {
    const resumo: IResumoProcessamento = { processados: [], erros: [] };

    try {
      const reservados = await this.reservar(ambientesLiberados.map(item => item.chave));

      for (const entrada of reservados) {
        const ambiente = ambientesLiberados.filter(item => item.chave === entrada.rota.ambiente)[0];
        try {
          if (!ambiente) {
            throw new Error(`O ambiente "${entrada.rota.ambiente}" não está liberado para quem processou.`);
          }
          const acao = String(entrada.rota.acao || 'criar');
          if (RECURSOS_ENTRADA.indexOf(acao) < 0) {
            throw new Error(`Entrada "${entrada.rota.chave}" com ação "${acao}", que este portal não conhece: atualize o portal.`);
          }
          const criado = acao === 'avancar'
            ? await this.avancarUma(entrada, ambiente, contexto)
            : await this.processarUma(entrada, ambiente, contexto);
          if (criado.ignorado) {
            await this.concluir(entrada.entradaId, 'ignorado', criado.aviso, criado.id, criado.codigo, ambiente.chave);
            continue;
          }
          resumo.processados.push({ integracao: entrada.integracao, codigo: criado.codigo, ambiente: ambiente.nome });
          await this.concluir(entrada.entradaId, 'processado', criado.aviso, criado.id, criado.codigo, ambiente.chave);
        } catch (falha) {
          resumo.erros.push({ integracao: entrada.integracao, idExterno: entrada.idExterno, mensagem: mensagem(falha) });
          await this.concluir(entrada.entradaId, 'erro', mensagem(falha), '', '', entrada.rota.ambiente).catch(() => undefined);
        }
      }
    } catch (falha) {
      // Sem a Custom API (ainda não implantada) ou sem rede: silencioso.
      console.warn('[Integrações] Recebimentos não processados:', mensagem(falha));
    }

    return resumo;
  }

  private async reservar(ambientes: string[]): Promise<IEntradaReservada[]> {
    const resposta = await this.dataverse.executarCustomApiJson(API_PROCESSAR_ENTRADA, { acao: 'reservar', ambientes, limite: 10, recursos: RECURSOS_ENTRADA });
    const itens = Array.isArray(resposta.itens) ? resposta.itens as Array<Record<string, unknown>> : [];
    return itens.map(item => {
      let dados: Record<string, unknown> = {};
      try {
        dados = JSON.parse(String(item.payloadJson || '{}')) as Record<string, unknown>;
      } catch {
        dados = {};
      }
      return {
        entradaId: guid(String(item.entradaId || '')),
        integracao: String(item.integracao || ''),
        idExterno: String(item.idExterno || ''),
        rota: (item.rota || {}) as IRotaEntrada,
        dados
      };
    });
  }

  private async concluir(
    entradaId: string,
    situacao: 'processado' | 'erro' | 'ignorado',
    texto: string,
    registroId: string,
    registroCodigo: string,
    ambienteChave: string
  ): Promise<void> {
    await this.dataverse.executarCustomApiJson(API_PROCESSAR_ENTRADA, {
      acao: 'concluir', entradaId, situacao, mensagem: texto, registroId, registroCodigo, ambienteChave
    });
  }

  // Entrada "avancar": conclui a etapa de espera do registro já existente.
  private async avancarUma(
    entrada: IEntradaReservada,
    ambiente: IAmbiente,
    contexto: IContextoAcesso
  ): Promise<{ id: string; codigo: string; aviso: string; ignorado?: boolean }> {
    const rota = entrada.rota;
    const buscarPor = String(rota.buscarPor || '').trim();
    const idExterno = String(entrada.idExterno || entrada.dados[buscarPor] || '').trim();
    if (!buscarPor || !idExterno) {
      throw new Error('Entrada "avancar" sem "buscarPor" ou sem o id de origem no recebimento.');
    }
    const servico = new AmbienteService(this.dataverse);
    const encontrados = await servico.buscarEmAndamentoPorValor(ambiente, buscarPor, idExterno);
    if (encontrados.length === 0) {
      return { id: '', codigo: '', aviso: `Nenhum registro em andamento em ${ambiente.nome} com ${buscarPor} = ${idExterno}.`, ignorado: true };
    }
    const registro = encontrados[0];

    // Só os campos listados na regra (de/para); "*" leva os de mesmo nome.
    const valores = mapearValores(rota, entrada.dados);
    delete valores[buscarPor];

    const fluxo = new AmbienteFluxoService(this.dataverse);
    const etapaOrigem = String(entrada.dados._etapaCrm || entrada.dados.etapaCrm || '').trim();
    const aviso = `${ROTULOS_AVISO[rota.chave] || `Aviso "${rota.chave}" recebido`} — ${entrada.integracao}${etapaOrigem ? `, etapa ${etapaOrigem}` : ''}.`;
    const resultado = await fluxo.executarPelaIntegracao(ambiente, registro, contexto, {
      integracao: entrada.integracao,
      entradaId: entrada.entradaId,
      etapa: String(rota.etapa || ''),
      botao: String(rota.botao || ''),
      valores,
      aviso
    });
    if (resultado.ignorado) {
      return { id: registro.id, codigo: registro.codigo, aviso: resultado.erros.join(' '), ignorado: true };
    }
    if (!resultado.ok) {
      throw new Error(`${registro.codigo}: ${resultado.erros.join(' ')}`);
    }
    const extras = encontrados.length > 1 ? [`Atenção: ${encontrados.length} registros em andamento com o mesmo id; avançado o mais recente.`] : [];
    return { id: registro.id, codigo: registro.codigo, aviso: [`${registro.codigo} avançou.`].concat(extras, resultado.avisos).join('\n').substring(0, 3900) };
  }

  private async processarUma(
    entrada: IEntradaReservada,
    ambiente: IAmbiente,
    contexto: IContextoAcesso
  ): Promise<{ id: string; codigo: string; aviso: string; ignorado?: boolean }> {
    const rota = entrada.rota;
    const dados = entrada.dados;
    const avisos: string[] = [];

    // Solicitante: e-mail do campo indicado → padrão da regra → quem processou.
    const emailSolicitante =
      String((rota.solicitante && rota.solicitante.campoEmail && dados[rota.solicitante.campoEmail]) || '').trim() ||
      String((rota.solicitante && rota.solicitante.padrao) || '').trim();
    let solicitante = emailSolicitante ? await this.usuarioPorEmail(emailSolicitante) : undefined;
    if (!solicitante) {
      if (emailSolicitante) {
        avisos.push(`Solicitante ${emailSolicitante} não cadastrado no portal: registro aberto em nome de ${contexto.nome}.`);
      }
      solicitante = { id: guid(contexto.usuarioId), nome: contexto.nome, email: contexto.email };
    }

    const areaId = rota.area ? await this.areaPorSigla(rota.area) : '';
    if (rota.area && !areaId) {
      avisos.push(`Área "${rota.area}" não encontrada: registro sem área.`);
    }

    // Campos do fluxo; os do tipo usuário recebem e-mail e viram pessoa.
    const valores = mapearValores(rota, dados);
    for (const chave of rota.camposUsuario || []) {
      const email = String(valores[chave] || '').trim();
      if (!email || email.charAt(0) === '{') {
        continue;
      }
      const pessoa = await this.usuarioPorEmail(email);
      if (pessoa) {
        valores[chave] = JSON.stringify(pessoa);
      } else {
        delete valores[chave];
        avisos.push(`Campo ${chave}: ${email} não cadastrado no portal.`);
      }
    }

    const titulo = montarTextoEntrada(rota.titulo || '', dados) || `${entrada.integracao} ${entrada.idExterno}`;
    const descricao = montarTextoEntrada(rota.descricao || '', dados);

    const servico = new AmbienteService(this.dataverse);
    const fluxo = new AmbienteFluxoService(this.dataverse);

    const registro = await servico.criarRegistro(
      ambiente,
      { titulo: titulo.length >= 3 ? titulo : `${titulo} (integração)`, descricao: `${descricao}${descricao ? '\n' : ''}Recebido da integração ${entrada.integracao}.`, areaId },
      { ...contexto, usuarioId: solicitante.id, nome: solicitante.nome, email: solicitante.email || '' }
    );

    const inicio = await fluxo.iniciar(ambiente, registro, contexto, { valoresIniciais: valores });
    if (!inicio.ok) {
      avisos.push(`Registro ${registro.codigo} criado, mas o fluxo não começou: ${inicio.erros.join(' ')} Abra o registro e use "Iniciar fluxo".`);
    }
    avisos.push(...inicio.avisos);

    return { id: registro.id, codigo: registro.codigo, aviso: avisos.join('\n').substring(0, 3900) };
  }

  private async usuarioPorEmail(email: string): Promise<{ id: string; nome: string; email: string } | undefined> {
    const registros = await this.dataverse.listarRegistros(
      'dgt_usuario',
      `$select=dgt_usuarioid,dgt_name,dgt_email&$filter=dgt_email eq '${aspas(email)}' and dgt_ativo eq true&$top=1`
    );
    const item = registros[0];
    return item
      ? { id: guid(String(item.dgt_usuarioid || '')), nome: String(item.dgt_name || ''), email: String(item.dgt_email || email) }
      : undefined;
  }

  private async areaPorSigla(sigla: string): Promise<string> {
    const registros = await this.dataverse.listarRegistros(
      'dgt_area',
      `$select=dgt_areaid&$filter=dgt_sigla eq '${aspas(sigla)}'&$top=1`
    );
    return registros[0] ? guid(String(registros[0].dgt_areaid || '')) : '';
  }
}
