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
    // CUSTOM API dgt_ChamarIntegracao  →  sistema de fora (webhook/API)
    //
    // Chamada pela tarefa "Executar script" de um AMBIENTE, quando o
    // script usa:  await DGT.integracao('NOME', corpo, { caminho, metodo })
    //
    //   PayloadJson = { "integracao": "CIGAM--OPORTUNIDADE-NEW",
    //                   "registroId": "<dgt_ambienteregistro>",
    //                   "elementoId": "<id da tarefa no fluxo>",
    //                   "metodo": "POST", "caminho": "", "corpo": { ... } }
    //   ResultadoJson = { ok, status, dados, texto, mensagem }
    //
    // SEGURANÇA
    //   • Endereço e segredo vêm de Integrações no portal (o segredo é
    //     coluna protegida: só este plugin, como SYSTEM, o lê). O segredo
    //     nunca vai para log, mensagem, URL ou resposta.
    //   • Só chama se a TAREFA do fluxo deste registro libera esta
    //     integração (versão do fluxo gravada no registro ou a publicada
    //     do mesmo processo). Não dá para usar a API para chamar uma
    //     integração qualquer por fora do fluxo.
    //   • O registro é lido com o USUÁRIO que agiu: quem não enxerga o
    //     registro não chama nada.
    //   • Autenticação: a das regras do conector da integração; sem
    //     regras, o segredo vai no cabeçalho x-webhook-token (MAAX).
    //   • Sem nova tentativa automática (repetir poderia duplicar no
    //     sistema de fora). Tempo máximo da chamada: 30 s.
    //
    // HISTÓRICO: sucesso em Recebimentos de integração (situação
    // processado, rota "script"); falha em Erro de Automação.
    //
    // REGISTRO: Message dgt_ChamarIntegracao · PostOperation · Synchronous
    // (scripts/dataverse/instalar-chamar-integracao.ps1)
    // ================================================================
    public sealed class ChamarIntegracaoPlugin : IPlugin
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(30) };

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

            var nome = ChamarIntegracao.NormalizarNome((string)entrada["integracao"]);
            var elementoId = ((string)entrada["elementoId"] ?? string.Empty).Trim();
            Guid registroId;
            if (nome.Length == 0 || elementoId.Length == 0 || !Guid.TryParse((string)entrada["registroId"], out registroId))
            {
                throw new InvalidPluginExecutionException("Informe integracao, registroId e elementoId.");
            }

            var metodo = ChamarIntegracao.Metodo((string)entrada["metodo"]);
            if (metodo.Length == 0)
            {
                throw new InvalidPluginExecutionException("Método inválido: use POST, PUT, PATCH ou GET.");
            }

            var corpo = entrada["corpo"] ?? new JObject();
            var corpoTexto = corpo.Type == JTokenType.Null ? string.Empty : corpo.ToString(Formatting.None);
            if (corpoTexto.Length > ChamarIntegracao.LimiteCorpo)
            {
                throw new InvalidPluginExecutionException($"Os dados enviados passam de {ChamarIntegracao.LimiteCorpo / 1000} mil caracteres.");
            }

            // 1. Registro, lido com o usuário que agiu (respeita os perfis).
            var registro = servico.Retrieve(IntegracaoConector.TabelaRegistro, registroId, new ColumnSet("dgt_codigo", "dgt_fluxoestado"));
            var codigoRegistro = (registro.GetAttributeValue<string>("dgt_codigo") ?? string.Empty).Trim();

            // 2. A tarefa do fluxo libera esta integração?
            if (!TarefaLibera(sistema, registro.GetAttributeValue<string>("dgt_fluxoestado"), elementoId, nome))
            {
                throw new InvalidPluginExecutionException(
                    $"A integração {nome} não está liberada na tarefa do fluxo deste registro. Libere-a na tarefa \"Executar script\" e publique o fluxo.");
            }

            // 3. Integração (endereço, segredo e regras de autenticação).
            var config = IntegracaoComum.Ler(sistema, nome, tracing);
            if (config.Id == Guid.Empty)
            {
                throw new InvalidPluginExecutionException($"Integração {nome} não encontrada ou desativada (Integrações no portal).");
            }
            var erroUrl = IntegracaoComum.ValidarUrl(config.Url);
            if (erroUrl.Length > 0)
            {
                throw new InvalidPluginExecutionException($"Endereço da integração {nome}: {erroUrl}");
            }
            string erroCaminho;
            var url = ChamarIntegracao.MontarUrl(config.Url, (string)entrada["caminho"], out erroCaminho);
            if (erroCaminho.Length > 0)
            {
                throw new InvalidPluginExecutionException(erroCaminho);
            }

            var autenticacao = ChamarIntegracao.Autenticacao(LerRegras(sistema, config.Id));
            string erroToken;
            var token = IntegracaoAutenticacao.Token(nome, config.Segredo, autenticacao, tracing, out erroToken);
            if (erroToken.Length > 0)
            {
                throw new InvalidPluginExecutionException(erroToken);
            }
            var tipo = ((string)autenticacao["tipo"] ?? "nenhuma").Trim();
            var cabecalho = tipo == "cabecalho" ? ChamarIntegracao.NomeCabecalho(autenticacao) : string.Empty;
            if (tipo == "cabecalho" && cabecalho.Length == 0)
            {
                throw new InvalidPluginExecutionException($"Nome de cabeçalho inválido nas regras de {nome}.");
            }

            // 4. Chamada.
            int status;
            string conteudo;
            Enviar(metodo, url, corpoTexto, tipo, cabecalho, token, config.Segredo, out status, out conteudo);
            var resposta = ChamarIntegracao.Resposta(status, conteudo);
            var ok = (bool)resposta["ok"];
            tracing.Trace("{0} ({1}): {2} HTTP {3}.", nome, codigoRegistro, metodo, status);

            var mensagem = ok
                ? $"{nome} respondeu HTTP {status}."
                : status == 0
                    ? $"Sem resposta de {nome} (tempo esgotado ou falha de rede). A chamada pode ter sido recebida: confira no sistema de destino antes de repetir."
                    : $"{nome} recusou a chamada (HTTP {status}).";
            resposta["mensagem"] = mensagem;

            // 5. Histórico (não impede a resposta se falhar).
            if (ok)
            {
                Registrar(sistema, tracing, nome, registroId, codigoRegistro, elementoId, corpoTexto, mensagem);
            }
            else
            {
                RegistrarFalha(sistema, tracing, nome, registroId, codigoRegistro, elementoId, metodo, url, status, (string)resposta["texto"]);
            }

            context.OutputParameters["ResultadoJson"] = resposta.ToString(Formatting.None);
        }

        // Versão gravada no registro e, se não liberar, a publicada do
        // mesmo processo (o registro pode estar passando para ela agora).
        private static bool TarefaLibera(IOrganizationService sistema, string fluxoEstadoJson, string elementoId, string nome)
        {
            Guid processoId;
            int versao;
            if (!ChamarIntegracao.VersaoDoEstado(fluxoEstadoJson, out processoId, out versao))
            {
                return false;
            }

            var consulta = new QueryExpression("dgt_fluxo")
            {
                ColumnSet = new ColumnSet("dgt_definicaojson", "dgt_versao", "dgt_situacao")
            };
            consulta.Criteria.AddCondition("dgt_processo", ConditionOperator.Equal, processoId);
            var versoes = sistema.RetrieveMultiple(consulta).Entities;

            return versoes
                .Where(item => item.GetAttributeValue<int>("dgt_versao") == versao
                               || string.Equals(item.GetAttributeValue<string>("dgt_situacao"), "publicado", StringComparison.OrdinalIgnoreCase))
                .Any(item => ChamarIntegracao.ScriptPermite(item.GetAttributeValue<string>("dgt_definicaojson"), elementoId, nome));
        }

        private static string LerRegras(IOrganizationService sistema, Guid integracaoId)
        {
            try
            {
                var linha = sistema.Retrieve(IntegracaoConector.TabelaConfiguracao, integracaoId, new ColumnSet("dgt_configuracaojson"));
                return linha.GetAttributeValue<string>("dgt_configuracaojson") ?? string.Empty;
            }
            catch (Exception)
            {
                // Coluna ainda não criada: segue com o cabeçalho padrão.
                return string.Empty;
            }
        }

        private static void Enviar(string metodo, string url, string corpo, string tipo, string cabecalho, string token, string segredo, out int status, out string conteudo)
        {
            status = 0;
            conteudo = string.Empty;
            try
            {
                using (var requisicao = new HttpRequestMessage(new HttpMethod(metodo), url))
                {
                    if (tipo == "entraId")
                    {
                        requisicao.Headers.TryAddWithoutValidation("Authorization", "Bearer " + token);
                    }
                    else if (tipo == "cabecalho" && !string.IsNullOrEmpty(segredo))
                    {
                        requisicao.Headers.TryAddWithoutValidation(cabecalho, segredo);
                    }
                    requisicao.Headers.TryAddWithoutValidation("Accept", "application/json");
                    if (metodo != "GET")
                    {
                        requisicao.Content = new StringContent(corpo.Length > 0 ? corpo : "{}", Encoding.UTF8, "application/json");
                    }
                    using (var resposta = Http.SendAsync(requisicao).GetAwaiter().GetResult())
                    {
                        status = (int)resposta.StatusCode;
                        conteudo = resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult() ?? string.Empty;
                    }
                }
            }
            catch (Exception ex)
            {
                status = 0;
                conteudo = ex.GetType().Name;
            }
        }

        private static void Registrar(IOrganizationService sistema, ITracingService tracing, string nome, Guid registroId, string codigoRegistro, string elementoId, string corpo, string mensagem)
        {
            try
            {
                sistema.Create(new Entity(IntegracaoConector.TabelaEntrada)
                {
                    ["dgt_name"] = IntegracaoConector.Truncar($"{nome} · {codigoRegistro} · script", 200),
                    ["dgt_integracao"] = nome,
                    ["dgt_rota"] = ChamarIntegracao.Rota,
                    ["dgt_idexterno"] = IntegracaoConector.Truncar(registroId + "|" + elementoId, 100),
                    ["dgt_payloadjson"] = IntegracaoConector.Truncar(corpo, ChamarIntegracao.LimiteCorpo),
                    ["dgt_situacao"] = IntegracaoConector.Processado,
                    ["dgt_mensagem"] = IntegracaoConector.Truncar(mensagem, 4000),
                    ["dgt_registroid"] = registroId.ToString(),
                    ["dgt_registrocodigo"] = IntegracaoConector.Truncar(codigoRegistro, 50),
                    ["dgt_processadoem"] = DateTime.UtcNow
                });
            }
            catch (Exception ex)
            {
                tracing.Trace("Não foi possível registrar o envio em {0} ({1}).", IntegracaoConector.TabelaEntrada, ex.GetType().Name);
            }
        }

        private static void RegistrarFalha(IOrganizationService sistema, ITracingService tracing, string nome, Guid registroId, string codigoRegistro, string elementoId, string metodo, string url, int status, string retorno)
        {
            try
            {
                sistema.Create(new Entity(IntegracaoConector.TabelaErro)
                {
                    ["dgt_name"] = IntegracaoConector.Truncar($"{nome} · {codigoRegistro}", 100),
                    ["dgt_dataocorrencia"] = DateTime.UtcNow,
                    ["dgt_fluxo"] = IntegracaoConector.Truncar("Integração " + nome, 100),
                    ["dgt_etapa"] = IntegracaoConector.Truncar("script · " + elementoId, 100),
                    ["dgt_entidade"] = IntegracaoConector.TabelaRegistro,
                    ["dgt_registroid"] = registroId.ToString(),
                    ["dgt_mensagemerro"] = IntegracaoConector.Truncar(IntegracaoConector.SemSegredos(status > 0 ? "HTTP " + status + ": " + retorno : "Sem resposta: " + retorno), 2000),
                    ["dgt_detalhes"] = IntegracaoConector.Truncar(IntegracaoConector.SemSegredos(
                        "Registro " + codigoRegistro + "\n" + metodo + " " + url + (status > 0 ? "\nHTTP " + status : "")), 2000)
                });
            }
            catch (Exception ex)
            {
                tracing.Trace("Não foi possível registrar a falha em {0} ({1}).", IntegracaoConector.TabelaErro, ex.GetType().Name);
            }
        }
    }
}
