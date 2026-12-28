# Ambientes dinâmicos (+ Adicionar ambiente)

Permite criar novos ambientes no portal — ex.: **Processo**, **Licitações**,
**Compras**, **Jurídico** — **sem escrever código novo**. Cada ambiente:

- aparece no **menu lateral** para quem tem o ambiente liberado;
- é liberado em **Usuários e acessos** exatamente como os módulos atuais
  (checkbox do módulo + "Administrador do módulo");
- fica **vinculado a um fluxo** de Processos → Fluxos: um **novo**, criado junto com o
  ambiente, ou um **já existente** (o mesmo fluxo pode servir a mais de um ambiente);
- cada registro do ambiente (solicitação, processo licitatório, pedido...)
  **segue esse fluxo**: etapas, responsáveis, campos, prazos e botões vêm do desenho.

Ordem de implantação: **1. tabelas → 2. permissões → 3. pacote → 4. teste**.

---

## 1. Criar as tabelas

Pré-requisito: as tabelas do fluxo configurável já existem
(`criar-tabelas-fluxo.ps1`).

```powershell
cd scripts\dataverse
.\criar-tabelas-ambientes.ps1 -UrlAmbiente https://suaorg.crm2.dynamics.com -Solucao NOME_DA_SOLUCAO
```

Pode ser executado de novo: o que já existe é mantido.

| Tabela | Para que serve |
|---|---|
| `dgt_ambiente` | Cadastro do ambiente: nome, chave, ícone, ordem, liberação padrão, prefixo do código, processo do fluxo (`dgt_Processo`). |
| `dgt_ambienteregistro` | Cada registro do ambiente: código, título, área, quem abriu, situação, etapa atual, prazo, responsáveis da etapa e o **estado do fluxo** (`dgt_fluxoestado`, JSON com o histórico). |

> Enquanto as tabelas não existirem, o portal funciona exatamente como antes:
> nenhum ambiente aparece e o botão "+ Adicionar ambiente" explica o que falta.

---

## 2. Permissões (perfis de segurança)

Power Platform admin center → ambiente → *Configurações* → *Usuários + permissões*
→ *Perfis de segurança* → aba **Entidades personalizadas**:

| Tabela | Colaboradores / Gestores / Editores | Administradores |
|---|---|---|
| `dgt_ambiente` | Ler (Org.) | Criar, Ler, Gravar, Acrescentar, Acrescentar a (Org.) |
| `dgt_ambienteregistro` | Criar, Ler, Gravar, Acrescentar, **Acrescentar a** (Org.) | idem |
| `dgt_processo` | Ler (Org.) | + **Criar** (o portal cria o processo do ambiente) |
| `dgt_area`, `dgt_usuario` | + **Acrescentar a** (Org.) | idem |

- *Excluir* em `dgt_ambienteregistro` e `dgt_ambiente`: **só Administradores**, na fase de criação (veja “Excluir, desativar e recriar”). Em uso real, prefira **Desativar** e **Cancelar registro**, que preservam o histórico.
- Quem executa etapas precisa **Gravar** no registro, porque o estado do fluxo fica nele.
- Para restringir quem lê os registros (ex.: só a equipe de Licitações),
  use o nível **Unidade de negócios / Usuário** nos perfis — a tela
  respeita o que o Dataverse devolver.

---

## 3. Pacote do portal

```powershell
Remove-Item -Recurse -Force lib, lib-commonjs, temp -ErrorAction SilentlyContinue
npm run build
```

Envie o `.sppkg` ao Catálogo de Aplicativos e abra o portal com **Ctrl+F5**.

`FEATURE_FLAGS.FLUXO_PERSISTENCIA` precisa estar em `'dataverse'`
(ambientes não funcionam no modo de teste local).

---

## 4. Roteiro de teste

1. Entre como **Administrador** → menu lateral → **+ Adicionar ambiente**.
2. Preencha: nome "Licitações", ícone, "Como cada registro é chamado" =
   *Processo licitatório*, prefixo `LIC`. Marque a liberação padrão (ou deixe sem).
   Em **Fluxo do ambiente** escolha:
   - **Criar um fluxo novo** → o portal cria o processo `AMB-LICITACOES`; ou
   - **Usar um fluxo que já existe** → escolha um fluxo de Processos → Fluxos
     (a lista mostra se ele tem versão publicada e quais ambientes já o usam).
   → **Criar ambiente**. O portal abre o ambiente.
