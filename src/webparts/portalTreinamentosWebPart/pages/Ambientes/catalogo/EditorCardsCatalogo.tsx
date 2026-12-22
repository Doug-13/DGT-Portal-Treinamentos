import * as React from 'react';

import {
  IFluxoMetadado
} from '../../../models/Fluxo';

import {
  CALCULOS_CARD,
  CalculoCardCatalogo,
  FORMATOS_CARD,
  FormatoCardCatalogo,
  ICardCatalogo,
  OPERACOES_CARD,
  OperacaoCardCatalogo,
  novoCardCatalogo
} from '../../../services/ambientes/cardsCatalogo';

import {
  COR,
  campo
} from '../../Orcamento/orcamentoComum';

// ============================================================
// EDITOR DOS CARDS DO CATÁLOGO (Personalizar telas › Apresentação)
//
// Cada card: nome, cálculo (campo, soma de coluna, soma de coluna ×
// coluna, contagem de linhas ou conta entre dois cards), formato,
// "comparar com" (barra e "de X") e se aparece no card da lista.
// ============================================================

export interface IEditorCardsCatalogoProps {
  cards: ICardCatalogo[];
  metadados: IFluxoMetadado[];
  onAlterar: (cards: ICardCatalogo[]) => void;
}

const rotuloCampo: React.CSSProperties = { display: 'block', fontSize: '11.5px', color: COR.texto2, fontWeight: 700 };

