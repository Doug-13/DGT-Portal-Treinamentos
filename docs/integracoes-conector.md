# Conector das Integrações (entradas e saídas sem código)

A tela **Integrações** (menu do usuário › Integrações, só Administrador) cadastra os sistemas externos
e, em cada um, as **regras do conector**: o que entra no portal e o que sai dele.
Uma integração nova é **configuração**, não código.

## 0. Tela Integrações

| Parte | O que faz |
|---|---|
| **Lista** | Todas as integrações (ativas e desativadas) com o estado: endereço, segredo (só o final), entradas e saídas, regras com erro. |
| **+ Nova integração** | Nome (`MAIÚSCULAS-E-HÍFEN`), descrição, endereço, ambiente e um **modelo**: *Dynamics 365 / Dataverse* (Entra ID, entrada + saída de situação), *Sistema com API e chave* (cabeçalho, saída na conclusão), *Só recebe pacotes* ou *Só endereço e segredo* (plugin dedicado, como o CIGAM-BOM). As regras do modelo abrem como rascunho para completar. |
| **Dados** | Descrição, endereço (`{url}`) e ambiente. **Desativar/Reativar**: desativada, as entradas esperam na fila e as saídas não disparam; nada é apagado. |
| **Segredo** | Substituir e remover (coluna protegida). O segredo nunca volta para a tela. |
| **Regras do conector** | Editor **visual** (autenticação, link do portal, entradas e saídas com ambientes e áreas em listas, eventos, de/para e corpo com marcadores) e **JSON** (o mesmo conteúdo, para copiar entre ambientes). Validado na tela e de novo no servidor; registra quem e quando alterou. |
| **Monitoramento** | Recebimentos (com *Reprocessar*) e falhas de envio. |
| **Verificar configuração** | Confere endereço, segredo e regras. Com Entra ID, pede um token novo ao Entra ID: diz se o aplicativo foi aceito **sem chamar o sistema de fora**. |

Tudo que grava passa pela Custom API `dgt_GerenciarIntegracao` (ações `criar`, `salvarDados`,
`salvarEndereco`, `salvarSegredo`, `salvarConfiguracao`, `verificar`, `removerSegredo`, `desativar`,
`reativar`). Integrações nunca são apagadas.

| Parte | O que faz | Onde roda |
|---|---|---|
| **Entrada** | Um sistema de fora grava um pacote em *Recebimento de integração* (`dgt_integracaoentrada`); o portal cria o registro no ambiente indicado, com o fluxo iniciado e os campos preenchidos. | Navegador de quem tem o ambiente liberado (a cada 5 min com o portal aberto) + Custom API `dgt_ProcessarEntradaIntegracao` (SYSTEM) |
| **Saída** | Quando um registro do ambiente indicado **começa**, **muda de etapa**, **conclui** ou é **cancelado**, o portal chama o sistema de fora. | Plugin `IntegracaoSaidaPlugin` (assíncrono) |
| **Script do fluxo** | A tarefa *Executar script* de um ambiente libera integrações e chama `DGT.integracao('NOME', dados)`; o servidor envia com o endereço e o segredo da integração e devolve a resposta ao script (ver `docs/scripts.md`). | Custom API `dgt_ChamarIntegracao` (síncrona) |
| **Link direto** | `<página do portal>?ambiente=<chave>&registro=<id>` abre o registro. | Portal |

Nada é apagado: cada recebimento guarda o resultado (registro criado ou erro). As falhas de envio vão
para a tabela que já existe **Erro de Automação** (`dgt_erroautomacao`, fluxo `Integração <nome>`), com
situação da tratativa; o envio que deu certo aparece no sistema de destino. Os dois aparecem na tela Integrações.

Tabela nova: só **Recebimento de integração**. Por que não reaproveitar outra: `dgt_cigamsincronizacao` é
específica do CIGAM (colunas de preços, processada pelo fluxo do CIGAM) e o aplicativo de fora não pode ter
acesso a ela; gravar direto em `dgt_ambienteregistro` obrigaria o sistema de fora a conhecer ids internos
(ambiente, área, usuários), a ler cadastros do portal e a ter permissão em todos os ambientes.

