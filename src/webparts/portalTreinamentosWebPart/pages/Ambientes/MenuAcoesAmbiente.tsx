import * as React from 'react';

import {
  COR,
  FONTE,
  botao
} from '../Orcamento/orcamentoComum';

// ------------------------------------------------------------
// Menu ⋮ da Visão geral: Atualizar (todos) e, para quem administra o
// ambiente, Personalizar telas e Configuração. Fecha ao escolher, ao
// clicar fora ou com Esc.
// ------------------------------------------------------------
export interface IItemMenuAmbiente {
  rotulo: string;
  titulo?: string;
  desabilitado?: boolean;
  aoEscolher: () => void;
}

const MenuAcoesAmbiente: React.FC<{ itens: IItemMenuAmbiente[] }> = ({ itens }) => {
  const [aberto, setAberto] = React.useState(false);
  const raiz = React.useRef<HTMLSpanElement>(null);

  React.useEffect(() => {
    if (!aberto) {
      return undefined;
    }
    const fora = (e: MouseEvent): void => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) {
        setAberto(false);
      }
    };
    const tecla = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setAberto(false);
      }
    };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  const estiloItem = (desabilitado: boolean | undefined, primeiro: boolean): React.CSSProperties => ({
    display: 'block', width: '100%', textAlign: 'left', border: 0, borderTop: primeiro ? 0 : `1px solid ${COR.borda}`,
    background: '#FFFFFF', padding: '9px 14px', fontSize: '13px', fontWeight: 600, color: COR.azul,
    cursor: desabilitado ? 'not-allowed' : 'pointer', opacity: desabilitado ? 0.5 : 1, fontFamily: FONTE, whiteSpace: 'nowrap'
  });

  return (
    <span ref={raiz} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        aria-label="Mais opções do ambiente"
        title="Mais opções"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}
        style={{ ...botao('secundario'), minWidth: '36px', fontSize: '18px', lineHeight: '18px', padding: '0 10px' }}
      >
        ⋮
      </button>
      {aberto && (
        <div
          role="menu"
          style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 20, background: '#FFFFFF', border: `1px solid ${COR.borda}`, borderRadius: '8px', boxShadow: '0 8px 24px rgba(15,23,42,.14)', overflow: 'hidden', minWidth: '220px' }}
        >
          {itens.map((item, indice) => (
            <button
              key={item.rotulo}
              type="button"
              role="menuitem"
              title={item.titulo}
              disabled={item.desabilitado}
              style={estiloItem(item.desabilitado, indice === 0)}
              onClick={() => { setAberto(false); item.aoEscolher(); }}
            >
              {item.rotulo}
            </button>
          ))}
        </div>
      )}
    </span>
  );
};

export default MenuAcoesAmbiente;