const EditorCardsCatalogo: React.FC<IEditorCardsCatalogoProps> = ({ cards, metadados, onAlterar }) => {

  const tabelas = metadados.filter(item => item.tipo === 'tabela');
  const simples = metadados.filter(item => ['tabela', 'titulo', 'componente', 'avaliacao'].indexOf(item.tipo) < 0);
  const colunasDe = (chave?: string): Array<{ chave: string; rotulo: string }> =>
    ((metadados.find(item => item.chave === chave) || { colunas: [] }).colunas || []).map(item => ({ chave: item.chave, rotulo: item.rotulo }));

  const alterar = (indice: number, parcial: Partial<ICardCatalogo>): void =>
    onAlterar(cards.map((card, posicao) => (posicao === indice ? { ...card, ...parcial } : card)));

  const mover = (de: number, para: number): void => {
    if (para < 0 || para >= cards.length) {
      return;
    }
    const copia = cards.slice();
    const [card] = copia.splice(de, 1);
    copia.splice(para, 0, card);
    onAlterar(copia);
  };

  const remover = (indice: number): void => {
    const removido = cards[indice].id;
    // Quem apontava para o card removido perde a referência.
    onAlterar(cards
      .filter((_card, posicao) => posicao !== indice)
      .map(card => ({
        ...card,
        cardA: card.cardA === removido ? undefined : card.cardA,
        cardB: card.cardB === removido ? undefined : card.cardB,
        compararCom: card.compararCom === removido ? undefined : card.compararCom
      })));
  };

  const seletor = (
    rotulo: string,
    valor: string | undefined,
    opcoes: Array<{ chave: string; rotulo: string }>,
    aoMudar: (valor: string | undefined) => void,
    vazio: string = 'Escolha…'
  ): React.ReactNode => (
    <label style={rotuloCampo}>
      {rotulo}
      <select value={valor || ''} onChange={evento => aoMudar(evento.target.value || undefined)} style={{ ...campo, marginTop: '3px' }}>
        <option value="">{vazio}</option>
        {valor && !opcoes.some(item => item.chave === valor) && <option value={valor}>{valor} (não encontrado)</option>}
        {opcoes.map(item => <option key={item.chave} value={item.chave}>{item.rotulo} ({item.chave})</option>)}
      </select>
    </label>
  );

  return (
    <div>
      <div style={{ fontSize: '12.5px', fontWeight: 700, color: COR.azul }}>Cards (indicadores)</div>
      <p style={{ fontSize: '12px', color: COR.texto2, margin: '2px 0 8px' }}>
        Aparecem no alto do registro; os marcados “No card da lista” aparecem também no card de cada registro da visão geral.
        Sem cards, o catálogo mostra os totais padrão (valor total, consumo, saldo e vigência).
      </p>

      {cards.map((card, indice) => {
        const outros = cards.filter(item => item.id !== card.id).map(item => ({ chave: item.id, rotulo: item.rotulo }));
        const porTabela = card.calculo === 'somaColuna' || card.calculo === 'somaProduto' || card.calculo === 'contagem';
        return (
          <div key={card.id} style={{ border: `1px solid ${COR.borda}`, borderLeft: `4px solid ${COR.azulAcao}`, borderRadius: '8px', padding: '10px 12px', marginBottom: '8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1.3fr 1.3fr 1fr auto', gap: '8px', alignItems: 'end' }}>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button type="button" aria-label={`Subir o card ${card.rotulo}`} disabled={indice === 0} onClick={() => mover(indice, indice - 1)} style={{ ...campo, width: '30px', padding: 0 }}>↑</button>
                <button type="button" aria-label={`Descer o card ${card.rotulo}`} disabled={indice === cards.length - 1} onClick={() => mover(indice, indice + 1)} style={{ ...campo, width: '30px', padding: 0 }}>↓</button>
              </div>
              <label style={rotuloCampo}>
                Nome do card
                <input aria-label="Nome do card" value={card.rotulo} maxLength={60} onChange={evento => alterar(indice, { rotulo: evento.target.value })} style={{ ...campo, marginTop: '3px' }} />
              </label>
              <label style={rotuloCampo}>
                Cálculo
                <select
                  aria-label={`Cálculo do card ${card.rotulo}`}
                  value={card.calculo}
                  onChange={evento => alterar(indice, { calculo: evento.target.value as CalculoCardCatalogo, operacao: evento.target.value === 'cards' ? (card.operacao || '-') : undefined })}
                  style={{ ...campo, marginTop: '3px' }}
                >
                  {CALCULOS_CARD.map(item => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
                </select>
              </label>
              <label style={rotuloCampo}>
                Formato
                <select aria-label={`Formato do card ${card.rotulo}`} value={card.formato} onChange={evento => alterar(indice, { formato: evento.target.value as FormatoCardCatalogo })} style={{ ...campo, marginTop: '3px' }}>
                  {FORMATOS_CARD.map(item => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
                </select>
              </label>
              <button type="button" aria-label={`Excluir o card ${card.rotulo}`} onClick={() => remover(indice)} style={{ ...campo, width: '32px', padding: 0 }}>×</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '8px', marginTop: '8px' }}>
              {card.calculo === 'campo' && seletor('Campo', card.campo, simples, valor => alterar(indice, { campo: valor }))}
              {porTabela && seletor('Tabela', card.campo, tabelas, valor => alterar(indice, { campo: valor, colunaA: undefined, colunaB: undefined, colunaASeVazia: undefined }))}
              {(card.calculo === 'somaColuna' || card.calculo === 'somaProduto') && seletor(card.calculo === 'somaProduto' ? 'Coluna A' : 'Coluna somada', card.colunaA, colunasDe(card.campo), valor => alterar(indice, { colunaA: valor }))}
              {(card.calculo === 'somaColuna' || card.calculo === 'somaProduto') && seletor('Se vazia, usar', card.colunaASeVazia, colunasDe(card.campo), valor => alterar(indice, { colunaASeVazia: valor }), '(não trocar)')}
              {card.calculo === 'somaProduto' && seletor('× Coluna B', card.colunaB, colunasDe(card.campo), valor => alterar(indice, { colunaB: valor }))}
              {card.calculo === 'cards' && seletor('Card A', card.cardA, outros, valor => alterar(indice, { cardA: valor }))}
              {card.calculo === 'cards' && (
                <label style={rotuloCampo}>
                  Operação
                  <select aria-label={`Operação do card ${card.rotulo}`} value={card.operacao || '-'} onChange={evento => alterar(indice, { operacao: evento.target.value as OperacaoCardCatalogo })} style={{ ...campo, marginTop: '3px' }}>
                    {OPERACOES_CARD.map(item => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
                  </select>
                </label>
              )}
              {card.calculo === 'cards' && seletor('Card B', card.cardB, outros, valor => alterar(indice, { cardB: valor }))}
              {seletor('Comparar com', card.compararCom, outros, valor => alterar(indice, { compararCom: valor }), '(sem barra)')}
              <label style={{ ...rotuloCampo, display: 'flex', gap: '6px', alignItems: 'center', paddingTop: '18px' }}>
                <input type="checkbox" checked={!!card.lista} onChange={evento => alterar(indice, { lista: evento.target.checked || undefined })} />
                No card da lista
              </label>
            </div>
            {card.calculo === 'cards' && card.operacao === '/' && card.formato === 'percentual' && (
              <div style={{ fontSize: '11.5px', color: COR.texto2, marginTop: '4px' }}>A ÷ B em percentual: 0,25 aparece como 25%.</div>
            )}
          </div>
        );
      })}

      <button
        type="button"
        disabled={cards.length >= 12}
        onClick={() => onAlterar(cards.concat(novoCardCatalogo(cards)))}
        style={{ ...campo, width: 'auto', padding: '0 12px', fontWeight: 700, cursor: 'pointer' }}
      >
        + Card
      </button>
    </div>
  );
};

export default EditorCardsCatalogo;
