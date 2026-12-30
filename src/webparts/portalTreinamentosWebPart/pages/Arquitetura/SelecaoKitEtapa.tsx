import * as React from 'react';
import RodapeAcoes from './RodapeAcoes';

import {
  CAMERAS_OCR,
  CAMERAS_VIDEO,
  CONTROLADORES_PORTA,
  ESTRUTURAS,
  IInfoKit,
  KITS,
  SWITCHES,
  idCamera,
  idSwitch
} from '../../services/bom/catalogoKits';

import {
  IAlertaBom,
  IAlteracaoAplicada,
  IAlteracaoItemKit,
  IItemBom,
  IPontoKit,
  ISelecaoKit,
  ISoftwaresKit,
  TipoPonto,
  chaveKitDoPonto,
  csvDoBom,
  ehBridgefy,
  kitsAplicados,
  mesmoItem,
  montarBom,
  nomeKitDoPonto,
  novoIdAlteracao,
  normalizarSelecao,
  parametrosDoPonto,
  novoPonto,
  selecaoVazia,
  switchDe
} from '../../services/bom/montadorBom';

import {
  COR,
  FONTE,
  botao,
  campo
} from './arquiteturaComum';

import {
  IconeKit,
  NomeIconeKit
} from './IconesKit';

import SeletorServidor from './SeletorServidor';

import {
  ISelecaoSoftwaresBridgefy,
  ORIGENS_SOFTWARES_BRIDGEFY,
  adicionalDataDaChave,
  PLANO_DATA_EXISTENTE,
  normalizarSoftwaresBridgefy,
  opcoesBridgefy
} from '../../services/bom/softwaresBridgefyBom';

import {
  ROTULO_SEM_CODIGO,
  faixaPopulacao,
  rotuloStatus,
  softwareSelecionavel
} from '../../services/bom/catalogoSoftwares';

import {
  MapaPrecos,
  formatarMoeda,
  totalizarItens,
  valorDoItem
} from '../../services/bom/valoresBom';

import {
  HistoricoAlteracoes,
  IDadosAlteracaoItem,
  INegociacaoNoItem,
  ModalAlterarItem,
  quemQuando
} from './AlteracoesItensKit';

// ============================================================
// ETAPA 3 — SELEÇÃO DE KIT (montador de B.O.M.)
//
//   ┌ Projeto: VMS, IPX, W-Access ────────────────────────┐
//   ├ Servidores da central (seletor por memorial) ───────┤
//   ├ Softwares do projeto (Bridgefy Data, GO, Ela Segura) ┤
//   ├ Pontos do projeto (cartões) + Adicionar ponto ──────┤
//   │ Configurar ponto            │ Kit gerado             │
//   │ (tipo, soluções, câmeras,   │ (kits aplicados,       │
//   │  equipamentos)              │  resumo, itens)        │
//   └ Barra de ações (salvar / concluir) ─────────────────┘
// ============================================================

export interface ISelecaoKitEtapaProps {
  selecaoInicial?: ISelecaoKit;
  semColuna: boolean;
  canal: string;
  salvando: boolean;
  somenteLeitura: boolean;
  onSalvar: (selecao: ISelecaoKit, concluir: boolean) => Promise<void>;
  // Simulador da aba Kits: monta a lista normalmente, mas sem a
  // barra de salvar/concluir (não existe B.O.M. por trás).
  modoSimulacao?: boolean;
  // Uso dentro de uma etapa de fluxo (campo "Componente"): avisa a
  // cada alteração; o fluxo grava e conclui pelos botões da etapa.
  onAlterar?: (selecao: ISelecaoKit) => void;
  // Quem está usando: vai para o histórico das trocas de itens.
  usuarioNome?: string;
  usuarioId?: string;
  // Valores unitários do CIGAM por código (aba Kits). Sem o mapa, a
  // tela não mostra as colunas de valor.
  precos?: MapaPrecos;
  // Negociação do Suprimentos: só salva (sem "Concluir seleção de kit").
  semConcluir?: boolean;
  rotuloSalvar?: string;
  // Etapa Suprimentos: "Alterar valor" e preço do item que entra na troca.
  negociacao?: INegociacaoNoItem;
}

const VERDE = '#107C10';
const VERMELHO = '#B42318';
const AMBAR = '#B45309';

const DESCRICAO_TIPO: Record<TipoPonto, string> = {
  torre: 'PRFV · até 4 câmeras · giroled 128 LEDs',
  mini: 'Braço metálico · até 2 câmeras · parede ou poste',
  box: 'Caixa · 2 domes fixas · só vídeo',
  portaEletroduto: 'Eletroímã · eletroduto PVC aparente',
  portaDutotec: 'Fechadura · canaleta Dutotec',
  catraca: 'Catraca pedestal · rack e switch no ponto'
};

const NOME_CURTO: Record<TipoPonto, string> = {
  torre: 'Torre',
  mini: 'Wallfix (Mini)',
  box: 'Box',
  portaEletroduto: 'Porta — eletroduto',
  portaDutotec: 'Porta — dutotec',
  catraca: 'Catraca'
};

// Kits que o arquiteto pode escolher: os do sistema e os configurados
// na aba Kits (ativos), na ordem definida lá. O kit atual do ponto
// aparece mesmo se tiver sido desativado depois.
const kitsDoGrupo = (grupo: IInfoKit['grupo'], atual?: string): IInfoKit[] =>
  KITS.filter(k => k.grupo === grupo && (k.ativo || k.chave === atual));

const descricaoKit = (k: IInfoKit): string => {
  if (k.sistema) {
    return DESCRICAO_TIPO[k.modelo];
  }
  if (k.modelo === 'torre' || k.modelo === 'box' || k.modelo === 'mini') {
    const p = parametrosDoPonto({ tipo: k.modelo, kit: k.chave });
    return p ? `Base ${NOME_CURTO[k.modelo]} · até ${p.maxCameras} câmeras${p.aceitaOcr ? ' · aceita LPR' : ' · só vídeo'}${k.ativo ? '' : ' · desativado'}` : NOME_CURTO[k.modelo];
  }
  return `Base ${NOME_CURTO[k.modelo]}${k.ativo ? '' : ' · desativado'}`;
};

// ------------------------------------------------------------
// Elementos visuais
// ------------------------------------------------------------

const painel: React.CSSProperties = {
  background: '#FFFFFF',
  border: `1px solid ${COR.borda}`,
  borderRadius: '14px',
  padding: '18px 20px'
};

const subPainel = (ativo: boolean): React.CSSProperties => ({
  border: `1px solid ${COR.borda}`,
  borderRadius: '12px',
  padding: '12px 14px',
  background: ativo ? '#FFFFFF' : COR.fundo,
  opacity: ativo ? 1 : 0.55
});

const rotuloCampo: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 700,
  color: COR.azul,
  margin: '0 0 5px'
};

const tituloSubPainel: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '7px',
  marginBottom: '10px',
  color: COR.azul,
  fontWeight: 800,
  fontSize: '13.5px'
};

const dica: React.CSSProperties = {
  fontSize: '11.5px',
  color: COR.texto2,
  marginTop: '5px',
  lineHeight: 1.4
};

const TituloPainel: React.FC<{ icone: NomeIconeKit; texto: string; extra?: React.ReactNode }> = ({ icone, texto, extra }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
    <IconeKit nome={icone} tamanho={20} cor={COR.indigo} />
    <h3 style={{ margin: 0, fontSize: '16px', color: COR.azul }}>{texto}</h3>
    <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', alignItems: 'center' }}>{extra}</div>
  </div>
);

const Numero: React.FC<{ valor: number; aoMudar: (n: number) => void; minimo?: number; maximo?: number; desabilitado?: boolean; largura?: string }> =
  ({ valor, aoMudar, minimo = 0, maximo = 999999, desabilitado, largura }) => (
    <input
      type="number"
      min={minimo}
      max={maximo}
      value={valor}
      disabled={desabilitado}
      onChange={e => aoMudar(Math.max(minimo, Math.min(maximo, Math.floor(Number(e.target.value) || 0))))}
      style={{ ...campo, width: largura || '100%' }}
    />
  );

