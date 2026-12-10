// ============================================================
// KITS — SOFTWARES BRIDGEFY (GO, com o módulo Ela Segura, e Data)
//
// Fonte: aba Softwares da planilha "Reunião Suprimentos – LPUs,
// Servidores e Estações" (10/12/2026).
//
// Os itens ficam na mesma tabela do catálogo de kits (dgt_kititem),
// com dgt_tipo = 'software'. O SEED abaixo é o padrão do sistema; o
// que estiver gravado no Dataverse vale por cima dele (mesma regra
// dos demais itens da aba Kits). Quando Suprimentos devolver códigos
// ou sufixos, a atualização é SÓ DE DADOS: edite o registro na tabela
// (catálogo já importado) ou o seed (catálogo ainda no padrão).
//
// Regras:
//   • Sem preço, custo ou margem: o valor fica no CIGAM e na planilha
//     de precificação.
//   • codigoCigam é TEXTO (10 dígitos); nunca converter para número.
//   • Item sem código não pode ser selecionado em B.O.M. nem em
//     proposta (softwareSelecionavel).
//   • Identidade: solução + referência. As 4 linhas de BD12 têm a
//     mesma referência; até Suprimentos definir o sufixo, o código
//     CIGAM desempata na chave. Não há restrição de unicidade.
//   • Ela Segura: tipoCobranca (implantação/mensalidade) ainda não
//     decidido; o campo existe e fica vazio (1 registro por porte).
// ============================================================

export type StatusSoftware =
  | 'ok'
  | 'aguardando_codigo'
  | 'pendente_definicao'
  | 'corrigir_descricao_cigam';

export type TipoCobrancaSoftware = 'implantacao' | 'mensalidade';

// Linha do seed (formato da planilha de Suprimentos).
export interface ISoftwareSeed {
  solucao: string;
  modulo: string;
  grupo: string;
  referencia: string;
  // Nome comercial: é o que aparece nas telas.
  nome: string;
  codigoLegado: string | null;
  codigoCigam: string | null;
  // Só no detalhe técnico: tem erros conhecidos (BD08, BD14–BD16).
  descricaoCigam: string | null;
  status: StatusSoftware;
  pendencia: string | null;
}

// Dados guardados em dgt_atributos (JSON) do item de software. Nome
// comercial e código CIGAM ficam nas colunas dgt_name e dgt_codigo.
export interface IDadosSoftware {
  solucao: string;
  modulo: string;
  grupo: string;
  referencia: string;
  codigoLegado: string | null;
  descricaoCigam: string | null;
  status: StatusSoftware;
  pendencia: string | null;
  // Faixa de população (Ela Segura). null = sem limite / não se aplica.
  populacaoMin: number | null;
  populacaoMax: number | null;
  // Reservado (R7): preencher só quando Suprimentos e Comercial
  // decidirem por códigos separados de implantação e mensalidade.
  tipoCobranca?: TipoCobrancaSoftware;
}

// Software em uso na tela (seed ou gravado).
export interface ISoftwareCatalogo extends IDadosSoftware {
  chave: string;
  nome: string;
  codigoCigam: string | null;
  ativo: boolean;
}

// ------------------------------------------------------------
// Seed — fonte da verdade (valores exatamente como a planilha)
// ------------------------------------------------------------

const PENDENCIA_ELA_SEGURA = 'Código não existe; definir se implantação e mensalidade terão códigos separados (7 ou 14).';
const PENDENCIA_BD12 = 'Referência BD12 repetida em 4 itens; Suprimentos vai definir sufixo (ex.: BD12-A a D).';
const PENDENCIA_UNE = 'Descrição no CIGAM com prefixo UNE; confirmar e padronizar como BRIDGEFY DATA.';

const elaSegura = (referencia: string, nome: string): ISoftwareSeed => ({
  solucao: 'GO',
  modulo: 'Ela Segura',
  grupo: 'Licença por porte',
  referencia,
  nome,
  codigoLegado: null,
  codigoCigam: null,
  descricaoCigam: null,
  status: 'aguardando_codigo',
  pendencia: PENDENCIA_ELA_SEGURA
});

