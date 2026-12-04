import {
  maiorRevisao,
  proximaRevisaoEmTrabalho,
  proximaSubRevisao,
  revisaoInteira
} from '../utils/numeracaoRevisao';

import {
  DataverseService
} from './DataverseService';

import {
  SharePointDocumentoService
} from './sharepoint/SharePointDocumentoService';

import {
  DocumentoHistoricoService
} from './DocumentoHistoricoService';

import {
  DocumentoWorkflowService
} from './DocumentoWorkflowService';

import {
  IResultadoPublicacaoRevisao
} from './RevisaoDocumentoAdminService';

import {
  IDocumento,
  IDocumentoRevisao
} from '../models/Documento';

// ============================================================
// FLUXO DE REVISÃO DOCUMENTAL — tela de detalhe do documento
//
//   Vigente (Rev.00)
//     └─ "Criar nova revisão"  → Rev.01 em ELABORAÇÃO (editável)
//          └─ "Enviar para aprovação" → APROVAÇÃO (Gestor avalia)
//               ├─ Reprovar → volta para ELABORAÇÃO (motivo no histórico)
//               └─ Aprovar  → VIGENTE (plugin) + Rev.00 marcada como
//                             substituída (dgt_ativa = false)
//
// A revisão anterior NUNCA é alterada em conteúdo nem apagada — só
// deixa de ser a ativa quando a nova é publicada.
// ============================================================

export interface IUsuarioFluxo {
  id: string;
  nome: string;
}

export interface INovaRevisaoFluxo {
  documento: IDocumento;
  revisoes: IDocumentoRevisao[];
  motivoAlteracao: string;
  descricaoAlteracoes: string;
  arquivo?: File;
  usuario: IUsuarioFluxo;
}

export interface IEditarRevisaoFluxo {
  documento: IDocumento;
  revisao: IDocumentoRevisao;
  motivoAlteracao: string;
  descricaoAlteracoes: string;
  arquivo?: File;
  usuario: IUsuarioFluxo;
}

export interface IResultadoFluxo {
  // Aviso não bloqueante (ex.: histórico não gravado).
  aviso: string;
}

const normalizar = (
  valor: string
): string =>
  (valor || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

// dgt_datarevisao é uma coluna "Somente data" no Dataverse: aceita
// apenas "AAAA-MM-DD". Usa a data LOCAL (e não toISOString, que é UTC):
// às 22h em Porto Alegre o UTC já seria o dia seguinte.
export const dataHojeSomenteData = (): string => {

  const agora =
    new Date();

  const doisDigitos = (
    valor: number
  ): string =>
    valor < 10
      ? `0${valor}`
      : String(valor);

  return (
    `${agora.getFullYear()}-` +
    `${doisDigitos(agora.getMonth() + 1)}-` +
    `${doisDigitos(agora.getDate())}`
  );
};

// O Dataverse devolve a pilha de exceção inteira (dezenas de linhas).
// Para a tela, extrai só a mensagem principal.
export const resumirErro = (
  mensagem: string
): string => {

  const texto =
    mensagem || '';

  const encontrado =
    texto.match(/"message"\s*:\s*"([^"]*)/);

  const principal =
    (encontrado ? encontrado[1] : texto)
      .split('---->')[0]
      .split('\\r\\n')[0]
      .trim();

  return principal.length > 300
    ? `${principal.substring(0, 300)}…`
    : principal;
};

// Periodicidade da revisão periódica de documentos (ISO 9001: revisar
// criticamente em intervalos planejados). Ajuste aqui se a política
// da DGT for outra.
// Revisão periódica dos documentos: 1 ano (também usado no cálculo do
// vencimento exibido na lista — utils/vencimentoDocumento.ts).
export const PERIODICIDADE_REVISAO_MESES = 12;

// Vigência + periodicidade → "AAAA-MM-DD".
export const calcularPrazoRevisao = (
  vigencia?: string
): string => {

  const base =
    vigencia && /^\d{4}-\d{2}-\d{2}/.test(vigencia)
      ? new Date(
        Number(vigencia.substring(0, 4)),
        Number(vigencia.substring(5, 7)) - 1,
        Number(vigencia.substring(8, 10))
      )
      : new Date();

  base.setMonth(
    base.getMonth() + PERIODICIDADE_REVISAO_MESES
  );

  const dois = (
    valor: number
  ): string =>
    valor < 10 ? `0${valor}` : String(valor);

  return `${base.getFullYear()}-${dois(base.getMonth() + 1)}-${dois(base.getDate())}`;
};

