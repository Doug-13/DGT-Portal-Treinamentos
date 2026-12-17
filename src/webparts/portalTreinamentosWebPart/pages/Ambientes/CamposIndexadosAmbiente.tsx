import * as React from 'react';

import {
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  IRegistroIndexavel,
  IResultadoReindexacao
} from '../../services/ambientes/AmbienteValoresService';

import {
  metadadosGravados
} from '../../services/ambientes/valoresIndexados';

import {
  COR,
  botao
} from '../Orcamento/orcamentoComum';

// ============================================================
// VALORES DOS CAMPOS PARA CONSULTA (configuração do ambiente)
//
// Mostra quais campos do processo são gravados em dgt_ambientevalor
// (todos os de valor simples e os de tabela, célula a célula) e
// permite ao Administrador do Sistema regravar os registros
// existentes (ex.: na primeira vez, ou depois de mudar os campos).
// ============================================================

// O que a tela precisa do serviço (facilita o teste).
export interface IServicoCamposIndexados {
  verificar(): Promise<boolean>;
  reindexar(
    registros: IRegistroIndexavel[],
    metadados: IFluxoMetadado[] | undefined,
    aoProgredir?: (feitos: number, total: number) => void
  ): Promise<IResultadoReindexacao>;
}

export interface ICamposIndexadosAmbienteProps {
  metadados: IFluxoMetadado[] | undefined;
  registros: IRegistroIndexavel[];
  servico?: IServicoCamposIndexados;
  podeReindexar: boolean;
}

const CamposIndexadosAmbiente: React.FC<ICamposIndexadosAmbienteProps> = props => {

  const gravados = metadadosGravados(props.metadados);
  const simples = gravados.filter(item => item.tipo !== 'tabela');
  const tabelas = gravados.filter(item => item.tipo === 'tabela');
  const foraDaTabela = (props.metadados || []).filter(item => item.tipo !== 'titulo' && gravados.indexOf(item) < 0);

  const [tabela, setTabela] = React.useState<'verificando' | 'ok' | 'ausente' | 'erro'>('verificando');
  const [progresso, setProgresso] = React.useState<{ feitos: number; total: number } | undefined>(undefined);
  const [resultado, setResultado] = React.useState<IResultadoReindexacao | undefined>(undefined);

  React.useEffect(() => {
    let ativo = true;
    if (!props.servico) {
      setTabela('erro');
      return;
    }
    props.servico.verificar()
      .then(existe => { if (ativo) { setTabela(existe ? 'ok' : 'ausente'); } })
      .catch(() => { if (ativo) { setTabela('erro'); } });
    return () => { ativo = false; };
  }, [props.servico]);

  const reindexar = async (): Promise<void> => {
    if (!props.servico) {
      return;
    }
    setResultado(undefined);
    setProgresso({ feitos: 0, total: props.registros.length });
    try {
      const r = await props.servico.reindexar(props.registros, props.metadados, (feitos, total) => setProgresso({ feitos, total }));
      setResultado(r);
    } catch (erro) {
      setResultado({ registros: 0, linhas: 0, erros: [erro instanceof Error ? erro.message : String(erro)] });
    } finally {
      setProgresso(undefined);
    }
  };

  return (
    <>
      <div>
        Os valores dos campos são gravados também na tabela <code>dgt_ambientevalor</code> a cada ação do fluxo,
        para filtros, dashboards e Power BI. O valor original continua no registro.
      </div>
      <div style={{ marginTop: '4px' }}>
        {gravados.length === 0
          ? 'O processo ainda não tem campos.'
          : <>
            <strong>{simples.length}</strong> campo(s) com um valor por registro
            {tabelas.length > 0 && <> e <strong>{tabelas.length}</strong> tabela(s) gravada(s) célula a célula ({tabelas.map(item => item.rotulo).join(', ')})</>}.
            {foraDaTabela.length > 0 && <> Ficam só no registro: {foraDaTabela.map(item => item.rotulo).join(', ')} (avaliação, componente ou arquivo).</>}
          </>}
      </div>

      {tabela === 'ausente' && (
        <div role="alert" style={{ marginTop: '6px', color: '#7C2D12' }}>
          A tabela <code>dgt_ambientevalor</code> ainda não existe: rode o script <code>criar-tabelas-ambientes.ps1</code>. Até lá, nada é gravado nela e o resto funciona normalmente.
        </div>
      )}

      {props.podeReindexar && tabela === 'ok' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
          <button
            type="button"
            disabled={!!progresso || props.registros.length === 0}
            onClick={() => { reindexar().catch(() => undefined); }}
            style={botao('secundario', !!progresso || props.registros.length === 0)}
            title="Regrava os valores de todos os registros deste ambiente: use na primeira vez e depois de mudar os campos do processo."
          >
            {progresso ? `Regravando ${progresso.feitos} de ${progresso.total}...` : `Reindexar registros (${props.registros.length})`}
          </button>
        </div>
      )}

      {resultado && (
        <div role="status" style={{ marginTop: '6px', whiteSpace: 'pre-line', color: resultado.erros.length > 0 ? '#7C2D12' : '#107C10' }}>
          {resultado.erros.length === 0
            ? `✓ ${resultado.registros} registro(s) regravado(s), ${resultado.linhas} valor(es) na tabela.`
            : `${resultado.registros} registro(s) regravado(s); ${resultado.erros.length} com problema:\n${resultado.erros.slice(0, 5).join('\n')}`}
        </div>
      )}

      {gravados.length > 0 && (
        <div style={{ marginTop: '4px', color: COR.texto2 }}>
          No Power BI, relacione <code>dgt_ambientevalor</code> a <code>dgt_ambienteregistro</code> pela coluna Registro e filtre pela Chave do campo (nas tabelas, também pela Coluna).
        </div>
      )}
    </>
  );
};

export default CamposIndexadosAmbiente;
