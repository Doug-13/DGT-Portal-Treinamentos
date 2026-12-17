# Contratos — contratos de cobrança do CIGAM vencendo (fases 1 a 3)

O módulo **Contratos** substitui o relatório *"Contratos de Cobrança próximos da data
de término"*:

- lista os contratos de cobrança que vencem em até **180 dias** (e os vencidos);
- avisa os responsáveis por e-mail **70 dias** antes do término (Power Automate, pela
  fila padrão do portal);
- cria, **por botão**, a oportunidade de renovação no CRM da esfera do cliente
  (Dynamics para público, RD Station para privado). Isso é a fase 4, e até lá o botão
  fica atrás de uma flag.

```
CIGAM (produção) → MaaxBot, automação "Contratos — enviar ao Portal DGT" (06h)
        └─ POST HTTP → fluxo "DGT - Contratos - Receber do MaaxBot" (Power Automate)
              ├─ escopo Processar  → dgt_contrato + dgt_contratosincronizacao ─ tela Contratos (portal)
              └─ escopo Aviso_D70  → fila dgt_implemail → fluxo central de e-mail
Botão "Criar oportunidade" → Custom API dgt_CriarOportunidadeContrato (fase 4)
        └─ Dynamics (público) | RD Station (privado) → dgt_contratooportunidade
```

O portal **nunca** fala com o CIGAM nem com os CRMs pelo navegador. A leitura do CIGAM é
do MaaxBot (conector "Produção", somente leitura); nenhuma credencial do CIGAM passa pelo
portal ou pelo Power Automate. Não há sincronização sob demanda pelo portal. Nenhuma
credencial, e-mail de pessoa, CPF ou CNPJ fica no código ou neste documento.

**Fora do escopo:** oportunidade no CIGAM, oportunidade automática sem confirmação
humana, alteração do contrato no CIGAM (o portal só lê) e contratos de pagamento
(natureza P). Os contratos **com fornecedores** continuam no módulo Fornecedores
(`docs/fornecedores.md`, seção 7d).

## 1. Fases

| Fase | Entrega | Depende de |
|---|---|---|
| **1 — Base** ✓ | Tabelas, regra testada em `services/contratos`, tela, módulo no menu, link direto, aviso no canto | — |
| **2 — Sincronização** ✓ | Automação do MaaxBot + fluxo "DGT - Contratos - Receber do MaaxBot", escopo `Processar` (seção 8). Primeira carga: 09/12/2026, 397 contratos | — |
| **3 — Aviso D-70** ✓ | Mesmo fluxo, escopo `Aviso_D70` (seção 8) | — |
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
- o fluxo procura o contrato por `dgt_name` com filtro (`Buscar_contrato`) e decide entre
  atualizar e criar; nunca monta a URL com a chave;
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
- `dgt_situacao` (Texto 20): o fluxo grava `Concluída` ao fim do escopo `Processar`
  (`Pendente`, `Em andamento` e `Erro` ficam reservados; linhas `Pendente` antigas vêm do
  botão "Sincronizar agora", que saiu da tela);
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
  Contrato › Chaves* que o status é **Ativo**: ela impede dois contratos com o mesmo código.

## 4. Permissões

**No portal** (as permissões valem na tela; no Dataverse todos são administradores da
solução):
- **Ver o módulo:** libere o módulo **Contratos** em *Usuários e acessos*. Ele não vem
  liberado por padrão; o Administrador do portal sempre vê.
- **Administrador do módulo** (`admin:contratos`) ou Administrador do portal:
  - classificar a esfera (Pendências e detalhe);
  - "Criar oportunidade", quando a flag estiver ligada;
  - receber o aviso no canto da tela das pendências.

**No Dataverse** (funções de segurança, quando forem separadas):

| Tabela | Quem usa o módulo | Administrador do módulo | Conta de automação |
|---|---|---|---|
| `dgt_contrato` | Ler | Ler, Gravar | Tudo, sem Excluir |
| `dgt_contratooportunidade` | Ler | Criar, Ler | Tudo, sem Excluir |
| `dgt_contratosincronizacao` | Ler | Ler | Tudo, sem Excluir |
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
- "**Sincronização diária às 06h (MaaxBot)** · última: dd/mm/aaaa hh:mm · N contrato(s)
  lido(s) · M desativado(s)" (última sincronização **Concluída**). Não há botão: a
  sincronização é só a automática.
- Se a mais recente terminou com **Erro**, um aviso mostra o resumo, e a lista continua
  com os dados da última concluída (CT-13).
- Sem sincronização concluída há mais de **30 horas**, um alerta avisa que a lista e os
  avisos D-70 podem estar desatualizados (o MaaxBot só confirma que enviou, não que o
  portal gravou).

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

## 8. Sincronização e aviso D-70 (MaaxBot + Power Automate)

