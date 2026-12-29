// ============================================================
// LISTA (VÁRIAS OPÇÕES) — tipo 'listaMultipla'
//
// Como a Lista de opções, mas a pessoa marca quantas opções quiser.
// Valor gravado: lista JSON com as opções marcadas, na ordem do
// cadastro — ex.: ["Aquisição","Locação 60 meses"]. Vazio = nenhuma.
//
// Em regras de exibição e decisões, a condição vale quando a opção
// esperada ESTÁ entre as marcadas ("contém").
// ============================================================

export const ehListaMultipla = (tipo: string | undefined): boolean => tipo === 'listaMultipla';

// Tipos com opções cadastradas (uma ou várias).
export const ehLista = (tipo: string | undefined): boolean => tipo === 'lista' || tipo === 'listaMultipla';

// Opções marcadas. Aceita a lista JSON e, por tolerância, texto
// separado por ";" (ex.: valor digitado ou vindo de integração).
export const lerOpcoesMarcadas = (valor: string | undefined): string[] => {
  const texto = (valor || '').trim();
  if (!texto) {
    return [];
  }
  if (texto[0] === '[') {
    try {
      const lista = JSON.parse(texto);
      if (Array.isArray(lista)) {
        return lista.map(item => String(item === null || item === undefined ? '' : item).trim()).filter(item => !!item);
      }
    } catch {
      // segue como texto
    }
  }
  return texto.split(';').map(item => item.trim()).filter(item => !!item);
};

// Grava na ordem das opções cadastradas (as que não existem vão no fim).
export const gravarOpcoesMarcadas = (marcadas: string[], opcoes?: string[]): string => {
  const unicas = marcadas.filter((item, indice) => !!item && marcadas.indexOf(item) === indice);
  if (unicas.length === 0) {
    return '';
  }
  const ordem = opcoes || [];
  const ordenadas = unicas.slice().sort((a, b) => {
    const ia = ordem.indexOf(a);
    const ib = ordem.indexOf(b);
    return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
  });
  return JSON.stringify(ordenadas);
};

export const alternarOpcao = (valor: string | undefined, opcao: string, marcar: boolean, opcoes?: string[]): string => {
  const atuais = lerOpcoesMarcadas(valor).filter(item => item !== opcao);
  return gravarOpcoesMarcadas(marcar ? atuais.concat([opcao]) : atuais, opcoes);
};

export const formatarOpcoesMarcadas = (valor: string | undefined): string => lerOpcoesMarcadas(valor).join('; ');

// O valor é uma lista JSON de opções (para condições genéricas)?
export const pareceListaMultipla = (valor: string | undefined): boolean => {
  const texto = (valor || '').trim();
  if (texto[0] !== '[') {
    return false;
  }
  try {
    const lista = JSON.parse(texto);
    return Array.isArray(lista) && lista.every(item => typeof item === 'string');
  } catch {
    return false;
  }
};

// Condição "campo = valor": numa lista de várias opções, vale se contém.
export const valorAtendeCondicao = (valor: string | undefined, esperado: string | undefined): boolean => {
  const atual = valor || '';
  const alvo = esperado || '';
  if (pareceListaMultipla(atual)) {
    return lerOpcoesMarcadas(atual).indexOf(alvo) >= 0;
  }
  return atual === alvo;
};
