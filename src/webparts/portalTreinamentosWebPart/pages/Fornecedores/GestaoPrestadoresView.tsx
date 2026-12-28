import * as React from 'react';

import {
  FornecedoresService
} from '../../services/fornecedores/FornecedoresService';

import {
  IFornecedor,
  ITipoDocumentoFornecedor
} from '../../services/fornecedores/modeloFornecedores';

import {
  FaixaPrestador,
  FILTROS_DIAS_PRESTADOR,
  IItemGestaoPrestador,
  agruparPorEmpresa,
  filtrarItensGestao,
  montarItensGestao,
  ordenarPorVencimento,
  tiposNosItens
} from '../../services/fornecedores/gestaoPrestadores';

import {
  exportarPrestadoresExcel
} from '../../utils/exportarPrestadoresExcel';

import {
  Aviso,
  COR,
  ajuda,
  botao,
  campo,
  celula,
  celulaCabecalho,
  rotulo
} from '../Kits/kitsComum';

// ============================================================
// FORNECEDORES — GESTÃO DE PRESTADORES TERCEIROS
//
// Técnico de segurança e Suprimentos (permissão "Gerencia prestadores
// terceiros" ou administrador do módulo): vigências de todos os
// prestadores de uma vez, como na planilha que ele usava.
//   • Por empresa: fornecedor → prestadores → documentos.
//   • Lista corrida: todos os documentos por vencimento, com filtros.
// Cores: vencido/faltando (vermelho), vence em até 30 dias (amarelo),
// em dia (verde). NUNCA mostra CPF (o serviço nem lê a coluna).
// ============================================================

const CORES: Record<FaixaPrestador, { cor: string; fundo: string; rotulo: string }> = {
  vencido: { cor: '#A4262C', fundo: '#FDE7E9', rotulo: 'Vencido / faltando' },
  atencao: { cor: '#8A6100', fundo: '#FFF4CE', rotulo: 'Vence em até 30 dias' },
  ok: { cor: '#107C10', fundo: '#DFF6DD', rotulo: 'Em dia' }
};

const dataBr = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
};

const Faixa: React.FC<{ faixa: FaixaPrestador; texto: string }> = ({ faixa, texto }) => (
  <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: 600, color: CORES[faixa].cor, background: CORES[faixa].fundo, whiteSpace: 'nowrap' }}>
    {texto}
  </span>
);

