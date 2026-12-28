import * as React from 'react';
import { IRevisaoBomArquivada } from '../../services/bom/montadorBom';
import { formatarMoeda } from '../../services/bom/valoresBom';
import { resumoValoresBom } from '../../services/hh/valoresProjeto';
import { COR, FONTE, cartao, formatarData, formatarDataHora } from './arquiteturaComum';

// Revisão anterior do B.O.M. (padrão dos documentos): só consulta, com o
// aviso de revisão obsoleta. O retrato foi guardado pelo fluxo quando a
// revisão foi substituída e nunca é alterado.

const VERMELHO = '#B42318';

const linhaTabela: React.CSSProperties = { padding: '8px 10px', borderBottom: `1px solid ${COR.borda}`, fontSize: '13px' };
const cabTabela: React.CSSProperties = { ...linhaTabela, background: COR.azul, color: '#FFFFFF', fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.03em', textAlign: 'left' };

const Info: React.FC<{ rotulo: string; valor?: React.ReactNode }> = ({ rotulo, valor }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: '11px', fontWeight: 700, color: COR.texto2, textTransform: 'uppercase', letterSpacing: '.03em' }}>{rotulo}</div>
    <div style={{ fontSize: '13.5px', color: COR.azul, marginTop: '2px', overflowWrap: 'anywhere' }}>{valor || '—'}</div>
  </div>
);

