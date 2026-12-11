import * as React from 'react';

import {
  IContrato,
  IContratoOportunidade
} from '../../services/contratos/modeloContratos';

import {
  CorDias,
  corDosDias,
  contratoIndeterminado,
  diasParaTermino,
  soData,
  ultimaOportunidade
} from '../../services/contratos/regrasContratos';

import {
  avisadoNoTerminoAtual,
  contratoComAviso,
  dataPrevistaDoAviso
} from '../../services/contratos/avisoVencimento';

import {
  COR,
  Selo,
  TomSelo
} from '../Kits/kitsComum';

// ============================================================
// CONTRATOS — PEDAÇOS COMUNS DA TELA (datas, dias, aviso, esfera)
// ============================================================

export const dataBr = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
};

// Data local de um valor com hora (ex.: dgt_avisoem).
export const dataBrDeInstante = (valor: string): string => {
  const d = valor ? new Date(valor) : undefined;
  if (!d || isNaN(d.getTime())) {
    return '—';
  }
  const dois = (n: number): string => (n < 10 ? `0${n}` : String(n));
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export const dataHoraBr = (valor: string): string => {
  const d = valor ? new Date(valor) : undefined;
  return !d || isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const valorBr = (n?: number): string =>
  n === undefined ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Cores do "Dias para o término" pedidas na spec (vermelho, amarelo,
// azul), com o número sempre visível (não depende só da cor).
const CORES_DIAS: Record<CorDias, { cor: string; fundo: string }> = {
  vermelho: { cor: '#A4262C', fundo: '#FDE7E9' },
  amarelo: { cor: '#7A5300', fundo: '#FFF4CE' },
  azul: { cor: COR.azul, fundo: COR.azulClaro }
};

export const Dias: React.FC<{ contrato: IContrato; hoje: Date }> = ({ contrato, hoje }) => {
  if (contratoIndeterminado(contrato)) {
    return <span style={{ color: COR.texto2 }}>indeterminado</span>;
  }
  const dias = diasParaTermino(contrato.dataTermino, hoje);
  if (dias === undefined) {
    return <span style={{ color: COR.texto2 }}>—</span>;
  }
  const c = CORES_DIAS[corDosDias(dias)];
  return (
    <span
      title={dias < 0 ? `Vencido há ${-dias} dia(s)` : dias === 0 ? 'Vence hoje' : `Faltam ${dias} dia(s)`}
      style={{ display: 'inline-block', minWidth: '44px', textAlign: 'center', padding: '2px 8px', borderRadius: '999px', background: c.fundo, color: c.cor, fontWeight: 700, fontSize: '13px' }}
    >
      {dias}
    </span>
  );
};

const TOM_ESFERA: Record<string, TomSelo> = {
  'Público': 'azul',
  'Privado': 'ciano',
  'Sem esfera': 'indigo'
};

export const SeloEsfera: React.FC<{ contrato: IContrato }> = ({ contrato }) => (
  <Selo
    tom={TOM_ESFERA[contrato.esfera] || 'cinza'}
    titulo={contrato.esferaManual ? `Classificado no portal${contrato.esferaManualPor ? ` por ${contrato.esferaManualPor}` : ''}` : undefined}
  >
    {contrato.esfera === 'Sem esfera' ? '! Sem esfera' : contrato.esfera}{contrato.esferaManual ? ' ·' : ''}
  </Selo>
);

// Texto da coluna "Aviso".
export const textoAviso = (c: IContrato, hoje: Date): string => {
  if (avisadoNoTerminoAtual(c)) {
    return `Saiu em ${dataBrDeInstante(c.avisoEm)}`;
  }
  if (contratoComAviso(c)) {
    const previsao = dataPrevistaDoAviso(c.dataTermino, hoje);
    return previsao.quando === 'data' ? `Previsto para ${dataBr(previsao.data).substring(0, 5)}` : 'Na próxima execução';
  }
  if (c.esfera === 'Sem esfera' && !c.renovacaoAutomatica && !contratoIndeterminado(c)) {
    return 'Aguardando classificação';
  }
  return '—';
};

// Oportunidade do término atual (a mais recente).
export const oportunidadeAtual = (c: IContrato, oportunidades: IContratoOportunidade[]): IContratoOportunidade | undefined =>
  ultimaOportunidade(oportunidades.filter(o => o.contratoId === c.id && o.termino === soData(c.dataTermino)));

export const CelulaOportunidade: React.FC<{ oportunidade?: IContratoOportunidade }> = ({ oportunidade }) => {
  if (!oportunidade) {
    return <span style={{ color: COR.texto2 }}>—</span>;
  }
  if (oportunidade.situacao === 'Criada') {
    return oportunidade.linkExterno
      ? <a href={oportunidade.linkExterno} target="_blank" rel="noopener noreferrer" style={{ color: COR.azul, fontWeight: 600 }}>Criada ↗</a>
      : <Selo tom="ciano">Criada</Selo>;
  }
  if (oportunidade.situacao === 'Erro') {
    return <Selo tom="indigo" titulo={oportunidade.mensagem}>! Erro</Selo>;
  }
  return <Selo tom="cinza">Enviada</Selo>;
};

export const textoOportunidade = (oportunidade?: IContratoOportunidade): string =>
  oportunidade ? oportunidade.situacao || '' : '';
