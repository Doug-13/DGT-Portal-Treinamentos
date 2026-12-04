import * as React from 'react';

import {
  IParteResponsavel,
  LIMITE_NOMES_RESPONSAVEL,
  textoDaParte
} from '../../services/fluxo/ResolvedorResponsaveis';

// ============================================================
// RESPONSÁVEIS DA ETAPA (resumo com "e mais N" clicável)
//
// Mostra os primeiros nomes de cada responsável; quando há mais,
// "e mais N" vira um botão que expande a lista completa ali mesmo
// (e "mostrar menos" recolhe). Cada responsável é um grupo de partes
// (descreverResolvidoPartes); grupos e partes são separados por " · ".
// ============================================================

export interface IResponsaveisResumoProps {
  grupos: IParteResponsavel[][];
  // Texto quando não há nenhum responsável.
  vazio?: string;
}

const estiloLink: React.CSSProperties = {
  background: 'none',
  border: 0,
  padding: 0,
  margin: 0,
  font: 'inherit',
  color: '#0E7490',
  textDecoration: 'underline',
  cursor: 'pointer'
};

const ParteResponsavel: React.FC<{ parte: IParteResponsavel }> = ({ parte }) => {

  const [aberto, setAberto] =
    React.useState(false);

  const nomes =
    parte.nomes || [];

  const ocultos =
    parte.limitado ? nomes.length - LIMITE_NOMES_RESPONSAVEL : 0;

  if (!parte.nomes || ocultos <= 0) {
    return <>{textoDaParte(parte)}</>;
  }

  const visiveis =
    aberto ? nomes : nomes.slice(0, LIMITE_NOMES_RESPONSAVEL);

  return (
    <>
      {`${parte.prefixo}: ${visiveis.join(', ')} `}
      <button
        type="button"
        style={estiloLink}
        aria-expanded={aberto}
        title={aberto ? 'Recolher a lista' : nomes.slice(LIMITE_NOMES_RESPONSAVEL).join(', ')}
        onClick={() => setAberto(!aberto)}
      >
        {aberto ? 'mostrar menos' : `e mais ${ocultos}`}
      </button>
    </>
  );
};

const ResponsaveisResumo: React.FC<IResponsaveisResumoProps> = ({
  grupos,
  vazio = '-'
}) => {

  const partes =
    grupos.reduce<IParteResponsavel[]>((lista, grupo) => lista.concat(grupo), []);

  if (partes.length === 0) {
    return <>{vazio}</>;
  }

  return (
    <>
      {
        partes.map((parte, indice) => (
          <React.Fragment key={indice}>
            {indice > 0 ? ' · ' : ''}
            <ParteResponsavel parte={parte} />
          </React.Fragment>
        ))
      }
    </>
  );
};

export default ResponsaveisResumo;
