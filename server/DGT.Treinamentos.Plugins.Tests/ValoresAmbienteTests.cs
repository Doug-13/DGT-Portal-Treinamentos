using System.Linq;
using DGT.Treinamentos.Plugins;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Mesma regra do portal (valoresIndexados.ts): o plugin e o portal
    // precisam gerar exatamente as mesmas linhas de dgt_ambientevalor.
    public class ValoresAmbienteTests
    {
        private static readonly ValoresAmbiente.Metadado[] Metadados =
        {
            ValoresAmbiente.LerMetadado("auditor", "Auditor", "usuario", ""),
            ValoresAmbiente.LerMetadado("area", "Área auditada", "area", ""),
            ValoresAmbiente.LerMetadado("data", "Data", "data", ""),
            ValoresAmbiente.LerMetadado("nota", "Nota", "numero", ""),
            ValoresAmbiente.LerMetadado("ok", "Conforme", "simNao", ""),
            ValoresAmbiente.LerMetadado("docs", "Documentos", "documentos", ""),
            ValoresAmbiente.LerMetadado("aval", "Avaliação", "avaliacao", ""),
            ValoresAmbiente.LerMetadado("chk", "Checklist", "tabela",
                "{\"colunas\":[{\"chave\":\"item\",\"rotulo\":\"Item\",\"tipo\":\"texto\"},{\"chave\":\"qtd\",\"rotulo\":\"Qtd\",\"tipo\":\"numero\"},{\"chave\":\"quando\",\"rotulo\":\"Quando\",\"tipo\":\"data\"}],\"largura\":\"inteira\"}")
        };

        private const string Valores =
            "{\"auditor\":\"{\\\"id\\\":\\\"{AB12CD34-0000-1111-2222-333344445555}\\\",\\\"nome\\\":\\\"Ana\\\"}\"," +
            "\"area\":\"{\\\"id\\\":\\\"11111111-2222-3333-4444-555555555555\\\",\\\"nome\\\":\\\"Suporte\\\",\\\"sigla\\\":\\\"SUP\\\"}\"," +
            "\"data\":\"22/12/2026\",\"nota\":\"1.234,5\",\"ok\":\"nao\"," +
            "\"docs\":\"[{\\\"id\\\":\\\"x1\\\",\\\"codigo\\\":\\\"POP-1\\\",\\\"titulo\\\":\\\"Teste\\\"}]\"," +
            "\"aval\":\"{}\"," +
            "\"chk\":\"[{\\\"item\\\":\\\"A\\\",\\\"qtd\\\":3,\\\"quando\\\":\\\"2026-12-01T00:00:00Z\\\"},{},{\\\"item\\\":\\\"C\\\",\\\"qtd\\\":\\\"2,5\\\"}]\"}";

        [Fact]
        public void CamposSimples_ValorTipado()
        {
            var linhas = ValoresAmbiente.Linhas(Metadados, Valores);

            var auditor = linhas.Single(l => l.Chave == "auditor");
            Assert.Equal("Ana", auditor.Texto);
            Assert.Equal("ab12cd34-0000-1111-2222-333344445555", auditor.UsuarioId);

            Assert.Equal("SUP — Suporte", linhas.Single(l => l.Chave == "area").Texto);
            Assert.Equal("2026-12-22", linhas.Single(l => l.Chave == "data").Data);
            Assert.Equal(1234.5m, linhas.Single(l => l.Chave == "nota").Numero);
            Assert.Equal("Não", linhas.Single(l => l.Chave == "ok").Texto);
            Assert.Equal("POP-1 — Teste", linhas.Single(l => l.Chave == "docs").Texto);
            Assert.DoesNotContain(linhas, l => l.Chave == "aval");
        }

        [Fact]
        public void Tabela_UmaLinhaPorCelulaPreenchida()
        {
            var celulas = ValoresAmbiente.Linhas(Metadados, Valores).Where(l => l.Chave == "chk").ToList();

            Assert.Equal(new[] { "1|item", "1|qtd", "1|quando", "3|item", "3|qtd" },
                celulas.Select(c => $"{c.NumeroLinha}|{c.Coluna}"));
            Assert.Equal(3m, celulas.Single(c => c.NumeroLinha == 1 && c.Coluna == "qtd").Numero);
            Assert.Equal("01/12/2026", celulas.Single(c => c.Coluna == "quando").Texto);
            Assert.Equal(2.5m, celulas.Single(c => c.NumeroLinha == 3 && c.Coluna == "qtd").Numero);
        }

        [Fact]
        public void Plano_CriaAtualizaEExclui()
        {
            var novas = ValoresAmbiente.Linhas(Metadados, Valores);
            var igual = novas.Single(l => l.Chave == "data");
            var gravadas = new[]
            {
                new ValoresAmbiente.LinhaGravada { Id = "g1", Identidade = ValoresAmbiente.Identidade(igual), Assinatura = ValoresAmbiente.Assinatura(igual) },
                new ValoresAmbiente.LinhaGravada { Id = "g2", Identidade = "nota||", Assinatura = "antiga" },
                new ValoresAmbiente.LinhaGravada { Id = "g3", Identidade = "campoRemovido||", Assinatura = "x" }
            };

            var plano = ValoresAmbiente.PlanoSincronizacao(gravadas, novas);

            Assert.Equal(novas.Count - 2, plano.Criar.Count);
            Assert.Equal("g2", Assert.Single(plano.Atualizar).Key);
            Assert.Equal("g3", Assert.Single(plano.Excluir));
        }

        [Fact]
        public void JsonInvalido_NaoQuebra()
        {
            Assert.Empty(ValoresAmbiente.Linhas(Metadados, "{quebrado"));
            Assert.Null(JsonLeve.LerSeguro("[1,"));
        }
    }

    public class CodigoRegistroAmbienteTests
    {
        [Fact]
        public void Formato_PrefixoAnoSequencial()
        {
            Assert.Equal("AUD-2026-0008", CodigoRegistroAmbiente.Formatar("aud", 2026, 8));
            Assert.Equal("REG-2026-12345", CodigoRegistroAmbiente.Formatar("", 2026, 12345));
            Assert.Equal(12, CodigoRegistroAmbiente.Sequencial("AUD-2026-0012", "AUD-2026-"));
            Assert.Equal(0, CodigoRegistroAmbiente.Sequencial("AUD-2025-0012", "AUD-2026-"));
        }

        [Fact]
        public void SoGeraQuandoOCodigoEhOAutomatico()
        {
            Assert.True(CodigoRegistroAmbiente.DeveGerar("", "AUD"));
            Assert.True(CodigoRegistroAmbiente.DeveGerar("AUD-2026-0012", "aud"));
            Assert.False(CodigoRegistroAmbiente.DeveGerar("EXT-123", "AUD"));
        }

        [Fact]
        public void Proximo_ContadorDoAnoOuMaiorExistente()
        {
            Assert.Equal(8, CodigoRegistroAmbiente.Proximo(2026, 7, 2026, 5));
            Assert.Equal(13, CodigoRegistroAmbiente.Proximo(null, null, 2026, 12));
            Assert.Equal(1, CodigoRegistroAmbiente.Proximo(2025, 40, 2026, 0));
        }

        [Fact]
        public void Ano_ViraNaMeiaNoiteDeBrasilia()
        {
            Assert.Equal(2026, CodigoRegistroAmbiente.AnoBrasil(new System.DateTime(2027, 1, 1, 2, 0, 0, System.DateTimeKind.Utc)));
            Assert.Equal(2027, CodigoRegistroAmbiente.AnoBrasil(new System.DateTime(2027, 1, 1, 3, 0, 0, System.DateTimeKind.Utc)));
        }
    }
}
