import {
  alternarOpcao,
  ehListaMultipla,
  lerOpcoesMarcadas
} from '../../services/fluxo/valorListaMultipla';

import {
  ehFlag,
  ehSimNao,
  valorFlag
} from '../../services/fluxo/tipoFlag';

import * as React from 'react';
import * as ReactDOM from 'react-dom';

import {
  IFluxoAcao,
  IFluxoCampo
} from '../../models/Fluxo';

import {
  IUsuarioAreaAdmin
} from '../../services/AreaAdminService';

import {
  ehAcaoDeDevolucao,
  formatarValorCampo,
  obterElementoAtual,
  tarefaPendente,
  validarAcao
} from '../../services/fluxo/FluxoEngine';

import {
  descreverResolvido,
  resolverResponsaveis,
  IDadosRevisaoResponsaveis
} from '../../services/fluxo/ResolvedorResponsaveis';

import {
  IEstadoFluxoPlanilha
} from '../../services/orcamento/OrcamentoFluxoService';

import {
  situacaoPrazo
} from '../../services/orcamento/diasUteis';

import {
  colunasDoCampo,
  usaGradeDefinida
} from '../../services/fluxo/larguraCampo';

import FluxoDiagrama from '../../components/fluxo/FluxoDiagrama';
import {
  DataverseService
} from '../../services/DataverseService';

import {
  campoVisivel
} from '../../services/fluxo/FluxoEngine';
import CampoAreaFluxo from '../../components/fluxo/CampoAreaFluxo';
import CampoDocumentoFluxo from '../../components/fluxo/CampoDocumentoFluxo';
import CampoComponenteFluxo from '../../components/fluxo/CampoComponenteFluxo';
import CampoAvaliacaoFluxo from '../../components/fluxo/CampoAvaliacaoFluxo';
import TabelaCampoFluxo from '../../components/fluxo/TabelaCampoFluxo';
import CampoUsuarioFluxo from '../../components/fluxo/CampoUsuarioFluxo';
import CampoArquivoFluxo from '../../components/fluxo/CampoArquivoFluxo';

import {
  AnexosAmbienteService
} from '../../services/ambientes/AnexosAmbienteService';

import {
  lerValorArquivo
} from '../../services/fluxo/valorArquivo';

import {
  COR,
  CaixaMensagem,
  FONTE,
  SeloPrazo,
  botao,
  campo,
  cartao,
  formatarDataHora
} from './orcamentoComum';

// ============================================================
// FLUXO DE APROVAÇÃO DA PLANILHA (processo CONT-001)
//
// Mostra o desenho do processo com a etapa atual, quem responde e o
// prazo; para quem é responsável pela etapa, os campos e as ações
// configurados no processo (ex.: Aprovar / Reprovar); e o histórico
// do fluxo (quem fez o quê, quando e com qual comentário).
// ============================================================

export interface IPainelFluxoOrcamentoProps {
  estado: IEstadoFluxoPlanilha;
  dadosResponsaveis: IDadosRevisaoResponsaveis;
  vinculos: IUsuarioAreaAdmin[];
  usuarios: Array<{ id: string; nome: string }>;
  // O usuário é responsável pela etapa atual?
  podeAgir: boolean;
  processando: boolean;
  // Executa a ação; devolve os erros (vazio = deu certo).
  onExecutar?: (acaoChave: string, comentario: string, valores: Record<string, string>) => Promise<string[]>;
  // Avisa a tela que usa o painel sempre que um campo é alterado (ex.:
  // módulo com tela própria que executa a ação pelo seu botão).
  onValoresAlterados?: (valores: Record<string, string>) => void;
  // Texto acima das ações (ex.: "As alterações não salvas serão
  // salvas antes do envio").
  observacaoAcoes?: string;
  // Começa com o diagrama aberto?
  diagramaAberto?: boolean;
  // Textos do cabeçalho (o painel também é usado pelos Ambientes).
  // Sem eles, ficam os textos do Orçamento.
  rotuloFluxo?: string;
  textoConcluido?: string;
  // Ambientes: esconder o histórico (telas configuráveis).
  ocultarHistorico?: boolean;
  // Ambientes em duas colunas: só instruções, campos, comentário e
  // botões (sem cabeçalho, desenho nem histórico).
  modoCompacto?: boolean;
  // Edição administrativa (Administrador do Sistema): campos da etapa
  // editáveis mesmo sem ser o responsável; "Salvar campos" no lugar das
  // ações (a etapa não muda).
  modoEdicaoAdmin?: boolean;
  onSalvarAdmin?: (valores: Record<string, string>, comentario: string) => Promise<string[]>;
  onCancelarEdicaoAdmin?: () => void;
  // Campos do tipo Componente (dados do Dataverse).
  dataverseService?: DataverseService;
  // Campos do tipo Arquivo: onde salvar no SharePoint (pasta dos
  // anexos do registro). Sem ele, o campo só mostra o arquivo.
  destinoArquivos?: {
    servico: AnexosAmbienteService;
    pasta: string;
  };
  // Módulo com telas próprias (Arquitetura de Soluções): valores dos
  // campos lidos das telas do módulo — entram na validação e na
  // exibição, mas são preenchidos lá, não no painel.
  valoresExternos?: Record<string, string>;
  // Campos que não aparecem no painel ('todos' = nenhum campo).
  camposOcultos?: 'todos' | string[];
  // Ações executadas por botões da própria tela do módulo.
  acoesOcultas?: string[];
  // Texto no lugar das ações ocultas (ex.: onde concluir a etapa).
  observacaoAcoesOcultas?: string;
  // true = não mostra as instruções da atividade (a tela do módulo já
  // explica a etapa; evita o mesmo texto duas vezes).
  ocultarInstrucoes?: boolean;
  // Cor dos botões de devolução (ex.: "Devolver a Suprimentos"). Padrão
  // vermelho; Fornecedores usa âmbar para não parecer reprovação. Quem
  // decide que a ação é devolução continua sendo o motor (ehAcaoDeDevolucao).
  tomDevolucao?: 'perigo' | 'atencao';
  // Arquitetura de Soluções: os botões de ação e a caixa de comentário
  // vão para o rodapé da página (encaixes), em vez de ficar no painel.
  encaixeAcoes?: HTMLElement | null;
  // Onde desenhar os campos a preencher (portal), ex.: dentro de uma
  // seção da tela do módulo. Sem encaixe: no próprio painel.
  encaixeCampos?: HTMLElement | null;
  encaixeComentario?: HTMLElement | null;
  // A caixa de comentário só aparece depois de clicar numa ação de
  // devolução ou que exige comentário; o segundo clique confirma.
  comentarioSobDemanda?: boolean;
}

