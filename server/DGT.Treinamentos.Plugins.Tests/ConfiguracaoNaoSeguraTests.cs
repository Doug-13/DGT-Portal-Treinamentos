using System.Linq;
using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Configuração não segura do passo dgt_ConsultarFornecedor: JSON inválido
    // não passa em silêncio; chaves obsoletas são ignoradas (só o nome vai ao trace).
    public class ConfiguracaoNaoSeguraTests
    {
        [Fact]
        public void Vazia_NaoEhInvalida_ESemConfig()
        {
            var c = ConfiguracaoNaoSegura.Ler("   ");
            Assert.False(c.Invalida);
            Assert.Null(c.Config);
            Assert.Empty(c.LinhasTrace());
        }

        [Fact]
        public void JsonInvalido_UsaPadroes_ERegistraTraceSemEcoarConteudo()
        {
            var texto = "{ \"clicksignModelo\": \"modelo-ficticio\", \"limiteLote\": 20, }}";
            var c = ConfiguracaoNaoSegura.Ler(texto);
            Assert.True(c.Invalida);
            Assert.Null(c.Config);
            var trace = c.LinhasTrace().ToList();
            Assert.Contains(ConfiguracaoNaoSegura.TraceInvalida, trace);
            Assert.DoesNotContain(trace, l => l.Contains("modelo-ficticio"));
            Assert.DoesNotContain("modelo-ficticio", ConfiguracaoNaoSegura.AvisoInvalida);
        }

        [Fact]
        public void RaizQueNaoEhObjeto_EhInvalida()
        {
            Assert.True(ConfiguracaoNaoSegura.Ler("[1, 2]").Invalida);
        }

        [Fact]
        public void JsonValido_DevolveConfig()
        {
            var c = ConfiguracaoNaoSegura.Ler("{ \"limiteLote\": 10 }");
            Assert.False(c.Invalida);
            Assert.Equal(10, (int)c.Config["limiteLote"]);
            Assert.Empty(c.ChavesObsoletasPresentes);
            Assert.Empty(c.LinhasTrace());
        }

        [Fact]
        public void ChavesObsoletas_SaoListadasSemOsValores()
        {
            var c = ConfiguracaoNaoSegura.Ler(
                "{ \"clicksignModelo\": \"m\", \"clicksignSignatarioDgtNome\": \"Pessoa Ficticia\", \"clicksignSignatarioDgtEmail\": \"ficticio@exemplo.invalid\" }");
            Assert.False(c.Invalida);
            Assert.Equal(2, c.ChavesObsoletasPresentes.Count);
            var linha = Assert.Single(c.LinhasTrace());
            Assert.Contains("clicksignSignatarioDgtNome", linha);
            Assert.Contains("clicksignSignatarioDgtEmail", linha);
            Assert.DoesNotContain("Pessoa Ficticia", linha);
            Assert.DoesNotContain("exemplo.invalid", linha);
        }

        [Fact]
        public void AvisoSoNasAcoesDoPortal()
        {
            Assert.True(ConfiguracaoNaoSegura.AcaoDoPortal("consultar"));
            Assert.True(ConfiguracaoNaoSegura.AcaoDoPortal("lote"));
            Assert.True(ConfiguracaoNaoSegura.AcaoDoPortal("enviarfichaassinatura"));
            Assert.True(ConfiguracaoNaoSegura.AcaoDoPortal("consultamanual"));
            Assert.False(ConfiguracaoNaoSegura.AcaoDoPortal("receberficha"));
            Assert.False(ConfiguracaoNaoSegura.AcaoDoPortal("receberfichaassinada"));
            Assert.False(ConfiguracaoNaoSegura.AcaoDoPortal(null));
        }

        [Fact]
        public void AnexarAviso_CriaListaOuAcrescentaSemRepetir()
        {
            var vazio = new JObject();
            ConfiguracaoNaoSegura.AnexarAviso(vazio, "A");
            Assert.Equal(new[] { "A" }, vazio["avisos"].Values<string>().ToArray());

            var comAvisos = new JObject { ["avisos"] = new JArray("X") };
            ConfiguracaoNaoSegura.AnexarAviso(comAvisos, "A");
            ConfiguracaoNaoSegura.AnexarAviso(comAvisos, "A");
            Assert.Equal(new[] { "X", "A" }, comAvisos["avisos"].Values<string>().ToArray());
        }

        [Fact]
        public void TipoFichaAssinada_PrefereAtivoENomeAtual()
        {
            var atual = FichaFornecedorClicksign.TipoFichaAssinada;
            var antigo = FichaFornecedorClicksign.NomesTipoFichaAssinada[1];
            var ordem = new[]
                {
                    new { Nome = antigo, Ativo = true },
                    new { Nome = atual, Ativo = false },
                    new { Nome = atual, Ativo = true },
                    new { Nome = antigo, Ativo = false }
                }
                .OrderBy(t => FichaFornecedorClicksign.PrioridadeTipoFichaAssinada(t.Nome, t.Ativo))
                .ToList();
            Assert.Equal(atual, ordem[0].Nome);
            Assert.True(ordem[0].Ativo);
            Assert.Equal(antigo, ordem[1].Nome);
            Assert.True(ordem[1].Ativo);
        }
    }
}
