import * as React from 'react';

import { COR, FONTE, botao } from '../../pages/Orcamento/orcamentoComum';

// ------------------------------------------------------------
// Menu ⋮ do Administrador do Sistema (registros de ambiente e B.O.M.):
// Editar como administrador, Executar ação como administrador e, onde
// houver, Cancelar registro.
// ------------------------------------------------------------
const MenuAdministrador: React.FC<{ desabilitado: boolean; onCancelar?: () => void; onEditar?: () => void; onExecutar?: () => void }> = ({ desabilitado, onCancelar, onEditar, onExecutar }) => {
  const [aberto, setAberto] = React.useState(false);
  const item: React.CSSProperties = {
    display: 'block', width: '100%', textAlign: 'left', border: 0, background: '#FFFFFF', padding: '9px 14px',
    fontSize: '13px', fontWeight: 600, color: COR.azul, cursor: 'pointer', fontFamily: FONTE, whiteSpace: 'nowrap'
  };
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        aria-label="Ações do administrador"
        aria-haspopup="menu"
        aria-expanded={aberto}
        disabled={desabilitado}
        onClick={() => setAberto(!aberto)}
        style={{ ...botao('secundario', desabilitado), minWidth: '36px', fontSize: '18px', lineHeight: '18px', padding: '0 10px' }}
      >
        ⋮
      </button>
      {aberto && (
        <div
          role="menu"
          style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 20, background: '#FFFFFF', border: `1px solid ${COR.borda}`, borderRadius: '8px', boxShadow: '0 8px 24px rgba(15,23,42,.14)', overflow: 'hidden', minWidth: '210px' }}
        >
          {onEditar && (
            <button type="button" role="menuitem" style={item} onClick={() => { setAberto(false); onEditar(); }}>Editar como administrador</button>
          )}
          {onExecutar && (
            <button type="button" role="menuitem" style={{ ...item, borderTop: onEditar ? `1px solid ${COR.borda}` : 0 }} onClick={() => { setAberto(false); onExecutar(); }}>Executar ação como administrador</button>
          )}
          {onCancelar && (
            <button type="button" role="menuitem" style={{ ...item, color: '#B42318', borderTop: `1px solid ${COR.borda}` }} onClick={() => { setAberto(false); onCancelar(); }}>Cancelar registro</button>
          )}
        </div>
      )}
    </span>
  );
};


export default MenuAdministrador;
