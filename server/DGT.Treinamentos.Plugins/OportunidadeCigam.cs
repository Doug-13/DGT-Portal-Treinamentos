using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // OPORTUNIDADE NO CIGAM (API oficial, sem MAAX) — regras puras
    //
    // Momento: DEIP aprovada na Proposta Técnica (tarefa nativa
    // "Criar oportunidade no CIGAM" do fluxo). O B.O.M. é outro momento
    // (webhook MAAX, Orçamento de Projetos).
    //
    // Campos lidos dos valores da Proposta Técnica (vindos do CRM):
    //   cigamCliente        código da pessoa (Conta › Código CIGAM)
    //   cigamContato        <cliente>-<sequência> (Contato › Código CIGAM)
    //   cigamRepresentante  código do representante (Usuário › Representante CIGAM)
    //   oportunidade, numeroCrm, dataPrevistaFechamento, temperatura
    //
    // API: POST {base}/genericos/ge/Login/Autenticar  → hash
    //      POST {base}/comercial/ve/Oportunidade/Criar → data.codigoOportunidade
    // TotalVenda é ignorado pela API (o valor vem do orçamento do B.O.M.).
    // ================================================================
    internal static class OportunidadeCigam
    {
        internal const string Integracao = "CIGAM-OPORTUNIDADE";
        internal const string Rota = "oportunidade-cigam";
        internal const string CampoNumero = "cigamOportunidade";

        private static readonly Regex Codigo = new Regex("^[0-9A-Za-z]{1,6}$");
        private static readonly Regex Controle = new Regex("^[0-9A-Za-z]{1,3}$");

        internal sealed class Parametros
        {
            public string Situacao = "EA";
            public string UnidadeNegocio = "001";
            public string EventoGerador = "LEAD";
        }

        internal sealed class Resultado
        {
            public JObject Corpo;
            public readonly List<string> Erros = new List<string>();
        }

        // Temperatura do Funil (CRM) → conceito do CIGAM.
        internal static string Conceito(string temperatura)
        {
            var t = SemAcento(temperatura);
            if (t.Length == 0) { return string.Empty; }
            if (t.Contains("MUITO")) { return "25"; }
            if (t.StartsWith("QUENT")) { return "20"; }
            if (t.StartsWith("MORN")) { return "15"; }
            if (t.StartsWith("FRI")) { return "10"; }
            return string.Empty;
        }

        // "001329-1" → 1; "1" → 1. Devolve 0 se não der para ler, e o cliente do prefixo.
        internal static int SequenciaContato(string valor, out string clienteDoContato)
        {
            clienteDoContato = string.Empty;
            var v = (valor ?? string.Empty).Trim();
            var traco = v.LastIndexOf('-');
            var seq = traco >= 0 ? v.Substring(traco + 1) : v;
            if (traco > 0) { clienteDoContato = v.Substring(0, traco).Trim(); }
            int n;
            return int.TryParse(seq, NumberStyles.None, CultureInfo.InvariantCulture, out n) && n >= 0 ? n : -1;
        }

        internal static Resultado Montar(JObject valores, Parametros p, DateTime hoje)
        {
            var r = new Resultado();
            Func<string, string> v = chave => Valor(valores, chave);

            var cliente = v("cigamCliente");
            var representante = v("cigamRepresentante");
            string clienteDoContato;
            var contato = SequenciaContato(v("cigamContato"), out clienteDoContato);

            if (!Codigo.IsMatch(cliente))
            {
                r.Erros.Add("a Conta da oportunidade no CRM não tem o Código CIGAM (Conta › Código CIGAM).");
            }
            if (v("cigamContato").Length == 0)
            {
                r.Erros.Add("a oportunidade no CRM não tem contato com Código CIGAM (Contato › Código CIGAM). O CIGAM exige um contato já cadastrado no cliente.");
            }
            else if (contato < 0)
            {
                r.Erros.Add("o Código CIGAM do contato é inválido (esperado <cliente>-<sequência>, ex.: 001329-1).");
            }
            else if (clienteDoContato.Length > 0 && cliente.Length > 0 && !string.Equals(clienteDoContato, cliente, StringComparison.OrdinalIgnoreCase))
            {
                r.Erros.Add($"o contato é do cliente {clienteDoContato} no CIGAM, mas a Conta é o cliente {cliente}. Escolha um contato da própria Conta.");
            }
            if (!Codigo.IsMatch(representante))
            {
                r.Erros.Add("o dono da oportunidade no CRM não tem o código de representante do CIGAM (Usuário › Representante CIGAM).");
            }
            var situacao = (p.Situacao ?? string.Empty).Trim().ToUpperInvariant();
            var unidade = (p.UnidadeNegocio ?? string.Empty).Trim();
            if (!Controle.IsMatch(situacao)) { r.Erros.Add("informe a situação (controle) da oportunidade na tarefa (ex.: EA)."); }
            if (!Codigo.IsMatch(unidade)) { r.Erros.Add("informe a unidade de negócio na tarefa (ex.: 001)."); }

            var nome = v("oportunidade");
            var numeroCrm = v("numeroCrm");
            var titulo = (numeroCrm.Length > 0 ? numeroCrm + " " : string.Empty) + nome;
            titulo = Regex.Replace(titulo, "\\s+", " ").Trim();
            if (titulo.Length == 0) { r.Erros.Add("a Proposta Técnica não tem o nome do projeto (oportunidade)."); }
            if (titulo.Length > 60) { titulo = titulo.Substring(0, 60).TrimEnd(); }

            if (r.Erros.Count > 0) { return r; }

            var corpo = new JObject
            {
                ["CodigoCliente"] = cliente,
                ["CodigoContato"] = contato,
                ["Titulo"] = new JObject { ["Descricao"] = titulo },
                ["TituloDescricao"] = titulo,
                ["Data"] = hoje.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                ["ControleContato"] = situacao,
                ["CodigoRepresentante"] = representante,
                ["CodigoUnidadeNegocio"] = unidade
            };
            var conceito = Conceito(v("temperatura"));
            if (conceito.Length > 0) { corpo["Conceito"] = conceito; }
            var evento = (p.EventoGerador ?? string.Empty).Trim().ToUpperInvariant();
            if (evento.Length > 0 && evento.Length <= 4) { corpo["EventoGerador"] = evento; }
            DateTime previsao;
            var textoPrevisao = v("dataPrevistaFechamento");
            if (textoPrevisao.Length >= 10
                && DateTime.TryParseExact(textoPrevisao.Substring(0, 10), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out previsao)
                && previsao.Date >= hoje.Date)
            {
                corpo["PrevisaoVenda"] = previsao.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            }
            r.Corpo = corpo;
            return r;
        }

        // Texto do valor; datas (quando o JSON foi lido convertendo datas) voltam em AAAA-MM-DD.
        internal static string Valor(JObject valores, string chave)
        {
            var token = valores == null ? null : valores[chave];
            if (token == null || token.Type == JTokenType.Null) { return string.Empty; }
            if (token.Type == JTokenType.Date) { return ((DateTime)token).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture); }
            return (token.Type == JTokenType.String ? (string)token : token.ToString(Formatting.None)).Trim();
        }

        // Lê os valores do registro sem converter textos em datas.
        internal static JObject LerValores(string json)
        {
            try
            {
                using (var leitor = new JsonTextReader(new System.IO.StringReader(string.IsNullOrWhiteSpace(json) ? "{}" : json)) { DateParseHandling = DateParseHandling.None })
                {
                    return JObject.Load(leitor);
                }
            }
            catch (JsonException)
            {
                return new JObject();
            }
        }

        // Resposta padrão da API: { success, hash, messages[], data }.
        internal static JObject Ler(string resposta)
        {
            try
            {
                var token = JToken.Parse(string.IsNullOrWhiteSpace(resposta) ? "{}" : resposta);
                return token as JObject ?? new JObject { ["valor"] = token };
            }
            catch (JsonException)
            {
                return new JObject();
            }
        }

        internal static string Hash(string resposta)
        {
            var j = Ler(resposta);
            var hash = (string)j["hash"] ?? (string)j["Hash"];
            if (string.IsNullOrWhiteSpace(hash) && j["data"] is JObject dados) { hash = (string)dados["hash"] ?? (string)dados["Hash"]; }
            if (string.IsNullOrWhiteSpace(hash) && j["valor"] != null && j["valor"].Type == JTokenType.String) { hash = (string)j["valor"]; }
            return (hash ?? string.Empty).Trim();
        }

        internal static bool Sucesso(string resposta)
        {
            var s = Ler(resposta)["success"];
            return s != null && s.Type == JTokenType.Boolean && (bool)s;
        }

        internal static string CodigoCriado(string resposta)
        {
            var dados = Ler(resposta)["data"] as JObject;
            var codigo = dados == null ? null : dados["codigoOportunidade"] ?? dados["CodigoOportunidade"];
            return codigo == null ? string.Empty : codigo.ToString().Trim();
        }

        // ---- webhook da MAAX (bots.maaxhub): a automação chama a ferramenta
        //      cigam.standard.criar-oportunidade e devolve o resultado.
        internal static bool EhWebhookMaax(string url)
        {
            return (url ?? string.Empty).IndexOf("/automation/webhook/", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        private static readonly string[] ChavesCodigo = { "codigoOportunidade", "CodigoOportunidade", "codigo_oportunidade", "oportunidade", "Oportunidade", "codigo", "Codigo" };

        // Número da oportunidade em qualquer formato razoável de resposta:
        // { data:{codigoOportunidade} } (API do CIGAM), o mesmo dentro de "resultado"/"output",
        // ou um texto como "Oportunidade 4150 criada".
        internal static string CodigoNaResposta(string resposta)
        {
            var direto = CodigoCriado(resposta);
            if (direto.Length > 0) { return direto; }
            JToken raiz = null;
            try { raiz = JToken.Parse(string.IsNullOrWhiteSpace(resposta) ? "null" : resposta); } catch (JsonException) { raiz = null; }
            if (raiz != null)
            {
                foreach (var chave in ChavesCodigo)
                {
                    var achado = raiz.SelectTokens("$.." + chave).FirstOrDefault(t => (t.Type == JTokenType.Integer || (t.Type == JTokenType.String && Regex.IsMatch(((string)t).Trim(), @"^\d{1,10}$"))) && t.ToString().Trim().TrimStart('0').Length > 0);
                    if (achado != null) { return achado.ToString().Trim(); }
                }
                // texto livre devolvido pela automação (ex.: { "resposta": "Oportunidade 4150 criada" })
                foreach (var t in raiz.SelectTokens("$..*").Where(x => x.Type == JTokenType.String))
                {
                    var m = Regex.Match((string)t, @"(?i)oportunidade\D{0,25}(\d{2,10})");
                    if (m.Success) { return m.Groups[1].Value; }
                }
                return string.Empty;
            }
            var mt = Regex.Match(resposta ?? string.Empty, @"(?i)oportunidade\D{0,25}(\d{2,10})");
            return mt.Success ? mt.Groups[1].Value : string.Empty;
        }

        // success:false explícito em qualquer nível = falha.
        internal static bool FalhaExplicita(string resposta)
        {
            JToken raiz;
            try { raiz = JToken.Parse(string.IsNullOrWhiteSpace(resposta) ? "null" : resposta); } catch (JsonException) { return false; }
            if (raiz == null || raiz.Type == JTokenType.Null) { return false; }
            return raiz.SelectTokens("$..success").Concat(raiz.SelectTokens("$..ok")).Any(t => t.Type == JTokenType.Boolean && !(bool)t);
        }

        // Texto de erro devolvido pela automação/CIGAM (sem token).
        internal static string MensagensWebhook(string resposta)
        {
            var cigam = Mensagens(resposta);
            if (cigam.Length > 0) { return cigam; }
            JToken raiz;
            try { raiz = JToken.Parse(string.IsNullOrWhiteSpace(resposta) ? "null" : resposta); } catch (JsonException) { raiz = null; }
            string texto = string.Empty;
            if (raiz != null && raiz.Type != JTokenType.Null)
            {
                foreach (var chave in new[] { "messages", "message", "mensagem", "erro", "error", "detail" })
                {
                    var t = raiz.SelectTokens("$.." + chave).FirstOrDefault();
                    if (t == null) { continue; }
                    texto = t.Type == JTokenType.Array ? string.Join(" ", t.Values<object>().Select(x => Convert.ToString(x, CultureInfo.InvariantCulture))) : t.ToString();
                    if (texto.Trim().Length > 0) { break; }
                }
            }
            else { texto = resposta ?? string.Empty; }
            texto = texto.Trim();
            return texto.Length > 400 ? texto.Substring(0, 400) : texto;
        }

        // Mensagens do CIGAM, sem hash nem senha (só o texto de "messages").
        internal static string Mensagens(string resposta)
        {
            var lista = Ler(resposta)["messages"] as JArray;
            var texto = lista == null ? string.Empty : string.Join(" ", lista.Select(item => item.Type == JTokenType.String ? (string)item : string.Empty).Where(item => item.Length > 0));
            return texto.Length > 400 ? texto.Substring(0, 400) : texto;
        }

        internal static string SemAcento(string texto)
        {
            var normal = (texto ?? string.Empty).Trim().Normalize(NormalizationForm.FormD);
            var sb = new StringBuilder();
            foreach (var c in normal)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) { sb.Append(c); }
            }
            return sb.ToString().ToUpperInvariant();
        }
    }
}
