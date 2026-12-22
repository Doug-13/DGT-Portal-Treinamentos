import {
  IConfigMultiplo,
  IFluxoAtor,
  IFluxoElemento,
  IFluxoInstancia,
  IFluxoMetadado,
  IFluxoTarefa,
  IInstanciaTarefa
} from '../../models/Fluxo';

import {
  lerLinhasTabela,
  linhasPreenchidas
} from './valoresTabela';

import {
  lerValorUsuario
} from './valorUsuario';

// ============================================================
// ATIVIDADE MÚLTIPLA (paralela)
//
// Uma tarefaHumana com "multiplo" gera UMA INSTÂNCIA da atividade por
// linha de uma tabela (ex.: cada ação do plano 5W2H), cada uma para o
// usuário da coluna escolhida (ex.: "Quem"). Não cria outro documento:
// é o mesmo registro, com várias tarefas pendentes na mesma etapa.
//
//   • cada responsável responde os campos da atividade na SUA instância
//     (guardados em valores["__multiplo.<elemento>"], por instância);
//   • a etapa só segue quando TODAS as instâncias forem concluídas
//     (a última conclusão aplica o resultado da ação nos caminhos);
//   • sem linhas com responsável, a atividade vira uma tarefa comum.
//
// No desenho, a etapa leva o marcador BPMN de múltiplas instâncias
// paralelas (três barras verticais).
// ============================================================

// Chave reservada nos valores da execução: qual instância responder.
export const CHAVE_INSTANCIA_EXECUCAO = '__instancia';

export const chaveRespostasMultiplo = (
  elementoId: string
): string => `__multiplo.${elementoId}`;

// Respostas de cada instância: { "A1": { evidencia: "...", ... } }.
export const lerRespostasMultiplo = (
  valores: Record<string, string>,
  elementoId: string
): Record<string, Record<string, string>> => {
  try {
    const lido = JSON.parse(valores[chaveRespostasMultiplo(elementoId)] || '{}');
    return lido && typeof lido === 'object' && !Array.isArray(lido) ? lido : {};
  } catch {
    return {};
  }
};

const texto = (valor: unknown): string =>
  valor === undefined || valor === null ? '' : String(valor).trim();

// Instâncias que a tabela gera (linhas preenchidas com responsável).
export const instanciasDaTabela = (
  config: IConfigMultiplo,
  valores: Record<string, string>
): IInstanciaTarefa[] => {
  const usadas: string[] = [];
  const instancias: IInstanciaTarefa[] = [];
  linhasPreenchidas(lerLinhasTabela(valores[config.tabela] || '')).forEach((linha, indice) => {
    const usuario = lerValorUsuario(linha[config.colunaResponsavel]);
    if (!usuario || !usuario.id) {
      return;
    }
    let chave = (config.colunaIdentificador ? texto(linha[config.colunaIdentificador]) : '') || String(indice + 1);
    // Identificador repetido: acrescenta o nº da linha.
    if (usadas.indexOf(chave) >= 0) {
      chave = `${chave}-${indice + 1}`;
    }
    usadas.push(chave);
    const descricao = config.colunaDescricao ? texto(linha[config.colunaDescricao]) : '';
    instancias.push({
      chave,
      rotulo: descricao ? `${chave} · ${descricao}` : chave,
      descricao: descricao || undefined,
      linha: indice,
      responsavelId: usuario.id,
      responsavelNome: usuario.nome || usuario.email || 'Usuário'
    });
  });
  return instancias;
};

// Papel (papelTeste) da instância — o motor e as telas usam o mesmo.
export const papelDaInstancia = (
  elementoId: string,
  chave: string
): string => `multiplo:${elementoId}:${chave}`;

// Tarefas das instâncias (uma por linha). Vazio = sem linhas com
// responsável (quem chama cria a tarefa comum).
export const criarTarefasMultiplas = (
  elemento: IFluxoElemento,
  valores: Record<string, string>,
  base: IFluxoTarefa
): IFluxoTarefa[] => {
  if (!elemento.multiplo) {
    return [];
  }
  return instanciasDaTabela(elemento.multiplo, valores).map((instancia, posicao) => ({
    ...base,
    id: `${base.id}-${posicao + 1}`,
    responsaveis: [{
      tipo: 'usuario',
      referenciaId: instancia.responsavelId,
      referenciaNome: instancia.responsavelNome,
      descricao: instancia.responsavelNome,
      papelTeste: papelDaInstancia(elemento.id, instancia.chave)
    }],
    responsaveisResolvidos: undefined,
    instancia
  }));
};

