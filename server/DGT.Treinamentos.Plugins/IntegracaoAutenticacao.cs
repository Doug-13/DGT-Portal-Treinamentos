using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Text;
using Microsoft.Xrm.Sdk;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // AUTENTICAÇÃO DO CONECTOR DAS INTEGRAÇÕES
    //
    // Usado por IntegracaoSaidaPlugin (envio) e GerenciarIntegracaoPlugin
    // (botão "Verificar", que só pede o token: nunca chama o sistema de fora).
    //
    //   entraId    token do Entra ID (client credentials) com tenantId,
    //              clientId e recurso das regras + o segredo protegido;
    //   cabecalho  o segredo vai no cabeçalho indicado (sem token);
    //   nenhuma.
    // O segredo e o token NUNCA vão para log, mensagem, URL ou registro.
    // ================================================================
    internal static class IntegracaoAutenticacao
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(30) };

        // Token por integração, reaproveitado enquanto válido.
        private static readonly Dictionary<string, Tuple<string, DateTime>> Tokens = new Dictionary<string, Tuple<string, DateTime>>();
        private static readonly object TravaTokens = new object();

        // Token conforme a autenticação. Vazio + erro vazio = sem credencial.
        internal static string Token(string integracao, string segredo, JObject autenticacao, ITracingService tracing, out string erro, bool semCache = false)
        {
            erro = string.Empty;
            var tipo = autenticacao != null ? ((string)autenticacao["tipo"] ?? "nenhuma").Trim() : "nenhuma";

            if (tipo == "nenhuma")
            {
                return string.Empty;
            }
            if (string.IsNullOrWhiteSpace(segredo))
            {
                erro = "Segredo não salvo em Integrações › " + integracao + ".";
                return string.Empty;
            }
            if (tipo == "cabecalho")
            {
                return string.Empty;
            }
            if (tipo != "entraId")
            {
                erro = "Tipo de autenticação desconhecido: " + tipo + ".";
                return string.Empty;
            }

            var tenant = ((string)autenticacao["tenantId"] ?? string.Empty).Trim();
            var clientId = ((string)autenticacao["clientId"] ?? string.Empty).Trim();
            var recurso = ((string)autenticacao["recurso"] ?? string.Empty).Trim();
            Guid ignorado;
            if (!Guid.TryParse(tenant, out ignorado) || !Guid.TryParse(clientId, out ignorado) || !recurso.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                erro = "Autenticação Entra ID incompleta (tenantId, clientId e recurso) nas regras de " + integracao + ".";
                return string.Empty;
            }

            var chaveCache = integracao + "|" + clientId + "|" + recurso;
            lock (TravaTokens)
            {
                Tuple<string, DateTime> guardado;
                if (!semCache && Tokens.TryGetValue(chaveCache, out guardado) && guardado.Item2 > DateTime.UtcNow.AddMinutes(2))
                {
                    return guardado.Item1;
                }
            }

            try
            {
                using (var requisicao = new HttpRequestMessage(HttpMethod.Post, "https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/token"))
                {
                    requisicao.Content = new StringContent(IntegracaoConector.CorpoToken(clientId, segredo, recurso), Encoding.UTF8, "application/x-www-form-urlencoded");
                    using (var resposta = Http.SendAsync(requisicao).GetAwaiter().GetResult())
                    {
                        var conteudo = resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult() ?? string.Empty;
                        if (!resposta.IsSuccessStatusCode)
                        {
                            string descricao = string.Empty;
                            try { descricao = (string)JObject.Parse(conteudo)["error_description"] ?? string.Empty; } catch (JsonException) { }
                            erro = "Entra ID recusou o aplicativo (HTTP " + (int)resposta.StatusCode + "): " + IntegracaoConector.Truncar(descricao.Split('\r', '\n')[0], 300);
                            return string.Empty;
                        }
                        var json = JObject.Parse(conteudo);
                        var token = (string)json["access_token"] ?? string.Empty;
                        var expira = DateTime.UtcNow.AddSeconds((int?)json["expires_in"] ?? 3000);
                        lock (TravaTokens)
                        {
                            Tokens[chaveCache] = Tuple.Create(token, expira);
                        }
                        return token;
                    }
                }
            }
            catch (Exception ex)
            {
                tracing.Trace("Conector: falha ao obter o token ({0}).", ex.GetType().Name);
                erro = "Sem resposta do Entra ID ao pedir o token (" + ex.GetType().Name + ").";
                return string.Empty;
            }
        }
    }
}