export const estagioRevisao = (
  status: string
): 'elaboracao' | 'revisao' | 'aprovacao' | 'vigente' | 'cancelada' => {

  const valor =
    normalizar(status);

  return valor === 'revisao' ||
    valor === 'aprovacao' ||
    valor === 'vigente' ||
    valor === 'cancelada'
    ? valor
    : 'elaboracao';
};

// Rótulo da opção de dgt_status usada para revisões canceladas por um
// administrador (retorno da 1ª etapa para a revisão vigente).
export const STATUS_REVISAO_CANCELADA = 'Cancelada';

export const revisaoCancelada = (
  revisao: Pick<IDocumentoRevisao, 'status'>
): boolean =>
  estagioRevisao(revisao.status) === 'cancelada';

export const numeroRevisao = (
  revisao: string
): number => {

  const encontrado =
    (revisao || '').match(/(\d+)(?!.*\d)/);

  return encontrado
    ? Number(encontrado[1])
    : -1;
};

// Rótulo de uma revisão NOVA (em trabalho, sempre com letra):
// sem revisões → "Rev.00A" · maior "Rev.00" ou "Rev.00B" → "Rev.01A".
// Ver utils/numeracaoRevisao.ts.
export const calcularProximaRevisao = (
  revisoes: Array<Pick<IDocumentoRevisao, 'revisao' | 'status'>>
): string => {

  // Revisões canceladas não contam para a numeração...
  const validas =
    revisoes.filter(revisao => !revisaoCancelada(revisao));

  const maior =
    maiorRevisao(
      validas.map(revisao => revisao.revisao)
    );

  let proxima =
    proximaRevisaoEmTrabalho(
      maior ? revisaoInteira(maior) : undefined
    );

  // ...mas o número delas não é reaproveitado: depois de uma Rev.01A
  // cancelada vem a Rev.01B (o histórico e a pasta do arquivo da
  // cancelada continuam identificáveis).
  const usados =
    revisoes
      .filter(revisao => revisaoCancelada(revisao))
      .map(revisao => (revisao.revisao || '').trim().toLowerCase());

  let limite = 26;

  while (usados.indexOf(proxima.toLowerCase()) >= 0 && limite > 0) {
    proxima = proximaSubRevisao(proxima);
    limite--;
  }

  return proxima;
};

// Revisão que está em andamento (Elaboração / Aprovação / legado
// "Revisão"). Só pode existir uma por documento.
export const obterRevisaoEmAndamento = (
  revisoes: IDocumentoRevisao[]
): IDocumentoRevisao | undefined =>

  revisoes.find(
    revisao => {
      const estagio = estagioRevisao(revisao.status);
      return estagio !== 'vigente' && estagio !== 'cancelada';
    }
  );

// Revisão vigente atual: a de maior número entre as vigentes ativas
// (ou, se nenhuma estiver marcada como ativa, a de maior número entre
// as vigentes).
export const obterRevisaoVigente = (
  revisoes: IDocumentoRevisao[]
): IDocumentoRevisao | undefined => {

  const vigentes =
    revisoes
      .filter(
        revisao =>
          estagioRevisao(revisao.status) === 'vigente'
      )
      .sort(
        (a, b) =>
          numeroRevisao(b.revisao) -
          numeroRevisao(a.revisao)
      );

  return (
    vigentes.find(revisao => revisao.ativa) ||
    vigentes[0]
  );
};

export class DocumentoRevisaoFluxoService {

  private readonly dataverse:
    DataverseService;

  private readonly sharePoint:
    SharePointDocumentoService;

  private readonly historico:
    DocumentoHistoricoService;

  private readonly workflow:
    DocumentoWorkflowService;

  public constructor(
    dataverse: DataverseService,
    sharePoint: SharePointDocumentoService
  ) {
    this.dataverse = dataverse;
    this.sharePoint = sharePoint;
    this.historico = new DocumentoHistoricoService(dataverse);
    this.workflow = new DocumentoWorkflowService(dataverse);
  }

