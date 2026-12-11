// ============================================================
// DASHBOARDS DO PORTAL — FORMATO "dgt-portal/dashboard@1"
//
// A definição (JSON) é gerada pela skill "dashboard-dgt" do Claude e
// importada na aba Indicadores. O portal busca os dados ao vivo no
// Dataverse (fontes do catálogo, em fontesDashboard.ts), aplica o
// filtro de área de quem está vendo e desenha cartões, gráficos e
// tabelas.
//
// {
//   "formato": "dgt-portal/dashboard@1",
//   "titulo": "Orçamento da área", "descricao": "…",
//   "filtros": { "ano": true, "area": true },
//   "secoes": [ { "titulo": "…", "pagina"?: "…", "itens": [ ITEM, … ] } ]
// }
//
// PÁGINAS (opcional): seções com o mesmo "pagina" formam uma aba do
// painel (como as páginas do Power BI). Seção sem "pagina" fica na
// página da seção anterior (a primeira, em "Visão geral"). Sem nenhum
// "pagina", o painel tem uma página só, como antes.
//
// ITEM:
//  cartao  { tipo, titulo, fonte, medida, agregacao, filtro?, formato?,
//            comparar?: { medida, agregacao?, rotulo?, direcao?, filtro? } }
//            comparar.filtro: filtro da referência ({} = todas as linhas). Sem ele,
//            comparando a MESMA medida do cartão, a referência é o total sem o
//            filtro do cartão (ex.: concluídos × total); medida diferente usa o
//            mesmo filtro do cartão (ex.: executado × orçado).
//  grafico { tipo, grafico: barras|barrasEmpilhadas|barrasHorizontais|linhas|rosca,
//            titulo, fonte, dimensao, series: [{ medida, agregacao?, rotulo? }],
//            serieDimensao?, filtro?, formato?, ordenar?, limite?, largura?,
//            rotulos?: auto|horizontal|inclinado|vertical, mostrarValores?, altura?: baixa|media|alta,
//            larguraGrade?: 3..12 (grade de 12; 6 = meia linha, 12 = inteira), alturaPx?: 160..800 }
//  tabela  { tipo, titulo, fonte, dimensoes: [campo], medidas: [{ medida,
//            agregacao?, rotulo? }] | colunas: [campo], filtro?, formato?,
//            ordenar?, limite?, largura? }
//
// filtro: { campo: valor | [valores] }  (igual a / um de)
// agregacao: soma | media | contagem | contagemDistinta | minimo | maximo
// formato: moeda | numero | percentual | inteiro
// ordenar: "valor desc" | "valor asc" | "dimensao asc" | "<campo> desc"
//          | "nenhum" (mantém a ordem da fonte, ex.: linhas da DRE)
//
// ASSISTENTE DE IA (opcional) — caixa de perguntas no fim do painel:
//  "assistente": { ativo, escopo, fontes?, perguntasSugeridas?,
//                  camposOcultos?, modelo? }
//  A IA responde SOMENTE com os dados que o painel carregou para quem
//  está vendo (filtros de ano e área já aplicados). O escopo é lido
//  pelo plugin direto do registro do dashboard no Dataverse: o
//  navegador não consegue trocá-lo.
// ============================================================

export const FORMATO_DASHBOARD = 'dgt-portal/dashboard@1';

export type TipoCampo = 'texto' | 'numero' | 'data' | 'mes';

export interface ICampoFonte {
  chave: string;
  rotulo: string;
  tipo: TipoCampo;
  descricao?: string;
  // Valores aceitos em filtros (quando a lista é fechada).
  valores?: string[];
  // Campo de referência (ex.: contas do orçamento): na criação com IA, o
  // portal envia os valores que EXISTEM nos dados do usuário (só nomes,
  // nunca números), para a IA filtrar por um item específico.
  listarValores?: boolean;
  // Preenchido só na criação com IA (ver listarValores).
  valoresExistentes?: string[];
}

export interface IDescricaoFonte {
  id: string;
  nome: string;
  descricao: string;
  campos: ICampoFonte[];
}

// ------------------------------------------------------------
// FONTES EMBUTIDAS: dados que vêm dentro do próprio JSON (ex.: uma
// planilha que não está no Dataverse). O id começa com "planilha.".
// Não passam pelo filtro de área (não há área no Dataverse para elas):
// quem vê o painel vê os dados — controle pelo "Quem vê" e pelas áreas
// do dashboard. Com o campo "ano", seguem o filtro de ano.
// ------------------------------------------------------------

export interface IFonteEmbutida extends IDescricaoFonte {
  linhas: Linha[];
}

export const PREFIXO_FONTE_EMBUTIDA = 'planilha.';
export const LIMITE_LINHAS_EMBUTIDAS = 5000;
const TIPOS_CAMPO = ['texto', 'numero', 'mes', 'data'];

// Catálogo do painel: o do portal + as fontes embutidas (sem as linhas).
export const catalogoDoPainel = (definicao: IDefinicaoDashboard | undefined, catalogo: IDescricaoFonte[]): IDescricaoFonte[] =>
  catalogo.concat(((definicao && definicao.fontesEmbutidas) || []).map(fonte => ({
    id: fonte.id, nome: fonte.nome, descricao: fonte.descricao || '', campos: fonte.campos
  })));

// Linhas de uma fonte embutida para o ano do painel.
export const linhasEmbutidas = (definicao: IDefinicaoDashboard, fonteId: string, ano?: number): Linha[] | undefined => {
  const fonte = (definicao.fontesEmbutidas || []).filter(item => item.id === fonteId)[0];
  if (!fonte) {
    return undefined;
  }
  const temAno = fonte.campos.some(campo => campo.chave === 'ano');
  return temAno && ano ? fonte.linhas.filter(linha => Number(linha.ano) === ano) : fonte.linhas;
};

