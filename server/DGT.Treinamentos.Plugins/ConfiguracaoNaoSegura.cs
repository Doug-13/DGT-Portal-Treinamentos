using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // FORNECEDORES — leitura da Configuração não segura do passo
    // dgt_ConsultarFornecedor (regras PURAS, testadas).
    //
    // JSON inválido não pode passar em silêncio: o plugin usa os padrões,
    // registra no rastreamento e devolve um aviso nas ações do portal.
    // O conteúdo da configuração nunca é ecoado (nem no trace, nem no
    // aviso). Chaves obsoletas são só listadas pelo NOME, sem o valor.
    // ================================================================
    public sealed class ConfiguracaoNaoSegura
    {
        public const string TraceInvalida = "Configuração não segura inválida (JSON): usando padrões";

        public const string AvisoInvalida =
            "A Configuração não segura do plugin dgt_ConsultarFornecedor está com JSON inválido: " +
            "rotas, Clicksign e IA estão nos valores padrão. Avise o administrador (Plugin Registration Tool).";

        // Chaves que o plugin não usa mais (ignoradas se vierem).
        public static readonly string[] ChavesObsoletas =
        {
            "clicksignSignatarioDgtNome",   // desde 22/12/2026: só o representante assina
            "clicksignSignatarioDgtEmail"
        };

        // Ações que devolvem o aviso (consultas, lote e reenvio da ficha).
        // As do Power Automate (receberFicha etc.) ficam só com o trace.
        private static readonly HashSet<string> AcoesDoPortal = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "consultar", "lote", "enviarfichaassinatura", "consultamanual"
        };

        private ConfiguracaoNaoSegura(JObject config, bool invalida, IList<string> obsoletas)
        {
            Config = config;
            Invalida = invalida;
            ChavesObsoletasPresentes = obsoletas;
        }

        // null quando vazia ou inválida (use os padrões).
        public JObject Config { get; }
        public bool Invalida { get; }
        public IList<string> ChavesObsoletasPresentes { get; }

        public static ConfiguracaoNaoSegura Ler(string texto)
        {
            if (string.IsNullOrWhiteSpace(texto))
            {
                return new ConfiguracaoNaoSegura(null, false, new string[0]);
            }
            JObject config;
            try
            {
                config = JObject.Parse(texto);
            }
            catch (JsonException)
            {
                return new ConfiguracaoNaoSegura(null, true, new string[0]);
            }
            var obsoletas = ChavesObsoletas
                .Where(c => config.Properties().Any(p => string.Equals(p.Name, c, StringComparison.OrdinalIgnoreCase)))
                .ToList();
            return new ConfiguracaoNaoSegura(config, false, obsoletas);
        }

        // Linhas para o rastreamento (sem valores).
        public IEnumerable<string> LinhasTrace()
        {
            if (Invalida) { yield return TraceInvalida; }
            if (ChavesObsoletasPresentes.Count > 0)
            {
                yield return "Configuração não segura: chaves obsoletas ignoradas: " + string.Join(", ", ChavesObsoletasPresentes);
            }
        }

        public static bool AcaoDoPortal(string acao) => AcoesDoPortal.Contains(acao ?? string.Empty);

        // Acrescenta o aviso em resultado["avisos"] (cria a lista se faltar; não repete).
        public static void AnexarAviso(JObject resultado, string aviso)
        {
            if (resultado == null || string.IsNullOrWhiteSpace(aviso)) { return; }
            var lista = resultado["avisos"] as JArray;
            if (lista == null)
            {
                lista = new JArray();
                resultado["avisos"] = lista;
            }
            if (!lista.Any(a => (string)a == aviso)) { lista.Add(aviso); }
        }
    }
}
