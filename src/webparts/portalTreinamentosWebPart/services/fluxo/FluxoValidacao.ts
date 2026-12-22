import {
  conferirConfigMultiplo
} from './multiploFluxo';

import {
  conferirColunasCalculadas
} from './valoresTabela';

import {
  validarConfigNotificacao
} from './notificacaoFluxo';

import {
  validarMapeamentos
} from './subprocesso/mapeamentoSubprocesso';

import {
  validarConfigAssinatura
} from './assinaturaFluxo';

import {
  validarRegrasExibicao
} from './regraExibicao';

import {
  validarConfigScript
} from './scriptFluxo';

import {
  ligacoesQueBarramBotoes,
  mensagemLigacaoQueBarra
} from './correcoesFluxo';

import {
  validarConfigComponente
} from './valorComponente';

import {
  CHAVES_NATIVOS,
  validarParametrosNativo
} from './componentesNativos';

import {
  validarConfigAvaliacao
} from './valorAvaliacao';

import {
  validarConfigSubprocesso
} from './subprocesso/regrasSubprocesso';

import {
  IFluxoDefinicao,
  IFluxoElemento,
  IFluxoTransicao,
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  ehAcaoDeDevolucao
} from './FluxoEngine';

// ============================================================
// VALIDAÇÃO DE UM FLUXO ANTES DE PUBLICAR
//
// Um rascunho pode ser salvo com erros; só a publicação exige que
// o fluxo esteja completo e coerente.
// ============================================================

const saidasDe = (
  definicao: IFluxoDefinicao,
  elementoId: string
): IFluxoTransicao[] =>
  definicao.transicoes.filter(
    transicao => transicao.origemId === elementoId
  );

const elemento = (
  definicao: IFluxoDefinicao,
  id: string
): IFluxoElemento | undefined =>
  definicao.elementos.find(item => item.id === id);

// Existe caminho para um resultado de ação a partir de um elemento?
// (atravessa gateways; condições por campo contam como possíveis)
const rotaExiste = (
  definicao: IFluxoDefinicao,
  origemId: string,
  resultado: string,
  visitados: string[]
): boolean => {

  if (visitados.indexOf(origemId) >= 0) {
    return false;
  }

  const candidatas =
    saidasDe(definicao, origemId).filter(
      transicao =>
        transicao.tipoCondicao === 'sempre' ||
        transicao.padrao ||
        transicao.tipoCondicao === 'campo' ||
        (transicao.tipoCondicao === 'resultado' && transicao.resultado === resultado)
    );

  return candidatas.some(
    transicao => {
      const destino =
        elemento(definicao, transicao.destinoId);

      if (!destino) {
        return false;
      }

      // Decisões e eventos de revisão repassam o resultado da ação.
      return destino.tipo === 'gateway' || destino.tipo === 'eventoRevisao' || destino.tipo === 'eventoNotificacao'
        ? rotaExiste(definicao, destino.id, resultado, visitados.concat(origemId))
        : true;
    }
  );
};

// A partir de uma etapa, o resultado de uma ação pode chegar ao Fim
// ou a uma tarefa de publicação sem passar por outra etapa humana?
// Considera todos os caminhos possíveis (inclusive os que dependem
// do valor de campos).
const levaAoFimOuPublicacao = (
  definicao: IFluxoDefinicao,
  origemId: string,
  resultado: string,
  visitados: string[]
): boolean => {

  if (visitados.indexOf(origemId) >= 0) {
    return false;
  }

  const saidas =
    saidasDe(definicao, origemId);

  const porResultado =
    saidas.filter(
      transicao =>
        transicao.tipoCondicao === 'resultado' &&
        transicao.resultado === resultado
    );

  let candidatas =
    porResultado.concat(
      saidas.filter(transicao => transicao.tipoCondicao === 'campo')
    );

  if (porResultado.length === 0) {
    const sempre =
      saidas.filter(transicao => transicao.tipoCondicao === 'sempre');

    candidatas =
      candidatas.concat(
        sempre.length > 0
          ? [sempre[0]]
          : saidas.filter(transicao => transicao.padrao)
      );
  }

  return candidatas.some(
    transicao => {

      const destino =
        elemento(definicao, transicao.destinoId);

      if (
        destino &&
        destino.tipo === 'tarefaHumana' &&
        destino.statusDocumento === 'Vigente'
      ) {
        return true; // chegar aqui publica a revisão
      }

      if (!destino || destino.tipo === 'tarefaHumana') {
        return false;
      }

      if (
        destino.tipo === 'fim' ||
        (destino.tipo === 'tarefaSistema' && !!destino.acaoSistema && destino.acaoSistema !== 'executarScript' && destino.acaoSistema !== 'assinaturaDigital')
      ) {
        return true;
      }

      return levaAoFimOuPublicacao(
        definicao,
        destino.id,
        (destino.tipo === 'tarefaSistema' || destino.tipo === 'subprocesso') ? 'concluido' : resultado,
        visitados.concat(origemId)
      );
    }
  );
};