const data = (
  grupo: string,
  referencia: string,
  nome: string,
  codigoLegado: string,
  codigoCigam: string,
  descricaoCigam: string,
  status: StatusSoftware = 'ok',
  pendencia: string | null = null
): ISoftwareSeed => ({
  solucao: 'Data',
  modulo: 'Data',
  grupo,
  referencia,
  nome,
  codigoLegado,
  codigoCigam,
  descricaoCigam,
  status,
  pendencia
});

export const SEED_SOFTWARES: ISoftwareSeed[] = [
  elaSegura('Porte I', 'Bridgefy Ela Segura — Porte I (Até 20.000 hab.)'),
  elaSegura('Porte II', 'Bridgefy Ela Segura — Porte II (20.001 a 50.000 hab.)'),
  elaSegura('Porte III', 'Bridgefy Ela Segura — Porte III (50.001 a 100.000 hab.)'),
  elaSegura('Porte IV', 'Bridgefy Ela Segura — Porte IV (100.001 a 200.000 hab.)'),
  elaSegura('Porte V', 'Bridgefy Ela Segura — Porte V (200.001 a 500.000 hab.)'),
  elaSegura('Porte VI', 'Bridgefy Ela Segura — Porte VI (500.001 a 1.000.000 hab.)'),
  elaSegura('Porte VII', 'Bridgefy Ela Segura — Porte VII (Acima de 1.000.000 hab.)'),

  data('Pacote (start)', 'BD01', 'Licença BD01 — Basic (start)', 'VGD01', '3300990022', 'BRIDGEFY DATA ESSENTIAL BD01'),
  data('Pacote (start)', 'BD02', 'Licença BD02 — Business (start)', 'VGD02', '3300990023', 'BRIDGEFY DATA BUSINESS BD02'),
  data('Pacote (start)', 'BD03', 'Licença BD03 — Enterprise (start)', 'VGD03', '3300990024', 'BRIDGEFY DATA ENTERPRISE BD03'),
  data('Pacote (mensal)', 'BD01-M', 'Licença BD01-M — Basic (mensal)', 'VGD01-M', '3300990038', 'BRIDGEFY DATA ESSENTIAL MENSAL BD01-M'),
  data('Pacote (mensal)', 'BD02-M', 'Licença BD02-M — Business (mensal)', 'VGD02-M', '3300990039', 'BRIDGEFY DATA BUSINESS MENSAL BD02-M'),
  data('Pacote (mensal)', 'BD03-M', 'Licença BD03-M — Enterprise (mensal)', 'VGD03-M', '3300990040', 'BRIDGEFY DATA ENTERPRISE MENSAL BD03-M'),
  data('Adicional', 'BD04', 'Pack com 2 indicadores', 'VGD04', '6200050037', 'BRIDGEFY DATA ADICIONAL PACK 2 INDICADORES BD04'),
  data('Adicional', 'BD05', 'Aba com 4 indicadores', 'VGD05', '6200050038', 'BRIDGEFY DATA ADICIONAL ABA 4 INDICADORES BD05'),
  data('Adicional', 'BD06', 'Aba com 6 indicadores', 'VGD06', '6200050039', 'BRIDGEFY DATA ADICIONAL ABA 6 INDICADORES BD06'),
  data('Adicional', 'BD07', 'Aba com mapa estático', 'VGD07', '6200050040', 'BRIDGEFY DATA ADICIONAL ABA MAPA ESTÁTICO BD07'),
  data('Adicional', 'BD08', 'Aba com mapa interativo (até 3 interações)', 'VGD08', '6200050041', 'BRIDGEFDATA ADICIONAL ABA MAPA INTERATIVO-3 INTERAÇÕES BD08',
    'corrigir_descricao_cigam', 'Descrição no CIGAM com erro ("BRIDGEFDATA").'),
  data('Adicional', 'BD09', 'Usuário — custo por usuário', 'VGD09', '6200050045', 'BRIDGEFY DATA ADICIONAL CUSTO POR USUÁRIO BD09'),
  data('Adicional', 'BD10', 'Infraestrutura de armazenamento 20GB', 'VGD10', '6200050047', 'BRIDGEFY DATA ADICIONAL INFRA DE ARMAZENAMENTO 20GB BD10'),
  data('Adicional', 'BD11', 'Base de dados adicional', 'VGD11', '6200050048', 'BRIDGEFY DATA ADICIONAL BASE DE DADOS BD11'),
  data('Adicional', 'BD12', 'Consultoria de análise de requisitos e mapeamento de variáveis', 'VGD12', '6200050043', 'BRIDGEFY DATA ADICIONAL MAPEAMENTO DE VARIÁVEIS BD12',
    'pendente_definicao', PENDENCIA_BD12),
  data('Adicional', 'BD12', 'Desenvolvimento e customização (layout)', 'VGD12', '6200050044', 'BRIDGEFY DATA ADICIONAL DESENV. E CUSTOM. (LAYOUT) BD12',
    'pendente_definicao', PENDENCIA_BD12),
  data('Adicional', 'BD12', 'Desenvolvimento de pipeline de coleta e tratamento de dados', 'VGD12', '6200050046', 'BRIDGEFY DATA ADICIONAL DESENVOLVIMENTO DE PCL BD12',
    'pendente_definicao', PENDENCIA_BD12),
  data('Adicional', 'BD12', 'Desenvolvimento e customização (sistema)', 'VGD12', '6200050049', 'BRIDGEFY DATA ADICIONAL DESENV. E CUSTOM. (SISTEMA) BD12',
    'pendente_definicao', PENDENCIA_BD12),
  data('Adicional', 'BD13', 'Pack com 5 usuários', 'VGD13', '6200050050', 'BRIDGEFY DATA ADICIONAL PACK 5 USUARIOS BD13'),
  data('Adicional', 'BD14', 'Infraestrutura Cloud', 'VGD14', '6200050051', 'UNE INFRAESTRUTURA CLOUD VGD14 UNITARIO',
    'pendente_definicao', PENDENCIA_UNE),
  data('Adicional', 'BD15', 'Manutenção e suporte de integrações', 'VGD15', '6200050052', 'UNE MANTENIMENTO E SUPORTE INTEGRACOES VGD15 HR',
    'pendente_definicao', PENDENCIA_UNE),
  data('Adicional', 'BD16', 'Desenvolvimento de integrações', 'VGD16', '6200050053', 'UNE DESENVOLVIMENTO DE INTEGRACOES VGD16 POR HORA',
    'pendente_definicao', PENDENCIA_UNE),

  {
    solucao: 'GO',
    modulo: 'Despacho de ocorrência',
    grupo: 'Adicional por usuário',
    referencia: 'APP01-M',
    nome: 'App de despacho por usuário (mensal)',
    codigoLegado: null,
    codigoCigam: '3300990048',
    descricaoCigam: 'BRIDGEFY SAFEWAY ADICIO. APP DESPACHO POR USUARIO APP01-M',
    status: 'pendente_definicao',
    pendencia: 'Só existe no CIGAM (descrição com prefixo SAFEWAY); validar se segue ativo e se entra na tabela de precificação.'
  }
];

