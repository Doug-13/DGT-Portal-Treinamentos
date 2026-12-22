import * as React from 'react';

import ConfigMultiploEtapa from './ConfigMultiploEtapa';

import {
  DESCRICAO_TIPO_EVENTO_REVISAO,
  TipoEventoRevisao
} from '../../utils/numeracaoRevisao';

import {
  AcaoSistemaFluxo,
  AnexoArquivoEtapa,
  IColunaTabela,
  IFluxoAcao,
  IFluxoCampo,
  IFluxoMetadado,
  IFluxoResponsavel,
  ModoColunaEtapa,
  StatusDocumentoEtapa,
  TipoElementoFluxo,
  TipoResponsavelFluxo
} from '../../models/Fluxo';

import {
  gerarChave,
  IConfigElemento,
  IConfigTransicao
} from '../../services/fluxo/bpmn/bpmnConversao';

import {
  IElementoSelecionadoBpmn
} from '../../components/fluxo/bpmn/IModelerFluxo';

import {
  CARGOS_HIERARQUIA,
  rotuloNivel
} from '../../services/fluxo/hierarquiaArea';

import {
  descreverRegraExibicao
} from '../../services/fluxo/regraExibicao';

import EditorScript from './EditorScript';

import EditorAssinatura from './EditorAssinatura';

import {
  DataverseService
} from '../../services/DataverseService';

import PainelSubprocesso, {
  IProcessoSubprocessoOpcao
} from './PainelSubprocesso';

import {
  configPadraoElemento
} from '../../services/fluxo/bpmn/bpmnConversao';

import CaminhosSaida, {
  FormCondicaoLigacao,
  IResultadoDisponivel,
  ISaidaElemento
} from './CaminhosSaida';

export type { IResultadoDisponivel, ISaidaElemento };

// ============================================================
// PAINEL DE PROPRIEDADES DO ELEMENTO SELECIONADO NO EDITOR
// ============================================================

// Parte do painel exibida (o modal mostra uma aba por vez).
export type SecaoPainelFluxo =
  | 'tudo'
  | 'geral'
  | 'responsaveis'
  | 'acoes'
  | 'campos'
  | 'caminhos';

export interface IPainelPropriedadesFluxoProps {
  secao?: SecaoPainelFluxo;

  // Opções para responsáveis do tipo Área e Usuário.
  areas?: Array<{ id: string; nome: string; sigla?: string }>;
  usuarios?: Array<{ id: string; nome: string; email?: string }>;

  // Conteúdo extra no fim da aba "campos" (editor de metadados).
  extraCampos?: React.ReactNode;

  selecionado?: IElementoSelecionadoBpmn;
  tipo?: TipoElementoFluxo;
  editavel: boolean;

  configElemento?: IConfigElemento;
  onAlterarElemento: (config: IConfigElemento) => void;

  configTransicao?: IConfigTransicao;
  onAlterarTransicao: (config: IConfigTransicao) => void;

  // Para ligações: o que pode ser escolhido como condição.
  tipoOrigem?: TipoElementoFluxo;
  resultadosDisponiveis: IResultadoDisponivel[];

  metadados: IFluxoMetadado[];

  onRenomear: (nome: string) => void;

  // Caminhos que saem do elemento selecionado (decisão ou etapa).
  saidas: ISaidaElemento[];
  onAlterarSaida: (id: string, config: IConfigTransicao) => void;
  onDefinirPadraoSaida: (id: string | undefined) => void;
  onRenomearSaida: (id: string, nome: string) => void;
  onSelecionarSaida: (id: string) => void;
  // Subprocesso: fluxos que podem ser chamados e o processo atual.
  processosSubprocesso?: IProcessoSubprocessoOpcao[];
  processoAtualId?: string;
  // Script: "Testar script" usa o Dataverse (fontes liberadas).
  dataverseService?: DataverseService;
  // Subprocesso: "Criar no filho" (campos no processo filho).
  onCriarMetadadosFilho?: (processoId: string, metadados: IFluxoMetadado[]) => Promise<string[]>;
}

const COR_AZUL = '#202A44';
const COR_INDIGO = '#485CC7';
const COR_BORDA = '#D9D9D6';

export const estiloRotuloPainel: React.CSSProperties = {
  display: 'block',
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '.08em',
  textTransform: 'uppercase',
  color: COR_AZUL,
  marginBottom: '4px'
};

export const estiloEntradaPainel: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  minHeight: '36px',
  border: `1px solid ${COR_BORDA}`,
  borderRadius: '6px',
  padding: '6px 8px',
  fontFamily: 'inherit',
  fontSize: '13.5px',
  color: COR_AZUL,
  background: '#FFFFFF'
};

const estiloGrupo: React.CSSProperties = {
  border: `1px solid ${COR_BORDA}`,
  borderRadius: '6px',
  padding: '10px 12px',
  margin: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: '10px'
};

const estiloLegenda: React.CSSProperties = {
  ...estiloRotuloPainel,
  padding: '0 6px',
  marginBottom: 0
};

export const estiloBotaoPequeno = (
  principal: boolean
): React.CSSProperties => ({
  minHeight: '32px',
  padding: '0 12px',
  borderRadius: '6px',
  border: `2px solid ${COR_AZUL}`,
  background: principal ? COR_AZUL : '#FFFFFF',
  color: principal ? '#FFFFFF' : COR_AZUL,
  fontWeight: 700,
  fontSize: '12.5px',
  cursor: 'pointer'
});

// Tipos que o sistema sabe transformar em pessoas reais.
const TIPOS_RESPONSAVEL: Array<{ valor: TipoResponsavelFluxo; rotulo: string }> = [
  { valor: 'autorRevisao', rotulo: 'Autor da revisão' },
  { valor: 'gestorArea', rotulo: 'Gestor da área do documento' },
  { valor: 'area', rotulo: 'Área específica' },
  { valor: 'usuario', rotulo: 'Usuário específico' },
  { valor: 'campoUsuario', rotulo: 'Usuário de um metadado (ex.: Responsável)' },
  { valor: 'cargoArea', rotulo: 'Hierarquia — cargo (ex.: Head, Diretor)' },
  { valor: 'nivelHierarquico', rotulo: 'Hierarquia — nível (1º, 2º, 3º, topo)' },
  { valor: 'definidoPorArea', rotulo: 'Definido na aba Responsáveis (Planejamento orçamentário)' }
];

// Níveis oferecidos para "Nível da hierarquia" (0 = topo).
const NIVEIS_HIERARQUIA: number[] = [1, 2, 3, 4, 0];

// Descrição automática dos responsáveis por hierarquia.
const descricaoHierarquia = (
  responsavel: Pick<IFluxoResponsavel, 'tipo' | 'cargo' | 'nivel' | 'referenciaNome' | 'origemArea'>
): string => {
  const area =
    responsavel.referenciaNome
      ? `da área ${responsavel.referenciaNome}`
      : responsavel.origemArea === 'autor' ? 'da área de quem criou' : 'da área do documento';
  return responsavel.tipo === 'cargoArea'
    ? `${responsavel.cargo || 'Diretor'} ${area}`
    : `${rotuloNivel(responsavel.nivel)} ${area}`;
};

const DESCRICAO_PADRAO_RESPONSAVEL: Record<TipoResponsavelFluxo, string> = {
  autorRevisao: 'Autor da revisão',
  gestorArea: 'Gestor da área do documento',
  area: 'Membros da área',
  grupo: 'Grupo',
  funcao: 'Função',
  setor: 'Setor',
  usuario: 'Usuário',
  campoUsuario: 'Usuário do campo',
  cargoArea: 'Head da área de quem criou',
  nivelHierarquico: '1º nível da hierarquia da área de quem criou',
  definidoPorArea: 'Responsável pelo preenchimento'
};

const STATUS_DOCUMENTO: Array<{ valor: StatusDocumentoEtapa; rotulo: string }> = [
  { valor: 'Elaboração', rotulo: 'Elaboração' },
  { valor: 'Revisão', rotulo: 'Revisão' },
  { valor: 'Aprovação', rotulo: 'Aprovação' },
  { valor: 'Vigente', rotulo: 'Vigente (publica a revisão ao chegar nesta etapa)' }
];

const ACOES_SISTEMA: Array<{ valor: '' | AcaoSistemaFluxo; rotulo: string }> = [
  { valor: '', rotulo: 'Nenhuma (apenas segue o fluxo)' },
  { valor: 'publicarComRetreinamento', rotulo: 'Publicar a revisão e gerar retreinamento' },
  { valor: 'publicarSemRetreinamento', rotulo: 'Publicar a revisão sem retreinamento' },
  { valor: 'executarScript', rotulo: 'Executar script (consultar banco ou API e preencher campos)' },
  { valor: 'assinaturaDigital', rotulo: 'Assinatura digital (Clicksign, via Power Automate)' }
];