## 1. Regras do conector

```json
{
  "autenticacao": { "tipo": "entraId", "tenantId": "<GUID>", "clientId": "<GUID>", "recurso": "https://orgxxxx.crm3.dynamics.com" },
  "linkPortal": "https://<empresa>.sharepoint.com/sites/<site>/SitePages/<pagina>.aspx",
  "entradas": [
    {
      "chave": "proposta-tecnica",
      "ambiente": "<chave do ambiente>",
      "area": "ARQ",
      "titulo": "{oportunidade} — {cliente}",
      "descricao": "Aberta pelo CRM (oportunidade {numeroCrm}).",
      "solicitante": { "campoEmail": "executivoEmail", "padrao": "" },
      "camposUsuario": ["executivoVendas"],
      "campos": { "*": "*" },
      "duplicado": "ignorar"
    }
  ],
  "saidas": [
    {
      "chave": "situacao-proposta",
      "ambiente": "<chave do ambiente>",
      "eventos": ["inicio", "etapa", "concluido", "cancelado"],
      "metodo": "PATCH",
      "url": "{url}/api/data/v9.2/opportunities({campo:idOportunidadeCrm})",
      "corpo": {
        "dgt_portalregistroid": "{registroId}",
        "dgt_portalcodigo": "{codigo}",
        "dgt_portalsituacao": "{situacao}",
        "dgt_portaletapa": "{etapaAtual}",
        "dgt_portallink": "{link}",
        "dgt_portalatualizadoem": "{agora}"
      }
    }
  ]
}
```

**Entradas**

| Campo | Regra |
|---|---|
| `chave` | Igual a `dgt_rota` gravado pelo sistema de fora. Minúsculas, números e hífen. |
| `ambiente` | Chave do ambiente de destino (`dgt_ambiente.dgt_chave`). |
| `area` | Sigla da área do registro ("Gestor da área" no fluxo). |
| `titulo`, `descricao` | Modelos com `{chave}` dos dados recebidos. |
| `solicitante` | Quem abre o registro ("Autor da revisão"): e-mail do campo `campoEmail` → `padrao` → quem processou. Precisa estar em `dgt_usuario`. |
| `camposUsuario` | Campos do tipo **Usuário** que chegam como e-mail; viram a pessoa da plataforma. |
| `campos` | De/para `chaveRecebida → chaveNoPortal`. `{ "*": "*" }` leva todas as chaves iguais aos metadados do fluxo; `"chave": ""` não leva. |
| `duplicado` | `ignorar` (padrão): mesmo `dgt_idexterno` com registro em andamento ou concluído não cria outro. `criar`: sempre cria. |

**Entrada do tipo "avançar"** (`"acao": "avancar"`): em vez de abrir um registro, conclui a **etapa de espera**
de um registro que já existe — é como o sistema de fora "aperta o botão" de uma etapa *Aguardando …*.

```json
{ "chave": "deip-enviada", "acao": "avancar", "ambiente": "proposta-tecnica",
  "buscarPor": "idOportunidadeCrm", "etapa": "aguardaDeip", "botao": "liberadoCrm",
  "campos": { "deip": "deip", "deipSituacao": "deipSituacao", "tiposProjetoDeip": "tiposProjetoDeip", "escopo": "escopo" } }
```

| Campo | Regra |
|---|---|
| `buscarPor` | Campo do registro que guarda o id de origem (o `dgt_idexterno` do recebimento), **ou** `registroPortal` (id do registro no portal) / `codigoPortal` (código, ex.: `PT-2026-0001`), usados pelo fluxo genérico de retorno (`docs/retorno-integracoes.md`). |
| `etapa` | **Nome** da etapa de espera, como aparece no editor do fluxo (ou o id interno). Registro em outra etapa → recebimento **ignorado**, com o motivo. |
| `botao` | **Texto** do botão da etapa de espera, como aparece no editor (ou a chave, ex.: `liberadoCrm`). O histórico mostra *"… (integração CRM-DYNAMICS)"*. |
| `campos` | Valores gravados no registro (mesmo de campos que não são da etapa). |

