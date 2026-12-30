import {
  EMAIL_DOCUMENTOS_FORNECEDORES,
  IColaboradorFornecedor,
  IDocumentoColaborador,
  IDocumentoExigido,
  IFornecedor,
  ITipoDocumentoFornecedor,
  tipoExigeNorma
} from './modeloFornecedores';

import {
  chaveNorma,
  documentosMarcados,
  situacaoColaborador,
  vigentesDoColaborador
} from './colaboradores';

import {
  estadoPeloVencimento
} from './situacaoDocumental';

// ============================================================
// FORNECEDORES — DOCUMENTOS DOS PRESTADORES TERCEIROS NA HOMOLOGAÇÃO
// (regras puras, testáveis)
//
// Etapas do SUP-HOM (área SEG), depois do Jurídico, quando Suprimentos
// responde "Sim" em "Encaminhar para Integrações?":
//   1. Solicitação docs prestadores — o técnico marca, para cada
//      prestador, os documentos que se aplicam e os obrigatórios
//      (dgt_fornecedorcolaborador.dgt_documentosexigidos) e envia o
//      pedido ao fornecedor (e-mail com o nome de cada prestador);
//   2. Aguardando envio — os anexos chegam como "A conferir" e o técnico
//      atribui cada um ao prestador e ao tipo (Conferir → Documento de
//      prestador); "Solicitar faltantes" pede de novo só o que falta;
//   3. Integração — "Integrações concluídas" é travada com obrigatório
//      faltando, salvo justificativa (homologacao.ts).
// O e-mail NUNCA leva CPF: só o nome do prestador e os documentos.
// ============================================================

const guid = (valor?: unknown): string =>
  String(valor || '').replace(/[{}]/g, '').trim().toLowerCase();

// dgt_documentosexigidos (JSON). Vazio/inválido = nunca marcado (undefined).
export const lerDocumentosExigidos = (valor: unknown): IDocumentoExigido[] | undefined => {
  const textoValor = typeof valor === 'string' ? valor.trim() : '';
  if (!textoValor) {
    return undefined;
  }
  try {
    const lista = JSON.parse(textoValor) as unknown;
    if (!Array.isArray(lista)) {
      return undefined;
    }
    const saida: IDocumentoExigido[] = [];
    lista.forEach((item: unknown) => {
      const i = item as { tipoId?: unknown; obrigatorio?: unknown; norma?: unknown };
      const tipoId = guid(i && i.tipoId);
      if (!tipoId) {
        return;
      }
      const norma = typeof i.norma === 'string' ? i.norma.trim().substring(0, 120) : '';
      saida.push(norma ? { tipoId, obrigatorio: i.obrigatorio === true, norma } : { tipoId, obrigatorio: i.obrigatorio === true });
    });
    return saida;
  } catch {
    return undefined;
  }
};

// Grava sem repetir (tipo + norma); "obrigatório" vence a duplicata.
export const gravarDocumentosExigidos = (lista: IDocumentoExigido[]): string => {
  const unicos: IDocumentoExigido[] = [];
  lista.forEach(e => {
    const tipoId = guid(e.tipoId);
    const norma = (e.norma || '').trim().substring(0, 120);
    if (!tipoId) {
      return;
    }
    const ja = unicos.filter(u => u.tipoId === tipoId && chaveNorma(u.norma || '') === chaveNorma(norma))[0];
    if (ja) {
      ja.obrigatorio = ja.obrigatorio || e.obrigatorio;
      return;
    }
    unicos.push(norma ? { tipoId, obrigatorio: !!e.obrigatorio, norma } : { tipoId, obrigatorio: !!e.obrigatorio });
  });
  return JSON.stringify(unicos);
};

// ------------------------------------------------------------
// Pedido ao fornecedor
// ------------------------------------------------------------

export interface IDocumentoPedido {
  rotulo: string;
  obrigatorio: boolean;
  // Faltando = nunca recebido; Vencido = recebido, mas vencido.
  situacao: 'Faltando' | 'Vencido';
}