// Faixas de população do Ela Segura (R6). Guardadas como números para
// permitir a seleção automática por município no futuro (não
// implementada). populacaoMax null = sem limite superior.
export const PORTES_ELA_SEGURA: Array<{ referencia: string; populacaoMin: number; populacaoMax: number | null }> = [
  { referencia: 'Porte I', populacaoMin: 0, populacaoMax: 20000 },
  { referencia: 'Porte II', populacaoMin: 20001, populacaoMax: 50000 },
  { referencia: 'Porte III', populacaoMin: 50001, populacaoMax: 100000 },
  { referencia: 'Porte IV', populacaoMin: 100001, populacaoMax: 200000 },
  { referencia: 'Porte V', populacaoMin: 200001, populacaoMax: 500000 },
  { referencia: 'Porte VI', populacaoMin: 500001, populacaoMax: 1000000 },
  { referencia: 'Porte VII', populacaoMin: 1000001, populacaoMax: null }
];

// ------------------------------------------------------------
// Chave, rótulos e ordem
// ------------------------------------------------------------

const slug = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// Chave interna (dgt_chave): software:<solução>:<referência>, mais o
// tipo de cobrança quando existir e, só quando a mesma solução +
// referência se repete, o código CIGAM como desempate (BD12).
export const chaveSoftware = (
  item: { solucao: string; referencia: string; codigoCigam: string | null; tipoCobranca?: TipoCobrancaSoftware },
  referenciaRepetida = false
): string => {
  const partes = ['software', slug(item.solucao), slug(item.referencia)];
  if (item.tipoCobranca) {
    partes.push(item.tipoCobranca);
  }
  if (referenciaRepetida && item.codigoCigam && item.codigoCigam.trim()) {
    partes.push(item.codigoCigam.trim());
  }
  return partes.join(':');
};

