import {
  ehFlag,
  ehSimNao,
  valorFlag
} from '../../services/fluxo/tipoFlag';

import * as React from 'react';

import {
  IColunaTabela,
  ModoColunaEtapa
} from '../../models/Fluxo';

import {
  aplicarCalculos,
  colunasVisiveis,
  descreverCalculo,
  formatarCelula,
  formatarTotalColuna,
  temLinhaTotal,
  gravarLinhasTabela,
  LinhaTabela,
  lerLinhasTabela,
  linhasPreenchidas
} from '../../services/fluxo/valoresTabela';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  IValorUsuario
} from '../../services/fluxo/valorUsuario';

import {
  lerValorArquivo
} from '../../services/fluxo/valorArquivo';

import CampoUsuarioFluxo from './CampoUsuarioFluxo';
import CampoDocumentoFluxo from './CampoDocumentoFluxo';
import CampoAreaFluxo from './CampoAreaFluxo';
import CampoArquivoFluxo, {
  ICampoArquivoFluxoProps
} from './CampoArquivoFluxo';

// ============================================================
// CAMPO DO TIPO TABELA (preenchimento e leitura)
//
// Cada linha tem as colunas definidas no metadado do processo.
// O valor sai como texto JSON (lista de linhas).
// ============================================================

export interface ITabelaCampoFluxoProps {
  id: string;
  rotulo: string;
  colunas: IColunaTabela[];
  valor: string;
  somenteLeitura?: boolean;
  desabilitado?: boolean;
  onAlterar?: (valor: string) => void;

  // Colunas de Usuário, Documento e Área consultam a plataforma.
  dataverseService?: DataverseService;

  // Lista de usuários já carregada pela tela (opcional).
  usuarios?: IValorUsuario[];

  // Documento em revisão (não pode referenciar a si mesmo).
  documentoAtualId?: string;

  onAbrirDocumento?: (documentoId: string) => void;

  // Como cada coluna aparece NESTA etapa (IFluxoCampo.modoColunas):
  // 'oculta' não aparece; 'leitura' aparece sem poder ser alterada.
  // Valores de colunas ocultas são mantidos ao editar as linhas.
  modoColunas?: Record<string, ModoColunaEtapa>;

  // Colunas do tipo Arquivo: onde salvar no SharePoint. Sem ele, a
  // coluna só mostra o arquivo já enviado.
  destinoArquivos?: ICampoArquivoFluxoProps['destino'];
}

const COR_AZUL = '#202A44';
const COR_BORDA = '#D9D9D6';

const estiloCelula: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  minHeight: '34px',
  border: `1px solid ${COR_BORDA}`,
  borderRadius: '4px',
  padding: '4px 6px',
  fontFamily: 'inherit',
  fontSize: '13px',
  color: COR_AZUL,
  background: '#FFFFFF'
};

const estiloCabecalho: React.CSSProperties = {
  textAlign: 'left',
  padding: '6px 8px',
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '.06em',
  textTransform: 'uppercase',
  background: '#EDF0F5',
  borderBottom: `1px solid ${COR_BORDA}`,
  whiteSpace: 'nowrap'
};

// Texto colado de planilha → linhas da tabela. Números aceitam
// "1.234,56"; datas aceitam dd/mm/aaaa. Pula a 1ª linha se for o
// cabeçalho (mesmos rótulos das colunas).
export const linhasColadas = (
  texto: string,
  colunas: IColunaTabela[]
): { linhas: LinhaTabela[]; erro?: string } => {
  const brutas = (texto || '').replace(/\r/g, '').split('\n').filter(linha => linha.trim().length > 0);
  if (brutas.length === 0) {
    return { linhas: [], erro: 'Cole ao menos uma linha.' };
  }
  const separar = (linha: string): string[] => (linha.indexOf('\t') >= 0 ? linha.split('\t') : linha.split(';')).map(item => item.trim());
  const normal = (valor: string): string => valor.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\*/g, '').trim();
  const primeira = separar(brutas[0]);
  const ehCabecalho = primeira.length > 0 && colunas.every((coluna, indice) => normal(primeira[indice] || '') === normal(coluna.rotulo));
  const linhas: LinhaTabela[] = [];
  const erros: string[] = [];
  (ehCabecalho ? brutas.slice(1) : brutas).forEach((bruta, posicao) => {
    const partes = separar(bruta);
    const linha: LinhaTabela = {};
    colunas.forEach((coluna, indice) => {
      let valor = partes[indice] || '';
      if (valor && coluna.tipo === 'numero') {
        const numero = Number((valor.indexOf(',') >= 0 ? valor.replace(/\./g, '').replace(',', '.') : valor).replace(/\s|R\$/g, ''));
        if (!isFinite(numero)) {
          erros.push(`Linha ${posicao + 1}: "${valor}" não é um número (${coluna.rotulo}).`);
        } else {
          valor = String(numero);
        }
      }
      if (valor && coluna.tipo === 'data') {
        const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
        valor = br ? `${br[3]}-${br[2]}-${br[1]}` : valor;
      }
      if (valor && ehSimNao(coluna.tipo)) {
        valor = /^(s|sim|yes|true|1)$/i.test(valor) ? 'sim' : /^(n|nao|não|no|false|0)$/i.test(valor) ? 'nao' : valor;
      }
      if (valor) {
        linha[coluna.chave] = valor;
      }
    });
    if (Object.keys(linha).length > 0) {
      linhas.push(linha);
    }
  });
  return erros.length > 0 ? { linhas: [], erro: erros.slice(0, 5).join(' ') } : { linhas };
};