// Etapas com responsável alcançadas a partir de um resultado de ação
// (atravessando decisões, eventos e tarefas de sistema).
const etapasAlcancadas = (
  definicao: IFluxoDefinicao,
  origemId: string,
  resultado: string,
  visitados: string[]
): IFluxoElemento[] => {

  if (visitados.indexOf(origemId) >= 0) {
    return [];
  }

  const saidas =
    saidasDe(definicao, origemId);

  const porResultado =
    saidas.filter(
      transicao =>
        transicao.tipoCondicao === 'resultado' &&
        transicao.resultado === resultado
    );

  let candidatas =
    porResultado.concat(
      saidas.filter(transicao => transicao.tipoCondicao === 'campo')
    );

  if (porResultado.length === 0) {
    const sempre =
      saidas.filter(transicao => transicao.tipoCondicao === 'sempre');

    candidatas =
      candidatas.concat(
        sempre.length > 0
          ? [sempre[0]]
          : saidas.filter(transicao => transicao.padrao)
      );
  }

  let lista: IFluxoElemento[] = [];

  candidatas.forEach(
    transicao => {

      const destino =
        elemento(definicao, transicao.destinoId);

      if (!destino || destino.tipo === 'fim') {
        return;
      }

      if (destino.tipo === 'tarefaHumana') {
        // Etapa "Vigente" publica e encerra: não é uma volta.
        if (destino.statusDocumento !== 'Vigente') {
          lista.push(destino);
        }
        return;
      }

      lista = lista.concat(
        etapasAlcancadas(
          definicao,
          destino.id,
          (destino.tipo === 'tarefaSistema' || destino.tipo === 'subprocesso') ? 'concluido' : resultado,
          visitados.concat(origemId)
        )
      );
    }
  );

  return lista;
};

// Elementos que podem acontecer ANTES de um elemento: os alcançáveis
// a partir do Início sem passar por ele. (Uma etapa que só é
// alcançada depois dele — mesmo que um laço volte ao começo — não
// conta como anterior.)
const anterioresDe = (
  definicao: IFluxoDefinicao,
  id: string
): string[] => {

  const inicio =
    definicao.elementos.find(item => item.tipo === 'inicio');

  if (!inicio || inicio.id === id) {
    return [];
  }

  const anteriores: string[] = [inicio.id];
  const fila: string[] = [inicio.id];

  while (fila.length > 0) {

    const atual = fila.shift() as string;

    saidasDe(definicao, atual).forEach(
      transicao => {
        if (
          transicao.destinoId !== id &&
          anteriores.indexOf(transicao.destinoId) < 0
        ) {
          anteriores.push(transicao.destinoId);
          fila.push(transicao.destinoId);
        }
      }
    );
  }

  return anteriores;
};

export interface IOpcoesValidacao {
  // Metadados de outro processo (editor): confere os mapeamentos do
  // subprocesso com os campos do fluxo filho.
  metadadosDoProcesso?: (processoId: string) => IFluxoMetadado[] | undefined;
}

