# Script no fluxo (caixa com engrenagem)

Uma **tarefa de sistema** que roda um script: consulta o banco (Dataverse), chama uma API
(ex.: CEP) e **preenche campos** — ou só **verifica** e bloqueia a ação.

**Desenhar:** na paleta do editor, **Script** (caixa com engrenagem) → duplo clique → o script, os
campos que ele pode preencher, os endereços de API e as fontes do Dataverse → **Testar script**.
(Ou uma tarefa de sistema comum com "O que o sistema faz" = **Executar script**.)

## Como roda

1. A etapa anterior é concluída → o fluxo **para no script**.
2. O script roda **isolado** (no navegador de quem concluiu a etapa), com até 20 s (configurável até 60).
3. Os campos devolvidos são gravados **e só então o fluxo segue** — a decisão logo depois do script já
   enxerga o que ele preencheu (ex.: `cepEncontrado = sim` → Confirmar; senão → Corrigir CEP).
4. Se o script devolver `{ erro }`, der erro ou passar do tempo, **a ação não é concluída** e nada é
   gravado; a pessoa vê a mensagem (ex.: "CNPJ já cadastrado").

Fica no histórico: *"Script: <mensagem>"* com os campos preenchidos. Funciona em documentos e ambientes.

## Contrato

O código é o **corpo de uma função assíncrona**:

```js
// entrada.valores   → campos do registro (texto)
// entrada.registro  → { codigo, titulo }      entrada.usuario → { id, nome }
const cep = (entrada.valores.cep || '').replace(/\D/g, '');
const r = await DGT.http('https://viacep.com.br/ws/' + cep + '/json/');   // { status, ok, dados, texto }
if (!r.ok || (r.dados || {}).erro) {
  return { valores: { cepEncontrado: 'nao' }, mensagem: 'CEP não encontrado' };
}
const linhas = await DGT.consultar('clientes', { dgt_cep: cep });          // fonte liberada
DGT.log(linhas.length + ' cliente(s) com este CEP');
return { valores: { logradouro: r.dados.logradouro, cepEncontrado: 'sim' }, mensagem: 'Endereço preenchido' };
// Para BLOQUEAR a ação:  return { erro: 'motivo' };
```

| Regra | Detalhe |
|---|---|
| Campos que pode preencher | só os marcados na configuração; o resto é ignorado. **Tabela**: devolva a lista de linhas (`{ itens: [{ item: 'A', quantidadeAtual: '7' }] }`) — ela substitui a tabela inteira; leia a atual com `JSON.parse(entrada.valores.itens || '[]')`. Valores viram texto (Sim/Não: `"sim"`/`"nao"`; data: `"AAAA-MM-DD"`). Nenhum marcado = script só de verificação |
| APIs | só **HTTPS** para os **endereços liberados** (e subdomínios), **sem enviar o login**. A API precisa aceitar chamadas do navegador (CORS) — ViaCEP e BrasilAPI aceitam |
| Dataverse | só **leitura**, só as **fontes liberadas** (tabela + colunas), filtro de igualdade — igual ao componente HTML |
| Isolamento | `iframe sandbox` sem `allow-same-origin`: sem acesso ao login, cookies ou portal |
| Integrações | só as **integrações liberadas** na tarefa (`DGT.integracao`, ver abaixo). Quem chama é o **servidor**, com o endereço e o segredo cadastrados em Integrações |
| Ligações | o script tem **uma** saída; para escolher caminhos, ponha uma **decisão** depois, por campo que o script preenche |

**Testar script** (no editor) roda de verdade com valores de exemplo em JSON, mostra os campos que
seriam preenchidos, o log e se bloquearia — sem gravar nada.

> **Política de scripts do SharePoint (CSP).** O SharePoint bloqueia script embutido sem o *nonce*
> da página, e o quadro isolado herda essa política. O portal lê o nonce da página e o coloca nas tags
> do quadro (`utils/nonceCsp.ts`). Sem isso, o console mostra *"Executing inline script violates ...
> script-src"* e o teste só dá **tempo limite**.

## Chamar uma integração (`DGT.integracao`)

Para sistemas que exigem **token ou senha** (ex.: webhook da MAAX, API interna), o script **não**
usa `DGT.http`: o segredo ficaria no navegador. Cadastre o sistema em **Integrações** (endereço +
**Segredo**) e libere a integração na tarefa (**Integrações liberadas**). O script só monta os dados:

```js
const resposta = await DGT.integracao('CIGAM--OPORTUNIDADE-NEW', {
  registro: entrada.registro.codigo,
  cliente: entrada.valores.cliente,
  oportunidade: entrada.valores.oportunidade
}, { metodo: 'POST', caminho: '' });          // opcional: PUT/PATCH/GET e um caminho após o endereço
// resposta = { ok, status, dados, texto, mensagem }
if (!resposta.ok) { return { erro: resposta.mensagem }; }
return { valores: { cigamOportunidade: String((resposta.dados || {}).oportunidade || '') } };
```

| Regra | Detalhe |
|---|---|
| Quem chama | a Custom API **`dgt_ChamarIntegracao`** (plugin `ChamarIntegracaoPlugin`), no servidor. O segredo nunca vai para o navegador, log, mensagem ou URL |
| Liberação | o servidor confere que **a tarefa do fluxo deste registro** (versão gravada no registro ou a publicada) libera a integração, e lê o registro com o usuário que agiu |
| Autenticação | a das **regras do conector** da integração (`cabecalho`, `entraId` ou `nenhuma`); sem regras, o segredo vai no cabeçalho **`x-webhook-token`** (padrão dos webhooks da MAAX) |
| Repetição | **não** repete sozinho (repetir poderia duplicar no sistema de fora). Tempo máximo: 30 s |
| Histórico | sucesso em *Recebimentos* da integração (rota `script`); falha em *Erro de Automação* (aparece em Integrações › Monitoramento) |
| Onde funciona | **ambientes**. No **Testar script** do editor, nada é enviado: volta `{ ok: true, simulado: true }` e o log mostra os dados |

Instalação (uma vez): `dotnet build -c Release` na pasta `server\DGT.Treinamentos.Plugins` e
`scripts\dataverse\instalar-chamar-integracao.ps1`.

## No pacote JSON

```json
{ "id": "buscarCep", "tipo": "tarefaSistema", "nome": "Script: buscar CEP", "acaoSistema": "executarScript",
  "script": { "codigo": "...", "camposSaida": ["logradouro", "cidade", "uf", "cepEncontrado"],
              "hostsPermitidos": ["viacep.com.br"], "tempoLimiteSegundos": 20 } }
```

Com integração: `"integracoes": ["CIGAM--OPORTUNIDADE-NEW"]` dentro de `script`.