// condicional          = obrigatório e visível só quando a condição é atendida
// opcionalCondicional  = opcional e visível só quando a condição é atendida
type ModoCampo = 'oculto' | 'editavel' | 'obrigatorio' | 'leitura' | 'condicional' | 'opcionalCondicional';

const modoDoCampo = (
  campo: IFluxoCampo | undefined
): ModoCampo => {

  if (!campo) {
    return 'oculto';
  }

  if (campo.somenteLeitura) {
    return 'leitura';
  }

  if (campo.obrigatorioQuando) {
    return 'condicional';
  }

  if (campo.mostrarQuando) {
    return 'opcionalCondicional';
  }

  return campo.obrigatorio ? 'obrigatorio' : 'editavel';
};

// Identifica o responsável no motor. Área/usuário entram pelo id
// (dois responsáveis iguais têm o mesmo papel).
const papelTesteDe = (
  responsavel: Pick<IFluxoResponsavel, 'tipo' | 'descricao' | 'referenciaId' | 'somenteGestores' | 'cargo' | 'nivel' | 'origemArea'>
): string =>
  responsavel.tipo === 'cargoArea' || responsavel.tipo === 'nivelHierarquico'
    ? `${responsavel.tipo}:${responsavel.tipo === 'cargoArea' ? gerarChave(responsavel.cargo || '') : String(responsavel.nivel !== undefined ? responsavel.nivel : 1)}:${responsavel.referenciaId || (responsavel.origemArea === 'autor' ? 'autor' : 'documento')}`
    : responsavel.referenciaId
    ? `${responsavel.tipo}:${responsavel.referenciaId}${responsavel.somenteGestores ? ':gestores' : ''}`
    : `${responsavel.tipo}:${gerarChave(responsavel.descricao)}`;