  public get historicoService():
    DocumentoHistoricoService {
    return this.historico;
  }

  // ==========================================================
  // CRIAR NOVA REVISÃO (Rev.N → Rev.N+1 em Elaboração)
  // ==========================================================

  public async criarNovaRevisao(
    dados: INovaRevisaoFluxo
  ): Promise<IResultadoFluxo> {

    const emAndamento =
      obterRevisaoEmAndamento(
        dados.revisoes
      );

    if (emAndamento) {
      throw new Error(
        `Já existe a revisão ${emAndamento.revisao} em andamento ` +
        `(${emAndamento.status || 'Elaboração'}). Conclua ou reprove essa revisão antes de criar outra.`
      );
    }

    if (!dados.motivoAlteracao.trim()) {
      throw new Error(
        'Informe o motivo da alteração.'
      );
    }

    if (!dados.descricaoAlteracoes.trim()) {
      throw new Error(
        'Descreva as alterações que serão feitas.'
      );
    }

    const novaRevisao =
      calcularProximaRevisao(
        dados.revisoes
      );

    const statusElaboracao =
      await this.dataverse.getChoiceOptionValue(
        'dgt_documentorevisao',
        'dgt_status',
        'Elaboração'
      );

    const criado =
      await this.dataverse
        .criarDocumentoRevisaoComResponsavel(
          dados.documento.id,
          dados.usuario.id,
          {
            dgt_name:
              `${dados.documento.codigo} - ${novaRevisao}`.substring(0, 100),

            dgt_revisao:
              novaRevisao,

            dgt_datarevisao:
              dataHojeSomenteData(),

            dgt_motivoalteracao:
              dados.motivoAlteracao.trim(),

            dgt_descricaoalteracoes:
              dados.descricaoAlteracoes.trim(),

            // Decidido na aprovação (modal de publicação).
            dgt_requerretreinamento:
              false,

            dgt_justificativa:
              '',

            dgt_status:
              statusElaboracao,

            // Só passa a ser a ativa quando for publicada — até lá a
            // revisão vigente anterior continua valendo.
            dgt_ativa:
              false
          }
        );

    const revisaoId =
      String(
        criado.dgt_documentorevisaoid || ''
      )
        .replace(/[{}]/g, '')
        .toLowerCase();

    // O arquivo é enviado DEPOIS de a revisão existir. Assim, se o
    // registro falhar, nenhum arquivo fica solto no SharePoint; e se o
    // upload falhar, a revisão já existe e o arquivo pode ser anexado
    // depois em "Editar revisão".
    let arquivoUrl = '';
    let avisoUpload = '';

    if (dados.arquivo) {
      try {
        const upload =
          await this.upload(
            dados.documento,
            novaRevisao,
            dados.arquivo,
            // A revisão é nova (maior número + 1), então nunca existe
            // arquivo publicado nesta pasta — só sobra de uma tentativa
            // anterior que falhou. Pode sobrescrever com segurança.
            true
          );

        arquivoUrl = upload.arquivoUrl;

        await this.dataverse
          .atualizarDocumentoRevisao(
            revisaoId,
            {
              dgt_arquivourl: upload.arquivoUrl,
              dgt_biblioteca: upload.biblioteca
            }
          );
      } catch (error) {
        console.error(error);
        avisoUpload =
          `A revisão ${novaRevisao} foi criada, mas o arquivo não pôde ser enviado ` +
          '(' + (error instanceof Error ? resumirErro(error.message) : 'erro desconhecido') + '). ' +
          'Anexe-o em "Editar revisão".';
      }
    }

    const anterior =
      obterRevisaoVigente(
        dados.revisoes
      );

    const aviso =
      await this.historico.registrarSemInterromper({
        documentoId: dados.documento.id,
        tipo: 'REVISAO_CRIADA',
        titulo: 'Nova revisão criada',
        descricao:
          `Revisão ${novaRevisao} aberta para edição` +
          (anterior ? ` a partir da ${anterior.revisao}.` : '.') +
          ` Motivo: ${dados.motivoAlteracao.trim()}`,
        revisao: {
          id: revisaoId,
          revisao: novaRevisao
        } as IDocumentoRevisao,
        statusNovo: 'Elaboração',
        motivo: dados.motivoAlteracao.trim(),
        arquivoUrl,
        usuarioId: dados.usuario.id,
        usuarioNome: dados.usuario.nome
      });

    return {
      aviso: [avisoUpload, aviso]
        .filter(item => !!item)
        .join(' ')
    };
  }

