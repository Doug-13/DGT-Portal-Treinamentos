using System;
using System.Collections.Generic;
using System.Linq;
using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Sugestão da IA na conferência de documentos. Dados fictícios
    // (CNPJ e CPF inventados).
    public class SugestaoDocumentoIaTests
    {
        private const string CnpjFornecedor = "11222333000181";

        private static readonly List<TipoDocumentoIa> Tipos = new List<TipoDocumentoIa>
        {
            new TipoDocumentoIa { Id = "aaaaaaaa-0000-0000-0000-000000000001", Nome = "CND Federal" },
            new TipoDocumentoIa { Id = "aaaaaaaa-0000-0000-0000-000000000002", Nome = "Contrato social" }
        };

        private static string Json(object tipoId, string confianca = "alta", string emissao = "2026-11-01", string validade = "2027-04-30",
            string[] cnpjs = null, string observacao = "Certidão negativa.") =>
            new JObject
            {
                ["tipoId"] = tipoId == null ? JValue.CreateNull() : JToken.FromObject(tipoId),
                ["confianca"] = confianca,
                ["dataEmissao"] = emissao,
                ["dataValidade"] = validade,
                ["cnpjsEncontrados"] = new JArray((cnpjs ?? new[] { "11.222.333/0001-81" }).Cast<object>().ToArray()),
                ["observacao"] = observacao
            }.ToString();

        // ---------------- parse do JSON da IA ----------------

        [Fact]
        public void Interpreta_a_sugestao_valida()
        {
            var s = SugestaoDocumentoIa.InterpretarJson(Json(Tipos[0].Id), Tipos);
            Assert.Equal(Tipos[0].Id, s.TipoId);
            Assert.Equal("CND Federal", s.TipoNome);
            Assert.Equal("alta", s.Confianca);
            Assert.Equal("2026-11-01", s.DataEmissao);
            Assert.Equal("2027-04-30", s.DataValidade);
            Assert.Single(s.CnpjsEncontrados);
        }

        [Fact]
        public void Json_invalido_vira_erro_curto_sem_o_conteudo()
        {
            var erro = Assert.Throws<FormatException>(() => SugestaoDocumentoIa.InterpretarJson("JVBERi0xLjQKJcfsj6IKNSAwIG9iago= não é json", Tipos));
            Assert.Equal("A IA devolveu uma resposta inválida.", erro.Message);
        }

        [Theory]
        [InlineData("2026-13-01")]
        [InlineData("01/11/2026")]
        [InlineData("1890-01-01")]
        [InlineData("amanhã")]
        [InlineData("")]
        public void Data_invalida_fica_vazia(string data)
        {
            var s = SugestaoDocumentoIa.InterpretarJson(Json(Tipos[0].Id, emissao: data), Tipos);
            Assert.Null(s.DataEmissao);
        }

        [Fact]
        public void Validade_anterior_a_emissao_e_descartada()
        {
            var s = SugestaoDocumentoIa.InterpretarJson(Json(Tipos[0].Id, emissao: "2026-11-01", validade: "2026-10-01"), Tipos);
            Assert.Equal("2026-11-01", s.DataEmissao);
            Assert.Null(s.DataValidade);
        }

        [Fact]
        public void TipoId_inexistente_vira_nulo_e_confianca_cai()
        {
            var s = SugestaoDocumentoIa.InterpretarJson(Json("bbbbbbbb-0000-0000-0000-000000000009"), Tipos);
            Assert.Null(s.TipoId);
            Assert.Null(s.TipoNome);
            Assert.Equal("baixa", s.Confianca);

            Assert.Null(SugestaoDocumentoIa.InterpretarJson(Json(null), Tipos).TipoId);
            Assert.Null(SugestaoDocumentoIa.InterpretarJson(Json(""), Tipos).TipoId);
        }

        [Fact]
        public void Confianca_desconhecida_vira_baixa_e_media_com_acento_e_aceita()
        {
            Assert.Equal("baixa", SugestaoDocumentoIa.InterpretarJson(Json(Tipos[0].Id, confianca: "certeza"), Tipos).Confianca);
            Assert.Equal("media", SugestaoDocumentoIa.InterpretarJson(Json(Tipos[0].Id, confianca: "média"), Tipos).Confianca);
        }

        [Fact]
        public void Observacao_sai_sem_cpf_cnpj_email_e_com_200_caracteres()
        {
            var texto = "Sócio 123.456.789-09, empresa 11.222.333/0001-81, contato fulano@exemplo.com.br. " + new string('x', 300);
            var s = SugestaoDocumentoIa.InterpretarJson(Json(Tipos[0].Id, observacao: texto), Tipos);
            Assert.DoesNotContain("123.456.789-09", s.Observacao);
            Assert.DoesNotContain("11.222.333/0001-81", s.Observacao);
            Assert.DoesNotContain("@", s.Observacao);
            Assert.True(s.Observacao.Length <= 200);
        }

        [Fact]
        public void Resposta_da_api_le_o_texto_e_trata_recusa_e_corte()
        {
            var ok = new JObject
            {
                ["stop_reason"] = "end_turn",
                ["content"] = new JArray(
                    new JObject { ["type"] = "thinking", ["thinking"] = "" },
                    new JObject { ["type"] = "text", ["text"] = Json(Tipos[1].Id) })
            }.ToString();
            Assert.Equal(Tipos[1].Id, SugestaoDocumentoIa.InterpretarResposta(ok, Tipos).TipoId);

            Assert.Throws<FormatException>(() => SugestaoDocumentoIa.InterpretarResposta("{\"stop_reason\":\"refusal\",\"content\":[]}", Tipos));
            Assert.Throws<FormatException>(() => SugestaoDocumentoIa.InterpretarResposta("{\"stop_reason\":\"max_tokens\",\"content\":[]}", Tipos));
            Assert.Throws<FormatException>(() => SugestaoDocumentoIa.InterpretarResposta("<html>erro</html>", Tipos));
        }

        // ---------------- CNPJ ----------------

        [Theory]
        [InlineData("11.222.333/0001-81", true)]   // com máscara
        [InlineData("11222333000181", true)]       // sem máscara
        [InlineData("11.222.333", true)]           // só a raiz (ex.: CND federal)
        [InlineData("11.222.333/0002-62", false)]  // filial: mesma raiz, outro estabelecimento
        [InlineData("99.888.777/0001-66", false)]
        public void Compara_o_cnpj_do_documento(string doDocumento, bool esperado)
        {
            Assert.Equal(esperado, SugestaoDocumentoIa.CnpjConfere(CnpjFornecedor, new[] { doDocumento }));
            // CNPJ do cadastro com máscara também.
            Assert.Equal(esperado, SugestaoDocumentoIa.CnpjConfere("11.222.333/0001-81", new[] { doDocumento }));
        }

        [Fact]
        public void Sem_cnpj_no_documento_ou_no_cadastro_fica_nulo()
        {
            Assert.Null(SugestaoDocumentoIa.CnpjConfere(CnpjFornecedor, new string[0]));
            Assert.Null(SugestaoDocumentoIa.CnpjConfere(CnpjFornecedor, new[] { "abc", "123" }));
            Assert.Null(SugestaoDocumentoIa.CnpjConfere("", new[] { CnpjFornecedor }));
            // Um que confere basta.
            Assert.True(SugestaoDocumentoIa.CnpjConfere(CnpjFornecedor, new[] { "99888777000166", CnpjFornecedor }));
        }

        [Fact]
        public void Resposta_ao_portal_nao_leva_os_cnpjs()
        {
            var s = SugestaoDocumentoIa.InterpretarJson(Json(Tipos[0].Id), Tipos);
            var r = SugestaoDocumentoIa.RespostaAoPortal(s, SugestaoDocumentoIa.CnpjConfere(CnpjFornecedor, s.CnpjsEncontrados));
            Assert.Equal(new[] { "tipoId", "tipoNome", "confianca", "dataEmissao", "dataValidade", "cnpjConfere", "observacao" },
                r.Properties().Select(p => p.Name).ToArray());
            Assert.True((bool)r["cnpjConfere"]);
            Assert.DoesNotContain("11.222.333", r.ToString());
            Assert.DoesNotContain(CnpjFornecedor, r.ToString());
        }

        // ---------------- arquivo ----------------

        [Fact]
        public void Limite_de_5_MB()
        {
            var cincoMb = Convert.ToBase64String(new byte[5 * 1024 * 1024]);
            var acima = Convert.ToBase64String(new byte[5 * 1024 * 1024 + 1]);
            Assert.Equal(5L * 1024 * 1024, SugestaoDocumentoIa.TamanhoBytes(cincoMb));
            Assert.Equal(string.Empty, SugestaoDocumentoIa.ValidarArquivo("application/pdf", cincoMb));
            Assert.Equal(SugestaoDocumentoIa.MensagemArquivoGrande, SugestaoDocumentoIa.ValidarArquivo("application/pdf", acima));
        }

        [Theory]
        [InlineData("application/pdf", "x.bin", "application/pdf")]
        [InlineData("", "Contrato.PDF", "application/pdf")]
        [InlineData("image/jpg", "", "image/jpeg")]
        [InlineData("", "foto.jpeg", "image/jpeg")]
        [InlineData("", "print.png", "image/png")]
        [InlineData("application/msword", "ficha.docx", "")]
        public void Tipos_aceitos(string mime, string nome, string esperado)
        {
            Assert.Equal(esperado, SugestaoDocumentoIa.Mime(mime, nome));
        }

        [Fact]
        public void Arquivo_invalido_tem_mensagem_sem_o_conteudo()
        {
            Assert.NotEqual(string.Empty, SugestaoDocumentoIa.ValidarArquivo("", "QUJD"));
            Assert.Equal("Arquivo vazio.", SugestaoDocumentoIa.ValidarArquivo("image/png", ""));
            Assert.Equal("Conteúdo do arquivo inválido.", SugestaoDocumentoIa.ValidarArquivo("image/png", "isto não é base64!"));
        }

        [Fact]
        public void Pedido_ao_claude_usa_o_bloco_certo_e_json_estrito()
        {
            var b64 = Convert.ToBase64String(new byte[] { 1, 2, 3 });
            var pdf = SugestaoDocumentoIa.Pedido("claude-opus-5-5", "low", Tipos, "application/pdf", b64);
            var png = SugestaoDocumentoIa.Pedido("claude-opus-5-5", "nada", Tipos, "image/png", b64);

            Assert.Equal("document", (string)pdf.SelectToken("messages[0].content[0].type"));
            Assert.Equal("image", (string)png.SelectToken("messages[0].content[0].type"));
            Assert.Equal("json_schema", (string)pdf.SelectToken("output_config.format.type"));
            Assert.False((bool)pdf.SelectToken("output_config.format.schema.additionalProperties"));
            Assert.Equal("low", (string)png.SelectToken("output_config.effort"));   // esforço desconhecido → padrão
            Assert.Equal("default", (string)pdf["fallbacks"]);
            Assert.Null(pdf["temperature"]);
            Assert.Contains(Tipos[0].Id, (string)pdf.SelectToken("messages[0].content[1].text"));
        }
    }
}