const PainelPropriedadesFluxo: React.FC<IPainelPropriedadesFluxoProps> = ({
  selecionado,
  tipo,
  editavel,
  configElemento,
  onAlterarElemento,
  configTransicao,
  onAlterarTransicao,
  tipoOrigem,
  resultadosDisponiveis,
  metadados,
  onRenomear,
  saidas,
  onAlterarSaida,
  onDefinirPadraoSaida,
  onRenomearSaida,
  onSelecionarSaida,
  secao = 'tudo',
  extraCampos,
  areas = [],
  usuarios = [],
  processosSubprocesso = [],
  processoAtualId,
  dataverseService,
  onCriarMetadadosFilho
}) => {

  const ver = (
    parte: SecaoPainelFluxo
  ): boolean =>
    secao === 'tudo' || secao === parte;


  // O nome é editado localmente e aplicado ao sair do campo, para
  // não gerar um "desfazer" a cada tecla no editor.
  // Aba Metadados: "Campos nesta etapa" começa recolhido; busca pelo nome.
  const [camposAbertos, setCamposAbertos] = React.useState(false);
  const [buscaCampo, setBuscaCampo] = React.useState('');
  // Campo de tabela com a lista "Colunas nesta etapa" aberta.
  const [colunasAbertas, setColunasAbertas] = React.useState('');

  const [nome, setNome] =
    React.useState<string>(selecionado ? selecionado.nome : '');

  React.useEffect(
    () => {
      setNome(selecionado ? selecionado.nome : '');
    },
    [selecionado?.id, selecionado?.nome]
  );

  // Outra atividade: "Campos nesta etapa" volta recolhido, sem busca.
  React.useEffect(
    () => {
      setCamposAbertos(false);
      setBuscaCampo('');
    },
    [selecionado?.id]
  );

  if (!selecionado) {
    return (
      <div style={{ padding: '16px', fontSize: '13.5px', color: COR_AZUL, lineHeight: '20px' }}>
        <strong>Nenhum elemento selecionado.</strong>
        <br />
        Clique em uma etapa, decisão ou ligação no desenho para configurá-la.
        <ul style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
          <li><strong>Etapa</strong>: responsável, prazo, botões e campos.</li>
          <li><strong>Tarefa de sistema</strong> (troque o tipo da etapa pela chave inglesa): ação automática, como publicar.</li>
          <li><strong>Decisão</strong>: escolhe o caminho; mostra todos os caminhos que saem dela e a condição de cada um.</li>
          <li><strong>Subprocesso</strong> (paleta): cria documentos que seguem outro fluxo — ex.: uma ação por linha de uma tabela.</li>
          <li><strong>Ligação</strong>: condição para seguir por ela.</li>
        </ul>
      </div>
    );
  }

  const campoNome = (
    <div>
      <label htmlFor="prop-nome" style={estiloRotuloPainel}>
        {selecionado.conexao ? 'Texto da ligação' : 'Nome'}
      </label>
      <input
        id="prop-nome"
        type="text"
        value={nome}
        disabled={!editavel}
        onChange={evento => setNome(evento.target.value)}
        onBlur={() => {
          if (nome !== selecionado.nome) {
            onRenomear(nome);
          }
        }}
        onKeyDown={evento => {
          if (evento.key === 'Enter') {
            (evento.target as HTMLInputElement).blur();
          }
        }}
        style={estiloEntradaPainel}
      />
    </div>
  );

  // ----------------------------------------------------------
  // LIGAÇÃO
  // ----------------------------------------------------------

  if (selecionado.conexao) {

    const config: IConfigTransicao =
      configTransicao || { tipoCondicao: 'sempre', padrao: false, excecao: false };

    const alterar = (
      parcial: Partial<IConfigTransicao>
    ): void => {
      onAlterarTransicao({ ...config, ...parcial });
    };

    return (
      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px', color: COR_AZUL }}>

        {campoNome}

        <FormCondicaoLigacao
          config={config}
          onAlterar={alterar}
          editavel={editavel}
          tipoOrigem={tipoOrigem}
          resultadosDisponiveis={resultadosDisponiveis}
          metadados={metadados}
          prefixoId="prop-ligacao"
        />

        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13.5px' }}>
          <input
            type="checkbox"
            checked={config.padrao}
            disabled={!editavel}
            onChange={evento => alterar({ padrao: evento.target.checked })}
          />
          Caminho padrão (usado quando nenhuma condição for atendida)
        </label>

        <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13.5px' }}>
          <input
            type="checkbox"
            checked={config.excecao}
            disabled={!editavel}
            onChange={evento => alterar({ excecao: evento.target.checked })}
          />
          Caminho de devolução/reprovação (desenhado tracejado)
        </label>
      </div>
    );
  }

  // ----------------------------------------------------------
  // ELEMENTO NÃO SUPORTADO
  // ----------------------------------------------------------

  if (!tipo) {
    return (
      <div style={{ padding: '14px 16px', color: COR_AZUL, display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {campoNome}
        <div style={{ border: `2px solid ${COR_INDIGO}`, borderRadius: '6px', padding: '10px 12px', fontSize: '13.5px' }}>
          Este tipo de elemento ainda não é suportado pelo motor do fluxo. Troque o tipo
          (chave inglesa no menu do elemento) por Etapa, Tarefa de sistema ou Decisão exclusiva, ou exclua-o.
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------
  // INÍCIO, FIM, DECISÃO
  // ----------------------------------------------------------

  if (tipo === 'inicio' || tipo === 'fim' || tipo === 'gateway') {
    // FIM: metadados exibidos (somente leitura) no registro concluído.
    const camposFim: IFluxoCampo[] = (configElemento && configElemento.campos) || [];
    const alternarCampoFim = (metadado: IFluxoMetadado, marcar: boolean): void => {
      const base: IConfigElemento = configElemento || { responsaveis: [], acoes: [], campos: [] };
      const campos = metadados
        .map(item => {
          if (item.chave === metadado.chave) {
            return marcar
              ? { chave: item.chave, rotulo: item.rotulo, tipo: item.tipo, opcoes: item.opcoes, ajuda: item.ajuda, obrigatorio: false, somenteLeitura: true } as IFluxoCampo
              : undefined;
          }
          return camposFim.find(campo => campo.chave === item.chave);
        })
        .filter((campo): campo is IFluxoCampo => campo !== undefined);
      onAlterarElemento({ ...base, campos });
    };
    return (
      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px', color: COR_AZUL }}>
        {ver('geral') && campoNome}
        {tipo === 'fim' && ver('campos') && (
          <fieldset style={estiloGrupo}>
            <legend style={estiloLegenda}>Metadados exibidos no fim ({camposFim.length})</legend>
            <div style={{ fontSize: '12px', lineHeight: '17px' }}>
              Marque os campos que aparecem, <strong>só para consulta</strong>, quando o registro chegar ao fim
              do fluxo. Ninguém consegue editá-los aqui.
            </div>
            {metadados.length === 0 && (
              <div style={{ fontSize: '12.5px' }}>O processo ainda não tem metadados.</div>
            )}
            {metadados.length > 0 && editavel && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  style={estiloBotaoPequeno(false)}
                  onClick={() => onAlterarElemento({
                    ...(configElemento || { responsaveis: [], acoes: [], campos: [] }),
                    campos: metadados.map(item => ({ chave: item.chave, rotulo: item.rotulo, tipo: item.tipo, opcoes: item.opcoes, ajuda: item.ajuda, obrigatorio: false, somenteLeitura: true } as IFluxoCampo))
                  })}
                >
                  Marcar todos
                </button>
                <button
                  type="button"
                  style={estiloBotaoPequeno(false)}
                  onClick={() => onAlterarElemento({ ...(configElemento || { responsaveis: [], acoes: [], campos: [] }), campos: [] })}
                >
                  Limpar
                </button>
              </div>
            )}
            {metadados.map(metadado => {
              const marcado = camposFim.some(campo => campo.chave === metadado.chave);
              return (
                <label key={metadado.chave} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: editavel ? 'pointer' : 'default' }}>
                  <input
                    type="checkbox"
                    checked={marcado}
                    disabled={!editavel}
                    onChange={evento => alternarCampoFim(metadado, evento.target.checked)}
                  />
                  <span>{metadado.rotulo} <span style={{ fontSize: '11.5px', opacity: 0.7 }}>({metadado.chave})</span></span>
                </label>
              );
            })}
          </fieldset>
        )}
        {
          tipo === 'gateway' && (
            <>
              {
                ver('geral') && (
                  <div style={{ fontSize: '12.5px', lineHeight: '18px', background: '#EDF0F5', borderRadius: '6px', padding: '8px 10px' }}>
                    A decisão não tem responsável: ela escolhe o caminho sozinha, conforme o botão
                    clicado na etapa anterior ou o valor de um campo.
                  </div>
                )
              }

              {ver('caminhos') && <fieldset style={estiloGrupo}>
                <legend style={estiloLegenda}>Para onde vai o documento</legend>
                <CaminhosSaida
                  saidas={saidas}
                  editavel={editavel}
                  tipoOrigem="gateway"
                  resultadosDisponiveis={resultadosDisponiveis}
                  metadados={metadados}
                  onAlterarSaida={onAlterarSaida}
                  onDefinirPadrao={onDefinirPadraoSaida}
                  onRenomearSaida={onRenomearSaida}
                  onSelecionarSaida={onSelecionarSaida}
                />
              </fieldset>}
            </>
          )
        }
      </div>
    );
  }

  const config: IConfigElemento =
    configElemento || { responsaveis: [], acoes: [], campos: [] };

  const alterar = (
    parcial: Partial<IConfigElemento>
  ): void => {
    onAlterarElemento({ ...config, ...parcial });
  };

  // ----------------------------------------------------------
  // SUBPROCESSO
  // ----------------------------------------------------------

  if (tipo === 'subprocesso') {
    return (
      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px', color: COR_AZUL }}>
        {campoNome}
        <div>
          <label htmlFor="prop-subtitulo-sub" style={estiloRotuloPainel}>Texto no diagrama</label>
          <input
            id="prop-subtitulo-sub"
            type="text"
            value={config.subtitulo || ''}
            disabled={!editavel}
            onChange={evento => alterar({ subtitulo: evento.target.value })}
            style={estiloEntradaPainel}
          />
        </div>
        <PainelSubprocesso
          config={config.subprocesso || (configPadraoElemento('subprocesso').subprocesso as NonNullable<IConfigElemento['subprocesso']>)}
          editavel={editavel}
          metadados={metadados}
          processos={processosSubprocesso}
          processoAtualId={processoAtualId}
          areas={areas}
          onAlterar={subprocesso => alterar({ subprocesso })}
          onCriarMetadadosFilho={onCriarMetadadosFilho}
        />
      </div>
    );
  }

  // ----------------------------------------------------------
  // TAREFA DE SISTEMA
  // ----------------------------------------------------------

  if (tipo === 'tarefaSistema') {
    return (
      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px', color: COR_AZUL }}>
        {campoNome}
        <div>
          <label htmlFor="prop-subtitulo" style={estiloRotuloPainel}>Texto no diagrama</label>
          <input
            id="prop-subtitulo"
            type="text"
            value={config.subtitulo || ''}
            disabled={!editavel}
            onChange={evento => alterar({ subtitulo: evento.target.value })}
            style={estiloEntradaPainel}
          />
        </div>
        <div>
          <label htmlFor="prop-acao-sistema" style={estiloRotuloPainel}>O que o sistema faz</label>
          <select
            id="prop-acao-sistema"
            value={config.acaoSistema || ''}
            disabled={!editavel}
            onChange={evento => alterar({ acaoSistema: (evento.target.value || undefined) as AcaoSistemaFluxo | undefined })}
            style={estiloEntradaPainel}
          >
            {
              ACOES_SISTEMA.map(
                item => <option key={item.valor} value={item.valor}>{item.rotulo}</option>
              )
            }
          </select>
          <div style={{ fontSize: '12px', marginTop: '4px' }}>
            {config.acaoSistema === 'assinaturaDigital'
              ? 'O fluxo para aqui até o documento ser assinado (ou recusado/expirado, se houver campo da situação).'
              : config.acaoSistema === 'executarScript'
              ? 'O fluxo para aqui, roda o script e só então segue — decisões logo depois já enxergam os campos que ele preencheu.'
              : 'No modo de teste a ação é apenas simulada e registrada no histórico.'}
          </div>
        </div>
        {config.acaoSistema === 'assinaturaDigital' && (
          <EditorAssinatura
            config={config.assinatura}
            editavel={editavel}
            nomeTarefa={nome || 'Assinatura digital'}
            metadados={metadados}
            usuarios={usuarios}
            onAlterar={assinatura => alterar({ assinatura })}
          />
        )}
        {config.acaoSistema === 'executarScript' && (
          <EditorScript
            config={config.script}
            editavel={editavel}
            nomeTarefa={nome || 'Script'}
            metadados={metadados}
            dataverseService={dataverseService}
            onAlterar={script => alterar({ script })}
          />
        )}
      </div>
    );
  }

  // ----------------------------------------------------------
  // EVENTO DE REVISÃO
  // ----------------------------------------------------------

  if (tipo === 'eventoRevisao') {

    const tipoRevisao: TipoEventoRevisao =
      config.tipoRevisao || 'revisao';

    const EXEMPLOS: Record<TipoEventoRevisao, string> = {
      subrevisao: 'Rev.00 → Rev.00A → Rev.00B · Rev.01 → Rev.01A',
      revisao: 'Rev.00A → Rev.00 · Rev.00 → Rev.01A · Rev.01B → Rev.01',
      novaRevisao: 'Rev.00 → Rev.01A · Rev.00B → Rev.01A',
      fechar: 'Rev.00B → Rev.00 · Rev.00 continua Rev.00'
    };

    const USO: Record<TipoEventoRevisao, string> = {
      subrevisao: 'Use no caminho de ajustes/reprovação: cada volta gera uma nova letra.',
      revisao: 'Com letra, fecha no número aprovado (use na aprovação); sem letra, abre a próxima revisão em trabalho (use no "Revisar").',
      novaRevisao: 'Sempre abre a próxima revisão em trabalho, mesmo havendo letra.',
      fechar: 'Só fecha a sub-revisão e nunca avança o número (ex.: aprovação sem ajustes continua Rev.00).'
    };

    const exemplo =
      EXEMPLOS[tipoRevisao];

    return (
      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px', color: COR_AZUL }}>
        {campoNome}

        <fieldset style={estiloGrupo}>
          <legend style={estiloLegenda}>Numeração da revisão</legend>

          {
            (['subrevisao', 'revisao', 'novaRevisao', 'fechar'] as TipoEventoRevisao[]).map(
              opcao => (
                <label
                  key={opcao}
                  style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13.5px', marginBottom: '6px' }}
                >
                  <input
                    type="radio"
                    name="prop-tipo-revisao"
                    checked={tipoRevisao === opcao}
                    disabled={!editavel}
                    onChange={() => alterar({ tipoRevisao: opcao })}
                  />
                  {DESCRICAO_TIPO_EVENTO_REVISAO[opcao]}
                </label>
              )
            )
          }

          <div style={{ fontSize: '12.5px', lineHeight: '18px', background: '#EDF0F5', borderRadius: '6px', padding: '8px 10px', marginTop: '4px' }}>
            Quando o documento passa por este evento, o número da revisão muda:
            <br />
            <strong>{exemplo}</strong>
            <br />
            {USO[tipoRevisao]}
          </div>
        </fieldset>

        <fieldset style={estiloGrupo}>
          <legend style={estiloLegenda}>Arquivo da revisão</legend>
          <label style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13.5px', cursor: editavel ? 'pointer' : 'default' }}>
            <input
              type="checkbox"
              checked={!!config.removerArquivo}
              disabled={!editavel}
              onChange={evento => alterar({ removerArquivo: evento.target.checked || undefined })}
              style={{ marginTop: '3px' }}
            />
            <span>
              Remover o arquivo ao passar por este evento
              <span style={{ display: 'block', fontSize: '12px', lineHeight: '17px', marginTop: '2px' }}>
                A nova revisão começa <strong>sem arquivo</strong> e o responsável anexa o novo numa etapa
                seguinte (ex.: Elaboração com "Arquivo da revisão" = Obrigatório). O arquivo anterior
                <strong> não é apagado</strong>: continua no SharePoint e no histórico.
              </span>
            </span>
          </label>
        </fieldset>

        <div style={{ fontSize: '12px', lineHeight: '17px' }}>
          Regra geral: revisão em trabalho sempre tem letra (o documento nasce Rev.00A) e revisão
          aprovada/publicada nunca tem letra. O evento não tem responsável e tem
          apenas uma saída; para escolher caminhos, use uma decisão depois dele.
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------
  // ETAPA COM RESPONSÁVEL
  // ----------------------------------------------------------

  const alterarResponsavel = (
    indice: number,
    parcial: Partial<IFluxoResponsavel>
  ): void => {

    const responsaveis =
      config.responsaveis.map(
        (item, posicao) => {

          if (posicao !== indice) {
            return item;
          }

          const novo: IFluxoResponsavel = { ...item, ...parcial };

          if (parcial.tipo && parcial.tipo !== item.tipo) {
            novo.descricao = DESCRICAO_PADRAO_RESPONSAVEL[parcial.tipo];
            novo.referenciaId = undefined;
            novo.referenciaNome = undefined;
            novo.somenteGestores = parcial.tipo === 'area' ? true : undefined;
            novo.cargo = parcial.tipo === 'cargoArea' ? 'Head' : undefined;
            novo.nivel = parcial.tipo === 'nivelHierarquico' ? 1 : undefined;
            // Padrão: a hierarquia de QUEM CRIOU (ex.: criador de
            // Processos → Head de Processos).
            novo.origemArea =
              parcial.tipo === 'cargoArea' || parcial.tipo === 'nivelHierarquico' ? 'autor' : undefined;
            if (parcial.tipo === 'definidoPorArea') {
              novo.referenciaId = 'preenchimento';
            }
          }

          // Definido na aba Responsáveis: descrição conforme o papel.
          if (novo.tipo === 'definidoPorArea' && (parcial.tipo !== undefined || parcial.referenciaId !== undefined)) {
            novo.descricao = novo.referenciaId === 'diretor' ? 'Diretor responsável' : 'Responsável pelo preenchimento';
          }

          // Hierarquia: descrição automática ao trocar cargo/nível/área.
          if (
            (novo.tipo === 'cargoArea' || novo.tipo === 'nivelHierarquico') &&
            (parcial.tipo !== undefined || parcial.cargo !== undefined || parcial.nivel !== undefined || parcial.referenciaId !== undefined || 'origemArea' in parcial)
          ) {
            novo.descricao = descricaoHierarquia(novo);
          }

          // Descrição automática ao escolher área/usuário.
          if (parcial.referenciaId !== undefined || parcial.somenteGestores !== undefined) {
            if (novo.tipo === 'area' && novo.referenciaNome) {
              novo.descricao = `${novo.somenteGestores ? 'Gestores' : 'Membros'} da área ${novo.referenciaNome}`;
            }
            if (novo.tipo === 'usuario' && novo.referenciaNome) {
              novo.descricao = novo.referenciaNome;
            }
            if (novo.tipo === 'campoUsuario' && novo.referenciaNome) {
              novo.descricao = `Usuário do campo "${novo.referenciaNome}"`;
            }
          }

          novo.papelTeste = papelTesteDe(novo);

          return novo;
        }
      );

    alterar({ responsaveis });
  };

  const alterarAcao = (
    indice: number,
    parcial: Partial<IFluxoAcao>
  ): void => {
    alterar({
      acoes: config.acoes.map(
        (item, posicao) => {
          if (posicao !== indice) {
            return parcial.principal ? { ...item, principal: false } : item;
          }
          return { ...item, ...parcial };
        }
      )
    });
  };

  const alterarModoCampo = (
    metadado: IFluxoMetadado,
    modo: ModoCampo
  ): void => {

    const outros =
      config.campos.filter(item => item.chave !== metadado.chave);

    if (modo === 'oculto') {
      alterar({ campos: outros });
      return;
    }

    const atual =
      config.campos.find(item => item.chave === metadado.chave);

    const base: IFluxoCampo = {
      chave: metadado.chave,
      rotulo: metadado.rotulo,
      tipo: metadado.tipo,
      opcoes: metadado.opcoes,
      ajuda: metadado.ajuda,
      obrigatorio: false,
      validarNosResultados: atual ? atual.validarNosResultados : undefined,
      // Colunas da tabela nesta etapa: mantidas ao trocar o modo do campo.
      modoColunas: atual ? atual.modoColunas : undefined
    };

    // Condição atual (ou uma sugerida: o primeiro campo Sim/Não do
    // processo, valor "Não" — ex.: justificativa quando não exige).
    const condicaoAtual =
      atual ? (atual.obrigatorioQuando || atual.mostrarQuando) : undefined;

    const campoSugerido =
      metadados.find(item => item.chave !== metadado.chave && item.tipo === 'simNao') ||
      metadados.find(item => item.chave !== metadado.chave);

    const condicao =
      condicaoAtual ||
      (campoSugerido ? { campo: campoSugerido.chave, valor: campoSugerido.tipo === 'simNao' ? 'nao' : '' } : undefined);

    const novo: IFluxoCampo =
      modo === 'condicional'
        ? { ...base, obrigatorioQuando: condicao }
        : modo === 'opcionalCondicional'
          ? { ...base, mostrarQuando: condicao }
          : {
            ...base,
            obrigatorio: modo === 'obrigatorio',
            somenteLeitura: modo === 'leitura' ? true : undefined
          };

    // Mantém a ordem dos metadados.
    const campos =
      metadados
        .map(item => item.chave === metadado.chave ? novo : config.campos.find(campo => campo.chave === item.chave))
        .filter((campo): campo is IFluxoCampo => campo !== undefined);

    alterar({ campos });
  };

  // Altera a condição (campo e valor) de um campo condicional.
  const alterarCondicaoCampo = (
    chave: string,
    condicao: { campo: string; valor: string }
  ): void => {
    alterar({
      campos: config.campos.map(item => {
        if (item.chave !== chave) {
          return item;
        }
        return item.obrigatorioQuando
          ? { ...item, obrigatorioQuando: condicao }
          : { ...item, mostrarQuando: condicao };
      })
    });
  };

  // Campo inteiro "Somente leitura" e o usuário torna UMA coluna
  // editável/obrigatória: o campo passa a Opcional e as demais colunas
  // visíveis ficam "Somente leitura" — o resultado na tela é o mesmo de
  // antes, com só essa coluna liberada.
  const liberarColunaDeCampoLeitura = (
    chaveCampo: string,
    colunas: IColunaTabela[],
    chaveColuna: string,
    modoColuna: '' | ModoColunaEtapa
  ): void => {
    alterar({
      campos: config.campos.map(item => {
        if (item.chave !== chaveCampo) {
          return item;
        }
        const anteriores = item.modoColunas || {};
        const modos: Record<string, ModoColunaEtapa> = {};
        colunas.forEach(coluna => {
          if (coluna.chave === chaveColuna) {
            if (modoColuna) {
              modos[coluna.chave] = modoColuna;
            }
          } else {
            modos[coluna.chave] = anteriores[coluna.chave] === 'oculta' ? 'oculta' : 'leitura';
          }
        });
        return { ...item, somenteLeitura: undefined, obrigatorio: false, modoColunas: Object.keys(modos).length > 0 ? modos : undefined };
      })
    });
  };

  // Modo de UMA coluna de tabela nesta etapa ('' = editável).
  const alterarModoColuna = (
    chaveCampo: string,
    chaveColuna: string,
    modo: '' | ModoColunaEtapa
  ): void => {
    alterar({
      campos: config.campos.map(item => {
        if (item.chave !== chaveCampo) {
          return item;
        }
        const modos: Record<string, ModoColunaEtapa> = { ...(item.modoColunas || {}) };
        if (modo) {
          modos[chaveColuna] = modo;
        } else {
          delete modos[chaveColuna];
        }
        return { ...item, modoColunas: Object.keys(modos).length > 0 ? modos : undefined };
      })
    });
  };

  // "Colunas nesta etapa" de um campo de tabela: cada coluna editável,
  // só de leitura ou oculta NESTA atividade (e, com isso, para os
  // responsáveis desta atividade).
  const blocoColunas = (
    metadado: IFluxoMetadado,
    campo: IFluxoCampo
  ): React.ReactNode => {
    const colunas = metadado.colunas || [];
    if (colunas.length === 0) {
      return null;
    }
    const modos = campo.modoColunas || {};
    const campoSoLeitura = !!campo.somenteLeitura;
    // Modo efetivo de cada coluna nesta etapa.
    const efetivo = (coluna: IColunaTabela): 'editavel' | 'obrigatoria' | 'leitura' | 'oculta' => {
      const modo = modos[coluna.chave];
      if (modo === 'oculta') { return 'oculta'; }
      if (modo === 'leitura' || campoSoLeitura) { return 'leitura'; }
      if (modo === 'obrigatoria') { return 'obrigatoria'; }
      if (modo === 'opcional') { return 'editavel'; }
      return coluna.obrigatoria ? 'obrigatoria' : 'editavel';
    };
    const contar = (tipo: string): number => colunas.filter(coluna => efetivo(coluna) === tipo).length;
    const ocultas = contar('oculta');
    const leitura = contar('leitura');
    const obrigatorias = contar('obrigatoria');
    const aberto = colunasAbertas === metadado.chave;
    const obrigatoriasFora =
      colunas.filter(coluna => coluna.obrigatoria && (efetivo(coluna) === 'leitura' || efetivo(coluna) === 'oculta')).map(coluna => coluna.rotulo);
    const resumo =
      `${colunas.length - ocultas} de ${colunas.length} visíveis` +
      (!campoSoLeitura && obrigatorias > 0 ? ` · ${obrigatorias} obrigatória(s)` : '') +
      (leitura > 0 && !campoSoLeitura ? ` · ${leitura} só leitura` : '');
    // Escolha na tela → modo gravado (vazio = como nos metadados).
    const gravar = (coluna: IColunaTabela, escolha: string): '' | ModoColunaEtapa => {
      if (escolha === 'oculta' || escolha === 'leitura') { return escolha; }
      if (escolha === 'obrigatoria') { return coluna.obrigatoria ? '' : 'obrigatoria'; }
      return coluna.obrigatoria ? 'opcional' : '';
    };

    return (
      <div style={{ background: '#F7F9FB', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '6px 8px', fontSize: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <span>
            <strong>Colunas nesta etapa:</strong> {resumo}
          </span>
          <button
            type="button"
            aria-expanded={aberto}
            aria-label={`Configurar as colunas de ${metadado.rotulo} nesta etapa`}
            onClick={() => setColunasAbertas(aberto ? '' : metadado.chave)}
            style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', color: '#0874CE', fontWeight: 700, fontSize: '11.5px' }}
          >
            {aberto ? 'fechar' : (editavel ? 'configurar' : 'ver')}
          </button>
        </div>

        {aberto && (
          <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {campoSoLeitura && (
              <div style={{ color: '#0F3D6E', background: '#EAF3FB', borderRadius: '4px', padding: '4px 6px' }}>
                O campo está como <strong>Somente leitura</strong>: todas as colunas só leitura. Ao tornar uma coluna <strong>Editável</strong> ou <strong>Obrigatória</strong>,
                o campo passa a <strong>Opcional</strong> e as outras colunas continuam <strong>Somente leitura</strong>.
              </div>
            )}
            {colunas.map(coluna => {
              const modo = efetivo(coluna);
              return (
                <div key={coluna.chave} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 150px', gap: '8px', alignItems: 'center' }}>
                  <span style={{ opacity: modo === 'oculta' ? 0.55 : 1 }}>
                    {coluna.rotulo}
                    {modo === 'obrigatoria' && <span style={{ color: '#B42318' }} title="Obrigatória nesta etapa"> *</span>}
                  </span>
                  <select
                    aria-label={`Coluna ${coluna.rotulo} nesta etapa`}
                    value={modo}
                    disabled={!editavel}
                    onChange={evento => {
                      const escolha = evento.target.value;
                      if (campoSoLeitura && (escolha === 'editavel' || escolha === 'obrigatoria')) {
                        liberarColunaDeCampoLeitura(metadado.chave, colunas, coluna.chave, gravar(coluna, escolha));
                      } else if (campoSoLeitura) {
                        alterarModoColuna(metadado.chave, coluna.chave, escolha === 'oculta' ? 'oculta' : (modos[coluna.chave] === 'oculta' ? '' : (modos[coluna.chave] || '')));
                      } else {
                        alterarModoColuna(metadado.chave, coluna.chave, gravar(coluna, escolha));
                      }
                    }}
                    style={{ ...estiloEntradaPainel, minHeight: '28px', fontSize: '12px' }}
                  >
                    <option value="obrigatoria">Obrigatória</option>
                    <option value="editavel">Editável</option>
                    <option value="leitura">Somente leitura</option>
                    <option value="oculta">Não exibir</option>
                  </select>
                </div>
              );
            })}
            {obrigatoriasFora.length > 0 && !campoSoLeitura && (
              <div style={{ color: '#92400E', background: '#FFF7E6', borderRadius: '4px', padding: '4px 6px' }}>
                Não são exigidas nesta etapa (ocultas ou só leitura): {obrigatoriasFora.join(', ')}.
              </div>
            )}
            <div style={{ color: '#64748B' }}>
              Colunas ocultas mantêm os valores já preenchidos; elas só não aparecem para quem atende esta etapa.
            </div>
            {editavel && Object.keys(modos).length > 0 && (
              <button
                type="button"
                onClick={() => alterar({ campos: config.campos.map(item => (item.chave === metadado.chave ? { ...item, modoColunas: undefined } : item)) })}
                style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', color: '#0874CE', fontWeight: 700, fontSize: '11.5px' }}
              >
                mostrar todas as colunas
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  // ---------- Aba Metadados da atividade ----------
  // Campos que esta etapa exibe (na ordem dos metadados do processo) e os
  // que ainda podem ser adicionados.
  const camposDaAtividade =
    metadados.filter(metadado => config.campos.some(campo => campo.chave === metadado.chave));

  const camposDisponiveis =
    metadados.filter(metadado => !config.campos.some(campo => campo.chave === metadado.chave));

  const termoCampo = buscaCampo.trim().toLowerCase();

  const camposDisponiveisFiltrados =
    termoCampo
      ? camposDisponiveis.filter(metadado =>
        `${metadado.rotulo} ${metadado.chave}`.toLowerCase().indexOf(termoCampo) >= 0)
      : camposDisponiveis;

  // Linha de um campo da atividade: modo de exibição e, se condicional,
  // a condição.
  const linhaCampo = (metadado: IFluxoMetadado): React.ReactNode => {

                const campo =
                  config.campos.find(item => item.chave === metadado.chave);

                const modo =
                  modoDoCampo(campo);

                const condicao =
                  campo ? (campo.obrigatorioQuando || campo.mostrarQuando) : undefined;

                const campoCondicao =
                  condicao ? metadados.find(item => item.chave === condicao.campo) : undefined;

                // Regra definida nos metadados do processo (vale aqui também).
                const regraProcesso = metadado.exibirQuando;

                return (
                  <div key={metadado.chave} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 190px', gap: '8px', alignItems: 'center' }}>
                      <span style={{ fontSize: '13px' }}>
                        {metadado.rotulo}
                        {(condicao || regraProcesso) && (
                          <span title="Regra de exibição: o campo só aparece quando a condição é atendida." style={{ marginLeft: '6px', padding: '1px 6px', borderRadius: '999px', background: '#EEF4FA', color: '#0F4C81', fontSize: '10.5px', fontWeight: 800 }}>
                            condicional
                          </span>
                        )}
                      </span>
                      <select
                        aria-label={`Uso do campo ${metadado.rotulo}`}
                        value={modo}
                        disabled={!editavel}
                        onChange={evento => alterarModoCampo(metadado, evento.target.value as ModoCampo)}
                        style={{ ...estiloEntradaPainel, minHeight: '32px', fontSize: '12.5px' }}
                      >
                        <option value="oculto">Não exibir</option>
                        <option value="editavel">Opcional</option>
                        <option value="obrigatorio">Obrigatório</option>
                        <option value="leitura">Somente leitura</option>
                        {/* Regras antigas, criadas na atividade (só para exibir o modo atual). */}
                        {modo === 'opcionalCondicional' && <option value="opcionalCondicional">Opcional (regra antiga desta etapa)</option>}
                        {modo === 'condicional' && <option value="condicional">Obrigatório (regra antiga desta etapa)</option>}
                      </select>
                    </div>

                    {/* Tabela: colunas editáveis / só leitura / ocultas nesta etapa. */}
                    {metadado.tipo === 'tabela' && campo && blocoColunas(metadado, campo)}

                    {/* Regra do processo: definida em Metadados do processo. */}
                    {regraProcesso && (
                      <div style={{ fontSize: '12px', background: '#EEF4FA', color: '#0F4C81', borderRadius: '6px', padding: '6px 8px' }}>
                        Regra do processo: {descreverRegraExibicao(regraProcesso, metadados)}
                        {modo === 'obrigatorio' ? ' (obrigatório só quando aparece)' : ''}.
                        {condicao ? ' Ela substitui a regra antiga desta etapa.' : ''}
                      </div>
                    )}

                    {/* Regra ANTIGA desta etapa (as novas ficam nos metadados do processo). */}
                    {condicao && !regraProcesso && (
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', fontSize: '12px', background: '#F5F7FA', borderRadius: '6px', padding: '6px 8px' }}>
                        <span style={{ fontWeight: 700 }}>Regra antiga desta etapa:</span>
                        <span>Exibir só quando</span>
                        <select
                          aria-label={`Campo da condição de ${metadado.rotulo}`}
                          value={condicao.campo}
                          disabled={!editavel}
                          onChange={evento => {
                            const outro = metadados.find(item => item.chave === evento.target.value);
                            alterarCondicaoCampo(metadado.chave, {
                              campo: evento.target.value,
                              valor: outro && outro.tipo === 'simNao' ? 'nao' : outro && outro.tipo === 'lista' && outro.opcoes && outro.opcoes.length ? outro.opcoes[0] : ''
                            });
                          }}
                          style={{ ...estiloEntradaPainel, minHeight: '28px', fontSize: '12px', width: 'auto', maxWidth: '200px' }}
                        >
                          {metadados.filter(item => item.chave !== metadado.chave).map(item => (
                            <option key={item.chave} value={item.chave}>{item.rotulo}</option>
                          ))}
                        </select>
                        <span>for</span>
                        {campoCondicao && campoCondicao.tipo === 'simNao'
                          ? (
                            <select
                              aria-label={`Valor da condição de ${metadado.rotulo}`}
                              value={condicao.valor}
                              disabled={!editavel}
                              onChange={evento => alterarCondicaoCampo(metadado.chave, { campo: condicao.campo, valor: evento.target.value })}
                              style={{ ...estiloEntradaPainel, minHeight: '28px', fontSize: '12px', width: 'auto' }}
                            >
                              <option value="sim">Sim</option>
                              <option value="nao">Não</option>
                            </select>
                          )
                          : campoCondicao && campoCondicao.tipo === 'lista'
                            ? (
                              <select
                                aria-label={`Valor da condição de ${metadado.rotulo}`}
                                value={condicao.valor}
                                disabled={!editavel}
                                onChange={evento => alterarCondicaoCampo(metadado.chave, { campo: condicao.campo, valor: evento.target.value })}
                                style={{ ...estiloEntradaPainel, minHeight: '28px', fontSize: '12px', width: 'auto' }}
                              >
                                {(campoCondicao.opcoes || []).map(opcao => <option key={opcao} value={opcao}>{opcao}</option>)}
                              </select>
                            )
                            : (
                              <input
                                aria-label={`Valor da condição de ${metadado.rotulo}`}
                                value={condicao.valor}
                                disabled={!editavel}
                                onChange={evento => alterarCondicaoCampo(metadado.chave, { campo: condicao.campo, valor: evento.target.value })}
                                style={{ ...estiloEntradaPainel, minHeight: '28px', fontSize: '12px', width: '120px' }}
                              />
                            )}
                        {editavel && (
                          <button
                            type="button"
                            onClick={() => alterarModoCampo(metadado, campo && campo.obrigatorioQuando ? 'obrigatorio' : 'editavel')}
                            style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', color: '#B42318', fontWeight: 700, fontSize: '11.5px' }}
                          >
                            remover regra da etapa
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
  };


  return (
    <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px', color: COR_AZUL }}>

{ver('geral') && (
<>
      {campoNome}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 110px', gap: '10px' }}>
        <div>
          <label htmlFor="prop-subtitulo" style={estiloRotuloPainel}>Texto no diagrama</label>
          <input
            id="prop-subtitulo"
            type="text"
            value={config.subtitulo || ''}
            disabled={!editavel}
            onChange={evento => alterar({ subtitulo: evento.target.value })}
            style={estiloEntradaPainel}
          />
        </div>
        <div>
          <label htmlFor="prop-prazo" style={estiloRotuloPainel}>Prazo (dias úteis)</label>
          <input
            id="prop-prazo"
            type="number"
            min={0}
            max={365}
            value={config.prazoDiasUteis === undefined ? '' : config.prazoDiasUteis}
            disabled={!editavel}
            onChange={evento => alterar({
              prazoDiasUteis: evento.target.value === '' ? undefined : Math.round(Number(evento.target.value))
            })}
            style={estiloEntradaPainel}
          />
        </div>
      </div>

      <div>
        <label htmlFor="prop-instrucoes" style={estiloRotuloPainel}>Instruções para o responsável</label>
        <textarea
          id="prop-instrucoes"
          rows={2}
          value={config.instrucoes || ''}
          disabled={!editavel}
          onChange={evento => alterar({ instrucoes: evento.target.value })}
          style={{ ...estiloEntradaPainel, minHeight: '56px' }}
        />
      </div>

      <ConfigMultiploEtapa
        nomeEtapa={(selecionado && selecionado.nome) || 'Etapa'}
        multiplo={config.multiplo}
        metadados={metadados || []}
        editavel={editavel}
        onAlterar={multiplo => alterar({ multiplo })}
      />

      <div>
        <label htmlFor="prop-status-documento" style={estiloRotuloPainel}>Status do documento nesta etapa</label>
        <select
          id="prop-status-documento"
          value={config.statusDocumento || ''}
          disabled={!editavel}
          onChange={evento => alterar({ statusDocumento: (evento.target.value || undefined) as StatusDocumentoEtapa | undefined })}
          style={estiloEntradaPainel}
        >
          <option value="">Automático (Elaboração na 1ª etapa; depois Aprovação)</option>
          {
            STATUS_DOCUMENTO.map(
              item => <option key={item.valor} value={item.valor}>{item.rotulo}</option>
            )
          }
        </select>
        <div style={{ fontSize: '12px', marginTop: '4px' }}>
          É o status que aparece na lista de documentos e nos indicadores enquanto a revisão está nesta etapa.
        </div>

        <div style={{ marginTop: '12px' }}>
          <label htmlFor="prop-anexo-arquivo" style={estiloRotuloPainel}>Anexo de arquivo nesta etapa</label>
          <select
            id="prop-anexo-arquivo"
            value={config.anexoArquivo || 'nao'}
            disabled={!editavel}
            onChange={evento => alterar({ anexoArquivo: evento.target.value === 'nao' ? undefined : evento.target.value as AnexoArquivoEtapa })}
            style={estiloEntradaPainel}
          >
            <option value="nao">Não (anexos só para consulta)</option>
            <option value="opcional">Permite incluir/alterar (opcional)</option>
            <option value="obrigatorio">Exige anexo para concluir a etapa</option>
          </select>
          <div style={{ fontSize: '12px', marginTop: '4px' }}>
            Documentos: o arquivo da revisão. Ambientes (com “Permitir anexar arquivos”): os anexos do registro — incluir,
            substituir e remover. Com “Exige”, as ações da etapa só são liberadas com anexo (ações que dispensam campos,
            como “Reprovar”, continuam liberadas).
          </div>
        </div>

        <div style={{ marginTop: '12px' }}>
          <label htmlFor="prop-editar-documento" style={estiloRotuloPainel}>Edição do documento nesta etapa</label>
          <select
            id="prop-editar-documento"
            value={
              config.permiteEditarDocumento === true
                ? 'sim'
                : config.permiteEditarDocumento === false
                  ? 'nao'
                  : 'padrao'
            }
            disabled={!editavel}
            onChange={evento => alterar({
              permiteEditarDocumento:
                evento.target.value === 'sim'
                  ? true
                  : evento.target.value === 'nao'
                    ? false
                    : undefined
            })}
            style={estiloEntradaPainel}
          >
            <option value="padrao">Padrão (só na etapa de Elaboração)</option>
            <option value="sim">Permite abrir o documento para edição</option>
            <option value="nao">Não permite (somente visualização)</option>
          </select>
          <div style={{ fontSize: '12px', marginTop: '4px' }}>
            Controla o botão “Abrir documento” (edição no Office online). Nas etapas sem permissão, o documento
            só pode ser pré-visualizado, sem edição — por exemplo, durante a aprovação.
          </div>
        </div>

        {
          config.statusDocumento === 'Vigente' && (
            <div style={{ marginTop: '10px', padding: '10px 12px', background: '#E7F6EC', border: '1px solid #107C10', borderRadius: '6px' }}>
              <div style={estiloRotuloPainel}>Publicação nesta etapa</div>
              <div style={{ fontSize: '12px', lineHeight: '17px', marginTop: '6px' }}>
                Ao chegar nesta etapa, a revisão é <strong>publicada</strong>: fica vigente e a anterior vira obsoleta.
                <strong> O retreinamento é decidido pelo fluxo</strong>: com retreinamento quando o documento passou
                por uma etapa opcional de treinamento (ex.: “Revisar Treinamento”) ou quando a resposta sobre
                retreinamento foi “Sim”; caso contrário, sem retreinamento. O número perde a letra (Rev.01B → Rev.01) e
                <strong> o fluxo desta revisão termina aqui</strong> — os botões desta etapa não são usados.
                Para revisar depois, use <strong>“Criar nova revisão”</strong> no documento (nasce Rev.02A, com o próprio fluxo).
              </div>
            </div>
          )
        }
      </div>

</>
)}

      {/* RESPONSÁVEIS */}
      {ver('responsaveis') && <fieldset style={estiloGrupo}>
        <legend style={estiloLegenda}>Responsáveis</legend>

        {
          config.responsaveis.length === 0 && (
            <div style={{ fontSize: '12.5px', color: COR_INDIGO, fontWeight: 600 }}>
              Defina pelo menos um responsável.
            </div>
          )
        }

        {
          config.responsaveis.map(
            (responsavel, indice) => (
              <div key={`resp-${indice}`} style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingBottom: '8px', borderBottom: `1px dashed ${COR_BORDA}` }}>
                <select
                  aria-label={`Tipo do responsável ${indice + 1}`}
                  value={responsavel.tipo}
                  disabled={!editavel}
                  onChange={evento => alterarResponsavel(indice, { tipo: evento.target.value as TipoResponsavelFluxo })}
                  style={estiloEntradaPainel}
                >
                  {
                    TIPOS_RESPONSAVEL.map(
                      item => <option key={item.valor} value={item.valor}>{item.rotulo}</option>
                    )
                  }
                  {
                    !TIPOS_RESPONSAVEL.some(item => item.valor === responsavel.tipo) && (
                      <option value={responsavel.tipo}>
                        {DESCRICAO_PADRAO_RESPONSAVEL[responsavel.tipo]} (não suportado — troque o tipo)
                      </option>
                    )
                  }
                </select>

                {
                  responsavel.tipo === 'area' && (
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <select
                        aria-label={`Área do responsável ${indice + 1}`}
                        value={responsavel.referenciaId || ''}
                        disabled={!editavel}
                        onChange={evento => {
                          const area = areas.find(item => item.id === evento.target.value);
                          alterarResponsavel(indice, {
                            referenciaId: area ? area.id : '',
                            referenciaNome: area ? area.nome : undefined
                          });
                        }}
                        style={{ ...estiloEntradaPainel, flex: '1 1 200px' }}
                      >
                        <option value="">Escolha a área...</option>
                        {
                          areas.map(
                            area => <option key={area.id} value={area.id}>{area.sigla ? `${area.sigla} — ` : ''}{area.nome}</option>
                          )
                        }
                      </select>
                      <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '12.5px' }}>
                        <input
                          type="checkbox"
                          checked={!!responsavel.somenteGestores}
                          disabled={!editavel}
                          onChange={evento => alterarResponsavel(indice, { somenteGestores: evento.target.checked })}
                        />
                        Somente gestores da área
                      </label>
                    </div>
                  )
                }

                {
                  (responsavel.tipo === 'cargoArea' || responsavel.tipo === 'nivelHierarquico') && (
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      {
                        responsavel.tipo === 'cargoArea'
                          ? (
                            <select
                              aria-label={`Cargo do responsável ${indice + 1}`}
                              value={responsavel.cargo || 'Head'}
                              disabled={!editavel}
                              onChange={evento => alterarResponsavel(indice, { cargo: evento.target.value })}
                              style={{ ...estiloEntradaPainel, flex: '1 1 140px' }}
                            >
                              {CARGOS_HIERARQUIA.map(cargo => <option key={cargo} value={cargo}>{cargo}</option>)}
                            </select>
                          )
                          : (
                            <select
                              aria-label={`Nível do responsável ${indice + 1}`}
                              value={String(responsavel.nivel !== undefined ? responsavel.nivel : 1)}
                              disabled={!editavel}
                              onChange={evento => alterarResponsavel(indice, { nivel: Number(evento.target.value) })}
                              style={{ ...estiloEntradaPainel, flex: '1 1 140px' }}
                            >
                              {NIVEIS_HIERARQUIA.map(nivel => <option key={nivel} value={String(nivel)}>{rotuloNivel(nivel)}</option>)}
                            </select>
                          )
                      }
                      <select
                        aria-label={`Área do responsável ${indice + 1}`}
                        value={responsavel.referenciaId || (responsavel.origemArea === 'autor' ? '__autor__' : '')}
                        disabled={!editavel}
                        onChange={evento => {
                          const valor = evento.target.value;
                          if (valor === '__autor__') {
                            alterarResponsavel(indice, { origemArea: 'autor', referenciaId: '', referenciaNome: undefined });
                            return;
                          }
                          const area = areas.find(item => item.id === valor);
                          alterarResponsavel(indice, {
                            origemArea: area ? undefined : 'documento',
                            referenciaId: area ? area.id : '',
                            referenciaNome: area ? area.nome : undefined
                          });
                        }}
                        style={{ ...estiloEntradaPainel, flex: '1 1 200px' }}
                      >
                        <option value="__autor__">Área de quem criou (automático)</option>
                        <option value="">Área do documento / planilha</option>
                        {
                          areas.map(
                            area => <option key={area.id} value={area.id}>{area.sigla ? `${area.sigla} — ` : ''}{area.nome}</option>
                          )
                        }
                      </select>
                      <div style={{ flexBasis: '100%', fontSize: '11.5px', color: '#64748B' }}>
                        {responsavel.tipo === 'cargoArea'
                          ? 'Quem tem este cargo na área (RH e Pessoas → Estrutura por área). Ex.: quem criou é de Processos → a pendência vai para o Head de Processos.'
                          : 'A cadeia da área sai dos cargos cadastrados (ex.: Coordenador → Head → Diretor). Se a área tiver menos níveis, vale o topo.'}
                      </div>
                    </div>
                  )
                }

                {
                  responsavel.tipo === 'definidoPorArea' && (
                    <div>
                      <select
                        aria-label={`Papel do responsável ${indice + 1}`}
                        value={responsavel.referenciaId === 'diretor' ? 'diretor' : 'preenchimento'}
                        disabled={!editavel}
                        onChange={evento => alterarResponsavel(indice, { referenciaId: evento.target.value })}
                        style={estiloEntradaPainel}
                      >
                        <option value="preenchimento">Responsável pelo preenchimento</option>
                        <option value="diretor">Diretor responsável</option>
                      </select>
                      <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '4px' }}>
                        A pessoa de cada área é escolhida em Planejamento orçamentário → Responsáveis.
                      </div>
                    </div>
                  )
                }

                {
                  responsavel.tipo === 'campoUsuario' && (
                    <div>
                      <select
                        aria-label={`Metadado do responsável ${indice + 1}`}
                        value={responsavel.referenciaId || ''}
                        disabled={!editavel}
                        onChange={evento => {
                          const campo = metadados.find(item => item.chave === evento.target.value);
                          alterarResponsavel(indice, {
                            referenciaId: campo ? campo.chave : '',
                            referenciaNome: campo ? campo.rotulo : undefined
                          });
                        }}
                        style={estiloEntradaPainel}
                      >
                        <option value="">Escolha o metadado do tipo Usuário...</option>
                        {
                          metadados
                            .filter(item => item.tipo === 'usuario')
                            .map(item => <option key={item.chave} value={item.chave}>{item.rotulo}</option>)
                        }
                      </select>
                      <div style={{ fontSize: '11.5px', color: '#5E6670', marginTop: '4px', lineHeight: 1.4 }}>
                        {
                          metadados.some(item => item.tipo === 'usuario')
                            ? 'A etapa vai para a pessoa escolhida nesse campo. Preencha o campo numa etapa ANTERIOR (de preferência como obrigatório); se estiver vazio, a etapa vai para o autor da revisão.'
                            : 'Nenhum metadado do tipo Usuário neste processo. Crie um na aba Metadados (tipo "Usuário (busca na plataforma)").'
                        }
                      </div>
                    </div>
                  )
                }

                {
                  responsavel.tipo === 'usuario' && (
                    <select
                      aria-label={`Usuário responsável ${indice + 1}`}
                      value={responsavel.referenciaId || ''}
                      disabled={!editavel}
                      onChange={evento => {
                        const usuario = usuarios.find(item => item.id === evento.target.value);
                        alterarResponsavel(indice, {
                          referenciaId: usuario ? usuario.id : '',
                          referenciaNome: usuario ? usuario.nome : undefined
                        });
                      }}
                      style={estiloEntradaPainel}
                    >
                      <option value="">Escolha o usuário...</option>
                      {
                        usuarios.map(
                          usuario => <option key={usuario.id} value={usuario.id}>{usuario.nome}{usuario.email ? ` (${usuario.email})` : ''}</option>
                        )
                      }
                    </select>
                  )
                }

                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    aria-label={`Descrição do responsável ${indice + 1}`}
                    value={responsavel.descricao}
                    disabled={!editavel}
                    onChange={evento => alterarResponsavel(indice, { descricao: evento.target.value })}
                    placeholder="Como aparece para os usuários"
                    style={estiloEntradaPainel}
                  />
                  {
                    editavel && (
                      <button
                        type="button"
                        aria-label={`Remover responsável ${indice + 1}`}
                        onClick={() => alterar({ responsaveis: config.responsaveis.filter((_item, posicao) => posicao !== indice) })}
                        style={estiloBotaoPequeno(false)}
                      >
                        ×
                      </button>
                    )
                  }
                </div>
              </div>
            )
          )
        }

        {
          editavel && (
            <div>
              <button
                type="button"
                onClick={() => {
                  const novo: IFluxoResponsavel = {
                    tipo: 'autorRevisao',
                    descricao: DESCRICAO_PADRAO_RESPONSAVEL.autorRevisao,
                    papelTeste: ''
                  };
                  novo.papelTeste = papelTesteDe(novo);
                  alterar({ responsaveis: [...config.responsaveis, novo] });
                }}
                style={estiloBotaoPequeno(false)}
              >
                + Responsável
              </button>
            </div>
          )
        }

        <div style={{ fontSize: '12px', lineHeight: '17px' }}>
          <strong>Hierarquia</strong>: o cargo (ex.: Head, Diretor) ou o nível da hierarquia da área de quem criou, do documento ou de uma área fixa — cadastrados em RH e Pessoas → Estrutura por área; a pendência vai automaticamente para a pessoa certa.{' '}
          <strong>Autor da revisão</strong>: quem criou a revisão (no primeiro cadastro, quem criou o documento).{' '}
          <strong>Gestor da área do documento</strong>: os Gestores da área do documento (Áreas e acessos).{' '}
          <strong>Área específica</strong>: membros (ou só gestores) da área escolhida.{' '}
          Qualquer um dos responsáveis pode executar a etapa; somente eles veem os botões.
        </div>
      </fieldset>}

      {/* AÇÕES */}
      {ver('acoes') && <fieldset style={estiloGrupo}>
        <legend style={estiloLegenda}>Botões (ações)</legend>

        {
          config.acoes.map(
            (acao, indice) => (
              <div key={`acao-${indice}`} style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingBottom: '8px', borderBottom: `1px dashed ${COR_BORDA}` }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    aria-label={`Texto do botão ${indice + 1}`}
                    value={acao.rotulo}
                    disabled={!editavel}
                    onChange={evento => alterarAcao(indice, { rotulo: evento.target.value })}
                    placeholder="Ex.: Aprovar"
                    style={estiloEntradaPainel}
                  />
                  {
                    editavel && config.acoes.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remover botão ${indice + 1}`}
                        onClick={() => alterar({ acoes: config.acoes.filter((_item, posicao) => posicao !== indice) })}
                        style={estiloBotaoPequeno(false)}
                      >
                        ×
                      </button>
                    )
                  }
                </div>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <label htmlFor={`acao-resultado-${indice}`} style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>Resultado</label>
                  <input
                    id={`acao-resultado-${indice}`}
                    type="text"
                    value={acao.resultado}
                    disabled={!editavel}
                    onChange={evento => alterarAcao(indice, { resultado: gerarChave(evento.target.value) })}
                    style={{ ...estiloEntradaPainel, minHeight: '30px', fontSize: '12.5px' }}
                  />
                </div>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '12.5px' }}>
                  <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <input
                      type="radio"
                      name="acao-principal"
                      checked={acao.principal}
                      disabled={!editavel}
                      onChange={() => alterarAcao(indice, { principal: true })}
                    />
                    Principal
                  </label>
                  <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={acao.exigeComentario}
                      disabled={!editavel}
                      onChange={evento => alterarAcao(indice, { exigeComentario: evento.target.checked })}
                    />
                    Exige comentário
                  </label>
                  <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={!!acao.dispensaCampos}
                      disabled={!editavel}
                      onChange={evento => alterarAcao(indice, { dispensaCampos: evento.target.checked || undefined })}
                    />
                    Não exige campos obrigatórios
                  </label>
                </div>
              </div>
            )
          )
        }

        {
          editavel && (
            <div>
              <button
                type="button"
                onClick={() => {
                  const resultados = config.acoes.map(item => item.resultado);
                  const resultado = gerarChave('nova ação', resultados);
                  alterar({
                    acoes: [
                      ...config.acoes,
                      {
                        chave: gerarChave(`acao ${resultado}`, config.acoes.map(item => item.chave)),
                        rotulo: 'Nova ação',
                        resultado,
                        principal: config.acoes.length === 0,
                        exigeComentario: false
                      }
                    ]
                  });
                }}
                style={estiloBotaoPequeno(false)}
              >
                + Botão
              </button>
            </div>
          )
        }

        <div style={{ fontSize: '12px', lineHeight: '17px' }}>
          Cada botão gera um <strong>resultado</strong>. Nas ligações que saem desta etapa
          (ou da decisão logo depois), escolha o resultado que leva a cada caminho.
        </div>
      </fieldset>}

      {/* METADADOS DA ATIVIDADE: só os campos que esta etapa exibe */}
      {ver('campos') && <fieldset style={estiloGrupo}>
        <legend style={estiloLegenda}>Metadados da atividade ({camposDaAtividade.length})</legend>

        <div style={{ fontSize: '12px', lineHeight: '17px' }}>
          Campos que esta etapa exibe, na ordem do processo. O modo vale <strong>só para esta atividade</strong>;
          “Não exibir” tira o campo daqui (ele volta para “Campos nesta etapa”, abaixo). Nome, tipo, opções e ajuda
          são editados nos metadados do processo.
          <br />
          <strong>Regra de exibição</strong> (“exibir só quando…”): é definida no campo, nos{' '}
          <strong>metadados do processo</strong> (botão “Metadados do processo” acima do desenho ou aba Metadados),
          e vale em todas as atividades que exibem o campo. Aqui fica só o modo.
        </div>

        {
          metadados.length === 0
            ? (
              <div style={{ fontSize: '12.5px' }}>
                O processo ainda não tem metadados. Cadastre-os em “Metadados do processo” (botão acima do desenho ou
                aba Metadados do processo).
              </div>
            )
            : camposDaAtividade.length === 0
              ? (
                <div style={{ fontSize: '12.5px' }}>
                  Esta etapa não exibe nenhum campo.{editavel ? ' Use “Campos nesta etapa”, abaixo, para adicionar.' : ''}
                </div>
              )
              : camposDaAtividade.map(linhaCampo)
        }
      </fieldset>}

      {/* CAMPOS NESTA ETAPA: incluir metadados do processo ainda não vinculados (recolhido) */}
      {ver('campos') && metadados.length > 0 && <fieldset style={estiloGrupo}>
        <legend style={estiloLegenda}>
          <button
            type="button"
            aria-expanded={camposAbertos}
            onClick={() => setCamposAbertos(!camposAbertos)}
            style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', font: 'inherit', color: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit' }}
          >
            {camposAbertos ? '▼' : '▶'} Campos nesta etapa ({camposDisponiveis.length} disponível(is))
          </button>
        </legend>

        {camposAbertos && (
          <>
            <div style={{ fontSize: '12px', lineHeight: '17px' }}>
              Metadados do processo que esta etapa ainda não exibe.
              {editavel ? ' Adicione e ajuste o modo em “Metadados da atividade”.' : ''}
            </div>
            <input
              type="search"
              aria-label="Buscar campo pelo nome"
              placeholder="Buscar pelo nome do campo..."
              value={buscaCampo}
              onChange={evento => setBuscaCampo(evento.target.value)}
              style={{ ...estiloEntradaPainel, minHeight: '32px', fontSize: '12.5px' }}
            />
            {camposDisponiveisFiltrados.length === 0 && (
              <div style={{ fontSize: '12.5px' }}>
                {camposDisponiveis.length === 0 ? 'Todos os campos do processo já estão nesta etapa.' : 'Nenhum campo com esse nome.'}
              </div>
            )}
            {camposDisponiveisFiltrados.map(metadado => (
              <div key={metadado.chave} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '13px' }}>
                  {metadado.rotulo} <span style={{ fontSize: '11.5px', opacity: 0.7 }}>({metadado.chave})</span>
                </span>
                {editavel && (
                  <button
                    type="button"
                    onClick={() => alterarModoCampo(metadado, 'editavel')}
                    style={estiloBotaoPequeno(false)}
                    aria-label={`Adicionar o campo ${metadado.rotulo} a esta etapa`}
                  >
                    + Adicionar
                  </button>
                )}
              </div>
            ))}
          </>
        )}
      </fieldset>}

      {ver('campos') && extraCampos}

      {/* CAMINHOS DE SAÍDA */}
      {ver('caminhos') && <fieldset style={estiloGrupo}>
        <legend style={estiloLegenda}>Para onde vai o documento</legend>
        <CaminhosSaida
          saidas={saidas}
          editavel={editavel}
          tipoOrigem="tarefaHumana"
          resultadosDisponiveis={resultadosDisponiveis}
          metadados={metadados}
          onAlterarSaida={onAlterarSaida}
          onDefinirPadrao={onDefinirPadraoSaida}
          onRenomearSaida={onRenomearSaida}
          onSelecionarSaida={onSelecionarSaida}
        />
      </fieldset>}
    </div>
  );
};

export default PainelPropriedadesFluxo;