Quem processa não precisa ser responsável pela etapa; no servidor, `ValidarAcaoAdministrativaRegistroPlugin` só aceita o avanço
se o recebimento citado estiver reservado e o id de origem dele estiver nos valores do registro. O botão da etapa de espera
continua disponível para o responsável (ex.: Gestor) liberar à mão, se o aviso não chegar.

Valores recebidos: data e hora viram `AAAA-MM-DD`; `true/false` viram `sim/nao`; listas viram texto separado por vírgula.

**Saídas**

| Campo | Regra |
|---|---|
| `ambiente` | Registros deste ambiente disparam a saída. |
| `eventos` | `inicio` (entrou na 1ª etapa), `etapa`, `concluido`, `cancelado`. |
| `metodo` | `PATCH`, `POST` ou `PUT`. Em endereços `/api/data/` (Dataverse), `PATCH` vai com `If-Match: *`: só atualiza, nunca cria. |
| `url` | `https://...` ou `{url}` (endereço salvo na integração). Sem `?`. Se um `{campo:x}` da URL estiver vazio, a saída **não** dispara — é como o portal sabe que o registro não veio daquele sistema. |
| `corpo` | Campo do sistema de fora → marcador. |

Marcadores: `{campo:x.y}` (propriedade de um campo JSON, ex.: `{campo:arquivoDiagnosticoTecnico.url}` = link do arquivo), `{pastaAnexos}` (pasta de anexos do registro no SharePoint, precisa de `linkPortal`), `{codigo}`, `{titulo}`, `{situacao}` (Em andamento / Concluído / Cancelado), `{situacaoChave}`,
`{etapaAtual}`, `{evento}`, `{agora}` (UTC ISO), `{link}` (precisa de `linkPortal`), `{registroId}`,
`{url}`, `{ambiente}` e `{campo:<chave>}` (metadado do registro).

**Autenticação:** `entraId` (aplicativo registrado; segredo = *client secret*), `cabecalho` (o segredo vai
no cabeçalho `cabecalho`, ex.: `x-api-key`) ou `nenhuma`. **O segredo nunca vai nas regras**: a tela e o
servidor recusam chaves como `segredo`, `senha`, `secret`, `token`, `apiKey` (fora de `corpo` e `campos`,
onde são nomes de campos do sistema de fora) e qualquer token colado. Ele fica na aba *Segredo*, coluna
protegida que só os plugins leem. Nem o segredo nem o token vão
para log, mensagem, URL ou registro de envio.

## 2. Como o sistema de fora envia (entrada)

Grava uma linha em **Recebimentos de integração** (`dgt_integracaoentradas`) com:

| Coluna | Valor |
|---|---|
| `dgt_name` | Texto livre (aparece nas listas). |
| `dgt_integracao` | Nome da integração (ex.: `CRM-DYNAMICS`). |
| `dgt_rota` | Chave da entrada (ex.: `proposta-tecnica`). |
| `dgt_idexterno` | Identificador no sistema de origem (ex.: id da oportunidade). |
| `dgt_payloadjson` | `{ "chaveDoCampo": valor, ... }` — as chaves dos metadados do fluxo. |
| `dgt_situacao` | `pendente` (ou vazio). |

O usuário de aplicativo do sistema de fora recebe só o perfil **DGT - Integração (aplicativo)**
(Criar/Ler/Gravar em recebimentos). Ele não vê nenhuma outra tabela do portal.

Processamento: a Custom API reserva cada recebimento para uma sessão (concorrência otimista; reserva
abandonada volta para a fila em 15 min), para depois de 5 tentativas e marca *erro* com o motivo.
**Reprocessar** (tela Integrações) devolve um erro para a fila.

> Como nos ambientes, quem pode agir é verificado no navegador; a proteção dos dados é a das
> Security Roles. A Custom API devolve só a regra da entrada (nunca a autenticação ou o segredo).

