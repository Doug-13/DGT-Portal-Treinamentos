// ============================================================
// EXPORTAÇÃO DA GESTÃO DE PRESTADORES TERCEIROS PARA EXCEL (.xlsx)
//
// - Exporta as linhas que estão na tela (filtros aplicados).
// - NUNCA tem CPF (a tela nem lê a coluna).
// - Linha colorida pela faixa: vencido/faltando (vermelho), vence em até
//   30 dias (amarelo), ok (verde) — como na tela.
// - O ExcelJS é carregado sob demanda, em chunk próprio.
// ============================================================

import type * as ExcelJSTipos from 'exceljs';
import { IItemGestaoPrestador } from '../services/fornecedores/gestaoPrestadores';

type ExcelJSModulo = typeof ExcelJSTipos;

const COR_AZUL = 'FF202A44';
const COR_CIANO = 'FF05C3DD';
const FUNDO: Record<string, string> = { vencido: 'FFFDE7E9', atencao: 'FFFFF4CE', ok: 'FFDFF6DD' };

const carregarExcelJS = async (): Promise<ExcelJSModulo> => {
  const modulo = await import(/* webpackChunkName: 'prestadores-excel' */ 'exceljs');
  const m = modulo as unknown as { default?: ExcelJSModulo };
  return (m.default || modulo) as ExcelJSModulo;
};

const dataExcel = (iso: string): Date | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : undefined;
};

const nomeArquivo = (): string => {
  const agora = new Date();
  const dois = (n: number): string => (n < 10 ? `0${n}` : String(n));
  return `Prestadores terceiros - ${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}.xlsx`;
};

export const exportarPrestadoresExcel = async (linhas: IItemGestaoPrestador[], filtrosAplicados: string): Promise<void> => {
  const ExcelJS = await carregarExcelJS();
  const livro = new ExcelJS.Workbook();
  livro.creator = 'Portal DGT';
  livro.created = new Date();

  const planilha = livro.addWorksheet('Prestadores', { views: [{ state: 'frozen', ySplit: 1 }] });
  planilha.columns = [
    { header: 'Fornecedor', key: 'fornecedor', width: 40 },
    { header: 'Protocolo', key: 'protocolo', width: 16 },
    { header: 'Prestador', key: 'prestador', width: 32 },
    { header: 'Função', key: 'funcao', width: 22 },
    { header: 'Tipo de documento', key: 'tipo', width: 28 },
    { header: 'Norma', key: 'norma', width: 12 },
    { header: 'Obrigatório', key: 'obrigatorio', width: 12 },
    { header: 'Emissão', key: 'emissao', width: 12, style: { numFmt: 'dd/mm/yyyy' } },
    { header: 'Vencimento', key: 'vencimento', width: 12, style: { numFmt: 'dd/mm/yyyy' } },
    { header: 'Dias para vencer', key: 'dias', width: 12 },
    { header: 'Situação', key: 'situacao', width: 22 }
  ];

  linhas.forEach(l => {
    planilha.addRow({
      fornecedor: l.fornecedorNome,
      protocolo: l.protocolo,
      prestador: l.prestadorNome,
      funcao: l.funcao,
      tipo: l.tipo,
      norma: l.norma,
      obrigatorio: l.obrigatorio ? 'Sim' : 'Não',
      emissao: dataExcel(l.emissao),
      vencimento: dataExcel(l.vencimento),
      dias: l.dias,
      situacao: l.situacao
    });
  });

  const cabecalho = planilha.getRow(1);
  cabecalho.height = 22;
  cabecalho.eachCell(celula => {
    celula.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    celula.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR_AZUL } };
    celula.alignment = { vertical: 'middle', wrapText: true };
    celula.border = { bottom: { style: 'medium', color: { argb: COR_CIANO } } };
  });

  linhas.forEach((l, i) => {
    planilha.getRow(i + 2).eachCell({ includeEmpty: true }, celula => {
      celula.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FUNDO[l.faixa] } };
    });
  });

  if (linhas.length > 0) {
    planilha.autoFilter = { from: { row: 1, column: 1 }, to: { row: linhas.length + 1, column: planilha.columns.length } };
  }

  const info = livro.addWorksheet('Filtros');
  info.columns = [{ key: 'campo', width: 22 }, { key: 'valor', width: 60 }];
  info.addRow({ campo: 'Gerado em', valor: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) });
  info.addRow({ campo: 'Filtros aplicados', valor: filtrosAplicados || 'Nenhum' });
  info.addRow({ campo: 'Linhas exportadas', valor: linhas.length });
  info.addRow({ campo: 'Cores', valor: 'Vermelho = vencido ou faltando · Amarelo = vence em até 30 dias · Verde = em dia' });
  info.getColumn(1).font = { bold: true };

  const buffer = await livro.xlsx.writeBuffer();
  const blob = new Blob([buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo();
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