Tudo acontece numa execução diária, por volta das **06h** (horário de Brasília):

```
MaaxBot (06h) → POST → "DGT - Contratos - Receber do MaaxBot"
   → Processar: grava/atualiza dgt_contrato e registra dgt_contratosincronizacao
   → Aviso_D70: grava os avisos na fila dgt_implemail
   → o fluxo central de e-mail do portal ("Implantações - Envio de e-mails") envia
```

### 8.1 MaaxBot (empresa DGT)

- **Leitura do CIGAM:** ferramenta `contratos-cobranca-ativos`, sobre
  `cigam.custom.executar-comando`, no conector "Produção" (SQL Server), **somente
  leitura**. `SELECT` em CTCONTRA + GEEMPRES com `Situacao = 'A'` e `Natureza = 'C'`,
  ordenado pelo término. Colunas: unidade, contrato, descricao, contratante_codigo,
  contratante_nome, municipio, uf, tipo_empresa, objeto, data_inicio, data_termino,
  limite_renovacao, renovacao_automatica (0/1), valor_parcela (decimal 18,2) e observacao
  (quebras de linha trocadas por " | ").
- **Envio:** ferramenta HTTP `portal-contratos-receber` (POST), corpo
  `{ contratos: [...], total, gerado_em }`. A URL é a do gatilho HTTP do fluxo e contém a
  chave `sig`: **é um segredo**. Não vai para documentos, e-mails nem código.
- **Automação** "Contratos — enviar ao Portal DGT": cron `0 6 * * *`
  (America/Sao_Paulo), inclusive fins de semana e feriados. Nós: Início → Buscar
  contratos ativos → Enviar ao portal (`contratos = steps.<nó>.result.data.result`,
  `total = result.data.rows`).

### 8.2 Fluxo "DGT - Contratos - Receber do MaaxBot"

Fluxo no ambiente do portal; as ações do Dataverse usam o ambiente do portal.

1. **Gatilho** *When an HTTP request is received* (quem pode disparar: qualquer um com a
   URL assinada). A ação `Responder_202` responde na hora: o MaaxBot só confirma que os
   dados **chegaram** ao fluxo, não que foram gravados. Por isso a tela alerta quando
   passa 30 horas sem sincronização concluída.
2. **Variáveis:**
   - `varEmailPublico1`, `varEmailPublico2`: responsáveis pelos contratos públicos;
   - `varEmailPrivado`: responsável pelos privados;
   - `varEmailAdminModulo`: quem recebe as falhas;
   - `varLinkPortal`: a página do portal no SharePoint;
   - `varHoje` e `varLimite` (hoje + 70 dias), no horário de Brasília.

   Os e-mails ficam **só no fluxo**, nunca no código do portal nem neste documento.
3. **Escopo `Processar`** (sincronização):
   - `Recebeu_contratos`: lista vazia → encerra com falha e não altera nada.
   - `Por_contrato` (simultaneidade 10): `Campos_contrato` monta as colunas e calcula a
     esfera do CIGAM (tipo de empresa 10 = Público, 15 = Privado, outro ou vazio = Sem
     esfera); `Buscar_contrato` procura por `dgt_name`; `Existe` decide entre
     `Atualizar_contrato` e `Criar_contrato`.
   - Na atualização, a **esfera manual** (`dgt_esferamanual`, aba Pendências) tem
     prioridade. `dgt_esferamanual*`, `dgt_avisoem` e `dgt_avisotermino` **nunca** são
     alterados pela sincronização.
   - `Nomes_recebidos` → `Buscar_ativos_portal` → `Ausentes` → `Desativar_ausentes`:
     contrato ativo no portal que não veio do CIGAM fica com `dgt_ativocigam = false`
     (CT-12). Nada é excluído.
   - `Registrar_sincronizacao`: uma linha em `dgt_contratosincronizacao` com `Concluída`,
     `dgt_lidos`, `dgt_desativados`, `dgt_inicio` e `dgt_fim`.
4. **Escopo `Aviso_D70`**: só roda se `Processar` der certo. Mesma regra de
   `services/contratos/avisoVencimento.ts`:
   - `Listar_para_aviso`: `dgt_ativocigam = true`, sem prazo indeterminado, sem
     renovação automática, esfera ≠ "Sem esfera" e término ≤ hoje + 70 dias (inclui os
     vencidos: quem entrou na lista já com menos de 70 dias é avisado na primeira
     execução).
   - `Por_contrato_aviso` (simultaneidade 1) só segue se `dgt_avisotermino` estiver vazio
     ou diferente do término atual: um aviso por contrato e término; aditivo (novo
     término) gera novo aviso (CT-07).
   - Destinatárias: Público → `varEmailPublico1` e `varEmailPublico2`; Privado →
     `varEmailPrivado`. Sem esfera → ninguém (fica nas Pendências).
   - Para cada destinatária, `Buscar_envio` procura na fila a mesma `dgt_motivo` e
     `dgt_para` (CT-06). Se não houver, `Gravar_aviso` cria a linha: `dgt_name` = assunto,
     `dgt_para`, `dgt_corpo` (HTML), `dgt_tipo = contratoVencimento`,
     `dgt_motivo = contrato-venc:<código>:<término>`, `dgt_status = Pendente`.
   - `Marcar_aviso`: grava no contrato `dgt_avisoem` (agora) e `dgt_avisotermino` (o
     término avisado). A tela usa essas colunas ("Saiu em dd/mm/aaaa" e o histórico no
     detalhe).
