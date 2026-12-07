import * as React from 'react';

// Estilos da tela Integrações (mesmo visual do AdministrarIaModal).
const botao: React.CSSProperties = {
  padding: '7px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff',
  cursor: 'pointer', fontSize: '12px', fontWeight: 600, color: '#0b1f3a'
};
const celula: React.CSSProperties = { padding: '6px 8px', borderTop: '1px solid #e2e8f0', fontSize: '12px', verticalAlign: 'top' };

export const estilosIntegracao = {
  botao,
  botaoPrimario: { ...botao, border: 'none', background: '#1f4e96', color: '#fff' } as React.CSSProperties,
  botaoPerigo: { ...botao, color: '#a4262c', borderColor: '#f3c1c4' } as React.CSSProperties,
  botaoLink: { ...botao, border: 'none', background: 'transparent', padding: '4px 6px', color: '#1f4e96' } as React.CSSProperties,
  input: {
    width: '100%', boxSizing: 'border-box', padding: '7px 9px', border: '1px solid #d8dee8',
    borderRadius: '8px', background: '#fff', fontSize: '13px', marginTop: '4px'
  } as React.CSSProperties,
  rotulo: { display: 'block', marginTop: '12px', fontSize: '12px', fontWeight: 600, color: '#0b1f3a' } as React.CSSProperties,
  ajuda: { fontSize: '12px', color: '#64748b', marginTop: '4px' } as React.CSSProperties,
  nota: {
    padding: '10px 12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0',
    fontSize: '12px', color: '#475569'
  } as React.CSSProperties,
  cartao: {
    border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', marginTop: '10px', background: '#fff'
  } as React.CSSProperties,
  grade: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0 12px' } as React.CSSProperties,
  celula,
  celulaCabecalho: { ...celula, borderTop: 'none', fontWeight: 700, color: '#0b1f3a', background: '#f1f5f9', textAlign: 'left' } as React.CSSProperties,
  aviso: (ok: boolean): React.CSSProperties => ({
    marginTop: '10px', padding: '9px 12px', borderRadius: '8px', fontSize: '12px',
    background: ok ? '#e6f6ee' : '#fde7e9', color: ok ? '#11683f' : '#a4262c'
  }),
  chip: (cor: string, fundo: string): React.CSSProperties => ({
    display: 'inline-block', padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 600,
    color: cor, background: fundo, marginRight: '4px', marginTop: '4px', whiteSpace: 'nowrap'
  })
};

export const dataHoraIntegracao = (valor: string): string => {
  const data = new Date(valor);
  return valor && !isNaN(data.getTime())
    ? data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';
};
