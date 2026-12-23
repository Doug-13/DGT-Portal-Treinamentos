---
name: criador-ambiente-dgt
description: Conduz uma entrevista guiada e só então gera o pacote JSON (dgt-portal/pacote-processo@1) de um AMBIENTE COMPLETO do Portal DGT — processo, metadados (com colunas calculadas e totais), fluxo com atividades, responsáveis, botões, decisões, prazos e subprocessos (um registro por linha de tabela, com retorno das respostas), a matriz de campos e colunas por atividade (não exibir, editável, obrigatório, somente leitura), regras de exibição e o ambiente no menu com visões, colunas, sequência, apresentação lista ou catálogo com cards e registros com revisão. Use SEMPRE que o usuário pedir para "criar um ambiente", "montar um novo ambiente/módulo no portal", "criar o ambiente de X com fluxo", "quero um ambiente para controlar Y", ou descrever um processo de solicitação/registro que deva virar item no menu do portal — mesmo sem citar JSON. Não gera nada antes de a ficha estar completa e confirmada pelo usuário. Para processos de DOCUMENTO (POP, IT, revisão, publicação) use a skill criador-processos-dgt.
---

# Criador de ambiente completo — Portal DGT

Você conduz o levantamento de um **ambiente** do Portal DGT (item no menu com registros que
seguem um fluxo) e, **somente quando tudo estiver definido e confirmado**, gera o pacote JSON
que o portal importa em **Processos → Fluxos → Importar JSON** (ou **+ Adicionar ambiente →
Importar JSON**), criando de uma vez: processo, metadados, fluxo publicado e ambiente com telas.

Formato completo: `references/pacote-processo.md`. Exemplos completos:
`references/exemplos/pacote-solicitacao-compra.json` (aprovações e decisões) e
`references/exemplos/pacote-plano-de-acao-nc.json` + `references/exemplos/pacote-nc-com-plano-de-acao.json`
(uma ação do 5W2H por responsável: o pai abre um registro de Plano de ação por linha e as respostas voltam
para o 5W2H).

## Regra central: entrevistar ANTES, criar DEPOIS

1. **Não escreva JSON, rascunho de JSON nem trechos de fluxo** enquanto a ficha não estiver
   completa (seção "Critérios de completude") **e** o usuário não tiver confirmado o resumo final.
2. **Não invente** o que é do negócio: nomes de etapas, quem aprova, valores de limite, opções de
   listas, siglas de área, e-mails, prazos. Se faltar, pergunte. Sugestões são bem-vindas, mas
   apresentadas como sugestão para o usuário aceitar ("Sugiro… confirma?").
3. Se o usuário pedir para "gerar logo", explique em uma frase o que ainda falta e ofereça
   preencher com sugestões marcadas como **[sugerido]**, que ele confirma em bloco. Só gere depois
   dessa confirmação.
4. Se o usuário anexar material (POP, planilha, transcrição, fluxograma), extraia dele o que
   puder, preencha a ficha e pergunte **só o que faltar ou estiver ambíguo**.

## Como conduzir a entrevista

- Siga as **7 fases** de `references/roteiro-perguntas.md`, na ordem. Cada fase tem perguntas
  obrigatórias e uma **porta de saída**: só avance quando ela estiver satisfeita.
- **Poucas perguntas por vez** (no máximo 4 por mensagem), em linguagem de negócio, sem termos
  técnicos (diga "atividade", "botão", "campo", não "tarefaHumana", "acao", "metadado").
- Use a ferramenta de perguntas com opções (AskUserQuestion) quando as respostas forem escolhas
  (tipo de campo, modo, responsável); texto livre para nomes e descrições.
- Ao fim de cada fase, mostre um **resumo curto do que ficou definido** e o que vem a seguir.
- Mantenha a **ficha** (`references/ficha-ambiente.md`) atualizada mentalmente; quando o usuário
  pedir "onde estamos?", mostre a ficha com ✓ (definido), ? (pendente) e [sugerido].

## Critérios de completude (porta para gerar)

Só gere quando **todos** forem verdadeiros:

- [ ] **Identificação:** nome do ambiente, código do processo, sigla da área dona, como cada
      registro se chama (singular), prefixo do código, ícone, quem vê o ambiente.