export type Agregacao = 'soma' | 'media' | 'contagem' | 'contagemDistinta' | 'minimo' | 'maximo';
export type FormatoValor = 'moeda' | 'numero' | 'percentual' | 'inteiro';
export type TipoGrafico = 'barras' | 'barrasEmpilhadas' | 'barrasHorizontais' | 'linhas' | 'rosca';

// Rótulos do eixo das categorias: "auto" inclina ou verticaliza quando
// os nomes não cabem lado a lado.
export type RotulosGrafico = 'auto' | 'horizontal' | 'inclinado' | 'vertical';
export type AlturaGrafico = 'baixa' | 'media' | 'alta';

export const ROTULOS_GRAFICO: RotulosGrafico[] = ['auto', 'horizontal', 'inclinado', 'vertical'];

export const COLUNAS_MIN = 3;
export const COLUNAS_MAX = 12;
export const ALTURA_PX_MIN = 160;
export const ALTURA_PX_MAX = 800;

const ALTURA_POR_NOME: { [nome: string]: number } = { baixa: 220, media: 280, alta: 380 };

// Colunas ocupadas na grade de 12 (gráficos e tabelas).
export const colunasDoItem = (item: { larguraGrade?: number; largura?: 1 | 2 }): number =>
  item.larguraGrade && item.larguraGrade >= COLUNAS_MIN && item.larguraGrade <= COLUNAS_MAX
    ? Math.round(item.larguraGrade)
    : item.largura === 2 ? COLUNAS_MAX : 6;

// Altura da área do gráfico, em pixels.
export const alturaDoGrafico = (item: { alturaPx?: number; altura?: AlturaGrafico }): number =>
  item.alturaPx && item.alturaPx >= ALTURA_PX_MIN && item.alturaPx <= ALTURA_PX_MAX
    ? Math.round(item.alturaPx)
    : ALTURA_POR_NOME[item.altura || 'media'];
export const ALTURAS_GRAFICO: AlturaGrafico[] = ['baixa', 'media', 'alta'];

export type Filtro = { [campo: string]: string | number | boolean | Array<string | number | boolean> };

export interface IMedida {
  medida: string;
  agregacao?: Agregacao;
  rotulo?: string;
}

export interface IItemCartao {
  tipo: 'cartao';
  titulo: string;
  fonte: string;
  medida: string;
  agregacao?: Agregacao;
  filtro?: Filtro;
  formato?: FormatoValor;
  // Compara com outra medida (ex.: executado × orçado) e mostra o farol:
  // verde ≥ 80%, amarelo 70–79%, vermelho < 70% (direcao "menor": a
  // relação é invertida, como em custos).
  comparar?: IMedida & { direcao?: 'maior' | 'menor'; filtro?: Filtro };
}

export interface IItemGrafico {
  tipo: 'grafico';
  grafico: TipoGrafico;
  titulo: string;
  fonte: string;
  dimensao: string;
  series: IMedida[];
  // Gráfico de barras empilhadas/linhas: uma série por valor deste campo.
  serieDimensao?: string;
  filtro?: Filtro;
  formato?: FormatoValor;
  ordenar?: string;
  limite?: number;
  largura?: 1 | 2;
  rotulos?: RotulosGrafico;
  // true/false força; sem o campo, o portal decide pela quantidade de barras.
  mostrarValores?: boolean;
  altura?: AlturaGrafico;
  // Tamanho contínuo (tem prioridade sobre largura/altura).
  larguraGrade?: number;
  alturaPx?: number;
}

export interface IItemTabela {
  tipo: 'tabela';
  titulo: string;
  fonte: string;
  dimensoes?: string[];
  medidas?: IMedida[];
  colunas?: string[];
  filtro?: Filtro;
  formato?: FormatoValor;
  ordenar?: string;
  limite?: number;
  largura?: 1 | 2;
  // Largura contínua numa grade de 12 (3 a 12); prioridade sobre largura.
  larguraGrade?: number;
}

export type ItemDashboard = IItemCartao | IItemGrafico | IItemTabela;

export interface ISecaoDashboard {
  titulo: string;
  descricao?: string;
  // Página (aba) do painel em que a seção aparece.
  pagina?: string;
  itens: ItemDashboard[];
}

export const PAGINA_PADRAO = 'Visão geral';
export const LIMITE_TITULO_PAGINA = 40;

export interface IPaginaDashboard {
  titulo: string;
  // Seções da página, com o índice original (para chaves estáveis).
  secoes: Array<{ secao: ISecaoDashboard; indice: number }>;
}

// Agrupa as seções em páginas, na ordem em que aparecem.
export const paginasDoDashboard = (definicao: IDefinicaoDashboard): IPaginaDashboard[] => {
  const paginas: IPaginaDashboard[] = [];
  let atual = '';
  definicao.secoes.forEach((secao, indice) => {
    const nome = (secao.pagina || '').trim() || atual || PAGINA_PADRAO;
    atual = nome;
    let pagina = paginas.filter(item => item.titulo === nome)[0];
    if (!pagina) {
      pagina = { titulo: nome, secoes: [] };
      paginas.push(pagina);
    }
    pagina.secoes.push({ secao, indice });
  });
  return paginas;
};

export interface IAssistenteDashboard {
  ativo: boolean;
  // Assunto do painel e limites das respostas (vai nas instruções da IA).
  escopo: string;
  // Fontes que a IA pode usar (padrão: as fontes usadas no painel).
  fontes?: string[];
  // Até 6 atalhos exibidos acima da caixa de perguntas.
  perguntasSugeridas?: string[];
  // Campos que nunca vão para a IA (além dos pessoais, sempre ocultos).
  camposOcultos?: string[];
  // Modelo de IA (precisa estar liberado no passo do plugin).
  modelo?: string;
}