// Valor de uma célula para leitura: arquivo vira link, o resto é texto.
const valorLeitura = (
  coluna: IColunaTabela,
  valor: string
): React.ReactNode => {
  const arquivo = coluna.tipo === 'arquivo' ? lerValorArquivo(valor) : undefined;
  return arquivo && arquivo.url
    ? (
      <a
        href={arquivo.url}
        target="_blank"
        rel="noopener noreferrer"
        title="Abrir no SharePoint"
        style={{ color: '#0B5CAB', fontWeight: 600, overflowWrap: 'anywhere' }}
      >
        📄 {arquivo.nome}
      </a>
    )
    : (formatarCelula(coluna, valor) || '—');
};

// Linha "Total" no fim da tabela (colunas com total marcado).
const LinhaTotal: React.FC<{
  colunas: IColunaTabela[];
  linhas: LinhaTabela[];
  colunaAcoes: boolean;
}> = ({ colunas, linhas, colunaAcoes }) => (
  <tfoot>
    <tr style={{ background: '#F2F6FA' }}>
      <td style={{ padding: '6px 8px', fontWeight: 700, color: COR_AZUL, borderTop: `2px solid ${COR_AZUL}` }}>Σ</td>
      {colunas.map((coluna, indice) => {
        const total = formatarTotalColuna(coluna, linhas);
        return (
          <td
            key={coluna.chave}
            aria-label={total ? `Total de ${coluna.rotulo}` : undefined}
            style={{ padding: '6px 8px', fontWeight: 700, color: COR_AZUL, borderTop: `2px solid ${COR_AZUL}`, whiteSpace: 'nowrap' }}
          >
            {total || (indice === 0 ? 'Total' : '')}
          </td>
        );
      })}
      {colunaAcoes && <td style={{ borderTop: `2px solid ${COR_AZUL}` }} />}
    </tr>
  </tfoot>
);

