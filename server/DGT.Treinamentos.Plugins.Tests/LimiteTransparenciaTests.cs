using System;
using System.Collections.Generic;
using DGT.Treinamentos.Plugins;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Limite de requisições do Portal da Transparência (relógio simulado).
    public class LimiteTransparenciaTests
    {
        private sealed class Relogio
        {
            public TimeSpan Agora = TimeSpan.Zero;
            public readonly List<TimeSpan> Esperas = new List<TimeSpan>();
            public void Esperar(TimeSpan t) { Esperas.Add(t); Agora += t; }
        }

        private static readonly TimeSpan Muito = TimeSpan.FromMinutes(10);
        private static readonly TimeSpan Chamada = TimeSpan.FromSeconds(25);

        private static LimiteTransparencia Criar(int? max, Relogio r) =>
            new LimiteTransparencia(max, () => r.Agora, r.Esperar);

        [Theory]
        [InlineData(150, 400)]
        [InlineData(60, 1000)]
        [InlineData(1, 60000)]
        [InlineData(7, 8572)]   // 60000/7 = 8571,4 → arredonda para cima
        public void Intervalo_vem_da_configuracao(int max, int ms)
        {
            Assert.Equal(TimeSpan.FromMilliseconds(ms), Criar(max, new Relogio()).Intervalo);
        }

        [Fact]
        public void Configuracao_ausente_usa_150_e_minimo_e_1()
        {
            Assert.Equal(150, LimiteTransparencia.Normalizar(null));
            Assert.Equal(150, Criar(null, new Relogio()).MaxPorMinuto);
            Assert.Equal(1, LimiteTransparencia.Normalizar(0));
            Assert.Equal(1, LimiteTransparencia.Normalizar(-5));
        }

        [Fact]
        public void Espera_so_o_que_falta_do_intervalo()
        {
            var r = new Relogio();
            var limite = Criar(150, r);

            Assert.True(limite.AguardarVez(Muito, Chamada));          // 1ª: sem espera
            r.Agora += TimeSpan.FromMilliseconds(100);                // a chamada levou 100 ms
            Assert.True(limite.AguardarVez(Muito, Chamada));          // espera 300 ms
            r.Agora += TimeSpan.FromMilliseconds(500);                // levou mais que o intervalo
            Assert.True(limite.AguardarVez(Muito, Chamada));          // sem espera

            Assert.Equal(new[] { TimeSpan.FromMilliseconds(300) }, r.Esperas);
            Assert.Equal(3, limite.Chamadas);
        }

        [Fact]
        public void Erro_429_interrompe_todas_as_chamadas_restantes()
        {
            var r = new Relogio();
            var limite = Criar(150, r);
            Assert.True(limite.AguardarVez(Muito, Chamada));

            limite.LimiteAtingido();

            Assert.False(limite.AguardarVez(Muito, Chamada));
            Assert.False(limite.AguardarVez(Muito, Chamada));
            Assert.Equal(1, limite.Chamadas);
            Assert.Equal(LimiteTransparencia.Motivo.LimiteAtingido, limite.Interrupcao);
            Assert.Equal(LimiteTransparencia.MensagemLimite, limite.Mensagem);
        }

        [Fact]
        public void Sem_tempo_para_o_intervalo_mais_a_chamada_para_o_lote()
        {
            var r = new Relogio();
            var limite = Criar(1, r);                                  // intervalo de 60 s
            Assert.True(limite.AguardarVez(TimeSpan.FromSeconds(100), Chamada));

            // Faltam 80 s: 60 s de espera + 25 s da chamada não cabem.
            Assert.False(limite.AguardarVez(TimeSpan.FromSeconds(80), Chamada));
            Assert.Empty(r.Esperas);
            Assert.Equal(LimiteTransparencia.Motivo.SemTempo, limite.Interrupcao);
            Assert.Equal(LimiteTransparencia.MensagemSemTempo, limite.Mensagem);
            Assert.False(limite.AguardarVez(Muito, Chamada));          // o resto também para
        }

        [Fact]
        public void Fornecedor_pendente_nao_recebe_resultado_nem_data()
        {
            Assert.Null(LimiteTransparencia.SituacaoSancoes(false, false, true));
            Assert.Null(LimiteTransparencia.SituacaoSancoes(true, true, true));
            Assert.Equal("Com registro", LimiteTransparencia.SituacaoSancoes(true, true, false));
            Assert.Equal("Erro na consulta", LimiteTransparencia.SituacaoSancoes(false, true, false));
            Assert.Equal("Nada consta", LimiteTransparencia.SituacaoSancoes(false, false, false));
        }

        [Fact]
        public void Cada_execucao_tem_o_proprio_limitador()
        {
            var r = new Relogio();
            var primeira = Criar(150, r);
            primeira.LimiteAtingido();
            var segunda = Criar(150, r);
            Assert.True(segunda.AguardarVez(Muito, Chamada));
        }
    }
}
