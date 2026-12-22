using System;
using DGT.Treinamentos.Plugins;
using Newtonsoft.Json.Linq;
using Xunit;

namespace DGT.Treinamentos.Plugins.Tests
{
    // Consultas complementares da Infosimples (PGFN devedores, dívida ativa,
    // Sintegra, Comprot, MTE) e consulta manual de antecedentes criminais.
    // Respostas no formato da documentação da Infosimples, com dados fictícios.
    public class ConsultasComplementaresTests
    {
        private static readonly DateTime Hoje = new DateTime(2026, 12, 21);

        private static JObject Resposta(int code, string dataJson) =>
            JObject.Parse($"{{\"code\":{code},\"code_message\":\"ok\",\"data\":{dataJson},\"site_receipts\":[]}}");

        private static ConsultasComplementares.Resultado Analisar(string codigo, int code, string dataJson) =>
            ConsultasComplementares.Analisar(codigo, code, Resposta(code, dataJson), Hoje, 5);

        [Fact]
        public void Pgfn_consta_com_total_e_naturezas_e_vira_atencao()
        {
            var r = Analisar(ConsultasComplementares.Pgfn, 200,
                "[{\"total_divida\":12345.6,\"total_tributario\":12000,\"total_nao_tributario\":345.6,\"naturezas_debitos\":[{\"descricao\":\"Previdenciária\",\"total\":12000}]}]");
            Assert.Equal("Consta", r.Texto);
            Assert.True(r.Atencao);
            Assert.Contains("R$ 12.345,60", r.Resumo);
            Assert.Contains("Previdenciária: R$ 12.000,00", r.Resumo);
        }

        [Fact]
        public void Pgfn_612_e_lista_vazia_nao_consta()
        {
            Assert.Equal("Não consta", Analisar(ConsultasComplementares.Pgfn, 612, "[]").Texto);
            Assert.Equal("Não consta", Analisar(ConsultasComplementares.Pgfn, 200, "[]").Texto);
            Assert.False(Analisar(ConsultasComplementares.Pgfn, 612, "[]").Atencao);
        }

        [Fact]
        public void Divida_ativa_estadual_consta_com_valor_e_impostos()
        {
            var r = Analisar(ConsultasComplementares.DividaAtiva, 200,
                "[{\"dados_devedor\":{\"valor_debito\":\"1.234,56\"},\"debitos\":[{\"nome_imposto\":\"121 - ICMS - DIVIDA ATIVA\"}]}]");
            Assert.Equal("Consta", r.Texto);
            Assert.Contains("R$ 1.234,56", r.Resumo);
            Assert.Contains("ICMS", r.Resumo);
        }

        [Fact]
        public void Sintegra_grava_ie_situacao_e_regime_e_descarta_participantes()
        {
            var r = Analisar(ConsultasComplementares.Sintegra, 200,
                "[{\"inscricao_estadual\":\"111/1111111\",\"situacao_cadastral\":\"HABILITADO\",\"situacao_cadastral_data\":\"06/1995\",\"enquadramento\":\"GERAL\"," +
                "\"participantes\":[{\"nome\":\"PESSOA FICTICIA\",\"cpf\":\"123.456.789-09\"}]}]");
            Assert.Equal("HABILITADO", r.Texto);
            Assert.False(r.Atencao);
            Assert.Contains("IE 111/1111111: HABILITADO desde 06/1995 · regime GERAL", r.Resumo);
            Assert.DoesNotContain("PESSOA", r.Resumo);
            Assert.DoesNotContain("123.456", r.Resumo);
        }

        [Fact]
        public void Sintegra_ie_suspensa_ou_nao_habilitada_vira_atencao_mesmo_com_outra_ie_ativa()
        {
            var r = Analisar(ConsultasComplementares.Sintegra, 200,
                "[{\"inscricao_estadual\":\"1\",\"situacao_cadastral\":\"ATIVO\"},{\"inscricao_estadual\":\"2\",\"situacao_cadastral\":\"Suspensa\"}]");
            Assert.True(r.Atencao);
            Assert.Equal("Atenção: IE Suspensa", r.Texto);
            Assert.True(ConsultasComplementares.SituacaoIeAtencao("NÃO HABILITADO"));
            Assert.True(ConsultasComplementares.SituacaoIeAtencao("BAIXADA"));
            Assert.False(ConsultasComplementares.SituacaoIeAtencao("HABILITADO"));
        }

