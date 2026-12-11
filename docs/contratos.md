# Contratos — contratos de cobrança do CIGAM vencendo (fase 1)

O módulo **Contratos** substitui o relatório *"Contratos de Cobrança próximos da data
de término"*:

- lista os contratos de cobrança que vencem em até **180 dias** (e os vencidos);
- avisa os responsáveis por e-mail **70 dias** antes do término (Power Automate, pela
  fila padrão do portal);
- cria, **por botão**, a oportunidade de renovação no CRM da esfera do cliente
  (Dynamics para público, RD Station para privado). Isso é a fase 4, e até lá o botão
  fica atrás de uma flag.

```
CIGAM (produção) → MAAX → plugin SincronizarContratosCigamPlugin (fase 2)
        └─ dgt_contrato ─┬─ tela Contratos (portal)
                         └─ fluxo "DGT - Contratos - Aviso D-70" (fase 3)
                              └─ fila dgt_implemail → fluxo central de e-mail
Botão "Criar oportunidade" → Custom API dgt_CriarOportunidadeContrato (fase 4)
        └─ Dynamics (público) | RD Station (privado) → dgt_contratooportunidade
```

O portal **nunca** fala com o CIGAM nem com os CRMs pelo navegador. Plugins e fluxos
fazem as chamadas, com as credenciais na configuração segura do passo. Nenhuma
credencial, e-mail de pessoa, CPF ou CNPJ fica no código ou neste documento.

**Fora do escopo:** oportunidade no CIGAM, oportunidade automática sem confirmação
humana, alteração do contrato no CIGAM (o portal só lê) e contratos de pagamento
(natureza P). Os contratos **com fornecedores** continuam no módulo Fornecedores
(`docs/fornecedores.md`, seção 7d).

## 1. Fases

| Fase | Entrega | Depende de |
|---|---|---|
| **1 — Base (esta)** | Tabelas, regra testada em `services/contratos`, tela, módulo no menu, link direto, aviso no canto, botão "Sincronizar agora" (cria a linha) | — |
| 2 — Sincronização | Plugin `SincronizarContratosCigamPlugin` + fluxo "DGT - Contratos - Sincronizar" | Endpoint da MAAX |
| 3 — Aviso D-70 | Fluxo "DGT - Contratos - Aviso D-70" (seção 8) | E-mails das destinatárias |
| 4 — Oportunidades | Custom API `dgt_CriarOportunidadeContrato` (Dynamics primeiro, depois RD Station); flag `CONTRATOS_OPORTUNIDADE = true` | Vínculo de clientes e acesso aos CRMs |

## 2. Tabelas (Dataverse)

Criadas por `scripts/dataverse/criar-tabelas-contratos.ps1`. Situação, esfera e CRM
são **texto**, sem colunas de Escolha, como no restante do portal. Os nomes são os de
`services/contratos/esquemaContratos.ts`. **Nada é apagado:** contrato que sai do
CIGAM ativo fica com `dgt_ativocigam = false`.

### `dgt_contrato` — espelho do CIGAM + estado no portal