3. **⋮ › Configuração** (ao lado de "+ Novo(a)…") mostra o fluxo vinculado. Se ainda não houver versão
   publicada → **Desenhar fluxo**. Abre Processos → Fluxos já no processo:
   - aba **Metadados**: crie os campos (ex.: *Órgão*, *Valor estimado*, *Data da sessão*);
   - aba **Fluxo**: crie as etapas, responsáveis, campos por etapa e caminhos →
     *Verificar fluxo* → **Publicar**.
4. Volte ao ambiente pelo menu → aba Configuração mostra *Fluxo vN publicado*.
5. **Usuários e acessos** → um colaborador → o ambiente aparece em
   *Módulos liberados*, com a opção *Administrador do módulo*. Libere.
6. Como o colaborador: o ambiente aparece no menu → **+ Novo(a) processo licitatório**
   → título, descrição e área → **Criar e iniciar fluxo**. O código sai
   como `LIC-2026-0001` e o registro vai para a 1ª etapa.
7. Com o responsável de cada etapa (aba **Aguardando você**), preencha os campos
   e use os botões do desenho até concluir.
8. Confira no Dataverse (`dgt_ambienteregistro`): situação, etapa atual, prazo,
   responsáveis e `dgt_fluxoestado` (histórico completo).
9. Como Administrador: **Cancelar registro** (motivo obrigatório) e, em
   *Editar dados do ambiente*, desativar/reativar o ambiente.

---

## Regras

| Regra | Como funciona |
|---|---|
| Quem cria ambientes | Somente o **Administrador** global. |
| Quem configura o fluxo | Quem edita fluxos em Processos → Fluxos (Editor/Administrador). |
| Quem vê o ambiente | Módulo `amb:<chave>` liberado — mesma regra dos módulos fixos (lista do usuário; sem lista, a liberação padrão do ambiente). Administrador vê todos. |
| Administrador do ambiente | "Administrador do módulo" em Usuários e acessos: vê a aba *Todos*, a *Configuração* e pode cancelar registros. |
| Chave do ambiente | Permanente (as liberações apontam para ela). Nome, ícone, ordem e liberação podem mudar. |
| Fluxo do ambiente | Novo ou existente. Pode ser trocado em *Configuração → Trocar fluxo*: registros em andamento terminam no fluxo em que começaram; os novos seguem o novo fluxo. Um fluxo pode ser usado por vários ambientes. |
| Fluxo feito para documentos | Pode ser usado. Etapas próprias de documentos (publicar, evento de revisão, anexar arquivo, editar documento, subprocesso) são ignoradas — o fluxo segue adiante — e a aba *Configuração* lista quais são. |
| Versão do fluxo | Alterações no fluxo valem **na hora**, também para registros em andamento. No editor, a versão em uso abre editável: **Aplicar alterações** grava uma nova versão, publica e leva cada registro em andamento para ela, **na mesma etapa** e com o prazo contado de quando a etapa começou (fica no histórico do registro). Se a etapa atual de um registro foi removida, ele continua na versão anterior até concluir e o editor lista quais ficaram. Para mudanças grandes, **Criar rascunho** prepara uma versão sem afetar ninguém até ser publicada. |
| Responsáveis | "Autor da revisão" = quem abriu o registro; "Gestor da área" = gestores da área informada no registro. Os demais tipos funcionam como em Documentos. |
| Histórico | Nada é apagado: ambiente é desativado, registro é cancelado; o histórico do fluxo fica no registro. |
| Códigos | `<PREFIXO>-<ANO>-<0001>`, sequencial por ambiente e ano. |

> **Atenção à liberação "para todos":** como nos módulos fixos, ela vale para
> quem **não tem lista própria** de módulos. Usuários que já têm uma lista
> personalizada precisam receber o ambiente em Usuários e acessos.

---

## Avisos (Power Automate) — opcional

Fluxo "Nova etapa em ambiente":

- Gatilho: **Dataverse – Quando uma linha é adicionada ou modificada** ·
  tabela *Registros de Ambiente* · colunas de filtro `dgt_etapaatual`.
- **Analisar JSON** de `dgt_responsaveisetapa` (mesmo formato de
  `dgt_responsaveisjson` das pendências de documentos — ver `docs/fluxo-dataverse.md`).
- Envie e-mail/Teams com código (`dgt_codigo`), título (`dgt_name`), etapa e prazo.

---

## Limitações atuais