// Cartão selecionável (tipo de ponto / solução).
const Ladrilho: React.FC<{
  icone: NomeIconeKit;
  titulo: string;
  descricao: string;
  marcado: boolean;
  desabilitado?: boolean;
  caixa?: boolean;
  onClick: () => void;
}> = ({ icone, titulo, descricao, marcado, desabilitado, caixa, onClick }) => (
  <button
    type="button"
    disabled={desabilitado}
    onClick={onClick}
    aria-pressed={marcado}
    style={{
      display: 'flex',
      gap: '10px',
      alignItems: 'flex-start',
      textAlign: 'left',
      padding: '12px',
      borderRadius: '12px',
      border: `${marcado ? 2 : 1}px solid ${marcado ? COR.ciano : COR.borda}`,
      background: marcado ? '#E6F9FC' : '#FFFFFF',
      cursor: desabilitado ? 'not-allowed' : 'pointer',
      opacity: desabilitado ? 0.45 : 1,
      fontFamily: FONTE,
      minHeight: '64px'
    }}
  >
    {caixa
      ? (
        <span style={{ width: '20px', height: '20px', borderRadius: '5px', border: `2px solid ${marcado ? COR.ciano : '#C5CBD3'}`, background: marcado ? COR.ciano : '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '1px' }}>
          {marcado && <IconeKit nome="check" tamanho={14} cor="#FFFFFF" />}
        </span>
      )
      : (
        <span style={{ width: '34px', height: '34px', borderRadius: '9px', background: marcado ? COR.azul : COR.fundo, color: marcado ? '#FFFFFF' : COR.azul, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <IconeKit nome={icone} tamanho={19} />
        </span>
      )}
    <span>
      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', color: COR.azul }}>
        {caixa && <IconeKit nome={icone} tamanho={15} cor={COR.indigo} />}
        {titulo}
      </strong>
      <span style={{ display: 'block', fontSize: '11.5px', color: COR.texto2, marginTop: '2px', lineHeight: 1.35 }}>{descricao}</span>
    </span>
  </button>
);

const Segmentado: React.FC<{ opcoes: Array<{ id: string; texto: string; icone?: NomeIconeKit }>; valor: string; desabilitado?: boolean; onMudar: (id: string) => void }> =
  ({ opcoes, valor, desabilitado, onMudar }) => (
    <div style={{ display: 'inline-flex', background: COR.fundo, border: `1px solid ${COR.borda}`, borderRadius: '10px', padding: '3px', gap: '3px' }}>
      {opcoes.map(o => (
        <button
          key={o.id}
          type="button"
          disabled={desabilitado}
          onClick={() => onMudar(o.id)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            border: 0, borderRadius: '8px', padding: '6px 12px',
            background: valor === o.id ? COR.azul : 'transparent',
            color: valor === o.id ? '#FFFFFF' : COR.azul,
            fontWeight: 700, fontSize: '12.5px', cursor: desabilitado ? 'default' : 'pointer', fontFamily: FONTE
          }}
        >
          {o.icone && <IconeKit nome={o.icone} tamanho={15} />}
          {o.texto}
        </button>
      ))}
    </div>
  );

const Estatistica: React.FC<{ valor: string; rotulo: string; alerta?: boolean }> = ({ valor, rotulo, alerta }) => (
  <div style={{ flex: '1 1 0', background: COR.fundo, border: `1px solid ${alerta ? '#F3B8B3' : COR.borda}`, borderRadius: '12px', padding: '12px 8px', textAlign: 'center' }}>
    <div style={{ fontSize: '22px', fontWeight: 800, color: alerta ? VERMELHO : COR.azul, lineHeight: 1.1 }}>{valor}</div>
    <div style={{ fontSize: '11.5px', color: COR.texto2, marginTop: '4px' }}>{rotulo}</div>
  </div>
);

const ListaAlertas: React.FC<{ alertas: IAlertaBom[]; mostrarOrigem?: boolean }> = ({ alertas, mostrarOrigem }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: '12px 0' }}>
    {alertas.map((a, i) => (
      <div
        key={i}
        style={{
          display: 'flex', gap: '8px', alignItems: 'flex-start',
          background: a.nivel === 'erro' ? '#FDE7E9' : '#FFF4E5',
          color: a.nivel === 'erro' ? VERMELHO : '#7C2D12',
          borderRadius: '8px', padding: '7px 10px', fontSize: '12.5px', lineHeight: 1.4
        }}
      >
        <IconeKit nome="alerta" tamanho={15} />
        <span>{mostrarOrigem && <strong>{a.origem}: </strong>}{a.mensagem}</span>
      </div>
    ))}
  </div>
);

// Tabela de itens. Na visão do ponto mostra também os itens
// removidos (riscados, logo acima do que entrou no lugar) e o botão
// de trocar/cancelar cada item.
// Botão quadrado das ações por linha (trocar, cancelar, desfazer).
// Declarado antes de TabelaItens por causa da regra no-use-before-define.
const botaoLinha = (desabilitado: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  width: '30px', height: '30px', borderRadius: '7px',
  border: `1px solid ${COR.borda}`, background: '#FFFFFF', color: COR.indigo,
  cursor: desabilitado ? 'not-allowed' : 'pointer', opacity: desabilitado ? 0.5 : 1
});

