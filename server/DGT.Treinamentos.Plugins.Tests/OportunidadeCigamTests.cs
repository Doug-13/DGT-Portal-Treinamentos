using System;
using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    public class OportunidadeCigamTests
    {
        private static readonly DateTime Hoje = new DateTime(2026, 12, 10);

        // Códigos fictícios (nunca usar dados reais nos testes).
        private static JObject Valores() => OportunidadeCigam.LerValores(
            "{\"cigamCliente\":\"000001\",\"cigamContato\":\"000001-3\",\"cigamRepresentante\":\"000002\"," +
            "\"oportunidade\":\"Projeto de teste\",\"numeroCrm\":\"OPO-2026-0001\",\"temperatura\":\"Quente\"," +
            "\"dataPrevistaFechamento\":\"2027-01-31T03:00:00Z\"}");

        [Fact]
        public void MontaCorpo_ComOsCodigosDoCrm()
        {
            var r = OportunidadeCigam.Montar(Valores(), new OportunidadeCigam.Parametros(), Hoje);

            Assert.Empty(r.Erros);
            Assert.Equal("000001", (string)r.Corpo["CodigoCliente"]);
            Assert.Equal(3, (int)r.Corpo["CodigoContato"]);
            Assert.Equal("000002", (string)r.Corpo["CodigoRepresentante"]);
            Assert.Equal("EA", (string)r.Corpo["ControleContato"]);
            Assert.Equal("20", (string)r.Corpo["Conceito"]);
            Assert.Equal("2027-01-31", (string)r.Corpo["PrevisaoVenda"]);
            Assert.Equal("OPO-2026-0001 Projeto de teste", (string)r.Corpo["TituloDescricao"]);
            Assert.Equal("OPO-2026-0001 Projeto de teste", (string)r.Corpo["Titulo"]["Descricao"]);
            Assert.Null(r.Corpo["TotalVenda"]);
        }

        [Fact]
        public void Recusa_ContatoDeOutroCliente_ESemRepresentante()
        {
            var v = Valores();
            v["cigamContato"] = "000009-1";
            v["cigamRepresentante"] = "";

            var r = OportunidadeCigam.Montar(v, new OportunidadeCigam.Parametros(), Hoje);

            Assert.Null(r.Corpo);
            Assert.Contains(r.Erros, e => e.Contains("000009"));
            Assert.Contains(r.Erros, e => e.Contains("representante"));
        }

        [Fact]
        public void PrevisaoNoPassado_NaoVai()
        {
            var v = Valores();
            v["dataPrevistaFechamento"] = "2026-01-01";
            Assert.Null(OportunidadeCigam.Montar(v, new OportunidadeCigam.Parametros(), Hoje).Corpo["PrevisaoVenda"]);
        }

        [Theory]
        [InlineData("Fria", "10")]
        [InlineData("Morna", "15")]
        [InlineData("Quente", "20")]
        [InlineData("Muito quente", "25")]
        [InlineData("", "")]
        public void Conceito_PelaTemperatura(string temperatura, string esperado)
        {
            Assert.Equal(esperado, OportunidadeCigam.Conceito(temperatura));
        }

        [Fact]
        public void LeRespostaDaApi()
        {
            var criada = "{\"success\":true,\"hash\":\"\",\"messages\":[\"ok\"],\"data\":{\"codigoOportunidade\":\"123\"}}";
            Assert.True(OportunidadeCigam.Sucesso(criada));
            Assert.Equal("123", OportunidadeCigam.CodigoCriado(criada));
            Assert.Equal("h-ficticio", OportunidadeCigam.Hash("{\"success\":true,\"hash\":\"h-ficticio\"}"));
            Assert.Equal("Usuário não autenticado.", OportunidadeCigam.Mensagens("{\"success\":false,\"messages\":[\"Usuário não autenticado.\"]}"));
            Assert.Equal(string.Empty, OportunidadeCigam.CodigoCriado("<html>"));
        }
    
        [Theory]
        [InlineData("{\"success\":true,\"data\":{\"codigoOportunidade\":4150}}", "4150")]
        [InlineData("{\"resultado\":{\"data\":{\"codigoOportunidade\":\"4151\"}}}", "4151")]
        [InlineData("{\"output\":\"Oportunidade 4152 criada com sucesso\"}", "4152")]
        [InlineData("{\"ok\":true,\"codigo\":4154}", "4154")]
        [InlineData("{\"Codigo\":0,\"status\":\"recebido\"}", "")]
        [InlineData("{\"status\":\"recebido\"}", "")]
        public void Webhook_CodigoNaResposta(string resposta, string esperado)
        {
            Assert.Equal(esperado, OportunidadeCigam.CodigoNaResposta(resposta));
        }

        [Fact]
        public void Webhook_FalhaExplicita_e_mensagem()
        {
            var r = "{\"success\":false,\"messages\":[\"Contato não encontrado\"]}";
            Assert.True(OportunidadeCigam.FalhaExplicita(r));
            Assert.Equal("Contato não encontrado", OportunidadeCigam.MensagensWebhook(r));
            Assert.True(OportunidadeCigam.EhWebhookMaax("https://api-bots.maaxhub.com.br/api/automation/webhook/abc"));
            Assert.False(OportunidadeCigam.EhWebhookMaax("https://dgtportaishml.cigam.cloud/api/api"));
        }
}
}
