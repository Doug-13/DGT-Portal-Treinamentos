using System;
using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    public class ChamarIntegracaoTests
    {
        private const string Definicao = @"{
          ""elementos"": [
            { ""id"": ""criarOportunidade"", ""tipo"": ""tarefaSistema"", ""acaoSistema"": ""executarScript"",
              ""script"": { ""codigo"": ""return {};"", ""camposSaida"": [], ""integracoes"": [""CIGAM--OPORTUNIDADE-NEW""] } },
            { ""id"": ""nativa"", ""tipo"": ""tarefaSistema"", ""acaoSistema"": ""executarScript"",
              ""script"": { ""acaoNativa"": ""criarOportunidadeCigam"", ""codigo"": """", ""camposSaida"": [], ""integracoes"": [""CIGAM--OPORTUNIDADE-NEW""] } },
            { ""id"": ""avaliacao"", ""tipo"": ""tarefa"", ""script"": { ""integracoes"": [""CIGAM--OPORTUNIDADE-NEW""] } }
          ]
        }";

        [Fact]
        public void Libera_SoATarefaDeScriptQueListaAIntegracao()
        {
            Assert.True(ChamarIntegracao.ScriptPermite(Definicao, "criarOportunidade", "cigam--oportunidade-new"));
            Assert.False(ChamarIntegracao.ScriptPermite(Definicao, "criarOportunidade", "CIGAM-BOM"));
            // Ação nativa e tarefa humana não chamam integração pelo script.
            Assert.False(ChamarIntegracao.ScriptPermite(Definicao, "nativa", "CIGAM--OPORTUNIDADE-NEW"));
            Assert.False(ChamarIntegracao.ScriptPermite(Definicao, "avaliacao", "CIGAM--OPORTUNIDADE-NEW"));
            Assert.False(ChamarIntegracao.ScriptPermite(Definicao, "naoExiste", "CIGAM--OPORTUNIDADE-NEW"));
            Assert.False(ChamarIntegracao.ScriptPermite("não é json", "criarOportunidade", "CIGAM--OPORTUNIDADE-NEW"));
        }

        [Fact]
        public void LeAVersaoDoFluxoGravadaNoRegistro()
        {
            var id = Guid.NewGuid();
            Assert.True(ChamarIntegracao.VersaoDoEstado("{\"fluxoId\":\"processo-" + id + "\",\"fluxoVersao\":7}", out var processo, out var versao));
            Assert.Equal(id, processo);
            Assert.Equal(7, versao);
            Assert.False(ChamarIntegracao.VersaoDoEstado("{\"fluxoId\":\"outro\",\"fluxoVersao\":1}", out _, out _));
            Assert.False(ChamarIntegracao.VersaoDoEstado("", out _, out _));
        }

        [Fact]
        public void MontaAUrlComCaminhoSeguro()
        {
            Assert.Equal("https://api.exemplo.com/webhook/abc", ChamarIntegracao.MontarUrl("https://api.exemplo.com/webhook/abc/", "", out var erro));
            Assert.Equal("", erro);
            Assert.Equal("https://api.exemplo.com/v1/oportunidades", ChamarIntegracao.MontarUrl("https://api.exemplo.com/v1", "/oportunidades", out erro));
            ChamarIntegracao.MontarUrl("https://api.exemplo.com", "../admin", out erro);
            Assert.NotEqual("", erro);
            ChamarIntegracao.MontarUrl("https://api.exemplo.com", "busca?token=1", out erro);
            Assert.NotEqual("", erro);
            ChamarIntegracao.MontarUrl("https://api.exemplo.com", "//outro.com/x", out erro);
            Assert.NotEqual("", erro);
        }

        [Fact]
        public void MetodoPadraoEhPost_EOutrosSaoRecusados()
        {
            Assert.Equal("POST", ChamarIntegracao.Metodo(null));
            Assert.Equal("PATCH", ChamarIntegracao.Metodo("patch"));
            Assert.Equal("", ChamarIntegracao.Metodo("DELETE"));
        }

        [Fact]
        public void SemRegras_UsaOCabecalhoDaMaax()
        {
            var padrao = ChamarIntegracao.Autenticacao("");
            Assert.Equal("cabecalho", (string)padrao["tipo"]);
            Assert.Equal("x-webhook-token", ChamarIntegracao.NomeCabecalho(padrao));

            var regras = ChamarIntegracao.Autenticacao("{\"autenticacao\":{\"tipo\":\"cabecalho\",\"cabecalho\":\"x-api-key\"}}");
            Assert.Equal("x-api-key", ChamarIntegracao.NomeCabecalho(regras));

            Assert.Equal("", ChamarIntegracao.NomeCabecalho(new JObject { ["cabecalho"] = "x api: key" }));
        }

        [Fact]
        public void RespostaDevolveJsonEOkConformeOStatus()
        {
            var r = ChamarIntegracao.Resposta(200, "{\"oportunidade\":\"12345\"}");
            Assert.True((bool)r["ok"]);
            Assert.Equal("12345", (string)r["dados"]["oportunidade"]);

            var falha = ChamarIntegracao.Resposta(500, "erro interno");
            Assert.False((bool)falha["ok"]);
            Assert.Equal(JTokenType.Null, falha["dados"].Type);
            Assert.Equal("erro interno", (string)falha["texto"]);

            // Nada com cara de token volta para o script.
            var token = ChamarIntegracao.Resposta(200, "{\"access_token\":\"abc\"}");
            Assert.DoesNotContain("abc", (string)token["texto"]);
        }
    }
}
