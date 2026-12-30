import {
  IColaboradorFornecedor,
  IDocumentoColaborador,
  IFornecedor,
  ITipoDocumentoFornecedor,
  tipoExigeNorma
} from './modeloFornecedores';

import {
  situacaoColaborador
} from './colaboradores';

import {
  diasAte
} from './situacaoDocumental';

// ============================================================
// FORNECEDORES — GESTÃO DE PRESTADORES TERCEIROS (cálculo puro, testável)
//
// Tela do técnico de segurança (permissão "Gerencia prestadores
// terceiros"): todos os documentos dos prestadores terceiros ATIVOS de
// fornecedores ativos, com a faixa de cor pelo vencimento. Usa a mesma
// regra da tela do prestador (situacaoColaborador): obrigatório sem
// documento aparece como "Faltando".
// NUNCA tem CPF: o serviço nem pede a coluna ao Dataverse.
// ============================================================

// vencido/faltando = vermelho; vence em até 30 dias = amarelo; ok = verde.
export type FaixaPrestador = 'vencido' | 'atencao' | 'ok';

export const DIAS_ATENCAO_PRESTADOR = 30;

export const FILTROS_DIAS_PRESTADOR = [7, 15, 30, 60];

export interface IItemGestaoPrestador {
  fornecedorId: string;
  fornecedorNome: string;
  protocolo: string;
  prestadorId: string;
  prestadorNome: string;
  funcao: string;
  tipo: string;              // nome do tipo (no "NR aplicável", o nome do tipo)
  norma: string;             // NR-10, NR-35… (vazio nos demais)
  obrigatorio: boolean;
  emissao: string;           // yyyy-mm-dd (vazio = faltando)
  vencimento: string;        // yyyy-mm-dd (vazio = sem validade ou faltando)
  dias?: number;             // até o vencimento (negativo = vencido)
  faltando: boolean;
  situacao: string;          // texto mostrado e exportado
  faixa: FaixaPrestador;
  arquivoUrl: string;
}

export const faixaDoDocumento = (
  faltando: boolean,
  vencimento: string,
  hoje: Date = new Date(),
  limite: number = DIAS_ATENCAO_PRESTADOR
): { faixa: FaixaPrestador; dias?: number; situacao: string } => {
  if (faltando) {
    return { faixa: 'vencido', situacao: 'Faltando' };
  }
  const dias = diasAte(vencimento, hoje);
  if (dias === undefined) {
    return { faixa: 'ok', situacao: 'Sem validade' };
  }
  if (dias < 0) {
    return { faixa: 'vencido', dias, situacao: `Vencido há ${-dias} dia(s)` };
  }
  if (dias <= limite) {
    return { faixa: 'atencao', dias, situacao: dias === 0 ? 'Vence hoje' : `Vence em ${dias} dia(s)` };
  }
  return { faixa: 'ok', dias, situacao: 'Em dia' };
};

export const montarItensGestao = (
  fornecedores: Array<Pick<IFornecedor, 'id' | 'razaoSocial' | 'protocolo' | 'ativo'>>,
  prestadores: Array<Pick<IColaboradorFornecedor, 'id' | 'fornecedorId' | 'nome' | 'funcao' | 'ativo' | 'documentosExigidos'>>,
  documentos: IDocumentoColaborador[],
  tipos: ITipoDocumentoFornecedor[],
  hoje: Date = new Date()
): IItemGestaoPrestador[] => {
  const fornecedorPorId: Record<string, Pick<IFornecedor, 'id' | 'razaoSocial' | 'protocolo' | 'ativo'>> = {};
  fornecedores.forEach(f => { fornecedorPorId[f.id] = f; });

  const docsPorPrestador: Record<string, IDocumentoColaborador[]> = {};
  documentos.forEach(d => { (docsPorPrestador[d.colaboradorId] = docsPorPrestador[d.colaboradorId] || []).push(d); });

  const itens: IItemGestaoPrestador[] = [];
  prestadores
    .filter(p => p.ativo !== false)
    .forEach(p => {
      const fornecedor = fornecedorPorId[p.fornecedorId];
      if (!fornecedor || fornecedor.ativo === false) {
        return;
      }
      situacaoColaborador(docsPorPrestador[p.id] || [], tipos, hoje, p.documentosExigidos).itens.forEach(i => {
        const faltando = !i.documento;
        const doc = i.documento;
        const nomeTipo = i.tipo ? i.tipo.nome : (doc ? doc.tipo : i.rotulo);
        const norma = doc && tipoExigeNorma(nomeTipo) ? (doc.norma || '') : '';
        const f = faixaDoDocumento(faltando, doc ? doc.vencimento : '', hoje);
        itens.push({
          fornecedorId: fornecedor.id,
          fornecedorNome: fornecedor.razaoSocial,
          protocolo: fornecedor.protocolo || '',
          prestadorId: p.id,
          prestadorNome: p.nome,
          funcao: p.funcao || '',
          tipo: nomeTipo,
          norma,
          obrigatorio: i.obrigatorio,
          emissao: doc ? doc.emissao : '',
          vencimento: doc ? doc.vencimento : '',
          dias: f.dias,
          faltando,
          situacao: f.situacao,
          faixa: f.faixa,
          arquivoUrl: doc ? doc.arquivoUrl : ''
        });
      });
    });
  return itens;
};

