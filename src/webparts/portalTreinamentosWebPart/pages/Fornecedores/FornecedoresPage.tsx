import * as React from 'react';

import {
  SPHttpClient
} from '@microsoft/sp-http';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  IContextoAcesso
} from '../../services/AutorizacaoService';

import {
  FornecedoresService
} from '../../services/fornecedores/FornecedoresService';

import {
  HomologacaoFluxoService
} from '../../services/fornecedores/HomologacaoFluxoService';

import {
  IDadosFornecedores
} from '../../services/fornecedores/modeloFornecedores';

import {
  calcularSituacao,
  IFornecedorComSituacao
} from '../../services/fornecedores/situacaoDocumental';

import {
  NivelColaboradores,
  PermissaoFornecedores,
  nivelColaboradoresEfetivo,
  podeConsultasManuais,
  podeGerenciarPrestadores,
  podeGerenciarTipos
} from '../../services/fornecedores/acessoColaboradores';

import {
  administraModulo
} from '../../utils/modulosPortal';

import {
  Aviso,
  COR,
  FONTE,
  Selo,
  botao,
  celula,
  celulaCabecalho,
  painel
} from '../Kits/kitsComum';

import ListaFornecedoresView from './ListaFornecedoresView';
import DetalheFornecedorView, { Secao } from './DetalheFornecedorView';
import QuadroHomologacoesView from './QuadroHomologacoesView';
import PendenciasHomologacaoView from './PendenciasHomologacaoView';
import ContratosFornecedorView from './ContratosFornecedorView';
import GestaoPrestadoresView from './GestaoPrestadoresView';
import { IContextoFluxoHomologacao } from './HomologacaoFornecedorView';
import TiposDocumentoView from './TiposDocumentoView';
import RevisaoPeriodicaPainel, { fornecedoresEmRevisao } from './RevisaoPeriodicaPainel';
import AcessosFornecedoresView from './AcessosFornecedoresView';

// ============================================================
// FORNECEDORES — HOMOLOGAÇÃO E GESTÃO (fase 1, uso interno)
//
// Abas: Visão geral · Pendências · Fornecedores · Homologações (kanban,
// só visualização) · Contratos · Tipos de documento
//
// Homologação no motor de fluxos (processo SUP-HOM): a etapa só muda
// pelos botões do fluxo, por quem responde a etapa (áreas Suprimentos e
// Jurídico). PILOTO: quem pode agir é conferido no navegador.
//
// Quem vê: quem tem o módulo "fornecedores" liberado (Usuários e
// acessos). Cadastrar fornecedor e registrar documento: qualquer um
// com o módulo. Tipos de documento e status de homologação
// (Homologado, Suspenso, Bloqueado, Descredenciado): Administrador do
// portal ou administrador do módulo ("admin:fornecedores"), que faz
// o papel da Coordenação de Suprimentos até o fluxo de aprovação
// existir. A proteção real dos dados fica nas Security Roles.
//
// Aba Acessos (só administrador do módulo): define, pessoa a pessoa,
// quem vê os colaboradores dos terceiros (Não vê / Vê sem CPF / Vê
// tudo). Ver services/fornecedores/acessoColaboradores.ts.
// ============================================================

export interface IFornecedoresPageProps {
  dataverseService?: DataverseService;
  contexto?: IContextoAcesso;
  spHttpClient?: SPHttpClient;
  siteUrl?: string;
}

type AbaFornecedores = 'visao' | 'pendencias' | 'lista' | 'homologacoes' | 'contratos' | 'prestadores' | 'tipos' | 'acessos';

const ABAS: Array<{ id: AbaFornecedores; rotulo: string }> = [
  { id: 'visao', rotulo: 'Visão geral' },
  { id: 'pendencias', rotulo: 'Pendências' },
  { id: 'lista', rotulo: 'Fornecedores' },
  { id: 'homologacoes', rotulo: 'Homologações' },
  { id: 'contratos', rotulo: 'Contratos' },
  { id: 'prestadores', rotulo: 'Gestão de prestadores terceiros' },
  { id: 'tipos', rotulo: 'Tipos de documento' },
  { id: 'acessos', rotulo: 'Acessos' }
];

