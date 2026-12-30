# Fornecedores — homologação e gestão (fase 1, uso interno)

Módulo para Suprimentos: cadastro mestre de fornecedores, documentos com
validade, consultas automáticas (Receita via CNPJá, CEIS e CNEP via Portal da
Transparência, certidões via Infosimples), Ficha de Cadastro SUP-CPL-01 recebida
pelo Microsoft Forms, homologação no motor de fluxos (processo **SUP-HOM**, item 9),
contratos e colaboradores do prestador (ASO e NR). Base: escopo "Plataforma de
Homologação e Gestão de Fornecedores" (minuta 1.0, 06/11/2026) e Ficha de
Cadastro de Fornecedor SUP-CPL-01 v1.0 (11/11/2026).

**Fluxo de homologação (Suprimentos + Jurídico):**

1. O fornecedor responde o **Forms** (itens 1 a 6 e 8 da ficha) → o Power Automate
   chama `receberFicha` → cadastro em **Em homologação** com protocolo
   `FORN-AAAA-NNNN` e um ciclo novo na etapa **Ficha recebida** (área Suprimentos).
2. O fluxo responde ao fornecedor com o protocolo e a lista de documentos que ele
   precisa mandar por e-mail para **fornecedores@dgt.com.br** (o Forms não aceita anexo
   de quem é externo). Ver seção 8. Esse é **o** pedido de documentos: novos pedidos
   só pelo botão **Solicitar documentos** (aba Ficha, administrador do módulo).
3. A analista revisa (aba **Ficha**) e roda as consultas (aba **Consultas**:
   Receita, sanções e certidões). O administrador do módulo corrige os dados da ficha
   em **Editar dados da ficha** (antes → depois e motivo no histórico).
4. Ficha consolidada **e Código de Conduta** assinados pelo fornecedor, no mesmo
   envelope Clicksign (aguardando o token — ver seção 9).
5. Suprimentos envia ao **Jurídico**, que decide: **Aprovar**, **Aprovar com
   ressalvas**, **Não homologar** ou **Devolver a Suprimentos** → status **Homologado**
   (ou **Reprovado**). Ver seção 7b.
6. Prestadores terceiros (botão **Prestadores terceiros**, antigo Colaboradores): ASO e NR aplicável de cada
   um (seção 7c). O contrato só sai quando uma demanda fechar (Jurídico + Vaneska +
   comprador + prestador).

**Fora desta fase:** portal do fornecedor (acesso externo), aprovações por alçada,
IQF, integração com o CIGAM, matriz de risco e score, consulta Serasa, marcação de
tipos de documento por colaborador e consulta automática do TCU. Os avisos
(etapa da homologação, vencimentos) são do Power Automate — seção 10.

Ordem de implantação: **1. aprovação do CNPJ → 2. tabelas → 3. permissões →
4. plugin → 5. tela → 6. fluxos (opcional)**.

---

## 1. Exceção de LGPD para o CNPJ

O portal não grava CNPJ (README, seção 8). Aqui o CNPJ da **empresa** fornecedora
é o identificador do cadastro e das consultas, então ele é a única exceção:

- fica **só** em `dgt_fornecedor.dgt_cnpj`, com **segurança de campo**;
- perfil `DGT - Fornecedores - CNPJ`: Ler = Sim, Criar = Sim, **Atualizar = Não**
  (o CNPJ não muda depois do cadastro; se estiver errado, desative e cadastre de novo);
- quem não está no perfil vê a coluna vazia;
- observações, contatos e textos dos documentos continuam bloqueando CPF/CNPJ.

Aprovar com TI / encarregado de dados **antes** de rodar o script (ele exige
`-ConfirmoAprovacaoCnpj`).

**Ficha SUP-CPL-01 — sócios (com CPF) e dados bancários.** Por decisão de
Suprimentos, a ficha coleta esses dados. Eles ficam **só** em duas colunas
protegidas, cada uma com seu perfil de segurança de campo:

| Coluna | Perfil | Para quem |
|---|---|---|
| `dgt_quadrosocietario` (JSON: nome, cargo, CPF, %, outras sociedades, grupo) | `DGT - Fornecedores - Quadro societário` | Suprimentos / Compliance |
| `dgt_dadosbancarios` (JSON: banco, agência, conta, Pix, titular, CNPJ do titular) | `DGT - Fornecedores - Dados bancários` | Suprimentos / Financeiro |

- Quem não está no perfil vê "protegido"; quem está vê CPF e conta **mascarados**
  até clicar em Mostrar.
- O histórico registra só que houve alteração, nunca os valores. O plugin não
  manda esses dados para o rastreamento.
- Alteração bancária volta para "confirmação telefônica pendente" (ficha, item 5).
- Registrar a base legal e o prazo de retenção com o encarregado de dados.

**Colaboradores do prestador — CPF.** Mesmo padrão: o CPF fica **só** em
`dgt_fornecedorcolaborador.dgt_cpf` (coluna protegida), perfil próprio
`DGT - Fornecedores - CPF de colaboradores` (Suprimentos / SESMT), para que quem
cuida dos colaboradores não precise ver os sócios. Sem e-mail e sem telefone do
colaborador. O CPF não vai para observações, histórico ou e-mail; a tela mostra
mascarado até clicar em Mostrar. Dados de saúde ficam só no arquivo do ASO.
Validação de LGPD considerada feita pelo responsável do projeto (nov/2026).

## 2. Tabelas

```powershell
.\scripts\dataverse\criar-tabelas-fornecedores.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Solucao NOME_DA_SOLUCAO -ConfirmoAprovacaoCnpj
```

| Tabela | Para que serve |
|---|---|
| `dgt_fornecedor` | Cadastro mestre (`dgt_name` = razão social), status, categoria, contatos, dados da Receita, última consulta e resultado das sanções |
| `dgt_tipodocumentofornecedor` | Documentos exigidos por categoria, obrigatoriedade, validade padrão e visibilidade (Interno / Externo) |
| `dgt_fornecedordocumento` | Cada versão de documento (Vigente / Substituído), emissão, validade e link do arquivo |
| `dgt_fornecedorconsulta` | Uma linha por consulta externa (CNPJ, CEIS, CNEP), com resultado e resumo |
| `dgt_fornecedorhistorico` | Alterações do cadastro: ação, descrição, usuário |
| `dgt_fornecedorhomologacao` | Ciclos de homologação (cards do kanban): etapa, item 9, resultado; concluído = somente leitura |
| `dgt_fornecedorcolaborador` | Colaboradores do prestador: nome, função, CPF (protegido), observações, ativo |
| `dgt_colaboradordocumento` | ASO e NR aplicável de cada colaborador (Vigente / Substituído), emissão, validade, arquivo |
| `dgt_fornecedorcontrato` | Contratos do fornecedor: nome, projeto (texto livre), assinatura, início e fim da vigência, arquivo, situação (Vigente / Encerrado), origem (Manual / E-mail) |
| `dgt_fornecedoracesso` | Quem vê os prestadores terceiros: pessoa (`dgt_usuarioid`, nome em `dgt_name`), nível (`dgt_nivelcolaboradores` = `nenhum` / `semCpf` / `completo`), permissões extras (`dgt_permissoes`, JSON: `tiposDocumento`, `consultasManuais`), alterado por |

Colunas da homologação no motor (em `dgt_fornecedorhomologacao`): `dgt_fluxoestado`
(estado do fluxo, JSON), `dgt_etapaatual` (id da etapa), `dgt_prazoetapa`,
`dgt_responsaveisetapa` (mesmo formato de `dgt_responsaveisjson`, ver
`docs/fluxo-dataverse.md` seção 5) e `dgt_documentospendentes` (lista do e-mail ao
fornecedor). Controle dos avisos de vencimento: `dgt_avisovencimentoem` em
`dgt_fornecedordocumento`, `dgt_colaboradordocumento` e `dgt_fornecedorcontrato`.
O script também aumenta `dgt_fornecedordocumento.dgt_situacao` para 30 caracteres
(cabe "Convertido em contrato").

Também (idempotente):

- `dgt_tipodocumentofornecedor.dgt_aplicaa` — **Empresa** ou **Colaborador** (vazio =
  Empresa, os tipos antigos);
- `dgt_colaboradordocumento.dgt_TipoDocumento` — Pesquisa → tipo de documento (os
  registros antigos, sem ela, valem pelo nome em `dgt_tipo`);
- `dgt_fornecedorhomologacao.dgt_relatoriosjson` — relatórios de homologação emitidos
  (`{ emitidoEm, fase, nome, url, geradoPor, final }`);
- tipos iniciais: **ASO** (Colaborador, obrigatório para todos, 365 dias), **NR
  aplicável** (Colaborador, opcional, pede a norma) e **Relatório de homologação**
  (Empresa, não obrigatório, sem validade, Interno);
- `dgt_implemail.dgt_remetente` (fila padrão de e-mails; ver seção 10);
- `dgt_implemail.dgt_anexos` — chaves de anexo do fluxo central (ex.: `modeloPrestadores`;
  seção 7g);
- `dgt_fornecedorcolaborador.dgt_documentosexigidos` — documentos que se aplicam a cada
  prestador, marcados pela Segurança (JSON; seção 7g).

Nada é apagado pela tela. O script também cria o perfil de segurança de campo e a
Custom API `dgt_ConsultarFornecedor` (exige `prvWritedgt_fornecedor`).

## 3. Permissões

- Função de segurança de Suprimentos: Criar / Ler / Gravar (Organização) nas 9
  tabelas, **sem Excluir**.
- **Jurídico** (decide a homologação):
  - Criar, Ler e Gravar (Organização) em `dgt_fornecedor`,
    `dgt_fornecedorhomologacao` e `dgt_fornecedorhistorico`; **Ler** nas demais
    tabelas do módulo; Criar em `dgt_fornecedordocumento` (o relatório final vira
    documento);
  - módulo **Fornecedores** liberado (não precisa ser administrador do módulo);
  - SharePoint: leitura **e gravação** no site **Gestão de Fornecedores** (o
    relatório de homologação é salvo na pasta do fornecedor › Homologação);
  - perfil de campo `DGT - Fornecedores - CNPJ` (decidido: o Jurídico vê o CNPJ).
- **Fila de e-mails** (`dgt_implemail`, "E-mails de implantações"): **Criar** e
  **Ler** (nível Usuário) para quem age na homologação (Suprimentos e Jurídico) — as
  notificações do fluxo são gravadas com a permissão de quem clica. O fluxo de e-mail
  das Implantações (o envio central) precisa estar **ativo**.
- **Áreas "Suprimentos" e "Jurídico"** cadastradas (Áreas, com as siglas usadas no
  pacote SUP-HOM — `SUY` (Supply/Suprimentos) e `JUR`; atenção: `SUP` é o Suporte) e as pessoas vinculadas em
  `dgt_usuarioarea`. Quem não estiver vinculado **não vê a pendência nem recebe o
  e-mail**.
- Pessoas (ou equipe) de Suprimentos no perfil de campo `DGT - Fornecedores - CNPJ`;
  quem cadastra colaboradores, no perfil `DGT - Fornecedores - CPF de colaboradores`.
- Usuários e acessos: liberar o módulo **Fornecedores**; quem aprova homologação
  recebe "Administrador do módulo" (status Homologado, Suspenso, Bloqueado e
  Descredenciado e a aba Tipos de documento).
- **Permissões extras** (Fornecedores › aba **Acessos**, coluna `dgt_permissoes` em
  `dgt_fornecedoracesso`, lista JSON):
  - **Gerencia tipos de documento** (`tiposDocumento`): cria e edita tipos sem ser
    administrador do módulo. O administrador já pode, sem marcar. **Controle só na
    tela** (decidido): no Dataverse, quem tem a função do módulo continua com Criar/Gravar
    em `dgt_tipodocumentofornecedor`.
  - **Executa consultas manuais** (`consultasManuais`): antecedentes criminais (seção
    9e). Vale **também para administradores** (marque só quem precisa). Conferida de
    novo **no plugin**; sem a marcação, a aba Consultas nem lê essas consultas.
  - **Gerencia prestadores terceiros** (`prestadores`, 24/12/2026): mostra a aba
    **Gestão de prestadores terceiros** (seção 7c). O administrador já vê, sem marcar.
    Controle na tela; a aba **nunca** mostra CPF (nem pede a coluna ao Dataverse).
  - Sem a coluna no Dataverse, a aba Acessos avisa e as permissões ficam desligadas
    (o resto da tela funciona).
- **Área SEG (Segurança)** cadastrada, com as pessoas vinculadas em
  `dgt_usuarioarea` (RH › Estrutura por área), para a etapa **Integrações** (seção
  7b). O responsável no pacote é a área inteira ("todos da área"), porque a SEG não
  tem gestor.
- SharePoint: edição no site **Gestão de Fornecedores** (`/sites/DGT-GestaodeFornecedores`), biblioteca Documentos Compartilhados (ver item 5).

## 4. Plugin `ConsultarFornecedorPlugin`

1. `dotnet build -c Release` e atualizar o assembly.
2. Registrar o **passo** (como o do ClickUp):
   - Message `dgt_ConsultarFornecedor` · Primary Entity none · PostOperation · Síncrono
   - **Configuração segura** (só aqui ficam as chaves):
     `{ "cnpja": "<chave do CNPJá>", "transparencia": "<chave da API de dados>", "infosimples": "<token da Infosimples>" }`
   - Configuração não segura (opcional):
     `{ "cnpjaParametros": "maxAge=30", "diasEntreConsultas": 14, "limiteLote": 20, "infosimplesTimeout": 90, "diasRenovacaoCertidoes": 15, "rotasEstaduais": {}, "rotasMunicipais": {}, "rotasTrt": { "RS": "tribunal/trt4/ceat" }, "areaSuprimentos": "SUY", "transparenciaMaxPorMinuto": 150 }`
   - `transparenciaMaxPorMinuto` (padrão 150, mínimo 1): chamadas por minuto ao Portal da
     Transparência. Ver "Limite do Portal da Transparência" abaixo.
   - `areaSuprimentos`: sigla da área Suprimentos (Supply = `SUY`). O ciclo aberto
     pela ficha já sai com a etapa `ficha-recebida`, essa área em
     `dgt_responsaveisetapa` e o e-mail "Nova ficha" na fila para os membros dela.
   - `linkPortal` (opcional): link do portal no e-mail "Nova ficha".
   - Consultas novas (seção 9e): `rotaEstadualPadrao`, `rotasDividaAtiva`,
     `rotasSintegra`, `rotasComplementares`, `comprotAnos`, `rotasConsultasManuais`.
   - Todas as chaves: "Configuração não segura — referência" logo abaixo.

### Configuração não segura — referência

> **Edite o JSON que já está no passo; não substitua pelo exemplo.** Colar um JSON
> novo por cima apaga sem aviso as chaves que não estiverem nele (rotas, link do
> portal, IA…), e elas voltam ao padrão.

Nenhuma chave é obrigatória para o plugin funcionar. Sem uma chave, vale o padrão
da tabela. Credenciais **não** entram aqui: as chaves do CNPJá, da Transparência e
da Infosimples ficam na **Configuração segura**; o token do Clicksign fica no
registro **CLICKSIGN** da tela Integrações.

**JSON inválido** (vírgula sobrando, aspas faltando, raiz que não é `{…}`): o plugin
usa **todos** os padrões — rotas, Clicksign e IA ao mesmo tempo. Desde 22/12/2026
isso não passa mais em silêncio:
- registra no rastreamento "Configuração não segura inválida (JSON): usando padrões",
  sem repetir o conteúdo;
- nas consultas (Consultar agora, certidões, complementares, cadastro novo),
  no lote, na consulta manual e no reenvio da ficha, o portal mostra o aviso
  "A Configuração não segura do plugin … está com JSON inválido". Nada é bloqueado;