// Lista corrida: vencidos/faltando primeiro, depois por vencimento; sem
// validade por último.
export const ordenarPorVencimento = (itens: IItemGestaoPrestador[]): IItemGestaoPrestador[] =>
  itens.slice().sort((a, b) => {
    const chave = (i: IItemGestaoPrestador): number => (i.faltando ? -100000 : i.dias === undefined ? 100000 : i.dias);
    return chave(a) - chave(b) ||
      a.fornecedorNome.localeCompare(b.fornecedorNome, 'pt-BR') ||
      a.prestadorNome.localeCompare(b.prestadorNome, 'pt-BR');
  });

export interface IFiltroGestaoPrestador {
  venceEmDias?: number;      // vence em até N dias (inclui os vencidos)
  soVencidos?: boolean;      // vencidos e faltando
  fornecedorId?: string;
  tipo?: string;             // nome do tipo ou a norma
  prestador?: string;        // trecho do nome
}

export const filtrarItensGestao = (itens: IItemGestaoPrestador[], filtro: IFiltroGestaoPrestador): IItemGestaoPrestador[] => {
  const prestador = (filtro.prestador || '').trim().toLowerCase();
  const tipo = (filtro.tipo || '').trim().toLowerCase();
  return itens.filter(i => {
    if (filtro.soVencidos && i.faixa !== 'vencido') { return false; }
    if (filtro.venceEmDias !== undefined && !(i.faltando || (i.dias !== undefined && i.dias <= filtro.venceEmDias))) { return false; }
    if (filtro.fornecedorId && i.fornecedorId !== filtro.fornecedorId) { return false; }
    if (tipo && i.tipo.toLowerCase() !== tipo && i.norma.toLowerCase() !== tipo) { return false; }
    if (prestador && i.prestadorNome.toLowerCase().indexOf(prestador) < 0) { return false; }
    return true;
  });
};

// Tipos/normas presentes (filtro "Tipo / norma").
export const tiposNosItens = (itens: IItemGestaoPrestador[]): string[] => {
  const nomes: string[] = [];
  itens.forEach(i => {
    const nome = i.norma || i.tipo;
    if (nome && nomes.indexOf(nome) < 0) { nomes.push(nome); }
  });
  return nomes.sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
};

// Visão por empresa: fornecedor → prestadores → documentos, com a pior
// faixa de cada nível (para a cor da linha recolhida).
export interface IGrupoPrestador {
  prestadorId: string;
  prestadorNome: string;
  funcao: string;
  faixa: FaixaPrestador;
  itens: IItemGestaoPrestador[];
}

export interface IGrupoFornecedorPrestadores {
  fornecedorId: string;
  fornecedorNome: string;
  protocolo: string;
  faixa: FaixaPrestador;
  vencidos: number;
  atencao: number;
  prestadores: IGrupoPrestador[];
}

const PESO_FAIXA: Record<FaixaPrestador, number> = { vencido: 0, atencao: 1, ok: 2 };

const piorFaixa = (itens: Array<{ faixa: FaixaPrestador }>): FaixaPrestador =>
  itens.reduce<FaixaPrestador>((pior, i) => (PESO_FAIXA[i.faixa] < PESO_FAIXA[pior] ? i.faixa : pior), 'ok');

export const agruparPorEmpresa = (itens: IItemGestaoPrestador[]): IGrupoFornecedorPrestadores[] => {
  const grupos: IGrupoFornecedorPrestadores[] = [];
  const porId: Record<string, IGrupoFornecedorPrestadores> = {};
  itens.forEach(i => {
    let g = porId[i.fornecedorId];
    if (!g) {
      g = { fornecedorId: i.fornecedorId, fornecedorNome: i.fornecedorNome, protocolo: i.protocolo, faixa: 'ok', vencidos: 0, atencao: 0, prestadores: [] };
      porId[i.fornecedorId] = g;
      grupos.push(g);
    }
    let p = g.prestadores.filter(x => x.prestadorId === i.prestadorId)[0];
    if (!p) {
      p = { prestadorId: i.prestadorId, prestadorNome: i.prestadorNome, funcao: i.funcao, faixa: 'ok', itens: [] };
      g.prestadores.push(p);
    }
    p.itens.push(i);
  });
  grupos.forEach(g => {
    g.prestadores.forEach(p => { p.faixa = piorFaixa(p.itens); });
    g.prestadores.sort((a, b) => PESO_FAIXA[a.faixa] - PESO_FAIXA[b.faixa] || a.prestadorNome.localeCompare(b.prestadorNome, 'pt-BR'));
    const todos = g.prestadores.reduce<IItemGestaoPrestador[]>((lista, p) => lista.concat(p.itens), []);
    g.faixa = piorFaixa(todos);
    g.vencidos = todos.filter(i => i.faixa === 'vencido').length;
    g.atencao = todos.filter(i => i.faixa === 'atencao').length;
  });
  return grupos.sort((a, b) => PESO_FAIXA[a.faixa] - PESO_FAIXA[b.faixa] || a.fornecedorNome.localeCompare(b.fornecedorNome, 'pt-BR'));
};