// Abas que só o administrador do módulo vê.
const ABAS_ADMIN: AbaFornecedores[] = ['acessos'];

// ------------------------------------------------------------
// Visão geral
// ------------------------------------------------------------

const Indicador: React.FC<{ titulo: string; valor: number; detalhe: string; destaque?: boolean }> = ({ titulo, valor, detalhe, destaque }) => (
  <div style={{ ...painel, flex: '1 1 180px', borderTop: `4px solid ${destaque && valor > 0 ? COR.indigo : COR.ciano}` }}>
    <div style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: COR.texto2 }}>{titulo}</div>
    <div style={{ fontSize: '30px', fontWeight: 700, margin: '4px 0' }}>{valor}</div>
    <div style={{ fontSize: '12.5px', color: COR.texto2 }}>{detalhe}</div>
  </div>
);

const VisaoGeral: React.FC<{
  itens: IFornecedorComSituacao[];
  semTipos: boolean;
  administra: boolean;
  // Administrador ou permissão "Gerencia tipos de documento".
  gerenciaTipos: boolean;
  abrir: (id: string, secao?: Secao) => void;
  irParaTipos: () => void;
  abrirCicloPeriodico: (id: string) => void;
}> = ({ itens, semTipos, administra, gerenciaTipos, abrir, irParaTipos, abrirCicloPeriodico }) => {

  const ativos = itens.filter(i => i.fornecedor.ativo);
  const homologados = ativos.filter(i => i.fornecedor.status === 'Homologado').length;
  const emHomologacao = ativos.filter(i => i.fornecedor.status === 'Em homologação').length;
  const comSancao = ativos.filter(i => i.fornecedor.resultadoSancoes === 'Com registro');
  const comPendencia = ativos.filter(i => i.situacao.pendencias.length > 0);
  const totalAConferir = itens.reduce((t, i) => t + (i.aConferir || 0), 0);

  const linhas = ativos
    .filter(i => i.situacao.pendencias.length > 0 || i.fornecedor.resultadoSancoes === 'Com registro' || (i.aConferir || 0) > 0)
    .sort((a, b) =>
      (b.fornecedor.resultadoSancoes === 'Com registro' ? 1 : 0) - (a.fornecedor.resultadoSancoes === 'Com registro' ? 1 : 0) ||
      (b.aConferir || 0) - (a.aConferir || 0) ||
      b.situacao.vencidos - a.situacao.vencidos ||
      b.situacao.faltando - a.situacao.faltando ||
      b.situacao.aVencer - a.situacao.aVencer);

  return (
    <div>
      {semTipos && (
        <Aviso
          tipo="alerta"
          acao={gerenciaTipos ? <button type="button" style={botao('principal')} onClick={irParaTipos}>Configurar tipos</button> : undefined}
        >
          Nenhum tipo de documento configurado: as pendências documentais ainda não são calculadas.
          {!gerenciaTipos && ' Peça ao administrador do módulo para configurar.'}
        </Aviso>
      )}

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '18px' }}>
        <Indicador titulo="Ativos" valor={ativos.length} detalhe={`${homologados} homologados · ${emHomologacao} em homologação`} />
        <Indicador titulo="Com pendência documental" valor={comPendencia.length} detalhe="faltando, vencido ou vencendo em até 30 dias" destaque />
        <Indicador titulo="Com sanção vigente" valor={comSancao.length} detalhe="CEIS, CNEP ou CEPIM na última consulta" destaque />
        <Indicador titulo="Documentos a conferir" valor={totalAConferir} detalhe="recebidos por e-mail, aguardando tipo e datas" destaque={totalAConferir > 0} />
        {(() => {
          const rev = fornecedoresEmRevisao(itens.map(i => i.fornecedor));
          const venc = rev.filter(r => r.vencida).length;
          return <Indicador titulo="Revisão da base" valor={rev.length} detalhe={`${venc} vencida(s) · ${rev.length - venc} em até 30 dias`} destaque={venc > 0} />;
        })()}
      </div>

      <div style={{ fontSize: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em', margin: '6px 0 10px' }}>O que precisa de atenção</div>

      {linhas.length === 0
        ? <Aviso tipo="ok">Nenhuma pendência: todos os fornecedores ativos estão com documentos em dia e sem sanção vigente.</Aviso>
        : (
          <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
              <thead>
                <tr>
                  <th style={celulaCabecalho}>Fornecedor</th>
                  <th style={celulaCabecalho}>Status</th>
                  <th style={celulaCabecalho}>Sanções</th>
                  <th style={celulaCabecalho}>Vencidos</th>
                  <th style={celulaCabecalho}>Faltando</th>
                  <th style={celulaCabecalho}>A vencer</th>
                  <th style={celulaCabecalho}>A conferir</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(i => (
                  <tr key={i.fornecedor.id} onClick={() => abrir(i.fornecedor.id, (i.aConferir || 0) > 0 || i.situacao.pendencias.length > 0 ? 'documentos' : undefined)} style={{ cursor: 'pointer' }}>
                    <td style={{ ...celula, fontWeight: 600 }}>{i.fornecedor.razaoSocial}</td>
                    <td style={celula}>{i.fornecedor.status}</td>
                    <td style={celula}>
                      {i.fornecedor.resultadoSancoes === 'Com registro'
                        ? <Selo tom="indigo">! com registro</Selo>
                        : <span style={{ color: COR.texto2 }}>{i.fornecedor.resultadoSancoes}</span>}
                    </td>
                    <td style={celula}>{i.situacao.vencidos || '—'}</td>
                    <td style={celula}>{i.situacao.faltando || '—'}</td>
                    <td style={celula}>{i.situacao.aVencer || '—'}</td>
                    <td style={celula}>{i.aConferir ? <Selo tom="ciano">{i.aConferir}</Selo> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      <RevisaoPeriodicaPainel
        fornecedores={itens.map(i => i.fornecedor)}
        administra={administra}
        abrirCiclo={abrirCicloPeriodico}
        ocultarVazio
      />
    </div>
  );
};

const FornecedoresPage: React.FC<IFornecedoresPageProps> = ({ dataverseService, contexto, spHttpClient, siteUrl }) => {

  const servico = React.useMemo(
    () => (dataverseService ? new FornecedoresService(dataverseService, spHttpClient, siteUrl) : undefined),
    [dataverseService, spHttpClient, siteUrl]);

  const [dados, setDados] = React.useState<IDadosFornecedores | undefined>(undefined);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState('');
  const [mensagem, setMensagem] = React.useState('');
  const [aba, setAba] = React.useState<AbaFornecedores>('visao');
  const [aberto, setAberto] = React.useState<string | undefined>(undefined);
  const [secaoInicial, setSecaoInicial] = React.useState<Secao | undefined>(undefined);
  const [cicloPeriodico, setCicloPeriodico] = React.useState(false);
  const [qtdPendencias, setQtdPendencias] = React.useState<number | undefined>(undefined);

  // Motor de fluxos da homologação (precisa do usuário logado).
  const motor: IContextoFluxoHomologacao | undefined = React.useMemo(
    () => (dataverseService && servico && contexto
      ? { fluxo: new HomologacaoFluxoService(dataverseService, servico), contexto }
      : undefined),
    [dataverseService, servico, contexto]);

  const usuarioNome = contexto ? contexto.nome : 'Usuário';
  const administra = !!contexto && administraModulo(contexto.perfil, contexto.modulosAdministrados, 'fornecedores');

  // Acesso aos colaboradores dos terceiros. Enquanto não carrega (ou se
  // a leitura falhar), não mostra nada dos colaboradores.
  // Permissões extras (tipos de documento, consultas manuais) vêm da
  // mesma linha; na falha de leitura, nenhuma.
  const [nivelGravado, setNivelGravado] = React.useState<NivelColaboradores | undefined>(undefined);
  const [permissoes, setPermissoes] = React.useState<PermissaoFornecedores[]>([]);
  const [nivelCarregado, setNivelCarregado] = React.useState(false);
  React.useEffect(() => {
    let ativo = true;
    if (!servico || !contexto) {
      setNivelCarregado(true);
      return undefined;
    }
    servico.acessoDoUsuario(contexto.usuarioId)
      .then(a => { if (ativo) { setNivelGravado(a ? a.nivel : undefined); setPermissoes(a ? a.permissoes : []); setNivelCarregado(true); } })
      .catch(() => { if (ativo) { setNivelGravado('nenhum'); setPermissoes([]); setNivelCarregado(true); } });
    return () => { ativo = false; };
  }, [servico, contexto]);
  const gerenciaTipos = podeGerenciarTipos(administra, permissoes);
  const consultasManuais = podeConsultasManuais(permissoes);
  const gerenciaPrestadores = podeGerenciarPrestadores(administra, permissoes);
  const nivelColaboradores: NivelColaboradores = nivelCarregado
    ? nivelColaboradoresEfetivo(administra, nivelGravado)
    : 'nenhum';

  const carregar = React.useCallback(async (): Promise<void> => {
    if (!servico) {
      setErro('Serviço do Dataverse indisponível.');
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro('');
    try {
      setDados(await servico.carregar());
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setCarregando(false);
    }
  }, [servico]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  const avisar = (texto: string): void => {
    setMensagem(texto);
    window.setTimeout(() => setMensagem(''), 6000);
  };

  const comSituacao: IFornecedorComSituacao[] = React.useMemo(() => {
    if (!dados) {
      return [];
    }
    return dados.fornecedores.map(f => ({
      fornecedor: f,
      situacao: calcularSituacao(f, dados.tipos, dados.documentos.filter(d => d.fornecedorId === f.id)),
      aConferir: dados.aConferir.filter(d => d.fornecedorId === f.id).length
    }));
  }, [dados]);

  const abrirFornecedor = (id: string, secao?: Secao, abrirCicloPeriodico: boolean = false): void => {
    setCicloPeriodico(abrirCicloPeriodico);
    setSecaoInicial(secao);
    setAberto(id);
    setAba('lista');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const fornecedorAberto = aberto && dados ? dados.fornecedores.filter(f => f.id === aberto)[0] : undefined;

  return (
    <div style={{ fontFamily: FONTE, color: COR.azul }}>

      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '16px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <div style={{ flex: 1, minWidth: '260px' }}>
          <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em' }}>Fornecedores</h2>
          <p style={{ margin: '4px 0 0', fontSize: '14px', color: COR.texto2, maxWidth: '72ch', lineHeight: 1.5 }}>
            Cadastro, documentos com validade e consultas automáticas (Receita, CEIS, CNEP, CEPIM e leniência) dos fornecedores da DGT.
          </p>
        </div>
        {administra ? <Selo tom="ciano">administrador do módulo</Selo> : <Selo tom="cinza">cadastro e documentos</Selo>}
      </div>

      <div role="tablist" aria-label="Seções de Fornecedores" style={{ display: 'flex', gap: '2px', borderBottom: `1px solid ${COR.cinzaClaro}`, marginBottom: '18px', overflowX: 'auto' }}>
        {ABAS.filter(a => (administra || ABAS_ADMIN.indexOf(a.id) < 0) && (a.id !== 'prestadores' || gerenciaPrestadores)).map(a => {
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
              {a.rotulo}{a.id === 'pendencias' && qtdPendencias ? ` (${qtdPendencias})` : ''}
            </button>
          );
        })}
      </div>

      {mensagem && <Aviso tipo="ok">{mensagem}</Aviso>}
      {erro && <Aviso tipo="alerta" acao={<button type="button" style={botao('secundario')} onClick={() => { carregar().catch(() => undefined); }}>Tentar de novo</button>}>{erro}</Aviso>}

      {dados && !dados.disponivel && (
        <Aviso tipo="info">
          As tabelas do módulo ainda não existem no Dataverse. Rode scripts/dataverse/criar-tabelas-fornecedores.ps1 e recarregue a página.
        </Aviso>
      )}

      {carregando && !dados && <div style={{ padding: '40px', textAlign: 'center', color: COR.texto2 }}>Carregando fornecedores…</div>}

      {dados && dados.disponivel && servico && (
        <div style={{ opacity: carregando ? 0.6 : 1, transition: 'opacity .2s' }}>

          {aba === 'visao' && (
            <VisaoGeral itens={comSituacao} semTipos={dados.tipos.length === 0} administra={administra} gerenciaTipos={gerenciaTipos} abrir={abrirFornecedor} irParaTipos={() => setAba('tipos')}
              abrirCicloPeriodico={id => abrirFornecedor(id, 'homologacao', true)} />
          )}

          {aba === 'lista' && !fornecedorAberto && (
            <ListaFornecedoresView
              servico={servico}
              itens={comSituacao}
              usuarioNome={usuarioNome}
              abrir={abrirFornecedor}
              aoCriar={async (id, aviso) => { await carregar(); avisar(aviso); setAberto(id); }}
            />
          )}

          {aba === 'lista' && fornecedorAberto && (
            <DetalheFornecedorView
              key={fornecedorAberto.id}
              servico={servico}
              fornecedor={fornecedorAberto}
              tipos={dados.tipos}
              tiposColaborador={dados.tiposColaborador}
              administra={administra}
              nivelColaboradores={nivelColaboradores}
              consultasManuais={consultasManuais}
              usuarioNome={usuarioNome}
              secaoInicial={secaoInicial}
              abrirCicloPeriodico={cicloPeriodico}
              motor={motor}
              voltar={() => setAberto(undefined)}
              aoAlterar={async aviso => { await carregar(); if (aviso) { avisar(aviso); } }}
            />
          )}

          {aba === 'homologacoes' && (
            <QuadroHomologacoesView
              servico={servico}
              fornecedores={dados.fornecedores}
              abrir={id => abrirFornecedor(id, 'homologacao')}
            />
          )}

          {aba === 'pendencias' && (
            motor
              ? (
                <PendenciasHomologacaoView
                  servico={servico}
                  fluxo={motor.fluxo}
                  contexto={motor.contexto}
                  fornecedores={dados.fornecedores}
                  administra={administra}
                  abrir={id => abrirFornecedor(id, 'homologacao')}
                  abrirCicloPeriodico={id => abrirFornecedor(id, 'homologacao', true)}
                  aoContar={setQtdPendencias}
                />
              )
              : <Aviso tipo="info">Pendências indisponíveis: usuário do portal não identificado.</Aviso>
          )}

          {aba === 'contratos' && (
            <ContratosFornecedorView
              servico={servico}
              fornecedores={dados.fornecedores}
              usuarioNome={usuarioNome}
              abrir={id => abrirFornecedor(id, 'contratos')}
            />
          )}

          {aba === 'prestadores' && gerenciaPrestadores && (
            <GestaoPrestadoresView
              servico={servico}
              fornecedores={dados.fornecedores}
              tiposColaborador={dados.tiposColaborador}
              abrir={id => abrirFornecedor(id)}
            />
          )}

          {aba === 'tipos' && (
            <TiposDocumentoView
              servico={servico}
              tipos={dados.tipos}
              tiposColaborador={dados.tiposColaborador}
              podeEditar={gerenciaTipos}
              aoAlterar={async aviso => { await carregar(); avisar(aviso); }}
            />
          )}

          {aba === 'acessos' && administra && (
            <AcessosFornecedoresView servico={servico} usuarioNome={usuarioNome} />
          )}
        </div>
      )}
    </div>
  );
};

export default FornecedoresPage;
