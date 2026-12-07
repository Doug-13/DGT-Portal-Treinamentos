import * as React from 'react';

import {
  IIntegracao,
  IReferenciasIntegracao,
  IntegracaoAdminService
} from '../../services/integracoes/IntegracaoAdminService';

import {
  EVENTOS_SAIDA,
  IConectorEdicao,
  IEntradaEdicao,
  IParCampo,
  ISaidaEdicao,
  MARCADORES_SAIDA,
  METODOS_SAIDA,
  ROTULO_EVENTO,
  ROTULO_MARCADOR,
  deEdicao,
  entradaEmBranco,
  exemploConectorCrm,
  paraEdicao,
  saidaEmBranco,
  validarConfiguracaoConector
} from '../../services/integracoes/conectorIntegracao';

import {
  dataHoraIntegracao,
  estilosIntegracao as e
} from './estilosIntegracao';

// ============================================================
// INTEGRAÇÕES › REGRAS DO CONECTOR (só Administrador)
//
//  Visual ... autenticação, link do portal, entradas (pacote recebido →
//             registro no ambiente) e saídas (evento do registro →
//             chamada ao sistema de fora), com listas de ambientes e
//             áreas e marcadores prontos.
//  JSON ..... o mesmo conteúdo em texto (copiar entre ambientes, revisar).
//
// Validado na tela e de novo no servidor (GerenciarIntegracaoPlugin).
// Segredos nunca entram aqui: ficam na aba Segredo.
// Documentação: docs/integracoes-conector.md
// ============================================================

export interface IRegrasConectorEditorProps {
  servico: IntegracaoAdminService;
  integracao: IIntegracao;
  referencias: IReferenciasIntegracao;
  // Regras iniciais vindas de um modelo (integração recém-criada).
  rascunho?: string;
  onSalvo: () => Promise<void>;
}

const vazio = (edicao: IConectorEdicao): boolean =>
  !edicao.tipo && !edicao.linkPortal.trim() && edicao.entradas.length === 0 && edicao.saidas.length === 0;

const serializar = (edicao: IConectorEdicao): string =>
  vazio(edicao) ? '' : JSON.stringify(deEdicao(edicao), undefined, 2);

const normalizar = (texto: string): string => {
  try {
    return texto.trim() ? JSON.stringify(JSON.parse(texto)) : '';
  } catch {
    return texto.trim();
  }
};

const lerEdicao = (texto: string): IConectorEdicao | undefined => {
  try {
    return paraEdicao(texto.trim() ? JSON.parse(texto) : undefined);
  } catch {
    return undefined;
  }
};

// Lista de opções que mantém um valor que não está mais cadastrado.
const opcoes = (lista: Array<{ valor: string; texto: string }>, atual: string, vazioTexto: string): JSX.Element[] => {
  const itens = lista.slice();
  if (atual && !itens.some(item => item.valor === atual)) {
    itens.unshift({ valor: atual, texto: `${atual} (não encontrado)` });
  }
  return [<option key="" value="">{vazioTexto}</option>].concat(
    itens.map(item => <option key={item.valor} value={item.valor}>{item.texto}</option>)
  );
};

const SeletorMarcador: React.FC<{ onEscolher: (marcador: string) => void }> = ({ onEscolher }) => (
  <select
    value=""
    aria-label="Inserir marcador"
    onChange={evento => { if (evento.target.value) { onEscolher(evento.target.value); } }}
    style={{ ...e.input, width: 'auto', marginTop: 0, fontSize: '12px' }}
  >
    <option value="">+ marcador</option>
    {MARCADORES_SAIDA.map(m => <option key={m} value={`{${m}}`}>{ROTULO_MARCADOR[m] || m}</option>)}
    <option value="{campo:}">Campo do registro… (complete a chave)</option>
  </select>
);

