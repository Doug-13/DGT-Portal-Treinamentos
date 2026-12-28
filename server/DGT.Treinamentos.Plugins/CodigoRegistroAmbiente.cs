using System;
using System.Globalization;
using System.Text.RegularExpressions;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // CÓDIGO DOS REGISTROS DE AMBIENTE — REGRAS PURAS
    //
    // Formato: <PREFIXO>-<ANO>-<SEQUENCIAL 4+ dígitos>  (ex.: AUD-2026-0008)
    // O sequencial é por ambiente e por ano. Antes era calculado no
    // navegador (podia repetir com duas pessoas criando ao mesmo tempo);
    // agora o plugin GerarCodigoRegistroAmbientePlugin define o código
    // no servidor, com o contador guardado no próprio ambiente.
    // ================================================================
    public static class CodigoRegistroAmbiente
    {
        // Fuso do Brasil (UTC−3, sem horário de verão): o ano vira à
        // meia-noite de Brasília, como no portal.
        public static int AnoBrasil(DateTime utc) =>
            utc.ToUniversalTime().AddHours(-3).Year;

        public static string Prefixo(string prefixoAmbiente) =>
            string.IsNullOrWhiteSpace(prefixoAmbiente) ? "REG" : prefixoAmbiente.Trim().ToUpperInvariant();

        public static string Base(string prefixoAmbiente, int ano) =>
            $"{Prefixo(prefixoAmbiente)}-{ano.ToString(CultureInfo.InvariantCulture)}-";

        public static string Formatar(string prefixoAmbiente, int ano, int sequencial) =>
            Base(prefixoAmbiente, ano) + sequencial.ToString(CultureInfo.InvariantCulture).PadLeft(4, '0');

        // Sequencial de um código desta base (0 = não é desta base).
        public static int Sequencial(string codigo, string baseCodigo)
        {
            if (string.IsNullOrEmpty(codigo) || string.IsNullOrEmpty(baseCodigo) ||
                !codigo.StartsWith(baseCodigo, StringComparison.OrdinalIgnoreCase))
            {
                return 0;
            }
            return int.TryParse(codigo.Substring(baseCodigo.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var numero)
                ? numero
                : 0;
        }

        // O código informado na criação é o automático (vazio ou no
        // formato PREFIXO-ANO-número)? Então o servidor define. Código
        // diferente (ex.: vindo de uma integração) é mantido.
        public static bool DeveGerar(string codigoInformado, string prefixoAmbiente)
        {
            var texto = (codigoInformado ?? "").Trim();
            if (texto.Length == 0)
            {
                return true;
            }
            return Regex.IsMatch(
                texto,
                "^" + Regex.Escape(Prefixo(prefixoAmbiente)) + @"-\d{4}-\d+$",
                RegexOptions.IgnoreCase);
        }

        // Próximo sequencial: o contador do ambiente (se for do mesmo ano)
        // ou o maior já usado nos registros, o que for maior, + 1.
        public static int Proximo(int? anoContador, int? ultimoContador, int ano, int maiorExistente)
        {
            var contador = anoContador.HasValue && anoContador.Value == ano && ultimoContador.HasValue
                ? ultimoContador.Value
                : 0;
            return Math.Max(contador, Math.Max(0, maiorExistente)) + 1;
        }
    }
}
