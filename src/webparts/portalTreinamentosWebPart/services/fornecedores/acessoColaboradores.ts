// ============================================================
// FORNECEDORES — ACESSO AOS COLABORADORES DOS PRESTADORES
// (cálculo puro, testável)
//
// O administrador do módulo define, pessoa a pessoa (aba Acessos),
// o que cada um vê dos colaboradores dos terceiros:
//
//   Nenhum    → não vê a seção Colaboradores nem as linhas do
//               histórico sobre colaboradores;
//   Sem CPF   → vê nomes, funções, documentos (ASO, NR) e
//               observações; o CPF nem é lido do Dataverse;
//   Completo  → vê tudo, inclusive o CPF.
//
// Sem regra gravada vale o PADRÃO (Sem CPF). Administrador do portal
// e administrador do módulo veem sempre tudo.
//
// O CPF continua protegido também pelo perfil de segurança de campo
// "DGT - Fornecedores - CPF de colaboradores": "Completo" sem o perfil
// mostra o CPF vazio. A regra desta tela é aplicada no portal; a
// proteção do Dataverse (Security Roles e perfis de campo) segue
// valendo por baixo.
// ============================================================

export type NivelColaboradores = 'nenhum' | 'semCpf' | 'completo';

// Permissões extras por pessoa (coluna dgt_permissoes, lista JSON), sem
// precisar ser administrador do módulo:
//   tiposDocumento   → cria e edita tipos de documento (o administrador
//                      do módulo já pode, sem marcar);
//   consultasManuais → executa e vê as consultas manuais (antecedentes
//                      criminais). Dado sensível: vale só para quem tem a
//                      marcação, inclusive administradores. O plugin
//                      confere de novo no servidor.
export type PermissaoFornecedores = 'tiposDocumento' | 'consultasManuais' | 'prestadores';

export const PERMISSOES_FORNECEDORES: Array<{ id: PermissaoFornecedores; rotulo: string; descricao: string }> = [
  { id: 'tiposDocumento', rotulo: 'Gerencia tipos de documento', descricao: 'Cria e edita tipos de documento sem ser administrador do módulo.' },
  { id: 'consultasManuais', rotulo: 'Executa consultas manuais', descricao: 'Consulta antecedentes criminais de sócios/representantes e vê o resultado. Vale também para administradores: marque só quem precisa.' },
  { id: 'prestadores', rotulo: 'Gerencia prestadores terceiros', descricao: 'Vê a aba "Gestão de prestadores terceiros": documentos de todos os prestadores, vencimentos e exportação para Excel, sem CPF (ex.: técnico de segurança).' }
];

// Linha de dgt_fornecedoracesso (uma por pessoa com regra própria).
export interface IAcessoColaboradores {
  id: string;
  usuarioId: string;
  usuarioNome: string;
  nivel: NivelColaboradores;
  permissoes: PermissaoFornecedores[];
  alteradoPor: string;
  alteradoEm: string;
}

// Valor gravado em dgt_permissoes → lista conhecida (ignora o resto).
export const lerPermissoes = (valor: unknown): PermissaoFornecedores[] => {
  let lista: unknown = [];
  try {
    lista = typeof valor === 'string' && valor.trim() ? JSON.parse(valor) : [];
  } catch {
    lista = [];
  }
  const conhecidas = PERMISSOES_FORNECEDORES.map(p => p.id);
  return Array.isArray(lista)
    ? conhecidas.filter(p => (lista as unknown[]).some(v => String(v).trim() === p))
    : [];
};

export const gravarPermissoes = (permissoes: PermissaoFornecedores[]): string =>
  JSON.stringify(lerPermissoes(JSON.stringify(permissoes)));

export const podeGerenciarTipos = (administra: boolean, permissoes: PermissaoFornecedores[]): boolean =>
  administra || permissoes.indexOf('tiposDocumento') >= 0;

export const podeConsultasManuais = (permissoes: PermissaoFornecedores[]): boolean =>
  permissoes.indexOf('consultasManuais') >= 0;

// Aba "Gestão de prestadores terceiros": administrador do módulo ou a permissão.
export const podeGerenciarPrestadores = (administra: boolean, permissoes: PermissaoFornecedores[]): boolean =>
  administra || permissoes.indexOf('prestadores') >= 0;

// Pessoa com o módulo Fornecedores liberado (lista da aba Acessos).
export interface IUsuarioModuloFornecedores {
  id: string;
  nome: string;
  email: string;
  // Administrador do portal ou do módulo: vê sempre tudo.
  administra: boolean;
}

export const NIVEL_COLABORADORES_PADRAO: NivelColaboradores = 'semCpf';

export const NIVEIS_COLABORADORES: Array<{ id: NivelColaboradores; rotulo: string; descricao: string }> = [
  { id: 'nenhum', rotulo: 'Não vê', descricao: 'Não vê a seção Prestadores terceiros nem o histórico sobre eles.' },
  { id: 'semCpf', rotulo: 'Vê sem CPF', descricao: 'Nomes, funções, documentos e observações; sem o CPF.' },
  { id: 'completo', rotulo: 'Vê tudo', descricao: 'Inclusive o CPF (também exige o perfil de campo do CPF no Dataverse).' }
];

// Valor gravado em dgt_nivelcolaboradores → nível. Desconhecido/vazio = padrão.
export const lerNivelColaboradores = (valor: unknown): NivelColaboradores => {
  const v = String(valor || '').trim().toLowerCase().replace(/[\s_-]/g, '');
  if (v === 'nenhum') { return 'nenhum'; }
  if (v === 'semcpf') { return 'semCpf'; }
  if (v === 'completo') { return 'completo'; }
  return NIVEL_COLABORADORES_PADRAO;
};

export const rotuloNivelColaboradores = (nivel: NivelColaboradores): string =>
  (NIVEIS_COLABORADORES.filter(n => n.id === nivel)[0] || NIVEIS_COLABORADORES[1]).rotulo;

// Nível efetivo de quem está logado.
export const nivelColaboradoresEfetivo = (
  administra: boolean,
  nivelGravado: NivelColaboradores | undefined
): NivelColaboradores =>
  administra ? 'completo' : (nivelGravado || NIVEL_COLABORADORES_PADRAO);

export const podeVerColaboradores = (nivel: NivelColaboradores): boolean => nivel !== 'nenhum';

export const podeVerCpfColaborador = (nivel: NivelColaboradores): boolean => nivel === 'completo';

// Linhas do histórico do fornecedor que falam de colaboradores
// ("Colaborador cadastrado", "Colaborador alterado", "Colaborador:
// documento registrado/renovado").
export const ehHistoricoDeColaborador = (acao: string): boolean =>
  /^colaborador\b/i.test((acao || '').trim());