| Coluna | Tipo | Origem / regra |
|---|---|---|
| `dgt_name` | Texto 20, **chave alternativa `dgt_chave_contrato`** | `Cd_contrato` |
| `dgt_descricao` | Texto 60 | `Descricao` |
| `dgt_unidade` | Texto 3 | `Cd_unidade_de_n` |
| `dgt_solucao` | Texto 100 | Coluna Solução do relatório (ex.: "000001 - SOLUÇÃO"); origem a confirmar com a MAAX |
| `dgt_projeto` | Texto 100 | Coluna Projeto do relatório (ex.: "1000 - PROJETO"); origem a confirmar com a MAAX |
| `dgt_contratantecodigo` | Texto 6 | `Cd_contratante` |
| `dgt_contratantenome` | Texto 100 | `GEEMPRES.Nome_completo` |
| `dgt_municipio`, `dgt_uf` | Texto 100 / 2 | `GEEMPRES.Municipio`, `Uf` |
| `dgt_tipoempresacigam` | Texto 2 | `GEEMPRES.Tipo_de_empresa` |
| `dgt_objeto` | Texto 10 | `Cd_objeto`. Só **sugere** a esfera em Pendências |
| `dgt_esferamanual` | Texto 20 | vazio · `Público` · `Privado`. Definida na aba Pendências |
| `dgt_esferamanualpor`, `dgt_esferamanualem` | Texto 200 / Data e hora | Quem classificou e quando |
| `dgt_esfera` | Texto 20 | `Público` · `Privado` · `Sem esfera`. Regra: manual > tipo de empresa (10/15) > Sem esfera |
| `dgt_datainicio`, `dgt_datatermino` | Somente data | `Dt_inicio`, `Dt_termino` |
| `dgt_prazoindeterminado` | Sim/Não | Término vazio ou igual ao início |
| `dgt_renovacaoautomatica` | Sim/Não | `Im_renovacao` |
| `dgt_valorparcela` | Decimal (18,2) | `Vl_parcela` (sem moeda) |
| `dgt_observacao` | Texto 2000 | `Observacao`, quebras de linha trocadas por " \| " |
| `dgt_ativocigam` | Sim/Não | Situação A no CIGAM na última sincronização |
| `dgt_sincronizadoem` | Data e hora | Última vez que o contrato veio na sincronização |
| `dgt_avisoem` | Data e hora | Quando o aviso D-70 foi gravado na fila |
| `dgt_avisotermino` | Somente data | Término que gerou o aviso (novo término = novo aviso) |

**Código do contrato com `/`, `.` e espaço** (ex.: `039/2020`, `01.2021`, `LOC FRT`):
- a tela **nunca** monta URL com a chave (`dgt_contratos(dgt_name='…')`): lê por
  `$filter` com o valor escapado (`valorOData`);
- o plugin da fase 2 faz upsert **pelo SDK**, com `KeyAttributeCollection { dgt_name }`
  (`UpsertRequest`), nunca pela URL;
- no fluxo, o link do e-mail usa `encodeUriComponent(dgt_name)`.

### `dgt_contratooportunidade` — uma linha por tentativa

| Coluna | Tipo | Regra |
|---|---|---|
| `dgt_name` | Texto 200 | "Renovação \<contrato> — \<contratante>" |
| `dgt_contrato` | Pesquisa → `dgt_contrato` | |
| `dgt_crm` | Texto 20 | `Dynamics` · `RD Station`, pela esfera |
| `dgt_termino` | Somente data | Término do contrato no momento do clique |
| `dgt_situacao` | Texto 20 | `Enviada` · `Criada` · `Erro` |
| `dgt_idexterno`, `dgt_linkexterno` | Texto 100 / 500 | Id e link no CRM, quando o CRM devolver |
| `dgt_http`, `dgt_mensagem` | Texto 20 / 2000 | Resposta do CRM (sem token) |
| `dgt_justificativa` | Texto 2000 | Obrigatória para outra oportunidade no mesmo término |
| `dgt_reenvio` | Sim/Não | Marcada quando já havia Enviada/Criada no mesmo término |
| `dgt_solicitadopor` | Texto 200 | Quem clicou |

### `dgt_contratosincronizacao` — execução da sincronização

Segue o padrão de `dgt_cigamsincronizacao`. Colunas:
- `dgt_name`;
- `dgt_situacao` (Texto 20): `Pendente`, `Em andamento` (opcional, marcada pelo plugin ao começar), `Concluída` ou `Erro`;
- `dgt_solicitadopor`;
- `dgt_inicio` e `dgt_fim` (Data e hora);
- `dgt_lidos`, `dgt_criados`, `dgt_atualizados` e `dgt_desativados` (Inteiro);
- `dgt_erro` (Texto longo 4000, resumo sem credenciais).