export interface IDefinicaoDashboard {
  formato: string;
  titulo: string;
  descricao?: string;
  // anoPadrao: ano em que o painel abre. "atual", "proximo" ou um ano
  // (ex.: 2026). Sem ele: painéis só de orçamento abrem no ano seguinte a
  // partir de julho (planejamento); os demais, no ano atual.
  // periodo: seletor "de mês / até mês" (vale para as fontes com "mes").
  // intervalo: seletor "De mês/ano até mês/ano" (dois campos de mês) NO
  // LUGAR dos seletores de ano e de período; pode atravessar a virada do
  // ano (ex.: nov/2026 a fev/2027). Abre nos últimos 12 meses (com o mês
  // atual); no máximo 24 meses. Só "ia.consumo" filtra pelo intervalo
  // (use o campo "anoMes" para agrupar por mês); as demais fontes usam o
  // ano do mês inicial.
  // campos: até 4 listas de seleção (ex.: status, tipo, responsável) que
  // filtram todas as fontes que têm o campo.
  filtros?: { ano?: boolean; area?: boolean; anoPadrao?: 'atual' | 'proximo' | number; periodo?: boolean; intervalo?: boolean; campos?: string[] };
  secoes: ISecaoDashboard[];
  assistente?: IAssistenteDashboard;
  // Dados que vêm no próprio JSON (ids "planilha.…").
  fontesEmbutidas?: IFonteEmbutida[];
}

export const LIMITE_ESCOPO_ASSISTENTE = 2000;
export const LIMITE_FILTROS_CAMPO = 4;

// ------------------------------------------------------------
// Filtros da tela (período e campos): aplicados sobre os dados já
// carregados, antes de desenhar e antes da IA do painel.
// ------------------------------------------------------------

export interface IFiltrosTela {
  mesInicio?: number;
  mesFim?: number;
  campos?: { [campo: string]: string };
}

export const aplicarFiltrosTela = (
  dados: { [fonte: string]: Linha[] },
  filtros: IFiltrosTela,
  catalogo: IDescricaoFonte[]
): { [fonte: string]: Linha[] } => {
  const inicio = filtros.mesInicio || 1;
  const fim = filtros.mesFim || 12;
  const campos = filtros.campos || {};
  const ativos = Object.keys(campos).filter(campo => campos[campo] !== undefined && campos[campo] !== '');
  const resultado: { [fonte: string]: Linha[] } = {};
  Object.keys(dados).forEach(fonteId => {
    const fonte = catalogo.filter(item => item.id === fonteId)[0];
    const temCampo = (campo: string): boolean => !!fonte && fonte.campos.some(c => c.chave === campo);
    const filtrarMes = (inicio > 1 || fim < 12) && temCampo('mes');
    const camposDaFonte = ativos.filter(temCampo);
    resultado[fonteId] = (dados[fonteId] || []).filter(linha => {
      if (filtrarMes) {
        const mes = Number(linha.mes);
        // Linha sem mês não entra num período parcial.
        if (!mes || mes < inicio || mes > fim) {
          return false;
        }
      }
      return camposDaFonte.every(campo => String(linha[campo] === undefined || linha[campo] === null ? '' : linha[campo]) === campos[campo]);
    });
  });
  return resultado;
};
export const LIMITE_PERGUNTAS_SUGERIDAS = 6;

export type Linha = { [campo: string]: string | number | boolean | undefined };

const AGREGACOES: Agregacao[] = ['soma', 'media', 'contagem', 'contagemDistinta', 'minimo', 'maximo'];
const FORMATOS: FormatoValor[] = ['moeda', 'numero', 'percentual', 'inteiro'];
export const GRAFICOS: TipoGrafico[] = ['barras', 'barrasEmpilhadas', 'barrasHorizontais', 'linhas', 'rosca'];

// Fontes usadas por uma definição (para carregar só o necessário).
export const fontesUsadas = (definicao: IDefinicaoDashboard): string[] => {
  const lista: string[] = [];
  definicao.secoes.forEach(secao => secao.itens.forEach(item => {
    if (lista.indexOf(item.fonte) < 0) {
      lista.push(item.fonte);
    }
  }));
  return lista;
};

// Ano em que o painel abre (ver filtros.anoPadrao).
export const anoInicialDoDashboard = (definicao: IDefinicaoDashboard, hoje: Date = new Date()): number => {
  const atual = hoje.getFullYear();
  const padrao = definicao.filtros ? definicao.filtros.anoPadrao : undefined;
  if (typeof padrao === 'number') {
    return padrao;
  }
  if (padrao === 'atual') {
    return atual;
  }
  if (padrao === 'proximo') {
    return atual + 1;
  }
  const fontes = fontesUsadas(definicao);
  const soOrcamento = fontes.length > 0 && fontes.every(id => id.indexOf('orcamento.') === 0);
  return soOrcamento && hoje.getMonth() >= 6 ? atual + 1 : atual;
};

// ------------------------------------------------------------
// Intervalo de meses (filtros.intervalo): "De mês/ano até mês/ano".
// Meses no formato "AAAA-MM" (o mesmo do <input type="month">), que
// ordena corretamente como texto. Limites no horário LOCAL, como a tela
// Administrar IA (IaAdminService.consumoDoMes).
// ------------------------------------------------------------