5. **Falhas:** `Tratar_falha` (sincronização) e `Tratar_falha_aviso` (aviso) gravam na
   fila um aviso para `varEmailAdminModulo` com o link da execução
   (`dgt_tipo = contratoSincronizacaoFalha` ou `contratoFalha`,
   `dgt_motivo = contrato-falha:<id da execução>`) e encerram com falha. Uma falha no
   aviso não desfaz a sincronização.

**Classificação depois do D-70** (CT-09): o contrato classificado hoje tem `dgt_esfera`
atualizado na hora e entra no aviso na execução do dia seguinte.

### 8.3 Operação

- **"Não recebi o aviso":** veja primeiro as linhas da fila `dgt_implemail` com
  `dgt_tipo = contratoVencimento` e o histórico do fluxo central de e-mail.
- **Testar sem avisar as responsáveis:** aponte as variáveis de e-mail para você, rode, e
  depois limpe `dgt_avisoem` e `dgt_avisotermino` dos contratos avisados (senão eles não
  são avisados de novo).
- **Reenviar avisos cancelados:** se linhas da fila foram canceladas, o contrato continua
  com `dgt_avisotermino` preenchido; limpe `dgt_avisoem` e `dgt_avisotermino` para a
  próxima execução gravar o aviso de novo.
- **Desligar só os e-mails:** desative o escopo `Aviso_D70` (ou o fluxo central de
  e-mail). Desligar o fluxo inteiro também para a sincronização.

### 8.4 Modelo do e-mail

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
  - **Sem CPF ou CNPJ**. Não selecione colunas além das usadas no `Listar_para_aviso`.

## 9. O que fica para depois

**Sincronização (melhorias):**
- `dgt_criados` e `dgt_atualizados` não são preenchidos pelo fluxo: `Registrar_sincronizacao`
  grava só lidos e desativados. Para o cabeçalho mostrar "N novos · M atualizados", o fluxo
  precisa contar, no `Por_contrato`, quantas vezes passou por `Criar_contrato` e por
  `Atualizar_contrato` (duas variáveis inteiras incrementadas em cada ramo; com
  simultaneidade 10, use *Incrementar variável*, que é segura em paralelo) e gravar os
  totais no `Registrar_sincronizacao`.
- Origem de **Solução** e **Projeto** ainda não mapeada na consulta do MaaxBot.
- Falha antes do `Registrar_sincronizacao` não gera linha `Erro` na tabela: só o e-mail de
  falha. A tela cobre isso com o alerta de 30 horas.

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

- [x] Leitura dos contratos em produção (MaaxBot) e envio ao portal.
- [x] E-mails das responsáveis (2 pelos públicos, 1 pelos privados): variáveis do fluxo.
- [ ] Destinatário definitivo das falhas (`varEmailAdminModulo`).
- [ ] Solução e Projeto na consulta do MaaxBot.
- [ ] Contagens de criados e atualizados no `Registrar_sincronizacao` (seção 9).
- [ ] Contratos de evento e feira: pela reorganização das áreas vão para o Marketing, mas
      só existem as esferas Público e Privado.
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
- A sincronização ficou no **Power Automate** (MaaxBot → fluxo), e não no plugin
  `SincronizarContratosCigamPlugin` previsto na spec. O botão "Sincronizar agora" saiu da
  tela: criava uma linha `Pendente` que ninguém processava.
- Flag com o nome no padrão do arquivo: `FEATURE_FLAGS.CONTRATOS_OPORTUNIDADE`.
- Visual do módulo igual ao de Fornecedores (`pages/Kits/kitsComum`: `Aviso`, `Selo`,
  `botao`). A exceção é a cor dos dias (vermelho/amarelo/azul), pedida na spec, com o
  número sempre visível.
- Classificação também pelo **detalhe** (administrador do módulo), para corrigir uma
  classificação manual anterior.
- `contratos` não entrou na lista de chaves reservadas dos ambientes dinâmicos, para não
  bloquear a edição de um ambiente já existente com essa chave. Módulos fixos e
  ambientes usam chaves diferentes (`contratos` × `amb:contratos`).
