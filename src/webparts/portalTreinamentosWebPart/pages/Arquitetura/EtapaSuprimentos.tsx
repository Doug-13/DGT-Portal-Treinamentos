import * as React from 'react';
import RodapeAcoes from './RodapeAcoes';

import { COR, botao, cartao, campo, formatarDataHora } from './arquiteturaComum';

import { IItemBom, ISelecaoKit } from '../../services/bom/montadorBom';
import { IDadosAlteracaoItem, ModalAlterarItem } from './AlteracoesItensKit';
import { IconeKit } from './IconesKit';
import { MapaPrecos, valorDoItem } from '../../services/bom/valoresBom';
import { resultadoConsolidado } from '../../services/bom/partesTipoProjeto';
import {
  IDiferencasSuprimentos,
  diferencasSuprimentos,
  pontosComItem,
  precoNegociado
} from '../../services/bom/negociacaoSuprimentos';

// ============================================================
// NEGOCIAÇÃO COM SUPRIMENTOS (aba Seleção de kit)
//
//   • modo "negociar" (Suprimentos, etapa atual): informa o preço
//     negociado de cada código; as trocas de produto são feitas por ponto
//     na Seleção de kit logo abaixo. "Concluir negociação" grava e avança:
//     com alterações vai para a Arquitetura aprovar; sem, segue ao HH.
//   • modo "aprovar" (Arquitetura): mostra o que mudou desde o último
//     kit aprovado; aprova ou devolve pelo painel do fluxo, no topo.
//   • modo "consulta": depois, só leitura.
// O preço do CIGAM não é substituído: os dois aparecem lado a lado.
// ============================================================

export type ModoSuprimentos = 'negociar' | 'aprovar' | 'consulta';

export interface IEtapaSuprimentosProps {
  selecao?: ISelecaoKit;
  tipos: string[];
  precos?: MapaPrecos;
  modo: ModoSuprimentos;
  salvando: boolean;
  // Trocas de produto ainda não salvas na Seleção de kit abaixo.
  trocasNaoSalvas?: boolean;
  onSalvar?: (valores: Record<string, number | undefined>) => Promise<void>;
  onConcluir?: (valores: Record<string, number | undefined>) => Promise<void>;
  // Botão ⇄ de cada linha: trocar/cancelar o item em todos os pontos onde
  // ele aparece, ou alterar o valor negociado (gravados na hora).
  onAlterarItem?: (item: IItemBom, dados: IDadosAlteracaoItem) => Promise<void>;
  onAlterarValor?: (codigo: string, valor: number | undefined, motivo: string) => Promise<void>;
  usuarioNome?: string;
  // Etapa Suprimentos aberta só para consulta: por quê.
  avisoSomenteLeitura?: string;
}

interface ILinhaNegociacao {
  item: IItemBom;
  codigo: string;
  descricao: string;
  quantidade: number;
  porTipo: Record<string, number>;
  cigam?: number;
}

const moeda = (v?: number): string =>
  v === undefined ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const lerNumero = (texto: string): number | undefined => {
  const limpo = texto.trim().replace(/\s/g, '').replace(/^R\$/, '');
  if (!limpo) {
    return undefined;
  }
  const normalizado = limpo.indexOf(',') >= 0 ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const valor = Number(normalizado);
  return Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) / 100 : undefined;
};

const textoDoValor = (valor?: number): string =>
  valor === undefined ? '' : valor.toFixed(2).replace('.', ',');

