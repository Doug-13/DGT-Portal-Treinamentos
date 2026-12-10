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
    // FORNECEDORES — ficha assinada no Clicksign, declarações do item 8,
    // representante x QSA e erro 611 da Infosimples (regras PURAS, sem
    // Dataverse; testadas em server/DGT.Treinamentos.Plugins.Tests).
    //
    // dgt_fornecedor.dgt_declaracoes (JSON):
    //   { aceitas, representante, cargo, local, data,
    //     situacao: "Aguardando assinatura" | "Aceitas no formulário" | "Assinadas",
    //     assinadoEm, envelopeId, documentoId, documentoUrl }
    // Sem CPF, sem e-mail.
    // ================================================================
    public static class FichaFornecedorClicksign
    {
        public const string SituacaoAguardando = "Aguardando assinatura";
        public const string SituacaoFormulario = "Aceitas no formulário";
        public const string SituacaoAssinadas = "Assinadas";

        // Tipo do documento criado pela ação receberFichaAssinada. O
        // segundo nome é o da sugestão antiga de "Criar sugestões".
        public const string TipoFichaAssinada = "Ficha cadastral assinada (SUP-CPL-01)";
        public static readonly string[] NomesTipoFichaAssinada =
        {
            TipoFichaAssinada,
            "Ficha de Cadastro SUP-CPL-01 assinada"
        };

        public const string ResponsavelAutomatico = "Clicksign (automático)";

        // Resultado gravado em dgt_fornecedor.dgt_representanteqsa (sem nomes).
        public const string QsaConsta = "Consta";
        public const string QsaNaoConsta = "Não consta";
        public const string QsaSemDados = "Sem QSA";

        // Item 8 da ficha. Sem a pergunta de aceite (ela saiu do Forms:
        // a assinatura vem pelo Clicksign) as declarações ficam
        // "Aguardando assinatura"; respostas antigas, com a pergunta,
        // seguem como antes.
        public static JObject Declaracoes(JObject ficha, string representante, string cargo, string local, DateTime hojeBrasilia)
        {
            var temPergunta = ficha != null && ficha["declaracoesAceitas"] != null && ficha["declaracoesAceitas"].Type != JTokenType.Null;
            var aceitas = temPergunta && Aceite(ficha["declaracoesAceitas"]);
            return new JObject
            {
                ["aceitas"] = aceitas,
                ["representante"] = representante ?? string.Empty,
                ["cargo"] = cargo ?? string.Empty,
                ["local"] = local ?? string.Empty,
                ["data"] = hojeBrasilia.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                ["situacao"] = temPergunta ? (aceitas ? SituacaoFormulario : string.Empty) : SituacaoAguardando
            };
        }

        public static bool Aceite(JToken token)
        {
            if (token == null || token.Type == JTokenType.Null) { return false; }
            if (token.Type == JTokenType.Boolean) { return (bool)token; }
            var v = SemAcento(token.Type == JTokenType.String ? (string)token : token.ToString()).Trim().ToUpperInvariant();
            return v.StartsWith("SIM", StringComparison.Ordinal) || v.StartsWith("DECLARO", StringComparison.Ordinal) || v.StartsWith("ACEIT", StringComparison.Ordinal) || v == "TRUE";
        }

        public static JObject LerDeclaracoes(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) { return new JObject(); }
            try
            {
                return JObject.Parse(json);
            }
            catch (JsonException)
            {
                return new JObject();
            }
        }

        // Mesmo envelope já recebido (o webhook do Clicksign pode repetir).
        public static bool EnvelopeJaRecebido(JObject declaracoes, string envelopeId)
        {
            var anterior = declaracoes?["envelopeId"]?.Type == JTokenType.String ? (string)declaracoes["envelopeId"] : string.Empty;
            return !string.IsNullOrWhiteSpace(envelopeId)
                && string.Equals(anterior.Trim(), envelopeId.Trim(), StringComparison.OrdinalIgnoreCase);
        }

        public static JObject MarcarAssinadas(JObject declaracoes, string envelopeId, DateTime assinadoEm, string documentoId, string documentoUrl)
        {
            var d = (JObject)(declaracoes ?? new JObject()).DeepClone();
            d["aceitas"] = true;
            d["situacao"] = SituacaoAssinadas;
            d["assinadoEm"] = assinadoEm.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);
            d["envelopeId"] = envelopeId ?? string.Empty;
            d["documentoId"] = documentoId ?? string.Empty;
            d["documentoUrl"] = documentoUrl ?? string.Empty;
            return d;
        }

        // Reenvio da ficha (enviarFichaAssinatura): volta para "Aguardando
        // assinatura" e marca a data do reenvio. A assinatura anterior sai do
        // JSON (o documento assinado antigo continua na aba Documentos), e o
        // envelope novo NÃO entra aqui: fica em dgt_assinaturaid, para o
        // webhook dele não ser tomado como repetido (EnvelopeJaRecebido).
        public static JObject MarcarReenviada(JObject declaracoes, DateTime hojeBrasilia)
        {
            var d = (JObject)(declaracoes ?? new JObject()).DeepClone();
            d["aceitas"] = false;
            d["situacao"] = SituacaoAguardando;
            d.Remove("assinadoEm");
            d.Remove("envelopeId");
            d.Remove("documentoId");
            d.Remove("documentoUrl");
            d["reenviadaEm"] = hojeBrasilia.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            return d;
        }

        // Validação da entrada de receberFichaAssinada. Vazio = ok.
        public static string ValidarAssinatura(string protocolo, string envelopeId, string assinadoEm, string arquivoUrl, out DateTime quando)
        {
            quando = DateTime.MinValue;
            if (string.IsNullOrWhiteSpace(protocolo)) { return "protocolo não informado (FORN-AAAA-NNNN)."; }
            if (string.IsNullOrWhiteSpace(envelopeId)) { return "envelopeId não informado."; }
            if (string.IsNullOrWhiteSpace(arquivoUrl) || !arquivoUrl.Trim().StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                return "arquivo.url deve ser o link https do PDF assinado salvo no SharePoint.";
            }
            if (!DateTime.TryParse(assinadoEm, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out quando))
            {
                return "assinadoEm inválido (use ISO 8601, ex.: 2026-12-08T14:30:00Z).";
            }
            return string.Empty;
        }

        // ------------------------------------------------------------
        // Representante legal x QSA (Receita / CNPJá)
        // ------------------------------------------------------------

        // Sem acento, maiúsculas, espaços padronizados.
        public static string NomeNormalizado(string nome) =>
            Regex.Replace(SemAcento(nome ?? string.Empty).ToUpperInvariant(), @"\s+", " ").Trim();

        // "" = sem representante na ficha (nada a comparar).
        public static string RepresentanteNoQsa(string representante, IEnumerable<string> nomesQsa)
        {
            var rep = NomeNormalizado(representante);
            if (rep.Length == 0) { return string.Empty; }
            var nomes = (nomesQsa ?? Enumerable.Empty<string>()).Select(NomeNormalizado).Where(n => n.Length > 0).ToList();
            if (nomes.Count == 0) { return QsaSemDados; }
            return nomes.Contains(rep) ? QsaConsta : QsaNaoConsta;
        }

        // Nomes do QSA na resposta do CNPJá (company.members[].person.name).
        // Só os nomes, para a comparação: nada é gravado.
        public static List<string> NomesDoQsa(JObject office)
        {
            var membros = (office?["company"] as JObject)?["members"] as JArray ?? new JArray();
            return membros.OfType<JObject>()
                .Select(m => (m["person"] as JObject)?["name"])
                .Where(t => t != null && t.Type == JTokenType.String)
                .Select(t => (string)t)
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .ToList();
        }

        // ------------------------------------------------------------
        // Infosimples 611 ("dados incompletos"): é cobrado. O lote para de
        // tentar depois de N erros 611 seguidos na mesma certidão.
        // ------------------------------------------------------------
        public const int Max611Seguidos = 2;

        // resultados: as últimas consultas da certidão, da mais nova para a
        // mais antiga (dgt_resultado + resumo).
        public static bool Pular611(IEnumerable<KeyValuePair<string, string>> resultados, int maximo = Max611Seguidos)
        {
            var seguidos = 0;
            foreach (var r in resultados ?? Enumerable.Empty<KeyValuePair<string, string>>())
            {
                if (r.Key == "Erro" && (r.Value ?? string.Empty).Contains("Infosimples (611)"))
                {
                    seguidos++;
                    if (seguidos >= maximo) { return true; }
                    continue;
                }
                break;
            }
            return false;
        }

        public static string Mensagem611 =>
            "Dados incompletos na fonte (código 611): a Infosimples não conseguiu completar a consulta com os dados do cadastro. " +
            "Confira UF, cidade e inscrições do fornecedor ou emita a certidão no site do órgão e registre em Documentos.";

        private static string SemAcento(string texto)
        {
            var decomposto = (texto ?? string.Empty).Normalize(NormalizationForm.FormD);
            var sb = new StringBuilder(decomposto.Length);
            foreach (var ch in decomposto)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark) { sb.Append(ch); }
            }
            return sb.ToString().Normalize(NormalizationForm.FormC);
        }
    }
}