- Como nos fluxos de documentos, quem pode agir é verificado **no navegador**;
  a proteção dos dados é a das Security Roles. Use em piloto antes de
  restringir por Custom API.
- A aba *Aguardando você* lê o estado de cada registro em andamento; com
  centenas de registros abertos por ambiente, a próxima melhoria é filtrar
  por `dgt_responsaveisetapa` direto na consulta.
- O código sequencial é calculado no portal: dois registros criados no mesmo
  segundo no mesmo ambiente podem colidir (raro; o próximo segue normalmente).

---

## Telas configuráveis (modelo Arquitetura de Soluções)

Cada ambiente monta as telas a partir do fluxo, sem código novo:

| Tela | O que mostra | Configurável em *Personalizar telas* |
|---|---|---|
| **Visão geral** | Cards de resumo (contagem) que filtram a lista; lista de registros | **Visões**: nome, ícone, cor e filtro (aguardando você, meus, etapa(s), situação, prazo vencido, campo Lista/Sim-Não). **Colunas**: básicas e campos do fluxo, na ordem escolhida. Quem vê todos os registros. |
| **Registro** | Cabeçalho + **barra de etapas** (✓ concluída, atual, a fazer). Em **duas colunas** (padrão): à esquerda os dados do registro (nome, código, etapa, prazo, responsável, situação), **Ver fluxo** (desenho + histórico) e **Documentos relacionados**; à direita só os campos da etapa, o comentário e os botões. Clicar numa etapa mostra o que foi preenchido ou o que será pedido | **Disposição** (duas colunas / uma coluna), **Etapas**: quais aparecem, ordem e nome curto. Quadro “Campos preenchidos”, desenho aberto ao entrar e histórico. |

- Sem personalização, tudo é gerado do fluxo publicado: uma visão por etapa
  (até 4) + “Aguardando você” + “Concluídos”, colunas básicas e todas as etapas.
- Publicar uma nova versão do fluxo ajusta as telas sozinho: etapas removidas
  saem, etapas novas entram visíveis, colunas de campos removidos somem.
- Menu **⋮** ao lado de "+ Novo(a)…": **Atualizar** (todos) e, para o
  Administrador ou o administrador do ambiente, **Personalizar telas** e
  **Configuração** (fluxo vinculado, liberação, dados do ambiente).
- Os cards de resumo ocupam sempre a largura da tela (quebram para a linha de
  baixo quando não cabem) e mostram o nome da visão em até duas linhas.

### Colunas novas (rodar o script de novo)

`criar-tabelas-ambientes.ps1` acrescenta (só o que falta):

| Tabela | Coluna | Para quê |
|---|---|---|
| `dgt_ambiente` | `dgt_layoutjson` | configuração das telas |
| `dgt_ambienteregistro` | `dgt_etapaatualid` | filtro por etapa (mesmo se renomeada) |
| `dgt_ambienteregistro` | `dgt_valoresjson` | colunas e filtros por campo do fluxo |

Sem elas o ambiente funciona com as telas geradas do fluxo, mas não salva
personalizações nem mostra colunas/filtros de campos. Registros antigos passam a
ter etapa e valores na próxima ação do fluxo.

### Substituir um módulo programado (ex.: Arquitetura de Soluções)

| Parte da Arquitetura | Ambiente configurável |
|---|---|
| Visão geral com cards por etapa e lista | ✓ visões + colunas |
| Novo B.O.M. | ✓ “+ Novo(a) …” |
| Barra de etapas 1–5 clicável | ✓ etapas do fluxo |
| Dados da demanda (formulário) | ✓ campos da etapa (metadados) |
| Bloqueio no Go/No-Go | ✓ decisão no fluxo (caminho de reprovação) |
| Matriz Go/No-Go (pontuação calculada) | ⚠ tabela de critérios dá para registrar; o **cálculo automático** da nota ainda é código |
| Seleção de kit (montador de B.O.M.) e Cálculo de HH | ✗ telas especializadas — continuam no módulo programado |

Caminho sugerido: recriar o processo como ambiente para as etapas de formulário e
decisão, e numa próxima fase permitir que uma etapa use um **componente especial**
já existente (ex.: montador de B.O.M.) — assim o módulo programado pode ser
desligado quando todas as etapas estiverem cobertas.

---

## Excluir, desativar e recriar (fase de criação)