export const LIMITE_MESES_INTERVALO = 24;
export const MESES_INTERVALO_PADRAO = 12;
// Fontes que sabem filtrar pelo intervalo; as demais usam o ano do mês inicial.
export const FONTES_COM_INTERVALO = ['ia.consumo'];

export interface IIntervaloMeses {
  inicio: string;
  fim: string;
}

const NOMES_MESES_INTERVALO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// "2026-12" a partir de uma data (horário local).
export const anoMesDe = (data: Date): string => `${data.getFullYear()}-${('0' + (data.getMonth() + 1)).slice(-2)}`;

const lerAnoMes = (texto: string): { ano: number; mes: number } | undefined => {
  const partes = /^(\d{4})-(\d{2})$/.exec(String(texto || '').trim());
  if (!partes) {
    return undefined;
  }
  const ano = Number(partes[1]);
  const mes = Number(partes[2]);
  return mes >= 1 && mes <= 12 && ano >= 2000 && ano <= 2100 ? { ano, mes } : undefined;
};

export const anoMesValido = (texto: string): boolean => !!lerAnoMes(texto);

// Mês "AAAA-MM" somado de n meses (n pode ser negativo).
const somarMeses = (texto: string, n: number): string => {
  const lido = lerAnoMes(texto) as { ano: number; mes: number };
  return anoMesDe(new Date(lido.ano, lido.mes - 1 + n, 1));
};

// Quantidade de meses do intervalo, contando o inicial e o final.
export const mesesNoIntervalo = (intervalo: IIntervaloMeses): number => {
  const a = lerAnoMes(intervalo.inicio);
  const b = lerAnoMes(intervalo.fim);
  return a && b ? (b.ano * 12 + b.mes) - (a.ano * 12 + a.mes) + 1 : 0;
};

// Padrão ao abrir: os últimos 12 meses, incluindo o mês atual.
export const intervaloPadrao = (hoje: Date = new Date()): IIntervaloMeses => ({
  inicio: anoMesDe(new Date(hoje.getFullYear(), hoje.getMonth() - (MESES_INTERVALO_PADRAO - 1), 1)),
  fim: anoMesDe(new Date(hoje.getFullYear(), hoje.getMonth(), 1))
});

export const rotuloAnoMes = (texto: string): string => {
  const lido = lerAnoMes(texto);
  return lido ? `${NOMES_MESES_INTERVALO[lido.mes - 1]}/${lido.ano}` : texto;
};

// Ajusta o intervalo depois que a pessoa mudou um dos lados: o fim não
// pode ser anterior ao início e o total não passa de 24 meses. O lado
// que a pessoa NÃO mexeu é o que se move. Valores inválidos voltam ao
// padrão (últimos 12 meses).
export const ajustarIntervalo = (
  intervalo: IIntervaloMeses,
  alterado: 'inicio' | 'fim',
  hoje: Date = new Date()
): IIntervaloMeses & { aviso?: string } => {
  if (!anoMesValido(intervalo.inicio) || !anoMesValido(intervalo.fim)) {
    return { ...intervaloPadrao(hoje), aviso: 'Mês inválido: voltou para os últimos 12 meses.' };
  }
  let { inicio, fim } = intervalo;
  let aviso: string | undefined;
  if (mesesNoIntervalo({ inicio, fim }) < 1) {
    if (alterado === 'inicio') {
      fim = inicio;
    } else {
      inicio = fim;
    }
    aviso = 'O fim não pode ser anterior ao início: o período foi ajustado.';
  }
  if (mesesNoIntervalo({ inicio, fim }) > LIMITE_MESES_INTERVALO) {
    if (alterado === 'inicio') {
      fim = somarMeses(inicio, LIMITE_MESES_INTERVALO - 1);
    } else {
      inicio = somarMeses(fim, -(LIMITE_MESES_INTERVALO - 1));
    }
    aviso = `No máximo ${LIMITE_MESES_INTERVALO} meses: o período foi ajustado para ${rotuloAnoMes(inicio)} até ${rotuloAnoMes(fim)}.`;
  }
  return aviso ? { inicio, fim, aviso } : { inicio, fim };
};

// Datas da consulta (horário local): início = 1º dia do mês inicial;
// fim EXCLUSIVO = 1º dia do mês seguinte ao mês final. Passa de novo
// pelo ajuste: nunca sai uma consulta de mais de 24 meses.
export const limitesDoIntervalo = (intervalo: IIntervaloMeses, hoje: Date = new Date()): { inicio: Date; fim: Date } => {
  const valido = ajustarIntervalo(intervalo, 'inicio', hoje);
  const a = lerAnoMes(valido.inicio) as { ano: number; mes: number };
  const b = lerAnoMes(valido.fim) as { ano: number; mes: number };
  return { inicio: new Date(a.ano, a.mes - 1, 1), fim: new Date(b.ano, b.mes, 1) };
};


// ------------------------------------------------------------
// Validação (contra o catálogo de fontes)
// ------------------------------------------------------------

export interface IResultadoValidacao {
  definicao?: IDefinicaoDashboard;
  erros: string[];
  avisos: string[];
}

