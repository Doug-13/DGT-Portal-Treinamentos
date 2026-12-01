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

// Linha de dgt_fornecedoracesso (uma por pessoa com regra própria).
export interface IAcessoColaboradores {
  id: string;
  usuarioId: string;
  usuarioNome: string;
  nivel: NivelColaboradores;
  alteradoPor: string;
  alteradoEm: string;
}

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
  { id: 'nenhum', rotulo: 'Não vê', descricao: 'Não vê a seção Colaboradores nem o histórico sobre colaboradores.' },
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