        [Fact]
        public void Comprot_processo_ativo_e_atencao_arquivado_nao()
        {
            var ativo = Analisar(ConsultasComplementares.Comprot, 200,
                "[{\"numero\":\"11111.111111/2024-11\",\"assunto\":\"Restituição\",\"situacao\":\"EM ANDAMENTO\",\"interessado\":\"Nome de Exemplo\",\"cpf\":\"1111111111\"}]");
            Assert.Equal("Consta", ativo.Texto);
            Assert.True(ativo.Atencao);
            Assert.DoesNotContain("Nome de Exemplo", ativo.Resumo);
            Assert.Contains("de 21/12/2021 a 21/12/2026", ativo.Resumo);

            var arquivado = Analisar(ConsultasComplementares.Comprot, 200, "[{\"numero\":\"2\",\"situacao\":\"ARQUIVADO\"}]");
            Assert.Equal("Só processos encerrados", arquivado.Texto);
            Assert.False(arquivado.Atencao);

            Assert.Equal("Nada consta", Analisar(ConsultasComplementares.Comprot, 612, "[]").Texto);
        }

        [Fact]
        public void Comprot_horario_e_janela_de_datas()
        {
            Assert.True(ConsultasComplementares.ComprotDisponivel(new DateTime(2026, 12, 21, 9, 0, 0)));   // segunda
            Assert.False(ConsultasComplementares.ComprotDisponivel(new DateTime(2026, 12, 21, 7, 59, 0)));
            Assert.False(ConsultasComplementares.ComprotDisponivel(new DateTime(2026, 12, 21, 21, 55, 0)));
            Assert.False(ConsultasComplementares.ComprotDisponivel(new DateTime(2026, 12, 19, 10, 0, 0))); // sábado
            Assert.Equal("data_inicio=2021-12-21&data_fim=2026-12-21", ConsultasComplementares.ParametrosComprot(Hoje, 5));
        }

        [Fact]
        public void Mte_processos_conta_e_mte_salarial_sem_relatorio_nao_se_aplica()
        {
            var p = Analisar(ConsultasComplementares.MteProcessos, 200,
                "[{\"total\":2,\"processos\":[{\"processo\":\"1\",\"tipo\":\"AI\",\"situacao\":\"Ag. análise\",\"uf\":\"RS\"},{\"processo\":\"2\",\"tipo\":\"AI\",\"situacao\":\"Ag. análise\",\"uf\":\"RS\"}]}]");
            Assert.Equal("Consta", p.Texto);
            Assert.True(p.Atencao);
            Assert.Equal("Nada consta", Analisar(ConsultasComplementares.MteProcessos, 200, "[{\"total\":0,\"processos\":[]}]").Texto);

            var semRelatorio = Analisar(ConsultasComplementares.MteSalarial, 612, "[]");
            Assert.Equal("Não se aplica", semRelatorio.Texto);
            Assert.False(semRelatorio.Atencao);

            var com = Analisar(ConsultasComplementares.MteSalarial, 200,
                "[{\"identificacao_empregador\":{\"quantidade_trabalhadores_ativos\":1234,\"data\":\"31/12/2025\"},\"diferenca_salarial_geral\":{\"remuneracao_media_mensal\":{\"razao_mulheres_homens_percentual\":99.0}}}]");
            Assert.Equal("Com relatório", com.Texto);
            Assert.Contains("1234", com.Resumo);
            Assert.Contains("99,0%", com.Resumo);
        }

        [Fact]
        public void Outros_codigos_de_erro_nao_viram_resultado()
        {
            Assert.Null(Analisar(ConsultasComplementares.Pgfn, 611, "[]"));
            Assert.Null(Analisar(ConsultasComplementares.MteSalarial, 615, "[]"));
        }

