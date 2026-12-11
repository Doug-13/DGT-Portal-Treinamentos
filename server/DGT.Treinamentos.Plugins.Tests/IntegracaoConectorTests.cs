using System;
using System.Collections.Generic;
using DGT.Treinamentos.Plugins;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    public class IntegracaoConectorTests
    {
        [Theory]
        [InlineData("", "Elaboração", "emAndamento", "emAndamento", "inicio")]
        [InlineData("Elaboração", "Revisão técnica", "emAndamento", "emAndamento", "etapa")]
        [InlineData("Criar BOM", "Fim", "emAndamento", "concluido", "concluido")]
        [InlineData("Elaboração", "Elaboração", "emAndamento", "cancelado", "cancelado")]
        [InlineData("Elaboração", "Elaboração", "emAndamento", "emAndamento", "")]
        [InlineData("Elaboração", "", "emAndamento", "emAndamento", "")]
        public void DetectaEvento(string etapaAntes, string etapaDepois, string sitAntes, string sitDepois, string esperado)
        {
            Assert.Equal(esperado, IntegracaoConector.DetectarEvento(etapaAntes, etapaDepois, sitAntes, sitDepois));
        }

        [Fact]
        public void MontaUrlDoDynamicsComGuid()
        {
            var marcadores = new Dictionary<string, string> { { "url", "https://org.crm3.dynamics.com" } };
            var campos = new Dictionary<string, string> { { "idOportunidadeCrm", "{6F9619FF-8B86-D011-B42D-00C04FC964FF}" } };
            var url = IntegracaoConector.Substituir("{url}/api/data/v9.2/opportunities({campo:idOportunidadeCrm})", marcadores, campos, true);
            Assert.Equal("https://org.crm3.dynamics.com/api/data/v9.2/opportunities(6F9619FF-8B86-D011-B42D-00C04FC964FF)", url);
            Assert.Equal(string.Empty, IntegracaoConector.ValidarUrlFinal(url));
        }

        [Fact]
        public void EscapaValoresNaUrl()
        {
            var campos = new Dictionary<string, string> { { "codigo", "a b/c" } };
            Assert.Equal("https://x/a%20b%2Fc", IntegracaoConector.Substituir("https://x/{campo:codigo}", null, campos, true));
        }

        [Fact]
        public void SoChamaComOsCamposDaUrlPreenchidos()
        {
            var campos = new Dictionary<string, string> { { "idOportunidadeCrm", "6f9619ff-8b86-d011-b42d-00c04fc964ff" }, { "vazio", " " } };
            Assert.True(IntegracaoConector.UrlCompleta("{url}/x({campo:idOportunidadeCrm})", campos));
            Assert.False(IntegracaoConector.UrlCompleta("{url}/x({campo:vazio})", campos));
            Assert.False(IntegracaoConector.UrlCompleta("{url}/x({campo:outro})", campos));
        }

        [Fact]
        public void RecusaUrlComParametros()
        {
            Assert.NotEqual(string.Empty, IntegracaoConector.ValidarUrlFinal("https://x/api?token=1"));
            Assert.NotEqual(string.Empty, IntegracaoConector.ValidarUrlFinal("http://x/api"));
        }

        [Fact]
        public void MontaLinkDoPortal()
        {
            Assert.Equal(
                "https://t.sharepoint.com/sites/p/SitePages/Portal.aspx?ambiente=proposta-tecnica&registro=abc",
                IntegracaoConector.MontarLink("https://t.sharepoint.com/sites/p/SitePages/Portal.aspx", "proposta-tecnica", "{ABC}"));
            Assert.Equal(string.Empty, IntegracaoConector.MontarLink("", "a", "b"));
        }

        [Fact]
        public void FilaDeRecebimentos()
        {
            var agora = DateTime.UtcNow;
            Assert.True(IntegracaoConector.EstaNaFila(null, null, agora));
            Assert.True(IntegracaoConector.EstaNaFila("pendente", null, agora));
            Assert.False(IntegracaoConector.EstaNaFila("processando", agora.AddMinutes(-1), agora));
            Assert.True(IntegracaoConector.EstaNaFila("processando", agora.AddHours(-1), agora));
            Assert.False(IntegracaoConector.EstaNaFila("processado", null, agora));
        }

        [Fact]
        public void TiraSegredosDoDetalhe()
        {
            var limpo = IntegracaoConector.SemSegredos("{\"access_token\":\"eyJabcdefghijklmn.xyz.abc\",\"x\":1} Bearer eyJabcdefghijklmnop.qrs.tuv");
            Assert.DoesNotContain("eyJ", limpo);
            Assert.Contains("[removido]", limpo);
        }

        [Fact]
        public void RotuloDaSituacao()
        {
            Assert.Equal("Concluído", IntegracaoConector.RotuloSituacao("concluido"));
            Assert.Equal("Em andamento", IntegracaoConector.RotuloSituacao("emAndamento"));
        }

        [Fact]
        public void NomeDaIntegracao()
        {
            Assert.Equal(string.Empty, IntegracaoConector.ValidarNome("CRM-DYNAMICS"));
            Assert.Equal(string.Empty, IntegracaoConector.ValidarNome("ERP2"));
            Assert.NotEqual(string.Empty, IntegracaoConector.ValidarNome("crm"));
            Assert.NotEqual(string.Empty, IntegracaoConector.ValidarNome("-X1"));
            Assert.NotEqual(string.Empty, IntegracaoConector.ValidarNome("AB"));
        }

        [Fact]
        public void RegrasValidas()
        {
            const string regras = "{\"autenticacao\":{\"tipo\":\"cabecalho\",\"cabecalho\":\"x-api-key\"},"
                + "\"entradas\":[{\"chave\":\"pedido\",\"ambiente\":\"amb-x\",\"campos\":{\"tokenStatus\":\"status\"}}],"
                + "\"saidas\":[{\"chave\":\"retorno\",\"ambiente\":\"amb-x\",\"eventos\":[\"concluido\"],\"metodo\":\"POST\",\"url\":\"{url}/pedidos\",\"corpo\":{\"token_situacao\":\"{situacao}\"}}]}";
            Assert.Empty(IntegracaoConector.ValidarRegras(regras));
            Assert.Empty(IntegracaoConector.ValidarRegras(""));
            Assert.Equal(new[] { 1, 1 }, IntegracaoConector.Contar(regras));
        }

        [Fact]
        public void RegrasRecusamSegredoEErros()
        {
            Assert.NotEmpty(IntegracaoConector.ValidarRegras("{\"autenticacao\":{\"tipo\":\"cabecalho\",\"cabecalho\":\"x\",\"segredo\":\"abc\"}}"));
            Assert.NotEmpty(IntegracaoConector.ValidarRegras("{\"linkPortal\":\"eyJabcdefghijklmnop.qrs\"}"));
            Assert.NotEmpty(IntegracaoConector.ValidarRegras("{nao e json"));
            Assert.NotEmpty(IntegracaoConector.ValidarRegras("{\"saidas\":[{\"chave\":\"a1\",\"ambiente\":\"x\",\"eventos\":[\"x\"],\"url\":\"http://a\"}]}"));
            Assert.NotEmpty(IntegracaoConector.ValidarRegras("{\"entradas\":[{\"chave\":\"aa\",\"ambiente\":\"x\"},{\"chave\":\"aa\",\"ambiente\":\"x\"}]}"));
            Assert.NotEmpty(IntegracaoConector.ValidarRegras("{\"autenticacao\":{\"tipo\":\"entraId\",\"tenantId\":\"x\"}}"));
        }

        [Fact]
        public void PastaDeAnexos()
        {
            Assert.Equal("https://dgt.sharepoint.com/sites/portal/Shared%20Documents/Anexos%20de%20Ambientes/proposta-tecnica/PT-2026-0004",
                IntegracaoConector.MontarPastaAnexos("https://dgt.sharepoint.com/sites/portal/SitePages/Portal.aspx", "", "proposta-tecnica", "PT-2026-0004"));
            Assert.Equal(string.Empty, IntegracaoConector.MontarPastaAnexos("", "", "a", "b"));
            Assert.Equal("a b c", IntegracaoConector.SegmentoSeguro("a\\b|c"));
        }

        [Fact]
        public void EntradaAvancar()
        {
            const string regras = "{\"entradas\":[{\"chave\":\"deip-enviada\",\"acao\":\"avancar\",\"ambiente\":\"proposta-tecnica\",\"buscarPor\":\"idOportunidadeCrm\",\"etapa\":\"aguardaDeip\",\"botao\":\"liberadoCrm\"}]}";
            Assert.Empty(IntegracaoConector.ValidarRegras(regras));
            Assert.NotEmpty(IntegracaoConector.ValidarRegras(regras.Replace("liberadoCrm", "")));
        }

        [Fact]
        public void CampoComPropriedade()
        {
            var campos = new Dictionary<string, string> { ["arquivo"] = "{\"nome\":\"a.html\",\"url\":\"https://x/a.html\"}", ["id"] = "abc" };
            Assert.Equal("https://x/a.html", IntegracaoConector.Substituir("{campo:arquivo.url}", null, campos, false));
            Assert.Equal("abc", IntegracaoConector.Substituir("{campo:id}", null, campos, false));
            Assert.Equal(string.Empty, IntegracaoConector.Substituir("{campo:id.url}", null, campos, false));
            Assert.NotEmpty(IntegracaoConector.ValidarRegras("{\"saidas\":[{\"chave\":\"aa\",\"ambiente\":\"<chave>\",\"eventos\":[\"etapa\"],\"url\":\"{url}\"}]}"));
        }
    
        [Fact]
        public void Historico_UltimoPasso_EmHorarioDeBrasilia()
        {
            var json = "{\"historico\":[" +
                "{\"data\":\"2026-12-10T19:47:30Z\",\"executadoPorNome\":\"Sistema\",\"acaoRotulo\":\"Script executado\",\"elementoNome\":\"Tarefa\",\"sistema\":true}," +
                "{\"data\":\"2026-12-10T19:47:10Z\",\"executadoPorNome\":\"Pessoa Teste\",\"acaoRotulo\":\"Aprovar\",\"elementoNome\":\"Avaliação\",\"comentario\":\"ok\"}," +
                "{\"data\":\"2026-12-10T19:00:00Z\",\"executadoPorNome\":\"Antigo\",\"acaoRotulo\":\"Antes\",\"elementoNome\":\"E\"}]}";
            var texto = IntegracaoConector.HistoricoRecente(json);
            Assert.Equal("10/12 16:47 · Pessoa Teste: Aprovar (Avaliação) — ok\n10/12 16:47 · Sistema: Script executado (Tarefa)", texto);
            Assert.True(IntegracaoConector.UsaMarcador(new[] { "x {historico}" }, IntegracaoConector.MarcadorHistorico));
        }
}
}
