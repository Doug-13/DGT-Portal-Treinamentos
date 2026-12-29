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

import RetornarEtapaPainel from './RetornarEtapaPainel';

import {
  ESTILO_PASSO_FLUXO,
  categoriaDoPasso
} from '../../services/fluxo/categoriaPasso';

import {
  IDocumento,
  IDocumentoRevisao
} from '../../models/Documento';

import {
  IFluxoAcao,
  IFluxoCampo,
  IFluxoElemento
} from '../../models/Fluxo';

import {
  IContextoAcesso
} from '../../services/AutorizacaoService';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  atorPodeExecutar,
  campoObrigatorioAgora,
  formatarValorCampo,
  obterElementoAtual,
  tarefaPendente
} from '../../services/fluxo/FluxoEngine';

import {
  useFluxoRevisaoTeste
} from '../../hooks/useFluxoRevisaoTeste';

import FluxoDiagrama from
  '../../components/fluxo/FluxoDiagrama';

import ConfirmarAcaoModal from
  './ConfirmarAcaoModal';

import CampoUsuarioFluxo from
  '../../components/fluxo/CampoUsuarioFluxo';

import CampoDocumentoFluxo from
  '../../components/fluxo/CampoDocumentoFluxo';

import CampoAreaFluxo from
  '../../components/fluxo/CampoAreaFluxo';

import PainelAssinatura from '../../components/fluxo/PainelAssinatura';
import ResponsaveisResumo from '../../components/fluxo/ResponsaveisResumo';
import {
  campoVisivel
} from '../../services/fluxo/FluxoEngine';
import CampoComponenteFluxo from '../../components/fluxo/CampoComponenteFluxo';
import CampoAvaliacaoFluxo from '../../components/fluxo/CampoAvaliacaoFluxo';
import TabelaCampoFluxo from
  '../../components/fluxo/TabelaCampoFluxo';

import {
  obterRevisaoEmAndamento,
  obterRevisaoVigente
} from '../../services/DocumentoRevisaoFluxoService';

import {
  ETAPAS_FLUXO_PADRAO,
  etapaFluxoPadrao
} from '../../services/fluxo/fluxoPadrao';

// Etapas do fluxo padrão em linha, com a atual destacada.
const EtapasFluxoPadrao: React.FC<{ atual: string }> = ({ atual }) => {
  const indiceAtual = ETAPAS_FLUXO_PADRAO.findIndex(item => item.chave === atual);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '14px' }}>
      {
        ETAPAS_FLUXO_PADRAO.map((etapa, indice) => {
          const ehAtual = indice === indiceAtual;
          const feita = indice < indiceAtual;
          return (
            <React.Fragment key={etapa.chave}>
              {indice > 0 && <span aria-hidden="true" style={{ color: '#94A3B8' }}>→</span>}
              <span
                aria-current={ehAtual ? 'step' : undefined}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: ehAtual ? 700 : 500,
                  border: ehAtual ? '2px solid #05C3DD' : feita ? '1px solid #202A44' : '1px dashed #94A3B8',
                  background: ehAtual ? '#E6F9FC' : '#FFFFFF',
                  color: feita || ehAtual ? '#202A44' : '#64748B'
                }}
              >
                {feita ? '✓ ' : ''}{etapa.nome}
              </span>
            </React.Fragment>
          );
        })
      }
    </div>
  );
};

// ============================================================
// ABA "FLUXO (TESTE)" DO DETALHE DO DOCUMENTO
//
// Simulação do fluxo de revisão configurável. NADA é gravado no
// Dataverse: o estado fica no navegador de quem está testando.
// A aba "Revisão" continua sendo o fluxo oficial.
// ============================================================

export interface IFluxoRevisaoTabProps {
  documento: IDocumento;
  revisoes: IDocumentoRevisao[];
  contexto?: IContextoAcesso;

  // Leitura (somente) de dgt_processo / dgt_documentoprocesso.
  dataverseService?: DataverseService;

  // Abre o processo no módulo Processos (para criar/publicar o fluxo).
  onAbrirProcesso?: (processoId: string) => void;

  // Chamado depois de cada ação (Dataverse), para atualizar status e
  // revisões na tela do documento.
  onRevisaoAlterada?: () => Promise<void>;

  // true = só o painel da etapa atual (responsáveis, campos, botões),
  // para ficar na aba Revisão, na abertura do documento.
  compacto?: boolean;

  // Abre a aba com o fluxo completo (desenho e histórico).
  onVerFluxoCompleto?: () => void;

  // Com "compacto": sem moldura nem barra escura, para ficar dentro
  // de outro card (ex.: o card do treinamento no assistente).
  embutido?: boolean;

  // Mostra só esta ação da etapa (chave). Usado quando a ação foi
  // escolhida fora daqui (ex.: botão na lista de treinamentos).
  somenteAcao?: string;

  // Anexa/substitui o arquivo da revisão em andamento, nas etapas
  // com "Arquivo da revisão" = Opcional/Obrigatório. Sem ele, a
  // etapa mostra o arquivo atual, mas não permite anexar.
  onAnexarArquivo?: (revisao: IDocumentoRevisao, arquivo: File) => Promise<boolean>;

  // Mensagem de erro do último anexo (vinda do hook da página).
  erroAnexo?: string;

  // Abre um documento referenciado (link nos campos "Documento referenciado").
  onAbrirDocumento?: (documentoId: string) => void;
}

const COR_AZUL = '#202A44';
const COR_CIANO = '#05C3DD';
const COR_INDIGO = '#485CC7';
const COR_BORDA = '#D9D9D6';

const estiloCartao: React.CSSProperties = {
  background: '#FFFFFF',
  border: `1px solid ${COR_BORDA}`,
  borderRadius: '8px',
  overflow: 'hidden'
};

const estiloBarraSecao: React.CSSProperties = {
  background: COR_AZUL,
  color: '#FFFFFF',
  padding: '10px 20px',
  fontWeight: 700,
  fontSize: '13px',
  letterSpacing: '.06em',
  textTransform: 'uppercase'
};

const estiloRotuloCampo: React.CSSProperties = {
  display: 'block',
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '.08em',
  textTransform: 'uppercase',
  color: COR_AZUL,
  marginBottom: '4px'
};

const estiloBotao = (
  principal: boolean,
  desabilitado: boolean
): React.CSSProperties => ({
  minHeight: '40px',
  padding: '0 18px',
  borderRadius: '6px',
  border: `2px solid ${COR_AZUL}`,
  background: principal ? COR_AZUL : '#FFFFFF',
  color: principal ? '#FFFFFF' : COR_AZUL,
  fontWeight: 700,
  fontSize: '13.5px',
  cursor: desabilitado ? 'not-allowed' : 'pointer',
  opacity: desabilitado ? 0.45 : 1
});

const formatarDataHora = (
  valor?: string
): string => {

  if (!valor) {
    return '-';
  }

  const data =
    new Date(valor);

  if (Number.isNaN(data.getTime())) {
    return valor;
  }

  return data.toLocaleString(
    'pt-BR',
    {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }
  );
};

const formatarData = (
  valor?: string
): string => {

  if (!valor) {
    return '-';
  }

  const data =
    new Date(valor);

  return Number.isNaN(data.getTime())
    ? valor
    : data.toLocaleDateString('pt-BR');
};

