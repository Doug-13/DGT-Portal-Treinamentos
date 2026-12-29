import * as React from 'react';

import {
  IFluxoMetadado
} from '../../models/Fluxo';

import {
  DataverseService
} from '../../services/DataverseService';

import {
  ACOES_NATIVAS,
  AcaoNativaScript,
  IConfigScript,
  IResultadoScript,
  MODELO_SCRIPT_CEP,
  MODELO_SCRIPT_INTEGRACAO,
  TEMPO_LIMITE_PADRAO,
  validarConfigScript
} from '../../services/fluxo/scriptFluxo';

import {
  IFonteDadosComponente
} from '../../services/fluxo/valorComponente';

import {
  executarScriptIsolado
} from '../../components/fluxo/executarScriptIsolado';

import {
  IntegracaoAdminService
} from '../../services/integracoes/IntegracaoAdminService';

// ============================================================
// CONFIGURAÇÃO DO SCRIPT (tarefa de sistema "Executar script")
// ============================================================

export interface IEditorScriptProps {
  config?: IConfigScript;
  editavel: boolean;
  nomeTarefa: string;
  metadados: IFluxoMetadado[];
  dataverseService?: DataverseService;
  onAlterar: (config: IConfigScript) => void;
  // Integrações cadastradas (Integrações no portal). Padrão: lê pelo
  // dataverseService; sem acesso, o campo vira texto livre.
  carregarIntegracoes?: () => Promise<IIntegracaoOpcao[]>;
}

export interface IIntegracaoOpcao {
  nome: string;
  descricao: string;
  ativa: boolean;
}

const COR_AZUL = '#202A44';
const COR_BORDA = '#D9D9D6';
const COR_TEXTO2 = '#64748B';

const entrada: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  minHeight: '32px',
  border: `1px solid ${COR_BORDA}`,
  borderRadius: '6px',
  padding: '4px 8px',
  fontSize: '13px',
  color: COR_AZUL,
  fontFamily: 'inherit'
};

const titulo: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 800,
  letterSpacing: '.06em',
  textTransform: 'uppercase',
  color: COR_AZUL,
  margin: '10px 0 4px'
};

const pequeno = (perigo = false): React.CSSProperties => ({
  minHeight: '30px',
  padding: '0 10px',
  borderRadius: '6px',
  border: `1px solid ${perigo ? '#B42318' : COR_BORDA}`,
  background: '#FFFFFF',
  color: perigo ? '#B42318' : COR_AZUL,
  fontWeight: 700,
  fontSize: '12.5px',
  cursor: 'pointer'
});

// Campos que um script pode preencher.
// Tabela: o script devolve a lista de linhas (array ou texto JSON).
const PREENCHIVEIS = ['texto', 'textoLongo', 'numero', 'data', 'simNao', 'flag', 'lista', 'listaMultipla', 'usuario', 'area', 'documento', 'documentos', 'tabela'];