## 3. Implantação

1. **Dataverse do portal:**
   `scripts\dataverse\criar-integracoes-conector.ps1 -UrlAmbiente <url> -Solucao <solução> -UrlCrm <url do CRM> -ClientIdAplicativo <GUID>`
   (cria colunas, tabelas, Custom API, perfil, usuário de aplicativo e a linha CRM-DYNAMICS).
2. **Plugins:** `dotnet build -c Release`, atualize o assembly e registre:

   | Plugin | Mensagem / tabela | Estágio · modo | Imagens |
   |---|---|---|---|
   | `ProcessarEntradaIntegracaoPlugin` | `dgt_ProcessarEntradaIntegracao` | PostOperation · Síncrono | — |
   | `GerenciarIntegracaoPlugin` (já registrado) | `dgt_GerenciarIntegracao` | PostOperation · Síncrono | — (só atualizar a DLL) |
   | `IntegracaoSaidaPlugin` | Update de `dgt_ambienteregistro` (`dgt_etapaatual`, `dgt_situacao`) | PostOperation · **Assíncrono** | Pre "Pre" (`dgt_etapaatual`, `dgt_situacao`) · Post "Post" (todas) |

3. **Pacote do portal** (`npm run build`) e publicação.
4. **Integrações › CRM-DYNAMICS:** endereço do CRM, segredo do aplicativo e as regras (no modo JSON vazio,
   *Preencher com o exemplo do CRM Dynamics*; troque `tenantId`, `clientId`, `linkPortal`, `ambiente` e `area`).
   Depois, *Verificar configuração*.
5. **Administradores:** Ler e Gravar em *Recebimento de integração* (Organização) e Ler em *Erro de Automação*.

## 4. CRM Dynamics (Proposta Técnica)

Lado do CRM (scripts do projeto CRM, Fase 23):

- Oportunidade com **Nº da oportunidade** automático (`OPO-AAAA-0001`) e a seção **Proposta Técnica — Portal DGT**
  (situação, etapa, código, link e o botão *Enviar para a Proposta Técnica*).
- Ao entrar em **Diagnóstico técnico**, o formulário monta o pacote com os 29 campos do processo
  `AMB-PROPOSTA-TECNICA` e o fluxo *DGT - Enviar oportunidade ao Portal* grava o recebimento aqui.
- A saída `situacao-proposta` devolve a situação à oportunidade; a oportunidade só sai de
  Diagnóstico técnico com a Proposta **Concluída** (Gestor pode liberar).
- No subprocesso *Criar BOM*, leve também o campo `idOportunidadeCrm` para o registro filho (*Criar no
  filho*) se quiser uma saída com a situação do B.O.M. (outra saída, `ambiente` = o do B.O.M.).

Um único **aplicativo registrado no Entra ID** atende aos dois lados: usuário de aplicativo nos dois
ambientes, segredo em Integrações › CRM-DYNAMICS (saída) e na conexão do fluxo do CRM (entrada).

## 5. Nova integração (passo a passo)

1. *+ Nova integração* → nome, descrição, endereço e modelo → *Criar integração*.
2. *Segredo*: cole o client secret ou a chave da API (nunca por e-mail ou chat).
3. *Regras do conector*: complete o rascunho (ambiente, área, campos, corpo) → *Salvar regras*.
4. *Verificar configuração*.
5. Sistema de fora: usuário de aplicativo com o perfil **DGT - Integração (aplicativo)** gravando em
   Recebimentos com `dgt_integracao` = nome da integração e `dgt_rota` = chave da entrada.
6. *Monitoramento* para acompanhar os primeiros pacotes.

## Limitações desta versão

- O recebimento vira registro quando alguém com o ambiente liberado está com o portal aberto
  (a cada 5 minutos). Sem ninguém no portal, ele espera na fila.
- O arquivo final (anexos no SharePoint) não vai na saída; o link `{link}` leva ao registro.
- As saídas enviam texto (`"{marcador}"`); campos numéricos do sistema de fora recebem o número como texto.
