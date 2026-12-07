import * as React from 'react';

import {
  IFalhaEnvioIntegracao,
  IIntegracao,
  IRecebimentoIntegracao,
  IntegracaoAdminService
} from '../../services/integracoes/IntegracaoAdminService';

import {
  estilosIntegracao as e
} from './estilosIntegracao';

// ============================================================
// INTEGRAÇÕES › MONITORAMENTO (só Administrador)
//
//  Recebimentos . últimos pacotes recebidos, com o registro criado ou o
//                 erro; "Reprocessar" devolve um erro para a fila.
//  Falhas ....... envios das saídas que falharam (Erro de Automação); o
//                 sucesso aparece no próprio sistema de destino.
// ============================================================

export interface IMonitoramentoIntegracaoProps {
  servico: IntegracaoAdminService;
  integracao: IIntegracao;
}

const COR_SITUACAO: Record<string, string> = {
  processado: '#11683f', ok: '#11683f', erro: '#a4262c', pendente: '#8a5a00', processando: '#1f4e96', ignorado: '#64748b'
};

const dataHora = (valor: string): string => {
  const data = new Date(valor);
  return valor && !isNaN(data.getTime())
    ? data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '';
};

const Selo: React.FC<{ valor: string }> = ({ valor }) => (
  <span style={{ fontWeight: 700, color: COR_SITUACAO[valor] || '#0b1f3a' }}>{valor || '—'}</span>
);

const MonitoramentoIntegracao: React.FC<IMonitoramentoIntegracaoProps> = (props) => {

  const { servico, integracao } = props;
  const celula = e.celula;
  const cabecalho = e.celulaCabecalho;
  const botao = e.botao;

  const [ocupado, setOcupado] = React.useState(false);
  const [recebimentos, setRecebimentos] = React.useState<IRecebimentoIntegracao[]>([]);
  const [falhas, setFalhas] = React.useState<IFalhaEnvioIntegracao[]>([]);
  const [erroListas, setErroListas] = React.useState('');

  const carregarListas = async (): Promise<void> => {
    setErroListas('');
    try {
      const [lidosRecebimentos, lidasFalhas] = await Promise.all([
        servico.listarRecebimentos(integracao.nome),
        servico.listarFalhasEnvio(integracao.nome).catch(() => [] as IFalhaEnvioIntegracao[])
      ]);
      setRecebimentos(lidosRecebimentos);
      setFalhas(lidasFalhas);
    } catch (falha) {
      setErroListas(falha instanceof Error ? falha.message : String(falha));
    }
  };

  React.useEffect(() => {
    carregarListas().catch(() => undefined);
  }, [integracao.id]);

  const reprocessar = async (id: string): Promise<void> => {
    setOcupado(true);
    try {
      await servico.reprocessar(id);
      await carregarListas();
    } catch (falha) {
      setErroListas(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setOcupado(false);
    }
  };

  if (!integracao.conectorDisponivel) {
    return <div style={e.nota}>O conector ainda não foi criado neste ambiente. Rode scripts/dataverse/criar-integracoes-conector.ps1.</div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <strong style={{ fontSize: '13px', color: '#0b1f3a' }}>Últimos recebimentos</strong>
        <button type="button" style={botao} disabled={ocupado} onClick={() => { carregarListas().catch(() => undefined); }}>Atualizar</button>
      </div>
      {erroListas && <div style={{ marginTop: '6px', fontSize: '12px', color: '#a4262c' }}>{erroListas}</div>}
      <div style={{ overflowX: 'auto', marginTop: '6px', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={cabecalho}>Recebido</th><th style={cabecalho}>Entrada</th><th style={cabecalho}>Id de origem</th>
              <th style={cabecalho}>Situação</th><th style={cabecalho}>Registro</th><th style={cabecalho}>Mensagem</th><th style={cabecalho} />
            </tr>
          </thead>
          <tbody>
            {recebimentos.length === 0 && <tr><td style={celula} colSpan={7}>Nenhum recebimento.</td></tr>}
            {recebimentos.map(item => (
              <tr key={item.id}>
                <td style={celula}>{dataHora(item.criadoEm)}</td>
                <td style={celula}>{item.rota}</td>
                <td style={{ ...celula, wordBreak: 'break-all' }}>{item.idExterno}</td>
                <td style={celula}><Selo valor={item.situacao} />{item.tentativas > 1 ? ` (${item.tentativas}×)` : ''}</td>
                <td style={celula}>{item.registroCodigo}</td>
                <td style={{ ...celula, whiteSpace: 'pre-wrap', maxWidth: '260px' }}>{item.mensagem}</td>
                <td style={celula}>
                  {item.situacao === 'erro' && (
                    <button type="button" style={botao} disabled={ocupado} onClick={() => { reprocessar(item.id).catch(() => undefined); }}>Reprocessar</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <strong style={{ display: 'block', marginTop: '16px', fontSize: '13px', color: '#0b1f3a' }}>Falhas de envio</strong>
      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
        Registradas em Erro de Automação (fluxo “Integração {integracao.nome}”). Envios que deram certo aparecem no sistema de destino.
      </div>
      <div style={{ overflowX: 'auto', marginTop: '6px', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={cabecalho}>Quando</th><th style={cabecalho}>Saída · evento</th>
              <th style={cabecalho}>Mensagem</th><th style={cabecalho}>Detalhes</th><th style={cabecalho}>Tratativa</th>
            </tr>
          </thead>
          <tbody>
            {falhas.length === 0 && <tr><td style={celula} colSpan={5}>Nenhuma falha de envio.</td></tr>}
            {falhas.map(item => (
              <tr key={item.id}>
                <td style={celula}>{dataHora(item.ocorridoEm)}</td>
                <td style={celula}>{item.etapa}</td>
                <td style={{ ...celula, whiteSpace: 'pre-wrap', maxWidth: '280px', color: '#a4262c' }}>{item.mensagem}</td>
                <td style={{ ...celula, whiteSpace: 'pre-wrap', maxWidth: '280px', wordBreak: 'break-all' }}>{item.detalhes}</td>
                <td style={celula}>{item.tratativa}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MonitoramentoIntegracao;