const ListaPares: React.FC<{
  pares: IParCampo[];
  rotuloDe: string;
  rotuloPara: string;
  comMarcador?: boolean;
  onMudar: (pares: IParCampo[]) => void;
}> = (props) => {
  const mudar = (indice: number, campo: keyof IParCampo, valor: string): void =>
    props.onMudar(props.pares.map((par, i) => (i === indice ? { ...par, [campo]: valor } : par)));
  return (
    <div>
      {props.pares.map((par, indice) => (
        <div key={indice} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap' }}>
          <input aria-label={props.rotuloDe} placeholder={props.rotuloDe} value={par.de} onChange={ev => mudar(indice, 'de', ev.target.value)} style={{ ...e.input, marginTop: 0, flex: '1 1 160px' }} />
          <span style={{ color: '#64748b' }}>→</span>
          <input aria-label={props.rotuloPara} placeholder={props.rotuloPara} value={par.para} onChange={ev => mudar(indice, 'para', ev.target.value)} style={{ ...e.input, marginTop: 0, flex: '2 1 200px' }} />
          {props.comMarcador && <SeletorMarcador onEscolher={m => mudar(indice, 'para', `${par.para}${m}`)} />}
          <button type="button" style={e.botaoLink} aria-label="Remover linha" onClick={() => props.onMudar(props.pares.filter((_p, i) => i !== indice))}>✕</button>
        </div>
      ))}
      <button type="button" style={{ ...e.botaoLink, marginTop: '4px' }} onClick={() => props.onMudar(props.pares.concat([{ de: '', para: '' }]))}>+ linha</button>
    </div>
  );
};