        [Fact]
        public void Rota_estadual_padrao_nao_vale_para_mg_pe_sp_e_sc()
        {
            Assert.True(ConsultasComplementares.UsaRotaEstadualPadrao("PR"));
            Assert.True(ConsultasComplementares.UsaRotaEstadualPadrao("mt"));
            Assert.False(ConsultasComplementares.UsaRotaEstadualPadrao("SP"));
            Assert.False(ConsultasComplementares.UsaRotaEstadualPadrao("MG"));
            Assert.False(ConsultasComplementares.UsaRotaEstadualPadrao("PE"));
            Assert.False(ConsultasComplementares.UsaRotaEstadualPadrao("SC"));
            Assert.False(ConsultasComplementares.UsaRotaEstadualPadrao(""));
        }

        // CPF fictício com dígitos válidos (gerado para teste).
        private const string CpfFicticio = "529.982.247-25";

        [Fact]
        public void Antecedentes_nada_consta_grava_so_cpf_mascarado_e_nunca_a_mensagem()
        {
            var resposta = JObject.Parse("{\"code\":200,\"data\":[{\"conseguiu_emitir_certidao_negativa\":true,\"numero\":\"123\",\"emissao_data\":\"21/12/2026\",\"validade_data\":\"21/03/2027\"," +
                "\"mensagem\":\"NÃO CONSTA condenação em nome de PESSOA FICTICIA, CPF 529.982.247-25.\"}]}");
            var r = ConsultasComplementares.AnalisarAntecedentes(200, resposta, "Pessoa Ficticia", CpfFicticio);
            Assert.Equal("Nada consta", r.Texto);
            Assert.False(r.Atencao);
            Assert.Contains("***.982.247-**", r.Resumo);
            Assert.DoesNotContain("529.982.247-25", r.Resumo);
            Assert.DoesNotContain("52998224725", r.Resumo);
            Assert.DoesNotContain("NÃO CONSTA condenação", r.Resumo);
        }

        [Fact]
        public void Antecedentes_nao_emitida_pede_conferencia_e_nao_vira_consta()
        {
            var resposta = JObject.Parse("{\"code\":200,\"data\":[{\"conseguiu_emitir_certidao_negativa\":false}]}");
            var r = ConsultasComplementares.AnalisarAntecedentes(200, resposta, "Pessoa Ficticia", CpfFicticio);
            Assert.Equal("Não emitida – conferir", r.Texto);
            Assert.True(r.Atencao);
            Assert.Equal("Não emitida – conferir", ConsultasComplementares.AnalisarAntecedentes(612, new JObject(), "Pessoa Ficticia", CpfFicticio).Texto);
            Assert.Null(ConsultasComplementares.AnalisarAntecedentes(606, new JObject(), "Pessoa Ficticia", CpfFicticio));
        }

        [Fact]
        public void Antecedentes_validacao_nao_repete_o_valor_digitado()
        {
            Assert.Equal(string.Empty, ConsultasComplementares.ValidarAntecedentes("Pessoa Ficticia", "1980-05-10", CpfFicticio, Hoje));
            var cpfInvalido = ConsultasComplementares.ValidarAntecedentes("Pessoa Ficticia", "1980-05-10", "111.111.111-11", Hoje);
            Assert.Equal("CPF inválido: confira os dígitos.", cpfInvalido);
            Assert.DoesNotContain("111", cpfInvalido);
            Assert.NotEqual(string.Empty, ConsultasComplementares.ValidarAntecedentes("Pessoa", "1980-05-10", CpfFicticio, Hoje));
            Assert.NotEqual(string.Empty, ConsultasComplementares.ValidarAntecedentes("Pessoa Ficticia", "10/05/1980", CpfFicticio, Hoje));
            Assert.NotEqual(string.Empty, ConsultasComplementares.ValidarAntecedentes("Pessoa Ficticia", "2027-01-01", CpfFicticio, Hoje));
            Assert.Equal("***", ConsultasComplementares.MascararCpf("123"));
        }
    }
}