const EditorScript: React.FC<IEditorScriptProps> = ({ config, editavel, nomeTarefa, metadados, dataverseService, onAlterar, carregarIntegracoes }) => {

  const atual: IConfigScript = config || { codigo: '', camposSaida: [] };
  const alterar = (parcial: Partial<IConfigScript>): void => onAlterar({ ...atual, ...parcial });
  const fontes = atual.fontes || [];
  const problemas = validarConfigScript(nomeTarefa || 'script', atual, metadados);

  const [valoresTeste, setValoresTeste] = React.useState('{\n  "cep": "01001000"\n}');
  const [testando, setTestando] = React.useState(false);
  const [resultado, setResultado] = React.useState<IResultadoScript | undefined>(undefined);
  const [erroTeste, setErroTeste] = React.useState('');

  // Integrações cadastradas (para liberar no script).
  const [integracoes, setIntegracoes] = React.useState<IIntegracaoOpcao[] | undefined>(undefined);
  const [erroIntegracoes, setErroIntegracoes] = React.useState('');
  React.useEffect(() => {
    let ativo = true;
    const carregar = carregarIntegracoes
      || (dataverseService
        ? async () => (await new IntegracaoAdminService(dataverseService).listar()).map(item => ({ nome: item.nome, descricao: item.descricao, ativa: item.ativa }))
        : undefined);
    if (!carregar) {
      setIntegracoes([]);
      return;
    }
    carregar()
      .then(lista => { if (ativo) { setIntegracoes(lista); } })
      .catch((erro: unknown) => { if (ativo) { setIntegracoes([]); setErroIntegracoes(erro instanceof Error ? erro.message : String(erro)); } });
    return () => { ativo = false; };
  }, [carregarIntegracoes, dataverseService]);
  const liberadas = atual.integracoes || [];
  const alternarIntegracao = (nome: string): void =>
    alterar({
      integracoes: liberadas.some(item => item.toUpperCase() === nome.toUpperCase())
        ? liberadas.filter(item => item.toUpperCase() !== nome.toUpperCase())
        : liberadas.concat(nome)
    });

  const alterarFonte = (indice: number, parcial: Partial<IFonteDadosComponente>): void =>
    alterar({ fontes: fontes.map((item, posicao) => (posicao === indice ? { ...item, ...parcial } : item)) });

  const testar = async (): Promise<void> => {
    setErroTeste('');
    setResultado(undefined);
    let valores: Record<string, string>;
    try {
      const lido = JSON.parse(valoresTeste || '{}');
      valores = lido && typeof lido === 'object' ? lido : {};
    } catch {
      setErroTeste('Os valores de teste precisam ser um JSON (ex.: { "cep": "01001000" }).');
      return;
    }
    setTestando(true);
    try {
      // DGT.integracao no teste: simulado (nada é enviado ao sistema de fora).
      setResultado(await executarScriptIsolado(atual, { valores, registro: { codigo: 'TESTE-0001', titulo: 'Teste', id: '00000000-0000-0000-0000-000000000001' }, usuario: { id: '', nome: 'Teste' } }, dataverseService, undefined, 'simular'));
    } finally {
      setTestando(false);
    }
  };

  // Tipo da tarefa: JavaScript (quadro isolado) ou ação nativa do portal.
  const seletorTipo = (
    <>
      <div style={{ ...titulo, marginTop: 0 }}>Tipo de execução</div>
      <select
        aria-label="Tipo de execução"
        value={atual.acaoNativa || ''}
        disabled={!editavel}
        onChange={evento => {
          const valor = evento.target.value as AcaoNativaScript | '';
          alterar(valor === 'criarOportunidadeCigam'
            ? { acaoNativa: valor, parametros: { unidadeNegocio: '001', situacao: 'EA', eventoGerador: 'LEAD', ...(atual.parametros || {}) }, camposSaida: ['cigamOportunidade'] }
            : valor
            ? { acaoNativa: valor, parametros: { unidadeNegocio: '001', controle: 'NA', ...(atual.parametros || {}) } }
            : { acaoNativa: undefined });
        }}
        style={entrada}
      >
        <option value="">Script em JavaScript (roda isolado)</option>
        {ACOES_NATIVAS.map(item => <option key={item.valor} value={item.valor}>Ação do portal: {item.rotulo}</option>)}
      </select>
    </>
  );

  if (atual.acaoNativa) {
    const nativa = ACOES_NATIVAS.filter(item => item.valor === atual.acaoNativa)[0];
    const parametros = atual.parametros || {};
    const alterarParametro = (chave: string, valor: string): void =>
      alterar({ parametros: { ...parametros, [chave]: valor } });
    return (
      <div style={{ padding: '10px 12px', border: `1px dashed ${COR_BORDA}`, borderRadius: '8px', background: '#FAFBFC', color: COR_AZUL }}>
        {seletorTipo}
        <div style={{ fontSize: '12px', color: COR_TEXTO2, marginTop: '6px', lineHeight: '17px' }}>
          {nativa ? nativa.descricao : ''} Executada direto pelo portal (sem JavaScript); {atual.acaoNativa === 'criarOportunidadeCigam'
            ? 'a senha fica em Integrações › CIGAM-OPORTUNIDADE.'
            : 'o token fica em Integrações › CIGAM-BOM.'}
        </div>
        {atual.acaoNativa === 'criarOportunidadeCigam' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', marginTop: '8px' }}>
              <label>
                <div style={titulo}>Usuário de integração *</div>
                <input aria-label="Usuário de integração do CIGAM" value={parametros.usuario || ''} disabled={!editavel} placeholder="login no CIGAM (a senha fica na integração)" onChange={e => alterarParametro('usuario', e.target.value)} style={entrada} />
              </label>
              <label>
                <div style={titulo}>Situação (controle) *</div>
                <input aria-label="Situação" value={parametros.situacao || ''} disabled={!editavel} placeholder="ex.: EA" onChange={e => alterarParametro('situacao', e.target.value.toUpperCase())} style={entrada} />
              </label>
              <label>
                <div style={titulo}>Unidade de negócio *</div>
                <input aria-label="Unidade de negócio" value={parametros.unidadeNegocio || ''} disabled={!editavel} onChange={e => alterarParametro('unidadeNegocio', e.target.value)} style={entrada} />
              </label>
              <label>
                <div style={titulo}>Evento gerador</div>
                <input aria-label="Evento gerador" value={parametros.eventoGerador || ''} disabled={!editavel} placeholder="ex.: LEAD" onChange={e => alterarParametro('eventoGerador', e.target.value.toUpperCase())} style={entrada} />
              </label>
            </div>
            <div style={{ fontSize: '11.5px', color: COR_TEXTO2, marginTop: '6px', lineHeight: '17px' }}>
              Cliente, contato e representante vêm dos campos <code>cigamCliente</code>, <code>cigamContato</code> e <code>cigamRepresentante</code> (enviados pelo CRM);
              conceito pela temperatura (Fria 10, Morna 15, Quente 20, Muito quente 25); previsão pela data prevista de fechamento.
              O número criado vai para <code>cigamOportunidade</code>. Se faltar algum código, a ação não é concluída e a mensagem diz o que corrigir no CRM.
            </div>
          </>
        )}
        {atual.acaoNativa === 'lancarBomCigam' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', marginTop: '8px' }}>
              <label>
                <div style={titulo}>Representante *</div>
                <input aria-label="Representante" value={parametros.representante || ''} disabled={!editavel} placeholder="código no CIGAM, ex.: 004791" onChange={e => alterarParametro('representante', e.target.value)} style={entrada} />
              </label>
              <label>
                <div style={titulo}>Unidade de negócio *</div>
                <input aria-label="Unidade de negócio" value={parametros.unidadeNegocio || ''} disabled={!editavel} onChange={e => alterarParametro('unidadeNegocio', e.target.value)} style={entrada} />
              </label>
              <label>
                <div style={titulo}>Controle *</div>
                <input aria-label="Controle" value={parametros.controle || ''} disabled={!editavel} onChange={e => alterarParametro('controle', e.target.value.toUpperCase())} style={entrada} />
              </label>
            </div>
            <div style={{ fontSize: '11.5px', color: COR_TEXTO2, marginTop: '6px', lineHeight: '17px' }}>
              Previsão de venda: o prazo de entrega da demanda (se futuro) ou hoje + 30 dias. Se o processo tiver os metadados{' '}
              <code>representanteCigam</code>, <code>unidadeNegocioCigam</code> ou <code>controleCigam</code> preenchidos, eles têm prioridade.
              Na Homologação, o controle NA funciona; 05 é recusado.
            </div>
          </>
        )}
        {problemas.length > 0 && (
          <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '6px', background: '#FDECEC', color: '#B42318', fontSize: '12.5px' }}>
            {problemas.map((item, indice) => <div key={indice}>• {item}</div>)}
          </div>
        )}
        <div style={{ fontSize: '11.5px', color: COR_TEXTO2, marginTop: '8px' }}>
          Não há teste no editor: a ação grava no CIGAM. Teste aprovando um B.O.M. em Homologação.
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '10px 12px', border: `1px dashed ${COR_BORDA}`, borderRadius: '8px', background: '#FAFBFC', color: COR_AZUL }}>

      {seletorTipo}

      <div style={{ ...titulo, display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ flex: 1 }}>Script (JavaScript)</span>
        {editavel && (
          <button
            type="button"
            style={pequeno()}
            onClick={() => {
              if (!atual.codigo || window.confirm('Substituir o script pelo exemplo de consulta de CEP (ViaCEP)?')) {
                alterar({ codigo: MODELO_SCRIPT_CEP, hostsPermitidos: Array.from(new Set((atual.hostsPermitidos || []).concat('viacep.com.br'))) });
              }
            }}
          >
            Usar exemplo (CEP)
          </button>
        )}
      </div>
      <textarea
        aria-label="Código do script"
        value={atual.codigo}
        disabled={!editavel}
        rows={14}
        spellCheck={false}
        onChange={evento => alterar({ codigo: evento.target.value })}
        style={{ ...entrada, fontFamily: 'Consolas, monospace', fontSize: '12px', resize: 'vertical' }}
      />
      <div style={{ fontSize: '11.5px', color: COR_TEXTO2, marginTop: '4px', lineHeight: '17px' }}>
        Corpo de uma função assíncrona. Use <code>entrada.valores.campo</code>, <code>await DGT.consultar(&apos;fonte&apos;, {'{ coluna: valor }'})</code>,{' '}
        <code>await DGT.http(&apos;https://...&apos;)</code>, <code>await DGT.servidor(&apos;acao&apos;, {'{ ... }'})</code> (ações da tela, ex.: <code>lancarBomCigam</code> no B.O.M.) e <code>DGT.log(...)</code>. Termine com{' '}
        <code>return {'{ valores: { campo: valor }, mensagem }'}</code> ou <code>return {'{ erro: \'motivo\' }'}</code> para não deixar concluir.
        Roda isolado: sem acesso ao login nem ao portal.
      </div>

      <div style={titulo}>Campos que o script pode preencher</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: '13px' }}>
        {metadados.filter(item => PREENCHIVEIS.indexOf(item.tipo) >= 0).map(item => (
          <label key={item.chave} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={atual.camposSaida.indexOf(item.chave) >= 0}
              disabled={!editavel}
              onChange={() => alterar({
                camposSaida: atual.camposSaida.indexOf(item.chave) >= 0
                  ? atual.camposSaida.filter(chave => chave !== item.chave)
                  : atual.camposSaida.concat(item.chave)
              })}
            />
            {item.rotulo} <span style={{ color: COR_TEXTO2, fontSize: '11.5px' }}>({item.chave})</span>
          </label>
        ))}
        {metadados.length === 0 && <span style={{ color: COR_TEXTO2 }}>Crie os campos em Metadados.</span>}
        {/* Campo marcado que não existe mais (ex.: chave mudou ao renomear): dá para desmarcar. */}
        {atual.camposSaida.filter(chave => !metadados.some(item => item.chave === chave)).map(chave => (
          <label key={`orfao-${chave}`} style={{ display: 'flex', gap: '6px', alignItems: 'center', color: '#B42318' }}>
            <input
              type="checkbox"
              checked={true}
              disabled={!editavel}
              aria-label={`Desmarcar ${chave}, que não existe mais`}
              onChange={() => alterar({ camposSaida: atual.camposSaida.filter(item => item !== chave) })}
            />
            {chave} <span style={{ fontSize: '11.5px' }}>(não existe mais — desmarque)</span>
          </label>
        ))}
      </div>
      <div style={{ fontSize: '11.5px', color: COR_TEXTO2, marginTop: '2px' }}>Nenhum marcado = script só de verificação (bloqueia com {'{ erro }'} ou deixa seguir).</div>

      <div style={titulo}>Endereços de API liberados</div>
      <input
        aria-label="Endereços liberados"
        value={(atual.hostsPermitidos || []).join(', ')}
        disabled={!editavel}
        placeholder="viacep.com.br, brasilapi.com.br"
        onChange={evento => alterar({ hostsPermitidos: evento.target.value.split(',').map(item => item.trim()).filter(item => !!item) })}
        style={entrada}
      />
      <div style={{ fontSize: '11.5px', color: COR_TEXTO2, marginTop: '2px' }}>Só HTTPS, sem enviar o login. A API precisa aceitar chamadas do navegador (CORS) — ViaCEP e BrasilAPI aceitam.</div>

      <div style={{ ...titulo, display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ flex: 1 }}>Integrações liberadas</span>
        {editavel && liberadas.length > 0 && (
          <button
            type="button"
            style={pequeno()}
            onClick={() => {
              if (!atual.codigo || window.confirm(`Substituir o script pelo exemplo de envio para ${liberadas[0]}?`)) {
                alterar({ codigo: MODELO_SCRIPT_INTEGRACAO(liberadas[0]) });
              }
            }}
          >
            Usar exemplo (integração)
          </button>
        )}
      </div>
      {integracoes === undefined && <div style={{ fontSize: '12px', color: COR_TEXTO2 }}>Carregando integrações...</div>}
      {integracoes !== undefined && integracoes.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '2px 12px', fontSize: '12.5px' }}>
          {integracoes.map(item => (
            <label key={item.nome} style={{ display: 'flex', gap: '6px', alignItems: 'center' }} title={item.descricao}>
              <input
                type="checkbox"
                aria-label={`Liberar integração ${item.nome}`}
                checked={liberadas.some(nome => nome.toUpperCase() === item.nome.toUpperCase())}
                disabled={!editavel}
                onChange={() => alternarIntegracao(item.nome)}
              />
              {item.nome}{!item.ativa && <span style={{ color: '#B42318', fontSize: '11px' }}>(desativada)</span>}
            </label>
          ))}
        </div>
      )}
      {integracoes !== undefined && integracoes.length === 0 && (
        <input
          aria-label="Integrações liberadas"
          value={liberadas.join(', ')}
          disabled={!editavel}
          placeholder="CIGAM--OPORTUNIDADE-NEW"
          onChange={evento => alterar({ integracoes: evento.target.value.split(',').map(item => item.trim().toUpperCase()).filter(item => !!item) })}
          style={entrada}
        />
      )}
      {liberadas.filter(nome => integracoes !== undefined && integracoes.length > 0 && !integracoes.some(item => item.nome.toUpperCase() === nome.toUpperCase())).map(nome => (
        <div key={nome} style={{ fontSize: '12px', color: '#B42318' }}>“{nome}” não está cadastrada em Integrações.</div>
      ))}
      <div style={{ fontSize: '11.5px', color: COR_TEXTO2, marginTop: '2px' }}>
        No script: <code>{"await DGT.integracao('NOME', { campo: valor })"}</code>. Quem chama é o servidor, com o endereço e o segredo da integração (o segredo nunca vai para o navegador). Devolve {'{ ok, status, dados, texto, mensagem }'}. Funciona nos ambientes; no teste abaixo nada é enviado.
        {erroIntegracoes && <> Não foi possível listar as integrações ({erroIntegracoes}): digite os nomes separados por vírgula.</>}
      </div>

      <div style={titulo}>Fontes do Dataverse (somente leitura)</div>
      {fontes.map((fonte, indice) => (
        <div key={`${fonte.nome}-${indice}`} style={{ display: 'grid', gridTemplateColumns: '100px 130px minmax(140px, 1fr) minmax(110px, .8fr) auto', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
          <input aria-label="Nome da fonte" placeholder="nome" value={fonte.nome} disabled={!editavel} onChange={evento => alterarFonte(indice, { nome: evento.target.value })} style={entrada} />
          <input aria-label="Tabela" placeholder="dgt_tabela" value={fonte.tabela} disabled={!editavel} onChange={evento => alterarFonte(indice, { tabela: evento.target.value.trim() })} style={entrada} />
          <input aria-label="Colunas" placeholder="dgt_codigo, dgt_name" value={fonte.colunas.join(', ')} disabled={!editavel} onChange={evento => alterarFonte(indice, { colunas: evento.target.value.split(',').map(item => item.trim()).filter(item => !!item) })} style={entrada} />
          <input aria-label="Filtro fixo" placeholder="filtro fixo (opcional)" value={fonte.filtroFixo || ''} disabled={!editavel} onChange={evento => alterarFonte(indice, { filtroFixo: evento.target.value })} style={entrada} />
          {editavel ? <button type="button" aria-label="Remover fonte" style={pequeno(true)} onClick={() => alterar({ fontes: fontes.filter((_f, posicao) => posicao !== indice) })}>✕</button> : <span />}
        </div>
      ))}
      {editavel && (
        <button type="button" style={{ ...pequeno(), marginTop: '6px' }} onClick={() => alterar({ fontes: fontes.concat({ nome: `fonte${fontes.length + 1}`, tabela: '', colunas: [] }) })}>
          + Fonte de dados
        </button>
      )}

      <div style={titulo}>Tempo limite</div>
      <input
        aria-label="Tempo limite em segundos"
        type="number"
        min={1}
        max={60}
        value={atual.tempoLimiteSegundos || TEMPO_LIMITE_PADRAO}
        disabled={!editavel}
        onChange={evento => alterar({ tempoLimiteSegundos: Number(evento.target.value) || TEMPO_LIMITE_PADRAO })}
        style={{ ...entrada, width: '90px' }}
      /> <span style={{ fontSize: '12px', color: COR_TEXTO2 }}>segundos (se passar, a ação não é concluída)</span>

      {problemas.length > 0 && (
        <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '6px', background: '#FDE7E9', color: '#8A1C14', fontSize: '12.5px' }}>
          {problemas.map(item => <div key={item}>• {item}</div>)}
        </div>
      )}

      {/* Teste */}
      <div style={titulo}>Testar</div>
      <textarea
        aria-label="Valores de teste (JSON)"
        value={valoresTeste}
        rows={3}
        spellCheck={false}
        onChange={evento => setValoresTeste(evento.target.value)}
        style={{ ...entrada, fontFamily: 'Consolas, monospace', fontSize: '12px' }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
        <button type="button" style={pequeno()} disabled={testando || !atual.codigo.trim()} onClick={() => { testar().catch(() => undefined); }}>
          {testando ? 'Executando...' : 'Testar script'}
        </button>
        <span style={{ fontSize: '11.5px', color: COR_TEXTO2 }}>Roda de verdade (APIs e consultas), mas não grava nada.</span>
      </div>
      {erroTeste && <div style={{ color: '#B42318', fontSize: '12.5px', marginTop: '6px' }}>{erroTeste}</div>}
      {resultado && (
        <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '6px', background: resultado.erros.length > 0 ? '#FDE7E9' : '#E7F6EC', fontSize: '12.5px' }}>
          {resultado.erros.length > 0
            ? <div style={{ color: '#8A1C14' }}><strong>Bloquearia a ação:</strong> {resultado.erros.join(' ')}</div>
            : <div style={{ color: '#0E5A12' }}><strong>OK{resultado.mensagem ? ` — ${resultado.mensagem}` : ''}.</strong> Campos que seriam preenchidos:</div>}
          {resultado.erros.length === 0 && (
            <pre style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap', fontSize: '12px' }}>{JSON.stringify(resultado.valores, undefined, 2)}</pre>
          )}
          {resultado.erros.length === 0 && resultado.ignorados && resultado.ignorados.length > 0 && (
            <div style={{ marginTop: '4px', color: '#B54708' }}>
              ⚠ Devolvidos pelo script, mas <strong>não serão gravados</strong> (marque em “Campos que o script pode preencher”): {resultado.ignorados.join(', ')}.
            </div>
          )}
          {resultado.log.length > 0 && (
            <>
              <div style={{ marginTop: '6px', fontWeight: 700 }}>Log</div>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '11.5px', color: COR_TEXTO2 }}>{resultado.log.join('\n')}</pre>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default EditorScript;
