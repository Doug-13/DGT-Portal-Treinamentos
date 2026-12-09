import {
  IContextoAcesso,
  PerfilAcesso
} from './AutorizacaoService';

import {
  MODULOS_PORTAL,
  moduloDaPagina,
  moduloLiberado
} from '../utils/modulosPortal';

// ============================================================
// PERMISSÃO DE ROTAS DO PORTAL
//
// O modelo anterior usava "peso" (Funcionário < Gestor < Administrador).
// Com o perfil Editor isso deixou de funcionar, porque o Editor não
// está "acima" nem "abaixo" do Gestor: ele mantém conteúdo, mas não
// acompanha equipe nem aprova. Por isso cada rota agora lista
// explicitamente os perfis que podem acessá-la.
//
// Rotas que NÃO estão na lista são tratadas como públicas.
//
// IMPORTANTE: isto organiza a TELA. A proteção real dos dados está nas
// Security Roles do Dataverse.
// ============================================================

export interface IResultadoPermissaoRota {
  permitido: boolean;
  mensagem?: string;
}

// Mantido para compatibilidade com código que ainda importe o tipo.
export type NivelAcessoRota =
  | 'Publica'
  | 'Funcionario'
  | 'Gestor'
  | 'Administrador';

interface IRegraRota {
  rota: string;
  perfis: PerfilAcesso[];
}

const TODOS: PerfilAcesso[] = [
  'Funcionario',
  'Editor',
  'Gestor',
  'Administrador'
];

const CONTEUDO: PerfilAcesso[] = [
  'Editor',
  'Administrador'
];

// Acompanhar equipe, atribuir e ver conformidade: Gestor e Editor
// (cada um no seu escopo de áreas) e Administrador.
const ACOMPANHAR_PESSOAS: PerfilAcesso[] = [
  'Editor',
  'Gestor',
  'Administrador'
];

const SOMENTE_ADMIN: PerfilAcesso[] = [
  'Administrador'
];

// Módulo Licitações (consulta pública ao PNCP): qualquer perfil, desde
// que o MÓDULO esteja liberado ao usuário (Usuários e acessos). Por
// padrão o módulo NÃO é liberado (utils/modulosPortal.ts).
const LICITACOES: PerfilAcesso[] = [
  'Funcionario',
  'Editor',
  'Gestor',
  'Administrador'
];

// Planejamento orçamentário: quem decide é o MÓDULO "orcamento"
// (Usuários e acessos > Módulos liberados). Padrão para o perfil
// Gestor; Administrador sempre; demais só com o módulo liberado.
// A proteção dos dados está nas Security Roles e nas equipes por
// área (scripts/dataverse/sincronizar-equipes-orcamento.ps1).
const ORCAMENTO: PerfilAcesso[] = [
  'Funcionario',
  'Editor',
  'Gestor',
  'Administrador'
];

// Nunca liberadas pelo "Administrador do módulo".
const ROTAS_SO_DO_ADMINISTRADOR_GLOBAL: string[] = [
  'gestaoAreas',
  'usuariosAcessos'
];

