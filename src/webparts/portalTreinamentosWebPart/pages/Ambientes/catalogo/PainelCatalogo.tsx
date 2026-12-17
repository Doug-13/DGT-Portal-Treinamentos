import * as React from 'react';

import {
  IAlertaCatalogo,
  IConfigCatalogo,
  ISaldoItem,
  alertasDoRegistro,
  calcularSaldo,
  formatarData,
  formatarMoeda,
  formatarNumero
} from '../../../services/ambientes/catalogo';

import {
  COR,
  cartao
} from '../../Orcamento/orcamentoComum';

// ============================================================
// PAINEL DO CATÁLOGO NO REGISTRO
//
// Aparece no alto da tela do registro quando o ambiente usa a
// apresentação "catálogo": totais, alertas e a tabela de itens com o
// saldo (quantidade − consumo). Só leitura: os dados são editados nas
// etapas do fluxo, como em qualquer ambiente.
// ============================================================

export interface IPainelCatalogoProps {
  config: IConfigCatalogo;
  valores: Record<string, string>;
  // Linhas visíveis antes de "Ver todos os itens".
  limiteItens?: number;
}

const corAlerta = (nivel: IAlertaCatalogo['nivel']): { cor: string; fundo: string } =>
  nivel === 'erro' ? { cor: '#B42318', fundo: '#FDE7E9' } : { cor: '#8A5A00', fundo: '#FFF4E5' };

export const SeloAlerta: React.FC<{ alerta: IAlertaCatalogo }> = ({ alerta }) => {
  const cores = corAlerta(alerta.nivel);
  return (
    <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: '999px', background: cores.fundo, color: cores.cor, fontSize: '11.5px', fontWeight: 700, whiteSpace: 'nowrap' }}>
      {alerta.nivel === 'erro' ? '⛔ ' : '⚠ '}{alerta.texto}
    </span>
  );
};

export const SITUACAO_SALDO: Record<ISaldoItem['situacao'], { texto: string; cor: string; fundo: string }> = {
  ok: { texto: 'Disponível', cor: '#107C10', fundo: '#E7F6EC' },
  baixo: { texto: 'Saldo baixo', cor: '#8A5A00', fundo: '#FFF4E5' },
  esgotado: { texto: 'Esgotado', cor: '#B42318', fundo: '#FDE7E9' },
  excedido: { texto: 'Acima da quantidade', cor: '#B42318', fundo: '#FDE7E9' }
};

const celula: React.CSSProperties = { padding: '7px 10px', borderTop: `1px solid ${COR.borda}`, fontSize: '12.5px', color: COR.azul, verticalAlign: 'top' };
const celulaNumero: React.CSSProperties = { ...celula, textAlign: 'right', whiteSpace: 'nowrap' };
const cabecalhoCelula: React.CSSProperties = { ...celula, borderTop: 0, fontSize: '11px', fontWeight: 700, color: COR.texto2, background: '#F7F9FB', textTransform: 'uppercase', letterSpacing: '.03em', textAlign: 'left' };

const Indicador: React.FC<{ rotulo: string; valor: string; detalhe?: string; cor?: string }> = (props) => (
  <div style={{ flex: '1 1 150px', border: `1px solid ${COR.borda}`, borderRadius: '10px', padding: '10px 12px', background: '#FFFFFF' }}>
    <div style={{ fontSize: '11.5px', color: COR.texto2, fontWeight: 600 }}>{props.rotulo}</div>
    <div style={{ fontSize: '18px', fontWeight: 700, color: props.cor || COR.azul, marginTop: '2px' }}>{props.valor}</div>
    {props.detalhe && <div style={{ fontSize: '11.5px', color: COR.texto2, marginTop: '1px' }}>{props.detalhe}</div>}
  </div>
);

