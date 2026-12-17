import * as React from 'react';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  IContextoAcesso
} from '../../services/AutorizacaoService';

import {
  ContratosService
} from '../../services/contratos/ContratosService';

import {
  IContrato,
  IDadosContratos
} from '../../services/contratos/modeloContratos';

import {
  HORARIO_SINCRONIZACAO,
  ehPendenteDeEsfera,
  entraNaLista,
  ordenarPorTermino,
  sincronizacaoAtrasada
} from '../../services/contratos/regrasContratos';

import {
  AbaContratos,
  EVENTO_ABERTURA_CONTRATOS,
  IPedidoAberturaContratos,
  consumirAberturaContratos
} from '../../services/contratos/aberturaContratos';

import {
  administraModulo
} from '../../utils/modulosPortal';

import {
  Aviso,
  COR,
  FONTE,
  Selo,
  botao
} from '../Kits/kitsComum';

import {
  dataHoraBr
} from './contratosComum';

import ListaContratosView from './ListaContratosView';
import PendenciasContratosView from './PendenciasContratosView';
import DetalheContratoView from './DetalheContratoView';

// ============================================================
// CONTRATOS — CONTRATOS DE COBRANÇA DO CIGAM (fase 1)
//
// Substitui o relatório "Contratos de Cobrança próximos da data de
// término": lista os contratos que vencem em até 180 dias (e os
// vencidos), o aviso por e-mail 70 dias antes (Power Automate) e a
// oportunidade no CRM da esfera do cliente (fase 4, atrás de flag).
//
// Abas: Vencendo · Pendências (sem esfera) · Todos os contratos.
//
// Quem vê: módulo "contratos" liberado (Usuários e acessos). Classificar
// a esfera e criar oportunidade: Administrador do
// portal ou administrador do módulo ("admin:contratos") — conferido na
// tela (no Dataverse todos são administradores da solução).
//
// Dados: tabela dgt_contrato, preenchida todo dia (~06h) pelo fluxo
// "DGT - Contratos - Receber do MaaxBot" (MaaxBot lê o CIGAM e envia),
// que também grava os avisos D-70 na fila. Não há sincronização sob
// demanda pelo portal. Ver docs/contratos.md.
// ============================================================

export interface IContratosPageProps {
  dataverseService?: DataverseService;
  contexto?: IContextoAcesso;
}

const ABAS: Array<{ id: AbaContratos; rotulo: string }> = [
  { id: 'vencendo', rotulo: 'Vencendo' },
  { id: 'pendencias', rotulo: 'Pendências' },
  { id: 'todos', rotulo: 'Todos os contratos' }
];

// Cabeçalho: a sincronização é automática (MaaxBot, todo dia por volta
// das 06h). Mostra a última concluída, avisa se a mais recente falhou
// (CT-13) e se não houve sincronização nas últimas 30 horas.
const Sincronizacao: React.FC<{ dados: IDadosContratos }> = ({ dados }) => {
  const ultima = dados.ultimaSincronizacao;
  const concluida = dados.ultimaConcluida;
  const falhou = !!ultima && ultima.situacao === 'Erro';
  const atrasada = dados.sincronizacaoDisponivel && sincronizacaoAtrasada(concluida);
  const contagens = concluida
    ? [
      concluida.lidos !== undefined ? `${concluida.lidos} contrato(s) lido(s)` : '',
      concluida.desativados ? `${concluida.desativados} desativado(s)` : ''
    ].filter(Boolean).join(' · ')
    : '';
  return (
    <div style={{ marginBottom: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '13.5px' }}>
        <span title="O MaaxBot lê os contratos ativos do CIGAM e o Power Automate grava no portal e gera os avisos D-70">
          <strong>Sincronização diária às {HORARIO_SINCRONIZACAO} (MaaxBot)</strong>
          {' · última: '}
          {concluida ? dataHoraBr(concluida.fim || concluida.solicitadoEm) : 'nenhuma concluída ainda'}
          {contagens ? ` · ${contagens}` : ''}
        </span>
      </div>
      {falhou && ultima && (
        <div style={{ marginTop: '10px' }}>
          <Aviso tipo="alerta">
            A sincronização de {dataHoraBr(ultima.fim || ultima.solicitadoEm)} falhou{ultima.erro ? `: ${ultima.erro.substring(0, 300)}` : '.'} A lista mostra os dados da última sincronização concluída.
          </Aviso>
        </div>
      )}
      {!falhou && atrasada && concluida && (
        <div style={{ marginTop: '10px' }}>
          <Aviso tipo="alerta">
            Nenhuma sincronização concluída desde {dataHoraBr(concluida.fim || concluida.solicitadoEm)}. A lista e os avisos D-70 podem estar desatualizados: confira a automação do MaaxBot e o fluxo &quot;DGT - Contratos - Receber do MaaxBot&quot;.
          </Aviso>
        </div>
      )}
      {!dados.sincronizacaoDisponivel && (
        <div style={{ marginTop: '10px' }}>
          <Aviso tipo="info">A tabela de sincronizações ainda não existe. Rode de novo scripts/dataverse/criar-tabelas-contratos.ps1.</Aviso>
        </div>
      )}
    </div>
  );
};