const TabelaItens: React.FC<{ itens: IItemGestaoPrestador[]; mostrarPrestador: boolean; abrir?: (fornecedorId: string) => void }> = ({ itens, mostrarPrestador, abrir }) => (
  <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '8px' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
      <thead>
        <tr>
          {mostrarPrestador && <th style={celulaCabecalho}>Fornecedor</th>}
          {mostrarPrestador && <th style={celulaCabecalho}>Prestador</th>}
          <th style={celulaCabecalho}>Tipo / norma</th>
          <th style={celulaCabecalho}>Emissão</th>
          <th style={celulaCabecalho}>Vencimento</th>
          <th style={celulaCabecalho}>Situação</th>
        </tr>
      </thead>
      <tbody>
        {itens.map((i, n) => (
          <tr key={`${i.prestadorId}-${i.tipo}-${i.norma}-${n}`} style={{ background: CORES[i.faixa].fundo }}>
            {mostrarPrestador && (
              <td style={celula}>
                {abrir
                  ? <button type="button" onClick={() => abrir(i.fornecedorId)} style={{ border: 0, background: 'none', padding: 0, color: COR.azul, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', fontSize: 'inherit', textDecoration: 'underline' }}>{i.fornecedorNome}</button>
                  : i.fornecedorNome}
              </td>
            )}
            {mostrarPrestador && <td style={celula}>{i.prestadorNome}</td>}
            <td style={celula}>
              {i.arquivoUrl ? <a href={i.arquivoUrl} target="_blank" rel="noopener noreferrer" style={{ color: COR.azul }}>{i.norma || i.tipo}</a> : (i.norma || i.tipo)}
              {i.obrigatorio && <span style={{ fontSize: '11.5px', color: COR.texto2 }}> · obrigatório</span>}
            </td>
            <td style={celula}>{dataBr(i.emissao)}</td>
            <td style={celula}>{dataBr(i.vencimento)}</td>
            <td style={celula}><Faixa faixa={i.faixa} texto={i.situacao} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

type Visao = 'empresa' | 'lista';

const GestaoPrestadoresView: React.FC<{
  servico: FornecedoresService;
  fornecedores: IFornecedor[];
  tiposColaborador: ITipoDocumentoFornecedor[];
  abrir: (fornecedorId: string) => void;
}> = ({ servico, fornecedores, tiposColaborador, abrir }) => {

  const [itens, setItens] = React.useState<IItemGestaoPrestador[] | undefined>(undefined);
  const [disponivel, setDisponivel] = React.useState(true);
  const [erro, setErro] = React.useState('');
  const [visao, setVisao] = React.useState<Visao>('empresa');
  const [abertos, setAbertos] = React.useState<string[]>([]);
  const [exportando, setExportando] = React.useState(false);

  const [dias, setDias] = React.useState('');
  const [soVencidos, setSoVencidos] = React.useState(false);
  const [fornecedorId, setFornecedorId] = React.useState('');
  const [tipo, setTipo] = React.useState('');
  const [prestador, setPrestador] = React.useState('');

  const carregar = React.useCallback(async (): Promise<void> => {
    setErro('');
    try {
      const r = await servico.listarGestaoPrestadores();
      setDisponivel(r.disponivel);
      setItens(montarItensGestao(fornecedores, r.prestadores, r.documentos, tiposColaborador));
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      setItens([]);
    }
  }, [servico, fornecedores, tiposColaborador]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  if (!itens) {
    return erro ? <Aviso tipo="alerta">{erro}</Aviso> : <div style={{ padding: '20px', color: COR.texto2 }}>Carregando prestadores terceiros…</div>;
  }
  if (!disponivel) {
    return <Aviso tipo="info">As tabelas de prestadores terceiros ainda não existem no Dataverse (rode scripts/dataverse/criar-tabelas-fornecedores.ps1).</Aviso>;
  }

  const filtrados = ordenarPorVencimento(filtrarItensGestao(itens, {
    venceEmDias: dias ? Number(dias) : undefined,
    soVencidos,
    fornecedorId,
    tipo,
    prestador
  }));
  const grupos = agruparPorEmpresa(filtrados);
  const fornecedoresComPrestador = agruparPorEmpresa(itens).map(g => ({ id: g.fornecedorId, nome: g.fornecedorNome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const descricaoFiltros = [
    dias ? `vence em até ${dias} dias` : '',
    soVencidos ? 'só vencidos/faltando' : '',
    fornecedorId ? `fornecedor: ${(fornecedoresComPrestador.filter(f => f.id === fornecedorId)[0] || { nome: '' }).nome}` : '',
    tipo ? `tipo/norma: ${tipo}` : '',
    prestador.trim() ? `prestador contém "${prestador.trim()}"` : ''
  ].filter(Boolean).join(' · ');

  const exportar = async (): Promise<void> => {
    setExportando(true);
    try {
      await exportarPrestadoresExcel(filtrados, descricaoFiltros);
    } catch (e) {
      setErro(`Não foi possível exportar: ${String((e as Error)?.message || e)}`);
    } finally {
      setExportando(false);
    }
  };

  const alternar = (id: string): void =>
    setAbertos(atual => (atual.indexOf(id) >= 0 ? atual.filter(x => x !== id) : atual.concat(id)));

  const totais = {
    vencido: filtrados.filter(i => i.faixa === 'vencido').length,
    atencao: filtrados.filter(i => i.faixa === 'atencao').length,
    ok: filtrados.filter(i => i.faixa === 'ok').length
  };

  return (
    <div>
      <p style={{ ...ajuda, marginTop: 0 }}>
        Documentos de todos os prestadores terceiros ativos dos fornecedores ativos. Obrigatório sem documento aparece como &quot;Faltando&quot;. Sem CPF nesta tela e no Excel.
      </p>
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '12px' }}>
        <div style={{ display: 'flex', gap: '2px' }} role="group" aria-label="Visão">
          {(['empresa', 'lista'] as Visao[]).map(v => (
            <button key={v} type="button" style={botao(visao === v ? 'principal' : 'secundario')} aria-pressed={visao === v} onClick={() => setVisao(v)}>
              {v === 'empresa' ? 'Por empresa' : 'Lista corrida'}
            </button>
          ))}
        </div>
        <div style={{ flex: '0 1 150px' }}>
          <label style={rotulo} htmlFor="prest-dias">Vence em até</label>
          <select id="prest-dias" style={campo} value={dias} onChange={e => setDias(e.target.value)}>
            <option value="">Qualquer data</option>
            {FILTROS_DIAS_PRESTADOR.map(d => <option key={d} value={String(d)}>{d} dias</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 200px' }}>
          <label style={rotulo} htmlFor="prest-forn">Fornecedor</label>
          <select id="prest-forn" style={campo} value={fornecedorId} onChange={e => setFornecedorId(e.target.value)}>
            <option value="">Todos</option>
            {fornecedoresComPrestador.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label style={rotulo} htmlFor="prest-tipo">Tipo / norma</label>
          <select id="prest-tipo" style={campo} value={tipo} onChange={e => setTipo(e.target.value)}>
            <option value="">Todos</option>
            {tiposNosItens(itens).map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label style={rotulo} htmlFor="prest-nome">Prestador</label>
          <input id="prest-nome" style={campo} value={prestador} onChange={e => setPrestador(e.target.value)} placeholder="Nome" />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', minHeight: '36px' }}>
          <input type="checkbox" checked={soVencidos} onChange={e => setSoVencidos(e.target.checked)} /> Só vencidos / faltando
        </label>
        <button type="button" style={botao('secundario', exportando || filtrados.length === 0)} disabled={exportando || filtrados.length === 0}
          onClick={() => { exportar().catch(() => undefined); }}>
          {exportando ? 'Exportando…' : 'Exportar para Excel'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px', fontSize: '13px' }}>
        {(['vencido', 'atencao', 'ok'] as FaixaPrestador[]).map(f => <Faixa key={f} faixa={f} texto={`${CORES[f].rotulo}: ${totais[f]}`} />)}
      </div>

      {filtrados.length === 0 && <Aviso tipo="info">{itens.length === 0 ? 'Nenhum prestador terceiro com documentos cadastrados.' : 'Nenhum documento com esses filtros.'}</Aviso>}

      {filtrados.length > 0 && visao === 'empresa' && (
        <div style={{ border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px', overflow: 'hidden', background: COR.branco }}>
          {grupos.map(g => {
            const aberto = abertos.indexOf(g.fornecedorId) >= 0;
            return (
              <div key={g.fornecedorId} style={{ borderBottom: `1px solid ${COR.cinzaClaro}` }}>
                <button type="button" onClick={() => alternar(g.fornecedorId)} aria-expanded={aberto}
                  style={{ display: 'flex', width: '100%', gap: '10px', alignItems: 'center', padding: '10px 12px', border: 0, borderLeft: `5px solid ${CORES[g.faixa].cor}`, background: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: COR.azul }}>
                  <span style={{ width: '14px' }}>{aberto ? '▾' : '▸'}</span>
                  <span style={{ flex: 1 }}>
                    <strong>{g.fornecedorNome}</strong>
                    <span style={{ fontSize: '12.5px', color: COR.texto2 }}>{g.protocolo ? ` · ${g.protocolo}` : ''} · {g.prestadores.length} prestador(es)</span>
                  </span>
                  {g.vencidos > 0 && <Faixa faixa="vencido" texto={`${g.vencidos} vencido(s)/faltando`} />}
                  {g.atencao > 0 && <Faixa faixa="atencao" texto={`${g.atencao} a vencer`} />}
                  {g.vencidos === 0 && g.atencao === 0 && <Faixa faixa="ok" texto="em dia" />}
                </button>
                {aberto && (
                  <div style={{ padding: '0 12px 12px 36px' }}>
                    <div style={{ textAlign: 'right', margin: '4px 0' }}>
                      <button type="button" style={botao('secundario')} onClick={() => abrir(g.fornecedorId)}>Abrir fornecedor</button>
                    </div>
                    {g.prestadores.map(p => (
                      <div key={p.prestadorId} style={{ marginBottom: '10px' }}>
                        <div style={{ fontWeight: 600, fontSize: '13.5px', margin: '6px 0' }}>
                          <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: CORES[p.faixa].cor, marginRight: '6px' }} />
                          {p.prestadorNome}{p.funcao ? <span style={{ fontWeight: 400, color: COR.texto2 }}> · {p.funcao}</span> : null}
                        </div>
                        <TabelaItens itens={p.itens} mostrarPrestador={false} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {filtrados.length > 0 && visao === 'lista' && (
        <TabelaItens itens={filtrados} mostrarPrestador={true} abrir={abrir} />
      )}
    </div>
  );
};

export default GestaoPrestadoresView;