export const validarDefinicao = (
  definicao: IFluxoDefinicao,
  opcoes?: IOpcoesValidacao
): string[] => {

  const erros: string[] =
    (definicao.avisosModelagem || []).slice();

  const metadados =
    definicao.metadados || [];

  // ---------------- metadados ----------------

  const chaves: string[] = [];

  // Regras de exibição definidas nos metadados do processo.
  validarRegrasExibicao(metadados).forEach(erro => erros.push(erro));

  metadados.forEach(
    metadado => {

      if (!(metadado.rotulo || '').trim()) {
        erros.push('Há um metadado sem nome.');
      }

      if (chaves.indexOf(metadado.chave) >= 0) {
        erros.push(`O metadado "${metadado.rotulo}" está repetido.`);
      }

      chaves.push(metadado.chave);

      if (
        metadado.tipo === 'lista' &&
        (!metadado.opcoes || metadado.opcoes.filter(opcao => !!opcao.trim()).length === 0)
      ) {
        erros.push(`Informe as opções da lista "${metadado.rotulo}".`);
      }

      if (metadado.tipo === 'avaliacao') {
        validarConfigAvaliacao(metadado.rotulo, metadado.avaliacao)
          .forEach(erro => erros.push(erro));
      }

      if (metadado.tipo === 'componente') {
        validarConfigComponente(metadado.rotulo, metadado.componente, CHAVES_NATIVOS)
          .concat(validarParametrosNativo(metadado.rotulo, metadado.componente, metadados))
          .forEach(erro => erros.push(erro));
      }

      if (metadado.tipo === 'tabela') {

        const colunas =
          metadado.colunas || [];

        if (colunas.length === 0) {
          erros.push(`A tabela "${metadado.rotulo}" precisa de pelo menos uma coluna.`);
        }

        const chavesColunas: string[] = [];

        colunas.forEach(
          coluna => {

            if (!(coluna.rotulo || '').trim()) {
              erros.push(`Há uma coluna sem nome na tabela "${metadado.rotulo}".`);
            }

            if (chavesColunas.indexOf(coluna.chave) >= 0) {
              erros.push(`A coluna "${coluna.rotulo}" está repetida na tabela "${metadado.rotulo}".`);
            }

            chavesColunas.push(coluna.chave);

            if (
              coluna.tipo === 'lista' &&
              (!coluna.opcoes || coluna.opcoes.length === 0)
            ) {
              erros.push(`Informe as opções da coluna "${coluna.rotulo}" (tabela "${metadado.rotulo}").`);
            }
          }
        );

        conferirColunasCalculadas(colunas).forEach(
          erro => erros.push(`Tabela "${metadado.rotulo}": ${erro}.`)
        );
      }
    }
  );

  // ---------------- estrutura ----------------

  const inicios =
    definicao.elementos.filter(item => item.tipo === 'inicio');

  const fins =
    definicao.elementos.filter(item => item.tipo === 'fim');

  if (inicios.length !== 1) {
    erros.push(
      inicios.length === 0
        ? 'O fluxo precisa de um evento de início.'
        : 'O fluxo deve ter apenas um evento de início.'
    );
  }

  if (fins.length === 0) {
    erros.push('O fluxo precisa de pelo menos um evento de fim.');
  }

  definicao.elementos.forEach(
    item => {

      const saidas =
        saidasDe(definicao, item.id);

      const entradas =
        definicao.transicoes.filter(
          transicao => transicao.destinoId === item.id
        );

      if (item.tipo !== 'fim' && saidas.length === 0) {
        erros.push(`"${item.nome}" não tem ligação de saída.`);
      }

      if (item.tipo !== 'inicio' && entradas.length === 0) {
        erros.push(`"${item.nome}" não está ligado ao fluxo (nenhuma ligação chega nele).`);
      }

      if (item.tipo === 'tarefaHumana') {

        // Atividade múltipla: tabela e coluna do responsável válidas.
        conferirConfigMultiplo(item.nome, item.multiplo, metadados).forEach(erro => erros.push(erro));

        if (item.responsaveis.length === 0) {
          erros.push(`A etapa "${item.nome}" não tem responsável.`);
        }

        item.responsaveis.forEach(
          responsavel => {
            if (!(responsavel.descricao || '').trim()) {
              erros.push(`Descreva o responsável da etapa "${item.nome}".`);
            }

            if (
              responsavel.tipo === 'grupo' ||
              responsavel.tipo === 'funcao' ||
              responsavel.tipo === 'setor'
            ) {
              erros.push(
                `O responsável "${responsavel.descricao}" da etapa "${item.nome}" é do tipo ${responsavel.tipo === 'grupo' ? 'Grupo' : responsavel.tipo === 'funcao' ? 'Função' : 'Setor'}, que ainda não pode ser resolvido para pessoas. Use Autor da revisão, Gestor da área, Área ou Usuário.`
              );
            }

            if (responsavel.tipo === 'campoUsuario') {
              const campo =
                metadados.find(metadado => metadado.chave === (responsavel.referenciaId || '').trim());

              if (!campo) {
                erros.push(
                  `Escolha o metadado (tipo Usuário) do responsável "${responsavel.descricao}" na etapa "${item.nome}".`
                );
              } else if (campo.tipo !== 'usuario') {
                erros.push(
                  `O responsável "${responsavel.descricao}" da etapa "${item.nome}" usa o campo "${campo.rotulo}", que não é do tipo Usuário.`
                );
              }
            }

            if (
              (responsavel.tipo === 'area' || responsavel.tipo === 'usuario') &&
              !(responsavel.referenciaId || '').trim()
            ) {
              erros.push(
                `Escolha ${responsavel.tipo === 'area' ? 'a área' : 'o usuário'} do responsável "${responsavel.descricao}" na etapa "${item.nome}".`
              );
            }
          }
        );

        if (item.acoes.length === 0) {
          erros.push(`A etapa "${item.nome}" não tem ações (botões).`);
        }

        const resultados: string[] = [];

        item.acoes.forEach(
          acao => {

            if (!(acao.rotulo || '').trim()) {
              erros.push(`Há uma ação sem nome na etapa "${item.nome}".`);
            }

            if (!(acao.resultado || '').trim()) {
              erros.push(`A ação "${acao.rotulo}" da etapa "${item.nome}" não tem resultado.`);
            } else if (resultados.indexOf(acao.resultado) >= 0) {
              erros.push(`Duas ações da etapa "${item.nome}" têm o mesmo resultado (${acao.resultado}).`);
            }

            resultados.push(acao.resultado);

            // Devolução precisa VOLTAR: as etapas alcançadas devem vir
            // antes desta (ou ser ela mesma).
            if (acao.resultado && ehAcaoDeDevolucao(acao)) {

              const anteriores =
                anterioresDe(definicao, item.id);

              etapasAlcancadas(definicao, item.id, acao.resultado, [])
                .filter(etapa => etapa.id !== item.id && anteriores.indexOf(etapa.id) < 0)
                .forEach(
                  etapa => {
                    erros.push(
                      `A ação "${acao.rotulo}" da etapa "${item.nome}" é uma reprovação/devolução, mas leva para "${etapa.nome}", que vem depois e não antes. ` +
                      'Confira os caminhos da decisão: a reprovação deve voltar para uma etapa anterior (ex.: Elaboração).'
                    );
                  }
                );
            }

            if (
              acao.resultado &&
              ehAcaoDeDevolucao(acao) &&
              levaAoFimOuPublicacao(definicao, item.id, acao.resultado, [])
            ) {
              erros.push(
                `A ação "${acao.rotulo}" da etapa "${item.nome}" é uma reprovação/devolução, mas pode levar ao fim do fluxo ou à publicação. ` +
                `Faça o caminho dela voltar para uma etapa anterior: na decisão seguinte, configure a condição "Resultado = ${acao.rotulo}" no caminho de volta.`
              );
            }

            if (
              acao.resultado &&
              saidas.length > 0 &&
              !rotaExiste(definicao, item.id, acao.resultado, [])
            ) {
              // Caso comum: a ligação etapa → decisão barra o botão.
              const barrando =
                ligacoesQueBarramBotoes(definicao)
                  .find(ligacao => ligacao.etapaId === item.id && ligacao.botoesBarrados.indexOf(acao.rotulo) >= 0);
              const mensagem =
                barrando
                  ? mensagemLigacaoQueBarra(barrando)
                  : `A ação "${acao.rotulo}" da etapa "${item.nome}" não leva a lugar nenhum: crie uma ligação para o resultado "${acao.resultado}".`;
              if (erros.indexOf(mensagem) < 0) {
                erros.push(mensagem);
              }
            }
          }
        );

        item.campos.forEach(
          campo => {
            if (chaves.indexOf(campo.chave) < 0) {
              erros.push(`A etapa "${item.nome}" usa um campo que não existe mais (${campo.chave}).`);
            }

            const condicao = campo.obrigatorioQuando || campo.mostrarQuando;
            if (condicao && chaves.indexOf(condicao.campo) < 0) {
              erros.push(`O campo "${campo.rotulo}" da etapa "${item.nome}" depende de um campo que não existe mais (${condicao.campo}). Ajuste a regra "Mostrar quando".`);
            }
          }
        );

        if (
          item.prazoDiasUteis !== undefined &&
          (item.prazoDiasUteis < 0 || item.prazoDiasUteis > 365)
        ) {
          erros.push(`O prazo da etapa "${item.nome}" deve ficar entre 0 e 365 dias úteis.`);
        }
      }

      // Etapa "Vigente" publica e ENCERRA o fluxo da revisão. Se depois
      // dela houver outra etapa "Vigente", tudo entre as duas nunca é
      // executado (ex.: status Vigente marcado na etapa errada).
      if (item.tipo === 'tarefaHumana' && item.statusDocumento === 'Vigente') {

        const vistos: string[] = [item.id];
        const fila: string[] = [item.id];
        const outrasVigentes: string[] = [];

        while (fila.length > 0) {
          const atual = fila.shift() as string;
          saidasDe(definicao, atual).forEach(transicao => {
            if (vistos.indexOf(transicao.destinoId) < 0) {
              vistos.push(transicao.destinoId);
              fila.push(transicao.destinoId);
              const destino = elemento(definicao, transicao.destinoId);
              if (destino && destino.tipo === 'tarefaHumana' && destino.statusDocumento === 'Vigente' && destino.id !== item.id) {
                outrasVigentes.push(destino.nome);
              }
            }
          });
        }

        if (outrasVigentes.length > 0) {
          erros.push(
            `A etapa "${item.nome}" está com o status "Vigente": ao chegar nela a revisão é publicada e o fluxo termina. ` +
            `Por isso "${outrasVigentes.join('", "')}" e as etapas entre elas nunca seriam executadas. ` +
            'Deixe o status "Vigente" somente na última etapa (ex.: "Documento Vigente").'
          );
        }
      }

      if (item.tipo === 'tarefaSistema' && item.acaoSistema === 'assinaturaDigital') {
        if (saidas.length !== 1) {
          erros.push(`A assinatura "${item.nome}" deve ter exatamente uma ligação de saída. Para tratar recusa/expiração, ponha uma decisão depois dela, pelo "campo da situação".`);
        }
        validarConfigAssinatura(item.nome, item.assinatura, metadados).forEach(erro => erros.push(erro));
      }

      if (item.tipo === 'tarefaSistema' && item.acaoSistema === 'executarScript') {
        if (saidas.length !== 1) {
          erros.push(`O script "${item.nome}" deve ter exatamente uma ligação de saída. Para escolher caminhos pelo resultado, ponha uma decisão depois dele (por campo que o script preenche).`);
        }
        validarConfigScript(item.nome, item.script, metadados).forEach(erro => erros.push(erro));
      }

      if (item.tipo === 'subprocesso') {

        if (saidas.length > 1) {
          erros.push(`O subprocesso "${item.nome}" deve ter apenas uma ligação de saída. Para escolher caminhos, use uma decisão depois dele.`);
        }

        validarConfigSubprocesso(item, metadados, definicao.processoId)
          .concat(
            item.subprocesso && opcoes && opcoes.metadadosDoProcesso && opcoes.metadadosDoProcesso(item.subprocesso.fluxoId)
              ? validarMapeamentos(item.nome, item.subprocesso, metadados, opcoes.metadadosDoProcesso(item.subprocesso.fluxoId) || [])
              : []
          )
          .forEach(erro => erros.push(erro));
      }

      // Notificações: evento com carta e aba Notificações das atividades.
      if (item.tipo === 'eventoNotificacao' && saidas.length > 1) {
        erros.push(`O evento de notificação "${item.nome}" deve ter apenas uma ligação de saída. Para escolher caminhos, use uma decisão depois dele.`);
      }

      (item.notificacoes || []).forEach(
        notificacao => validarConfigNotificacao(notificacao, item.nome).forEach(erro => erros.push(erro))
      );

      if (item.tipo === 'eventoRevisao') {

        if (saidas.length > 1) {
          erros.push(`O evento de revisão "${item.nome}" deve ter apenas uma ligação de saída. Para escolher caminhos, use uma decisão depois dele.`);
        }

        if (!item.tipoRevisao) {
          erros.push(`Escolha no evento "${item.nome}" se ele gera uma nova revisão ou uma nova sub-revisão.`);
        }
      }

      if (item.tipo === 'gateway') {

        if (saidas.length < 2) {
          erros.push(`A decisão "${item.nome}" precisa de pelo menos dois caminhos.`);
        }

        if (saidas.filter(transicao => transicao.padrao).length > 1) {
          erros.push(`A decisão "${item.nome}" tem mais de um caminho padrão.`);
        }

        if (
          saidas.length > 0 &&
          saidas.every(transicao => transicao.tipoCondicao === 'sempre')
        ) {
          erros.push(`Defina as condições dos caminhos da decisão "${item.nome}".`);
        }
      }
    }
  );

  // ---------------- ligações ----------------

  definicao.transicoes.forEach(
    transicao => {

      const origem =
        elemento(definicao, transicao.origemId);

      const nome =
        transicao.rotulo ||
        `${origem ? origem.nome : transicao.origemId} → ${(elemento(definicao, transicao.destinoId) || { nome: transicao.destinoId }).nome}`;

      if (
        transicao.tipoCondicao === 'resultado' &&
        !(transicao.resultado || '').trim()
      ) {
        erros.push(`Escolha o resultado da ligação "${nome}".`);
      }

      if (transicao.tipoCondicao === 'campo') {

        if (!transicao.campo || chaves.indexOf(transicao.campo) < 0) {
          erros.push(`Escolha o campo da condição da ligação "${nome}".`);
        }

        const metadadoCondicao =
          metadados.find(item => item.chave === transicao.campo);

        if (metadadoCondicao && metadadoCondicao.tipo === 'tabela') {
          erros.push(`A ligação "${nome}" não pode usar uma tabela como condição.`);
        }

        if (metadadoCondicao && metadadoCondicao.tipo === 'usuario') {
          erros.push(`A ligação "${nome}" não pode usar um campo de usuário como condição.`);
        }

        if (
          metadadoCondicao &&
          (metadadoCondicao.tipo === 'documento' || metadadoCondicao.tipo === 'documentos')
        ) {
          erros.push(`A ligação "${nome}" não pode usar um documento referenciado como condição.`);
        }

        if (metadadoCondicao && metadadoCondicao.tipo === 'componente') {
          erros.push(`A ligação "${nome}" não pode usar um componente como condição.`);
        }

        if (metadadoCondicao && metadadoCondicao.tipo === 'area') {
          erros.push(`A ligação "${nome}" não pode usar um campo de área como condição.`);
        }

        // Avaliação: a condição compara a FAIXA atingida (chave).
        if (
          metadadoCondicao &&
          metadadoCondicao.tipo === 'avaliacao' &&
          (transicao.valorEsperado || '').trim() &&
          !(metadadoCondicao.avaliacao && metadadoCondicao.avaliacao.faixas.some(faixa => faixa.chave === transicao.valorEsperado))
        ) {
          erros.push(
            `A ligação "${nome}" compara a avaliação "${metadadoCondicao.rotulo}" com "${transicao.valorEsperado}", que não é uma faixa dela` +
            (metadadoCondicao.avaliacao ? ` (use: ${metadadoCondicao.avaliacao.faixas.map(faixa => faixa.chave).join(', ')}).` : '.')
          );
        }

        if (!(transicao.valorEsperado || '').trim()) {
          erros.push(`Informe o valor esperado na ligação "${nome}".`);
        }
      }
    }
  );

  // ---------------- alcance ----------------

  if (inicios.length === 1) {

    const alcancados: string[] = [inicios[0].id];
    const fila: string[] = [inicios[0].id];

    while (fila.length > 0) {
      const atual = fila.shift() as string;

      saidasDe(definicao, atual).forEach(
        transicao => {
          if (alcancados.indexOf(transicao.destinoId) < 0) {
            alcancados.push(transicao.destinoId);
            fila.push(transicao.destinoId);
          }
        }
      );
    }

    definicao.elementos.forEach(
      item => {
        if (alcancados.indexOf(item.id) < 0) {
          erros.push(`"${item.nome}" não pode ser alcançado a partir do início.`);
        }
      }
    );

    if (!fins.some(item => alcancados.indexOf(item.id) >= 0)) {
      erros.push('Nenhum evento de fim pode ser alcançado a partir do início.');
    }
  }

  // Remove mensagens repetidas.
  return erros.filter(
    (erro, indice) => erros.indexOf(erro) === indice
  );
};
