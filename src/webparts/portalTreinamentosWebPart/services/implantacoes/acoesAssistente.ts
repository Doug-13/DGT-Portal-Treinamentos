// ============================================================
// IMPLANTAÇÕES — ações do Assistente IA (propor → confirmar → gravar)
//
// A IA NUNCA grava. Ela termina a resposta com uma linha
//   PROPOR: {"acoes":[ ... ]}
// O portal confere cada ação contra os dados (projeto, atividade, pessoa,
// datas) e mostra um cartão "Confirmar / Cancelar". Só ao confirmar a
// gravação acontece, com as permissões de quem confirmou (Projetos ›
// Editar), pela mesma base do painel — e entra no Histórico.
//
// Operações (só estas 6):
//   concluir_atividade    {projeto, atividade, data?}   término real (e início, se faltar)
//   iniciar_atividade     {projeto, atividade, data?}   início real
//   atribuir_responsavel  {projeto, atividade, responsavel}
//   observacao_atividade  {projeto, atividade, texto}   acrescenta à observação
//   criar_acao            {projeto, texto, responsavel?, prazo?}   ação da carteira
//   concluir_acao         {projeto, acao (índice), data?}
// projeto = id do projeto; atividade = id da atividade (vêm das consultas).
// ============================================================

export type TipoAcaoIa =
  | 'concluir_atividade'
  | 'iniciar_atividade'
  | 'atribuir_responsavel'
  | 'observacao_atividade'
  | 'criar_acao'
  | 'concluir_acao';

export const TIPOS_ACAO_IA: TipoAcaoIa[] = [
  'concluir_atividade',
  'iniciar_atividade',
  'atribuir_responsavel',
  'observacao_atividade',
  'criar_acao',
  'concluir_acao'
];

export const MAX_PROPOSTAS = 10;

type Registro = Record<string, unknown>;

export interface IPropostaAcao {
  id: string;
  tipo: string;
  projetoId: string;
  projetoNome: string;
  // atividade (id) ou ação da carteira (índice em texto)
  alvo: string;
  descricao: string;
  dados: Record<string, string>;
  erro?: string;
}

// Gravação pronta: documento (caminho) e campos alterados.
export interface IGravacaoAcao {
  caminho: string;
  campos: Registro;
}

// Acesso aos dados do painel (a classe do assistente implementa; os testes simulam).
export interface IFonteAcoes {
  existeProjeto(pid: string): boolean;
  nomeProjeto(pid: string): string;
  atividade(pid: string, id: string): Registro | undefined;
  acoes(pid: string): Registro[];
  // Nomes aceitos como responsável (usuários, equipe, stakeholders DGT e
  // responsáveis já usados no cronograma do projeto).
  pessoas(pid: string): string[];
}

const texto = (v: unknown): string => (v === undefined || v === null ? '' : String(v)).trim();

export const normalizarNome = (v: unknown): string =>
  texto(v).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').toLowerCase();

