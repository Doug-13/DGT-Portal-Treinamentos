// ============================================================
// EXPORTAÇÃO DOS CONTRATOS PARA EXCEL (.xlsx)
//
// - Exporta exatamente as linhas que estão na tela (aba e filtros).
// - Datas como datas de verdade (dd/mm/aaaa); dias e valor como número.
// - O ExcelJS (já dependência do projeto) é carregado sob demanda, em
//   chunk próprio, só quando alguém clica em exportar.
// ============================================================

import type * as ExcelJSTipos from 'exceljs';

type ExcelJSModulo = typeof ExcelJSTipos;

const COR_AZUL = 'FF202A44';
const COR_CIANO = 'FF05C3DD';

export interface ILinhaExportacaoContrato {
  contrato: string;
  descricao: string;
  unidade: string;
  solucao: string;
  contratante: string;
  projeto: string;
  esfera: string;
  observacao: string;
  inicio: string;          // yyyy-mm-dd
  termino: string;         // yyyy-mm-dd
  dias?: number;
  aviso: string;
  oportunidade: string;
  valorParcela?: number;
}

const carregarExcelJS = async (): Promise<ExcelJSModulo> => {
  const modulo = await import(/* webpackChunkName: 'contratos-excel' */ 'exceljs');
  const m = modulo as unknown as { default?: ExcelJSModulo };
  return (m.default || modulo) as ExcelJSModulo;
};

// Data só com dia: meia-noite UTC do mesmo dia (a célula não muda de
// dia por causa do fuso).
const dataExcel = (iso: string): Date | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : undefined;
};

const nomeArquivo = (aba: string): string => {
  const agora = new Date();
  const dois = (n: number): string => (n < 10 ? `0${n}` : String(n));
  return `Contratos - ${aba} - ${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}.xlsx`;
};

export const exportarContratosExcel = async (
  linhas: ILinhaExportacaoContrato[],
  aba: string,
  filtrosAplicados: string
): Promise<void> => {

  const ExcelJS = await carregarExcelJS();
  const livro = new ExcelJS.Workbook();
  livro.creator = 'Portal DGT';
  livro.created = new Date();

  const planilha = livro.addWorksheet('Contratos', { views: [{ state: 'frozen', ySplit: 1 }] });

  planilha.columns = [
    { header: 'Contrato', key: 'contrato', width: 14 },
    { header: 'Descrição', key: 'descricao', width: 34 },
    { header: 'Unidade', key: 'unidade', width: 9 },
    { header: 'Solução', key: 'solucao', width: 30 },
    { header: 'Contratante', key: 'contratante', width: 40 },
    { header: 'Projeto', key: 'projeto', width: 30 },
    { header: 'Esfera', key: 'esfera', width: 12 },
    { header: 'Observação', key: 'observacao', width: 50 },
    { header: 'Data início', key: 'inicio', width: 12, style: { numFmt: 'dd/mm/yyyy' } },
    { header: 'Data término', key: 'termino', width: 12, style: { numFmt: 'dd/mm/yyyy' } },
    { header: 'Dias para o término', key: 'dias', width: 12 },
    { header: 'Aviso', key: 'aviso', width: 24 },
    { header: 'Oportunidade', key: 'oportunidade', width: 16 },
    { header: 'Valor da parcela', key: 'valorParcela', width: 16, style: { numFmt: '#,##0.00' } }
  ];

  linhas.forEach(l => {
    planilha.addRow({
      ...l,
      inicio: dataExcel(l.inicio),
      termino: dataExcel(l.termino)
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

  // Vencidos (≤ 0 dias) em vermelho.
  linhas.forEach((l, i) => {
    if (l.dias !== undefined && l.dias <= 0) {
      planilha.getRow(i + 2).getCell('dias').font = { bold: true, color: { argb: 'FFA4262C' } };
    }
  });

  if (linhas.length > 0) {
    planilha.autoFilter = { from: { row: 1, column: 1 }, to: { row: linhas.length + 1, column: planilha.columns.length } };
  }

  const info = livro.addWorksheet('Filtros');
  info.columns = [{ key: 'campo', width: 22 }, { key: 'valor', width: 60 }];
  info.addRow({ campo: 'Gerado em', valor: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) });
  info.addRow({ campo: 'Aba', valor: aba });
  info.addRow({ campo: 'Filtros aplicados', valor: filtrosAplicados || 'Nenhum' });
  info.addRow({ campo: 'Linhas exportadas', valor: linhas.length });
  info.getColumn(1).font = { bold: true };

  const buffer = await livro.xlsx.writeBuffer();
  const blob = new Blob([buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo(aba);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
