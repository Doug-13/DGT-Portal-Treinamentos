import * as React from 'react';

import {
  FornecedoresService
} from '../../services/fornecedores/FornecedoresService';

import {
  ANEXOS_SIMPLES,
  CATEGORIAS_FORNECEDOR,
  CERTIDOES,
  CONSULTAS_COMPLEMENTARES,
  CodigoCertidao,
  CodigoComplementar,
  TIPOS_CONSULTA_RESTRITA,
  consultaEmAtencao,
  CRITICIDADES,
  ehTipoOutrosAnexos,
  Criticidade,
  FAIXAS_FATURAMENTO_SIMPLES,
  PORTES_FICHA,
  PREVISOES_MUDANCA_REGIME,
  TIPOS_SOLICITACAO,
  IConsultaFornecedor,
  IDocumentoFornecedor,
  IFornecedor,
  IHistoricoFornecedor,
  ITipoDocumentoFornecedor,
  REGIMES_TRIBUTARIOS,
  ROTULO_CONSULTA,
  SITUACAO_A_CONFERIR,
  STATUS_FORNECEDOR,
  StatusFornecedor
} from '../../services/fornecedores/modeloFornecedores';

import {
  calcularSituacao,
  EstadoDocumento,
  IItemSituacao,
  sugerirVencimento,
  tipoSeAplica
} from '../../services/fornecedores/situacaoDocumental';

import {
  documentosManuaisPendentes
} from '../../services/fornecedores/homologacao';

import {
  foiReativado,
  MOTIVO_ATUALIZACAO_PERIODICA
} from '../../services/fornecedores/regrasCadastro';

import {
  formatarCnpj
} from '../../utils/cnpj';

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
  formatarDataHora,
  painel,
  rotulo
} from '../Kits/kitsComum';

import {
  CampoContato
} from './ListaFornecedoresView';

import ColaboradoresFornecedorView from './ColaboradoresFornecedorView';

import {
  NivelColaboradores,
  ehHistoricoDeColaborador,
  podeVerColaboradores,
  podeVerCpfColaborador
} from '../../services/fornecedores/acessoColaboradores';
import FichaFornecedorView from './FichaFornecedorView';
import HomologacaoFornecedorView, { IContextoFluxoHomologacao } from './HomologacaoFornecedorView';
import ContratosFornecedorView, { CamposContrato } from './ContratosFornecedorView';
import AnotacoesFornecedorView from './AnotacoesFornecedorView';
import ConsultasManuaisView from './ConsultasManuaisView';

import {
  ehLinhaDeAnotacao
} from '../../services/fornecedores/anotacoes';

import {
  IDadosContrato,
  projetosDistintos,
  validarContrato
} from '../../services/fornecedores/contratos';

import {
  CamposDocumentoPrestador,
  IDadosDocumentoPrestador,
  ImportarPrestadoresModal
} from './PrestadoresHomologacao';
import {
  ehPlanilhaXlsx
} from '../../services/fornecedores/planilhaPrestadores';
import {
  ALERTA_CNPJ_IA,
  ISugestaoDocumentoIa,
  mostrarBotaoSugestaoIa,
  SELO_SUGESTAO_IA,
  usouSugestao
} from '../../services/fornecedores/sugestaoIaDocumento';

// ============================================================
// FORNECEDORES — DETALHE
//
// Seções: Dados · Ficha · Documentos · Contratos · Consultas · Homologação · Histórico
// Status restritos (só administrador do módulo): Homologado, Suspenso,
// Bloqueado, Descredenciado e Reprovado. "Em homologação" e "Com
// restrição" qualquer pessoa com o módulo pode definir.
// ============================================================

const STATUS_RESTRITOS: StatusFornecedor[] = ['Homologado', 'Suspenso', 'Bloqueado', 'Descredenciado', 'Reprovado'];

export type Secao = 'dados' | 'ficha' | 'documentos' | 'contratos' | 'consultas' | 'homologacao' | 'anotacoes' | 'historico';

const SECOES: Array<{ id: Secao; rotulo: string }> = [
  { id: 'dados', rotulo: 'Dados' },
  { id: 'ficha', rotulo: 'Ficha' },
  { id: 'documentos', rotulo: 'Documentos' },
  { id: 'contratos', rotulo: 'Contratos' },
  { id: 'consultas', rotulo: 'Consultas' },
  { id: 'homologacao', rotulo: 'Homologação' },
  { id: 'anotacoes', rotulo: 'Anotações' },
  { id: 'historico', rotulo: 'Histórico' }
];

// Avisos do plugin (ex.: configuração inválida), sem repetir entre chamadas.
const guardarAvisos = (destino: string[], r: { avisos?: string[] }): void => {
  (r.avisos || []).forEach(a => { if (destino.indexOf(a) < 0) { destino.push(a); } });
};

const opcoes = (lista: string[], atual: string): string[] =>
  atual && lista.indexOf(atual) < 0 ? lista.concat([atual]) : lista;

const dataBr = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
};

const TOM_ESTADO: Record<EstadoDocumento, TomSelo> = {
  'OK': 'ciano',
  'Sem validade': 'cinza',
  'A vencer': 'azul',
  'Vencido': 'indigo',
  'Faltando': 'indigo'
};

const rotuloEstado = (item: IItemSituacao): string => {
  if (item.estado === 'Faltando') { return '! faltando'; }
  if (item.estado === 'Vencido') { return `! vencido há ${Math.abs(item.dias || 0)} dia(s)`; }
  if (item.estado === 'A vencer') { return `vence em ${item.dias} dia(s)`; }
  if (item.estado === 'OK' && !item.documento) { return 'opcional'; }
  return item.estado === 'OK' ? '✓ em dia' : 'sem validade';
};

const Linha: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <div style={{ display: 'flex', gap: '12px', padding: '7px 0', borderBottom: `1px solid ${COR.fundo}`, fontSize: '14px' }}>
    <div style={{ width: '200px', flexShrink: 0, color: COR.texto2 }}>{titulo}</div>
    <div style={{ flex: 1, whiteSpace: 'pre-wrap' }}>{children || '—'}</div>
  </div>
);

// ------------------------------------------------------------
// Editar cadastro
// ------------------------------------------------------------

