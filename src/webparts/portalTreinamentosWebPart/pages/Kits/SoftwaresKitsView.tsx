import * as React from 'react';

import {
  ICatalogoKitsCarregado,
  softwaresDoCatalogo
} from '../../services/bom/KitsService';

import {
  ISoftwareCatalogo,
  ROTULO_SEM_CODIGO,
  agruparSoftwares,
  codigoParaTela,
  faixaPopulacao,
  rotuloStatus,
  softwareSelecionavel,
  temCodigo
} from '../../services/bom/catalogoSoftwares';

import {
  Aviso,
  COR,
  Interruptor,
  Selo,
  ajuda,
  botao,
  celula,
  celulaCabecalho,
  painel
} from './kitsComum';

// ============================================================
// KITS — SOFTWARES BRIDGEFY (GO, com o módulo Ela Segura, e Data)
//
// Só consulta. Mostra o nome comercial, a referência, o código CIGAM e
// a situação de cada item; a descrição do CIGAM (com erros conhecidos)
// fica no detalhe técnico. Sem preço, custo ou margem: o valor fica no
// CIGAM e na planilha de precificação.
//
// Correções (códigos e sufixos devolvidos por Suprimentos) são feitas
// nos dados: no registro da tabela dgt_kititem, ou no seed
// (catalogoSoftwares.ts) enquanto o catálogo não foi importado.
// ============================================================

export interface ISoftwaresKitsViewProps {
  catalogo: ICatalogoKitsCarregado;
}

const COBRANCA: Record<string, string> = { implantacao: 'Implantação', mensalidade: 'Mensalidade' };

const SeloStatus: React.FC<{ software: ISoftwareCatalogo }> = ({ software }) => (
  software.status === 'ok'
    ? <Selo tom="ciano">✓ {rotuloStatus('ok')}</Selo>
    : <Selo tom="indigo" titulo={software.pendencia || rotuloStatus(software.status)}>! {rotuloStatus(software.status)}</Selo>
);

const Detalhe: React.FC<{ rotulo: string; children: React.ReactNode }> = ({ rotulo, children }) => (
  <div style={{ display: 'flex', gap: '10px', fontSize: '13.5px', lineHeight: 1.5 }}>
    <span style={{ minWidth: '170px', color: COR.texto2, fontWeight: 600 }}>{rotulo}</span>
    <span style={{ color: COR.azul, wordBreak: 'break-word' }}>{children}</span>
  </div>
);

