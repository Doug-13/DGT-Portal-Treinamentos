# Integração CRM Dynamics ↔ Portal DGT (Proposta Técnica)

Oportunidade no CRM (DGT - CRM - POC) ↔ Proposta Técnica no Portal (ambiente Proposta Técnica) ↔ B.O.M. da Arquitetura de Soluções.
Nenhuma credencial fica nestes arquivos: todos os scripts usam autenticação interativa (Az.Accounts).

## Processo

| # | Onde | O que acontece |
|---|------|----------------|
| 1 | CRM | Oportunidade criada → aviso `proposta-tecnica` → Portal cria a PT (Diagnóstico técnico) |
| 2 | Portal | Arquitetura conclui o diagnóstico (arquivo) → PT em "Aguardando CRM: DEIP"; CRM recebe código, etapa, link e arquivos |
| 3 | CRM | Apresentação de soluções: só sai com a DEIP criada (aba DEIPs) → vai sozinha (`deip-enviada`, com dados completos e itens) |
| 4 | Portal | Avaliação da DEIP: **Aprovar** ou **Solicitar ajustes** (CRM mostra "Documento retornou para ajustes"; DEIP corrigida volta sozinha) |
| 5 | Portal | DEIP aprovada → Criar B.O.M. (subprocesso → módulo da Arquitetura); B.O.M. aprovado → PT concluída → CRM "Concluído" |
| 6 | CRM | Engajamento político só sai com a DEIP aprovada |

Travas por etapa: CRM › Configurações › **Metas de etapa** (colunas "Portal: …").

## Arquivos

- `formulario-oportunidade/oportunidade_portal.js` — script do formulário (web resource `dgt_/integracao/oportunidade_portal.js`). Publicado por `DGT_CRM_Fase24i_SecoesPortal.ps1`, que embute a versão atual.
- `fluxo-proposta-tecnica/pacote-proposta-tecnica-fluxo-crm.json` — pacote do processo/fluxo da Proposta Técnica (Processos › Importar).
- `scripts-crm/`
  - `DGT_CRM_Fase23_IntegracaoPortal.ps1`, `DGT_CRM_Fase24_EtapasPortal.ps1` — colunas Portal, Metas de etapa, formulário (base).
  - `DGT_CRM_Fase24i_SecoesPortal.ps1` — seções Diagnóstico / DEIP / B.O.M. (somente leitura) + script atual. Substitui as fases 24b–24h.
  - `DGT_CRM_Fase24l_DeipAposApresentacao.ps1` — Metas de etapa atuais (DEIP após a Apresentação; aprovação para sair de Engajamento) + script atual.
  - `DGT_CRM_Fase24j_TravaDeipDiagnostico.ps1` — DEIP só pode ser criada depois do Diagnóstico técnico concluído no Portal (`deip_trava.js` nos formulários da DEIP).
  - `DGT_CRM_GerarSolucaoPortal_1_3_2.ps1` — gera `DGTCRMIntegracaoPortal_1_3_2_0.zip` (fluxos "Enviar oportunidade ao Portal" e "Etapas do Portal na oportunidade") com os nomes de campo do ambiente.
  - `DGT_CRM_DiagnosticoEtapas.ps1` — diagnóstico (somente leitura) de uma oportunidade.
- `scripts-portal/` — regras da integração CRM-DYNAMICS, campos da DEIP, plugins e diagnósticos do Portal.

## Depois de importar a solução no CRM

A importação desliga o fluxo "DGT - Etapas do Portal na oportunidade". A conexão (Dataverse) é da conta
**automacao.processos@dgt.com.br** e não pode ser compartilhada com usuários: **ative os fluxos logado com a conta Automação**
(Soluções › DGT - CRM Integração com o Portal DGT › ⋮ › Ativar).

## Oportunidade no CIGAM (DEIP aprovada)

Dois momentos diferentes no CIGAM:

| Momento | O que vai para o CIGAM | Como |
|---|---|---|
| DEIP aprovada | A **oportunidade** (cliente, contato, representante, situação EA, conceito pela temperatura) | Tarefa nativa "Criar oportunidade no CIGAM" → Custom API `dgt_CriarOportunidadeCigam` → API oficial (`Login/Autenticar` + `comercial/ve/Oportunidade/Criar`) |
| B.O.M. aprovado | O **B.O.M.** (Orçamento de Projetos: linhas, materiais, horas) | Tarefa "Lançar B.O.M. no CIGAM" → webhook MAAX (como antes) |

- O número criado fica em `cigamOportunidade` na Proposta Técnica, vai para o CRM (`dgt_numerooportunidadecigam`, saída `situacao-proposta`) e para a demanda do B.O.M. (`dgt_bom_oportunidadecigam`).
- Códigos vindos do CRM: Conta › Código CIGAM (`cigamCliente`), Contato › Código CIGAM `<cliente>-<sequência>` (`cigamContato`), Usuário › Representante CIGAM (`cigamRepresentante`). Sem eles, a aprovação da DEIP não é concluída e a mensagem diz o que corrigir.
- Não duplica: cada criação fica em Recebimentos de integração (integração `CIGAM-OPORTUNIDADE`); refazer a ação devolve o mesmo número.
- Credencial: Integrações › `CIGAM-OPORTUNIDADE` (endereço `https://dgtportaishml.cigam.cloud/api/api` em Homologação; Segredo = senha do usuário de integração). O login fica na tarefa do fluxo.
- Ordem: `scripts-crm/DGT_CRM_ContasTesteCIGAM.ps1` e `DGT_CRM_ContatosTesteCIGAM.ps1` (testes) → `scripts-crm/DGT_CRM_Fase24s_OportunidadeCigam.ps1` → `scripts-portal/DGT_Portal_OportunidadeCigam.ps1` → salvar a senha na integração → publicar a versão nova do portal.
- Pendente com a MAAX: o webhook do B.O.M. passar a vincular o orçamento à oportunidade já criada (hoje ele não recebe o número).
