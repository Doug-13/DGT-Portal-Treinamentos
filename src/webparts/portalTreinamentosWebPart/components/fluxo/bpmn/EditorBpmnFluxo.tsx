import * as React from 'react';

import {
  IBpmnSnapshot
} from '../../../services/fluxo/bpmn/bpmnConversao';

import {
  carregarEditorBpmn,
  IElementoSelecionadoBpmn,
  IModelerFluxo
} from './IModelerFluxo';

// ============================================================
// EDITOR VISUAL DO FLUXO (BPMN)
//
// Arrastar etapas, decisões, início e fim; ligar elementos;
// renomear com duplo clique. A configuração de cada elemento é
// feita no painel ao lado (fora deste componente).
//
// Para recarregar outro desenho, troque a "key" do componente.
// ============================================================

export interface IEditorBpmnFluxoRef {
  obterSnapshot(): IBpmnSnapshot | undefined;
  exportarXml(): Promise<string>;
  renomear(id: string, nome: string): void;
  marcarMultiplo(id: string, ativo: boolean): void;
  selecionar(id: string): void;
  elemento(id: string): IElementoSelecionadoBpmn | undefined;
}

export interface IEditorBpmnFluxoProps {
  xmlInicial: string;

  // Altura do desenho (px ou CSS). Padrão: quase a tela toda.
  altura?: number | string;
  onSelecionar: (elemento: IElementoSelecionadoBpmn | undefined) => void;
  onAlterado: () => void;

  // Duplo clique ou "⚙ Configurar" no menu do elemento.
  onConfigurar: (elemento: IElementoSelecionadoBpmn) => void;
}

const COR_AZUL = '#202A44';
const COR_INDIGO = '#485CC7';
const COR_BORDA = '#D9D9D6';

const estiloBotaoFerramenta: React.CSSProperties = {
  minHeight: '36px',
  minWidth: '36px',
  padding: '0 10px',
  border: `1px solid ${COR_BORDA}`,
  borderRadius: '6px',
  background: '#FFFFFF',
  color: COR_AZUL,
  fontWeight: 700,
  fontSize: '13px',
  cursor: 'pointer'
};

