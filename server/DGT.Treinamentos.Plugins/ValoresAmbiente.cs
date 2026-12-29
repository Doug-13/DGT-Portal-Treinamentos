using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // VALORES DOS CAMPOS DOS AMBIENTES (dgt_ambientevalor) — REGRAS PURAS
    //
    // Mesma regra do portal (src/.../services/ambientes/valoresIndexados.ts):
    //   • campo simples   → uma linha (Linha e Coluna vazias);
    //   • campo de tabela → uma linha por CÉLULA preenchida
    //                       (Linha = 1, 2, 3…; Coluna = chave da coluna).
    //   • ficam de fora: avaliação, componente, arquivo e título.
    //   • valor em coluna tipada: texto (sempre), número, data, usuário, área.
    //
    // Sem dependência do Dataverse nem de bibliotecas (o JSON é lido por
    // um leitor próprio, pequeno), para ser testado em net8 e rodar no
    // plugin (net462). A gravação fica em IndexarValoresAmbientePlugin.cs.
    // ================================================================
    public static class ValoresAmbiente
    {
        public static readonly string[] TiposGravados =
        {
            "texto", "textoLongo", "lista", "listaMultipla", "simNao", "flag", "numero", "data",
            "usuario", "area", "documento", "documentos", "tabela"
        };

        // Tamanho de dgt_valortexto (criar-tabelas-ambientes.ps1).
        public const int TamanhoValorTexto = 400;

        // Casas decimais de dgt_valornumero (Precision = 4).
        public const int CasasValorNumero = 4;

        private static readonly Regex Guid =
            new Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", RegexOptions.Compiled);

        public static bool CampoGravado(string tipo) =>
            !string.IsNullOrEmpty(tipo) && TiposGravados.Contains(tipo);

        // ------------------------------------------------------------
        // Modelos
        // ------------------------------------------------------------
        public sealed class Coluna
        {
            public string Chave { get; set; } = "";
            public string Rotulo { get; set; } = "";
            public string Tipo { get; set; } = "texto";
        }

        public sealed class Metadado
        {
            public string Chave { get; set; } = "";
            public string Rotulo { get; set; } = "";
            public string Tipo { get; set; } = "texto";
            public List<Coluna> Colunas { get; set; } = new List<Coluna>();
        }

        public sealed class Linha
        {
            public string Chave { get; set; } = "";
            public string Rotulo { get; set; } = "";
            public string Tipo { get; set; } = "";
            public int? NumeroLinha { get; set; }
            public string Coluna { get; set; }
            public string RotuloColuna { get; set; }
            public string Texto { get; set; } = "";
            public decimal? Numero { get; set; }
            // aaaa-mm-dd
            public string Data { get; set; }
            public string UsuarioId { get; set; }
            public string AreaId { get; set; }
        }

        public sealed class LinhaGravada
        {
            public string Id { get; set; } = "";
            public string Identidade { get; set; } = "";
            public string Assinatura { get; set; } = "";
        }

        public sealed class Plano
        {
            public List<Linha> Criar { get; } = new List<Linha>();
            public List<KeyValuePair<string, Linha>> Atualizar { get; } = new List<KeyValuePair<string, Linha>>();
            public List<string> Excluir { get; } = new List<string>();
            public bool Vazio => Criar.Count + Atualizar.Count + Excluir.Count == 0;
        }

        // ------------------------------------------------------------
        // Metadado a partir de dgt_processometadado
        // (dgt_colunasjson: lista de colunas OU objeto { colunas, ... }).
        // ------------------------------------------------------------
        public static Metadado LerMetadado(string chave, string rotulo, string tipo, string colunasJson)
        {
            var meta = new Metadado
            {
                Chave = chave ?? "",
                Rotulo = rotulo ?? "",
                Tipo = string.IsNullOrWhiteSpace(tipo) ? "texto" : tipo.Trim()
            };
            var dado = JsonLeve.LerSeguro(colunasJson);
            var lista = dado as List<object>;
            if (lista == null && dado is Dictionary<string, object> objeto && objeto.TryGetValue("colunas", out var colunas))
            {
                lista = colunas as List<object>;
            }
            if (lista != null)
            {
                foreach (var item in lista.OfType<Dictionary<string, object>>())
                {
                    var chaveColuna = JsonLeve.Texto(item, "chave");
                    if (string.IsNullOrEmpty(chaveColuna))
                    {
                        continue;
                    }
                    meta.Colunas.Add(new Coluna
                    {
                        Chave = chaveColuna,
                        Rotulo = JsonLeve.Texto(item, "rotulo"),
                        Tipo = string.IsNullOrEmpty(JsonLeve.Texto(item, "tipo")) ? "texto" : JsonLeve.Texto(item, "tipo")
                    });
                }
            }
            return meta;
        }

        // ------------------------------------------------------------
        // Conversão de um valor (campo ou célula)
        // ------------------------------------------------------------
        private static string Cortar(string valor) =>
            valor.Length > TamanhoValorTexto ? valor.Substring(0, TamanhoValorTexto - 1) + "…" : valor;

        // "1234.5", "1234,5" ou "1.234,50" (como o motor do portal).
        public static decimal? LerNumero(string valor)
        {
            var texto = (valor ?? "").Trim();
            if (texto.Length == 0)
            {
                return null;
            }
            var normalizado = texto.IndexOf(',') >= 0
                ? texto.Replace(".", "").Replace(",", ".")
                : texto;
            if (double.TryParse(normalizado, NumberStyles.Float, CultureInfo.InvariantCulture, out var numero) &&
                !double.IsNaN(numero) && !double.IsInfinity(numero) &&
                Math.Abs(numero) <= 100000000000d)
            {
                return Math.Round((decimal)numero, CasasValorNumero);
            }
            return null;
        }

        // aaaa-mm-dd… (gravado pelo portal) ou dd/mm/aaaa (digitado).
        public static string LerData(string valor)
        {
            var texto = (valor ?? "").Trim();
            var iso = Regex.Match(texto, @"^(\d{4})-(\d{2})-(\d{2})");
            if (iso.Success)
            {
                return $"{iso.Groups[1].Value}-{iso.Groups[2].Value}-{iso.Groups[3].Value}";
            }
            var br = Regex.Match(texto, @"^(\d{2})/(\d{2})/(\d{4})$");
            return br.Success ? $"{br.Groups[3].Value}-{br.Groups[2].Value}-{br.Groups[1].Value}" : null;
        }

        private static string DataBr(string iso)
        {
            var partes = iso.Split('-');
            return $"{partes[2]}/{partes[1]}/{partes[0]}";
        }

        private static string LimparGuid(string valor) =>
            (valor ?? "").Replace("{", "").Replace("}", "").Trim().ToLowerInvariant();

        private static Dictionary<string, object> ObjetoComId(string bruto, bool exigeChave)
        {
            var texto = (bruto ?? "").Trim();
            if (texto.Length == 0 || (exigeChave && texto[0] != '{'))
            {
                return null;
            }
            var objeto = JsonLeve.LerSeguro(texto) as Dictionary<string, object>;
            return objeto != null && !string.IsNullOrEmpty(JsonLeve.Texto(objeto, "id")) ? objeto : null;
        }

        public static Linha Converter(string tipo, string bruto)
        {
            switch (tipo)
            {
                case "numero":
                    return new Linha { Texto = Cortar(bruto), Numero = LerNumero(bruto) };
                case "data":
                {
                    var data = LerData(bruto);
                    return new Linha { Texto = data != null ? DataBr(data) : Cortar(bruto), Data = data };
                }
                case "flag":
                case "simNao":
                {
                    var v = bruto.ToLowerInvariant();
                    return new Linha { Texto = v == "sim" ? "Sim" : v == "nao" || v == "não" ? "Não" : Cortar(bruto) };
                }
                case "usuario":
                {
                    var usuario = ObjetoComId(bruto, false);
                    if (usuario == null)
                    {
                        return new Linha { Texto = Cortar(bruto) };
                    }
                    var id = LimparGuid(JsonLeve.Texto(usuario, "id"));
                    var nome = JsonLeve.Texto(usuario, "nome");
                    var email = JsonLeve.Texto(usuario, "email");
                    return new Linha
                    {
                        Texto = Cortar(!string.IsNullOrEmpty(nome) ? nome : !string.IsNullOrEmpty(email) ? email : id),
                        UsuarioId = Guid.IsMatch(id) ? id : null
                    };
                }
                case "area":
                {
                    var area = ObjetoComId(bruto, true);
                    if (area == null)
                    {
                        return new Linha { Texto = Cortar(bruto) };
                    }
                    var id = LimparGuid(JsonLeve.Texto(area, "id"));
                    var nome = JsonLeve.Texto(area, "nome");
                    var sigla = JsonLeve.Texto(area, "sigla");
                    var texto = !string.IsNullOrEmpty(sigla) && !string.IsNullOrEmpty(nome)
                        ? $"{sigla} — {nome}"
                        : !string.IsNullOrEmpty(nome) ? nome : !string.IsNullOrEmpty(sigla) ? sigla : id;
                    return new Linha { Texto = Cortar(texto), AreaId = Guid.IsMatch(id) ? id : null };
                }
                case "listaMultipla":
                {
                    // ["A","B"] → "A; B" (como no portal).
                    var opcoes = JsonLeve.LerSeguro(bruto.Trim()) is List<object> marcadas
                        ? marcadas.Select(JsonLeve.ComoTexto).Select(o => o.Trim()).Where(o => o.Length > 0).ToList()
                        : bruto.Split(';').Select(o => o.Trim()).Where(o => o.Length > 0).ToList();
                    var texto = string.Join("; ", opcoes);
                    return new Linha { Texto = Cortar(texto.Length > 0 ? texto : bruto) };
                }
                case "documento":
                case "documentos":
                {
                    var rotulos = LerDocumentos(bruto);
                    return new Linha { Texto = Cortar(rotulos.Count > 0 ? string.Join("; ", rotulos) : bruto) };
                }
                default:
                    return new Linha { Texto = Cortar(bruto) };
            }
        }

        // Documento(s) referenciado(s): "CÓDIGO — Título" de cada um.
        private static List<string> LerDocumentos(string bruto)
        {
            var resultado = new List<string>();
            var dado = JsonLeve.LerSeguro((bruto ?? "").Trim());
            var lista = dado as List<object> ?? (dado != null ? new List<object> { dado } : new List<object>());
            foreach (var item in lista.OfType<Dictionary<string, object>>())
            {
                if (string.IsNullOrEmpty(JsonLeve.Texto(item, "id")))
                {
                    continue;
                }
                resultado.Add(string.Join(" — ", new[] { JsonLeve.Texto(item, "codigo"), JsonLeve.Texto(item, "titulo") }
                    .Where(parte => !string.IsNullOrEmpty(parte))));
            }
            return resultado;
        }

        // Linhas de uma tabela: cada célula como texto (null → vazio).
        private static List<Dictionary<string, string>> LerLinhasTabela(string bruto)
        {
            var resultado = new List<Dictionary<string, string>>();
            if (!(JsonLeve.LerSeguro(bruto) is List<object> lista))
            {
                return resultado;
            }
            foreach (var item in lista.OfType<Dictionary<string, object>>())
            {
                resultado.Add(item.ToDictionary(par => par.Key, par => JsonLeve.ComoTexto(par.Value)));
            }
            return resultado;
        }

        // ------------------------------------------------------------
        // Linhas do registro (dgt_valoresjson + metadados do processo)
        // ------------------------------------------------------------
        public static List<Linha> Linhas(IEnumerable<Metadado> metadados, string valoresJson)
        {
            var resultado = new List<Linha>();
            var valores = JsonLeve.LerSeguro(valoresJson) as Dictionary<string, object> ?? new Dictionary<string, object>();
            var vistos = new HashSet<string>();

            foreach (var meta in (metadados ?? Enumerable.Empty<Metadado>()).Where(m => CampoGravado(m.Tipo)))
            {
                if (!vistos.Add(meta.Chave))
                {
                    continue;
                }
                valores.TryGetValue(meta.Chave, out var valor);
                var bruto = JsonLeve.Verdadeiro(valor) ? JsonLeve.ComoTexto(valor).Trim() : "";
                if (bruto.Length == 0)
                {
                    continue;
                }
                var rotulo = string.IsNullOrEmpty(meta.Rotulo) ? meta.Chave : meta.Rotulo;

                if (meta.Tipo != "tabela")
                {
                    var linha = Converter(meta.Tipo, bruto);
                    linha.Chave = meta.Chave;
                    linha.Rotulo = rotulo;
                    linha.Tipo = meta.Tipo;
                    resultado.Add(linha);
                    continue;
                }

                var linhas = LerLinhasTabela(bruto);
                for (var indice = 0; indice < linhas.Count; indice++)
                {
                    foreach (var coluna in meta.Colunas)
                    {
                        linhas[indice].TryGetValue(coluna.Chave, out var celulaBruta);
                        var celula = (celulaBruta ?? "").Trim();
                        if (celula.Length == 0)
                        {
                            continue;
                        }
                        var linha = Converter(coluna.Tipo, celula);
                        linha.Chave = meta.Chave;
                        linha.Rotulo = rotulo;
                        linha.Tipo = meta.Tipo;
                        linha.NumeroLinha = indice + 1;
                        linha.Coluna = coluna.Chave;
                        linha.RotuloColuna = string.IsNullOrEmpty(coluna.Rotulo) ? coluna.Chave : coluna.Rotulo;
                        resultado.Add(linha);
                    }
                }
            }
            return resultado;
        }

        // ------------------------------------------------------------
        // Plano de gravação (o que criar, atualizar e excluir)
        // ------------------------------------------------------------
        public static string Identidade(string chave, int? linha, string coluna) =>
            $"{chave}|{(linha.HasValue && linha.Value > 0 ? linha.Value.ToString(CultureInfo.InvariantCulture) : "")}|{coluna ?? ""}";

        public static string Identidade(Linha linha) =>
            Identidade(linha.Chave, linha.NumeroLinha, linha.Coluna);

        public static string Assinatura(
            string rotulo, string tipo, string rotuloColuna, string texto,
            decimal? numero, string data, string usuarioId, string areaId)
        {
            var dataCurta = (data ?? "").Length >= 10 ? data.Substring(0, 10) : (data ?? "");
            return string.Join("\u0001", new[]
            {
                rotulo ?? "", tipo ?? "", rotuloColuna ?? "", texto ?? "",
                numero.HasValue ? Math.Round(numero.Value, CasasValorNumero).ToString("0.####", CultureInfo.InvariantCulture) : "",
                dataCurta, (usuarioId ?? "").ToLowerInvariant(), (areaId ?? "").ToLowerInvariant()
            });
        }

        public static string Assinatura(Linha linha) =>
            Assinatura(linha.Rotulo, linha.Tipo, linha.RotuloColuna, linha.Texto, linha.Numero, linha.Data, linha.UsuarioId, linha.AreaId);

        public static Plano PlanoSincronizacao(IEnumerable<LinhaGravada> gravadas, IEnumerable<Linha> novas)
        {
            var plano = new Plano();
            var lista = (gravadas ?? Enumerable.Empty<LinhaGravada>()).ToList();
            var usadas = new HashSet<string>();

            foreach (var linha in novas ?? Enumerable.Empty<Linha>())
            {
                var identidade = Identidade(linha);
                var existente = lista.FirstOrDefault(item => item.Identidade == identidade && !usadas.Contains(item.Id));
                if (existente == null)
                {
                    plano.Criar.Add(linha);
                    continue;
                }
                usadas.Add(existente.Id);
                if (existente.Assinatura != Assinatura(linha))
                {
                    plano.Atualizar.Add(new KeyValuePair<string, Linha>(existente.Id, linha));
                }
            }

            // Campo esvaziado, linha de tabela removida, campo excluído do
            // processo ou linha duplicada: sai da tabela.
            plano.Excluir.AddRange(lista.Where(item => !usadas.Contains(item.Id)).Select(item => item.Id));
            return plano;
        }

        // Nome da linha (dgt_name, até 100).
        public static string Nome(string codigo, Linha linha)
        {
            var nome = linha.Coluna != null
                ? $"{linha.Rotulo} {linha.NumeroLinha} · {(string.IsNullOrEmpty(linha.RotuloColuna) ? linha.Coluna : linha.RotuloColuna)}"
                : linha.Rotulo;
            var completo = (string.IsNullOrEmpty(codigo) ? "" : codigo + " · ") + nome;
            return completo.Length > 100 ? completo.Substring(0, 100) : completo;
        }
    }

    // ================================================================
    // LEITOR DE JSON PEQUENO (sem bibliotecas)
    //
    // Objeto → Dictionary<string, object>, lista → List<object>,
    // texto → string, número → double, true/false → bool, null → null.
    // ================================================================
    public static class JsonLeve
    {
        public static object LerSeguro(string texto)
        {
            if (string.IsNullOrWhiteSpace(texto))
            {
                return null;
            }
            try
            {
                var leitor = new Leitor(texto);
                var valor = leitor.Valor();
                leitor.Espacos();
                return leitor.Fim ? valor : null;
            }
            catch (FormatException)
            {
                return null;
            }
        }

        public static string Texto(Dictionary<string, object> objeto, string chave) =>
            objeto != null && objeto.TryGetValue(chave, out var valor) && valor != null ? ComoTexto(valor) : "";

        // Como String(valor) do JavaScript (null → vazio).
        public static string ComoTexto(object valor)
        {
            switch (valor)
            {
                case null:
                    return "";
                case string texto:
                    return texto;
                case bool logico:
                    return logico ? "true" : "false";
                case double numero:
                    return Math.Abs(numero % 1) < double.Epsilon && Math.Abs(numero) < 1e15
                        ? ((long)numero).ToString(CultureInfo.InvariantCulture)
                        : numero.ToString("R", CultureInfo.InvariantCulture);
                case List<object> lista:
                    return string.Join(",", lista.Select(ComoTexto));
                default:
                    return "[object Object]";
            }
        }

        // "Verdadeiro" do JavaScript (para valor || '').
        public static bool Verdadeiro(object valor)
        {
            switch (valor)
            {
                case null:
                    return false;
                case string texto:
                    return texto.Length > 0;
                case bool logico:
                    return logico;
                case double numero:
                    return numero != 0 && !double.IsNaN(numero);
                default:
                    return true;
            }
        }

        private sealed class Leitor
        {
            private readonly string _t;
            private int _i;

            public Leitor(string texto)
            {
                _t = texto;
            }

            public bool Fim => _i >= _t.Length;

            public void Espacos()
            {
                while (_i < _t.Length && char.IsWhiteSpace(_t[_i]))
                {
                    _i++;
                }
            }

            private char Atual => _i < _t.Length ? _t[_i] : '\0';

            private void Esperar(char c)
            {
                if (Atual != c)
                {
                    throw new FormatException();
                }
                _i++;
            }

            public object Valor()
            {
                Espacos();
                switch (Atual)
                {
                    case '{':
                        return Objeto();
                    case '[':
                        return Lista();
                    case '"':
                        return Cadeia();
                    case 't':
                        Palavra("true");
                        return true;
                    case 'f':
                        Palavra("false");
                        return false;
                    case 'n':
                        Palavra("null");
                        return null;
                    default:
                        return Numero();
                }
            }

            private void Palavra(string palavra)
            {
                if (string.CompareOrdinal(_t, _i, palavra, 0, palavra.Length) != 0)
                {
                    throw new FormatException();
                }
                _i += palavra.Length;
            }

            private Dictionary<string, object> Objeto()
            {
                var resultado = new Dictionary<string, object>();
                Esperar('{');
                Espacos();
                if (Atual == '}')
                {
                    _i++;
                    return resultado;
                }
                while (true)
                {
                    Espacos();
                    var chave = Cadeia();
                    Espacos();
                    Esperar(':');
                    resultado[chave] = Valor();
                    Espacos();
                    if (Atual == ',')
                    {
                        _i++;
                        continue;
                    }
                    Esperar('}');
                    return resultado;
                }
            }

            private List<object> Lista()
            {
                var resultado = new List<object>();
                Esperar('[');
                Espacos();
                if (Atual == ']')
                {
                    _i++;
                    return resultado;
                }
                while (true)
                {
                    resultado.Add(Valor());
                    Espacos();
                    if (Atual == ',')
                    {
                        _i++;
                        continue;
                    }
                    Esperar(']');
                    return resultado;
                }
            }

            private string Cadeia()
            {
                Esperar('"');
                var sb = new StringBuilder();
                while (true)
                {
                    if (Fim)
                    {
                        throw new FormatException();
                    }
                    var c = _t[_i++];
                    if (c == '"')
                    {
                        return sb.ToString();
                    }
                    if (c != '\\')
                    {
                        sb.Append(c);
                        continue;
                    }
                    if (Fim)
                    {
                        throw new FormatException();
                    }
                    var e = _t[_i++];
                    switch (e)
                    {
                        case '"': sb.Append('"'); break;
                        case '\\': sb.Append('\\'); break;
                        case '/': sb.Append('/'); break;
                        case 'b': sb.Append('\b'); break;
                        case 'f': sb.Append('\f'); break;
                        case 'n': sb.Append('\n'); break;
                        case 'r': sb.Append('\r'); break;
                        case 't': sb.Append('\t'); break;
                        case 'u':
                            if (_i + 4 > _t.Length)
                            {
                                throw new FormatException();
                            }
                            sb.Append((char)int.Parse(_t.Substring(_i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture));
                            _i += 4;
                            break;
                        default:
                            throw new FormatException();
                    }
                }
            }

            private double Numero()
            {
                var inicio = _i;
                while (_i < _t.Length && "+-0123456789.eE".IndexOf(_t[_i]) >= 0)
                {
                    _i++;
                }
                if (_i == inicio ||
                    !double.TryParse(_t.Substring(inicio, _i - inicio), NumberStyles.Float, CultureInfo.InvariantCulture, out var numero))
                {
                    throw new FormatException();
                }
                return numero;
            }
        }
    }
}