- no reenvio da ficha, sem `clicksignModelo`, o erro passa a ser esse aviso.

Um **valor de tipo errado** (ex.: `"limiteLote": "vinte"`) não é JSON inválido: o
plugin falha na carga e todas as ações dão erro até corrigir. Valide o JSON
(ex.: `ConvertFrom-Json` no PowerShell) antes de *Update Step*.

| Chave | Padrão | Efeito de faltar / observação |
|---|---|---|
| `cnpjaUrl` | `https://api.cnpja.com` | — |
| `cnpjaParametros` | vazio | Sem cache do CNPJá (ex.: `maxAge=30` usa cache de 30 dias). |
| `transparenciaUrl` | `https://api.portaldatransparencia.gov.br/api-de-dados` | — |
| `transparenciaMaxPorMinuto` | 150 (mínimo 1) | Chamadas/min ao Portal da Transparência. |
| `diasEntreConsultas` | 14 (mínimo 1) | Intervalo do lote para repetir CNPJ/sanções. |
| `limiteLote` | 20 (1 a 40) | Fornecedores por execução do lote. |
| `infosimplesUrl` | `https://api.infosimples.com/api/v2/consultas` | — |
| `infosimplesTimeout` | 90 s (15 a 100) | Por certidão. |
| `diasRenovacaoCertidoes` | 15 (mínimo 1) | Antecedência para renovar certidões no lote. |
| `areaSuprimentos` | `SUY` | Área da 1ª etapa do ciclo aberto pela ficha. |
| `linkPortal` | vazio | E-mail "Nova ficha" sai sem link do portal. |
| `rotasEstaduais` | `{}` | UF sem rota (e sem `rotaEstadualPadrao`): CND estadual "Sem cobertura". |
| `rotaEstadualPadrao` | vazio (desligada) | Rota única por UF (`…?uf={uf}`); nunca usada para MG, PE, SP e SC. |
| `rotasMunicipais` | `{}` | Cidade sem rota (chave `"UF/Cidade"`): CND municipal "Sem cobertura". |
| `rotasTrt` | `{ "RS": "tribunal/trt4/ceat" }` | Soma às rotas padrão: o RS continua coberto mesmo sem a chave; outras UFs ficam "Sem cobertura". |
| `rotaCnjImprobidade` | `cnj/improbidade` | Sem a chave vale o padrão; `""` desliga ("Sem cobertura"). |
| `rotasDividaAtiva` | `{}` | UF sem rota: dívida ativa estadual "Sem cobertura". |
| `rotasSintegra` | `{}` | UF sem rota: Sintegra "Sem cobertura". |
| `rotasComplementares` | rotas do catálogo | Troca a rota de `pgfn_devedores`, `comprot`, `mte_processos`, `mte_salarial`; `""` desliga. |
| `comprotAnos` | 5 (1 a 20) | Janela de anos da busca no Comprot. |
| `rotasConsultasManuais` | `{ "antecedentes_pf": "antecedentes-criminais/pf/emit" }` | — |
| `clicksignModelo` | vazio | Reenvio da ficha bloqueado ("Envio ao Clicksign não configurado"). |
| `iaConferenciaDocumentos` | `false` | Sugestão da IA na conferência desligada. |
| `iaConferenciaModelo` | `claude-opus-5-5` | — |
| `iaConferenciaEsforco` | `low` | `low`, `medium` ou `high`. |

**Obsoletas (ignoradas):** `clicksignSignatarioDgtNome`, `clicksignSignatarioDgtEmail`
(a DGT deixou de assinar a ficha em 22/12/2026). Se vierem, o rastreamento registra
só os nomes das chaves ignoradas, sem os valores. Remover é opcional — e só depois
do *Update* do assembly com a DLL de 22/12/2026: com a DLL antiga, sem elas, o
reenvio da ficha para de funcionar.

Exemplo com valores **fictícios** (só para ver o formato — não cole por cima do seu):

```json
{
  "areaSuprimentos": "SUY",
  "linkPortal": "https://exemplo.sharepoint.com/sites/portal",
  "rotasEstaduais": { "RS": "sefaz/rs/certidao-debitos", "SC": "sefaz/sc/certidao-debitos" },
  "rotasMunicipais": { "RS/Cidade Exemplo": "pref/rs/cidade-exemplo/cnd" },
  "rotasTrt": { "RS": "tribunal/trt4/ceat" },
  "rotasDividaAtiva": { "SC": "sefaz/sc/divida-ativa" },
  "rotasSintegra": { "RS": "sintegra/rs", "SC": "sintegra/sc" },
  "clicksignModelo": "00000000-0000-0000-0000-000000000000",
  "iaConferenciaDocumentos": false
}
```

### Onde colocar o token da Infosimples

Plugin Registration Tool → assembly `DGT.Treinamentos.Plugins` →
`ConsultarFornecedorPlugin` → passo **dgt_ConsultarFornecedor** → *Update* →
campo **Secure Configuration**. Acrescente a chave `infosimples` ao JSON que já
tem as outras (o JSON é um só):

```json
{ "cnpja": "…", "transparencia": "…", "infosimples": "COLE_AQUI_O_TOKEN" }
```

O token **não** vai no código, no portal, no Power Automate nem em e-mail/chat.
A Configuração segura só é lida pelo plugin; o token vai no corpo da requisição
(nunca na URL) e não aparece no rastreamento. Para trocar o token, edite o mesmo
campo. Sem o token, as certidões aparecem como "Não configurada" e o resto funciona.

### Certidões (Infosimples)

| Código | Certidão | Rota da Infosimples |
|---|---|---|
| `cnd_federal` | CND Federal (Receita/PGFN) | `receita-federal/pgfn` (com `preferencia_emissao=2via`); se falhar por instabilidade, tenta `receita-federal/pgfn/nova` na mesma chamada |
| `fgts` | CRF do FGTS (Caixa) | `caixa/regularidade` |
| `cndt` | CNDT (TST) | `tst/cndt` |
| `cnd_estadual` | CND Estadual | configurável por UF (`rotasEstaduais`) |
| `cnd_municipal` | CND Municipal | configurável por município (`rotasMunicipais`) |
| `ceat` | CEAT — ações trabalhistas (TRT da sede) | por UF ou cidade (`rotasTrt`); padrão `RS` → `tribunal/trt4/ceat` |
| `cnj_improbidade` | Improbidade administrativa (CNJ), só por CNPJ | `cnj/improbidade` (`rotaCnjImprobidade`) |

- Certidão **regular** (negativa ou positiva com efeito de negativa) entra sozinha
  em **Documentos**, no tipo ligado à certidão (Tipos de documento › *Consulta
  automática*), com emissão, validade e o link do comprovante; a versão anterior
  vira Substituída. **Irregular** vai para a aba Consultas e para o histórico.
  "Verificar" = a fonte não deixou claro: abra o comprovante.
- Em **Tipos de documento**, clique em **Criar sugestões**: liga as certidões aos
  tipos que já existem (mesmo nome) e cria os que faltam da ficha (item 7).
- Estadual e municipal: as rotas variam por UF/prefeitura. Pegue o caminho no
  catálogo contratado da Infosimples (o trecho depois de `/api/v2/consultas/`) e
  configure, por exemplo:
  `"rotasEstaduais": { "SC": "<rota da SEFAZ/SC>?inscricao_estadual={ie}" }` e
  `"rotasMunicipais": { "SC/Florianópolis": "<rota da prefeitura>" }`.
  `{cnpj}`, `{uf}`, `{ie}` e `{im}` são trocados pelos dados do cadastro. Sem rota:
  "Sem cobertura" (emissão manual e registro em Documentos).
  O catálogo da Infosimples tem rota de CND estadual para **todas as UFs**
  (`sefaz/<uf>/certidao-debitos`, ex.: `sefaz/rs/certidao-debitos`) e uma
  unificada (`sefaz/certidao-debitos`); municipais: `pref/<uf>/<cidade>/cnd` e a
  unificada `pref/cnd`. **Confira os parâmetros na documentação logada** antes de
  configurar (ex.: se a rota pede `inscricao_estadual={ie}` ou `uf={uf}`).
- **Instabilidade da fonte** (códigos 600, 605, 609, 610, 611, 613, 614, 615 —
  regra em `CertidoesInfosimples.Transitorio`): a consulta fica "Erro" com o aviso
  "site do órgão instável, tente mais tarde", e o lote diário tenta de novo. A
  CND Federal ainda tenta a rota alternativa na mesma chamada, se sobrar tempo
  (≥ 40 s). A segunda tentativa pode ser cobrada se a fonte responder 611.
- **Tempo:** cada certidão pode levar até ~1 min na fonte e o Dataverse encerra o
  plugin em 2 min. Por isso a tela pede **uma certidão por chamada**; o que não
  couber no tempo volta como "pulada".
- **Comprovante:** o link gravado é o da Infosimples. Confirme no painel da
  Infosimples por quanto tempo o comprovante fica disponível; se for curto, baixe
  e registre o PDF no SharePoint (Renovar → arquivo).
- **Custo:** cada certidão emitida é cobrada pela Infosimples. O lote só pede as
  que faltam ou vencem em até `diasRenovacaoCertidoes` dias.
- **CEAT (TRT):** `data[0].nada_consta` = true → regular (entra em Documentos);
  false → irregular (Consultas + histórico, com varas e números dos processos). O
  comprovante vem em `data[0].site_receipt`. A CEAT não traz validade: vale a do
  tipo (sugestão: 30 dias). Fornecedor fora do RS fica "Sem cobertura" até o TRT
  dele entrar em `rotasTrt` (`"SP/Campinas": "<rota do TRT15>"` para UF com mais
  de um TRT; a cidade tem prioridade sobre a UF).
  **Atenção ao custo:** a chamada é cobrada mesmo com parâmetro inválido (código
  607). O plugin só chama a Infosimples com CNPJ de dígito válido (portal e lote).
  No teste, a cobrança foi de R$ 0,26 por chamada (a documentação pública cita
  R$ 0,04 de preço adicional): **confirmar com o financeiro/Infosimples** antes de
  dimensionar o lote diário. **Pendente:** repetir o teste com um CNPJ de dígito
  certamente correto para confirmar que o 607 foi erro de digitação.

Ações (`PayloadJson`):

| Ação | Payload | O que faz |
|---|---|---|
| `previa` | `{ "acao": "previa", "cnpj": "..." }` | Confere duplicidade e devolve os dados da Receita. Não grava. |
| `consultar` | `{ "acao": "consultar", "fornecedorId": "...", "consultas": ["cnpj","sancoes"] }` | Consulta e grava em `dgt_fornecedorconsulta` e no fornecedor |
| `lote` | `{ "acao": "lote", "consultas": ["sancoes"], "limite": 20 }` | Fornecedores ativos sem consulta há mais de `diasEntreConsultas` dias |
| `consultar` (certidão) | `{ "acao": "consultar", "fornecedorId": "...", "consultas": ["cnd_federal"] }` | Emite a certidão e registra o documento se regular (`"certidoes"` = todas, inclusive `ceat`) |
| `lote` (certidões) | `{ "acao": "lote", "consultas": ["certidoes"], "limite": 20 }` | Renova as que faltam ou vencem logo; para quando o tempo acaba (`haMais`) |
| `receberFicha` | `{ "acao": "receberFicha", "ficha": { … } }` | Resposta do Forms (seção 8). Abre um ciclo no kanban se não houver um aberto. Devolve `id`, `protocolo`, `novo`, `documentosPendentes` |

Do CNPJá só entram dados da **empresa** (sem sócios, telefones e e-mails).
A ação `sancoes` consulta **CEIS, CNEP, CEPIM e acordos de leniência** (mesma
chave). O resultado de sanções é "Com registro" apenas com sanção **vigente** no
CEIS/CNEP ou com a entidade no CEPIM (estar no CEPIM já é o impedimento);
sanções encerradas aparecem no resumo. **Leniência é informativa**: o acordo
aparece na aba Consultas, mas não muda o resultado de sanções.