const regras:
  IRegraRota[] = [

    // Todos os perfis
    { rota: 'inicio', perfis: TODOS },
    { rota: 'treinamentosVisaoGeral', perfis: TODOS },
    { rota: 'treinamentos', perfis: TODOS },
    { rota: 'trilhas', perfis: TODOS },
    { rota: 'documentos', perfis: TODOS },
    { rota: 'documentoDetalhe', perfis: TODOS },
    { rota: 'historico', perfis: TODOS },
    { rota: 'certificados', perfis: TODOS },
    { rota: 'executarTreinamento', perfis: TODOS },
    { rota: 'executarModulo', perfis: TODOS },
    { rota: 'avaliacao', perfis: TODOS },
    { rota: 'suporte', perfis: TODOS },

    // Módulo Processos (modo de teste). Todos consultam; somente
    // Editor e Administrador alteram fluxos (controlado na tela).
    { rota: 'processos', perfis: TODOS },
    { rota: 'fluxos', perfis: TODOS },
    { rota: 'desenhosProcesso', perfis: TODOS },

    // Acompanhamento de pessoas (Editor, Gestor e Administrador; o
    // recorte pelas áreas de cada um é aplicado nos dados).
    { rota: 'equipe', perfis: ACOMPANHAR_PESSOAS },
    { rota: 'atribuirTreinamento', perfis: ACOMPANHAR_PESSOAS },
    { rota: 'gestaoConformidade', perfis: ACOMPANHAR_PESSOAS },

    // Indicadores: a entrada é controlada pelo MÓDULO (Usuários e
    // acessos). O que cada perfil vê lá dentro é tratado na página.
    { rota: 'indicadores', perfis: TODOS },

    // RH e Pessoas: a entrada é controlada pelo MÓDULO "RH e Pessoas"
    // (Usuários e acessos). Padrão: só Administrador.
    { rota: 'rhPessoas', perfis: TODOS },

    // Cadastro de documentos: quem mantém conteúdo (Editor e
    // Administrador). O Gestor aprova, não cria.
    { rota: 'novoDocumento', perfis: CONTEUDO },

    // Gestão de conteúdo (Editor e Administrador)
    { rota: 'gestao', perfis: CONTEUDO },
    { rota: 'novoTreinamento', perfis: CONTEUDO },
    { rota: 'gestaoTrilhas', perfis: CONTEUDO },
    { rota: 'gestaoModulos', perfis: CONTEUDO },
    { rota: 'gestaoAvaliacoes', perfis: CONTEUDO },
    { rota: 'gestaoDocumentos', perfis: CONTEUDO },

    // Catálogo e modo de teste (visão do colaborador, sem registros).
    // Gestor: só os treinamentos das áreas dele (recorte nos dados —
    // regrasAcesso.areasCatalogo). Editor: as áreas de conteúdo.
    { rota: 'catalogoTreinamentos', perfis: ACOMPANHAR_PESSOAS },
    { rota: 'testeTreinamento', perfis: ACOMPANHAR_PESSOAS },

    // Somente Administrador
    // (antes não havia regra para esta rota, o que a tornava pública)
    { rota: 'gestaoAreas', perfis: SOMENTE_ADMIN },

    // Usuários e acessos: somente Administrador
    { rota: 'usuariosAcessos', perfis: SOMENTE_ADMIN },

    // Licitações (PNCP)

    { rota: 'licitacoes', perfis: LICITACOES },

    // Arquitetura de Soluções: qualquer perfil com o MÓDULO liberado
    { rota: 'arquitetura', perfis: LICITACOES },
    { rota: 'arquiteturaROs', perfis: LICITACOES },

    // Kits (catálogo do B.O.M.): a entrada é controlada pelo MÓDULO
    // "kits". Alterar é só para Administrador / administrador do
    // módulo (controlado na tela e nas Security Roles).
    { rota: 'kits', perfis: LICITACOES },

    // Fornecedores: entrada controlada pelo módulo "fornecedores".
    { rota: 'fornecedores', perfis: TODOS },

    // Contratos: entrada controlada pelo módulo "contratos". Classificar
    // esfera e sincronizar: administrador do módulo (conferido na tela).
    { rota: 'contratos', perfis: TODOS },

    // Implantações: entrada controlada pelo módulo "implantacoes".
    // O que cada um faz no painel é definido pelo cadastro do próprio
    // painel (services/implantacoes/permissoesImplantacoes.ts).
    { rota: 'implantacoes', perfis: TODOS },

    // Cálculo de HH: entrada controlada pelo módulo "hh".
    { rota: 'calculoHH', perfis: LICITACOES },
    { rota: 'licitacoesTeste', perfis: LICITACOES },

    // Planejamento orçamentário
    { rota: 'planejamentoOrcamentario', perfis: ORCAMENTO },

    // CRM (Dynamics 365): a entrada é controlada pelo MÓDULO "crm"
    // (Usuários e acessos). Os registros visíveis dependem da Security
    // Role da pessoa no ambiente do CRM.
    { rota: 'crm', perfis: TODOS },

    // Ambientes dinâmicos: qualquer perfil. A entrada em CADA ambiente
    // é decidida pelo módulo "amb:<chave>" (Usuários e acessos), no
    // menu e na própria página (AmbienteService.ambienteLiberado).
    { rota: 'ambiente', perfis: TODOS }
  ];

