using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ============================================================
    // FORNECEDORES — CONSULTAS COMPLEMENTARES (Infosimples)
    // Regras puras (sem Dataverse e sem rede), testáveis.
    //
    // Consultas por CNPJ que não viram documento: só o resumo vai para
    // dgt_fornecedorconsulta. Nunca grava CPF, nome de sócio/participante
    // nem os parâmetros que a Infosimples devolve em header.parameters.
    //
    //   pgfn_devedores  PGFN — lista de devedores (dívida ativa da União)
    //   divida_ativa    Dívida ativa estadual (rota por UF)
    //   sintegra        Sintegra — situação da IE (rota por UF)
    //   comprot         Comprot — processos no Ministério da Fazenda
    //   mte_processos   MTE — processos por empregador
    //   mte_salarial    MTE — relatório de transparência salarial
    //
    // Consulta MANUAL (permissão própria, dados digitados pelo usuário):
    //   antecedentes_pf Antecedentes criminais (Polícia Federal)
    //
    // Ponto de atenção: o resultado começa com "Consta", "Atenção" ou é
    // "Verificar" (o portal destaca esses).
    // ============================================================
    public static class ConsultasComplementares
    {
        public const string Pgfn = "pgfn_devedores";
        public const string DividaAtiva = "divida_ativa";
        public const string Sintegra = "sintegra";
        public const string Comprot = "comprot";
        public const string MteProcessos = "mte_processos";
        public const string MteSalarial = "mte_salarial";
        public const string AntecedentesPf = "antecedentes_pf";

        public const string Consta = "Consta";
        public const string NaoConsta = "Não consta";
        public const string NadaConsta = "Nada consta";
        public const string NaoSeAplica = "Não se aplica";
        public const string Verificar = "Verificar";
        public const string NaoEmitida = "Não emitida – conferir";

        public sealed class Consulta
        {
            public Consulta(string codigo, string tipo, string nome, string rotaPadrao, bool porUf, bool guardaComprovante)
            {
                Codigo = codigo; Tipo = tipo; Nome = nome; RotaPadrao = rotaPadrao; PorUf = porUf; GuardaComprovante = guardaComprovante;
            }
            public string Codigo { get; }
            public string Tipo { get; }        // dgt_fornecedorconsulta.dgt_tipo (até 20)
            public string Nome { get; }
            public string RotaPadrao { get; }  // null = rota por UF (configuração)
            public bool PorUf { get; }
            // Comprovante da fonte no resumo? Não para Sintegra (traz sócios
            // com CPF) nem Comprot (pode trazer interessados).
            public bool GuardaComprovante { get; }
        }

        public static readonly Consulta[] Todas =
        {
            new Consulta(Pgfn, "PGFN_DEVEDORES", "PGFN — lista de devedores", "receita-federal/pgfn/devedores", false, true),
            new Consulta(DividaAtiva, "DIVIDA_ATIVA", "Dívida ativa estadual", null, true, true),
            new Consulta(Sintegra, "SINTEGRA", "Sintegra — inscrição estadual", null, true, false),
            new Consulta(Comprot, "COMPROT", "Comprot — processos no Ministério da Fazenda", "comprot/processo", false, false),
            new Consulta(MteProcessos, "MTE_PROCESSOS", "MTE — processos por empregador", "mte/processo-empregador", false, true),
            new Consulta(MteSalarial, "MTE_SALARIAL", "MTE — transparência salarial", "mte/transparencia-salarial", false, true)
        };

        public static readonly Consulta Antecedentes =
            new Consulta(AntecedentesPf, "ANTECEDENTES_PF", "Antecedentes criminais (Polícia Federal)", "antecedentes-criminais/pf/emit", false, false);

        public static bool EhComplementar(string codigo) => Todas.Any(c => c.Codigo == codigo);

        public sealed class Resultado
        {
            public string Texto = string.Empty;   // dgt_resultado
            public string Resumo = string.Empty;  // dgt_resumo
            public bool Atencao;
        }

        // ------------------------------------------------------------
        // CND estadual pela rota unificada (sefaz/certidao-debitos?uf=)
        // ------------------------------------------------------------

        // MG, PE e SP exigem login gov.br ou certificado A1 (credenciais);
        // SC exige cpf_emissao: usa a rota própria (sefaz/sc/certidao-debitos).
        public static readonly HashSet<string> UfsForaDaRotaPadrao =
            new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "MG", "PE", "SP", "SC" };

        public static bool UsaRotaEstadualPadrao(string uf) =>
            !string.IsNullOrWhiteSpace(uf) && uf.Trim().Length == 2 && !UfsForaDaRotaPadrao.Contains(uf.Trim());

        // ------------------------------------------------------------
        // Comprot: segunda a sexta, 8h às 22h (Brasília); janela de datas
        // ------------------------------------------------------------

        public static bool ComprotDisponivel(DateTime agoraBrasilia) =>
            agoraBrasilia.DayOfWeek != DayOfWeek.Saturday && agoraBrasilia.DayOfWeek != DayOfWeek.Sunday &&
            agoraBrasilia.Hour >= 8 && (agoraBrasilia.Hour < 21 || (agoraBrasilia.Hour == 21 && agoraBrasilia.Minute < 50));

        public static string ParametrosComprot(DateTime hojeBrasilia, int anos)
        {
            var fim = hojeBrasilia.Date;
            var inicio = fim.AddYears(-Math.Max(1, Math.Min(20, anos)));
            return $"data_inicio={inicio:yyyy-MM-dd}&data_fim={fim:yyyy-MM-dd}";
        }

        // ------------------------------------------------------------
        // Análise das respostas (code 200 ou 612). null = erro (o plugin
        // grava "Erro" com a mensagem da fonte, mascarada).
        // ------------------------------------------------------------

        public static Resultado Analisar(string codigo, int code, JObject resposta, DateTime hojeBrasilia, int anosComprot)
        {
            if (code == 612) { return SemRegistro(codigo, hojeBrasilia, anosComprot); }
            if (code != 200) { return null; }
            var dados = (resposta?["data"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            switch (codigo)
            {
                case Pgfn: return AnalisarPgfn(dados);
                case DividaAtiva: return AnalisarDividaAtiva(dados);
                case Sintegra: return AnalisarSintegra(dados);
                case Comprot: return AnalisarComprot(dados, hojeBrasilia, anosComprot);
                case MteProcessos: return AnalisarMteProcessos(dados);
                case MteSalarial: return AnalisarMteSalarial(dados);
                default: return null;
            }
        }

        // 612 = a fonte não tem registro para o CNPJ (cobrado pela Infosimples).
        private static Resultado SemRegistro(string codigo, DateTime hojeBrasilia, int anosComprot)
        {
            switch (codigo)
            {
                case Pgfn: return new Resultado { Texto = NaoConsta, Resumo = "Não consta na lista de devedores da PGFN (dívida ativa da União e do FGTS)." };
                case DividaAtiva: return new Resultado { Texto = NaoConsta, Resumo = "Não consta na dívida ativa estadual." };
                case Sintegra: return new Resultado { Texto = "Sem inscrição encontrada", Resumo = "O Sintegra não encontrou inscrição estadual para o CNPJ nesta UF." };
                case Comprot: return new Resultado { Texto = NadaConsta, Resumo = $"Nenhum processo no Comprot {Janela(hojeBrasilia, anosComprot)}." };
                case MteProcessos: return new Resultado { Texto = NadaConsta, Resumo = "Nenhum processo ativo no MTE para o empregador." };
                case MteSalarial: return new Resultado { Texto = NaoSeAplica, Resumo = SemRelatorioSalarial };
                default: return null;
            }
        }

        private const string SemRelatorioSalarial =
            "Sem relatório de transparência salarial (obrigatório só para empresas com 100 ou mais empregados). Não é pendência.";

        private static Resultado AnalisarPgfn(List<JObject> dados)
        {
            var d = dados.FirstOrDefault();
            var naturezas = (d?["naturezas_debitos"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var total = Numero(d?["total_divida"]);
            if (d == null || ((total ?? 0) <= 0 && naturezas.Count == 0))
            {
                return new Resultado { Texto = NaoConsta, Resumo = "Não consta na lista de devedores da PGFN (dívida ativa da União e do FGTS)." };
            }
            var resumo = new StringBuilder();
            resumo.AppendLine("Consta na lista de devedores da PGFN (dívida ativa da União e do FGTS).");
            if (total.HasValue) { resumo.AppendLine($"Total da dívida: {Moeda(total.Value)}"); }
            var trib = Numero(d["total_tributario"]);
            var naoTrib = Numero(d["total_nao_tributario"]);
            if (trib.HasValue || naoTrib.HasValue)
            {
                resumo.AppendLine($"Tributário: {Moeda(trib ?? 0)} · Não tributário: {Moeda(naoTrib ?? 0)}");
            }
            if (naturezas.Count > 0)
            {
                resumo.AppendLine("Naturezas:");
                foreach (var n in naturezas.Take(15))
                {
                    var tn = Numero(n["total"]);
                    resumo.AppendLine($"- {Texto(n["descricao"], "sem descrição")}{(tn.HasValue ? $": {Moeda(tn.Value)}" : string.Empty)}");
                }
            }
            return new Resultado { Texto = Consta, Resumo = resumo.ToString().TrimEnd(), Atencao = true };
        }

        private static Resultado AnalisarDividaAtiva(List<JObject> dados)
        {
            var d = dados.FirstOrDefault();
            var debitos = (d?["debitos"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var valor = Texto((d?["dados_devedor"] as JObject)?["valor_debito"], string.Empty);
            if (d == null || (debitos.Count == 0 && valor.Length == 0))
            {
                return new Resultado { Texto = NaoConsta, Resumo = "Não consta na dívida ativa estadual." };
            }
            var resumo = new StringBuilder();
            resumo.AppendLine("Consta na dívida ativa estadual.");
            if (valor.Length > 0) { resumo.AppendLine($"Valor do débito: R$ {valor}"); }
            var impostos = debitos.Select(x => Texto(x["nome_imposto"], string.Empty)).Where(x => x.Length > 0).Distinct().Take(10).ToList();
            if (impostos.Count > 0) { resumo.AppendLine($"Impostos: {string.Join("; ", impostos)}"); }
            return new Resultado { Texto = Consta, Resumo = resumo.ToString().TrimEnd(), Atencao = true };
        }

        // Situações da IE que viram ponto de atenção.
        private static readonly string[] SituacoesIeAtencao =
            { "NAO HABILITAD", "INABILITAD", "SUSPENS", "BAIXAD", "INAPT", "CANCELAD", "NULA", "IMPEDID", "PARALISAD", "INIDONE" };

        public static bool SituacaoIeAtencao(string situacao)
        {
            var s = SemAcento(situacao ?? string.Empty).ToUpperInvariant();
            return s.Length > 0 && SituacoesIeAtencao.Any(a => s.Contains(a));
        }

        // Uma linha por IE (CNPJ com várias IEs na UF). Só IE, situação, data
        // e regime: participantes/representantes (com CPF) são descartados.
        private static Resultado AnalisarSintegra(List<JObject> dados)
        {
            if (dados.Count == 0)
            {
                return new Resultado { Texto = "Sem inscrição encontrada", Resumo = "O Sintegra não encontrou inscrição estadual para o CNPJ nesta UF." };
            }
            var resumo = new StringBuilder();
            string primeiraAtencao = null;
            string primeiraSituacao = null;
            foreach (var d in dados.Take(20))
            {
                var ie = Texto(d["inscricao_estadual"], "sem IE");
                var situacao = Texto(d["situacao_cadastral"], "situação não informada");
                var desde = Texto(d["situacao_cadastral_data"], string.Empty);
                var regime = new[] { "enquadramento", "regime_apuracao", "forma_tributacao", "enquadramento_fiscal" }
                    .Select(c => Texto(d[c], string.Empty)).FirstOrDefault(v => v.Length > 0) ?? string.Empty;
                resumo.AppendLine($"IE {ie}: {situacao}{(desde.Length > 0 ? $" desde {desde}" : string.Empty)}{(regime.Length > 0 ? $" · regime {regime}" : string.Empty)}");
                if (primeiraSituacao == null) { primeiraSituacao = situacao; }
                if (primeiraAtencao == null && SituacaoIeAtencao(situacao)) { primeiraAtencao = situacao; }
            }
            return primeiraAtencao != null
                ? new Resultado { Texto = Limitar($"Atenção: IE {primeiraAtencao}", 100), Resumo = resumo.ToString().TrimEnd(), Atencao = true }
                : new Resultado { Texto = Limitar(primeiraSituacao ?? "Consultada", 100), Resumo = resumo.ToString().TrimEnd() };
        }

        private static readonly string[] SituacoesProcessoEncerrado = { "ARQUIV", "ENCERR", "BAIXAD", "EXTINT", "FINALIZ", "CONCLUID" };

        // Só número, assunto, situação e data de protocolo: interessados e
        // CPF não são gravados.
        private static Resultado AnalisarComprot(List<JObject> dados, DateTime hojeBrasilia, int anos)
        {
            var processos = dados.Where(d => Texto(d["numero"], string.Empty).Length > 0).ToList();
            if (processos.Count == 0)
            {
                return new Resultado { Texto = NadaConsta, Resumo = $"Nenhum processo no Comprot {Janela(hojeBrasilia, anos)}." };
            }
            int ativos = 0, encerrados = 0, semSituacao = 0;
            var linhas = new List<string>();
            foreach (var p in processos)
            {
                var situacao = Texto(p["situacao"], string.Empty);
                var s = SemAcento(situacao).ToUpperInvariant();
                if (s.Length == 0) { semSituacao++; }
                else if (SituacoesProcessoEncerrado.Any(e => s.Contains(e))) { encerrados++; }
                else { ativos++; }
                if (linhas.Count < 15)
                {
                    linhas.Add("- " + string.Join(" · ", new[] { Texto(p["numero"], string.Empty), Texto(p["assunto"], string.Empty), situacao.Length > 0 ? situacao : "situação não detalhada", Texto(p["protocolo_data"], string.Empty) }.Where(x => x.Length > 0)));
                }
            }
            var resumo = new StringBuilder();
            resumo.AppendLine($"{processos.Count} processo(s) no Comprot {Janela(hojeBrasilia, anos)}: {ativos} ativo(s), {encerrados} encerrado(s){(semSituacao > 0 ? $", {semSituacao} sem situação detalhada (a fonte detalha só o primeiro)" : string.Empty)}.");
            linhas.ForEach(l => resumo.AppendLine(l));
            if (processos.Count > linhas.Count) { resumo.AppendLine($"… e mais {processos.Count - linhas.Count}."); }
            var texto = ativos > 0 ? Consta : semSituacao > 0 ? Verificar : "Só processos encerrados";
            return new Resultado { Texto = texto, Resumo = resumo.ToString().TrimEnd(), Atencao = ativos > 0 || semSituacao > 0 };
        }

        private static Resultado AnalisarMteProcessos(List<JObject> dados)
        {
            var d = dados.FirstOrDefault();
            var processos = (d?["processos"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var total = (int?)Numero(d?["total"]) ?? processos.Count;
            if (total <= 0)
            {
                return new Resultado { Texto = NadaConsta, Resumo = "Nenhum processo ativo no MTE para o empregador." };
            }
            var resumo = new StringBuilder();
            resumo.AppendLine($"{total} processo(s) ativo(s) no MTE (autos de infração e processos administrativos).");
            foreach (var p in processos.Take(15))
            {
                resumo.AppendLine("- " + string.Join(" · ", new[] { Texto(p["processo"], string.Empty), Texto(p["tipo"], string.Empty), Texto(p["situacao"], string.Empty), Texto(p["uf"], string.Empty), Texto(p["data_ultimo_movimento"], string.Empty) }.Where(x => x.Length > 0)));
            }
            if (total > Math.Min(15, processos.Count)) { resumo.AppendLine($"… total informado pela fonte: {total}."); }
            return new Resultado { Texto = Consta, Resumo = resumo.ToString().TrimEnd(), Atencao = true };
        }

        private static Resultado AnalisarMteSalarial(List<JObject> dados)
        {
            var d = dados.FirstOrDefault();
            var id = d?["identificacao_empregador"] as JObject;
            var dif = d?["diferenca_salarial_geral"] as JObject;
            if (d == null || (id == null && dif == null))
            {
                return new Resultado { Texto = NaoSeAplica, Resumo = SemRelatorioSalarial };
            }
            var resumo = new StringBuilder();
            resumo.AppendLine("Relatório de transparência salarial publicado no MTE.");
            var empregados = Numero(id?["quantidade_trabalhadores_ativos"]);
            var data = Texto(id?["data"], string.Empty);
            if (empregados.HasValue || data.Length > 0)
            {
                resumo.AppendLine($"Empregados ativos: {(empregados.HasValue ? ((int)empregados.Value).ToString(CultureInfo.InvariantCulture) : "não informado")}{(data.Length > 0 ? $" (referência {data})" : string.Empty)}");
            }
            var remuneracao = Numero((dif?["remuneracao_media_mensal"] as JObject)?["razao_mulheres_homens_percentual"]);
            var mediano = Numero((dif?["salario_contratual_mediano"] as JObject)?["razao_mulheres_homens_percentual"]);
            if (remuneracao.HasValue) { resumo.AppendLine($"Remuneração média das mulheres: {Percentual(remuneracao.Value)} da dos homens"); }
            if (mediano.HasValue) { resumo.AppendLine($"Salário contratual mediano das mulheres: {Percentual(mediano.Value)} do dos homens"); }
            return new Resultado { Texto = "Com relatório", Resumo = resumo.ToString().TrimEnd() };
        }

        // ------------------------------------------------------------
        // Antecedentes criminais (manual). O texto da fonte (mensagem) e o
        // PDF trazem o CPF: a mensagem NÃO é gravada; só resultado, número,
        // datas, nome e CPF mascarado. A data de nascimento não é gravada.
        // "Não emitida" não vira "Consta": a própria fonte diz que não
        // emitir não significa pendência.
        // ------------------------------------------------------------

        public static Resultado AnalisarAntecedentes(int code, JObject resposta, string nome, string cpf)
        {
            var cabecalho = $"Pessoa consultada: {Limitar(nome, 200)} · CPF {MascararCpf(cpf)}";
            if (code == 612)
            {
                return new Resultado
                {
                    Texto = NaoEmitida,
                    Resumo = cabecalho + "\nA Polícia Federal não emitiu a certidão. Não emitir não significa pendência: confira no site da PF ou com a pessoa.",
                    Atencao = true
                };
            }
            if (code != 200) { return null; }
            var d = (resposta?["data"] as JArray)?.OfType<JObject>().FirstOrDefault() ?? new JObject();
            var emitida = d["conseguiu_emitir_certidao_negativa"]?.Type == JTokenType.Boolean && (bool)d["conseguiu_emitir_certidao_negativa"];
            var resumo = new StringBuilder();
            resumo.AppendLine(cabecalho);
            if (emitida)
            {
                resumo.AppendLine("Certidão de antecedentes criminais emitida (nada consta).");
                var numero = Texto(d["numero"], Texto(d["certidao_codigo"], string.Empty));
                if (numero.Length > 0) { resumo.AppendLine($"Número: {Limitar(Regex.Replace(numero, @"[^0-9A-Za-z\-./]", string.Empty), 60)}"); }
                var emissao = Texto(d["emissao_data"], string.Empty);
                var validade = Texto(d["validade_data"], string.Empty);
                if (emissao.Length > 0) { resumo.AppendLine($"Emissão: {Limitar(emissao, 20)}"); }
                if (validade.Length > 0) { resumo.AppendLine($"Validade: {Limitar(validade, 20)}"); }
                return new Resultado { Texto = NadaConsta, Resumo = resumo.ToString().TrimEnd() };
            }
            resumo.AppendLine("A Polícia Federal não emitiu a certidão. Não emitir não significa pendência: confira no site da PF ou com a pessoa.");
            return new Resultado { Texto = NaoEmitida, Resumo = resumo.ToString().TrimEnd(), Atencao = true };
        }

        // Validação da entrada da consulta manual. Vazio = ok. As mensagens
        // nunca repetem o valor digitado.
        public static string ValidarAntecedentes(string nome, string nascimento, string cpf, DateTime hojeBrasilia)
        {
            if (string.IsNullOrWhiteSpace(nome) || nome.Trim().Length < 5 || !nome.Trim().Contains(" "))
            {
                return "Informe o nome completo da pessoa.";
            }
            DateTime data;
            if (!DateTime.TryParseExact((nascimento ?? string.Empty).Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out data)
                || data >= hojeBrasilia.Date || data.Year < 1900)
            {
                return "Informe a data de nascimento válida.";
            }
            if (!CpfValido(cpf))
            {
                return "CPF inválido: confira os dígitos.";
            }
            return string.Empty;
        }

        public static string SoDigitos(string valor) => Regex.Replace(valor ?? string.Empty, "[^0-9]", string.Empty);

        public static bool CpfValido(string valor)
        {
            var c = SoDigitos(valor);
            if (c.Length != 11 || c.Distinct().Count() == 1) { return false; }
            int Dv(int n)
            {
                var soma = 0;
                for (var i = 0; i < n; i++) { soma += (c[i] - '0') * (n + 1 - i); }
                var r = soma % 11;
                return r < 2 ? 0 : 11 - r;
            }
            return Dv(9) == c[9] - '0' && Dv(10) == c[10] - '0';
        }

        // "***.456.789-**": o suficiente para saber de quem é, sem o CPF.
        public static string MascararCpf(string valor)
        {
            var c = SoDigitos(valor);
            return c.Length == 11 ? $"***.{c.Substring(3, 3)}.{c.Substring(6, 3)}-**" : "***";
        }

        // ------------------------------------------------------------
        // Auxiliares
        // ------------------------------------------------------------

        private static string Janela(DateTime hojeBrasilia, int anos)
        {
            var fim = hojeBrasilia.Date;
            var inicio = fim.AddYears(-Math.Max(1, Math.Min(20, anos)));
            return $"de {inicio:dd/MM/yyyy} a {fim:dd/MM/yyyy}";
        }

        private static string Texto(JToken token, string padrao)
        {
            if (token == null || token.Type == JTokenType.Null || token.Type == JTokenType.Object || token.Type == JTokenType.Array) { return padrao; }
            var v = Regex.Replace(token.ToString(), @"\s+", " ").Trim();
            return v.Length > 0 ? Limitar(v, 300) : padrao;
        }

        private static double? Numero(JToken token)
        {
            if (token == null || token.Type == JTokenType.Null) { return null; }
            if (token.Type == JTokenType.Integer || token.Type == JTokenType.Float) { return (double)token; }
            var s = token.ToString().Trim();
            if (s.Length == 0) { return null; }
            // "1.234,56" (pt-BR) ou "1234.56"
            if (s.Contains(",")) { s = s.Replace(".", string.Empty).Replace(",", "."); }
            double v;
            return double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out v) ? v : (double?)null;
        }

        public static string Moeda(double valor)
        {
            var s = Math.Round(valor, 2).ToString("#,##0.00", CultureInfo.InvariantCulture);
            return "R$ " + s.Replace(",", "#").Replace(".", ",").Replace("#", ".");
        }

        private static string Percentual(double valor) =>
            Math.Round(valor, 1).ToString("0.0", CultureInfo.InvariantCulture).Replace(".", ",") + "%";

        private static string Limitar(string valor, int tamanho)
        {
            var v = (valor ?? string.Empty).Trim();
            return v.Length > tamanho ? v.Substring(0, tamanho) : v;
        }

        private static string SemAcento(string texto)
        {
            var normalizado = (texto ?? string.Empty).Normalize(NormalizationForm.FormD);
            var sb = new StringBuilder(normalizado.Length);
            foreach (var ch in normalizado)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark) { sb.Append(ch); }
            }
            return sb.ToString().Normalize(NormalizationForm.FormC);
        }
    }
}