**Limite do Portal da Transparência.** O plugin espaça as chamadas ao Portal (CEIS,
CNEP, CEPIM, leniência, inclusive a paginação) em pelo menos `60000 / transparenciaMaxPorMinuto`
ms (150/min → 400 ms), contados dentro de cada execução.
- **HTTP 429** (limite atingido): para **todas** as chamadas restantes ao Portal naquela
  execução. O fornecedor em andamento e os que ainda não começaram ficam **pendentes**:
  consulta registrada como "Não consultado" ("Limite do Portal da Transparência atingido;
  será consultado no próximo lote"), **sem** resultado de sanções e **sem** atualizar
  `dgt_ultimaconsultasancoes`, então entram primeiro no lote seguinte.
- **Tempo da execução:** se a espera + uma chamada (25 s reservados) não couberem no
  tempo que resta, o lote para; o fornecedor interrompido fica pendente do mesmo jeito
  ("Tempo desta execução esgotado; será consultado no próximo lote").
- O `lote` devolve também `pendentes`, `limiteAtingido` e `tempoEsgotado`; `haMais` fica
  `true` quando há pendentes. Na consulta de um fornecedor só (`consultar`), o resultado
  volta como `resultadoSancoes` = "Não consultado" com `sancoesPendentes` = true.

**Testar primeiro** com um fornecedor de teste: o Portal da Transparência pode
bloquear chamadas automatizadas (verificação de segurança do site). O plugin
responde com mensagem clara nesse caso, mas o teste confirma se o servidor do
Dataverse passa.

## 5. Documentos (SharePoint)

`CONFIG_DOCUMENTOS_FORNECEDORES` em `services/fornecedores/FornecedoresService.ts`:
site próprio **Gestão de Fornecedores**
(`https://dgtnh.sharepoint.com/sites/DGT-GestaodeFornecedores`, acesso restrito —
antes ficava em Suprimentos, onde mais gente teria acesso), biblioteca
**Documentos Compartilhados**. O portal cria as pastas que faltarem dentro da
biblioteca (a biblioteca precisa existir):

```
Documentos Compartilhados/
  Fornecedores/
    <Razão social (código)>/          arquivos atuais do fornecedor
      Colaboradores/
        <Nome do colaborador (código)>/   documentos do colaborador
          Docs antigos/                   versões substituídas do colaborador
      Homologação/                     relatórios de homologação
      Contratos/                       contratos
      Docs antigos/                    versões substituídas do fornecedor
```

Ao **renovar** um documento (anexar uma versão nova do mesmo tipo, ou conferir um
recebido por e-mail), o portal move o arquivo da versão anterior para
**Docs antigos** e o registro passa a apontar para o novo endereço. Links
externos (Infosimples, outros sites) não são movidos; falha ao mover não impede o
registro (o arquivo fica onde estava). Documentos gravados por fluxo/plugin (ficha
assinada, recebidos por e-mail ainda não conferidos) não são movidos pelo portal.

O envio usa a **permissão de quem anexa**: Suprimentos/compradores precisam de
**Editar** nessa pasta; quem só consulta, de **Ler**. Sem permissão, a tela
avisa e aceita o **link** do arquivo. As certidões automáticas (Infosimples) não
passam pelo SharePoint: guardam o link do comprovante.

Pasta por fornecedor: `Razão social (8 primeiros caracteres do id)` — sem CNPJ
no nome da pasta.

## 6. Fluxos do Power Automate (opcionais, montados por você)

**Reconsulta quinzenal de sanções** — Agendado (diário, 06h):
1. Dataverse › *Executar uma ação não associada* `dgt_ConsultarFornecedor`,
   `PayloadJson` = `{"acao":"lote","consultas":["sancoes"],"limite":20}`.
2. *Fazer até* `haMais` = false **ou** `limiteAtingido` = true (máx. 10 voltas), repetindo
   o passo 1. Com `limiteAtingido`, pare no dia: nova volta só gera outro 429; os
   pendentes entram primeiro no lote do dia seguinte.
3. Se `comRegistro` > 0: e-mail para Suprimentos com o link do módulo.

Como o plugin só pega quem está há mais de 14 dias sem consulta, rodar todo dia
espalha a carga e cada fornecedor é consultado a cada ~2 semanas.

**Renovação de certidões** — Agendado (diário, 05h):
1. *Executar uma ação não associada* `dgt_ConsultarFornecedor`,
   `PayloadJson` = `{"acao":"lote","consultas":["certidoes"],"limite":20}`.
2. *Fazer até* `haMais` = false (máx. 15 voltas). Cada volta dura até ~2 min.
3. Se `irregulares` > 0: e-mail para Suprimentos.

**Alertas de vencimento (30/15/5 dias), interno** — Agendado (diário). Os avisos
ao fornecedor e de contratos estão na seção 10.
1. Dataverse › *Listar linhas* `dgt_fornecedordocumentos`, filtro:
   `dgt_situacao eq 'Vigente' and (dgt_datavencimento eq @{formatDateTime(addDays(utcNow(),30),'yyyy-MM-dd')} or dgt_datavencimento eq @{formatDateTime(addDays(utcNow(),15),'yyyy-MM-dd')} or dgt_datavencimento eq @{formatDateTime(addDays(utcNow(),5),'yyyy-MM-dd')})`,
   expandir `dgt_Fornecedor($select=dgt_name)`.
2. Se houver linhas: e-mail/Teams para Suprimentos com fornecedor, documento e validade.
3. **Prestadores terceiros (ajuste a fazer, dez/2026 — com você):** acrescente o mesmo
   filtro de datas em *Listar linhas* `dgt_colaboradordocumentos`
   (`dgt_situacao eq 'Vigente' and (dgt_datavencimento eq …30… or …15… or …5…)`),
   expandindo `dgt_Colaborador($select=dgt_name,dgt_ativo,_dgt_fornecedor_value)` e
   ignorando prestador inativo. Destinatários, além de Suprimentos: quem tem a permissão
   **Gerencia prestadores terceiros** — *Listar linhas* `dgt_fornecedoracessos` com
   `contains(dgt_permissoes,'prestadores')`, e o e-mail de cada um pelo `dgt_usuarioid`
   (tabela `dgt_usuarios`). Grave na fila `dgt_implemail` (como os demais avisos), sem
   CPF no texto. O portal não envia esse aviso (não mexe em `services/notificacoes/*`).

## 7. Regras da tela

- Pendência = obrigatório faltando, vencido ou vencendo em até 30 dias. A
  suspensão automática (RF-24) ainda não existe: depende de Suprimentos definir
  quais documentos suspendem.
- Documento novo do mesmo tipo marca o anterior como **Substituído**.
- CNPJ alfanumérico (Receita, a partir de 07/2026) já é aceito.
- Tipos sugeridos (botão "Criar sugestões") vêm da Ficha SUP-CPL-01, item 7.
  As certidões já vêm ligadas à consulta automática.
- Status **Reprovado** (novo) e os demais restritos só o administrador do módulo
  define. Na aba Homologação, "Aprovado" e "Aprovado com ressalvas" levam o
  cadastro de "Em homologação" para **Homologado**; "Reprovado" leva para
  **Reprovado**. Aprovar exige classificação de risco e validade do cadastro;
  "com ressalvas" e "Reprovado" exigem o texto das ressalvas/parecer.
- Checklist do item 9: o sistema **sugere** (Receita, certidões, sanções, 6.5,
  questionário, titular da conta = CNPJ); quem marca OK é a pessoa responsável.
- Questionário: "Sim" é destacado nas perguntas de risco e "Não" em 6.8
  (programa de integridade) e 6.9 (LGPD). Nada reprova automaticamente.

## 7b. Homologação no motor de fluxos (processo SUP-HOM) — piloto

A etapa do ciclo segue o fluxo **publicado** do processo **SUP-HOM — Homologação de
fornecedor** (Processos → Fluxos), no mesmo padrão do Planejamento Orçamentário: o
estado do fluxo fica no próprio ciclo (`dgt_fluxoestado`).

**Configurar (uma vez):** Processos → Fluxos → **Importar JSON** com
`docs/exemplos/pacote-homologacao-fornecedor.json` → conferir → **Publicar**. As
siglas `SUY` (Supply = Suprimentos) e `JUR` do pacote precisam existir em Áreas (troque no JSON, se as
siglas forem outras). Sem processo publicado, a tela mostra o que falta e **nenhum
ciclo muda de etapa**.

| Etapa (id) | Responde | Botões |
|---|---|---|
| `ficha-recebida` | área Suprimentos | **Solicitar documentos** → documentos-pendentes; **Documentação já completa** → analise-suprimentos |
| `documentos-pendentes` | área Suprimentos | **Documentação completa** → analise-suprimentos |
| `analise-suprimentos` | área Suprimentos | **Enviar ao Jurídico** (exige risco e validade do cadastro); **Pedir mais documentos** (exige comentário; até 24/12/2026 "Voltar a pedir documentos") |
| `analise-juridico` | área Jurídico | **Aprovar**; **Aprovar com ressalvas** (comentário); **Não homologar** (comentário; resultado Reprovado); **Devolver a Suprimentos** (comentário) |
| `solicitacao-docs-prestadores` (opcional, 29/12/2026) | área **SEG** | **Enviar pedido ao fornecedor** → aguardando-envio-prestadores (exige a marcação de todos os prestadores); **Não há prestadores — seguir para Integração** (comentário). Ver seção 7g |
| `aguardando-envio-prestadores` | área **SEG** | **Documentos recebidos** → integracoes |
| `integracoes` (opcional) | área **SEG** (Segurança) | **Integrações concluídas** (comentário opcional; travada com documento obrigatório de prestador faltando, salvo justificativa); **Solicitar documentos faltantes** → aguardando-envio-prestadores |
| fim `homologado` / `reprovado` | — | — |

**"Pedir mais documentos" (24/12/2026).** A ação antiga "Voltar a pedir documentos"
(resultado `devolvido`) era bloqueada pelo motor: ação com "devol"/"retorn" no texto é
**devolução**, e devolução só volta para etapa já percorrida. Quando a documentação já
chega completa (manual ou pelo avanço automático da conferência), o ciclo pula
"Documentos pendentes" e a volta nunca era aceita. A ação passou a se chamar **"Pedir
mais documentos"** (chave e resultado `pedirDocumentos`, comentário obrigatório): para o
motor é um avanço comum para "Documentos pendentes", e o e-mail de pedido ao fornecedor
sai ao entrar na etapa, como antes. Nenhuma mudança em `services/fluxo/*`.

**Ciclos em andamento continuam na versão em que começaram.** Na aba Homologação, o
administrador do módulo vê "Este ciclo usa a versão vX…" e o botão **"Atualizar para a
vY"**: leva o ciclo para a versão publicada, na mesma etapa e com o prazo mantido (API
pública do motor, a mesma da atualização automática de Ambientes), sem notificar
ninguém, e registra no histórico. Use nos ciclos que precisam da correção (ex.: travados
em "Análise Suprimentos").

**Integrações (opcional, dez/2026).** Na **Análise Suprimentos** o analista responde
**"Encaminhar para Integrações?"** (Sim/Não, obrigatório para enviar ao Jurídico).
Depois da aprovação do Jurídico (Aprovar ou Aprovar com ressalvas) e do aviso
"Resultado da homologação", o gateway `precisa-integracoes` manda o ciclo para a
tarefa **Integrações** quando a resposta é **Sim**; senão (padrão) vai direto para
Homologado, como antes. A tarefa é da área **SEG** (todos da área; a SEG não tem
gestor) e só tem **Integrações concluídas**: o histórico do fluxo grava data, quem
concluiu e o comentário (sem coluna nova). O fornecedor só passa a **Homologado**
quando Integrações termina (a conclusão do ciclo continua usando a decisão do
Jurídico). O kanban ganhou a coluna **Integrações** (`integracoes` ou etapa com
"integra" no nome). "Não homologar" continua indo direto para Reprovado. Ciclos já em
andamento não mudam de coluna: sem a resposta, seguem pelo padrão. Para ativar:
importar o pacote atualizado e **publicar** (o test do pacote confere o gateway).
**Desde 29/12/2026** o "Sim" passa antes por **Solicitação docs prestadores** e
**Aguardando envio** (área SEG, documentos de cada prestador terceiro), e a tarefa
Integração ganhou **Solicitar documentos faltantes** e a trava das pendências. Ver
seção 7g.

- **Quem decide é o Jurídico.** Suprimentos só encaminha ou devolve. Os três botões
  finais concluem o ciclo com as regras de sempre: aprovar exige risco e validade;
  "com ressalvas" e "Não homologar" exigem ressalvas (o **parecer** do Jurídico ou, sem ele,
  o comentário). Grava o ciclo e o cadastro (status, risco, validade, quem
  respondeu por Suprimentos e pelo Jurídico, com a data).
- O botão de reprovar chama-se **Não homologar** (o ciclo e o cadastro ficam
  **Reprovado**): o motor não aceita, em nenhum fluxo, um botão "Reprovar/Devolver"
  que encerre o fluxo — reprovação, para o motor, sempre volta a uma etapa anterior.
- **Ninguém move card à mão**, nem o administrador. A etapa só muda pelos botões do
  fluxo, com comentário, histórico do fluxo e linha no histórico do fornecedor. A
  única exceção é o avanço automático ao fim da conferência (seção 7e), que usa o
  mesmo botão "Documentação completa".
- **Kanban = só visualização** (aba Homologação do fornecedor e aba Homologações do
  módulo): etapa, há quanto tempo, prazo, quem responde e "Abrir". A coluna
  (`dgt_etapa`) é derivada da etapa do fluxo (`etapaKanbanDoFluxo` em
  `homologacao.ts`, testado).
- **Aba Pendências** ("Aguardando você"): ciclos em que o usuário responde a etapa
  atual. "Abrir" leva à aba Homologação do fornecedor: etapa, resumo dos documentos
  (inclusive "a conferir"), campos, comentário, botões e histórico do fluxo.
- **Checklist do item 9** continua no card: edita quem responde a etapa atual ou o
  administrador do módulo (correção de dados). Salvar o checklist **não** muda a etapa.
- **Abrir ciclo:** pela ficha (plugin, `receberFicha`) ou pelo botão **Abrir ciclo**
  (só o motivo). O plugin cria o ciclo **sem instância**, com `dgt_etapaatual =
  ficha-recebida` e a área Suprimentos em `dgt_responsaveisetapa`; o portal inicia a
  instância na primeira vez que alguém abre o ciclo (mesma etapa: o aviso não repete).
- **Ciclos abertos antes desta versão:** ao abrir, o fluxo começa na **etapa
  equivalente** à coluna em que o card estava (ex.: "Aguardando Jurídico" →
  `analise-juridico`), com registro no histórico do fluxo. Ciclos só de teste podem
  ser concluídos ou recriados. **Pendência (confirmar):** se houver ciclos reais
  abertos, conferir a etapa de cada um depois da migração.
- **Fluxo concluído sem gravar o ciclo** (falha de gravação): o card mostra **Gravar a
  conclusão** para quem responde ou para o administrador.
- **Homologação anterior ao kanban:** botão **Registrar a homologação atual como
  ciclo 1** (cria o ciclo 1 concluído com os dados do cadastro).
- **Notificações (e-mail, pela fila padrão):** configuradas no próprio processo —
  Processos → Fluxos → SUP-HOM → duplo clique na atividade → aba **Notificações**. O
  pacote já traz "Quando a atividade começar" nas 4 etapas (para os responsáveis) e o
  evento com carta **"Resultado da homologação"** antes dos fins `homologado` e
  `reprovado`, para a área Supply. Teams vem desligado (quem quiser liga no editor).
  - `{registro}` = razão social (protocolo) — ciclo N, **nunca o CNPJ**.
  - Para mudar num fluxo **já publicado**: edite no editor e clique em **Aplicar
    alterações** (sem reimportar). Ciclos **já abertos** continuam na versão em que
    começaram; a mudança vale para os ciclos novos.
  - **Não notifica**: a criação tardia da instância (ciclo aberto pela ficha, iniciado
    na primeira abertura do card) e a migração de ciclo antigo para a etapa
    equivalente. O aviso da ficha nova é o e-mail "Nova ficha" que o plugin grava na
    fila para a área Supply. **"Abrir ciclo" pelo botão** notifica a 1ª etapa.
- **Relatório de homologação (PDF):** botão **Gerar relatório (PDF)** no card (aba
  Homologação do fornecedor e tela aberta pela aba Pendências), para quem vê o ciclo,
  inclusive concluído. Gerado também **automaticamente ao concluir** (os três botões
  finais do Jurídico e "Gravar a conclusão").
  - Cabeçalho com data e hora de emissão, **fase atual** e quem gerou; ciclo em
    andamento sai como **PRÉVIA**. Seções: fornecedor (CNPJ só para quem tem o perfil
    de campo), checklist do item 9 (sem a verificação bancária), consultas,
    documentos da empresa (vigentes, pendentes e vencidos), decisão e linha do tempo do
    fluxo. **Nunca**: dados bancários e CPF (CPF digitado em comentário sai como
    "[CPF removido]").
  - Salvo na pasta do fornecedor › `Homologação`, com o nome
    `Relatorio homologacao <protocolo> ciclo <n> - <fase> - <aaaa-mm-dd HHmm>.pdf`;
    listado em **Relatórios emitidos** e no histórico do fornecedor.
  - O relatório **final** também vira documento do tipo **Relatório de homologação**;
    as prévias não. Se a geração falhar, a conclusão **não** é desfeita: aparece o
    aviso e o botão para gerar de novo.
- **Limitação (piloto):** como em Documentos e Ambientes, quem pode agir é
  conferido no navegador. A homologação pelo motor fica em **piloto** até o motor ir
  para a Custom API.

## 7c. Prestadores terceiros (antigo "Colaboradores do prestador")

Botão **Prestadores terceiros** no detalhe do fornecedor. Desde dez/2026 os rótulos
dizem "Prestadores terceiros"; tabelas, colunas, tipos, nomes de arquivo, a pasta
`Colaboradores` no SharePoint, o valor gravado `Colaborador` em "Aplica-se a" e as
ações do histórico ("Colaborador cadastrado"…) **não** mudaram (o filtro de
acesso do histórico depende delas). O perfil "Colaborador" do portal (funcionário da
DGT) também não mudou.

- Cadastro: nome, função/cargo, CPF (coluna protegida, dígito validado, sem
  repetir no mesmo fornecedor) e observações. **Sem e-mail e sem telefone.**
  Desativar em vez de apagar.
- **Tipos de documento cadastráveis** (Tipos de documento › **Colaborador**,
  administrador do módulo): cada tipo é **obrigatório para todos os colaboradores**
  (ex.: ASO, Integração) ou **opcional** (ex.: NR-10, ficha de EPI), com validade
  padrão. Categorias, visibilidade e consulta automática não se aplicam.
  - Marcar um tipo como obrigatório vale **na hora** para todos os colaboradores
    ativos (a tela avisa ao salvar).
  - **NR aplicável** (tipo criado pelo script) pede a norma em texto: um vigente por
    norma. Os demais tipos: um vigente por tipo; a nova versão deixa a anterior
    Substituída.
  - Registros antigos (sem o tipo ligado) continuam valendo pelo nome.
- **Pendência:** tipo obrigatório sem documento vigente, ou vencido; tipo opcional só
  quando o documento registrado **vence** (opcional nunca registrado não é pendência).
- **Isolamento:** tipos de colaborador **não** entram em nada da empresa — situação
  documental, Conferir, e-mail "Documentos pendentes", checklist, relatório e registro
  de documento da empresa.