const mensagemNegado = (
  perfis: PerfilAcesso[]
): string => {

  if (
    perfis.length === 1 &&
    perfis[0] === 'Administrador'
  ) {
    return 'Esta área é restrita aos administradores do Portal de Treinamentos.';
  }

  if (
    perfis.indexOf('Editor') >= 0 &&
    perfis.indexOf('Gestor') >= 0 &&
    perfis.indexOf('Funcionario') < 0
  ) {
    return 'Esta área é destinada a editores, gestores e administradores.';
  }

  if (
    perfis.indexOf('Editor') >= 0 &&
    perfis.indexOf('Gestor') < 0
  ) {
    return 'Esta área é destinada aos editores de conteúdo e administradores.';
  }

  if (
    perfis.indexOf('Gestor') >= 0 &&
    perfis.indexOf('Editor') < 0
  ) {
    return 'Esta área é destinada a gestores e administradores.';
  }

  return 'Seu perfil não possui permissão para acessar esta área.';
};

export const verificarPermissaoRota = (
  rota: string,
  contexto?: IContextoAcesso
): IResultadoPermissaoRota => {

  // Módulo não liberado para o usuário (Administrador sempre acessa).
  const modulo =
    moduloDaPagina(rota);

  if (
    modulo &&
    contexto &&
    !moduloLiberado(contexto.perfil, contexto.modulosPermitidos, modulo)
  ) {
    const nome =
      (MODULOS_PORTAL.find(item => item.chave === modulo) || { nome: modulo }).nome;
    return {
      permitido: false,
      mensagem: `O módulo ${nome} não está liberado para o seu usuário. Fale com o gestor da sua área ou com um administrador.`
    };
  }

  const regra =
    regras.find(
      item =>
        item.rota ===
        rota
    );

  if (!regra) {
    return {
      permitido: true
    };
  }

  if (!contexto) {
    return {
      permitido: false,
      mensagem:
        'Não foi possível identificar as permissões do usuário.'
    };
  }

  if (!contexto.ativo) {
    return {
      permitido: false,
      mensagem:
        'Seu usuário está inativo no Portal de Treinamentos.'
    };
  }

  // Gestor de alguma área conta como "Gestor" e Editor de alguma
  // área conta como "Editor" (o recorte pelas áreas é feito nos dados).
  const perfisEfetivos: PerfilAcesso[] =
    [contexto.perfil];

  if (contexto.perfil !== 'Administrador') {
    if ((contexto.areasGestor || []).length > 0) {
      perfisEfetivos.push('Gestor');
    }
    if ((contexto.areasEditor || []).length > 0) {
      perfisEfetivos.push('Editor');
    }
    // Administrador da área: gestor e editor (com escopo na área).
    if ((contexto.areasAdministrador || []).length > 0) {
      perfisEfetivos.push('Gestor', 'Editor');
    }
  }

  // Administrador do módulo: nas páginas DESTE módulo vale como
  // Administrador (ex.: telas de administração de Treinamentos).
  // Áreas e Usuários e acessos são do PORTAL: só o Administrador global.
  if (
    modulo &&
    ROTAS_SO_DO_ADMINISTRADOR_GLOBAL.indexOf(rota) < 0 &&
    (contexto.modulosAdministrados || []).indexOf(modulo) >= 0
  ) {
    perfisEfetivos.push('Administrador');
  }

  if (
    perfisEfetivos.some(
      perfil => regra.perfis.indexOf(perfil) >= 0
    )
  ) {
    return {
      permitido: true
    };
  }

  return {
    permitido: false,
    mensagem:
      mensagemNegado(
        regra.perfis
      )
  };
};

export const podeAcessarRota = (
  rota: string,
  contexto?: IContextoAcesso
): boolean =>
  verificarPermissaoRota(
    rota,
    contexto
  ).permitido;
