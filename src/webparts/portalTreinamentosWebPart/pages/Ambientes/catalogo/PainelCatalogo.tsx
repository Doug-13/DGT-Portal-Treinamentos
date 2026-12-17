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
  ICardCatalogo,
  calcularCardsCatalogo,
  formatarValorCard,
  percentualComparado
} from '../../../services/ambientes/cardsCatalogo';

import {
  IFluxoMetadado
} from '../../../models/Fluxo';

import {
  COR,
  cartao
} from '../../Orcamento/orcamentoComum';

// ============================================================
// PAINEL DO CATÁLOGO NO REGISTRO
//
// Aparece no alto da tela do registro quando o ambiente usa a
// apresentação "catálogo": os cards configurados (Personalizar telas ›
// Apresentação › Cards) — ou, sem cards, os totais padrão — e os
// alertas. Só leitura: os dados são editados nas etapas do fluxo.
// ============================================================

export interface IPainelCatalogoProps {
  config: IConfigCatalogo;
  valores: Record<string, string>;
  // Metadados do fluxo (colunas calculadas entram nas somas).
  metadados?: IFluxoMetadado[];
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

// Verde com folga, laranja abaixo de 20%, vermelho em 0 ou acima de 100%.
export const corDoPercentual = (percentual: number): string =>
  percentual <= 0 || percentual > 100 ? '#B42318' : percentual < 20 ? '#B45309' : '#107C10';

// Card (indicador): valor, "de <referência>" e barra quando há
// comparação. Usado no registro e, compacto, na lista.
export const CardIndicador: React.FC<{
  rotulo: string;
  valor: string;
  detalhe?: string;
  cor?: string;
  // 0–100+: desenha a barra.
  percentual?: number;
}> = (props) => (
  <div style={{ flex: '1 1 170px', minWidth: 0, border: `1px solid ${COR.borda}`, borderRadius: '10px', padding: '10px 12px', background: '#FFFFFF' }}>
    <div style={{ fontSize: '11.5px', color: COR.texto2, fontWeight: 600 }}>{props.rotulo}</div>
    <div style={{ fontSize: '18px', fontWeight: 700, color: props.cor || COR.azul, marginTop: '2px', overflowWrap: 'anywhere' }}>{props.valor}</div>
    {props.percentual !== undefined && (
      <div style={{ height: '5px', background: '#EEF2F6', borderRadius: '3px', marginTop: '6px' }} aria-label={`${formatarNumero(props.percentual, 1)}%`}>
        <div style={{ width: `${Math.min(100, Math.max(0, props.percentual))}%`, height: '5px', borderRadius: '3px', background: corDoPercentual(props.percentual) }} />
      </div>
    )}
    {props.detalhe && <div style={{ fontSize: '11.5px', color: COR.texto2, marginTop: '3px' }}>{props.detalhe}</div>}
  </div>
);

// Valor, detalhe e barra de cada card configurado.
export const montarCards = (
  cards: ICardCatalogo[],
  valores: Record<string, string>,
  metadados?: IFluxoMetadado[]
): Array<{ card: ICardCatalogo; valor: string; detalhe?: string; percentual?: number }> => {
  const calculados = calcularCardsCatalogo(cards, valores, metadados);
  return cards.map(card => {
    const percentual = percentualComparado(card, calculados);
    const referencia = cards.find(item => item.id === card.compararCom);
    return {
      card,
      valor: formatarValorCard(card, calculados[card.id]),
      percentual,
      detalhe: referencia
        ? `de ${formatarValorCard(referencia, calculados[referencia.id])}${percentual !== undefined ? ` · ${formatarNumero(percentual, 1)}%` : ''}`
        : undefined
    };
  });
};

const PainelCatalogo: React.FC<IPainelCatalogoProps> = (props) => {
  const { config, valores } = props;
  const alertas = alertasDoRegistro(config, valores, new Date());
  const cards = config.cards || [];

  // Sem cards configurados: os totais padrão (itens e consumo).
  const padrao = (): React.ReactNode => {
    const saldo = calcularSaldo(config, valores);
    const percentual = saldo.valorTotal > 0 ? (saldo.valorSaldo / saldo.valorTotal) * 100 : 0;
    return (
      <>
        <CardIndicador rotulo="Valor total" valor={formatarMoeda(saldo.valorTotal)} detalhe={`${saldo.itens.length} item(ns)`} />
        {config.consumo.campo && (
          <CardIndicador rotulo={`Usado em ${config.consumo.rotulo.toLowerCase()}`} valor={formatarMoeda(saldo.valorUsado)} detalhe={`${saldo.consumos} lançamento(s)`} />
        )}
        <CardIndicador
          rotulo="Saldo"
          valor={formatarMoeda(saldo.valorSaldo)}
          percentual={saldo.valorTotal > 0 ? percentual : undefined}
          detalhe={saldo.valorTotal > 0 ? `${formatarNumero(percentual, 1)}% do total` : undefined}
        />
        {config.vigencia.campo && (
          <CardIndicador rotulo="Fim da vigência" valor={formatarData(valores[config.vigencia.campo]) || '—'} />
        )}
      </>
    );
  };

  return (
    <div style={{ ...cartao, marginBottom: 0, padding: '14px 16px' }} aria-label="Indicadores">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {cards.length > 0
          ? montarCards(cards, valores, props.metadados).map(item => (
            <CardIndicador key={item.card.id} rotulo={item.card.rotulo} valor={item.valor} detalhe={item.detalhe} percentual={item.percentual} />
          ))
          : padrao()}
      </div>

      {alertas.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
          {alertas.map(alerta => <SeloAlerta key={alerta.texto} alerta={alerta} />)}
        </div>
      )}
    </div>
  );
};

export default PainelCatalogo;