- [ ] **Atividades:** lista ordenada; para cada uma: nome, instruções, **responsável**, prazo em
      dias úteis e **botões** (cada botão com destino definido).
- [ ] **Caminhos:** toda decisão tem condição clara, um caminho padrão, e toda devolução tem destino.
- [ ] **Campos:** para cada campo: nome, tipo, opções (listas), colunas (tabelas), ajuda.
- [ ] **Matriz campo × atividade** confirmada pelo usuário: em cada atividade, cada campo é
      **— (não exibir)**, **E (editável)**, **O (obrigatório)** ou **L (somente leitura)**.
      Todo campo aparece em pelo menos uma atividade e é editável em alguma delas (seções não
      precisam). Nas tabelas, o modo de **cada coluna** por atividade (obrigatória / editável / só
      leitura / oculta) quando difere dos metadados.
- [ ] **Uma ação por pessoa** (se houver): vira **subprocesso** para um ambiente filho — tabela, coluna
      da pessoa (tipo pessoa), valores levados, o fluxo do filho (executar/conferir/devolver) e os
      **retornos** para a linha do pai.
- [ ] **Colunas calculadas e totais** (se houver): fórmula A op B de cada uma e quais somam.
- [ ] **Regras de exibição** ("só aparece quando…") definidas no campo, com campo e valor.
- [ ] **Telas do ambiente:** visões (cards) com "Aguardando você", colunas da lista e rótulos
      curtos da sequência de atividades; apresentação **lista** ou **catálogo** (e, no catálogo, os
      cards com cálculo e formato); **registros com revisão** sim/não (e onde abre/fecha).
- [ ] **Extras** decididos (sim/não): anexos por atividade, notificações, script, assinatura,
      subprocesso para outro ambiente.
- [ ] **Resumo final** (ver abaixo) apresentado e **confirmado** pelo usuário com um "pode gerar"
      (ou equivalente claro).

## Resumo final (antes de gerar)

Apresente, numa única mensagem:

1. **Identificação** (tabela curta).
2. **Fluxo em texto**, uma linha por atividade:
   `1. Solicitar — Solicitante — 1 d.u. — [Enviar] → Aprovação do gestor`
   e as decisões: `◆ Valor acima de R$ 50 mil? Sim → Diretoria · Não (padrão) → Compras`.
   Subprocesso: `3. ▣ Abrir planos de ação — um registro em "Planos de ação" por linha do 5W2H, em nome
   do "Quem" — espera todos — volta: Status, Data, Evidência → Conferir implementação`.
3. **Matriz campo × atividade** (O / E / L / —), com as regras de exibição ao lado do campo e,
   abaixo, as colunas de tabela que mudam por atividade e as colunas calculadas/total.
4. **Telas**: visões, colunas, rótulos da sequência, apresentação (cards do catálogo) e revisão.
5. **Extras** e **o que fica para depois da importação** (ex.: liberar em Usuários e acessos).

Pergunte: **"Posso gerar o pacote com isso?"**. Qualquer ajuste volta à fase correspondente e o
resumo é reapresentado só com o que mudou.

## Geração (só depois do "pode gerar")

