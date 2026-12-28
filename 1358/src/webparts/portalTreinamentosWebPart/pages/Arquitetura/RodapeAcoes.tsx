import * as React from 'react';
import * as ReactDOM from 'react-dom';

// Rodapé único de ações da Arquitetura de Soluções.
//
// A página (ArquiteturaPage) desenha uma barra no fim da tela e publica
// dois "encaixes" por contexto:
//   - fluxo: ações do fluxo (ex.: "Voltar aos dados da demanda") e a
//     caixa de comentário, quando aberta;
//   - etapa: botões da tela da etapa (ex.: "Registrar análise").
// Cada etapa usa <RodapeAcoes> e os botões aparecem nessa barra, sempre
// na mesma posição. Fora da página (testes, outro uso) os botões ficam
// no próprio lugar, alinhados à direita.

export interface IEncaixesRodape {
  fluxo: HTMLElement | null;
  comentario: HTMLElement | null;
  etapa: HTMLElement | null;
}

export const EncaixesRodapeContext = React.createContext<IEncaixesRodape>({ fluxo: null, comentario: null, etapa: null });

const RodapeAcoes: React.FC<{ encaixe?: keyof IEncaixesRodape; children?: React.ReactNode }> = ({ encaixe = 'etapa', children }) => {
  const encaixes = React.useContext(EncaixesRodapeContext);
  const destino = encaixes[encaixe];
  if (destino) {
    return ReactDOM.createPortal(children, destino);
  }
  return (
    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', marginTop: '16px' }}>
      {children}
    </div>
  );
};

export default RodapeAcoes;
