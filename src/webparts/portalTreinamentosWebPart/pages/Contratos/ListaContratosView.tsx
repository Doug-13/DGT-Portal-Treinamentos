import * as React from 'react';

import {
  IContrato,
  IContratoOportunidade
} from '../../services/contratos/modeloContratos';

import {
  FaixaContrato,
  ROTULO_FAIXA,
  contratoIndeterminado,
  diasParaTermino,
  faixaDoContrato
} from '../../services/contratos/regrasContratos';

import {
  exportarContratosExcel
} from '../../utils/exportarContratosExcel';

import {
  Aviso,
  COR,
  botao,
  campo,
  celula,
  celulaCabecalho,
  rotulo
} from '../Kits/kitsComum';

import {
  CelulaOportunidade,
  Dias,
  SeloEsfera,
  dataBr,
  oportunidadeAtual,
  textoAviso,
  textoOportunidade
} from './contratosComum';

// ============================================================
// CONTRATOS — LISTA (abas Vencendo e Todos os contratos)
//
// Vencendo: só os contratos da regra (180 dias + vencidos), já
// ordenados pelo término. Todos: todos os ativos sincronizados.
// Filtros: esfera, faixa, unidade, solução e busca por contrato ou
// contratante. Exportar leva exatamente as linhas da tela.
// ============================================================

type FiltroFaixa = '' | FaixaContrato;

const distintos = (valores: string[]): string[] =>
  valores.filter((v, i) => !!v && valores.indexOf(v) === i).sort((a, b) => a.localeCompare(b, 'pt-BR'));