const PainelCatalogo: React.FC<IPainelCatalogoProps> = (props) => {
  const { config, valores } = props;
  const [todos, setTodos] = React.useState(false);
  const saldo = calcularSaldo(config, valores);
  const alertas = alertasDoRegistro(config, valores, new Date());
  const limite = props.limiteItens || 8;
  const visiveis = todos ? saldo.itens : saldo.itens.slice(0, limite);
  const temNumero = saldo.itens.some(item => !!item.linha.numero);
  const percentual = saldo.valorTotal > 0 ? (saldo.valorSaldo / saldo.valorTotal) * 100 : 0;

  return (
    <div style={{ ...cartao, marginBottom: 0, padding: '14px 16px' }} aria-label="Itens e saldo">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        <Indicador rotulo="Valor total" valor={formatarMoeda(saldo.valorTotal)} detalhe={`${saldo.itens.length} item(ns)`} />
        {config.consumo.campo && (
          <Indicador rotulo={`Usado em ${config.consumo.rotulo.toLowerCase()}`} valor={formatarMoeda(saldo.valorUsado)} detalhe={`${saldo.consumos} lançamento(s)`} />
        )}
        <Indicador
          rotulo="Saldo"
          valor={formatarMoeda(saldo.valorSaldo)}
          detalhe={saldo.valorTotal > 0 ? `${formatarNumero(percentual, 1)}% do total` : undefined}
          cor={saldo.valorTotal > 0 && saldo.valorSaldo <= 0 ? '#B42318' : '#107C10'}
        />
        {config.vigencia.campo && (
          <Indicador rotulo="Fim da vigência" valor={formatarData(valores[config.vigencia.campo]) || '—'} />
        )}
      </div>

      {alertas.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
          {alertas.map(alerta => <SeloAlerta key={alerta.texto} alerta={alerta} />)}
        </div>
      )}

      {saldo.itens.length === 0
        ? <div style={{ fontSize: '12.5px', color: COR.texto2, marginTop: '10px' }}>Nenhum item cadastrado ainda.</div>
        : (
          <div style={{ overflowX: 'auto', marginTop: '10px', border: `1px solid ${COR.borda}`, borderRadius: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '760px' }}>
              <thead>
                <tr>
                  {temNumero && <th style={cabecalhoCelula}>Nº</th>}
                  <th style={cabecalhoCelula}>Item</th>
                  <th style={{ ...cabecalhoCelula, textAlign: 'right' }}>Quantidade</th>
                  {config.consumo.campo && <th style={{ ...cabecalhoCelula, textAlign: 'right' }}>Usada</th>}
                  <th style={{ ...cabecalhoCelula, textAlign: 'right' }}>Saldo</th>
                  <th style={{ ...cabecalhoCelula, textAlign: 'right' }}>Valor unit.</th>
                  <th style={{ ...cabecalhoCelula, textAlign: 'right' }}>Saldo (R$)</th>
                  <th style={cabecalhoCelula}>Situação</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(item => {
                  const situacao = SITUACAO_SALDO[item.situacao];
                  return (
                    <tr key={item.item}>
                      {temNumero && <td style={celula}>{item.linha.numero || ''}</td>}
                      <td style={celula}>{item.item}</td>
                      <td style={celulaNumero}>{formatarNumero(item.quantidade)}</td>
                      {config.consumo.campo && <td style={celulaNumero}>{formatarNumero(item.usada)}</td>}
                      <td style={celulaNumero}>
                        <strong>{formatarNumero(item.saldo)}</strong>
                        <div style={{ height: '4px', background: '#EEF2F6', borderRadius: '2px', marginTop: '3px', minWidth: '50px' }}>
                          <div style={{ width: `${Math.min(100, item.percentualSaldo)}%`, height: '4px', borderRadius: '2px', background: situacao.cor }} />
                        </div>
                      </td>
                      <td style={celulaNumero}>{formatarMoeda(item.valorUnitario)}</td>
                      <td style={celulaNumero}>{formatarMoeda(item.valorSaldo)}</td>
                      <td style={celula}>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', background: situacao.fundo, color: situacao.cor, fontSize: '11.5px', fontWeight: 700, whiteSpace: 'nowrap' }}>{situacao.texto}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {saldo.itens.length > limite && (
              <button
                type="button"
                onClick={() => setTodos(!todos)}
                style={{ width: '100%', border: 0, borderTop: `1px solid ${COR.borda}`, background: '#F7F9FB', padding: '8px', cursor: 'pointer', color: COR.azulAcao, fontWeight: 700, fontSize: '12.5px', fontFamily: 'inherit' }}
              >
                {todos ? 'Mostrar menos' : `Ver todos os itens (${saldo.itens.length})`}
              </button>
            )}
          </div>
        )}
    </div>
  );
};

export default PainelCatalogo;