const SoftwaresKitsView: React.FC<ISoftwaresKitsViewProps> = ({ catalogo }) => {

  const todos = React.useMemo(() => softwaresDoCatalogo(catalogo), [catalogo]);

  const [solucao, setSolucao] = React.useState<string>('todas');
  const [soPendentes, setSoPendentes] = React.useState(false);
  const [desativados, setDesativados] = React.useState(false);
  const [aberto, setAberto] = React.useState<Record<string, boolean>>({});

  const solucoes = agruparSoftwares(todos)
    .map(g => g.solucao)
    .filter((s, i, lista) => lista.indexOf(s) === i);

  const ativos = todos.filter(s => s.ativo);
  const qtdDesativados = todos.length - ativos.length;
  const comPendencia = ativos.filter(s => s.status !== 'ok').length;
  const semCodigo = ativos.filter(s => !temCodigo(s)).length;

  const visiveis = todos.filter(s =>
    (desativados || s.ativo) &&
    (solucao === 'todas' || s.solucao === solucao) &&
    (!soPendentes || s.status !== 'ok'));

  const grupos = agruparSoftwares(visiveis);

  const chip = (ativo: boolean): React.CSSProperties => ({
    ...botao(ativo ? 'principal' : 'secundario'),
    minHeight: '32px',
    padding: '0 14px',
    borderRadius: '999px'
  });

  const alternar = (chave: string): void =>
    setAberto(atual => ({ ...atual, [chave]: !atual[chave] }));

  return (
    <div>
      <Aviso tipo="info">
        Softwares da suíte Bridgefy com o código CIGAM e a situação de cada item, conforme a planilha de Suprimentos.
        Preço, custo e margem ficam no CIGAM e na planilha de precificação.
        Item sem código aparece como &quot;{ROTULO_SEM_CODIGO}&quot; e não pode ser escolhido em B.O.M. nem em proposta.
      </Aviso>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
        <div role="tablist" aria-label="Filtrar por solução" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {['todas', ...solucoes].map(s => (
            <button key={s} type="button" role="tab" aria-selected={solucao === s} style={chip(solucao === s)} onClick={() => setSolucao(s)}>
              {s === 'todas' ? 'Todas' : s}
            </button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <Interruptor marcado={soPendentes} aoMudar={setSoPendentes} texto="Só com pendência" />
        {qtdDesativados > 0 && <Interruptor marcado={desativados} aoMudar={setDesativados} texto={`Mostrar desativados (${qtdDesativados})`} />}
      </div>

      <div style={{ ...ajuda, marginBottom: '14px' }}>
        {ativos.length} {ativos.length === 1 ? 'item' : 'itens'} · {comPendencia} com pendência · {semCodigo} sem código CIGAM.
        Passe o mouse no selo para ver a pendência, ou abra o detalhe técnico.
      </div>

      {grupos.length === 0 && (
        <div style={{ ...painel, textAlign: 'center', color: COR.texto2 }}>Nenhum software neste filtro.</div>
      )}

      {grupos.map((g, indice) => (
        <section key={`${g.solucao}|${g.modulo}|${g.grupo}`} style={{ marginBottom: '20px' }}>
          {(indice === 0 || grupos[indice - 1].solucao !== g.solucao) && (
            <h3 style={{ margin: '6px 0 10px', fontSize: '18px', color: COR.azul, fontWeight: 700 }}>
              Bridgefy {g.solucao}
            </h3>
          )}
          <div style={{ fontSize: '13px', fontWeight: 700, color: COR.texto2, textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: '6px' }}>
            {g.modulo !== g.solucao ? `${g.modulo} · ` : ''}{g.grupo}
          </div>
          <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
              <thead>
                <tr>
                  <th style={{ ...celulaCabecalho, width: '110px' }}>Referência</th>
                  <th style={celulaCabecalho}>Nome</th>
                  <th style={{ ...celulaCabecalho, width: '230px' }}>Código CIGAM</th>
                  <th style={{ ...celulaCabecalho, width: '230px' }}>Situação</th>
                  <th style={{ ...celulaCabecalho, width: '120px', textAlign: 'right' }}>Detalhe técnico</th>
                </tr>
              </thead>
              <tbody>
                {g.itens.map(s => {
                  const expandido = !!aberto[s.chave];
                  const idDetalhe = `software-detalhe-${s.chave.replace(/[^a-zA-Z0-9-]/g, '-')}`;
                  return (
                    <React.Fragment key={s.chave}>
                      <tr style={{ opacity: s.ativo ? 1 : 0.55 }}>
                        <td style={{ ...celula, whiteSpace: 'nowrap', fontWeight: 600 }}>{s.referencia || '—'}</td>
                        <td style={celula}>
                          {s.nome}
                          {!s.ativo && <> <Selo tom="cinza">desativado</Selo></>}
                          {s.status !== 'ok' && s.pendencia && (
                            <div style={{ fontSize: '12.5px', color: COR.indigo, marginTop: '3px', lineHeight: 1.4 }}>{s.pendencia}</div>
                          )}
                        </td>
                        <td style={{ ...celula, whiteSpace: 'nowrap' }}>
                          {temCodigo(s)
                            ? <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{codigoParaTela(s)}</span>
                            : <Selo tom="indigo" titulo="Não pode ser escolhido em B.O.M. nem em proposta até ter código">! {ROTULO_SEM_CODIGO}</Selo>}
                        </td>
                        <td style={celula}><SeloStatus software={s} /></td>
                        <td style={{ ...celula, textAlign: 'right' }}>
                          <button
                            type="button"
                            style={botao('discreto')}
                            aria-label={`${expandido ? 'Fechar' : 'Abrir'} detalhe técnico de ${s.referencia ? `${s.referencia} — ` : ''}${s.nome}`}
                            aria-expanded={expandido}
                            aria-controls={idDetalhe}
                            onClick={() => alternar(s.chave)}
                          >
                            {expandido ? 'Fechar' : 'Detalhe'}
                          </button>
                        </td>
                      </tr>
                      {expandido && (
                        <tr id={idDetalhe}>
                          <td colSpan={5} style={{ ...celula, background: COR.fundo }}>
                            <div style={{ display: 'grid', gap: '4px' }}>
                              <Detalhe rotulo="Descrição no CIGAM">{s.descricaoCigam || '—'}</Detalhe>
                              <Detalhe rotulo="Código legado">{s.codigoLegado || '—'}</Detalhe>
                              {faixaPopulacao(s) && <Detalhe rotulo="Faixa de população">{faixaPopulacao(s)}</Detalhe>}
                              {s.tipoCobranca && <Detalhe rotulo="Tipo de cobrança">{COBRANCA[s.tipoCobranca] || s.tipoCobranca}</Detalhe>}
                              <Detalhe rotulo="Em B.O.M. e proposta">{softwareSelecionavel(s) ? 'Pode ser escolhido' : 'Não pode ser escolhido (sem código CIGAM ou desativado)'}</Detalhe>
                              {s.pendencia && <Detalhe rotulo="Pendência">{s.pendencia}</Detalhe>}
                              <Detalhe rotulo="Chave interna"><code>{s.chave}</code></Detalhe>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
};

export default SoftwaresKitsView;
