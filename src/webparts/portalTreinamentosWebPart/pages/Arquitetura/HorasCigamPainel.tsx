import * as React from 'react';

import { COR, cartao } from './arquiteturaComum';
import { IHorasPapelCigam, horasDoPapel } from './jsonBom';

// ============================================================
// HORAS PARA O CIGAM
//
// Mostra as horas de cada papel (Implantação 3, Supply 11,
// Integração 36, Manutenção 18) que vão no JSON do CIGAM.
// Horas = valor ÷ valor-hora; o usuário pode mudar o valor-hora
// ou digitar as horas (manual). Campo manual vazio = usa o cálculo.
// ============================================================

export interface IHorasCigamPainelProps {
  horas: IHorasPapelCigam[];
  somenteLeitura: boolean;
  aoMudar: (horas: IHorasPapelCigam[]) => void;
}

const moeda = (v: number): string =>
  `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const numero = (texto: string): number | undefined => {
  const t = texto.replace(/\./g, '').replace(',', '.').trim();
  if (!t) {
    return undefined;
  }
  const n = Number(t);
  return isNaN(n) || n < 0 ? undefined : n;
};

const HorasCigamPainel: React.FC<IHorasCigamPainelProps> = ({ horas, somenteLeitura, aoMudar }) => {
  if (!horas.length) {
    return null;
  }

  const mudar = (chave: string, parcial: Partial<IHorasPapelCigam>): void => {
    aoMudar(horas.map(h => {
      if (h.chave !== chave) {
        return h;
      }
      const novo = { ...h, ...parcial };
      if (parcial.valorHora !== undefined) {
        novo.horasCalculadas = parcial.valorHora > 0 ? Math.round((h.valor / parcial.valorHora) * 10) / 10 : 0;
      }
      return novo;
    }));
  };

  const th: React.CSSProperties = { background: COR.azul, color: '#fff', fontSize: '11px', textAlign: 'left', padding: '8px 10px', textTransform: 'uppercase' };
  const td: React.CSSProperties = { padding: '6px 10px', borderBottom: `1px solid ${COR.borda}`, fontSize: '13px', color: COR.azul };
  const campo: React.CSSProperties = { width: '90px', padding: '5px 8px', border: `1px solid ${COR.borda}`, borderRadius: '6px', textAlign: 'right', fontSize: '13px' };
  const total = horas.reduce((t, h) => t + horasDoPapel(h), 0);

  return (
    <div style={cartao}>
      <h3 style={{ margin: '0 0 4px', color: COR.azul, fontSize: '15px' }}>Horas para o CIGAM</h3>
      <p style={{ margin: '0 0 10px', fontSize: '12.5px', color: COR.texto2 }}>
        Horas = valor ÷ valor-hora. Altere o valor-hora ou digite as horas; o que estiver em “Horas (manual)” substitui o cálculo; apague o campo para voltar ao calculado.
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={th}>Papel</th>
              <th style={{ ...th, textAlign: 'right' }}>Valor</th>
              <th style={{ ...th, textAlign: 'right' }}>Valor-hora</th>
              <th style={{ ...th, textAlign: 'right' }}>Horas calculadas</th>
              <th style={{ ...th, textAlign: 'right' }}>Horas (manual)</th>
              <th style={{ ...th, textAlign: 'right' }}>Vai ao CIGAM</th>
            </tr>
          </thead>
          <tbody>
            {horas.map(h => (
              <tr key={h.chave}>
                <td style={td}><strong>{h.nome}</strong> <span style={{ color: COR.texto2 }}>· papel {h.papel}</span></td>
                <td style={{ ...td, textAlign: 'right' }}>{moeda(h.valor)}</td>
                <td style={{ ...td, textAlign: 'right' }}>
                  <input style={campo} disabled={somenteLeitura} aria-label={`Valor-hora ${h.nome}`}
                    defaultValue={String(h.valorHora).replace('.', ',')}
                    onBlur={e => { const v = numero(e.target.value); if (v !== undefined && v > 0) { mudar(h.chave, { valorHora: v }); } }} />
                </td>
                <td style={{ ...td, textAlign: 'right' }}>{h.horasCalculadas.toLocaleString('pt-BR')} h</td>
                <td style={{ ...td, textAlign: 'right' }}>
                  <input style={campo} disabled={somenteLeitura} aria-label={`Horas manuais ${h.nome}`} placeholder="—"
                    key={`${h.chave}-${h.horasManuais === undefined ? 'calc' : 'man'}`}
                    defaultValue={h.horasManuais === undefined ? '' : String(h.horasManuais).replace('.', ',')}
                    onBlur={e => mudar(h.chave, { horasManuais: numero(e.target.value) })} />
                </td>
                <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{horasDoPapel(h).toLocaleString('pt-BR')} h</td>
              </tr>
            ))}
            <tr>
              <td style={{ ...td, fontWeight: 700 }} colSpan={5}>Total de horas</td>
              <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{(Math.round(total * 10) / 10).toLocaleString('pt-BR')} h</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HorasCigamPainel;
