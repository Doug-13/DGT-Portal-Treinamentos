using System;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // CUSTOM API dgt_GerenciarIntegracao — segredo das integrações salvo
    // pelo portal (mesmo padrão de dgt_GerenciarIa).
    //
    // Só quem tem Gravar em dgt_integracaoconfiguracao executa (a Custom
    // API exige esse privilégio).
    //
    //   { "acao": "salvarSegredo",  "integracao": "CIGAM-BOM", "segredo": "..." }
    //   { "acao": "salvarEndereco", "integracao": "CIGAM-BOM", "url": "https://...", "ambiente": "Homologação" }
    //   { "acao": "verificar",      "integracao": "CIGAM-BOM" }
    //   { "acao": "removerSegredo", "integracao": "CIGAM-BOM" }
    //   { "acao": "criar",          "integracao": "ERP-X", "descricao": "...", "url": "https://...", "ambiente": "Produção", "configuracaoJson": "{...}" }
    //   { "acao": "salvarDados",    "integracao": "ERP-X", "descricao": "..." }
    //   { "acao": "salvarConfiguracao", "integracao": "ERP-X", "configuracaoJson": "{...}" }
    //   { "acao": "desativar" | "reativar", "integracao": "ERP-X" }
    //
    // Integrações nunca são apagadas: desativar mantém o histórico
    // (recebimentos, falhas) e para entradas e saídas.
    //
    // Resposta (ResultadoJson):
    //   { "ok": true, "mensagem": "...", "segredoFinal": "…a1B2" }
    //
    // "verificar" NÃO chama o sistema externo: no webhook da MAAX qualquer
    // chamada cria oportunidade e pedido no CIGAM. Confere endereço,
    // segredo e regras; com autenticação Entra ID pede um token novo
    // (só o login, nunca o sistema de fora) e diz se o aplicativo foi aceito.
    //
    // REGISTRO (Plugin Registration Tool):
    //   dgt_GerenciarIntegracao · Primary Entity none · PostOperation · Synchronous
    //   (sem Configuração segura).
    // ================================================================
    public sealed class GerenciarIntegracaoPlugin : IPlugin
    {
        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var tracing = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            var fabrica = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var sistema = fabrica.CreateOrganizationService(null);

            var payloadJson = context.InputParameters.Contains("PayloadJson")
                ? context.InputParameters["PayloadJson"] as string
                : null;

            JObject payload;
            try
            {
                payload = JObject.Parse(string.IsNullOrWhiteSpace(payloadJson) ? "{}" : payloadJson);
            }
            catch (JsonException)
            {
                throw new InvalidPluginExecutionException("PayloadJson inválido.");
            }

            var acao = ((string)payload["acao"] ?? string.Empty).Trim();
            var nome = ((string)payload["integracao"] ?? string.Empty).Trim();
            if (nome.Length == 0)
            {
                throw new InvalidPluginExecutionException("Informe a integração (ex.: CIGAM-BOM).");
            }

            var nomeUsuario = IaComum.Cortar(NomeDe(sistema, context.InitiatingUserId), 200);

            // Cadastro e ativação: trabalham também com integrações inativas.
            if (acao == "criar" || acao == "desativar" || acao == "reativar")
            {
                Cadastro(context, sistema, tracing, payload, acao, nome, nomeUsuario);
                return;
            }

            var config = IntegracaoComum.Ler(sistema, nome, tracing);
            if (config.Id == Guid.Empty)
            {
                throw new InvalidPluginExecutionException(
                    "A integração \"" + nome + "\" não existe ou está desativada (Integrações › reative ou crie).");
            }


            switch (acao)
            {
                case "salvarSegredo":
                    {
                        var segredo = ((string)payload["segredo"] ?? string.Empty).Trim();
                        if (segredo.Length < 8 || segredo.Length > 2000 || segredo.IndexOf(' ') >= 0 || segredo.IndexOf('\n') >= 0)
                        {
                            throw new InvalidPluginExecutionException("O segredo informado não parece válido (sem espaços, mínimo de 8 caracteres).");
                        }
                        var final = IntegracaoComum.Final(segredo);
                        var registro = new Entity(IntegracaoComum.Tabela, config.Id);
                        registro["dgt_segredo"] = segredo;
                        registro["dgt_segredofinal"] = final;
                        registro["dgt_segredoatualizadoem"] = DateTime.UtcNow;
                        registro["dgt_segredoatualizadopor"] = nomeUsuario;
                        sistema.Update(registro);
                        tracing.Trace("Segredo da integração {0} substituído por {1}.", nome, nomeUsuario);
                        Responder(context, true, "Segredo salvo. Já vale para os próximos lançamentos.", final);
                        return;
                    }

                case "salvarEndereco":
                    {
                        var url = ((string)payload["url"] ?? string.Empty).Trim();
                        var problema = IntegracaoComum.ValidarUrl(url);
                        if (problema.Length > 0)
                        {
                            throw new InvalidPluginExecutionException(problema);
                        }
                        var registro = new Entity(IntegracaoComum.Tabela, config.Id);
                        registro["dgt_url"] = url;
                        var ambiente = ((string)payload["ambiente"] ?? string.Empty).Trim();
                        if (ambiente.Length > 0)
                        {
                            registro["dgt_ambiente"] = IaComum.Cortar(ambiente, 100);
                        }
                        sistema.Update(registro);
                        tracing.Trace("Endereço da integração {0} alterado por {1}.", nome, nomeUsuario);
                        Responder(context, true, "Endereço salvo.", IntegracaoComum.Final(config.Segredo));
                        return;
                    }

                case "verificar":
                    {
                        var problemas = new JArray();
                        var avisos = new JArray();
                        var regrasJson = LerRegras(sistema, config.Id);
                        JObject regras = null;
                        if (regrasJson.Length > 0)
                        {
                            foreach (var problema in IntegracaoConector.ValidarRegras(regrasJson)) { problemas.Add("Regras: " + problema); }
                            try { regras = JObject.Parse(regrasJson); } catch (JsonException) { regras = null; }
                        }

                        var autenticacao = regras != null ? regras["autenticacao"] as JObject : null;
                        var tipo = autenticacao != null ? ((string)autenticacao["tipo"] ?? "nenhuma").Trim() : string.Empty;
                        var usaUrl = regras == null || (regras["saidas"] as JArray ?? new JArray())
                            .Any(saida => ((string)saida["url"] ?? string.Empty).Contains("{url}"));

                        if (usaUrl)
                        {
                            var problemaUrl = IntegracaoComum.ValidarUrl(config.Url);
                            if (problemaUrl.Length > 0) { problemas.Add("Endereço: " + problemaUrl); }
                        }
                        if (tipo != "nenhuma" && config.Segredo.Length == 0) { problemas.Add("Segredo não salvo no portal."); }

                        if (tipo == "entraId" && config.Segredo.Length > 0 && problemas.Count == 0)
                        {
                            string erroToken;
                            var token = IntegracaoAutenticacao.Token(nome, config.Segredo, autenticacao, tracing, out erroToken, true);
                            if (token.Length == 0)
                            {
                                problemas.Add(erroToken.Length > 0 ? IntegracaoConector.SemSegredos(erroToken) : "O Entra ID não devolveu token.");
                            }
                            else
                            {
                                avisos.Add("Entra ID aceitou o aplicativo (token obtido; o sistema de fora não foi chamado).");
                            }
                        }
                        else if (tipo == "cabecalho" && problemas.Count == 0)
                        {
                            avisos.Add("Chave salva; o teste real é o primeiro envio.");
                        }
                        else if (regras == null && problemas.Count == 0)
                        {
                            avisos.Add("Endereço e segredo preenchidos. O teste real é o primeiro lançamento em Homologação.");
                        }

                        var ok = problemas.Count == 0;
                        Responder(context, ok,
                            ok ? string.Join(" ", avisos.ToObject<string[]>()).Trim() : string.Join(" ", problemas.ToObject<string[]>()),
                            config.Segredo.Length > 0 ? IntegracaoComum.Final(config.Segredo) : string.Empty);
                        return;
                    }

                case "salvarDados":
                    {
                        var registro = new Entity(IntegracaoComum.Tabela, config.Id);
                        registro["dgt_descricao"] = IaComum.Cortar(((string)payload["descricao"] ?? string.Empty).Trim(), 300);
                        sistema.Update(registro);
                        tracing.Trace("Dados da integração {0} alterados por {1}.", nome, nomeUsuario);
                        Responder(context, true, "Dados salvos.", IntegracaoComum.Final(config.Segredo));
                        return;
                    }

                case "salvarConfiguracao":
                    {
                        var json = ((string)payload["configuracaoJson"] ?? string.Empty).Trim();
                        var problemas = IntegracaoConector.ValidarRegras(json);
                        if (problemas.Count > 0)
                        {
                            throw new InvalidPluginExecutionException("Regras não salvas: " + string.Join(" ", problemas.Take(8)));
                        }
                        var registro = new Entity(IntegracaoComum.Tabela, config.Id);
                        registro["dgt_configuracaojson"] = json.Length == 0 ? null : JObject.Parse(json).ToString(Formatting.Indented);
                        Auditar(sistema, registro, nomeUsuario);
                        sistema.Update(registro);
                        var contagem = IntegracaoConector.Contar(json);
                        tracing.Trace("Regras da integração {0} alteradas por {1} ({2} entradas, {3} saídas).", nome, nomeUsuario, contagem[0], contagem[1]);
                        Responder(context, true, json.Length == 0
                            ? "Regras removidas: a integração fica sem entradas e saídas."
                            : "Regras salvas (" + contagem[0] + " entrada(s), " + contagem[1] + " saída(s)). Valem a partir do próximo evento.",
                            IntegracaoComum.Final(config.Segredo));
                        return;
                    }

                case "removerSegredo":
                    {
                        var registro = new Entity(IntegracaoComum.Tabela, config.Id);
                        registro["dgt_segredo"] = null;
                        registro["dgt_segredofinal"] = null;
                        registro["dgt_segredoatualizadoem"] = DateTime.UtcNow;
                        registro["dgt_segredoatualizadopor"] = nomeUsuario;
                        sistema.Update(registro);
                        tracing.Trace("Segredo da integração {0} removido por {1}.", nome, nomeUsuario);
                        Responder(context, true, "Segredo removido do portal. O plugin volta a usar a Configuração segura do passo (se houver).", string.Empty);
                        return;
                    }

                default:
                    throw new InvalidPluginExecutionException("Ação inválida. Use criar, salvarDados, salvarEndereco, salvarSegredo, salvarConfiguracao, verificar, removerSegredo, desativar ou reativar.");
            }
        }

        private static void Cadastro(IPluginExecutionContext context, IOrganizationService sistema, ITracingService tracing,
            JObject payload, string acao, string nome, string nomeUsuario)
        {
            var existente = Buscar(sistema, nome);

            if (acao == "criar")
            {
                var problemaNome = IntegracaoConector.ValidarNome(nome);
                if (problemaNome.Length > 0) { throw new InvalidPluginExecutionException(problemaNome); }
                if (existente != null)
                {
                    throw new InvalidPluginExecutionException(existente.GetAttributeValue<OptionSetValue>("statecode")?.Value == 1
                        ? "Já existe a integração " + nome + " (desativada). Reative-a em vez de criar outra."
                        : "Já existe a integração " + nome + ".");
                }

                var url = ((string)payload["url"] ?? string.Empty).Trim();
                if (url.Length > 0)
                {
                    var problemaUrl = IntegracaoComum.ValidarUrl(url);
                    if (problemaUrl.Length > 0) { throw new InvalidPluginExecutionException(problemaUrl); }
                }
                var json = ((string)payload["configuracaoJson"] ?? string.Empty).Trim();
                var problemas = IntegracaoConector.ValidarRegras(json);
                if (problemas.Count > 0)
                {
                    throw new InvalidPluginExecutionException("Regras não salvas: " + string.Join(" ", problemas.Take(8)));
                }

                var nova = new Entity(IntegracaoComum.Tabela);
                nova["dgt_name"] = nome;
                nova["dgt_descricao"] = IaComum.Cortar(((string)payload["descricao"] ?? string.Empty).Trim(), 300);
                if (url.Length > 0) { nova["dgt_url"] = url; }
                var ambiente = ((string)payload["ambiente"] ?? string.Empty).Trim();
                if (ambiente.Length > 0) { nova["dgt_ambiente"] = IaComum.Cortar(ambiente, 100); }
                if (json.Length > 0)
                {
                    nova["dgt_configuracaojson"] = JObject.Parse(json).ToString(Formatting.Indented);
                    Auditar(sistema, nova, nomeUsuario);
                }
                sistema.Create(nova);
                tracing.Trace("Integração {0} criada por {1}.", nome, nomeUsuario);
                Responder(context, true, "Integração " + nome + " criada. Salve o segredo (se houver) e verifique.", string.Empty);
                return;
            }

            if (existente == null)
            {
                throw new InvalidPluginExecutionException("A integração \"" + nome + "\" não existe.");
            }
            var ativar = acao == "reativar";
            sistema.Execute(new OrganizationRequest("SetState")
            {
                ["EntityMoniker"] = existente.ToEntityReference(),
                ["State"] = new OptionSetValue(ativar ? 0 : 1),
                ["Status"] = new OptionSetValue(ativar ? 1 : 2)
            });
            tracing.Trace("Integração {0} {1} por {2}.", nome, ativar ? "reativada" : "desativada", nomeUsuario);
            Responder(context, true, ativar
                ? "Integração reativada: entradas e saídas voltam a funcionar."
                : "Integração desativada: entradas ficam na fila e saídas param. Nada foi apagado.", string.Empty);
        }

        private static Entity Buscar(IOrganizationService sistema, string nome)
        {
            var consulta = new QueryExpression(IntegracaoComum.Tabela) { ColumnSet = new ColumnSet("statecode"), TopCount = 1 };
            consulta.Criteria.AddCondition("dgt_name", ConditionOperator.Equal, nome);
            return sistema.RetrieveMultiple(consulta).Entities.FirstOrDefault();
        }

        private static string LerRegras(IOrganizationService sistema, Guid id)
        {
            if (!IaComum.Existe(sistema, IntegracaoComum.Tabela, "dgt_configuracaojson")) { return string.Empty; }
            return (sistema.Retrieve(IntegracaoComum.Tabela, id, new ColumnSet("dgt_configuracaojson"))
                .GetAttributeValue<string>("dgt_configuracaojson") ?? string.Empty).Trim();
        }

        // Quem e quando mudou as regras (colunas opcionais: só se existirem).
        private static void Auditar(IOrganizationService sistema, Entity registro, string nomeUsuario)
        {
            if (IaComum.Existe(sistema, IntegracaoComum.Tabela, "dgt_configuracaoatualizadaem"))
            {
                registro["dgt_configuracaoatualizadaem"] = DateTime.UtcNow;
                registro["dgt_configuracaoatualizadapor"] = nomeUsuario;
            }
        }

        private static void Responder(IPluginExecutionContext context, bool ok, string mensagem, string segredoFinal)
        {
            context.OutputParameters["ResultadoJson"] =
                JsonConvert.SerializeObject(new { ok, mensagem, segredoFinal });
        }

        private static string NomeDe(IOrganizationService sistema, Guid usuarioId)
        {
            try
            {
                return sistema.Retrieve("systemuser", usuarioId, new Microsoft.Xrm.Sdk.Query.ColumnSet("fullname"))
                    .GetAttributeValue<string>("fullname") ?? string.Empty;
            }
            catch (Exception)
            {
                return string.Empty;
            }
        }
    }
}
