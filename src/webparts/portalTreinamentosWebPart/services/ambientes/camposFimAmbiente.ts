import { IFluxoCampo, IFluxoDefinicao } from '../../models/Fluxo';

// Fim do fluxo (somente consulta): usa os campos do Fim da versão
// publicada. Mesmo Fim (id) → campos dele; senão, um Fim sem campos
// recebe os de todos os Fins publicados. Nada mais da definição muda.
export const camposDoFimPublicado = (
  definicao: IFluxoDefinicao,
  publicada: IFluxoDefinicao | undefined
): IFluxoDefinicao => {
  if (!publicada || publicada === definicao) {
    return definicao;
  }
  const finsPublicados = publicada.elementos.filter(el => el.tipo === 'fim');
  const todos: IFluxoCampo[] = [];
  finsPublicados.forEach(el => (el.campos || []).forEach(campo => {
    if (!todos.some(item => item.chave === campo.chave)) {
      todos.push(campo);
    }
  }));
  if (todos.length === 0) {
    return definicao;
  }
  let mudou = false;
  const elementos = definicao.elementos.map(el => {
    if (el.tipo !== 'fim') {
      return el;
    }
    const mesmo = finsPublicados.find(item => item.id === el.id);
    const campos = mesmo && (mesmo.campos || []).length > 0
      ? mesmo.campos
      : ((el.campos || []).length > 0 ? el.campos : todos);
    if (campos === el.campos) {
      return el;
    }
    mudou = true;
    return { ...el, campos };
  });
  return mudou ? { ...definicao, elementos } : definicao;
};