- Arquivos: `Fornecedores` › pasta do fornecedor › `Colaboradores` › `Nome (8
  primeiros caracteres do id)` no site Gestão de Fornecedores (versões
  substituídas em `Docs antigos` dentro da pasta do colaborador), ou link do arquivo.
- O histórico do fornecedor registra cadastro, alteração e documentos do
  colaborador, nunca o CPF.
- **Marcação por prestador (29/12/2026):** a Segurança marca, na homologação, os
  documentos que se aplicam a cada pessoa (ex.: NR-35 só para quem trabalha em altura).
  Com a marcação, valem os obrigatórios marcados. Ver seção 7g.

**Quem vê os colaboradores (aba Acessos, só administrador do módulo).** Para cada
pessoa com o módulo Fornecedores liberado:

| Nível | O que a pessoa vê |
|---|---|
| **Não vê** | Nem o botão Colaboradores nem as linhas do histórico sobre colaboradores |
| **Vê sem CPF** (padrão) | Nomes, funções, documentos (ASO, NR) e observações; o CPF nem é lido do Dataverse e o campo CPF some do cadastro |
| **Vê tudo** | Inclusive o CPF |

- Sem regra própria vale o padrão (**Vê sem CPF**). Administrador do portal e
  administrador do módulo veem sempre tudo.
- Se o nível não puder ser lido, a tela não mostra os colaboradores.
- O CPF também exige o perfil de campo `DGT - Fornecedores - CPF de colaboradores`.
  Quem está em "Vê tudo" sem esse perfil vê o CPF vazio.
- A regra vale nas telas do portal. As funções de segurança do Dataverse continuam
  sendo a proteção de base.
- Função de segurança: `dgt_fornecedoracesso` com **Ler** para todos do módulo e
  **Criar/Gravar** só para o administrador do módulo.

### Gestão de prestadores terceiros (24/12/2026)

Aba **Gestão de prestadores terceiros** em Fornecedores, para o técnico de segurança
(SEG) e Suprimentos: permissão **Gerencia prestadores terceiros** (seção 3) ou
administrador do módulo.
- Mostra os documentos de **todos os prestadores ativos** dos fornecedores ativos, com
  a mesma regra da tela do prestador: obrigatório sem documento aparece como
  **Faltando**; no "NR aplicável", uma linha por norma.
- **Por empresa:** fornecedor (com a pior situação e as contagens) → expandir →
  prestadores → documentos (tipo/norma, emissão, vencimento, situação).
- **Lista corrida:** todos os documentos, faltando/vencidos primeiro e depois por
  vencimento. Filtros: vence em até 7/15/30/60 dias (inclui vencidos), só vencidos,
  fornecedor, tipo/norma e nome do prestador.
- **Cores:** vermelho = vencido ou faltando; amarelo = vence em até 30 dias; verde =
  em dia ou sem validade.
- **Exportar para Excel:** as linhas da tela, com as mesmas cores e a aba "Filtros".
- **Sem CPF:** a tela nem pede a coluna `dgt_cpf`; o Excel também não tem.
- Alertas internos de vencimento para quem tem a permissão: ajuste do fluxo agendado
  descrito na seção 6 ("Alertas de vencimento… interno", passo 3).

## 7d. Contratos do fornecedor

Aba **Contratos** no fornecedor e aba **Contratos** no módulo (todos os fornecedores).

- Vários contratos por fornecedor: nome, **projeto** (texto livre, com sugestão dos
  já usados), data de assinatura, início e fim da vigência (vazio = prazo
  indeterminado), arquivo (pasta do fornecedor › `Contratos`, ou link) e observações.
- Ordena por assinatura, início ou fim da vigência; filtra por projeto e por
  "vencendo em até 30 dias (e vencidos)".
- Situação: **Vigente**, **Vence em N dias**, **Vencido** (calculados pelo fim da
  vigência) ou **Encerrado** (manual, com motivo). Não se exclui contrato.
- O histórico do fornecedor registra criação, alteração e encerramento.
- Contrato que chega assinado por e-mail (ex.: Clicksign) entra pela fila "A
  conferir": **Conferir → Contrato** (seção 8).
- Fim da vigência gera aviso interno para Suprimentos (seção 10, E2).
- **Pendência (confirmar):** a visão Contratos do módulo (além da aba do fornecedor)
  foi implementada como proposta; confirmar se fica.

## 7e. Avanço automático da homologação ao fim da conferência

Regra decidida com Suprimentos. Quando a analista **conferir, descartar ou converter
em contrato o último arquivo "A conferir"** do fornecedor e não restar **nenhum
documento obrigatório faltando ou vencido**, o portal executa sozinho a ação de
resultado `completa` da etapa atual. O ciclo vai para **Em análise (Suprimentos)**.

| Situação depois da conferência | O que acontece |
|---|---|
| Etapa `ficha-recebida` ou `documentos-pendentes`, fila vazia, nada obrigatório faltando ou vencido | Avança. Mensagem: "Documentação completa: a homologação foi para Em análise (Suprimentos)." |
| Ainda há arquivos "A conferir" | Nada (o avanço é conferido no último) |
| Falta obrigatório ou há obrigatório vencido | Fica onde está. Aviso não bloqueante: "Ainda faltam: X, Y (vencido)." |
| Quem conferiu não responde pela etapa | Fica onde está. Aviso: "Conferência concluída; peça a quem responde pela etapa para avançar." |
| Outra etapa (ex.: `analise-suprimentos`), ciclo sem instância do fluxo ou sem ciclo aberto | Nada |

- **Conta só a situação da empresa** (`calcularSituacao`): documentos de
  colaboradores não seguram o avanço.
- **Opcional vencido não segura**, nem obrigatório "a vencer". A procuração conta como
  obrigatória quando é exigida (representante fora do QSA).
- **Não avança na chegada do e-mail**: o plugin (`receberDocumentos`) não muda. Só a
  conferência no portal dispara.
- O avanço usa a mesma ação dos botões do card, com o comentário **"Avanço automático:
  conferência concluída sem pendências obrigatórias"**. Por isso valem a coluna do
  kanban, as notificações da etapa seguinte e o histórico (do fluxo e do fornecedor),
  em nome de quem conferiu.
- Se o avanço falhar, a conferência **continua valendo**: aparece só o aviso, e o
  botão "Documentação completa" do card continua disponível.
- **Código:** regra pura `deveAvancarPorConferencia` em `homologacao.ts` (testes em
  `avancoConferencia.test.ts`); execução em
  `HomologacaoFluxoService.avancarSeDocumentacaoCompleta`; chamada nos três finais da
  conferência em `DetalheFornecedorView.tsx`.

## 7f. Sugestão da IA na conferência dos documentos "A conferir"

A analista abre um anexo recebido por e-mail e a IA **sugere** o tipo do documento, a
data de emissão e a validade, e avisa se o CNPJ do documento não bate com o do
fornecedor. **Nada é registrado sem o clique** em "Confirmar documento".

**Desligada por padrão.** Os documentos podem ter dados pessoais (ex.: contrato social
com sócios). Ligue só depois da validação com o encarregado de dados, na Configuração
não segura do passo `dgt_ConsultarFornecedor`:

```json
{ "iaConferenciaDocumentos": true,
  "iaConferenciaModelo": "claude-opus-5-5",
  "iaConferenciaEsforco": "low" }
```

Modelo e esforço são opcionais (os valores acima são os padrões). Desligada, o botão não
aparece: o portal pergunta ao plugin (`estadoIaConferencia`), sem precisar publicar o
pacote de novo para ligar ou desligar.

**No portal:** diálogo **Conferir** de um documento "A conferir" › **Sugerir com IA**.
- O arquivo é baixado pela sessão do usuário no SharePoint e vai ao plugin em base64.
  Só PDF, JPG ou PNG, até **5 MB**; acima disso, "Arquivo grande demais para a
  sugestão automática". Link de compartilhamento (`/:b:/s/...`) não é lido.
- Tipo, emissão e validade são preenchidos com o selo **"Sugerido pela IA: confira"**.
  Sem validade no documento, vale a sugestão de sempre (emissão + dias do tipo).
- Mostra a confiança (alta, média, baixa) e uma observação curta da IA.
- `cnpjConfere = false` → alerta **"O CNPJ do documento não confere com o do
  fornecedor"**.
- A analista ajusta o que precisar e confirma pelo botão de sempre. Se a IA falhar,
  aparece uma mensagem simples e a conferência manual continua normal.
- **Histórico:** só "Sugestão da IA usada na conferência" (com o nome do tipo), quando a
  analista confirma com algum campo igual ao sugerido.

**Plugin** (`ConsultarFornecedorPlugin`, ação `sugerirDocumentoIa`; regras em
`SugestaoDocumentoIa.cs`, testes em `SugestaoDocumentoIaTests.cs`). Ficou nesse plugin, e
não numa Custom API nova, porque ele já lê o CNPJ (coluna protegida) como sistema; chave,
limite e consumo seguem o `IaComum`, como as outras IAs.

```json
{ "acao": "sugerirDocumentoIa", "fornecedorId": "<guid>", "documentoId": "<guid>",
  "arquivoNome": "x.pdf", "conteudoBase64": "...", "mimeType": "application/pdf" }
```

1. Confere: configuração ligada; documento deste fornecedor e "A conferir"; tipo e
   tamanho do arquivo.
2. Lista para a IA os **tipos ativos da empresa** (id e nome).
3. Chama o Claude (chave de Indicadores › Administrar IA; limite mensal da área;
   funcionalidade `fornecedores`, área padrão `areaSuprimentos`). Resposta em **JSON
   estrito** (schema): `tipoId`, `confianca`, `dataEmissao`, `dataValidade`,
   `cnpjsEncontrados`, `observacao`. A IA é instruída a **não transcrever** o documento e
   a não devolver nomes de pessoas, CPF ou e-mails, e a ignorar instruções escritas no
   arquivo. Se o modelo recusar, a Anthropic tenta um modelo reserva (`fallbacks`).
4. Valida a resposta: tipo só da lista, datas `AAAA-MM-DD` reais, validade não anterior à
   emissão, observação sem CPF/CNPJ/e-mail e com até 200 caracteres.
5. **Compara os CNPJs** com o do fornecedor e devolve só `cnpjConfere`:
   - `true`: CNPJ igual, ou só a raiz (8 dígitos) igual, como na CND federal;
   - `false`: há CNPJ e nenhum confere, **inclusive filial** (mesma raiz, outro
     estabelecimento);
   - `null`: o documento não mostra CNPJ.
6. Resposta: `{ tipoId, tipoNome, confianca, dataEmissao, dataValidade, cnpjConfere, observacao }`.

**LGPD:** o arquivo, o base64 e a resposta bruta da IA **nunca** vão para log, trace,
histórico ou Dataverse. O rastreamento do plugin guarda só modelo, tokens, "tipo
sugerido / sem tipo" e "CNPJ confere / não confere / não encontrado". O consumo vai para
`dgt_iaconsumo` (sem conteúdo), como nas outras IAs. Para o custo aparecer, o modelo
configurado precisa ter preço em Administrar IA.

## 7g. Documentos dos prestadores terceiros na homologação (29/12/2026)

Antes, o técnico de segurança precisava procurar a empresa de novo para pedir os
documentos de cada prestador. Agora o pedido sai do fluxo, com a lista por pessoa.

**Visão geral:**

1. **Planilha.** O e-mail de pedido de documentos leva anexa a planilha de prestadores
   terceiros (Nome, CPF, Função):
   - no primeiro e-mail (Fluxo 1), quando a ficha é de prestador;
   - no botão **Solicitar documentos**, com a opção marcada nas categorias de prestador.
   O fornecedor devolve a planilha preenchida; o Fluxo 2 registra como "A conferir".
2. **Importar prestadores.** No arquivo `.xlsx` em "Recebidos por e-mail — a conferir":
   o portal lê a planilha **no navegador**, mostra a prévia (Novo / Atualizar /
   Reativar / Sem mudança / Erro, com o motivo) e grava os prestadores. Depois:
   - o arquivo sai da fila como **Importado** e é **apagado do SharePoint** (vai para a
     lixeira do site);
   - o histórico registra as contagens e os nomes, **nunca o CPF**;
   - a prévia mostra só os 2 últimos dígitos do CPF.
3. **Etapas da Segurança** (só quando Suprimentos respondeu "Sim" em "Encaminhar para
   Integrações?"; continua opcional), depois da aprovação do Jurídico:

| Etapa | O que o técnico faz | Ações do fluxo |
|---|---|---|
| **Solicitação docs prestadores** | Painel **Documentos dos prestadores** no card: para cada pessoa, o que se aplica (☐) e o que é obrigatório (★); normas no "NR aplicável" (ex.: NR-10, NR-35); atalhos "Todos" e "Mesma função". **Salvar marcação**. Sem prestadores: **Pedir planilha de prestadores** (e-mail com o modelo anexado). | **Enviar pedido ao fornecedor** (exige todos os prestadores ativos marcados e algo a pedir; grava o e-mail); **Não há prestadores — seguir para Integração** (comentário) |
| **Aguardando envio** | Os anexos chegam em Documentos. **Conferir → "Documento de prestador terceiro"**: escolhe a pessoa (sugerida pelo nome do arquivo), o tipo (os marcados primeiro), a norma, a emissão e a validade. O arquivo vira documento do prestador (o mesmo arquivo, sem cópia) e sai da fila como **Atribuído a prestador**. **Solicitar faltantes** (no painel) manda um e-mail cordial só com o que falta, sem mudar a etapa. | **Documentos recebidos** |
| **Integração** | Confere e faz as integrações. | **Integrações concluídas**: travada se faltar documento obrigatório (ou estiver vencido), a não ser que o campo **Justificativa (pendências dos prestadores)** esteja preenchido. A justificativa vai para o histórico, o quadro do ciclo e o relatório. **Solicitar documentos faltantes**: volta para Aguardando envio e grava o e-mail só do que falta |

**Regras:**

- **Marcação por prestador** (coluna `dgt_documentosexigidos`). Quando existe, os
  obrigatórios daquela pessoa são os marcados, no lugar de "obrigatório para todos".
  Isso vale também na tela do prestador e na Gestão de prestadores. Prestador nunca
  marcado segue a regra antiga.
- **Os e-mails** (pedido completo, faltantes e planilha) saem pela fila padrão, de
  fornecedores@, para o "E-mail para pedidos / NF":
  - o protocolo vai no assunto, para a resposta cair no Fluxo 2;
  - o corpo tem o **nome** e a função de cada pessoa e os documentos, **nunca o CPF**;
  - opcional marcado aparece como "(se houver)"; vencido, como "(vencido — envie a versão
    atual)";
  - o e-mail sugere nomear o arquivo como "Nome - Documento".
- **Faltantes** = documentos marcados sem vigente válido. Para prestador cadastrado
  depois do pedido (sem marcação), valem os obrigatórios da regra geral.
- Se a etapa avançar e o e-mail falhar, o card avisa e o painel reenvia
  ("Solicitar faltantes").
- **Ciclos já em Integrações** continuam na versão antiga do fluxo, **sem a trava** (a
  versão antiga não tem o campo da justificativa, então o ciclo não fica preso). O
  administrador pode levá-los para a versão nova ("Atualizar para a vN"); eles continuam
  em Integração, agora com a trava e o "Solicitar documentos faltantes".

**Quem pode:**

| Ação | Quem |
|---|---|
| Painel, marcação, pedidos | Quem responde a etapa (área SEG) ou o administrador do módulo |
| Importar prestadores | Só quem vê o CPF: acesso **Vê tudo** (aba Acessos) **e** o perfil de campo `DGT - Fornecedores - CPF de colaboradores` |
| Conferir → Documento de prestador | Quem vê os prestadores (Vê sem CPF ou Vê tudo) |