const RevisaoObsoletaBom: React.FC<{
  numeroBom: string;
  revisaoAtual: string;
  arquivo: IRevisaoBomArquivada;
  onVoltar: () => void;
}> = ({ numeroBom, revisaoAtual, arquivo, onVoltar }) => {

  const congelado = arquivo.bomEnviado;
  const precos = congelado ? congelado.precos || {} : {};
  const valorItens = congelado ? congelado.valorTotal : 0;
  const resumo = congelado
    ? congelado.resumoValores || resumoValoresBom(valorItens, arquivo.complementosHH)
    : undefined;
  const d = arquivo.demanda;
  const g = arquivo.goNoGo;

  return (
    <div style={{ fontFamily: FONTE }}>

      {/* Aviso de revisão obsoleta (como em Documentos) */}
      <div
        role="alert"
        style={{
          ...cartao, display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap',
          background: '#FDE7E9', borderColor: VERMELHO, color: VERMELHO
        }}
      >
        <div style={{ flex: '1 1 360px' }}>
          <div style={{ fontSize: '15px', fontWeight: 800 }}>⚠ Revisão obsoleta — não utilizar</div>
          <div style={{ fontSize: '13px', marginTop: '3px', color: '#7A271A' }}>
            BOM {numeroBom} <strong>{arquivo.revisao}</strong> foi substituída pela <strong>{arquivo.substituidaPor}</strong> em{' '}
            {formatarDataHora(arquivo.substituidaEm)}{arquivo.etapa ? ` (etapa: ${arquivo.etapa})` : ''}.
            Somente consulta: os dados abaixo são o retrato desta revisão e não podem ser alterados.
          </div>
        </div>
        <button
          type="button"
          onClick={onVoltar}
          style={{ padding: '9px 14px', borderRadius: '8px', border: `1px solid ${VERMELHO}`, background: '#FFFFFF', color: VERMELHO, fontWeight: 700, cursor: 'pointer', fontFamily: FONTE }}
        >
          Ir para a revisão atual ({revisaoAtual}) →
        </button>
      </div>

      {/* Marca d'água de obsoleta sobre o conteúdo */}
      <div style={{ position: 'relative' }}>
        <div
          aria-hidden="true"
          style={{
            position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '72px', fontWeight: 900, color: 'rgba(180,35,24,.07)', transform: 'rotate(-18deg)', userSelect: 'none'
          }}
        >
          OBSOLETA
        </div>

        <div style={cartao}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: COR.azul, marginBottom: '12px' }}>Dados da demanda</div>
          {d ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
              <Info rotulo="Demanda" valor={d.nome} />
              <Info rotulo="Cliente" valor={d.cliente} />
              <Info rotulo="Código CIGAM" valor={d.codigoCigam} />
              <Info rotulo="Município" valor={[d.municipio, d.uf].filter(Boolean).join(' / ')} />
              <Info rotulo="Canal" valor={d.canal} />
              <Info rotulo="Modalidade" valor={d.modalidade} />
              <Info rotulo="Tipo de projeto" valor={d.tipoProjeto} />
              <Info rotulo="Tipo de entrega" valor={d.tipoEntrega} />
              <Info rotulo="Prazo de entrega" valor={d.prazoEntrega ? formatarData(d.prazoEntrega) : ''} />
              <Info rotulo="Oportunidade CRM" valor={d.numeroCrm} />
              <Info rotulo="Soluções" valor={(d.solucoes || []).join(', ')} />
              <Info rotulo="Escopo" valor={d.escopo} />
            </div>
          ) : (
            <div style={{ fontSize: '13px', color: COR.texto2 }}>Sem retrato da demanda nesta revisão.</div>
          )}
        </div>

        <div style={cartao}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: COR.azul, marginBottom: '12px' }}>Matriz Go/No-Go</div>
          {g ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
              <Info rotulo="Decisão" valor={g.decisao} />
              <Info rotulo="Pontuação" valor={`${g.pontuacao} / 100`} />
              <Info rotulo="Avaliador" valor={g.avaliador} />
              <Info rotulo="Data" valor={formatarDataHora(g.data)} />
              <Info rotulo="Parecer" valor={g.parecer} />
            </div>
          ) : (
            <div style={{ fontSize: '13px', color: COR.texto2 }}>Sem análise registrada nesta revisão.</div>
          )}
        </div>

        <div style={cartao}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: COR.azul, marginBottom: '12px' }}>Seleção de kit — pontos</div>
          {arquivo.pontos.length > 0 ? (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={cabTabela}>Ponto</th>
                  <th style={cabTabela}>Kit</th>
                  <th style={{ ...cabTabela, textAlign: 'right' }}>Qtd</th>
                  <th style={{ ...cabTabela, textAlign: 'right' }}>Câm. vídeo</th>
                  <th style={{ ...cabTabela, textAlign: 'right' }}>Câm. OCR</th>
                </tr>
              </thead>
              <tbody>
                {arquivo.pontos.map(p => (
                  <tr key={p.id}>
                    <td style={linhaTabela}>{p.nome}</td>
                    <td style={linhaTabela}>{p.kit || p.tipo}</td>
                    <td style={{ ...linhaTabela, textAlign: 'right' }}>{p.quantidade}</td>
                    <td style={{ ...linhaTabela, textAlign: 'right' }}>{p.camerasVideo}</td>
                    <td style={{ ...linhaTabela, textAlign: 'right' }}>{p.camerasOcr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ fontSize: '13px', color: COR.texto2 }}>Nenhum ponto selecionado nesta revisão.</div>
          )}
        </div>

        <div style={cartao}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: COR.azul, marginBottom: '4px' }}>Itens e valores</div>
          {congelado ? (
            <>
              <div style={{ fontSize: '12px', color: COR.texto2, marginBottom: '10px' }}>
                Lista congelada no envio para aprovação em {formatarDataHora(congelado.em)}{congelado.por ? ` por ${congelado.por}` : ''}.
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={cabTabela}>Código CIGAM</th>
                    <th style={cabTabela}>Descrição</th>
                    <th style={{ ...cabTabela, textAlign: 'right' }}>Qtd</th>
                    <th style={{ ...cabTabela, textAlign: 'right' }}>Valor unit.</th>
                    <th style={{ ...cabTabela, textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {congelado.itens.map((item, i) => {
                    const unit = item.codigo ? precos[item.codigo] : undefined;
                    return (
                      <tr key={`${item.codigo}-${i}`}>
                        <td style={linhaTabela}>{item.codigo || '—'}</td>
                        <td style={linhaTabela}>{item.descricao}</td>
                        <td style={{ ...linhaTabela, textAlign: 'right' }}>{item.quantidade}</td>
                        <td style={{ ...linhaTabela, textAlign: 'right' }}>{unit !== undefined ? formatarMoeda(unit) : 'sem valor'}</td>
                        <td style={{ ...linhaTabela, textAlign: 'right' }}>{unit !== undefined ? formatarMoeda(unit * item.quantidade) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {resumo && (
                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '16px' }}>
                  <thead>
                    <tr>
                      <th style={cabTabela}>Totais do projeto</th>
                      <th style={{ ...cabTabela, textAlign: 'right' }}>Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td style={linhaTabela}>Itens do kit</td><td style={{ ...linhaTabela, textAlign: 'right' }}>{formatarMoeda(resumo.valorItens)}</td></tr>
                    {resumo.areas.map(area => (
                      <tr key={area.chave}><td style={linhaTabela}>{area.nome}</td><td style={{ ...linhaTabela, textAlign: 'right' }}>{formatarMoeda(area.valor)}</td></tr>
                    ))}
                    <tr><td style={linhaTabela}>Integração</td><td style={{ ...linhaTabela, textAlign: 'right' }}>{formatarMoeda(resumo.integracao)}</td></tr>
                    <tr><td style={linhaTabela}>Manutenção</td><td style={{ ...linhaTabela, textAlign: 'right' }}>{formatarMoeda(resumo.manutencao)}</td></tr>
                    <tr style={{ background: '#EEF2F6' }}>
                      <td style={{ ...linhaTabela, fontWeight: 800 }}>Total do projeto</td>
                      <td style={{ ...linhaTabela, textAlign: 'right', fontWeight: 800 }}>{formatarMoeda(resumo.total)}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </>
          ) : (
            <div style={{ fontSize: '13px', color: COR.texto2 }}>
              Esta revisão foi substituída antes do envio para aprovação: não há lista de itens congelada.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RevisaoObsoletaBom;
