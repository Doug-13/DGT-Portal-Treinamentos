import {
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  DataverseService,
  IOperacaoLote
} from '../DataverseService';

import {
  TABELAS_AMBIENTE
} from './esquemaAmbientes';

import {
  assinaturaLinha,
  identidadeLinha,
  ILinhaGravada,
  ILinhaValorIndexado,
  linhasIndexadas,
  metadadosGravados,
  planoSincronizacao
} from './valoresIndexados';

// ============================================================
// GRAVAÇÃO DOS VALORES DOS CAMPOS (dgt_ambientevalor)
//
// Ver valoresIndexados.ts. A tabela é criada por
// scripts/dataverse/criar-tabelas-ambientes.ps1. Sem ela, nada
// quebra: a gravação é ignorada e a tela de configuração do
// ambiente avisa que falta rodar o script.
//
// Cada registro é gravado num LOTE ÚNICO ($batch com changeset): ou
// todas as linhas mudam, ou nenhuma — a tabela nunca fica com metade
// dos valores de uma ação.
// ============================================================

export const TABELA_VALOR = 'dgt_ambientevalor';

export const VALOR = {
  id: 'dgt_ambientevalorid',
  nome: 'dgt_name',
  chave: 'dgt_chave',
  rotulo: 'dgt_rotulo',
  tipo: 'dgt_tipocampo',
  linha: 'dgt_linha',
  coluna: 'dgt_coluna',
  rotuloColuna: 'dgt_rotulocoluna',
  texto: 'dgt_valortexto',
  numero: 'dgt_valornumero',
  data: 'dgt_valordata',
  registroValor: '_dgt_registro_value',
  registroBind: 'dgt_Registro@odata.bind',
  ambienteValor: '_dgt_ambiente_value',
  ambienteBind: 'dgt_Ambiente@odata.bind',
  usuarioValor: '_dgt_usuario_value',
  usuarioBind: 'dgt_Usuario@odata.bind',
  areaValor: '_dgt_area_value',
  areaBind: 'dgt_Area@odata.bind'
};

const COLUNAS_LEITURA = [
  VALOR.id, VALOR.chave, VALOR.rotulo, VALOR.tipo, VALOR.linha, VALOR.coluna,
  VALOR.rotuloColuna, VALOR.texto, VALOR.numero, VALOR.data, VALOR.usuarioValor, VALOR.areaValor
];

// Limite do Dataverse por lote.
const MAXIMO_LOTE = 1000;

const guid = (valor?: unknown): string =>
  String(valor || '').replace(/[{}]/g, '').trim().toLowerCase();

const mensagem = (erro: unknown): string =>
  erro instanceof Error ? erro.message : String(erro);

const numeroOuNada = (valor: unknown): number | undefined =>
  valor === null || valor === undefined || valor === '' ? undefined : Number(valor);