const normalizar = (v: string): string =>
  String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const ListaContratosView: React.FC<{
  contratos: IContrato[];
  oportunidades: IContratoOportunidade[];
  hoje: Date;
  nomeAba: string;
  todos: boolean;          // aba "Todos os contratos" (inclui fora da janela)
  abrir: (c: IContrato) => void;
}> = ({ contratos, oportunidades, hoje, nomeAba, todos, abrir }) => {

  const [esfera, setEsfera] = React.useState('');
  const [faixa, setFaixa] = React.useState<FiltroFaixa>('');
  const [unidade, setUnidade] = React.useState('');
  const [solucao, setSolucao] = React.useState('');
  const [busca, setBusca] = React.useState('');
  const [exportando, setExportando] = React.useState(false);
  const [erro, setErro] = React.useState('');

  const unidades = React.useMemo(() => distintos(contratos.map(c => c.unidade)), [contratos]);
  const solucoes = React.useMemo(() => distintos(contratos.map(c => c.solucao)), [contratos]);

  const termo = normalizar(busca.trim());
  const visiveis = contratos.filter(c => {
    if (esfera && c.esfera !== esfera) {
      return false;
    }
    if (faixa && (contratoIndeterminado(c) ? 'fora' : faixaDoContrato(diasParaTermino(c.dataTermino, hoje))) !== faixa) {
      return false;
    }
    if (unidade && c.unidade !== unidade) {
      return false;
    }
    if (solucao && c.solucao !== solucao) {
      return false;
    }
    if (termo && normalizar(`${c.codigo} ${c.contratanteCodigo} ${c.contratanteNome}`).indexOf(termo) < 0) {
      return false;
    }
    return true;
  });

  const descricaoFiltros = (): string => [
    esfera && `Esfera: ${esfera}`,
    faixa && `Faixa: ${faixa === 'fora' ? 'Fora da janela de 180 dias' : ROTULO_FAIXA[faixa]}`,
    unidade && `Unidade: ${unidade}`,
    solucao && `Solução: ${solucao}`,
    busca.trim() && `Busca: ${busca.trim()}`
  ].filter(Boolean).join(' · ');

  const exportar = (): void => {
    setExportando(true);
    setErro('');
    exportarContratosExcel(
      visiveis.map(c => {
        const op = oportunidadeAtual(c, oportunidades);
        return {
          contrato: c.codigo,
          descricao: c.descricao,
          unidade: c.unidade,
          solucao: c.solucao,
          contratante: [c.contratanteCodigo, c.contratanteNome].filter(Boolean).join(' - '),
          projeto: c.projeto,
          esfera: c.esfera,
          observacao: c.observacao,
          inicio: c.dataInicio,
          termino: c.dataTermino,
          dias: contratoIndeterminado(c) ? undefined : diasParaTermino(c.dataTermino, hoje),
          aviso: textoAviso(c, hoje),
          oportunidade: textoOportunidade(op),
          valorParcela: c.valorParcela
        };
      }),
      nomeAba,
      descricaoFiltros())
      .catch(e => setErro(`Não foi possível exportar: ${String((e as Error)?.message || e)}`))
      .then(() => setExportando(false), () => setExportando(false));
  };

  const limpar = (): void => {
    setEsfera('');
    setFaixa('');
    setUnidade('');
    setSolucao('');
    setBusca('');
  };

  const comFiltro = !!(esfera || faixa || unidade || solucao || busca.trim());

  return (
    <div>
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px 12px', alignItems: 'end', marginBottom: '12px' }}>
        <div>
          <label style={rotulo} htmlFor={`ctr-${nomeAba}-busca`}>Contrato ou contratante</label>
          <input id={`ctr-${nomeAba}-busca`} style={campo} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Código ou nome" />
        </div>
        <div>
          <label style={rotulo} htmlFor={`ctr-${nomeAba}-esfera`}>Esfera</label>
          <select id={`ctr-${nomeAba}-esfera`} style={campo} value={esfera} onChange={e => setEsfera(e.target.value)}>
            <option value="">Todas</option>
            <option value="Público">Público</option>
            <option value="Privado">Privado</option>
            <option value="Sem esfera">Sem esfera</option>
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor={`ctr-${nomeAba}-faixa`}>Faixa</label>
          <select id={`ctr-${nomeAba}-faixa`} style={campo} value={faixa} onChange={e => setFaixa(e.target.value as FiltroFaixa)}>
            <option value="">Todas</option>
            <option value="vencido">{ROTULO_FAIXA.vencido}</option>
            <option value="ate70">{ROTULO_FAIXA.ate70}</option>
            <option value="71a180">{ROTULO_FAIXA['71a180']}</option>
            {todos && <option value="fora">Fora da janela (mais de 180 dias ou indeterminado)</option>}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor={`ctr-${nomeAba}-unidade`}>Unidade</label>
          <select id={`ctr-${nomeAba}-unidade`} style={campo} value={unidade} onChange={e => setUnidade(e.target.value)}>
            <option value="">Todas</option>
            {unidades.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor={`ctr-${nomeAba}-solucao`}>Solução</label>
          <select id={`ctr-${nomeAba}-solucao`} style={campo} value={solucao} onChange={e => setSolucao(e.target.value)}>
            <option value="">Todas</option>
            {solucoes.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {comFiltro && <button type="button" style={botao('discreto')} onClick={limpar}>Limpar filtros</button>}
          <button type="button" style={botao('secundario', exportando || visiveis.length === 0)} disabled={exportando || visiveis.length === 0} onClick={exportar}>
            {exportando ? 'Exportando…' : 'Exportar Excel'}
          </button>
        </div>
      </div>

      <div style={{ fontSize: '13px', color: COR.texto2, marginBottom: '8px' }}>
        {visiveis.length} de {contratos.length} contrato(s){comFiltro ? ' com estes filtros' : ''}.
      </div>

      {visiveis.length === 0
        ? <Aviso tipo="info">{contratos.length === 0 ? (todos ? 'Nenhum contrato ativo sincronizado.' : 'Nenhum contrato vencendo em até 180 dias.') : 'Nenhum contrato com estes filtros.'}</Aviso>
        : (
          <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
              <thead>
                <tr>
                  <th style={celulaCabecalho}>Contrato</th>
                  <th style={celulaCabecalho}>Solução</th>
                  <th style={celulaCabecalho}>Contratante</th>
                  <th style={celulaCabecalho}>Projeto</th>
                  <th style={celulaCabecalho}>Esfera</th>
                  <th style={celulaCabecalho}>Observação</th>
                  <th style={celulaCabecalho}>Início</th>
                  <th style={celulaCabecalho}>Término</th>
                  <th style={celulaCabecalho}>Dias</th>
                  <th style={celulaCabecalho}>Aviso</th>
                  <th style={celulaCabecalho}>Oportunidade</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(c => (
                  <tr key={c.id}>
                    <td style={{ ...celula, whiteSpace: 'nowrap' }}>
                      <button type="button" onClick={() => abrir(c)} style={{ ...botao('discreto'), padding: 0, minHeight: 0, textDecoration: 'underline', fontSize: '14px' }} title="Abrir o detalhe">
                        {c.codigo}
                      </button>
                    </td>
                    <td style={celula}>{c.solucao || '—'}</td>
                    <td style={celula}>
                      <div style={{ fontWeight: 600 }}>{c.contratanteNome || '—'}</div>
                      {c.contratanteCodigo && <div style={{ fontSize: '12px', color: COR.texto2 }}>{c.contratanteCodigo}{c.municipio ? ` · ${c.municipio}${c.uf ? `/${c.uf}` : ''}` : ''}</div>}
                    </td>
                    <td style={celula}>{c.projeto || '—'}</td>
                    <td style={celula}><SeloEsfera contrato={c} /></td>
                    <td style={{ ...celula, maxWidth: '260px' }}>
                      <div title={c.observacao} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.observacao || '—'}</div>
                    </td>
                    <td style={{ ...celula, whiteSpace: 'nowrap' }}>{dataBr(c.dataInicio)}</td>
                    <td style={{ ...celula, whiteSpace: 'nowrap' }}>{dataBr(c.dataTermino)}</td>
                    <td style={celula}><Dias contrato={c} hoje={hoje} /></td>
                    <td style={{ ...celula, whiteSpace: 'nowrap', fontSize: '13px' }}>{textoAviso(c, hoje)}</td>
                    <td style={celula}><CelulaOportunidade oportunidade={oportunidadeAtual(c, oportunidades)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
};

export default ListaContratosView;
