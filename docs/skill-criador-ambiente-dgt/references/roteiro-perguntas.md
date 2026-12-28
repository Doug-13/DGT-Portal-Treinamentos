# Roteiro de perguntas — 7 fases

Faça no máximo 4 perguntas por mensagem. Pule o que o usuário já respondeu (ou que estiver no
material anexado) e diga o que entendeu. Cada fase termina com uma **porta de saída**: só avance
quando ela estiver satisfeita. Ao fechar a fase, mostre um resumo de 2–5 linhas.

---

## Fase 1 — Objetivo e identificação

1. Para que serve o ambiente? O que cada **registro** representa (uma solicitação, uma não
   conformidade, uma demanda…)? Como ele se chama no singular?
2. Qual **área** é dona do processo (sigla cadastrada no portal)?
3. Nome do ambiente no menu, **código do processo** (ex.: `QUA-NC`) e **prefixo do código** dos
   registros (2–6 letras, ex.: `NC` → `NC-2026-0001`). Sugira e peça confirmação.
4. Quem pode **ver** o ambiente: todos, alguns perfis (Funcionário, Editor, Gestor) ou só quem for
   liberado em Usuários e acessos? Ícone (ofereça 3 opções da lista do formato).

**Porta:** objetivo, área, nomes, código, prefixo e visibilidade definidos.

> É documento controlado (revisão, publicação, vigência, retreinamento)? Então não é ambiente:
> pare e indique a skill **criador-processos-dgt**.

---

## Fase 2 — Atividades (o "caminho feliz")

1. Quais são as **atividades**, do início ao fim, quando tudo dá certo? (nome curto de cada uma)
2. Para cada atividade: **quem faz**? Ofereça os tipos:
   - quem abriu o registro (autor);
   - gestor(es) da área do registro;
   - um cargo numa área (ex.: Diretor da área do registro);
   - o chefe imediato (nível hierárquico);
   - pessoas de uma área fixa (sigla) — opcionalmente só os gestores;
   - uma pessoa fixa (e-mail);
   - a pessoa escolhida num campo do registro (ex.: "Responsável pela ação").
3. **Prazo** de cada atividade em dias úteis (0 = sem prazo).
4. **Instruções** que aparecem para quem executa (uma ou duas frases).
5. Alguma atividade é feita **por várias pessoas, uma para cada linha de uma tabela** (ex.: cada
   ação do plano 5W2H vai para o seu "Quem")? → **subprocesso** para um ambiente filho (ex.: Planos
   de ação): um registro por linha, aberto em nome da pessoa da linha. Pergunte o que cada um
   responde, quem confere cada ação (e se pode devolver só ela), e quais respostas **voltam** para a
   tabela do pai (Status, data, evidência, link, código). O pai espera todos terminarem.

**Porta:** lista ordenada com responsável e prazo em cada atividade (e, no subprocesso, o ambiente
filho, a coluna da pessoa e os retornos).

---

## Fase 3 — Botões, decisões e devoluções

1. Em cada atividade, quais **botões** existem (ex.: Enviar; Aprovar / Reprovar / Devolver)?
   Para cada botão: **para onde vai** e se **exige comentário**.
2. Algum botão deve funcionar **sem exigir os campos obrigatórios** (ex.: Devolver, Cancelar)?
3. Existe **decisão automática** por valor de campo (ex.: "acima de R$ 50 mil vai à diretoria",
   "se Grave, abre tratamento")? Qual campo, qual valor e para onde vai **quando nenhuma condição
   bater** (caminho padrão)?
4. **Devoluções**: volta para qual atividade? Pode haver mais de uma rodada?
5. Como o registro **termina** (pode haver mais de um fim: Concluído, Recusado…)?

**Porta:** todo botão tem destino; toda decisão tem condições + caminho padrão; todo caminho
chega a um fim.

Mostre o fluxo em texto (uma linha por atividade) e peça confirmação antes de seguir.

---

## Fase 4 — Campos (metadados)

1. Quais **informações** o registro guarda? Liste com o usuário e, para cada uma, confirme o
   **tipo**:
   texto curto · texto longo · número · data · Sim/Não · lista de opções · pessoa (usuário do
   portal) · área · documento(s) do portal · tabela (linhas) · avaliação por critérios (Go/No-Go) ·
   **seção** (só um título para separar blocos do formulário).
2. Listas: quais **opções** (exatas)? Tabelas: quais **colunas** (nome, tipo, obrigatória)?
   Alguma coluna é **calculada** a partir de outras (ex.: Saldo = Quantidade − Consumido; Total =
   Qtd × Valor; Dias = Fim − Início)? Alguma coluna deve ter **linha de total** no fim?
   Avaliação: critérios, pesos, escala e faixas.
