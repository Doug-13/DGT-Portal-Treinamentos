using System;
using System.Collections.Generic;
using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Ficha assinada no Clicksign, declarações, representante x QSA e 611.
    // Dados fictícios.
    public class FichaFornecedorClicksignTests
    {
        private static readonly DateTime Hoje = new DateTime(2026, 12, 8);

        [Fact]
        public void Ficha_sem_a_pergunta_de_aceite_fica_aguardando_assinatura()
        {
            var d = FichaFornecedorClicksign.Declaracoes(new JObject(), "Fulano de Tal", "Sócio", "Porto Alegre", Hoje);
            Assert.False((bool)d["aceitas"]);
            Assert.Equal(FichaFornecedorClicksign.SituacaoAguardando, (string)d["situacao"]);
            Assert.Equal("2026-12-08", (string)d["data"]);
        }

        [Theory]
        [InlineData("Sim, declaro", true)]
        [InlineData("Declaro que li", true)]
        [InlineData("Não", false)]
        public void Ficha_antiga_com_a_pergunta_segue_igual(string resposta, bool aceitas)
        {
            var d = FichaFornecedorClicksign.Declaracoes(new JObject { ["declaracoesAceitas"] = resposta }, "Fulano", "", "", Hoje);
            Assert.Equal(aceitas, (bool)d["aceitas"]);
            Assert.NotEqual(FichaFornecedorClicksign.SituacaoAguardando, (string)d["situacao"]);
        }

        [Fact]
        public void Mesmo_envelope_nao_duplica()
        {
            var d = FichaFornecedorClicksign.MarcarAssinadas(new JObject { ["representante"] = "Fulano" },
                "env-123", new DateTime(2026, 12, 8, 14, 30, 0, DateTimeKind.Utc), "doc-1", "https://exemplo.sharepoint.com/f.pdf");
            Assert.True(FichaFornecedorClicksign.EnvelopeJaRecebido(d, "ENV-123"));
            Assert.False(FichaFornecedorClicksign.EnvelopeJaRecebido(d, "env-999"));
            Assert.False(FichaFornecedorClicksign.EnvelopeJaRecebido(new JObject(), "env-123"));
        }

        [Fact]
        public void Marcar_assinadas_preserva_o_resto_e_guarda_a_data()
        {
            var d = FichaFornecedorClicksign.MarcarAssinadas(
                new JObject { ["representante"] = "Fulano", ["cargo"] = "Sócio", ["aceitas"] = false },
                "env-1", new DateTime(2026, 12, 8, 14, 30, 0, DateTimeKind.Utc), "doc-1", "https://x/f.pdf");
            Assert.True((bool)d["aceitas"]);
            Assert.Equal(FichaFornecedorClicksign.SituacaoAssinadas, (string)d["situacao"]);
            Assert.Equal("2026-12-08T14:30:00Z", (string)d["assinadoEm"]);
            Assert.Equal("Sócio", (string)d["cargo"]);
            Assert.Equal("doc-1", (string)d["documentoId"]);
        }

        [Theory]
        [InlineData("", "env", "2026-12-08T14:30:00Z", "https://x/f.pdf", "protocolo")]
        [InlineData("FORN-2026-0001", "", "2026-12-08T14:30:00Z", "https://x/f.pdf", "envelopeId")]
        [InlineData("FORN-2026-0001", "env", "ontem", "https://x/f.pdf", "assinadoEm")]
        [InlineData("FORN-2026-0001", "env", "2026-12-08T14:30:00Z", "http://x/f.pdf", "arquivo.url")]
        public void Entrada_invalida_da_erro_claro(string protocolo, string envelope, string quando, string url, string trecho)
        {
            DateTime d;
            Assert.Contains(trecho, FichaFornecedorClicksign.ValidarAssinatura(protocolo, envelope, quando, url, out d));
        }

        [Fact]
        public void Entrada_valida_le_a_data_em_utc()
        {
            DateTime d;
            Assert.Equal(string.Empty, FichaFornecedorClicksign.ValidarAssinatura("FORN-2026-0001", "env", "2026-12-08T14:30:00Z", "https://x/f.pdf", out d));
            Assert.Equal(new DateTime(2026, 12, 8, 14, 30, 0), d);
        }

        [Fact]
        public void Representante_com_acento_ou_maiuscula_diferente_consta_no_qsa()
        {
            var qsa = new[] { "JOAO DA SILVA", "Maria  Souza" };
            Assert.Equal(FichaFornecedorClicksign.QsaConsta, FichaFornecedorClicksign.RepresentanteNoQsa("João da Silva", qsa));
            Assert.Equal(FichaFornecedorClicksign.QsaConsta, FichaFornecedorClicksign.RepresentanteNoQsa(" maria souza ", qsa));
        }

        [Fact]
        public void Representante_fora_do_qsa_gera_alerta()
        {
            Assert.Equal(FichaFornecedorClicksign.QsaNaoConsta, FichaFornecedorClicksign.RepresentanteNoQsa("Pedro Procurador", new[] { "João da Silva" }));
            Assert.Equal(FichaFornecedorClicksign.QsaSemDados, FichaFornecedorClicksign.RepresentanteNoQsa("Pedro", new string[0]));
            Assert.Equal(string.Empty, FichaFornecedorClicksign.RepresentanteNoQsa("", new[] { "João" }));
        }

        [Fact]
        public void Nomes_do_qsa_vem_da_resposta_do_cnpja()
        {
            var office = JObject.Parse(@"{ ""company"": { ""members"": [
                { ""person"": { ""name"": ""João da Silva"" }, ""role"": { ""text"": ""Sócio-Administrador"" } },
                { ""person"": { ""name"": """" } }, { ""role"": {} } ] } }");
            Assert.Equal(new[] { "João da Silva" }, FichaFornecedorClicksign.NomesDoQsa(office));
            Assert.Empty(FichaFornecedorClicksign.NomesDoQsa(new JObject()));
        }

        [Fact]
        public void Lote_para_depois_de_dois_611_seguidos()
        {
            var e611 = new KeyValuePair<string, string>("Erro", "Infosimples (611): dados incompletos");
            var outro = new KeyValuePair<string, string>("Erro", "Infosimples (615): fora do ar");
            var ok = new KeyValuePair<string, string>("Regular", "CND Federal: Regular");
            Assert.True(FichaFornecedorClicksign.Pular611(new[] { e611, e611 }));
            Assert.False(FichaFornecedorClicksign.Pular611(new[] { e611, ok }));
            Assert.False(FichaFornecedorClicksign.Pular611(new[] { e611, outro }));
            Assert.False(FichaFornecedorClicksign.Pular611(new[] { ok, e611, e611 }));
            Assert.False(FichaFornecedorClicksign.Pular611(new KeyValuePair<string, string>[0]));
        }
    }
}
