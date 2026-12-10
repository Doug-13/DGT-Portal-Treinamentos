using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;
using Microsoft.Xrm.Sdk.Query;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // CUSTOM API dgt_ProcessarEntradaIntegracao — recebimentos do conector
    //
    // Um sistema de fora (ex.: o CRM) grava em dgt_integracaoentrada:
    //   dgt_integracao = nome da integração (ex.: CRM-DYNAMICS)
    //   dgt_rota       = chave da entrada nas regras do conector
    //   dgt_idexterno  = identificador no sistema de origem
    //   dgt_payloadjson = { "chaveDoCampo": valor, ... }
    //
    // O portal (navegador de quem tem o ambiente liberado) chama:
    //   { "acao": "reservar", "ambientes": ["proposta-tecnica"], "limite": 10, "recursos": ["avancar"] }
    //     → reserva os pendentes desses ambientes (ninguém mais pega o
    //       mesmo) e devolve { ok, itens: [{ entradaId, integracao,
    //       idExterno, rota, payloadJson }] }. A rota é só a regra da
    //       entrada — nada da autenticação nem do segredo.
    //   { "acao": "concluir", "entradaId", "situacao": "processado"|"erro",
    //     "mensagem", "registroId", "registroCodigo", "ambienteChave" }
    //
    // Roda como SYSTEM (lê a configuração, que é só do Administrador).
    // Nada é apagado: cada recebimento guarda o resultado.
    //
    // REGISTRO: Message dgt_ProcessarEntradaIntegracao · PostOperation · Synchronous
    // ================================================================
    public sealed class ProcessarEntradaIntegracaoPlugin : IPlugin
    {
        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var tracing = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            var fabrica = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var sistema = fabrica.CreateOrganizationService(null);

            var payloadJson = context.InputParameters.Contains("PayloadJson") ? context.InputParameters["PayloadJson"] as string : null;
            JObject payload;
            try
            {
                payload = JObject.Parse(string.IsNullOrWhiteSpace(payloadJson) ? "{}" : payloadJson);
            }
            catch (JsonException)
            {
                throw new InvalidPluginExecutionException("PayloadJson inválido.");
            }

            JObject resultado;
            switch (((string)payload["acao"] ?? string.Empty).Trim())
            {
                case "reservar":
                    resultado = Reservar(sistema, payload, tracing);
                    break;
                case "concluir":
                    resultado = Concluir(sistema, payload);
                    break;
                default:
                    throw new InvalidPluginExecutionException("Ação inválida: use reservar ou concluir.");
            }

            context.OutputParameters["ResultadoJson"] = resultado.ToString(Formatting.None);
        }

        // ------------------------------------------------------------
        // reservar
        // ------------------------------------------------------------
        private static JObject Reservar(IOrganizationService sistema, JObject payload, ITracingService tracing)
        {
            var ambientes = new HashSet<string>(
                (payload["ambientes"] as JArray ?? new JArray()).Select(item => ((string)item ?? string.Empty).Trim()).Where(item => item.Length > 0),
                StringComparer.OrdinalIgnoreCase);
            var limite = Math.Max(1, Math.Min(25, (int?)payload["limite"] ?? 10));
            var itens = new JArray();
            // Recursos do portal que pede a reserva. Portal antigo (sem "avancar") não recebe
            // entradas do tipo avançar: ele as trataria como "criar" e abriria registros vazios.
            var recursos = new HashSet<string>(
                (payload["recursos"] as JArray ?? new JArray()).Select(item => ((string)item ?? string.Empty).Trim()),
                StringComparer.OrdinalIgnoreCase);

            if (ambientes.Count == 0)
            {
                return new JObject { ["ok"] = true, ["itens"] = itens };
            }

            var rotas = LerRotas(sistema, tracing);
            var agora = DateTime.UtcNow;

            var consulta = new QueryExpression(IntegracaoConector.TabelaEntrada)
            {
                ColumnSet = new ColumnSet("dgt_integracao", "dgt_rota", "dgt_idexterno", "dgt_payloadjson", "dgt_situacao", "dgt_reservadoem", "dgt_tentativas", "dgt_mensagem"),
                TopCount = 100
            };
            consulta.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            var situacao = new FilterExpression(LogicalOperator.Or);
            situacao.AddCondition("dgt_situacao", ConditionOperator.Null);
            situacao.AddCondition("dgt_situacao", ConditionOperator.In, IntegracaoConector.Pendente, IntegracaoConector.Processando);
            consulta.Criteria.AddFilter(situacao);
            consulta.AddOrder("createdon", OrderType.Ascending);

            foreach (var entrada in sistema.RetrieveMultiple(consulta).Entities)
            {
                if (itens.Count >= limite)
                {
                    break;
                }

                var reservadoEm = entrada.GetAttributeValue<DateTime?>("dgt_reservadoem");
                if (!IntegracaoConector.EstaNaFila(entrada.GetAttributeValue<string>("dgt_situacao"), reservadoEm, agora))
                {
                    continue;
                }

                var integracao = (entrada.GetAttributeValue<string>("dgt_integracao") ?? string.Empty).Trim();
                var chaveRota = (entrada.GetAttributeValue<string>("dgt_rota") ?? string.Empty).Trim();
                var idExterno = (entrada.GetAttributeValue<string>("dgt_idexterno") ?? string.Empty).Trim();
                var tentativas = entrada.GetAttributeValue<int?>("dgt_tentativas") ?? 0;

                JObject rota;
                if (!rotas.TryGetValue(integracao + "|" + chaveRota, out rota))
                {
                    Marcar(sistema, entrada.Id, IntegracaoConector.Erro,
                        "Entrada \"" + chaveRota + "\" não configurada em Integrações › " + integracao + " (regras do conector).", null, null);
                    continue;
                }

                var ambienteChave = ((string)rota["ambiente"] ?? string.Empty).Trim();
                if (!ambientes.Contains(ambienteChave))
                {
                    // Fica para quem tem esse ambiente liberado.
                    continue;
                }

                if (tentativas >= IntegracaoConector.MaximoTentativas)
                {
                    Marcar(sistema, entrada.Id, IntegracaoConector.Erro,
                        "Parado depois de " + tentativas + " tentativas. Confira a mensagem anterior e use Reprocessar na tela Integrações.", null, null);
                    continue;
                }

                var avancar = string.Equals(((string)rota["acao"] ?? string.Empty).Trim(), IntegracaoConector.AcaoAvancar, StringComparison.OrdinalIgnoreCase);
                if (avancar && !recursos.Contains(IntegracaoConector.AcaoAvancar))
                {
                    // Fica para um portal atualizado.
                    continue;
                }

                // Mesmo identificador já virou registro (em andamento ou concluído).
                if (!avancar && idExterno.Length > 0 && !string.Equals((string)rota["duplicado"], "criar", StringComparison.OrdinalIgnoreCase))
                {
                    var anterior = RegistroAnterior(sistema, entrada.Id, integracao, chaveRota, idExterno);
                    if (anterior != null)
                    {
                        Marcar(sistema, entrada.Id, IntegracaoConector.Ignorado,
                            "Já recebido antes: registro " + anterior.Item2 + ". Para criar outro, cancele o registro no portal ou use \"duplicado\": \"criar\" na entrada.",
                            anterior.Item1, anterior.Item2);
                        continue;
                    }
                }

                if (!Reservar(sistema, entrada, tentativas + 1, agora, tracing))
                {
                    continue;
                }

                itens.Add(new JObject
                {
                    ["entradaId"] = entrada.Id.ToString(),
                    ["integracao"] = integracao,
                    ["idExterno"] = idExterno,
                    ["rota"] = rota,
                    ["payloadJson"] = entrada.GetAttributeValue<string>("dgt_payloadjson") ?? "{}"
                });
            }

            return new JObject { ["ok"] = true, ["itens"] = itens };
        }

        // Regras das entradas de todas as integrações ativas: "INTEGRACAO|rota" → regra.
        private static Dictionary<string, JObject> LerRotas(IOrganizationService sistema, ITracingService tracing)
        {
            var rotas = new Dictionary<string, JObject>(StringComparer.OrdinalIgnoreCase);
            var consulta = new QueryExpression(IntegracaoConector.TabelaConfiguracao) { ColumnSet = new ColumnSet("dgt_name", "dgt_configuracaojson") };
            consulta.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            consulta.Criteria.AddCondition("dgt_configuracaojson", ConditionOperator.NotNull);

            foreach (var registro in sistema.RetrieveMultiple(consulta).Entities)
            {
                var nome = (registro.GetAttributeValue<string>("dgt_name") ?? string.Empty).Trim();
                try
                {
                    var configuracao = JObject.Parse(registro.GetAttributeValue<string>("dgt_configuracaojson") ?? "{}");
                    foreach (var rota in (configuracao["entradas"] as JArray ?? new JArray()).OfType<JObject>())
                    {
                        var chave = ((string)rota["chave"] ?? string.Empty).Trim();
                        if (chave.Length > 0)
                        {
                            rotas[nome + "|" + chave] = rota;
                        }
                    }
                }
                catch (JsonException)
                {
                    tracing.Trace("Conector: regras inválidas na integração {0}.", nome);
                }
            }
            return rotas;
        }

        private static Tuple<string, string> RegistroAnterior(IOrganizationService sistema, Guid entradaAtual, string integracao, string rota, string idExterno)
        {
            var consulta = new QueryExpression(IntegracaoConector.TabelaEntrada)
            {
                ColumnSet = new ColumnSet("dgt_registroid", "dgt_registrocodigo"),
                TopCount = 20
            };
            consulta.Criteria.AddCondition("dgt_integracao", ConditionOperator.Equal, integracao);
            consulta.Criteria.AddCondition("dgt_rota", ConditionOperator.Equal, rota);
            consulta.Criteria.AddCondition("dgt_idexterno", ConditionOperator.Equal, idExterno);
            consulta.Criteria.AddCondition("dgt_situacao", ConditionOperator.Equal, IntegracaoConector.Processado);
            consulta.Criteria.AddCondition("dgt_registroid", ConditionOperator.NotNull);
            consulta.Criteria.AddCondition(IntegracaoConector.TabelaEntrada + "id", ConditionOperator.NotEqual, entradaAtual);
            consulta.AddOrder("createdon", OrderType.Descending);

            foreach (var anterior in sistema.RetrieveMultiple(consulta).Entities)
            {
                Guid registroId;
                if (!Guid.TryParse(anterior.GetAttributeValue<string>("dgt_registroid"), out registroId))
                {
                    continue;
                }
                try
                {
                    var registro = sistema.Retrieve(IntegracaoConector.TabelaRegistro, registroId, new ColumnSet("dgt_situacao", "dgt_codigo"));
                    if (!string.Equals(registro.GetAttributeValue<string>("dgt_situacao"), "cancelado", StringComparison.OrdinalIgnoreCase))
                    {
                        return Tuple.Create(registroId.ToString(), registro.GetAttributeValue<string>("dgt_codigo") ?? anterior.GetAttributeValue<string>("dgt_registrocodigo") ?? string.Empty);
                    }
                }
                catch (Exception)
                {
                    // Registro não existe mais: não conta como duplicado.
                }
            }
            return null;
        }

        // Reserva com concorrência otimista: se outra pessoa reservou antes, pula.
        private static bool Reservar(IOrganizationService sistema, Entity entrada, int tentativas, DateTime agora, ITracingService tracing)
        {
            var atualizacao = new Entity(IntegracaoConector.TabelaEntrada, entrada.Id)
            {
                ["dgt_situacao"] = IntegracaoConector.Processando,
                ["dgt_reservadoem"] = agora,
                ["dgt_tentativas"] = tentativas
            };
            if (!string.IsNullOrEmpty(entrada.RowVersion))
            {
                atualizacao.RowVersion = entrada.RowVersion;
                try
                {
                    sistema.Execute(new UpdateRequest { Target = atualizacao, ConcurrencyBehavior = ConcurrencyBehavior.IfRowVersionMatches });
                    return true;
                }
                catch (Exception ex)
                {
                    tracing.Trace("Conector: recebimento {0} já reservado por outra sessão ({1}).", entrada.Id, ex.GetType().Name);
                    return false;
                }
            }
            sistema.Update(atualizacao);
            return true;
        }

        private static void Marcar(IOrganizationService sistema, Guid entradaId, string situacao, string mensagem, string registroId, string registroCodigo)
        {
            var atualizacao = new Entity(IntegracaoConector.TabelaEntrada, entradaId)
            {
                ["dgt_situacao"] = situacao,
                ["dgt_mensagem"] = IntegracaoConector.Truncar(mensagem, 4000),
                ["dgt_processadoem"] = DateTime.UtcNow
            };
            if (!string.IsNullOrEmpty(registroId))
            {
                atualizacao["dgt_registroid"] = registroId;
                atualizacao["dgt_registrocodigo"] = IntegracaoConector.Truncar(registroCodigo, 50);
            }
            sistema.Update(atualizacao);
        }

        // ------------------------------------------------------------
        // concluir
        // ------------------------------------------------------------
        private static JObject Concluir(IOrganizationService sistema, JObject payload)
        {
            Guid entradaId;
            if (!Guid.TryParse((string)payload["entradaId"], out entradaId))
            {
                throw new InvalidPluginExecutionException("entradaId inválido.");
            }

            var situacao = ((string)payload["situacao"] ?? string.Empty).Trim();
            if (situacao != IntegracaoConector.Processado && situacao != IntegracaoConector.Erro && situacao != IntegracaoConector.Ignorado)
            {
                throw new InvalidPluginExecutionException("situacao deve ser processado, erro ou ignorado.");
            }

            var entrada = sistema.Retrieve(IntegracaoConector.TabelaEntrada, entradaId, new ColumnSet("dgt_situacao"));
            if (!string.Equals(entrada.GetAttributeValue<string>("dgt_situacao"), IntegracaoConector.Processando, StringComparison.OrdinalIgnoreCase))
            {
                return new JObject { ["ok"] = false, ["mensagem"] = "O recebimento não está reservado (já concluído ou devolvido à fila)." };
            }

            var atualizacao = new Entity(IntegracaoConector.TabelaEntrada, entradaId)
            {
                ["dgt_situacao"] = situacao,
                ["dgt_mensagem"] = IntegracaoConector.Truncar(IntegracaoConector.SemSegredos((string)payload["mensagem"] ?? string.Empty), 4000),
                ["dgt_processadoem"] = DateTime.UtcNow
            };
            var registroId = ((string)payload["registroId"] ?? string.Empty).Trim();
            if (registroId.Length > 0)
            {
                atualizacao["dgt_registroid"] = IntegracaoConector.Truncar(registroId, 50);
                atualizacao["dgt_registrocodigo"] = IntegracaoConector.Truncar((string)payload["registroCodigo"] ?? string.Empty, 50);
            }
            var ambiente = ((string)payload["ambienteChave"] ?? string.Empty).Trim();
            if (ambiente.Length > 0)
            {
                atualizacao["dgt_ambientechave"] = IntegracaoConector.Truncar(ambiente, 100);
            }
            sistema.Update(atualizacao);
            return new JObject { ["ok"] = true };
        }
    }
}