const RegrasConectorEditor: React.FC<IRegrasConectorEditorProps> = (props) => {

  const { servico, integracao, referencias } = props;

  const inicial = props.rascunho !== undefined ? props.rascunho : integracao.configuracaoJson;
  const [modo, setModo] = React.useState<'visual' | 'json'>(lerEdicao(inicial) ? 'visual' : 'json');
  const [edicao, setEdicao] = React.useState<IConectorEdicao>(lerEdicao(inicial) || paraEdicao(undefined));
  const [json, setJson] = React.useState(inicial);
  const [erroModo, setErroModo] = React.useState('');
  const [ocupado, setOcupado] = React.useState(false);
  const [aviso, setAviso] = React.useState<{ ok: boolean; texto: string } | undefined>(undefined);

  React.useEffect(() => {
    const texto = props.rascunho !== undefined ? props.rascunho : integracao.configuracaoJson;
    const lida = lerEdicao(texto);
    setEdicao(lida || paraEdicao(undefined));
    setJson(texto);
    setModo(lida ? 'visual' : 'json');
    setErroModo('');
    setAviso(undefined);
  }, [integracao.id, props.rascunho]);

  const textoAtual = modo === 'visual' ? serializar(edicao) : json;
  const validacao = React.useMemo(() => validarConfiguracaoConector(textoAtual), [textoAtual]);
  const alterado = normalizar(textoAtual) !== normalizar(integracao.configuracaoJson);

  const ambientes = referencias.ambientes.map(item => ({ valor: item.chave, texto: `${item.nome} (${item.chave})` }));
  const areas = referencias.areas.map(item => ({ valor: item.sigla, texto: `${item.sigla} — ${item.nome}` }));

  const alterar = (mudanca: (copia: IConectorEdicao) => void): void => {
    const copia = JSON.parse(JSON.stringify(edicao)) as IConectorEdicao;
    mudanca(copia);
    setEdicao(copia);
    setAviso(undefined);
  };
  const alterarEntrada = (indice: number, valores: Partial<IEntradaEdicao>): void =>
    alterar(copia => { copia.entradas[indice] = { ...copia.entradas[indice], ...valores }; });
  const alterarSaida = (indice: number, valores: Partial<ISaidaEdicao>): void =>
    alterar(copia => { copia.saidas[indice] = { ...copia.saidas[indice], ...valores }; });

  const trocarModo = (novo: 'visual' | 'json'): void => {
    setErroModo('');
    if (novo === modo) {
      return;
    }
    if (novo === 'json') {
      setJson(serializar(edicao));
      setModo('json');
      return;
    }
    const lida = lerEdicao(json);
    if (!lida) {
      setErroModo('O JSON tem erro de sintaxe: corrija antes de voltar ao modo visual.');
      return;
    }
    setEdicao(lida);
    setModo('visual');
  };

  const salvar = async (): Promise<void> => {
    if (validacao.erros.length > 0) {
      return;
    }
    setOcupado(true);
    setAviso(undefined);
    try {
      const formatado = textoAtual.trim() ? JSON.stringify(JSON.parse(textoAtual), undefined, 2) : '';
      const resultado = await servico.salvarConfiguracao(integracao, formatado);
      setAviso({ ok: resultado.ok, texto: resultado.mensagem || 'Regras salvas.' });
      await props.onSalvo();
    } catch (falha) {
      setAviso({ ok: false, texto: falha instanceof Error ? falha.message : String(falha) });
    } finally {
      setOcupado(false);
    }
  };

  const descartar = (): void => {
    const lida = lerEdicao(integracao.configuracaoJson);
    setEdicao(lida || paraEdicao(undefined));
    setJson(integracao.configuracaoJson);
    setModo(lida ? 'visual' : 'json');
    setAviso(undefined);
  };

  if (!integracao.conectorDisponivel) {
    return <div style={e.nota}>O conector ainda não foi criado neste ambiente. Rode scripts/dataverse/criar-integracoes-conector.ps1.</div>;
  }

  const abaModo = (valor: 'visual' | 'json', texto: string): JSX.Element => (
    <button
      type="button"
      onClick={() => trocarModo(valor)}
      aria-pressed={modo === valor}
      style={{ ...e.botao, background: modo === valor ? '#e8eef8' : '#fff', borderColor: modo === valor ? '#1f4e96' : '#cbd5e1' }}
    >
      {texto}
    </button>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '6px' }}>
          {abaModo('visual', 'Visual')}
          {abaModo('json', 'JSON')}
        </div>
        {integracao.configuracaoAtualizadaEm && (
          <span style={{ fontSize: '12px', color: '#64748b' }}>
            Salvas em {dataHoraIntegracao(integracao.configuracaoAtualizadaEm)}{integracao.configuracaoAtualizadaPor ? ` por ${integracao.configuracaoAtualizadaPor}` : ''}
          </span>
        )}
      </div>
      {erroModo && <div style={e.aviso(false)}>{erroModo}</div>}

      {modo === 'json' && (
        <div>
          <textarea
            value={json}
            onChange={ev => { setJson(ev.target.value); setAviso(undefined); }}
            spellCheck={false}
            aria-label="Regras do conector em JSON"
            placeholder='{ "autenticacao": { ... }, "entradas": [ ... ], "saidas": [ ... ] }'
            style={{ ...e.input, minHeight: '320px', marginTop: '10px', fontFamily: 'Consolas, monospace', fontSize: '12px' }}
          />
          {!json.trim() && (
            <button type="button" style={{ ...e.botaoLink, marginTop: '6px' }} onClick={() => setJson(JSON.stringify(exemploConectorCrm(integracao.url), undefined, 2))}>
              Preencher com o exemplo do CRM Dynamics
            </button>
          )}
        </div>
      )}

      {modo === 'visual' && (
        <div>
          {/* Autenticação */}
          <div style={e.cartao}>
            <strong style={{ fontSize: '13px', color: '#0b1f3a' }}>Autenticação das saídas</strong>
            <div style={e.grade}>
              <label style={e.rotulo}>
                Como o portal se identifica
                <select value={edicao.tipo} onChange={ev => alterar(c => { c.tipo = ev.target.value as IConectorEdicao['tipo']; })} style={e.input}>
                  <option value="">Não definido</option>
                  <option value="entraId">Entra ID (Dynamics, Dataverse, APIs Microsoft)</option>
                  <option value="cabecalho">Chave num cabeçalho (x-api-key etc.)</option>
                  <option value="nenhuma">Sem credencial</option>
                </select>
              </label>
              {edicao.tipo === 'cabecalho' && (
                <label style={e.rotulo}>
                  Nome do cabeçalho
                  <input value={edicao.cabecalho} placeholder="x-api-key" onChange={ev => alterar(c => { c.cabecalho = ev.target.value; })} style={e.input} />
                </label>
              )}
            </div>
            {edicao.tipo === 'entraId' && (
              <div style={e.grade}>
                <label style={e.rotulo}>
                  Id do locatário (tenant)
                  <input value={edicao.tenantId} placeholder="GUID" onChange={ev => alterar(c => { c.tenantId = ev.target.value; })} style={e.input} />
                </label>
                <label style={e.rotulo}>
                  Id do aplicativo (client)
                  <input value={edicao.clientId} placeholder="GUID" onChange={ev => alterar(c => { c.clientId = ev.target.value; })} style={e.input} />
                </label>
                <label style={e.rotulo}>
                  Recurso (endereço do sistema)
                  <input value={edicao.recurso} placeholder="https://org.crm.dynamics.com" onChange={ev => alterar(c => { c.recurso = ev.target.value; })} style={e.input} />
                </label>
              </div>
            )}
            <div style={e.ajuda}>
              {edicao.tipo === 'nenhuma' || !edicao.tipo
                ? 'Sem segredo.'
                : 'O segredo (client secret ou chave) vai na aba Segredo — nunca aqui.'}
            </div>
            <label style={e.rotulo}>
              Link do portal (para o marcador {'{link}'})
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input value={edicao.linkPortal} placeholder="https://<empresa>.sharepoint.com/sites/<site>/SitePages/<pagina>.aspx" onChange={ev => alterar(c => { c.linkPortal = ev.target.value; })} style={e.input} />
                <button type="button" style={{ ...e.botao, marginTop: '4px', whiteSpace: 'nowrap' }} onClick={() => alterar(c => { c.linkPortal = `${window.location.origin}${window.location.pathname}`; })}>
                  Usar esta página
                </button>
              </div>
            </label>
          </div>

          {/* Entradas */}
          <div style={{ marginTop: '16px' }}>
            <strong style={{ fontSize: '13px', color: '#0b1f3a' }}>Entradas — o sistema de fora abre registros no portal</strong>
            <div style={e.ajuda}>
              O sistema de fora grava em <em>Recebimentos de integração</em> (dgt_integracaoentradas): Integração = <strong>{integracao.nome}</strong>,
              Entrada = a chave abaixo, Id de origem e os dados em JSON (chaves = campos do fluxo).
            </div>
            {edicao.entradas.map((entrada, indice) => (
              <div key={indice} style={e.cartao}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '12px' }}>Entrada {indice + 1}{entrada.chave ? ` · ${entrada.chave}` : ''}</strong>
                  <button type="button" style={e.botaoLink} onClick={() => alterar(c => { c.entradas.splice(indice, 1); })}>Remover</button>
                </div>
                <div style={e.grade}>
                  <label style={e.rotulo}>
                    O que fazer
                    <select value={entrada.acao} onChange={ev => alterarEntrada(indice, { acao: ev.target.value as IEntradaEdicao['acao'] })} style={e.input}>
                      <option value="criar">Abrir um registro novo</option>
                      <option value="avancar">Avançar a etapa de espera de um registro</option>
                    </select>
                  </label>
                  <label style={e.rotulo}>
                    Chave da entrada
                    <input value={entrada.chave} placeholder={entrada.acao === 'avancar' ? 'deip-enviada' : 'proposta-tecnica'} onChange={ev => alterarEntrada(indice, { chave: ev.target.value.toLowerCase() })} style={e.input} />
                  </label>
                  <label style={e.rotulo}>
                    Ambiente de destino
                    <select value={entrada.ambiente} onChange={ev => alterarEntrada(indice, { ambiente: ev.target.value })} style={e.input}>
                      {opcoes(ambientes, entrada.ambiente, 'Escolha…')}
                    </select>
                  </label>
                  {entrada.acao === 'avancar' && (
                    <>
                      <label style={e.rotulo}>
                        Achar o registro pelo campo
                        <input value={entrada.buscarPor} placeholder="idOportunidadeCrm" onChange={ev => alterarEntrada(indice, { buscarPor: ev.target.value })} style={e.input} />
                      </label>
                      <label style={e.rotulo}>
                        Etapa de espera (id no fluxo)
                        <input value={entrada.etapa} placeholder="aguardaDeip" onChange={ev => alterarEntrada(indice, { etapa: ev.target.value })} style={e.input} />
                      </label>
                      <label style={e.rotulo}>
                        Botão que o aviso aperta
                        <input value={entrada.botao} placeholder="liberadoCrm" onChange={ev => alterarEntrada(indice, { botao: ev.target.value })} style={e.input} />
                      </label>
                    </>
                  )}
                  {entrada.acao !== 'avancar' && (
                  <>
                  <label style={e.rotulo}>
                    Área do registro
                    <select value={entrada.area} onChange={ev => alterarEntrada(indice, { area: ev.target.value })} style={e.input}>
                      {opcoes(areas, entrada.area, 'Sem área')}
                    </select>
                  </label>
                  <label style={e.rotulo}>
                    Se o mesmo Id chegar de novo
                    <select value={entrada.duplicado} onChange={ev => alterarEntrada(indice, { duplicado: ev.target.value as IEntradaEdicao['duplicado'] })} style={e.input}>
                      <option value="ignorar">Ignorar (já tem registro aberto ou concluído)</option>
                      <option value="criar">Criar outro registro</option>
                    </select>
                  </label>
                  </>
                  )}
                </div>
                {entrada.acao === 'avancar' && (
                  <div style={e.ajuda}>
                    O recebimento traz o id de origem (ex.: o id da oportunidade). O portal acha o registro em andamento com esse valor no campo
                    acima e, se ele estiver nessa etapa, aperta o botão e grava os campos do de/para abaixo. Em outra etapa, o aviso fica “ignorado”.
                  </div>
                )}
                {entrada.acao !== 'avancar' && (
                <>
                <div style={e.grade}>
                  <label style={e.rotulo}>
                    Título do registro
                    <input value={entrada.titulo} placeholder="{oportunidade} — {cliente}" onChange={ev => alterarEntrada(indice, { titulo: ev.target.value })} style={e.input} />
                  </label>
                  <label style={e.rotulo}>
                    Descrição
                    <input value={entrada.descricao} placeholder="Aberta pelo sistema X ({numero})." onChange={ev => alterarEntrada(indice, { descricao: ev.target.value })} style={e.input} />
                  </label>
                </div>
                <div style={e.grade}>
                  <label style={e.rotulo}>
                    Campo com o e-mail do solicitante
                    <input value={entrada.campoEmail} placeholder="executivoEmail" onChange={ev => alterarEntrada(indice, { campoEmail: ev.target.value })} style={e.input} />
                  </label>
                  <label style={e.rotulo}>
                    E-mail padrão (se vier vazio)
                    <input value={entrada.padrao} placeholder="pessoa@empresa.com.br" onChange={ev => alterarEntrada(indice, { padrao: ev.target.value })} style={e.input} />
                  </label>
                  <label style={e.rotulo}>
                    Campos do tipo Usuário (chegam como e-mail)
                    <input value={entrada.camposUsuario} placeholder="executivoVendas, responsavel" onChange={ev => alterarEntrada(indice, { camposUsuario: ev.target.value })} style={e.input} />
                  </label>
                </div>
                </>
                )}
                <label style={{ ...e.rotulo, display: 'flex', gap: '6px', alignItems: 'center', fontWeight: 500 }}>
                  <input type="checkbox" checked={entrada.copiarTudo} onChange={ev => alterarEntrada(indice, { copiarTudo: ev.target.checked })} />
                  Levar todos os dados cujas chaves já são iguais às do fluxo
                </label>
                <div style={{ ...e.rotulo, marginTop: '8px' }}>De/para (chave recebida → chave no portal; vazio = não levar)</div>
                <ListaPares pares={entrada.pares} rotuloDe="chave recebida" rotuloPara="chave no portal" onMudar={lista => alterarEntrada(indice, { pares: lista })} />
              </div>
            ))}
            <button type="button" style={{ ...e.botao, marginTop: '10px' }} onClick={() => alterar(c => { c.entradas.push(entradaEmBranco(ambientes[0] ? ambientes[0].valor : '')); })}>+ Entrada</button>
          </div>

          {/* Saídas */}
          <div style={{ marginTop: '18px' }}>
            <strong style={{ fontSize: '13px', color: '#0b1f3a' }}>Saídas — o portal avisa o sistema de fora</strong>
            <div style={e.ajuda}>
              Se um campo do registro usado no endereço ({'{campo:x}'}) estiver vazio, a saída não dispara: é como o portal sabe que o registro não veio daquele sistema.
            </div>
            {edicao.saidas.map((saida, indice) => (
              <div key={indice} style={e.cartao}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '12px' }}>Saída {indice + 1}{saida.chave ? ` · ${saida.chave}` : ''}</strong>
                  <button type="button" style={e.botaoLink} onClick={() => alterar(c => { c.saidas.splice(indice, 1); })}>Remover</button>
                </div>
                <div style={e.grade}>
                  <label style={e.rotulo}>
                    Chave da saída
                    <input value={saida.chave} placeholder="situacao-proposta" onChange={ev => alterarSaida(indice, { chave: ev.target.value.toLowerCase() })} style={e.input} />
                  </label>
                  <label style={e.rotulo}>
                    Registros do ambiente
                    <select value={saida.ambiente} onChange={ev => alterarSaida(indice, { ambiente: ev.target.value })} style={e.input}>
                      {opcoes(ambientes, saida.ambiente, 'Escolha…')}
                    </select>
                  </label>
                  <label style={e.rotulo}>
                    Método
                    <select value={saida.metodo} onChange={ev => alterarSaida(indice, { metodo: ev.target.value })} style={e.input}>
                      {METODOS_SAIDA.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                </div>
                <div style={e.rotulo}>Quando o registro…</div>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {EVENTOS_SAIDA.map(evento => (
                    <label key={evento} style={{ fontSize: '12px', display: 'flex', gap: '4px', alignItems: 'center' }}>
                      <input
                        type="checkbox"
                        checked={saida.eventos.indexOf(evento) >= 0}
                        onChange={ev => alterarSaida(indice, {
                          eventos: ev.target.checked ? saida.eventos.concat([evento]) : saida.eventos.filter(item => item !== evento)
                        })}
                      />
                      {ROTULO_EVENTO[evento]}
                    </label>
                  ))}
                </div>
                <label style={e.rotulo}>
                  Endereço chamado
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
                    <input value={saida.url} placeholder="{url}/api/..." onChange={ev => alterarSaida(indice, { url: ev.target.value })} style={{ ...e.input, marginTop: 0 }} />
                    <SeletorMarcador onEscolher={m => alterarSaida(indice, { url: `${saida.url}${m}` })} />
                  </div>
                </label>
                <div style={e.ajuda}>{'{url}'} = endereço salvo na aba Dados ({integracao.url || 'vazio'}). Sem ? ou # — credenciais nunca vão na URL.</div>
                <div style={{ ...e.rotulo, marginTop: '8px' }}>Corpo enviado (campo no sistema de fora → valor)</div>
                <ListaPares pares={saida.corpo} rotuloDe="campo no sistema de fora" rotuloPara="valor ou marcador" comMarcador={true} onMudar={lista => alterarSaida(indice, { corpo: lista })} />
              </div>
            ))}
            <button type="button" style={{ ...e.botao, marginTop: '10px' }} onClick={() => alterar(c => { c.saidas.push(saidaEmBranco(ambientes[0] ? ambientes[0].valor : '')); })}>+ Saída</button>
          </div>
        </div>
      )}

      {(validacao.erros.length > 0 || validacao.avisos.length > 0) && (
        <div style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '8px', background: validacao.erros.length ? '#fde7e9' : '#fff7e6', fontSize: '12px' }}>
          {validacao.erros.length > 0 && <strong style={{ color: '#a4262c' }}>Corrija antes de salvar:</strong>}
          <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
            {validacao.erros.map(item => <li key={item} style={{ color: '#a4262c' }}>{item}</li>)}
            {validacao.avisos.map(item => <li key={item} style={{ color: '#8a5a00' }}>{item}</li>)}
          </ul>
        </div>
      )}
      {aviso && <div style={e.aviso(aviso.ok)}>{aviso.texto}</div>}

      <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
        <button type="button" style={e.botaoPrimario} disabled={ocupado || !alterado || validacao.erros.length > 0} onClick={() => { salvar().catch(() => undefined); }}>
          {ocupado ? 'Salvando...' : 'Salvar regras'}
        </button>
        <button type="button" style={e.botao} disabled={ocupado || !alterado} onClick={descartar}>Descartar alterações</button>
      </div>
    </div>
  );
};

export default RegrasConectorEditor;
