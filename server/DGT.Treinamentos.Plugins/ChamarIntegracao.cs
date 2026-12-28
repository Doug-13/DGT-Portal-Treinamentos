using System;
using System.Linq;
using System.Text.RegularExpressions;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // REGRAS PURAS da Custom API dgt_ChamarIntegracao (sem Dataverse,
    // testadas em DGT.Treinamentos.Plugins.Tests).
    //
    // A tarefa "Executar script" do fluxo pode liberar integrações
    // (Integrações no portal). O script monta os dados e chama
    //   await DGT.integracao('NOME-DA-INTEGRACAO', corpo, { caminho, metodo })
    // e o SERVIDOR faz a chamada com o endereço e o segredo da integração.
    // O segredo nunca passa pelo navegador.
    // ================================================================
    internal static class ChamarIntegracao
    {
        internal const string NomeApi = "dgt_ChamarIntegracao";
        internal const string Rota = "script";

        // Cabeçalho padrão quando a integração não tem regras de
        // autenticação (webhooks da MAAX, como o CIGAM-BOM).
        internal const string CabecalhoPadrao = "x-webhook-token";

        internal const int LimiteCorpo = 100000;
        internal const int LimiteResposta = 100000;

        private static readonly string[] Metodos = { "POST", "PUT", "PATCH", "GET" };
        private static readonly Regex CaminhoValido = new Regex(@"^[A-Za-z0-9_\-.~/]{1,300}$", RegexOptions.Compiled);
        private static readonly Regex CabecalhoValido = new Regex(@"^[A-Za-z0-9-]{1,60}$", RegexOptions.Compiled);
        private const string PrefixoFluxo = "processo-";

        internal static string NormalizarNome(string nome)
        {
            return (nome ?? string.Empty).Trim().ToUpperInvariant();
        }

        // POST (padrão), PUT, PATCH ou GET. Outro valor = vazio (recusa).
        internal static string Metodo(string metodo)
        {
            var valor = (metodo ?? string.Empty).Trim().ToUpperInvariant();
            if (valor.Length == 0)
            {
                return "POST";
            }
            return Metodos.Contains(valor) ? valor : string.Empty;
        }

        // Endereço da integração + caminho opcional do script
        // (ex.: "oportunidades/criar"). Sem parâmetros, sem "..", sem host.
        internal static string MontarUrl(string baseUrl, string caminho, out string erro)
        {
            erro = string.Empty;
            var baseLimpa = (baseUrl ?? string.Empty).Trim().TrimEnd('/');
            var informado = (caminho ?? string.Empty).Trim();
            var parte = informado.Trim('/');
            if (parte.Length == 0)
            {
                return baseLimpa;
            }
            // "//host/x" (endereço de outro servidor) é recusado antes de
            // tirar as barras das pontas.
            if (!CaminhoValido.IsMatch(parte) || parte.Contains("..") || informado.Contains("//"))
            {
                erro = "Caminho inválido: use só letras, números e / - _ . ~ (sem ?, # ou ..).";
                return string.Empty;
            }
            return baseLimpa + "/" + parte;
        }

        // Id do processo e versão do fluxo gravados no estado do registro
        // (fluxoId "processo-<guid>", fluxoVersao n).
        internal static bool VersaoDoEstado(string fluxoEstadoJson, out Guid processoId, out int versao)
        {
            processoId = Guid.Empty;
            versao = 0;
            if (string.IsNullOrWhiteSpace(fluxoEstadoJson))
            {
                return false;
            }
            try
            {
                var estado = JObject.Parse(fluxoEstadoJson);
                var fluxoId = ((string)estado["fluxoId"] ?? string.Empty).Trim();
                if (!fluxoId.StartsWith(PrefixoFluxo, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }
                versao = (int?)estado["fluxoVersao"] ?? 0;
                return Guid.TryParse(fluxoId.Substring(PrefixoFluxo.Length), out processoId) && versao > 0;
            }
            catch (JsonException)
            {
                return false;
            }
        }

        // A tarefa (elementoId) desta versão do fluxo é um "Executar
        // script" que libera ESTA integração? É o que impede chamar
        // qualquer integração por fora do fluxo.
        internal static bool ScriptPermite(string definicaoJson, string elementoId, string integracao)
        {
            var nome = NormalizarNome(integracao);
            var id = (elementoId ?? string.Empty).Trim();
            if (nome.Length == 0 || id.Length == 0 || string.IsNullOrWhiteSpace(definicaoJson))
            {
                return false;
            }
            try
            {
                var definicao = JObject.Parse(definicaoJson);
                var elemento = (definicao["elementos"] as JArray ?? new JArray())
                    .OfType<JObject>()
                    .FirstOrDefault(item => string.Equals((string)item["id"], id, StringComparison.Ordinal));
                if (elemento == null
                    || !string.Equals((string)elemento["tipo"], "tarefaSistema", StringComparison.Ordinal)
                    || !string.Equals((string)elemento["acaoSistema"], "executarScript", StringComparison.Ordinal))
                {
                    return false;
                }
                var script = elemento["script"] as JObject;
                if (script == null || !string.IsNullOrWhiteSpace((string)script["acaoNativa"]))
                {
                    return false;
                }
                return (script["integracoes"] as JArray ?? new JArray())
                    .Select(item => NormalizarNome((string)item))
                    .Any(item => item == nome);
            }
            catch (JsonException)
            {
                return false;
            }
        }

        // Autenticação da chamada: a das regras do conector da integração
        // (cabecalho / entraId / nenhuma) ou, sem regras, o segredo no
        // cabeçalho x-webhook-token.
        internal static JObject Autenticacao(string configuracaoJson)
        {
            if (!string.IsNullOrWhiteSpace(configuracaoJson))
            {
                try
                {
                    var regras = JObject.Parse(configuracaoJson);
                    var autenticacao = regras["autenticacao"] as JObject;
                    if (autenticacao != null && !string.IsNullOrWhiteSpace((string)autenticacao["tipo"]))
                    {
                        return autenticacao;
                    }
                }
                catch (JsonException)
                {
                    // Regras inválidas: segue com o padrão.
                }
            }
            return new JObject { ["tipo"] = "cabecalho", ["cabecalho"] = CabecalhoPadrao };
        }

        // Nome do cabeçalho do segredo (vazio = inválido).
        internal static string NomeCabecalho(JObject autenticacao)
        {
            var nome = ((string)autenticacao?["cabecalho"] ?? CabecalhoPadrao).Trim();
            return CabecalhoValido.IsMatch(nome) ? nome : string.Empty;
        }

        // Resposta devolvida ao script: { ok, status, dados, texto }.
        internal static JObject Resposta(int status, string conteudo)
        {
            var texto = IntegracaoConector.SemSegredos(conteudo ?? string.Empty);
            JToken dados = JValue.CreateNull();
            if (texto.Trim().Length > 0)
            {
                try { dados = JToken.Parse(texto); } catch (JsonException) { dados = JValue.CreateNull(); }
            }
            return new JObject
            {
                ["ok"] = status >= 200 && status < 300,
                ["status"] = status,
                ["dados"] = dados,
                ["texto"] = IntegracaoConector.Truncar(texto, LimiteResposta)
            };
        }
    }
}