  // ==========================================================
  // EDITAR REVISÃO (somente em Elaboração)
  // ==========================================================

  public async editarRevisao(
    dados: IEditarRevisaoFluxo
  ): Promise<IResultadoFluxo> {

    if (
      estagioRevisao(dados.revisao.status) !== 'elaboracao'
    ) {
      throw new Error(
        'Somente revisões em Elaboração podem ser editadas.'
      );
    }

    if (!dados.motivoAlteracao.trim()) {
      throw new Error(
        'Informe o motivo da alteração.'
      );
    }

    if (!dados.descricaoAlteracoes.trim()) {
      throw new Error(
        'Descreva as alterações realizadas.'
      );
    }

    const alteracoes: Record<string, unknown> = {
      dgt_motivoalteracao:
        dados.motivoAlteracao.trim(),

      dgt_descricaoalteracoes:
        dados.descricaoAlteracoes.trim()
    };

    let arquivoUrl = '';

    if (dados.arquivo) {

      const upload =
        await this.upload(
          dados.documento,
          dados.revisao.revisao,
          dados.arquivo,
          // Revisão em elaboração: pode substituir o próprio arquivo.
          true
        );

      arquivoUrl = upload.arquivoUrl;

      alteracoes.dgt_arquivourl = upload.arquivoUrl;
      alteracoes.dgt_biblioteca = upload.biblioteca;
    }

    await this.dataverse
      .atualizarDocumentoRevisao(
        dados.revisao.id,
        alteracoes
      );

    const mudouTexto =
      (dados.revisao.motivoAlteracao || '') !== dados.motivoAlteracao.trim() ||
      (dados.revisao.descricaoAlteracoes || '') !== dados.descricaoAlteracoes.trim();

    let aviso = '';

    if (mudouTexto) {
      aviso =
        await this.historico.registrarSemInterromper({
          documentoId: dados.documento.id,
          tipo: 'REVISAO_EDITADA',
          titulo: 'Dados da revisão editados',
          descricao:
            `Motivo: ${dados.motivoAlteracao.trim()}`,
          revisao: dados.revisao,
          motivo: dados.motivoAlteracao.trim(),
          dadosAnteriores: {
            motivoAlteracao: dados.revisao.motivoAlteracao || '',
            descricaoAlteracoes: dados.revisao.descricaoAlteracoes || ''
          },
          usuarioId: dados.usuario.id,
          usuarioNome: dados.usuario.nome
        });
    }

    if (dados.arquivo) {
      aviso =
        (await this.historico.registrarSemInterromper({
          documentoId: dados.documento.id,
          tipo: 'ARQUIVO_SUBSTITUIDO',
          titulo: dados.revisao.arquivoUrl
            ? 'Arquivo da revisão substituído'
            : 'Arquivo da revisão anexado',
          descricao: `Arquivo: ${dados.arquivo.name}`,
          revisao: dados.revisao,
          arquivoUrl,
          dadosAnteriores: {
            arquivoUrl: dados.revisao.arquivoUrl || ''
          },
          usuarioId: dados.usuario.id,
          usuarioNome: dados.usuario.nome
        })) || aviso;
    }

    return { aviso };
  }

  // ==========================================================
  // ANEXAR / SUBSTITUIR O ARQUIVO PELA ETAPA DO FLUXO
  // ==========================================================
  // Usado nas etapas do fluxo configurável com "Arquivo da revisão"
  // = Opcional/Obrigatório (ex.: Elaboração). Quem decide se a etapa
  // permite anexar é o fluxo; aqui só a revisão vigente (publicada)
  // é protegida. O arquivo anterior não é apagado do SharePoint.

