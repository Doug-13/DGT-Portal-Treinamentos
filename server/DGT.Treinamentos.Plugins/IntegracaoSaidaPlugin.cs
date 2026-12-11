using System;
using System.Collections.Generic;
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
    // SAÍDAS DO CONECTOR — o portal avisa o sistema de fora
    //
    // Quando um registro de ambiente começa o fluxo, muda de etapa,
    // conclui ou é cancelado, procura nas regras de TODAS as integrações
    // ativas (dgt_integracaoconfiguracao.dgt_configuracaojson → saidas)
    // as saídas do ambiente do registro com esse evento e chama o
    // endereço com o corpo montado pelos marcadores.
    //
    // Exemplo (CRM): PATCH {url}/api/data/v9.2/opportunities({campo:idOportunidadeCrm})
    //   { "dgt_portalsituacao": "{situacao}", "dgt_portaletapa": "{etapaAtual}", ... }
    // Registros que não vieram daquele sistema (sem o {campo:x} da URL)
    // não disparam nada.
    //
    // Autenticação (regras do conector → autenticacao):
    //   entraId    token do Entra ID com o aplicativo registrado
    //              (tenantId, clientId, recurso) + segredo protegido;
    //   cabecalho  o segredo vai no cabeçalho indicado;
    //   nenhuma.
    // O segredo e o token NUNCA vão para log, mensagem, URL ou registro.
    //
    // Falhas ficam em dgt_erroautomacao (Erro de Automação), fluxo "Integração <nome>";
    // o sucesso aparece no próprio sistema de destino (ex.: situação na oportunidade).
    //
    // REGISTRO: Update de dgt_ambienteregistro, atributos de filtro
    //   dgt_etapaatual, dgt_situacao · PostOperation · Asynchronous
    //   Pre Image "Pre": dgt_etapaatual, dgt_situacao
    //   Post Image "Post": todas as colunas
    // ================================================================
    public sealed class IntegracaoSaidaPlugin : IPlugin
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(30) };

        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var tracing = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            var fabrica = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var sistema = fabrica.CreateOrganizationService(null);

            if (context.Depth > 3 || !string.Equals(context.PrimaryEntityName, IntegracaoConector.TabelaRegistro, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }

            var pre = context.PreEntityImages.Contains("Pre") ? context.PreEntityImages["Pre"] : null;
            var pos = context.PostEntityImages.Contains("Post") ? context.PostEntityImages["Post"] : null;
            if (pos == null)
            {
                tracing.Trace("Conector: passo sem a imagem \"Post\"; nada enviado.");
                return;
            }

            var evento = IntegracaoConector.DetectarEvento(
                pre != null ? pre.GetAttributeValue<string>("dgt_etapaatual") : string.Empty,
                pos.GetAttributeValue<string>("dgt_etapaatual"),
                pre != null ? pre.GetAttributeValue<string>("dgt_situacao") : string.Empty,
                pos.GetAttributeValue<string>("dgt_situacao"));
            if (evento.Length == 0)
            {
                return;
            }

            var ambienteRef = pos.GetAttributeValue<EntityReference>("dgt_ambiente");
            if (ambienteRef == null)
            {
                return;
            }
            var colunasAmbiente = IaComum.Existe(sistema, IntegracaoConector.TabelaAmbiente, "dgt_bibliotecaanexos")
                ? new ColumnSet("dgt_chave", "dgt_bibliotecaanexos")
                : new ColumnSet("dgt_chave");
            var ambiente = sistema.Retrieve(IntegracaoConector.TabelaAmbiente, ambienteRef.Id, colunasAmbiente);
            var ambienteChave = (ambiente.GetAttributeValue<string>("dgt_chave") ?? string.Empty).Trim();
            var bibliotecaAnexos = (ambiente.GetAttributeValue<string>("dgt_bibliotecaanexos") ?? string.Empty).Trim();

            var campos = LerCampos(pos.GetAttributeValue<string>("dgt_valoresjson"));
            var situacao = pos.GetAttributeValue<string>("dgt_situacao") ?? string.Empty;

            var consulta = new QueryExpression(IntegracaoConector.TabelaConfiguracao)
            {
                ColumnSet = new ColumnSet("dgt_name", "dgt_url", "dgt_segredo", "dgt_configuracaojson")
            };
            consulta.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            consulta.Criteria.AddCondition("dgt_configuracaojson", ConditionOperator.NotNull);

            foreach (var integracao in sistema.RetrieveMultiple(consulta).Entities)
            {
                var nome = (integracao.GetAttributeValue<string>("dgt_name") ?? string.Empty).Trim();
                JObject regras;
                try
                {
                    regras = JObject.Parse(integracao.GetAttributeValue<string>("dgt_configuracaojson") ?? "{}");
                }
                catch (JsonException)
                {
                    tracing.Trace("Conector: regras inválidas na integração {0}.", nome);
                    continue;
                }

                var saidas = (regras["saidas"] as JArray ?? new JArray()).OfType<JObject>()
                    .Where(saida => string.Equals(((string)saida["ambiente"] ?? string.Empty).Trim(), ambienteChave, StringComparison.OrdinalIgnoreCase))
                    .Where(saida => IntegracaoConector.ContemEvento((saida["eventos"] as JArray ?? new JArray()).Select(item => (string)item), evento))
                    .ToList();
                if (saidas.Count == 0)
                {
                    continue;
                }

                var marcadores = new Dictionary<string, string>
                {
                    ["codigo"] = pos.GetAttributeValue<string>("dgt_codigo") ?? string.Empty,
                    ["titulo"] = pos.GetAttributeValue<string>("dgt_name") ?? string.Empty,
                    ["situacao"] = IntegracaoConector.RotuloSituacao(situacao),
                    ["situacaoChave"] = situacao,
                    ["etapaAtual"] = pos.GetAttributeValue<string>("dgt_etapaatual") ?? string.Empty,
                    ["evento"] = evento,
                    ["agora"] = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"),
                    ["link"] = IntegracaoConector.MontarLink((string)regras["linkPortal"], ambienteChave, context.PrimaryEntityId.ToString()),
                    ["registroId"] = context.PrimaryEntityId.ToString(),
                    ["url"] = (integracao.GetAttributeValue<string>("dgt_url") ?? string.Empty).Trim().TrimEnd('/'),
                    ["ambiente"] = ambienteChave,
                    ["pastaAnexos"] = IntegracaoConector.MontarPastaAnexos((string)regras["linkPortal"], bibliotecaAnexos, ambienteChave, pos.GetAttributeValue<string>("dgt_codigo"))
                };

                // {parecerEtapa:<etapa>}: lido do histórico do fluxo (estado do registro).
                var modelos = saidas.SelectMany(saida => new[] { (string)saida["url"] }
                    .Concat((saida["corpo"] as JObject ?? new JObject()).Properties().Select(item => (string)item.Value)));
                foreach (var nomeMarcador in IntegracaoConector.EtapasDeParecerUsadas(modelos))
                {
                    marcadores[nomeMarcador] = IntegracaoConector.ParecerDaEtapa(
                        pos.GetAttributeValue<string>("dgt_fluxoestado"),
                        nomeMarcador.Substring(IntegracaoConector.PrefixoParecerEtapa.Length));
                }

                if (IntegracaoConector.UsaMarcador(modelos, IntegracaoConector.MarcadorHistorico))
                {
                    marcadores[IntegracaoConector.MarcadorHistorico] = IntegracaoConector.HistoricoRecente(pos.GetAttributeValue<string>("dgt_fluxoestado"));
                }

                foreach (var saida in saidas)
                {
                    Enviar(sistema, tracing, nome, integracao.GetAttributeValue<string>("dgt_segredo") ?? string.Empty, regras["autenticacao"] as JObject, saida, evento, marcadores, campos);
                }
            }
        }

        private static Dictionary<string, string> LerCampos(string json)
        {
            var campos = new Dictionary<string, string>(StringComparer.Ordinal);
            if (string.IsNullOrWhiteSpace(json))
            {
                return campos;
            }
            try
            {
                foreach (var propriedade in JObject.Parse(json).Properties())
                {
                    campos[propriedade.Name] = propriedade.Value.Type == JTokenType.String
                        ? (string)propriedade.Value
                        : propriedade.Value.ToString(Formatting.None);
                }
            }
            catch (JsonException)
            {
                // Sem campos: só os marcadores do registro.
            }
            return campos;
        }

        private static void Enviar(
            IOrganizationService sistema, ITracingService tracing, string integracao, string segredo, JObject autenticacao,
            JObject saida, string evento, Dictionary<string, string> marcadores, Dictionary<string, string> campos)
        {
            var chaveSaida = ((string)saida["chave"] ?? string.Empty).Trim();
            var modeloUrl = ((string)saida["url"] ?? string.Empty).Trim();

            // Registro que não veio daquele sistema: nada a fazer, sem registro de envio.
            if (!IntegracaoConector.UrlCompleta(modeloUrl, campos))
            {
                return;
            }

            var url = IntegracaoConector.Substituir(modeloUrl, marcadores, campos, true);
            var metodo = ((string)saida["metodo"] ?? "PATCH").Trim().ToUpperInvariant();
            var corpo = new JObject();
            foreach (var propriedade in (saida["corpo"] as JObject ?? new JObject()).Properties())
            {
                corpo[propriedade.Name] = IntegracaoConector.Substituir((string)propriedade.Value ?? string.Empty, marcadores, campos, false);
            }

            int status = 0;
            string retorno;
            var erroUrl = IntegracaoConector.ValidarUrlFinal(url);
            if (erroUrl.Length > 0)
            {
                retorno = erroUrl;
            }
            else
            {
                string erroToken;
                var token = IntegracaoAutenticacao.Token(integracao, segredo, autenticacao, tracing, out erroToken);
                if (erroToken.Length > 0)
                {
                    retorno = erroToken;
                }
                else
                {
                    retorno = Chamar(metodo, url, corpo, autenticacao, token, segredo, out status);
                }
            }

            var ok = status >= 200 && status < 300;
            tracing.Trace("Conector: {0}/{1} evento {2} → HTTP {3}.", integracao, chaveSaida, evento, status);

            if (ok)
            {
                return;
            }

            // Falha: registrada em Erro de Automação (tabela que já existe), com o
            // fluxo "Integração <nome>" — é o que a tela Integrações lista.
            try
            {
                sistema.Create(new Entity(IntegracaoConector.TabelaErro)
                {
                    ["dgt_name"] = IntegracaoConector.Truncar("Integração " + integracao + " · " + chaveSaida + " · " + marcadores["codigo"], 200),
                    ["dgt_dataocorrencia"] = DateTime.UtcNow,
                    ["dgt_fluxo"] = IntegracaoConector.Truncar("Integração " + integracao, 100),
                    ["dgt_etapa"] = IntegracaoConector.Truncar(chaveSaida + " · " + evento, 100),
                    ["dgt_entidade"] = IntegracaoConector.TabelaRegistro,
                    ["dgt_registroid"] = marcadores["registroId"],
                    ["dgt_mensagemerro"] = IntegracaoConector.Truncar(IntegracaoConector.SemSegredos(retorno), 2000),
                    ["dgt_detalhes"] = IntegracaoConector.Truncar(IntegracaoConector.SemSegredos(
                        "Registro " + marcadores["codigo"] + " (" + marcadores["etapaAtual"] + ")\n" + metodo + " " + url + (status > 0 ? "\nHTTP " + status : "")), 2000)
                });
            }
            catch (Exception ex)
            {
                tracing.Trace("Conector: não foi possível registrar a falha em {0} ({1}).", IntegracaoConector.TabelaErro, ex.GetType().Name);
            }
        }

        private static string Chamar(string metodo, string url, JObject corpo, JObject autenticacao, string token, string segredo, out int status)
        {
            status = 0;
            try
            {
                using (var requisicao = new HttpRequestMessage(new HttpMethod(metodo), url))
                {
                    var tipo = autenticacao != null ? ((string)autenticacao["tipo"] ?? "nenhuma").Trim() : "nenhuma";
                    if (tipo == "entraId")
                    {
                        requisicao.Headers.TryAddWithoutValidation("Authorization", "Bearer " + token);
                    }
                    else if (tipo == "cabecalho")
                    {
                        requisicao.Headers.TryAddWithoutValidation(((string)autenticacao["cabecalho"] ?? "x-api-key").Trim(), segredo);
                    }
                    requisicao.Headers.TryAddWithoutValidation("Accept", "application/json");
                    if (url.IndexOf("/api/data/", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        // Dataverse/Dynamics: PATCH só atualiza (nunca cria um registro novo).
                        requisicao.Headers.TryAddWithoutValidation("OData-MaxVersion", "4.0");
                        requisicao.Headers.TryAddWithoutValidation("OData-Version", "4.0");
                        if (metodo == "PATCH")
                        {
                            requisicao.Headers.TryAddWithoutValidation("If-Match", "*");
                        }
                    }
                    requisicao.Content = new StringContent(corpo.ToString(Formatting.None), Encoding.UTF8, "application/json");

                    using (var resposta = Http.SendAsync(requisicao).GetAwaiter().GetResult())
                    {
                        status = (int)resposta.StatusCode;
                        var conteudo = resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult() ?? string.Empty;
                        if (resposta.IsSuccessStatusCode)
                        {
                            return string.Empty;
                        }
                        string mensagem = conteudo;
                        try { mensagem = (string)JObject.Parse(conteudo)["error"]?["message"] ?? conteudo; } catch (JsonException) { }
                        return "HTTP " + status + ": " + IntegracaoConector.Truncar(mensagem, 1500);
                    }
                }
            }
            catch (Exception ex)
            {
                return "Sem resposta do sistema de destino (" + ex.GetType().Name + ").";
            }
        }
    }
}
