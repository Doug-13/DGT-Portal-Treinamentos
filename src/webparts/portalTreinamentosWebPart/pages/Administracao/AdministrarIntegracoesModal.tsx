import * as React from 'react';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  IIntegracao,
  IReferenciasIntegracao,
  IResultadoIntegracao,
  IntegracaoAdminService
} from '../../services/integracoes/IntegracaoAdminService';

import {
  MODELOS_INTEGRACAO,
  ModeloIntegracao,
  regrasDoModelo,
  resumoConector,
  validarNomeIntegracao
} from '../../services/integracoes/conectorIntegracao';

import MonitoramentoIntegracao from './MonitoramentoIntegracao';
import RegrasConectorEditor from './RegrasConectorEditor';
import {
  dataHoraIntegracao,
  estilosIntegracao as e
} from './estilosIntegracao';

// ============================================================
// INTEGRAÇÕES (menu do usuário › Integrações, só Administrador)
//
//  Lista ......... todas as integrações (ativas e desativadas), com o
//                  estado de endereço, segredo e conector.
//  + Nova ........ nome, descrição, endereço e um modelo de regras
//                  (Dataverse, API com chave, só recebimento, sem conector).
//  Dados ......... descrição, endereço, ambiente; desativar/reativar
//                  (nunca apaga: o histórico fica).
//  Segredo ....... substituir, verificar, remover. O segredo NUNCA volta
//                  para a tela: só o final (…a1B2), quem e quando trocou.
//  Regras ........ editor visual/JSON das entradas e saídas do conector.
//  Monitoramento . recebimentos e falhas de envio.
//
// Tudo que grava passa pela Custom API dgt_GerenciarIntegracao.
// Documentação: docs/integracoes-conector.md
// ============================================================

export interface IAdministrarIntegracoesModalProps {
  dataverseService: DataverseService;
  onFechar: () => void;
}

type Aba = 'dados' | 'segredo' | 'regras' | 'monitoramento';

const ABAS: Array<{ id: Aba; texto: string }> = [
  { id: 'dados', texto: 'Dados' },
  { id: 'segredo', texto: 'Segredo' },
  { id: 'regras', texto: 'Regras do conector' },
  { id: 'monitoramento', texto: 'Monitoramento' }
];

const VERDE = ['#11683f', '#e6f6ee'];
const CINZA = ['#475569', '#f1f5f9'];
const AMARELO = ['#8a5a00', '#fff4dc'];
const VERMELHO = ['#a4262c', '#fde7e9'];

const Chips: React.FC<{ item: IIntegracao }> = ({ item }) => {
  const resumo = resumoConector(item.configuracaoJson);
  const conector = !item.configuracaoJson.trim()
    ? { texto: 'Sem conector', cor: CINZA }
    : !resumo.valido
      ? { texto: 'Regras com erro', cor: VERMELHO }
      : { texto: `${resumo.entradas} entrada(s) · ${resumo.saidas} saída(s)`, cor: VERDE };
  return (
    <div>
      {!item.ativa && <span style={e.chip(VERMELHO[0], VERMELHO[1])}>Desativada</span>}
      <span style={e.chip(item.url ? VERDE[0] : AMARELO[0], item.url ? VERDE[1] : AMARELO[1])}>{item.url ? 'Endereço' : 'Sem endereço'}</span>
      <span style={e.chip(item.segredoFinal ? VERDE[0] : CINZA[0], item.segredoFinal ? VERDE[1] : CINZA[1])}>{item.segredoFinal ? `Segredo ${item.segredoFinal}` : 'Sem segredo'}</span>
      <span style={e.chip(conector.cor[0], conector.cor[1])}>{conector.texto}</span>
    </div>
  );
};