// Tarefas das instâncias ainda pendentes na etapa atual.
export const tarefasMultiplasPendentes = (
  instancia: IFluxoInstancia,
  elementoId?: string
): IFluxoTarefa[] =>
  instancia.tarefas.filter(tarefa =>
    tarefa.status === 'pendente' &&
    !!tarefa.instancia &&
    tarefa.elementoId === (elementoId || instancia.elementoAtualId));

// Todas as tarefas de instância da etapa atual, da rodada mais recente
// (pendentes e concluídas depois da última chegada na etapa).
export const tarefasMultiplasDaEtapa = (
  instancia: IFluxoInstancia,
  elementoId?: string
): IFluxoTarefa[] => {
  const id = elementoId || instancia.elementoAtualId;
  const daEtapa = instancia.tarefas.filter(tarefa => tarefa.elementoId === id && !!tarefa.instancia);
  if (daEtapa.length === 0) {
    return [];
  }
  // A rodada atual = as criadas no mesmo instante da mais recente.
  const ultima = daEtapa.reduce((maior, tarefa) => (tarefa.criadaEm > maior ? tarefa.criadaEm : maior), daEtapa[0].criadaEm);
  return daEtapa.filter(tarefa => tarefa.criadaEm === ultima);
};

const mesmoId = (a: string, b: string): boolean =>
  texto(a).replace(/[{}]/g, '').toLowerCase() === texto(b).replace(/[{}]/g, '').toLowerCase();

// O ator responde esta instância? (papel calculado pelo serviço, ou o
// próprio usuário da linha).
export const atorAtendeInstancia = (
  tarefa: IFluxoTarefa,
  ator: IFluxoAtor
): boolean =>
  !!tarefa.instancia &&
  (
    tarefa.responsaveis.some(responsavel => ator.papeisTeste.indexOf(responsavel.papelTeste) >= 0) ||
    (!!ator.id && mesmoId(tarefa.instancia.responsavelId, ator.id))
  );

// Papéis de instância do usuário (para somar aos papéis do ator).
export const papeisDeInstanciaDoUsuario = (
  instancia: IFluxoInstancia,
  usuarioId: string
): string[] =>
  tarefasMultiplasPendentes(instancia)
    .filter(tarefa => !!tarefa.instancia && mesmoId(tarefa.instancia.responsavelId, usuarioId))
    .map(tarefa => tarefa.responsaveis[0].papelTeste);

// Instâncias pendentes que o ator pode responder.
export const instanciasDoAtor = (
  instancia: IFluxoInstancia,
  ator: IFluxoAtor
): IFluxoTarefa[] =>
  tarefasMultiplasPendentes(instancia).filter(tarefa => atorAtendeInstancia(tarefa, ator));

// Tabela com só as linhas do responsável (visão "própria").
export const tabelaDoResponsavel = (
  config: IConfigMultiplo,
  valorTabela: string,
  usuarioId: string
): string => {
  const linhas = lerLinhasTabela(valorTabela || '');
  return JSON.stringify(linhas.filter(linha => {
    const usuario = lerValorUsuario(linha[config.colunaResponsavel]);
    return !!usuario && mesmoId(usuario.id, usuarioId);
  }));
};

// Problemas de configuração (publicação e editor).
export const conferirConfigMultiplo = (
  nomeEtapa: string,
  config: IConfigMultiplo | undefined,
  metadados: IFluxoMetadado[]
): string[] => {
  if (!config) {
    return [];
  }
  const erros: string[] = [];
  const tabela = metadados.find(item => item.chave === config.tabela);
  if (!config.tabela) {
    erros.push(`Etapa "${nomeEtapa}" (múltipla): escolha a tabela que gera as instâncias.`);
    return erros;
  }
  if (!tabela || tabela.tipo !== 'tabela') {
    erros.push(`Etapa "${nomeEtapa}" (múltipla): o campo "${config.tabela}" não é uma tabela dos metadados.`);
    return erros;
  }
  const colunas = tabela.colunas || [];
  const responsavel = colunas.find(item => item.chave === config.colunaResponsavel);
  if (!config.colunaResponsavel || !responsavel) {
    erros.push(`Etapa "${nomeEtapa}" (múltipla): escolha a coluna com o responsável de cada linha.`);
  } else if (responsavel.tipo !== 'usuario') {
    erros.push(`Etapa "${nomeEtapa}" (múltipla): a coluna "${responsavel.rotulo}" precisa ser do tipo Usuário.`);
  }
  [config.colunaIdentificador, config.colunaDescricao].forEach(chave => {
    if (chave && !colunas.some(item => item.chave === chave)) {
      erros.push(`Etapa "${nomeEtapa}" (múltipla): a tabela "${tabela.rotulo}" não tem a coluna "${chave}".`);
    }
  });
  return erros;
};