| Onde | O que faz |
|---|---|
| Ambiente → **Configuração → Excluir ambiente** | analisa e oferece **Desativar** (some do menu; registros ficam; dá para reativar) ou **Excluir definitivamente** (apaga o ambiente **e os registros**; digite a chave para confirmar). Opção de excluir junto o **processo/fluxo**, se só este ambiente o usa e não há documentos nele. |
| **+ Adicionar ambiente → Ambientes desativados** | **Reativar** ou **Excluir** ambientes desativados. |
| Processos → Fluxos → **⋮ → Remover** ou **Remover** no processo aberto | analisa: com **ambientes** usando o fluxo → bloqueia (exclua os ambientes ou troque o fluxo deles); com **documentos** → transferir; com **histórico de revisões** → arquivar; **sem nada ligado** → remover definitivamente (digite o código). |
| Editor do fluxo → **Descartar rascunho** / **Importar JSON** (substituir rascunho) | refazer só o fluxo, sem apagar o processo. |

Ciclo para recriar do zero: **Excluir ambiente** (marcando "excluir também o processo e o fluxo")
→ importar o pacote JSON de novo. A chave do ambiente e o código do processo ficam livres.

**Permissão necessária (Administradores):** privilégio **Excluir** em *Ambiente* e *Registro de
Ambiente* (e, para remover fluxos, nas tabelas do fluxo: Processo, Fluxo, Metadado do processo,
Tarefa e Histórico do fluxo). Recomendação: conceder **só ao perfil de Administradores** e, depois que
os ambientes estiverem em uso real, considerar retirar o Excluir de *Registro de Ambiente* — a partir
daí, use **Desativar** e **Cancelar registro**, que preservam o histórico.

---

## Anexos dos registros

**Ligar:** Editar ambiente → **Anexos** → *Permitir anexar arquivos nos registros* (opcional: a biblioteca
do SharePoint; vazio = **Documentos** do site do portal). Os arquivos ficam em
`<biblioteca>/Anexos de Ambientes/<chave do ambiente>/<código do registro>`.

**Por etapa:** no editor do fluxo, cada etapa tem **Anexo de arquivo nesta etapa**:

| Opção | No registro |
|---|---|
| Não | anexos só para **consulta** |
| Opcional | o responsável da etapa pode **incluir, substituir e remover** |
| Obrigatório | idem, e a etapa **só conclui com ao menos um anexo** (ações que dispensam campos, como Devolver, continuam liberadas) |

- O quadro **Anexos** fica na coluna da esquerda do registro (com nome, tamanho, quem alterou e quando).
- **Substituir** mantém o nome e guarda a versão anterior no **histórico de versões** do SharePoint;
  **Remover** manda para a **lixeira** (recuperável). Nada se perde.
- Registro concluído/cancelado: anexos só para consulta.
- **Permissão:** quem inclui anexos precisa de **edição** na biblioteca do SharePoint; quem só consulta,
  de leitura.
- **Colunas novas** (rodar o script de novo): `dgt_ambiente.dgt_permiteanexos` e `dgt_bibliotecaanexos`.

---

## Tela de execução da atividade

- **Painel esquerdo:** *Dados do documento* · *Histórico* (eventos já gravados no registro) · *Ver fluxo*
  (sempre recolhido ao abrir; mostra o desenho em largura total ao clicar).
- **Sequência de atividades no topo:** cartões compactos (concluída em verde, atual em destaque azul,
  a fazer em cinza), com rolagem horizontal quando não cabe.
- **Editar ambiente → Tela do registro → “Mostrar sequência de atividades no topo”**: ligada, a faixa
  aparece com o controle *Ocultar sequência / Mostrar sequência*; desligada, a faixa e o controle somem
  (o *Ver fluxo* continua no painel). Ambientes antigos, sem a opção salva, continuam mostrando.
  Coluna nova: `dgt_ambiente.dgt_mostrarsequencia` (rodar `criar-tabelas-ambientes.ps1`).

---

## Menu ⋮ do Administrador do Sistema

No canto superior direito do registro, **só para o Administrador do Sistema** (perfil *Administrador*
em `dgt_usuario.dgt_perfilacesso`):

- **Editar como administrador** — abre os campos da **etapa atual** para edição, mesmo sem ser o
  responsável. *Salvar campos* grava sem concluir a etapa: o registro **continua na mesma etapa e
  situação**. Valem as validações de formato; campo obrigatório não pode ser apagado; *Somente
  leitura* (e herdados bloqueados) continuam bloqueados. Fica no histórico como *Edição
  administrativa*, com o motivo e os campos alterados.
