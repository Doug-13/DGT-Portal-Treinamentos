import * as React from 'react';

import {
  ContratosService
} from '../../services/contratos/ContratosService';

import {
  EsferaManual
} from '../../services/contratos/esquemaContratos';

import {
  IAvisoContratoFila,
  IContrato,
  IContratoOportunidade
} from '../../services/contratos/modeloContratos';

import {
  bloqueioOportunidade,
  crmDaEsfera,
  exigeJustificativa,
  sugestaoEsferaPorObjeto
} from '../../services/contratos/regrasContratos';

import {
  ROTULO_PAPEL,
  destinatariosPorEsfera
} from '../../services/contratos/avisoVencimento';

import {
  FEATURE_FLAGS
} from '../../constants/featureFlags';

import {
  Aviso,
  COR,
  Modal,
  Selo,
  ajuda,
  botao,
  campo,
  celula,
  celulaCabecalho,
  painel,
  rotulo
} from '../Kits/kitsComum';

import {
  CelulaOportunidade,
  Dias,
  SeloEsfera,
  dataBr,
  dataHoraBr,
  textoAviso,
  valorBr
} from './contratosComum';

// ============================================================
// CONTRATOS — DETALHE
//
// Todos os campos sincronizados, observação completa, histórico de
// avisos (fila de e-mails) e de oportunidades, e o botão "Criar
// oportunidade". O botão fica atrás da flag CONTRATOS_OPORTUNIDADE
// (fase 4): desligada, aparece desabilitado; ligada, registra a linha
// "Enviada" depois da confirmação (observação em destaque, CRM de
// destino e justificativa quando já houver Enviada/Criada no mesmo
// término).
// ============================================================

const Campo: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <div>
    <div style={{ fontSize: '11.5px', fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: COR.texto2, marginBottom: '3px' }}>{titulo}</div>
    <div style={{ fontSize: '14px', color: COR.azul, wordBreak: 'break-word' }}>{children}</div>
  </div>
);

const Titulo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: '14px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em', margin: '20px 0 8px' }}>{children}</div>
);