export interface IPedidoPrestador {
  prestadorId: string;
  nome: string;
  funcao: string;
  documentos: IDocumentoPedido[];
}

type PrestadorPedido = Pick<IColaboradorFornecedor, 'id' | 'nome' | 'funcao' | 'ativo' | 'documentosExigidos'>;

const documentosDe = (documentos: IDocumentoColaborador[], prestadorId: string): IDocumentoColaborador[] =>
  documentos.filter(d => d.colaboradorId === prestadorId);

// Marcados sem vigente válido. somenteObrigatorios = trava da conclusão.
const faltantesMarcados = (
  exigidos: IDocumentoExigido[],
  docs: IDocumentoColaborador[],
  tipos: ITipoDocumentoFornecedor[],
  hoje: Date,
  somenteObrigatorios: boolean
): IDocumentoPedido[] => {
  const vigentes = vigentesDoColaborador(docs, tipos);
  const lista: IDocumentoPedido[] = [];
  documentosMarcados(exigidos, tipos)
    .filter(m => !somenteObrigatorios || m.obrigatorio)
    .forEach(m => {
      // NR sem norma marcada: basta alguma norma vigente (e não vencida).
      const chaves = m.chave === m.tipo.id && tipoExigeNorma(m.tipo.nome)
        ? Object.keys(vigentes).filter(k => k.indexOf(`${m.tipo.id}|`) === 0)
        : (vigentes[m.chave] ? [m.chave] : []);
      if (chaves.length === 0) {
        lista.push({ rotulo: m.rotulo, obrigatorio: m.obrigatorio, situacao: 'Faltando' });
        return;
      }
      const algumValido = chaves.some(k => estadoPeloVencimento(vigentes[k].vencimento, hoje).estado !== 'Vencido');
      if (!algumValido) {
        lista.push({ rotulo: m.rotulo, obrigatorio: m.obrigatorio, situacao: 'Vencido' });
      }
    });
  return lista;
};