const semAcento = (texto: string): string =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export const validarDashboard = (
  entrada: string | unknown,
  catalogoDoPortal: IDescricaoFonte[]
): IResultadoValidacao => {

  const erros: string[] = [];
  const avisos: string[] = [];
  let bruto: IDefinicaoDashboard;

  try {
    bruto = (typeof entrada === 'string' ? JSON.parse(entrada) : entrada) as IDefinicaoDashboard;
  } catch (erro) {
    return { erros: [`JSON inválido: ${erro instanceof Error ? erro.message : String(erro)}`], avisos };
  }

  if (!bruto || typeof bruto !== 'object') {
    return { erros: ['O conteúdo não é um objeto JSON.'], avisos };
  }

  // Fontes embutidas: validadas e somadas ao catálogo deste painel.
  const embutidas: IFonteEmbutida[] = [];
  if (bruto.fontesEmbutidas !== undefined) {
    if (!Array.isArray(bruto.fontesEmbutidas)) {
      erros.push('"fontesEmbutidas" deve ser uma lista.');
    } else {
      bruto.fontesEmbutidas.forEach((fonte, f) => {
        const onde = `fontesEmbutidas[${f}]`;
        if (!fonte || typeof fonte !== 'object') {
          erros.push(`${onde}: deve ser um objeto.`);
          return;
        }
        if (typeof fonte.id !== 'string' || !/^planilha\.[A-Za-z0-9_-]+$/.test(fonte.id)) {
          erros.push(`${onde}: "id" deve começar com "${PREFIXO_FONTE_EMBUTIDA}" e ter só letras, números, _ ou - (ex.: "planilha.acoes").`);
          return;
        }
        if (catalogoDoPortal.some(item => item.id === fonte.id) || embutidas.some(item => item.id === fonte.id)) {
          erros.push(`${onde}: id "${fonte.id}" repetido.`);
          return;
        }
        if (!fonte.nome || !String(fonte.nome).trim()) {
          erros.push(`${onde}: informe o "nome".`);
        }
        if (!Array.isArray(fonte.campos) || fonte.campos.length === 0) {
          erros.push(`${onde}: "campos" deve ter pelo menos um campo.`);
          return;
        }
        const chaves: string[] = [];
        let camposOk = true;
        fonte.campos.forEach((campo, c) => {
          if (!campo || typeof campo.chave !== 'string' || !campo.chave || typeof campo.rotulo !== 'string' || TIPOS_CAMPO.indexOf(campo.tipo) < 0) {
            erros.push(`${onde}.campos[${c}]: informe "chave", "rotulo" e "tipo" (${TIPOS_CAMPO.join(', ')}).`);
            camposOk = false;
          } else {
            chaves.push(campo.chave);
          }
        });
        if (!Array.isArray(fonte.linhas)) {
          erros.push(`${onde}: "linhas" deve ser uma lista.`);
          return;
        }
        if (fonte.linhas.length > LIMITE_LINHAS_EMBUTIDAS) {
          erros.push(`${onde}: no máximo ${LIMITE_LINHAS_EMBUTIDAS} linhas.`);
        }
        const desconhecidos: string[] = [];
        fonte.linhas.forEach(linha => {
          Object.keys(linha || {}).forEach(chave => {
            if (chaves.indexOf(chave) < 0 && desconhecidos.indexOf(chave) < 0) {
              desconhecidos.push(chave);
            }
          });
        });
        if (desconhecidos.length > 0) {
          erros.push(`${onde}: as linhas usam campos não declarados: ${desconhecidos.join(', ')}.`);
        }
        if (camposOk) {
          embutidas.push(fonte);
        }
      });
    }
  }
  const catalogo = catalogoDoPortal.concat(embutidas.map(fonte => ({ id: fonte.id, nome: fonte.nome, descricao: fonte.descricao || '', campos: fonte.campos })));
  if (bruto.formato !== FORMATO_DASHBOARD) {
    erros.push(`"formato" deve ser "${FORMATO_DASHBOARD}".`);
  }
  if (!bruto.titulo || !String(bruto.titulo).trim()) {
    erros.push('Informe o "titulo".');
  }
  if (!Array.isArray(bruto.secoes) || bruto.secoes.length === 0) {
    erros.push('"secoes" deve ter pelo menos uma seção.');
    return { erros, avisos };
  }

  const fonteDe = (id: string): IDescricaoFonte | undefined => catalogo.filter(fonte => fonte.id === id)[0];

  const validarCampo = (onde: string, fonte: IDescricaoFonte, campo: string, numerico = false): void => {
    const encontrado = fonte.campos.filter(item => item.chave === campo)[0];
    if (!encontrado) {
      erros.push(`${onde}: o campo "${campo}" não existe na fonte "${fonte.id}". Campos: ${fonte.campos.map(item => item.chave).join(', ')}.`);
    } else if (numerico && encontrado.tipo !== 'numero') {
      erros.push(`${onde}: "${campo}" não é numérico (use agregacao "contagem" ou "contagemDistinta").`);
    }
  };

  const validarMedida = (onde: string, fonte: IDescricaoFonte, medida: IMedida): void => {
    const agregacao = medida.agregacao || 'soma';
    if (AGREGACOES.indexOf(agregacao) < 0) {
      erros.push(`${onde}: agregacao "${agregacao}" inválida. Use: ${AGREGACOES.join(', ')}.`);
      return;
    }
    if (agregacao === 'contagem' && (!medida.medida || medida.medida === '*')) {
      return;
    }
    validarCampo(onde, fonte, medida.medida, agregacao !== 'contagem' && agregacao !== 'contagemDistinta');
  };

  const validarFiltro = (onde: string, fonte: IDescricaoFonte, filtro?: Filtro): void => {
    Object.keys(filtro || {}).forEach(campo => {
      validarCampo(`${onde}.filtro`, fonte, campo);
      const descricao = fonte.campos.filter(item => item.chave === campo)[0];
      if (descricao && descricao.valores) {
        const esperado = (filtro as Filtro)[campo];
        (Array.isArray(esperado) ? esperado : [esperado]).forEach(valor => {
          if ((descricao.valores as string[]).indexOf(String(valor)) < 0) {
            erros.push(`${onde}.filtro: "${String(valor)}" não é um valor de "${campo}". Valores: ${(descricao.valores as string[]).join(', ')}.`);
          }
        });
      }
      // Na criação com IA: o valor precisa existir nos dados (texto exato).
      if (descricao && descricao.valoresExistentes && descricao.valoresExistentes.length > 0) {
        const esperado = (filtro as Filtro)[campo];
        (Array.isArray(esperado) ? esperado : [esperado]).forEach(valor => {
          if ((descricao.valoresExistentes as string[]).indexOf(String(valor)) < 0) {
            const parecidos = (descricao.valoresExistentes as string[])
              .filter(item => semAcento(item).indexOf(semAcento(String(valor))) >= 0 || semAcento(String(valor)).indexOf(semAcento(item)) >= 0)
              .slice(0, 5);
            erros.push(`${onde}.filtro: "${String(valor)}" não existe em "${campo}". Use o texto exato de valoresExistentes${parecidos.length ? ` (parecidos: ${parecidos.join(' | ')})` : ''}.`);
          }
        });
      }
    });
  };

  const anoPadrao = bruto.filtros ? bruto.filtros.anoPadrao : undefined;
  if (anoPadrao !== undefined && anoPadrao !== 'atual' && anoPadrao !== 'proximo' &&
    !(typeof anoPadrao === 'number' && Math.floor(anoPadrao) === anoPadrao && anoPadrao >= 2000 && anoPadrao <= 2100)) {
    erros.push('filtros.anoPadrao deve ser "atual", "proximo" ou um ano (ex.: 2026).');
  }

  const camposFiltro = bruto.filtros ? bruto.filtros.campos : undefined;
  if (camposFiltro !== undefined) {
    if (!Array.isArray(camposFiltro) || camposFiltro.some(campo => typeof campo !== 'string' || !campo)) {
      erros.push('filtros.campos deve ser uma lista de nomes de campo.');
    } else {
      if (camposFiltro.length > LIMITE_FILTROS_CAMPO) {
        erros.push(`filtros.campos: no máximo ${LIMITE_FILTROS_CAMPO} campos.`);
      }
      const usadas = fontesUsadas(bruto).map(fonteDe).filter((f): f is IDescricaoFonte => !!f);
      camposFiltro.forEach(campo => {
        const campoTexto = usadas.some(fonte => fonte.campos.some(c => c.chave === campo && c.tipo === 'texto'));
        if (!campoTexto) {
          erros.push(`filtros.campos: "${campo}" não é um campo de texto de nenhuma fonte usada no painel.`);
        }
      });
    }
  }
  if (bruto.filtros && bruto.filtros.periodo !== undefined && typeof bruto.filtros.periodo !== 'boolean') {
    erros.push('filtros.periodo deve ser true ou false.');
  }
  if (bruto.filtros && bruto.filtros.intervalo !== undefined && typeof bruto.filtros.intervalo !== 'boolean') {
    erros.push('filtros.intervalo deve ser true ou false.');
  }
  if (bruto.filtros && bruto.filtros.intervalo === true) {
    if (bruto.filtros.periodo === true) {
      avisos.push('filtros.periodo é ignorado quando filtros.intervalo é true (o seletor "De … até" substitui ano e período).');
    }
    // TODO: intervalo nas demais fontes; por ora usam o ano do mês inicial.
    const soAno: string[] = [];
    bruto.secoes.forEach(secao => (secao && Array.isArray(secao.itens) ? secao.itens : []).forEach(item => {
      const id = item && typeof item.fonte === 'string' ? item.fonte : '';
      if (id && FONTES_COM_INTERVALO.indexOf(id) < 0 && soAno.indexOf(id) < 0) {
        soAno.push(id);
      }
    }));
    if (soAno.length > 0) {
      avisos.push(`filtros.intervalo: só ${FONTES_COM_INTERVALO.join(', ')} segue o período "De … até"; ${soAno.join(', ')} usa(m) o ano do mês inicial.`);
    }
  }

  bruto.secoes.forEach((secao, s) => {
    const ondeSecao = `secoes[${s}]`;
    if (secao && secao.pagina !== undefined) {
      if (typeof secao.pagina !== 'string' || !secao.pagina.trim()) {
        erros.push(`${ondeSecao}: "pagina" deve ser um texto (ou ser omitido).`);
      } else if (secao.pagina.trim().length > LIMITE_TITULO_PAGINA) {
        erros.push(`${ondeSecao}: "pagina" deve ter no máximo ${LIMITE_TITULO_PAGINA} caracteres.`);
      }
    }
    if (!Array.isArray(secao.itens) || secao.itens.length === 0) {
      erros.push(`${ondeSecao}: "itens" deve ter pelo menos um item.`);
      return;
    }
    secao.itens.forEach((item, i) => {
      const onde = `${ondeSecao}.itens[${i}] (${item && (item as ItemDashboard).titulo ? (item as ItemDashboard).titulo : item && (item as ItemDashboard).tipo})`;
      const fonte = fonteDe(item.fonte);
      if (!fonte) {
        erros.push(`${onde}: fonte "${item.fonte}" não existe. Fontes: ${catalogo.map(f => f.id).join(', ')}.`);
        return;
      }
      if (!item.titulo) {
        avisos.push(`${onde}: sem "titulo".`);
      }
      if ((item as IItemCartao).formato && FORMATOS.indexOf((item as IItemCartao).formato as FormatoValor) < 0) {
        erros.push(`${onde}: formato inválido. Use: ${FORMATOS.join(', ')}.`);
      }
      validarFiltro(onde, fonte, item.filtro);
      const larguraGrade = (item as { larguraGrade?: unknown }).larguraGrade;
      if (larguraGrade !== undefined && !(typeof larguraGrade === 'number' && Math.floor(larguraGrade) === larguraGrade && larguraGrade >= COLUNAS_MIN && larguraGrade <= COLUNAS_MAX)) {
        erros.push(`${onde}: "larguraGrade" deve ser um número inteiro de ${COLUNAS_MIN} a ${COLUNAS_MAX} (6 = meia linha, 12 = linha inteira).`);
      }
      if (item.tipo === 'cartao') {
        validarMedida(onde, fonte, { medida: item.medida, agregacao: item.agregacao });
        if (item.comparar) {
          validarMedida(`${onde}.comparar`, fonte, item.comparar);
          if (item.comparar.filtro !== undefined) {
            validarFiltro(`${onde}.comparar`, fonte, item.comparar.filtro);
          }
        }
      } else if (item.tipo === 'grafico') {
        if (GRAFICOS.indexOf(item.grafico) < 0) {
          erros.push(`${onde}: grafico "${item.grafico}" inválido. Use: ${GRAFICOS.join(', ')}.`);
        }
        validarCampo(`${onde}.dimensao`, fonte, item.dimensao);
        if (item.serieDimensao) {
          validarCampo(`${onde}.serieDimensao`, fonte, item.serieDimensao);
        }
        if (!Array.isArray(item.series) || item.series.length === 0) {
          erros.push(`${onde}: "series" deve ter pelo menos uma medida.`);
        } else {
          item.series.forEach((serie, n) => validarMedida(`${onde}.series[${n}]`, fonte, serie));
        }
        if (item.rotulos !== undefined && ROTULOS_GRAFICO.indexOf(item.rotulos) < 0) {
          erros.push(`${onde}: rotulos "${item.rotulos}" inválido. Use: ${ROTULOS_GRAFICO.join(', ')}.`);
        }
        if (item.altura !== undefined && ALTURAS_GRAFICO.indexOf(item.altura) < 0) {
          erros.push(`${onde}: altura "${item.altura}" inválida. Use: ${ALTURAS_GRAFICO.join(', ')}.`);
        }
        if (item.mostrarValores !== undefined && typeof item.mostrarValores !== 'boolean') {
          erros.push(`${onde}: "mostrarValores" deve ser true ou false.`);
        }
        if (item.alturaPx !== undefined && !(typeof item.alturaPx === 'number' && item.alturaPx >= ALTURA_PX_MIN && item.alturaPx <= ALTURA_PX_MAX)) {
          erros.push(`${onde}: "alturaPx" deve ser um número de ${ALTURA_PX_MIN} a ${ALTURA_PX_MAX}.`);
        }
      } else if (item.tipo === 'tabela') {
        if (item.colunas && item.colunas.length > 0) {
          item.colunas.forEach(coluna => validarCampo(`${onde}.colunas`, fonte, coluna));
        } else {
          (item.dimensoes || []).forEach(dimensao => validarCampo(`${onde}.dimensoes`, fonte, dimensao));
          if (!item.medidas || item.medidas.length === 0) {
            erros.push(`${onde}: informe "colunas" (lista) ou "dimensoes" + "medidas" (agrupada).`);
          } else {
            item.medidas.forEach((medida, n) => validarMedida(`${onde}.medidas[${n}]`, fonte, medida));
          }
        }
      } else {
        erros.push(`${onde}: tipo "${(item as ItemDashboard).tipo}" inválido. Use cartao, grafico ou tabela.`);
      }
    });
  });

  if (bruto.assistente !== undefined && bruto.assistente !== null) {
    const assistente = bruto.assistente as IAssistenteDashboard;
    if (typeof assistente !== 'object' || Array.isArray(assistente)) {
      erros.push('"assistente" deve ser um objeto.');
    } else {
      if (typeof assistente.ativo !== 'boolean') {
        erros.push('assistente: informe "ativo" (true ou false).');
      }
      const escopo = typeof assistente.escopo === 'string' ? assistente.escopo.trim() : '';
      if (!escopo) {
        erros.push('assistente: informe o "escopo" (o assunto que a IA pode responder).');
      } else if (escopo.length > LIMITE_ESCOPO_ASSISTENTE) {
        erros.push(`assistente: o "escopo" deve ter no máximo ${LIMITE_ESCOPO_ASSISTENTE} caracteres.`);
      }
      const usadas = fontesUsadas(bruto);
      if (assistente.fontes !== undefined) {
        if (!Array.isArray(assistente.fontes) || assistente.fontes.length === 0) {
          erros.push('assistente: "fontes" deve ser uma lista com pelo menos uma fonte (ou ser omitido).');
        } else {
          assistente.fontes.forEach(id => {
            if (!fonteDe(id)) {
              erros.push(`assistente.fontes: fonte "${id}" não existe. Fontes: ${catalogo.map(f => f.id).join(', ')}.`);
            } else if (usadas.indexOf(id) < 0) {
              erros.push(`assistente.fontes: "${id}" não é usada por nenhum item do painel (a IA só recebe dados que o painel carrega).`);
            }
          });
        }
      }
      if (assistente.perguntasSugeridas !== undefined) {
        if (!Array.isArray(assistente.perguntasSugeridas) || assistente.perguntasSugeridas.some(p => typeof p !== 'string' || !p.trim())) {
          erros.push('assistente: "perguntasSugeridas" deve ser uma lista de textos.');
        } else if (assistente.perguntasSugeridas.length > LIMITE_PERGUNTAS_SUGERIDAS) {
          avisos.push(`assistente: só as ${LIMITE_PERGUNTAS_SUGERIDAS} primeiras perguntas sugeridas serão exibidas.`);
        }
      }
      if (assistente.camposOcultos !== undefined && (!Array.isArray(assistente.camposOcultos) || assistente.camposOcultos.some(c => typeof c !== 'string'))) {
        erros.push('assistente: "camposOcultos" deve ser uma lista de nomes de campo.');
      }
      if (assistente.modelo !== undefined && (typeof assistente.modelo !== 'string' || !assistente.modelo.trim())) {
        erros.push('assistente: "modelo" deve ser um texto (ex.: "claude-sonnet-5-5") ou ser omitido.');
      }
    }
  }

  return { definicao: erros.length === 0 ? bruto : undefined, erros, avisos };
};

