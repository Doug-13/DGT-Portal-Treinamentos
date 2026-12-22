import * as React from 'react';

import {
  IFluxoElemento,
  IFluxoInstancia,
  IFluxoTarefa
} from '../../models/Fluxo';

import {
  formatarValorCampo
} from '../../services/fluxo/FluxoEngine';

import {
  lerRespostasMultiplo,
  tarefasMultiplasDaEtapa
} from '../../services/fluxo/multiploFluxo';

import {
  COR
} from '../Orcamento/orcamentoComum';

// ============================================================
// ATIVIDADE MÚLTIPLA — painel das instâncias da etapa atual
//
// Mostra cada instância (ex.: A1, A2, A3 do plano de ação) com o
// responsável, a situação e — conforme a visão configurada — as
// respostas. Quem tem mais de uma instância pendente escolhe qual
// está respondendo.
// ============================================================

export interface IPainelInstanciasMultiplasProps {
  elemento: IFluxoElemento;
  instancia: IFluxoInstancia;
  // Instâncias pendentes que o usuário atual pode responder (chaves).
  minhas: string[];
  // Usuário atual (para a visão "só as suas").
  usuarioId?: string;
  selecionada?: string;
  onSelecionar: (chave: string) => void;
  // Administrador vê tudo, mesmo com a visão "própria".
  veTudo: boolean;
}

const dataCurta = (iso?: string): string => {
  if (!iso) {
    return '';
  }
  const data = new Date(iso);
  return isNaN(data.getTime()) ? '' : data.toLocaleDateString('pt-BR');
};

const PainelInstanciasMultiplas: React.FC<IPainelInstanciasMultiplasProps> = (props) => {
  const { elemento, instancia, minhas } = props;
  const tarefas = tarefasMultiplasDaEtapa(instancia, elemento.id);
  if (tarefas.length === 0 || !elemento.multiplo) {
    return null;
  }
  const respostas = lerRespostasMultiplo(instancia.valores, elemento.id);
  const concluidas = tarefas.filter(tarefa => tarefa.status === 'concluida').length;
  const propria = elemento.multiplo.visao === 'propria' && !props.veTudo;
  const doUsuario = (tarefa: IFluxoTarefa): boolean =>
    !!tarefa.instancia && (
      minhas.indexOf(tarefa.instancia.chave) >= 0 ||
      (!!props.usuarioId && tarefa.instancia.responsavelId.replace(/[{}]/g, '').toLowerCase() === props.usuarioId.replace(/[{}]/g, '').toLowerCase())
    );
  const visiveis = propria ? tarefas.filter(doUsuario) : tarefas;

  const resposta = (tarefa: IFluxoTarefa): string[] => {
    const valores = tarefa.instancia ? respostas[tarefa.instancia.chave] || {} : {};
    return elemento.campos
      .filter(campo => !campo.somenteLeitura && !!valores[campo.chave])
      .map(campo => `${campo.rotulo}: ${formatarValorCampo(campo.tipo, valores[campo.chave])}`);
  };

  return (
    <div data-atividade-multipla="true" style={{ border: `1px solid ${COR.borda}`, borderLeft: `4px solid ${COR.azulAcao}`, borderRadius: '8px', padding: '10px 12px', marginBottom: '10px', background: '#FFFFFF' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: '13px', color: COR.azul }}>
          <span aria-hidden="true" style={{ letterSpacing: '-1px', marginRight: '6px' }}>|||</span>
          Atividade múltipla · {concluidas} de {tarefas.length} concluídas
        </strong>
        <div style={{ flex: '0 0 140px', height: '6px', background: '#EEF2F6', borderRadius: '3px' }} aria-label={`${concluidas} de ${tarefas.length} concluídas`}>
          <div style={{ width: `${(concluidas / tarefas.length) * 100}%`, height: '6px', background: '#107C10', borderRadius: '3px' }} />
        </div>
      </div>
      <div style={{ fontSize: '12px', color: COR.texto2, margin: '2px 0 8px' }}>
        Cada responsável conclui a sua instância; a etapa segue quando todas forem concluídas.
        {propria && ' Você vê só as suas instâncias.'}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {visiveis.map(tarefa => {
          const dados = tarefa.instancia;
          if (!dados) {
            return null;
          }
          const minha = minhas.indexOf(dados.chave) >= 0;
          const selecionada = props.selecionada === dados.chave;
          const concluida = tarefa.status === 'concluida';
          const linhas = resposta(tarefa);
          return (
            <div
              key={tarefa.id}
              data-instancia={dados.chave}
              style={{
                border: `1px solid ${selecionada ? COR.azulAcao : COR.borda}`,
                background: selecionada ? '#F0F6FC' : concluida ? '#F6FBF6' : '#FFFFFF',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: '12.5px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <strong style={{ color: COR.azul }}>{dados.rotulo}</strong>
                <span style={{ color: COR.texto2 }}>· {dados.responsavelNome}</span>
                <span style={{
                  marginLeft: 'auto',
                  padding: '1px 8px',
                  borderRadius: '10px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  background: concluida ? '#E7F5E7' : '#FFF4E5',
                  color: concluida ? '#107C10' : '#8A4B00'
                }}>
                  {concluida ? `✓ Concluída${tarefa.concluidaEm ? ` em ${dataCurta(tarefa.concluidaEm)}` : ''}` : 'Pendente'}
                </span>
                {minha && !concluida && (
                  <button
                    type="button"
                    onClick={() => props.onSelecionar(dados.chave)}
                    disabled={selecionada}
                    aria-pressed={selecionada}
                    style={{ border: `1px solid ${COR.azulAcao}`, background: selecionada ? COR.azulAcao : '#FFFFFF', color: selecionada ? '#FFFFFF' : COR.azulAcao, borderRadius: '6px', padding: '3px 10px', fontWeight: 700, fontSize: '12px', cursor: selecionada ? 'default' : 'pointer' }}
                  >
                    {selecionada ? 'Respondendo' : 'Responder'}
                  </button>
                )}
              </div>
              {linhas.length > 0 && (
                <div style={{ marginTop: '4px', color: COR.texto2 }}>
                  {linhas.map(linha => <div key={linha}>{linha}</div>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PainelInstanciasMultiplas;
