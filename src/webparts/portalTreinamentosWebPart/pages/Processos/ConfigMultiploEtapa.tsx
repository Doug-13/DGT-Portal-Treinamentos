import * as React from 'react';

import {
  IConfigMultiplo,
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  conferirConfigMultiplo
} from '../../services/fluxo/multiploFluxo';

// ============================================================
// ATIVIDADE MÚLTIPLA — aba "Geral e prazo" da etapa
//
// Liga a etapa como múltipla (paralela): uma instância por linha da
// tabela escolhida, cada uma para o usuário da coluna "Responsável".
// ============================================================

const COR_AZUL = '#202A44';
const COR_BORDA = '#D9D9D6';

const rotulo: React.CSSProperties = {
  display: 'block', fontSize: '11px', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: COR_AZUL, marginBottom: '4px'
};

const entrada: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', minHeight: '34px', border: `1px solid ${COR_BORDA}`, borderRadius: '6px',
  padding: '5px 8px', fontFamily: 'inherit', fontSize: '13px', color: COR_AZUL, background: '#FFFFFF'
};

export interface IConfigMultiploEtapaProps {
  nomeEtapa: string;
  multiplo?: IConfigMultiplo;
  metadados: IFluxoMetadado[];
  editavel: boolean;
  onAlterar: (multiplo: IConfigMultiplo | undefined) => void;
}

const ConfigMultiploEtapa: React.FC<IConfigMultiploEtapaProps> = ({ nomeEtapa, multiplo, metadados, editavel, onAlterar }) => {

  const tabelas = metadados.filter(item => item.tipo === 'tabela');
  const tabela = multiplo ? tabelas.find(item => item.chave === multiplo.tabela) : undefined;
  const colunas = (tabela && tabela.colunas) || [];
  const avisos = multiplo ? conferirConfigMultiplo(nomeEtapa, multiplo, metadados) : [];

  const ligar = (ativo: boolean): void => {
    if (!ativo) {
      onAlterar(undefined);
      return;
    }
    // Sugere a primeira tabela com coluna Usuário.
    const sugerida = tabelas.find(item => (item.colunas || []).some(coluna => coluna.tipo === 'usuario')) || tabelas[0];
    const colunaUsuario = sugerida ? (sugerida.colunas || []).find(coluna => coluna.tipo === 'usuario') : undefined;
    onAlterar({ tabela: sugerida ? sugerida.chave : '', colunaResponsavel: colunaUsuario ? colunaUsuario.chave : '', visao: 'todas' });
  };

  const alterar = (parcial: Partial<IConfigMultiplo>): void => {
    if (multiplo) {
      onAlterar({ ...multiplo, ...parcial });
    }
  };

  const seletorColuna = (titulo: string, valor: string | undefined, aoMudar: (valor: string | undefined) => void, filtro?: (tipo: string) => boolean, vazio: string = '(nenhuma)'): React.ReactNode => (
    <label style={{ ...rotulo, textTransform: 'none', letterSpacing: 0, fontSize: '12px' }}>
      {titulo}
      <select value={valor || ''} disabled={!editavel || !tabela} onChange={evento => aoMudar(evento.target.value || undefined)} style={{ ...entrada, marginTop: '3px' }}>
        <option value="">{vazio}</option>
        {colunas.filter(coluna => !filtro || filtro(coluna.tipo)).map(coluna => <option key={coluna.chave} value={coluna.chave}>{coluna.rotulo} ({coluna.chave})</option>)}
      </select>
    </label>
  );

  return (
    <fieldset style={{ border: `1px solid ${COR_BORDA}`, borderRadius: '6px', padding: '8px 12px', margin: 0 }}>
      <legend style={{ ...rotulo, padding: '0 6px', marginBottom: 0 }}>Atividade múltipla</legend>
      <label style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13px' }}>
        <input type="checkbox" checked={!!multiplo} disabled={!editavel || tabelas.length === 0} onChange={evento => ligar(evento.target.checked)} />
        <span>
          <strong>Uma instância por linha de uma tabela (paralela)</strong>
          <span style={{ display: 'block', fontSize: '12px', color: '#5B6576' }}>
            Cada linha (ex.: cada ação do plano 5W2H) vira uma instância desta atividade para o usuário da coluna escolhida.
            Cada um responde os campos da atividade na sua instância; a etapa só segue quando todas forem concluídas.
            No desenho, a etapa ganha o marcador ||| .
            {tabelas.length === 0 && ' Crie antes um campo do tipo Tabela com uma coluna do tipo Usuário.'}
          </span>
        </span>
      </label>

      {multiplo && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '8px', marginTop: '10px' }}>
          <label style={{ ...rotulo, textTransform: 'none', letterSpacing: 0, fontSize: '12px' }}>
            Tabela que gera as instâncias
            <select
              aria-label="Tabela que gera as instâncias"
              value={multiplo.tabela}
              disabled={!editavel}
              onChange={evento => alterar({ tabela: evento.target.value, colunaResponsavel: '', colunaIdentificador: undefined, colunaDescricao: undefined })}
              style={{ ...entrada, marginTop: '3px' }}
            >
              <option value="">Escolha…</option>
              {tabelas.map(item => <option key={item.chave} value={item.chave}>{item.rotulo} ({item.chave})</option>)}
            </select>
          </label>
          {seletorColuna('Responsável (coluna Usuário)', multiplo.colunaResponsavel, valor => alterar({ colunaResponsavel: valor || '' }), tipo => tipo === 'usuario', 'Escolha…')}
          {seletorColuna('Identificador (ex.: A1)', multiplo.colunaIdentificador, valor => alterar({ colunaIdentificador: valor }), undefined, '(nº da linha)')}
          {seletorColuna('Descrição (ex.: O quê)', multiplo.colunaDescricao, valor => alterar({ colunaDescricao: valor }))}
          <label style={{ ...rotulo, textTransform: 'none', letterSpacing: 0, fontSize: '12px' }}>
            O que cada responsável vê
            <select
              aria-label="O que cada responsável vê"
              value={multiplo.visao}
              disabled={!editavel}
              onChange={evento => alterar({ visao: evento.target.value === 'propria' ? 'propria' : 'todas' })}
              style={{ ...entrada, marginTop: '3px' }}
            >
              <option value="todas">Todas as linhas e respostas (só a sua editável)</option>
              <option value="propria">Só a sua linha e a sua resposta</option>
            </select>
          </label>
        </div>
      )}

      {avisos.length > 0 && (
        <div style={{ marginTop: '8px', fontSize: '12px', color: '#B54708' }}>
          {avisos.map(aviso => <div key={aviso}>⚠ {aviso}</div>)}
        </div>
      )}
    </fieldset>
  );
};

export default ConfigMultiploEtapa;
