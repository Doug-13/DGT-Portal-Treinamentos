using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // CONECTOR DAS INTEGRAÇÕES — regras PURAS (sem Dataverse), testadas
    // em DGT.Treinamentos.Plugins.Tests (net8).
    //
    // Usado por:
    //   IntegracaoSaidaPlugin              saídas (evento → chamada externa)
    //   ProcessarEntradaIntegracaoPlugin   entradas (recebimentos)
    //
    // Os nomes de eventos e marcadores DEVEM ser iguais aos de
    //   services/integracoes/conectorIntegracao.ts
    // ================================================================
    internal static class IntegracaoConector
    {
        internal const string TabelaConfiguracao = "dgt_integracaoconfiguracao";
        internal const string TabelaEntrada = "dgt_integracaoentrada";
        // Falhas de envio: tabela que já existe (Erro de Automação).
        internal const string TabelaErro = "dgt_erroautomacao";
        internal const string TabelaRegistro = "dgt_ambienteregistro";
        internal const string TabelaAmbiente = "dgt_ambiente";

        internal const string EventoInicio = "inicio";
        internal const string EventoEtapa = "etapa";
        internal const string EventoConcluido = "concluido";
        internal const string EventoCancelado = "cancelado";

        // Situações do recebimento.
        internal const string Pendente = "pendente";
        internal const string Processando = "processando";
        internal const string Processado = "processado";
        internal const string Erro = "erro";
        internal const string Ignorado = "ignorado";

        // Reserva abandonada (navegador fechado no meio): volta para a fila.
        internal static readonly TimeSpan ReservaExpira = TimeSpan.FromMinutes(15);

        internal const int MaximoTentativas = 5;

        // Tipos de entrada: abrir registro (padrão) ou avançar a etapa de espera.
        internal const string AcaoCriar = "criar";
        internal const string AcaoAvancar = "avancar";

        // Mesma pasta de AnexosAmbienteService.ts (pastaDoRegistro).
        internal const string PastaRaizAnexos = "Anexos de Ambientes";

        private static readonly Regex Marcador = new Regex(@"\{([^{}]+)\}", RegexOptions.Compiled);

        // Evento de uma alteração do registro (pré → pós). Vazio = nada a enviar.
        // Conclusão e cancelamento têm prioridade sobre a troca de etapa.
        internal static string DetectarEvento(string etapaAntes, string etapaDepois, string situacaoAntes, string situacaoDepois)
        {
            var sitAntes = (situacaoAntes ?? string.Empty).Trim();
            var sitDepois = (situacaoDepois ?? string.Empty).Trim();
            if (!string.Equals(sitAntes, sitDepois, StringComparison.OrdinalIgnoreCase))
            {
                if (string.Equals(sitDepois, "concluido", StringComparison.OrdinalIgnoreCase)) { return EventoConcluido; }
                if (string.Equals(sitDepois, "cancelado", StringComparison.OrdinalIgnoreCase)) { return EventoCancelado; }
            }

            var antes = (etapaAntes ?? string.Empty).Trim();
            var depois = (etapaDepois ?? string.Empty).Trim();
            if (depois.Length == 0 || string.Equals(antes, depois, StringComparison.Ordinal))
            {
                return string.Empty;
            }
            return antes.Length == 0 ? EventoInicio : EventoEtapa;
        }

        internal static string RotuloSituacao(string situacao)
        {
            switch ((situacao ?? string.Empty).Trim())
            {
                case "emAndamento": return "Em andamento";
                case "concluido": return "Concluído";
                case "cancelado": return "Cancelado";
                default: return (situacao ?? string.Empty).Trim();
            }
        }

        // Link para abrir o registro no portal (?ambiente=&registro=).
        internal static string MontarLink(string linkPortal, string ambienteChave, string registroId)
        {
            var baseLink = (linkPortal ?? string.Empty).Trim();
            if (baseLink.Length == 0 || !baseLink.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                return string.Empty;
            }
            var separador = baseLink.IndexOf('?') >= 0 ? "&" : "?";
            return baseLink + separador + "ambiente=" + Uri.EscapeDataString(ambienteChave ?? string.Empty)
                + "&registro=" + Uri.EscapeDataString((registroId ?? string.Empty).Trim('{', '}').ToLowerInvariant());
        }

        // Mesmo critério de segmentoSeguro (AnexosAmbienteService.ts).
        internal static string SegmentoSeguro(string texto)
        {
            var valor = Regex.Replace(texto ?? string.Empty, @"[""*:<>?/\\|#%~&{}]", " ");
            valor = Regex.Replace(valor, "\\s+", " ");
            valor = Regex.Replace(valor, "^[.\\s]+|[.\\s]+$", string.Empty);
            return valor.Length > 120 ? valor.Substring(0, 120) : valor;
        }

        // Link da pasta de anexos do registro no SharePoint ({pastaAnexos}).
        // Site = linkPortal até "/SitePages"; biblioteca = a do ambiente ou
        // "<site>/Shared Documents" (padrão do portal). Vazio sem linkPortal.
        internal static string MontarPastaAnexos(string linkPortal, string biblioteca, string ambienteChave, string codigoRegistro)
        {
            Uri uri;
            if (!Uri.TryCreate((linkPortal ?? string.Empty).Trim(), UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps
                || string.IsNullOrWhiteSpace(codigoRegistro))
            {
                return string.Empty;
            }
            var caminho = uri.AbsolutePath;
            var corte = caminho.IndexOf("/SitePages/", StringComparison.OrdinalIgnoreCase);
            var site = (corte >= 0 ? caminho.Substring(0, corte) : caminho.Substring(0, Math.Max(0, caminho.LastIndexOf('/')))).TrimEnd('/');
            var bib = (biblioteca ?? string.Empty).Trim();
            if (bib.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                Uri bibUri;
                bib = Uri.TryCreate(bib, UriKind.Absolute, out bibUri) ? Uri.UnescapeDataString(bibUri.AbsolutePath) : string.Empty;
            }
            if (bib.Length == 0)
            {
                bib = Uri.UnescapeDataString(site) + "/Shared Documents";
            }
            var segmentos = (bib.TrimEnd('/') + "/" + PastaRaizAnexos + "/" + SegmentoSeguro(ambienteChave) + "/" + SegmentoSeguro(codigoRegistro))
                .Split(new[] { '/' }, StringSplitOptions.RemoveEmptyEntries)
                .Select(Uri.EscapeDataString);
            return "https://" + uri.Host + "/" + string.Join("/", segmentos);
        }

        // {parecerEtapa:<nome da etapa>} = comentário (com os campos preenchidos) da ação mais
        // recente executada naquela etapa, lido do histórico do fluxo. Serve para levar o parecer
        // mesmo depois que o fluxo volta (ex.: "Solicitar ajustes" na Avaliação da DEIP limpa o
        // campo do parecer, mas o histórico guarda o texto).
        internal const string PrefixoParecerEtapa = "parecerEtapa:";
        internal const int TamanhoMaximoParecer = 950;

        internal static IList<string> EtapasDeParecerUsadas(IEnumerable<string> modelos)
        {
            var lista = new List<string>();
            foreach (var modelo in modelos)
            {
                foreach (Match achado in Marcador.Matches(modelo ?? string.Empty))
                {
                    var nome = achado.Groups[1].Value.Trim();
                    if (nome.StartsWith(PrefixoParecerEtapa, StringComparison.Ordinal) && !lista.Contains(nome))
                    {
                        lista.Add(nome);
                    }
                }
            }
            return lista;
        }

        internal static string ParecerDaEtapa(string fluxoEstadoJson, string etapa)
        {
            if (string.IsNullOrWhiteSpace(fluxoEstadoJson) || string.IsNullOrWhiteSpace(etapa))
            {
                return string.Empty;
            }
            Newtonsoft.Json.Linq.JArray historico;
            try
            {
                historico = Newtonsoft.Json.Linq.JObject.Parse(fluxoEstadoJson)["historico"] as Newtonsoft.Json.Linq.JArray;
            }
            catch (Newtonsoft.Json.JsonException)
            {
                return string.Empty;
            }
            if (historico == null)
            {
                return string.Empty;
            }
            var alvo = SemAcento(etapa);
            Newtonsoft.Json.Linq.JObject escolhido = null;
            var dataEscolhida = string.Empty;
            foreach (var item in historico.OfType<Newtonsoft.Json.Linq.JObject>())
            {
                if ((bool?)item["sistema"] == true || SemAcento((string)item["elementoNome"]) != alvo)
                {
                    continue;
                }
                var data = (string)item["data"] ?? string.Empty;
                if (escolhido == null || string.CompareOrdinal(data, dataEscolhida) > 0)
                {
                    escolhido = item;
                    dataEscolhida = data;
                }
            }
            if (escolhido == null)
            {
                return string.Empty;
            }
            var texto = ((string)escolhido["comentario"] ?? string.Empty).Trim();
            if (texto.Length == 0)
            {
                texto = ((string)escolhido["acaoRotulo"] ?? string.Empty).Trim();
            }
            return texto.Length > TamanhoMaximoParecer ? texto.Substring(0, TamanhoMaximoParecer - 1) + "…" : texto;
        }

        // {historico}: o que aconteceu no portal no último passo (as entradas do histórico do fluxo
        // gravadas junto com a mais recente, até 2 minutos antes dela), da mais antiga para a mais
        // nova: "10/12 16:47 · Fulano: Aprovar DEIP (Avaliação da DEIP) — parecer". Horário de Brasília.
        internal const string MarcadorHistorico = "historico";
        internal const int TamanhoMaximoHistorico = 3000;

        internal static bool UsaMarcador(IEnumerable<string> modelos, string nome)
        {
            return modelos.Any(modelo => Marcador.Matches(modelo ?? string.Empty).Cast<Match>().Any(achado => achado.Groups[1].Value.Trim() == nome));
        }

        internal static string HistoricoRecente(string fluxoEstadoJson)
        {
            if (string.IsNullOrWhiteSpace(fluxoEstadoJson)) { return string.Empty; }
            Newtonsoft.Json.Linq.JArray historico;
            try
            {
                using (var leitor = new Newtonsoft.Json.JsonTextReader(new System.IO.StringReader(fluxoEstadoJson)) { DateParseHandling = Newtonsoft.Json.DateParseHandling.None })
                {
                    historico = Newtonsoft.Json.Linq.JObject.Load(leitor)["historico"] as Newtonsoft.Json.Linq.JArray;
                }
            }
            catch (Newtonsoft.Json.JsonException)
            {
                return string.Empty;
            }
            if (historico == null) { return string.Empty; }

            var itens = new List<KeyValuePair<DateTime, Newtonsoft.Json.Linq.JObject>>();
            foreach (var item in historico.OfType<Newtonsoft.Json.Linq.JObject>())
            {
                DateTime data;
                if (DateTime.TryParse((string)item["data"] ?? string.Empty, System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal, out data))
                {
                    itens.Add(new KeyValuePair<DateTime, Newtonsoft.Json.Linq.JObject>(data, item));
                }
            }
            if (itens.Count == 0) { return string.Empty; }
            var maisNova = itens.Max(item => item.Key);
            var linhas = itens.Where(item => item.Key >= maisNova.AddMinutes(-2))
                .OrderBy(item => item.Key)
                .Select(item =>
                {
                    var j = item.Value;
                    var quem = ((string)j["executadoPorNome"] ?? string.Empty).Trim();
                    var acao = ((string)j["acaoRotulo"] ?? string.Empty).Trim();
                    var etapa = ((string)j["elementoNome"] ?? string.Empty).Trim();
                    var comentario = Regex.Replace(((string)j["comentario"] ?? string.Empty).Trim(), "\\s+", " ");
                    var texto = item.Key.AddHours(-3).ToString("dd/MM HH:mm", System.Globalization.CultureInfo.InvariantCulture)
                        + " · " + (quem.Length > 0 ? quem : "Sistema") + ": " + (acao.Length > 0 ? acao : "ação")
                        + (etapa.Length > 0 ? " (" + etapa + ")" : string.Empty)
                        + (comentario.Length > 0 ? " — " + comentario : string.Empty);
                    return texto;
                });
            var resultado = string.Join("\n", linhas);
            return resultado.Length > TamanhoMaximoHistorico ? resultado.Substring(0, TamanhoMaximoHistorico - 1) + "…" : resultado;
        }

        private static string SemAcento(string texto)
        {
            var decomposto = (texto ?? string.Empty).Normalize(System.Text.NormalizationForm.FormD);
            var limpo = new System.Text.StringBuilder();
            foreach (var c in decomposto)
            {
                if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark)
                {
                    limpo.Append(c);
                }
            }
            return Regex.Replace(limpo.ToString(), "\\s+", " ").Trim().ToLowerInvariant();
        }

        // Chaves {campo:x} usadas num modelo.
        internal static IList<string> CamposUsados(string modelo)
        {
            var lista = new List<string>();
            foreach (Match achado in Marcador.Matches(modelo ?? string.Empty))
            {
                var nome = achado.Groups[1].Value.Trim();
                if (nome.StartsWith("campo:", StringComparison.Ordinal))
                {
                    lista.Add(nome.Substring(6).Trim());
                }
            }
            return lista;
        }

        // Troca os marcadores. paraUrl = valores escapados (menos {url}).
        // Marcador desconhecido fica vazio (a tela já recusa ao salvar).
        internal static string Substituir(string modelo, IDictionary<string, string> marcadores, IDictionary<string, string> campos, bool paraUrl)
        {
            return Marcador.Replace(modelo ?? string.Empty, achado =>
            {
                var nome = achado.Groups[1].Value.Trim();
                string valor;
                if (nome.StartsWith("campo:", StringComparison.Ordinal))
                {
                    valor = ValorDoCampo(campos, nome.Substring(6).Trim());
                }
                else
                {
                    valor = marcadores != null && marcadores.TryGetValue(nome, out var lido) ? lido ?? string.Empty : string.Empty;
                }
                if (paraUrl && nome != "url")
                {
                    // Chave OData de GUID fica como está; o resto é escapado.
                    var guidLimpo = valor.Trim('{', '}');
                    return Guid.TryParse(guidLimpo, out _) ? guidLimpo : Uri.EscapeDataString(valor);
                }
                return valor;
            });
        }

        // {campo:x} = valor do campo; {campo:x.y} = propriedade "y" do JSON
        // guardado no campo (ex.: {campo:arquivoDiagnosticoTecnico.url} no
        // campo de arquivo, ou {campo:executivoVendas.email} no de usuário).
        internal static string ValorDoCampo(IDictionary<string, string> campos, string caminho)
        {
            var partes = (caminho ?? string.Empty).Split(new[] { '.' }, 2);
            string valor;
            if (campos == null || !campos.TryGetValue(partes[0], out valor) || valor == null)
            {
                return string.Empty;
            }
            if (partes.Length == 1)
            {
                return valor;
            }
            try
            {
                var token = Newtonsoft.Json.Linq.JToken.Parse(valor);
                var item = token is Newtonsoft.Json.Linq.JArray ? (token as Newtonsoft.Json.Linq.JArray).FirstOrDefault() : token;
                var sub = item is Newtonsoft.Json.Linq.JObject ? (item as Newtonsoft.Json.Linq.JObject)[partes[1]] : null;
                return sub == null ? string.Empty : sub.Type == Newtonsoft.Json.Linq.JTokenType.String ? (string)sub : sub.ToString(Newtonsoft.Json.Formatting.None);
            }
            catch (Newtonsoft.Json.JsonException)
            {
                return string.Empty;
            }
        }

        // A URL só é chamada se todos os {campo:x} dela estiverem preenchidos
        // (registro que não veio daquele sistema não dispara a saída).
        internal static bool UrlCompleta(string modeloUrl, IDictionary<string, string> campos)
        {
            return CamposUsados(modeloUrl).All(chave => !string.IsNullOrWhiteSpace(ValorDoCampo(campos, chave)));
        }

        // Endereço final aceito: https completo, sem parâmetros.
        internal static string ValidarUrlFinal(string url)
        {
            Uri uri;
            if (!Uri.TryCreate((url ?? string.Empty).Trim(), UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps)
            {
                return "Endereço da saída inválido (use https e confira o {url} salvo na integração).";
            }
            if (url.IndexOf('?') >= 0 || url.IndexOf('#') >= 0)
            {
                return "Endereço da saída não pode ter parâmetros (? ou #).";
            }
            return string.Empty;
        }

        internal static bool ContemEvento(IEnumerable<string> eventos, string evento)
        {
            return eventos != null && eventos.Any(item => string.Equals((item ?? string.Empty).Trim(), evento, StringComparison.OrdinalIgnoreCase));
        }

        // Situação vazia (gravada sem situação pelo sistema de fora) = pendente.
        internal static bool EstaNaFila(string situacao, DateTime? reservadoEmUtc, DateTime agoraUtc)
        {
            var valor = (situacao ?? string.Empty).Trim().ToLowerInvariant();
            if (valor.Length == 0 || valor == Pendente)
            {
                return true;
            }
            return valor == Processando && (!reservadoEmUtc.HasValue || agoraUtc - reservadoEmUtc.Value > ReservaExpira);
        }

        // Corpo do token do Entra ID (client credentials). O segredo só
        // passa por aqui; nunca vai para log, mensagem ou registro.
        internal static string CorpoToken(string clientId, string segredo, string recurso)
        {
            var escopo = (recurso ?? string.Empty).Trim().TrimEnd('/') + "/.default";
            var corpo = new StringBuilder();
            corpo.Append("grant_type=client_credentials");
            corpo.Append("&client_id=").Append(Uri.EscapeDataString((clientId ?? string.Empty).Trim()));
            corpo.Append("&client_secret=").Append(Uri.EscapeDataString(segredo ?? string.Empty));
            corpo.Append("&scope=").Append(Uri.EscapeDataString(escopo));
            return corpo.ToString();
        }

        internal static string Truncar(string texto, int maximo)
        {
            var valor = texto ?? string.Empty;
            return valor.Length <= maximo ? valor : valor.Substring(0, maximo - 1) + "…";
        }

        // Remove qualquer coisa com cara de token antes de gravar detalhe.
        internal static string SemSegredos(string texto)
        {
            var valor = texto ?? string.Empty;
            valor = Regex.Replace(valor, @"(""(access_token|client_secret|refresh_token)""\s*:\s*)""[^""]*""", "$1\"[removido]\"", RegexOptions.IgnoreCase);
            valor = Regex.Replace(valor, @"eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-\.]+", "[token removido]");
            return valor;
        }

        // ---------------- Cadastro de integrações ----------------

        private static readonly Regex NomeValido = new Regex(@"^[A-Z0-9][A-Z0-9-]{2,39}$", RegexOptions.Compiled);
        private static readonly Regex ChaveValida = new Regex(@"^[a-z0-9][a-z0-9-]{1,59}$", RegexOptions.Compiled);
        private static readonly Regex ChaveSecreta = new Regex(@"(segredo|senha|password|secret|token|api[-_]?key|apikey|chave[-_]?api|cookie)", RegexOptions.IgnoreCase | RegexOptions.Compiled);
        private static readonly string[] Eventos = { EventoInicio, EventoEtapa, EventoConcluido, EventoCancelado };
        private static readonly string[] Metodos = { "PATCH", "POST", "PUT" };
        private static readonly string[] TiposAutenticacao = { "entraId", "cabecalho", "nenhuma" };

        // Nome da integração: MAIÚSCULAS, números e hífen (ex.: CRM-DYNAMICS).
        internal static string ValidarNome(string nome)
        {
            return NomeValido.IsMatch((nome ?? string.Empty).Trim())
                ? string.Empty
                : "Nome inválido: use 3 a 40 letras MAIÚSCULAS, números e hífen (ex.: ERP-CIGAM).";
        }

        // Regras do conector conferidas também no servidor (a tela confere antes,
        // mas quem grava é esta função). Vazio = sem conector (válido).
        // Nunca devolve valores: só onde está o problema.
        internal static IList<string> ValidarRegras(string json)
        {
            var problemas = new List<string>();
            var texto = (json ?? string.Empty).Trim();
            if (texto.Length == 0)
            {
                return problemas;
            }
            if (texto.Length > 100000)
            {
                problemas.Add("Regras grandes demais (máximo de 100.000 caracteres).");
                return problemas;
            }

            Newtonsoft.Json.Linq.JObject raiz;
            try
            {
                raiz = Newtonsoft.Json.Linq.JObject.Parse(texto);
            }
            catch (Newtonsoft.Json.JsonException)
            {
                problemas.Add("As regras não são um JSON válido.");
                return problemas;
            }

            foreach (var propriedade in raiz.Descendants().OfType<Newtonsoft.Json.Linq.JProperty>())
            {
                // Chaves do corpo das saídas são nomes de campos do sistema de fora
                // e podem conter "token" (ex.: dgt_tokenstatus): só os VALORES importam lá.
                var dentroDoCorpo = propriedade.Ancestors().OfType<Newtonsoft.Json.Linq.JProperty>().Any(pai => pai.Name == "corpo" || pai.Name == "campos");
                if (!dentroDoCorpo && ChaveSecreta.IsMatch(propriedade.Name))
                {
                    problemas.Add("O segredo não vai nas regras (chave \"" + propriedade.Name + "\"). Use Segredo da integração.");
                }
                var valor = propriedade.Value as Newtonsoft.Json.Linq.JValue;
                if (valor != null && valor.Type == Newtonsoft.Json.Linq.JTokenType.String
                    && Regex.IsMatch((string)valor ?? string.Empty, @"eyJ[A-Za-z0-9_\-]{10,}\."))
                {
                    problemas.Add("Há um token colado nas regras (" + propriedade.Path + "). Remova: credenciais ficam só em Segredo da integração.");
                }
            }

            var autenticacao = raiz["autenticacao"] as Newtonsoft.Json.Linq.JObject;
            if (autenticacao != null)
            {
                var tipo = ((string)autenticacao["tipo"] ?? "nenhuma").Trim();
                if (!TiposAutenticacao.Contains(tipo))
                {
                    problemas.Add("autenticacao.tipo deve ser entraId, cabecalho ou nenhuma.");
                }
                if (tipo == "entraId")
                {
                    Guid ignorado;
                    if (!Guid.TryParse((string)autenticacao["tenantId"] ?? string.Empty, out ignorado)) { problemas.Add("autenticacao.tenantId deve ser um GUID."); }
                    if (!Guid.TryParse((string)autenticacao["clientId"] ?? string.Empty, out ignorado)) { problemas.Add("autenticacao.clientId deve ser um GUID."); }
                    if (!((string)autenticacao["recurso"] ?? string.Empty).StartsWith("https://", StringComparison.OrdinalIgnoreCase)) { problemas.Add("autenticacao.recurso deve começar com https://."); }
                }
                if (tipo == "cabecalho" && !Regex.IsMatch((string)autenticacao["cabecalho"] ?? string.Empty, @"^[A-Za-z0-9-]{2,60}$"))
                {
                    problemas.Add("autenticacao.cabecalho deve ser o nome do cabeçalho (ex.: x-api-key).");
                }
            }

            var link = ((string)raiz["linkPortal"] ?? string.Empty).Trim();
            if (link.Length > 0 && !link.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                problemas.Add("linkPortal deve começar com https://.");
            }

            ConferirLista(raiz, "entradas", problemas, (item, rotulo) =>
            {
                if (!AmbienteValido((string)item["ambiente"])) { problemas.Add(rotulo + ": escolha o ambiente (o texto <...> é só do exemplo)."); }
                var acao = ((string)item["acao"] ?? AcaoCriar).Trim();
                if (acao != AcaoCriar && acao != AcaoAvancar) { problemas.Add(rotulo + ": acao deve ser criar ou avancar."); }
                if (acao == AcaoAvancar)
                {
                    if (!Regex.IsMatch((string)item["buscarPor"] ?? string.Empty, "^[a-z][A-Za-z0-9]{0,49}$")) { problemas.Add(rotulo + ": buscarPor deve ser a chave de um campo (ex.: idOportunidadeCrm)."); }
                    if (!Regex.IsMatch(((string)item["etapa"] ?? string.Empty).Trim(), "^[^\\u0000-\\u001f{}<>]{1,80}$")) { problemas.Add(rotulo + ": etapa deve ser o nome (ou o id) da etapa de espera no fluxo."); }
                    if (!Regex.IsMatch(((string)item["botao"] ?? string.Empty).Trim(), "^[^\\u0000-\\u001f{}<>]{1,80}$")) { problemas.Add(rotulo + ": botao deve ser o texto (ou a chave) do botão da etapa de espera."); }
                }
                var duplicado = ((string)item["duplicado"] ?? "ignorar").Trim();
                if (duplicado != "ignorar" && duplicado != "criar") { problemas.Add(rotulo + ": duplicado deve ser ignorar ou criar."); }
            });

            ConferirLista(raiz, "saidas", problemas, (item, rotulo) =>
            {
                if (!AmbienteValido((string)item["ambiente"])) { problemas.Add(rotulo + ": escolha o ambiente (o texto <...> é só do exemplo)."); }
                var eventos = item["eventos"] as Newtonsoft.Json.Linq.JArray;
                if (eventos == null || eventos.Count == 0 || eventos.Any(e => !Eventos.Contains(((string)e ?? string.Empty).Trim())))
                {
                    problemas.Add(rotulo + ": eventos deve ter inicio, etapa, concluido e/ou cancelado.");
                }
                var metodo = ((string)item["metodo"] ?? "PATCH").Trim().ToUpperInvariant();
                if (!Metodos.Contains(metodo)) { problemas.Add(rotulo + ": método deve ser PATCH, POST ou PUT."); }
                var url = ((string)item["url"] ?? string.Empty).Trim();
                if (!(url.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || url.StartsWith("{url}", StringComparison.Ordinal)))
                {
                    problemas.Add(rotulo + ": url deve começar com https:// ou {url}.");
                }
                if (url.IndexOf('?') >= 0 || url.IndexOf('#') >= 0) { problemas.Add(rotulo + ": url não pode ter parâmetros (? ou #)."); }
            });

            return problemas.Distinct().ToList();
        }

        // Chave de ambiente preenchida e sem o texto de exemplo (<...>).
        private static bool AmbienteValido(string ambiente)
        {
            var valor = (ambiente ?? string.Empty).Trim();
            return valor.Length > 0 && valor.IndexOf('<') < 0 && valor.IndexOf('>') < 0;
        }

        private static void ConferirLista(Newtonsoft.Json.Linq.JObject raiz, string nome, List<string> problemas, Action<Newtonsoft.Json.Linq.JObject, string> conferir)
        {
            var token = raiz[nome];
            if (token == null) { return; }
            var lista = token as Newtonsoft.Json.Linq.JArray;
            if (lista == null)
            {
                problemas.Add(nome + " deve ser uma lista.");
                return;
            }
            var vistas = new HashSet<string>(StringComparer.Ordinal);
            for (var i = 0; i < lista.Count; i++)
            {
                var item = lista[i] as Newtonsoft.Json.Linq.JObject;
                var rotulo = nome + "[" + (i + 1) + "]";
                if (item == null) { problemas.Add(rotulo + " deve ser um objeto."); continue; }
                var chave = ((string)item["chave"] ?? string.Empty).Trim();
                if (!ChaveValida.IsMatch(chave)) { problemas.Add(rotulo + ": chave deve ter minúsculas, números e hífen (2 a 60)."); }
                else if (!vistas.Add(chave)) { problemas.Add(rotulo + ": chave \"" + chave + "\" repetida."); }
                conferir(item, rotulo);
            }
        }

        // Resumo para a lista de integrações: quantas entradas e saídas.
        internal static int[] Contar(string json)
        {
            try
            {
                var raiz = Newtonsoft.Json.Linq.JObject.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
                return new[] { (raiz["entradas"] as Newtonsoft.Json.Linq.JArray)?.Count ?? 0, (raiz["saidas"] as Newtonsoft.Json.Linq.JArray)?.Count ?? 0 };
            }
            catch (Newtonsoft.Json.JsonException)
            {
                return new[] { 0, 0 };
            }
        }
    }
}
