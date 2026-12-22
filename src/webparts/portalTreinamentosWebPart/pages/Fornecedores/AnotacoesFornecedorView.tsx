import * as React from 'react';

import {
  FornecedoresService
} from '../../services/fornecedores/FornecedoresService';

import {
  AVISO_ANOTACOES,
  IAnotacaoFornecedor,
  TipoAnotacao,
  podeAlterarAnotacao,
  textoReferencia,
  textoSemMarcaEdicao
} from '../../services/fornecedores/anotacoes';

import {
  Aviso,
  COR,
  Modal,
  Selo,
  ajuda,
  botao,
  campo,
  formatarDataHora,
  painel,
  rotulo
} from '../Kits/kitsComum';

// ============================================================
// FORNECEDORES — ANOTAÇÕES E REFERÊNCIAS (aba do detalhe)
//
// Notas datadas (texto livre) e referências comerciais (empresa,
// contato, observação), mais novas primeiro. Gravadas no histórico
// do fornecedor (ver services/fornecedores/anotacoes.ts). Editar e
// excluir: só o autor ou o administrador do módulo.
// ============================================================

type Editor =
  | { modo: 'nova'; tipo: TipoAnotacao }
  | { modo: 'editar'; anotacao: IAnotacaoFornecedor };

const AnotacaoModal: React.FC<{
  editor: Editor;
  fechar: () => void;
  salvar: (conteudo: string) => Promise<void>;
}> = ({ editor, fechar, salvar }) => {
  const tipo: TipoAnotacao = editor.modo === 'nova' ? editor.tipo : editor.anotacao.tipo;
  // Referência nova: campos separados; edição: texto já montado.
  const referenciaNova = editor.modo === 'nova' && tipo === 'Referência';
  const [textoLivre, setTextoLivre] = React.useState(editor.modo === 'editar' ? textoSemMarcaEdicao(editor.anotacao.texto) : '');
  const [empresa, setEmpresa] = React.useState('');
  const [contato, setContato] = React.useState('');
  const [observacao, setObservacao] = React.useState('');
  const [gravando, setGravando] = React.useState(false);
  const [erro, setErro] = React.useState('');

  const confirmar = async (): Promise<void> => {
    if (referenciaNova && !empresa.trim()) {
      setErro('Informe a empresa da referência.');
      return;
    }
    setGravando(true);
    setErro('');
    try {
      await salvar(referenciaNova ? textoReferencia({ empresa, contato, observacao }) : textoLivre);
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      setGravando(false);
    }
  };

  return (
    <Modal
      titulo={editor.modo === 'nova' ? (tipo === 'Referência' ? 'Nova referência comercial' : 'Nova anotação') : `Editar ${tipo.toLowerCase()}`}
      subtitulo={AVISO_ANOTACOES}
      aoFechar={() => { if (!gravando) { fechar(); } }}
      largura={620}
      rodape={(
        <>
          <button type="button" style={botao('secundario', gravando)} disabled={gravando} onClick={fechar}>Cancelar</button>
          <button type="button" style={botao('principal', gravando)} disabled={gravando} onClick={() => { confirmar().catch(() => undefined); }}>
            {gravando ? 'Salvando…' : 'Salvar'}
          </button>
        </>
      )}
    >
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      {referenciaNova ? (
        <div style={{ display: 'grid', gap: '10px' }}>
          <div>
            <label style={rotulo} htmlFor="ref-empresa">Empresa</label>
            <input id="ref-empresa" style={campo} value={empresa} maxLength={200} onChange={e => setEmpresa(e.target.value)} />
          </div>
          <div>
            <label style={rotulo} htmlFor="ref-contato">Contato</label>
            <input id="ref-contato" style={campo} value={contato} maxLength={200} onChange={e => setContato(e.target.value)}
              placeholder="Nome e cargo, e-mail ou telefone comercial" />
          </div>
          <div>
            <label style={rotulo} htmlFor="ref-obs">Observação</label>
            <textarea id="ref-obs" style={{ ...campo, minHeight: '80px' }} value={observacao} maxLength={2000} onChange={e => setObservacao(e.target.value)} />
          </div>
        </div>
      ) : (
        <div>
          <label style={rotulo} htmlFor="anot-texto">Texto</label>
          <textarea id="anot-texto" style={{ ...campo, minHeight: '120px' }} value={textoLivre} maxLength={3500} onChange={e => setTextoLivre(e.target.value)} />
          {editor.modo === 'editar' && <div style={ajuda}>A data e o autor originais ficam; o texto ganha a marca &quot;(editada em … por …)&quot;.</div>}
        </div>
      )}
    </Modal>
  );
};