  public async anexarArquivo(
    documento: IDocumento,
    revisao: IDocumentoRevisao,
    arquivo: File,
    usuario: IUsuarioFluxo
  ): Promise<IResultadoFluxo> {

    // Protege só a revisão PUBLICADA (status Vigente) e a cancelada.
    // "ativa" (dgt_ativa) não serve aqui: toda revisão nasce ativa,
    // inclusive as que estão em elaboração.
    const estagio =
      estagioRevisao(revisao.status);

    if (estagio === 'vigente') {
      throw new Error(
        'A revisão vigente não pode ter o arquivo trocado. Crie uma nova revisão.'
      );
    }

    if (estagio === 'cancelada') {
      throw new Error(
        'Esta revisão foi cancelada e não pode receber arquivo.'
      );
    }

    const upload =
      await this.upload(
        documento,
        revisao.revisao,
        arquivo,
        true
      );

    await this.dataverse
      .atualizarDocumentoRevisao(
        revisao.id,
        {
          dgt_arquivourl: upload.arquivoUrl,
          dgt_biblioteca: upload.biblioteca
        }
      );

    const aviso =
      await this.historico.registrarSemInterromper({
        documentoId: documento.id,
        tipo: 'ARQUIVO_SUBSTITUIDO',
        titulo: revisao.arquivoUrl
          ? 'Arquivo da revisão substituído'
          : 'Arquivo da revisão anexado',
        descricao: `Arquivo: ${arquivo.name} (anexado na etapa do fluxo)`,
        revisao,
        arquivoUrl: upload.arquivoUrl,
        dadosAnteriores: {
          arquivoUrl: revisao.arquivoUrl || ''
        },
        usuarioId: usuario.id,
        usuarioNome: usuario.nome
      });

    return { aviso };
  }

  // ==========================================================
  // ENVIAR PARA APROVAÇÃO DO GESTOR
  // ==========================================================

  public async enviarParaAprovacao(
    documento: IDocumento,
    revisao: IDocumentoRevisao,
    usuario: IUsuarioFluxo
  ): Promise<IResultadoFluxo> {

    if (!revisao.arquivoUrl) {
      throw new Error(
        'Anexe o arquivo desta revisão antes de enviar para aprovação (botão "Editar revisão").'
      );
    }

    if (
      !(revisao.motivoAlteracao || '').trim() ||
      !(revisao.descricaoAlteracoes || '').trim()
    ) {
      throw new Error(
        'Preencha o motivo e a descrição das alterações antes de enviar para aprovação.'
      );
    }

    await this.workflow.enviarParaAprovacao(
      revisao.id,
      revisao.status
    );

    const aviso =
      await this.historico.registrarSemInterromper({
        documentoId: documento.id,
        tipo: 'ENVIADA_APROVACAO',
        titulo: 'Enviada para aprovação do Gestor',
        revisao,
        statusAnterior: revisao.status || 'Elaboração',
        statusNovo: 'Aprovação',
        usuarioId: usuario.id,
        usuarioNome: usuario.nome
      });

    return { aviso };
  }

  // ==========================================================
  // REPROVAR (volta para Elaboração com motivo registrado)
  // ==========================================================

  public async reprovar(
    documento: IDocumento,
    revisao: IDocumentoRevisao,
    motivo: string,
    usuario: IUsuarioFluxo
  ): Promise<IResultadoFluxo> {

    if (!motivo.trim()) {
      throw new Error(
        'Informe o motivo da reprovação.'
      );
    }

    await this.workflow.devolverParaElaboracao(
      revisao.id,
      revisao.status
    );

    const aviso =
      await this.historico.registrarSemInterromper({
        documentoId: documento.id,
        tipo: 'REPROVADA',
        titulo: 'Reprovada pelo Gestor — devolvida para Elaboração',
        descricao: motivo.trim(),
        revisao,
        statusAnterior: revisao.status || 'Aprovação',
        statusNovo: 'Elaboração',
        motivo: motivo.trim(),
        usuarioId: usuario.id,
        usuarioNome: usuario.nome
      });

    return { aviso };
  }

  // ==========================================================
  // APÓS A PUBLICAÇÃO (plugin já tornou a revisão Vigente)
  // ==========================================================