const faixaDoPorte = (solucao: string, modulo: string, referencia: string): { populacaoMin: number | null; populacaoMax: number | null } => {
  const porte = solucao === 'GO' && modulo === 'Ela Segura'
    ? PORTES_ELA_SEGURA.filter(p => p.referencia === referencia)[0]
    : undefined;
  return porte
    ? { populacaoMin: porte.populacaoMin, populacaoMax: porte.populacaoMax }
    : { populacaoMin: null, populacaoMax: null };
};

// Softwares do padrão do sistema, já com chave e faixa de população.
export const softwaresBridgefyPadrao = (): ISoftwareCatalogo[] => {
  const contagem: Record<string, number> = {};
  const identidade = (s: ISoftwareSeed): string => `${slug(s.solucao)}|${slug(s.referencia)}`;
  SEED_SOFTWARES.forEach(s => { contagem[identidade(s)] = (contagem[identidade(s)] || 0) + 1; });

  return SEED_SOFTWARES.map(s => ({
    chave: chaveSoftware(s, contagem[identidade(s)] > 1),
    nome: s.nome,
    codigoCigam: s.codigoCigam,
    ativo: true,
    solucao: s.solucao,
    modulo: s.modulo,
    grupo: s.grupo,
    referencia: s.referencia,
    codigoLegado: s.codigoLegado,
    descricaoCigam: s.descricaoCigam,
    status: s.status,
    pendencia: s.pendencia,
    ...faixaDoPorte(s.solucao, s.modulo, s.referencia)
  }));
};

// Catálogo EM USO pelo montador de B.O.M. (padrão + o que veio do
// Dataverse). KitsService.aplicarNoMontador troca o conteúdo.
let softwaresEmUso: ISoftwareCatalogo[] = softwaresBridgefyPadrao();

export const softwaresBridgefyEmUso = (): ISoftwareCatalogo[] => softwaresEmUso;

export const aplicarSoftwaresBridgefy = (lista: ISoftwareCatalogo[]): void => {
  softwaresEmUso = lista.slice();
};

export const restaurarSoftwaresBridgefyPadrao = (): void => {
  softwaresEmUso = softwaresBridgefyPadrao();
};

export const ROTULO_SEM_CODIGO = 'Aguardando código (Suprimentos)';

export const ROTULOS_STATUS: Record<StatusSoftware, string> = {
  ok: 'OK',
  aguardando_codigo: ROTULO_SEM_CODIGO,
  pendente_definicao: 'Pendente de definição',
  corrigir_descricao_cigam: 'Corrigir descrição no CIGAM'
};

export const rotuloStatus = (status: string): string =>
  (ROTULOS_STATUS as Record<string, string>)[status] || status;

export const temCodigo = (s: Pick<ISoftwareCatalogo, 'codigoCigam'>): boolean =>
  !!s.codigoCigam && s.codigoCigam.trim().length > 0;