// Ajuda do campo: ícone "?" ao lado do rótulo. O texto aparece ao passar
// o mouse, ao focar com o teclado ou ao tocar (celular); fica oculto o
// resto do tempo, para não poluir o formulário.
export const AjudaCampo: React.FC<{ texto: string; id: string }> = ({ texto, id }) => {
  const [aberta, setAberta] = React.useState(false);
  return (
    <span style={{ position: 'relative', display: 'inline-flex', marginLeft: '6px', verticalAlign: 'middle' }}>
      <button
        type="button"
        aria-label="Ajuda do campo"
        aria-describedby={aberta ? id : undefined}
        aria-expanded={aberta}
        onClick={evento => { evento.preventDefault(); evento.stopPropagation(); setAberta(valor => !valor); }}
        onMouseEnter={() => setAberta(true)}
        onMouseLeave={() => setAberta(false)}
        onFocus={() => setAberta(true)}
        onBlur={() => setAberta(false)}
        style={{
          width: '16px',
          height: '16px',
          padding: 0,
          border: `1px solid ${COR.texto2}`,
          borderRadius: '50%',
          background: '#FFFFFF',
          color: COR.texto2,
          fontSize: '10.5px',
          fontWeight: 700,
          lineHeight: '14px',
          cursor: 'help'
        }}
      >
        ?
      </button>
      {aberta && (
        <span
          id={id}
          role="tooltip"
          style={{
            position: 'absolute',
            top: '22px',
            left: '-8px',
            zIndex: 50,
            width: '260px',
            padding: '8px 10px',
            borderRadius: '8px',
            background: '#202A44',
            color: '#FFFFFF',
            fontSize: '12px',
            fontWeight: 400,
            lineHeight: 1.45,
            textTransform: 'none',
            letterSpacing: 'normal',
            boxShadow: '0 6px 18px rgba(15,23,42,0.25)',
            whiteSpace: 'normal'
          }}
        >
          {texto}
        </span>
      )}
    </span>
  );
};

// Valor de um campo só de leitura. Links longos viram "Abrir link".
export const ValorLeitura: React.FC<{ texto: string }> = ({ texto }) => {
  if (!texto) {
    return <span style={{ color: COR.texto2 }}>—</span>;
  }
  if (/^https?:\/\/\S+$/i.test(texto.trim())) {
    return (
      <a href={texto.trim()} target="_blank" rel="noopener noreferrer" title={texto.trim()} style={{ color: '#0B5CAB', fontWeight: 600 }}>
        Abrir link ↗
      </a>
    );
  }
  return <span style={{ overflowWrap: 'anywhere' }}>{texto}</span>;
};

// Tipos que sempre ocupam a linha inteira e têm desenho próprio.
const TIPOS_LARGOS = ['tabela', 'textoLongo', 'avaliacao', 'componente'];

