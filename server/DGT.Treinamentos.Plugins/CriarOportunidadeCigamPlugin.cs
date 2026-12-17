using System;
using System.Linq;
using System.Net.Http;
using System.Text;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // CUSTOM API dgt_CriarOportunidadeCigam  →  API do CIGAM (oficial)
    //
    // O portal chama (tarefa nativa "Criar oportunidade no CIGAM", logo
    // depois da aprovação da DEIP) com:
    //   PayloadJson = { "registroId": "<dgt_ambienteregistro>",
    //                   "situacao": "EA", "unidadeNegocio": "001",
    //                   "eventoGerador": "LEAD", "usuario": "<login CIGAM>" }
    //
    // Os dados da oportunidade NÃO vêm do navegador: são lidos dos valores
    // gravados do registro (vindos do CRM). Resposta:
    //   ResultadoJson = { ok, codigo, jaExistia, mensagem }
    //
    // CONFIGURAÇÃO: Integrações › CIGAM-OPORTUNIDADE no portal. Dois modos,
    // escolhidos pelo endereço:
    //  (a) MAAX (recomendado): Endereço = webhook da automação em bots.maaxhub
    //      (https://api-bots.maaxhub.com.br/api/automation/webhook/<id>);
    //      Segredo = token do webhook (vai só no cabeçalho x-webhook-token).
    //      A automação chama a ferramenta cigam.standard.criar-oportunidade com
    //      o corpo recebido (OportunidadeDTO + registroId) e devolve o resultado
    //      (o número da oportunidade) na mesma chamada.
    //  (b) API direta: Endereço = https://dgtportaishml.cigam.cloud/api/api;
    //      Segredo = senha do usuário de integração; "usuario" vem da tarefa.
    // Senha, hash e token NUNCA vão para log, mensagem, URL ou registro.
    //
    // NÃO DUPLICA: cada criação fica em Recebimentos de integração
    // (dgt_integracaoentrada, integração CIGAM-OPORTUNIDADE, situação
    // processado, id externo = registro). Se o fluxo for refeito (ex.: a
    // gravação da aprovação falhou depois de criar), devolve o mesmo número.
    //
    // REGISTRO: Message dgt_CriarOportunidadeCigam · PostOperation · Synchronous
    // ================================================================
    public sealed class CriarOportunidadeCigamPlugin : IPlugin
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };

        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var tracing = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            var fabrica = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var servico = fabrica.CreateOrganizationService(context.InitiatingUserId);
            var sistema = fabrica.CreateOrganizationService(null);

            JObject entrada;
            try
            {
                entrada = JObject.Parse(context.InputParameters.Contains("PayloadJson") ? (string)context.InputParameters["PayloadJson"] ?? "{}" : "{}");
            }
            catch (JsonException)
            {
                throw new InvalidPluginExecutionException("PayloadJson inválido.");
            }

            Guid registroId;
            if (!Guid.TryParse((string)entrada["registroId"], out registroId))
            {
                throw new InvalidPluginExecutionException("Informe o registroId.");
            }
            var usuario = ((string)entrada["usuario"] ?? string.Empty).Trim();

            var config = IntegracaoComum.Ler(sistema, OportunidadeCigam.Integracao, tracing);
            if (config.Id == Guid.Empty || IntegracaoComum.ValidarUrl(config.Url).Length > 0)
            {
                throw new InvalidPluginExecutionException("Configure Integrações › CIGAM-OPORTUNIDADE no portal: o endereço do webhook da automação MAAX (ou da API do CIGAM) e o segredo.");
            }
            var viaMaax = OportunidadeCigam.EhWebhookMaax(config.Url);
            if (config.Segredo.Length == 0)
            {
                throw new InvalidPluginExecutionException(viaMaax
                    ? "Integrações › CIGAM-OPORTUNIDADE está sem o token do webhook da MAAX."
                    : "Integrações › CIGAM-OPORTUNIDADE está sem a senha do usuário de integração.");
            }
            if (!viaMaax && usuario.Length == 0)
            {
                throw new InvalidPluginExecutionException("Informe o usuário de integração do CIGAM na tarefa \"Criar oportunidade no CIGAM\" do fluxo.");
            }

            // Leitura com o usuário que aprovou: respeita os perfis de segurança.
            var registro = servico.Retrieve(IntegracaoConector.TabelaRegistro, registroId, new ColumnSet("dgt_codigo", "dgt_valoresjson"));
            var codigoRegistro = (registro.GetAttributeValue<string>("dgt_codigo") ?? string.Empty).Trim();
            var valores = OportunidadeCigam.LerValores(registro.GetAttributeValue<string>("dgt_valoresjson"));

            var jaGravado = OportunidadeCigam.Valor(valores, OportunidadeCigam.CampoNumero);
            var jaCriado = jaGravado.Length > 0 ? jaGravado : JaCriada(sistema, registroId);
            if (jaCriado.Length > 0)
            {
                Responder(context, true, jaCriado, true, $"Oportunidade {jaCriado} já criada no CIGAM para {codigoRegistro}; nada foi reenviado.");
                return;
            }

            var hoje = DateTime.UtcNow.AddHours(-3);
            var montagem = OportunidadeCigam.Montar(valores, new OportunidadeCigam.Parametros
            {
                Situacao = Texto(entrada, "situacao", "EA"),
                UnidadeNegocio = Texto(entrada, "unidadeNegocio", "001"),
                EventoGerador = Texto(entrada, "eventoGerador", "LEAD")
            }, hoje);
            if (montagem.Erros.Count > 0)
            {
                throw new InvalidPluginExecutionException("Não foi possível criar a oportunidade no CIGAM: " + string.Join(" ", montagem.Erros));
            }

            int status;
            string resposta;
            if (viaMaax)
            {
                var corpoMaax = (JObject)montagem.Corpo.DeepClone();
                corpoMaax["registroId"] = registroId.ToString();
                corpoMaax["codigoRegistro"] = codigoRegistro;
                corpoMaax["origem"] = "portal-dgt";
                Postar(config.Url, null, corpoMaax, out status, out resposta, config.Segredo);
                var codigoMaax = OportunidadeCigam.CodigoNaResposta(resposta);
                tracing.Trace("Webhook MAAX criar-oportunidade ({0}): HTTP {1}, código {2}.", codigoRegistro, status, codigoMaax.Length > 0 ? codigoMaax : "-");
                if (status < 200 || status >= 300 || OportunidadeCigam.FalhaExplicita(resposta) || codigoMaax.Length == 0)
                {
                    throw new InvalidPluginExecutionException(MensagemMaax(status, resposta, codigoMaax.Length == 0 && status >= 200 && status < 300));
                }
                Registrar(sistema, registroId, codigoRegistro, corpoMaax, IntegracaoConector.Processado, codigoMaax,
                    $"Oportunidade {codigoMaax} criada no CIGAM pela automação MAAX ({config.Ambiente}).");
                Responder(context, true, codigoMaax, false, $"Oportunidade {codigoMaax} criada no CIGAM ({(config.Ambiente.Length > 0 ? config.Ambiente : "via MAAX")}).");
                return;
            }

            var baseUrl = config.Url.TrimEnd('/');

            // 1. Login (senha só no corpo; nunca em log ou mensagem).
            Postar(baseUrl + "/genericos/ge/Login/Autenticar", null,
                new JObject { ["NomeUsuario"] = usuario, ["Senha"] = config.Segredo }, out status, out resposta);
            var hash = OportunidadeCigam.Hash(resposta);
            if (status < 200 || status >= 300 || hash.Length == 0)
            {
                tracing.Trace("CIGAM login: HTTP {0}.", status);
                throw new InvalidPluginExecutionException(MensagemErro("login no CIGAM recusado", status, resposta)
                    + " Confira o usuário da tarefa e a senha em Integrações › CIGAM-OPORTUNIDADE.");
            }

            // 2. Criação.
            Postar(baseUrl + "/comercial/ve/Oportunidade/Criar", hash, montagem.Corpo, out status, out resposta);
            var codigo = OportunidadeCigam.CodigoCriado(resposta);
            tracing.Trace("CIGAM Oportunidade/Criar ({0}): HTTP {1}, código {2}.", codigoRegistro, status, codigo.Length > 0 ? codigo : "-");
            if (status < 200 || status >= 300 || !OportunidadeCigam.Sucesso(resposta) || codigo.Length == 0)
            {
                // (Nada é registrado: a exceção desfaz a transação do Dataverse.)
                throw new InvalidPluginExecutionException(MensagemErro("o CIGAM não criou a oportunidade", status, resposta));
            }

            Registrar(sistema, registroId, codigoRegistro, montagem.Corpo, IntegracaoConector.Processado, codigo,
                $"Oportunidade {codigo} criada no CIGAM ({config.Ambiente}).");
            Responder(context, true, codigo, false, $"Oportunidade {codigo} criada no CIGAM ({(config.Ambiente.Length > 0 ? config.Ambiente : "ambiente da integração")}).");
        }

        private static string Texto(JObject entrada, string chave, string padrao)
        {
            var v = ((string)entrada[chave] ?? string.Empty).Trim();
            return v.Length > 0 ? v : padrao;
        }

        private static void Responder(IPluginExecutionContext context, bool ok, string codigo, bool jaExistia, string mensagem)
        {
            context.OutputParameters["ResultadoJson"] = new JObject
            {
                ["ok"] = ok,
                ["codigo"] = codigo,
                ["jaExistia"] = jaExistia,
                ["mensagem"] = mensagem
            }.ToString(Formatting.None);
        }

        private static string JaCriada(IOrganizationService sistema, Guid registroId)
        {
            var consulta = new QueryExpression(IntegracaoConector.TabelaEntrada)
            {
                ColumnSet = new ColumnSet("dgt_registrocodigo"),
                TopCount = 1
            };
            consulta.Criteria.AddCondition("dgt_integracao", ConditionOperator.Equal, OportunidadeCigam.Integracao);
            consulta.Criteria.AddCondition("dgt_idexterno", ConditionOperator.Equal, registroId.ToString());
            consulta.Criteria.AddCondition("dgt_situacao", ConditionOperator.Equal, IntegracaoConector.Processado);
            var achado = sistema.RetrieveMultiple(consulta).Entities.FirstOrDefault();
            return achado == null ? string.Empty : (achado.GetAttributeValue<string>("dgt_registrocodigo") ?? string.Empty).Trim();
        }

        // Histórico em Recebimentos de integração (situação final: não entra na fila).
        private static void Registrar(IOrganizationService sistema, Guid registroId, string codigoRegistro, JObject corpo, string situacao, string codigoCigam, string mensagem)
        {
            var linha = new Entity(IntegracaoConector.TabelaEntrada)
            {
                ["dgt_name"] = IntegracaoConector.Truncar($"{OportunidadeCigam.Integracao} · {codigoRegistro}", 200),
                ["dgt_integracao"] = OportunidadeCigam.Integracao,
                ["dgt_rota"] = OportunidadeCigam.Rota,
                ["dgt_idexterno"] = registroId.ToString(),
                ["dgt_payloadjson"] = corpo.ToString(Formatting.None),
                ["dgt_situacao"] = situacao,
                ["dgt_mensagem"] = IntegracaoConector.Truncar(mensagem, 4000),
                ["dgt_registroid"] = registroId.ToString(),
                ["dgt_registrocodigo"] = codigoCigam,
                ["dgt_processadoem"] = DateTime.UtcNow
            };
            sistema.Create(linha);
        }

        private static string MensagemMaax(int status, string resposta, bool semNumero)
        {
            var texto = OportunidadeCigam.MensagensWebhook(resposta);
            switch (status)
            {
                case 0: return "Sem resposta do webhook da MAAX (tempo esgotado ou falha de rede). A oportunidade pode ter sido criada: confira no CIGAM antes de aprovar de novo.";
                case 401:
                case 403: return "Token do webhook recusado pela MAAX: confira o Segredo em Integrações › CIGAM-OPORTUNIDADE.";
                case 404: return "Endereço do webhook errado ou automação desativada na MAAX (Integrações › CIGAM-OPORTUNIDADE).";
            }
            if (semNumero)
            {
                return "A automação MAAX respondeu sem o número da oportunidade" + (texto.Length > 0 ? ": " + texto : ".")
                    + " Ajuste a automação para devolver o resultado da ferramenta cigam.standard.criar-oportunidade (ex.: { \"codigoOportunidade\": 4150 }) e confira no CIGAM se ela foi criada antes de aprovar de novo.";
            }
            return $"O CIGAM não criou a oportunidade (via MAAX, HTTP {status}){(texto.Length > 0 ? ": " + texto : ".")}";
        }

        private static string MensagemErro(string inicio, int status, string resposta)
        {
            var textos = OportunidadeCigam.Mensagens(resposta);
            if (status == 0) { return $"{inicio}: sem resposta do CIGAM (tempo esgotado ou falha de rede)."; }
            return $"{inicio} (HTTP {status}){(textos.Length > 0 ? ": " + textos : ".")}";
        }

        // Sem repetição automática (criar duas vezes duplicaria a oportunidade).
        private static void Postar(string url, string hash, JObject corpo, out int status, out string conteudo, string tokenWebhook = null)
        {
            status = 0;
            conteudo = string.Empty;
            try
            {
                using (var requisicao = new HttpRequestMessage(HttpMethod.Post, url))
                {
                    if (!string.IsNullOrEmpty(hash))
                    {
                        requisicao.Headers.TryAddWithoutValidation("Authorization", "Bearer " + hash);
                    }
                    if (!string.IsNullOrEmpty(tokenWebhook))
                    {
                        requisicao.Headers.TryAddWithoutValidation("x-webhook-token", tokenWebhook);
                    }
                    requisicao.Headers.TryAddWithoutValidation("Accept", "application/json");
                    requisicao.Content = new StringContent(corpo.ToString(Formatting.None), Encoding.UTF8, "application/json");
                    using (var resposta = Http.SendAsync(requisicao).GetAwaiter().GetResult())
                    {
                        status = (int)resposta.StatusCode;
                        conteudo = resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult() ?? string.Empty;
                    }
                }
            }
            catch (Exception ex)
            {
                conteudo = ex.GetType().Name;
            }
        }
    }
}