A fila de e-mails `dgt_implemail` **não muda**: `dgt_motivo` tem 200 caracteres.

## 3. Executar o script

```powershell
.\scripts\dataverse\criar-tabelas-contratos.ps1 -UrlAmbiente https://<org>.crm2.dynamics.com -Solucao <NOME_DA_SOLUCAO>
```

- Pode ser executado mais de uma vez: só cria o que falta e publica as 3 tabelas.
- O índice da chave alternativa é criado **em segundo plano**. Confira em *Tabelas ›
  Contrato › Chaves* que o status é **Ativo** antes de registrar o plugin da fase 2.

## 4. Permissões

**No portal** (as permissões valem na tela; no Dataverse todos são administradores da
solução):
- **Ver o módulo:** libere o módulo **Contratos** em *Usuários e acessos*. Ele não vem
  liberado por padrão; o Administrador do portal sempre vê.
- **Administrador do módulo** (`admin:contratos`) ou Administrador do portal:
  - classificar a esfera (Pendências e detalhe);
  - "Sincronizar agora";
  - "Criar oportunidade", quando a flag estiver ligada;
  - receber o aviso no canto da tela das pendências.

**No Dataverse** (funções de segurança, quando forem separadas):

| Tabela | Quem usa o módulo | Administrador do módulo | Conta de automação |
|---|---|---|---|
| `dgt_contrato` | Ler | Ler, Gravar | Tudo, sem Excluir |
| `dgt_contratooportunidade` | Ler | Criar, Ler | Tudo, sem Excluir |
| `dgt_contratosincronizacao` | Ler | Criar, Ler | Tudo, sem Excluir |
| `dgt_implemail` (histórico de avisos no detalhe) | Ler (opcional) | Ler | Criar, Ler |

A tela grava em `dgt_contrato` só `dgt_esferamanual`, `dgt_esfera`,
`dgt_esferamanualpor` e `dgt_esferamanualem`.

## 5. Regras (código testado)

As regras estão em `services/contratos/regrasContratos.ts` e
`services/contratos/avisoVencimento.ts`. Os testes (`*.test.ts` na mesma pasta) usam a
base de 08/12/2026, com 11 contratos na lista.

| Regra | Definição |
|---|---|
| Contratos considerados | Natureza C e situação A (a sincronização só traz esses; quem sai fica `dgt_ativocigam = false`) |
| Vencimento | `dgt_datatermino` |
| Prazo indeterminado | Término vazio ou igual ao início: fora da lista e do aviso |
| Renovação automática | Só entram contratos **sem** renovação automática |
| Lista (aba Vencendo) | Término até hoje + 180 dias, incluindo vencidos; ordem do término mais antigo ao mais distante |
| Faixas (filtro) | Vencidos (< 0) · Até 70 dias (0 a 70) · 71 a 180 dias |
| Cor dos dias | ≤ 0 vermelho · 1 a 70 amarelo · > 70 azul |
| Esfera | Manual (Pendências) > tipo de empresa 10 = Público / 15 = Privado > Sem esfera |
| Sugestão (Pendências) | Objeto `00019`/`00027` → "sugere Público"; `00026` → "sugere Privado". Nunca define a esfera |
| Classificação manual | Grava `dgt_esferamanual` **e** recalcula `dgt_esfera` na mesma atualização; o aviso sai na execução seguinte |
| Aviso D-70 | Ativo, sem indeterminado, sem renovação, esfera ≠ Sem esfera, término ≤ hoje + 70 (inclui vencidos) e `dgt_avisotermino` vazio ou ≠ término |
| Repetição | Um aviso por contrato e término; aditivo (novo término) gera novo aviso |
| Destinatários | Papéis: Público → `publico1` e `publico2`; Privado → `privado`; Sem esfera → ninguém. Os e-mails ficam em variáveis do fluxo |
| Oportunidade | Só por botão; bloqueada sem esfera; outra no mesmo término (Enviada/Criada) exige justificativa e marca `dgt_reenvio` |