const ConfirmarOportunidade: React.FC<{
  contrato: IContrato;
  reenvio: boolean;
  fechar: () => void;
  confirmar: (justificativa: string) => Promise<void>;
}> = ({ contrato, reenvio, fechar, confirmar }) => {
  const [justificativa, setJustificativa] = React.useState('');
  const [gravando, setGravando] = React.useState(false);
  const [erro, setErro] = React.useState('');
  const crm = crmDaEsfera(contrato.esfera);

  const ok = (): void => {
    if (reenvio && justificativa.trim().length < 5) {
      setErro('Informe a justificativa (mínimo 5 caracteres).');
      return;
    }
    setGravando(true);
    setErro('');
    confirmar(justificativa.trim()).catch(e => {
      setErro(String((e as Error)?.message || e));
      setGravando(false);
    });
  };

  return (
    <Modal
      titulo="Criar oportunidade"
      subtitulo={`Contrato ${contrato.codigo} — ${contrato.contratanteNome}`}
      aoFechar={() => { if (!gravando) { fechar(); } }}
      largura={620}
      rodape={(
        <>
          <button type="button" style={botao('secundario', gravando)} disabled={gravando} onClick={fechar}>Cancelar</button>
          <button type="button" style={botao('principal', gravando)} disabled={gravando} onClick={ok}>{gravando ? 'Registrando…' : `Criar no ${crm}`}</button>
        </>
      )}
    >
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      <div style={{ ...rotulo, marginBottom: '6px' }}>Observação do contrato — leia antes de criar</div>
      <div style={{ padding: '12px 14px', borderRadius: '8px', background: COR.indigoClaro, borderLeft: `4px solid ${COR.indigo}`, fontSize: '15px', fontWeight: 600, lineHeight: 1.5, whiteSpace: 'pre-wrap', marginBottom: '14px' }}>
        {contrato.observacao || 'Sem observação no CIGAM.'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px 14px', marginBottom: '6px' }}>
        <Campo titulo="CRM de destino">{crm} ({contrato.esfera})</Campo>
        <Campo titulo="Término">{dataBr(contrato.dataTermino)}</Campo>
        <Campo titulo="Nome da oportunidade">{`Renovação ${contrato.codigo} — ${contrato.contratanteNome}`}</Campo>
      </div>
      {reenvio && (
        <>
          <Aviso tipo="alerta">Já existe uma oportunidade enviada ou criada para este término. Para criar outra, informe o motivo.</Aviso>
          <label style={rotulo} htmlFor="ctr-justificativa">Justificativa</label>
          <textarea id="ctr-justificativa" style={{ ...campo, resize: 'vertical' }} rows={3} maxLength={2000} value={justificativa} onChange={e => setJustificativa(e.target.value)} />
        </>
      )}
    </Modal>
  );
};

const DetalheContratoView: React.FC<{
  servico: ContratosService;
  contrato: IContrato;
  hoje: Date;
  administra: boolean;
  usuarioNome: string;
  ultimaSincronizacao: string;
  voltar: () => void;
  aoAlterar: (aviso: string) => Promise<void>;
}> = ({ servico, contrato, hoje, administra, usuarioNome, ultimaSincronizacao, voltar, aoAlterar }) => {

  const [oportunidades, setOportunidades] = React.useState<IContratoOportunidade[] | undefined>(undefined);
  const [avisos, setAvisos] = React.useState<{ disponivel: boolean; avisos: IAvisoContratoFila[] } | undefined>(undefined);
  const [erro, setErro] = React.useState('');
  const [confirmando, setConfirmando] = React.useState(false);
  const [gravando, setGravando] = React.useState(false);

  const carregar = React.useCallback(async (): Promise<void> => {
    setErro('');
    try {
      const [ops, avs] = await Promise.all([servico.listarOportunidades(contrato.id), servico.listarAvisos(contrato.codigo)]);
      setOportunidades(ops);
      setAvisos(avs);
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    }
  }, [servico, contrato.id, contrato.codigo]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  const bloqueio = bloqueioOportunidade(contrato);
  const flagLigada = FEATURE_FLAGS.CONTRATOS_OPORTUNIDADE;
  const reenvio = exigeJustificativa(oportunidades || [], contrato.dataTermino);
  const sugestao = sugestaoEsferaPorObjeto(contrato.objeto);
  const podeClassificar = administra && (contrato.esfera === 'Sem esfera' || !!contrato.esferaManual);

  const classificar = (esfera: EsferaManual): void => {
    if (!window.confirm(`Classificar o contrato ${contrato.codigo} como ${esfera}?`)) {
      return;
    }
    setGravando(true);
    setErro('');
    servico.classificarEsfera(contrato, esfera, usuarioNome)
      .then(() => aoAlterar(`Contrato ${contrato.codigo} classificado como ${esfera}.`))
      .catch(e => setErro(String((e as Error)?.message || e)))
      .then(() => setGravando(false), () => setGravando(false));
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <button type="button" style={botao('secundario')} onClick={voltar}>← Voltar</button>
        <div style={{ flex: 1, minWidth: '240px' }}>
          <div style={{ fontSize: '19px', fontWeight: 700 }}>Contrato {contrato.codigo}</div>
          <div style={{ fontSize: '13.5px', color: COR.texto2 }}>{contrato.descricao || 'Sem descrição'}</div>
        </div>
        <SeloEsfera contrato={contrato} />
        {!contrato.ativoCigam && <Selo tom="cinza">inativo no CIGAM</Selo>}
      </div>

      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      <div style={{ ...painel, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px 18px' }}>
        <Campo titulo="Contratante">{[contrato.contratanteCodigo, contrato.contratanteNome].filter(Boolean).join(' - ') || '—'}</Campo>
        <Campo titulo="Município">{contrato.municipio ? `${contrato.municipio}${contrato.uf ? `/${contrato.uf}` : ''}` : '—'}</Campo>
        <Campo titulo="Unidade">{contrato.unidade || '—'}</Campo>
        <Campo titulo="Solução">{contrato.solucao || '—'}</Campo>
        <Campo titulo="Projeto">{contrato.projeto || '—'}</Campo>
        <Campo titulo="Tipo de empresa (CIGAM)">{contrato.tipoEmpresaCigam || 'vazio'}</Campo>
        <Campo titulo="Objeto (CIGAM)">{contrato.objeto || '—'}{sugestao ? ` · sugere ${sugestao}` : ''}</Campo>
        <Campo titulo="Esfera">
          {contrato.esfera}
          {contrato.esferaManual && (
            <div style={{ fontSize: '12px', color: COR.texto2 }}>
              classificado no portal{contrato.esferaManualPor ? ` por ${contrato.esferaManualPor}` : ''}{contrato.esferaManualEm ? ` em ${dataHoraBr(contrato.esferaManualEm)}` : ''}
            </div>
          )}
        </Campo>
        <Campo titulo="Início">{dataBr(contrato.dataInicio)}</Campo>
        <Campo titulo="Término">{dataBr(contrato.dataTermino)}</Campo>
        <Campo titulo="Dias para o término"><Dias contrato={contrato} hoje={hoje} /></Campo>
        <Campo titulo="Renovação automática">{contrato.renovacaoAutomatica ? 'Sim' : 'Não'}</Campo>
        <Campo titulo="Prazo indeterminado">{contrato.prazoIndeterminado ? 'Sim' : 'Não'}</Campo>
        <Campo titulo="Valor da parcela">{valorBr(contrato.valorParcela)}</Campo>
        <Campo titulo="Sincronizado em">{dataHoraBr(contrato.sincronizadoEm)}</Campo>
      </div>

      {podeClassificar && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
          <span style={{ fontSize: '13.5px' }}>{contrato.esferaManual ? 'Alterar a classificação:' : 'Classificar:'}</span>
          <button type="button" style={botao('secundario', gravando || contrato.esferaManual === 'Público')} disabled={gravando || contrato.esferaManual === 'Público'} onClick={() => classificar('Público')}>Público</button>
          <button type="button" style={botao('secundario', gravando || contrato.esferaManual === 'Privado')} disabled={gravando || contrato.esferaManual === 'Privado'} onClick={() => classificar('Privado')}>Privado</button>
        </div>
      )}

      <Titulo>Observação</Titulo>
      <div style={{ ...painel, whiteSpace: 'pre-wrap', lineHeight: 1.5, fontSize: '14px' }}>{contrato.observacao || 'Sem observação no CIGAM.'}</div>

      <Titulo>Aviso de 70 dias</Titulo>
      <div style={{ fontSize: '14px', marginBottom: '6px' }}>
        <strong>{textoAviso(contrato, hoje)}</strong>
        {contrato.esfera !== 'Sem esfera' && (
          <span style={{ color: COR.texto2 }}> · vai para: {destinatariosPorEsfera(contrato.esfera).map(p => ROTULO_PAPEL[p]).join(' e ')}</span>
        )}
      </div>
      {avisos && avisos.disponivel && avisos.avisos.length > 0 && (
        <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
            <thead>
              <tr>
                <th style={celulaCabecalho}>Gravado em</th>
                <th style={celulaCabecalho}>Término avisado</th>
                <th style={celulaCabecalho}>Para</th>
                <th style={celulaCabecalho}>Envio</th>
              </tr>
            </thead>
            <tbody>
              {avisos.avisos.map(a => (
                <tr key={a.id}>
                  <td style={celula}>{dataHoraBr(a.criadoEm)}</td>
                  <td style={celula}>{dataBr(a.termino)}</td>
                  <td style={celula}>{a.para || '—'}</td>
                  <td style={celula}>{a.status || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {avisos && avisos.disponivel && avisos.avisos.length === 0 && <div style={ajuda}>Nenhum aviso gravado na fila para este contrato.</div>}
      {avisos && !avisos.disponivel && <div style={ajuda}>Histórico da fila de e-mails indisponível para o seu usuário; a data do último aviso está acima.</div>}

      <Titulo>Oportunidades</Titulo>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
        {administra && (
          <button
            type="button"
            style={botao('principal', !flagLigada || !!bloqueio || !oportunidades)}
            disabled={!flagLigada || !!bloqueio || !oportunidades}
            title={!flagLigada ? 'Disponível na fase 4' : bloqueio || undefined}
            onClick={() => setConfirmando(true)}
          >
            Criar oportunidade
          </button>
        )}
        <span style={{ fontSize: '13px', color: COR.texto2 }}>
          {!flagLigada ? 'Disponível na fase 4.' : bloqueio || `Vai para o ${crmDaEsfera(contrato.esfera)}.`}
          {!administra && ' Criar oportunidade: administrador do módulo.'}
        </span>
      </div>
      {oportunidades && oportunidades.length > 0 && (
        <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
            <thead>
              <tr>
                <th style={celulaCabecalho}>Pedido em</th>
                <th style={celulaCabecalho}>Por</th>
                <th style={celulaCabecalho}>CRM</th>
                <th style={celulaCabecalho}>Término</th>
                <th style={celulaCabecalho}>Situação</th>
                <th style={celulaCabecalho}>Justificativa / mensagem</th>
              </tr>
            </thead>
            <tbody>
              {oportunidades.map(o => (
                <tr key={o.id}>
                  <td style={celula}>{dataHoraBr(o.criadoEm)}</td>
                  <td style={celula}>{o.solicitadoPor || '—'}</td>
                  <td style={celula}>{o.crm || '—'}</td>
                  <td style={celula}>{dataBr(o.termino)}</td>
                  <td style={celula}><CelulaOportunidade oportunidade={o} />{o.reenvio && <span style={{ fontSize: '12px', color: COR.texto2 }}> · reenvio</span>}</td>
                  <td style={{ ...celula, fontSize: '13px' }}>{[o.justificativa, o.mensagem].filter(Boolean).join(' · ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {oportunidades && oportunidades.length === 0 && <div style={ajuda}>Nenhuma oportunidade criada para este contrato.</div>}

      <div style={{ ...ajuda, marginTop: '18px' }}>
        Dados do CIGAM (somente leitura). Última sincronização concluída: {ultimaSincronizacao || '—'}.
      </div>

      {confirmando && (
        <ConfirmarOportunidade
          contrato={contrato}
          reenvio={reenvio}
          fechar={() => setConfirmando(false)}
          confirmar={async justificativa => {
            await servico.registrarOportunidade(contrato, oportunidades || [], justificativa, usuarioNome);
            setConfirmando(false);
            await carregar();
            await aoAlterar('Pedido de oportunidade registrado.');
          }}
        />
      )}
    </div>
  );
};

export default DetalheContratoView;