const AdministrarIntegracoesModal: React.FC<IAdministrarIntegracoesModalProps> = (props) => {

  const servico = React.useMemo(() => new IntegracaoAdminService(props.dataverseService), [props.dataverseService]);

  const [lista, setLista] = React.useState<IIntegracao[]>([]);
  const [referencias, setReferencias] = React.useState<IReferenciasIntegracao>({ ambientes: [], areas: [] });
  const [selecionada, setSelecionada] = React.useState('');
  const [aba, setAba] = React.useState<Aba>('dados');
  const [criando, setCriando] = React.useState(false);
  const [rascunho, setRascunho] = React.useState<string | undefined>(undefined);
  const [carregando, setCarregando] = React.useState(true);
  const [ocupado, setOcupado] = React.useState(false);
  const [erro, setErro] = React.useState('');
  const [aviso, setAviso] = React.useState<{ ok: boolean; texto: string } | undefined>(undefined);

  // Aba Dados
  const [descricao, setDescricao] = React.useState('');
  const [url, setUrl] = React.useState('');
  const [ambiente, setAmbiente] = React.useState('');
  // Aba Segredo
  const [novoSegredo, setNovoSegredo] = React.useState('');
  // Nova integração
  const [novo, setNovo] = React.useState({ nome: '', descricao: '', url: '', ambiente: 'Homologação', modelo: 'dataverse' as ModeloIntegracao });

  const atual = lista.filter(item => item.nome === selecionada)[0];

  const preencher = (item: IIntegracao | undefined): void => {
    setDescricao(item ? item.descricao : '');
    setUrl(item ? item.url : '');
    setAmbiente(item ? item.ambiente : '');
    setNovoSegredo('');
  };

  const carregar = async (manterSelecao?: string): Promise<void> => {
    setCarregando(true);
    setErro('');
    try {
      const lidas = await servico.listar();
      setLista(lidas);
      const nome = manterSelecao && lidas.some(i => i.nome === manterSelecao)
        ? manterSelecao
        : (lidas[0] ? lidas[0].nome : '');
      setSelecionada(nome);
      preencher(lidas.filter(i => i.nome === nome)[0]);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setCarregando(false);
    }
  };

  React.useEffect(() => {
    carregar().catch(() => undefined);
    servico.listarReferencias().then(setReferencias).catch(() => undefined);
  }, [servico]);

  const executar = async (acao: () => Promise<IResultadoIntegracao>, recarregar = true): Promise<boolean> => {
    setOcupado(true);
    setAviso(undefined);
    try {
      const resultado = await acao();
      setAviso({ ok: resultado.ok, texto: resultado.mensagem });
      if (recarregar) {
        await carregar(selecionada);
      }
      return resultado.ok;
    } catch (falha) {
      setAviso({ ok: false, texto: falha instanceof Error ? falha.message : String(falha) });
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const escolher = (nome: string): void => {
    setCriando(false);
    setSelecionada(nome);
    setRascunho(undefined);
    setAviso(undefined);
    preencher(lista.filter(i => i.nome === nome)[0]);
  };

  const problemaNome = novo.nome ? validarNomeIntegracao(novo.nome, lista.map(item => item.nome)) : '';

  const criar = async (): Promise<void> => {
    const nome = novo.nome.trim();
    setOcupado(true);
    setAviso(undefined);
    try {
      const resultado = await servico.gerenciar('criar', nome, { descricao: novo.descricao, url: novo.url, ambiente: novo.ambiente });
      const regras = regrasDoModelo(novo.modelo, novo.url.trim());
      setCriando(false);
      await carregar(nome);
      setRascunho(regras ? JSON.stringify(regras, undefined, 2) : undefined);
      setAba(regras ? 'regras' : 'segredo');
      setAviso({ ok: resultado.ok, texto: regras ? `${resultado.mensagem} Complete as regras do modelo e salve.` : resultado.mensagem });
      setNovo({ nome: '', descricao: '', url: '', ambiente: 'Homologação', modelo: 'dataverse' });
    } catch (falha) {
      setAviso({ ok: false, texto: falha instanceof Error ? falha.message : String(falha) });
    } finally {
      setOcupado(false);
    }
  };

  const abaBotao = (item: { id: Aba; texto: string }): JSX.Element => (
    <button
      key={item.id}
      type="button"
      role="tab"
      aria-selected={aba === item.id}
      onClick={() => { setAba(item.id); setAviso(undefined); }}
      style={{
        padding: '8px 12px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap',
        color: aba === item.id ? '#1f4e96' : '#64748b', borderBottom: aba === item.id ? '2px solid #1f4e96' : '2px solid transparent'
      }}
    >
      {item.texto}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Integrações"
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 12px', overflowY: 'auto' }}
    >
      <div style={{ width: '100%', maxWidth: '1180px', background: '#fff', borderRadius: '14px', padding: '20px', boxShadow: '0 20px 50px rgba(15,23,42,0.25)', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 320px' }}>
            <h3 style={{ margin: 0, color: '#0b1f3a' }}>Integrações</h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
              Sistemas externos ligados ao portal. Cada integração tem endereço, segredo (coluna protegida, só os plugins leem)
              e, se quiser, regras de entrada e saída — sem mudar código.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" style={e.botaoPrimario} disabled={ocupado} onClick={() => { setCriando(true); setAviso(undefined); }}>+ Nova integração</button>
            <button type="button" style={e.botao} onClick={props.onFechar}>Fechar</button>
          </div>
        </div>

        {erro && <div style={e.aviso(false)}>{erro}</div>}
        {aviso && <div style={e.aviso(aviso.ok)}>{aviso.texto}</div>}
        {carregando && lista.length === 0 && <div style={{ marginTop: '16px', fontSize: '13px', color: '#64748b' }}>Carregando...</div>}

        <div style={{ display: 'flex', gap: '16px', marginTop: '16px', flexWrap: 'wrap', alignItems: 'flex-start' }}>

          {/* Lista */}
          <div style={{ flex: '1 1 250px', maxWidth: '100%', minWidth: 0 }} role="list" aria-label="Integrações cadastradas">
            {lista.map(item => (
              <button
                key={item.id}
                type="button"
                role="listitem"
                onClick={() => escolher(item.nome)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer', marginBottom: '8px', padding: '10px 12px',
                  borderRadius: '10px', border: !criando && item.nome === selecionada ? '2px solid #1f4e96' : '1px solid #e2e8f0',
                  background: item.ativa ? '#fff' : '#f8fafc', opacity: item.ativa ? 1 : 0.8
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '13px', color: '#0b1f3a' }}>{item.nome}</div>
                {item.descricao && <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{item.descricao}</div>}
                <Chips item={item} />
              </button>
            ))}
            {!carregando && !erro && lista.length === 0 && (
              <div style={e.nota}>Nenhuma integração ainda. Use “+ Nova integração”.</div>
            )}
          </div>

          {/* Detalhe */}
          <div style={{ flex: '3 1 520px', minWidth: 0 }}>

            {criando && (
              <div style={{ ...e.cartao, marginTop: 0 }}>
                <strong style={{ fontSize: '14px', color: '#0b1f3a' }}>Nova integração</strong>
                <div style={e.grade}>
                  <label style={e.rotulo}>
                    Nome
                    <input value={novo.nome} placeholder="ERP-CIGAM" onChange={ev => setNovo({ ...novo, nome: ev.target.value.toUpperCase().replace(/\s+/g, '-') })} style={e.input} />
                    {problemaNome && <span style={{ fontSize: '12px', color: '#a4262c' }}>{problemaNome}</span>}
                  </label>
                  <label style={e.rotulo}>
                    Ambiente do sistema
                    <input value={novo.ambiente} placeholder="Homologação / Produção" onChange={ev => setNovo({ ...novo, ambiente: ev.target.value })} style={e.input} />
                  </label>
                </div>
                <label style={e.rotulo}>
                  Descrição
                  <input value={novo.descricao} placeholder="O que esta integração faz" onChange={ev => setNovo({ ...novo, descricao: ev.target.value })} style={e.input} />
                </label>
                <label style={e.rotulo}>
                  Endereço (https, sem parâmetros; opcional)
                  <input value={novo.url} placeholder="https://..." onChange={ev => setNovo({ ...novo, url: ev.target.value })} style={e.input} />
                </label>
                <div style={e.rotulo}>Modelo</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px', marginTop: '6px' }}>
                  {MODELOS_INTEGRACAO.map(modelo => (
                    <label
                      key={modelo.id}
                      style={{ border: novo.modelo === modelo.id ? '2px solid #1f4e96' : '1px solid #e2e8f0', borderRadius: '10px', padding: '10px', cursor: 'pointer', fontSize: '12px' }}
                    >
                      <input type="radio" name="modeloIntegracao" checked={novo.modelo === modelo.id} onChange={() => setNovo({ ...novo, modelo: modelo.id })} style={{ marginRight: '6px' }} />
                      <strong>{modelo.titulo}</strong>
                      <div style={{ color: '#64748b', marginTop: '4px' }}>{modelo.descricao}</div>
                    </label>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
                  <button type="button" style={e.botaoPrimario} disabled={ocupado || !novo.nome || !!problemaNome} onClick={() => { criar().catch(() => undefined); }}>
                    {ocupado ? 'Criando...' : 'Criar integração'}
                  </button>
                  <button type="button" style={e.botao} disabled={ocupado} onClick={() => setCriando(false)}>Cancelar</button>
                </div>
                <div style={e.ajuda}>O segredo é salvo depois, na aba Segredo. As regras do modelo abrem como rascunho para completar.</div>
              </div>
            )}

            {!criando && atual && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ fontSize: '15px', color: '#0b1f3a' }}>{atual.nome}</strong>
                    {!atual.ativa && <span style={{ ...e.chip(VERMELHO[0], VERMELHO[1]), marginLeft: '8px' }}>Desativada</span>}
                  </div>
                  <button type="button" style={e.botao} disabled={ocupado || !atual.ativa} onClick={() => { executar(() => servico.gerenciar('verificar', atual.nome), false).catch(() => undefined); }}>
                    Verificar configuração
                  </button>
                </div>

                <div role="tablist" style={{ display: 'flex', gap: '4px', borderBottom: '1px solid #e2e8f0', marginTop: '8px', overflowX: 'auto' }}>
                  {ABAS.map(abaBotao)}
                </div>

                <div style={{ paddingTop: '12px' }}>
                  {aba === 'dados' && (
                    <div>
                      <label style={{ ...e.rotulo, marginTop: 0 }}>
                        Descrição
                        <input value={descricao} onChange={ev => setDescricao(ev.target.value)} style={e.input} />
                      </label>
                      <button type="button" style={{ ...e.botao, marginTop: '8px' }} disabled={ocupado || !atual.ativa || descricao.trim() === atual.descricao}
                        onClick={() => { executar(() => servico.gerenciar('salvarDados', atual.nome, { descricao })).catch(() => undefined); }}>
                        Salvar descrição
                      </button>

                      <div style={e.grade}>
                        <label style={e.rotulo}>
                          Endereço (https, sem parâmetros) — marcador {'{url}'}
                          <input value={url} onChange={ev => setUrl(ev.target.value)} placeholder="https://..." style={e.input} />
                        </label>
                        <label style={e.rotulo}>
                          Ambiente do sistema
                          <input value={ambiente} onChange={ev => setAmbiente(ev.target.value)} placeholder="Homologação / Produção" style={e.input} />
                        </label>
                      </div>
                      <button type="button" style={{ ...e.botao, marginTop: '8px' }} disabled={ocupado || !atual.ativa || (url.trim() === atual.url && ambiente.trim() === atual.ambiente)}
                        onClick={() => { executar(() => servico.gerenciar('salvarEndereco', atual.nome, { url, ambiente })).catch(() => undefined); }}>
                        Salvar endereço
                      </button>

                      <div style={{ ...e.nota, marginTop: '18px' }}>
                        {atual.ativa
                          ? 'Desativar para entradas e saídas desta integração (os recebimentos ficam na fila). Nada é apagado e dá para reativar.'
                          : 'Integração desativada: entradas esperam na fila e saídas não disparam. Reative para voltar a funcionar.'}
                        <div style={{ marginTop: '8px' }}>
                          {atual.ativa
                            ? (
                              <button type="button" style={e.botaoPerigo} disabled={ocupado}
                                onClick={() => { if (window.confirm(`Desativar ${atual.nome}?`)) { executar(() => servico.gerenciar('desativar', atual.nome)).catch(() => undefined); } }}>
                                Desativar integração
                              </button>
                            )
                            : (
                              <button type="button" style={e.botaoPrimario} disabled={ocupado}
                                onClick={() => { executar(() => servico.gerenciar('reativar', atual.nome)).catch(() => undefined); }}>
                                Reativar integração
                              </button>
                            )}
                        </div>
                      </div>
                    </div>
                  )}

                  {aba === 'segredo' && (
                    <div>
                      <div style={e.nota}>
                        {atual.segredoFinal
                          ? (
                            <>
                              <div><strong>Segredo salvo no portal:</strong> {atual.segredoFinal}</div>
                              <div style={{ marginTop: '4px' }}>
                                Atualizado {atual.segredoAtualizadoEm ? `em ${dataHoraIntegracao(atual.segredoAtualizadoEm)}` : ''}{atual.segredoAtualizadoPor ? ` por ${atual.segredoAtualizadoPor}` : ''}.
                              </div>
                            </>
                          )
                          : 'Nenhum segredo salvo no portal. Plugins dedicados usam a Configuração segura do passo (Plugin Registration Tool), se houver.'}
                      </div>
                      <label style={e.rotulo}>
                        Substituir segredo (client secret, chave da API)
                        <input type="password" autoComplete="new-password" value={novoSegredo} onChange={ev => setNovoSegredo(ev.target.value)} placeholder="Cole o segredo novo" style={e.input} />
                      </label>
                      <div style={e.ajuda}>
                        Depois de salvo, ninguém consegue vê-lo pelo portal. Não envie o segredo por e-mail, Teams ou chat — cole aqui direto.
                      </div>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
                        <button type="button" style={e.botaoPrimario} disabled={ocupado || !atual.ativa || novoSegredo.trim().length < 8}
                          onClick={() => {
                            const valor = novoSegredo;
                            setNovoSegredo('');
                            executar(() => servico.gerenciar('salvarSegredo', atual.nome, { segredo: valor })).catch(() => undefined);
                          }}>
                          {ocupado ? 'Salvando...' : 'Salvar segredo'}
                        </button>
                        <button type="button" style={e.botaoPerigo} disabled={ocupado || !atual.ativa || !atual.segredoFinal}
                          onClick={() => {
                            if (window.confirm('Remover o segredo do portal?')) {
                              executar(() => servico.gerenciar('removerSegredo', atual.nome)).catch(() => undefined);
                            }
                          }}>
                          Remover segredo do portal
                        </button>
                      </div>
                    </div>
                  )}

                  {aba === 'regras' && (
                    <RegrasConectorEditor
                      servico={servico}
                      integracao={atual}
                      referencias={referencias}
                      rascunho={rascunho}
                      onSalvo={async () => { setRascunho(undefined); await carregar(atual.nome); }}
                    />
                  )}

                  {aba === 'monitoramento' && <MonitoramentoIntegracao servico={servico} integracao={atual} />}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdministrarIntegracoesModal;
