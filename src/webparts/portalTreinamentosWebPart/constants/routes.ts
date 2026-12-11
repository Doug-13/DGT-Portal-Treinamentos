export type Pagina =
  | 'inicio'
  | 'treinamentosVisaoGeral'
  | 'treinamentos'
  | 'documentos'
  | 'novoDocumento'
  | 'documentoDetalhe'
  | 'historico'
  | 'certificados'
  | 'suporte'
  | 'gestao'
  | 'novoTreinamento'
  | 'atribuirTreinamento'
  | 'gestaoTrilhas'
  | 'gestaoModulos'
  | 'gestaoAvaliacoes'
  | 'gestaoDocumentos'
  | 'gestaoAreas'
  | 'trilhas'
  | 'equipe'
  | 'executarTreinamento'
  | 'executarModulo'
  | 'avaliacao'
  | 'indicadores'
  | 'gestaoConformidade'
  | 'catalogoTreinamentos'
  | 'testeTreinamento'
  | 'processos'
  | 'fluxos'
  // Desenhos de processo (documentação, substitui o Visio)
  | 'desenhosProcesso'

  // Módulo Licitações (PNCP)
  | 'licitacoes'
  | 'licitacoesTeste'
  // Conta do usuário (menu do nome, no topo)
  | 'meuPerfil'
  | 'usuariosAcessos'
  // Arquitetura de Soluções (B.O.M.)
  | 'arquitetura'
  | 'arquiteturaROs'
  // Kits: catálogo do montador de B.O.M. (equipamentos e composição)
  | 'kits'
  // Cálculo de HH (homem-hora) por área — alimenta o B.O.M.
  | 'calculoHH'
  // Fornecedores: homologação e gestão (Suprimentos)
  | 'fornecedores'
  // Contratos: contratos de cobrança do CIGAM vencendo (aviso D-70 e
  // oportunidade no CRM)
  | 'contratos'
  // Implantações: painel de gestão de implantações (carteira,
  // cronogramas, físico x financeiro, PMO e equipes de campo)
  | 'implantacoes'
  // RH e Pessoas (por enquanto: certificados dos colaboradores)
  | 'rhPessoas'
  // Planejamento orçamentário (Gestor e Administrador)
  | 'planejamentoOrcamentario'
  // CRM (Dynamics 365) — consulta dos dados do ambiente DGT - CRM - POC
  | 'crm'
  // Ambiente dinâmico (criado pelo Administrador no portal). Qual
  // ambiente está aberto fica no estado do portal (ambienteAtualChave).
  | 'ambiente';

export const ROTAS = {
  INICIO: 'inicio',
  TREINAMENTOS_VISAO_GERAL: 'treinamentosVisaoGeral',
  TREINAMENTOS: 'treinamentos',
  DOCUMENTOS: 'documentos',
  NOVO_DOCUMENTO: 'novoDocumento',
  DOCUMENTO_DETALHE: 'documentoDetalhe',
  HISTORICO: 'historico',
  CERTIFICADOS: 'certificados',
  SUPORTE: 'suporte',
  GESTAO: 'gestao',
  NOVO_TREINAMENTO: 'novoTreinamento',
  ATRIBUIR_TREINAMENTO: 'atribuirTreinamento',
  GESTAO_TRILHAS: 'gestaoTrilhas',
  GESTAO_MODULOS: 'gestaoModulos',
  GESTAO_AVALIACOES: 'gestaoAvaliacoes',
  GESTAO_DOCUMENTOS: 'gestaoDocumentos',
  GESTAO_AREAS: 'gestaoAreas',
  TRILHAS: 'trilhas',
  EQUIPE: 'equipe',
  EXECUTAR_TREINAMENTO: 'executarTreinamento',
  EXECUTAR_MODULO: 'executarModulo',
  AVALIACAO: 'avaliacao',
  INDICADORES: 'indicadores',
  GESTAO_CONFORMIDADE: 'gestaoConformidade',
  CATALOGO_TREINAMENTOS: 'catalogoTreinamentos',
  TESTE_TREINAMENTO: 'testeTreinamento',
  PROCESSOS: 'processos',
  FLUXOS: 'fluxos',
  DESENHOS_PROCESSO: 'desenhosProcesso',
  LICITACOES: 'licitacoes',
  LICITACOES_TESTE: 'licitacoesTeste',
  MEU_PERFIL: 'meuPerfil',
  USUARIOS_ACESSOS: 'usuariosAcessos',
  ARQUITETURA: 'arquitetura',
  ARQUITETURA_ROS: 'arquiteturaROs',
  KITS: 'kits',
  CALCULO_HH: 'calculoHH',
  FORNECEDORES: 'fornecedores',
  CONTRATOS: 'contratos',
  IMPLANTACOES: 'implantacoes',
  RH_PESSOAS: 'rhPessoas',
  PLANEJAMENTO_ORCAMENTARIO: 'planejamentoOrcamentario',
  AMBIENTE: 'ambiente',
  CRM: 'crm',
} as const;



