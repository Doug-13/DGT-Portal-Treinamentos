import * as React from 'react';

import {
  AnexosAmbienteService,
  segmentoSeguro
} from '../../services/ambientes/AnexosAmbienteService';

import {
  gravarValorArquivo,
  lerValorArquivo
} from '../../services/fluxo/valorArquivo';

// ============================================================
// CAMPO DO TIPO "ARQUIVO"
//
// Envia o arquivo para o SharePoint (pasta dos anexos do registro) e
// grava no campo o nome e o endereço (valorArquivo.ts). Trocar envia o
// novo arquivo; o anterior continua na pasta (aparece nos Anexos).
// ============================================================

export interface ICampoArquivoFluxoProps {
  id: string;
  rotulo: string;
  valor: string;
  desabilitado?: boolean;
  onAlterar: (valor: string) => void;
  // Onde salvar. Sem ele, o campo só mostra o arquivo já enviado.
  destino?: {
    servico: AnexosAmbienteService;
    pasta: string;
  };
}

const LIMITE_MB = 250;

const CampoArquivoFluxo: React.FC<ICampoArquivoFluxoProps> = (props) => {

  const entrada = React.useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = React.useState('');
  const [erro, setErro] = React.useState('');

  const atual = lerValorArquivo(props.valor);

  const escolher = async (arquivo: File | undefined): Promise<void> => {
    if (!arquivo || !props.destino) {
      return;
    }
    setErro('');
    if (arquivo.size > LIMITE_MB * 1048576) {
      setErro(`O arquivo tem mais de ${LIMITE_MB} MB.`);
      return;
    }
    setEnviando(`Enviando ${arquivo.name}...`);
    try {
      // Mesmo nome do arquivo atual do campo: substitui (o SharePoint
      // guarda a versão anterior). Nome diferente: não sobrescreve
      // outro anexo do registro.
      // O SharePoint recebe o nome sem caracteres proibidos.
      const nomeNoSharePoint = segmentoSeguro(arquivo.name) || 'arquivo';
      const substituir = !!atual && atual.nome.toLowerCase() === nomeNoSharePoint.toLowerCase();
      await props.destino.servico.enviar(props.destino.pasta, arquivo, substituir);
      const enviados = await props.destino.servico.listar(props.destino.pasta);
      const enviado =
        enviados.find(item => item.nome.toLowerCase() === nomeNoSharePoint.toLowerCase());
      if (!enviado) {
        throw new Error('O arquivo foi enviado, mas não apareceu na pasta. Recarregue a página.');
      }
      props.onAlterar(gravarValorArquivo({ nome: enviado.nome, caminho: enviado.caminho, url: enviado.url }));
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setEnviando('');
      if (entrada.current) {
        entrada.current.value = '';
      }
    }
  };

  const podeEnviar = !!props.destino && !props.desabilitado && !enviando;

  const botao: React.CSSProperties = {
    padding: '7px 12px',
    border: '1px solid #202A44',
    borderRadius: '8px',
    background: '#FFFFFF',
    color: '#202A44',
    fontSize: '12.5px',
    fontWeight: 700,
    cursor: 'pointer'
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
          padding: '8px 10px',
          border: '1px dashed #94A3B8',
          borderRadius: '8px',
          background: '#FFFFFF',
          minHeight: '40px'
        }}
      >
        {atual ? (
          <a
            href={atual.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir no SharePoint"
            style={{ flex: '1 1 160px', minWidth: 0, color: '#0B5CAB', fontWeight: 600, fontSize: '13.5px', overflowWrap: 'anywhere' }}
          >
            📄 {atual.nome}
          </a>
        ) : (
          <span style={{ flex: '1 1 160px', color: '#64748B', fontSize: '13px' }}>
            {enviando || (props.destino ? 'Nenhum arquivo enviado.' : '—')}
          </span>
        )}

        {props.destino && !props.desabilitado && (
          <>
            <input
              ref={entrada}
              id={props.id}
              type="file"
              aria-label={`Arquivo: ${props.rotulo}`}
              style={{ display: 'none' }}
              onChange={evento => { escolher(evento.target.files ? evento.target.files[0] : undefined).catch(() => undefined); }}
            />
            <button
              type="button"
              disabled={!podeEnviar}
              onClick={evento => { evento.preventDefault(); if (entrada.current) { entrada.current.click(); } }}
              style={{ ...botao, opacity: podeEnviar ? 1 : 0.6, cursor: podeEnviar ? 'pointer' : 'default' }}
            >
              {enviando ? 'Enviando...' : atual ? 'Trocar arquivo' : 'Anexar arquivo'}
            </button>
            {atual && !enviando && (
              <button
                type="button"
                onClick={evento => { evento.preventDefault(); props.onAlterar(''); }}
                title="Tira o arquivo do campo (ele continua na pasta de anexos)"
                style={{ ...botao, borderColor: '#CBD5E1', color: '#64748B' }}
              >
                Limpar
              </button>
            )}
          </>
        )}
      </div>

      {erro && (
        <div role="alert" style={{ marginTop: '4px', fontSize: '12px', color: '#B42318' }}>{erro}</div>
      )}

      {!props.destino && !props.desabilitado && (
        <div style={{ marginTop: '4px', fontSize: '12px', color: '#B54708' }}>
          Envio de arquivo indisponível nesta tela (sem biblioteca do SharePoint configurada).
        </div>
      )}
    </div>
  );
};

export default CampoArquivoFluxo;