const dataBr = (iso: string): string =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.substring(8, 10)}/${iso.substring(5, 7)}/${iso.substring(0, 4)}` : iso;

const ehData = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));

const gerarId = (): string => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const caminhoProjeto = (pid: string): string => (pid === 'main' ? '' : `projetos/${pid}/`);

// Separa a linha "PROPOR: {...}" (última linha que começa assim) do texto.
export const extrairPropostas = (saida: string): { texto: string; brutas: Registro[]; invalida: boolean } => {
  const linhas = (saida || '').replace(/\r/g, '').split('\n');
  let k = -1;
  for (let i = linhas.length - 1; i >= 0; i--) {
    if (/^\s*PROPOR:\s*\{/.test(linhas[i])) { k = i; break; }
  }
  if (k < 0) {
    return { texto: saida, brutas: [], invalida: false };
  }
  const json = linhas.slice(k).join('\n').replace(/^\s*PROPOR:\s*/, '');
  const resto = linhas.slice(0, k).join('\n').trim();
  try {
    const obj = JSON.parse(json) as Registro;
    const acoes = Array.isArray(obj.acoes) ? (obj.acoes as Registro[]) : [];
    return { texto: resto, brutas: acoes.slice(0, MAX_PROPOSTAS), invalida: false };
  } catch {
    return { texto: resto, brutas: [], invalida: true };
  }
};

// Pessoa pelo nome: igual (sem acento/maiúsculas) ou, se único, o nome que
// contém o informado ("Fernando" → "Fernando Voigt").
export const acharPessoa = (informado: string, pessoas: string[]): { nome?: string; erro?: string } => {
  const alvo = normalizarNome(informado);
  if (!alvo) { return { erro: 'Responsável não informado.' }; }
  const unicas = pessoas.filter((p, i) => p && pessoas.indexOf(p) === i);
  const iguais = unicas.filter(p => normalizarNome(p) === alvo);
  if (iguais.length === 1) { return { nome: iguais[0] }; }
  const parecidos = unicas.filter(p => normalizarNome(p).indexOf(alvo) >= 0);
  if (parecidos.length === 1) { return { nome: parecidos[0] }; }
  if (parecidos.length > 1) {
    return { erro: `"${informado}" corresponde a mais de uma pessoa: ${parecidos.slice(0, 6).join(', ')}. Diga qual.` };
  }
  return { erro: `"${informado}" não está cadastrado no painel (usuários, equipe ou stakeholders DGT).` };
};

const tituloAtividade = (a: Registro): string => texto(a.titulo) || 'atividade sem título';

// Confere uma ação proposta pela IA. Devolve a proposta com "erro" quando
// não pode ser feita (o cartão mostra o motivo, sem botão Confirmar).
export const validarProposta = (bruta: Registro, fonte: IFonteAcoes, hoje: string): IPropostaAcao => {
  const tipo = texto(bruta.tipo);
  const pid = texto(bruta.projeto);
  const base: IPropostaAcao = {
    id: gerarId(),
    tipo,
    projetoId: pid,
    projetoNome: pid && fonte.existeProjeto(pid) ? fonte.nomeProjeto(pid) : pid,
    alvo: '',
    descricao: '',
    dados: {}
  };
  const falha = (erro: string, descricao?: string): IPropostaAcao => ({ ...base, descricao: descricao || base.descricao || tipo, erro });

  if (TIPOS_ACAO_IA.indexOf(tipo as TipoAcaoIa) < 0) {
    return falha(`Operação "${tipo}" não é permitida ao assistente.`);
  }
  if (!pid || !fonte.existeProjeto(pid)) {
    return falha(`Projeto "${pid}" não encontrado.`);
  }
  const proj = base.projetoNome;

  if (tipo === 'criar_acao') {
    const t = texto(bruta.texto).substring(0, 300);
    const prazo = texto(bruta.prazo);
    if (!t) { return falha('Descreva a ação.', `Criar ação em ${proj}`); }
    if (prazo && !ehData(prazo)) { return falha(`Prazo inválido: ${prazo} (use AAAA-MM-DD).`, `Criar ação em ${proj}`); }
    let resp = '';
    if (texto(bruta.responsavel)) {
      const p = acharPessoa(texto(bruta.responsavel), fonte.pessoas(pid));
      if (p.erro) { return falha(p.erro, `Criar ação "${t}" em ${proj}`); }
      resp = p.nome || '';
    }
    return {
      ...base,
      alvo: 'nova',
      dados: { texto: t, responsavel: resp, prazo },
      descricao: `Criar a ação "${t}" em ${proj}${resp ? `, responsável ${resp}` : ''}${prazo ? `, prazo ${dataBr(prazo)}` : ''}.`
    };
  }

  if (tipo === 'concluir_acao') {
    const indice = Number(bruta.acao);
    const lista = fonte.acoes(pid);
    const a = Number.isInteger(indice) && indice >= 0 ? lista[indice] : undefined;
    const data = texto(bruta.data) || hoje;
    if (!a || !texto(a.t)) { return falha(`Ação ${texto(bruta.acao)} não encontrada em ${proj}.`, `Concluir ação em ${proj}`); }
    if (a.ok) { return falha(`A ação "${texto(a.t)}" já foi realizada em ${dataBr(texto(a.ok))}.`, `Concluir ação "${texto(a.t)}"`); }
    if (!ehData(data) || data > hoje) { return falha(`Data inválida: ${data} (AAAA-MM-DD, até hoje).`, `Concluir ação "${texto(a.t)}"`); }
    return {
      ...base,
      alvo: String(indice),
      dados: { data, texto: texto(a.t) },
      descricao: `Marcar como realizada em ${dataBr(data)} a ação "${texto(a.t)}" de ${proj}.`
    };
  }

  // Operações sobre uma atividade do cronograma.
  const id = texto(bruta.atividade);
  const a = id ? fonte.atividade(pid, id) : undefined;
  if (!a) { return falha(`Atividade "${id}" não encontrada em ${proj}. Busque a atividade antes de propor.`); }
  const titulo = tituloAtividade(a);
  base.alvo = id;

  if (tipo === 'concluir_atividade' || tipo === 'iniciar_atividade') {
    const data = texto(bruta.data) || hoje;
    const desc = `${tipo === 'concluir_atividade' ? 'Concluir' : 'Registrar o início de'} "${titulo}" (${proj})`;
    if (!ehData(data) || data > hoje) { return falha(`Data inválida: ${data} (AAAA-MM-DD, até hoje).`, desc); }
    if (tipo === 'concluir_atividade') {
      if (texto(a.fimReal)) { return falha(`Já concluída em ${dataBr(texto(a.fimReal))}.`, desc); }
      if (texto(a.inicioReal) && texto(a.inicioReal) > data) { return falha(`O término (${dataBr(data)}) não pode ser antes do início real (${dataBr(texto(a.inicioReal))}).`, desc); }
      return { ...base, dados: { data }, descricao: `Concluir "${titulo}" (${proj}) com término real em ${dataBr(data)}${texto(a.inicioReal) ? '' : ' (o início real também fica nessa data)'}.` };
    }
    if (texto(a.inicioReal)) { return falha(`O início já está registrado em ${dataBr(texto(a.inicioReal))}.`, desc); }
    return { ...base, dados: { data }, descricao: `Registrar o início real de "${titulo}" (${proj}) em ${dataBr(data)}.` };
  }

  if (tipo === 'atribuir_responsavel') {
    const p = acharPessoa(texto(bruta.responsavel), fonte.pessoas(pid));
    const desc = `Atribuir "${titulo}" (${proj})`;
    if (p.erro) { return falha(p.erro, desc); }
    if (normalizarNome(a.resp) === normalizarNome(p.nome)) { return falha(`${p.nome} já é o responsável.`, desc); }
    return {
      ...base,
      dados: { responsavel: p.nome || '' },
      descricao: `Atribuir "${titulo}" (${proj}) a ${p.nome}${texto(a.resp) ? ` (hoje: ${texto(a.resp)})` : ''}.`
    };
  }

  // observacao_atividade
  const t = texto(bruta.texto).substring(0, 300);
  if (!t) { return falha('Escreva a observação.', `Observação em "${titulo}"`); }
  return { ...base, dados: { texto: t }, descricao: `Acrescentar à observação de "${titulo}" (${proj}): "${t}".` };
};

// Campos a gravar (lidos de novo na hora de confirmar: os dados podem ter
// mudado desde a proposta).
export const gravacaoDaProposta = (p: IPropostaAcao, fonte: IFonteAcoes, hoje: string): IGravacaoAcao | { erro: string } => {
  // Revalida com os dados atuais.
  const bruta: Registro = { tipo: p.tipo, projeto: p.projetoId };
  if (p.tipo === 'criar_acao') { Object.assign(bruta, p.dados); }
  else if (p.tipo === 'concluir_acao') { Object.assign(bruta, { acao: p.alvo, data: p.dados.data }); }
  else { Object.assign(bruta, { atividade: p.alvo }, p.dados); }
  const atual = validarProposta(bruta, fonte, hoje);
  if (atual.erro) { return { erro: atual.erro }; }

  const raiz = caminhoProjeto(p.projetoId);

  if (p.tipo === 'criar_acao' || p.tipo === 'concluir_acao') {
    const lista = fonte.acoes(p.projetoId).map(a => ({ ...a }));
    if (p.tipo === 'criar_acao') {
      lista.push({ t: atual.dados.texto, r: atual.dados.responsavel || '', d: atual.dados.prazo || '' });
    } else {
      const k = Number(p.alvo);
      if (texto(lista[k].t) !== atual.dados.texto) { return { erro: 'A lista de ações mudou desde a proposta: peça de novo.' }; }
      lista[k] = { ...lista[k], ok: atual.dados.data };
    }
    return { caminho: `${raiz}config/projeto`, campos: { acoes: lista } };
  }

  const a = fonte.atividade(p.projetoId, p.alvo) || {};
  const caminho = `${raiz}atividades/${p.alvo}`;
  if (p.tipo === 'concluir_atividade') {
    // pctReal: mesma regra do painel (término real = 100%)
    return { caminho, campos: { inicioReal: texto(a.inicioReal) || atual.dados.data, fimReal: atual.dados.data, pctReal: 100 } };
  }
  if (p.tipo === 'iniciar_atividade') {
    return { caminho, campos: { inicioReal: atual.dados.data, pctReal: 50 } };
  }
  if (p.tipo === 'atribuir_responsavel') {
    return { caminho, campos: { resp: atual.dados.responsavel } };
  }
  const anterior = texto(a.obs);
  return { caminho, campos: { obs: (anterior ? `${anterior} | ${atual.dados.texto}` : atual.dados.texto).substring(0, 2000) } };
};
