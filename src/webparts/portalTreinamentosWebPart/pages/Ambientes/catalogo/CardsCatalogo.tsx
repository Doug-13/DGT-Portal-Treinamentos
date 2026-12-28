import * as React from 'react';

import {
  revisaoDoRegistro
} from '../../../services/ambientes/layoutAmbiente';


import {
  IAmbienteRegistro,
  SituacaoRegistroAmbiente
} from '../../../models/Ambiente';

import {
  IFluxoMetadado
} from '../../../models/Fluxo';

import {
  IConfigCatalogo,
  alertasDoRegistro,
  calcularSaldo,
  formatarData,
  formatarMoeda,
  formatarNumero
} from '../../../services/ambientes/catalogo';

import {
  PREFIXO_CAMPO_COLUNA
} from '../../../services/ambientes/layoutAmbiente';

import {
  formatarValorCampo
} from '../../../services/fluxo/FluxoEngine';

import {
  situacaoPrazo
} from '../../../services/orcamento/diasUteis';

import {
  COR,
  SeloPrazo
} from '../../Orcamento/orcamentoComum';

import {
  SeloAlerta,
  corDoPercentual,
  montarCards
} from './PainelCatalogo';

// ============================================================
// LISTA DO AMBIENTE NA APRESENTAÇÃO "CATÁLOGO"
//
// Um card por registro (ex.: uma ata): código, situação, título,
// etapa atual e prazo (do fluxo), os campos escolhidos em "Colunas da
// lista" (Personalizar telas), valor total, saldo e alertas.
// ============================================================

export interface ICardsCatalogoProps {
  registros: IAmbienteRegistro[];
  config: IConfigCatalogo;
  metadados: IFluxoMetadado[];
  // Colunas do layout: os "campo:<chave>" viram linhas do card.
  colunas: string[];
  onAbrir: (registro: IAmbienteRegistro) => void;
}

const CORES_SITUACAO: Record<SituacaoRegistroAmbiente, { texto: string; cor: string; fundo: string }> = {
  emAndamento: { texto: 'Em andamento', cor: '#0F4C81', fundo: '#E8F2FF' },
  concluido: { texto: 'Concluído', cor: '#107C10', fundo: '#E7F6EC' },
  cancelado: { texto: 'Cancelado', cor: '#64748b', fundo: '#F1F5F9' }
};

