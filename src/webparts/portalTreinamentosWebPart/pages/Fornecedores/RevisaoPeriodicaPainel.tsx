import * as React from 'react';

import {
  IFornecedor
} from '../../services/fornecedores/modeloFornecedores';

import {
  ROTULO_REVISAO,
  situacaoRevisao,
  VALIDADE_PADRAO_CADASTRO_MESES
} from '../../services/fornecedores/regrasCadastro';

import {
  Aviso,
  COR,
  Selo,
  botao,
  celula,
  celulaCabecalho
} from '../Kits/kitsComum';

// ============================================================
// FORNECEDORES — revisão periódica da base (Visão geral e Pendências)
//
// Homologados ativos cuja validade do cadastro venceu ou vence em até
// 30 dias. Atalho para abrir o ciclo "Atualização periódica".
// ============================================================

const dataBr = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
};

export const fornecedoresEmRevisao = (fornecedores: IFornecedor[], hoje: Date = new Date()): Array<{ f: IFornecedor; vence: string; dias: number; vencida: boolean }> =>
  fornecedores
    .map(f => ({ f, s: situacaoRevisao(f, hoje) }))
    .filter(x => x.s.estado === 'vencida' || x.s.estado === 'em30')
    .map(x => ({ f: x.f, vence: x.s.vence, dias: x.s.dias, vencida: x.s.estado === 'vencida' }))
    .sort((a, b) => a.dias - b.dias);

const RevisaoPeriodicaPainel: React.FC<{
  fornecedores: IFornecedor[];
  administra: boolean;
  abrirCiclo: (fornecedorId: string) => void;
  // Visão geral: sem lista vazia ("nada a revisar" só em Pendências).
  ocultarVazio?: boolean;
}> = ({ fornecedores, administra, abrirCiclo, ocultarVazio }) => {

  const lista = fornecedoresEmRevisao(fornecedores);
  if (!lista.length && ocultarVazio) {
    return null;
  }

  return (
    <div style={{ marginTop: '18px' }}>
      <div style={{ fontSize: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em', margin: '6px 0 4px' }}>Revisão periódica da base</div>
      <div style={{ fontSize: '12.5px', color: COR.texto2, marginBottom: '10px' }}>
        Homologados cuja validade do cadastro venceu ou vence em até 30 dias. Sem validade informada na homologação, vale {VALIDADE_PADRAO_CADASTRO_MESES} meses a partir da conclusão.
      </div>
      {!lista.length && <Aviso tipo="ok">Nenhum cadastro com revisão vencida ou próxima.</Aviso>}
      {lista.length > 0 && (
        <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
            <thead>
              <tr>
                <th style={celulaCabecalho}>Fornecedor</th>
                <th style={celulaCabecalho}>Situação</th>
                <th style={celulaCabecalho}>Validade do cadastro</th>
                <th style={celulaCabecalho} />
              </tr>
            </thead>
            <tbody>
              {lista.map(x => (
                <tr key={x.f.id}>
                  <td style={{ ...celula, fontWeight: 600 }}>{x.f.razaoSocial}</td>
                  <td style={celula}>
                    <Selo tom={x.vencida ? 'indigo' : 'azul'}>{x.vencida ? `! ${ROTULO_REVISAO.vencida}` : ROTULO_REVISAO.em30}</Selo>
                  </td>
                  <td style={celula}>
                    {dataBr(x.vence)}
                    <span style={{ fontSize: '12px', color: COR.texto2 }}>{x.vencida ? ` · há ${-x.dias} dia(s)` : ` · em ${x.dias} dia(s)`}</span>
                  </td>
                  <td style={{ ...celula, textAlign: 'right' }}>
                    {administra && (
                      <button type="button" style={botao(x.vencida ? 'principal' : 'secundario')} onClick={() => abrirCiclo(x.f.id)}>
                        Abrir ciclo de atualização periódica
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default RevisaoPeriodicaPainel;
