import {
  IFluxoResponsavel
} from '../../models/Fluxo';

import {
  estagioRevisao
} from '../DocumentoRevisaoFluxoService';

// ============================================================
// FLUXO PADRÃO (revisões fora do fluxo do processo)
//
// Revisões que começaram antes de o processo ter fluxo publicado
// seguem o fluxo padrão: Elaboração → Revisão técnica → Aprovação
// (Gestor da área) → Vigente. A etapa sai do status da revisão.
// ============================================================

export interface IEtapaFluxoPadrao {
  // Chave da etapa (igual ao estágio da revisão).
  chave: 'elaboracao' | 'revisao' | 'aprovacao' | 'vigente';
  nome: string;
  // Quem responde pela etapa (vazio = sem responsável definido).
  responsaveis: IFluxoResponsavel[];
}

export const ETAPAS_FLUXO_PADRAO: IEtapaFluxoPadrao[] = [
  {
    chave: 'elaboracao',
    nome: 'Elaboração',
    responsaveis: [{ tipo: 'autorRevisao', descricao: 'Autor da revisão', papelTeste: 'autor' }]
  },
  {
    chave: 'revisao',
    nome: 'Revisão técnica',
    responsaveis: []
  },
  {
    chave: 'aprovacao',
    nome: 'Aprovação',
    responsaveis: [{ tipo: 'gestorArea', descricao: 'Gestor da área', papelTeste: 'gestorArea' }]
  },
  {
    chave: 'vigente',
    nome: 'Publicado',
    responsaveis: []
  }
];

// Etapa do fluxo padrão pelo status da revisão (undefined = cancelada).
export const etapaFluxoPadrao = (
  status: string
): IEtapaFluxoPadrao | undefined => {
  const estagio = estagioRevisao(status || '');
  return ETAPAS_FLUXO_PADRAO.find(item => item.chave === estagio);
};