- **Cancelar registro** — o mesmo cancelamento de antes (motivo obrigatório).

O quadro **Campos preenchidos** saiu do rodapé: a etapa mostra só os campos configurados nela
(*Não exibir*, *Somente leitura*, *Obrigatório*). Os valores continuam gravados.

### Validação no servidor (plugin)

`server/DGT.Treinamentos.Plugins/ValidarAcaoAdministrativaRegistroPlugin.cs` recusa, no Dataverse,
o cancelamento e a edição administrativa feitos por quem não é Administrador do Sistema (mesma regra
do portal). Registro no **Plugin Registration Tool**:

| Campo | Valor |
|---|---|
| Mensagem | Update |
| Entidade | dgt_ambienteregistro |
| Estágio | PreOperation (20), síncrono |
| Atributos de filtragem | dgt_situacao, dgt_fluxoestado |
| Pre Image | nome **PreImage**, atributos dgt_situacao e dgt_fluxoestado |

Depois de compilar o projeto (`dotnet build -c Release` em `server/DGT.Treinamentos.Plugins`), atualize
o assembly no Plugin Registration Tool e registre o passo acima.

---

## Valores dos campos para consulta (`dgt_ambientevalor`)

Os campos do formulário ficam em JSON no registro (`dgt_valoresjson`), que o Dataverse não
indexa. Por isso o portal grava **também** os valores em `dgt_ambientevalor`, a cada ação do
fluxo, sem precisar configurar nada:

- **Campo simples** (texto, lista, Sim/Não, número, data, usuário, área, documento): uma linha
  por registro × campo, com **Valor (texto)** e, conforme o tipo, **Valor (número)**,
  **Valor (data)**, **Usuário** ou **Área** (lookups). Linha e Coluna ficam vazias.
- **Campo de tabela** (checklist, itens, plano de ação): uma linha por **célula preenchida**,
  com **Linha** (1, 2, 3…), **Coluna** (chave) e **Nome da coluna**.
- Ficam só no registro: avaliação, componente, arquivo e título.
- Cada registro é gravado num **lote único** (`$batch` com changeset): ou todas as linhas
  mudam, ou nenhuma.

Nesta fase o JSON continua sendo a **fonte** e a tabela é uma cópia para consulta: campo
esvaziado ou linha de tabela removida saem da tabela; usuário ou área que não existam mais
ficam só com o nome no texto. Se a gravação falhar, o fluxo não trava.

- Na primeira vez (registros que já existiam) e depois de mudar os campos do processo, use
  **Configuração do ambiente → Valores dos campos para filtros e relatórios → Reindexar
  registros** (Administrador do Sistema).
- **Dashboards do portal:** fonte `ambientes.valores` ("Ambientes — valores dos campos").
- **Power BI:** relacione `dgt_ambientevalor[Registro]` a `dgt_ambienteregistro`, filtre pela
  Chave do campo (e pela Coluna, nas tabelas) e some `Valor (número)` para totais.
- Sem a tabela (script não rodado), nada é gravado nela e o restante funciona normalmente.

Permissões: `dgt_ambientevalor` com Criar, Ler, Gravar, **Excluir**, Acrescentar e Acrescentar a
para quem usa os ambientes (é a cópia para consulta; o registro continua sem Excluir).

### Motor no servidor (Fase 3) — valores e código

Dois plugins passam a fazer no servidor o que dependia do navegador:

| Plugin | O que faz | Registro (Plugin Registration Tool) |
|---|---|---|
| `IndexarValoresAmbientePlugin` | Recria a cópia em `dgt_ambientevalor` **a cada gravação de `dgt_valoresjson`**, venha do portal, de integração, do Power Automate ou de edição direta. Mesma regra do portal (`ValoresAmbiente.cs` ↔ `valoresIndexados.ts`). Roda na mesma transação da gravação e com o serviço do sistema. | **Create** e **Update** · `dgt_ambienteregistro` · **PostOperation (40)**, síncrono · no Update, atributo de filtragem `dgt_valoresjson` |
| `GerarCodigoRegistroAmbientePlugin` | Define o código `<PREFIXO>-<ANO>-<0001>` no servidor, com contador no ambiente (`dgt_sequencialano`, `dgt_ultimosequencial`). Trava a linha do ambiente (`dgt_bloqueiosequencial`) durante a criação: duas pessoas criando ao mesmo tempo nunca recebem o mesmo código. Na primeira vez do ano parte do maior código já usado. Código fora do padrão (ex.: vindo de integração) é mantido. | **Create** · `dgt_ambienteregistro` · **PreOperation (20)**, síncrono |

