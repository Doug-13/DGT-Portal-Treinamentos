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

// Mensagem de erro ('' = válido). Vazio é válido: quem exige é a etapa.
export const validarValorArquivo = (
  rotulo: string,
  valor: string
): string =>
  !(valor || '').trim() || lerValorArquivo(valor)
    ? ''
    : `"${rotulo}" precisa ser um arquivo enviado pelo botão "Anexar arquivo".`;

// Nome que ainda não existe na pasta: "print.png" → "print (2).png".
// Prints costumam chegar todos com o mesmo nome (image.png); sem isto,
// o segundo envio seria recusado.
export const nomeArquivoLivre = (
  nome: string,
  existentes: string[],
  tamanhoMaximo: number = 120
): string => {
  const usados = existentes.map(item => item.toLowerCase());
  const ponto = nome.lastIndexOf('.');
  const base = ponto > 0 ? nome.substring(0, ponto) : nome;
  const extensao = ponto > 0 ? nome.substring(ponto) : '';
  const montar = (sufixo: string): string =>
    `${base.substring(0, Math.max(1, tamanhoMaximo - extensao.length - sufixo.length)).trim()}${sufixo}${extensao}`;
  let candidato = montar('');
  for (let numero = 2; usados.indexOf(candidato.toLowerCase()) >= 0; numero++) {
    candidato = montar(` (${numero})`);
  }
  return candidato;
};

export const formatarValorArquivo = (
  valor?: string
): string => {
  const arquivo = lerValorArquivo(valor);
  return arquivo ? arquivo.nome : (valor || '');
};