export const codigoParaTela = (s: Pick<ISoftwareCatalogo, 'codigoCigam'>): string =>
  temCodigo(s) ? (s.codigoCigam as string).trim() : ROTULO_SEM_CODIGO;

// R4: sem código CIGAM (ou desativado) não entra em B.O.M. nem em
// proposta. Todo fluxo que vier a oferecer estes softwares deve usar
// esta função para habilitar a escolha.
export const softwareSelecionavel = (s: Pick<ISoftwareCatalogo, 'codigoCigam' | 'ativo'>): boolean =>
  s.ativo && temCodigo(s);

// Faixa de população em texto (detalhe técnico).
export const faixaPopulacao = (s: Pick<IDadosSoftware, 'populacaoMin' | 'populacaoMax'>): string => {
  const n = (v: number): string => v.toLocaleString('pt-BR');
  if (s.populacaoMin === null && s.populacaoMax === null) {
    return '';
  }
  if (s.populacaoMax === null) {
    return `Acima de ${n(Math.max(0, (s.populacaoMin || 0) - 1))} hab.`;
  }
  if (!s.populacaoMin) {
    return `Até ${n(s.populacaoMax)} hab.`;
  }
  return `${n(s.populacaoMin)} a ${n(s.populacaoMax)} hab.`;
};

// Ordem das soluções e dos grupos na tela. Grupo fora da lista vai
// para o fim, na ordem em que aparece.
const ORDEM_SOLUCOES = ['GO', 'Data'];
const ORDEM_GRUPOS = ['Pacote (start)', 'Pacote (mensal)', 'Adicional'];

const posicao = (lista: string[], valor: string): number => {
  const i = lista.indexOf(valor);
  return i < 0 ? lista.length : i;
};

export interface IGrupoSoftwares {
  solucao: string;
  modulo: string;
  grupo: string;
  itens: ISoftwareCatalogo[];
}

// Agrupa por solução → módulo → grupo, mantendo a ordem de entrada
// dentro de cada grupo (Data: Pacote (start) → Pacote (mensal) →
// Adicional).
export const agruparSoftwares = (softwares: ISoftwareCatalogo[]): IGrupoSoftwares[] => {
  const grupos: IGrupoSoftwares[] = [];
  const primeira: Record<string, number> = {};
  softwares.forEach((s, i) => {
    const id = `${s.solucao}|${s.modulo}|${s.grupo}`;
    let grupo = grupos.filter(g => `${g.solucao}|${g.modulo}|${g.grupo}` === id)[0];
    if (!grupo) {
      grupo = { solucao: s.solucao, modulo: s.modulo, grupo: s.grupo, itens: [] };
      grupos.push(grupo);
    }
    grupo.itens.push(s);
    if (primeira[`m:${s.solucao}|${s.modulo}`] === undefined) {
      primeira[`m:${s.solucao}|${s.modulo}`] = i;
    }
    if (primeira[`g:${id}`] === undefined) {
      primeira[`g:${id}`] = i;
    }
  });
  return grupos.sort((a, b) =>
    posicao(ORDEM_SOLUCOES, a.solucao) - posicao(ORDEM_SOLUCOES, b.solucao) ||
    (posicao(ORDEM_SOLUCOES, a.solucao) === ORDEM_SOLUCOES.length ? a.solucao.localeCompare(b.solucao) : 0) ||
    primeira[`m:${a.solucao}|${a.modulo}`] - primeira[`m:${b.solucao}|${b.modulo}`] ||
    posicao(ORDEM_GRUPOS, a.grupo) - posicao(ORDEM_GRUPOS, b.grupo) ||
    primeira[`g:${a.solucao}|${a.modulo}|${a.grupo}`] - primeira[`g:${b.solucao}|${b.modulo}|${b.grupo}`]);
};

// ------------------------------------------------------------
// Item do catálogo (dgt_kititem) ⇄ software
// ------------------------------------------------------------

