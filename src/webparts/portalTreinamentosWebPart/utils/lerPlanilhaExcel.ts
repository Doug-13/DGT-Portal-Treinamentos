// ============================================================
// LEITURA DE PLANILHA EXCEL (.xlsx) NO NAVEGADOR
//
// Usada pela importação da planilha de prestadores terceiros: o arquivo
// é lido aqui, na sessão de quem importa; nada vai para o plugin nem
// para log. Devolve o texto de cada célula (abas → linhas → células).
// O ExcelJS é carregado sob demanda, no mesmo chunk da exportação.
// ============================================================

import type * as ExcelJSTipos from 'exceljs';
import { textoCelula } from '../services/fornecedores/planilhaPrestadores';

type ExcelJSModulo = typeof ExcelJSTipos;

const carregarExcelJS = async (): Promise<ExcelJSModulo> => {
  const modulo = await import(/* webpackChunkName: 'prestadores-excel' */ 'exceljs');
  const m = modulo as unknown as { default?: ExcelJSModulo };
  return (m.default || modulo) as ExcelJSModulo;
};

export const lerPlanilhaExcel = async (bytes: ArrayBuffer): Promise<string[][][]> => {
  const ExcelJS = await carregarExcelJS();
  const livro = new ExcelJS.Workbook();
  try {
    await livro.xlsx.load(bytes);
  } catch {
    throw new Error('Não foi possível ler o arquivo como planilha Excel (.xlsx). Peça ao fornecedor para salvar no formato .xlsx.');
  }
  const abas: string[][][] = [];
  livro.eachSheet(aba => {
    const linhas: string[][] = [];
    aba.eachRow({ includeEmpty: true }, (linha, numero) => {
      const celulas: string[] = [];
      linha.eachCell({ includeEmpty: true }, (celula, coluna) => {
        celulas[coluna - 1] = textoCelula(celula.value);
      });
      linhas[numero - 1] = celulas;
    });
    for (let i = 0; i < linhas.length; i++) {
      if (!linhas[i]) { linhas[i] = []; }
    }
    abas.push(linhas);
  });
  return abas;
};