const CardsCatalogo: React.FC<ICardsCatalogoProps> = (props) => {
  const { config, metadados } = props;
  const hoje = new Date();
  // Cards marcados "na lista" (Personalizar telas › Cards).
  const cardsLista = (config.cards || []).filter(card => !!card.lista);
  const campos = props.colunas
    .filter(chave => chave.indexOf(PREFIXO_CAMPO_COLUNA) === 0)
    .map(chave => metadados.find(item => item.chave === chave.substring(PREFIXO_CAMPO_COLUNA.length)))
    .filter((item): item is IFluxoMetadado => !!item && item.tipo !== 'tabela' && item.chave !== config.vigencia.campo)
    .slice(0, 4);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '12px', padding: '14px 16px' }}>
      {props.registros.map(registro => {
        const valores = registro.valores || {};
        const saldo = calcularSaldo(config, valores);
        const alertas = registro.situacao === 'emAndamento' ? alertasDoRegistro(config, valores, hoje) : [];
        const percentual = saldo.valorTotal > 0 ? (saldo.valorSaldo / saldo.valorTotal) * 100 : 0;
        const situacao = CORES_SITUACAO[registro.situacao] || CORES_SITUACAO.emAndamento;
        const fimVigencia = config.vigencia.campo ? formatarData(valores[config.vigencia.campo]) : '';
        const corBarra = alertas.some(item => item.tipo === 'saldo' && item.nivel === 'erro') ? '#B42318'
          : percentual <= config.saldoBaixoPercentual && saldo.valorTotal > 0 ? '#B45309' : '#107C10';
        return (
          <button
            key={registro.id}
            type="button"
            onClick={() => props.onAbrir(registro)}
            title={`Abrir ${registro.codigo}`}
            style={{
              textAlign: 'left', border: `1px solid ${COR.borda}`, borderTop: `3px solid ${situacao.cor}`, borderRadius: '12px',
              background: '#FFFFFF', padding: '14px 16px', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: '8px',
              opacity: registro.situacao === 'cancelado' ? 0.65 : 1, boxShadow: '0 1px 2px rgba(15,23,42,.04)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ padding: '2px 8px', borderRadius: '6px', background: '#EEF4FA', color: COR.azul, fontSize: '11.5px', fontWeight: 700 }}>{registro.codigo}</span>
              {revisaoDoRegistro(registro) && (
                <span style={{ padding: '2px 8px', borderRadius: '6px', background: '#FFF4E5', color: '#8A4B00', fontSize: '11.5px', fontWeight: 700 }}>{revisaoDoRegistro(registro)}</span>
              )}
              <span style={{ marginLeft: 'auto', padding: '2px 8px', borderRadius: '999px', background: situacao.fundo, color: situacao.cor, fontSize: '11.5px', fontWeight: 700 }}>{situacao.texto}</span>
            </div>
            <div style={{ fontSize: '14.5px', fontWeight: 700, color: COR.azul, lineHeight: 1.3 }}>{registro.titulo}</div>

            {registro.situacao === 'emAndamento' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', fontSize: '12px', color: COR.texto2 }}>
                <span>Etapa: <strong style={{ color: COR.azul }}>{registro.etapaAtual || '—'}</strong></span>
                {registro.prazoEtapa && <SeloPrazo prazo={registro.prazoEtapa} situacao={situacaoPrazo(registro.prazoEtapa)} />}
              </div>
            )}

            {(campos.length > 0 || fimVigencia) && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 10px', fontSize: '12px' }}>
                {campos.map(campo => (
                  <div key={campo.chave} style={{ minWidth: 0 }}>
                    <div style={{ color: COR.texto2 }}>{campo.rotulo}</div>
                    <div style={{ color: COR.azul, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {formatarValorCampo(campo.tipo, valores[campo.chave] || '') || '—'}
                    </div>
                  </div>
                ))}
                {fimVigencia && (
                  <div>
                    <div style={{ color: COR.texto2 }}>Fim da vigência</div>
                    <div style={{ color: COR.azul, fontWeight: 600 }}>{fimVigencia}</div>
                  </div>
                )}
              </div>
            )}

            {cardsLista.length > 0 ? (
              <div style={{ borderTop: `1px solid ${COR.borda}`, paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {montarCards(config.cards || [], valores, metadados)
                  .filter(item => !!item.card.lista)
                  .map(item => (
                    <div key={item.card.id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12px', color: COR.texto2 }}>
                        <span>{item.card.rotulo} <strong style={{ color: COR.azul }}>{item.valor}</strong></span>
                        {item.detalhe && <span style={{ whiteSpace: 'nowrap' }}>{item.detalhe}</span>}
                      </div>
                      {item.percentual !== undefined && (
                        <div style={{ height: '6px', background: '#EEF2F6', borderRadius: '3px', marginTop: '4px' }} aria-label={`${item.card.rotulo}: ${formatarNumero(item.percentual, 1)}%`}>
                          <div style={{ width: `${Math.min(100, Math.max(0, item.percentual))}%`, height: '6px', borderRadius: '3px', background: corDoPercentual(item.percentual) }} />
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            ) : (config.cards || []).length === 0 && (
            <div style={{ borderTop: `1px solid ${COR.borda}`, paddingTop: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: COR.texto2 }}>
                <span>Saldo <strong style={{ color: COR.azul }}>{formatarMoeda(saldo.valorSaldo)}</strong></span>
                <span>de {formatarMoeda(saldo.valorTotal)}</span>
              </div>
              <div style={{ height: '6px', background: '#EEF2F6', borderRadius: '3px', marginTop: '5px' }} aria-label={`Saldo de ${formatarNumero(percentual, 1)}%`}>
                <div style={{ width: `${Math.min(100, Math.max(0, percentual))}%`, height: '6px', borderRadius: '3px', background: corBarra }} />
              </div>
              <div style={{ fontSize: '11.5px', color: COR.texto2, marginTop: '3px' }}>
                {saldo.itens.length} item(ns) · {formatarNumero(percentual, 1)}% disponível
                {config.consumo.campo ? ` · ${saldo.consumos} em ${config.consumo.rotulo.toLowerCase()}` : ''}
              </div>
            </div>
            )}

            {alertas.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {alertas.map(alerta => <SeloAlerta key={alerta.texto} alerta={alerta} />)}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default CardsCatalogo;
