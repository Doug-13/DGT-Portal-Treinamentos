# Implantações — painel de gestão de implantações

Carteira, cronogramas (G1–G5), físico x financeiro, Controladoria, Painel PMO,
equipes de campo, roteirização e assistente IA, dentro do Portal DGT.

Origem: aplicativo `painel-projetos` (HTML + JavaScript, servidor Python com
login e base em arquivos JSON). No portal:

| Antes (aplicativo) | Agora (portal) |
|---|---|
| `login.html`, usuários, setores, perfis e histórico próprios | Os mesmos cadastros, dentro do painel (sem senha: identificação pelo login do portal) |
| `tools/servidor.py` + pasta `dados/` | Tabela `dgt_implregistro` no Dataverse |
| Assistente com `ANTHROPIC_API_KEY` no servidor | Custom API `dgt_AnalisarLicitacaoIa` (mesma chave da IA de Licitações) |
| Relatório semanal por SMTP (`tools/relatorio.py`) | Fila `dgt_implemail` + fluxo do Power Automate |

Ordem de implantação: **1. tabelas → 2. permissões → 3. pacote → 4. importação
→ 5. fluxo de e-mail → 6. IA**.

---

## Arquivos

| Peça | Arquivo |
|---|---|
| Página do painel | `pages/Implantacoes/ImplantacoesPage.tsx` |
| Ambiente (shadow root, document/window de fachada) | `services/implantacoes/AmbientePainel.ts` |
| Código do painel (JS puro) | `pages/Implantacoes/legado/painelApp.js` |
| Estilos e estrutura do painel | `pages/Implantacoes/legado/painelCss.ts`, `painelHtml.ts` |
| Conteúdo dos e-mails | `pages/Implantacoes/legado/painelEmails.js` |
| Base de dados (API de documentos → Dataverse) | `services/implantacoes/BaseImplantacoes.ts` |
| Rotas `api/*` do painel | `services/implantacoes/PonteApiImplantacoes.ts` |
| Assistente IA | `services/implantacoes/AssistenteImplantacoes.ts` |
| E-mails (configuração, fila, recorrência) | `services/implantacoes/RelatorioImplantacoes.ts` |
| Nomes das tabelas | `services/implantacoes/esquemaImplantacoes.ts` |
| Bibliotecas de PDF, Excel e mapa (npm, sob demanda) | `services/implantacoes/BibliotecasPainel.ts` |
| Usuários, setores, perfis (regras) | `services/implantacoes/permissoesImplantacoes.ts` |
| Configurações › usuários, setores, perfis e histórico (rotas api/admin/*) | `services/implantacoes/AdminImplantacoes.ts` |
| Histórico de atividades | `services/implantacoes/HistoricoImplantacoes.ts` |
| Tabelas | `scripts/dataverse/criar-tabelas-implantacoes.ps1` |

O painel é desenhado **no fluxo normal da página do portal** (uma só barra de
rolagem, a do portal), dentro de uma **shadow root** que isola os estilos dele dos
do portal (`services/implantacoes/AmbientePainel.ts`). O painel recebe um
`document` e um `window` de fachada: `body`, `head`, `querySelector` e os eventos
apontam para a shadow root; rolagem, tamanhos, `location` e bibliotecas são os da
janela real. Eventos, temporizadores e animações que ele registra são desfeitos ao
sair da página. As telas do painel ficam no endereço da página (`#painel`, `#pmo`,
`#g3`…), então links diretos funcionam; ao sair, o `#…` é retirado.

Visual: tema claro com a paleta do portal (azul-marinho `#063654`, azul `#0878d1`,
ciano `#11c9df`, fundo `#f5f8fb`, Segoe UI). O tema escuro do painel original foi
retirado. As cores de situação (fora do prazo, em atraso, no prazo) continuam
vermelho, laranja e verde, porque carregam significado. O CSS original é convertido
na geração (`:root`/`html` → `:host`, `body` → `[data-implbody]`) e o tema do
portal vai no fim de `legado/painelCss.ts`.

Os arquivos `.js` são JavaScript puro de propósito (o TypeScript do SPFx compila
para ES5 e quebraria `Set`, `Map` e `...` desse código); eles são copiados para
`lib/` por `config/typescript.json` (`includeGlobs`).

## 1. Tabelas

```powershell
.\scripts\dataverse\criar-tabelas-implantacoes.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Solucao NOME_DA_SOLUCAO
```

| Tabela | Para que serve |
|---|---|
| `dgt_implregistro` | Um documento do painel por linha: `dgt_balde` (projeto, `_root` = dados gerais), `dgt_colecao`, `dgt_chave`, `dgt_chaveunica` (chave alternativa), `dgt_dados` (JSON), `dgt_excluido` |
| `dgt_implemail` | Fila de e-mails: assunto (`dgt_name`), `dgt_para`, `dgt_corpo` (HTML), `dgt_tipo`, `dgt_motivo`, `dgt_status` (Pendente / Enviado / Falha), `dgt_erro` |
| `dgt_impllog` | Histórico de atividades: ação (`dgt_name`), usuário, setor, categoria, alvo (JSON), detalhe; data = Criado em |

A chave alternativa é ativada em segundo plano: confira o status **Ativo** antes
de usar. Nada é apagado pela tela (exclusão = `dgt_excluido`).

## 2. Acessos (como no app original)

**No portal**, em Usuários e acessos, marque só quem é o **Administrador do
módulo Implantações**. O menu Implantações aparece para todos; quem entra é
decidido dentro do painel.

**No painel**, em Configurações (engrenagem):

| Aba | O que faz |
|---|---|
| Gestão de usuários | Cadastra cada pessoa pelo **e-mail corporativo** (o do login Microsoft 365; a lista sugere os usuários do portal), com setor e perfil; ativa, desativa, exclui; permissões individuais |
| Setores | Projetos, Implantação, Engenharia, Suporte… (usados em "Minhas atividades" e nos e-mails) |
| Perfis e permissões | Administrador, Diretoria / Head, Gestão, Analistas / Assistentes / Estagiários e Consulta, editáveis (funcionalidade × ação) |
| Histórico de atividades | Quem fez o quê e quando: acessos, cadastros, alterações de dados (agrupadas por projeto a cada poucos segundos), e-mails |
| E-mails e relatórios | Seção 5 |

- O Administrador do módulo no portal **entra sempre** como Administrador do
  painel, mesmo sem cadastro. Na primeira vez que ele abre, o painel cria os
  setores e perfis iniciais.
- Quem não está cadastrado (ou está desativado) vê uma mensagem com o nome dos
  administradores do painel.
- Não há senha. Mudanças de perfil valem quando a pessoa abrir o painel de novo.
- Para **receber e-mails por perfil**, a pessoa precisa estar cadastrada
  (inclusive o próprio administrador).

Cadastros em `dgt_implregistro` (projeto `_root`): `acessoUsuarios`,
`acessoSetores`, `acessoPerfis`. Histórico em `dgt_impllog`.

**Perfis de segurança do Dataverse:** Criar, Ler, Gravar (Organização) em
`dgt_implregistro`; Criar em `dgt_implemail` e em `dgt_impllog`; Ler em
`dgt_impllog` para quem consulta o histórico. Sem Excluir.

Como no restante do portal, a tela organiza o acesso; a proteção dos dados é a
Security Role.

## 3. Pacote

Build e publicação normais do portal (README, seção 11). O menu ganha
**Implantações** para quem tem o módulo.

## 4. Importação dos dados

Com a tabela vazia, o Administrador do módulo vê **Importar os dados do painel
antigo**: selecione todos os `.json` da pasta `dados/` do aplicativo (sem a
pasta `_resgate` e sem `_seq.json`). A importação só cria o que não existe e
pode ser repetida. Enquanto a base estiver vazia o painel não abre (aberto vazio,
ele criaria um projeto padrão por cima dos dados).

## 5. Fluxo de e-mail (Power Automate) — 1 fluxo

O portal só grava cada e-mail em `dgt_implemail` (status `Pendente`). Quem envia
é **um único fluxo automatizado**, com as conexões da **conta de automação**:

1. Gatilho (Dataverse): **Quando uma linha é adicionada, modificada ou excluída**
   — tipo de alteração *Adicionado*, tabela *E-mails de implantações*, escopo
   *Organização*, linhas de filtro `dgt_status eq 'Pendente'`.
2. **Office 365 Outlook › Enviar um email (V2)** com a conexão da conta de
   automação: Para = `dgt_para`, Assunto = `dgt_name`, Corpo = `dgt_corpo`
   (o corpo já é HTML completo; Importância normal).
3. Dataverse **Atualizar uma linha** (mesma linha, `dgt_implemailid` do gatilho):
   `dgt_status` = `Enviado`.
4. Ramo de falha (Configurar execução após = *falhou* / *atingiu o tempo limite*
   no passo 2): **Atualizar uma linha** com `dgt_status` = `Falha` e `dgt_erro` =
   a mensagem de erro do passo 2 (`outputs('Enviar_um_email_(V2)')?['body']`).

A conta de automação precisa: licença com Exchange (caixa de correio) e, no
Dataverse, Ler e Gravar em *E-mails de implantações*. Se os e-mails tiverem de
sair de outro endereço (ex.: implantacao@), troque o passo 2 por **Enviar um
email de uma caixa de correio compartilhada (V2)** e dê à conta de automação
permissão "Enviar como" nessa caixa.

Envios (Configurações › **E-mails e relatórios**, Administrador do módulo):

| Envio | Conteúdo |
|---|---|
| Relatório semanal | Cada pessoa recebe as próprias pendências |
| Resumo gerencial | Pendências por pessoa, projetos com mais atrasos, ações vencidas |
| Cronograma para cliente e equipe | Situação do cronograma de cada projeto; o cliente recebe só o do próprio projeto, sem link |

Cada envio tem **recorrência**: diária (segunda a sexta, uma hora), semanal ou
quinzenal (cada dia marcado com a **sua hora**, ex.: segunda 09:00 e sexta
17:00) ou mensal (**um ou mais dias do mês**, cada um com a sua hora; dia 29 a
31 em mês mais curto = último dia),
destinatários (perfis do portal, pessoas e e-mails avulsos), **Prévia**,
**Enviar teste para mim** e **Enviar agora**.

**Como a recorrência dispara:** não há servidor sempre ligado. Quem estiver com o
painel aberto (Editor, Gestor ou Administrador) confere a cada 5 minutos se um
envio venceu hoje; a primeira pessoa cria a trava `relatorioEnvios/<tipo-data-hora>`
(chave alternativa) e só ela enfileira. Se ninguém abrir o painel no dia, o envio
daquele dia não acontece. Para garantir o horário, a alternativa é um fluxo
agendado do Power Automate (pendência registrada).

## 6. Assistente IA

Usa a **chave central do portal** (Indicadores › Administrar IA,
`docs/ia-administracao.md`) pela Custom API `dgt_AnalisarLicitacaoIa`. O pedido
vai com `funcionalidade: "implantacoes"`, e o plugin registra o consumo como
**Implantações / Assistente do painel**, na área escolhida em Administrar IA ›
Áreas (padrão: área de sigla **IMP**; sem ela, a área principal do usuário) e
dentro do limite mensal dessa área. Quem usa precisa de **Criar** em *Análise
de IA de licitação* (privilégio de execução da Custom API). Modelo:
`claude-sonnet-5-5`.

Como esse plugin recebe texto e devolve texto, as consultas do assistente
(panorama, detalhe de projeto, busca de atividades) rodam no navegador: a IA pede
`CONSULTAR: {...}`, o portal executa e devolve o resultado (até 4 rodadas, cada
uma conta no consumo). Contatos (e-mail/telefone) de stakeholders **não** vão
para a IA.

**Alterações pelo assistente (propor → confirmar).** A IA **não grava nada**: ela
termina a resposta com `PROPOR: {"acoes":[...]}` e o painel mostra um cartão por
ação, com **Confirmar** / **Cancelar** (e "Confirmar todas"). Só ao confirmar a
gravação acontece, pela mesma base do painel, com o perfil de quem confirmou
(**Projetos › Editar**; sem ele, a recusa aparece no cartão) — e entra no
Histórico de atividades. Na confirmação os dados são conferidos de novo (se
alguém mudou pela tela antes, a ação é recusada). Operações (só estas 6):

| Operação | O que grava |
|---|---|
| Concluir atividade | término real (e o início, se faltar), na data pedida ou hoje |
| Registrar início | início real (só se ainda não iniciada) |
| Atribuir responsável | responsável da atividade (nome cadastrado: usuários, equipe, stakeholders DGT ou responsável já usado no projeto) |
| Observação na atividade | acrescenta à observação existente |
| Criar ação da carteira | texto, responsável e prazo |
| Concluir ação da carteira | marca como realizada |

Datas futuras, atividade já concluída, pessoa ambígua ou desconhecida: o cartão
mostra o motivo, sem botão Confirmar. Excluir, datas planejadas, revisões,
faturamento e previsto não são feitos pelo assistente. Código:
`services/implantacoes/acoesAssistente.ts` (regras) e rota `api/assistente/executar`.

## 7. Agenda de campo — período

Ao programar por **período**, com os pontos distribuídos entre os dias, a ordem
dos pontos é a rota mais curta saindo da DGT (vizinho mais próximo + 2-opt, a
mesma da Roteirização), cortada em trechos seguidos: cada dia fica numa mesma
região. Pontos sem coordenadas na Vistoria vão para o fim, na ordem da lista.

## 8. Stakeholders

Contato separado em **E-mail** e **Telefone**. Cadastros antigos (campo único
`contato`) são lidos assim: o que parece e-mail vai para o e-mail, o resto para o
telefone. O campo `contato` continua gravado (`e-mail · telefone`) por
compatibilidade.

## 9. Exportações e mapa (bibliotecas)

PDF (jsPDF + AutoTable), Excel (ExcelJS) e o mapa da Roteirização (Leaflet) vêm do
npm, dentro do pacote do portal, em arquivos separados que só são baixados no
primeiro uso (`implantacoes-pdf`, `implantacoes-excel`, `implantacoes-mapa`). O
painel original baixava do cdnjs, o que não funciona no SharePoint (o carregador
de módulos AMD da página "captura" essas bibliotecas).

O SheetJS saiu (versão do npm desatualizada e com falha de segurança): a
exportação Excel da Controladoria usa o ExcelJS, e a importação da vistoria lê
`.xlsx` (ExcelJS) e `.csv` (separador `;` ou `,`, UTF-8 ou Windows-1252).
**Arquivos `.xls` (Excel 97-2003) não são mais aceitos.**

Depois de atualizar o código: `npm install` (novas dependências fixas: `jspdf`
4.2.1, `jspdf-autotable` 5.0.9, `exceljs` 4.4.0, `leaflet` 1.9.4 e, para
desenvolvimento, `@types/leaflet` 1.9.12).

## 10. Tela cheia

Botão com duas setas no canto do cabeçalho do painel (ao lado do assistente) ou
a **tecla F** (fora de campos de texto): o painel ocupa a tela inteira, com o
cabeçalho preso no topo ao rolar. Esc, F ou o mesmo botão saem. Não guarda
preferência.

## 11. Endereço do portal nos e-mails

Os e-mails internos levam o botão "Abrir no Portal DGT". Defina o endereço em
Configurações › E-mails e relatórios › **Endereço do portal nos links dos
e-mails** com a página publicada do portal (ex.:
`https://dgtnh.sharepoint.com/sites/<site>/SitePages/<pagina>.aspx`). Sem ele,
vale o endereço da página onde o painel foi aberto (sem parâmetros de teste).
Os e-mails para clientes não levam link.

## 12. Físico x financeiro e Controladoria — previsto digitado

As duas telas mostram o fluxo de caixa: a Controladoria, da carteira inteira e de
cada projeto; o Físico x financeiro, de um projeto.

- O previsto **planejado** (linha de base) e o **vigente** são digitados no
  Físico x financeiro do projeto, em Acompanhamento mensal › **Editar previsto**,
  por mês de faturamento (competência + 1). Quem edita: perfil com
  Faturamento (físico x financeiro) › Editar (Criar na primeira vez).
- Não há cálculo automático (cronograma, T.A.D., revisões). Projeto sem previsto
  digitado fica sem previsto: o card Previsto da Controladoria conta esses projetos
  (doações fora) e os que têm boletim no período aparecem como "sem previsto
  digitado" na tabela. A 1ª parcela cheia prevista do Painel da carteira também
  sai do previsto vigente digitado.
- Atalhos do editor: **Preencher com o cálculo atual** (copia o cálculo antigo como
  ponto de partida; na locação, com as parcelas cheias até o valor do contrato),
  **Copiar planejado para o vigente** e preencher um intervalo de meses com um valor.
- Os valores ficam no registro `config/previsto` do projeto (`meses`, com quem
  alterou por último e quando), ligado à permissão de Faturamento — separado dos
  stakeholders, para uma gravação de contatos não apagar o previsto. A gravação
  entra no Histórico de atividades ("config/previsto").
- O realizado é sempre o faturado dos boletins (liberados e em liberação).

## 12b. Excluir um projeto (ex.: projeto de teste)

O painel não tem botão de excluir projeto ("Projeto encerrado" só move para Encerrados, e
o projeto continua na Controladoria e no Fluxo de caixa). Para tirar um projeto de vez,
use `scripts/dataverse/excluir-projeto-implantacao.ps1`:

```powershell
cd scripts\dataverse
.\excluir-projeto-implantacao.ps1 -UrlAmbiente https://<org>.crm2.dynamics.com -Projeto "PROJETO TESTE"            # simula
.\excluir-projeto-implantacao.ps1 -UrlAmbiente https://<org>.crm2.dynamics.com -Projeto "PROJETO TESTE" -Executar  # exclui
```

- **Exclusão lógica**, a mesma do painel: marca `dgt_excluido = true` na entrada do
  projeto (`_root/projetos/<id>`) e em todas as linhas dele (`dgt_balde = <id>`). Nada é
  apagado; quem está com o painel aberto vê a mudança em até 30 s.
- Pede para digitar o nome do projeto antes de excluir. Nome inexistente ou repetido: para
  e lista os parecidos (use `-ProjetoId`).
- Grava `excluir-projeto-<id>-<data>.txt` com os IDs das linhas (sem dados). Para desfazer:
  `-Restaurar <arquivo> -Executar`.
- Não mexe em e-mails já enviados, no histórico de atividades nem em referências ao projeto
  em outras configurações.

## 13. Implantação dos pontos e importação da vistoria

**Botão sempre visível.** Na G3, os botões **Implantação dos pontos** e **Número de
pontos (N)** aparecem sempre, mesmo em projeto sem pontos. Sem pontos, a visão
mostra duas formas de criar:

- **Definir número de pontos:** cria a etapa "Implantação dos pontos" no fim da G3,
  com Infraestrutura, Energia, Link, Ajuste, Ativação e Handover em cada ponto.
- **Importar vistoria:** cada linha da planilha vira um ponto, nessa mesma etapa nova.

Um ponto só é reconhecido pelas atividades marcadas como do ponto (modelo padrão,
Número de pontos ou vistoria). Um pacote chamado "Ponto 01" sem essa marcação (por
exemplo, criado pelo "Colar em lote") é tratado como grupo comum.

**Importar vistoria com "Excluir do projeto".** A ordem é segura:

1. grava os pontos novos, numerados depois dos atuais, com o peso já dividido pelo
   total de pontos que vai ficar;
2. só continua se a gravação deu certo. Se falhar, aparece o erro e **nenhum ponto é
   excluído**;
3. aplica a vistoria (endereço, coordenadas, nome e modalidade de energia e link);
4. por último, exclui os pontos marcados para sair.

Antes, a importação excluía primeiro e, quando todos os pontos saíam, parava antes de
criar os novos: o projeto ficava sem pontos (caso do 11444).

**Recuperar um projeto que ficou sem pontos:** importe a vistoria de novo ou use
"Definir número de pontos". Os pontos voltam numa etapa nova no fim da G3. As datas
realizadas dos pontos excluídos não voltam; o Histórico de atividades mostra o que
foi excluído e quando. O peso dos pontos novos vem do modelo padrão (Infraestrutura
15, Energia 7, Link 7, Ajuste 3, Ativação 3, Handover 6 por ponto), e o % físico do
projeto pode mudar.

Código: `vistApply`, `planPontos`, `etapaNovaPontos` e `viewImpl` em
`pages/Implantacoes/legado/painelApp.js`.

## 14. Fluxo de caixa (Financeiro)

Aba **Fluxo de caixa** do Painel da carteira, ao lado de Administrativo e
Controladoria. Mostra, para a revisão semanal do fluxo de caixa projetado,
**quando** cada projeto começa a gerar recebimento e **quanto**, por **mês de
recebimento**, sem abrir os projetos um por um. A Controladoria continua igual.

- **Dados:** só o que a carteira já carrega de cada projeto: previsto
  planejado e vigente digitados no Físico x financeiro (seção 12) e o realizado
  dos boletins. Não grava nada e não calcula previsto novo.
- **Regra de NF e recebimento** (definida pelo Financeiro em 11/12/2026):
  - competência → mês de faturamento = competência + 1;
  - a NF de implantação é emitida dentro do mês de faturamento (prazo da NF: dia
    10, ou o dia útil anterior, como no Acompanhamento mensal);
  - o vencimento é **sempre o último dia do mês de faturamento**, e o recebimento
    entra nesse mesmo mês.

  Exemplo: competência jan/27 → faturamento fev/27 → NF até 10/02/27 →
  vencimento 28/02/27 → entra em fev/27.

  Não existe prazo de recebimento por contrato: todos os projetos usam essa
  regra. Ela está numa função só (`recebimentoDe` em `painelApp.js`), usada pela
  aba, pelo gráfico e pelo Excel.

  **Atenção:** a coluna "Recebimento" do Acompanhamento mensal do projeto (e da
  exportação "Fisico x financeiro") ainda usa a regra antiga, o 1º dia útil do
  mês seguinte à NF, e por isso mostra uma data diferente da desta aba.
- **Fora dos totais:** doações, e projetos sem previsto digitado. Estes aparecem
  no aviso "N projeto(s) sem previsto digitado", com a lista.
- **Filtros:**
  - cliente;
  - projeto;
  - natureza (todas, locação, aquisição);
  - situação (em andamento, concluídos, todos, com os encerrados incluídos);
  - período por mês de recebimento (padrão: do mês vigente até 12 meses à
    frente, ou todo o período);
  - base (previsto vigente, previsto planejado, vigente x planejado);
  - **Só entradas novas**: projetos cujo 1º recebimento vigente é no mês vigente
    ou depois.
- **Cards:**
  - a receber no período;
  - a receber no próximo mês;
  - entradas novas no período (quantos projetos e o 1º recebimento somado);
  - vigente − planejado no período (vermelho quando negativo: o recebimento
    escorregou para fora do período ou diminuiu).
- **Gráfico "Recebimento previsto · carteira":**
  - barras por mês de recebimento com o total da base, e realizado nos meses
    passados;
  - linha em degrau tracejada com o previsto planejado (ou o vigente, quando a
    base é o planejado);
  - faixa no mês vigente.

  O tooltip traz a competência e o faturamento do mês, os totais vigente e
  planejado e os projetos do mês, dos maiores para os menores. Clicar numa barra
  filtra as tabelas por aquele mês, e clicar de novo limpa.
- **Início de recebimento por projeto:** uma linha por projeto, ordenada pelo 1º
  recebimento vigente.
  - 1ª competência vigente, mês de faturamento, NF até e 1º recebimento;
  - valor do 1º recebimento (com T.A.D. parcial, o valor parcial);
  - valor mensal cheio (locação);
  - 1º recebimento planejado e deslocamento em meses (vermelho quando escorregou);
  - situação da 1ª competência (Pendente, Em liberação ou Realizado, pela mesma
    regra do Acompanhamento mensal).

  Clicar no projeto abre a confirmação de sempre para sair da carteira.
- **Fluxo mensal por projeto:** matriz projeto × mês de recebimento, com
  "comp. mmm/aa" no cabeçalho, linha e coluna de total e o mês vigente destacado.
  No modo vigente x planejado, a diferença aparece em linha pequena.
- **Permissões** (Configurações › Perfis e permissões):
  - a aba aparece com Painel da carteira › Ver **e** Faturamento (físico x
    financeiro) › Ver;
  - o botão **Exportar Excel** precisa de Painel da carteira › Exportar. O perfil
    de consulta (Financeiro, Controladoria) vem só com Ver: para exportar,
    acrescente Exportar ao perfil.
- **Excel** (`Fluxo de caixa - carteira - AAAA-MM-DD.xlsx`), com os filtros da
  tela:
  - aba "Início de recebimento", com as colunas da tabela;
  - aba "Fluxo de caixa", com uma linha por projeto × competência: projeto,
    cliente, contrato, natureza, competência, mês de faturamento, NF até,
    recebimento, previsto planejado, previsto vigente, realizado e situação.

  Datas saem como data e valores como moeda.
