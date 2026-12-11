import {
  ISoftwareCatalogo,
  ROTULO_SEM_CODIGO,
  rotuloStatus,
  softwareSelecionavel,
  softwaresBridgefyEmUso,
  temCodigo
} from './catalogoSoftwares';

// ============================================================
// MONTADOR DE B.O.M. — SOFTWARES BRIDGEFY DO PROJETO (Data, GO e
// o módulo Ela Segura)
//
// Bloco "Softwares do projeto" da Seleção de kit. Vale para o projeto
// inteiro (não depende de ponto nem de câmera); os itens entram na
// lista "Softwares do projeto", com o código CIGAM e o nome comercial
// da aba Kits › Softwares.
//
// Regras (v1):
//   • Data: o pacote escolhido (Basic, Business ou Enterprise) entra
//     com o start (BDxx) e o mensal (BDxx-M), 1 de cada. "Cliente já
//     tem plano ativo" leva só os adicionais. Adicionais: quantidade
//     livre (horas, usuários, pacotes...), conforme o projeto.
//   • GO: app de despacho por usuário (APP01-M) × usuários.
//   • Ela Segura: módulo do GO, 1 licença do porte escolhido. Porte
//     sem código CIGAM não pode ser escolhido (fica bloqueado).
//   • Item sem código ou desativado nunca entra (softwareSelecionavel).
//   • Item com pendência de cadastro entra com aviso.
// ============================================================

export const PLANO_DATA_EXISTENTE = 'existente';

// Origem dos alertas deste bloco (a tela filtra por elas).
export const ORIGEM_DATA = 'Bridgefy Data';
export const ORIGEM_GO = 'Bridgefy GO';
export const ORIGEM_ELA_SEGURA = 'Bridgefy Ela Segura';
export const ORIGENS_SOFTWARES_BRIDGEFY = [ORIGEM_DATA, ORIGEM_GO, ORIGEM_ELA_SEGURA];

export interface ISelecaoSoftwaresBridgefy {
  data: boolean;
  // Referência do pacote start ('BD01', 'BD02', 'BD03') ou
  // PLANO_DATA_EXISTENTE. Vazio = ainda não escolhido.
  dataPacote: string;
  // Chave do software (aba Kits › Softwares) → quantidade.
  dataAdicionais: Record<string, number>;
  go: boolean;
  goUsuariosDespacho: number;
  // Módulo do GO: só vale com o GO marcado.
  elaSegura: boolean;
  // Chave do porte escolhido.
  elaSeguraPorte: string;
}

export const softwaresBridgefyVazio = (): ISelecaoSoftwaresBridgefy => ({
  data: false,
  dataPacote: '',
  dataAdicionais: {},
  go: false,
  goUsuariosDespacho: 0,
  elaSegura: false,
  elaSeguraPorte: ''
});

export const normalizarSoftwaresBridgefy = (valor?: Partial<ISelecaoSoftwaresBridgefy>): ISelecaoSoftwaresBridgefy => {
  const base = softwaresBridgefyVazio();
  const v = valor || {};
  const adicionais: Record<string, number> = {};
  Object.keys(v.dataAdicionais || {}).forEach(chave => {
    const n = Math.max(0, Math.floor(Number((v.dataAdicionais as Record<string, number>)[chave]) || 0));
    if (n > 0) {
      adicionais[chave] = n;
    }
  });
  return {
    data: !!v.data,
    dataPacote: typeof v.dataPacote === 'string' ? v.dataPacote : base.dataPacote,
    dataAdicionais: adicionais,
    go: !!v.go,
    goUsuariosDespacho: Math.max(0, Math.floor(Number(v.goUsuariosDespacho) || 0)),
    elaSegura: !!v.go && !!v.elaSegura,
    elaSeguraPorte: typeof v.elaSeguraPorte === 'string' ? v.elaSeguraPorte : base.elaSeguraPorte
  };
};

// ------------------------------------------------------------
// Opções para a tela (a partir do catálogo em uso)
// ------------------------------------------------------------

export interface IPacoteData {
  referencia: string;
  nome: string;
  start?: ISoftwareCatalogo;
  mensal?: ISoftwareCatalogo;
  selecionavel: boolean;
  // Por que não pode ser escolhido (vazio quando pode).
  motivoBloqueio: string;
}

