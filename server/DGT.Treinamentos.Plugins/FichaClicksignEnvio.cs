using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // FORNECEDORES — REENVIO DA FICHA PARA ASSINATURA (Clicksign API v3)
    //
    // Regras PURAS (sem Dataverse; o HTTP entra por IClicksignHttp):
    // testadas em server/DGT.Treinamentos.Plugins.Tests com um cliente
    // falso. Quem chama é a ação "enviarFichaAssinatura" do
    // ConsultarFornecedorPlugin.
    //
    // Sequência (API v3, JSON:API):
    //   0. envelope anterior (dgt_assinaturaid): rascunho → DELETE;
    //      em andamento → cancela cada documento em andamento (a API não
    //      cancela o envelope em si). Falha aqui vira aviso e segue.
    //   1. POST envelopes
    //   2. POST envelopes/{id}/documents   (modelo + 60 variáveis;
    //      filename "Ficha_<protocolo>.docx" — o fluxo do webhook só trata
    //      arquivos que começam com "Ficha_")
    //   3. POST envelopes/{id}/signers     (representante e Suprimentos)
    //   4. POST envelopes/{id}/bulk_requirements (atomic:operations)
    //   5. PATCH envelopes/{id} status running
    //   6. POST envelopes/{id}/notifications
    //   Falha de 2 a 5 → o rascunho criado é excluído (melhor esforço).
    //
    // LGPD: nenhum CPF vai ao Clicksign (sócios só com nome, qualificação
    // e participação; textos livres passam pela máscara). Token, corpo
    // das chamadas e e-mails nunca vão para log, trace ou mensagem.
    // ================================================================

    public sealed class RespostaClicksign
    {
        public int Status { get; set; }
        public string Corpo { get; set; } = string.Empty;
        public bool Ok => Status >= 200 && Status < 300;
    }

    // caminho relativo à base da API (ex.: "envelopes/<id>/signers").
    public interface IClicksignHttp
    {
        RespostaClicksign Enviar(string metodo, string caminho, string contentType, string corpo);
    }

    public sealed class FalhaClicksign : Exception
    {
        public FalhaClicksign(string mensagem) : base(mensagem) { }
    }

    // Dados do fornecedor já lidos do Dataverse (como sistema).
    public sealed class DadosFichaEnvio
    {
        public string Protocolo = string.Empty;
        public string TipoSolicitacao = string.Empty;
        public string RazaoSocial = string.Empty;
        public string NomeFantasia = string.Empty;
        public string Cnpj = string.Empty;
        public string InscricaoEstadual = string.Empty;
        public string InscricaoMunicipal = string.Empty;
        public string Endereco = string.Empty;
        public string Cidade = string.Empty;
        public string Uf = string.Empty;
        public string Cep = string.Empty;
        public string Telefone = string.Empty;
        public string Site = string.Empty;
        public string EmailPedidos = string.Empty;
        public string Porte = string.Empty;
        public string CategoriaFornecimento = string.Empty;
        public string DescricaoFornecimento = string.Empty;
        // "Nome — cargo | e-mail | telefone" (formato gravado pela ficha).
        public string ContatoComercial = string.Empty;
        public string ContatoFiscal = string.Empty;
        public string ContatoFinanceiro = string.Empty;
        public string ContatoIntegridade = string.Empty;
        // JSON de dgt_quadrosocietario (coluna protegida; o CPF é ignorado).
        public string QuadroSocietarioJson = string.Empty;
        public string RegimeTributario = string.Empty;
        public string FaixaFaturamento = string.Empty;
        public string AnexoSimples = string.Empty;
        public string PrevisaoMudancaRegime = string.Empty;
        // JSON de dgt_questionario ({ "6.1": "Sim", ... }).
        public string QuestionarioJson = string.Empty;
        public string Certificacoes = string.Empty;
        public string DetalhamentoPositivas = string.Empty;
        // JSON de dgt_declaracoes (representante, cargo, local).
        public string DeclaracoesJson = string.Empty;
    }

    public sealed class Signatario
    {
        public string Nome = string.Empty;
        public string Email = string.Empty;
    }

    public sealed class ParametrosEnvioFicha
    {
        public DadosFichaEnvio Dados = new DadosFichaEnvio();
        public Signatario Representante = new Signatario();
        public Signatario Suprimentos = new Signatario();
        public string ChaveModelo = string.Empty;
        public string EnvelopeAnteriorId = string.Empty;
        public DateTime DataEnvio = DateTime.Today;   // Brasília
    }

    public sealed class ResultadoEnvioFicha
    {
        public string EnvelopeId = string.Empty;
        public bool AnteriorCancelado;
        public List<string> Avisos = new List<string>();
    }

    public static class FichaClicksignEnvio
    {
        public const string ContentTypeJsonApi = "application/vnd.api+json";
        public const string ContentTypeAtomico = "application/vnd.api+json; ext=\"https://jsonapi.org/ext/atomic\"";
        public const string StatusEnviada = "Enviada";
        public const string SemValor = "—";
        public const string NaoSeAplica = "Não se aplica";
        public const string NenhumaCertificacao = "Nenhuma informada";

        private static readonly Regex Cpf =
            new Regex(@"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b", RegexOptions.Compiled);

        private static readonly Regex Email =
            new Regex(@"[^\s@]+@[^\s@]+", RegexOptions.Compiled);

        private static readonly string[] TiposContato = { "Comercial", "Fiscal", "Financeiro", "Integridade" };

        // ------------------------------------------------------------
        // Validações
        // ------------------------------------------------------------

        // Vazio = ok. Sem "@", sem ponto depois do "@" ou com espaço = inválido.
        public static string ValidarEmail(string email)
        {
            var v = email ?? string.Empty;
            if (v.Trim().Length == 0) { return "Informe o e-mail do signatário."; }
            var arroba = v.IndexOf('@');
            if (Regex.IsMatch(v, @"\s") || arroba <= 0 || v.IndexOf('@', arroba + 1) >= 0)
            {
                return "E-mail do signatário inválido.";
            }
            var dominio = v.Substring(arroba + 1);
            var ponto = dominio.IndexOf('.');
            if (ponto <= 0 || ponto == dominio.Length - 1)
            {
                return "E-mail do signatário inválido.";
            }
            return string.Empty;
        }

        // Suspenso ou inativo não recebe envio (mesma regra dos pedidos).
        public static string Bloqueio(string status, bool? ativo)
        {
            if (ativo == false) { return "Fornecedor inativo: reative o cadastro antes de reenviar a ficha."; }
            if (string.Equals((status ?? string.Empty).Trim(), "Suspenso", StringComparison.OrdinalIgnoreCase))
            {
                return "Fornecedor suspenso: reative o cadastro antes de reenviar a ficha.";
            }
            return string.Empty;
        }

        // O Clicksign exige ao menos duas palavras no nome do signatário.
        public static string NomeSignatario(string nome)
        {
            var limpo = Regex.Replace(nome ?? string.Empty, @"\s+", " ").Trim();
            if (limpo.Length == 0) { return "Representante Legal"; }
            return limpo.Split(' ').Length >= 2 ? limpo : limpo + " Representante";
        }

        public static string NomeArquivo(string protocolo) =>
            $"Ficha_{(protocolo ?? string.Empty).Trim()}.docx";

        public static string NomeEnvelope(string protocolo, string razaoSocial)
        {
            var nome = $"Ficha cadastral {(protocolo ?? string.Empty).Trim()} - {(razaoSocial ?? string.Empty).Trim()}";
            return nome.Length > 200 ? nome.Substring(0, 200) : nome;
        }

        // Texto seguro para histórico e mensagens: sem CPF e sem e-mail.
        public static string SemDadosPessoais(string texto) =>
            Email.Replace(Cpf.Replace(texto ?? string.Empty, "[dado removido]"), "[e-mail removido]");

        // ------------------------------------------------------------
        // Variáveis do modelo (60, nomes exatos do modelo no Clicksign)
        // ------------------------------------------------------------

        public static JObject VariaveisModelo(DadosFichaEnvio d, DateTime dataEnvio)
        {
            d = d ?? new DadosFichaEnvio();
            var v = new JObject();

            // Gerais
            v["Protocolo"] = Valor(d.Protocolo);
            v["Data de Envio da Ficha"] = dataEnvio.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
            v["Tipo de Solicitação"] = Valor(d.TipoSolicitacao);

            // Empresa
            v["Razão Social"] = Valor(d.RazaoSocial);
            v["Nome Fantasia"] = Valor(d.NomeFantasia);
            v["CNPJ da Empresa"] = Valor(FormatarCnpj(d.Cnpj));
            v["Inscrição Estadual"] = Valor(d.InscricaoEstadual);
            v["Inscrição Municipal"] = Valor(d.InscricaoMunicipal);
            v["Endereço da Sede"] = Valor(Livre(d.Endereco));
            v["Cidade"] = Valor(d.Cidade);
            v["UF"] = Valor(d.Uf);
            v["CEP"] = Valor(d.Cep);
            v["Telefone da Empresa"] = Valor(d.Telefone);
            v["Site da Empresa"] = Valor(d.Site);
            v["E-mail para Pedidos e Notas Fiscais"] = Valor(d.EmailPedidos);
            v["Porte da Empresa"] = Valor(d.Porte);
            v["Categoria de Fornecimento"] = Valor(d.CategoriaFornecimento);
            v["Descrição dos Produtos ou Serviços"] = Valor(Livre(d.DescricaoFornecimento));

            // Contatos (16)
            var contatos = new[] { d.ContatoComercial, d.ContatoFiscal, d.ContatoFinanceiro, d.ContatoIntegridade };
            for (var i = 0; i < TiposContato.Length; i++)
            {
                var c = LerContato(contatos[i]);
                v[$"Contato {TiposContato[i]} - Nome"] = Valor(c[0]);
                v[$"Contato {TiposContato[i]} - Cargo"] = Valor(c[1]);
                v[$"Contato {TiposContato[i]} - E-mail"] = Valor(c[2]);
                v[$"Contato {TiposContato[i]} - Telefone"] = Valor(c[3]);
            }

            // Sociedade — SÓ nome, qualificação e participação (nunca o CPF).
            var quadro = LerJson(d.QuadroSocietarioJson);
            var socios = (quadro["socios"] as JArray ?? new JArray()).OfType<JObject>()
                .Where(s => Texto(s["nome"]).Length > 0)
                .ToList();
            for (var i = 0; i < 4; i++)
            {
                v[$"Sócio {i + 1}"] = i < socios.Count ? Valor(Socio(socios[i])) : SemValor;
            }
            v["Participação dos Sócios em Outras Sociedades"] = SimComDetalhe(Texto(quadro["participaOutras"]), Texto(quadro["outrasSociedades"]));
            v["Grupo Econômico"] = SimComDetalhe(Texto(quadro["grupoEconomico"]), Texto(quadro["grupoEconomicoDetalhe"]));

            // Tributário
            v["Regime Tributário"] = Valor(d.RegimeTributario);
            v["Faixa de Faturamento"] = Valor(d.FaixaFaturamento, NaoSeAplica);
            v["Anexo do Simples Nacional"] = Valor(d.AnexoSimples, NaoSeAplica);
            v["Previsão de Mudança de Regime"] = Valor(d.PrevisaoMudancaRegime);

            // Integridade
            var questionario = LerJson(d.QuestionarioJson);
            for (var i = 1; i <= 11; i++)
            {
                v[$"Resposta 6.{i}"] = Valor(Texto(questionario[$"6.{i}"]));
            }
            v["Certificações da Empresa"] = Valor(Livre(d.Certificacoes), NenhumaCertificacao);
            v["Detalhamento das Respostas de Integridade"] = Valor(Livre(d.DetalhamentoPositivas));

            // Representante (declarações do item 8)
            var declaracoes = LerJson(d.DeclaracoesJson);
            v["Nome do Representante Legal"] = Valor(Texto(declaracoes["representante"]));
            v["Cargo do Representante Legal"] = Valor(Texto(declaracoes["cargo"]));
            v["Local de Assinatura"] = Valor(Texto(declaracoes["local"]));

            return v;
        }

        // [nome, cargo, e-mail, telefone] a partir de "Nome — cargo | e-mail | telefone".
        public static string[] LerContato(string gravado)
        {
            var partes = (gravado ?? string.Empty).Split('|').Select(p => p.Trim()).ToArray();
            var nomeCargo = partes.Length > 0 ? partes[0] : string.Empty;
            var separador = nomeCargo.IndexOf(" — ", StringComparison.Ordinal);
            var nome = separador >= 0 ? nomeCargo.Substring(0, separador).Trim() : nomeCargo;
            var cargo = separador >= 0 ? nomeCargo.Substring(separador + 3).Trim() : string.Empty;
            return new[]
            {
                nome,
                cargo,
                partes.Length > 1 ? partes[1] : string.Empty,
                partes.Length > 2 ? partes[2] : string.Empty
            };
        }

        // "Nome — qualificação — X%" (sem CPF).
        private static string Socio(JObject s)
        {
            var participacao = Texto(s["participacao"]);
            if (participacao.Length > 0 && participacao.IndexOf('%') < 0) { participacao += "%"; }
            return string.Join(" — ", new[] { Livre(Texto(s["nome"])), Livre(Texto(s["cargo"])), participacao }.Where(p => p.Length > 0));
        }

        private static string SimComDetalhe(string resposta, string detalhe)
        {
            var r = (resposta ?? string.Empty).Trim();
            if (r.StartsWith("S", StringComparison.OrdinalIgnoreCase))
            {
                var det = Livre(detalhe);
                return det.Length > 0 ? $"Sim — {det}" : "Sim";
            }
            return r.StartsWith("N", StringComparison.OrdinalIgnoreCase) ? "Não" : SemValor;
        }

        // ------------------------------------------------------------
        // Corpos das chamadas (JSON:API)
        // ------------------------------------------------------------

        public static JObject CorpoEnvelope(string protocolo, string razaoSocial) => new JObject
        {
            ["data"] = new JObject
            {
                ["type"] = "envelopes",
                ["attributes"] = new JObject
                {
                    ["name"] = NomeEnvelope(protocolo, razaoSocial),
                    ["locale"] = "pt-BR",
                    ["auto_close"] = true,
                    ["remind_interval"] = 3,
                    ["block_after_refusal"] = true,
                    ["metadata"] = new JObject { ["protocolo"] = (protocolo ?? string.Empty).Trim() }
                }
            }
        };

        public static JObject CorpoDocumento(string protocolo, string chaveModelo, JObject variaveis) => new JObject
        {
            ["data"] = new JObject
            {
                ["type"] = "documents",
                ["attributes"] = new JObject
                {
                    ["filename"] = NomeArquivo(protocolo),
                    ["template"] = new JObject
                    {
                        ["key"] = (chaveModelo ?? string.Empty).Trim(),
                        ["data"] = variaveis ?? new JObject()
                    }
                }
            }
        };

        public static JObject CorpoSignatario(Signatario s) => new JObject
        {
            ["data"] = new JObject
            {
                ["type"] = "signers",
                ["attributes"] = new JObject
                {
                    ["name"] = NomeSignatario(s?.Nome),
                    ["email"] = (s?.Email ?? string.Empty).Trim(),
                    ["communicate_events"] = new JObject
                    {
                        ["signature_request"] = "email",
                        ["signature_reminder"] = "email",
                        ["document_signed"] = "email"
                    }
                }
            }
        };

        // Representante: agree como legal_representative; Suprimentos: receipt.
        // Os dois com provide_evidence por e-mail.
        public static JObject CorpoRequisitos(string documentoId, string representanteId, string suprimentosId)
        {
            var operacoes = new JArray();
            foreach (var par in new[] { new[] { representanteId, "legal_representative" }, new[] { suprimentosId, "receipt" } })
            {
                operacoes.Add(Requisito(documentoId, par[0], new JObject { ["action"] = "agree", ["role"] = par[1] }));
                operacoes.Add(Requisito(documentoId, par[0], new JObject { ["action"] = "provide_evidence", ["auth"] = "email" }));
            }
            return new JObject { ["atomic:operations"] = operacoes };
        }

        private static JObject Requisito(string documentoId, string signatarioId, JObject atributos) => new JObject
        {
            ["op"] = "add",
            ["data"] = new JObject
            {
                ["type"] = "requirements",
                ["attributes"] = atributos,
                ["relationships"] = new JObject
                {
                    ["document"] = new JObject { ["data"] = new JObject { ["type"] = "documents", ["id"] = documentoId } },
                    ["signer"] = new JObject { ["data"] = new JObject { ["type"] = "signers", ["id"] = signatarioId } }
                }
            }
        };

        public static JObject CorpoStatus(string envelopeId, string status) => new JObject
        {
            ["data"] = new JObject
            {
                ["id"] = envelopeId,
                ["type"] = "envelopes",
                ["attributes"] = new JObject { ["status"] = status }
            }
        };

        public static JObject CorpoCancelarDocumento(string documentoId) => new JObject
        {
            ["data"] = new JObject
            {
                ["id"] = documentoId,
                ["type"] = "documents",
                ["attributes"] = new JObject { ["status"] = "canceled" }
            }
        };

        public static JObject CorpoNotificacao() => new JObject
        {
            ["data"] = new JObject { ["type"] = "notifications", ["attributes"] = new JObject() }
        };

        // ------------------------------------------------------------
        // Sequência completa
        // ------------------------------------------------------------

        public static ResultadoEnvioFicha Enviar(IClicksignHttp http, ParametrosEnvioFicha p)
        {
            var resultado = new ResultadoEnvioFicha();

            if (!string.IsNullOrWhiteSpace(p.EnvelopeAnteriorId))
            {
                resultado.AnteriorCancelado = CancelarAnterior(http, p.EnvelopeAnteriorId.Trim(), resultado.Avisos);
            }

            var envelopeId = IdCriado(Chamar(http, "POST", "envelopes", ContentTypeJsonApi,
                CorpoEnvelope(p.Dados.Protocolo, p.Dados.RazaoSocial), "criar o envelope"), "envelope");

            try
            {
                var documentoId = IdCriado(Chamar(http, "POST", $"envelopes/{envelopeId}/documents", ContentTypeJsonApi,
                    CorpoDocumento(p.Dados.Protocolo, p.ChaveModelo, VariaveisModelo(p.Dados, p.DataEnvio)), "gerar a ficha pelo modelo"), "documento");

                var representanteId = IdCriado(Chamar(http, "POST", $"envelopes/{envelopeId}/signers", ContentTypeJsonApi,
                    CorpoSignatario(p.Representante), "incluir o representante"), "signatário");

                var suprimentosId = IdCriado(Chamar(http, "POST", $"envelopes/{envelopeId}/signers", ContentTypeJsonApi,
                    CorpoSignatario(p.Suprimentos), "incluir Suprimentos"), "signatário");

                Chamar(http, "POST", $"envelopes/{envelopeId}/bulk_requirements", ContentTypeAtomico,
                    CorpoRequisitos(documentoId, representanteId, suprimentosId), "definir as assinaturas");

                Chamar(http, "PATCH", $"envelopes/{envelopeId}", ContentTypeJsonApi,
                    CorpoStatus(envelopeId, "running"), "ativar o envelope");
            }
            catch (FalhaClicksign)
            {
                // Rascunho incompleto não fica para trás (melhor esforço).
                try { http.Enviar("DELETE", $"envelopes/{envelopeId}", ContentTypeJsonApi, string.Empty); }
                catch (Exception) { /* a falha original é a que importa */ }
                throw;
            }

            // Já ativo: sem a notificação, o Clicksign ainda envia o lembrete.
            try
            {
                var notificacao = http.Enviar("POST", $"envelopes/{envelopeId}/notifications", ContentTypeJsonApi, CorpoNotificacao().ToString(Formatting.None));
                if (!notificacao.Ok)
                {
                    resultado.Avisos.Add($"Envelope ativado, mas a notificação imediata falhou (HTTP {notificacao.Status}); o Clicksign envia no próximo lembrete.");
                }
            }
            catch (Exception)
            {
                resultado.Avisos.Add("Envelope ativado, mas a notificação imediata falhou; o Clicksign envia no próximo lembrete.");
            }

            resultado.EnvelopeId = envelopeId;
            return resultado;
        }

        // Rascunho → exclui; em andamento → cancela cada documento em
        // andamento; finalizado/cancelado → nada. Nunca lança.
        public static bool CancelarAnterior(IClicksignHttp http, string envelopeId, List<string> avisos)
        {
            try
            {
                var lido = http.Enviar("GET", $"envelopes/{envelopeId}", ContentTypeJsonApi, string.Empty);
                if (lido.Status == 404) { return false; }
                if (!lido.Ok)
                {
                    avisos.Add($"Não foi possível consultar o envelope anterior (HTTP {lido.Status}); confira no Clicksign se ele precisa ser cancelado.");
                    return false;
                }

                var status = Texto(LerJson(lido.Corpo).SelectToken("data.attributes.status"));
                if (status == "draft")
                {
                    var excluido = http.Enviar("DELETE", $"envelopes/{envelopeId}", ContentTypeJsonApi, string.Empty);
                    if (excluido.Ok) { return true; }
                    avisos.Add($"O rascunho anterior não foi excluído (HTTP {excluido.Status}).");
                    return false;
                }
                if (status != "running") { return false; }

                var documentos = http.Enviar("GET", $"envelopes/{envelopeId}/documents", ContentTypeJsonApi, string.Empty);
                if (!documentos.Ok)
                {
                    avisos.Add($"O envelope anterior não foi cancelado (HTTP {documentos.Status}); cancele-o no Clicksign.");
                    return false;
                }

                var todos = true;
                foreach (var doc in (LerJson(documentos.Corpo)["data"] as JArray ?? new JArray()).OfType<JObject>())
                {
                    if (Texto(doc.SelectToken("attributes.status")) != "running") { continue; }
                    var id = Texto(doc["id"]);
                    var cancelado = http.Enviar("PATCH", $"envelopes/{envelopeId}/documents/{id}", ContentTypeJsonApi,
                        CorpoCancelarDocumento(id).ToString(Formatting.None));
                    todos &= cancelado.Ok;
                }
                if (!todos)
                {
                    avisos.Add("O envelope anterior não foi cancelado por completo; cancele-o no Clicksign.");
                }
                return todos;
            }
            catch (Exception)
            {
                avisos.Add("O envelope anterior não foi cancelado (falha de comunicação); cancele-o no Clicksign.");
                return false;
            }
        }

        private static RespostaClicksign Chamar(IClicksignHttp http, string metodo, string caminho, string contentType, JObject corpo, string etapa)
        {
            RespostaClicksign r;
            try
            {
                r = http.Enviar(metodo, caminho, contentType, corpo.ToString(Formatting.None));
            }
            catch (Exception)
            {
                throw new FalhaClicksign($"Não foi possível falar com o Clicksign para {etapa}. Tente de novo em instantes.");
            }
            if (!r.Ok)
            {
                throw new FalhaClicksign(MensagemErro(r, etapa));
            }
            return r;
        }

        private static string IdCriado(RespostaClicksign r, string oQue)
        {
            var id = Texto(LerJson(r.Corpo).SelectToken("data.id"));
            if (id.Length == 0)
            {
                throw new FalhaClicksign($"O Clicksign não devolveu o id do {oQue}.");
            }
            return id;
        }

        // "O Clicksign recusou <etapa> (HTTP 422): <detalhe>" — sem e-mail/CPF.
        public static string MensagemErro(RespostaClicksign r, string etapa)
        {
            if (r.Status == 401 || r.Status == 403)
            {
                return "O Clicksign recusou o token salvo em Integrações (CLICKSIGN). Confira o token e o ambiente.";
            }
            var detalhes = (LerJson(r.Corpo)["errors"] as JArray ?? new JArray()).OfType<JObject>()
                .Select(e => Texto(e["detail"]).Length > 0 ? Texto(e["detail"]) : Texto(e["title"]))
                .Where(t => t.Length > 0)
                .ToList();
            var detalhe = SemDadosPessoais(string.Join("; ", detalhes));
            if (detalhe.Length > 250) { detalhe = detalhe.Substring(0, 250); }
            return $"O Clicksign recusou {etapa} (HTTP {r.Status})" + (detalhe.Length > 0 ? $": {detalhe}" : ".");
        }

        // ------------------------------------------------------------
        // Auxiliares
        // ------------------------------------------------------------

        private static string Valor(string valor, string padrao = SemValor)
        {
            var v = (valor ?? string.Empty).Trim();
            return v.Length > 0 ? v : padrao;
        }

        // Texto livre: sem CPF (o modelo não aceita dado pessoal sensível).
        private static string Livre(string texto) =>
            Cpf.Replace(texto ?? string.Empty, "[dado removido]").Trim();

        private static string Texto(JToken token)
        {
            if (token == null || token.Type == JTokenType.Null) { return string.Empty; }
            return (token.Type == JTokenType.String ? (string)token : token.ToString(Formatting.None)).Trim();
        }

        private static JObject LerJson(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) { return new JObject(); }
            try
            {
                return JToken.Parse(json) as JObject ?? new JObject();
            }
            catch (JsonException)
            {
                return new JObject();
            }
        }

        // 14 posições (numérico ou alfanumérico) → 00.000.000/0000-00.
        private static string FormatarCnpj(string cnpj)
        {
            var c = Regex.Replace((cnpj ?? string.Empty).ToUpperInvariant(), "[^0-9A-Z]", string.Empty);
            return c.Length == 14
                ? $"{c.Substring(0, 2)}.{c.Substring(2, 3)}.{c.Substring(5, 3)}/{c.Substring(8, 4)}-{c.Substring(12, 2)}"
                : c;
        }
    }
}
