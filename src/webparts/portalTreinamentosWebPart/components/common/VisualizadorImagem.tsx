import * as React from 'react';
import * as ReactDOM from 'react-dom';

// ============================================================
// VISUALIZADOR DE IMAGEM (tela cheia, com zoom)
//
// Abre a imagem sobre a página, com:
//   • botões  +  −  "Ajustar"  "100%"
//   • roda do mouse (zoom no ponto do cursor) e Ctrl/⌘ + roda
//   • arrastar para mover a imagem ampliada
//   • duplo clique: alterna entre "Ajustar" e 200%
//   • teclado: Esc fecha, + / − zoom, 0 ajusta
//
// Uso direto:   <VisualizadorImagem src alt onFechar />
// Imagem solta: <ImagemAmpliavel src alt style />
// HTML (Texto): <HtmlComImagensAmpliaveis html style />
// ============================================================

const ZOOM_MIN = 0.1;
const ZOOM_MAX = 8;
const PASSO = 1.25;

const limitar = (valor: number): number =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, valor));

export interface IVisualizadorImagemProps {
  src: string;
  alt?: string;
  onFechar: () => void;
}

export const VisualizadorImagem: React.FC<IVisualizadorImagemProps> = ({ src, alt, onFechar }) => {

  const areaRef = React.useRef<HTMLDivElement>(null);

  // Tamanho natural da imagem e escala que faz ela caber na tela.
  const [natural, setNatural] = React.useState<{ w: number; h: number } | undefined>(undefined);
  const [escalaAjuste, setEscalaAjuste] = React.useState(1);

  const [zoom, setZoom] = React.useState(1);
  const [posicao, setPosicao] = React.useState({ x: 0, y: 0 });
  const arraste = React.useRef<{ x: number; y: number; px: number; py: number } | undefined>(undefined);

  const calcularAjuste = React.useCallback((): number => {
    const area = areaRef.current;
    if (!area || !natural) {
      return 1;
    }
    const escala = Math.min(
      (area.clientWidth - 32) / natural.w,
      (area.clientHeight - 32) / natural.h,
      1
    );
    return escala > 0 ? escala : 1;
  }, [natural]);

  const ajustar = React.useCallback((): void => {
    const escala = calcularAjuste();
    setEscalaAjuste(escala);
    setZoom(escala);
    setPosicao({ x: 0, y: 0 });
  }, [calcularAjuste]);

  React.useEffect(() => { ajustar(); }, [natural]);

  // Zoom mantendo fixo o ponto (px, py) relativo ao centro da área.
  const aplicarZoom = (novo: number, px = 0, py = 0): void => {
    const alvo = limitar(novo);
    setPosicao(p => ({
      x: px - (px - p.x) * (alvo / zoom),
      y: py - (py - p.y) * (alvo / zoom)
    }));
    setZoom(alvo);
  };

  // Teclado e bloqueio da rolagem da página enquanto aberto.
  React.useEffect(() => {
    const teclado = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape') {
        onFechar();
      } else if (evento.key === '+' || evento.key === '=') {
        aplicarZoom(zoom * PASSO);
      } else if (evento.key === '-') {
        aplicarZoom(zoom / PASSO);
      } else if (evento.key === '0') {
        ajustar();
      }
    };
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', teclado);
    return () => {
      window.removeEventListener('keydown', teclado);
      document.body.style.overflow = overflowAnterior;
    };
  });

  // Roda do mouse: listener nativo (passive: false) para poder bloquear
  // a rolagem da página.
  React.useEffect(() => {
    const area = areaRef.current;
    if (!area) {
      return undefined;
    }
    const roda = (evento: WheelEvent): void => {
      evento.preventDefault();
      const caixa = area.getBoundingClientRect();
      const px = evento.clientX - caixa.left - caixa.width / 2;
      const py = evento.clientY - caixa.top - caixa.height / 2;
      aplicarZoom(evento.deltaY < 0 ? zoom * 1.15 : zoom / 1.15, px, py);
    };
    area.addEventListener('wheel', roda, { passive: false });
    return () => area.removeEventListener('wheel', roda);
  });

  const iniciarArraste = (evento: React.PointerEvent<HTMLDivElement>): void => {
    if (evento.button !== 0) {
      return;
    }
    (evento.currentTarget as HTMLDivElement).setPointerCapture(evento.pointerId);
    arraste.current = { x: evento.clientX, y: evento.clientY, px: posicao.x, py: posicao.y };
  };

  const mover = (evento: React.PointerEvent<HTMLDivElement>): void => {
    const inicio = arraste.current;
    if (!inicio) {
      return;
    }
    setPosicao({ x: inicio.px + evento.clientX - inicio.x, y: inicio.py + evento.clientY - inicio.y });
  };

  const soltar = (): void => { arraste.current = undefined; };

  const duploClique = (evento: React.MouseEvent<HTMLDivElement>): void => {
    const caixa = evento.currentTarget.getBoundingClientRect();
    const px = evento.clientX - caixa.left - caixa.width / 2;
    const py = evento.clientY - caixa.top - caixa.height / 2;
    if (zoom > escalaAjuste * 1.05) {
      ajustar();
    } else {
      aplicarZoom(Math.max(2, escalaAjuste * 2), px, py);
    }
  };

  const botao: React.CSSProperties = {
    minWidth: '40px',
    height: '36px',
    padding: '0 12px',
    border: '1px solid rgba(255,255,255,0.35)',
    borderRadius: '8px',
    background: 'rgba(255,255,255,0.08)',
    color: '#FFFFFF',
    fontSize: '15px',
    fontWeight: 700,
    cursor: 'pointer'
  };

  return ReactDOM.createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt || 'Imagem ampliada'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        display: 'flex',
        flexDirection: 'column',
        background: 'rgba(15, 23, 42, 0.92)'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
          padding: '10px 16px',
          color: '#FFFFFF',
          borderBottom: '1px solid rgba(255,255,255,0.15)'
        }}
      >
        <span style={{ flex: '1 1 200px', fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {alt || 'Imagem'}
        </span>
        <button type="button" style={botao} title="Diminuir (−)" aria-label="Diminuir zoom" onClick={() => aplicarZoom(zoom / PASSO)}>−</button>
        <span style={{ minWidth: '56px', textAlign: 'center', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" style={botao} title="Aumentar (+)" aria-label="Aumentar zoom" onClick={() => aplicarZoom(zoom * PASSO)}>+</button>
        <button type="button" style={botao} title="Ajustar à tela (0)" onClick={ajustar}>Ajustar</button>
        <button type="button" style={botao} title="Tamanho real" onClick={() => { setZoom(1); setPosicao({ x: 0, y: 0 }); }}>100%</button>
        <a href={src} target="_blank" rel="noopener noreferrer" style={{ ...botao, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', fontSize: '13px' }} title="Abrir a imagem em uma nova aba">
          Nova aba
        </a>
        <button type="button" style={{ ...botao, marginLeft: '8px' }} title="Fechar (Esc)" aria-label="Fechar" onClick={onFechar}>✕</button>
      </div>

      <div
        ref={areaRef}
        onPointerDown={iniciarArraste}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onDoubleClick={duploClique}
        style={{
          position: 'relative',
          flex: 1,
          overflow: 'hidden',
          cursor: arraste.current ? 'grabbing' : 'grab',
          touchAction: 'none',
          userSelect: 'none'
        }}
      >
        <img
          src={src}
          alt={alt || ''}
          draggable={false}
          onLoad={evento => setNatural({ w: evento.currentTarget.naturalWidth, h: evento.currentTarget.naturalHeight })}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            maxWidth: 'none',
            maxHeight: 'none',
            width: natural ? `${natural.w}px` : 'auto',
            height: natural ? `${natural.h}px` : 'auto',
            transform: `translate(-50%, -50%) translate(${posicao.x}px, ${posicao.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            background: '#FFFFFF',
            boxShadow: '0 10px 40px rgba(0,0,0,0.45)'
          }}
        />
      </div>

      <div style={{ padding: '6px 16px 10px', color: 'rgba(255,255,255,0.7)', fontSize: '12px', textAlign: 'center' }}>
        Roda do mouse: zoom · Arraste: mover · Duplo clique: aproximar / ajustar · Esc: fechar
      </div>
    </div>,
    document.body
  );
};

// Imagem que abre no visualizador ao ser clicada.
export const ImagemAmpliavel: React.FC<{
  src: string;
  alt?: string;
  style?: React.CSSProperties;
}> = ({ src, alt, style }) => {

  const [aberta, setAberta] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        title="Clique para ampliar"
        aria-label={`Ampliar imagem${alt ? `: ${alt}` : ''}`}
        style={{ display: 'block', padding: 0, border: 0, background: 'transparent', cursor: 'zoom-in', maxWidth: '100%' }}
      >
        <img src={src} alt={alt || ''} style={style} />
      </button>
      {aberta && <VisualizadorImagem src={src} alt={alt} onFechar={() => setAberta(false)} />}
    </>
  );
};

// HTML (ex.: conteúdo "Texto") cujas imagens abrem no visualizador.
export const HtmlComImagensAmpliaveis: React.FC<{
  html: string;
  style?: React.CSSProperties;
}> = ({ html, style }) => {

  const [imagem, setImagem] = React.useState<{ src: string; alt: string } | undefined>(undefined);

  const clicar = (evento: React.MouseEvent<HTMLDivElement>): void => {
    const alvo = evento.target as HTMLElement;
    if (alvo && alvo.tagName === 'IMG') {
      const img = alvo as HTMLImageElement;
      // Imagem dentro de link: deixa o link funcionar.
      if (img.closest('a')) {
        return;
      }
      evento.preventDefault();
      setImagem({ src: img.currentSrc || img.src, alt: img.alt || '' });
    }
  };

  return (
    <>
      <div
        className="dgt-html-imagens-ampliaveis"
        onClick={clicar}
        dangerouslySetInnerHTML={{ __html: html }}
        style={style}
      />
      <style>{'.dgt-html-imagens-ampliaveis img{cursor:zoom-in;max-width:100%;height:auto}'}</style>
      {imagem && <VisualizadorImagem src={imagem.src} alt={imagem.alt} onFechar={() => setImagem(undefined)} />}
    </>
  );
};

export default VisualizadorImagem;
