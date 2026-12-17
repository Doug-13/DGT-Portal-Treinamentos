# Oportunidade no CIGAM pelo webhook da MAAX (com retorno)

```
Avaliação da DEIP ─Aprovar─▶ Criar oportunidade ─▶ Aguardando CIGAM ─▶ Criar B.O.M.
                             (script: envia)       (etapa de espera)
                                   │                      ▲
                                   ▼                      │ Entrada "avancar":
                             webhook MAAX ─▶ CIGAM ─▶ automação chama o fluxo
                             (responde "recebido")    "DGT – Retorno de integrações"
```

## 1. Desenho do fluxo (Processos › Proposta Técnica › nova versão)

1. Entre a tarefa **Criar oportunidade** (Script) e o subprocesso **Criar B.O.M.**, acrescente uma
   **tarefa humana** com:
   - **Nome:** `Aguardando CIGAM` (é o que a regra de entrada usa em `etapa`).
   - **Responsável:** quem libera à mão se o retorno não chegar (ex.: Gestor da área).
   - **Botão:** texto `Oportunidade criada` (é o que a regra usa em `botao`) → segue para
     **Criar B.O.M.**
   - **Metadados da atividade:** `cigamOportunidade` **Obrigatório** (para a liberação manual; o
     retorno da MAAX já preenche).
2. Ligue: Criar oportunidade → Aguardando CIGAM → Criar B.O.M.

## 2. Script da tarefa "Criar oportunidade"

Integrações liberadas: **CIGAM--OPORTUNIDADE-NEW**. Campos que pode preencher: nenhum.

```js
const v = entrada.valores;
const texto = c => String(v[c] || '').trim();

// Já tem oportunidade: não envia de novo.
if (texto('cigamOportunidade')) {
  DGT.log('Oportunidade já existe: ' + texto('cigamOportunidade'));
  return {};
}

// ---------- Validações ----------
const cliente = texto('cigamCliente');
const representante = texto('cigamRepresentante');
const contatoBruto = texto('cigamContato');           // ex.: 001329-1
const traco = contatoBruto.lastIndexOf('-');
const clienteDoContato = traco > 0 ? contatoBruto.substring(0, traco).trim() : '';
const sequencia = traco >= 0 ? contatoBruto.substring(traco + 1) : contatoBruto;
if (!cliente) return { erro: 'A Conta da oportunidade no CRM não tem o Código CIGAM.' };
if (!contatoBruto) return { erro: 'A oportunidade no CRM não tem contato com Código CIGAM.' };
if (!/^\d+$/.test(sequencia)) return { erro: 'Código CIGAM do contato inválido (ex.: 001329-1).' };
if (clienteDoContato && clienteDoContato.toUpperCase() !== cliente.toUpperCase()) {
  return { erro: 'O contato é do cliente ' + clienteDoContato + ', mas a Conta é o cliente ' + cliente + '.' };
}
if (!representante) return { erro: 'O dono da oportunidade não tem o código de representante do CIGAM.' };
if (!texto('oportunidade')) return { erro: 'A Proposta Técnica não tem o nome do projeto (oportunidade).' };

let titulo = (texto('numeroCrm') + ' ' + texto('oportunidade')).replace(/\s+/g, ' ').trim();
if (titulo.length > 60) titulo = titulo.substring(0, 60).trim();

const agora = new Date();
const hoje = agora.getFullYear() + '-' + String(agora.getMonth() + 1).padStart(2, '0') + '-' + String(agora.getDate()).padStart(2, '0');
const previsao = texto('dataPrevistaFechamento').substring(0, 10);
const temp = texto('temperatura').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const conceito = temp.indexOf('MUITO') >= 0 ? '25' : temp.startsWith('QUENT') ? '20' : temp.startsWith('MORN') ? '15' : temp.startsWith('FRI') ? '10' : '';

// ---------- Envio ----------
const corpo = {
  CodigoCliente: cliente,
  CodigoContato: String(Number(sequencia)),
  CodigoRepresentante: representante,
  Titulo: titulo,
  TituloDescricao: titulo,
  Data: hoje,
  PrevisaoVenda: /^\d{4}-\d{2}-\d{2}$/.test(previsao) && previsao >= hoje ? previsao : '',
  Conceito: conceito,
  // Para a automação devolver no retorno (idExterno):
  RegistroPortal: entrada.registro.id,
  CodigoPortal: entrada.registro.codigo
};
DGT.log('Enviando: ' + JSON.stringify(corpo));
const resposta = await DGT.integracao('CIGAM--OPORTUNIDADE-NEW', corpo);
DGT.log('HTTP ' + resposta.status + ': ' + resposta.texto);
if (!resposta.ok) {
  return { erro: resposta.mensagem || 'A MAAX recusou os dados.' };
}
return { mensagem: 'Enviado ao CIGAM; aguardando o número da oportunidade.' };
```

## 3. Regra de entrada (Integrações › CIGAM--OPORTUNIDADE-NEW › Regras do conector)

Troque `<chave do ambiente>` pela chave do ambiente da Proposta Técnica:

```json
{
  "entradas": [
    {
      "chave": "oportunidade-criada",
      "acao": "avancar",
      "ambiente": "<chave do ambiente>",
      "buscarPor": "registroPortal",
      "etapa": "Aguardando CIGAM",
      "botao": "Oportunidade criada",
      "campos": { "cigamOportunidade": "cigamOportunidade" }
    }
  ]
}
```

Sem `autenticacao` nas regras: o envio pelo script continua usando o segredo no cabeçalho
`x-webhook-token`.

## 4. Na automação da MAAX (último passo, depois de criar no CIGAM)

Passo **HTTP Request**:
- **Método:** `POST`
- **URL:** a do fluxo *DGT – Retorno de integrações* (guardada como credencial na MAAX)
- **Cabeçalho:** `Content-Type: application/json`
- **Corpo** (os nomes entre `{{ }}` seguem o editor da MAAX):

```json
{
  "integracao": "CIGAM--OPORTUNIDADE-NEW",
  "rota": "oportunidade-criada",
  "idExterno": "{{ RegistroPortal recebido no webhook }}",
  "dados": { "cigamOportunidade": "{{ código devolvido pelo CIGAM }}" }
}
```

Resposta esperada: **202** `{ "ok": true, ... }`.

## 5. Teste

1. Registro de teste em Homologação → concluir **Avaliação da DEIP**.
2. O fluxo passa por *Criar oportunidade* (histórico: "Enviado ao CIGAM; aguardando…") e para em
   **Aguardando CIGAM**.
3. A MAAX cria no CIGAM e chama o fluxo. Em até 5 minutos (com o portal aberto), o registro mostra
   `cigamOportunidade` preenchido e segue para **Criar B.O.M.** O histórico mostra
   *"Aviso "oportunidade-criada" recebido — CIGAM--OPORTUNIDADE-NEW"*.
4. Sem retorno: o responsável informa o número à mão pelo botão da etapa de espera.

Teste do retorno sem a MAAX (PowerShell, troque a URL e o id do registro; o id aparece no histórico,
na linha *Enviando: {...}* do script, em `RegistroPortal`):

```powershell
$url = '<URL do fluxo>'
$corpo = @{ integracao = 'CIGAM--OPORTUNIDADE-NEW'; rota = 'oportunidade-criada'; idExterno = '<id do registro>'; dados = @{ cigamOportunidade = 'TESTE-1' } } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri $url -ContentType 'application/json' -Body $corpo
```
