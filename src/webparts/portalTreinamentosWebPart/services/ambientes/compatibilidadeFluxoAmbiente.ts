import {
  IFluxoDefinicao
} from '../../models/Fluxo';

// ============================================================
// COMPATIBILIDADE DE UM FLUXO COM AMBIENTES
//
// Um ambiente pode usar qualquer fluxo de Processos → Fluxos, inclusive
// um desenhado para DOCUMENTOS. Algumas etapas só fazem sentido para
// documentos; no ambiente elas são ignoradas (o fluxo não trava, segue
// adiante). Esta lista avisa o administrador do que não vai acontecer.
// ============================================================

export const avisosFluxoAmbiente = (
  definicao: IFluxoDefinicao,
  // Ambiente com revisão dos registros: os eventos de revisão valem.
  comRevisao?: boolean
): string[] => {

  const avisos: string[] = [];

  definicao.elementos.forEach(elemento => {

    // Script funciona em ambientes (não é ação de documento).
    // Assinatura: no ambiente, só com "Anexos do registro".
    if (elemento.tipo === 'tarefaSistema' && elemento.acaoSistema === 'assinaturaDigital') {
      if (!elemento.assinatura || elemento.assinatura.documento !== 'anexosRegistro') {
        avisos.push(`"${elemento.nome}": assinatura do arquivo da revisão — no ambiente, escolha "Anexos do registro" (e ligue os anexos no ambiente).`);
      }
      return;
    }

    if (elemento.tipo === 'tarefaSistema' && elemento.acaoSistema && elemento.acaoSistema !== 'executarScript') {
      avisos.push(`"${elemento.nome}": publicação de documento — no ambiente apenas segue adiante.`);
    }

    if (elemento.tipo === 'eventoRevisao' && !comRevisao) {
      avisos.push(`"${elemento.nome}": evento de revisão — ignorado (ligue "Registros com revisão" em Editar ambiente para numerar as revisões).`);
    }

    // (String: o tipo "subprocesso" só existe quando a funcionalidade
    // de subprocesso está no código.)
    if (String(elemento.tipo) === 'subprocesso') {
      avisos.push(`"${elemento.nome}": no ambiente, o subprocesso cria REGISTROS do ambiente cujo fluxo foi escolhido (o fluxo precisa ser de um ambiente ativo; não cria documentos).`);
    }

    // "Anexo de arquivo" vale no ambiente para os anexos do registro,
    // quando o ambiente permite anexos (Editar ambiente → Anexos).

    if (elemento.tipo === 'tarefaHumana' && elemento.permiteEditarDocumento) {
      avisos.push(`"${elemento.nome}": permite editar o documento — não se aplica ao ambiente.`);
    }
  });

  return avisos;
};