  public async registrarPublicacao(
    documento: IDocumento,
    revisaoPublicada: IDocumentoRevisao,
    revisoes: IDocumentoRevisao[],
    resultado: IResultadoPublicacaoRevisao,
    usuario: IUsuarioFluxo
  ): Promise<IResultadoFluxo> {

    const avisos: string[] = [];

    // Revisões vigentes anteriores deixam de ser as ativas. O conteúdo
    // delas não é alterado — continuam no histórico e nos registros de
    // treinamento de quem foi treinado nelas.
    const anteriores =
      revisoes.filter(
        revisao =>
          revisao.id !== revisaoPublicada.id &&
          estagioRevisao(revisao.status) === 'vigente' &&
          revisao.ativa
      );

    for (const anterior of anteriores) {
      try {
        await this.dataverse
          .atualizarDocumentoRevisao(
            anterior.id,
            {
              dgt_ativa: false
            }
          );

        const aviso =
          await this.historico.registrarSemInterromper({
            documentoId: documento.id,
            tipo: 'REVISAO_SUBSTITUIDA',
            titulo: `Tornou-se obsoleta (substituída pela ${revisaoPublicada.revisao})`,
            descricao:
              `A ${anterior.revisao} passou a ser obsoleta. O histórico e os treinamentos realizados nela são preservados.`,
            revisao: anterior,
            usuarioId: usuario.id,
            usuarioNome: usuario.nome
          });

        if (aviso) {
          avisos.push(aviso);
        }
      } catch (error) {
        console.error(error);
        avisos.push(
          `Não foi possível marcar a ${anterior.revisao} como substituída.`
        );
      }
    }

    // Nova revisão vigente → novo prazo para a próxima revisão
    // periódica. Se a coluna ainda não existir, apenas não grava.
    let prazoDefinido = '';

    try {
      const prazo =
        calcularPrazoRevisao(
          revisaoPublicada.dataVigencia
        );

      const gravou =
        await this.dataverse
          .atualizarPrazoRevisaoDocumento(
            documento.id,
            prazo
          );

      if (gravou) {
        prazoDefinido = prazo;
      }
    } catch (error) {
      console.error(error);
      avisos.push(
        'Não foi possível definir o prazo da próxima revisão.'
      );
    }

    const descricao =
      (prazoDefinido
        ? `Próxima revisão periódica até ${prazoDefinido.substring(8, 10)}/${prazoDefinido.substring(5, 7)}/${prazoDefinido.substring(0, 4)}. `
        : '') +
      (resultado.requerRetreinamento
        ? `Publicada com retreinamento: ${resultado.treinamentosImpactados} treinamento(s), ` +
          `${resultado.usuariosImpactados} usuário(s) impactado(s), ` +
          `${resultado.atribuicoesCriadas} atribuição(ões) criada(s).`
        : 'Publicada sem retreinamento.' +
          (revisaoPublicada.justificativa
            ? ` Justificativa: ${revisaoPublicada.justificativa}`
            : ''));

    const aviso =
      await this.historico.registrarSemInterromper({
        documentoId: documento.id,
        tipo: 'APROVADA_PUBLICADA',
        titulo: 'Aprovada e publicada (Vigente)',
        descricao,
        revisao: revisaoPublicada,
        statusAnterior: 'Aprovação',
        statusNovo: 'Vigente',
        usuarioId: usuario.id,
        usuarioNome: usuario.nome
      });

    if (aviso) {
      avisos.push(aviso);
    }

    return {
      aviso: avisos.join(' ')
    };
  }

  // ==========================================================
  // INTERNOS
  // ==========================================================

  private async upload(
    documento: IDocumento,
    revisao: string,
    arquivo: File,
    sobrescrever: boolean
  ): Promise<{ arquivoUrl: string; biblioteca: string }> {

    const area =
      (documento.area || '').trim();

    if (!area) {
      throw new Error(
        'Este documento não tem área definida, então não é possível saber em qual pasta do SharePoint salvar o arquivo.'
      );
    }

    const resultado =
      await this.sharePoint.uploadArquivo(
        area,
        documento.codigo,
        revisao,
        arquivo,
        sobrescrever
      );

    return {
      arquivoUrl: resultado.arquivoUrl,
      biblioteca: resultado.biblioteca
    };
  }
}
