// ============================================================
// Gera o modelo da planilha de prestadores terceiros (Fornecedores).
//
//   node scripts/gerar-modelo-planilha-prestadores.js
//
// Saída: docs/exemplos/Planilha de prestadores terceiros - DGT.xlsx
// Suba o arquivo no SharePoint (pasta do fluxo central) e aponte a chave
// "modeloPrestadores" para ele (docs/fornecedores.md, seção 7g).
//
// Colunas que o portal lê na importação: Nome, CPF, Função (os títulos
// são achados pelo nome, em qualquer coluna, nas 15 primeiras linhas).
// A coluna CPF é TEXTO: o Excel não apaga zeros à esquerda.
// O modelo não tem dado de ninguém: só títulos, instruções e validação.
// ============================================================

const path = require('path');
const ExcelJS = require('exceljs');

const SAIDA = path.join(__dirname, '..', 'docs', 'exemplos', 'Planilha de prestadores terceiros - DGT.xlsx');
const AZUL = 'FF202A44';
const CIANO = 'FF05C3DD';
const LINHAS = 200;

const gerar = async () => {
  const livro = new ExcelJS.Workbook();
  livro.creator = 'Portal DGT';
  livro.created = new Date(2026, 11, 29);

  const aba = livro.addWorksheet('Prestadores', { views: [{ state: 'frozen', ySplit: 4 }] });
  aba.columns = [
    { key: 'nome', width: 42 },
    { key: 'cpf', width: 18, style: { numFmt: '@' } },
    { key: 'funcao', width: 30 }
  ];

  aba.mergeCells('A1:C1');
  aba.getCell('A1').value = 'Prestadores terceiros — DGT';
  aba.getCell('A1').font = { bold: true, size: 14, color: { argb: AZUL } };
  aba.mergeCells('A2:C2');
  aba.getCell('A2').value = 'Uma linha por pessoa que vai trabalhar para a DGT. Não apague nem renomeie os títulos da linha 4. Devolva em Excel (.xlsx), respondendo o e-mail com o protocolo no assunto.';
  aba.getCell('A2').alignment = { wrapText: true, vertical: 'top' };
  aba.getRow(2).height = 32;

  const titulos = aba.getRow(4);
  titulos.values = ['Nome', 'CPF', 'Função'];
  titulos.eachCell(c => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } };
    c.border = { bottom: { style: 'medium', color: { argb: CIANO } } };
  });

  for (let i = 5; i < 5 + LINHAS; i++) {
    const cpf = aba.getCell(`B${i}`);
    cpf.numFmt = '@';
    cpf.dataValidation = {
      type: 'textLength', operator: 'between', formulae: [11, 14], allowBlank: true,
      showErrorMessage: true, errorTitle: 'CPF', error: 'Informe o CPF com 11 dígitos (com ou sem pontos e traço).'
    };
  }

  const instrucoes = livro.addWorksheet('Instruções');
  instrucoes.getColumn(1).width = 110;
  [
    'Como preencher',
    '',
    '• Nome: nome completo da pessoa.',
    '• CPF: com ou sem pontos e traço. A coluna já é texto: os zeros à esquerda não se perdem.',
    '• Função: o que a pessoa faz (ex.: eletricista, técnico de manutenção, ajudante).',
    '',
    'Escreva o CPF somente nesta planilha, nunca no corpo do e-mail.',
    'Os dados são usados apenas para o cadastro e o controle de documentos (ASO, NRs) dos prestadores na DGT.',
    'Depois de importada no portal da DGT, a planilha é apagada; o CPF fica guardado em campo protegido.'
  ].forEach((texto, i) => {
    const c = instrucoes.getCell(`A${i + 1}`);
    c.value = texto;
    if (i === 0) { c.font = { bold: true, size: 13, color: { argb: AZUL } }; }
  });

  await livro.xlsx.writeFile(SAIDA);
  // eslint-disable-next-line no-console
  console.log(`Modelo gerado: ${SAIDA}`);
};

gerar().catch(erro => {
  // eslint-disable-next-line no-console
  console.error(erro);
  process.exit(1);
});
