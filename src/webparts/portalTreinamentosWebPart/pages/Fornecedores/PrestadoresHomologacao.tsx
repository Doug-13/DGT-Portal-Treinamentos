import * as React from 'react';

import {
  FornecedoresService
} from '../../services/fornecedores/FornecedoresService';

import {
  IColaboradorFornecedor,
  IDocumentoColaborador,
  IDocumentoExigido,
  IDocumentoFornecedor,
  IFornecedor,
  ITipoDocumentoFornecedor,
  tipoExigeNorma
} from '../../services/fornecedores/modeloFornecedores';

import {
  chaveNorma,
  tiposDeColaborador
} from '../../services/fornecedores/colaboradores';

import {
  montarPedidoCompleto,
  montarPedidoFaltantes
} from '../../services/fornecedores/documentosPrestadores';

import {
  AcaoImportacao,
  IItemImportacao,
  analisarImportacao,
  lerLinhasPlanilha,
  resumoImportacao
} from '../../services/fornecedores/planilhaPrestadores';

import {
  ETAPAS_FLUXO_HOMOLOGACAO
} from '../../services/fornecedores/homologacao';

import {
  sugerirVencimento
} from '../../services/fornecedores/situacaoDocumental';

import {
  Aviso,
  COR,
  Modal,
  Selo,
  TomSelo,
  ajuda,
  botao,
  campo,
  celula,
  celulaCabecalho,
  rotulo
} from '../Kits/kitsComum';

// ============================================================
// FORNECEDORES — DOCUMENTOS DOS PRESTADORES TERCEIROS NA HOMOLOGAÇÃO
//
// • PainelPrestadoresHomologacao: no card do ciclo, nas etapas da área
//   SEG (Solicitação docs prestadores, Aguardando envio, Integração).
//   Marcação por prestador, "Pedir planilha", "Solicitar faltantes".
// • ImportarPrestadoresModal: planilha .xlsx recebida por e-mail → prévia
//   → grava os prestadores (só para quem vê o CPF).
// • CamposDocumentoPrestador: Conferir → "Documento de prestador".
// Nada aqui mostra CPF: a prévia da importação mostra só os 2 últimos
// dígitos para conferência.
// ============================================================

const mensagemDe = (e: unknown): string => String((e as Error)?.message || e);

// ------------------------------------------------------------
// Painel do card
// ------------------------------------------------------------

type Marcacao = Record<string, Record<string, { aplica: boolean; obrigatorio: boolean; normas: string }>>;

// Marcação gravada → estado da grade (sem marcação: os "obrigatórios para
// todos" já vêm marcados, como sugestão).
const marcacaoInicial = (prestadores: IColaboradorFornecedor[], tipos: ITipoDocumentoFornecedor[]): Marcacao => {
  const m: Marcacao = {};
  prestadores.forEach(p => {
    const linha: Marcacao[string] = {};
    tipos.forEach(t => {
      const deste = (p.documentosExigidos || []).filter(e => e.tipoId === t.id);
      linha[t.id] = p.documentosExigidos
        ? { aplica: deste.length > 0, obrigatorio: deste.some(e => e.obrigatorio), normas: deste.map(e => e.norma || '').filter(Boolean).join(', ') }
        : { aplica: t.obrigatorio, obrigatorio: t.obrigatorio, normas: '' };
    });
    m[p.id] = linha;
  });
  return m;
};

const exigidosDaLinha = (linha: Marcacao[string], tipos: ITipoDocumentoFornecedor[]): IDocumentoExigido[] => {
  const lista: IDocumentoExigido[] = [];
  tipos.forEach(t => {
    const c = linha[t.id];
    if (!c || !c.aplica) {
      return;
    }
    if (tipoExigeNorma(t.nome)) {
      const normas = c.normas.split(/[,;]+/).map(n => chaveNorma(n.trim())).filter(n => n.length > 3);
      if (normas.length === 0) {
        lista.push({ tipoId: t.id, obrigatorio: c.obrigatorio });
      }
      normas.forEach(n => lista.push({ tipoId: t.id, obrigatorio: c.obrigatorio, norma: n }));
      return;
    }
    lista.push({ tipoId: t.id, obrigatorio: c.obrigatorio });
  });
  return lista;
};