const ContratosPage: React.FC<IContratosPageProps> = ({ dataverseService, contexto }) => {

  const servico = React.useMemo(
    () => (dataverseService ? new ContratosService(dataverseService) : undefined),
    [dataverseService]);

  const [dados, setDados] = React.useState<IDadosContratos | undefined>(undefined);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState('');
  const [mensagem, setMensagem] = React.useState('');
  const [aba, setAba] = React.useState<AbaContratos>('vencendo');
  const [aberto, setAberto] = React.useState<IContrato | undefined>(undefined);
  const [pedidoAbertura, setPedidoAbertura] = React.useState<IPedidoAberturaContratos | undefined>(() => consumirAberturaContratos());

  const usuarioNome = contexto ? contexto.nome : 'Usuário';
  const administra = !!contexto && administraModulo(contexto.perfil, contexto.modulosAdministrados, 'contratos');
  // "Hoje" é renovado a cada carga (página aberta de um dia para o outro).
  const [hoje, setHoje] = React.useState<Date>(() => new Date());

  const carregar = React.useCallback(async (): Promise<IDadosContratos | undefined> => {
    if (!servico) {
      setErro('Serviço do Dataverse indisponível.');
      setCarregando(false);
      return undefined;
    }
    setCarregando(true);
    setErro('');
    try {
      const lidos = await servico.carregar();
      setHoje(new Date());
      setDados(lidos);
      return lidos;
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      return undefined;
    } finally {
      setCarregando(false);
    }
  }, [servico]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  // Pedido de abertura chegando com a página já aberta (aviso no canto).
  React.useEffect(() => {
    const aoPedir = (): void => {
      const novo = consumirAberturaContratos();
      if (novo) {
        setPedidoAbertura(novo);
      }
    };
    window.addEventListener(EVENTO_ABERTURA_CONTRATOS, aoPedir);
    return () => window.removeEventListener(EVENTO_ABERTURA_CONTRATOS, aoPedir);
  }, []);

  // Atende o pedido (aba ou contrato) quando os dados chegam.
  React.useEffect(() => {
    if (!pedidoAbertura || !dados || !servico) {
      return;
    }
    const pedido = pedidoAbertura;
    setPedidoAbertura(undefined);
    if (pedido.aba) {
      setAba(pedido.aba);
      setAberto(undefined);
    }
    if (pedido.contrato && dados.disponivel) {
      const codigo = pedido.contrato;
      const achado = dados.contratos.filter(c => c.codigo === codigo)[0];
      if (achado) {
        setAberto(achado);
        return;
      }
      // Pode estar inativo no CIGAM (fora da lista): procura pelo código.
      servico.obterPorCodigo(codigo)
        .then(c => {
          if (c) {
            setAberto(c);
          } else {
            setErro(`Contrato ${codigo} não encontrado no portal.`);
          }
        })
        .catch(e => setErro(String((e as Error)?.message || e)));
    }
  }, [pedidoAbertura, dados, servico]);

  const avisar = (texto: string): void => {
    setMensagem(texto);
    window.setTimeout(() => setMensagem(''), 6000);
  };

  const recarregarMantendoAberto = async (aviso: string): Promise<void> => {
    const lidos = await carregar();
    if (lidos && aberto) {
      const atual = lidos.contratos.filter(c => c.id === aberto.id)[0];
      setAberto(atual || aberto);
    }
    avisar(aviso);
  };

  const contratos = dados ? dados.contratos : [];
  const naLista = React.useMemo(() => ordenarPorTermino(contratos.filter(c => entraNaLista(c, hoje))), [contratos, hoje]);
  const pendentes = React.useMemo(() => naLista.filter(c => ehPendenteDeEsfera(c, hoje)), [naLista, hoje]);
  const todos = React.useMemo(() => ordenarPorTermino(contratos), [contratos]);

  const ultimaConcluidaTexto = dados && dados.ultimaConcluida
    ? dataHoraBr(dados.ultimaConcluida.fim || dados.ultimaConcluida.solicitadoEm)
    : '';

  return (
    <div style={{ fontFamily: FONTE, color: COR.azul }}>

      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '16px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <div style={{ flex: 1, minWidth: '260px' }}>
          <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em' }}>Contratos</h2>
          <p style={{ margin: '4px 0 0', fontSize: '14px', color: COR.texto2, maxWidth: '72ch', lineHeight: 1.5 }}>
            Contratos de cobrança do CIGAM que vencem em até 180 dias (e os vencidos), com o aviso de 70 dias e a oportunidade de renovação no CRM.
          </p>
        </div>
        {administra ? <Selo tom="ciano">administrador do módulo</Selo> : <Selo tom="cinza">consulta</Selo>}
      </div>

      <div role="tablist" aria-label="Seções de Contratos" style={{ display: 'flex', gap: '2px', borderBottom: `1px solid ${COR.cinzaClaro}`, marginBottom: '18px', overflowX: 'auto' }}>
        {ABAS.map(a => {
          const ativo = a.id === aba;
          return (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={ativo}
              onClick={() => { setAba(a.id); setAberto(undefined); }}
              style={{ padding: '10px 16px', border: 0, borderBottom: `3px solid ${ativo ? COR.ciano : 'transparent'}`, marginBottom: '-1px', background: 'none', color: COR.azul, fontWeight: ativo ? 700 : 500, fontSize: '14px', cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit' }}
            >
              {a.rotulo}{a.id === 'pendencias' && pendentes.length > 0 ? ` (${pendentes.length})` : ''}
            </button>
          );
        })}
      </div>

      {mensagem && <Aviso tipo="ok">{mensagem}</Aviso>}
      {erro && <Aviso tipo="alerta" acao={<button type="button" style={botao('secundario')} onClick={() => { carregar().catch(() => undefined); }}>Tentar de novo</button>}>{erro}</Aviso>}

      {dados && !dados.disponivel && (
        <Aviso tipo="info">
          As tabelas do módulo Contratos ainda não existem no Dataverse. Rode scripts/dataverse/criar-tabelas-contratos.ps1 e recarregue a página.
        </Aviso>
      )}

      {carregando && !dados && <div style={{ padding: '40px', textAlign: 'center', color: COR.texto2 }}>Carregando contratos…</div>}

      {dados && dados.disponivel && servico && (
        <div style={{ opacity: carregando ? 0.6 : 1, transition: 'opacity .2s' }}>

          <Sincronizacao dados={dados} />

          {contratos.length === 0 && !aberto && (
            <Aviso tipo="info">
              Aguardando a primeira sincronização: nenhum contrato veio do CIGAM ainda. Ela roda todo dia às {HORARIO_SINCRONIZACAO} (MaaxBot).
            </Aviso>
          )}

          {aberto && (
            <DetalheContratoView
              key={aberto.id}
              servico={servico}
              contrato={aberto}
              hoje={hoje}
              administra={administra}
              usuarioNome={usuarioNome}
              ultimaSincronizacao={ultimaConcluidaTexto}
              voltar={() => setAberto(undefined)}
              aoAlterar={recarregarMantendoAberto}
            />
          )}

          {!aberto && contratos.length > 0 && aba === 'vencendo' && (
            <ListaContratosView contratos={naLista} oportunidades={dados.oportunidades} hoje={hoje} nomeAba="Vencendo" todos={false} abrir={setAberto} />
          )}

          {!aberto && contratos.length > 0 && aba === 'pendencias' && (
            <PendenciasContratosView
              servico={servico}
              pendentes={pendentes}
              hoje={hoje}
              administra={administra}
              usuarioNome={usuarioNome}
              abrir={setAberto}
              aoClassificar={async aviso => { await carregar(); avisar(aviso); }}
            />
          )}

          {!aberto && contratos.length > 0 && aba === 'todos' && (
            <ListaContratosView contratos={todos} oportunidades={dados.oportunidades} hoje={hoje} nomeAba="Todos" todos abrir={setAberto} />
          )}
        </div>
      )}
    </div>
  );
};

export default ContratosPage;