const EtapaSuprimentos: React.FC<IEtapaSuprimentosProps> = ({
  selecao, tipos, precos, modo, salvando, trocasNaoSalvas = false, onSalvar, onConcluir,
  onAlterarItem, onAlterarValor, usuarioNome, avisoSomenteLeitura
}) => {

  const [alterando, setAlterando] = React.useState<ILinhaNegociacao | undefined>(undefined);

  const variosTipos = tipos.length > 1;

  // Itens atuais por código (todos os tipos de projeto).
  const linhas: ILinhaNegociacao[] = React.useMemo(() => {
    const consolidado = resultadoConsolidado(selecao, tipos);
    const mapa: Record<string, ILinhaNegociacao> = {};
    (consolidado ? consolidado.itens : []).forEach(item => {
      if (!item.codigo || item.pendente) {
        return;
      }
      const linha = mapa[item.codigo] || (mapa[item.codigo] = {
        item,
        codigo: item.codigo, descricao: item.descricao, quantidade: 0, porTipo: {}, cigam: valorDoItem(precos, item.codigo)
      });
      linha.quantidade += item.quantidade;
      const tipo = item.tipoProjeto || '';
      linha.porTipo[tipo] = (linha.porTipo[tipo] || 0) + item.quantidade;
    });
    return Object.keys(mapa).map(codigo => mapa[codigo]).sort((a, b) => a.descricao.localeCompare(b.descricao));
  }, [selecao, tipos.join('|'), precos]);

  // Preços digitados (texto, como o usuário escreve).
  const [textos, setTextos] = React.useState<Record<string, string>>({});
  const [alterado, setAlterado] = React.useState(false);
  React.useEffect(() => {
    const iniciais: Record<string, string> = {};
    linhas.forEach(linha => { iniciais[linha.codigo] = textoDoValor(precoNegociado(selecao, linha.codigo)); });
    setTextos(iniciais);
    setAlterado(false);
  }, [selecao]);

  const valores = (): Record<string, number | undefined> => {
    const resultado: Record<string, number | undefined> = {};
    linhas.forEach(linha => { resultado[linha.codigo] = lerNumero(textos[linha.codigo] || ''); });
    return resultado;
  };

  const invalidos = linhas.filter(linha => (textos[linha.codigo] || '').trim() && lerNumero(textos[linha.codigo] || '') === undefined);

  const totalCigam = linhas.reduce((t, l) => t + (l.cigam || 0) * l.quantidade, 0);
  const totalNegociado = linhas.reduce((t, l) => {
    const negociado = lerNumero(textos[l.codigo] || '');
    return t + (negociado !== undefined ? negociado : (l.cigam || 0)) * l.quantidade;
  }, 0);
  const negociados = linhas.filter(l => lerNumero(textos[l.codigo] || '') !== undefined).length;

  const diferencas: IDiferencasSuprimentos = diferencasSuprimentos(selecao, tipos);
  const referencia = selecao && selecao.negociacao ? selecao.negociacao.referencia : undefined;
  const editavel = modo === 'negociar';

  const th: React.CSSProperties = { padding: '9px 10px', background: COR.azul, color: '#FFFFFF', fontSize: '11.5px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.04em', textAlign: 'left', whiteSpace: 'nowrap' };
  const td: React.CSSProperties = { padding: '8px 10px', borderBottom: `1px solid ${COR.borda}`, fontSize: '13px', color: COR.azul, verticalAlign: 'top' };
  const num: React.CSSProperties = { ...td, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' };
  const titulo: React.CSSProperties = { margin: '0 0 6px', color: COR.azul, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' };

  return (
    <>
      {/* O que mudou desde o último kit aprovado pela Arquitetura */}
      <div style={{ ...cartao, borderColor: diferencas.alterou ? '#F5C26B' : COR.borda, background: diferencas.alterou ? '#FFFBF2' : '#FFFFFF' }}>
        <h3 style={titulo}>
          {modo === 'aprovar' ? 'Alterações do Suprimentos para aprovar' : 'Alterações em relação ao kit aprovado'}
          {referencia && (
            <span style={{ fontSize: '12px', fontWeight: 400, color: COR.texto2 }}>
              referência: aprovada por {referencia.por || '—'} em {formatarDataHora(referencia.em)}
            </span>
          )}
        </h3>
        {!diferencas.alterou && (
          <p style={{ margin: 0, fontSize: '13px', color: COR.texto2 }}>
            Nenhuma alteração até agora. {editavel ? 'Concluindo assim, o B.O.M. segue direto para o Cálculo de HH.' : ''}
          </p>
        )}
        {diferencas.alterou && (
          <>
            <p style={{ margin: '0 0 10px', fontSize: '13px', color: '#8A5A00' }}>
              {editavel
                ? 'Com estas alterações, ao concluir, o B.O.M. vai para a Arquitetura aprovar. Se ela não aprovar, volta para o Suprimentos.'
                : 'Aprove ou devolva ao Suprimentos pelo painel do fluxo, no topo da página (devolver exige comentário).'}
            </p>
            {diferencas.itens.length > 0 && (
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '12px' }}>
                <thead><tr>{[variosTipos ? 'Tipo de projeto' : '', 'Código', 'Item', 'Antes', 'Agora'].filter(Boolean).map((t, i, lista) => <th key={t} style={{ ...th, textAlign: i >= lista.length - 2 ? 'right' : 'left' }}>{t}</th>)}</tr></thead>
                <tbody>
                  {diferencas.itens.map(item => (
                    <tr key={`${item.tipo}|${item.codigo}`}>
                      {variosTipos && <td style={td}>{item.tipo}</td>}
                      <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{item.codigo}</td>
                      <td style={td}>
                        {item.descricao}
                        <div style={{ fontSize: '11.5px', color: item.antes === 0 ? '#107C10' : item.depois === 0 ? '#B42318' : COR.texto2 }}>
                          {item.antes === 0 ? 'incluído' : item.depois === 0 ? 'retirado' : 'quantidade alterada'}
                        </div>
                      </td>
                      <td style={num}>{item.antes}</td>
                      <td style={{ ...num, fontWeight: 700 }}>{item.depois}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {diferencas.precos.length > 0 && (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr>{['Código', 'Item', 'Negociado antes', 'Negociado agora'].map((t, i) => <th key={t} style={{ ...th, textAlign: i >= 2 ? 'right' : 'left' }}>{t}</th>)}</tr></thead>
                <tbody>
                  {diferencas.precos.map(preco => (
                    <tr key={preco.codigo}>
                      <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{preco.codigo}</td>
                      <td style={td}>{preco.descricao}</td>
                      <td style={num}>{moeda(preco.antes)}</td>
                      <td style={{ ...num, fontWeight: 700 }}>{moeda(preco.depois)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>

      {/* Preços: CIGAM × negociado */}
      <div style={{ ...cartao, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 18px 8px' }}>
          {avisoSomenteLeitura && (
            <div role="note" style={{ marginBottom: '10px', padding: '8px 12px', borderRadius: '8px', background: '#FFF4E5', border: '1px solid #F5D7A8', color: '#7C2D12', fontSize: '12.5px' }}>
              {avisoSomenteLeitura}
            </div>
          )}
          <h3 style={titulo}>
            Negociação de valores
            <span style={{ fontSize: '12.5px', fontWeight: 400, color: COR.texto2 }}>
              {linhas.length} códigos · {negociados} com preço negociado
            </span>
          </h3>
          <p style={{ margin: 0, fontSize: '12.5px', color: COR.texto2 }}>
            {editavel
              ? 'Informe o preço unitário negociado (vazio = sem negociação) ou use o botão ⇄ da linha para trocar o item por outro ou alterar o valor — a troca vale para todos os pontos onde o item aparece (nesta etapa o item não pode ser cancelado). O preço do CIGAM continua registrado e é o usado nos cálculos; os dois aparecem lado a lado. Para trocar só em um ponto, use a aba "Ver detalhes".'
              : 'Preço do CIGAM e preço negociado pelo Suprimentos, lado a lado. Os cálculos do B.O.M. usam o preço do CIGAM.'}
          </p>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '860px' }}>
            <thead>
              <tr>
                {['Código CIGAM', 'Descrição', 'Qtd.', 'Preço CIGAM', 'Preço negociado', 'Diferença', 'Total CIGAM', 'Total negociado'].map((t, i) => <th key={t} style={{ ...th, textAlign: i >= 2 ? 'right' : 'left' }}>{t}</th>)}
                {editavel && <th style={{ ...th, textAlign: 'center' }} aria-label="Ações">Ações</th>}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => {
                const negociado = lerNumero(textos[l.codigo] || '');
                const diferenca = negociado !== undefined && l.cigam ? (negociado - l.cigam) / l.cigam * 100 : undefined;
                const invalido = invalidos.indexOf(l) >= 0;
                return (
                  <tr key={l.codigo} style={{ background: i % 2 ? COR.fundo : '#FFFFFF' }}>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{l.codigo}</td>
                    <td style={td}>
                      {l.descricao}
                      {variosTipos && (
                        <div style={{ fontSize: '11.5px', color: COR.texto2 }}>
                          {Object.keys(l.porTipo).map(tipo => `${tipo || '—'}: ${l.porTipo[tipo]}`).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td style={{ ...num, fontWeight: 700 }}>{l.quantidade}</td>
                    <td style={num}>{l.cigam !== undefined ? moeda(l.cigam) : <span style={{ color: '#B45309' }}>sem preço</span>}</td>
                    <td style={{ ...num, width: '150px' }}>
                      {editavel
                        ? (
                          <input
                            aria-label={`Preço negociado de ${l.descricao}`}
                            inputMode="decimal"
                            placeholder="—"
                            value={textos[l.codigo] || ''}
                            onChange={evento => { const valor = evento.target.value; setTextos(atual => ({ ...atual, [l.codigo]: valor })); setAlterado(true); }}
                            style={{ ...campo, textAlign: 'right', padding: '6px 8px', borderColor: invalido ? '#B42318' : COR.borda }}
                          />
                        )
                        : <strong>{moeda(negociado)}</strong>}
                    </td>
                    <td style={{ ...num, color: diferenca === undefined ? COR.texto2 : diferenca < 0 ? '#107C10' : diferenca > 0 ? '#B42318' : COR.azul }}>
                      {diferenca === undefined ? '—' : `${diferenca > 0 ? '+' : ''}${diferenca.toFixed(1).replace('.', ',')}%`}
                    </td>
                    <td style={num}>{l.cigam !== undefined ? moeda(l.cigam * l.quantidade) : '—'}</td>
                    <td style={{ ...num, fontWeight: negociado !== undefined ? 700 : 400 }}>
                      {negociado !== undefined ? moeda(negociado * l.quantidade) : (l.cigam !== undefined ? moeda(l.cigam * l.quantidade) : '—')}
                    </td>
                    {editavel && (
                      <td style={{ ...td, textAlign: 'center' }}>
                        <button
                          type="button"
                          title="Trocar item ou alterar valor"
                          aria-label={`Trocar item ou alterar valor de ${l.descricao}`}
                          disabled={salvando}
                          onClick={() => setAlterando(l)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '30px', height: '30px', borderRadius: '7px',
                            border: `1px solid ${COR.borda}`, background: '#FFFFFF', color: COR.indigo, cursor: salvando ? 'not-allowed' : 'pointer'
                          }}
                        >
                          <IconeKit nome="trocar" tamanho={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6} style={{ ...td, fontWeight: 700, background: '#EDF0F5', borderTop: `2px solid ${COR.azul}` }}>
                  Totais {totalCigam > 0 && totalNegociado !== totalCigam ? `· diferença ${moeda(totalNegociado - totalCigam)} (${((totalNegociado - totalCigam) / totalCigam * 100).toFixed(1).replace('.', ',')}%)` : ''}
                  <div style={{ fontSize: '11.5px', fontWeight: 400, color: COR.texto2 }}>Total negociado: códigos sem preço negociado entram pelo preço do CIGAM.</div>
                </td>
                <td style={{ ...num, fontWeight: 800, background: '#EDF0F5', borderTop: `2px solid ${COR.azul}` }}>{moeda(totalCigam)}</td>
                <td style={{ ...num, fontWeight: 800, background: '#EDF0F5', borderTop: `2px solid ${COR.azul}` }}>{moeda(totalNegociado)}</td>
                {editavel && <td style={{ ...td, background: '#EDF0F5', borderTop: `2px solid ${COR.azul}` }} />}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {alterando && (() => {
        // Onde o item aparece: troca/cancelamento vale para todos esses pontos.
        const pontos = pontosComItem(selecao, tipos, alterando.item);
        const primeiro = pontos[0];
        const nomes = pontos.map(p => (variosTipos && p.tipo ? `${p.tipo} · ${p.nomePonto}` : p.nomePonto));
        return (
          <ModalAlterarItem
            item={{ ...alterando.item, quantidade: alterando.quantidade }}
            nomePonto={pontos.length === 0 ? 'projeto inteiro' : pontos.length === 1 ? nomes[0] : `${pontos.length} pontos (${nomes.slice(0, 3).join(', ')}${nomes.length > 3 ? '…' : ''})`}
            quantidadePorPonto={primeiro ? primeiro.quantidadePorPonto : alterando.quantidade}
            pontosIguais={primeiro && pontos.length === 1 ? primeiro.pontosIguais : 1}
            usuarioNome={usuarioNome}
            somenteValor={pontos.length === 0}
            negociacao={{
              cigamDe: codigo => valorDoItem(precos, codigo),
              negociadoDe: codigo => precoNegociado(selecao, codigo),
              onAlterarValor: (codigo, valor, motivo) => {
                setAlterando(undefined);
                if (onAlterarValor) {
                  onAlterarValor(codigo, valor, motivo).catch(() => undefined);
                }
              }
            }}
            onConfirmar={dados => {
              const linha = alterando;
              setAlterando(undefined);
              if (onAlterarItem) {
                onAlterarItem(linha.item, dados).catch(() => undefined);
              }
            }}
            onFechar={() => setAlterando(undefined)}
          />
        );
      })()}

      {editavel && (
        <div style={{ ...cartao, display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12.5px', color: COR.texto2 }}>
            {invalidos.length > 0 && <span style={{ color: '#B42318', fontWeight: 700 }}>{invalidos.length} preço(s) inválido(s) · </span>}
            {alterado && <span style={{ color: '#B45309', fontWeight: 700 }}>preços não salvos · </span>}
            {trocasNaoSalvas && <span style={{ color: '#B45309', fontWeight: 700 }}>trocas de produto não salvas em Ver detalhes · </span>}
            {diferencas.alterou ? 'Com alterações: vai para a Arquitetura aprovar.' : 'Sem alterações: segue para o Cálculo de HH.'}
          </span>
          <RodapeAcoes>
            <button type="button" style={botao('secundario', salvando || invalidos.length > 0)} disabled={salvando || invalidos.length > 0}
              onClick={() => { if (onSalvar) { onSalvar(valores()).then(() => setAlterado(false)).catch(() => undefined); } }}>
              Salvar preços
            </button>
            <button type="button" style={botao('principal', salvando || invalidos.length > 0 || trocasNaoSalvas)} disabled={salvando || invalidos.length > 0 || trocasNaoSalvas}
              title={trocasNaoSalvas ? 'Salve as trocas de produto na aba Ver detalhes antes de concluir' : undefined}
              onClick={() => { if (onConcluir) { onConcluir(valores()).catch(() => undefined); } }}>
              Concluir negociação →
            </button>
          </RodapeAcoes>
        </div>
      )}
    </>
  );
};

export default EtapaSuprimentos;