const EditarFornecedorModal: React.FC<{
  fornecedor: IFornecedor;
  administra: boolean;
  fechar: () => void;
  salvar: (novo: IFornecedor, motivo: string) => Promise<void>;
}> = ({ fornecedor, administra, fechar, salvar }) => {

  const [f, setF] = React.useState<IFornecedor>({ ...fornecedor });
  const [motivo, setMotivo] = React.useState('');
  const [gravando, setGravando] = React.useState(false);
  const [erro, setErro] = React.useState('');

  const mudar = (parcial: Partial<IFornecedor>): void => setF(atual => ({ ...atual, ...parcial }));

  const statusPermitidos = STATUS_FORNECEDOR.filter(s =>
    administra || STATUS_RESTRITOS.indexOf(s) < 0 || s === fornecedor.status);

  const confirmar = async (): Promise<void> => {
    setGravando(true);
    setErro('');
    try {
      await salvar(f, motivo);
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      setGravando(false);
    }
  };

  return (
    <Modal
      titulo="Editar fornecedor"
      subtitulo="Toda alteração fica no histórico com o motivo."
      aoFechar={() => { if (!gravando) { fechar(); } }}
      largura={760}
      rodape={(
        <>
          <button type="button" style={botao('secundario', gravando)} disabled={gravando} onClick={fechar}>Cancelar</button>
          <button type="button" style={botao('principal', gravando || !motivo.trim())} disabled={gravando || !motivo.trim()} onClick={() => { confirmar().catch(() => undefined); }}>
            {gravando ? 'Salvando…' : 'Salvar'}
          </button>
        </>
      )}
    >
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px 14px' }}>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={rotulo} htmlFor="ed-razao">Razão social</label>
          <input id="ed-razao" style={campo} value={f.razaoSocial} onChange={e => mudar({ razaoSocial: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-fantasia">Nome fantasia</label>
          <input id="ed-fantasia" style={campo} value={f.nomeFantasia} onChange={e => mudar({ nomeFantasia: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-status">Status</label>
          <select id="ed-status" style={campo} value={f.status} onChange={e => mudar({ status: e.target.value as StatusFornecedor })}>
            {statusPermitidos.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          {!administra && <div style={ajuda}>Homologado, Suspenso, Bloqueado e Descredenciado: só o administrador do módulo.</div>}
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-categoria">Categoria</label>
          <select id="ed-categoria" style={campo} value={f.categoria} onChange={e => mudar({ categoria: e.target.value })}>
            {CATEGORIAS_FORNECEDOR.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-criticidade">Criticidade</label>
          <select id="ed-criticidade" style={campo} value={f.criticidade} onChange={e => mudar({ criticidade: e.target.value as Criticidade })}>
            {CRITICIDADES.map(c => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-regime">Regime tributário</label>
          <select id="ed-regime" style={campo} value={f.regimeTributario} onChange={e => mudar({ regimeTributario: e.target.value })}>
            {REGIMES_TRIBUTARIOS.map(r => <option key={r} value={r}>{r || 'Não informado'}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-ie">Inscrição estadual</label>
          <input id="ed-ie" style={campo} value={f.inscricaoEstadual} onChange={e => mudar({ inscricaoEstadual: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-im">Inscrição municipal</label>
          <input id="ed-im" style={campo} value={f.inscricaoMunicipal} onChange={e => mudar({ inscricaoMunicipal: e.target.value })} />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={rotulo} htmlFor="ed-endereco">Endereço</label>
          <input id="ed-endereco" style={campo} value={f.endereco} onChange={e => mudar({ endereco: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-cidade">Cidade</label>
          <input id="ed-cidade" style={campo} value={f.cidade} onChange={e => mudar({ cidade: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-uf">UF</label>
          <input id="ed-uf" style={campo} maxLength={2} value={f.uf} onChange={e => mudar({ uf: e.target.value.toUpperCase() })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-cep">CEP</label>
          <input id="ed-cep" style={campo} maxLength={9} value={f.cep} onChange={e => mudar({ cep: e.target.value })} />
        </div>
      </div>

      <div style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', margin: '16px 0 6px', color: COR.texto2 }}>Ficha SUP-CPL-01</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px 14px' }}>
        <div>
          <label style={rotulo} htmlFor="ed-solicitacao">Tipo de solicitação</label>
          <select id="ed-solicitacao" style={campo} value={f.tipoSolicitacao} onChange={e => mudar({ tipoSolicitacao: e.target.value })}>
            {opcoes([''].concat(TIPOS_SOLICITACAO), f.tipoSolicitacao).map(t => <option key={t} value={t}>{t || 'Não informado'}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-telefone">Telefone geral</label>
          <input id="ed-telefone" style={campo} value={f.telefone} onChange={e => mudar({ telefone: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-site">Site</label>
          <input id="ed-site" style={campo} value={f.site} onChange={e => mudar({ site: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-emailnf">E-mail para pedidos / NF</label>
          <input id="ed-emailnf" style={campo} value={f.emailPedidos} onChange={e => mudar({ emailPedidos: e.target.value })} />
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-porte">Porte declarado</label>
          <select id="ed-porte" style={campo} value={f.porteDeclarado} onChange={e => mudar({ porteDeclarado: e.target.value })}>
            {opcoes(PORTES_FICHA, f.porteDeclarado).map(p => <option key={p} value={p}>{p || 'Não informado'}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-faixa">Faixa de faturamento (Simples)</label>
          <select id="ed-faixa" style={campo} value={f.faixaFaturamento} onChange={e => mudar({ faixaFaturamento: e.target.value })}>
            {opcoes(FAIXAS_FATURAMENTO_SIMPLES, f.faixaFaturamento).map(p => <option key={p} value={p}>{p || 'Não se aplica'}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-anexo">Anexo do Simples</label>
          <select id="ed-anexo" style={campo} value={f.anexoSimples} onChange={e => mudar({ anexoSimples: e.target.value })}>
            {opcoes(ANEXOS_SIMPLES, f.anexoSimples).map(p => <option key={p} value={p}>{p || 'Não se aplica'}</option>)}
          </select>
        </div>
        <div>
          <label style={rotulo} htmlFor="ed-mudanca">Mudança de regime prevista</label>
          <select id="ed-mudanca" style={campo} value={f.previsaoMudancaRegime} onChange={e => mudar({ previsaoMudancaRegime: e.target.value })}>
            {opcoes(PREVISOES_MUDANCA_REGIME, f.previsaoMudancaRegime).map(p => <option key={p} value={p}>{p || 'Não informado'}</option>)}
          </select>
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={rotulo} htmlFor="ed-catficha">Categoria de fornecimento (declarada)</label>
          <input id="ed-catficha" style={campo} value={f.categoriaFornecimento} onChange={e => mudar({ categoriaFornecimento: e.target.value })} />
        </div>
      </div>
      <label style={rotulo} htmlFor="ed-descricao">Produtos e/ou serviços fornecidos</label>
      <textarea id="ed-descricao" style={{ ...campo, resize: 'vertical' }} rows={2} value={f.descricaoFornecimento} onChange={e => mudar({ descricaoFornecimento: e.target.value })} />
      <label style={rotulo} htmlFor="ed-cert">Certificações (ISO, Pró-Ética, outras)</label>
      <textarea id="ed-cert" style={{ ...campo, resize: 'vertical' }} rows={2} value={f.certificacoes} onChange={e => mudar({ certificacoes: e.target.value })} />
      <label style={rotulo} htmlFor="ed-detalhe">Detalhamento das respostas positivas</label>
      <textarea id="ed-detalhe" style={{ ...campo, resize: 'vertical' }} rows={2} value={f.detalhamentoPositivas} onChange={e => mudar({ detalhamentoPositivas: e.target.value })} />

      <div style={{ marginTop: '14px' }}>
        <CampoContato titulo="Contato comercial" valor={f.contatoComercial} aoMudar={c => mudar({ contatoComercial: c })} />
        <CampoContato titulo="Contato fiscal / contábil" valor={f.contatoFiscal} aoMudar={c => mudar({ contatoFiscal: c })} />
        <CampoContato titulo="Contato financeiro / faturamento" valor={f.contatoFinanceiro} aoMudar={c => mudar({ contatoFinanceiro: c })} />
        <CampoContato titulo="Contato integridade / compliance" valor={f.contatoIntegridade} aoMudar={c => mudar({ contatoIntegridade: c })} />
      </div>

      <label style={rotulo} htmlFor="ed-obs">Observações</label>
      <textarea id="ed-obs" style={{ ...campo, resize: 'vertical' }} rows={3} value={f.observacoes} onChange={e => mudar({ observacoes: e.target.value })} />

      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px', fontSize: '13.5px' }}>
        <input type="checkbox" checked={f.ativo} onChange={e => mudar({ ativo: e.target.checked })} />
        Cadastro ativo (desmarque para tirar de uso; nada é apagado)
      </label>

      <div style={{ marginTop: '14px' }}>
        <label style={rotulo} htmlFor="ed-motivo">Motivo da alteração</label>
        <textarea id="ed-motivo" style={{ ...campo, resize: 'vertical' }} rows={2} value={motivo} onChange={e => setMotivo(e.target.value)}
          placeholder="Ex.: homologação aprovada pela Coordenação de Suprimentos em 10/11." />
      </div>
    </Modal>
  );
};

// ------------------------------------------------------------
// Registrar / renovar documento
// ------------------------------------------------------------

const DocumentoModal: React.FC<{
  tipo: ITipoDocumentoFornecedor;
  envioDisponivel: boolean;
  fechar: () => void;
  salvar: (dados: { titulo: string; emissao: string; vencimento: string; observacoes: string; arquivo?: File; linkArquivo?: string }) => Promise<void>;
}> = ({ tipo, envioDisponivel, fechar, salvar }) => {

  // "Outros anexos": título próprio; um anexo não substitui o outro.
  const avulso = ehTipoOutrosAnexos(tipo.nome);
  const [tituloAnexo, setTituloAnexo] = React.useState('');
  const [emissao, setEmissao] = React.useState('');
  const [vencimento, setVencimento] = React.useState('');
  const [vencimentoManual, setVencimentoManual] = React.useState(false);
  const [observacoes, setObservacoes] = React.useState('');
  const [arquivo, setArquivo] = React.useState<File | undefined>(undefined);
  const [link, setLink] = React.useState('');
  const [gravando, setGravando] = React.useState(false);
  const [erro, setErro] = React.useState('');

  const mudarEmissao = (valor: string): void => {
    setEmissao(valor);
    if (!vencimentoManual) {
      setVencimento(sugerirVencimento(valor, tipo.validadeDias));
    }
  };

  const confirmar = async (): Promise<void> => {
    if (avulso && !tituloAnexo.trim()) {
      setErro('Informe o título do anexo (ex.: Proposta comercial 2026).');
      return;
    }
    setGravando(true);
    setErro('');
    try {
      await salvar({ titulo: avulso ? tituloAnexo.trim() : tipo.nome, emissao, vencimento, observacoes, arquivo, linkArquivo: link });
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      setGravando(false);
    }
  };

  return (
    <Modal
      titulo={tipo.nome}
      subtitulo={avulso
        ? 'Anexo avulso (proposta, apresentação, e-mail salvo). Cada anexo fica na lista: um não substitui o outro.'
        : (tipo.descricao || 'Registre a versão atual do documento. A anterior fica no histórico.')}
      aoFechar={() => { if (!gravando) { fechar(); } }}
      largura={620}
      rodape={(
        <>
          <button type="button" style={botao('secundario', gravando)} disabled={gravando} onClick={fechar}>Cancelar</button>
          <button type="button" style={botao('principal', gravando)} disabled={gravando} onClick={() => { confirmar().catch(() => undefined); }}>
            {gravando ? 'Gravando…' : 'Registrar'}
          </button>
        </>
      )}
    >
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      <div style={{ marginBottom: '10px' }}>
        <Selo tom={tipo.visibilidade === 'Externo' ? 'azul' : 'cinza'}>
          {tipo.visibilidade === 'Externo' ? 'Externo: o fornecedor verá no portal futuro' : 'Interno: só a DGT vê'}
        </Selo>
      </div>

      {avulso && (
        <div style={{ marginBottom: '10px' }}>
          <label style={rotulo} htmlFor="doc-titulo">Título do anexo</label>
          <input id="doc-titulo" style={campo} value={tituloAnexo} maxLength={150} onChange={e => setTituloAnexo(e.target.value)}
            placeholder="Ex.: Proposta comercial 2026" />
          <div style={ajuda}>Não coloque CPF, dados bancários ou outros dados pessoais no título.</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px 14px' }}>
        <div>
          <label style={rotulo} htmlFor="doc-emissao">{avulso ? 'Data do anexo' : 'Emissão'}</label>
          <input id="doc-emissao" type="date" style={campo} value={emissao} onChange={e => mudarEmissao(e.target.value)} />
        </div>
        <div>
          <label style={rotulo} htmlFor="doc-validade">Validade{tipo.exigeValidade ? '' : ' (se houver)'}</label>
          <input id="doc-validade" type="date" style={campo} value={vencimento} onChange={e => { setVencimento(e.target.value); setVencimentoManual(true); }} />
          {tipo.validadeDias && !vencimentoManual && <div style={ajuda}>Sugerida: emissão + {tipo.validadeDias} dias. Confira no documento.</div>}
        </div>
      </div>

      <div style={{ marginTop: '12px' }}>
        <label style={rotulo} htmlFor="doc-arquivo">Arquivo</label>
        <input id="doc-arquivo" type="file" disabled={!envioDisponivel} onChange={e => setArquivo(e.target.files && e.target.files[0] ? e.target.files[0] : undefined)} />
        <div style={ajuda}>
          {envioDisponivel
            ? 'Vai para a biblioteca de documentos de fornecedores, numa pasta do fornecedor.'
            : 'Envio indisponível nesta página: informe o link do arquivo abaixo.'}
        </div>
      </div>

      <div style={{ marginTop: '10px' }}>
        <label style={rotulo} htmlFor="doc-link">ou link do arquivo no SharePoint</label>
        <input id="doc-link" style={campo} value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" />
      </div>

      <div style={{ marginTop: '10px' }}>
        <label style={rotulo} htmlFor="doc-obs">Observações</label>
        <textarea id="doc-obs" style={{ ...campo, resize: 'vertical' }} rows={2} value={observacoes} onChange={e => setObservacoes(e.target.value)} />
      </div>
    </Modal>
  );
};

// ------------------------------------------------------------
// Conferir documento recebido por e-mail ("A conferir")
// ------------------------------------------------------------

// Valor do select para "este arquivo é um contrato".
const OPCAO_CONTRATO = '__contrato__';

// Valor do select para "este arquivo é de um prestador terceiro".
const OPCAO_PRESTADOR = '__prestador__';

// Nome sugerido: o do arquivo, sem extensão e sem o sufixo do Clicksign.
const nomeSugeridoContrato = (arquivo: string): string =>
  (arquivo || '').replace(/\.[^.]+$/, '').replace(/\s*-\s*Clicksign\s*$/i, '').trim();

const ConferirDocumentoModal: React.FC<{
  recebido: IDocumentoFornecedor;
  tipos: ITipoDocumentoFornecedor[];
  categoria: string;
  projetos: string[];
  // Sugestão da IA: só com a configuração ligada (iaConferenciaDocumentos).
  iaAtiva?: boolean;
  sugerirIa?: () => Promise<ISugestaoDocumentoIa>;
  fechar: () => void;
  salvar: (dados: { tipo: ITipoDocumentoFornecedor; emissao: string; vencimento: string; observacoes: string; usouSugestaoIa: boolean }) => Promise<void>;
  salvarContrato: (dados: IDadosContrato) => Promise<void>;
  // Documento de prestador terceiro (só para quem vê os prestadores).
  prestadores?: { servico: FornecedoresService; fornecedorId: string };
  salvarPrestador?: (dados: IDadosDocumentoPrestador) => Promise<void>;
}> = ({ recebido, tipos, categoria, projetos, iaAtiva, sugerirIa, fechar, salvar, salvarContrato, prestadores, salvarPrestador }) => {

  // Só tipos da empresa (tipo de colaborador nunca entra no Conferir).
  const ativos = tipos.filter(t => t.ativo && t.aplicaA !== 'Colaborador');
  const daCategoria = ativos.filter(t => tipoSeAplica(t, categoria));
  const outros = ativos.filter(t => !tipoSeAplica(t, categoria));

  const [tipoId, setTipoId] = React.useState('');
  const [emissao, setEmissao] = React.useState('');
  const [vencimento, setVencimento] = React.useState('');
  const [vencimentoManual, setVencimentoManual] = React.useState(false);
  const [observacoes, setObservacoes] = React.useState('');
  const [gravando, setGravando] = React.useState(false);
  const [erro, setErro] = React.useState('');
  const [contrato, setContrato] = React.useState<IDadosContrato>(() => ({
    nome: nomeSugeridoContrato(recebido.arquivoNome || recebido.titulo),
    projeto: '', dataAssinatura: '', inicioVigencia: '', fimVigencia: '', observacoes: ''
  }));

  const [sugestao, setSugestao] = React.useState<ISugestaoDocumentoIa | undefined>(undefined);
  const [sugerindo, setSugerindo] = React.useState(false);
  const [falhaIa, setFalhaIa] = React.useState('');

  const ehContrato = tipoId === OPCAO_CONTRATO;
  const ehPrestador = tipoId === OPCAO_PRESTADOR;
  const [dadosPrestador, setDadosPrestador] = React.useState<{ dados?: IDadosDocumentoPrestador; problema: string }>({ problema: '' });
  const tipo = ativos.filter(t => t.id === tipoId)[0];

  // Preenche só o que a IA trouxe; a analista confere e confirma.
  const pedirSugestao = async (): Promise<void> => {
    if (!sugerirIa) {
      return;
    }
    setSugerindo(true);
    setFalhaIa('');
    try {
      const s = await sugerirIa();
      const tipoSugerido = ativos.filter(t => t.id === s.tipoId)[0];
      const tipoFinal = tipoSugerido || tipo;
      if (tipoSugerido) {
        setTipoId(tipoSugerido.id);
      }
      if (s.dataEmissao) {
        setEmissao(s.dataEmissao);
      }
      if (s.dataValidade) {
        setVencimento(s.dataValidade);
        setVencimentoManual(true);
      } else if (s.dataEmissao && !vencimentoManual) {
        // Sem validade no documento: a sugerida pelo tipo (emissão + dias).
        setVencimento(tipoFinal ? sugerirVencimento(s.dataEmissao, tipoFinal.validadeDias) : '');
      }
      setSugestao(s);
    } catch (e) {
      setFalhaIa(String((e as Error)?.message || e));
    } finally {
      setSugerindo(false);
    }
  };

  const seloIa = (campoSugerido: boolean): React.ReactNode =>
    sugestao && campoSugerido ? <span style={{ marginLeft: '6px' }}><Selo tom="indigo">{SELO_SUGESTAO_IA}</Selo></span> : null;

  const atualizarSugestao = (novaEmissao: string, novoTipo?: ITipoDocumentoFornecedor): void => {
    if (!vencimentoManual) {
      setVencimento(novoTipo ? sugerirVencimento(novaEmissao, novoTipo.validadeDias) : '');
    }
  };

  const confirmar = async (): Promise<void> => {
    if (ehPrestador) {
      if (!dadosPrestador.dados || !salvarPrestador) {
        setErro(dadosPrestador.problema || 'Complete os dados do documento do prestador.');
        return;
      }
    } else if (ehContrato) {
      const problema = validarContrato(contrato);
      if (problema) {
        setErro(problema);
        return;
      }
    } else if (!tipo) {
      setErro('Escolha o tipo do documento.');
      return;
    }
    setGravando(true);
    setErro('');
    try {
      if (ehPrestador && dadosPrestador.dados && salvarPrestador) {
        await salvarPrestador(dadosPrestador.dados);
      } else if (ehContrato) {
        await salvarContrato(contrato);
      } else if (tipo) {
        await salvar({ tipo, emissao, vencimento, observacoes, usouSugestaoIa: usouSugestao(sugestao, { tipoId, emissao, vencimento }) });
      }
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      setGravando(false);
    }
  };

  return (
    <Modal
      titulo="Conferir documento recebido"
      subtitulo="Abra o arquivo e diga o que ele é: um tipo de documento (passa a valer e substitui a versão anterior) ou um contrato (vai para a aba Contratos)."
      aoFechar={() => { if (!gravando) { fechar(); } }}
      largura={620}
      rodape={(
        <>
          <button type="button" style={botao('secundario', gravando)} disabled={gravando} onClick={fechar}>Cancelar</button>
          <button type="button" style={botao('principal', gravando)} disabled={gravando} onClick={() => { confirmar().catch(() => undefined); }}>
            {gravando ? 'Gravando…' : ehContrato ? 'Registrar contrato' : ehPrestador ? 'Atribuir ao prestador' : 'Confirmar documento'}
          </button>
        </>
      )}
    >
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      <div style={{ marginBottom: '12px', fontSize: '13.5px' }}>
        <strong style={{ overflowWrap: 'anywhere' }}>{recebido.arquivoNome || recebido.titulo}</strong>
        {recebido.arquivoUrl && <> · <a href={recebido.arquivoUrl} target="_blank" rel="noopener noreferrer" style={{ color: COR.azul }}>abrir o arquivo ↗</a></>}
        {recebido.observacoes && <div style={ajuda}>{recebido.observacoes}</div>}
      </div>

      {mostrarBotaoSugestaoIa(!!iaAtiva && !!sugerirIa, recebido) && !ehContrato && !ehPrestador && (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '10px' }}>
          <button type="button" style={botao('secundario', sugerindo || gravando)} disabled={sugerindo || gravando}
            onClick={() => { pedirSugestao().catch(() => undefined); }}>
            {sugerindo ? 'Lendo o arquivo…' : 'Sugerir com IA'}
          </button>
          <span style={ajuda}>A IA lê o arquivo e sugere o tipo e as datas. Confira antes de confirmar.</span>
        </div>
      )}
      {falhaIa && <Aviso tipo="info">{falhaIa}</Aviso>}
      {sugestao && sugestao.cnpjConfere === false && <Aviso tipo="alerta">{ALERTA_CNPJ_IA}.</Aviso>}
      {sugestao && (
        <div style={{ ...ajuda, marginBottom: '8px' }}>
          Confiança da IA: {sugestao.confianca === 'media' ? 'média' : sugestao.confianca}
          {!sugestao.tipoId && ' · não reconheceu um tipo da lista'}
          {sugestao.observacao && ` · ${sugestao.observacao}`}
        </div>
      )}

      <div>
        <label style={rotulo} htmlFor="conf-tipo">O que é este arquivo?{seloIa(!!sugestao && !!sugestao.tipoId && sugestao.tipoId === tipoId)}</label>
        <select id="conf-tipo" style={campo} value={tipoId} onChange={e => {
          const novo = ativos.filter(t => t.id === e.target.value)[0];
          setTipoId(e.target.value);
          atualizarSugestao(emissao, novo);
        }}>
          <option value="">Escolha…</option>
          <option value={OPCAO_CONTRATO}>Contrato (aba Contratos)</option>
          {prestadores && salvarPrestador && <option value={OPCAO_PRESTADOR}>Documento de prestador terceiro (ASO, NR…)</option>}
          {daCategoria.length > 0 && (
            <optgroup label="Da categoria do fornecedor">
              {daCategoria.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </optgroup>
          )}
          {outros.length > 0 && (
            <optgroup label="Outras categorias">
              {outros.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </optgroup>
          )}
        </select>
      </div>

      {ehContrato && (
        <div style={{ marginTop: '10px' }}>
          <CamposContrato d={contrato} mudar={p => setContrato(a => ({ ...a, ...p }))} projetos={projetos} prefixo="conf-contrato" />
        </div>
      )}

      {ehPrestador && prestadores && (
        <CamposDocumentoPrestador
          servico={prestadores.servico}
          fornecedorId={prestadores.fornecedorId}
          nomeArquivo={recebido.arquivoNome || recebido.titulo}
          aoMudar={(dados, problema) => setDadosPrestador({ dados, problema })}
        />
      )}

      {!ehContrato && !ehPrestador && (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px 14px', marginTop: '10px' }}>
        <div>
          <label style={rotulo} htmlFor="conf-emissao">Emissão{seloIa(!!sugestao && !!sugestao.dataEmissao && sugestao.dataEmissao === emissao)}</label>
          <input id="conf-emissao" type="date" style={campo} value={emissao} onChange={e => { setEmissao(e.target.value); atualizarSugestao(e.target.value, tipo); }} />
        </div>
        <div>
          <label style={rotulo} htmlFor="conf-validade">Validade{tipo && !tipo.exigeValidade ? ' (se houver)' : ''}{seloIa(!!sugestao && !!sugestao.dataValidade && sugestao.dataValidade === vencimento)}</label>
          <input id="conf-validade" type="date" style={campo} value={vencimento} onChange={e => { setVencimento(e.target.value); setVencimentoManual(true); }} />
          {tipo && tipo.validadeDias && !vencimentoManual && <div style={ajuda}>Sugerida: emissão + {tipo.validadeDias} dias. Confira no documento.</div>}
        </div>
      </div>

      )}

      {!ehContrato && !ehPrestador && (
      <div style={{ marginTop: '10px' }}>
        <label style={rotulo} htmlFor="conf-obs">Observações</label>
        <textarea id="conf-obs" style={{ ...campo, resize: 'vertical' }} rows={2} value={observacoes} onChange={e => setObservacoes(e.target.value)} />
      </div>
      )}
    </Modal>
  );
};

const DetalheFornecedorView: React.FC<{
  servico: FornecedoresService;
  fornecedor: IFornecedor;
  tipos: ITipoDocumentoFornecedor[];
  // Tipos de documento de colaborador (só a tela de Colaboradores usa).
  tiposColaborador: ITipoDocumentoFornecedor[];
  administra: boolean;
  // Acesso aos colaboradores dos terceiros (aba Acessos).
  nivelColaboradores: NivelColaboradores;
  // Permissão "Executa consultas manuais" (antecedentes criminais).
  consultasManuais?: boolean;
  usuarioNome: string;
  secaoInicial?: Secao;
  // Atalho da revisão periódica: abre a aba Homologação com o "Abrir ciclo"
  // já em "Atualização periódica".
  abrirCicloPeriodico?: boolean;
  // Motor de fluxos da homologação (SUP-HOM).
  motor?: IContextoFluxoHomologacao;
  voltar: () => void;
  aoAlterar: (aviso?: string) => Promise<void>;
}> = ({ servico, fornecedor, tipos, tiposColaborador, administra, nivelColaboradores, consultasManuais, usuarioNome, secaoInicial, abrirCicloPeriodico, motor, voltar, aoAlterar }) => {

  // Reativado (saiu de Suspenso/inativo): só SUGERE o ciclo de atualização periódica.
  const [sugerirCiclo, setSugerirCiclo] = React.useState(false);
  const [abrirCiclo, setAbrirCiclo] = React.useState(!!abrirCicloPeriodico);

  const verColaboradoresPermitido = podeVerColaboradores(nivelColaboradores);

  const [secao, setSecao] = React.useState<Secao>(secaoInicial || 'dados');
  const [verColaboradores, setVerColaboradores] = React.useState(false);
  const [documentos, setDocumentos] = React.useState<IDocumentoFornecedor[] | undefined>(undefined);
  const [consultas, setConsultas] = React.useState<IConsultaFornecedor[] | undefined>(undefined);
  const [historico, setHistorico] = React.useState<IHistoricoFornecedor[] | undefined>(undefined);
  const [erro, setErro] = React.useState('');
  const [consultando, setConsultando] = React.useState('');
  const [editando, setEditando] = React.useState(false);
  const [registrar, setRegistrar] = React.useState<ITipoDocumentoFornecedor | undefined>(undefined);
  const [verAnteriores, setVerAnteriores] = React.useState(false);
  const [conferir, setConferir] = React.useState<IDocumentoFornecedor | undefined>(undefined);
  // Planilha de prestadores (.xlsx) a importar (só quem vê o CPF).
  const [importar, setImportar] = React.useState<IDocumentoFornecedor | undefined>(undefined);
  const podeImportarPrestadores = podeVerCpfColaborador(nivelColaboradores) && servico.envioDisponivel;
  const [descartando, setDescartando] = React.useState('');
  const [projetos, setProjetos] = React.useState<string[]>([]);
  // Sugestão da IA no Conferir: o plugin diz se está ligada (padrão: não).
  const [iaAtiva, setIaAtiva] = React.useState(false);

  React.useEffect(() => {
    let vivo = true;
    servico.sugestaoIa.ativa().then(ativa => { if (vivo) { setIaAtiva(ativa); } }).catch(() => undefined);
    return () => { vivo = false; };
  }, [servico]);

  // Devolve a lista lida (usada pelo avanço automático da conferência).
  const carregarDocumentos = React.useCallback(async (): Promise<IDocumentoFornecedor[] | undefined> => {
    try {
      const lista = await servico.listarDocumentos(fornecedor.id, tipos);
      setDocumentos(lista);
      return lista;
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      return undefined;
    }
  }, [servico, fornecedor.id, tipos]);

  // Avanço automático: conferência concluída sem pendências obrigatórias
  // (regra em deveAvancarPorConferencia). Devolve o aviso para juntar à
  // mensagem da conferência; vazio = nada a dizer.
  const avancarSeCompleta = async (lista: IDocumentoFornecedor[] | undefined): Promise<string> => {
    if (!motor || !lista) {
      return '';
    }
    const r = await motor.fluxo.avancarSeDocumentacaoCompleta(
      fornecedor,
      motor.contexto,
      calcularSituacao(fornecedor, tipos, lista),
      lista.filter(d => d.situacao === SITUACAO_A_CONFERIR).length);
    return r.aviso ? ` ${r.aviso}` : '';
  };

  const carregarConsultas = React.useCallback(async (): Promise<void> => {
    try {
      setConsultas(await servico.listarConsultas(fornecedor.id, !!consultasManuais));
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    }
  }, [servico, fornecedor.id, consultasManuais]);

  const carregarHistorico = React.useCallback(async (): Promise<void> => {
    try {
      const linhas = await servico.listarHistorico(fornecedor.id);
      // Sem acesso aos colaboradores: as linhas sobre eles não aparecem.
      // Anotações e referências têm aba própria (ficam fora do histórico).
      const semAnotacoes = linhas.filter(h => !ehLinhaDeAnotacao(h.acao));
      setHistorico(verColaboradoresPermitido ? semAnotacoes : semAnotacoes.filter(h => !ehHistoricoDeColaborador(h.acao)));
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    }
  }, [servico, fornecedor.id, verColaboradoresPermitido]);

  React.useEffect(() => {
    setDocumentos(undefined);
    setConsultas(undefined);
    setHistorico(undefined);
    carregarDocumentos().catch(() => undefined);
  }, [carregarDocumentos]);

  React.useEffect(() => {
    if (secao === 'consultas' && !consultas) { carregarConsultas().catch(() => undefined); }
    if (secao === 'historico' && !historico) { carregarHistorico().catch(() => undefined); }
  }, [secao, consultas, historico, carregarConsultas, carregarHistorico]);

  const situacao = calcularSituacao(fornecedor, tipos, documentos || []);

  // Uma certidão por chamada: cada fonte pode levar quase 1 minuto e o
  // Dataverse encerra o plugin em 2 minutos.
  const consultarCertidoes = async (codigos: CodigoCertidao[]): Promise<void> => {
    setErro('');
    const partes: string[] = [];
    const avisos: string[] = [];
    try {
      for (let i = 0; i < codigos.length; i++) {
        const certidao = CERTIDOES.filter(c => c.codigo === codigos[i])[0];
        setConsultando(`Emitindo ${certidao.rotulo} (${i + 1} de ${codigos.length})…`);
        const r = await servico.consultar(fornecedor.id, [codigos[i]], usuarioNome);
        const item = r.certidoes && r.certidoes[codigos[i]];
        partes.push(`${certidao.rotulo}: ${item ? item.mensagem : 'sem resposta'}`);
        guardarAvisos(avisos, r);
      }
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setConsultando('');
      await carregarConsultas();
      await carregarDocumentos();
      await aoAlterar(partes.concat(avisos).join(' · '));
    }
  };

  // Consultas complementares (PGFN devedores, dívida ativa, Sintegra,
  // Comprot, MTE): uma chamada por consulta, para caber no tempo.
  const consultarComplementares = async (codigos: CodigoComplementar[]): Promise<void> => {
    setErro('');
    const partes: string[] = [];
    const avisos: string[] = [];
    try {
      for (let i = 0; i < codigos.length; i++) {
        const item = CONSULTAS_COMPLEMENTARES.filter(c => c.codigo === codigos[i])[0];
        setConsultando(`Consultando ${item.rotulo} (${i + 1} de ${codigos.length})…`);
        const r = await servico.consultar(fornecedor.id, [codigos[i]], usuarioNome);
        const resposta = r.complementares && r.complementares[codigos[i]];
        partes.push(`${item.rotulo}: ${resposta ? resposta.mensagem : 'sem resposta'}`);
        guardarAvisos(avisos, r);
      }
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setConsultando('');
      await carregarConsultas();
      await aoAlterar(partes.concat(avisos).join(' · '));
    }
  };

  const consultarAgora = async (quais: Array<'cnpj' | 'sancoes'>): Promise<void> => {
    setConsultando(quais.length > 1 ? 'Consultando Receita e sanções…' : quais[0] === 'cnpj' ? 'Consultando a Receita…' : 'Consultando sanções…');
    setErro('');
    try {
      const r = await servico.consultar(fornecedor.id, quais, usuarioNome);
      const partes: string[] = [];
      if (r.cnpj) { partes.push(`CNPJ: ${r.cnpj.mensagem}`); }
      if (r.resultadoSancoes) { partes.push(`Sanções: ${r.resultadoSancoes}`); }
      if (r.leniencia && r.leniencia.registros > 0) { partes.push(`Leniência: ${r.leniencia.mensagem}`); }
      guardarAvisos(partes, r);
      await carregarConsultas();
      await aoAlterar(partes.join(' · '));
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setConsultando('');
    }
  };

  const outrosTipos = tipos.filter(t => t.ativo && !tipoSeAplica(t, fornecedor.categoria));

  // Consultas automáticas e complementares (as restritas ficam na seção própria).
  const automaticas = (consultas || []).filter(c => TIPOS_CONSULTA_RESTRITA.indexOf(c.tipo) < 0);

  // Recebidos por e-mail (Fluxo 2), ainda sem tipo e datas.
  const aConferir = (documentos || []).filter(d => d.situacao === SITUACAO_A_CONFERIR);

  const descartar = async (recebido: IDocumentoFornecedor): Promise<void> => {
    const motivo = window.prompt(
      `Descartar "${recebido.arquivoNome || recebido.titulo}"?\n\nO arquivo continua na pasta do SharePoint; só sai da fila. ` +
      'Informe o motivo (ex.: logo da assinatura do e-mail):',
      'Não é documento do cadastro');
    if (motivo === null) {
      return;
    }
    setDescartando(recebido.id);
    try {
      await servico.descartarDocumento(fornecedor, recebido, motivo, usuarioNome);
      setHistorico(undefined);
      const aviso = await avancarSeCompleta(await carregarDocumentos());
      await aoAlterar(`Arquivo descartado da fila.${aviso}`);
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setDescartando('');
    }
  };

  if (verColaboradores && verColaboradoresPermitido) {
    return (
      <ColaboradoresFornecedorView
        servico={servico}
        fornecedor={fornecedor}
        tiposColaborador={tiposColaborador}
        verCpf={podeVerCpfColaborador(nivelColaboradores)}
        usuarioNome={usuarioNome}
        voltar={() => setVerColaboradores(false)}
        aoAlterar={async () => { setHistorico(undefined); }}
      />
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <button type="button" style={botao('discreto')} onClick={voltar}>← Fornecedores</button>
        <div style={{ flex: 1, minWidth: '240px' }}>
          <div style={{ fontSize: '19px', fontWeight: 700 }}>{fornecedor.razaoSocial}</div>
          <div style={{ fontSize: '13px', color: COR.texto2 }}>
            {fornecedor.cnpj ? formatarCnpj(fornecedor.cnpj) : 'CNPJ protegido (sem permissão de leitura)'}
            {fornecedor.protocolo && ` · ${fornecedor.protocolo}`}
            {fornecedor.categoria && ` · ${fornecedor.categoria}`}
            {fornecedor.criticidade && ` · criticidade ${fornecedor.criticidade}`}
            {fornecedor.classificacaoRisco && ` · risco ${fornecedor.classificacaoRisco.toLowerCase()}`}
          </div>
        </div>
        <Selo tom={fornecedor.status === 'Homologado' ? 'ciano' : STATUS_RESTRITOS.indexOf(fornecedor.status) >= 0 ? 'indigo' : 'azul'}>{fornecedor.status}</Selo>
        {!fornecedor.ativo && <Selo tom="cinza">inativo</Selo>}
        {fornecedor.resultadoSancoes === 'Com registro' && <Selo tom="indigo">! sanção vigente</Selo>}
        {fornecedor.resultadoCertidoes === 'Com pendência' && <Selo tom="indigo">! certidão irregular</Selo>}
        {verColaboradoresPermitido && <button type="button" style={botao('secundario')} onClick={() => setVerColaboradores(true)}>Prestadores terceiros</button>}
      </div>

      {sugerirCiclo && (
        <Aviso
          tipo="info"
          acao={(
            <span style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" style={botao('principal')}
                onClick={() => { setSugerirCiclo(false); setAbrirCiclo(true); setSecao('homologacao'); }}>
                Abrir ciclo de atualização periódica
              </button>
              <button type="button" style={botao('discreto')} onClick={() => setSugerirCiclo(false)}>Agora não</button>
            </span>
          )}
        >
          Fornecedor reativado. Abrir um ciclo de homologação &quot;Atualização periódica&quot; para revisar documentos e consultas?
        </Aviso>
      )}

      <div role="tablist" aria-label="Seções do fornecedor" style={{ display: 'flex', gap: '2px', borderBottom: `1px solid ${COR.cinzaClaro}`, marginBottom: '14px', overflowX: 'auto' }}>
        {SECOES.map(s => {
          const ativo = s.id === secao;
          const contagem = s.id === 'documentos'
            ? `${situacao.pendencias.length > 0 ? ` (${situacao.pendencias.length})` : ''}${aConferir.length > 0 ? ` · ${aConferir.length} a conferir` : ''}`
            : '';
          return (
            <button key={s.id} type="button" role="tab" aria-selected={ativo} onClick={() => setSecao(s.id)}
              style={{ padding: '8px 14px', border: 0, borderBottom: `3px solid ${ativo ? COR.ciano : 'transparent'}`, marginBottom: '-1px', background: 'none', color: COR.azul, fontWeight: ativo ? 700 : 500, fontSize: '13.5px', cursor: 'pointer', fontFamily: 'inherit' }}>
              {s.rotulo}{contagem}
            </button>
          );
        })}
      </div>

      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      {/* ---------------- Dados ---------------- */}
      {secao === 'dados' && (
        <div style={painel}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '6px' }}>
            <button type="button" style={botao('secundario')} onClick={() => setEditando(true)}>Editar</button>
          </div>
          <Linha titulo="Nome fantasia">{fornecedor.nomeFantasia}</Linha>
          <Linha titulo="Situação na Receita">
            {fornecedor.situacaoCadastral ? `${fornecedor.situacaoCadastral}${fornecedor.dataSituacao ? ` desde ${dataBr(fornecedor.dataSituacao)}` : ''}` : 'ainda não consultada'}
          </Linha>
          <Linha titulo="Abertura">{fornecedor.dataAbertura ? dataBr(fornecedor.dataAbertura) : ''}</Linha>
          <Linha titulo="Natureza / porte">{[fornecedor.naturezaJuridica, fornecedor.porte].filter(Boolean).join(' · ')}</Linha>
          <Linha titulo="Atividade principal">{fornecedor.cnaePrincipal}</Linha>
          <Linha titulo="Endereço">{[fornecedor.endereco, [fornecedor.cidade, fornecedor.uf].filter(Boolean).join('/')].filter(Boolean).join(' — ')}</Linha>
          <Linha titulo="Inscrições">{[fornecedor.inscricaoEstadual && `IE ${fornecedor.inscricaoEstadual}`, fornecedor.inscricaoMunicipal && `IM ${fornecedor.inscricaoMunicipal}`].filter(Boolean).join(' · ')}</Linha>
          <Linha titulo="Regime tributário">{fornecedor.regimeTributario}</Linha>
          <Linha titulo="Contato comercial">{[fornecedor.contatoComercial.nome, fornecedor.contatoComercial.email, fornecedor.contatoComercial.telefone].filter(Boolean).join(' · ')}</Linha>
          <Linha titulo="Contato fiscal / contábil">{[fornecedor.contatoFiscal.nome, fornecedor.contatoFiscal.email, fornecedor.contatoFiscal.telefone].filter(Boolean).join(' · ')}</Linha>
          <Linha titulo="Contato financeiro">{[fornecedor.contatoFinanceiro.nome, fornecedor.contatoFinanceiro.email, fornecedor.contatoFinanceiro.telefone].filter(Boolean).join(' · ')}</Linha>
          <Linha titulo="Observações">{fornecedor.observacoes}</Linha>
          <Linha titulo="Cadastrado em">{formatarDataHora(fornecedor.criadoEm)}</Linha>
        </div>
      )}

      {/* ---------------- Documentos ---------------- */}
      {secao === 'documentos' && (
        <div>
          {!documentos && <div style={{ padding: '20px', color: COR.texto2 }}>Carregando documentos…</div>}
          {aConferir.length > 0 && (
            <div style={{ ...painel, marginBottom: '14px', borderLeft: `4px solid ${COR.ciano}` }}>
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>Recebidos por e-mail — a conferir ({aConferir.length})</div>
              <div style={{ ...ajuda, marginBottom: '8px' }}>
                Arquivos que o fornecedor enviou com o protocolo. Ainda não contam como documento: confira cada um (tipo e datas) ou descarte o que não for documento.
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <tbody>
                  {aConferir.map(d => (
                    <tr key={d.id}>
                      <td style={celula}>
                        <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{d.arquivoNome || d.titulo}</div>
                        <div style={{ fontSize: '12px', color: COR.texto2 }}>recebido em {formatarDataHora(d.criadoEm)}</div>
                      </td>
                      <td style={celula}>
                        {d.arquivoUrl ? <a href={d.arquivoUrl} target="_blank" rel="noopener noreferrer" style={{ color: COR.azul }}>abrir</a> : '—'}
                      </td>
                      <td style={{ ...celula, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {podeImportarPrestadores && ehPlanilhaXlsx(d.arquivoNome || d.titulo) && (
                          <><button type="button" style={botao('secundario')} title="Planilha de prestadores terceiros (Nome, CPF, Função)"
                            onClick={() => setImportar(d)}>Importar prestadores</button>{' '}</>
                        )}
                        <button type="button" style={botao('principal')} onClick={() => {
                          setConferir(d);
                          servico.listarContratos()
                            .then(r => setProjetos(projetosDistintos(r.contratos)))
                            .catch(() => setProjetos([]));
                        }}>Conferir</button>{' '}
                        <button type="button" style={botao('discreto', descartando === d.id)} disabled={descartando === d.id}
                          onClick={() => { descartar(d).catch(() => undefined); }}>
                          {descartando === d.id ? 'Descartando…' : 'Descartar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {documentos && situacao.itens.length === 0 && (
            <Aviso tipo="info">Nenhum tipo de documento se aplica à categoria “{fornecedor.categoria || 'sem categoria'}”. Configure em Tipos de documento.</Aviso>
          )}
          {documentos && situacao.itens.length > 0 && (
            <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
                <thead>
                  <tr>
                    <th style={celulaCabecalho}>Documento</th>
                    <th style={celulaCabecalho}>Situação</th>
                    <th style={celulaCabecalho}>Emissão</th>
                    <th style={celulaCabecalho}>Validade</th>
                    <th style={celulaCabecalho}>Arquivo</th>
                    <th style={celulaCabecalho} />
                  </tr>
                </thead>
                <tbody>
                  {situacao.itens.map(item => ehTipoOutrosAnexos(item.tipo.nome) ? (
                    // Anexos avulsos: vários arquivos, todos vigentes, listados aqui.
                    <tr key={item.tipo.id}>
                      <td style={celula} colSpan={5}>
                        <div style={{ fontWeight: 600 }}>{item.tipo.nome}</div>
                        <div style={{ fontSize: '12px', color: COR.texto2 }}>
                          vários arquivos · um não substitui o outro · não registre CPF ou dados bancários no título
                        </div>
                        {(() => {
                          const anexos = (documentos || [])
                            .filter(d => d.tipoId === item.tipo.id && d.situacao === 'Vigente')
                            .sort((x, y) => `${y.emissao}|${y.criadoEm}`.localeCompare(`${x.emissao}|${x.criadoEm}`));
                          return anexos.length === 0
                            ? <div style={{ fontSize: '13px', color: COR.texto2, marginTop: '4px' }}>Nenhum anexo.</div>
                            : (
                              <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: '13.5px', lineHeight: 1.7 }}>
                                {anexos.map(d => (
                                  <li key={d.id}>
                                    <strong>{d.titulo || d.arquivoNome || 'Anexo'}</strong> · {dataBr(d.emissao)} · {d.registradoPor || '—'}
                                    {d.observacoes && <span style={{ color: COR.texto2 }}> · {d.observacoes}</span>}
                                    {d.arquivoUrl && <> · <a href={d.arquivoUrl} target="_blank" rel="noopener noreferrer" style={{ color: COR.azul }}>abrir</a></>}
                                  </li>
                                ))}
                              </ul>
                            );
                        })()}
                      </td>
                      <td style={{ ...celula, textAlign: 'right', verticalAlign: 'top' }}>
                        <button type="button" style={botao('secundario')} onClick={() => setRegistrar(item.tipo)}>Adicionar anexo</button>
                      </td>
                    </tr>
                  ) : (
                    <tr key={item.tipo.id}>
                      <td style={celula}>
                        <div style={{ fontWeight: 600 }}>{item.tipo.nome}</div>
                        <div style={{ fontSize: '12px', color: COR.texto2 }}>
                          {item.tipo.obrigatorio ? 'obrigatório' : 'opcional'} · {item.tipo.visibilidade === 'Externo' ? 'externo' : 'interno'}
                        </div>
                      </td>
                      <td style={celula}><Selo tom={TOM_ESTADO[item.estado]}>{rotuloEstado(item)}</Selo></td>
                      <td style={celula}>{item.documento ? dataBr(item.documento.emissao) : '—'}</td>
                      <td style={celula}>{item.documento && item.documento.vencimento ? dataBr(item.documento.vencimento) : '—'}</td>
                      <td style={celula}>
                        {item.documento && item.documento.arquivoUrl
                          ? <a href={item.documento.arquivoUrl} target="_blank" rel="noopener noreferrer" style={{ color: COR.azul }}>abrir</a>
                          : '—'}
                      </td>
                      <td style={{ ...celula, textAlign: 'right' }}>
                        <button type="button" style={botao('secundario')} onClick={() => setRegistrar(item.tipo)}>
                          {item.documento ? 'Renovar' : 'Registrar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {documentos && outrosTipos.length > 0 && (
            <div style={{ marginTop: '12px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '13px', color: COR.texto2 }}>Documento de outra categoria:</span>
              <select style={{ ...campo, width: 'auto', minWidth: '260px' }} value="" onChange={e => { const t = outrosTipos.filter(x => x.id === e.target.value)[0]; if (t) { setRegistrar(t); } }}>
                <option value="">Escolha…</option>
                {outrosTipos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>
          )}

          {documentos && documentos.some(d => d.situacao === 'Substituído') && (
            <div style={{ marginTop: '14px' }}>
              <button type="button" style={botao('discreto')} onClick={() => setVerAnteriores(!verAnteriores)}>
                {verAnteriores ? '▾' : '▸'} Versões anteriores ({documentos.filter(d => d.situacao === 'Substituído').length})
              </button>
              {verAnteriores && (
                <ul style={{ margin: '8px 0 0', paddingLeft: '20px', fontSize: '13.5px', lineHeight: 1.7 }}>
                  {documentos.filter(d => d.situacao === 'Substituído').map(d => (
                    <li key={d.id}>
                      {d.tipoNome} — emissão {dataBr(d.emissao)}{d.vencimento ? `, validade ${dataBr(d.vencimento)}` : ''} · {d.registradoPor || '—'}
                      {d.arquivoUrl && <> · <a href={d.arquivoUrl} target="_blank" rel="noopener noreferrer" style={{ color: COR.azul }}>abrir</a></>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------------- Consultas ---------------- */}
      {secao === 'consultas' && (
        <div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
            <button type="button" style={botao('principal', !!consultando)} disabled={!!consultando} onClick={() => { consultarAgora(['cnpj', 'sancoes']).catch(() => undefined); }}>
              {consultando || 'Consultar agora'}
            </button>
            <button type="button" style={botao('secundario', !!consultando)} disabled={!!consultando} onClick={() => { consultarAgora(['sancoes']).catch(() => undefined); }}>Só sanções</button>
            <button type="button" style={botao('secundario', !!consultando)} disabled={!!consultando} onClick={() => { consultarAgora(['cnpj']).catch(() => undefined); }}>Só Receita</button>
            <span style={{ fontSize: '12.5px', color: COR.texto2 }}>
              Última: Receita {fornecedor.ultimaConsultaCnpj ? formatarDataHora(fornecedor.ultimaConsultaCnpj) : 'nunca'} · sanções {fornecedor.ultimaConsultaSancoes ? formatarDataHora(fornecedor.ultimaConsultaSancoes) : 'nunca'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 10px' }}>
            <button type="button" style={botao('principal', !!consultando)} disabled={!!consultando}
              onClick={() => { consultarCertidoes(CERTIDOES.map(c => c.codigo)).catch(() => undefined); }}>
              Emitir certidões
            </button>
            {CERTIDOES.map(c => (
              <button key={c.codigo} type="button" style={botao('secundario', !!consultando)} disabled={!!consultando}
                onClick={() => { consultarCertidoes([c.codigo]).catch(() => undefined); }}>
                {c.rotulo}
              </button>
            ))}
            <span style={{ fontSize: '12.5px', color: COR.texto2 }}>
              Certidões: {fornecedor.resultadoCertidoes}
              {fornecedor.vencimentoCertidoes ? ` · próxima a vencer em ${dataBr(fornecedor.vencimentoCertidoes)}` : ''}
              {fornecedor.ultimaConsultaCertidoes ? ` · última ${formatarDataHora(fornecedor.ultimaConsultaCertidoes)}` : ''}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 10px' }}>
            <button type="button" style={botao('principal', !!consultando)} disabled={!!consultando}
              onClick={() => { consultarComplementares(CONSULTAS_COMPLEMENTARES.map(c => c.codigo)).catch(() => undefined); }}>
              Consultas complementares
            </button>
            {CONSULTAS_COMPLEMENTARES.map(c => (
              <button key={c.codigo} type="button" style={botao('secundario', !!consultando)} disabled={!!consultando}
                onClick={() => { consultarComplementares([c.codigo]).catch(() => undefined); }}>
                {c.rotulo}
              </button>
            ))}
          </div>

          <div style={ajuda}>
            Complementares (Infosimples, só resumo, sem documento): PGFN devedores, dívida ativa estadual e Sintegra (quando a UF tem rota configurada),
            Comprot (só de segunda a sexta, 8h–22h) e MTE (processos e transparência salarial). &quot;Consta&quot; e IE irregular aparecem em destaque.
          </div>
          <div style={ajuda}>
            Automáticas: Receita (CNPJá); no Portal da Transparência, CEIS, CNEP, CEPIM e acordos de leniência (leniência é informativa e não altera o resultado de sanções);
            certidões pela Infosimples (CND Federal, FGTS, CNDT; estadual, municipal e CEAT do TRT quando a UF/município tem rota configurada). Certidão regular entra sozinha em Documentos.
            Cada certidão pode levar até 1 minuto. A consulta consolidada do TCU ainda não é automática: emita no site do TCU e registre em Documentos.
          </div>

          {!consultas && <div style={{ padding: '20px', color: COR.texto2 }}>Carregando consultas…</div>}
          {consultas && automaticas.length === 0 && <Aviso tipo="info">Nenhuma consulta registrada ainda.</Aviso>}
          {consultas && automaticas.length > 0 && (
            <div style={{ display: 'grid', gap: '10px', marginTop: '10px' }}>
              {automaticas.map(c => (
                <div key={c.id} style={{ ...painel, padding: '12px 16px', borderLeft: `4px solid ${consultaEmAtencao(c.resultado) ? COR.indigo : COR.ciano}` }}>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <strong>{ROTULO_CONSULTA[c.tipo] || c.tipo}</strong>
                    <Selo tom={consultaEmAtencao(c.resultado) ? 'indigo' : /sem cobertura|não configurada/i.test(c.resultado) ? 'cinza' : 'ciano'}>{c.resultado}</Selo>
                    <span style={{ fontSize: '12.5px', color: COR.texto2 }}>{formatarDataHora(c.quando)} · {c.executadoPor || '—'} · {c.fonte}</span>
                  </div>
                  {c.resumo && <div style={{ fontSize: '13.5px', marginTop: '6px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.5 }}>{c.resumo}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {secao === 'consultas' && consultasManuais && consultas && (
        <ConsultasManuaisView
          servico={servico}
          fornecedor={fornecedor}
          registradas={consultas.filter(c => TIPOS_CONSULTA_RESTRITA.indexOf(c.tipo) >= 0)}
          aoConsultar={async aviso => { setHistorico(undefined); await carregarConsultas(); if (aviso) { await aoAlterar(aviso); } }}
        />
      )}

      {/* ---------------- Ficha ---------------- */}
      {secao === 'ficha' && (
        <FichaFornecedorView
          servico={servico}
          fornecedor={fornecedor}
          usuarioNome={usuarioNome}
          administra={administra}
          documentosPendentes={documentos ? documentosManuaisPendentes(situacao) : undefined}
          aoAlterar={async aviso => { setHistorico(undefined); await aoAlterar(aviso); }}
        />
      )}

      {/* ---------------- Contratos ---------------- */}
      {secao === 'contratos' && (
        <ContratosFornecedorView
          servico={servico}
          fornecedor={fornecedor}
          usuarioNome={usuarioNome}
          aoAlterar={async aviso => { setHistorico(undefined); await aoAlterar(aviso); }}
        />
      )}

      {/* ---------------- Homologação ---------------- */}
      {secao === 'homologacao' && (
        documentos
          ? (
            <HomologacaoFornecedorView
              servico={servico}
              motor={motor}
              fornecedor={fornecedor}
              situacao={situacao}
              aConferir={aConferir.length}
              administra={administra}
              usuarioNome={usuarioNome}
              aoAlterar={async aviso => { setHistorico(undefined); await aoAlterar(aviso); }}
              irParaDocumentos={() => setSecao('documentos')}
              motivoAbrir={abrirCiclo ? MOTIVO_ATUALIZACAO_PERIODICA : undefined}
              aoUsarMotivoAbrir={() => setAbrirCiclo(false)}
            />
          )
          : <div style={{ padding: '20px', color: COR.texto2 }}>Carregando…</div>
      )}

      {/* ---------------- Anotações e referências ---------------- */}
      {secao === 'anotacoes' && (
        <AnotacoesFornecedorView
          servico={servico}
          fornecedorId={fornecedor.id}
          usuarioNome={usuarioNome}
          administra={administra}
          aoAlterar={() => setHistorico(undefined)}
        />
      )}

      {/* ---------------- Histórico ---------------- */}
      {secao === 'historico' && (
        <div>
          {!historico && <div style={{ padding: '20px', color: COR.texto2 }}>Carregando histórico…</div>}
          {historico && historico.length === 0 && <Aviso tipo="info">Sem registros no histórico.</Aviso>}
          {historico && historico.length > 0 && (
            <div style={{ display: 'grid', gap: '8px' }}>
              {historico.map(h => (
                <div key={h.id} style={{ ...painel, padding: '10px 14px' }}>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'baseline' }}>
                    <strong>{h.acao}</strong>
                    <span style={{ fontSize: '12.5px', color: COR.texto2 }}>{formatarDataHora(h.quando)} · {h.usuario || '—'}</span>
                  </div>
                  {h.descricao && <div style={{ fontSize: '13.5px', marginTop: '4px', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{h.descricao}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editando && (
        <EditarFornecedorModal
          fornecedor={fornecedor}
          administra={administra}
          fechar={() => setEditando(false)}
          salvar={async (novo, motivo) => {
            await servico.atualizarFornecedor(novo, fornecedor, motivo, usuarioNome);
            if (administra && foiReativado(fornecedor, novo)) { setSugerirCiclo(true); }
            setEditando(false);
            setHistorico(undefined);
            await aoAlterar('Cadastro atualizado.');
          }}
        />
      )}

      {conferir && (
        <ConferirDocumentoModal
          recebido={conferir}
          tipos={tipos}
          categoria={fornecedor.categoria}
          projetos={projetos}
          iaAtiva={iaAtiva}
          sugerirIa={() => servico.sugestaoIa.sugerir(fornecedor, conferir, tipos)}
          fechar={() => setConferir(undefined)}
          prestadores={verColaboradoresPermitido ? { servico, fornecedorId: fornecedor.id } : undefined}
          salvarPrestador={verColaboradoresPermitido ? async dados => {
            await servico.atribuirDocumentoPrestador(fornecedor, conferir, dados.prestador,
              { tipo: dados.tipo, norma: dados.norma, emissao: dados.emissao, vencimento: dados.vencimento, observacoes: dados.observacoes },
              dados.documentosDoPrestador, dados.tipos, usuarioNome);
            setConferir(undefined);
            setHistorico(undefined);
            const aviso = await avancarSeCompleta(await carregarDocumentos());
            await aoAlterar(`${dados.prestador.nome}: ${dados.tipo.nome}${dados.norma ? ` (${dados.norma})` : ''} atribuído.${aviso}`);
          } : undefined}
          salvarContrato={async dados => {
            await servico.converterEmContrato(fornecedor, conferir, dados, usuarioNome);
            setConferir(undefined);
            setHistorico(undefined);
            const aviso = await avancarSeCompleta(await carregarDocumentos());
            await aoAlterar(`Contrato "${dados.nome}" registrado (aba Contratos).${aviso}`);
          }}
          salvar={async dados => {
            const vigentes = (documentos || []).filter(d => d.tipoId === dados.tipo.id && d.situacao === 'Vigente');
            await servico.conferirDocumento(fornecedor, conferir, dados, vigentes, usuarioNome, { usouSugestaoIa: dados.usouSugestaoIa });
            setConferir(undefined);
            setHistorico(undefined);
            const aviso = await avancarSeCompleta(await carregarDocumentos());
            await aoAlterar(`${dados.tipo.nome}: conferido.${aviso}`);
          }}
        />
      )}

      {importar && (
        <ImportarPrestadoresModal
          servico={servico}
          fornecedor={fornecedor}
          recebido={importar}
          usuarioNome={usuarioNome}
          fechar={() => setImportar(undefined)}
          aoImportar={async aviso => {
            setImportar(undefined);
            setHistorico(undefined);
            const avanco = await avancarSeCompleta(await carregarDocumentos());
            await aoAlterar(`${aviso}${avanco}`);
          }}
        />
      )}

      {registrar && (
        <DocumentoModal
          tipo={registrar}
          envioDisponivel={servico.envioDisponivel}
          fechar={() => setRegistrar(undefined)}
          salvar={async dados => {
            const vigentes = (documentos || []).filter(d => d.tipoId === registrar.id && d.situacao === 'Vigente');
            await servico.registrarDocumento(fornecedor, { ...dados, tipo: registrar }, vigentes, usuarioNome);
            setRegistrar(undefined);
            setHistorico(undefined);
            await carregarDocumentos();
            await aoAlterar(`${registrar.nome}: registrado.`);
          }}
        />
      )}
    </div>
  );
};

export default DetalheFornecedorView;