// ------------------------------------------------------------
// Consultas (filtrar, agrupar, agregar)
// ------------------------------------------------------------

const normalizar = (valor: unknown): string =>
  valor === null || valor === undefined ? '' : String(valor).trim().toLowerCase();

export const aplicarFiltro = (linhas: Linha[], filtro?: Filtro): Linha[] => {
  const campos = Object.keys(filtro || {});
  if (campos.length === 0) {
    return linhas;
  }
  return linhas.filter(linha =>
    campos.every(campo => {
      const esperado = (filtro as Filtro)[campo];
      const lista = Array.isArray(esperado) ? esperado : [esperado];
      return lista.some(valor => normalizar(valor) === normalizar(linha[campo]));
    })
  );
};

export const agregar = (linhas: Linha[], medida: IMedida): number => {
  const agregacao = medida.agregacao || 'soma';
  if (agregacao === 'contagem') {
    return medida.medida && medida.medida !== '*'
      ? linhas.filter(linha => linha[medida.medida] !== null && linha[medida.medida] !== undefined && linha[medida.medida] !== '').length
      : linhas.length;
  }
  if (agregacao === 'contagemDistinta') {
    const vistos: string[] = [];
    linhas.forEach(linha => {
      const valor = normalizar(linha[medida.medida]);
      if (valor && vistos.indexOf(valor) < 0) {
        vistos.push(valor);
      }
    });
    return vistos.length;
  }
  const numeros = linhas.map(linha => Number(linha[medida.medida])).filter(numero => isFinite(numero));
  if (numeros.length === 0) {
    return 0;
  }
  if (agregacao === 'media') {
    return numeros.reduce((soma, numero) => soma + numero, 0) / numeros.length;
  }
  if (agregacao === 'minimo') {
    return Math.min(...numeros);
  }
  if (agregacao === 'maximo') {
    return Math.max(...numeros);
  }
  return Math.round(numeros.reduce((soma, numero) => soma + numero, 0) * 100) / 100;
};