const EditorBpmnFluxo = React.forwardRef<IEditorBpmnFluxoRef, IEditorBpmnFluxoProps>(
  (
    {
      xmlInicial,
      altura = 'max(560px, calc(100vh - 230px))',
      onSelecionar,
      onAlterado,
      onConfigurar
    },
    ref
  ) => {

    const containerRef =
      React.useRef<HTMLDivElement>(null);

    const modelerRef =
      React.useRef<IModelerFluxo | undefined>(undefined);

    // Guarda os callbacks mais recentes sem recriar o editor.
    const callbacksRef =
      React.useRef({ onSelecionar, onAlterado, onConfigurar });

    callbacksRef.current = { onSelecionar, onAlterado, onConfigurar };

    const [carregando, setCarregando] =
      React.useState<boolean>(true);

    const [erro, setErro] =
      React.useState<string>('');

    const [detalheErro, setDetalheErro] =
      React.useState<string>('');

    const [tentativa, setTentativa] =
      React.useState<number>(0);

    React.useEffect(
      () => {

        let cancelado = false;

        let etapa = 'carregar o editor';

        setCarregando(true);
        setErro('');
        setDetalheErro('');

        const iniciar = async (): Promise<void> => {

          try {

            const criar =
              await carregarEditorBpmn();

            if (cancelado || !containerRef.current) {
              return;
            }

            etapa = 'iniciar o editor';

            const modeler =
              criar(containerRef.current);

            modelerRef.current = modeler;

            modeler.aoSelecionar(
              elemento => callbacksRef.current.onSelecionar(elemento)
            );

            modeler.aoAlterar(
              () => callbacksRef.current.onAlterado()
            );

            modeler.aoConfigurar(
              elemento => callbacksRef.current.onConfigurar(elemento)
            );

            etapa = 'abrir o desenho do fluxo';

            await modeler.importar(xmlInicial);

          } catch (error) {

            console.error('[Editor de fluxo] Falha ao ' + etapa, error);

            if (!cancelado) {

              const falha =
                error as { name?: string; message?: string };

              setErro(`Não foi possível ${etapa}.`);

              setDetalheErro(
                [
                  falha && falha.name ? falha.name : 'Erro',
                  falha && falha.message ? falha.message : String(error)
                ].join(' · ')
              );
            }

          } finally {
            if (!cancelado) {
              setCarregando(false);
            }
          }
        };

        iniciar()
          .catch(
            (error: unknown) => console.error(error)
          );

        return () => {
          cancelado = true;

          if (modelerRef.current) {
            modelerRef.current.destruir();
            modelerRef.current = undefined;
          }
        };
      },
      [tentativa]
    );

    React.useImperativeHandle(
      ref,
      () => ({
        obterSnapshot: () =>
          modelerRef.current
            ? modelerRef.current.snapshot()
            : undefined,

        exportarXml: () =>
          modelerRef.current
            ? modelerRef.current.exportarXml()
            : Promise.resolve(''),

        renomear: (id: string, nome: string) => {
          if (modelerRef.current) {
            modelerRef.current.renomear(id, nome);
          }
        },

        marcarMultiplo: (id: string, ativo: boolean) => {
          if (modelerRef.current) {
            modelerRef.current.marcarMultiplo(id, ativo);
          }
        },

        selecionar: (id: string) => {
          if (modelerRef.current) {
            modelerRef.current.selecionar(id);
          }
        },

        elemento: (id: string) =>
          modelerRef.current
            ? modelerRef.current.elemento(id)
            : undefined
      }),
      []
    );

    const ferramenta = (
      rotulo: string,
      titulo: string,
      acao: (modeler: IModelerFluxo) => void
    ): React.ReactElement => (
      <button
        type="button"
        title={titulo}
        aria-label={titulo}
        disabled={carregando || !!erro}
        onClick={() => {
          if (modelerRef.current) {
            acao(modelerRef.current);
          }
        }}
        style={estiloBotaoFerramenta}
      >
        {rotulo}
      </button>
    );

    return (
      <div style={{ border: `1px solid ${COR_BORDA}`, borderRadius: '8px', overflow: 'hidden', background: '#FFFFFF' }}>

        <div
          style={{
            display: 'flex',
            gap: '6px',
            flexWrap: 'wrap',
            alignItems: 'center',
            padding: '8px 10px',
            borderBottom: `1px solid ${COR_BORDA}`,
            background: '#F2F2F2'
          }}
        >
          {ferramenta('↶', 'Desfazer', modeler => modeler.desfazer())}
          {ferramenta('↷', 'Refazer', modeler => modeler.refazer())}
          {ferramenta('+', 'Aproximar', modeler => modeler.aproximar(1))}
          {ferramenta('−', 'Afastar', modeler => modeler.aproximar(-1))}
          {ferramenta('Ajustar', 'Ajustar o desenho na tela', modeler => modeler.ajustarNaTela())}

          <span style={{ marginLeft: 'auto', fontSize: '12.5px', color: COR_AZUL }}>
            Arraste os elementos da paleta à esquerda para o desenho
          </span>
        </div>

        <div style={{ position: 'relative', height: typeof altura === 'number' ? `${altura}px` : altura }}>

          <div
            ref={containerRef}
            style={{ position: 'absolute', inset: 0 }}
          />

          {
            carregando && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(255,255,255,.85)',
                  color: COR_AZUL,
                  fontWeight: 600
                }}
              >
                Carregando editor visual...
              </div>
            )
          }

          {
            erro && (
              <div
                role="alert"
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'column',
                  gap: '10px',
                  padding: '24px',
                  textAlign: 'center',
                  color: COR_INDIGO,
                  fontWeight: 600,
                  background: '#FFFFFF'
                }}
              >
                <div>{erro}</div>
                {
                  detalheErro && (
                    <div
                      style={{
                        maxWidth: '720px',
                        fontWeight: 400,
                        fontSize: '12.5px',
                        color: COR_AZUL,
                        wordBreak: 'break-all',
                        userSelect: 'text'
                      }}
                    >
                      {detalheErro}
                    </div>
                  )
                }
                <button
                  type="button"
                  onClick={() => setTentativa(valor => valor + 1)}
                  style={{ ...estiloBotaoFerramenta, border: `2px solid ${COR_AZUL}` }}
                >
                  Tentar novamente
                </button>
              </div>
            )
          }
        </div>
      </div>
    );
  }
);

EditorBpmnFluxo.displayName = 'EditorBpmnFluxo';

export default EditorBpmnFluxo;
