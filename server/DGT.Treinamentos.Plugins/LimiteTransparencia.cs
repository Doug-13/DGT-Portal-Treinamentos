using System;
using System.Diagnostics;
using System.Threading;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // Limite de requisições do Portal da Transparência (API de dados).
    //
    // Regra pura (sem Dataverse), testada em DGT.Treinamentos.Plugins.Tests.
    //
    // UMA INSTÂNCIA POR EXECUÇÃO do plugin (criada no Execute e passada
    // adiante). Nunca guardar em campo do plugin nem em estático: o
    // Dataverse reaproveita a mesma instância do plugin entre execuções,
    // inclusive simultâneas.
    //
    //   • intervalo mínimo entre chamadas = 60000 / máximo por minuto (ms),
    //     contado por um Stopwatch desta instância;
    //   • HTTP 429 → LimiteAtingido(): todas as chamadas seguintes desta
    //     execução são recusadas;
    //   • se a espera + a duração reservada da chamada passarem do tempo
    //     que resta na execução, recusa e marca "sem tempo".
    // ================================================================
    public sealed class LimiteTransparencia
    {
        public const int PadraoPorMinuto = 150;

        public const string MensagemLimite = "Limite do Portal da Transparência atingido; será consultado no próximo lote.";
        public const string MensagemSemTempo = "Tempo desta execução esgotado; será consultado no próximo lote.";

        public enum Motivo { Nenhum, LimiteAtingido, SemTempo }

        private readonly Func<TimeSpan> _agora;
        private readonly Action<TimeSpan> _esperar;
        private TimeSpan? _ultimaChamada;

        public LimiteTransparencia(int? maxPorMinuto)
            : this(maxPorMinuto, null, null)
        {
        }

        // Relógio e espera injetáveis para os testes.
        public LimiteTransparencia(int? maxPorMinuto, Func<TimeSpan> agora, Action<TimeSpan> esperar)
        {
            MaxPorMinuto = Normalizar(maxPorMinuto);
            Intervalo = TimeSpan.FromMilliseconds(Math.Ceiling(60000.0 / MaxPorMinuto));
            if (agora == null)
            {
                var cronometro = Stopwatch.StartNew();
                agora = () => cronometro.Elapsed;
            }
            _agora = agora;
            _esperar = esperar ?? (t => Thread.Sleep(t));
        }

        // Configuração ausente → 150; mínimo 1.
        public static int Normalizar(int? maxPorMinuto) =>
            maxPorMinuto.HasValue ? Math.Max(1, maxPorMinuto.Value) : PadraoPorMinuto;

        public int MaxPorMinuto { get; }

        public TimeSpan Intervalo { get; }

        public Motivo Interrupcao { get; private set; }

        public bool Interrompido => Interrupcao != Motivo.Nenhum;

        public int Chamadas { get; private set; }

        public string Mensagem =>
            Interrupcao == Motivo.LimiteAtingido ? MensagemLimite
            : Interrupcao == Motivo.SemTempo ? MensagemSemTempo
            : string.Empty;

        // HTTP 429: nada mais vai ao Portal nesta execução.
        public void LimiteAtingido()
        {
            Interrupcao = Motivo.LimiteAtingido;
        }

        public TimeSpan EsperaNecessaria()
        {
            if (!_ultimaChamada.HasValue)
            {
                return TimeSpan.Zero;
            }
            var decorrido = _agora() - _ultimaChamada.Value;
            return decorrido >= Intervalo ? TimeSpan.Zero : Intervalo - decorrido;
        }

        // Chamar ANTES de cada requisição ao Portal (inclusive paginação).
        // true = pode chamar (já esperou o intervalo); false = não chamar.
        public bool AguardarVez(TimeSpan restanteNaExecucao, TimeSpan duracaoReservada)
        {
            if (Interrompido)
            {
                return false;
            }
            var espera = EsperaNecessaria();
            if (espera + duracaoReservada > restanteNaExecucao)
            {
                Interrupcao = Motivo.SemTempo;
                return false;
            }
            if (espera > TimeSpan.Zero)
            {
                _esperar(espera);
            }
            _ultimaChamada = _agora();
            Chamadas++;
            return true;
        }

        // Resultado das sanções do fornecedor. null = algum cadastro ficou
        // pendente (limite ou tempo): NÃO gravar resultado nem data da última
        // consulta, para o fornecedor entrar no lote seguinte.
        public static string SituacaoSancoes(bool algumVigente, bool algumErro, bool algumPendente)
        {
            if (algumPendente)
            {
                return null;
            }
            if (algumVigente)
            {
                return "Com registro";
            }
            return algumErro ? "Erro na consulta" : "Nada consta";
        }
    }
}