Datas sempre em **data local, sem fuso**, como o `diasAte` de Fornecedores.

## 6. Tela (portal)

Menu **Contratos**, logo depois de Fornecedores. Página `pages/Contratos/ContratosPage.tsx`.

**Cabeçalho**
- Data e situação da última sincronização **Concluída**.
- Se a mais recente terminou com **Erro**, um aviso mostra o resumo, e a lista continua
  com os dados da última concluída (CT-13).
- Botão **Sincronizar agora** (administrador do módulo): cria a linha `Pendente`.

**Abas**
- **Vencendo:** contratos da regra (180 dias + vencidos).
  - Colunas: Contrato (abre o detalhe), Solução, Contratante, Projeto, Esfera,
    Observação (uma linha), Início, Término, Dias, Aviso e Oportunidade.
  - Coluna Aviso: "Saiu em dd/mm/aaaa", "Previsto para dd/mm", "Na próxima execução"
    ou "Aguardando classificação".
- **Pendências (N):** contratos da lista sem esfera.
  - Mostra o tipo de empresa do CIGAM e a sugestão pelo objeto.
  - Os botões **Público** e **Privado** aparecem só para o administrador do módulo.
- **Todos os contratos:** todos os ativos sincronizados, para consulta.

**Filtros**
- Esfera, faixa, unidade e solução.
- Busca por contrato ou contratante.
- **Exportar Excel** (exceljs, carregado sob demanda) leva exatamente as linhas da tela.

**Detalhe do contrato**
- Todos os campos e a observação completa.
- Aviso de 70 dias: situação, papéis de destino e histórico das linhas da fila
  (`contrato-venc:<código>:…`).
- Oportunidades (histórico) e o botão **Criar oportunidade**.

**Estados da tela**
- **Tabelas inexistentes:** a tela indica rodar o script.
- **Tabela vazia:** "Aguardando a primeira sincronização".

**Criar oportunidade.** A flag `CONTRATOS_OPORTUNIDADE` fica em
`constants/featureFlags.ts`:
- **Desligada** (padrão até a fase 4): o botão aparece desabilitado, com "Disponível na
  fase 4".