export const PainelPrestadoresHomologacao: React.FC<{
  servico: FornecedoresService;
  fornecedor: IFornecedor;
  etapaId: string;
  // Quem responde a etapa (SEG) ou o administrador do módulo.
  podeEditar: boolean;
  usuarioNome: string;
  irParaDocumentos?: () => void;
  aoAlterar: (aviso?: string) => Promise<void>;
}> = ({ servico, fornecedor, etapaId, podeEditar, usuarioNome, irParaDocumentos, aoAlterar }) => {

  const [prestadores, setPrestadores] = React.useState<IColaboradorFornecedor[] | undefined>(undefined);
  const [documentos, setDocumentos] = React.useState<IDocumentoColaborador[]>([]);
  const [tipos, setTipos] = React.useState<ITipoDocumentoFornecedor[]>([]);
  const [marcacao, setMarcacao] = React.useState<Marcacao>({});
  const [alterado, setAlterado] = React.useState(false);
  const [colunaOk, setColunaOk] = React.useState(true);
  const [gravando, setGravando] = React.useState('');
  const [erro, setErro] = React.useState('');
  const [mensagem, setMensagem] = React.useState('');

  const naSolicitacao = etapaId === ETAPAS_FLUXO_HOMOLOGACAO.solicitacaoDocsPrestadores;

  const carregar = React.useCallback(async (): Promise<void> => {
    try {
      const [dados, coluna] = await Promise.all([servico.dadosPrestadores(fornecedor.id), servico.temColunaDocumentosExigidos()]);
      const ativos = dados.prestadores.filter(p => p.ativo);
      const tiposAtivos = tiposDeColaborador(dados.tipos);
      setPrestadores(ativos);
      setDocumentos(dados.documentos);
      setTipos(dados.tipos);
      setMarcacao(marcacaoInicial(ativos, tiposAtivos));
      setColunaOk(coluna);
      setAlterado(false);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }, [servico, fornecedor.id]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  const tiposAtivos = tiposDeColaborador(tipos);
  const lista = prestadores || [];

  const mudar = (prestadorId: string, tipoId: string, parcial: Partial<Marcacao[string][string]>): void => {
    setMarcacao(m => {
      const atual = (m[prestadorId] || {})[tipoId] || { aplica: false, obrigatorio: false, normas: '' };
      const novo = { ...atual, ...parcial };
      if (parcial.aplica === false) { novo.obrigatorio = false; }
      if (parcial.obrigatorio === true) { novo.aplica = true; }
      return { ...m, [prestadorId]: { ...(m[prestadorId] || {}), [tipoId]: novo } };
    });
    setAlterado(true);
  };

  const aplicarATodos = (origem: IColaboradorFornecedor, mesmaFuncao: boolean): void => {
    const modelo = marcacao[origem.id];
    if (!modelo) { return; }
    setMarcacao(m => {
      const novo = { ...m };
      lista.filter(p => p.id !== origem.id && (!mesmaFuncao || (p.funcao || '').trim().toLowerCase() === (origem.funcao || '').trim().toLowerCase()))
        .forEach(p => { novo[p.id] = JSON.parse(JSON.stringify(modelo)) as Marcacao[string]; });
      return novo;
    });
    setAlterado(true);
  };

  const executar = async (chave: string, acao: () => Promise<string>): Promise<void> => {
    setGravando(chave);
    setErro('');
    setMensagem('');
    try {
      const texto = await acao();
      setMensagem(texto);
      await carregar();
      await aoAlterar(texto);
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setGravando('');
    }
  };

  const salvar = (): Promise<void> => executar('salvar', async () => {
    const n = await servico.salvarDocumentosExigidos(fornecedor,
      lista.map(p => ({ prestador: p, exigidos: exigidosDaLinha(marcacao[p.id] || {}, tiposAtivos) })), usuarioNome);
    return n > 0 ? `Marcação salva (${n} prestador(es)).` : 'Nada mudou na marcação.';
  });

  const pedirPlanilha = (): Promise<void> => {
    if (!window.confirm('Enviar ao fornecedor o e-mail com a planilha de prestadores terceiros (modelo) anexada?')) {
      return Promise.resolve();
    }
    return executar('planilha', async () => {
      await servico.pedirPlanilhaPrestadores(fornecedor, '', usuarioNome);
      return 'Pedido da planilha colocado na fila de e-mails (registrado no histórico).';
    });
  };

  const solicitarFaltantes = (): Promise<void> => {
    if (!window.confirm('Enviar ao fornecedor o e-mail só com os documentos que ainda faltam?')) {
      return Promise.resolve();
    }
    return executar('faltantes', async () => {
      const r = await servico.enviarPedidoPrestadores(fornecedor, true, '', usuarioNome);
      return `Pedido dos faltantes na fila de e-mails: ${r.prestadores} prestador(es), ${r.documentos} documento(s).`;
    });
  };

  const pedido = naSolicitacao
    ? montarPedidoCompleto(lista.map(p => ({ ...p, documentosExigidos: exigidosDaLinha(marcacao[p.id] || {}, tiposAtivos) })), documentos, tipos)
    : montarPedidoFaltantes(lista, documentos, tipos);

  return (
    <div style={{ border: `1px solid ${COR.cinzaClaro}`, borderLeft: `4px solid ${COR.ciano}`, borderRadius: '8px', padding: '10px 12px', marginBottom: '12px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
        <div style={{ fontWeight: 700, flex: 1 }}>Documentos dos prestadores terceiros</div>
        {naSolicitacao && podeEditar && (
          <button type="button" style={botao('secundario', !!gravando)} disabled={!!gravando} onClick={() => { pedirPlanilha().catch(() => undefined); }}>
            {gravando === 'planilha' ? 'Enviando…' : 'Pedir planilha de prestadores'}
          </button>
        )}
        {!naSolicitacao && podeEditar && (
          <button type="button" style={botao('secundario', !!gravando || pedido.length === 0)} disabled={!!gravando || pedido.length === 0}
            onClick={() => { solicitarFaltantes().catch(() => undefined); }}>
            {gravando === 'faltantes' ? 'Enviando…' : 'Solicitar faltantes'}
          </button>
        )}
        {irParaDocumentos && <button type="button" style={botao('discreto')} onClick={irParaDocumentos}>Abrir documentos</button>}
      </div>

      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      {mensagem && <Aviso tipo="ok">{mensagem}</Aviso>}
      {!colunaOk && naSolicitacao && (
        <Aviso tipo="alerta">A coluna da marcação ainda não existe no Dataverse: rode scripts/dataverse/criar-tabelas-fornecedores.ps1.</Aviso>
      )}
      {!prestadores && !erro && <div style={ajuda}>Carregando os prestadores…</div>}
      {prestadores && lista.length === 0 && (
        <Aviso tipo="info">
          Nenhum prestador terceiro cadastrado. Peça a planilha ao fornecedor (&quot;Pedir planilha de prestadores&quot;); quando ela chegar,
          use Documentos → &quot;Importar prestadores&quot;. Ou cadastre em &quot;Prestadores terceiros&quot;.
        </Aviso>
      )}

      {naSolicitacao && lista.length > 0 && tiposAtivos.length === 0 && (
        <Aviso tipo="alerta">Nenhum tipo de documento de prestador ativo (Tipos de documento › Colaborador).</Aviso>
      )}

      {naSolicitacao && lista.length > 0 && tiposAtivos.length > 0 && (
        <>
          <div style={{ ...ajuda, marginBottom: '6px' }}>
            Marque para cada pessoa o que se aplica (☐) e o que é obrigatório (★). No &quot;NR aplicável&quot;, informe as normas (ex.: NR-10, NR-35).
            Salve a marcação antes de usar &quot;Enviar pedido ao fornecedor&quot; no fluxo.
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th style={celulaCabecalho}>Prestador</th>
                  {tiposAtivos.map(t => <th key={t.id} style={{ ...celulaCabecalho, textAlign: 'center' }}>{t.nome}</th>)}
                  {podeEditar && <th style={celulaCabecalho} />}
                </tr>
              </thead>
              <tbody>
                {lista.map(p => (
                  <tr key={p.id}>
                    <td style={celula}>
                      <div style={{ fontWeight: 600 }}>{p.nome}</div>
                      <div style={{ fontSize: '11.5px', color: COR.texto2 }}>{p.funcao || 'sem função'}{p.documentosExigidos ? '' : ' · ainda não marcado'}</div>
                    </td>
                    {tiposAtivos.map(t => {
                      const c = (marcacao[p.id] || {})[t.id] || { aplica: false, obrigatorio: false, normas: '' };
                      return (
                        <td key={t.id} style={{ ...celula, textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <label title="Aplica-se" style={{ marginRight: '6px' }}>
                            <input type="checkbox" disabled={!podeEditar} checked={c.aplica} onChange={e => mudar(p.id, t.id, { aplica: e.target.checked })} /> ☐
                          </label>
                          <label title="Obrigatório">
                            <input type="checkbox" disabled={!podeEditar} checked={c.obrigatorio} onChange={e => mudar(p.id, t.id, { obrigatorio: e.target.checked })} /> ★
                          </label>
                          {tipoExigeNorma(t.nome) && c.aplica && (
                            <input style={{ ...campo, marginTop: '4px', width: '110px', padding: '3px 6px', fontSize: '12px' }} disabled={!podeEditar}
                              placeholder="NR-10, NR-35" aria-label={`Normas de ${p.nome}`} value={c.normas}
                              onChange={e => mudar(p.id, t.id, { normas: e.target.value })} />
                          )}
                        </td>
                      );
                    })}
                    {podeEditar && (
                      <td style={{ ...celula, whiteSpace: 'nowrap' }}>
                        <button type="button" style={botao('discreto')} title="Copiar esta marcação para todos" onClick={() => aplicarATodos(p, false)}>Todos</button>
                        <button type="button" style={botao('discreto')} title="Copiar para quem tem a mesma função" onClick={() => aplicarATodos(p, true)}>Mesma função</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {podeEditar && (
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', justifyContent: 'flex-end', marginTop: '8px' }}>
              {alterado && <span style={{ ...ajuda, color: COR.azul }}>Marcação não salva.</span>}
              <button type="button" style={botao('principal', !!gravando || !colunaOk)} disabled={!!gravando || !colunaOk} onClick={() => { salvar().catch(() => undefined); }}>
                {gravando === 'salvar' ? 'Salvando…' : 'Salvar marcação'}
              </button>
            </div>
          )}
        </>
      )}

      {lista.length > 0 && (
        <div style={{ marginTop: '8px' }}>
          <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
            {naSolicitacao ? `O que vai no pedido (${pedido.length} prestador(es))` : pedido.length === 0 ? '✓ Nada faltando' : `Faltando (${pedido.length} prestador(es))`}
          </div>
          {pedido.map(p => (
            <div key={p.prestadorId} style={{ fontSize: '12.5px', padding: '2px 0' }}>
              <strong>{p.nome}</strong>: {p.documentos.map(d => `${d.rotulo}${d.situacao === 'Vencido' ? ' (vencido)' : ''}${d.obrigatorio ? '' : ' (se houver)'}`).join(', ')}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------
// Importar prestadores (planilha recebida por e-mail)
// ------------------------------------------------------------

const ROTULO_ACAO: Record<AcaoImportacao, { texto: string; tom: TomSelo }> = {
  novo: { texto: 'Novo', tom: 'ciano' },
  atualizar: { texto: 'Atualizar', tom: 'azul' },
  reativar: { texto: 'Reativar', tom: 'azul' },
  igual: { texto: 'Sem mudança', tom: 'cinza' },
  erro: { texto: 'Erro', tom: 'indigo' }
};

export const ImportarPrestadoresModal: React.FC<{
  servico: FornecedoresService;
  fornecedor: IFornecedor;
  recebido: IDocumentoFornecedor;
  usuarioNome: string;
  fechar: () => void;
  aoImportar: (aviso: string) => Promise<void>;
}> = ({ servico, fornecedor, recebido, usuarioNome, fechar, aoImportar }) => {

  const [itens, setItens] = React.useState<IItemImportacao[] | undefined>(undefined);
  const [erro, setErro] = React.useState('');
  const [gravando, setGravando] = React.useState(false);

  React.useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [abas, existentes] = await Promise.all([
          servico.lerPlanilhaPrestadores(recebido),
          servico.listarColaboradores(fornecedor.id, true)
        ]);
        const lidas = lerLinhasPlanilha(abas);
        if (!vivo) { return; }
        if (lidas.erro) {
          setErro(lidas.erro);
          setItens([]);
          return;
        }
        setItens(analisarImportacao(lidas.linhas, existentes.colaboradores));
      } catch (e) {
        if (vivo) { setErro(mensagemDe(e)); setItens([]); }
      }
    })().catch(() => undefined);
    return () => { vivo = false; };
  }, [servico, fornecedor.id, recebido]);

  const resumo = itens ? resumoImportacao(itens) : undefined;
  const aGravar = resumo ? resumo.novo + resumo.atualizar + resumo.reativar : 0;

  const confirmar = async (): Promise<void> => {
    if (!itens) { return; }
    setGravando(true);
    setErro('');
    try {
      const r = await servico.importarPrestadores(fornecedor, recebido, itens, usuarioNome);
      await aoImportar([`Planilha importada: ${r.gravados} prestador(es) gravado(s).`, ...r.avisos].join(' '));
    } catch (e) {
      setErro(mensagemDe(e));
      setGravando(false);
    }
  };

  return (
    <Modal
      titulo="Importar prestadores terceiros"
      subtitulo="Confira a prévia. Ao importar, os prestadores são gravados (CPF só na coluna protegida) e a planilha é apagada do SharePoint."
      aoFechar={() => { if (!gravando) { fechar(); } }}
      largura={820}
      rodape={(
        <>
          <button type="button" style={botao('secundario', gravando)} disabled={gravando} onClick={fechar}>Cancelar</button>
          <button type="button" style={botao('principal', gravando || !itens || itens.length === 0)} disabled={gravando || !itens || itens.length === 0}
            onClick={() => { confirmar().catch(() => undefined); }}>
            {gravando ? 'Importando…' : aGravar > 0 ? `Importar ${aGravar} prestador(es)` : 'Concluir (nada a gravar)'}
          </button>
        </>
      )}
    >
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      <div style={{ marginBottom: '8px', fontSize: '13px' }}><strong style={{ overflowWrap: 'anywhere' }}>{recebido.arquivoNome || recebido.titulo}</strong></div>
      {!itens && <div style={ajuda}>Lendo a planilha…</div>}
      {resumo && itens && itens.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
          {(Object.keys(ROTULO_ACAO) as AcaoImportacao[]).filter(a => resumo[a] > 0).map(a => (
            <Selo key={a} tom={ROTULO_ACAO[a].tom}>{`${ROTULO_ACAO[a].texto}: ${resumo[a]}`}</Selo>
          ))}
        </div>
      )}
      {resumo && resumo.erro > 0 && (
        <Aviso tipo="info">As linhas com erro não são importadas. Corrija na planilha e peça um novo envio, ou cadastre a pessoa em &quot;Prestadores terceiros&quot;.</Aviso>
      )}
      {itens && itens.length > 0 && (
        <div style={{ maxHeight: '380px', overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr>
                <th style={celulaCabecalho}>Linha</th>
                <th style={celulaCabecalho}>Nome</th>
                <th style={celulaCabecalho}>CPF</th>
                <th style={celulaCabecalho}>Função</th>
                <th style={celulaCabecalho}>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {itens.map(i => (
                <tr key={i.linha}>
                  <td style={celula}>{i.linha}</td>
                  <td style={celula}>{i.nome || '—'}</td>
                  {/* Só os 2 últimos dígitos, para conferência. */}
                  <td style={celula}>{i.cpf ? `***.***.***-${i.cpf.slice(-2)}` : '—'}</td>
                  <td style={celula}>{i.funcao || '—'}</td>
                  <td style={celula}>
                    <Selo tom={ROTULO_ACAO[i.acao].tom}>{ROTULO_ACAO[i.acao].texto}</Selo>
                    {i.motivo && <div style={{ fontSize: '11.5px', color: COR.texto2 }}>{i.motivo}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
};

// ------------------------------------------------------------
// Conferir → Documento de prestador
// ------------------------------------------------------------

export interface IDadosDocumentoPrestador {
  prestador: IColaboradorFornecedor;
  tipo: ITipoDocumentoFornecedor;
  norma: string;
  emissao: string;
  vencimento: string;
  observacoes: string;
  documentosDoPrestador: IDocumentoColaborador[];
  tipos: ITipoDocumentoFornecedor[];
}

// Campos do Conferir quando o arquivo é de um prestador. Carrega os
// prestadores (sem CPF) e avisa o pai a cada mudança (undefined =
// incompleto). nomeArquivo ajuda a sugerir a pessoa pelo nome do arquivo.
export const CamposDocumentoPrestador: React.FC<{
  servico: FornecedoresService;
  fornecedorId: string;
  nomeArquivo: string;
  aoMudar: (dados: IDadosDocumentoPrestador | undefined, problema: string) => void;
}> = ({ servico, fornecedorId, nomeArquivo, aoMudar }) => {

  const [prestadores, setPrestadores] = React.useState<IColaboradorFornecedor[] | undefined>(undefined);
  const [documentos, setDocumentos] = React.useState<IDocumentoColaborador[]>([]);
  const [tipos, setTipos] = React.useState<ITipoDocumentoFornecedor[]>([]);
  const [erro, setErro] = React.useState('');
  const [prestadorId, setPrestadorId] = React.useState('');
  const [tipoId, setTipoId] = React.useState('');
  const [norma, setNorma] = React.useState('');
  const [emissao, setEmissao] = React.useState('');
  const [vencimento, setVencimento] = React.useState('');
  const [vencimentoManual, setVencimentoManual] = React.useState(false);
  const [observacoes, setObservacoes] = React.useState('');

  React.useEffect(() => {
    let vivo = true;
    servico.dadosPrestadores(fornecedorId).then(d => {
      if (!vivo) { return; }
      const ativos = d.prestadores.filter(p => p.ativo);
      setPrestadores(ativos);
      setDocumentos(d.documentos);
      setTipos(d.tipos);
      // Sugere a pessoa cujo nome aparece no nome do arquivo.
      const arquivo = (nomeArquivo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const achado = ativos.filter(p => p.nome && arquivo.indexOf(p.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')) >= 0)[0];
      if (achado) { setPrestadorId(achado.id); }
    }).catch(e => { if (vivo) { setErro(mensagemDe(e)); setPrestadores([]); } });
    return () => { vivo = false; };
  }, [servico, fornecedorId, nomeArquivo]);

  const ativos = tiposDeColaborador(tipos);
  const prestador = (prestadores || []).filter(p => p.id === prestadorId)[0];
  const tipo = ativos.filter(t => t.id === tipoId)[0];
  const exigeNorma = !!tipo && tipoExigeNorma(tipo.nome);
  // Marcados para a pessoa primeiro.
  const marcados = prestador && prestador.documentosExigidos ? prestador.documentosExigidos.map(e => e.tipoId) : [];

  React.useEffect(() => {
    let problema = '';
    if (!prestador) { problema = 'Escolha o prestador.'; }
    else if (!tipo) { problema = 'Escolha o tipo de documento do prestador.'; }
    else if (exigeNorma && !norma.trim()) { problema = 'Informe a norma (ex.: NR-35).'; }
    else if (!emissao) { problema = 'Informe a data de emissão.'; }
    else if (tipo.exigeValidade && !vencimento) { problema = `"${tipo.nome}" exige data de validade.`; }
    aoMudar(problema || !prestador || !tipo ? undefined : {
      prestador, tipo, norma: exigeNorma ? norma.trim() : '', emissao, vencimento, observacoes,
      documentosDoPrestador: documentos.filter(d => d.colaboradorId === prestador.id), tipos
    }, problema);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prestadorId, tipoId, norma, emissao, vencimento, observacoes, prestadores, tipos]);

  if (!prestadores) {
    return <div style={ajuda}>Carregando os prestadores…</div>;
  }
  if (erro) {
    return <Aviso tipo="alerta">{erro}</Aviso>;
  }
  if (prestadores.length === 0) {
    return <Aviso tipo="info">Nenhum prestador terceiro ativo neste fornecedor. Importe a planilha ou cadastre em &quot;Prestadores terceiros&quot;.</Aviso>;
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px 14px', marginTop: '10px' }}>
      <div>
        <label style={rotulo} htmlFor="conf-prestador">Prestador</label>
        <select id="conf-prestador" style={campo} value={prestadorId} onChange={e => setPrestadorId(e.target.value)}>
          <option value="">Escolha…</option>
          {prestadores.map(p => <option key={p.id} value={p.id}>{p.nome}{p.funcao ? ` (${p.funcao})` : ''}</option>)}
        </select>
      </div>
      <div>
        <label style={rotulo} htmlFor="conf-tipo-prestador">Documento</label>
        <select id="conf-tipo-prestador" style={campo} value={tipoId} onChange={e => {
          const novo = ativos.filter(t => t.id === e.target.value)[0];
          setTipoId(e.target.value);
          if (!vencimentoManual) { setVencimento(novo ? sugerirVencimento(emissao, novo.validadeDias) : ''); }
        }}>
          <option value="">Escolha…</option>
          {ativos.slice().sort((a, b) => Number(marcados.indexOf(b.id) >= 0) - Number(marcados.indexOf(a.id) >= 0))
            .map(t => <option key={t.id} value={t.id}>{t.nome}{marcados.indexOf(t.id) >= 0 ? ' — marcado' : ''}</option>)}
        </select>
      </div>
      {exigeNorma && (
        <div>
          <label style={rotulo} htmlFor="conf-norma">Norma</label>
          <input id="conf-norma" style={campo} placeholder="NR-35" value={norma} onChange={e => setNorma(e.target.value)} />
        </div>
      )}
      <div>
        <label style={rotulo} htmlFor="conf-emissao-prestador">Emissão</label>
        <input id="conf-emissao-prestador" type="date" style={campo} value={emissao} onChange={e => {
          setEmissao(e.target.value);
          if (!vencimentoManual) { setVencimento(tipo ? sugerirVencimento(e.target.value, tipo.validadeDias) : ''); }
        }} />
      </div>
      <div>
        <label style={rotulo} htmlFor="conf-validade-prestador">Validade{tipo && !tipo.exigeValidade ? ' (se houver)' : ''}</label>
        <input id="conf-validade-prestador" type="date" style={campo} value={vencimento} onChange={e => { setVencimento(e.target.value); setVencimentoManual(true); }} />
        {tipo && tipo.validadeDias && !vencimentoManual && <div style={ajuda}>Sugerida: emissão + {tipo.validadeDias} dias. Confira no documento.</div>}
      </div>
      <div style={{ gridColumn: '1 / -1' }}>
        <label style={rotulo} htmlFor="conf-obs-prestador">Observações</label>
        <textarea id="conf-obs-prestador" style={{ ...campo, resize: 'vertical' }} rows={2} value={observacoes} onChange={e => setObservacoes(e.target.value)} />
      </div>
    </div>
  );
};