// Formato mínimo do item da aba Kits (IItemKit), sem depender do
// KitsService (que carrega o acesso ao Dataverse).
export interface IItemSoftwareBase {
  chave: string;
  codigo: string;
  descricao: string;
  ativo: boolean;
  ordem?: number;
  atributos: { software?: unknown };
}

const textoOuNulo = (valor: unknown): string | null => {
  const t = valor === undefined || valor === null ? '' : String(valor).trim();
  return t ? t : null;
};

const numeroOuNulo = (valor: unknown): number | null => {
  if (valor === undefined || valor === null || valor === '') {
    return null;
  }
  const n = Number(valor);
  return isNaN(n) ? null : n;
};

const STATUS_VALIDOS: StatusSoftware[] = ['ok', 'aguardando_codigo', 'pendente_definicao', 'corrigir_descricao_cigam'];

export const dadosDoSoftware = (s: ISoftwareCatalogo): IDadosSoftware => ({
  solucao: s.solucao,
  modulo: s.modulo,
  grupo: s.grupo,
  referencia: s.referencia,
  codigoLegado: s.codigoLegado,
  descricaoCigam: s.descricaoCigam,
  status: s.status,
  pendencia: s.pendencia,
  populacaoMin: s.populacaoMin,
  populacaoMax: s.populacaoMax,
  ...(s.tipoCobranca ? { tipoCobranca: s.tipoCobranca } : {})
});

export const softwareDoItem = (item: IItemSoftwareBase): ISoftwareCatalogo => {
  const d = (item.atributos.software || {}) as Partial<IDadosSoftware>;
  const codigoCigam = textoOuNulo(item.codigo);
  const status = STATUS_VALIDOS.indexOf(d.status as StatusSoftware) >= 0
    ? d.status as StatusSoftware
    : (codigoCigam ? 'ok' : 'aguardando_codigo');
  const tipoCobranca = d.tipoCobranca === 'implantacao' || d.tipoCobranca === 'mensalidade' ? d.tipoCobranca : undefined;
  return {
    chave: item.chave,
    nome: item.descricao,
    codigoCigam,
    ativo: item.ativo,
    solucao: textoOuNulo(d.solucao) || 'Outros',
    modulo: textoOuNulo(d.modulo) || textoOuNulo(d.solucao) || 'Outros',
    grupo: textoOuNulo(d.grupo) || '—',
    referencia: textoOuNulo(d.referencia) || '',
    codigoLegado: textoOuNulo(d.codigoLegado),
    descricaoCigam: textoOuNulo(d.descricaoCigam),
    status,
    pendencia: textoOuNulo(d.pendencia),
    populacaoMin: numeroOuNulo(d.populacaoMin),
    populacaoMax: numeroOuNulo(d.populacaoMax),
    ...(tipoCobranca ? { tipoCobranca } : {})
  };
};

// Itens do padrão que um registro gravado já substitui com OUTRA
// chave: mesma solução e mesmo código CIGAM. Acontece quando
// Suprimentos troca a referência (BD12 → BD12-A) no seed depois de o
// catálogo ter sido importado: sem isto, o item apareceria duas vezes.
// (Mesma chave já é resolvida pela regra geral: o gravado vence.)
export const chavesPadraoSubstituidas = (
  padrao: Array<{ chave: string; solucao: string; codigoCigam: string | null }>,
  gravados: Array<{ chave: string; solucao: string; codigoCigam: string | null }>
): string[] => {
  const chavesGravadas: Record<string, boolean> = {};
  const codigosGravados: Record<string, boolean> = {};
  gravados.forEach(g => {
    chavesGravadas[g.chave] = true;
    if (g.codigoCigam && g.codigoCigam.trim()) {
      codigosGravados[`${slug(g.solucao)}|${g.codigoCigam.trim()}`] = true;
    }
  });
  return padrao
    .filter(p => !chavesGravadas[p.chave] && !!p.codigoCigam && !!p.codigoCigam.trim() &&
      codigosGravados[`${slug(p.solucao)}|${(p.codigoCigam as string).trim()}`])
    .map(p => p.chave);
};