export interface IOpcoesBridgefy {
  pacotesData: IPacoteData[];
  adicionaisData: ISoftwareCatalogo[];
  despacho?: ISoftwareCatalogo;
  portesElaSegura: ISoftwareCatalogo[];
  // Algum porte com código: sem isso o Ela Segura fica bloqueado.
  elaSeguraDisponivel: boolean;
}

const ehData = (s: ISoftwareCatalogo): boolean => s.solucao === 'Data';
const ehGo = (s: ISoftwareCatalogo): boolean => s.solucao === 'GO';

// "Licença BD01 — Basic (start)" → "Basic".
const nomePacote = (s: ISoftwareCatalogo): string => {
  const m = /—\s*([^()]+?)\s*(\(|$)/.exec(s.nome);
  return m ? m[1].trim() : s.nome;
};

export const opcoesBridgefy = (lista: ISoftwareCatalogo[] = softwaresBridgefyEmUso()): IOpcoesBridgefy => {
  const ativos = lista.filter(s => s.ativo);
  const starts = ativos.filter(s => ehData(s) && s.grupo === 'Pacote (start)');
  const mensais = ativos.filter(s => ehData(s) && s.grupo === 'Pacote (mensal)');
  const pacotesData = starts.map(start => {
    const mensal = mensais.filter(m => m.referencia === `${start.referencia}-M`)[0];
    const motivoBloqueio = !temCodigo(start)
      ? ROTULO_SEM_CODIGO
      : !mensal
        ? `mensal ${start.referencia}-M desativado ou fora do catálogo`
        : !temCodigo(mensal)
          ? `mensal ${start.referencia}-M ${ROTULO_SEM_CODIGO.toLowerCase()}`
          : '';
    return {
      referencia: start.referencia,
      nome: nomePacote(start),
      start,
      mensal,
      selecionavel: !motivoBloqueio,
      motivoBloqueio
    };
  });
  const portes = ativos.filter(s => ehGo(s) && s.modulo === 'Ela Segura');
  return {
    pacotesData,
    adicionaisData: ativos.filter(s => ehData(s) && s.grupo === 'Adicional'),
    despacho: ativos.filter(s => ehGo(s) && s.modulo === 'Despacho de ocorrência')[0],
    portesElaSegura: portes,
    elaSeguraDisponivel: portes.some(softwareSelecionavel)
  };
};

// Adicional do Data pela chave gravada na seleção. Procura também
// entre os desativados (item escolhido e desativado depois gera erro,
// não some da lista) e, para chave antiga com o código CIGAM como
// desempate (ex.: BD12 antes do sufixo), pelo mesmo código.
export const adicionalDataDaChave = (
  chave: string,
  lista: ISoftwareCatalogo[] = softwaresBridgefyEmUso()
): ISoftwareCatalogo | undefined => {
  const adicionais = lista.filter(s => ehData(s) && s.grupo === 'Adicional');
  const direto = adicionais.filter(a => a.chave === chave)[0];
  if (direto) {
    return direto;
  }
  const codigo = chave.split(':').pop() || '';
  return /^\d{10}$/.test(codigo)
    ? adicionais.filter(a => (a.codigoCigam || '').trim() === codigo).sort((a, b) => Number(b.ativo) - Number(a.ativo))[0]
    : undefined;
};

// ------------------------------------------------------------
// Itens do B.O.M.
// ------------------------------------------------------------

export interface IItemSoftwareBom {
  codigo: string;
  descricao: string;
  quantidade: number;
}

export interface IAlertaSoftwareBom {
  nivel: 'erro' | 'aviso';
  origem: string;
  mensagem: string;
}

export const itensSoftwaresBridgefy = (
  selecaoEntrada: Partial<ISelecaoSoftwaresBridgefy> | undefined,
  lista: ISoftwareCatalogo[] = softwaresBridgefyEmUso()
): { itens: IItemSoftwareBom[]; alertas: IAlertaSoftwareBom[] } => {

  const selecao = normalizarSoftwaresBridgefy(selecaoEntrada);
  const opcoes = opcoesBridgefy(lista);
  const itens: IItemSoftwareBom[] = [];
  const alertas: IAlertaSoftwareBom[] = [];
  const pendenciasAvisadas: Record<string, boolean> = {};

  const adicionar = (origem: string, s: ISoftwareCatalogo, quantidade: number): void => {
    if (!(quantidade > 0)) {
      return;
    }
    if (!softwareSelecionavel(s)) {
      alertas.push({ nivel: 'erro', origem, mensagem: `${s.nome}: ${s.ativo ? 'aguardando código CIGAM (Suprimentos)' : 'desativado na aba Kits › Softwares'}. Não pode entrar no B.O.M.` });
      return;
    }
    const codigo = (s.codigoCigam as string).trim();
    const existente = itens.filter(i => i.codigo === codigo && i.descricao === s.nome)[0];
    if (existente) {
      existente.quantidade += quantidade;
    } else {
      itens.push({ codigo, descricao: s.nome, quantidade });
    }
    if (s.status !== 'ok' && !pendenciasAvisadas[s.chave]) {
      pendenciasAvisadas[s.chave] = true;
      alertas.push({ nivel: 'aviso', origem, mensagem: `${s.nome}: ${s.pendencia || rotuloStatus(s.status)}` });
    }
  };

  // ---- Data
  if (selecao.data) {
    const origem = ORIGEM_DATA;
    if (!selecao.dataPacote) {
      alertas.push({ nivel: 'erro', origem, mensagem: 'Escolha o pacote (Basic, Business ou Enterprise) ou "Cliente já tem plano ativo".' });
    } else if (selecao.dataPacote !== PLANO_DATA_EXISTENTE) {
      const pacote = opcoes.pacotesData.filter(p => p.referencia === selecao.dataPacote)[0];
      if (!pacote || !pacote.start) {
        alertas.push({ nivel: 'erro', origem, mensagem: `O pacote ${selecao.dataPacote} não está mais no catálogo de softwares: escolha outro.` });
      } else {
        adicionar(origem, pacote.start, 1);
        if (pacote.mensal) {
          adicionar(origem, pacote.mensal, 1);
        } else {
          alertas.push({ nivel: 'erro', origem, mensagem: `Mensalidade do pacote ${pacote.referencia} (${pacote.referencia}-M) não encontrada no catálogo de softwares.` });
        }
      }
    }

    const chaves = Object.keys(selecao.dataAdicionais);
    chaves.forEach(chave => {
      const s = adicionalDataDaChave(chave, lista);
      if (!s) {
        alertas.push({ nivel: 'erro', origem, mensagem: `Um adicional escolhido (${chave}) não está mais no catálogo de softwares: zere a quantidade dele e escolha de novo.` });
        return;
      }
      adicionar(origem, s, selecao.dataAdicionais[chave]);
    });

    if (selecao.dataPacote === PLANO_DATA_EXISTENTE && chaves.length === 0) {
      alertas.push({ nivel: 'aviso', origem, mensagem: 'Cliente com plano ativo: informe a quantidade de pelo menos um adicional.' });
    }
  }

  // ---- GO (despacho + Ela Segura)
  if (selecao.go) {
    const origem = ORIGEM_GO;
    const despacho = opcoes.despacho || lista.filter(s => ehGo(s) && s.modulo === 'Despacho de ocorrência')[0];
    if (selecao.goUsuariosDespacho > 0) {
      if (despacho) {
        adicionar(origem, despacho, selecao.goUsuariosDespacho);
      } else {
        alertas.push({ nivel: 'erro', origem, mensagem: 'App de despacho por usuário não encontrado no catálogo de softwares.' });
      }
    }

    if (selecao.elaSegura) {
      const origemEla = ORIGEM_ELA_SEGURA;
      if (!selecao.elaSeguraPorte) {
        alertas.push({ nivel: 'erro', origem: origemEla, mensagem: 'Escolha o porte do município (faixa de população).' });
      } else {
        const porte = lista.filter(p => ehGo(p) && p.modulo === 'Ela Segura' && p.chave === selecao.elaSeguraPorte)[0];
        if (!porte) {
          alertas.push({ nivel: 'erro', origem: origemEla, mensagem: 'O porte escolhido não está mais no catálogo de softwares: escolha outro.' });
        } else {
          adicionar(origemEla, porte, 1);
        }
      }
    }

    if (selecao.goUsuariosDespacho === 0 && !selecao.elaSegura) {
      alertas.push({ nivel: 'aviso', origem, mensagem: 'Informe os usuários do app de despacho ou marque o Ela Segura: o GO ainda não gerou nenhum item.' });
    }
    alertas.push({ nivel: 'aviso', origem, mensagem: 'O catálogo de softwares não tem licença base da central do GO: só o app de despacho por usuário e o Ela Segura. Confirme com Suprimentos/Comercial se falta algum item.' });
  }

  return { itens, alertas };
};
