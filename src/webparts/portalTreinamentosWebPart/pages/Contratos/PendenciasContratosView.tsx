import * as React from 'react';

import {
  ContratosService
} from '../../services/contratos/ContratosService';

import {
  EsferaManual
} from '../../services/contratos/esquemaContratos';

import {
  IContrato
} from '../../services/contratos/modeloContratos';

import {
  sugestaoEsferaPorObjeto
} from '../../services/contratos/regrasContratos';

import {
  Aviso,
  COR,
  ajuda,
  botao,
  celula,
  celulaCabecalho
} from '../Kits/kitsComum';

import {
  Dias,
  dataBr
} from './contratosComum';

// ============================================================
// CONTRATOS — PENDÊNCIAS DE CLASSIFICAÇÃO
//
// Contratos da lista sem esfera (tipo de empresa do CIGAM diferente de
// 10/15 ou vazio). Sem esfera não há aviso D-70 nem oportunidade.
// Quem administra o módulo escolhe Público ou Privado: grava
// dgt_esferamanual e recalcula dgt_esfera na mesma atualização — o
// aviso sai na execução seguinte do fluxo. O CIGAM não é alterado; a
// escolha vale até o tipo de empresa ser preenchido lá (manual tem
// prioridade). O objeto do contrato só SUGERE.
// ============================================================

const PendenciasContratosView: React.FC<{
  servico: ContratosService;
  pendentes: IContrato[];
  hoje: Date;
  administra: boolean;
  usuarioNome: string;
  abrir: (c: IContrato) => void;
  aoClassificar: (aviso: string) => Promise<void>;
}> = ({ servico, pendentes, hoje, administra, usuarioNome, abrir, aoClassificar }) => {

  const [gravando, setGravando] = React.useState<string | undefined>(undefined);
  const [erro, setErro] = React.useState('');

  const classificar = (c: IContrato, esfera: EsferaManual): void => {
    if (!window.confirm(`Classificar o contrato ${c.codigo} (${c.contratanteNome || 'sem contratante'}) como ${esfera}?\n\nO aviso D-70 passa a sair para os responsáveis da esfera ${esfera} e a oportunidade vai para o ${esfera === 'Público' ? 'CRM Dynamics' : 'RD Station'}.`)) {
      return;
    }
    setGravando(c.id);
    setErro('');
    servico.classificarEsfera(c, esfera, usuarioNome)
      .then(() => aoClassificar(`Contrato ${c.codigo} classificado como ${esfera}.`))
      .catch(e => setErro(String((e as Error)?.message || e)))
      .then(() => setGravando(undefined), () => setGravando(undefined));
  };

  return (
    <div>
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      <p style={{ ...ajuda, marginTop: 0, marginBottom: '12px', maxWidth: '90ch' }}>
        Contratos da lista sem esfera no CIGAM (tipo de empresa diferente de 10 ou 15). Enquanto não forem classificados,
        não recebem o aviso de 70 dias e não podem gerar oportunidade.
        {administra
          ? ' A escolha fica gravada só no portal e vale até o tipo de empresa ser preenchido no CIGAM.'
          : ' Quem classifica é o administrador do módulo Contratos.'}
      </p>

      {pendentes.length === 0
        ? <Aviso tipo="ok">Nenhuma pendência: todos os contratos da lista têm esfera.</Aviso>
        : (
          <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
              <thead>
                <tr>
                  <th style={celulaCabecalho}>Contrato</th>
                  <th style={celulaCabecalho}>Contratante</th>
                  <th style={celulaCabecalho}>Solução</th>
                  <th style={celulaCabecalho}>Término</th>
                  <th style={celulaCabecalho}>Dias</th>
                  <th style={celulaCabecalho}>Tipo no CIGAM</th>
                  <th style={celulaCabecalho}>Sugestão</th>
                  {administra && <th style={celulaCabecalho}>Classificar</th>}
                </tr>
              </thead>
              <tbody>
                {pendentes.map(c => {
                  const sugestao = sugestaoEsferaPorObjeto(c.objeto);
                  const ocupado = gravando === c.id;
                  return (
                    <tr key={c.id}>
                      <td style={{ ...celula, whiteSpace: 'nowrap' }}>
                        <button type="button" onClick={() => abrir(c)} style={{ ...botao('discreto'), padding: 0, minHeight: 0, textDecoration: 'underline', fontSize: '14px' }}>{c.codigo}</button>
                      </td>
                      <td style={celula}>
                        <div style={{ fontWeight: 600 }}>{c.contratanteNome || '—'}</div>
                        {c.contratanteCodigo && <div style={{ fontSize: '12px', color: COR.texto2 }}>{c.contratanteCodigo}{c.municipio ? ` · ${c.municipio}${c.uf ? `/${c.uf}` : ''}` : ''}</div>}
                      </td>
                      <td style={celula}>{c.solucao || '—'}</td>
                      <td style={{ ...celula, whiteSpace: 'nowrap' }}>{dataBr(c.dataTermino)}</td>
                      <td style={celula}><Dias contrato={c} hoje={hoje} /></td>
                      <td style={celula}>{c.tipoEmpresaCigam || <span style={{ color: COR.texto2 }}>vazio</span>}</td>
                      <td style={{ ...celula, fontSize: '13px' }}>
                        {sugestao
                          ? <span title={`Pelo objeto do contrato (${c.objeto}). Só sugestão: confira antes de classificar.`}>sugere {sugestao}</span>
                          : <span style={{ color: COR.texto2 }}>—</span>}
                      </td>
                      {administra && (
                        <td style={{ ...celula, whiteSpace: 'nowrap' }}>
                          <button type="button" style={botao('secundario', !!gravando)} disabled={!!gravando} onClick={() => classificar(c, 'Público')}>{ocupado ? '…' : 'Público'}</button>{' '}
                          <button type="button" style={botao('secundario', !!gravando)} disabled={!!gravando} onClick={() => classificar(c, 'Privado')}>{ocupado ? '…' : 'Privado'}</button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
};

export default PendenciasContratosView;