const TabelaItens: React.FC<{
  itens: IItemBom[];
  mostrarOrigem: boolean;
  alteracoes?: IAlteracaoAplicada[];
  onTrocar?: (item: IItemBom) => void;
  onDesfazer?: (registro: IAlteracaoAplicada) => void;
  bloqueado?: boolean;
  precos?: MapaPrecos;
  // Etapa Suprimentos: preço negociado (aparece abaixo do preço do CIGAM).
  negociadoDe?: (codigo: string) => number | undefined;
}> = ({ itens, mostrarOrigem, alteracoes, onTrocar, onDesfazer, bloqueado, precos, negociadoDe }) => {

  const comValores = !!precos;
  const numero: React.CSSProperties = { padding: '8px 12px', verticalAlign: 'top', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' };
  const semValorCel = (texto: string): React.ReactElement => <span style={{ color: AMBAR, fontSize: '11.5px', fontWeight: 700 }}>{texto}</span>;
  const totais = totalizarItens(itens, precos);

  const aplicadas = (alteracoes || []).filter(a => a.situacao === 'aplicada');
  const comAcoes = !!onTrocar || !!onDesfazer;
  const usadas: string[] = [];

  // Removidos cujo substituto é esta linha.
  const removidosAntes = (item: IItemBom): IAlteracaoAplicada[] => {
    if (!item.substituto) {
      return [];
    }
    const lista = aplicadas.filter(a =>
      usadas.indexOf(a.alteracao.id) < 0 && a.alteracao.adicionado && mesmoItem(a.alteracao.adicionado, item));
    lista.forEach(a => usadas.push(a.alteracao.id));
    return lista;
  };

  const celula: React.CSSProperties = { padding: '8px 12px', verticalAlign: 'top' };
  const codigo: React.CSSProperties = { ...celula, fontFamily: 'Consolas, monospace', fontSize: '12px', color: COR.texto2, whiteSpace: 'nowrap' };

  const linhaRemovida = (a: IAlteracaoAplicada): React.ReactElement => (
    <tr key={`rem-${a.alteracao.id}`} style={{ borderTop: `1px solid ${COR.borda}`, background: '#FEF6F5' }}>
      <td style={{ ...codigo, textDecoration: 'line-through' }}>{a.alteracao.removido.codigo || 'sem código'}</td>
      <td style={celula}>
        <div style={{ color: COR.texto2, fontWeight: 600, textDecoration: 'line-through' }}>{a.alteracao.removido.descricao}</div>
        <div style={{ fontSize: '11.5px', color: VERMELHO, marginTop: '2px' }}>
          {a.alteracao.acao === 'substituir' ? 'Removido · substituído' : 'Cancelado'} por {quemQuando(a.alteracao.por, a.alteracao.em)}
        </div>
        <div style={{ fontSize: '11.5px', color: COR.texto2 }}>Motivo: {a.alteracao.motivo}</div>
      </td>
      <td style={{ ...celula, textAlign: 'right', fontWeight: 700, color: COR.texto2, textDecoration: 'line-through' }}>
        {a.quantidadeRemovida.toLocaleString('pt-BR')}
      </td>
      {comValores && (() => {
        const v = valorDoItem(precos, a.alteracao.removido.codigo);
        return (
          <>
            <td style={{ ...numero, color: COR.texto2, textDecoration: 'line-through' }}>{v !== undefined ? formatarMoeda(v) : '—'}</td>
            <td style={{ ...numero, color: COR.texto2, textDecoration: 'line-through' }} title="Fora do total: item removido">{v !== undefined ? formatarMoeda(v * a.quantidadeRemovida) : '—'}</td>
          </>
        );
      })()}
      {comAcoes && (
        <td style={{ ...celula, textAlign: 'right' }}>
          {onDesfazer && (
            <button type="button" title="Desfazer: o item volta ao kit" aria-label={`Desfazer alteração de ${a.alteracao.removido.descricao}`} disabled={bloqueado} onClick={() => onDesfazer(a)} style={botaoLinha(!!bloqueado)}>
              <IconeKit nome="desfazer" tamanho={14} />
            </button>
          )}
        </td>
      )}
    </tr>
  );

  const linhas: React.ReactElement[] = [];
  itens.forEach((i, n) => {
    removidosAntes(i).forEach(a => linhas.push(linhaRemovida(a)));
    const origemSubstituto = i.substituto
      ? aplicadas.filter(a => a.alteracao.adicionado && mesmoItem(a.alteracao.adicionado, i))
      : [];
    linhas.push(
      <tr key={`item-${n}`} style={{ borderTop: `1px solid ${COR.borda}`, background: i.substituto ? '#EEF8F0' : i.pendente ? '#FFF8EC' : undefined }}>
        <td style={codigo}>
          {i.codigo || <span style={{ color: AMBAR, fontWeight: 700, fontFamily: FONTE }}>sem código</span>}
        </td>
        <td style={celula}>
          <div style={{ color: COR.azul, fontWeight: 600 }}>{i.descricao}</div>
          <div style={{ fontSize: '11.5px', color: COR.texto2, marginTop: '1px' }}>
            {i.categoria}{mostrarOrigem ? ` · ${i.origem}` : ''}
          </div>
          {i.substituto && (
            <div style={{ fontSize: '11.5px', color: VERDE, marginTop: '2px', fontWeight: 600 }}>
              {origemSubstituto.length > 0
                ? origemSubstituto.map(a => `Adicionado no lugar de ${a.alteracao.removido.descricao} por ${quemQuando(a.alteracao.por, a.alteracao.em)}`).join(' · ')
                : 'Entrou por substituição manual'}
            </div>
          )}
        </td>
        <td style={{ ...celula, textAlign: 'right', fontWeight: 800, color: COR.azul }}>
          {i.quantidade.toLocaleString('pt-BR')}
        </td>
        {comValores && (() => {
          const v = i.codigo && !i.pendente ? valorDoItem(precos, i.codigo) : undefined;
          return (
            <>
              <td style={{ ...numero, color: COR.azul }}>
                {v !== undefined ? formatarMoeda(v) : semValorCel(i.codigo && !i.pendente ? 'sem valor' : '—')}
                {negociadoDe && i.codigo && negociadoDe(i.codigo) !== undefined && (
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#8A5A00' }} title="Preço negociado pelo Suprimentos (os cálculos usam o do CIGAM)">
                    negociado {formatarMoeda(negociadoDe(i.codigo) as number)}
                  </div>
                )}
              </td>
              <td style={{ ...numero, color: COR.azul, fontWeight: 700 }}>{v !== undefined ? formatarMoeda(v * i.quantidade) : '—'}</td>
            </>
          );
        })()}
        {comAcoes && (
          <td style={{ ...celula, textAlign: 'right', whiteSpace: 'nowrap' }}>
            {i.substituto
              ? (onDesfazer && origemSubstituto.length === 1 && (
                <button type="button" title="Desfazer a substituição" aria-label={`Desfazer substituição por ${i.descricao}`} disabled={bloqueado} onClick={() => onDesfazer(origemSubstituto[0])} style={botaoLinha(!!bloqueado)}>
                  <IconeKit nome="desfazer" tamanho={14} />
                </button>
              ))
              : (onTrocar && (
                <button type="button" title="Trocar ou cancelar este item" aria-label={`Trocar ou cancelar ${i.descricao}`} disabled={bloqueado} onClick={() => onTrocar(i)} style={botaoLinha(!!bloqueado)}>
                  <IconeKit nome="trocar" tamanho={14} />
                </button>
              ))}
          </td>
        )}
      </tr>
    );
  });
  // Cancelados sem substituto (ou cujo substituto somou em outra linha).
  aplicadas.filter(a => usadas.indexOf(a.alteracao.id) < 0).forEach(a => linhas.push(linhaRemovida(a)));

  return (
    <div style={{ overflowX: 'auto', border: `1px solid ${COR.borda}`, borderRadius: '10px' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
        <thead>
          <tr style={{ background: COR.fundo, color: COR.azul, textAlign: 'left' }}>
            <th style={{ padding: '9px 12px' }}>Código</th>
            <th style={{ padding: '9px 12px' }}>Item</th>
            <th style={{ padding: '9px 12px', textAlign: 'right' }}>Qtd.</th>
            {comValores && <th style={{ padding: '9px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>Valor unit.</th>}
            {comValores && <th style={{ padding: '9px 12px', textAlign: 'right' }}>Total</th>}
            {comAcoes && <th style={{ padding: '9px 12px', width: '1%' }}><span style={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Ações</span></th>}
          </tr>
        </thead>
        <tbody>{linhas}</tbody>
        {comValores && itens.length > 0 && (
          <tfoot>
            <tr style={{ borderTop: `2px solid ${COR.azul}`, background: COR.fundo }}>
              <td colSpan={4} style={{ padding: '9px 12px', fontSize: '12.5px', color: COR.texto2 }}>
                <strong style={{ color: COR.azul }}>Total</strong>
                {totais.semValor > 0 && ` · ${totais.semValor} item(ns) sem valor do CIGAM não somados`}
                {totais.semCodigo > 0 && ` · ${totais.semCodigo} sem código`}
              </td>
              <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 800, color: COR.azul, whiteSpace: 'nowrap' }}>{formatarMoeda(totais.total)}</td>
              {comAcoes && <td />}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
};

const botaoIcone = (desabilitado: boolean, perigo?: boolean): React.CSSProperties => ({
  ...botao('secundario', desabilitado),
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  minHeight: '32px',
  padding: '0 10px',
  color: perigo ? VERMELHO : COR.azul
});

// ------------------------------------------------------------
// Tela
// ------------------------------------------------------------

const SelecaoKitEtapa: React.FC<ISelecaoKitEtapaProps> = ({
  selecaoInicial,
  semColuna,
  canal,
  salvando,
  somenteLeitura,
  onSalvar,
  modoSimulacao,
  semConcluir = false,
  rotuloSalvar,
  negociacao,
  onAlterar,
  usuarioNome,
  usuarioId,
  precos
}) => {

  const [selecao, setSelecao] = React.useState<ISelecaoKit>(() => normalizarSelecao(selecaoInicial || selecaoVazia()));
  const [pontoId, setPontoId] = React.useState<string>('');
  const [alterado, setAlterado] = React.useState(false);
  const [visaoKit, setVisaoKit] = React.useState<'ponto' | 'projeto'>('ponto');
  const [menuNovo, setMenuNovo] = React.useState(false);
  const [trocando, setTrocando] = React.useState<IItemBom | undefined>();
  const [verHistorico, setVerHistorico] = React.useState(false);
  const [largo, setLargo] = React.useState<boolean>(typeof window !== 'undefined' ? window.innerWidth >= 1100 : true);

  React.useEffect(() => {
    const aoRedimensionar = (): void => setLargo(window.innerWidth >= 1100);
    window.addEventListener('resize', aoRedimensionar);
    return () => window.removeEventListener('resize', aoRedimensionar);
  }, []);

  React.useEffect(() => {
    const nova = normalizarSelecao(selecaoInicial || selecaoVazia());
    setSelecao(nova);
    setPontoId(nova.pontos.length > 0 ? nova.pontos[0].id : '');
    setAlterado(false);
  }, [selecaoInicial]);

  // precos chega junto com o catálogo de kits/softwares do Dataverse:
  // recalcula quando ele muda.
  const resultado = React.useMemo(() => montarBom(selecao), [selecao, precos]);
  const totalProjeto = React.useMemo(() => totalizarItens(resultado.itens, precos), [resultado, precos]);

  // Bloqueio: não sai dos kits com item sem código ou sem valor do CIGAM
  // (o total do projeto, o HH e o lançamento no CIGAM dependem dele).
  const pendenciasValor = React.useMemo((): string[] => {
    if (!precos) {
      return ['Os valores do CIGAM ainda não foram carregados.'];
    }
    const semCodigo = resultado.itens.filter(i => !i.codigo || i.pendente).map(i => i.descricao);
    const semValor = resultado.itens
      .filter(i => i.codigo && !i.pendente && valorDoItem(precos, i.codigo) === undefined)
      .map(i => `${i.codigo} (${i.descricao})`);
    const lista: string[] = [];
    if (semValor.length > 0) {
      lista.push(`${semValor.length} item(ns) sem valor do CIGAM: ${semValor.join('; ')}.`);
    }
    if (semCodigo.length > 0) {
      lista.push(`${semCodigo.length} item(ns) sem código do CIGAM: ${semCodigo.join('; ')}.`);
    }
    return lista;
  }, [resultado, precos]);

  // Campo "Componente" do fluxo: repassa cada alteração (não a 1ª carga).
  const primeiraCarga = React.useRef(true);
  React.useEffect(() => {
    if (primeiraCarga.current) {
      primeiraCarga.current = false;
      return;
    }
    if (onAlterar) {
      onAlterar(selecao);
    }
  }, [selecao]);
  const erros = resultado.alertas.filter(a => a.nivel === 'erro');
  const bloqueado = somenteLeitura || salvando;
  const sw = selecao.softwares;
  const temAcesso = selecao.pontos.some(p => !ehBridgefy(p.tipo));

  const ponto = selecao.pontos.find(p => p.id === pontoId) || selecao.pontos[0];
  const grupoPonto = ponto ? resultado.porPonto.find(g => g.ponto.id === ponto.id) : undefined;
  const alertasPonto = ponto ? resultado.alertas.filter(a => a.origem === ponto.nome) : [];
  const errosDoPonto = (p: IPontoKit): number => erros.filter(e => e.origem === p.nome).length;

  // ---------------- alterações ----------------

  const mudarSoftwares = (parcial: Partial<ISoftwaresKit>): void => {
    setSelecao(atual => ({ ...atual, softwares: { ...atual.softwares, ...parcial } }));
    setAlterado(true);
  };

  const bf = normalizarSoftwaresBridgefy(sw.bridgefy);
  const opcoesBf = opcoesBridgefy();

  const mudarBridgefy = (parcial: Partial<ISelecaoSoftwaresBridgefy>): void => {
    setSelecao(atual => ({
      ...atual,
      softwares: { ...atual.softwares, bridgefy: normalizarSoftwaresBridgefy({ ...normalizarSoftwaresBridgefy(atual.softwares.bridgefy), ...parcial }) }
    }));
    setAlterado(true);
  };

  const mudarAdicionalData = (chave: string, quantidade: number): void => {
    const adicionais = { ...bf.dataAdicionais };
    if (quantidade > 0) {
      adicionais[chave] = quantidade;
    } else {
      delete adicionais[chave];
    }
    mudarBridgefy({ dataAdicionais: adicionais });
  };

  const mudarPonto = (parcial: Partial<IPontoKit>): void => {
    if (!ponto) {
      return;
    }
    setSelecao(atual => ({ ...atual, pontos: atual.pontos.map(p => (p.id === ponto.id ? { ...p, ...parcial } : p)) }));
    setAlterado(true);
  };

  const adicionarPonto = (kit: IInfoKit): void => {
    const novo = { ...novoPonto(kit.modelo, 0, kit.chave), nome: `Ponto ${selecao.pontos.length + 1}` };
    setSelecao(atual => ({ ...atual, pontos: [...atual.pontos, novo] }));
    setPontoId(novo.id);
    setVisaoKit('ponto');
    setMenuNovo(false);
    setAlterado(true);
  };

  // Troca o kit do ponto. Mesmo modelo: mantém a configuração (câmeras,
  // soluções...). Outro modelo: recomeça, mantendo nome e quantidade.
  const trocarKit = (kit: IInfoKit): void => {
    if (!ponto || chaveKitDoPonto(ponto) === kit.chave) {
      return;
    }
    if (ponto.tipo === kit.modelo) {
      mudarPonto({ kit: kit.chave === kit.modelo ? undefined : kit.chave });
      return;
    }
    mudarPonto({ ...novoPonto(kit.modelo, 0, kit.chave), kit: kit.chave === kit.modelo ? undefined : kit.chave, id: ponto.id, nome: ponto.nome, quantidade: ponto.quantidade });
  };

  const duplicarPonto = (): void => {
    if (!ponto) {
      return;
    }
    const copia = { ...ponto, id: novoPonto(ponto.tipo, 0).id, nome: `${ponto.nome} (cópia)` };
    setSelecao(atual => ({ ...atual, pontos: [...atual.pontos, copia] }));
    setPontoId(copia.id);
    setAlterado(true);
  };

  const removerPonto = (): void => {
    if (!ponto || !window.confirm(`Remover "${ponto.nome}"?`)) {
      return;
    }
    const restantes = selecao.pontos.filter(p => p.id !== ponto.id);
    setSelecao(atual => ({ ...atual, pontos: restantes }));
    setPontoId(restantes.length > 0 ? restantes[0].id : '');
    setAlterado(true);
  };

  // Soluções: ligar/desligar ajusta as câmeras correspondentes.
  const alternarSolucao = (chave: 'safeCity' | 'smartDetect' | 'faceDetect' | 'safeWay'): void => {
    if (!ponto || !ehBridgefy(ponto.tipo)) {
      return;
    }
    const estrutura = parametrosDoPonto(ponto) || ESTRUTURAS[ponto.tipo];
    const novo = !ponto[chave];
    const parcial: Partial<IPontoKit> = { [chave]: novo };

    if (chave === 'safeWay') {
      parcial.camerasOcr = novo ? Math.max(1, ponto.camerasOcr) : 0;
      if (novo && ponto.camerasVideo + 1 > estrutura.maxCameras) {
        parcial.camerasVideo = Math.max(0, estrutura.maxCameras - 1);
      }
    }
    if ((chave === 'safeCity' || chave === 'faceDetect') && novo && ponto.camerasVideo === 0) {
      parcial.camerasVideo = 1;
    }
    if (chave === 'safeCity' && !novo) {
      parcial.smartDetect = false;
    }
    if (chave === 'smartDetect' && novo) {
      parcial.safeCity = true;
    }

    const usaVideo =
      (parcial.safeCity !== undefined ? parcial.safeCity : ponto.safeCity) ||
      (parcial.faceDetect !== undefined ? parcial.faceDetect : ponto.faceDetect) ||
      sw.vms !== 'safeCity';

    if (!usaVideo) {
      parcial.camerasVideo = 0;
    }

    mudarPonto(parcial);
  };

  // ---------------- trocar / cancelar itens do kit ----------------

  const registrarAlteracao = (dados: IDadosAlteracaoItem): void => {
    if (!ponto || !trocando) {
      return;
    }
    // Etapa Suprimentos: cancelar item não é permitido.
    if (negociacao && dados.acao === 'remover') {
      return;
    }
    const nova: IAlteracaoItemKit = {
      id: novoIdAlteracao(),
      acao: dados.acao,
      removido: { codigo: trocando.codigo, descricao: trocando.descricao, categoria: trocando.categoria },
      ...(dados.adicionado ? { adicionado: dados.adicionado } : {}),
      ...(dados.quantidadePorPonto !== undefined ? { quantidadePorPonto: dados.quantidadePorPonto } : {}),
      motivo: dados.motivo,
      por: usuarioNome || '',
      ...(usuarioId ? { porId: usuarioId } : {}),
      em: new Date().toISOString()
    };
    mudarPonto({ alteracoes: [...(ponto.alteracoes || []), nova] });
    setTrocando(undefined);
    // Suprimentos: preço negociado do item que entrou.
    if (negociacao && dados.adicionado && dados.adicionado.codigo && dados.valorNegociado !== undefined) {
      negociacao.onAlterarValor(dados.adicionado.codigo, dados.valorNegociado, dados.motivo);
    }
  };

  // Desfazer não apaga: marca a alteração como desfeita (quem, quando).
  const desfazerAlteracao = (registro: IAlteracaoAplicada): void => {
    if (!ponto) {
      return;
    }
    const a = registro.alteracao;
    const motivo = window.prompt(
      `Desfazer a ${a.acao === 'substituir' ? 'substituição' : 'remoção'} de "${a.removido.descricao}"? O item volta ao kit e a alteração fica no histórico como desfeita.\n\nMotivo (opcional):`,
      ''
    );
    if (motivo === null) {
      return;
    }
    mudarPonto({
      alteracoes: (ponto.alteracoes || []).map(x => (x.id === a.id
        ? {
          ...x,
          desfeita: {
            por: usuarioNome || '',
            ...(usuarioId ? { porId: usuarioId } : {}),
            em: new Date().toISOString(),
            ...(motivo.trim() ? { motivo: motivo.trim() } : {})
          }
        }
        : x))
    });
  };

  const baixarCsv = (): void => {
    const blob = new Blob(['\ufeff' + csvDoBom(resultado)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bom-selecao-kit.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const salvar = (concluir: boolean): void => {
    if (concluir && pendenciasValor.length > 0) {
      return;
    }
    onSalvar(selecao, concluir)
      .then(() => setAlterado(false))
      .catch(() => undefined);
  };

  // ---------------- projeto (softwares) ----------------

  const blocoProjeto = (
    <div style={{ ...painel, marginBottom: '14px', display: 'flex', gap: '18px', flexWrap: 'wrap', alignItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <IconeKit nome="kit" tamanho={20} cor={COR.indigo} />
        <strong style={{ color: COR.azul, fontSize: '14px' }}>Projeto</strong>
        <span style={{ background: COR.fundo, border: `1px solid ${COR.borda}`, borderRadius: '999px', padding: '3px 10px', fontSize: '12px', color: COR.azul, fontWeight: 700 }}>
          Canal: {canal || '—'}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '12.5px', color: COR.texto2, fontWeight: 700 }}>VMS</span>
        <Segmentado
          valor={sw.vms}
          desabilitado={bloqueado}
          onMudar={id => mudarSoftwares({ vms: id as ISoftwaresKit['vms'] })}
          opcoes={[
            { id: 'safeCity', texto: 'Safe City (nuvem)', icone: 'nuvem' },
            { id: 'digifort', texto: 'Digifort', icone: 'servidor' },
            { id: 'milestone', texto: 'Milestone', icone: 'servidor' }
          ]}
        />
      </div>

      {sw.vms === 'digifort' && (
        <>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: COR.azul, cursor: 'pointer' }} title="Analíticos por IA (IP Extreme) — roda sobre o Digifort">
            <input type="checkbox" checked={sw.ipx} disabled={bloqueado} onChange={e => mudarSoftwares({ ipx: e.target.checked })} />
            <strong>IPX Analytics</strong>
          </label>
          {sw.ipx && (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: COR.azul }}>
                Pacotes
                <Numero valor={sw.ipxPacotes} aoMudar={n => mudarSoftwares({ ipxPacotes: n })} minimo={1} maximo={9} desabilitado={bloqueado} largura="60px" />
              </label>
              <label title="Decisão pendente — código a levantar" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: COR.azul, cursor: 'pointer' }}>
                <input type="checkbox" checked={sw.ipxIntegracao} disabled={bloqueado} onChange={e => mudarSoftwares({ ipxIntegracao: e.target.checked })} />
                Licença de integração
              </label>
            </>
          )}
        </>
      )}

      {temAcesso && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto', flexWrap: 'wrap' }}>
          <IconeKit nome="chave" tamanho={17} cor={COR.indigo} />
          <strong style={{ fontSize: '12.5px', color: COR.azul }}>W-Access</strong>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: COR.azul }} title="1 licença a cada 1000 cadastros">
            Cadastros de face
            <Numero valor={sw.waccessCadastros} aoMudar={n => mudarSoftwares({ waccessCadastros: n })} desabilitado={bloqueado} largura="90px" />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: COR.azul }} title="1 licença a cada 2 conexões simultâneas">
            Canais de visualização
            <Numero valor={sw.waccessCanais} aoMudar={n => mudarSoftwares({ waccessCanais: n })} maximo={999} desabilitado={bloqueado} largura="70px" />
          </label>
        </div>
      )}
    </div>
  );

  // ---------------- softwares Bridgefy do projeto ----------------

  const alertasSoftwares = resultado.alertas.filter(a => ORIGENS_SOFTWARES_BRIDGEFY.indexOf(a.origem) >= 0);

  const seloPendencia = (texto: string | null): React.ReactNode => texto
    ? <span title={texto} style={{ marginLeft: '6px', fontSize: '11px', fontWeight: 700, color: AMBAR, whiteSpace: 'nowrap' }}>! pendência</span>
    : null;

  const blocoSoftwares = (
    <div style={{ ...painel, marginBottom: '14px' }}>
      <TituloPainel
        icone="kit"
        texto="Softwares do projeto"
        extra={<span style={{ fontSize: '12px', color: COR.texto2 }}>Bridgefy Data, GO e Ela Segura · valem para o projeto inteiro</span>}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
        <Ladrilho
          caixa
          icone="radar"
          titulo="Data"
          descricao="Indicadores e dashboards · pacotes Basic, Business e Enterprise"
          marcado={bf.data}
          desabilitado={bloqueado}
          onClick={() => mudarBridgefy({ data: !bf.data })}
        />
        <Ladrilho
          caixa
          icone="pin"
          titulo="GO"
          descricao="Despacho de ocorrências · app por usuário"
          marcado={bf.go}
          desabilitado={bloqueado}
          onClick={() => mudarBridgefy({ go: !bf.go, elaSegura: bf.go ? false : bf.elaSegura })}
        />
        <Ladrilho
          caixa
          icone="pessoas"
          titulo="Ela Segura"
          descricao={!opcoesBf.elaSeguraDisponivel
            ? `Módulo do GO · ${ROTULO_SEM_CODIGO}`
            : bf.go ? 'Módulo do GO · licença por porte do município' : 'Módulo do GO · marque o GO primeiro'}
          marcado={bf.elaSegura}
          desabilitado={bloqueado || !bf.go || (!opcoesBf.elaSeguraDisponivel && !bf.elaSegura)}
          onClick={() => mudarBridgefy({ elaSegura: !bf.elaSegura })}
        />
      </div>

      {(bf.data || bf.go) && (
        <div style={{ display: 'grid', gridTemplateColumns: largo && bf.data && bf.go ? 'minmax(0, 1.4fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '10px', marginTop: '12px', alignItems: 'start' }}>

          {bf.data && (
            <div style={subPainel(true)}>
              <div style={tituloSubPainel}><IconeKit nome="radar" tamanho={17} cor={COR.indigo} /> Data</div>
              <label style={rotuloCampo} htmlFor="bf-data-pacote">Pacote</label>
              <select id="bf-data-pacote" value={bf.dataPacote} disabled={bloqueado} onChange={e => mudarBridgefy({ dataPacote: e.target.value })} style={campo}>
                <option value="">Escolha o pacote…</option>
                {opcoesBf.pacotesData.map(p => (
                  <option key={p.referencia} value={p.referencia} disabled={!p.selecionavel && p.referencia !== bf.dataPacote}>
                    {p.nome} — start {p.referencia} + mensal {p.referencia}-M{p.selecionavel ? '' : ` · ${p.motivoBloqueio}`}
                  </option>
                ))}
                <option value={PLANO_DATA_EXISTENTE}>Cliente já tem plano ativo (só adicionais)</option>
              </select>
              <div style={dica}>O pacote entra com o start e o mensal, 1 de cada.</div>

              <div style={{ ...rotuloCampo, marginTop: '12px' }}>Adicionais (quantidade)</div>
              <div style={{ display: 'grid', gridTemplateColumns: largo ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: '6px 12px' }}>
                {opcoesBf.adicionaisData.map(a => {
                  const pode = softwareSelecionavel(a);
                  const qtd = bf.dataAdicionais[a.chave] || 0;
                  return (
                    <label key={a.chave} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: COR.azul }} title={pode ? undefined : ROTULO_SEM_CODIGO}>
                      <Numero valor={qtd} aoMudar={n => mudarAdicionalData(a.chave, n)} maximo={9999} desabilitado={bloqueado || (!pode && qtd === 0)} largura="72px" />
                      <span style={{ minWidth: 0 }}>
                        <strong>{a.referencia}</strong> {a.nome}
                        {a.status !== 'ok' && seloPendencia(a.pendencia || rotuloStatus(a.status))}
                      </span>
                    </label>
                  );
                })}
              </div>
              {Object.keys(bf.dataAdicionais)
                .filter(chave => !opcoesBf.adicionaisData.some(a => a.chave === chave))
                .map(chave => {
                  const atual = adicionalDataDaChave(chave);
                  return (
                    <label key={chave} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: AMBAR, marginTop: '6px' }}>
                      <Numero valor={bf.dataAdicionais[chave]} aoMudar={n => mudarAdicionalData(chave, n)} maximo={9999} desabilitado={bloqueado} largura="72px" />
                      <span>
                        {atual
                          ? <><strong>{atual.referencia}</strong> {atual.nome} · escolha antiga{atual.ativo ? '' : ' · desativado: zere a quantidade'}</>
                          : <>Adicional fora do catálogo ({chave}): zere a quantidade</>}
                      </span>
                    </label>
                  );
                })}
              <div style={dica}>Horas, usuários ou pacotes, conforme o adicional. Só entram os que tiverem quantidade.</div>
            </div>
          )}

          {bf.go && (
            <div style={subPainel(true)}>
              <div style={tituloSubPainel}><IconeKit nome="pin" tamanho={17} cor={COR.indigo} /> GO</div>
              <label style={rotuloCampo}>
                Usuários do app de despacho
                {opcoesBf.despacho && opcoesBf.despacho.status !== 'ok' && seloPendencia(opcoesBf.despacho.pendencia || rotuloStatus(opcoesBf.despacho.status))}
                <span style={{ display: 'block', marginTop: '5px', fontWeight: 400 }}>
                  <Numero
                    valor={bf.goUsuariosDespacho}
                    aoMudar={n => mudarBridgefy({ goUsuariosDespacho: n })}
                    maximo={99999}
                    desabilitado={bloqueado || (bf.goUsuariosDespacho === 0 && (!opcoesBf.despacho || !softwareSelecionavel(opcoesBf.despacho)))}
                    largura="110px"
                  />
                </span>
              </label>
              <div style={dica}>{opcoesBf.despacho ? `${opcoesBf.despacho.nome} (${opcoesBf.despacho.referencia}).` : 'App de despacho não encontrado no catálogo de softwares.'}</div>

              {bf.elaSegura && (
                <div style={{ marginTop: '12px' }}>
                  <label style={rotuloCampo} htmlFor="bf-ela-porte">Ela Segura — porte do município</label>
                  <select id="bf-ela-porte" value={bf.elaSeguraPorte} disabled={bloqueado} onChange={e => mudarBridgefy({ elaSeguraPorte: e.target.value })} style={campo}>
                    <option value="">Escolha o porte…</option>
                    {opcoesBf.portesElaSegura.map(p => (
                      <option key={p.chave} value={p.chave} disabled={!softwareSelecionavel(p) && p.chave !== bf.elaSeguraPorte}>
                        {p.referencia} — {faixaPopulacao(p) || p.nome}{softwareSelecionavel(p) ? '' : ` · ${ROTULO_SEM_CODIGO}`}
                      </option>
                    ))}
                  </select>
                  <div style={dica}>1 licença do porte escolhido.</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {alertasSoftwares.length > 0 && <ListaAlertas alertas={alertasSoftwares} mostrarOrigem />}
    </div>
  );

  // ---------------- pontos (cartões) ----------------

  const blocoPontos = (
    <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', marginBottom: '14px', alignItems: 'stretch' }}>
      {selecao.pontos.map(p => {
        const ativo = !!ponto && p.id === ponto.id;
        const nErros = errosDoPonto(p);
        const resumo = ehBridgefy(p.tipo)
          ? `${p.camerasVideo} vídeo · ${(parametrosDoPonto(p) || ESTRUTURAS[p.tipo]).aceitaOcr ? p.camerasOcr : 0} LPR`
          : p.tipo === 'catraca'
            ? `${p.catracas + p.catracasPne} catraca(s)`
            : '1 leitora';
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => { setPontoId(p.id); setVisaoKit('ponto'); setMenuNovo(false); }}
            style={{
              display: 'flex', gap: '10px', alignItems: 'center', flexShrink: 0, minWidth: '190px', textAlign: 'left',
              padding: '10px 12px', borderRadius: '12px', cursor: 'pointer', fontFamily: FONTE,
              border: `${ativo ? 2 : 1}px solid ${ativo ? COR.ciano : nErros ? '#F3B8B3' : COR.borda}`,
              background: ativo ? '#E6F9FC' : '#FFFFFF'
            }}
          >
            <span style={{ width: '34px', height: '34px', borderRadius: '9px', background: ativo ? COR.azul : COR.fundo, color: ativo ? '#FFFFFF' : COR.azul, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <IconeKit nome={p.tipo as NomeIconeKit} tamanho={19} />
            </span>
            <span style={{ minWidth: 0 }} title={nomeKitDoPonto(p)}>
              <strong style={{ display: 'block', fontSize: '13px', color: COR.azul, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }}>
                {p.nome}{p.quantidade > 1 ? ` ×${p.quantidade}` : ''}
              </strong>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', color: nErros ? VERMELHO : COR.texto2, whiteSpace: 'nowrap' }}>
                {nErros > 0
                  ? <><IconeKit nome="alerta" tamanho={12} /> {nErros} erro(s)</>
                  : `${chaveKitDoPonto(p) === p.tipo ? NOME_CURTO[p.tipo] : nomeKitDoPonto(p)} · ${resumo}`}
              </span>
            </span>
          </button>
        );
      })}

      {!somenteLeitura && (
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => setMenuNovo(!menuNovo)}
            aria-pressed={menuNovo}
            style={{
              display: 'flex', gap: '8px', alignItems: 'center', height: '100%', minHeight: '58px', padding: '0 16px',
              borderRadius: '12px', border: `${menuNovo ? 2 : 1}px ${menuNovo ? 'solid' : 'dashed'} ${COR.indigo}`, background: menuNovo ? '#E8EAF8' : '#F5F7FF', color: COR.indigo,
              fontWeight: 700, fontSize: '13px', cursor: 'pointer', fontFamily: FONTE
            }}
          >
            <IconeKit nome="mais" tamanho={17} /> Adicionar ponto
          </button>
        </div>
      )}
    </div>
  );

  // Escolha do tipo do novo ponto: na própria tela (painel da
  // esquerda), sem janela. Aparece sozinha quando não há pontos.
  const escolhaTipo = (
    <div style={painel}>
      <TituloPainel
        icone="pin"
        texto={selecao.pontos.length === 0 ? 'Comece adicionando o primeiro ponto' : 'Que tipo de ponto?'}
        extra={selecao.pontos.length > 0 && (
          <button type="button" style={botaoIcone(false)} onClick={() => setMenuNovo(false)}>Cancelar</button>
        )}
      />
      <p style={{ fontSize: '13px', color: COR.texto2, margin: '-6px 0 14px' }}>
        Escolha o kit do ponto (os kits configurados na aba Kits aparecem aqui). Depois informe as soluções e quantas câmeras ou leitoras ele tem — a lista é montada automaticamente.
      </p>
      {(['Bridgefy', 'Controle de acesso'] as const).map(grupo => (
        <div key={grupo} style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '.05em', textTransform: 'uppercase', color: COR.texto2, marginBottom: '6px' }}>{grupo}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
            {kitsDoGrupo(grupo).map(k => (
              <Ladrilho
                key={k.chave}
                icone={k.modelo as NomeIconeKit}
                titulo={k.sistema ? NOME_CURTO[k.modelo] : k.nome}
                descricao={descricaoKit(k)}
                marcado={false}
                desabilitado={bloqueado}
                onClick={() => adicionarPonto(k)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  // ---------------- configurar ponto ----------------

  const renderizarConfigurar = (): React.ReactElement => {

    if (!ponto || menuNovo) {
      return somenteLeitura && !ponto
        ? <div style={{ ...painel, color: COR.texto2, fontSize: '13px' }}>Nenhum ponto cadastrado.</div>
        : escolhaTipo;
    }

    const bridgefy = ehBridgefy(ponto.tipo);
    const estrutura = parametrosDoPonto(ponto);
    const usaVideo = bridgefy && (ponto.safeCity || ponto.faceDetect || sw.vms !== 'safeCity');
    const usaLpr = bridgefy && !!estrutura && estrutura.aceitaOcr && ponto.safeWay;
    const swPonto = switchDe(ponto.switchId);

    return (
      <div style={painel}>
        <TituloPainel
          icone="pin"
          texto="Configurar ponto"
          extra={!somenteLeitura && (
            <>
              <button type="button" title="Duplicar ponto" style={botaoIcone(bloqueado)} disabled={bloqueado} onClick={duplicarPonto}>
                <IconeKit nome="copiar" tamanho={15} /> Duplicar
              </button>
              <button type="button" title="Remover ponto" style={botaoIcone(bloqueado, true)} disabled={bloqueado} onClick={removerPonto}>
                <IconeKit nome="lixeira" tamanho={15} /> Remover
              </button>
            </>
          )}
        />

        {/* nome e quantidade */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '12px', marginBottom: '16px' }}>
          <div>
            <label style={rotuloCampo}>Nome do ponto</label>
            <input value={ponto.nome} disabled={bloqueado} onChange={e => mudarPonto({ nome: e.target.value })} style={campo} />
          </div>
          <div>
            <label style={rotuloCampo} title="Quantos pontos iguais a este o projeto tem">Pontos iguais</label>
            <Numero valor={ponto.quantidade} aoMudar={n => mudarPonto({ quantidade: n })} minimo={1} maximo={999} desabilitado={bloqueado} />
          </div>
        </div>

        {/* tipo */}
        <label style={rotuloCampo}>{bridgefy ? 'Kit (estrutura)' : 'Kit (tipo de ponto)'}</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px', marginBottom: '16px' }}>
          {kitsDoGrupo(bridgefy ? 'Bridgefy' : 'Controle de acesso', chaveKitDoPonto(ponto)).map(k => (
            <Ladrilho
              key={k.chave}
              icone={k.modelo as NomeIconeKit}
              titulo={k.sistema ? NOME_CURTO[k.modelo] : k.nome}
              descricao={descricaoKit(k)}
              marcado={chaveKitDoPonto(ponto) === k.chave}
              desabilitado={bloqueado}
              onClick={() => trocarKit(k)}
            />
          ))}
        </div>

        {bridgefy && estrutura && (
          <>
            {/* soluções */}
            <label style={rotuloCampo}>Soluções no ponto</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              {sw.vms === 'safeCity'
                ? <Ladrilho caixa icone="nuvem" titulo="Safe City" descricao="VMS em nuvem · RTMP · licença por câmera" marcado={ponto.safeCity} desabilitado={bloqueado} onClick={() => alternarSolucao('safeCity')} />
                : <Ladrilho caixa icone="servidor" titulo={`${sw.vms === 'milestone' ? 'Milestone' : 'Digifort'} (VMS do projeto)`} descricao="Servidor e licenças pelo seletor de servidor" marcado desabilitado onClick={() => undefined} />}
              <Ladrilho caixa icone="radar" titulo="Smart Detect" descricao="Módulo do Safe City · licença inclusa" marcado={ponto.smartDetect} desabilitado={bloqueado || sw.vms !== 'safeCity'} onClick={() => alternarSolucao('smartDetect')} />
              <Ladrilho caixa icone="rosto" titulo="Face Detect" descricao="Facial · SFTP · licença por câmera" marcado={ponto.faceDetect} desabilitado={bloqueado} onClick={() => alternarSolucao('faceDetect')} />
              <Ladrilho caixa icone="placa" titulo="Safe Way" descricao={estrutura.aceitaOcr ? 'Leitura de placas · SFTP · licença por faixa' : 'O Box não comporta câmera OCR/LPR'} marcado={ponto.safeWay && estrutura.aceitaOcr} desabilitado={bloqueado || !estrutura.aceitaOcr} onClick={() => alternarSolucao('safeWay')} />
            </div>
            <div style={{ ...dica, marginBottom: '16px' }}>
              Safe City e Safe Way nunca usam a mesma câmera: ponto com vídeo e placas leva duas.
            </div>

            {/* câmeras */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '16px' }}>
              <div style={subPainel(usaVideo)}>
                <div style={tituloSubPainel}><IconeKit nome="camera" tamanho={17} cor={COR.indigo} /> Videomonitoramento</div>
                <label style={rotuloCampo}>Câmeras</label>
                <Numero valor={ponto.camerasVideo} aoMudar={n => mudarPonto({ camerasVideo: n })} maximo={estrutura.maxCameras} desabilitado={bloqueado || !usaVideo} />
                <label style={{ ...rotuloCampo, marginTop: '10px' }}>Modelo</label>
                <select value={ponto.modeloVideo} disabled={bloqueado || !usaVideo} onChange={e => mudarPonto({ modeloVideo: e.target.value })} style={campo}>
                  {CAMERAS_VIDEO.map(c => (
                    <option key={idCamera(c)} value={idCamera(c)}>
                      {c.modelo}{c.padrao ? ' · padrão' : ''}{c.zoomOptico ? ' · zoom' : ''}{c.codigo ? '' : ' · sem código'}
                    </option>
                  ))}
                </select>
              </div>

              <div style={subPainel(usaLpr)}>
                <div style={tituloSubPainel}><IconeKit nome="placa" tamanho={17} cor={COR.indigo} /> Leitura de placas (LPR)</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div>
                    <label style={rotuloCampo}>Câmeras</label>
                    <Numero valor={ponto.camerasOcr} aoMudar={n => mudarPonto({ camerasOcr: n })} maximo={estrutura.maxCameras} desabilitado={bloqueado || !usaLpr} />
                  </div>
                  <div>
                    <label style={rotuloCampo} title="A licença Safe Way é por faixa monitorada">Faixas/câmera</label>
                    <Numero valor={ponto.faixasPorOcr} aoMudar={n => mudarPonto({ faixasPorOcr: n })} minimo={1} maximo={4} desabilitado={bloqueado || !usaLpr} />
                  </div>
                </div>
                <label style={{ ...rotuloCampo, marginTop: '10px' }}>Modelo</label>
                <select value={ponto.modeloOcr} disabled={bloqueado || !usaLpr} onChange={e => mudarPonto({ modeloOcr: e.target.value })} style={campo}>
                  {CAMERAS_OCR.map(c => <option key={idCamera(c)} value={idCamera(c)}>{c.modelo}{c.padrao ? ' · padrão' : ''}</option>)}
                </select>
              </div>
            </div>

            {/* rede, energia e opções */}
            <div style={subPainel(true)}>
              <div style={tituloSubPainel}><IconeKit nome="rede" tamanho={17} cor={COR.indigo} /> Rede, energia e opções</div>
              <label style={rotuloCampo}>Switch</label>
              <select value={ponto.switchId} disabled={bloqueado} onChange={e => mudarPonto({ switchId: e.target.value })} style={campo}>
                {SWITCHES.map(s => <option key={idSwitch(s)} value={idSwitch(s)}>{s.modelo}{s.padrao ? ' · padrão' : ''}{s.codigo ? '' : ' · sem código'}</option>)}
              </select>
              <div style={dica}>
                {swPonto.poe
                  ? `Com PoE as câmeras são alimentadas pelo switch: ${ponto.tipo === 'torre' ? 'fica só a fonte do giroled' : 'as fontes das câmeras saem'}.`
                  : `Sem PoE: 1 fonte por câmera${ponto.tipo === 'torre' ? ' + 1 do giroled' : ''}.`}
              </div>
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '10px', fontSize: '13px', color: COR.azul }}>
                {ponto.tipo !== 'box' && (
                  <label style={{ display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }} title="Torre, poste ou via pública: o Face Detect exige zoom óptico">
                    <input type="checkbox" checked={ponto.pontoAlto} disabled={bloqueado} onChange={e => mudarPonto({ pontoAlto: e.target.checked })} />
                    Instalação alta
                  </label>
                )}
                {ponto.tipo === 'torre' && (
                  <label style={{ display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                    <input type="checkbox" checked={ponto.comunicacaoBidirecional} disabled={bloqueado} onChange={e => mudarPonto({ comunicacaoBidirecional: e.target.checked })} />
                    Comunicação bidirecional (torre de emergência)
                  </label>
                )}
              </div>
            </div>
          </>
        )}

        {!bridgefy && (
          <>
            {ponto.tipo === 'catraca'
              ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '14px' }}>
                  <div style={subPainel(true)}>
                    <div style={tituloSubPainel}><IconeKit nome="catraca" tamanho={17} cor={COR.indigo} /> Catracas CAP3100</div>
                    <Numero valor={ponto.catracas} aoMudar={n => mudarPonto({ catracas: n })} maximo={20} desabilitado={bloqueado} />
                    <div style={dica}>Já vem com 2 leitoras (entrada e saída).</div>
                  </div>
                  <div style={subPainel(true)}>
                    <div style={tituloSubPainel}><IconeKit nome="pessoas" tamanho={17} cor={COR.indigo} /> Catracas PNE</div>
                    <Numero valor={ponto.catracasPne} aoMudar={n => mudarPonto({ catracasPne: n })} maximo={10} desabilitado={bloqueado} />
                    <div style={dica}>Cada uma leva 2 controladores SS 3532 MF W + 2 suportes SC 3000.</div>
                  </div>
                </div>
              )
              : (
                <div style={{ ...subPainel(true), marginBottom: '14px' }}>
                  <div style={tituloSubPainel}><IconeKit nome="rosto" tamanho={17} cor={COR.indigo} /> Controlador de acesso facial</div>
                  <select value={ponto.controladorPorta} disabled={bloqueado} onChange={e => mudarPonto({ controladorPorta: e.target.value })} style={campo}>
                    {CONTROLADORES_PORTA.map(c => <option key={c.codigo} value={c.codigo}>{c.modelo}{c.padrao ? ' · padrão' : ''}</option>)}
                  </select>
                  <div style={dica}>Faz o papel de leitora e de controladora — sem controladora separada.</div>
                </div>
              )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              <Ladrilho caixa icone="chave" titulo="Usa W-Access" descricao="Licença por leitora + cadastros e conexões no projeto" marcado={ponto.usaWAccess} desabilitado={bloqueado} onClick={() => mudarPonto({ usaWAccess: !ponto.usaWAccess })} />
              {ponto.tipo === 'portaDutotec' && (
                <Ladrilho caixa icone="portaDutotec" titulo="Porta de vidro" descricao="Suporte SV 21/22 — 1 por fechadura" marcado={ponto.portaVidro} desabilitado={bloqueado} onClick={() => mudarPonto({ portaVidro: !ponto.portaVidro })} />
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  // ---------------- kit gerado ----------------

  const errosPontoAtual = alertasPonto.filter(a => a.nivel === 'erro').length;
  const valido = visaoKit === 'ponto' ? errosPontoAtual === 0 : erros.length === 0;

  // Mais recentes primeiro.
  const historicoPonto: IAlteracaoAplicada[] = grupoPonto && grupoPonto.alteracoes
    ? grupoPonto.alteracoes.slice().reverse()
    : [];

  const renderizarResumoPonto = (): React.ReactElement | null => {
    if (!ponto || !grupoPonto) {
      return (
        <div style={{ fontSize: '13px', color: COR.texto2, padding: '20px 0', textAlign: 'center' }}>Os itens do ponto aparecem aqui.</div>
      );
    }

    const bridgefy = ehBridgefy(ponto.tipo);
    const estrutura = parametrosDoPonto(ponto);
    const nO = estrutura && estrutura.aceitaOcr ? ponto.camerasOcr : 0;
    const sensores = ponto.camerasVideo + nO;

    return (
      <>
        <div style={{ fontSize: '12px', color: COR.texto2, marginBottom: '6px' }}>
          Kits aplicados{ponto.quantidade > 1 ? ` · quantidades × ${ponto.quantidade} pontos` : ''}
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
          {kitsAplicados(ponto).map(k => (
            <span key={k} style={{ border: `1px solid ${COR.borda}`, background: COR.fundo, borderRadius: '8px', padding: '4px 10px', fontSize: '12.5px', color: COR.azul, fontWeight: 600 }}>{k}</span>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {bridgefy && estrutura
            ? (
              <>
                <Estatistica valor={String(ponto.camerasVideo)} rotulo="câm. vídeo" />
                <Estatistica valor={String(nO)} rotulo="câm. LPR" />
                <Estatistica valor={`${sensores}/${estrutura.maxCameras}`} rotulo="sensores" alerta={sensores > estrutura.maxCameras} />
              </>
            )
            : ponto.tipo === 'catraca'
              ? (
                <>
                  <Estatistica valor={String(ponto.catracas + ponto.catracasPne)} rotulo="catracas" />
                  <Estatistica valor={String(2 * (ponto.catracas + ponto.catracasPne))} rotulo="leitoras" />
                  <Estatistica valor={ponto.usaWAccess ? 'Sim' : 'Não'} rotulo="W-Access" />
                </>
              )
              : (
                <>
                  <Estatistica valor="1" rotulo="leitora" />
                  <Estatistica valor={ponto.tipo === 'portaDutotec' ? 'Fechadura' : 'Eletroímã'} rotulo="barreira" />
                  <Estatistica valor={ponto.usaWAccess ? 'Sim' : 'Não'} rotulo="W-Access" />
                </>
              )}
        </div>

        {alertasPonto.length > 0 ? <ListaAlertas alertas={alertasPonto} /> : <div style={{ height: '12px' }} />}
        <TabelaItens
          itens={grupoPonto.itens}
          mostrarOrigem={false}
          alteracoes={grupoPonto.alteracoes}
          onTrocar={somenteLeitura ? undefined : setTrocando}
          onDesfazer={somenteLeitura ? undefined : desfazerAlteracao}
          bloqueado={bloqueado}
          precos={precos}
          negociadoDe={negociacao ? negociacao.negociadoDe : undefined}
        />
        {!somenteLeitura && (
          <div style={{ ...dica, display: 'flex', alignItems: 'center', gap: '5px' }}>
            <IconeKit nome="trocar" tamanho={13} /> {negociacao
              ? 'Use o botão ao lado de cada item para trocá-lo por outro ou alterar o valor negociado (nesta etapa o item não pode ser cancelado).'
              : 'Use o botão ao lado de cada item para trocá-lo por outro ou cancelá-lo neste ponto.'}
          </div>
        )}

        {historicoPonto.length > 0 && (
          <div style={{ marginTop: '14px', borderTop: `1px solid ${COR.borda}`, paddingTop: '12px' }}>
            <button
              type="button"
              aria-expanded={verHistorico}
              onClick={() => setVerHistorico(!verHistorico)}
              style={{ display: 'flex', alignItems: 'center', gap: '7px', width: '100%', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: FONTE, color: COR.azul, fontWeight: 800, fontSize: '13.5px' }}
            >
              <IconeKit nome="relogio" tamanho={16} cor={COR.indigo} />
              Histórico de alterações deste ponto
              <span style={{ fontWeight: 600, fontSize: '12px', color: COR.texto2 }}>
                {historicoPonto.filter(h => h.situacao !== 'desfeita').length} em vigor · {historicoPonto.length} no total
              </span>
              <span style={{ marginLeft: 'auto', fontSize: '12px', color: COR.indigo }}>{verHistorico ? 'Ocultar' : 'Ver'}</span>
            </button>
            {verHistorico && (
              <div style={{ marginTop: '10px' }}>
                <HistoricoAlteracoes
                  registros={historicoPonto}
                  onDesfazer={somenteLeitura ? undefined : desfazerAlteracao}
                  desabilitado={bloqueado}
                />
              </div>
            )}
          </div>
        )}
      </>
    );
  };

  const blocoKit = (
    <div style={{ ...painel, position: largo ? 'sticky' : 'static', top: '12px' }}>
      <TituloPainel
        icone="kit"
        texto={visaoKit === 'ponto' && ponto ? `Kit gerado para ${ponto.nome}` : 'Lista do projeto'}
        extra={(
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', borderRadius: '999px', padding: '3px 10px', fontSize: '12px', fontWeight: 800, background: valido ? '#E7F6EC' : '#FDE7E9', color: valido ? VERDE : VERMELHO }}>
            <IconeKit nome={valido ? 'check' : 'alerta'} tamanho={13} />
            {valido ? 'Válido' : `${visaoKit === 'ponto' ? errosPontoAtual : erros.length} erro(s)`}
          </span>
        )}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
        <Segmentado
          valor={visaoKit}
          onMudar={id => setVisaoKit(id as 'ponto' | 'projeto')}
          opcoes={[
            { id: 'ponto', texto: 'Este ponto', icone: 'pin' },
            { id: 'projeto', texto: 'Projeto inteiro', icone: 'kit' }
          ]}
        />
        {visaoKit === 'projeto' && (
          <button type="button" style={botaoIcone(resultado.itens.length === 0)} disabled={resultado.itens.length === 0} onClick={baixarCsv}>
            <IconeKit nome="baixar" tamanho={15} /> Baixar CSV
          </button>
        )}
      </div>

      {visaoKit === 'ponto' && renderizarResumoPonto()}

      {visaoKit === 'projeto' && (
        <>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Estatistica valor={String(resultado.totais.pontos)} rotulo="pontos" />
            <Estatistica valor={String(resultado.totais.camerasVideo)} rotulo="câm. vídeo" />
            <Estatistica valor={String(resultado.totais.camerasOcr)} rotulo="câm. LPR" />
            <Estatistica valor={String(resultado.totais.leitoras)} rotulo="leitoras" />
          </div>
          {resultado.alertas.length > 0 ? <ListaAlertas alertas={resultado.alertas} mostrarOrigem /> : <div style={{ height: '12px' }} />}
          {resultado.itens.length > 0
            ? <TabelaItens itens={resultado.itens} mostrarOrigem precos={precos} />
            : <div style={{ fontSize: '13px', color: COR.texto2 }}>Nenhum item ainda.</div>}
        </>
      )}
    </div>
  );

  // ---------------- tela ----------------

  return (
    <div style={{ fontFamily: FONTE }}>

      {semColuna && (
        <div role="alert" style={{ ...painel, marginBottom: '14px', background: '#FFF4E5', borderColor: '#F5D7A8', color: COR.azul, fontSize: '13px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <IconeKit nome="alerta" tamanho={17} cor={AMBAR} />
          <span><strong>Configuração pendente:</strong> execute <code>scripts/dataverse/criar-coluna-selecao-kit.ps1</code> para salvar. Dá para montar a lista e baixar o CSV mesmo assim.</span>
        </div>
      )}

      {precos && (
        <div style={{ ...painel, marginBottom: '14px', display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center', borderLeft: `4px solid ${VERDE}` }}>
          <div>
            <div style={{ fontSize: '11.5px', fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: COR.texto2 }}>Total do projeto (valores do CIGAM)</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: COR.azul, lineHeight: 1.15 }}>{formatarMoeda(totalProjeto.total)}</div>
          </div>
          <div style={{ fontSize: '12.5px', color: COR.texto2, lineHeight: 1.5 }}>
            Soma de valor unitário × quantidade de todos os pontos ({resultado.totais.pontos} ponto(s), {resultado.itens.length} itens).
            <br />
            <strong style={{ color: COR.azul }}>{totalProjeto.comValor}</strong> com valor
            {totalProjeto.semValor > 0 && <span style={{ color: AMBAR, fontWeight: 700 }}> · {totalProjeto.semValor} sem valor do CIGAM (não somados)</span>}
            {totalProjeto.semCodigo > 0 && <span> · {totalProjeto.semCodigo} sem código</span>}
            {totalProjeto.comValor === 0 && resultado.itens.length > 0 && <span> · atualize os valores na aba Kits</span>}
          </div>
        </div>
      )}
      {blocoProjeto}
      <SeletorServidor
        selecao={selecao}
        bloqueado={bloqueado}
        aoMudar={servidores => { setSelecao(atual => ({ ...atual, servidores })); setAlterado(true); }}
      />
      {blocoSoftwares}
      {selecao.pontos.length > 0 && blocoPontos}

      <div style={{ display: 'grid', gridTemplateColumns: largo ? 'minmax(0, 1.1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '14px', alignItems: 'start' }}>
        {renderizarConfigurar()}
        {blocoKit}
      </div>

      {trocando && ponto && (
        <ModalAlterarItem
          item={trocando}
          nomePonto={ponto.nome}
          quantidadePorPonto={trocando.quantidade / Math.max(1, ponto.quantidade)}
          pontosIguais={Math.max(1, ponto.quantidade)}
          usuarioNome={usuarioNome}
          negociacao={negociacao ? {
            ...negociacao,
            onAlterarValor: (codigo, valor, motivo) => { negociacao.onAlterarValor(codigo, valor, motivo); setTrocando(undefined); }
          } : undefined}
          onConfirmar={registrarAlteracao}
          onFechar={() => setTrocando(undefined)}
        />
      )}

      {/* barra de ações */}
      {!somenteLeitura && !modoSimulacao && (
        <div
          style={{
            marginTop: '14px',
            display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap',
            background: '#FFFFFF', border: `1px solid ${COR.borda}`, borderRadius: '14px',
            padding: '10px 14px', boxShadow: '0 -6px 20px rgba(32,42,68,.08)'
          }}
        >
          {pendenciasValor.length > 0 && selecao.pontos.length > 0 && (
            <div role="alert" style={{ flexBasis: '100%', padding: '9px 12px', borderRadius: '10px', background: '#FDE7E9', color: '#B42318', fontSize: '12.5px', lineHeight: '18px' }}>
              <strong>🔒 Não é possível concluir a seleção de kit.</strong>
              {pendenciasValor.map(texto => <div key={texto}>• {texto}</div>)}
              <div style={{ color: COR.texto2, marginTop: '3px' }}>Cadastre o preço no CIGAM e use “atualizar valores” na aba Kits, ou troque o item por um código com valor.</div>
            </div>
          )}
          <span style={{ fontSize: '12.5px', color: COR.texto2 }}>
            <strong style={{ color: COR.azul }}>{resultado.totais.pontos}</strong> ponto(s) ·{' '}
            <strong style={{ color: COR.azul }}>{resultado.itens.length}</strong> itens
            {precos && <> · <strong style={{ color: COR.azul }}>{formatarMoeda(totalProjeto.total)}</strong></>}
            {erros.length > 0 && <span style={{ color: VERMELHO, fontWeight: 700 }}> · {erros.length} erro(s) para corrigir</span>}
            {alterado && <span style={{ color: AMBAR, fontWeight: 700 }}> · alterações não salvas</span>}
          </span>
          <RodapeAcoes>
            <button type="button" style={botao('secundario', salvando || semColuna)} disabled={salvando || semColuna} onClick={() => salvar(false)}>
              {rotuloSalvar || 'Salvar rascunho'}
            </button>
            {!semConcluir && (
            <button
              type="button"
              style={botao('principal', salvando || semColuna || erros.length > 0 || selecao.pontos.length === 0 || pendenciasValor.length > 0)}
              disabled={salvando || semColuna || erros.length > 0 || selecao.pontos.length === 0 || pendenciasValor.length > 0}
              title={erros.length > 0 ? 'Corrija os erros para concluir' : pendenciasValor.length > 0 ? 'Há itens sem valor do CIGAM' : undefined}
              onClick={() => salvar(true)}
            >
              Concluir seleção de kit →
            </button>
            )}
          </RodapeAcoes>
        </div>
      )}

    </div>
  );
};

export default SelecaoKitEtapa; 