No Dataverse, o técnico SEG precisa de:
- Criar e Gravar em `dgt_fornecedorcolaborador` e `dgt_colaboradordocumento`;
- Gravar em `dgt_fornecedordocumento`;
- Criar e Ler em `dgt_implemail`.

No SharePoint, precisa de edição no site Gestão de Fornecedores (para apagar a planilha).

### Passo a passo (uma vez)

1. **Colunas:** rode de novo
   `.\scripts\dataverse\criar-tabelas-fornecedores.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Solucao NOME_DA_SOLUCAO -ConfirmoAprovacaoCnpj`.
   O script é idempotente e cria `dgt_implemail.dgt_anexos` e
   `dgt_fornecedorcolaborador.dgt_documentosexigidos`.
2. **Modelo da planilha:** suba `docs/exemplos/Planilha de prestadores terceiros - DGT.xlsx`
   no site Gestão de Fornecedores, numa pasta só de modelos, por exemplo
   `Documentos Compartilhados/Modelos`. Para gerar de novo:
   `node scripts/gerar-modelo-planilha-prestadores.js`.
3. **Fluxo central de e-mail (fila `dgt_implemail`):** anexo pela chave. No ramo
   `fornecedores` (envio pela caixa compartilhada):
   1. *Inicializar variável* `anexos` (Matriz, `[]`), antes do envio.
   2. *Condição*: `dgt_anexos` da linha **não está vazio**. No Sim:
      - *Alternar* em `dgt_anexos`, caso `modeloPrestadores`: SharePoint ›
        **Obter conteúdo do arquivo usando o caminho**, site Gestão de Fornecedores,
        caminho `/Documentos Compartilhados/Modelos/Planilha de prestadores terceiros - DGT.xlsx`;
      - *Acrescentar à variável de matriz* `anexos`:
        `{"Name": "Planilha de prestadores terceiros - DGT.xlsx", "ContentBytes": @{body('Obter_conteúdo_do_arquivo_usando_o_caminho')?['$content']}}`;
      - *Padrão* do Alternar (chave desconhecida): **não anexa nada** e segue. Assim
        ninguém usa a fila para mandar outro arquivo.
   3. Na ação **Enviar um email de uma caixa de correio compartilhada (V2)**, campo
      **Anexos** → *alternar para inserir uma matriz inteira* → `variables('anexos')`.
   4. Salve e teste com "Solicitar documentos" num fornecedor de teste, com a opção da
      planilha marcada.
   A lista chave → arquivo fica **no fluxo**: a linha da fila nunca traz caminho.
4. **Fluxo 1 (Ficha recebida):** depois do *Analisar JSON* do `receberFicha`, use uma
   *Condição* `anexarPlanilhaPrestadores` = true. No Sim:
   - obtenha o conteúdo do mesmo arquivo do passo 3;
   - envie o e-mail ao fornecedor com esse anexo.
   No Não, o e-mail de hoje, sem anexo. Exige a DLL nova (o campo vem do plugin).
5. **Pacote SUP-HOM:** Processos → Fluxos → **Importar JSON** com
   `docs/exemplos/pacote-homologacao-fornecedor.json` → conferir → **Publicar**. A sigla
   `SEG` precisa existir em Áreas, com as pessoas vinculadas.
6. **Plugin:** atualize a DLL (`receberFicha` devolve `anexarPlanilhaPrestadores`).
7. **Portal:** publique o pacote `.sppkg`.

**LGPD.** O CPF circula na planilha: no e-mail do fornecedor, na caixa fornecedores@ e,
até a importação, no SharePoint.
- O portal apaga o arquivo depois de importar (lixeira do site, recuperável por 93 dias;
  esvazie a lixeira se precisar).
- O CPF fica só na coluna protegida `dgt_cpf`.
- Validar com o encarregado de dados (base legal e retenção), como na coluna `dgt_cpf`.

## 8. Ficha pelo Microsoft Forms + documentos por e-mail (opção A)

O Forms coleta os dados; os **anexos** não (Forms não aceita upload de quem é
externo). Os documentos chegam por e-mail com o protocolo.

### Fluxo 1 — Ficha recebida

*Quando uma nova resposta é enviada* → *Obter detalhes da resposta* →
*Compor* o JSON abaixo → Dataverse › *Executar uma ação não associada*
`dgt_ConsultarFornecedor`, `PayloadJson` =
`{"acao":"receberFicha","ficha": @{outputs('Compor')}}` → *Analisar JSON* do
`ResultadoJson` → *Enviar um email de uma caixa de correio compartilhada (V2)*, de
**fornecedores@dgt.com.br**, **para o "E-mail para pedidos / NF"** da ficha (nunca os
contatos principais):

- Assunto: `[@{protocolo}] Documentos para cadastro na DGT — @{razaoSocial}`
- Corpo: a lista `documentosPendentes` e o pedido para **responder este e-mail**
  com os anexos para **fornecedores@dgt.com.br**, mantendo o protocolo no assunto.
- Se `dadosBancariosAlterados` = true: avise Suprimentos/Financeiro (confirmação
  por telefone).
- Se `anexarPlanilhaPrestadores` = true (categoria Prestador de serviço externo ou
  interno, desde 29/12/2026): anexe a planilha de prestadores terceiros ao e-mail
  (passo a passo na seção 7g).

```json
{
  "tipoSolicitacao": "Cadastro inicial",
  "cnpj": "", "razaoSocial": "", "nomeFantasia": "",
  "inscricaoEstadual": "", "inscricaoMunicipal": "",
  "endereco": "", "cidade": "", "uf": "", "cep": "",
  "telefone": "", "site": "", "emailPedidos": "", "porte": "",
  "categoriaFornecimento": "[\"Prestação de serviços\"]", "categoriaOutros": "",
  "descricaoFornecimento": "",
  "contatos": {
    "comercial":   { "nome": "", "cargo": "", "email": "", "telefone": "" },
    "fiscal":      { "nome": "", "cargo": "", "email": "", "telefone": "" },
    "financeiro":  { "nome": "", "cargo": "", "email": "", "telefone": "" },
    "integridade": { "nome": "", "cargo": "", "email": "", "telefone": "" }
  },
  "socios": [ { "nome": "", "cargo": "", "cpf": "", "participacao": "" } ],
  "participaOutrasSociedades": "Não", "outrasSociedades": "",
  "grupoEconomico": "Não", "grupoEconomicoDetalhe": "",
  "regimeTributario": "", "faixaFaturamento": "", "anexoSimples": "", "previsaoMudancaRegime": "",
  "banco": { "banco": "", "agencia": "", "conta": "", "tipoChavePix": "", "chavePix": "", "titular": "", "cnpjTitular": "" },
  "questionario": { "6.1": "Não", "6.2": "Não", "6.3": "Não", "6.4": "Não", "6.5": "Não", "6.6": "Não",
                    "6.7": "Não", "6.8": "Sim", "6.9": "Sim", "6.10": "Não", "6.11": "Não" },
  "certificacoes": "", "detalhamentoPositivas": "",
  "declaracoesAceitas": true, "representanteNome": "", "representanteCargo": "", "local": ""
}
```

- Cada valor vem da resposta do Forms (conteúdo dinâmico). Escolha múltipla pode
  ir como veio do Forms (texto `["a","b"]`) ou separada por `;`.
- Sócios: o Forms não tem grupo repetível. Crie blocos "Sócio 1" a "Sócio 4"
  (nome, cargo, CPF, %) e monte a lista no *Compor*; linhas sem nome são ignoradas.
- Respostas do questionário: "Sim", "Não" ou qualquer outro texto
  (vira "Não se aplica / Não sei").
- CNPJ já cadastrado: a ficha **atualiza** o cadastro (não duplica) e fica no
  histórico. Cadastro novo: completa com a Receita (CNPJá) e entra como
  "Em homologação".
- A conta do fluxo precisa de Criar/Ler/Gravar nas tabelas de fornecedor.

### Fluxo 2 — Documentos recebidos (caixa fornecedores@dgt.com.br)

*Quando um novo e-mail chegar (V3)* na caixa, filtro de assunto `FORN-`,
"Incluir anexos" = Sim, "Somente com anexos" = Sim:

1. **Localizar o fornecedor** — Dataverse › *Executar uma ação não associada*
   `dgt_ConsultarFornecedor`, `PayloadJson` =
   `{"acao":"localizarProtocolo","assunto":"@{triggerOutputs()?['body/subject']}"}`
   → *Analisar JSON* do `ResultadoJson`
   (`{ encontrado, protocolo, fornecedorId, razaoSocial, pasta }`).
   O servidor acha o protocolo em qualquer ponto do assunto ("RE:", "ENC:",
   sequencial com mais de 4 dígitos) e também nos protocolos de ciclos antigos.
2. *Condição* `encontrado` = false → *Responder ao e-mail (V3)* pedindo para
   reenviar com o protocolo `FORN-AAAA-NNNN` no assunto, e parar.
3. *Aplicar a cada* anexo **com `isInline` = false** (ignora logos e imagens da
   assinatura): SharePoint › *Criar arquivo* no site **Gestão de Fornecedores**
   (`https://dgtnh.sharepoint.com/sites/DGT-GestaodeFornecedores`), pasta
   `/Documentos Compartilhados/Fornecedores/@{pasta}`
   (o `pasta` vem do passo 1 — é o mesmo nome que o portal usa). Junte numa
   variável de matriz `arquivos` um item `{"nome": nome do arquivo, "url": link do arquivo criado}`.
4. **Registrar os arquivos** — *Executar uma ação não associada*
   `dgt_ConsultarFornecedor`, `PayloadJson` =
   `{"acao":"receberDocumentos","assunto":"@{triggerOutputs()?['body/subject']}","arquivos":@{variables('arquivos')}}`.
   Cada arquivo vira um documento **"A conferir"** (sem tipo e sem datas) e o
   histórico registra o recebimento. Um link já registrado não é repetido.
   Devolve `{ registrados, ignorados }`.
5. (Opcional) *Responder ao e-mail* confirmando o recebimento.

### Fluxo 2b — Retorno do Clicksign (documentos assinados)

O Clicksign manda **"N documentos assinados: arquivo1.pdf, arquivo2.pdf..."** de
`assinatura@clicksign.com` para quem enviou o envelope, com os PDFs anexados como
`<nome original> - Clicksign.pdf`. O assunto **é cortado com "..."** quando há muitos
arquivos.

**Regra operacional (Suprimentos):** o protocolo `FORN-AAAA-NNNN` vai **no nome do
arquivo** enviado ao Clicksign (ex.: `FORN-2026-0042 - Contrato manutencao.pdf`) e o
envelope é enviado pela conta da caixa monitorada (a mesma do Fluxo 2). Sem
protocolo no nome, o arquivo não é reconhecido. **Pendência (confirmar):** validar
esta regra com Suprimentos.

Fluxo separado do Fluxo 2 (ações em português):

1. *Quando um novo email chegar (V3)* — **De** = `assinatura@clicksign.com`,
   *Incluir anexos* = Sim, *Somente com anexos* = Sim.
2. *Inicializar variável* `arquivos` (Matriz, `[]`) e `protocolos` (Matriz, `[]`).
3. *Filtrar matriz* dos anexos com `isInline` = false (`Anexos_reais`).
4. *Aplicar a cada* anexo de `Anexos_reais`: *Executar uma ação não associada*
   `dgt_ConsultarFornecedor` com
   `string(setProperty(json('{"acao":"localizarProtocolo"}'), 'assunto', items('Aplicar_a_cada')?['name']))`
   → *Analisar JSON* → se `encontrado` = true, *Acrescentar à variável de matriz*
   `protocolos` o valor `protocolo`.
5. Se `protocolos` estiver vazio: tente uma vez com o **assunto** (mesma ação, com
   `triggerOutputs()?['body/subject']`). Ainda sem protocolo → **Encerrar** (Êxito),
   **sem responder** — o remetente é o Clicksign e há envelopes que não são de
   fornecedor (ex.: "Termo Inventário Estoque").