// Pedido completo (ao sair de "Solicitação docs prestadores"): todos os
// documentos MARCADOS de cada prestador ativo que ainda não chegaram (ou
// venceram). Prestador sem marcação fica de fora (a trava do envio exige
// a marcação de todos).
export const montarPedidoCompleto = (
  prestadores: PrestadorPedido[],
  documentos: IDocumentoColaborador[],
  tipos: ITipoDocumentoFornecedor[],
  hoje: Date = new Date()
): IPedidoPrestador[] =>
  prestadores
    .filter(p => p.ativo !== false && !!p.documentosExigidos)
    .map(p => ({
      prestadorId: p.id,
      nome: p.nome,
      funcao: p.funcao || '',
      documentos: faltantesMarcados(p.documentosExigidos || [], documentosDe(documentos, p.id), tipos, hoje, false)
    }))
    .filter(p => p.documentos.length > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

// Faltantes (botão "Solicitar faltantes" e ação da Integração): o que
// falta de cada prestador ativo. Com marcação, os marcados; sem marcação
// (prestador cadastrado depois do pedido), os obrigatórios da regra geral.
export const montarPedidoFaltantes = (
  prestadores: PrestadorPedido[],
  documentos: IDocumentoColaborador[],
  tipos: ITipoDocumentoFornecedor[],
  hoje: Date = new Date(),
  somenteObrigatorios: boolean = false
): IPedidoPrestador[] =>
  prestadores
    .filter(p => p.ativo !== false)
    .map(p => {
      const docs = documentosDe(documentos, p.id);
      const itens: IDocumentoPedido[] = p.documentosExigidos
        ? faltantesMarcados(p.documentosExigidos, docs, tipos, hoje, somenteObrigatorios)
        : situacaoColaborador(docs, tipos, hoje).itens
          .filter(i => i.obrigatorio && (i.estado === 'Faltando' || i.estado === 'Vencido'))
          .map(i => ({ rotulo: i.rotulo, obrigatorio: true, situacao: i.estado === 'Vencido' ? 'Vencido' as const : 'Faltando' as const }));
      return { prestadorId: p.id, nome: p.nome, funcao: p.funcao || '', documentos: itens };
    })
    .filter(p => p.documentos.length > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

// Pendências obrigatórias, em texto, para a trava de "Integrações
// concluídas" ("Nome: ASO, NR-35 (vencido)").
export const pendenciasObrigatorias = (
  prestadores: PrestadorPedido[],
  documentos: IDocumentoColaborador[],
  tipos: ITipoDocumentoFornecedor[],
  hoje: Date = new Date()
): string[] =>
  montarPedidoFaltantes(prestadores, documentos, tipos, hoje, true)
    .map(p => `${p.nome}: ${p.documentos.map(d => d.situacao === 'Vencido' ? `${d.rotulo} (vencido)` : d.rotulo).join(', ')}`);

// Trava de "Enviar pedido ao fornecedor": todos os prestadores ativos
// marcados e pelo menos um documento a pedir. Vazio = pode enviar.
export const bloqueioEnvioPedidoPrestadores = (
  prestadores: PrestadorPedido[],
  pedido: IPedidoPrestador[]
): string => {
  const ativos = prestadores.filter(p => p.ativo !== false);
  if (ativos.length === 0) {
    return 'Nenhum prestador terceiro cadastrado. Importe a planilha do fornecedor (Documentos → "Importar prestadores"), ' +
      'peça a planilha ("Pedir planilha de prestadores") ou use "Não há prestadores".';
  }
  const semMarcacao = ativos.filter(p => !p.documentosExigidos).map(p => p.nome);
  if (semMarcacao.length > 0) {
    return `Marque os documentos de todos os prestadores e salve antes de enviar. Sem marcação: ${semMarcacao.slice(0, 5).join(', ')}` +
      `${semMarcacao.length > 5 ? ` e mais ${semMarcacao.length - 5}` : ''}.`;
  }
  if (pedido.length === 0) {
    return 'Nenhum documento a pedir: nenhum marcado, ou todos já recebidos e válidos. Avance com "Não há prestadores" ou marque os documentos.';
  }
  return '';
};

// ------------------------------------------------------------
// E-mails (fila padrão, remetente fornecedores@). O protocolo vai no
// assunto para a resposta com os anexos cair no Fluxo 2.
// ------------------------------------------------------------

export const TIPO_EMAIL_PEDIDO_PRESTADORES = 'fornecedorPedidoPrestadores';
export const TIPO_EMAIL_PLANILHA_PRESTADORES = 'fornecedorPlanilhaPrestadores';

// Chave do anexo na fila (dgt_anexos). O fluxo central liga a chave ao
// arquivo do modelo; a linha nunca leva caminho de arquivo.
export const CHAVE_ANEXO_MODELO_PRESTADORES = 'modeloPrestadores';

const escapar = (valor: string): string =>
  (valor || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const ESTILO = 'font-family:Arial,sans-serif;font-size:14px;color:#202A44;line-height:1.5';
const CELULA = 'border:1px solid #D0D5DD;padding:6px 10px;vertical-align:top;text-align:left';

export const assuntoPedidoPrestadores = (f: Pick<IFornecedor, 'protocolo' | 'razaoSocial'>, faltantes: boolean): string =>
  `[${f.protocolo}] ${faltantes ? 'Documentos pendentes dos prestadores terceiros' : 'Documentos dos prestadores terceiros'} — ${f.razaoSocial}`.substring(0, 200);

const textoDocumento = (d: IDocumentoPedido): string =>
  `${escapar(d.rotulo)}${d.situacao === 'Vencido' ? ' <em>(vencido — envie a versão atual)</em>' : ''}${d.obrigatorio ? '' : ' <em>(se houver)</em>'}`;

export const corpoPedidoPrestadores = (
  f: Pick<IFornecedor, 'protocolo' | 'razaoSocial'>,
  pedido: IPedidoPrestador[],
  faltantes: boolean,
  observacao: string = ''
): string => {
  const linhas = pedido.map(p =>
    `<tr><td style="${CELULA}"><strong>${escapar(p.nome)}</strong>${p.funcao ? `<br><span style="color:#5B6475">${escapar(p.funcao)}</span>` : ''}</td>` +
    `<td style="${CELULA}"><ul style="margin:0;padding-left:18px">${p.documentos.map(d => `<li>${textoDocumento(d)}</li>`).join('')}</ul></td></tr>`
  ).join('');
  const obs = (observacao || '').trim();
  return [
    `<div style="${ESTILO}">`,
    '<p>Olá,</p>',
    faltantes
      ? `<p>Obrigado pelo envio dos documentos dos prestadores terceiros de <strong>${escapar(f.razaoSocial)}</strong> ` +
        `(protocolo <strong>${escapar(f.protocolo)}</strong>). Conferimos o que recebemos e, para concluir, ainda precisamos apenas destes:</p>`
      : `<p>Para liberar os prestadores terceiros de <strong>${escapar(f.razaoSocial)}</strong> para trabalhar com a DGT ` +
        `(protocolo <strong>${escapar(f.protocolo)}</strong>), precisamos dos documentos abaixo, por pessoa:</p>`,
    `<table style="border-collapse:collapse;margin:8px 0 12px"><thead><tr>` +
      `<th style="${CELULA};background:#F2F4F7">Prestador</th><th style="${CELULA};background:#F2F4F7">Documentos</th></tr></thead>` +
      `<tbody>${linhas}</tbody></table>`,
    obs ? `<p>${escapar(obs).replace(/\r?\n/g, '<br>')}</p>` : '',
    '<p><strong>Responda este e-mail com os arquivos anexados</strong> (ou envie para ' +
      `${escapar(EMAIL_DOCUMENTOS_FORNECEDORES)}), mantendo o protocolo <strong>${escapar(f.protocolo)}</strong> no assunto. ` +
      'Para agilizar a conferência, nomeie cada arquivo com o nome da pessoa e o documento (ex.: "Maria Souza - ASO.pdf").</p>',
    faltantes ? '<p>Agradecemos a atenção e a parceria.</p>' : '',
    '<p>Obrigado,<br>Segurança do Trabalho — DGT</p>',
    '</div>'
  ].join('');
};

export const assuntoPlanilhaPrestadores = (f: Pick<IFornecedor, 'protocolo' | 'razaoSocial'>): string =>
  `[${f.protocolo}] Planilha de prestadores terceiros — ${f.razaoSocial}`.substring(0, 200);

// Parágrafo da planilha anexada (também usado no "Solicitar documentos").
export const PARAGRAFO_PLANILHA_PRESTADORES =
  '<p><strong>Planilha de prestadores terceiros (anexa):</strong> preencha o nome, o CPF e a função de cada pessoa ' +
  'que vai trabalhar para a DGT e devolva a planilha em Excel (.xlsx) junto com os documentos. ' +
  'Não escreva o CPF no corpo do e-mail: só na planilha.</p>';

export const corpoPlanilhaPrestadores = (f: Pick<IFornecedor, 'protocolo' | 'razaoSocial'>, observacao: string = ''): string => {
  const obs = (observacao || '').trim();
  return [
    `<div style="${ESTILO}">`,
    '<p>Olá,</p>',
    `<p>Para dar andamento à homologação de <strong>${escapar(f.razaoSocial)}</strong> na DGT ` +
      `(protocolo <strong>${escapar(f.protocolo)}</strong>), precisamos saber quem são os prestadores terceiros que vão trabalhar conosco.</p>`,
    PARAGRAFO_PLANILHA_PRESTADORES,
    obs ? `<p>${escapar(obs).replace(/\r?\n/g, '<br>')}</p>` : '',
    `<p><strong>Responda este e-mail com a planilha anexada</strong>, mantendo o protocolo <strong>${escapar(f.protocolo)}</strong> no assunto. ` +
      'Depois enviaremos a lista dos documentos de cada pessoa.</p>',
    '<p>Obrigado,<br>Segurança do Trabalho — DGT</p>',
    '</div>'
  ].join('');
};