const FluxoRevisaoTab: React.FC<IFluxoRevisaoTabProps> = ({
  documento,
  revisoes,
  contexto,
  dataverseService,
  onAbrirProcesso,
  onRevisaoAlterada,
  compacto = false,
  onVerFluxoCompleto,
  embutido = false,
  somenteAcao,
  onAnexarArquivo,
  erroAnexo,
  onAbrirDocumento
}) => {

  // Arquivo escolhido na etapa (antes de enviar).
  const [arquivoEtapa, setArquivoEtapa] =
    React.useState<File | undefined>(undefined);

  const [enviandoArquivo, setEnviandoArquivo] =
    React.useState<boolean>(false);

  const [falhaArquivo, setFalhaArquivo] =
    React.useState<string>('');

  const campoArquivoRef =
    React.useRef<HTMLInputElement>(null);

  const fluxo =
    useFluxoRevisaoTeste(
      documento,
      revisoes,
      contexto,
      dataverseService,
      onRevisaoAlterada
    );

  const teste =
    fluxo.local ? ' (teste)' : '';

  const [processoEscolhido, setProcessoEscolhido] =
    React.useState<string>('');

  const [valores, setValores] =
    React.useState<Record<string, string>>({});

  // Ação aguardando confirmação no modal (próxima atividade + comentário).
  const [acaoConfirmando, setAcaoConfirmando] =
    React.useState<IFluxoAcao | undefined>(undefined);

  const fecharConfirmacao =
    React.useCallback(() => setAcaoConfirmando(undefined), []);

  const elementoAtual: IFluxoElemento | undefined =
    fluxo.definicao && fluxo.instancia
      ? obterElementoAtual(fluxo.definicao, fluxo.instancia)
      : undefined;

  // Ao mudar de etapa, limpa o formulário.
  React.useEffect(
    () => {
      setValores({});
      setAcaoConfirmando(undefined);
    },
    [fluxo.instancia?.elementoAtualId, fluxo.instancia?.historico.length]
  );

  const avisoTeste = !fluxo.local
    ? (
      <>
        {
          fluxo.avisos.length > 0 && (
            <div role="status" style={{ border: `2px solid ${COR_INDIGO}`, borderRadius: '8px', padding: '10px 14px', fontSize: '13px', color: COR_AZUL, background: '#FFFFFF' }}>
              {fluxo.avisos.join(' ')}
            </div>
          )
        }
      </>
    )
    : (
    <div
      style={{
        border: `2px solid ${COR_INDIGO}`,
        background: '#E8EAF8',
        borderRadius: '8px',
        padding: '12px 16px',
        fontSize: '13.5px',
        lineHeight: '20px',
        color: COR_AZUL
      }}
    >
      <strong>Modo de teste.</strong>{' '}
      Esta aba simula o fluxo configurável. Nada é gravado no Dataverse nem no SharePoint:
      o estado fica apenas neste navegador. O fluxo oficial continua na aba “Revisão”.
      {
        fluxo.revisaoAlvo?.virtual && (
          <span>
            {' '}Como não há revisão em andamento, a simulação usa uma{' '}
            <strong>{fluxo.revisaoAlvo.revisao} virtual</strong>.
          </span>
        )
      }
      {
        fluxo.avisoProcessos && (
          <div style={{ marginTop: '6px' }}>
            {fluxo.avisoProcessos}
          </div>
        )
      }
    </div>
    );

  if (fluxo.situacao === 'carregando') {
    return (
      <div style={{ padding: '24px', color: COR_AZUL }}>
        {fluxo.local ? 'Carregando simulação do fluxo...' : 'Carregando o fluxo da revisão...'}
      </div>
    );
  }

  // ----------------------------------------------------------
  // Documento ainda sem processo / com vários processos / processo
  // sem fluxo publicado
  // ----------------------------------------------------------

  // Fluxo publicado do processo, só para visualizar (sem instância).
  const fluxoDoProcesso =
    !compacto && fluxo.definicaoProcesso
      ? (
        <section style={{ ...estiloCartao, padding: '14px 16px' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>
            Fluxo do processo{fluxo.processoAtual ? ` “${fluxo.processoAtual.nome}”` : ''} · v{fluxo.definicaoProcesso.versao}
          </div>
          <div style={{ fontSize: '12.5px', color: '#64748B', marginBottom: '8px' }}>
            Fluxo que as próximas revisões do documento vão seguir.
          </div>
          <FluxoDiagrama definicao={fluxo.definicaoProcesso} />
        </section>
      )
      : null;

  if (fluxo.situacao === 'semRevisao') {
    const vigente = obterRevisaoVigente(revisoes);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', color: COR_AZUL }}>
        {avisoTeste}
        <section style={{ ...estiloCartao, padding: '18px 20px' }}>
          <div style={{ fontSize: '17px', fontWeight: 700 }}>
            {vigente ? `${vigente.revisao} vigente · nenhuma revisão em andamento` : 'Nenhuma revisão em andamento'}
          </div>
          {vigente && <EtapasFluxoPadrao atual="vigente" />}
          <div style={{ fontSize: '14px', marginTop: '10px' }}>
            {vigente ? 'Esta revisão foi publicada antes de o processo ter fluxo, pelo fluxo padrão. ' : ''}
            O próximo fluxo começa quando uma nova revisão é criada. Use a aba “Revisão” para criar a próxima
            revisão do documento; ela seguirá automaticamente o fluxo publicado do processo.
          </div>
        </section>
        {fluxoDoProcesso}
      </div>
    );
  }

  // Revisão que já avançou no fluxo padrão antes de o processo ter
  // fluxo publicado: termina no fluxo padrão (aba Revisão).
  if (fluxo.situacao === 'foraDoFluxo') {
    const padrao = etapaFluxoPadrao(fluxo.revisaoAlvo ? fluxo.revisaoAlvo.status || '' : '');
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', color: COR_AZUL }}>
        {avisoTeste}
        <section style={{ ...estiloCartao, padding: '18px 20px' }}>
          <div style={{ fontSize: '17px', fontWeight: 700 }}>
            {fluxo.revisaoAlvo ? `${fluxo.revisaoAlvo.revisao} · ` : ''}
            {padrao ? `Etapa atual: ${padrao.nome}` : 'Revisão em andamento'} (fluxo padrão)
          </div>
          {padrao && <EtapasFluxoPadrao atual={padrao.chave} />}
          <div style={{ fontSize: '14px', marginTop: '12px', lineHeight: 1.5 }}>
            A revisão já foi enviada no fluxo padrão (aprovação do Gestor da área) antes de o processo
            {fluxo.processoAtual ? ` “${fluxo.processoAtual.nome}”` : ''} ter fluxo publicado. Para não
            perder o que já foi feito, ela é concluída na aba “Revisão”. A próxima revisão do documento
            seguirá automaticamente o fluxo publicado do processo.
          </div>
        </section>
        {fluxoDoProcesso}
      </div>
    );
  }

  if (
    fluxo.situacao === 'semProcesso' ||
    fluxo.situacao === 'escolherPrincipal' ||
    fluxo.situacao === 'semFluxo'
  ) {

    const processoAtualId =
      fluxo.processoAtual ? fluxo.processoAtual.id : '';

    const opcoes =
      fluxo.situacao === 'escolherPrincipal'
        ? fluxo.processos.filter(
          processo =>
            fluxo.vinculos.some(
              vinculo => vinculo.processoId === processo.id
            )
        )
        : fluxo.processos;

    const titulo =
      fluxo.situacao === 'semProcesso'
        ? 'Este documento ainda não está vinculado a um processo'
        : fluxo.situacao === 'escolherPrincipal'
          ? 'Este documento pertence a mais de um processo'
          : `O processo “${fluxo.processoAtual?.nome || ''}” ainda não tem fluxo publicado`;

    const explicacao =
      fluxo.situacao === 'semProcesso'
        ? 'O fluxo de revisão é definido no processo. Vincule o documento a um processo para que a revisão siga o fluxo dele.'
        : fluxo.situacao === 'escolherPrincipal'
          ? 'Escolha qual processo governa a revisão deste documento. Os demais vínculos continuam valendo para consulta.'
          : 'O processo precisa ser publicado antes de o documento avançar. Publique o fluxo no módulo Processos e volte aqui: a revisão passa a segui-lo automaticamente.';

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', color: COR_AZUL }}>

        {avisoTeste}

        <section style={estiloCartao}>
          <div style={estiloBarraSecao}>
            Processo do documento
          </div>

          <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>

            <div>
              <div style={{ fontSize: '17px', fontWeight: 700 }}>{titulo}</div>
              <div style={{ fontSize: '14px', marginTop: '4px' }}>{explicacao}</div>
            </div>

            {
              fluxo.erro && (
                <div
                  role="alert"
                  style={{
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #485CC7',
                    background: '#E8EAF8',
                    fontSize: '13px'
                  }}
                >
                  {fluxo.erro}
                </div>
              )
            }

            {
              fluxo.situacao !== 'semFluxo' && (
                opcoes.length === 0
                  ? (
                    <div style={{ fontSize: '14px' }}>
                      Nenhum processo cadastrado. Cadastre um no módulo <strong>Processos</strong>{' '}
                      (no modo de teste é possível criar processos locais).
                    </div>
                  )
                  : (
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <div style={{ minWidth: '280px', flexGrow: 1, maxWidth: '520px' }}>
                        <label htmlFor="fluxo-processo" style={estiloRotuloCampo}>
                          {fluxo.situacao === 'semProcesso' ? 'Vincular ao processo' : 'Processo principal'}
                        </label>
                        <select
                          id="fluxo-processo"
                          value={processoEscolhido}
                          onChange={evento => setProcessoEscolhido(evento.target.value)}
                          style={{
                            minHeight: '40px',
                            width: '100%',
                            border: `1px solid ${COR_BORDA}`,
                            borderRadius: '6px',
                            padding: '0 10px',
                            fontFamily: 'inherit',
                            fontSize: '14px',
                            color: COR_AZUL,
                            background: '#FFFFFF'
                          }}
                        >
                          <option value="">Selecione...</option>
                          {
                            opcoes.map(
                              processo => {
                                // Sem fluxo publicado: aparece, mas não pode ser escolhido.
                                const versao = fluxo.fluxosPublicados[processo.id];
                                return (
                                  <option
                                    key={processo.id}
                                    value={processo.id}
                                    disabled={!versao}
                                  >
                                    {processo.codigo ? `${processo.codigo} — ` : ''}{processo.nome}
                                    {processo.origem === 'teste' ? ' (teste)' : ''}
                                    {versao ? ` · fluxo v${versao}` : ' · sem fluxo publicado (indisponível)'}
                                  </option>
                                );
                              }
                            )
                          }
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={!processoEscolhido || !fluxo.fluxosPublicados[processoEscolhido]}
                        onClick={() => {
                          const acao =
                            fluxo.situacao === 'semProcesso'
                              ? fluxo.vincularProcesso(processoEscolhido)
                              : fluxo.escolherPrincipal(processoEscolhido);

                          acao.catch(
                            (error: unknown) => console.error(error)
                          );
                        }}
                        style={estiloBotao(true, !processoEscolhido || !fluxo.fluxosPublicados[processoEscolhido])}
                      >
                        {fluxo.situacao === 'semProcesso' ? `Vincular${teste}` : `Definir como principal${teste}`}
                      </button>
                    </div>
                  )
              )
            }

            {
              fluxo.situacao === 'semFluxo' &&
              fluxo.processoAtual && (
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {
                    onAbrirProcesso && (
                      <button
                        type="button"
                        onClick={() => onAbrirProcesso(processoAtualId)}
                        style={estiloBotao(true, false)}
                      >
                        Abrir o processo
                      </button>
                    )
                  }
                  <button
                    type="button"
                    onClick={() => {
                      fluxo.recarregar()
                        .catch(
                          (error: unknown) => console.error(error)
                        );
                    }}
                    style={estiloBotao(false, false)}
                  >
                    Verificar novamente
                  </button>
                </div>
              )
            }

            {
              fluxo.vinculos.length > 0 && (
                <div style={{ fontSize: '13px', borderTop: `1px solid ${COR_BORDA}`, paddingTop: '10px' }}>
                  <strong>Vínculos atuais:</strong>{' '}
                  {
                    fluxo.vinculos
                      .map(
                        vinculo => {
                          const processo =
                            fluxo.processos.find(
                              item => item.id === vinculo.processoId
                            );

                          return `${processo ? processo.nome : vinculo.processoId}${vinculo.origem === 'teste' ? ' (teste)' : ''}${vinculo.principal ? ' — principal' : ''}`;
                        }
                      )
                      .join(' · ')
                  }
                </div>
              )
            }
          </div>
        </section>
      </div>
    );
  }

  if (
    fluxo.situacao === 'erro' ||
    !fluxo.instancia ||
    !fluxo.definicao
  ) {
    return (
      <div
        role="alert"
        style={{
          border: `2px solid ${COR_INDIGO}`,
          borderRadius: '8px',
          padding: '16px',
          color: COR_AZUL
        }}
      >
        <strong style={{ color: COR_INDIGO }}>
          Não foi possível montar o fluxo.
        </strong>{' '}
        {fluxo.erro || 'Definição de fluxo não encontrada.'}
      </div>
    );
  }

  const instancia =
    fluxo.instancia;

  const definicao =
    fluxo.definicao;

  const concluido =
    instancia.status === 'concluido';

  const ator =
    fluxo.atorSelecionado;

  const podeAgir =
    !!ator &&
    atorPodeExecutar(elementoAtual, ator.ator);

  const tarefa =
    tarefaPendente(instancia);

  // ---------------- Arquivo da revisão na etapa ----------------

  const revisaoArquivo =
    obterRevisaoEmAndamento(revisoes);

  const modoAnexo =
    !concluido && elementoAtual && elementoAtual.anexoArquivo
      ? elementoAtual.anexoArquivo
      : 'nao';

  // "Exige o arquivo": as ações (exceto as que dispensam campos,
  // como Reprovar) só liberam com o arquivo anexado. No teste
  // (navegador) não há arquivo real, então não bloqueia.
  const faltaArquivo =
    modoAnexo === 'obrigatorio' &&
    !fluxo.local &&
    !(revisaoArquivo && revisaoArquivo.arquivoUrl);

  const enviarArquivoEtapa = (): void => {
    if (!arquivoEtapa || !revisaoArquivo || !onAnexarArquivo) {
      return;
    }
    setEnviandoArquivo(true);
    setFalhaArquivo('');
    onAnexarArquivo(revisaoArquivo, arquivoEtapa)
      .then(ok => {
        if (ok) {
          setArquivoEtapa(undefined);
          if (campoArquivoRef.current) {
            campoArquivoRef.current.value = '';
          }
        } else {
          setFalhaArquivo(erroAnexo || 'Não foi possível anexar o arquivo.');
        }
      })
      .catch(erro => setFalhaArquivo(erro instanceof Error ? erro.message : String(erro)))
      .then(() => setEnviandoArquivo(false))
      .catch(() => undefined);
  };

  const nomeArquivoAtual = (url?: string): string => {
    if (!url) {
      return '';
    }
    try {
      return decodeURIComponent(url.split('/').pop() || url);
    } catch {
      return url;
    }
  };

  const definirValor = (
    chave: string,
    valor: string
  ): void => {
    setValores(
      atual => ({ ...atual, [chave]: valor })
    );
    fluxo.limparErros();
  };

  // Clique no botão: abre a confirmação com a prévia da próxima
  // atividade e o comentário.
  const executar = (
    acao: IFluxoAcao
  ): void => {
    fluxo.limparErros();
    setAcaoConfirmando(acao);
  };

  const confirmarAcao = async (
    comentarioModal: string
  ): Promise<boolean> => {

    if (!acaoConfirmando) {
      return false;
    }

    const ok =
      await fluxo.executar(
        acaoConfirmando.chave,
        comentarioModal,
        valores
      );

    if (ok) {
      setAcaoConfirmando(undefined);
    }

    return ok;
  };

  const reiniciar = (): void => {

    if (
      !window.confirm(
        'Reiniciar a simulação desta revisão? O histórico simulado será apagado deste navegador.'
      )
    ) {
      return;
    }

    fluxo.reiniciar()
      .catch(
        (error: unknown) => console.error(error)
      );
  };

  const renderizarCampo = (
    campo: IFluxoCampo
  ): React.ReactElement | undefined => {

    // Herdado do documento pai como somente leitura: não se altera aqui.
    if (
      fluxo.instancia &&
      (fluxo.instancia.camposSomenteLeitura || []).indexOf(campo.chave) >= 0 &&
      !campo.somenteLeitura
    ) {
      campo = { ...campo, somenteLeitura: true };
    }


    if (!elementoAtual) {
      return undefined;
    }

    const valoresVisiveis = {
      ...instancia.valores,
      ...valores
    };

    // Campo condicional só aparece quando a condição é atendida
    // (obrigatório ou opcional com condição).
    if (!campoVisivel(campo, valoresVisiveis)) {
      return undefined;
    }

    // Título de seção: só o cabeçalho, sem campo.
    if (campo.tipo === 'titulo') {
      return (
        <div key={campo.chave} style={{ gridColumn: '1 / -1', fontSize: '11.5px', fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.5px', borderBottom: '1px solid #EAECF0', paddingBottom: '4px', marginTop: '6px' }}>
          {campo.rotulo}
        </div>
      );
    }

    const valor =
      valoresVisiveis[campo.chave] || '';

    // Componente (somente leitura): a tela com o que foi preenchido.
    if (campo.somenteLeitura && campo.tipo === 'componente') {
      return (
        <div key={campo.chave}>
          <div style={estiloRotuloCampo}>{campo.rotulo}</div>
          <CampoComponenteFluxo id={`fluxo-campo-${campo.chave}`} rotulo={campo.rotulo} config={campo.componente} valor={valor} desabilitado={true} dataverseService={dataverseService} valoresRegistro={valoresVisiveis} />
        </div>
      );
    }

    // Avaliação (somente leitura): a matriz com as notas dadas.
    if (campo.somenteLeitura && campo.tipo === 'avaliacao') {
      return (
        <div key={campo.chave}>
          <div style={estiloRotuloCampo}>{campo.rotulo}</div>
          <CampoAvaliacaoFluxo id={`fluxo-campo-${campo.chave}`} rotulo={campo.rotulo} config={campo.avaliacao} valor={valor} desabilitado={true} />
        </div>
      );
    }

    // Somente leitura: mostra o valor preenchido em etapas anteriores.
    if (campo.somenteLeitura && campo.tipo === 'tabela') {
      return (
        <div key={campo.chave}>
          <div style={estiloRotuloCampo}>{campo.rotulo}</div>
          <TabelaCampoFluxo
            dataverseService={dataverseService}
            id={`fluxo-campo-${campo.chave}`}
            rotulo={campo.rotulo}
            colunas={campo.colunas || []}
            modoColunas={campo.modoColunas}
            valor={valor}
            somenteLeitura={true}
          />
        </div>
      );
    }

    // Documento referenciado somente leitura: mostra os cartões.
    if (campo.somenteLeitura && (campo.tipo === 'documento' || campo.tipo === 'documentos')) {
      return (
        <div key={campo.chave}>
          <div style={estiloRotuloCampo}>{campo.rotulo}</div>
          <CampoDocumentoFluxo
            id={`fluxo-campo-${campo.chave}`}
            valor={valor}
            multiplo={campo.tipo === 'documentos'}
            desabilitado={true}
            dataverseService={dataverseService}
            tiposPermitidos={campo.opcoes}
            onAbrirDocumento={onAbrirDocumento}
            onAlterar={() => undefined}
          />
        </div>
      );
    }

    if (campo.somenteLeitura) {
      return (
        <div key={campo.chave}>
          <div style={estiloRotuloCampo}>{campo.rotulo}</div>
          <div
            style={{
              fontSize: '14px',
              background: '#F2F2F2',
              borderRadius: '6px',
              padding: '8px 10px',
              minHeight: '20px',
              whiteSpace: 'pre-wrap'
            }}
          >
            {formatarValorCampo(campo.tipo, valor) || '—'}
          </div>
        </div>
      );
    }

    const obrigatorio =
      campo.obrigatorio ||
      campoObrigatorioAgora(
        elementoAtual,
        campo.chave,
        valoresVisiveis,
        elementoAtual.acoes.length > 0 ? elementoAtual.acoes[0].resultado : ''
      );

    const desabilitado =
      !podeAgir || fluxo.processando;

    const idCampo =
      `fluxo-campo-${campo.chave}`;

    const ajuda =
      campo.ajuda
        ? (
          <div style={{ fontSize: '12.5px', color: COR_AZUL, marginTop: '6px' }}>
            {campo.ajuda}
          </div>
        )
        : undefined;

    const estiloEntrada: React.CSSProperties = {
      width: '100%',
      boxSizing: 'border-box',
      minHeight: '38px',
      border: `1px solid ${COR_BORDA}`,
      borderRadius: '6px',
      padding: '8px 10px',
      fontFamily: 'inherit',
      fontSize: '14px',
      color: COR_AZUL,
      background: '#FFFFFF'
    };

    if (campo.tipo === 'componente') {
      return (
        <fieldset
          key={campo.chave}
          style={{ border: `1px solid ${COR_BORDA}`, borderRadius: '6px', padding: '12px 14px', margin: 0, minWidth: 0 }}
        >
          <legend style={{ ...estiloRotuloCampo, padding: '0 6px', marginBottom: 0 }}>
            {campo.rotulo}{obrigatorio ? ' *' : ''}
          </legend>
          <CampoComponenteFluxo
            id={idCampo}
            rotulo={campo.rotulo}
            config={campo.componente}
            valor={valor}
            desabilitado={desabilitado}
            onAlterar={novo => definirValor(campo.chave, novo)}
            dataverseService={dataverseService}
            valoresRegistro={valoresVisiveis}
          />
        </fieldset>
      );
    }

    if (campo.tipo === 'avaliacao') {
      return (
        <fieldset
          key={campo.chave}
          style={{
            border: `1px solid ${COR_BORDA}`,
            borderRadius: '6px',
            padding: '12px 14px',
            margin: 0,
            minWidth: 0
          }}
        >
          <legend style={{ ...estiloRotuloCampo, padding: '0 6px', marginBottom: 0 }}>
            {campo.rotulo}{obrigatorio ? ' * (todos os critérios)' : ''}
          </legend>
          <CampoAvaliacaoFluxo
            id={idCampo}
            rotulo={campo.rotulo}
            config={campo.avaliacao}
            valor={valor}
            desabilitado={desabilitado}
            onAlterar={novo => definirValor(campo.chave, novo)}
          />
        </fieldset>
      );
    }

    if (campo.tipo === 'tabela') {
      return (
        <fieldset
          key={campo.chave}
          style={{
            border: `1px solid ${COR_BORDA}`,
            borderRadius: '6px',
            padding: '12px 14px',
            margin: 0,
            minWidth: 0
          }}
        >
          <legend style={{ ...estiloRotuloCampo, padding: '0 6px', marginBottom: 0 }}>
            {campo.rotulo}{obrigatorio ? ' * (pelo menos uma linha)' : ''}
          </legend>
          <TabelaCampoFluxo
            id={idCampo}
            rotulo={campo.rotulo}
            colunas={campo.colunas || []}
            modoColunas={campo.modoColunas}
            valor={valor}
            desabilitado={desabilitado}
            dataverseService={dataverseService}
            documentoAtualId={documento.id}
            onAbrirDocumento={onAbrirDocumento}
            onAlterar={novo => definirValor(campo.chave, novo)}
          />
          {ajuda}
        </fieldset>
      );
    }

    if (ehFlag(campo.tipo)) {
      return (
        <div key={campo.chave}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: desabilitado ? 'default' : 'pointer' }}>
            <input
              type="checkbox"
              checked={valorFlag(valor) === 'sim'}
              disabled={desabilitado}
              onChange={evento => definirValor(campo.chave, evento.target.checked ? 'sim' : 'nao')}
              style={{ width: '18px', height: '18px', cursor: desabilitado ? 'default' : 'pointer' }}
            />
            <span style={{ ...estiloRotuloCampo, marginBottom: 0 }}>{campo.rotulo}{obrigatorio ? ' *' : ''}</span>
          </label>
          {ajuda}
        </div>
      );
    }

    if (ehSimNao(campo.tipo)) {
      return (
        <fieldset
          key={campo.chave}
          style={{
            border: `1px solid ${COR_BORDA}`,
            borderRadius: '6px',
            padding: '12px 14px',
            margin: 0
          }}
        >
          <legend style={{ ...estiloRotuloCampo, padding: '0 6px', marginBottom: 0 }}>
            {campo.rotulo}{obrigatorio ? ' *' : ''}
          </legend>
          <div style={{ display: 'flex', gap: '8px' }}>
            {
              [
                { chave: 'sim', rotulo: 'Sim' },
                { chave: 'nao', rotulo: 'Não' }
              ].map(
                opcao => {
                  const selecionado =
                    valor === opcao.chave;

                  return (
                    <button
                      key={opcao.chave}
                      type="button"
                      aria-pressed={selecionado}
                      disabled={desabilitado}
                      onClick={() => definirValor(campo.chave, opcao.chave)}
                      style={{
                        ...estiloBotao(selecionado, !podeAgir),
                        minWidth: '72px'
                      }}
                    >
                      {opcao.rotulo}
                    </button>
                  );
                }
              )
            }
          </div>
          {ajuda}
        </fieldset>
      );
    }

    let entrada: React.ReactElement;

    if (campo.tipo === 'area') {
      entrada = (
        <CampoAreaFluxo
          id={idCampo}
          valor={valor}
          desabilitado={desabilitado}
          dataverseService={dataverseService}
          onAlterar={novo => definirValor(campo.chave, novo)}
        />
      );
    } else if (campo.tipo === 'documento' || campo.tipo === 'documentos') {
      entrada = (
        <CampoDocumentoFluxo
          id={idCampo}
          valor={valor}
          multiplo={campo.tipo === 'documentos'}
          desabilitado={desabilitado}
          dataverseService={dataverseService}
          documentoAtualId={documento.id}
          tiposPermitidos={campo.opcoes}
          onAbrirDocumento={onAbrirDocumento}
          onAlterar={novo => definirValor(campo.chave, novo)}
        />
      );
    } else if (campo.tipo === 'usuario') {
      entrada = (
        <CampoUsuarioFluxo
          id={idCampo}
          valor={valor}
          desabilitado={desabilitado}
          dataverseService={dataverseService}
          onAlterar={novo => definirValor(campo.chave, novo)}
        />
      );
    } else if (ehListaMultipla(campo.tipo)) {
      entrada = (
        <div role="group" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px' }}>
          {(campo.opcoes || []).map(opcao => (
            <label key={opcao} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={lerOpcoesMarcadas(valor).indexOf(opcao) >= 0}
                disabled={desabilitado}
                onChange={evento => definirValor(campo.chave, alternarOpcao(valor, opcao, evento.target.checked, campo.opcoes))}
              />
              {opcao}
            </label>
          ))}
        </div>
      );
    } else if (campo.tipo === 'lista') {
      entrada = (
        <select
          id={idCampo}
          value={valor}
          disabled={desabilitado}
          onChange={evento => definirValor(campo.chave, evento.target.value)}
          style={estiloEntrada}
        >
          <option value="">Selecione...</option>
          {
            (campo.opcoes || []).map(
              opcao => <option key={opcao} value={opcao}>{opcao}</option>
            )
          }
        </select>
      );
    } else if (campo.tipo === 'textoLongo') {
      entrada = (
        <textarea
          id={idCampo}
          rows={3}
          value={valor}
          disabled={desabilitado}
          onChange={evento => definirValor(campo.chave, evento.target.value)}
          style={estiloEntrada}
        />
      );
    } else {
      entrada = (
        <input
          id={idCampo}
          type={campo.tipo === 'numero' ? 'number' : campo.tipo === 'data' ? 'date' : 'text'}
          value={valor}
          disabled={desabilitado}
          onChange={evento => definirValor(campo.chave, evento.target.value)}
          style={estiloEntrada}
        />
      );
    }

    return (
      <div key={campo.chave}>
        <label htmlFor={idCampo} style={estiloRotuloCampo}>
          {campo.rotulo}{obrigatorio ? ' *' : ''}
        </label>
        {entrada}
        {ajuda}
      </div>
    );
  };

  // Metadados já preenchidos nesta revisão.
  const metadadosPreenchidos =
    (definicao.metadados || [])
      .filter(item => !!instancia.valores[item.chave])
      .map(
        item => ({
          chave: item.chave,
          rotulo: item.rotulo,
          tipo: item.tipo,
          colunas: item.colunas || [],
          bruto: instancia.valores[item.chave],
          valor: formatarValorCampo(item.tipo, instancia.valores[item.chave])
        })
      );

  // O que a publicação real faria, conforme as tarefas de sistema
  // que o fluxo percorreu.
  const acoesSistemaExecutadas =
    instancia.historico
      .filter(item => item.sistema)
      .map(item => item.acaoChave);

  const s_ = (seria: string, foi: string): string => (fluxo.local ? seria : foi);

  const resultadoSimulado: string[] =
    acoesSistemaExecutadas.indexOf('publicarComRetreinamento') >= 0
      ? [
        `${instancia.revisao} ${s_('seria marcada', 'foi marcada')} como vigente e a revisão anterior como substituída (histórico preservado).`,
        `O impacto ${s_('seria calculado', 'foi calculado')} em dgt_revisaoimpacto a partir dos treinamentos vinculados ao documento.`,
        `Novas atribuições ${s_('seriam criadas', 'foram criadas')} com origem "Revisão documental", vinculadas a esta revisão.`,
        `Os colaboradores impactados ${s_('seriam notificados', 'são notificados')} pelo Power Automate.`
      ]
      : acoesSistemaExecutadas.indexOf('publicarSemRetreinamento') >= 0
        ? [
          `${instancia.revisao} ${s_('seria marcada', 'foi marcada')} como vigente e a revisão anterior como substituída (histórico preservado).`,
          `A dispensa de retreinamento ${s_('seria registrada', 'foi registrada')} com responsável, data e justificativa.`,
          `Os treinamentos já concluídos ${s_('continuariam', 'continuam')} válidos.`
        ]
        : [
          'O fluxo chegou ao fim sem passar por uma tarefa de sistema de publicação.',
          'A revisão continua fora de vigência até ser publicada. Configure uma tarefa de sistema "Publicar" no fluxo do processo, se for o caso.'
        ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', color: COR_AZUL }}>

      {avisoTeste}

      {!compacto && (
      <>
      {/* CABEÇALHO */}
      <div
        style={{
          ...estiloCartao,
          padding: '14px 20px',
          display: 'flex',
          gap: '20px',
          flexWrap: 'wrap',
          alignItems: 'flex-end'
        }}
      >
        <div style={{ minWidth: '160px' }}>
          <div style={estiloRotuloCampo}>Revisão</div>
          <div style={{ fontWeight: 700, fontSize: '16px' }}>{instancia.revisao}</div>
        </div>
        <div style={{ minWidth: '200px' }}>
          <div style={estiloRotuloCampo}>Processo</div>
          <div style={{ fontWeight: 700, fontSize: '16px' }}>
            {
              onAbrirProcesso && instancia.processoId
                ? (
                  <button
                    type="button"
                    onClick={() => onAbrirProcesso(instancia.processoId || '')}
                    style={{
                      border: 0,
                      padding: 0,
                      background: 'transparent',
                      color: COR_AZUL,
                      font: 'inherit',
                      textDecoration: 'underline',
                      cursor: 'pointer'
                    }}
                  >
                    {instancia.processoNome || fluxo.processoAtual?.nome || 'Processo'}
                  </button>
                )
                : (instancia.processoNome || '-')
            }
          </div>
        </div>
        <div style={{ minWidth: '200px' }}>
          <div style={estiloRotuloCampo}>Fluxo (congelado nesta revisão)</div>
          <div style={{ fontWeight: 700, fontSize: '16px' }}>
            {definicao.nome} v{instancia.fluxoVersao}
          </div>
        </div>
        <div style={{ minWidth: '160px' }}>
          <div style={estiloRotuloCampo}>Etapa</div>
          <div style={{ fontWeight: 700, fontSize: '16px' }}>
            {concluido ? 'Concluído' : (elementoAtual?.nome || '-')}
          </div>
        </div>

        {
          fluxo.local
            ? (
              <>
                <div style={{ marginLeft: 'auto', minWidth: '260px' }}>
                  <label htmlFor="fluxo-ator" style={estiloRotuloCampo}>
                    Executar como
                  </label>
                  <select
                    id="fluxo-ator"
                    value={ator?.chave}
                    onChange={evento => fluxo.selecionarAtor(evento.target.value)}
                    style={{
                      minHeight: '40px',
                      width: '100%',
                      border: `1px solid ${COR_BORDA}`,
                      borderRadius: '6px',
                      padding: '0 10px',
                      fontFamily: 'inherit',
                      fontSize: '14px',
                      color: COR_AZUL,
                      background: '#FFFFFF'
                    }}
                  >
                    {
                      fluxo.atores.map(
                        item => (
                          <option key={item.chave} value={item.chave}>
                            {item.rotulo}
                          </option>
                        )
                      )
                    }
                  </select>
                  {
                    ator && (
                      <div style={{ fontSize: '12px', marginTop: '4px' }}>
                        {ator.descricao}
                      </div>
                    )
                  }
                </div>

                <button
                  type="button"
                  onClick={reiniciar}
                  style={estiloBotao(false, false)}
                >
                  Reiniciar simulação
                </button>
              </>
            )
            : (
              <div style={{ marginLeft: 'auto', minWidth: '220px' }}>
                <div style={estiloRotuloCampo}>Você</div>
                <div style={{ fontWeight: 700, fontSize: '16px' }}>{ator ? ator.rotulo : '-'}</div>
                {
                  ator && ator.descricao && (
                    <div style={{ fontSize: '12px', marginTop: '2px' }}>{ator.descricao}</div>
                  )
                }
              </div>
            )
        }
      </div>

      {/* DIAGRAMA */}
      <section style={estiloCartao}>
        <div style={{ ...estiloBarraSecao, display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          <span>Fluxo da revisão</span>
          <span
            style={{
              marginLeft: 'auto',
              fontWeight: 400,
              textTransform: 'none',
              letterSpacing: 0,
              fontSize: '12.5px'
            }}
          >
            Concluída: contorno cheio · Atual: contorno ciano espesso · Pendente: tracejado
          </span>
        </div>
        <div style={{ padding: '8px 0' }}>
          <FluxoDiagrama
            definicao={definicao}
            instancia={instancia}
          />
        </div>
      </section>

      </>
      )}

      {
        fluxo.revisaoAlvo?.somenteConsulta && !compacto && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              background: '#E7F6EC',
              border: '1px solid #107C10',
              fontSize: '13px',
              color: '#202A44'
            }}
          >
            <strong>Nenhuma revisão em andamento.</strong> Abaixo está o fluxo percorrido pela{' '}
            <strong>{instancia.revisao}</strong>. Para revisar o documento, use{' '}
            <strong>“Criar nova revisão”</strong> na aba Revisão — ela seguirá o fluxo publicado do processo.
          </div>
        )
      }

      {/* PAINEL + HISTÓRICO */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compacto ? 'minmax(0, 1fr)' : 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '16px',
          alignItems: 'start'
        }}
      >

        {/*
          ETAPA ATUAL: aparece só na aba Revisão (modo compacto), onde
          ficam os metadados e os botões da etapa. A aba "Fluxo de
          revisão" mostra apenas o desenho do fluxo — exceto no modo de
          teste (simulação), em que as ações são feitas aqui.
        */}
        {(compacto || fluxo.local) && (
        <section style={embutido ? { background: 'transparent' } : estiloCartao}>
          <div
            style={
              embutido
                ? { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', color: COR_AZUL, fontWeight: 700, fontSize: '13px', letterSpacing: '.04em', textTransform: 'uppercase', paddingBottom: '8px', borderBottom: `2px solid ${COR_BORDA}` }
                : { ...estiloBarraSecao, display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }
            }
          >
            <span>
              {concluido ? (fluxo.local ? 'Resultado (simulado)' : 'Revisão concluída') : `Etapa atual — ${elementoAtual?.nome || '-'}`}
              {compacto && ` · Fluxo ${definicao.nome} v${instancia.fluxoVersao}`}
            </span>
            {
              compacto && onVerFluxoCompleto && (
                <button
                  type="button"
                  onClick={onVerFluxoCompleto}
                  style={{
                    marginLeft: 'auto',
                    minHeight: '30px',
                    padding: '0 12px',
                    borderRadius: '6px',
                    border: embutido ? `1px solid ${COR_AZUL}` : '1px solid rgba(255,255,255,.6)',
                    background: 'transparent',
                    color: embutido ? COR_AZUL : '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '12px',
                    letterSpacing: 0,
                    textTransform: 'none',
                    cursor: 'pointer'
                  }}
                >
                  Ver fluxo completo
                </button>
              )
            }
          </div>

          {
            concluido
              ? (
                <div style={{ padding: embutido ? '14px 0 0' : '18px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '17px', fontWeight: 700 }}>
                    Fluxo concluído em {formatarDataHora(instancia.concluidoEm)}
                  </div>
                  <div style={{ fontSize: '13.5px' }}>
                    {fluxo.local ? 'Em produção, a tarefa de sistema executaria:' : 'O que foi feito na conclusão:'}
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '14px', lineHeight: '21px' }}>
                    {
                      resultadoSimulado.map(
                        item => <li key={item}>{item}</li>
                      )
                    }
                  </ul>
                  {
                    fluxo.local && (
                      <div style={{ fontSize: '12.5px', borderTop: `1px solid ${COR_BORDA}`, paddingTop: '10px' }}>
                        Nenhuma dessas ações foi executada: a publicação real continua sendo feita pela aba “Revisão”.
                      </div>
                    )
                  }
                </div>
              )
              : elementoAtual && (
                <div style={{ padding: embutido ? '14px 0 0' : '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                    <div>
                      <div style={estiloRotuloCampo}>Responsável</div>
                      <div style={{ fontSize: '14px' }}>
                        <ResponsaveisResumo
                          grupos={
                            fluxo.responsaveisEtapaAtualDetalhe.length > 0
                              ? fluxo.responsaveisEtapaAtualDetalhe
                              : elementoAtual.responsaveis.map(item => [{ texto: item.descricao }])
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <div style={estiloRotuloCampo}>Prazo da etapa</div>
                      <div style={{ fontSize: '14px' }}>
                        {tarefa?.prazo ? formatarData(tarefa.prazo) : '-'}
                        {elementoAtual.prazoDiasUteis ? ` (${elementoAtual.prazoDiasUteis} dias úteis)` : ''}
                      </div>
                    </div>
                  </div>

                  {
                    elementoAtual.instrucoes && (
                      <div style={{ background: '#EDF0F5', borderRadius: '6px', padding: '10px 12px', fontSize: '13.5px' }}>
                        <strong>Instruções:</strong> {elementoAtual.instrucoes}
                      </div>
                    )
                  }

                  {
                    fluxo.assinatura && (
                      <PainelAssinatura
                        nomeEtapa={fluxo.assinatura.nomeEtapa}
                        pedido={fluxo.assinatura.pedido}
                        config={fluxo.assinatura.config}
                        erros={fluxo.assinatura.erros}
                        processando={fluxo.assinatura.processando}
                        podeAdministrar={fluxo.podeLiberarSubprocesso}
                        onConferir={() => { fluxo.conferirAssinatura().catch(() => undefined); }}
                        onReenviar={() => { fluxo.reenviarAssinatura().catch(() => undefined); }}
                        onLiberar={motivo => { fluxo.liberarAssinatura(motivo).catch(() => undefined); }}
                      />
                    )
                  }

                  {
                    fluxo.subprocessoAguardando && (
                      <div
                        role="status"
                        style={{
                          border: '1px solid #05C3DD',
                          background: '#EAF9FC',
                          color: '#202A44',
                          borderRadius: '6px',
                          padding: '12px 14px',
                          fontSize: '13.5px',
                          lineHeight: 1.5
                        }}
                      >
                        <strong>Aguardando o subprocesso “{fluxo.subprocessoAguardando.elementoNome}”.</strong>{' '}
                        Este documento segue para a próxima etapa quando todos os documentos abaixo tiverem o fluxo concluído.
                        <ul style={{ margin: '8px 0 0', paddingLeft: '20px' }}>
                          {fluxo.subprocessoAguardando.filhos.map(filho => (
                            <li key={filho.documentoId}>
                              {onAbrirDocumento
                                ? (
                                  <button
                                    type="button"
                                    onClick={() => onAbrirDocumento(filho.documentoId)}
                                    style={{ border: 0, background: 'transparent', padding: 0, color: '#0874CE', fontWeight: 700, cursor: 'pointer', fontSize: '13.5px' }}
                                  >
                                    {filho.codigo}
                                  </button>
                                )
                                : <strong>{filho.codigo}</strong>}
                              {' — '}{filho.titulo}{' · '}
                              {filho.concluido
                                ? <span style={{ color: '#0E7C56', fontWeight: 700 }}>✓ concluído</span>
                                : <span style={{ color: '#9A6700', fontWeight: 700 }}>em andamento</span>}
                            </li>
                          ))}
                          {fluxo.subprocessoAguardando.filhos.length === 0 && (
                            <li>Nenhum documento foi criado (veja o histórico do fluxo).</li>
                          )}
                        </ul>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                          <button
                            type="button"
                            disabled={fluxo.processando}
                            onClick={() => { fluxo.verificarSubprocesso().catch(erro => console.error(erro)); }}
                            style={{ border: '1px solid #202A44', borderRadius: '6px', padding: '7px 14px', background: '#FFFFFF', color: '#202A44', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Conferir agora
                          </button>
                          {fluxo.podeLiberarSubprocesso && (
                            <button
                              type="button"
                              disabled={fluxo.processando}
                              onClick={() => {
                                const motivo = window.prompt('Liberar sem esperar os documentos do subprocesso. Informe o motivo (fica no histórico):');
                                if (motivo !== null) {
                                  fluxo.liberarSubprocesso(motivo).catch(erro => console.error(erro));
                                }
                              }}
                              style={{ border: '1px solid #B42318', borderRadius: '6px', padding: '7px 14px', background: '#FFFFFF', color: '#B42318', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Liberar sem esperar (Administrador)
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  }

                  {
                    fluxo.publicacaoPendente && (
                      <div
                        role="alert"
                        style={{
                          border: '1px solid #0E7C56',
                          background: '#E6F6EF',
                          color: '#0B4F37',
                          borderRadius: '6px',
                          padding: '12px 14px',
                          fontSize: '13.5px',
                          lineHeight: 1.5
                        }}
                      >
                        <strong>Publicação pendente.</strong> A revisão está na etapa de publicação
                        “{elementoAtual.nome}”, mas ainda não foi publicada — isso acontece quando o fluxo ou o
                        processo é trocado com a revisão nesta etapa. Ao concluir, a revisão {instancia.revisao} fica
                        <strong> vigente</strong>, a anterior vira obsoleta e o retreinamento segue o que foi decidido no fluxo.
                        <div style={{ marginTop: '10px' }}>
                          {podeAgir
                            ? (
                              <button
                                type="button"
                                disabled={fluxo.processando}
                                onClick={() => {
                                  fluxo.concluirPublicacao().catch(erro => console.error(erro));
                                }}
                                style={{
                                  border: 0,
                                  borderRadius: '6px',
                                  padding: '9px 16px',
                                  background: '#0E7C56',
                                  color: '#FFFFFF',
                                  fontWeight: 700,
                                  cursor: fluxo.processando ? 'wait' : 'pointer',
                                  opacity: fluxo.processando ? 0.6 : 1
                                }}
                              >
                                {fluxo.processando ? 'Publicando...' : 'Concluir publicação'}
                              </button>
                            )
                            : (
                              <span style={{ fontSize: '12.5px' }}>
                                Aguardando o responsável pela etapa (ou um Administrador) concluir a publicação.
                              </span>
                            )}
                        </div>
                      </div>
                    )
                  }

                  {
                    podeAgir &&
                    fluxo.atuandoComoAdministrador && (
                      <div
                        style={{
                          border: '1px solid #B45309',
                          background: '#FFF4E5',
                          color: '#7C2D12',
                          borderRadius: '6px',
                          padding: '10px 12px',
                          fontSize: '13.5px'
                        }}
                      >
                        <strong>Ação como Administrador.</strong>{' '}
                        Você não é o responsável por “{elementoAtual.nome}”
                        {fluxo.responsaveisEtapaAtual.length > 0 ? ` (responsável: ${fluxo.responsaveisEtapaAtual.join(' · ')})` : ''},
                        mas pode executá-la. A ação fica registrada no histórico com seu nome e a indicação “(Administrador)”.
                      </div>
                    )
                  }

                  {
                    !podeAgir && (
                      <div
                        style={{
                          border: `2px solid ${COR_INDIGO}`,
                          borderRadius: '6px',
                          padding: '10px 12px',
                          fontSize: '13.5px'
                        }}
                      >
                        {
                          fluxo.local
                            ? (
                              <>
                                <strong style={{ color: COR_INDIGO }}>Sem permissão nesta etapa.</strong>{' '}
                                {ator?.ator.nome} não é responsável por “{elementoAtual.nome}”.
                                Troque em “Executar como” para simular o responsável.
                              </>
                            )
                            : (
                              <>
                                <strong style={{ color: COR_INDIGO }}>Aguardando o responsável.</strong>{' '}
                                Somente {fluxo.responsaveisEtapaAtual.length > 1 ? 'os responsáveis indicados acima podem' : 'o responsável indicado acima pode'} avançar esta etapa.
                              </>
                            )
                        }
                      </div>
                    )
                  }

                  {
                    modoAnexo !== 'nao' && (
                      <div
                        style={{
                          border: `1px solid ${faltaArquivo ? COR_INDIGO : COR_BORDA}`,
                          borderRadius: '8px',
                          padding: '12px 14px',
                          background: '#F8FAFC'
                        }}
                      >
                        <div style={estiloRotuloCampo}>
                          Arquivo da revisão{modoAnexo === 'obrigatorio' ? ' *' : ''}
                        </div>

                        <div style={{ fontSize: '13.5px', marginBottom: '8px' }}>
                          {
                            revisaoArquivo && revisaoArquivo.arquivoUrl
                              ? (
                                <>
                                  📎{' '}
                                  <a href={revisaoArquivo.arquivoUrl} target="_blank" rel="noopener noreferrer">
                                    {nomeArquivoAtual(revisaoArquivo.arquivoUrl)}
                                  </a>
                                </>
                              )
                              : (
                                <span style={{ color: faltaArquivo ? COR_INDIGO : '#64748B', fontWeight: faltaArquivo ? 700 : 400 }}>
                                  {modoAnexo === 'obrigatorio'
                                    ? 'Nenhum arquivo anexado. Anexe o arquivo para concluir esta etapa.'
                                    : 'Nenhum arquivo anexado.'}
                                </span>
                              )
                          }
                        </div>

                        {
                          fluxo.local
                            ? (
                              <div style={{ fontSize: '12px', color: '#64748B' }}>
                                No modo de teste o arquivo não é enviado; na revisão real o responsável anexa aqui.
                              </div>
                            )
                            : podeAgir && onAnexarArquivo && revisaoArquivo
                              ? (
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <input
                                    ref={campoArquivoRef}
                                    type="file"
                                    aria-label="Escolher o arquivo da revisão"
                                    disabled={enviandoArquivo || fluxo.processando}
                                    onChange={evento => {
                                      setFalhaArquivo('');
                                      setArquivoEtapa(evento.target.files && evento.target.files[0] ? evento.target.files[0] : undefined);
                                    }}
                                    style={{ fontSize: '13px', maxWidth: '100%' }}
                                  />
                                  <button
                                    type="button"
                                    disabled={!arquivoEtapa || enviandoArquivo || fluxo.processando}
                                    onClick={enviarArquivoEtapa}
                                    style={estiloBotao(true, !arquivoEtapa || enviandoArquivo || fluxo.processando)}
                                  >
                                    {enviandoArquivo
                                      ? 'Enviando…'
                                      : revisaoArquivo.arquivoUrl ? 'Substituir arquivo' : 'Anexar arquivo'}
                                  </button>
                                </div>
                              )
                              : (
                                <div style={{ fontSize: '12px', color: '#64748B' }}>
                                  {podeAgir
                                    ? 'Não é possível anexar por aqui nesta tela. Use "Editar revisão".'
                                    : 'Somente o responsável pela etapa anexa o arquivo.'}
                                </div>
                              )
                        }

                        {
                          falhaArquivo && (
                            <div role="alert" style={{ marginTop: '8px', fontSize: '12.5px', color: COR_INDIGO, fontWeight: 700 }}>
                              ! {falhaArquivo}
                            </div>
                          )
                        }
                      </div>
                    )
                  }

                  {
                    (podeAgir || fluxo.local) &&
                    elementoAtual.campos.map(
                      campo => renderizarCampo(campo)
                    )
                  }


                  {
                    fluxo.errosAcao.length > 0 && !acaoConfirmando && (
                      <div
                        role="alert"
                        style={{
                          border: `2px solid ${COR_INDIGO}`,
                          borderRadius: '6px',
                          padding: '10px 12px',
                          fontSize: '13.5px'
                        }}
                      >
                        <strong style={{ color: COR_INDIGO }}>Não foi possível executar:</strong>
                        <ul style={{ margin: '4px 0 0', paddingLeft: '20px' }}>
                          {
                            fluxo.errosAcao.map(
                              item => <li key={item}>{item}</li>
                            )
                          }
                        </ul>
                      </div>
                    )
                  }

                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {
                      (podeAgir || fluxo.local) &&
                      elementoAtual.acoes
                        .filter(() => !fluxo.publicacaoPendente)
                        .filter(acao => !somenteAcao || acao.chave === somenteAcao || !elementoAtual.acoes.some(item => item.chave === somenteAcao))
                        .map(
                        acao => {
                          // "Exige o arquivo": bloqueia as ações que não
                          // dispensam os campos (ex.: libera "Reprovar").
                          const bloqueadaPorArquivo =
                            faltaArquivo && !acao.dispensaCampos;

                          const desabilitado =
                            !podeAgir || fluxo.processando || enviandoArquivo || bloqueadaPorArquivo;

                          return (
                            <button
                              key={acao.chave}
                              type="button"
                              disabled={desabilitado}
                              title={bloqueadaPorArquivo ? 'Anexe o arquivo da revisão para continuar.' : undefined}
                              onClick={() => executar(acao)}
                              style={estiloBotao(acao.principal, desabilitado)}
                            >
                              {acao.rotulo}
                            </button>
                          );
                        }
                      )
                    }
                  </div>

                  {
                    acaoConfirmando && ator && (
                      <ConfirmarAcaoModal
                        definicao={definicao}
                        instancia={instancia}
                        etapaAtual={elementoAtual}
                        acao={acaoConfirmando}
                        ator={ator.ator}
                        valores={valores}
                        processando={fluxo.processando}
                        errosExecucao={fluxo.errosAcao}
                        onConfirmar={confirmarAcao}
                        onCancelar={fecharConfirmacao}
                      />
                    )
                  }

                  {
                    // Corrige avanço indevido: volta UMA etapa
                    // (somente administrador, com justificativa).
                    fluxo.podeRetornar && !somenteAcao && (
                      <RetornarEtapaPainel
                        previa={fluxo.previaRetorno}
                        revisaoAtual={instancia.revisao || (fluxo.revisaoAlvo ? fluxo.revisaoAlvo.revisao : '')}
                        processando={fluxo.processando}
                        onConfirmar={fluxo.retornarUmPasso}
                      />
                    )
                  }
                </div>
              )
          }
        </section>
        )}

        {/*
          O histórico da tramitação fica só na aba "Histórico" do documento
          (um histórico único). Aqui ficam os metadados da revisão e, no
          modo de teste (simulação local), o histórico simulado.
        */}
        {!compacto && (fluxo.local || metadadosPreenchidos.length > 0) && <section style={estiloCartao}>
          <div style={estiloBarraSecao}>
            {fluxo.local ? 'Histórico da tramitação (simulado)' : 'Metadados desta revisão'}
          </div>
          {
            metadadosPreenchidos.length > 0 && (
              <div style={{ padding: '12px 20px', borderBottom: `1px solid ${COR_BORDA}`, background: '#EDF0F5' }}>
                {fluxo.local && <div style={estiloRotuloCampo}>Metadados desta revisão</div>}
                <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr)', gap: '4px 12px', fontSize: '13.5px' }}>
                  {
                    metadadosPreenchidos.map(
                      item => (
                        <React.Fragment key={item.chave}>
                          <dt style={{ fontWeight: 600, gridColumn: item.tipo === 'tabela' ? '1 / -1' : undefined }}>{item.rotulo}</dt>
                          <dd style={{ margin: 0, whiteSpace: 'pre-wrap', gridColumn: item.tipo === 'tabela' ? '1 / -1' : undefined }}>
                            {
                              item.tipo === 'tabela'
                                ? (
                                  <TabelaCampoFluxo
                                    dataverseService={dataverseService}
                                    id={`resumo-${item.chave}`}
                                    rotulo={item.rotulo}
                                    colunas={item.colunas}
                                    valor={item.bruto}
                                    somenteLeitura={true}
                                  />
                                )
                                : item.valor
                            }
                          </dd>
                        </React.Fragment>
                      )
                    )
                  }
                </dl>
              </div>
            )
          }
          {fluxo.local && (
          <ol style={{ listStyle: 'none', margin: 0, padding: '4px 20px 12px' }}>
            {
              instancia.historico.map(
                item => {
                  const estiloPasso =
                    ESTILO_PASSO_FLUXO[categoriaDoPasso(item)];
                  return (
                  <li
                    key={item.id}
                    style={{
                      padding: '10px 0 10px 12px',
                      borderBottom: `1px solid ${COR_BORDA}`,
                      borderLeft: `4px solid ${estiloPasso.cor}`,
                      marginBottom: '2px'
                    }}
                  >
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12.5px' }}>
                      <span
                        title={estiloPasso.rotulo}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          background: estiloPasso.fundo,
                          color: estiloPasso.cor,
                          border: `1.5px solid ${estiloPasso.cor}`,
                          fontSize: '11px',
                          fontWeight: 800
                        }}
                      >
                        {estiloPasso.icone}
                      </span>
                      <strong>{formatarDataHora(item.data)}</strong>
                      <span>{item.elementoNome}</span>
                      {item.revisao && (
                        <span style={{ fontSize: '11px', fontWeight: 700, background: '#202A44', color: '#FFFFFF', borderRadius: '5px', padding: '1px 6px' }}>
                          {item.revisao}
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '14px', color: estiloPasso.cor }}>
                      {item.acaoRotulo}
                    </div>
                    <div style={{ fontSize: '13px' }}>
                      {item.executadoPorNome}
                    </div>
                    {
                      item.comentario && (
                        <div
                          style={{
                            fontSize: '13px',
                            background: '#F2F2F2',
                            borderLeft: `3px solid ${COR_CIANO}`,
                            borderRadius: '4px',
                            padding: '6px 10px',
                            marginTop: '6px'
                          }}
                        >
                          {item.comentario}
                        </div>
                      )
                    }
                  </li>
                  );
                }
              )
            }
          </ol>
          )}
        </section>}
      </div>
    </div>
  );
};

export default FluxoRevisaoTab;