export interface IGrupo {
  chave: string;
  valores: { [campo: string]: string | number | boolean | undefined };
  linhas: Linha[];
}

export const agrupar = (linhas: Linha[], campos: string[]): IGrupo[] => {
  const mapa: { [chave: string]: IGrupo } = {};
  const ordem: string[] = [];
  linhas.forEach(linha => {
    const chave = campos.map(campo => String(linha[campo] === null || linha[campo] === undefined ? '' : linha[campo])).join('¦');
    if (!mapa[chave]) {
      const valores: IGrupo['valores'] = {};
      campos.forEach(campo => { valores[campo] = linha[campo]; });
      mapa[chave] = { chave, valores, linhas: [] };
      ordem.push(chave);
    }
    mapa[chave].linhas.push(linha);
  });
  return ordem.map(chave => mapa[chave]);
};

// Farol: verde ≥ 80%, amarelo 70–79%, vermelho < 70%.
export type Farol = 'verde' | 'amarelo' | 'vermelho' | 'semDado';

// Linhas da referência do farol de um cartão (ver comparar.filtro).
export const linhasDaReferencia = (
  linhas: Linha[],
  item: { medida: string; filtro?: Filtro; comparar?: { medida: string; filtro?: Filtro } }
): Linha[] => {
  if (!item.comparar) {
    return [];
  }
  if (item.comparar.filtro !== undefined) {
    return aplicarFiltro(linhas, item.comparar.filtro);
  }
  return item.comparar.medida === item.medida ? linhas : aplicarFiltro(linhas, item.filtro);
};