Passos:

1. Rode de novo `criar-tabelas-ambientes.ps1` (cria `dgt_ambientevalor`, se faltar, e as três
   colunas do contador em `dgt_ambiente`).
2. Compile (`dotnet build -c Release` em `server/DGT.Treinamentos.Plugins`), atualize o assembly
   no Plugin Registration Tool e registre os três passos acima.
3. No portal, **Configuração do ambiente → Valores dos campos → Reindexar registros** uma vez em
   cada ambiente (registros antigos). Depois disso a tabela se mantém sozinha.

O portal continua sincronizando depois de cada ação, mas encontra tudo igual e não grava nada; e,
ao criar um registro, lê o código definido pelo servidor. Sem os plugins, tudo funciona como antes.

Próximos passos (plano em `claude/plano-criador-de-ambiente.md` no projeto): validar no servidor
quem pode agir e os campos obrigatórios; depois, o portal passa a ler da tabela e o JSON deixa de
ser a fonte (Fase 4).

## Registros com revisão

Em **Novo/Editar ambiente › Revisão dos registros**, marque *Registros com
revisão*. O registro nasce **Rev.00A** e os **eventos de revisão** do fluxo
mudam o número como nos documentos:

| Tipo do evento | Exemplo |
|---|---|
| Sub-revisão | Rev.00A → Rev.00B |
| Revisão | Rev.00B → Rev.00 (fecha) ou Rev.00 → Rev.01A (abre) |
| Nova revisão | Rev.00 → Rev.01A |
| Fechar | Rev.00B → Rev.00 |

Exemplo (atas): *Cadastrar* → evento **Fechar** (Rev.00) → *Vigente*;
*Revisar ata* entra por **Nova revisão** (Rev.01A) e sai por **Fechar**
(Rev.01). A revisão aparece no cabeçalho do registro, nos cards, em cada
passo do histórico e na coluna **Revisão** da lista (Personalizar telas ›
Colunas). Fica gravada no layout do ambiente (`dgt_layoutjson`): **não
precisa de coluna nova no Dataverse**. Registros já existentes continuam
com o código como revisão até passarem por um novo início de fluxo.

## Apresentação catálogo

Uma **forma de apresentar** o ambiente — o fluxo, os campos, os responsáveis, o histórico,
os anexos e o menu ⋮ continuam iguais. Ligue em **Personalizar telas › Apresentação ›
Catálogo** (ou `telas.apresentacao: "catalogo"` no pacote JSON).

- **Lista**: um card por registro (ex.: uma ata) com código, situação, título, etapa atual e
  prazo, os campos `campo:` das colunas da lista, saldo (R$ e barra), valor total e alertas.
- **Registro**: painel no alto com valor total, usado, saldo, fim da vigência, alertas e a
  tabela de itens com quantidade, usado, saldo e situação (só leitura).
- **Saldo**: dois metadados tabela — itens (item, quantidade, valor unitário) e consumo (ex.:
  adesões: item, quantidade e, opcional, valor). `saldo = quantidade − consumo` do item, pelo
  nome (sem diferenciar acento e maiúsculas).
- **Ao concluir uma etapa**, o portal recusa consumo acima da quantidade e item de consumo que
  não existe na tabela de itens (botões com "dispensar campos" passam).
- **Alertas**: vigência a vencer (dias configuráveis) ou vencida; saldo baixo (%), esgotado
  ou acima da quantidade.
- **Revisões** = o histórico do fluxo (quem, quando, etapa, comentário e campos).
- **Colar do Excel**: toda tabela editável ganhou o botão *Colar do Excel* (linhas copiadas
  da planilha, colunas na ordem da tabela; aceita `1.234,56` e `dd/mm/aaaa`).

Exemplo: atas de registro de preço (`docs/exemplos/catalogo-atas.pacote.json`), com o fluxo
Cadastrar ata → Ata vigente ⇄ Registrar adesão / Revisar ata → Ata encerrada, e os itens das
atas de Novo Hamburgo e Estância Velha prontos para colar em `catalogo-atas-itens.txt`.
Nenhuma tabela ou coluna nova no Dataverse: a configuração fica no layout (`dgt_layoutjson`).

