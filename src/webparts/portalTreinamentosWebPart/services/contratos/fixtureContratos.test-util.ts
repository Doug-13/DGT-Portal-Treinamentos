import {
  IContrato
} from './modeloContratos';

import {
  calcularEsfera,
  ehPrazoIndeterminado
} from './regrasContratos';

// ============================================================
// CONTRATOS — FIXTURE DOS TESTES (base de 08/12/2026)
//
// Códigos, tipos, objetos e datas iguais aos do relatório "Contratos de
// Cobrança próximos da data de término" em 08/12/2026; contratantes,
// soluções, projetos e observações FICTÍCIOS.
// ============================================================

export const HOJE = new Date(2026, 11, 8);

let sequencia = 0;

export const contrato = (
  codigo: string,
  tipoEmpresa: string,
  objeto: string,
  inicio: string,
  termino: string,
  renovacao: 0 | 1,
  extra: Partial<IContrato> = {}
): IContrato => {
  sequencia++;
  const base: IContrato = {
    id: `c${sequencia}`,
    codigo,
    descricao: `Contrato de exemplo ${sequencia}`,
    unidade: '001',
    solucao: '000001 - SOLUCAO EXEMPLO',
    projeto: `${1000 + sequencia} - PROJETO EXEMPLO`,
    contratanteCodigo: String(100000 + sequencia),
    contratanteNome: `Contratante Exemplo ${sequencia}`,
    municipio: 'Cidade Exemplo',
    uf: 'RS',
    tipoEmpresaCigam: tipoEmpresa,
    objeto,
    esferaManual: '',
    esferaManualPor: '',
    esferaManualEm: '',
    esfera: calcularEsfera(tipoEmpresa, ''),
    dataInicio: inicio,
    dataTermino: termino,
    prazoIndeterminado: ehPrazoIndeterminado(inicio, termino),
    renovacaoAutomatica: renovacao === 1,
    valorParcela: 1000,
    observacao: '',
    ativoCigam: true,
    sincronizadoEm: '2026-12-08T09:00:00Z',
    avisoEm: '',
    avisoTermino: '',
    ...extra
  };
  return base;
};

// Os 11 que entram na lista, com os dias esperados e a esfera.
export const ESPERADOS_NA_LISTA: Array<{ codigo: string; dias: number; esfera: string; sugestao?: string }> = [
  { codigo: 'EME27325', dias: -95, esfera: 'Público' },
  { codigo: '210726', dias: -7, esfera: 'Privado' },
  { codigo: '2022500', dias: 6, esfera: 'Sem esfera' },
  { codigo: '039/2020', dias: 24, esfera: 'Público' },
  { codigo: '04951-22', dias: 37, esfera: 'Sem esfera' },
  { codigo: '152921', dias: 37, esfera: 'Sem esfera', sugestao: 'Público' },
  { codigo: '20210104', dias: 37, esfera: 'Sem esfera', sugestao: 'Público' },
  { codigo: '01.2021', dias: 63, esfera: 'Público' },
  { codigo: '01/2021', dias: 63, esfera: 'Público' },
  { codigo: '263/2022', dias: 113, esfera: 'Público' },
  { codigo: '002/2023', dias: 176, esfera: 'Público' }
];

export const fixtureCt01 = (): IContrato[] => [
  contrato('EME27325', '10', '000015', '2025-09-04', '2026-09-04', 0),
  contrato('210726', '15', '00016', '2025-12-01', '2026-12-01', 0),
  contrato('2022500', '', '000015', '2023-09-22', '2026-12-14', 0),
  contrato('039/2020', '10', '000015', '2020-07-02', '2027-01-01', 0),
  contrato('04951-22', '', '000015', '2023-03-01', '2027-01-14', 0),
  contrato('152921', '', '00019', '2021-11-03', '2027-01-14', 0),
  contrato('20210104', '', '00019', '2021-07-01', '2027-01-14', 0),
  contrato('01.2021', '10', '000015', '2021-01-20', '2027-02-09', 0),
  contrato('01/2021', '10', '00019', '2021-01-20', '2027-02-09', 0),
  contrato('263/2022', '10', '000015', '2022-10-04', '2027-03-31', 0),
  contrato('002/2023', '10', '00019', '2023-01-02', '2027-06-02', 0),
  // Fora da lista:
  contrato('562023L', '10', '00014', '2023-12-27', '2025-12-28', 1),        // renovação automática
  contrato('10672024', '10', '00019', '2025-07-01', '2027-07-02', 0),       // > 180 dias
  contrato('LOC FRT', '15', '00026', '2024-01-01', '2024-01-01', 0)         // término = início
];
