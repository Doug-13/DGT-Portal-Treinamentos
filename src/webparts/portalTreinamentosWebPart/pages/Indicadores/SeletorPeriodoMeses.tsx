import * as React from 'react';

import {
  IIntervaloMeses,
  ajustarIntervalo,
  anoMesValido
} from '../../services/dashboards/dashboardModelo';

// ============================================================
// SELETOR DE PERÍODO "De [mês] até [mês]"
//
// Mesmas regras do painel de Consumo de IA (dashboardModelo): fim não
// anterior ao início, no máximo 24 meses, o lado que a pessoa não mexeu
// é o que se ajusta. O input type="month" dispara um evento a cada
// segmento digitado; por isso o ajuste parte da base guardada no foco
// e o período só é aplicado quando a digitação para (400 ms) ou ao sair
// do campo.
// ============================================================

export interface ISeletorPeriodoMesesProps {
  valor: IIntervaloMeses;
  aoMudar: (periodo: IIntervaloMeses) => void;
  desabilitado?: boolean;
  estiloCampo?: React.CSSProperties;
}

const SeletorPeriodoMeses: React.FC<ISeletorPeriodoMesesProps> = ({ valor, aoMudar, desabilitado, estiloCampo }) => {

  const [texto, setTexto] = React.useState<IIntervaloMeses>(valor);
  const [aviso, setAviso] = React.useState('');
  const base = React.useRef<IIntervaloMeses>(valor);
  const pendente = React.useRef<IIntervaloMeses>(valor);
  const espera = React.useRef<number | undefined>(undefined);

  // Valor trocado de fora (ex.: "Mês atual"): acompanha. Quando é o
  // eco do que este seletor acabou de aplicar, não mexe no texto (a
  // pessoa pode estar no meio da digitação) nem no aviso.
  React.useEffect(() => {
    const proprio = pendente.current.inicio === valor.inicio && pendente.current.fim === valor.fim;
    if (!proprio) {
      setTexto(valor);
      setAviso('');
    }
    base.current = valor;
    pendente.current = valor;
  }, [valor.inicio, valor.fim]);

  React.useEffect(() => () => { window.clearTimeout(espera.current); }, []);

  const aplicar = (): void => {
    window.clearTimeout(espera.current);
    espera.current = undefined;
    if (pendente.current.inicio !== valor.inicio || pendente.current.fim !== valor.fim) {
      aoMudar(pendente.current);
    }
  };

  const focar = (): void => {
    base.current = pendente.current;
  };

  const sair = (): void => {
    if (espera.current !== undefined) {
      aplicar();
    }
    base.current = pendente.current;
    setTexto(pendente.current);
  };

  const mudar = (lado: 'inicio' | 'fim', digitado: string): void => {
    if (!anoMesValido(digitado)) {
      // Ano no meio da digitação ("0020-01"): adia o período pendente.
      setTexto({ ...texto, [lado]: digitado });
      if (espera.current !== undefined) {
        window.clearTimeout(espera.current);
        espera.current = window.setTimeout(aplicar, 400);
      }
      return;
    }
    const ajustado = ajustarIntervalo({ ...base.current, [lado]: digitado }, lado);
    const novo = { inicio: ajustado.inicio, fim: ajustado.fim };
    pendente.current = novo;
    setTexto(novo);
    setAviso(ajustado.aviso || '');
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(aplicar, 400);
  };

  const campo: React.CSSProperties = { padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', ...(estiloCampo || {}) };

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
      De
      <input
        type="month"
        aria-label="Mês inicial do período"
        placeholder="AAAA-MM"
        value={texto.inicio}
        disabled={desabilitado}
        onFocus={focar}
        onChange={e => mudar('inicio', e.target.value)}
        onBlur={sair}
        style={campo}
      />
      até
      <input
        type="month"
        aria-label="Mês final do período"
        placeholder="AAAA-MM"
        value={texto.fim}
        disabled={desabilitado}
        onFocus={focar}
        onChange={e => mudar('fim', e.target.value)}
        onBlur={sair}
        style={campo}
      />
      {aviso && <span role="status" style={{ fontSize: '11.5px', color: '#64748b' }}>{aviso}</span>}
    </span>
  );
};

export default SeletorPeriodoMeses;
