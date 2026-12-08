// ============================================================
// METADADO DO TIPO "ARQUIVO"
//
// O arquivo vai para o SharePoint, na mesma pasta dos anexos do
// registro (Shared Documents/Anexos de Ambientes/<ambiente>/<código>).
// No campo fica gravado só o JSON com o nome e o endereço:
//
//   {"nome":"Diagnóstico.docx","caminho":"/sites/.../Diagnóstico.docx",
//    "url":"https://.../Diagnóstico.docx?web=1"}
// ============================================================

export interface IValorArquivo {
  nome: string;
  // Caminho relativo ao servidor (para substituir/remover).
  caminho: string;
  // Endereço para abrir no navegador.
  url: string;
}

export const lerValorArquivo = (
  valor?: string
): IValorArquivo | undefined => {

  const texto = (valor || '').trim();

  if (!texto || texto.charAt(0) !== '{') {
    return undefined;
  }

  try {
    const dado = JSON.parse(texto) as Partial<IValorArquivo>;

    if (dado && typeof dado === 'object' && dado.nome && (dado.url || dado.caminho)) {
      return {
        nome: String(dado.nome),
        caminho: String(dado.caminho || ''),
        url: String(dado.url || '')
      };
    }
  } catch {
    // texto livre antigo: inválido
  }

  return undefined;
};

export const gravarValorArquivo = (
  arquivo?: IValorArquivo
): string =>
  arquivo ? JSON.stringify({ nome: arquivo.nome, caminho: arquivo.caminho, url: arquivo.url }) : '';

export const formatarValorArquivo = (
  valor?: string
): string => {
  const arquivo = lerValorArquivo(valor);
  return arquivo ? arquivo.nome : (valor || '');
};