// Tabela ausente (script ainda não rodado).
export const ehTabelaAusente = (erro: unknown): boolean =>
  /EntitySetName não localizado|EntityDefinitions|Could not find (an? )?entity|entity.*(not found|does not exist|doesn't exist)|Resource not found for the segment/i.test(mensagem(erro));

export interface IRegistroIndexavel {
  id: string;
  ambienteId: string;
  codigo?: string;
  valores?: Record<string, string>;
}

export interface IResultadoReindexacao {
  registros: number;
  linhas: number;
  erros: string[];
}

export class AmbienteValoresService {

  // Compartilhado entre instâncias: uma vez descoberto que a tabela não
  // existe, não tenta de novo nesta sessão do navegador.
  private static tabelaAusente = false;

  private readonly dataverse: DataverseService;

  public constructor(dataverse: DataverseService) {
    this.dataverse = dataverse;
  }

  public static get disponivel(): boolean {
    return !AmbienteValoresService.tabelaAusente;
  }

  private static marcarTabela(existe: boolean): void {
    AmbienteValoresService.tabelaAusente = !existe;
  }

  // Confere se a tabela existe (tela de configuração do ambiente).
  public async verificar(): Promise<boolean> {
    try {
      await this.dataverse.listarRegistros(TABELA_VALOR, `$select=${VALOR.id}&$top=1`);
      AmbienteValoresService.marcarTabela(true);
      return true;
    } catch (erro) {
      if (ehTabelaAusente(erro)) {
        AmbienteValoresService.marcarTabela(false);
        return false;
      }
      throw erro;
    }
  }

  // Linhas gravadas de um registro.
  private async lerGravadas(registroId: string): Promise<ILinhaGravada[]> {
    const registros =
      await this.dataverse.listarRegistros(
        TABELA_VALOR,
        `$select=${COLUNAS_LEITURA.join(',')}&$filter=${VALOR.registroValor} eq ${guid(registroId)}`
      );
    return registros.map(item => {
      const linha = numeroOuNada(item[VALOR.linha]);
      const gravada: Partial<ILinhaValorIndexado> & { chave: string } = {
        chave: String(item[VALOR.chave] || ''),
        rotulo: String(item[VALOR.rotulo] || ''),
        tipo: String(item[VALOR.tipo] || '') as ILinhaValorIndexado['tipo'],
        linha: linha && linha > 0 ? linha : undefined,
        coluna: String(item[VALOR.coluna] || '') || undefined,
        rotuloColuna: String(item[VALOR.rotuloColuna] || ''),
        texto: String(item[VALOR.texto] || ''),
        numero: numeroOuNada(item[VALOR.numero]),
        data: String(item[VALOR.data] || ''),
        usuarioId: guid(item[VALOR.usuarioValor]),
        areaId: guid(item[VALOR.areaValor])
      };
      return {
        id: guid(item[VALOR.id]),
        identidade: identidadeLinha(gravada),
        assinatura: assinaturaLinha(gravada)
      };
    });
  }

  private async corpo(
    registro: IRegistroIndexavel,
    linha: ILinhaValorIndexado,
    comLookups: boolean,
    novo: boolean
  ): Promise<Record<string, unknown>> {
    const nome = linha.coluna
      ? `${linha.rotulo} ${linha.linha} · ${linha.rotuloColuna || linha.coluna}`
      : linha.rotulo;
    const corpo: Record<string, unknown> = {
      [VALOR.nome]: `${registro.codigo ? `${registro.codigo} · ` : ''}${nome}`.substring(0, 100),
      [VALOR.chave]: linha.chave,
      [VALOR.rotulo]: linha.rotulo.substring(0, 200),
      [VALOR.tipo]: linha.tipo,
      [VALOR.linha]: linha.linha || null,
      [VALOR.coluna]: linha.coluna || null,
      [VALOR.rotuloColuna]: linha.rotuloColuna ? linha.rotuloColuna.substring(0, 200) : null,
      [VALOR.texto]: linha.texto,
      [VALOR.numero]: linha.numero === undefined ? null : linha.numero,
      [VALOR.data]: linha.data || null
    };
    if (novo) {
      corpo[VALOR.registroBind] = await this.dataverse.referenciaLookup(TABELAS_AMBIENTE.registro, registro.id);
      corpo[VALOR.ambienteBind] = await this.dataverse.referenciaLookup(TABELAS_AMBIENTE.ambiente, registro.ambienteId);
    }
    if (comLookups) {
      // Atualização: lookup vazio é desfeito com null.
      if (linha.usuarioId) {
        corpo[VALOR.usuarioBind] = await this.dataverse.referenciaLookup(TABELAS_AMBIENTE.usuario, linha.usuarioId);
      } else if (!novo) {
        corpo[VALOR.usuarioBind] = null;
      }
      if (linha.areaId) {
        corpo[VALOR.areaBind] = await this.dataverse.referenciaLookup(TABELAS_AMBIENTE.area, linha.areaId);
      } else if (!novo) {
        corpo[VALOR.areaBind] = null;
      }
    }
    return corpo;
  }

  private async operacoes(
    registro: IRegistroIndexavel,
    plano: ReturnType<typeof planoSincronizacao>,
    comLookups: boolean
  ): Promise<IOperacaoLote[]> {
    const lista: IOperacaoLote[] = [];
    for (const linha of plano.criar) {
      lista.push({ metodo: 'POST', tabela: TABELA_VALOR, dados: await this.corpo(registro, linha, comLookups, true) });
    }
    for (const item of plano.atualizar) {
      lista.push({ metodo: 'PATCH', tabela: TABELA_VALOR, id: item.id, dados: await this.corpo(registro, item.linha, comLookups, false) });
    }
    plano.excluir.forEach(id => lista.push({ metodo: 'DELETE', tabela: TABELA_VALOR, id }));
    return lista;
  }

  // Grava as operações em lote(s). Até 1000 operações = um lote só
  // (tudo ou nada); acima disso (tabela gigante), em partes.
  private async gravarEmLotes(lista: IOperacaoLote[]): Promise<void> {
    for (let inicio = 0; inicio < lista.length; inicio += MAXIMO_LOTE) {
      await this.dataverse.executarLote(lista.slice(inicio, inicio + MAXIMO_LOTE));
    }
  }

  // Grava os valores de um registro. Devolve '' ou um aviso (nunca
  // lança): a tabela não pode impedir o fluxo de avançar.
  public async sincronizar(
    registro: IRegistroIndexavel,
    metadados: IFluxoMetadado[] | undefined
  ): Promise<string> {

    if (AmbienteValoresService.tabelaAusente || !registro.id || !registro.ambienteId) {
      return '';
    }

    // Mesmo sem campo gravável, lê o que existe: remove sobras de
    // campos excluídos do processo.
    try {
      const gravadas = await this.lerGravadas(registro.id);
      const novas = metadadosGravados(metadados).length > 0 ? linhasIndexadas(metadados, registro.valores) : [];
      const plano = planoSincronizacao(gravadas, novas);

      if (plano.criar.length + plano.atualizar.length + plano.excluir.length === 0) {
        return '';
      }

      try {
        await this.gravarEmLotes(await this.operacoes(registro, plano, true));
      } catch (erro) {
        // Usuário ou área do valor que não existe mais: o lote inteiro
        // é recusado. Grava de novo sem esses vínculos (o nome continua
        // legível no texto).
        const temVinculo = plano.criar.concat(plano.atualizar.map(item => item.linha)).some(linha => !!linha.usuarioId || !!linha.areaId);
        if (!temVinculo || ehTabelaAusente(erro)) {
          throw erro;
        }
        await this.gravarEmLotes(await this.operacoes(registro, plano, false));
      }
      return '';
    } catch (erro) {
      if (ehTabelaAusente(erro)) {
        AmbienteValoresService.marcarTabela(false);
        return '';
      }
      return `Os valores dos campos não foram gravados na tabela de consulta: ${mensagem(erro)}`;
    }
  }

  // Regrava os valores de vários registros (Administrador). Remove
  // também as linhas de campos que não existem mais no processo.
  public async reindexar(
    registros: IRegistroIndexavel[],
    metadados: IFluxoMetadado[] | undefined,
    aoProgredir?: (feitos: number, total: number) => void
  ): Promise<IResultadoReindexacao> {

    if (!(await this.verificar())) {
      return { registros: 0, linhas: 0, erros: ['A tabela dgt_ambientevalor ainda não existe: rode o script criar-tabelas-ambientes.ps1.'] };
    }

    const resultado: IResultadoReindexacao = { registros: 0, linhas: 0, erros: [] };

    for (let indice = 0; indice < registros.length; indice++) {
      const registro = registros[indice];
      const aviso = await this.sincronizar(registro, metadados);
      if (aviso) {
        resultado.erros.push(`${registro.codigo || registro.id}: ${aviso}`);
      } else {
        resultado.registros++;
        resultado.linhas += linhasIndexadas(metadados, registro.valores).length;
      }
      if (aoProgredir) {
        aoProgredir(indice + 1, registros.length);
      }
    }

    return resultado;
  }
}
