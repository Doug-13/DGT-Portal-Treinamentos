using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Reenvio da ficha para assinatura (Clicksign API v3) com um cliente
    // HTTP falso. Dados fictícios (CPF e CNPJ inventados).
    public class FichaClicksignEnvioTests
    {
        private const string CpfFicticio = "123.456.789-09";
        private static readonly DateTime Hoje = new DateTime(2026, 12, 10);

        // Grava cada chamada e responde como o Clicksign.
        private sealed class ClicksignFalso : IClicksignHttp
        {
            public readonly List<(string Metodo, string Caminho, string ContentType, string Corpo)> Chamadas =
                new List<(string, string, string, string)>();
            public string StatusAnterior = "running";
            public int FalharEm = -1;      // índice da chamada que devolve 422
            private int _signatarios;

            public RespostaClicksign Enviar(string metodo, string caminho, string contentType, string corpo)
            {
                Chamadas.Add((metodo, caminho, contentType, corpo));
                if (Chamadas.Count - 1 == FalharEm)
                {
                    return new RespostaClicksign { Status = 422, Corpo = "{\"errors\":[{\"detail\":\"email representante@empresa.com.br inválido\"}]}" };
                }
                if (metodo == "GET" && caminho == "envelopes/anterior")
                {
                    return Ok($"{{\"data\":{{\"id\":\"anterior\",\"attributes\":{{\"status\":\"{StatusAnterior}\"}}}}}}");
                }
                if (metodo == "GET" && caminho == "envelopes/anterior/documents")
                {
                    return Ok("{\"data\":[{\"id\":\"doc-velho\",\"attributes\":{\"status\":\"running\"}},{\"id\":\"doc-fechado\",\"attributes\":{\"status\":\"closed\"}}]}");
                }
                if (metodo == "POST" && caminho == "envelopes") { return Ok("{\"data\":{\"id\":\"env-1\"}}"); }
                if (metodo == "POST" && caminho.EndsWith("/documents")) { return Ok("{\"data\":{\"id\":\"doc-1\"}}"); }
                if (metodo == "POST" && caminho.EndsWith("/signers")) { _signatarios++; return Ok($"{{\"data\":{{\"id\":\"sig-{_signatarios}\"}}}}"); }
                if (metodo == "DELETE") { return new RespostaClicksign { Status = 204 }; }
                return Ok("{}");
            }

            private static RespostaClicksign Ok(string corpo) => new RespostaClicksign { Status = 200, Corpo = corpo };
        }

        private static DadosFichaEnvio Dados() => new DadosFichaEnvio
        {
            Protocolo = "FORN-2026-0042",
            TipoSolicitacao = "Cadastro inicial",
            RazaoSocial = "Empresa Exemplo Ltda",
            Cnpj = "11222333000181",
            Cidade = "Porto Alegre",
            Uf = "RS",
            Telefone = "51999998888",
            EmailPedidos = "pedidos@exemplo.com.br",
            ContatoComercial = "Fulano de Tal — Gerente | fulano@exemplo.com.br | (51) 3333-0000",
            QuadroSocietarioJson = new JObject
            {
                ["socios"] = new JArray
                {
                    new JObject { ["nome"] = "Beltrano Silva", ["cargo"] = "Sócio administrador", ["cpf"] = "12345678909", ["participacao"] = "60" },
                    new JObject { ["nome"] = "Ciclano Souza", ["cargo"] = "Sócio", ["cpf"] = CpfFicticio, ["participacao"] = "40%" }
                },
                ["participaOutras"] = "Sim",
                ["outrasSociedades"] = "Outra Empresa Ltda",
                ["grupoEconomico"] = "Não"
            }.ToString(),
            QuestionarioJson = "{\"6.1\":\"Não\",\"6.8\":\"Sim\"}",
            DetalhamentoPositivas = $"Sócio com CPF {CpfFicticio} citado no texto.",
            DeclaracoesJson = "{\"representante\":\"Beltrano Silva\",\"cargo\":\"Sócio administrador\",\"local\":\"Porto Alegre\"}"
        };

        private static ParametrosEnvioFicha Parametros(string anterior = "") => new ParametrosEnvioFicha
        {
            Dados = Dados(),
            Representante = new Signatario { Nome = "Beltrano Silva", Email = "representante@exemplo.com.br" },
            Suprimentos = new Signatario { Nome = "Analista Suprimentos", Email = "suprimentos@exemplo.com.br" },
            ChaveModelo = "00000000-0000-0000-0000-000000000001",
            EnvelopeAnteriorId = anterior,
            DataEnvio = Hoje
        };

        [Fact]
        public void Monta_as_60_variaveis_com_os_valores_padrao_nos_vazios()
        {
            var v = FichaClicksignEnvio.VariaveisModelo(Dados(), Hoje);

            Assert.Equal(60, v.Properties().Count());
            Assert.All(v.Properties(), p => Assert.False(string.IsNullOrWhiteSpace((string)p.Value), p.Name));

            Assert.Equal("FORN-2026-0042", (string)v["Protocolo"]);
            Assert.Equal("10/12/2026", (string)v["Data de Envio da Ficha"]);
            Assert.Equal("11.222.333/0001-81", (string)v["CNPJ da Empresa"]);
            Assert.Equal("—", (string)v["Nome Fantasia"]);
            Assert.Equal("Não se aplica", (string)v["Faixa de Faturamento"]);
            Assert.Equal("Não se aplica", (string)v["Anexo do Simples Nacional"]);
            Assert.Equal("Nenhuma informada", (string)v["Certificações da Empresa"]);

            Assert.Equal("Fulano de Tal", (string)v["Contato Comercial - Nome"]);
            Assert.Equal("Gerente", (string)v["Contato Comercial - Cargo"]);
            Assert.Equal("fulano@exemplo.com.br", (string)v["Contato Comercial - E-mail"]);
            Assert.Equal("(51) 3333-0000", (string)v["Contato Comercial - Telefone"]);
            Assert.Equal("—", (string)v["Contato Integridade - Nome"]);

            Assert.Equal("Beltrano Silva — Sócio administrador — 60%", (string)v["Sócio 1"]);
            Assert.Equal("Ciclano Souza — Sócio — 40%", (string)v["Sócio 2"]);
            Assert.Equal("—", (string)v["Sócio 3"]);
            Assert.Equal("Sim — Outra Empresa Ltda", (string)v["Participação dos Sócios em Outras Sociedades"]);
            Assert.Equal("Não", (string)v["Grupo Econômico"]);

            Assert.Equal("Não", (string)v["Resposta 6.1"]);
            Assert.Equal("Sim", (string)v["Resposta 6.8"]);
            Assert.Equal("—", (string)v["Resposta 6.11"]);
            Assert.Equal("Beltrano Silva", (string)v["Nome do Representante Legal"]);
            Assert.Equal("Porto Alegre", (string)v["Local de Assinatura"]);
            // Telefone de 11 dígitos não é confundido com CPF.
            Assert.Equal("51999998888", (string)v["Telefone da Empresa"]);
        }

        [Fact]
        public void Cadastro_vazio_vai_todo_com_valores_padrao()
        {
            var v = FichaClicksignEnvio.VariaveisModelo(new DadosFichaEnvio(), Hoje);
            Assert.Equal(60, v.Properties().Count());
            Assert.Equal("—", (string)v["Razão Social"]);
            Assert.Equal("—", (string)v["Grupo Econômico"]);
        }

        [Theory]
        [InlineData("Fulano", "Fulano Representante")]
        [InlineData("  Fulano  ", "Fulano Representante")]
        [InlineData("Fulano de Tal", "Fulano de Tal")]
        [InlineData("", "Representante Legal")]
        public void Nome_com_uma_palavra_ganha_Representante(string nome, string esperado)
        {
            Assert.Equal(esperado, FichaClicksignEnvio.NomeSignatario(nome));
            Assert.Equal(esperado, (string)FichaClicksignEnvio.CorpoSignatario(new Signatario { Nome = nome, Email = "a@b.com" }).SelectToken("data.attributes.name"));
        }

        [Theory]
        [InlineData("representante@empresa.com.br", true)]
        [InlineData("sem-arroba.com.br", false)]
        [InlineData("fulano@semponto", false)]
        [InlineData("fulano@dominio.", false)]
        [InlineData("fulano @empresa.com", false)]
        [InlineData("a@b@c.com", false)]
        [InlineData("", false)]
        public void Email_invalido_bloqueia(string email, bool valido)
        {
            Assert.Equal(valido, FichaClicksignEnvio.ValidarEmail(email).Length == 0);
        }

        [Fact]
        public void Fornecedor_suspenso_ou_inativo_bloqueia()
        {
            Assert.NotEqual(string.Empty, FichaClicksignEnvio.Bloqueio("Suspenso", true));
            Assert.NotEqual(string.Empty, FichaClicksignEnvio.Bloqueio("Homologado", false));
            Assert.Equal(string.Empty, FichaClicksignEnvio.Bloqueio("Em homologação", true));
            Assert.Equal(string.Empty, FichaClicksignEnvio.Bloqueio("Homologado", null));
        }

        [Fact]
        public void Sequencia_completa_e_filename_comeca_com_Ficha_()
        {
            var http = new ClicksignFalso();
            var r = FichaClicksignEnvio.Enviar(http, Parametros());

            Assert.Equal("env-1", r.EnvelopeId);
            Assert.Empty(r.Avisos);
            Assert.Equal(new[]
            {
                "POST envelopes",
                "POST envelopes/env-1/documents",
                "POST envelopes/env-1/signers",
                "POST envelopes/env-1/signers",
                "POST envelopes/env-1/bulk_requirements",
                "PATCH envelopes/env-1",
                "POST envelopes/env-1/notifications"
            }, http.Chamadas.Select(c => $"{c.Metodo} {c.Caminho}").ToArray());

            var documento = JObject.Parse(http.Chamadas[1].Corpo);
            var filename = (string)documento.SelectToken("data.attributes.filename");
            Assert.StartsWith("Ficha_", filename);
            Assert.Equal("Ficha_FORN-2026-0042.docx", filename);
            Assert.Equal("00000000-0000-0000-0000-000000000001", (string)documento.SelectToken("data.attributes.template.key"));
            Assert.Equal(60, ((JObject)documento.SelectToken("data.attributes.template.data")).Properties().Count());

            var envelope = JObject.Parse(http.Chamadas[0].Corpo).SelectToken("data.attributes");
            Assert.Equal("Ficha cadastral FORN-2026-0042 - Empresa Exemplo Ltda", (string)envelope["name"]);
            Assert.Equal("pt-BR", (string)envelope["locale"]);
            Assert.True((bool)envelope["block_after_refusal"]);

            var requisitos = (JArray)JObject.Parse(http.Chamadas[4].Corpo)["atomic:operations"];
            Assert.Equal(4, requisitos.Count);
            Assert.Equal("legal_representative", (string)requisitos[0].SelectToken("data.attributes.role"));
            Assert.Equal("sig-1", (string)requisitos[0].SelectToken("data.relationships.signer.data.id"));
            Assert.Equal("email", (string)requisitos[1].SelectToken("data.attributes.auth"));
            Assert.Equal("receipt", (string)requisitos[2].SelectToken("data.attributes.role"));
            Assert.Equal("sig-2", (string)requisitos[3].SelectToken("data.relationships.signer.data.id"));
            Assert.Contains("ext=", http.Chamadas[4].ContentType);

            Assert.Equal("running", (string)JObject.Parse(http.Chamadas[5].Corpo).SelectToken("data.attributes.status"));
        }

        [Fact]
        public void Nenhum_CPF_no_payload()
        {
            var http = new ClicksignFalso();
            FichaClicksignEnvio.Enviar(http, Parametros("anterior"));

            var cpf = new Regex(@"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b");
            foreach (var chamada in http.Chamadas)
            {
                Assert.DoesNotContain("12345678909", chamada.Corpo);
                Assert.DoesNotContain(CpfFicticio, chamada.Corpo);
                Assert.DoesNotContain("\"cpf\"", chamada.Corpo);
                // Só o telefone (11 dígitos sem máscara) pode parecer CPF; nada mais.
                Assert.All(cpf.Matches(chamada.Corpo).Cast<Match>(), m => Assert.Equal("51999998888", m.Value));
            }
        }

        [Fact]
        public void Envelope_anterior_em_andamento_tem_os_documentos_cancelados()
        {
            var http = new ClicksignFalso();
            var r = FichaClicksignEnvio.Enviar(http, Parametros("anterior"));

            Assert.True(r.AnteriorCancelado);
            var cancelamentos = http.Chamadas.Where(c => c.Metodo == "PATCH" && c.Caminho.StartsWith("envelopes/anterior/documents/")).ToList();
            Assert.Single(cancelamentos);
            Assert.Equal("envelopes/anterior/documents/doc-velho", cancelamentos[0].Caminho);
            Assert.Equal("canceled", (string)JObject.Parse(cancelamentos[0].Corpo).SelectToken("data.attributes.status"));
        }

        [Fact]
        public void Rascunho_anterior_e_excluido()
        {
            var http = new ClicksignFalso { StatusAnterior = "draft" };
            var r = FichaClicksignEnvio.Enviar(http, Parametros("anterior"));
            Assert.True(r.AnteriorCancelado);
            Assert.Contains(http.Chamadas, c => c.Metodo == "DELETE" && c.Caminho == "envelopes/anterior");
        }

        [Fact]
        public void Falha_ao_cancelar_o_anterior_segue_com_aviso()
        {
            var http = new ClicksignFalso { FalharEm = 0 };   // GET do envelope anterior
            var r = FichaClicksignEnvio.Enviar(http, Parametros("anterior"));
            Assert.False(r.AnteriorCancelado);
            Assert.Equal("env-1", r.EnvelopeId);
            Assert.Single(r.Avisos);
        }

        [Fact]
        public void Falha_no_meio_exclui_o_rascunho_e_a_mensagem_nao_tem_email()
        {
            var http = new ClicksignFalso { FalharEm = 2 };   // 1º signatário
            var erro = Assert.Throws<FalhaClicksign>(() => FichaClicksignEnvio.Enviar(http, Parametros()));

            Assert.Contains("HTTP 422", erro.Message);
            Assert.DoesNotContain("@", erro.Message);
            Assert.Equal("DELETE envelopes/env-1", $"{http.Chamadas.Last().Metodo} {http.Chamadas.Last().Caminho}");
        }

        [Fact]
        public void Reenvio_volta_para_aguardando_e_tira_a_assinatura_anterior()
        {
            var assinadas = FichaFornecedorClicksign.MarcarAssinadas(
                JObject.Parse("{\"representante\":\"Beltrano Silva\"}"), "env-velho", new DateTime(2026, 12, 1, 12, 0, 0), "doc-1", "https://x/f.pdf");
            var d = FichaFornecedorClicksign.MarcarReenviada(assinadas, Hoje);

            Assert.Equal(FichaFornecedorClicksign.SituacaoAguardando, (string)d["situacao"]);
            Assert.False((bool)d["aceitas"]);
            Assert.Null(d["assinadoEm"]);
            Assert.Null(d["envelopeId"]);
            Assert.Equal("2026-12-10", (string)d["reenviadaEm"]);
            Assert.Equal("Beltrano Silva", (string)d["representante"]);
        }
    }
}