export const farolDe = (valor: number, referencia: number, direcao: 'maior' | 'menor' = 'maior'): { farol: Farol; percentual?: number } => {
  const a = Math.abs(valor);
  const b = Math.abs(referencia);
  if (!b && !a) {
    return { farol: 'semDado' };
  }
  if (!b) {
    return { farol: 'semDado' };
  }
  const percentual = direcao === 'menor' ? (a === 0 ? 100 : (b / a) * 100) : (a / b) * 100;
  return {
    farol: percentual >= 80 ? 'verde' : percentual >= 70 ? 'amarelo' : 'vermelho',
    percentual: Math.round((a / b) * 1000) / 10
  };
};

// Ordenação "valor desc" | "valor asc" | "dimensao asc" | "<campo> desc".
export const ordenarGrupos = <T extends { rotulo: string; valor: number; ordem?: number | string }>(
  itens: T[],
  ordenar?: string
): T[] => {
  if (!ordenar || ordenar.trim().toLowerCase() === 'nenhum') {
    return itens;
  }
  const [campo, direcao] = ordenar.trim().split(/\s+/);
  const fator = (direcao || 'asc').toLowerCase() === 'desc' ? -1 : 1;
  return itens.slice().sort((a, b) => {
    if (campo === 'valor') {
      return (a.valor - b.valor) * fator;
    }
    const va = a.ordem !== undefined ? a.ordem : a.rotulo;
    const vb = b.ordem !== undefined ? b.ordem : b.rotulo;
    return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR')) * fator;
  });
};
