using System;
using System.Globalization;
using System.Linq;
using System.Text;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // FORNECEDORES — categorias do cadastro (regras PURAS, testadas).
    //
    // Dez/2026 (reunião com Suprimentos): "Terceirizado em campo" passou
    // a "Prestador de serviço externo (campo)" e entrou "Prestador de
    // serviço interno" (trabalha dentro da DGT). Registros com o nome
    // antigo valem como o novo até a migração
    // (scripts/dataverse/migrar-categorias-fornecedores.ps1).
    // Mesmos nomes de CATEGORIAS_FORNECEDOR no portal.
    // ================================================================
    public static class CategoriasFornecedor
    {
        public const string Material = "Material";
        public const string Servico = "Serviço";
        public const string PrestadorExterno = "Prestador de serviço externo (campo)";
        public const string PrestadorInterno = "Prestador de serviço interno";
        public const string Transporte = "Transporte";
        public const string TerceirizadoAntigo = "Terceirizado em campo";

        // Nome atual da categoria (o antigo vira o externo).
        public static string Normalizar(string categoria)
        {
            var c = (categoria ?? string.Empty).Trim();
            return string.Equals(c, TerceirizadoAntigo, StringComparison.OrdinalIgnoreCase) ? PrestadorExterno : c;
        }

        // Categoria declarada na ficha (Forms) → categoria do cadastro.
        // "Interno" primeiro: a opção do Forms pode citar "terceirizado".
        public static string DaFicha(string declarada)
        {
            var c = SemAcento(declarada ?? string.Empty).ToUpperInvariant();
            if (c.Contains("INTERNO") || c.Contains("DENTRO DA DGT")) { return PrestadorInterno; }
            if (c.Contains("TERCEIRIZAD") || c.Contains("CESSAO DE MAO") || c.Contains("EXTERNO") || c.Contains("CAMPO")) { return PrestadorExterno; }
            if (c.Contains("TRANSPORTE")) { return Transporte; }
            if (c.Contains("MATERIA") || c.Contains("PRODUTO")) { return Material; }
            return Servico;
        }

        // Categoria com prestadores terceiros (externo ou interno)? O Fluxo 1
        // usa a resposta do receberFicha para anexar a planilha de
        // prestadores ao primeiro e-mail (docs/fornecedores.md, seção 7g).
        public static bool EhPrestador(string categoria)
        {
            var c = Normalizar(categoria);
            return string.Equals(c, PrestadorExterno, StringComparison.OrdinalIgnoreCase)
                || string.Equals(c, PrestadorInterno, StringComparison.OrdinalIgnoreCase);
        }

        // dgt_tipodocumentofornecedor.dgt_categorias ("A;B"; vazio = todas)
        // vale para a categoria do fornecedor? Compara os nomes atuais.
        public static bool TipoSeAplica(string categoriasDoTipo, string categoria)
        {
            var lista = (categoriasDoTipo ?? string.Empty).Split(';')
                .Select(Normalizar).Where(x => x.Length > 0).ToList();
            if (lista.Count == 0) { return true; }
            var atual = Normalizar(categoria);
            return lista.Any(x => string.Equals(x, atual, StringComparison.OrdinalIgnoreCase));
        }

        private static string SemAcento(string texto)
        {
            var decomposto = texto.Normalize(NormalizationForm.FormD);
            var sb = new StringBuilder(decomposto.Length);
            foreach (var ch in decomposto)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark) { sb.Append(ch); }
            }
            return sb.ToString().Normalize(NormalizationForm.FormC);
        }
    }
}