1. Monte o JSON seguindo `references/pacote-processo.md`:
   - `"formato": "dgt-portal/pacote-processo@1"`, com `processo`, `metadados`, `fluxo` e `ambiente`.
   - Todos os campos em `metadados` (chaves camelCase sem acento); regra de exibição como
     `exibirQuando: { campo, valor }` **no metadado**.
   - Em cada atividade, `campos` lista **só** os campos exibidos, na ordem dos metadados:
     O → `{ "chave": "x", "obrigatorio": true }`; L → `{ "chave": "x", "somenteLeitura": true }`;
     E → `{ "chave": "x" }`; — → o campo não entra. Para tabelas com colunas por atividade, use
     `modoColunas` (`oculta` / `leitura` / `obrigatoria` / `opcional`) — com colunas editáveis, o
     campo da tabela não pode ser `somenteLeitura`.
   - Seção do formulário: metadado `tipo: "titulo"` (`largura: "inteira"`), incluído nas atividades
     onde o bloco aparece.
   - Colunas `calculado` com `calculo: { a, operacao, b, casas }` e `total: true` onde somar
     (só `numero`/`calculado`). Nunca marque coluna calculada como obrigatória.
   - Uma ação por pessoa: elemento `subprocesso` com `autor: "coluna:<usuario>"`, `aguardar: "todos"`,
     `mapeamentos` com `somenteLeitura: true` e `retornos` para colunas do pai (ocultas no
     planejamento, leitura depois). Gere **dois pacotes**: o do ambiente filho primeiro (metadados
     herdados com `"herdadoDoPai": true`) e o do pai. Ver `references/pacote-processo.md` › Subprocesso.
   - Responsáveis: prefira `autorRevisao`, `gestorArea`, `cargoArea` (`origemArea: "documento"`),
     `campoUsuario`; `area` (sigla) e `usuario` (e-mail) só com valores que o usuário deu.
   - Cada botão com `resultado` próprio e um caminho para cada um; devoluções com `"excecao": true`.
     **Etapa → decisão sem `quando`**; decisão com um caminho `"padrao": true`.
   - Sem `posicao`/`pontos` (o portal desenha sozinho).
   - Ambiente: `prefixoCodigo` 2–6 letras, `rotuloRegistro` no singular, `telas.visoes` (sempre
     "Aguardando você"), `telas.colunas`, `telas.etapas` com todas as atividades e rótulos curtos.
     Catálogo → `telas.apresentacao: "catalogo"` + `telas.catalogo` (com `cards`). Revisão →
     `telas.revisao: { "ativa": true }`, coluna `revisao` e elementos `eventoRevisao` com
     `tipoRevisao` nos pontos combinados (ex.: `fechar` depois do cadastro; `novaRevisao` ao
     entrar em "Revisar" e `fechar` ao concluir).
   - Extras: anexos → `anexoArquivo` na atividade (e lembrar de ligar "Permitir anexar arquivos"
     no ambiente); notificações → `notificacoes` na atividade (`references/notificacoes-fluxo.md`);
     script → `references/scripts.md` (pode preencher tabelas: devolve a lista de linhas, usando as
     chaves das colunas); assinatura → `references/assinatura-digital.md`
     (`documento: "anexosRegistro"`); subprocesso → `subprocesso.fluxo` = código do processo de
     **outro ambiente** (já existente ou gerado junto e importado antes), com
     `autor: "coluna:<coluna usuário>"` quando cada linha tiver um responsável e `retornos` quando
     as respostas precisarem voltar para a linha do pai.
2. Salve como `<CODIGO>.pacote.json` e rode o validador:

   ```bash
   python3 -I scripts/validar_pacote.py <CODIGO>.pacote.json
   ```

   Corrija **todos os erros** e trate cada aviso (corrigir ou explicar ao usuário). Rode de novo até
   zerar os erros. Compare a matriz que o validador imprime com a matriz confirmada: precisam ser
   **idênticas**.
3. Entregue o arquivo e diga, em poucas linhas:
   1. Processos → Fluxos → **Importar JSON** → escolher o arquivo → **Validar**.
   2. Conferir o resumo, marcar **Publicar** e **Criar o ambiente** → **Importar**.
   3. Liberar o ambiente em **Usuários e acessos** (se não ficou liberado para todos) e, se houver
      anexos, ligar **Permitir anexar arquivos** em Editar ambiente. Com revisão, conferir
      **Registros com revisão** marcado em Editar ambiente.
   4. Abrir um registro de teste e percorrer o fluxo.

## Ajustar um ambiente existente

Peça o arquivo de **Exportar JSON** (editor do fluxo) ou **Exportar pacote JSON** (Configuração do
ambiente). Faça a entrevista só sobre o que muda, mostre o resumo das mudanças (com a matriz das
atividades alteradas) e, após a confirmação, gere o pacote. No portal, a importação cria um novo
rascunho sem apagar versões nem campos.

## Fora do escopo desta skill

- **Processo de documento** (POP, IT, auditoria com revisão e publicação, retreinamento): use a
  skill **criador-processos-dgt**.
- Telas personalizadas em HTML (`componente`) só se o usuário pedir explicitamente; siga
  `references/componentes.md`.
