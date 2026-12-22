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

        // Ordem de escolha quando os dois tipos existem (menor = preferido):
        // ativo antes de inativo; o nome atual antes do antigo.
        public static int PrioridadeTipoFichaAssinada(string nome, bool ativo)
        {
            var atual = string.Equals((nome ?? string.Empty).Trim(), TipoFichaAssinada, StringComparison.OrdinalIgnoreCase);
            return (ativo ? 0 : 2) + (atual ? 0 : 1);
        }

        public const string ResponsavelAutomatico = "Clicksign (automático)";

        // Resultado gravado em dgt_fornecedor.dgt_representanteqsa (sem nomes).
        public const string QsaConsta = "Consta";
        public const string QsaNaoConsta = "Não consta";
        public const string QsaSemDados = "Sem QSA";
        // Semelhança parcial: mostra alerta para conferência manual, mas não
        // exige procuração sozinha.
        public const string QsaConferir = "Conferir";
        // Marcado pelo analista no portal ("Conferido: tem poderes"): a consulta
        // CNPJ não sobrescreve.
        public const string QsaConferido = "Conferido";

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

        // Texto de um valor do payload. JObject.Parse transforma texto ISO
        // ("2026-12-22T13:31:19.285-03:00") em token de DATA; ToString() desse
        // token devolvia o valor entre aspas e a data era recusada. Data vira
        // ISO 8601 do mesmo instante.
        public static string TextoDoToken(JToken token)
        {
            if (token == null || token.Type == JTokenType.Null) { return string.Empty; }
            if (token.Type == JTokenType.String) { return (string)token; }
            if (token.Type == JTokenType.Date)
            {
                var valor = ((JValue)token).Value;
                if (valor is DateTimeOffset) { return ((DateTimeOffset)valor).ToString("o", CultureInfo.InvariantCulture); }
                if (valor is DateTime) { return ((DateTime)valor).ToString("o", CultureInfo.InvariantCulture); }
            }
            return token.ToString(Formatting.None);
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

        // Partículas ignoradas na comparação por palavras.
        private static readonly HashSet<string> Particulas = new HashSet<string>(StringComparer.Ordinal) { "DA", "DE", "DO", "DAS", "DOS", "E" };

        // Palavras do nome, sem partículas e sem pontuação ("J." → "J").
        public static List<string> PalavrasDoNome(string nome) =>
            Regex.Replace(NomeNormalizado(nome), @"[^A-Z0-9 ]", " ")
                .Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)
                .Where(p => !Particulas.Contains(p))
                .ToList();

        // Mesma palavra, ou inicial abreviada ("J" casa com "JOSE").
        private static bool PalavraCasa(string a, string b) =>
            a == b || (a.Length == 1 && b.StartsWith(a, StringComparison.Ordinal)) || (b.Length == 1 && a.StartsWith(b, StringComparison.Ordinal));

        // Comparação por palavras de um nome digitado com um nome do QSA:
        //   Consta   → primeiro e último nome batem e todas as palavras
        //              digitadas estão no nome do QSA;
        //   Conferir → primeiro nome bate e mais alguma palavra, mas não
        //              tudo (ex.: sobrenome a mais ou a menos);
        //   Não consta → o resto (inclusive só o primeiro nome igual).
        private static string CompararNome(List<string> digitado, List<string> qsa)
        {
            if (digitado.Count == 0 || qsa.Count == 0) { return QsaNaoConsta; }
            var primeiro = PalavraCasa(digitado[0], qsa[0]);
            var ultimo = PalavraCasa(digitado[digitado.Count - 1], qsa[qsa.Count - 1]);
            var presentes = digitado.Count(d => qsa.Any(q => PalavraCasa(d, q)));
            if (primeiro && ultimo && presentes == digitado.Count && digitado.Count >= 2) { return QsaConsta; }
            if (primeiro && presentes >= 2) { return QsaConferir; }
            return QsaNaoConsta;
        }

        // "" = sem representante na ficha (nada a comparar). Compara com todos
        // os nomes do QSA e fica com o melhor resultado.
        public static string RepresentanteNoQsa(string representante, IEnumerable<string> nomesQsa)
        {
            var rep = PalavrasDoNome(representante);
            if (rep.Count == 0) { return string.Empty; }
            var nomes = (nomesQsa ?? Enumerable.Empty<string>()).Select(PalavrasDoNome).Where(n => n.Count > 0).ToList();
            if (nomes.Count == 0) { return QsaSemDados; }
            var resultados = nomes.Select(n => CompararNome(rep, n)).ToList();
            if (resultados.Contains(QsaConsta)) { return QsaConsta; }
            return resultados.Contains(QsaConferir) ? QsaConferir : QsaNaoConsta;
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
