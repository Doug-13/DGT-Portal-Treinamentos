# Retorno de integrações (Power Automate)

Para sistemas que trabalham de forma **assíncrona** (recebem os dados, respondem "recebido" e só
depois terminam — ex.: automações da MAAX), o resultado volta ao portal por **um único fluxo** do
Power Automate, reaproveitado por todos os ambientes:

```
Sistema de fora ──POST──▶ "DGT – Retorno de integrações" ──▶ Recebimentos de integração
                          (Power Automate, gatilho HTTP)       (dgt_integracaoentrada, pendente)
                                                                         │
                                       regra de ENTRADA da integração ◀──┘
                                       (Integrações › Regras do conector)
                                         "avancar": grava campos e conclui a etapa de espera
                                         "criar":   abre um registro novo no ambiente
```

O fluxo **não muda nunca**. Para cada uso novo, configure só: a **regra de entrada** na integração,
a **etapa de espera** no fluxo do ambiente e o que o sistema de fora envia.

## 1. Criar o fluxo (uma vez)

```powershell
cd C:\DGT\DGT-Portal-Treinamentos\portal-treinamentos\integracao-crm\power-automate
.\criar-fluxo-retorno-integracoes.ps1 -Simular
.\criar-fluxo-retorno-integracoes.ps1
```

Depois, no navegador:
1. **make.powerautomate.com › Soluções › DGT Portal de Conhecimento e Treinamentos › Referências de
   conexão › `dgt_RetornoIntegracoesDataverse`** › escolha (ou crie) a conexão do Dataverse. Use uma
   conta de serviço com permissão de **criar** em *Recebimentos de integração* e **ler** em
   *Configurações de integração*.
2. **Fluxos em nuvem › DGT – Retorno de integrações › Ativar**.
3. Abra o fluxo › gatilho **Retorno_recebido** › copie a **URL HTTP POST**.

> **A URL vale como senha.** Guarde-a só como credencial no sistema de fora. Nunca por e-mail, chat
> ou código. Se vazar, exclua e recrie o gatilho (a URL muda).

**Sem o script** (montar à mão): gatilho *Quando uma solicitação HTTP é recebida* (POST, esquema
abaixo) → *Dataverse › Listar linhas* em *Configurações de integração* com
`dgt_name eq '<integracao>' and statecode eq 0` → se houver linha: *Dataverse › Adicionar uma nova
linha* em *Recebimentos de integração* (Nome, Integração, Rota, Id externo, Payload JSON =
`string(dados)`, Situação = `pendente`) → *Resposta* 202. Sem linha: *Resposta* 403.

## 2. O que o sistema de fora envia

`POST <URL do fluxo>` com `Content-Type: application/json`:

```json
{
  "integracao": "CIGAM--OPORTUNIDADE-NEW",
  "rota": "oportunidade-criada",
  "idExterno": "<o id que o portal mandou na ida>",
  "dados": { "cigamOportunidade": "12345" }
}
```

| Campo | Regra |
|---|---|
| `integracao` | Nome cadastrado e **ativo** em Integrações. Outro nome → **403**. |
| `rota` | Chave da regra de entrada da integração (minúsculas e hífen). |
| `idExterno` | Identifica o registro (até 200 caracteres). Com `buscarPor = registroPortal`, é o **id do registro** que o portal mandou na ida. |
| `dados` | Valores a gravar (chaves dos metadados do fluxo, ou de/para na regra). |

Respostas: **202** `{ ok, recebimento }` (gravado), **400** (faltou campo), **403** (integração
desconhecida ou desativada), **500** (falha ao gravar: tente de novo).

## 3. Regra de entrada "avançar"

Em **Integrações › (integração) › Regras do conector**:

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

`buscarPor`: a chave de um campo do formulário (ex.: `idOportunidadeCrm`) **ou** `registroPortal`
(id do registro no portal) / `codigoPortal` (código, ex.: `PT-2026-0001`).

`etapa` e `botao`: o **nome da etapa** e o **texto do botão** como aparecem no editor do fluxo (sem
diferenciar maiúsculas e acentos), ou o id/chave interno. Se renomear a etapa ou o botão no editor,
ajuste a regra.

O portal processa os recebimentos pendentes **a cada 5 minutos**, no navegador de quem está com o
ambiente aberto (ou ao abrir o portal). Só avança se o registro estiver **na etapa de espera**
indicada; retorno atrasado, repetido ou de outro registro é **ignorado**, com o motivo em
*Integrações › Monitoramento*. No servidor, o avanço só é aceito se o recebimento estiver reservado
e o id de origem for o do registro (ou um valor gravado nele).

## 4. Exemplo completo: oportunidade no CIGAM pelo webhook da MAAX

Ver `docs/exemplos/retorno-oportunidade-cigam.md`.
