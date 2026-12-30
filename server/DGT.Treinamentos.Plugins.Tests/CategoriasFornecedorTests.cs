using DGT.Treinamentos.Plugins;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Categorias do cadastro: prestador externo (campo) e interno (dez/2026).
    public class CategoriasFornecedorTests
    {
        [Theory]
        [InlineData("Serviços terceirizados com cessão de mão de obra", CategoriasFornecedor.PrestadorExterno)]
        [InlineData("Prestador de serviço externo (campo)", CategoriasFornecedor.PrestadorExterno)]
        [InlineData("Prestador de serviço interno (dentro da DGT)", CategoriasFornecedor.PrestadorInterno)]
        [InlineData("Serviço terceirizado interno", CategoriasFornecedor.PrestadorInterno)]
        [InlineData("Materiais / produtos", CategoriasFornecedor.Material)]
        [InlineData("Prestação de serviços", CategoriasFornecedor.Servico)]
        [InlineData("Locação de equipamentos / imóveis", CategoriasFornecedor.Servico)]
        [InlineData("", CategoriasFornecedor.Servico)]
        public void Categoria_da_ficha(string declarada, string esperada)
        {
            Assert.Equal(esperada, CategoriasFornecedor.DaFicha(declarada));
        }

        [Fact]
        public void Nome_antigo_vale_como_prestador_externo()
        {
            Assert.Equal(CategoriasFornecedor.PrestadorExterno, CategoriasFornecedor.Normalizar(" terceirizado em campo "));
            Assert.Equal("Material", CategoriasFornecedor.Normalizar("Material"));
        }

        [Fact]
        public void Tipo_de_documento_vale_para_a_categoria_mesmo_antes_da_migracao()
        {
            // tipo ainda com o nome antigo, fornecedor já com o novo (e vice-versa)
            Assert.True(CategoriasFornecedor.TipoSeAplica("Terceirizado em campo", CategoriasFornecedor.PrestadorExterno));
            Assert.True(CategoriasFornecedor.TipoSeAplica(CategoriasFornecedor.PrestadorExterno, "Terceirizado em campo"));
            Assert.True(CategoriasFornecedor.TipoSeAplica("Prestador de serviço externo (campo);Prestador de serviço interno", CategoriasFornecedor.PrestadorInterno));
            Assert.False(CategoriasFornecedor.TipoSeAplica("Terceirizado em campo", CategoriasFornecedor.PrestadorInterno));
            Assert.True(CategoriasFornecedor.TipoSeAplica("", "Material"));
            Assert.False(CategoriasFornecedor.TipoSeAplica("Material", "Serviço"));
        }

        [Fact]
        public void Prestador_externo_ou_interno_recebe_a_planilha_de_prestadores()
        {
            Assert.True(CategoriasFornecedor.EhPrestador(CategoriasFornecedor.PrestadorExterno));
            Assert.True(CategoriasFornecedor.EhPrestador(CategoriasFornecedor.PrestadorInterno));
            Assert.True(CategoriasFornecedor.EhPrestador("Terceirizado em campo"));
            Assert.False(CategoriasFornecedor.EhPrestador("Material"));
            Assert.False(CategoriasFornecedor.EhPrestador(""));
            Assert.False(CategoriasFornecedor.EhPrestador(null));
        }
    }
}