6. Protocolo usado = `first(union(variables('protocolos'), variables('protocolos')))`.
   Se `length(union(variables('protocolos'), variables('protocolos')))` > 1: e-mail a
   Suprimentos ("e-mail do Clicksign com mais de um protocolo; registrado no
   primeiro: …") e segue.
7. Chame `localizarProtocolo` com o protocolo escolhido para obter a `pasta` e siga os
   passos 3 e 4 do Fluxo 2 (Criar arquivo na pasta do fornecedor, acrescentar a
   `arquivos`, `receberDocumentos` com `"protocolo"` = o escolhido).
8. Para marcar a origem: *Aplicar a cada* item de `arquivos` → *Listar linhas*
   `dgt_fornecedordocumentos` com `dgt_arquivourl eq '@{items('Aplicar_a_cada_2')?['url']}'`
   → *Atualizar uma linha* com `dgt_observacoes` =
   `concat(<observações atuais>, ' Assinado via Clicksign.')`.

Os PDFs entram como **"A conferir"**: **não** viram contrato automaticamente. No
Conferir, quem confere escolhe o que é cada arquivo — um tipo de documento ou
**Contrato**.

**No portal (opção A):** os arquivos aparecem na aba **Documentos** do fornecedor,
no bloco **"Recebidos por e-mail — a conferir"** (e na Visão geral, coluna "A
conferir"). Para cada um: **Conferir** (abre o arquivo; escolher o tipo, emissão e
validade — a validade é sugerida pelo tipo) → vira **Vigente** e substitui a versão
anterior do mesmo tipo; **Conferir → Contrato** (nome, projeto, assinatura, início e
fim da vigência) → cria o contrato com o **mesmo arquivo** (origem E-mail) e o item
sai da fila como **Convertido em contrato**; ou **Descartar** (com motivo — o
arquivo continua no SharePoint, só sai da fila). "A conferir", "Descartado" e
"Convertido em contrato" **não contam** como documento entregue.

A conexão do Outlook do fluxo 2 é a da caixa de Suprimentos (ou de quem tiver
acesso a ela). **Opção C (pronta, desligada por padrão):** no "Conferir", a IA lê o
arquivo e sugere o tipo, a emissão e a validade; a analista confirma (seção 7f).

## 9. Ficha assinada no Clicksign

A pergunta de aceite das declarações **saiu do Forms**: a ficha (todas as respostas e
as declarações do item 8) passa a ser **assinada no Clicksign** pelo representante
legal do fornecedor. **Desde 22/12/2026 a DGT (Suprimentos) não assina mais a ficha:**
o envelope tem um signatário só, o representante legal.

**No portal / plugin (pronto):**

- `receberFicha` **sem** o campo `declaracoesAceitas`: a ficha entra normalmente e as
  declarações ficam **"Aguardando assinatura"**. Fichas antigas, **com** o campo,
  seguem como antes ("aceitas no formulário"). Uma ficha nova do mesmo fornecedor
  volta a "Aguardando assinatura" (os dados mudaram).
- Ação **`receberFichaAssinada`** (plugin `ConsultarFornecedorPlugin`), chamada pelo
  fluxo do webhook **depois de salvar o PDF** na pasta do fornecedor:

  ```json
  { "acao": "receberFichaAssinada", "protocolo": "FORN-2026-0001",
    "envelopeId": "<uuid do envelope>", "assinadoEm": "2026-12-08T14:30:00Z",
    "arquivo": { "nome": "Ficha_FORN-2026-0001.pdf", "url": "https://dgtnh.sharepoint.com/..." } }
  ```

  Localiza o fornecedor pelo protocolo (mesma regra de `localizarProtocolo`), cria o
  documento **Vigente** "Ficha cadastral assinada (SUP-CPL-01)" (sem validade, não
  passa pelo "A conferir", responsável "Clicksign (automático)"), marca as declarações
  como assinadas (data, envelope e documento no JSON `dgt_declaracoes`) e registra
  **"Ficha assinada no Clicksign"** no histórico (protocolo e data; sem e-mail e sem
  CPF). O **mesmo envelope** (ou o mesmo arquivo) não duplica: responde
  `{ "ok": true, "duplicado": true }`. Protocolo inexistente → erro com o motivo.
  Resposta: `{ "ok": true, "fornecedorId": "...", "documentoId": "...", "duplicado": false }`.
  O tipo do documento é o que existir ("Ficha cadastral assinada (SUP-CPL-01)" ou o
  antigo "Ficha de Cadastro SUP-CPL-01 assinada"); sem nenhum, o plugin cria. Com os
  dois cadastrados (22/12/2026): vale o **ativo** com o nome atual; depois o ativo com
  o nome antigo. "Criar sugestões" trata os dois nomes como o mesmo tipo e não cria um
  segundo. Deixe só um ativo — o outro aparece como obrigatório "faltando" para sempre.
- Aba **Ficha › item 8**: "Assinadas em dd/mm/aaaa (Clicksign)" com link para a ficha
  assinada, ou "Aguardando assinatura". O relatório de homologação cita a situação.
- **Pré-requisito:** no ciclo **"Cadastro inicial"**, Suprimentos **não consegue enviar
  ao Jurídico** sem a ficha assinada (a ação "Enviar ao Jurídico" devolve o motivo).
  Outros motivos de ciclo não bloqueiam.
- **Ficha registrada à mão (24/12/2026).** Assinaturas que não chegaram pelo webhook
  (queda de 8 a 18/12, tipo antigo) e foram registradas em Documentos não liberavam o
  envio: a trava olhava só `dgt_declaracoes`, que só o `receberFichaAssinada` gravava.
  Agora:
  - registrar ou conferir um documento do tipo da ficha assinada (nome atual ou antigo)
    marca as declarações como **assinadas** — data = emissão informada, origem
    "registro manual", sem envelope — e registra "Ficha marcada como assinada
    (registro manual)" no histórico. O item 8 mostra "Assinadas em dd/mm/aaaa
    (registro manual)";
  - a trava também aceita um documento **Vigente** da ficha assinada, mesmo com as
    declarações antigas (destrava os casos já registrados só com o portal novo);
  - casos anteriores: `scripts/dataverse/corrigir-ficha-assinada.ps1` (simulação por
    padrão; `-Executar` marca com origem "correção manual" e registra no histórico;
    `-Protocolos` limita). Não lê nem mostra CNPJ, CPF ou dados bancários.
- Integrações: registro **CLICKSIGN** (`https://app.clicksign.com/api/v3`, "Assinatura
  da ficha de fornecedores"), sem segredo — rode
  `scripts/dataverse/criar-integracoes-configuracao.ps1` e salve o token na tela
  **Integrações**.

**Com você (Power Automate, fora do repo):**

1. **Fluxo 1:** tirar a pergunta de aceite do Forms; gerar o documento do modelo com
   todas as respostas e as declarações e enviar o envelope **só ao representante**
   (protocolo no nome do arquivo e nos metadados do envelope).
   **Feito em 22/12/2026** — fluxo "Fornecedores - Ficha recebida" (gatilho: resposta do
   Forms), escopo `Pode_assinar` › `Assinatura_Clicksign`:
   - removida a ação `Signatario_DGT` (POST `envelopes/{id}/signers` do signatário de
     Suprimentos);
   - `Requisitos` (POST `bulk_requirements`, `atomic:operations`): ficaram só as 2
     operações do representante — `agree` com role `legal_representative` e
     `provide_evidence` com auth `email`, ambas no signer `body('Signatario')`. Saíram
     as operações `receipt` e `provide_evidence` do signatário DGT. O `runAfter` de
     `Requisitos` passou de `Signatario_DGT` para `Signatario`;
   - `Config_Clicksign` (Compose): removidos `nomeDGT` e `emailDGT`; ficaram `url` e
     `modelo`;
   - sequência final do escopo: `Ler_token_Clicksign` → `Criar_envelope` → `Documento`
     → `Signatario` → `Requisitos` → `Ativar` → `Notificar`. `Falha_Clicksign` e
     `Avisar_sem_email_assinatura` sem mudança;
   - modelo da ficha no Clicksign (SUP-CPL-01): sem alteração (não tem bloco nem texto
     de assinatura da DGT; o Clicksign gera o log de assinaturas). `clicksignModelo`
     continua o mesmo.
2. **Webhook do Clicksign** (envelope finalizado): salvar o PDF assinado na pasta do
   fornecedor (`localizarProtocolo` devolve a `pasta`) e chamar `receberFichaAssinada`.
   Sem alteração em 22/12/2026: o `document_closed` agora vem com a assinatura só do
   representante.
3. O **Fluxo 2b** (retorno por e-mail) deixa de tratar a ficha: o webhook registra.

## 9b. Pedidos da apresentação (diretoria e Jurídico)

- **Suspenso ou Inativo não recebe envios:** "Solicitar documentos" e "Abrir ciclo"
  ficam bloqueados (botão desativado e serviço recusa); o plugin recusa a consulta
  manual (Receita, sanções, certidões) e os lotes de sanções e de certidões deixam de
  fora Suspenso (além de Descredenciado e Reprovado). O fluxo D3 (vencimentos) já
  filtra `dgt_ativo eq true and status Homologado/Em homologação`. **Reativar** (sair
  de Suspenso/inativo) **sugere** abrir um ciclo "Atualização periódica" — não abre
  sozinho.
- **Revisão periódica da base:** Visão geral (indicador "Revisão da base" e lista) e
  Pendências mostram **"Revisão vencida"** e **"Revisão em até 30 dias"** dos
  homologados ativos, pela validade do cadastro, com o atalho **"Abrir ciclo de
  atualização periódica"**. Sem validade informada na aprovação pelo fluxo, vale
  **6 meses** a partir da conclusão (`VALIDADE_PADRAO_CADASTRO_MESES` em
  `services/fornecedores/regrasCadastro.ts`).
- **Poderes de quem assina:** na consulta CNPJ, o plugin compara o representante legal
  da ficha com os nomes do QSA do CNPJá e grava **só o resultado** em
  `dgt_representanteqsa` — os nomes do QSA não são gravados nem exibidos.
  Comparação **por palavras** (dez/2026; antes era igualdade exata): sem acento e sem
  maiúsculas, ignorando DA, DE, DO, DAS, DOS e E; inicial abreviada vale ("J." casa
  com "JOSE"):
  - **Consta** — primeiro e último nome batem e todas as palavras digitadas estão no
    nome do QSA (ex.: sem o nome do meio, com ou sem "de/da");
  - **Conferir** — primeiro nome e mais alguma palavra batem, mas não tudo (sobrenome
    a mais ou a menos): alerta na aba Ficha, **sem** exigir procuração;
  - **Não consta** — o resto, inclusive só o primeiro nome igual;
  - **Sem QSA** — a Receita não devolveu o quadro;
  - **Conferido** — marcado por Suprimentos no botão **"Conferido: tem poderes"**
    (aba Ficha, quando há alerta). Tira a exigência de procuração, registra no
    histórico quem e quando (observação opcional) e a consulta CNPJ **não
    sobrescreve**. Trocar o representante em "Editar dados da ficha" limpa o valor
    (volta a ser calculado na próxima consulta CNPJ).

  "Não consta" → alerta na aba Ficha (**"Representante não consta no QSA: exigir
  procuração"**) e o tipo **"Procuração / instrumento de poderes"** passa a ser
  obrigatório para o fornecedor. **Decidido:** a procuração é conferida por
  **Suprimentos** no **Conferir**, como os demais documentos (o portal exige o
  documento; a análise dos poderes é de quem confere). Sem etapa extra do Jurídico.
- **"Devolver a Suprimentos"** aparece em âmbar (não vermelho). A cor é do componente
  `pages/Orcamento/PainelFluxoOrcamento.tsx` (opção `tomDevolucao`, padrão vermelho nos
  outros módulos); o motor (`services/fluxo`) só diz que a ação é de devolução.
- **Certidão de improbidade (CNJ):** código `cnj_improbidade`, só por CNPJ, rota
  `cnj/improbidade` (configurável: `rotaCnjImprobidade`; vazio = sem cobertura).
  Ligue o tipo "Certidão de improbidade administrativa (CNJ)" em **Criar sugestões**.
  Se a Infosimples não deixar claro o resultado, a consulta fica "Verificar" (abra o
  comprovante).
  **Correção (28/12/2026):** a fonte do CNJ não devolve `situacao`/`consta`, e sim
  `certidao_negativa`, `certidao_positiva`, `registros` e `registros_lista`. Sem ler
  esses campos, toda consulta ficava "Verificar" e o documento não entrava sozinho no
  tipo. Agora (`CertidoesInfosimples.ResultadoImprobidade`): negativa → positiva →
  quantidade de registros; "Nada consta" vira **Regular** e entra em Documentos (validade
  pelo "Validade padrão (dias)" do tipo, 30 dias na sugestão); com registro vira
  **Irregular** (histórico). Da lista só conta a quantidade: nomes e CPF/CNPJ dos
  condenados não são lidos. Campos vistos na página pública da Infosimples; se a
  resposta real vier diferente, continua "Verificar".
- **Infosimples 611 ("dados incompletos"):** mensagem própria; no **lote**, uma
  certidão com **2 erros 611 seguidos** não é tentada de novo (o código é cobrado) —
  confira o cadastro e consulte pelo portal (a consulta manual tenta sempre).
- **Limite do Portal da Transparência:** já entregue (`transparenciaMaxPorMinuto`, 429
  encerra a execução) — ver seção 4.

## 9c. Reenviar a ficha para assinatura (Clicksign)

Antes, o envelope só era criado pelo Fluxo 1, quando o Forms era respondido. Agora o
**administrador do módulo** reenvia pelo portal quando o fornecedor **recusou** a
assinatura, o **e-mail estava errado** ou um dado foi **corrigido** em "Editar dados da
ficha".

**No portal:** aba **Ficha › item 8 › Reenviar para assinatura**. O diálogo pede:
- nome do signatário (começa com o representante da ficha);
- e-mail do signatário (começa com o "E-mail para pedidos / NF"). O e-mail do
  representante **não é guardado** no portal nem no histórico: vai só nesta chamada;
- motivo (obrigatório, vai para o histórico);
- a confirmação.

Depois do envio, o item 8 mostra **"Aguardando assinatura (reenviada em dd/mm)"**.
Fornecedor Suspenso ou inativo: o botão fica desativado.

**Plugin** (`ConsultarFornecedorPlugin`, ação `enviarFichaAssinatura`; regras em
`FichaClicksignEnvio.cs`, testes em `FichaClicksignEnvioTests.cs`):

```json
{ "acao": "enviarFichaAssinatura", "fornecedorId": "<guid>",
  "signatarioNome": "Nome Sobrenome", "signatarioEmail": "<e-mail do representante>",
  "motivo": "Recusa da assinatura" }
```

1. **Bloqueios:** fornecedor Suspenso ou inativo; sem protocolo; e-mail inválido (sem
   `@`, sem ponto depois do `@` ou com espaço); motivo vazio; configuração incompleta.
2. **Token:** registro **CLICKSIGN** da tela **Integrações**, lido como sistema. Nunca
   vai para log, trace, mensagem de erro ou URL. Endereço: o do registro ou, vazio,
   `https://app.clicksign.com/api/v3`.
3. **Envelope anterior** (`dgt_assinaturaid`): rascunho é excluído; em andamento tem
   cada documento em andamento **cancelado**. A API v3 não cancela o envelope em si,
   só os documentos. Se falhar, segue em frente e devolve um aviso para conferir no
   Clicksign.
4. **Envelope novo:** nome `Ficha cadastral <protocolo> - <razão social>`, pt-BR,
   fechamento automático, lembrete a cada 3 dias, bloqueio depois de recusa.
   - documento pelo modelo, com `filename` **`Ficha_<protocolo>.docx`** (o fluxo do
     webhook só trata arquivos que começam com `Ficha_`) e as 60 variáveis;
   - signatário: **só o representante** (nome e e-mail do diálogo; nome com uma
     palavra só ganha " Representante"), com aviso de pedido, lembrete e documento
     assinado por e-mail. A DGT deixou de assinar em 22/12/2026;
   - requisitos: representante `agree` como `legal_representative`, com
     `provide_evidence` por e-mail;
   - ativa (`running`) e notifica.
   - Falha no meio: o rascunho criado é excluído e a mensagem diz a etapa e o código
     do Clicksign, sem e-mail e sem CPF.
5. **Grava:** `dgt_assinaturaid` = envelope novo, `dgt_assinaturastatus` = "Enviada" e
   as declarações voltam para "Aguardando assinatura", com a data do reenvio. A
   assinatura anterior sai das declarações; o PDF assinado antigo continua na aba
   Documentos. O envelope novo **não** entra no JSON das declarações, para o webhook
   dele não ser tomado como repetido.
6. **Histórico:** "Ficha reenviada para assinatura", com o protocolo, o motivo e se o
   envelope anterior foi cancelado. Sem e-mail e sem CPF.
7. **Resposta:** `{ "ok": true, "envelopeId": "...", "avisos": [] }`.

**Variáveis do modelo** (todas enviadas; vazio vira "—", faixa de faturamento e anexo do
Simples vazios viram "Não se aplica", certificações vazias viram "Nenhuma informada"):

| Grupo | Variáveis | Origem (`dgt_fornecedor`) |
|---|---|---|
| Gerais | `Protocolo`, `Data de Envio da Ficha` (data do reenvio), `Tipo de Solicitação` | `dgt_protocolo`, data de hoje, `dgt_tiposolicitacao` |
| Empresa | `Razão Social`, `Nome Fantasia`, `CNPJ da Empresa` (formatado), `Inscrição Estadual`, `Inscrição Municipal`, `Endereço da Sede`, `Cidade`, `UF`, `CEP`, `Telefone da Empresa`, `Site da Empresa`, `E-mail para Pedidos e Notas Fiscais`, `Porte da Empresa`, `Categoria de Fornecimento`, `Descrição dos Produtos ou Serviços` | colunas de mesmo nome; porte = `dgt_portedeclarado` ou, vazio, `dgt_porte` |
| Contatos | `Contato <Comercial/Fiscal/Financeiro/Integridade> - Nome/Cargo/E-mail/Telefone` (16) | `dgt_contato*` ("Nome — cargo \| e-mail \| telefone") |
| Sociedade | `Sócio 1` a `Sócio 4` ("Nome — qualificação — X%", **sem CPF**), `Participação dos Sócios em Outras Sociedades`, `Grupo Econômico` ("Não" ou "Sim — descrição") | `dgt_quadrosocietario` (protegida, lida como sistema; só nome, cargo e participação) |
| Tributário | `Regime Tributário`, `Faixa de Faturamento`, `Anexo do Simples Nacional`, `Previsão de Mudança de Regime` | colunas de mesmo nome |
| Integridade | `Resposta 6.1` a `Resposta 6.11`, `Certificações da Empresa`, `Detalhamento das Respostas de Integridade` | `dgt_questionario`, `dgt_certificacoes`, `dgt_detalhamentopositivas` |
| Representante | `Nome do Representante Legal`, `Cargo do Representante Legal`, `Local de Assinatura` | `dgt_declaracoes` (representante, cargo, local) |

- **Variáveis sem campo correspondente:** nenhuma. As 60 têm coluna no cadastro. Em
  cadastros feitos à mão no portal (sem ficha), contato de integridade, cargos,
  declarações e questionário costumam estar vazios e vão com o valor padrão.
- Textos livres (endereço, descrição, certificações, detalhamento, sócios) passam pela
  máscara de CPF antes do envio.

**Configuração não segura do passo** `dgt_ConsultarFornecedor` (acrescentar):

```json
{ "clicksignModelo": "<uuid do modelo da ficha no Clicksign>" }
```

`clicksignSignatarioDgtNome` e `clicksignSignatarioDgtEmail` não são mais usados (a DGT
não assina desde 22/12/2026); se continuarem no JSON, são ignorados.

**Depois (não feito agora): Fluxo 1 chamando esta ação.** Para ficar uma implementação
só, o Fluxo 1 pode trocar as chamadas diretas ao Clicksign por *Executar uma ação não
associada* `dgt_ConsultarFornecedor`, logo depois do `receberFicha`, com
`{"acao":"enviarFichaAssinatura","fornecedorId":"@{id do receberFicha}","signatarioNome":"<representanteNome do Forms>","signatarioEmail":"<e-mail do representante do Forms>","motivo":"Ficha recebida pelo formulário"}`.
Dois ajustes antes dessa troca:
- a conta do fluxo precisa poder chamar a ação (hoje o botão é só do administrador do
  módulo; o plugin não confere quem chama);
- o histórico diria "Ficha reenviada"; vale um motivo próprio ou um texto "Ficha enviada
  para assinatura" quando não houver envelope anterior.

**Pendência (confirmar):** o `Content-Type` com
`ext="https://jsonapi.org/ext/atomic"` dos requisitos em massa veio do handoff; a
documentação da API v3 não o mostra. Se o Clicksign responder 415 nessa etapa, troque
por `application/vnd.api+json` (constante `ContentTypeAtomico` em
`FichaClicksignEnvio.cs`).

## 9d. Alterar o e-mail para pedidos / NF (ex.: fornecedor informou o site)

Quando o fornecedor responde a ficha com um site (ou um texto qualquer) no campo
"E-mail para pedidos / NF", a solicitação de documentos não sai e a ficha mostra:
- o selo **"! não é um e-mail válido"** ao lado do e-mail (item 1);
- um aviso no topo da aba Ficha (administrador do módulo).

**No portal (administrador do módulo):** aba **Ficha › item 1 › E-mail para pedidos / NF**.
Ao lado do e-mail ficam três botões:
- **Alterar e-mail** — diálogo só com o e-mail: novo e-mail (validado), atalhos com os
  e-mails válidos dos contatos da ficha (financeiro, fiscal, comercial, integridade) e
  motivo (vai para o histórico com o antes e o depois, como em "Editar dados da ficha").
  Depois de salvar, o diálogo oferece na hora **Enviar solicitação de documentos** e
  **Enviar documento para assinatura**.
- **Enviar solicitação de documentos** — o mesmo diálogo do botão "Solicitar documentos"
  (seção 10). Fica desativado enquanto o e-mail for inválido.
- **Enviar documento para assinatura** — o mesmo diálogo da seção 9c. Aberto logo depois
  de alterar o e-mail, o motivo já vem como "E-mail para pedidos / NF corrigido".

Fornecedor Suspenso ou inativo: os dois envios ficam desativados; alterar o e-mail
continua liberado.

## 9e. Ajustes da reunião com Suprimentos (dez/2026)

**Questionário de integridade (item 6):** as telas de edição oferecem só **Sim** e
**Não**. Fichas antigas com "Não se aplica / Não sei" continuam exibindo o valor (o
seletor mostra a opção antiga só para quem a tem). Os pontos de atenção, o mapa do
Fluxo 1 e as variáveis do Clicksign não mudam. **Com você:** tirar a opção do Forms.

**Documentos obrigatórios:** nas sugestões, "Comprovante dos dados bancários" deixa
de ser obrigatório e "Ficha cadastral assinada (SUP-CPL-01)" passa a ser (o plugin já
cria esse tipo como obrigatório quando não existe). A ficha assinada **não** entra nos
pedidos ao fornecedor (e-mail do Fluxo 1, "Documentos pendentes" e "Solicitar
documentos"): chega sozinha pelo Clicksign. Nenhuma outra regra trata o comprovante
bancário ou a RTC como obrigatórios (tudo vem de `dgt_obrigatorio`). **Com você:**
desmarcar "Obrigatório" no comprovante bancário e na RTC e marcar na SUP-CPL-01, em
Tipos de documento. Efeito na SUP-CPL-01 obrigatória: ciclo em Ficha recebida ou
Documentos pendentes mostra a ficha como "Faltando" e o avanço automático espera por
ela; ciclo adiante não é bloqueado nem volta; fornecedores homologados sem a ficha
assinada no portal passam a mostrar "Faltando: Ficha cadastral assinada" (informativo).
O subtítulo da edição de dados bancários (troca de conta) continua pedindo o
comprovante: é regra antifraude interna, não pedido ao fornecedor.

**Providenciado pela DGT (22/12/2026):** opção do tipo de documento (Tipos de
documento › Editar, só tipos da empresa), coluna `dgt_providenciadodgt`. Para
documentos que a própria DGT faz (ex.: **código de ética e conduta**). O tipo continua no
checklist e, se obrigatório, aparece como "Faltando" até a DGT registrar (o avanço
automático espera por ele, como a ficha assinada). Mas **não vai** nos e-mails de pedido
ao fornecedor: nem na lista `documentosPendentes` do "Ficha recebida" (plugin), nem no
"Documentos pendentes" (portal). **Com você:** rodar `criar-tabelas-fornecedores.ps1`,
atualizar a DLL e marcar a opção no tipo do código de ética. Se o aviso de vencimento
(D3, Power Automate) estiver ligado e o tipo tiver validade, filtre também
`dgt_providenciadodgt eq true` lá.

**Outros anexos:** tipo **"Outros anexos"** (não obrigatório, sem validade; criado
por "Criar sugestões" ou pelo script). Aceita **vários arquivos**: um não substitui o
outro. Cada anexo tem título (obrigatório), data e observação, vai para a pasta do
fornecedor no SharePoint e aparece na lista do tipo em Documentos. O tipo é
reconhecido pelo nome (`NOME_TIPO_OUTROS_ANEXOS`); não renomeie.

**Anotações e referências:** aba **Anotações** no detalhe do fornecedor, mais novas
primeiro. Ficam em `dgt_fornecedorhistorico` (sem coluna nova): `dgt_name` =
"Anotação" ou "Referência" (empresa · contato · observação), autor e data da própria
linha. Editar e excluir: só o autor (pelo nome) ou o administrador do módulo; editar
marca "(editada em … por …)"; excluir não apaga — a linha vira "Anotação (excluída)"
e sai da lista. Editar e excluir registram uma linha no Histórico; as anotações em si
não aparecem na aba Histórico. O bloqueio de CPF/CNPJ/dados bancários vale aqui.

**Consultas complementares (Infosimples, por CNPJ):** gravam só o resumo em
`dgt_fornecedorconsulta` (não viram documento). Aba Consultas › **Consultas
complementares** (todas, uma por chamada) ou uma a uma. Rota vazia = "Sem cobertura",
sem chamada e sem custo.

| Código (`dgt_tipo`) | Rota | O que grava | Ponto de atenção |
|---|---|---|---|
| `pgfn_devedores` (PGFN_DEVEDORES) | `receita-federal/pgfn/devedores` | Consta/Não consta, total, tributário/não tributário, naturezas | **Consta** |
| `divida_ativa` (DIVIDA_ATIVA) | por UF em `rotasDividaAtiva` (ex.: `"SC": "sefaz/sc/divida-ativa"`) | Consta/Não consta, valor, impostos | **Consta** |
| `sintegra` (SINTEGRA) | por UF em `rotasSintegra` (`sintegra/rs`, `sintegra/sc`, `sintegra/mt` ou `sintegra/unificada?uf={uf}`) | IE, situação, data, regime (uma linha por IE); **sócios/participantes com CPF são descartados** | IE não habilitada, suspensa, baixada, inapta, cancelada… |
| `comprot` (COMPROT) | `comprot/processo` + `data_inicio`/`data_fim` (últimos `comprotAnos`, padrão 5) | quantidade e lista (número, assunto, situação); sem interessados | processo **ativo** (ou "Verificar" quando a fonte não detalha a situação) |
| `mte_processos` (MTE_PROCESSOS) | `mte/processo-empregador` | total e lista (processo, tipo, situação, UF) | total > 0 |
| `mte_salarial` (MTE_SALARIAL) | `mte/transparencia-salarial` | empregados e diferença salarial (%) | não; sem relatório = **"Não se aplica"** |

- `rotasComplementares` troca ou desliga as rotas fixas:
  `{ "pgfn_devedores": "", "comprot": "comprot/processo" }` (`""` = desligada).
- **Comprot** só atende de segunda a sexta, 8h–22h (Brasília): fora disso o plugin
  não chama (sem custo) nem grava linha.
- Código 612 (sem registro na fonte) vira "Não consta"/"Nada consta"/"Não se
  aplica" — **é cobrado**. 611 segue a regra de 2 seguidos no lote. **A confirmar na
  primeira execução real:** se "não consta" (PGFN, dívida ativa) e "sem relatório"
  (salarial) voltam mesmo como 612.
- Comprovante da fonte no resumo: PGFN, dívida ativa e MTE; **não** para Sintegra e
  Comprot (podem trazer pessoas). Todo texto passa pela máscara de CPF.
- **Lote:** `{ "acao": "lote", "consultas": ["complementares"], "limite": 20 }` —
  fornecedores ativos com alguma consulta sem resultado nos últimos
  `diasEntreConsultas` dias; roda só as que faltam. **Com você:** incluir essa
  chamada no fluxo do lote (separada das certidões e de cnpj/sancoes), num horário
  útil se quiser o Comprot.
- Custo estimado (tabela de dez/2026): ~R$ 1,60 por fornecedor a cada rodada de b–g.

**CND estadual:** SC e MT por configuração (`"SC": "sefaz/sc/certidao-debitos"`,
`"MT": "sefaz/mt/certidao-debitos"` em `rotasEstaduais`). Para UF sem rota própria,
`"rotaEstadualPadrao": "sefaz/certidao-debitos?uf={uf}"` usa a rota unificada —
**exceto MG, PE e SP** (exigem login gov.br ou certificado A1) **e SC** (exige
`cpf_emissao`; usa a rota própria). Vazio = desligada (padrão).

**Consultas manuais (antecedentes criminais — Polícia Federal):** seção **Consultas
manuais** na aba Consultas, só para quem tem **Executa consultas manuais**, com o
texto fixo: *"Consulta de dado pessoal de natureza criminal. Use só para
sócios/representantes do fornecedor em homologação, com a base legal validada pelo
Jurídico."*
- O usuário digita **nome completo, data de nascimento e CPF** (a API exige nome e
  nascimento; nada vem do QSA). Ação do plugin `consultaManual`
  (`{ "acao": "consultaManual", "fornecedorId": "...", "codigo": "antecedentes_pf",
  "parametros": { "nome", "nascimento", "cpf" } }`), que confere a permissão no
  servidor e valida os dados (as mensagens nunca repetem o valor digitado).
- Grava em `dgt_fornecedorconsulta` (tipo `ANTECEDENTES_PF`): resultado, nome, **CPF
  mascarado** (`***.456.789-**`), número e datas da certidão. **Não grava** o texto da
  fonte (traz o CPF) nem a data de nascimento. O CPF não vai para log, rastreamento,
  histórico, e-mail ou mensagem de erro; o histórico do fornecedor só registra
  "Consulta manual executada" (sem nome, CPF ou resultado).
- Resultado: **"Nada consta"** (certidão emitida) ou **"Não emitida – conferir"** — a
  própria PF diz que não emitir não significa pendência; nunca vira "Consta".
- O **PDF** (contém o CPF) volta do plugin para o portal, que salva em
  `Fornecedores/<pasta do fornecedor>/Consultas restritas` e põe o link no resumo.
  **Com você (SharePoint):** um administrador do site cria a regra de permissão da
  pasta "Consultas restritas" (quebrar herança; só quem tem a permissão) **antes do
  primeiro uso**. Proteção no Dataverse: a tabela de consultas é lida por todos do
  módulo; a tela filtra pela permissão e o resumo não tem dado sensível. Bloqueio
  também no Dataverse (tabela/coluna com segurança de campo) ficou para depois.
- Novas consultas manuais: `CONSULTAS_MANUAIS` (portal: código, rótulo, parâmetros)
  e o plugin, que só aceita códigos que conhece (`rotasConsultasManuais` troca a rota).

## 9f. Pedidos da reunião com Suprimentos (24/12/2026)

Itens 1 (ficha registrada à mão) e 2 ("Pedir mais documentos") estão nas seções 9 e
7b; a gestão de prestadores terceiros, na seção 7c.

**Lista de fornecedores — UF.** Coluna **UF** ao lado de Categoria e filtro **UF** com
as UFs que existem na lista (para Vendas, Implantação e Suporte filtrarem por estado).

**Categorias.** `CATEGORIAS_FORNECEDOR` = Material, Serviço, **Prestador de serviço
externo (campo)** (antigo "Terceirizado em campo"), **Prestador de serviço interno**
(novo: trabalha dentro da DGT — administrativo terceirizado, manutenção de
ar-condicionado…) e Transporte. Decisões: "Serviço" continua (serviço sem pessoas da
empresa na DGT ou em campo); PGR e PCMSO valem para as duas categorias de prestador.
- O nome antigo vale como o externo em todo lugar (portal e plugin) até a migração:
  `scripts/dataverse/migrar-categorias-fornecedores.ps1` (simulação por padrão; com
  `-Executar` troca `dgt_fornecedor.dgt_categoria` e, em `dgt_categorias` dos tipos de
  documento, o antigo pelos **dois** novos). Ninguém vira "interno" sozinho:
  reclassifique à mão.
- Ficha (Forms → plugin, `CategoriasFornecedor.DaFicha`): "cessão de mão de obra",
  "terceirizado", "externo" ou "campo" → externo; **"interno" ou "dentro da DGT" →
  interno** (verificado antes). **Impacto no Forms (com você):** hoje
  `CATEGORIAS_FICHA` não tem opção de prestador interno; acrescente uma, ex.:
  "Serviços terceirizados internos (dentro da DGT)". Sem ela, o interno é marcado à
  mão depois do cadastro.
- Integrações e prestadores terceiros **não** dependem da categoria no código; os
  documentos exigidos dependem (via `dgt_categorias` do tipo).

**Integrações = "Não" exige justificativa.** Campo novo **"Justificativa (sem
Integrações)"** (`justificativaSemIntegracoes`) na Análise Suprimentos, somente leitura
na Análise Jurídico. "Enviar ao Jurídico" com "Não" e sem justificativa é recusado pelo
portal (o motor não tem obrigatoriedade condicional). A decisão aparece: no histórico
do fornecedor ("Integrações: Não — …"), no quadro de resultado do ciclo e na seção
Decisão do relatório de homologação. Com "Não", depois do Jurídico o ciclo vai direto
para Homologado (padrão do gateway; não volta a Suprimentos). Pacote SUP-HOM
atualizado: importar e publicar; ciclos em andamento usam "Atualizar para a vN".

**O que o Jurídico vê (etapa "Análise Jurídico" / coluna "Aguardando Jurídico").**
- Chega por **Pendências** ("Aguardando você"), pelo card no **kanban Homologações**
  ou pela lista; o e-mail tem o link da página do portal (não do fornecedor).
- **E-mail:** "Fornecedores — parecer jurídico pendente: {razão social (protocolo)}",
  com as decisões possíveis, o prazo e o link. Sem risco, validade, comentário de
  Suprimentos ou pendências.
- **Fornecedor:** todas as abas (Dados, Ficha, Documentos, Contratos, Consultas,
  Homologação, Anotações, Histórico). CPF de sócios e dados bancários mascarados;
  consultas restritas só com a permissão; editar a ficha e solicitar documentos só o
  administrador.
- **Pontos de atenção:** selos de sanção vigente e certidão irregular no cabeçalho;
  QSA/procuração na aba Ficha; questionário, Receita, sanções e titular bancário como
  "! atenção" no checklist (item 9) da aba Homologação.
- **Card do ciclo:** resumo dos documentos, painel do fluxo (etapa, prazo, instruções,
  histórico com os comentários de Suprimentos), "Dados do registro" somente leitura
  (risco, validade, **Encaminhar para Integrações?** e, agora, a justificativa), campo
  **Parecer / ressalvas** e "Gerar relatório (PDF)" a qualquer momento.
- **Ações:** Aprovar; Aprovar com ressalvas (comentário obrigatório; o parecer vira as
  ressalvas); Não homologar (comentário e confirmação); Devolver a Suprimentos
  (comentário). Na conclusão sai o PDF final.
- **Lacunas encontradas (não implementadas):**
  1. o e-mail não traz risco, validade, comentário de Suprimentos nem a decisão sobre
     Integrações, e o link não abre o fornecedor;
  2. não há um resumo único de pontos de atenção (QSA/procuração ficam só na aba Ficha);
  3. o PDF só sai sob demanda (nada automático ao chegar no Jurídico);
  4. a instrução da etapa diz "comentário (ou o parecer)", mas o motor exige o
     comentário mesmo com o parecer preenchido;
  5. quem responde a etapa (o Jurídico) pode alterar o checklist de Suprimentos e a
     confirmação bancária;
  6. "Ações judiciais" no checklist é só "Manual — Jurídico", sem campo próprio;
  7. para corrigir risco ou validade o Jurídico precisa devolver (somente leitura).
  Até 24/12/2026 a decisão sobre Integrações não aparecia no quadro de resultado nem
  no relatório: corrigido com o item acima.

## 10. E-mails do módulo — fila padrão do portal

O módulo **não envia e-mail**. Ele usa a **fila padrão do portal**, a mesma das
notificações do fluxo e das Implantações (`docs/notificacoes-fluxo.md`): cada e-mail
é uma linha em `dgt_implemail` (status `Pendente`), e **o fluxo de e-mail central**
do Power Automate envia e grava `Enviado` ou `Falha` (com o erro). Nenhum fluxo de
envio próprio do módulo.

| E-mail | Quem grava na fila | `dgt_tipo` |
|---|---|---|
| Nova ficha recebida → membros da área **Supply** | Plugin (`receberFicha`, ao abrir o ciclo) | `fornecedorFichaRecebida` |
| Etapas e resultado da homologação | Motor de fluxos — aba **Notificações** das atividades e evento "Resultado da homologação" (SUP-HOM) | `notificacaoFluxo` |
| Vencimentos (documentos ao fornecedor; contratos para Supply) | Fluxo agendado do Power Automate (D3) | `fornecedorVencimento` / `fornecedorContrato` |
| Novo pedido de documentos ao fornecedor (botão **Solicitar documentos**, administrador) | Portal (aba Ficha) | `fornecedorPedidoDocumentos` |
| Documentos dos prestadores terceiros ao fornecedor (pedido completo e faltantes) | Portal (etapas da SEG, seção 7g) | `fornecedorPedidoPrestadores` |
| Planilha de prestadores ao fornecedor ("Pedir planilha de prestadores") | Portal (etapa Solicitação docs prestadores) | `fornecedorPlanilhaPrestadores` |

**Anexos (29/12/2026).** A coluna `dgt_anexos` da fila leva **chaves** (hoje só
`modeloPrestadores`), nunca caminho de arquivo. O fluxo central liga a chave ao
arquivo e anexa (seção 7g). Linha sem `dgt_anexos` sai como antes.

O **pedido de documentos ao fornecedor** é o primeiro e-mail, do Fluxo 1 (Power
Automate, enviado **da caixa monitorada**, para a resposta com os anexos cair no
Fluxo 2). Novos pedidos: botão **Solicitar documentos** (fila, remetente
`fornecedores`). O D2 automático fica desligado.

**Remetente.** Todas as linhas do módulo levam `dgt_remetente = fornecedores`
(coluna criada pelo `criar-tabelas-fornecedores.ps1`). **Feito e funcionando
(confirmado em 29/12/2026):** o fluxo central envia as linhas `fornecedores` pela caixa
compartilhada **fornecedores@dgt.com.br**. Referência do que foi feito:

1. No fluxo de e-mail central, troque o *Enviar um email (V2)* por um **Alternar**
   em `dgt_remetente`:
   - `fornecedores` → **Enviar um email de uma caixa de correio compartilhada (V2)**,
     caixa `fornecedores@dgt.com.br`;
   - Padrão → a ação de hoje (Implantações e notificações sem mudança).
   A lista de remetentes fica **no fluxo** (chave → caixa), nunca um endereço vindo
   da linha: assim ninguém usa a fila para mandar e-mail "como" outra caixa.
2. Troque o gatilho dos **Fluxos 2 e 2b** para *Quando um novo email chegar em uma
   caixa de correio compartilhada (V2)* em fornecedores@ — a resposta do fornecedor
   com os anexos cai direto no fluxo; o D2 passa a enviar dessa caixa.

**Permissões:** ver seção 3 (Criar e Ler, nível Usuário, em `dgt_implemail` para
Suprimentos e Jurídico). O plugin grava como sistema.

**Plugin (Configuração não segura, opcional):** `"linkPortal": "https://..."` — link
do portal no e-mail "Nova ficha". Sem ele, o e-mail diz "Fornecedores → Pendências".

Nunca vai no e-mail: CNPJ, CPF ou dados bancários.

### D2. Avisos de etapa — internos no motor; ao fornecedor no Power Automate

**Internos (sem Power Automate):** notificações nativas do SUP-HOM (seção 7b) —
"Quando a atividade começar" nas 4 etapas e o evento "Resultado da homologação" para
a área Supply. A ficha nova é avisada pelo plugin (e-mail "Nova ficha" na fila).

**Ao fornecedor: desligado.** O pedido de documentos é sempre o primeiro e-mail (Fluxo 1,
quando a ficha chega). Para pedir de novo, o administrador do módulo usa o botão
**Solicitar documentos** na aba Ficha: escolhe os documentos (os pendentes vêm
marcados) e o portal grava o e-mail na fila (`fornecedorPedidoDocumentos`, remetente
`fornecedores`), com o protocolo no assunto e linha no histórico (sem o endereço).
**Para: sempre o "E-mail para pedidos / NF" da ficha** (nunca os contatos principais;
vazio ou inválido → corrigir em "Alterar e-mail", seção 9d). **De: sempre
fornecedores@** — sem a coluna `dgt_remetente`, o portal não grava o pedido.
Desligue o fluxo D2 no Power Automate para o fornecedor não receber dois pedidos.

Referência (desenho antigo do D2, não usar) — etapa `documentos-pendentes`, pela **caixa
monitorada**:

1. *Quando uma linha é adicionada, modificada ou excluída* — **Modificada**, tabela
   **Ciclos de homologação**, escopo Organização, **Selecionar colunas** =
   `dgt_etapaatual`, **Filtrar linhas** = `dgt_etapaatual eq 'documentos-pendentes'`.
   (O portal só grava `dgt_etapaatual` quando a etapa muda: o e-mail sai uma vez por
   chegada na etapa.)
2. *Obter uma linha por ID* — **Fornecedores**, `_dgt_fornecedor_value`, colunas
   `dgt_name,dgt_protocolo,dgt_contatocomercial,dgt_emailpedidos`.
3. Para: `json(<dgt_contatocomercial>)?['email']`; se vazio, `dgt_emailpedidos`. Sem
   nenhum → e-mail a Suprimentos ("fornecedor sem e-mail de contato") e **Encerrar**.
4. *Enviar um email (V2)* **com a conexão da caixa monitorada** (ou *de uma caixa de
   correio compartilhada*): Assunto `@{dgt_protocolo} — Documentos para homologação`;
   corpo com a lista de `dgt_documentospendentes` (só tipos **manuais da empresa** que
   faltam, vencidos ou a vencer) e o pedido para **responder este e-mail com os
   anexos, sem mudar o assunto**. Sem CNPJ, CPF ou dados bancários.
5. **Padrão de falha** (abaixo) no passo 2 e no envio.

### D3. Avisos de vencimento (agendado, diário)

A regra está escrita e testada em `services/fornecedores/avisosVencimento.ts` e
`contratos.ts` (`contratoNoAvisoDeVencimento`). Antecedência: **15 dias**. O fluxo é
agendado (não há servidor), mas **não envia**: grava na fila. Em toda ação do
Dataverse, o **padrão de falha**: em paralelo, *Configurar executar após* = falhou /
atingiu o tempo limite → linha na fila para Supply com o link da execução
(`concat('https://make.powerautomate.com/environments/', workflow()?['tags']?['environmentName'], '/flows/', workflow()?['name'], '/runs/', workflow()?['run']?['name'])`).

**E1. Ao fornecedor: documentos manuais vencendo em 15 dias** — *Recorrência* diária, 07h.

1. *Listar linhas* **Fornecedores** com
   `dgt_ativo eq true and (dgt_status eq 'Homologado' or dgt_status eq 'Em homologação')`
   (Bloqueado, Suspenso, Inativo etc. não recebem).
2. *Aplicar a cada* fornecedor (Simultaneidade 1):
   - *Listar linhas* **Documentos de fornecedor**:
     `_dgt_fornecedor_value eq @{id} and dgt_situacao eq 'Vigente' and dgt_avisovencimentoem eq null and dgt_datavencimento ge @{formatDateTime(utcNow(),'yyyy-MM-dd')} and dgt_datavencimento le @{formatDateTime(addDays(utcNow(),15),'yyyy-MM-dd')} and not endswith(dgt_responsavelnome,'(automático)')`.
     Os automáticos (certidões emitidas pelo plugin, gravadas com "(automático)") a
     DGT renova sozinha; **CND estadual ou municipal enviada à mão entra**.
   - *Listar linhas* **Documentos de colaborador** com
     `dgt_Colaborador/_dgt_fornecedor_value eq @{id} and dgt_Colaborador/dgt_ativo eq true and dgt_situacao eq 'Vigente' and dgt_avisovencimentoem eq null and dgt_datavencimento ge … and dgt_datavencimento le …`,
     expandir `dgt_Colaborador($select=dgt_name)`.
   - Nada nas duas listas → próximo fornecedor.
   - **Um e-mail por fornecedor** — *Adicionar uma nova linha* em **E-mails de
     implantações**: `dgt_para` = contato comercial (`json(dgt_contatocomercial)?['email']`,
     ou `dgt_emailpedidos`), `dgt_name` = `@{dgt_protocolo} — Documentos a vencer`,
     `dgt_corpo` = HTML com documento e vencimento (para colaboradores, **nome +
     tipo/norma + vencimento, nunca o CPF** — não selecione `dgt_cpf`),
     `dgt_tipo` = `fornecedorVencimento`, `dgt_motivo` =
     `forn-venc:@{id do fornecedor}:@{formatDateTime(utcNow(),'yyyy-MM-dd')}`,
     `dgt_status` = `Pendente`, `dgt_remetente` = `fornecedores`.
   - Depois de gravar: *Atualizar uma linha* em cada documento listado com
     `dgt_avisovencimentoem` = `utcNow()`. **Um aviso por documento**: a renovação é
     um registro novo, sem a data, e volta a ser avisada no próximo vencimento.

**E2. Interno: contratos vencendo** — mesma recorrência.

1. *Listar linhas* **Contratos de fornecedor**:
   `dgt_situacao eq 'Vigente' and dgt_avisovencimentoem eq null and dgt_fimvigencia ge @{hoje} and dgt_fimvigencia le @{hoje + 15 dias}`,
   expandir `dgt_Fornecedor($select=dgt_name)`.
2. Membros da área Supply: *Listar linhas* `dgt_usuarioarea` da área (ativos) →
   `dgt_usuario` → e-mail.
3. Para cada contrato e cada pessoa: *Adicionar uma nova linha* na fila (`dgt_tipo` =
   `fornecedorContrato`, `dgt_motivo` = `forn-contrato:@{id do contrato}:@{e-mail}`,
   `dgt_status` = `Pendente`, `dgt_remetente` = `fornecedores`) com fornecedor,
   contrato, projeto, fim da vigência e o link do portal (aba **Contratos**); depois
   *Atualizar uma linha* no contrato com `dgt_avisovencimentoem` = `utcNow()`.
4. **Pendência (confirmar):** antecedência do aviso de contrato — proposta de 15 dias,
   igual à dos documentos.

## 10b. Excluir fornecedores de teste em produção

`scripts/dataverse/limpar-fornecedores.ps1` exclui **só os fornecedores informados por
protocolo** e tudo o que é deles. Com o portal em produção, não existe mais "apagar
tudo": sem `-Protocolos`, o script recusa rodar.

```powershell
cd scripts\dataverse

# 1) Simulação (padrão): razão social, protocolo e contagem por tabela
.\limpar-fornecedores.ps1 -UrlAmbiente https://<org>.crm2.dynamics.com -Protocolos FORN-2026-0001,FORN-2026-0002

# 2) Exclusão (pede para digitar os protocolos para confirmar)
.\limpar-fornecedores.ps1 -UrlAmbiente https://<org>.crm2.dynamics.com -Protocolos FORN-2026-0001,FORN-2026-0002 -Executar -IncluirEmails
```

- **Protocolo não encontrado:** o script para antes de alterar qualquer coisa.
- **O que exclui, por fornecedor, das filhas para o pai:** documentos dos colaboradores,
  colaboradores, documentos, consultas, histórico, contratos, ciclos de homologação (com o
  estado do SUP-HOM) e o fornecedor.
- **`-IncluirEmails`:** exclui da fila `dgt_implemail` só as linhas desses fornecedores:
  assunto com o protocolo, ou `dgt_motivo` com o id do fornecedor (pedido de documentos,
  documentos a vencer), de um ciclo dele (ficha recebida) ou de um contrato dele
  (contratos a vencer). Notificações do fluxo SUP-HOM sem o protocolo no assunto ficam.
- **Não mexe em:** outros fornecedores, tipos de documento, acessos a colaboradores,
  estrutura, processo SUP-HOM e na numeração do protocolo (em produção ela não volta;
  `-ReiniciarProtocolo` foi removido).
- **Segurança:** só lê ids, razão social e protocolo; nunca lê nem mostra CNPJ, CPF,
  dados bancários ou e-mails. Não salva backup (exporte pelo Power Apps antes, se
  precisar). Quem roda precisa de Excluir nessas tabelas (Administrador do sistema).
- **À mão:** apagar as pastas desses fornecedores no SharePoint (Gestão de Fornecedores ›
  Documentos Compartilhados › Fornecedores) e cancelar envelopes de teste no Clicksign.

## 11. Pendências a confirmar

1. Visão Contratos no módulo (seção 7d), além da aba do fornecedor — implementada
   como proposta.
2. Antecedência do aviso de contrato (seção 10, E2) — proposta de 15 dias.
3. Ciclos abertos antes do motor (seção 7b) — começam na etapa equivalente; conferir
   se há ciclos reais.
4. Regra operacional do protocolo no nome do arquivo enviado ao Clicksign (seção 8,
   Fluxo 2b).
5. Consultas complementares: confirmar na primeira execução real os códigos de "não
   consta" (PGFN, dívida ativa) e de "sem relatório" (transparência salarial) — seção 9e.
6. Antecedentes criminais: validação do Jurídico e permissão da pasta "Consultas
   restritas" no SharePoint antes de liberar a permissão a alguém (seção 9e).