const AnotacoesFornecedorView: React.FC<{
  servico: FornecedoresService;
  fornecedorId: string;
  usuarioNome: string;
  administra: boolean;
  // Avisa o detalhe para recarregar o histórico (edição e exclusão viram linha lá).
  aoAlterar: () => void;
}> = ({ servico, fornecedorId, usuarioNome, administra, aoAlterar }) => {

  const [anotacoes, setAnotacoes] = React.useState<IAnotacaoFornecedor[] | undefined>(undefined);
  const [editor, setEditor] = React.useState<Editor | undefined>(undefined);
  const [excluindo, setExcluindo] = React.useState('');
  const [erro, setErro] = React.useState('');
  const [aviso, setAviso] = React.useState('');

  const carregar = React.useCallback(async (): Promise<void> => {
    setErro('');
    try {
      setAnotacoes(await servico.listarAnotacoes(fornecedorId));
    } catch (e) {
      setErro(String((e as Error)?.message || e));
      setAnotacoes([]);
    }
  }, [servico, fornecedorId]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  const excluir = async (a: IAnotacaoFornecedor): Promise<void> => {
    if (!window.confirm(`Excluir esta ${a.tipo.toLowerCase()} da lista? O registro continua no histórico do fornecedor.`)) {
      return;
    }
    setExcluindo(a.id);
    setErro('');
    setAviso('');
    try {
      await servico.excluirAnotacao(fornecedorId, a, usuarioNome, administra);
      setAviso(`${a.tipo} excluída da lista.`);
      aoAlterar();
      await carregar();
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setExcluindo('');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '10px' }}>
        <button type="button" style={botao('principal')} onClick={() => setEditor({ modo: 'nova', tipo: 'Anotação' })}>Nova anotação</button>
        <button type="button" style={botao('secundario')} onClick={() => setEditor({ modo: 'nova', tipo: 'Referência' })}>Nova referência comercial</button>
      </div>
      <Aviso tipo="info">{AVISO_ANOTACOES} Editar e excluir: só quem escreveu ou o administrador do módulo.</Aviso>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      {!anotacoes && !erro && <div style={{ padding: '20px', color: COR.texto2 }}>Carregando anotações…</div>}
      {anotacoes && anotacoes.length === 0 && !erro && <Aviso tipo="info">Nenhuma anotação ou referência.</Aviso>}
      {anotacoes && anotacoes.length > 0 && (
        <div style={{ display: 'grid', gap: '8px' }}>
          {anotacoes.map(a => {
            const pode = podeAlterarAnotacao(a, usuarioNome, administra);
            return (
              <div key={a.id} style={{ ...painel, padding: '10px 14px' }}>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'baseline' }}>
                  <Selo tom={a.tipo === 'Referência' ? 'azul' : 'cinza'}>{a.tipo}</Selo>
                  <span style={{ fontSize: '12.5px', color: COR.texto2 }}>{formatarDataHora(a.quando)} · {a.autor || '—'}</span>
                  {pode && (
                    <span style={{ marginLeft: 'auto', display: 'flex', gap: '6px' }}>
                      <button type="button" style={botao('discreto')} onClick={() => setEditor({ modo: 'editar', anotacao: a })}>Editar</button>
                      <button type="button" style={botao('discreto', excluindo === a.id)} disabled={excluindo === a.id}
                        onClick={() => { excluir(a).catch(() => undefined); }}>
                        {excluindo === a.id ? 'Excluindo…' : 'Excluir'}
                      </button>
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '13.5px', marginTop: '4px', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{a.texto}</div>
              </div>
            );
          })}
        </div>
      )}

      {editor && (
        <AnotacaoModal
          editor={editor}
          fechar={() => setEditor(undefined)}
          salvar={async conteudo => {
            if (editor.modo === 'nova') {
              await servico.criarAnotacao(fornecedorId, editor.tipo, conteudo, usuarioNome);
              setAviso(`${editor.tipo} registrada.`);
            } else {
              await servico.editarAnotacao(fornecedorId, editor.anotacao, conteudo, usuarioNome, administra);
              setAviso(`${editor.anotacao.tipo} editada.`);
              aoAlterar();
            }
            setEditor(undefined);
            await carregar();
          }}
        />
      )}
    </div>
  );
};

export default AnotacoesFornecedorView;