// ------------------------------------------------------------
// CAMPOS SOMENTE LEITURA (etapa já concluída, ou o Fim)
//
// Mesmo desenho da tela de preenchimento — rótulo em cima, valor numa
// caixa de campo, largura configurada no metadado (linha inteira,
// metade, 1/3...), títulos de seção e regra de exibição — só que
// ninguém edita. Tabelas, avaliação e componente usam o próprio
// desenho, travados.
// ------------------------------------------------------------
export interface ICamposLeituraFluxoProps {
  campos: IFluxoCampo[];
  valores: Record<string, string>;
  usuarios?: Array<{ id: string; nome: string }>;
  dataverseService?: DataverseService;
  // Prefixo dos ids (evita repetir ids entre etapas).
  idPrefixo?: string;
}

export const CamposLeituraFluxo: React.FC<ICamposLeituraFluxoProps> = (props) => {
  const prefixo = props.idPrefixo || 'leitura';
  const usuarios = props.usuarios || [];
  const visiveis = props.campos.filter(item => campoVisivel(item, props.valores));
  if (visiveis.length === 0) {
    return <div style={{ fontSize: '13px', color: COR.texto2 }}>Esta etapa não tem campos.</div>;
  }
  const grade = usaGradeDefinida(visiveis);
  const caixa: React.CSSProperties = { ...campo, background: '#F8FAFC', minHeight: '36px', whiteSpace: 'pre-line' };
  const valorDo = (item: IFluxoCampo): React.ReactNode => {
    const valor = props.valores[item.chave] || '';
    const id = `${prefixo}-${item.chave}`;
    if (item.tipo === 'tabela') {
      return (
        <TabelaCampoFluxo
          id={id}
          rotulo={item.rotulo}
          colunas={item.colunas || []}
          modoColunas={item.modoColunas}
          valor={valor}
          somenteLeitura={true}
          usuarios={usuarios}
          dataverseService={props.dataverseService}
          onAlterar={() => undefined}
        />
      );
    }
    if (item.tipo === 'avaliacao') {
      return <CampoAvaliacaoFluxo id={id} rotulo={item.rotulo} config={item.avaliacao} valor={valor} desabilitado={true} />;
    }
    if (item.tipo === 'componente') {
      return (
        <CampoComponenteFluxo
          id={id}
          rotulo={item.rotulo}
          config={item.componente}
          valor={valor}
          desabilitado={true}
          dataverseService={props.dataverseService}
          valoresRegistro={props.valores}
        />
      );
    }
    const arquivo = item.tipo === 'arquivo' ? lerValorArquivo(valor) : undefined;
    return (
      <div style={caixa} aria-readonly="true">
        {arquivo
          ? <a href={arquivo.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0B5CAB', fontWeight: 600, overflowWrap: 'anywhere' }}>📄 {arquivo.nome}</a>
          : <ValorLeitura texto={formatarValorCampo(item.tipo, valor)} />}
      </div>
    );
  };
  return (
    <div
      data-campos-leitura="sim"
      style={{ display: 'grid', gridTemplateColumns: grade ? 'repeat(12, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}
    >
      {visiveis.map(item => item.tipo === 'titulo'
        ? (
          <div key={item.chave} style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', fontSize: '12px', fontWeight: 700, color: COR.texto2, textTransform: 'uppercase', letterSpacing: '.5px', borderBottom: `1px solid ${COR.borda}`, paddingBottom: '4px', marginTop: '4px' }}>
            {item.rotulo}
            {item.ajuda && <AjudaCampo texto={item.ajuda} id={`ajuda-${prefixo}-${item.chave}`} />}
          </div>
        )
        : (
          <div
            key={item.chave}
            data-campo={item.chave}
            style={{ minWidth: 0, gridColumn: grade ? `span ${colunasDoCampo(item)}` : (TIPOS_LARGOS.indexOf(item.tipo) >= 0 ? '1 / -1' : undefined) }}
          >
            <span style={{ display: 'flex', alignItems: 'center', fontSize: '12.5px', fontWeight: 700, color: COR.azul, marginBottom: '4px' }}>
              {item.rotulo}
              {item.ajuda && <AjudaCampo texto={item.ajuda} id={`ajuda-${prefixo}-${item.chave}`} />}
            </span>
            {valorDo(item)}
          </div>
        ))}
    </div>
  );
};

const PainelFluxoOrcamento: React.FC<IPainelFluxoOrcamentoProps> = (props) => {

  const { estado } = props;
  const { instancia, definicao } = estado;

  const elemento = obterElementoAtual(definicao, instancia);
  const tarefa = tarefaPendente(instancia);
  const concluido = instancia.status === 'concluido';

  const [valores, setValores] = React.useState<Record<string, string>>({});
  const [comentario, setComentario] = React.useState('');
  // comentarioSobDemanda: ação aguardando o comentário para confirmar.
  const [acaoPendente, setAcaoPendente] = React.useState<string>('');
  const [erros, setErros] = React.useState<string[]>([]);
  const [verDiagrama, setVerDiagrama] = React.useState(props.diagramaAberto !== false);
  const [verHistorico, setVerHistorico] = React.useState(false);

  // Nova etapa: limpa o formulário.
  React.useEffect(() => {
    setValores({});
    setComentario('');
    setErros([]);
  }, [instancia.elementoAtualId, instancia.historico.length]);

  const avisarValores = props.onValoresAlterados;
  React.useEffect(() => {
    if (avisarValores) {
      avisarValores(valores);
    }
  }, [valores]);

  const valoresConsolidados: Record<string, string> = { ...instancia.valores, ...(props.valoresExternos || {}), ...valores };
  // Flag sem valor conta como desmarcada (regras de exibição da etapa).
  (elemento ? elemento.campos : []).forEach(item => {
    if (ehFlag(item.tipo) && !valoresConsolidados[item.chave]) {
      valoresConsolidados[item.chave] = 'nao';
    }
  });

  const camposExibidos =
    !elemento || props.camposOcultos === 'todos'
      ? []
      : elemento.campos.filter(item => (props.camposOcultos || []).indexOf(item.chave) < 0);

  const acoesExibidas =
    elemento ? elemento.acoes.filter(acao => (props.acoesOcultas || []).indexOf(acao.chave) < 0) : [];

  const responsaveis =
    tarefa
      ? resolverResponsaveis(tarefa.responsaveis, props.dadosResponsaveis)
        .map(item => descreverResolvido(item, props.vinculos, props.usuarios))
        .filter((texto, indice, lista) => !!texto && lista.indexOf(texto) === indice)
      : [];

  // Desenha no encaixe (portal) quando houver; senão, no próprio painel.
  const embrulhar = (destino: HTMLElement | null | undefined, conteudo: React.ReactElement): React.ReactNode =>
    destino ? ReactDOM.createPortal(conteudo, destino) : conteudo;

  const prazo = tarefa && tarefa.prazo ? situacaoPrazo(tarefa.prazo, tarefa.criadaEm) : undefined;

  const executar = async (acao: IFluxoAcao): Promise<void> => {
    if (!elemento || !props.onExecutar) {
      return;
    }
    if (props.comentarioSobDemanda && (acao.exigeComentario || ehAcaoDeDevolucao(acao)) && acaoPendente !== acao.chave) {
      setAcaoPendente(acao.chave);
      setErros([]);
      return;
    }
    const problemas = validarAcao(elemento, acao, comentario, valoresConsolidados);
    if (problemas.length > 0) {
      setErros(problemas);
      return;
    }
    const confirmacao =
      acao.mensagemConfirmacao ||
      `Confirmar "${acao.rotulo}" na etapa "${elemento.nome}"?`;
    if (!window.confirm(confirmacao)) {
      return;
    }
    setErros([]);
    const resultado = await props.onExecutar(acao.chave, comentario.trim(), valores);
    if (resultado.length > 0) {
      setErros(resultado);
    } else {
      setAcaoPendente('');
      setComentario('');
    }
  };

  // Lista usada pelos campos do tipo "usuário" (já carregada pela tela).
  const usuariosBusca = React.useMemo(
    () => props.usuarios.map(usuario => ({ id: usuario.id, nome: usuario.nome })),
    [props.usuarios]
  );

  // Herdado do documento pai como somente leitura (subprocesso).
  const campoSomenteLeitura = (item: IFluxoCampo): boolean =>
    !!item.somenteLeitura ||
    (!props.podeAgir && !props.modoEdicaoAdmin) ||
    (instancia.camposSomenteLeitura || []).indexOf(item.chave) >= 0;

  const renderCampo = (item: IFluxoCampo): React.ReactNode => {
    const valor = valoresConsolidados[item.chave] || '';
    const somenteLeitura = campoSomenteLeitura(item);
    const alterar = (novo: string): void => setValores(atual => ({ ...atual, [item.chave]: novo }));

    if (item.tipo === 'componente') {
      return (
        <CampoComponenteFluxo
          id={`orc-${item.chave}`}
          rotulo={item.rotulo}
          config={item.componente}
          valor={valor}
          desabilitado={somenteLeitura || props.processando}
          onAlterar={alterar}
          dataverseService={props.dataverseService}
          valoresRegistro={valoresConsolidados}
        />
      );
    }

    if (item.tipo === 'avaliacao') {
      return (
        <CampoAvaliacaoFluxo
          id={`orc-${item.chave}`}
          rotulo={item.rotulo}
          config={item.avaliacao}
          valor={valor}
          desabilitado={somenteLeitura || props.processando}
          onAlterar={alterar}
        />
      );
    }

    if (item.tipo === 'tabela') {
      return (
        <TabelaCampoFluxo
          id={`orc-${item.chave}`}
          rotulo={item.rotulo}
          colunas={item.colunas || []}
          modoColunas={item.modoColunas}
          valor={valor}
          somenteLeitura={somenteLeitura}
          desabilitado={props.processando}
          usuarios={usuariosBusca}
          dataverseService={props.dataverseService}
          destinoArquivos={props.destinoArquivos}
          onAlterar={alterar}
        />
      );
    }

    if (item.tipo === 'arquivo') {
      return (
        <CampoArquivoFluxo
          id={`orcamento-campo-${item.chave}`}
          rotulo={item.rotulo}
          valor={valor}
          desabilitado={somenteLeitura || props.processando}
          destino={props.destinoArquivos}
          onAlterar={alterar}
        />
      );
    }

    if (somenteLeitura) {
      return <div style={{ fontSize: '13.5px', color: COR.azul }}>{formatarValorCampo(item.tipo, valor) || '—'}</div>;
    }

    if (item.tipo === 'textoLongo') {
      return <textarea rows={3} value={valor} onChange={evento => alterar(evento.target.value)} style={{ ...campo, resize: 'vertical' }} />;
    }

    if (ehFlag(item.tipo)) {
      const marcada = valorFlag(valor) === 'sim';
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '36px', fontSize: '13.5px', color: COR.azul, cursor: 'pointer' }}>
          <input
            type="checkbox"
            aria-label={item.rotulo}
            checked={marcada}
            onChange={evento => alterar(evento.target.checked ? 'sim' : 'nao')}
            style={{ width: '18px', height: '18px', accentColor: COR.azul, cursor: 'pointer' }}
          />
          {marcada ? 'Sim' : 'Não'}
        </span>
      );
    }

    if (ehSimNao(item.tipo)) {
      return (
        <select value={valor} onChange={evento => alterar(evento.target.value)} style={campo}>
          <option value="">Selecione...</option>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </select>
      );
    }

    // Área e documento(s) referenciado(s): os mesmos campos da aba
    // Fluxo dos documentos (busca no Dataverse). Sem conexão (ex.:
    // orçamento sem Dataverse), só exibe o valor.
    if (item.tipo === 'area') {
      return props.dataverseService
        ? (
          <CampoAreaFluxo
            id={`orcamento-campo-${item.chave}`}
            valor={valor}
            desabilitado={props.processando}
            dataverseService={props.dataverseService}
            onAlterar={alterar}
          />
        )
        : <div style={{ fontSize: '13.5px', color: COR.azul }}>{formatarValorCampo(item.tipo, valor) || '—'}</div>;
    }

    if (item.tipo === 'documento' || item.tipo === 'documentos') {
      return props.dataverseService
        ? (
          <CampoDocumentoFluxo
            id={`orcamento-campo-${item.chave}`}
            valor={valor}
            multiplo={item.tipo === 'documentos'}
            desabilitado={props.processando}
            dataverseService={props.dataverseService}
            tiposPermitidos={item.opcoes}
            onAlterar={alterar}
          />
        )
        : <div style={{ fontSize: '13.5px', color: COR.azul }}>{formatarValorCampo(item.tipo, valor) || '—'}</div>;
    }

    if (item.tipo === 'usuario') {
      return (
        <CampoUsuarioFluxo
          id={`orcamento-campo-${item.chave}`}
          valor={valor}
          desabilitado={somenteLeitura}
          usuarios={usuariosBusca}
          onAlterar={alterar}
        />
      );
    }

    if (ehListaMultipla(item.tipo)) {
      const marcadas = lerOpcoesMarcadas(valor);
      return (
        <div role="group" aria-label={item.rotulo} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', minHeight: '36px', alignItems: 'center' }}>
          {(item.opcoes || []).map(opcao => (
            <label key={opcao} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', color: COR.azul, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={marcadas.indexOf(opcao) >= 0}
                onChange={evento => alterar(alternarOpcao(valor, opcao, evento.target.checked, item.opcoes))}
                style={{ width: '16px', height: '16px', accentColor: COR.azul, cursor: 'pointer' }}
              />
              {opcao}
            </label>
          ))}
        </div>
      );
    }

    if (item.tipo === 'lista') {
      return (
        <select value={valor} onChange={evento => alterar(evento.target.value)} style={campo}>
          <option value="">Selecione...</option>
          {(item.opcoes || []).map(opcao => <option key={opcao} value={opcao}>{opcao}</option>)}
        </select>
      );
    }

    return (
      <input
        type={item.tipo === 'data' ? 'date' : 'text'}
        inputMode={item.tipo === 'numero' ? 'decimal' : undefined}
        value={valor}
        onChange={evento => alterar(evento.target.value)}
        style={campo}
      />
    );
  };

  // O motor já grava do mais recente para o mais antigo.
  const historico = instancia.historico;

  return (
    <div style={props.modoCompacto ? { fontFamily: FONTE } : { ...cartao, fontFamily: FONTE }}>

      {/* Cabeçalho */}
      {!props.modoCompacto && (
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
        <div style={{ flex: 1, minWidth: '240px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: COR.texto2, textTransform: 'uppercase', letterSpacing: '.4px' }}>
            {props.rotuloFluxo || 'Fluxo de aprovação'} · {instancia.processoNome || definicao.nome} · v{definicao.versao}
          </div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: COR.azul, marginTop: '2px' }}>
            {concluido ? (props.textoConcluido || '✓ Orçamento aprovado — fluxo concluído') : `Etapa atual: ${elemento ? elemento.nome : '—'}`}
          </div>
          {!concluido && responsaveis.length > 0 && (
            <div style={{ fontSize: '12.5px', color: COR.texto2, marginTop: '2px' }}>
              Responsável: {responsaveis.join(' · ')}
            </div>
          )}
          {concluido && instancia.concluidoEm && (
            <div style={{ fontSize: '12.5px', color: COR.texto2, marginTop: '2px' }}>
              Concluído em {formatarDataHora(instancia.concluidoEm)}
            </div>
          )}
        </div>
        {tarefa && tarefa.prazo && <SeloPrazo prazo={tarefa.prazo} situacao={prazo} />}
        <button type="button" onClick={() => setVerDiagrama(!verDiagrama)} style={botao('secundario')}>
          {verDiagrama ? 'Ocultar desenho' : 'Ver desenho do fluxo'}
        </button>
      </div>
      )}

      {verDiagrama && !props.modoCompacto && (
        <div style={{ overflowX: 'auto', maxWidth: '100%', marginTop: '12px', border: `1px solid ${COR.borda}`, borderRadius: '8px', background: '#FFFFFF' }}>
          <FluxoDiagrama definicao={definicao} instancia={instancia} />
        </div>
      )}

      {/* Ações da etapa */}
      {!concluido && elemento && elemento.tipo === 'tarefaHumana' && (
        <div style={props.modoCompacto ? undefined : { marginTop: '14px', borderTop: `1px solid ${COR.borda}`, paddingTop: '12px' }}>

          {elemento.instrucoes && !props.ocultarInstrucoes && (
            <div style={{ fontSize: '13px', color: COR.azul, background: '#F8FAFC', borderRadius: '8px', padding: '8px 12px', marginBottom: '10px', whiteSpace: 'pre-line' }}>
              {elemento.instrucoes}
            </div>
          )}

          {(() => {
            // Regra de exibição: campo condicional só com a condição atendida.
            const visiveis = camposExibidos.filter(item => campoVisivel(item, valoresConsolidados));

            // Dados só de leitura (ex.: recebidos do CRM) ficam juntos num
            // quadro compacto; os campos a preencher vêm depois, em destaque.
            const ehLeitura = (item: IFluxoCampo): boolean =>
              campoSomenteLeitura(item) && TIPOS_LARGOS.indexOf(item.tipo) < 0;
            // Título de seção acompanha o grupo do próximo campo; título
            // sem nenhum campo depois dele (no mesmo grupo) não aparece.
            const grupoTitulo = (indice: number): 'leitura' | 'preencher' | undefined => {
              for (let i = indice + 1; i < visiveis.length; i++) {
                if (visiveis[i].tipo !== 'titulo') {
                  return ehLeitura(visiveis[i]) ? 'leitura' : 'preencher';
                }
              }
              return undefined;
            };
            const leitura = visiveis.filter((item, indice) =>
              item.tipo === 'titulo' ? grupoTitulo(indice) === 'leitura' : ehLeitura(item));
            const preencher = visiveis.filter((item, indice) =>
              item.tipo === 'titulo' ? grupoTitulo(indice) === 'preencher' : !ehLeitura(item));
            const temAlgoParaPreencher = preencher.some(item => item.tipo !== 'titulo' && !campoSomenteLeitura(item));

            // Largura dos campos: se algum campo do grupo tem largura
            // definida, o grupo usa a grade de 12 colunas (ver
            // services/fluxo/larguraCampo.ts); senão, o layout automático.
            const gradeLeitura = usaGradeDefinida(leitura);
            const gradePreencher = usaGradeDefinida(preencher);
            const GRADE_12 = 'repeat(12, minmax(0, 1fr))';
            const colunaDoItem = (item: IFluxoCampo, grade: boolean, largoAuto: boolean): string | undefined =>
              grade ? `span ${colunasDoCampo(item)}` : largoAuto ? '1 / -1' : undefined;

            // Cabeçalho do tipo "Título", ocupando a linha inteira.
            const cabecalhoTitulo = (item: IFluxoCampo): React.ReactNode => (
              <div key={item.chave} style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', fontSize: '12px', fontWeight: 700, color: COR.texto2, textTransform: 'uppercase', letterSpacing: '.5px', borderBottom: `1px solid ${COR.borda}`, paddingBottom: '4px', marginTop: '4px' }}>
                {item.rotulo}
                {item.ajuda && <AjudaCampo texto={item.ajuda} id={`ajuda-${item.chave}`} />}
              </div>
            );

            const rotuloLeitura: React.CSSProperties = {
              display: 'block',
              fontSize: '11.5px',
              fontWeight: 600,
              color: COR.texto2,
              marginBottom: '2px'
            };

            const tituloSecao = (texto: string): React.ReactNode => (
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: COR.texto2, textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: '8px' }}>
                {texto}
              </div>
            );

            return (
              <>
                {leitura.length > 0 && (
                  <section style={{ border: `1px solid ${COR.borda}`, borderRadius: '10px', background: '#F8FAFC', padding: '12px 14px', marginBottom: '14px' }}>
                    {temAlgoParaPreencher && tituloSecao('Dados do registro')}
                    <div style={{ display: 'grid', gridTemplateColumns: gradeLeitura ? GRADE_12 : 'repeat(auto-fill, minmax(190px, 1fr))', gap: '12px 18px' }}>
                      {leitura.map(item => item.tipo === 'titulo' ? cabecalhoTitulo(item) : (
                        <div key={item.chave} style={{ minWidth: 0, gridColumn: colunaDoItem(item, gradeLeitura, false) }}>
                          <div style={rotuloLeitura}>
                            {item.rotulo}
                            {item.ajuda && <AjudaCampo texto={item.ajuda} id={`ajuda-${item.chave}`} />}
                          </div>
                          <div style={{ fontSize: '13.5px', color: COR.azul, fontWeight: 500 }}>
                            {(() => {
                              // Arquivo: link para abrir no SharePoint.
                              const arquivo = item.tipo === 'arquivo' ? lerValorArquivo(valoresConsolidados[item.chave]) : undefined;
                              return arquivo
                                ? <a href={arquivo.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0B5CAB', fontWeight: 600, overflowWrap: 'anywhere' }}>📄 {arquivo.nome}</a>
                                : <ValorLeitura texto={formatarValorCampo(item.tipo, valoresConsolidados[item.chave] || '')} />;
                            })()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {preencher.length > 0 && embrulhar(props.encaixeCampos,
                  <section style={{ marginBottom: props.encaixeCampos ? 0 : '10px' }}>
                    {leitura.length > 0 && temAlgoParaPreencher && tituloSecao('Preencher nesta etapa')}
                    <div style={{ display: 'grid', gridTemplateColumns: gradePreencher ? GRADE_12 : 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
                      {preencher.map(item => {
                        // Várias opções: cada caixa tem o seu rótulo (sem <label> por fora).
                        const Envolto: 'div' | 'label' = ehListaMultipla(item.tipo) ? 'div' : 'label';
                        return item.tipo === 'titulo' ? cabecalhoTitulo(item) : (
                        <Envolto key={item.chave} style={{ display: 'block', minWidth: 0, gridColumn: colunaDoItem(item, gradePreencher, TIPOS_LARGOS.indexOf(item.tipo) >= 0) }}>
                          <span style={{ display: 'flex', alignItems: 'center', fontSize: '12.5px', fontWeight: 700, color: COR.azul, marginBottom: '4px' }}>
                            {item.rotulo}{item.obrigatorio || item.obrigatorioQuando ? ' *' : ''}
                            {item.ajuda && <AjudaCampo texto={item.ajuda} id={`ajuda-${item.chave}`} />}
                          </span>
                          {renderCampo(item)}
                        </Envolto>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            );
          })()}

          {props.modoEdicaoAdmin && props.onSalvarAdmin ? (
            <div data-edicao-admin="sim">
              <div style={{ fontSize: '12.5px', background: '#FFFAEB', color: '#B54708', borderRadius: '6px', padding: '8px 10px', marginBottom: '10px' }}>
                <strong>Edição administrativa.</strong> Os campos desta etapa são salvos sem concluir a etapa: o registro
                continua em “{elemento.nome}”. A edição fica no histórico.
              </div>
              <label style={{ display: 'block', marginBottom: '10px' }}>
                <span style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: COR.azul, marginBottom: '4px' }}>Motivo da edição (opcional)</span>
                <textarea
                  rows={2}
                  value={comentario}
                  maxLength={4000}
                  onChange={evento => setComentario(evento.target.value)}
                  placeholder="Ex.: correção do auditor informado"
                  style={{ ...campo, resize: 'vertical' }}
                />
              </label>
              {erros.length > 0 && <CaixaMensagem tipo="erro" texto={erros.join('\n')} />}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  disabled={props.processando}
                  onClick={() => {
                    if (!props.onSalvarAdmin) {
                      return;
                    }
                    setErros([]);
                    props.onSalvarAdmin(valores, comentario.trim())
                      .then(resultado => {
                        setErros(resultado);
                        if (resultado.length === 0) {
                          setComentario('');
                        }
                      })
                      .catch(falha => setErros([falha instanceof Error ? falha.message : String(falha)]));
                  }}
                  style={botao('principal', props.processando)}
                >
                  {props.processando ? 'Salvando...' : 'Salvar campos'}
                </button>
                <button type="button" disabled={props.processando} onClick={props.onCancelarEdicaoAdmin} style={botao('secundario', props.processando)}>
                  Cancelar edição
                </button>
              </div>
            </div>
          ) : props.podeAgir && props.onExecutar ? (
            <>
              {acoesExibidas.length > 0 && (!props.comentarioSobDemanda || acaoPendente) && embrulhar(props.encaixeComentario,
              <label style={{ display: 'block', marginBottom: '10px', width: '100%' }}>
                <span style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: COR.azul, marginBottom: '4px' }}>
                  {acaoPendente ? 'Comentário — informe o motivo e confirme' : 'Comentário'} {acaoPendente ? '' : acoesExibidas.some(acao => acao.exigeComentario) ? '(obrigatório para algumas ações)' : '(opcional)'}
                </span>
                <textarea
                  rows={3}
                  value={comentario}
                  maxLength={4000}
                  onChange={evento => setComentario(evento.target.value)}
                  placeholder="Ex.: motivo da reprovação ou observação para a próxima etapa"
                  style={{ ...campo, resize: 'vertical' }}
                  autoFocus={!!acaoPendente}
                />
                {acaoPendente && erros.length > 0 && props.encaixeComentario && <CaixaMensagem tipo="erro" texto={erros.join('\n')} />}
              </label>
              )}

              {erros.length > 0 && <CaixaMensagem tipo="erro" texto={erros.join('\n')} />}

              {props.observacaoAcoesOcultas && (props.acoesOcultas || []).length > 0 && (
                <div style={{ fontSize: '12.5px', color: COR.azul, background: '#EEF4FA', borderRadius: '6px', padding: '8px 10px', marginBottom: '8px' }}>{props.observacaoAcoesOcultas}</div>
              )}

              {props.observacaoAcoes && (
                <div style={{ fontSize: '12px', color: COR.texto2, marginBottom: '8px' }}>{props.observacaoAcoes}</div>
              )}

              {embrulhar(props.encaixeAcoes, <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {acaoPendente && (
                  <button type="button" disabled={props.processando} onClick={() => { setAcaoPendente(''); setErros([]); }} style={botao('secundario', props.processando)}>
                    Cancelar
                  </button>
                )}
                {acoesExibidas.filter(acao => !acaoPendente || acao.chave === acaoPendente).map(acao => {
                  const devolucao = ehAcaoDeDevolucao(acao);
                  return (
                    <button
                      key={acao.chave}
                      type="button"
                      disabled={props.processando}
                      onClick={() => { executar(acao).catch(() => undefined); }}
                      style={devolucao && props.tomDevolucao === 'atencao'
                        ? { ...botao('perigo', props.processando), background: '#B7791F' }
                        : botao(devolucao ? 'perigo' : acao.principal ? 'principal' : 'secundario', props.processando)}
                      title={acao.exigeComentario ? 'Exige comentário' : undefined}
                    >
                      {props.processando ? 'Processando...' : acaoPendente === acao.chave ? `Confirmar: ${acao.rotulo}` : acao.rotulo}
                    </button>
                  );
                })}
              </div>)}
            </>
          ) : (
            <div style={{ fontSize: '12.5px', color: COR.texto2 }}>
              Somente os responsáveis pela etapa “{elemento.nome}” podem concluí-la.
            </div>
          )}
        </div>
      )}

      {/* Histórico do fluxo */}
      {props.modoCompacto && concluido && (
        <div style={{ fontSize: '14px', fontWeight: 700, color: COR.azul }}>{props.textoConcluido || '✓ Fluxo concluído'}</div>
      )}

      {!props.ocultarHistorico && !props.modoCompacto && (
      <div style={{ marginTop: '14px', borderTop: `1px solid ${COR.borda}`, paddingTop: '10px' }}>
        <button
          type="button"
          onClick={() => setVerHistorico(!verHistorico)}
          aria-expanded={verHistorico}
          style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: FONTE, fontSize: '13.5px', fontWeight: 700, color: COR.azul }}
        >
          {verHistorico ? '▼' : '▶'} Histórico do fluxo ({instancia.historico.length})
        </button>
        {verHistorico && (
          <div style={{ marginTop: '8px' }}>
            {historico.map(passo => (
              <div key={passo.id} style={{ display: 'flex', gap: '12px', padding: '8px 0', borderTop: `1px solid ${COR.borda}` }}>
                <div style={{ minWidth: '128px', fontSize: '12.5px', color: COR.texto2 }}>{formatarDataHora(passo.data)}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: /reprov|devol/i.test(`${passo.resultado} ${passo.acaoRotulo}`) ? COR.perigo : COR.azul }}>
                    {passo.elementoNome}: {passo.acaoRotulo}
                    <span style={{ fontWeight: 500, color: COR.texto2 }}> · {passo.sistema ? 'sistema' : passo.executadoPorNome || '—'}</span>
                  </div>
                  {passo.comentario && (
                    <div style={{ fontSize: '13px', color: COR.azul, marginTop: '2px', whiteSpace: 'pre-line' }}>{passo.comentario}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
};

export default PainelFluxoOrcamento;
