import * as React from 'react';

import {
  FornecedoresService
} from '../../services/fornecedores/FornecedoresService';

import {
  IAcessoColaboradores,
  IUsuarioModuloFornecedores,
  NIVEIS_COLABORADORES,
  NIVEL_COLABORADORES_PADRAO,
  NivelColaboradores,
  PERMISSOES_FORNECEDORES,
  PermissaoFornecedores,
  rotuloNivelColaboradores
} from '../../services/fornecedores/acessoColaboradores';

import {
  Aviso,
  COR,
  Selo,
  campo,
  celula,
  celulaCabecalho
} from '../Kits/kitsComum';

// ============================================================
// FORNECEDORES — ACESSOS (só o administrador do módulo)
//
// Quem vê os prestadores terceiros: para cada pessoa com o
// módulo Fornecedores liberado, Não vê / Vê sem CPF / Vê tudo.
// Permissões extras (dgt_permissoes): Gerencia tipos de documento e
// Executa consultas manuais.
// Sem regra própria vale o padrão (Vê sem CPF). Administradores do
// portal e do módulo veem sempre tudo.
// ============================================================

const dataHoraBr = (iso: string): string => {
  const d = iso ? new Date(iso) : undefined;
  return d && !isNaN(d.getTime()) ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
};

const AcessosFornecedoresView: React.FC<{
  servico: FornecedoresService;
  usuarioNome: string;
}> = ({ servico, usuarioNome }) => {

  const [usuarios, setUsuarios] = React.useState<IUsuarioModuloFornecedores[] | undefined>(undefined);
  const [acessos, setAcessos] = React.useState<IAcessoColaboradores[]>([]);
  const [disponivel, setDisponivel] = React.useState(true);
  const [permissoesDisponiveis, setPermissoesDisponiveis] = React.useState(true);
  const [filtro, setFiltro] = React.useState('');
  const [gravando, setGravando] = React.useState('');
  const [erro, setErro] = React.useState('');
  const [aviso, setAviso] = React.useState('');

  const carregar = React.useCallback(async (): Promise<void> => {
    setErro('');
    try {
      const [lista, r] = await Promise.all([servico.listarUsuariosDoModulo(), servico.listarAcessosColaboradores()]);
      setUsuarios(lista);
      setAcessos(r.acessos);
      setDisponivel(r.disponivel);
      setPermissoesDisponiveis(r.permissoesDisponiveis);
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    }
  }, [servico]);

  React.useEffect(() => {
    carregar().catch(() => undefined);
  }, [carregar]);

  const regraDe = (id: string): IAcessoColaboradores | undefined => acessos.filter(a => a.usuarioId === id)[0];

  const alterar = async (u: IUsuarioModuloFornecedores, nivel: NivelColaboradores): Promise<void> => {
    setGravando(u.id);
    setErro('');
    setAviso('');
    try {
      await servico.definirAcessoColaboradores(u, nivel, regraDe(u.id), usuarioNome);
      setAviso(`${u.nome}: ${rotuloNivelColaboradores(nivel).toLowerCase()}.`);
      await carregar();
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setGravando('');
    }
  };

  const alterarPermissao = async (u: IUsuarioModuloFornecedores, permissao: PermissaoFornecedores, marcada: boolean): Promise<void> => {
    const regra = regraDe(u.id);
    const atuais = regra ? regra.permissoes : [];
    const novas = marcada ? [...atuais, permissao] : atuais.filter(p => p !== permissao);
    const rotulo = (PERMISSOES_FORNECEDORES.filter(p => p.id === permissao)[0] || { rotulo: permissao }).rotulo;
    setGravando(u.id);
    setErro('');
    setAviso('');
    try {
      await servico.definirAcessoColaboradores(u, regra ? regra.nivel : NIVEL_COLABORADORES_PADRAO, regra, usuarioNome, novas);
      setAviso(`${u.nome}: "${rotulo}" ${marcada ? 'concedida' : 'retirada'}.`);
      await carregar();
    } catch (e) {
      setErro(String((e as Error)?.message || e));
    } finally {
      setGravando('');
    }
  };

  const termo = filtro.trim().toLowerCase();
  const visiveis = (usuarios || []).filter(u => !termo || u.nome.toLowerCase().indexOf(termo) >= 0 || u.email.toLowerCase().indexOf(termo) >= 0);

  return (
    <div>
      <div style={{ fontSize: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em', margin: '0 0 6px' }}>Prestadores terceiros: quem vê</div>
      <p style={{ margin: '0 0 12px', fontSize: '13.5px', color: COR.texto2, maxWidth: '80ch', lineHeight: 1.5 }}>
        Defina, para cada pessoa com o módulo Fornecedores, o que ela vê dos prestadores terceiros (nomes, funções,
        documentos como ASO e NR, e CPF). Sem regra própria vale o padrão: <strong>{rotuloNivelColaboradores(NIVEL_COLABORADORES_PADRAO)}</strong>.
        Administradores veem sempre tudo.
      </p>

      <ul style={{ margin: '0 0 12px', paddingLeft: '18px', fontSize: '13px', color: COR.texto2, lineHeight: 1.7 }}>
        {NIVEIS_COLABORADORES.map(n => <li key={n.id}><strong style={{ color: COR.azul }}>{n.rotulo}:</strong> {n.descricao}</li>)}
      </ul>

      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}

      <div style={{ fontSize: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.02em', margin: '14px 0 6px' }}>Permissões extras</div>
      <ul style={{ margin: '0 0 12px', paddingLeft: '18px', fontSize: '13px', color: COR.texto2, lineHeight: 1.7 }}>
        {PERMISSOES_FORNECEDORES.map(p => <li key={p.id}><strong style={{ color: COR.azul }}>{p.rotulo}:</strong> {p.descricao}</li>)}
      </ul>
      {disponivel && !permissoesDisponiveis && (
        <Aviso tipo="info">
          A coluna de permissões (dgt_permissoes) ainda não existe em dgt_fornecedoracesso. Rode scripts/dataverse/criar-tabelas-fornecedores.ps1 para liberar as permissões extras.
        </Aviso>
      )}

      {!disponivel && (
        <Aviso tipo="info">
          A tabela de acessos ainda não existe no Dataverse: todos seguem o padrão. Rode scripts/dataverse/criar-tabelas-fornecedores.ps1 e recarregue a página.
        </Aviso>
      )}

      {!usuarios && !erro && <div style={{ padding: '20px', color: COR.texto2 }}>Carregando pessoas…</div>}

      {usuarios && (
        <>
          <input aria-label="Buscar pessoa" style={{ ...campo, maxWidth: '360px', marginBottom: '10px' }} value={filtro}
            onChange={e => setFiltro(e.target.value)} placeholder="Buscar por nome ou e-mail" />

          {visiveis.length === 0 && <Aviso tipo="info">Nenhuma pessoa com o módulo Fornecedores encontrada.</Aviso>}

          {visiveis.length > 0 && (
            <div style={{ overflowX: 'auto', border: `1px solid ${COR.cinzaClaro}`, borderRadius: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', background: COR.branco }}>
                <thead>
                  <tr>
                    <th style={celulaCabecalho}>Pessoa</th>
                    <th style={celulaCabecalho}>Prestadores terceiros</th>
                    <th style={celulaCabecalho}>Permissões extras</th>
                    <th style={celulaCabecalho}>Última alteração</th>
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map(u => {
                    const regra = regraDe(u.id);
                    return (
                      <tr key={u.id}>
                        <td style={celula}>
                          <div style={{ fontWeight: 600 }}>{u.nome}</div>
                          <div style={{ fontSize: '12px', color: COR.texto2 }}>{u.email}</div>
                        </td>
                        <td style={celula}>
                          {u.administra
                            ? <Selo tom="ciano">administrador: vê tudo</Selo>
                            : (
                              <select
                                aria-label={`Acesso de ${u.nome} aos prestadores terceiros`}
                                style={{ ...campo, width: 'auto', minWidth: '180px' }}
                                disabled={!disponivel || gravando === u.id}
                                value={regra ? regra.nivel : NIVEL_COLABORADORES_PADRAO}
                                onChange={e => { alterar(u, e.target.value as NivelColaboradores).catch(() => undefined); }}
                              >
                                {NIVEIS_COLABORADORES.map(n => (
                                  <option key={n.id} value={n.id}>{n.rotulo}{!regra && n.id === NIVEL_COLABORADORES_PADRAO ? ' (padrão)' : ''}</option>
                                ))}
                              </select>
                            )}
                          {gravando === u.id && <span style={{ marginLeft: '8px', fontSize: '12px', color: COR.texto2 }}>Gravando…</span>}
                        </td>
                        <td style={{ ...celula, fontSize: '13px' }}>
                          {PERMISSOES_FORNECEDORES.map(p => {
                            // administrador já gerencia tipos e prestadores; consultas manuais exigem a marcação
                            const implicita = u.administra && (p.id === 'tiposDocumento' || p.id === 'prestadores');
                            const marcada = implicita || (!!regra && regra.permissoes.indexOf(p.id) >= 0);
                            return (
                              <label key={p.id} style={{ display: 'flex', gap: '6px', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                <input type="checkbox" checked={marcada}
                                  disabled={implicita || !disponivel || !permissoesDisponiveis || gravando === u.id}
                                  onChange={e => { alterarPermissao(u, p.id, e.target.checked).catch(() => undefined); }} />
                                {p.rotulo}{implicita ? ' (administrador)' : ''}
                              </label>
                            );
                          })}
                        </td>
                        <td style={{ ...celula, fontSize: '12.5px', color: COR.texto2 }}>
                          {regra ? `${regra.alteradoPor || '—'} · ${dataHoraBr(regra.alteradoEm)}` : 'padrão'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p style={{ fontSize: '12.5px', color: COR.texto2, marginTop: '12px', maxWidth: '80ch', lineHeight: 1.5 }}>
            O CPF também depende do perfil de segurança de campo <strong>DGT - Fornecedores - CPF de colaboradores</strong> no Dataverse:
            quem está em &quot;Vê tudo&quot; sem esse perfil vê o CPF vazio. Esta regra vale nas telas do portal; as funções de segurança
            do Dataverse continuam valendo por baixo.
          </p>
        </>
      )}
    </div>
  );
};

export default AcessosFornecedoresView;
