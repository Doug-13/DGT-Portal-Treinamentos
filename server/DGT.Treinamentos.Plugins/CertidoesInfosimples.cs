using System;
using System.Globalization;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // FORNECEDORES — certidões pela Infosimples (regras PURAS, testadas
    // em server/DGT.Treinamentos.Plugins.Tests).
    // ================================================================
    public static class CertidoesInfosimples
    {
        public const string CodigoImprobidade = "cnj_improbidade";

        // Códigos de instabilidade da FONTE (não do cadastro): o plugin
        // tenta a rota alternativa da certidão, quando houver, e avisa
        // "tente de novo mais tarde".
        //   600 erro inesperado · 605 tempo esgotado · 609 tentativas
        //   excedidas · 610 falha no captcha · 611 dados incompletos na
        //   origem · 613 bloqueio temporário · 614 erro no site de origem ·
        //   615 site de origem indisponível
        public static bool Transitorio(int codigo)
        {
            return codigo == 600 || codigo == 605 || codigo == 609 || codigo == 610
                || codigo == 611 || codigo == 613 || codigo == 614 || codigo == 615;
        }

        // CNJ — improbidade administrativa (rota cnj/improbidade). A fonte não
        // tem "situacao" nem "consta": devolve certidao_negativa,
        // certidao_positiva, registros e registros_lista (sem isso o
        // resultado caía em "Verificar" e o documento não entrava sozinho).
        // Ordem: negativa → positiva → quantidade de registros. null = a
        // fonte não deixou claro (continua "Verificar"). Da lista só conta a
        // quantidade: nomes e CPF/CNPJ dos condenados nunca são lidos.
        public static bool? ResultadoImprobidade(JObject d, out string situacao)
        {
            situacao = string.Empty;
            if (d == null) { return null; }

            var negativa = Booleano(d["certidao_negativa"]);
            var positiva = Booleano(d["certidao_positiva"]);
            var registros = Quantidade(d["registros"]) ?? Quantidade(d["registros_lista"]);

            bool? regular = negativa.HasValue ? negativa
                : positiva.HasValue ? !positiva.Value
                : registros.HasValue ? registros.Value == 0
                : (bool?)null;

            if (regular == true)
            {
                situacao = "Nada consta (certidão negativa)";
            }
            else if (regular == false)
            {
                situacao = registros.HasValue && registros.Value > 0
                    ? $"Consta: {registros.Value} registro(s) de condenação por improbidade"
                    : "Consta registro de condenação por improbidade (certidão positiva)";
            }
            return regular;
        }

        // true/false, "true"/"false", "sim"/"não", "S"/"N", 1/0. Texto longo
        // (ex.: o conteúdo da certidão) ou vazio = não decide.
        private static bool? Booleano(JToken token)
        {
            if (token == null || token.Type == JTokenType.Null) { return null; }
            if (token.Type == JTokenType.Boolean) { return (bool)token; }
            if (token.Type == JTokenType.Integer)
            {
                var n = (long)token;
                return n == 1 ? true : n == 0 ? (bool?)false : null;
            }
            if (token.Type == JTokenType.String)
            {
                var t = ((string)token ?? string.Empty).Trim().ToLowerInvariant();
                if (t == "true" || t == "sim" || t == "s" || t == "1") { return true; }
                if (t == "false" || t == "nao" || t == "não" || t == "n" || t == "0") { return false; }
            }
            return null;
        }

        // Número, texto numérico ou lista (conta os itens).
        private static int? Quantidade(JToken token)
        {
            if (token == null || token.Type == JTokenType.Null) { return null; }
            if (token.Type == JTokenType.Integer) { return (int)(long)token; }
            if (token.Type == JTokenType.Array) { return ((JArray)token).Count; }
            if (token.Type == JTokenType.String)
            {
                int n;
                if (int.TryParse(((string)token).Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out n)) { return n; }
            }
            return null;
        }
    }
}