3. Algum campo **só aparece em certa situação**? ("Justificativa só quando Aprovar = Não").
   Pergunte o campo da condição e o valor — vira **regra de exibição do campo**.
4. Texto de **ajuda** para os campos que precisam de orientação.

Campos usados para **decidir caminhos** precisam ser Sim/Não, lista, texto, número ou data.
Campos usados como **responsável** precisam ser do tipo pessoa.

**Porta:** todos os campos com nome, tipo, opções/colunas e regras de exibição.

---

## Fase 5 — Matriz campo × atividade

Monte e mostre a matriz com a sua **sugestão**, e peça para o usuário corrigir:

| Campo | Atividade 1 | Atividade 2 | … |
|---|---|---|---|
| Valor | O | L | — |

Legenda: **O** obrigatório · **E** editável (opcional) · **L** somente leitura · **—** não exibir.

Pergunte explicitamente:
1. Em que atividade cada campo é **preenchido** (O ou E)?
2. Onde ele deve aparecer **só para consulta** (L)?
3. Em quais atividades ele **não deve aparecer** (—)?
4. Em tabelas: em cada atividade, cada **coluna** é **obrigatória**, **editável**, **só leitura** ou
   **oculta**? (ex.: na execução da auditoria, Pergunta = só leitura, Resultado = obrigatória.)
   A tabela inteira só fica "L" quando nenhuma coluna é editada naquela atividade.

Confira antes de fechar a fase:
- todo campo aparece em alguma atividade e é **editável em pelo menos uma**;
- campo usado em **decisão** é preenchido **antes** da decisão;
- campo usado como **responsável** é preenchido **antes** da atividade que ele define;
- campo de **regra de exibição** é preenchido antes (ou na mesma atividade) do campo que ele controla;
- não há "obrigatório" e "somente leitura" ao mesmo tempo;
- colunas **calculadas** nunca são O/E (o portal preenche).

**Porta:** matriz confirmada pelo usuário.

---

## Fase 6 — Telas do ambiente

1. **Cards de visão** na página inicial (3 a 6): sempre "Aguardando você"; sugira "Meus
   registros", "Atrasados", "Em aprovação" (por atividades) ou por valor de campo (lista/Sim-Não).
2. **Colunas da lista**: código, título, atividade atual, prazo, situação, solicitante, área,
   criado em, e campos (ex.: valor, urgência).
3. **Rótulos curtos** da sequência de atividades no topo (ex.: "Gestor", "Diretoria").
4. Todos veem todos os registros, ou cada um vê os seus e os que aguardam por ele?
5. **Apresentação**: lista (tabela) ou **catálogo** (um card por registro, com indicadores — bom para
   atas, contratos, itens com saldo)? No catálogo, quais **cards** (nome, cálculo, formato, comparar
   com qual, se aparece no card da lista)? Ex.: Valor total = Σ Qtd × Valor; Saldo = Σ Atual × Valor
   (se vazia, usar Qtd), comparado ao Valor total; % disponível = Saldo ÷ Total; Fim da vigência.
6. Os registros têm **revisão** (Rev.00A, Rev.00, Rev.01A…)? Em que pontos do fluxo a revisão fecha,
   abre nova ou sobe sub-revisão? (vira eventos de revisão no fluxo + coluna Revisão na lista)

**Porta:** visões, colunas, rótulos, apresentação (e cards) e revisão definidos.

---

## Fase 7 — Extras (responda sim/não para cada)

1. **Anexos**: em quais atividades é possível incluir/alterar arquivos? Em alguma é **obrigatório**?
2. **Notificações** (e-mail/Teams): quem recebe, em qual atividade, ao começar ou ao concluir
   (e só para certos botões, ex.: Reprovar)?
3. **Script** (consulta a banco/API que preenche campos, ex.: CEP; ou que **preenche/atualiza uma
   tabela**, ex.: checklist padrão ao iniciar, saldo por item depois de cada adesão) em algum ponto?
4. **Assinatura digital** (Clicksign) de algum anexo? Quem assina?
5. **Subprocesso**: o registro gera registros em **outro ambiente** (ex.: uma NC por linha do
   checklist; um Plano de ação por linha do 5W2H)? Qual ambiente (já existe ou criamos junto?), qual
   tabela, qual filtro, quem é o responsável de cada linha, quais valores levar (só leitura no
   filho?), se espera todos terminarem e quais valores **voltam** para a linha do pai.

**Porta:** cada extra decidido.

---

Depois da Fase 7: **resumo final** (SKILL.md) → "Posso gerar o pacote com isso?" → gerar.
