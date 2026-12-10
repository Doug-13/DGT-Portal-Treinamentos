# Kits › Softwares (Bridgefy GO, Ela Segura e Data)

A aba **Softwares** do módulo Kits lista os itens de software da suíte Bridgefy com o código CIGAM e a situação do cadastro de cada um. A fonte é a aba Softwares da planilha "Reunião Suprimentos – LPUs, Servidores e Estações", de 10/12/2026.

- **GO:** despacho de ocorrência e o módulo **Ela Segura**, com 7 portes por faixa de população.
- **Data:** pacotes Basic, Business e Enterprise (start e mensal) e os adicionais BD04 a BD16.

## Onde ficam os dados

- **Tabela:** os itens ficam em `dgt_kititem`, a mesma tabela do catálogo de kits, com `dgt_tipo = software`. Não há tabela nem coluna nova.
  - `dgt_name`: nome comercial, o que aparece nas telas.
  - `dgt_codigo`: código CIGAM, sempre texto. Fica vazio quando o item ainda não tem código.
  - `dgt_chave`: `software:<solução>:<referência>`. Quando a mesma solução e referência se repetem, como nos 4 BD12, o código CIGAM entra no fim como desempate. Não existe restrição de unicidade.
  - `dgt_atributos`, um JSON com:
    - `solucao`, `modulo`, `grupo` e `referencia`;
    - `codigoLegado` e `descricaoCigam`;
    - `status` e `pendencia`;
    - `populacaoMin` e `populacaoMax`;
    - `tipoCobranca`, que é opcional.
- **Seed:** o padrão do sistema está em `src/webparts/portalTreinamentosWebPart/services/bom/catalogoSoftwares.ts`. Aparece mesmo sem nada gravado no Dataverse.
- **Importar:** o botão **Importar catálogo padrão**, que o administrador do módulo Kits já usa, grava no Dataverse os itens que ainda faltam.

## Regras

- **Sem preço:** nenhuma tela mostra preço, custo ou margem dos softwares. O valor fica no CIGAM e na planilha de precificação. Os softwares ficam fora da aba Equipamentos e itens, que tem a coluna de valor.
- **Situação:** cada item tem um destes status:
  - `ok`;
  - `aguardando_codigo`;
  - `pendente_definicao`;
  - `corrigir_descricao_cigam`.

  Todo item com status diferente de `ok` aparece com um selo, com a pendência na dica e escrita na linha. Nenhum item é escondido.
- **Item sem código:** aparece como "Aguardando código (Suprimentos)" e não pode ser escolhido em B.O.M. nem em proposta.
  - Na Seleção de kit, a opção fica bloqueada, e o montador recusa o item com erro (`softwareSelecionavel()`).
  - Qualquer fluxo novo que oferecer esses softwares deve usar a mesma função.
- **Nome na tela:** as telas mostram o nome comercial. A descrição do CIGAM aparece só no detalhe técnico, porque tem erros conhecidos (BD08, BD14 a BD16).
- **Ela Segura:**
  - **Faixas de população:** cada porte tem a faixa gravada em números, `populacaoMin` e `populacaoMax`, sendo `null` sem limite. Assim, a escolha automática do porte pelo município pode vir depois; ela ainda não existe.
  - **Implantação e mensalidade:** se os códigos forem separados (14 em vez de 7), cada porte ganha registros com `tipoCobranca` igual a `implantacao` ou `mensalidade`. A chave passa a ser, por exemplo, `software:go:porte-i:implantacao`. Desative o registro antigo do porte (`dgt_ativo = Não`): nada é apagado nem migrado.

## Seleção no B.O.M. (Seleção de kit › Softwares do projeto)

O bloco **Softwares do projeto** fica logo abaixo de "Servidores da central" e vale para o projeto inteiro, não para um ponto. Os itens entram na lista "Softwares do projeto" do B.O.M., com o código CIGAM e o nome comercial. O valor vem do CIGAM, como nos demais itens do B.O.M. A regra fica em `services/bom/softwaresBridgefyBom.ts`.

| Solução | O que se escolhe | O que entra no B.O.M. |
|---|---|---|
| Data | Pacote Basic, Business ou Enterprise | O start (BD01–BD03) e o mensal (BD01-M–BD03-M), 1 de cada |
| Data | "Cliente já tem plano ativo" | Só os adicionais |
| Data | Adicionais BD04–BD16 | A quantidade digitada (horas, usuários ou pacotes, conforme o adicional) |
| GO | Usuários do app de despacho | APP01-M × usuários |
| Ela Segura (só com o GO marcado) | Porte do município | 1 licença do porte. Bloqueado enquanto os portes não tiverem código |

- **Erros que impedem concluir a Seleção de kit:**
  - Data marcado sem pacote;
  - Ela Segura marcado sem porte;
  - item sem código ou desativado;
  - adicional que saiu do catálogo. A tela mostra a escolha antiga para zerar.

  Um BD12 gravado antes do sufixo é encontrado pelo código CIGAM da chave antiga.
- **Avisos:**
  - a pendência de cadastro de cada item escolhido (BD08, BD12, BD14–BD16, APP01-M);
  - o GO não tem licença base no catálogo.
- **Seleções antigas:** as gravadas antes do bloco continuam iguais, sem softwares Bridgefy.

## Quando Suprimentos devolver códigos ou sufixos

A atualização é **só de dados**:

1. **Catálogo já importado:** edite o registro em `dgt_kititem`. Por exemplo:
   - preencha `dgt_codigo`;
   - troque `referencia`, `status` e `pendencia` no JSON de `dgt_atributos`.

   Não troque `dgt_chave`.
2. **Catálogo ainda no padrão:** edite o seed em `catalogoSoftwares.ts`.

Depois da importação, o registro gravado vale sobre o seed. Se a referência mudar no seed depois da importação (BD12 para BD12-A), o item do seed com o mesmo código CIGAM e a mesma solução de um registro gravado não aparece em dobro.

## Pendências conhecidas (só marcadas, não resolvidas)

| Item | Pendência | Quem resolve |
|---|---|---|
| Ela Segura I–VII | Sem código; decidir se são 7 ou 14 códigos | Suprimentos + Comercial |
| APP01-M (despacho) | Existe só no CIGAM, com descrição "SAFEWAY"; validar se segue ativo e se é o item do GO | Suprimentos / Comercial |
| BD12 (4 itens) | Mesma referência; vão ganhar sufixo (BD12-A a D) | Suprimentos |
| BD08 | Descrição no CIGAM com "BRIDGEFDATA" | Suprimentos |
| BD14–BD16 | Descrição com prefixo UNE; padronizar como BRIDGEFY DATA | Suprimentos |

## Observação

A atualização de preços do CIGAM (`AtualizarValoresCigamPlugin`) pode gravar `dgt_valor` também nos softwares que têm código. Nenhuma tela do portal mostra esse valor.