const TabelaCampoFluxo: React.FC<ITabelaCampoFluxoProps> = ({
  id,
  rotulo,
  colunas: todasColunas,
  valor,
  somenteLeitura = false,
  desabilitado = false,
  onAlterar,
  dataverseService,
  usuarios,
  documentoAtualId,
  onAbrirDocumento,
  modoColunas,
  destinoArquivos
}) => {

  // Colunas que esta etapa mostra (as ocultas não entram em lugar
  // nenhum da tela; os valores delas seguem nas linhas).
  const colunas =
    colunasVisiveis(todasColunas, modoColunas);

  const soLeitura = (
    coluna: IColunaTabela
  ): boolean =>
    !!modoColunas && modoColunas[coluna.chave] === 'leitura';

  // Colunas calculadas: refeitas a cada leitura e a cada alteração
  // (o valor gravado já sai com o resultado).
  const linhas =
    aplicarCalculos(lerLinhasTabela(valor), todasColunas);

  const alterarLinhas = (
    novas: LinhaTabela[]
  ): void => {
    if (onAlterar) {
      onAlterar(gravarLinhasTabela(aplicarCalculos(novas, todasColunas)));
    }
  };

  // O envio de um arquivo demora: quando termina, a linha é gravada
  // sobre o valor ATUAL da tabela (e não sobre o de quando o envio
  // começou), para não desfazer o que foi digitado nesse meio-tempo.
  const valorAtual = React.useRef(valor);
  valorAtual.current = valor;
  const alterarAtual = React.useRef(onAlterar);
  alterarAtual.current = onAlterar;

  const gravarArquivoNaLinha = (
    indice: number,
    chave: string,
    novo: string
  ): void => {
    const atuais = lerLinhasTabela(valorAtual.current);
    if (!alterarAtual.current || indice >= atuais.length) {
      return;
    }
    const gravado =
      gravarLinhasTabela(aplicarCalculos(
        atuais.map((item, posicao) => posicao === indice ? { ...item, [chave]: novo } : item),
        todasColunas
      ));
    valorAtual.current = gravado;
    alterarAtual.current(gravado);
  };

  // Envios em andamento: enquanto houver, as linhas não podem ser
  // removidas (o arquivo cairia na linha errada).
  const [envios, setEnvios] = React.useState(0);

  // Colar do Excel: linhas copiadas de uma planilha (colunas separadas
  // por tabulação; também aceita ";"), na ordem das colunas simples.
  const [colando, setColando] = React.useState(false);
  const [textoColado, setTextoColado] = React.useState('');
  const [erroColado, setErroColado] = React.useState('');

  const colunasColaveis =
    colunas.filter(coluna => !soLeitura(coluna) && ['texto', 'textoLongo', 'numero', 'data', 'lista', 'simNao', 'flag'].indexOf(coluna.tipo) >= 0);

  const incluirColadas = (): void => {
    const resultado = linhasColadas(textoColado, colunasColaveis);
    if (resultado.erro) {
      setErroColado(resultado.erro);
      return;
    }
    alterarLinhas(linhas.filter(linha => Object.keys(linha).some(chave => String(linha[chave] || '').trim())).concat(resultado.linhas));
    setColando(false);
    setTextoColado('');
    setErroColado('');
  };

  // ----------------------------------------------------------
  // Leitura
  // ----------------------------------------------------------

  if (somenteLeitura) {

    const preenchidas =
      linhasPreenchidas(linhas);

    if (preenchidas.length === 0) {
      return <div style={{ fontSize: '13.5px' }}>—</div>;
    }

    return (
      <div style={{ overflowX: 'auto' }}>
        <table
          aria-label={rotulo}
          style={{ borderCollapse: 'collapse', width: '100%', fontSize: '13px', background: '#FFFFFF', border: `1px solid ${COR_BORDA}` }}
        >
          <thead>
            <tr>
              <th style={{ ...estiloCabecalho, width: '32px' }}>#</th>
              {colunas.map(coluna => <th key={coluna.chave} style={estiloCabecalho}>{coluna.rotulo}</th>)}
            </tr>
          </thead>
          <tbody>
            {
              preenchidas.map(
                (linha, indice) => (
                  <tr key={`l-${indice}`}>
                    <td style={{ padding: '6px 8px', borderBottom: `1px solid ${COR_BORDA}` }}>{indice + 1}</td>
                    {
                      colunas.map(
                        coluna => (
                          <td key={coluna.chave} style={{ padding: '6px 8px', borderBottom: `1px solid ${COR_BORDA}` }}>
                            {valorLeitura(coluna, linha[coluna.chave] || '')}
                          </td>
                        )
                      )
                    }
                  </tr>
                )
              )
            }
          </tbody>
          {temLinhaTotal(colunas) && <LinhaTotal colunas={colunas} linhas={preenchidas} colunaAcoes={false} />}
        </table>
      </div>
    );
  }

  // ----------------------------------------------------------
  // Preenchimento
  // ----------------------------------------------------------

  const celula = (
    coluna: IColunaTabela,
    linha: LinhaTabela,
    indice: number
  ): React.ReactElement => {

    const atual =
      linha[coluna.chave] || '';

    const alterar = (
      novo: string
    ): void => {
      alterarLinhas(
        linhas.map(
          (item, posicao) => posicao === indice ? { ...item, [coluna.chave]: novo } : item
        )
      );
    };

    const rotuloCelula =
      `${coluna.rotulo}, linha ${indice + 1}`;

    // Coluna só de leitura nesta etapa (ou calculada): mostra o valor, sem campo.
    if (soLeitura(coluna) || coluna.tipo === 'calculado') {
      return (
        <div
          aria-label={rotuloCelula}
          style={{ padding: '6px 4px', fontSize: '13px', color: COR_AZUL, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
        >
          {valorLeitura(coluna, atual)}
        </div>
      );
    }

    const idCelula =
      `${id}-${coluna.chave}-${indice}`;

    if (coluna.tipo === 'usuario') {
      return (
        <CampoUsuarioFluxo
          id={idCelula}
          valor={atual}
          desabilitado={desabilitado}
          dataverseService={dataverseService}
          usuarios={usuarios}
          placeholder="🔍 Buscar usuário..."
          listaFlutuante={true}
          onAlterar={alterar}
        />
      );
    }

    if (coluna.tipo === 'documento' || coluna.tipo === 'documentos') {
      return (
        <CampoDocumentoFluxo
          id={idCelula}
          valor={atual}
          multiplo={coluna.tipo === 'documentos'}
          desabilitado={desabilitado}
          dataverseService={dataverseService}
          documentoAtualId={documentoAtualId}
          tiposPermitidos={coluna.opcoes}
          onAbrirDocumento={onAbrirDocumento}
          onAlterar={alterar}
        />
      );
    }

    if (coluna.tipo === 'arquivo') {
      return (
        <CampoArquivoFluxo
          id={idCelula}
          rotulo={rotuloCelula}
          valor={atual}
          desabilitado={desabilitado}
          destino={destinoArquivos}
          compacto={true}
          onEnviando={enviando => setEnvios(quantidade => Math.max(0, quantidade + (enviando ? 1 : -1)))}
          onAlterar={novo => gravarArquivoNaLinha(indice, coluna.chave, novo)}
        />
      );
    }

    if (coluna.tipo === 'area') {
      return (
        <CampoAreaFluxo
          id={idCelula}
          valor={atual}
          desabilitado={desabilitado}
          dataverseService={dataverseService}
          rotuloAcessivel={rotuloCelula}
          estilo={estiloCelula}
          onAlterar={alterar}
        />
      );
    }

    if (coluna.tipo === 'textoLongo') {
      return (
        <textarea
          aria-label={rotuloCelula}
          rows={2}
          value={atual}
          disabled={desabilitado}
          onChange={evento => alterar(evento.target.value)}
          style={{ ...estiloCelula, resize: 'vertical', minHeight: '52px' }}
        />
      );
    }

    if (ehFlag(coluna.tipo)) {
      return (
        <input
          type="checkbox"
          aria-label={rotuloCelula}
          checked={valorFlag(atual) === 'sim'}
          disabled={desabilitado}
          onChange={evento => alterar(evento.target.checked ? 'sim' : 'nao')}
          style={{ width: '18px', height: '18px', margin: '6px auto', display: 'block', cursor: desabilitado ? 'default' : 'pointer' }}
        />
      );
    }

    if (ehSimNao(coluna.tipo) || coluna.tipo === 'lista') {
      return (
        <select
          aria-label={rotuloCelula}
          value={atual}
          disabled={desabilitado}
          onChange={evento => alterar(evento.target.value)}
          style={estiloCelula}
        >
          <option value="">—</option>
          {
            ehSimNao(coluna.tipo)
              ? [
                <option key="sim" value="sim">Sim</option>,
                <option key="nao" value="nao">Não</option>
              ]
              : (coluna.opcoes || []).map(
                opcao => <option key={opcao} value={opcao}>{opcao}</option>
              )
          }
        </select>
      );
    }

    return (
      <input
        aria-label={rotuloCelula}
        type={coluna.tipo === 'numero' ? 'number' : coluna.tipo === 'data' ? 'date' : 'text'}
        value={atual}
        disabled={desabilitado}
        onChange={evento => alterar(evento.target.value)}
        style={estiloCelula}
      />
    );
  };

  return (
    <div id={id} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ overflowX: 'auto' }}>
        <table
          aria-label={rotulo}
          style={{
            borderCollapse: 'collapse',
            width: '100%',
            minWidth: `${Math.max(
              320,
              colunas.reduce(
                (soma, coluna) =>
                  soma + (coluna.tipo === 'documento' || coluna.tipo === 'documentos' || coluna.tipo === 'usuario' || coluna.tipo === 'arquivo' ? 280 : coluna.tipo === 'textoLongo' ? 220 : 140),
                80
              )
            )}px`,
            fontSize: '13px'
          }}
        >
          <thead>
            <tr>
              <th style={{ ...estiloCabecalho, width: '32px' }}>#</th>
              {
                colunas.map(
                  coluna => (
                    <th key={coluna.chave} style={estiloCabecalho} title={coluna.tipo === 'calculado' ? `Calculado: ${descreverCalculo(coluna, todasColunas)}` : undefined}>
                      {coluna.rotulo}{coluna.obrigatoria && !soLeitura(coluna) && coluna.tipo !== 'calculado' ? ' *' : ''}
                    </th>
                  )
                )
              }
              <th style={{ ...estiloCabecalho, width: '40px' }} aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {
              linhas.length === 0 && (
                <tr>
                  <td colSpan={colunas.length + 2} style={{ padding: '10px 8px', fontSize: '13px', borderBottom: `1px solid ${COR_BORDA}` }}>
                    Nenhuma linha. Clique em “+ Linha”.
                  </td>
                </tr>
              )
            }
            {
              linhas.map(
                (linha, indice) => (
                  <tr key={`l-${indice}`}>
                    <td style={{ padding: '4px 8px', borderBottom: `1px solid ${COR_BORDA}` }}>{indice + 1}</td>
                    {
                      colunas.map(
                        coluna => (
                          <td key={coluna.chave} style={{ padding: '4px', borderBottom: `1px solid ${COR_BORDA}`, verticalAlign: 'top' }}>
                            {celula(coluna, linha, indice)}
                          </td>
                        )
                      )
                    }
                    <td style={{ padding: '4px', borderBottom: `1px solid ${COR_BORDA}` }}>
                      <button
                        type="button"
                        aria-label={`Remover a linha ${indice + 1}`}
                        disabled={desabilitado || envios > 0}
                        title={envios > 0 ? 'Aguarde o envio do arquivo terminar' : undefined}
                        onClick={() => alterarLinhas(linhas.filter((_item, posicao) => posicao !== indice))}
                        style={{
                          minWidth: '30px',
                          minHeight: '30px',
                          border: `1px solid ${COR_BORDA}`,
                          borderRadius: '4px',
                          background: '#FFFFFF',
                          color: COR_AZUL,
                          cursor: desabilitado || envios > 0 ? 'not-allowed' : 'pointer'
                        }}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                )
              )
            }
          </tbody>
          {temLinhaTotal(colunas) && linhas.length > 0 && <LinhaTotal colunas={colunas} linhas={linhas} colunaAcoes={true} />}
        </table>
      </div>

      <div>
        <button
          type="button"
          disabled={desabilitado}
          onClick={() => alterarLinhas([...linhas, {}])}
          style={{
            minHeight: '34px',
            padding: '0 12px',
            border: `2px solid ${COR_AZUL}`,
            borderRadius: '6px',
            background: '#FFFFFF',
            color: COR_AZUL,
            fontWeight: 700,
            fontSize: '13px',
            cursor: desabilitado ? 'not-allowed' : 'pointer',
            opacity: desabilitado ? 0.45 : 1
          }}
        >
          + Linha
        </button>
        {colunasColaveis.length > 0 && !colando && (
          <button
            type="button"
            disabled={desabilitado}
            onClick={() => { setColando(true); setErroColado(''); }}
            style={{
              minHeight: '34px',
              marginLeft: '8px',
              padding: '0 12px',
              border: `1px solid ${COR_BORDA}`,
              borderRadius: '6px',
              background: '#FFFFFF',
              color: COR_AZUL,
              fontWeight: 700,
              fontSize: '13px',
              cursor: desabilitado ? 'not-allowed' : 'pointer',
              opacity: desabilitado ? 0.45 : 1
            }}
          >
            Colar do Excel
          </button>
        )}
      </div>

      {colando && (
        <div style={{ border: `1px solid ${COR_BORDA}`, borderRadius: '6px', padding: '10px' }}>
          <div style={{ fontSize: '12.5px', color: COR_AZUL, marginBottom: '6px' }}>
            Copie as linhas na planilha e cole aqui, uma por linha, com as colunas nesta ordem:{' '}
            <strong>{colunasColaveis.map(coluna => coluna.rotulo).join(' · ')}</strong>. As linhas entram no fim da tabela.
          </div>
          <textarea
            aria-label={`Linhas para ${rotulo}`}
            value={textoColado}
            onChange={evento => { setTextoColado(evento.target.value); setErroColado(''); }}
            rows={6}
            style={{ ...estiloCelula, fontFamily: 'Consolas, monospace', fontSize: '12px', resize: 'vertical' }}
          />
          {erroColado && <div role="alert" style={{ fontSize: '12px', color: '#B42318', marginTop: '4px' }}>{erroColado}</div>}
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
            <button type="button" onClick={() => { setColando(false); setTextoColado(''); setErroColado(''); }} style={{ minHeight: '32px', padding: '0 12px', border: `1px solid ${COR_BORDA}`, borderRadius: '6px', background: '#FFFFFF', color: COR_AZUL, fontWeight: 700, cursor: 'pointer' }}>
              Cancelar
            </button>
            <button type="button" disabled={!textoColado.trim()} onClick={incluirColadas} style={{ minHeight: '32px', padding: '0 12px', border: 0, borderRadius: '6px', background: COR_AZUL, color: '#FFFFFF', fontWeight: 700, cursor: textoColado.trim() ? 'pointer' : 'not-allowed', opacity: textoColado.trim() ? 1 : 0.5 }}>
              Incluir linhas
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default TabelaCampoFluxo;
