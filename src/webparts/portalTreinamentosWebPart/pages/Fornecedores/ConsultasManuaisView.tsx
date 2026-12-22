import * as React from 'react';

import {
  FornecedoresService
} from '../../services/fornecedores/FornecedoresService';

import {
  CONSULTAS_MANUAIS,
  IConsultaFornecedor,
  IFornecedor,
  ROTULO_CONSULTA,
  TEXTO_LEGAL_CONSULTA_CRIMINAL,
  consultaEmAtencao
} from '../../services/fornecedores/modeloFornecedores';

import {
  Aviso,
  COR,
  Selo,
  ajuda,
  botao,
  campo,
  formatarDataHora,
  painel,
  rotulo
} from '../Kits/kitsComum';

// ============================================================
// FORNECEDORES — CONSULTAS MANUAIS (permissão "Executa consultas
// manuais", aba Acessos). Separada das automáticas.
//
// O usuário escolhe a consulta e digita os parâmetros (nada vem do
// QSA). CPF e data de nascimento ficam só no estado deste formulário
// e são limpos depois da consulta: não vão para o histórico, log nem
// mensagem. O plugin confere a permissão de novo e grava o resultado
// com o CPF mascarado; o PDF vai para a subpasta restrita no SharePoint.
// ============================================================

const ConsultasManuaisView: React.FC<{
  servico: FornecedoresService;
  fornecedor: IFornecedor;
  // Consultas restritas já registradas para o fornecedor.
  registradas: IConsultaFornecedor[];
  aoConsultar: (aviso: string) => Promise<void>;
}> = ({ servico, fornecedor, registradas, aoConsultar }) => {

  const [codigo, setCodigo] = React.useState(CONSULTAS_MANUAIS[0].codigo);
  const [valores, setValores] = React.useState<Record<string, string>>({});
  const [consultando, setConsultando] = React.useState(false);
  const [erro, setErro] = React.useState('');
  const [avisos, setAvisos] = React.useState<string[]>([]);

  const definicao = CONSULTAS_MANUAIS.filter(c => c.codigo === codigo)[0] || CONSULTAS_MANUAIS[0];
  const completo = definicao.parametros.every(p => (valores[p.chave] || '').trim().length > 0);

  const consultar = async (): Promise<void> => {
    setConsultando(true);
    setErro('');
    setAvisos([]);
    try {
      const r = await servico.consultaManual(fornecedor, definicao.codigo, valores);
      // Os dados digitados não ficam na tela depois da consulta.
      setValores({});
      if (!r.ok) {
        setErro(r.mensagem);
      }
      setAvisos(r.avisos);
      await aoConsultar(r.ok ? `${definicao.rotulo}: ${r.resultado}.` : '');
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setConsultando(false);
    }
  };

  return (
    <div style={{ ...painel, marginTop: '18px', borderTop: `4px solid ${COR.indigo}` }}>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
        <div style={{ fontSize: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em' }}>Consultas manuais</div>
        <Selo tom="indigo">restrito</Selo>
      </div>
      <Aviso tipo="alerta">{TEXTO_LEGAL_CONSULTA_CRIMINAL}</Aviso>
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      {avisos.map(a => <Aviso key={a} tipo="info">{a}</Aviso>)}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px 14px', marginTop: '8px' }}>
        <div>
          <label style={rotulo} htmlFor="cm-consulta">Consulta</label>
          <select id="cm-consulta" style={campo} value={codigo} disabled={consultando}
            onChange={e => { setCodigo(e.target.value); setValores({}); }}>
            {CONSULTAS_MANUAIS.map(c => <option key={c.codigo} value={c.codigo}>{c.rotulo}</option>)}
          </select>
        </div>
        {definicao.parametros.map(p => (
          <div key={p.chave}>
            <label style={rotulo} htmlFor={`cm-${p.chave}`}>{p.rotulo}</label>
            <input
              id={`cm-${p.chave}`}
              style={campo}
              type={p.tipo === 'data' ? 'date' : 'text'}
              inputMode={p.tipo === 'cpf' ? 'numeric' : undefined}
              autoComplete="off"
              maxLength={p.tipo === 'cpf' ? 14 : 200}
              disabled={consultando}
              value={valores[p.chave] || ''}
              onChange={e => { const v = e.target.value; setValores(atual => ({ ...atual, [p.chave]: v })); }}
            />
            {p.ajuda && <div style={ajuda}>{p.ajuda}</div>}
          </div>
        ))}
      </div>
      <div style={{ marginTop: '10px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" style={botao('principal', consultando || !completo)} disabled={consultando || !completo}
          onClick={() => { consultar().catch(() => undefined); }}>
          {consultando ? 'Consultando… (até 1 minuto)' : 'Consultar'}
        </button>
        <span style={{ fontSize: '12.5px', color: COR.texto2 }}>Cobrada pela Infosimples, inclusive quando não emite.</span>
      </div>

      <div style={{ marginTop: '14px' }}>
        {registradas.length === 0 && <div style={{ fontSize: '13px', color: COR.texto2 }}>Nenhuma consulta manual registrada para este fornecedor.</div>}
        {registradas.length > 0 && (
          <div style={{ display: 'grid', gap: '8px' }}>
            {registradas.map(c => (
              <div key={c.id} style={{ padding: '10px 12px', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '8px', borderLeft: `4px solid ${consultaEmAtencao(c.resultado) ? COR.indigo : COR.ciano}` }}>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <strong>{ROTULO_CONSULTA[c.tipo] || c.tipo}</strong>
                  <Selo tom={consultaEmAtencao(c.resultado) ? 'indigo' : 'ciano'}>{c.resultado}</Selo>
                  <span style={{ fontSize: '12.5px', color: COR.texto2 }}>{formatarDataHora(c.quando)} · {c.executadoPor || '—'}</span>
                </div>
                {c.resumo && <div style={{ fontSize: '13.5px', marginTop: '6px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.5 }}>{c.resumo}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ConsultasManuaisView;