- **Ligada:** o botão abre uma confirmação com a observação em destaque (ex.: "CONTRATO
  NÃO SERÁ RENOVADO") e o CRM de destino. Pede justificativa quando já houver
  Enviada/Criada no mesmo término e grava a linha **Enviada**.
- **Por que desligada:** sem a Custom API, a linha ficaria "Enviada" para sempre e toda
  nova tentativa exigiria justificativa.

## 7. Link direto e aviso no canto

- **Link direto:** `<página do portal>?pagina=contratos&contrato=<código>` abre a página
  Contratos e o detalhe do contrato.
  - Só funciona com o módulo liberado.
  - É usado uma vez por carga e não interfere no link `?ambiente=&registro=`.
  - O código vai **codificado**: `encodeUriComponent`, porque tem `/` e espaço.
  - Contrato inativo no CIGAM também abre, porque a busca é pelo código.
- **Aviso no canto da tela:**
  - **Tipo:** `contratos`, ligado por padrão e configurável em *Meu perfil › Avisos*.
  - **Para quem:** quem administra o módulo (ou o Administrador do portal).
  - **Texto:** "N contrato(s) sem esfera aguardando classificação".
  - **Abrir:** leva à aba **Pendências**.
  - **Quando repete:** volta a aparecer quando a lista de pendentes muda.

## 8. Fluxos agendados (Power Automate)

Os dois fluxos ficam no ambiente do Dataverse do portal, na solução do portal. Eles
**não enviam e-mail**: gravam na fila `dgt_implemail`, e o **fluxo central de e-mail**
que já existe envia (`docs/notificacoes-fluxo.md`).

**Padrão de falha** (igual ao D3 de `docs/fornecedores.md`): em toda ação do
Dataverse, em paralelo, *Configurar executar após* = **falhou** / **atingiu o tempo
limite** → *Adicionar uma nova linha* em **E-mails de implantações**:
- `dgt_para` = `@{variables('varEmailAdminModulo')}`;
- `dgt_name` = `Falha no fluxo @{workflow()?['tags']?['flowDisplayName']}`;
- `dgt_corpo` = o link da execução:
  `concat('https://make.powerautomate.com/environments/', workflow()?['tags']?['environmentName'], '/flows/', workflow()?['name'], '/runs/', workflow()?['run']?['name'])`;
- `dgt_tipo` = `contratoFalha`;
- `dgt_motivo` = `contrato-falha:@{workflow()?['run']?['name']}`;
- `dgt_status` = `Pendente`.

### 8.1 "DGT - Contratos - Sincronizar" (fase 2) — diário, 06h

1. *Recorrência*: 1 dia, às **06:00**, fuso *(UTC-03:00) Brasília*.
2. *Adicionar uma nova linha* em **Sincronizações de contratos**:
   - `dgt_name` = `Contratos — agendada @{formatDateTime(convertFromUtc(utcNow(),'E. South America Standard Time'),'dd/MM/yyyy HH:mm')}`;
   - `dgt_situacao` = `Pendente`;
   - `dgt_solicitadopor` = `Power Automate (agendado)`.
3. Padrão de falha no passo 2.

O fluxo **só cria a linha**. Quem lê o CIGAM é o plugin (seção 9).

### 8.2 "DGT - Contratos - Aviso D-70" (fase 3) — diário, 07h

1. *Recorrência*: 1 dia, às **07:00**, Brasília, depois da sincronização.
2. *Inicializar variável* (texto):
   - `varEmailPublico1`, `varEmailPublico2`: as 2 responsáveis pelos contratos públicos;
   - `varEmailPrivado`: a responsável pelos privados;
   - `varEmailAdminModulo`: quem recebe as falhas;
   - `varLinkPortal`: `<página do portal>`, a página do SharePoint onde o portal está.

   Os e-mails são **pendência** e ficam **só aqui**, nunca no código do portal.
3. *Inicializar variável* `varHoje` = `formatDateTime(convertFromUtc(utcNow(),'E. South America Standard Time'),'yyyy-MM-dd')`
   e `varLimite` = `formatDateTime(addDays(convertFromUtc(utcNow(),'E. South America Standard Time'),70),'yyyy-MM-dd')`.
4. *Listar linhas* em **Contratos**:
   - **Filtrar linhas:**
     ```
     dgt_ativocigam eq true and dgt_prazoindeterminado eq false and dgt_renovacaoautomatica eq false and dgt_esfera ne 'Sem esfera' and dgt_datatermino le @{variables('varLimite')}
     ```
   - **Selecionar colunas:**
     `dgt_contratoid,dgt_name,dgt_contratantenome,dgt_solucao,dgt_projeto,dgt_datatermino,dgt_observacao,dgt_esfera,dgt_avisotermino`.
   - Inclui os vencidos (não há limite inferior): quem entrou na lista já com menos de
     70 dias é avisado na primeira execução.
5. *Aplicar a cada* contrato (Simultaneidade 1):
   - **Sem aviso para o término atual.** A comparação entre colunas pode não ser aceita
     no filtro. Por isso, use uma *Condição* com
     `or(empty(items('Aplicar_a_cada')?['dgt_avisotermino']), not(equals(items('Aplicar_a_cada')?['dgt_avisotermino'], items('Aplicar_a_cada')?['dgt_datatermino'])))`.
     Se for falso, vá para o próximo contrato.
   - **Destinatárias:** *Compor*
     `if(equals(items('Aplicar_a_cada')?['dgt_esfera'],'Público'), createArray(variables('varEmailPublico1'), variables('varEmailPublico2')), createArray(variables('varEmailPrivado')))`.
   - `motivo` (*Compor*) =
     `concat('contrato-venc:', items('Aplicar_a_cada')?['dgt_name'], ':', items('Aplicar_a_cada')?['dgt_datatermino'])`.
   - *Aplicar a cada* destinatária:
     - **Não duplicar** (CT-06): *Listar linhas* em **E-mails de implantações**, filtro
       `dgt_motivo eq '@{replace(outputs('motivo'),'''','''''')}' and dgt_para eq '@{items('Aplicar_a_cada_2')}'`,
       contagem de linhas 1.
     - Sem linha → *Adicionar uma nova linha*:
       - `dgt_para` = a destinatária;
       - `dgt_name` = assunto (seção 8.3);
       - `dgt_corpo` = HTML (seção 8.3);
       - `dgt_tipo` = `contratoVencimento`;
       - `dgt_motivo` = `@{outputs('motivo')}`;
       - `dgt_status` = `Pendente`.
   - Depois das destinatárias: *Atualizar uma linha* em **Contratos**:
     - `dgt_avisoem` = `utcNow()`;
     - `dgt_avisotermino` = `items('Aplicar_a_cada')?['dgt_datatermino']`.

     Novo término (aditivo) = novo aviso quando chegar a 70 dias (CT-07).
6. Padrão de falha nas ações do Dataverse.

**Classificação depois do D-70** (CT-09): o contrato classificado hoje tem `dgt_esfera`
atualizado na hora. Por isso, entra no filtro na execução do dia seguinte.

### 8.3 Modelo do e-mail

- **Assunto:** `Contrato <contrato> — <contratante> vence em <dd/mm/aaaa>`
  ```
  concat('Contrato ', items('Aplicar_a_cada')?['dgt_name'], ' — ', items('Aplicar_a_cada')?['dgt_contratantenome'], ' vence em ', formatDateTime(items('Aplicar_a_cada')?['dgt_datatermino'],'dd/MM/yyyy'))
  ```
- **Corpo (HTML):**
  - Solução e projeto.
  - Término (dd/mm/aaaa) e dias restantes:
    `div(sub(ticks(items('Aplicar_a_cada')?['dgt_datatermino']), ticks(variables('varHoje'))), 864000000000)`.
    Se for negativo, escreva "vencido há N dias".
  - Observação do contrato.
  - Link **Abrir no portal**:
    `@{variables('varLinkPortal')}?pagina=contratos&contrato=@{encodeUriComponent(items('Aplicar_a_cada')?['dgt_name'])}`.
  - **Sem CPF ou CNPJ**. Não selecione colunas além das listadas no passo 4.

## 9. O que fica para as fases 2–4

**Fase 2: plugin `SincronizarContratosCigamPlugin`.** Padrão de `AtualizarValoresCigamPlugin`.

- **Passo:**
  - Message `Create`, entidade `dgt_contratosincronizacao`, **PostOperation**,
    **assíncrono**, só para `dgt_situacao = Pendente`.
  - **Unsecure Configuration:** o endereço da MAAX.
  - **Secure Configuration:** o token (como em `EnviarBomCigamPlugin`).
- **Fonte:** CIGAM de **produção**, pela consulta de referência.
  - Inclui `Cd_objeto` e, se a MAAX entregar, Solução e Projeto.
  - Filtro: `Situacao = 'A' AND Natureza = 'C'`.
- **Upsert pelo SDK:** `UpsertRequest` com `new Entity("dgt_contrato", new KeyAttributeCollection { { "dgt_name", Cd_contrato } })`.
  - Grava os campos do CIGAM, `dgt_prazoindeterminado`, `dgt_observacao` (quebras →
    " | "), `dgt_ativocigam = true` e `dgt_sincronizadoem`.
  - Recalcula `dgt_esfera` com a **esfera manual já gravada**: leia os contratos
    existentes (`dgt_name`, `dgt_esferamanual`) antes. Mesma regra de `calcularEsfera`.
  - **Nunca** sobrescreve `dgt_esferamanual*`, `dgt_avisoem` nem `dgt_avisotermino`.
- Quem não veio e está ativo → `dgt_ativocigam = false` (CT-12). Nada é excluído.
- **Fechamento:** `Em andamento` ao começar, depois `Concluída` com as contagens ou
  `Erro` com o resumo (sem token).

**Fase 3:** fluxo da seção 8.2, quando os e-mails das destinatárias forem definidos.

**Fase 4:** Custom API `dgt_CriarOportunidadeContrato` → plugin
`CriarOportunidadeContratoPlugin` (síncrono).
- **Leitura:** o plugin lê o contrato no servidor e escolhe o CRM pela esfera.
- **Gravação:** grava a tentativa em `dgt_contratooportunidade`
  (`Enviada` → `Criada` com id/link, ou `Erro` com HTTP e mensagem).
- **Dynamics:** `POST /api/data/v9.2/opportunities`, Entra ID cadastrado em
  *Integrações*.
  - `name` = "Renovação \<contrato> — \<contratante>";
  - `estimatedclosedate` = término;
  - `description` = observação + link;
  - `customerid` = conta do cliente.
- **RD Station:** Criar negociação.
- **Na tela:** troca a gravação direta (`ContratosService.registrarOportunidade`) pela
  chamada da Custom API e liga a flag.

## 10. Pendências

- [ ] MAAX: endpoint (ou envio) da consulta de contratos em produção, com Solução e
      Projeto, e autenticação.
- [ ] E-mails das responsáveis (2 pelos públicos, 1 pelos privados) e de quem recebe as
      falhas: variáveis do fluxo D-70.
- [ ] Dynamics: aplicativo no Entra ID com permissão de criar oportunidade; como achar a
      conta do cliente a partir do código do CIGAM.
- [ ] RD Station: versão da API, token ou OAuth, funil, etapa, fonte e dono da negociação.
- [ ] Quem pode clicar em Criar oportunidade. **Fase 1:** só o administrador do módulo.
- [ ] Quem resolve as pendências de esfera. **Fase 1:** o administrador do módulo.
- [ ] Remetente dos avisos (hoje sai pela conta de automação; `dgt_remetente` não é
      usado).

## 11. Decisões da fase 1 (fora da spec original)

- Colunas de **texto** no lugar de Escolha; `dgt_name` com 20 caracteres; valor da
  parcela em **Decimal** (18,2); nova coluna `dgt_objeto` só para sugestão.
- Colunas extras `dgt_esferamanualpor`/`dgt_esferamanualem` (quem classificou) e
  `dgt_reenvio`/`dgt_solicitadopor` na oportunidade (a spec pede registrar o reenvio).
- `dgt_contratosincronizacao.dgt_situacao` aceita também `Em andamento`, como
  `dgt_cigamsincronizacao`. Pedido Pendente/Em andamento há mais de 30 minutos é tratado
  como travado e libera um novo "Sincronizar agora".
- Flag com o nome no padrão do arquivo: `FEATURE_FLAGS.CONTRATOS_OPORTUNIDADE`.
- Visual do módulo igual ao de Fornecedores (`pages/Kits/kitsComum`: `Aviso`, `Selo`,
  `botao`). A exceção é a cor dos dias (vermelho/amarelo/azul), pedida na spec, com o
  número sempre visível.
- Classificação também pelo **detalhe** (administrador do módulo), para corrigir uma
  classificação manual anterior.
- `contratos` não entrou na lista de chaves reservadas dos ambientes dinâmicos, para não
  bloquear a edição de um ambiente já existente com essa chave. Módulos fixos e
  ambientes usam chaves diferentes (`contratos` × `amb:contratos`).
