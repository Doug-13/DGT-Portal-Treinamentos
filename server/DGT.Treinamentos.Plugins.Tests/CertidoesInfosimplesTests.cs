using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Fornecedores — certidões pela Infosimples: o que é instabilidade da
    // fonte (tenta a rota alternativa / avisa "tente mais tarde").
    public class CertidoesInfosimplesTests
    {
        [Theory]
        [InlineData(600, true)]
        [InlineData(605, true)]
        [InlineData(609, true)]
        [InlineData(610, true)]
        [InlineData(611, true)]
        [InlineData(613, true)]
        [InlineData(614, true)]
        [InlineData(615, true)]
        [InlineData(200, false)]
        [InlineData(601, false)]
        [InlineData(606, false)]
        [InlineData(607, false)]
        [InlineData(608, false)]
        [InlineData(612, false)]
        public void CodigosDeInstabilidade(int codigo, bool esperado)
        {
            Assert.Equal(esperado, CertidoesInfosimples.Transitorio(codigo));
        }

        // CNJ improbidade: caso real de dez/2026 — a fonte não manda
        // "situacao"/"consta" e o resultado ficava "Verificar" (sem anexar).
        // Dados fictícios.
        [Theory]
        [InlineData("{\"certidao_negativa\": true, \"certidao_positiva\": false, \"registros\": 0}", true)]
        [InlineData("{\"certidao_negativa\": \"true\"}", true)]
        [InlineData("{\"certidao_positiva\": false}", true)]
        [InlineData("{\"registros\": 0, \"registros_lista\": []}", true)]
        [InlineData("{\"registros\": \"0\"}", true)]
        [InlineData("{\"certidao_negativa\": false, \"certidao_positiva\": true, \"registros\": 2}", false)]
        [InlineData("{\"registros_lista\": [{\"processo\": \"0000000-00.0000.0.00.0000\"}]}", false)]
        public void Improbidade_cnj_le_os_campos_da_fonte(string json, bool regular)
        {
            string situacao;
            Assert.Equal(regular, CertidoesInfosimples.ResultadoImprobidade(JObject.Parse(json), out situacao));
            Assert.Contains(regular ? "Nada consta" : "Consta", situacao);
        }

        [Fact]
        public void Improbidade_cnj_sem_campos_conhecidos_continua_verificar()
        {
            string situacao;
            Assert.Null(CertidoesInfosimples.ResultadoImprobidade(JObject.Parse("{\"certidao_negativa\": \"texto da certidão\"}"), out situacao));
            Assert.Null(CertidoesInfosimples.ResultadoImprobidade(JObject.Parse("{}"), out situacao));
            Assert.Equal(string.Empty, situacao);
        }

        [Fact]
        public void Improbidade_cnj_nao_le_nomes_nem_documentos_da_lista()
        {
            string situacao;
            CertidoesInfosimples.ResultadoImprobidade(
                JObject.Parse("{\"registros\": 1, \"registros_lista\": [{\"nome\": \"Pessoa Ficticia\", \"cpf_cnpj\": \"000.000.000-00\"}]}"), out situacao);
            Assert.DoesNotContain("Ficticia", situacao);
            Assert.DoesNotContain("000.000", situacao);
            Assert.Contains("1 registro", situacao);
        }
    }
}
