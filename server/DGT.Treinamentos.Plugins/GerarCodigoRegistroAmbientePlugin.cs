using System;
using System.ServiceModel;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // CÓDIGO DO REGISTRO DE AMBIENTE NO SERVIDOR (dgt_ambienteregistro)
    //
    // Formato: <PREFIXO>-<ANO>-<0001>, sequencial por ambiente e por ano
    // (regras em CodigoRegistroAmbiente.cs).
    //
    // O contador fica no próprio ambiente (dgt_sequencialano e
    // dgt_ultimosequencial). Antes de ler o contador, o plugin grava
    // dgt_bloqueiosequencial no ambiente: isso trava a linha do ambiente
    // até o fim da transação, então duas criações ao mesmo tempo no mesmo
    // ambiente esperam uma pela outra e nunca recebem o mesmo código.
    //
    // O portal ainda envia um código calculado no navegador; o plugin o
    // substitui e o portal lê o código definitivo depois de criar. Código
    // fora do padrão automático (ex.: vindo de uma integração) é mantido.
    //
    // Sem as colunas do contador (script não rodado), não faz nada e o
    // código do portal continua valendo.
    //
    // REGISTRO (Plugin Registration Tool):
    //   Mensagem: Create · Entidade: dgt_ambienteregistro
    //   Estágio: PreOperation (20) · SÍNCRONO
    // ================================================================
    public sealed class GerarCodigoRegistroAmbientePlugin : IPlugin
    {
        private const string TabelaRegistro = "dgt_ambienteregistro";
        private const string TabelaAmbiente = "dgt_ambiente";

        public void Execute(IServiceProvider serviceProvider)
        {
            var contexto = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var rastro = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            var fabrica = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));

            if (contexto.MessageName != "Create" ||
                !string.Equals(contexto.PrimaryEntityName, TabelaRegistro, StringComparison.OrdinalIgnoreCase) ||
                !contexto.InputParameters.Contains("Target") ||
                !(contexto.InputParameters["Target"] is Entity alvo))
            {
                return;
            }

            var ambienteRef = alvo.GetAttributeValue<EntityReference>("dgt_ambiente");
            if (ambienteRef == null)
            {
                return;
            }

            var sistema = fabrica.CreateOrganizationService(null);

            Entity ambiente;
            try
            {
                ambiente = sistema.Retrieve(
                    TabelaAmbiente, ambienteRef.Id, new ColumnSet("dgt_prefixocodigo", "dgt_sequencialano", "dgt_ultimosequencial"));
            }
            catch (FaultException<OrganizationServiceFault> erro)
            {
                rastro.Trace("Colunas do contador ausentes em dgt_ambiente (rode criar-tabelas-ambientes.ps1): " + erro.Message);
                return;
            }

            var prefixo = ambiente.GetAttributeValue<string>("dgt_prefixocodigo");
            if (!CodigoRegistroAmbiente.DeveGerar(alvo.GetAttributeValue<string>("dgt_codigo"), prefixo))
            {
                return;
            }

            // Trava a linha do ambiente até o fim da transação.
            var bloqueio = new Entity(TabelaAmbiente, ambienteRef.Id);
            bloqueio["dgt_bloqueiosequencial"] = Guid.NewGuid().ToString();
            sistema.Update(bloqueio);

            // Relê o contador já com a linha travada.
            ambiente = sistema.Retrieve(
                TabelaAmbiente, ambienteRef.Id, new ColumnSet("dgt_prefixocodigo", "dgt_sequencialano", "dgt_ultimosequencial"));
            prefixo = ambiente.GetAttributeValue<string>("dgt_prefixocodigo");

            var ano = CodigoRegistroAmbiente.AnoBrasil(DateTime.UtcNow);
            var anoContador = ambiente.GetAttributeValue<int?>("dgt_sequencialano");
            var ultimoContador = ambiente.GetAttributeValue<int?>("dgt_ultimosequencial");
            var baseCodigo = CodigoRegistroAmbiente.Base(prefixo, ano);

            // Primeira vez no ano (ou contador vazio): parte do maior código
            // já usado, para continuar a numeração feita pelo portal.
            var maiorExistente = anoContador == ano && ultimoContador.HasValue
                ? 0
                : MaiorExistente(sistema, ambienteRef.Id, baseCodigo);

            var proximo = CodigoRegistroAmbiente.Proximo(anoContador, ultimoContador, ano, maiorExistente);

            var contador = new Entity(TabelaAmbiente, ambienteRef.Id);
            contador["dgt_sequencialano"] = ano;
            contador["dgt_ultimosequencial"] = proximo;
            sistema.Update(contador);

            var codigo = CodigoRegistroAmbiente.Formatar(prefixo, ano, proximo);
            alvo["dgt_codigo"] = codigo;
            rastro.Trace($"Código definido no servidor: {codigo}");
        }

        private static int MaiorExistente(IOrganizationService servico, Guid ambienteId, string baseCodigo)
        {
            var consulta = new QueryExpression(TabelaRegistro)
            {
                ColumnSet = new ColumnSet("dgt_codigo"),
                PageInfo = new PagingInfo { Count = 5000, PageNumber = 1 }
            };
            consulta.Criteria.AddCondition("dgt_ambiente", ConditionOperator.Equal, ambienteId);
            consulta.Criteria.AddCondition("dgt_codigo", ConditionOperator.BeginsWith, baseCodigo);

            var maior = 0;
            while (true)
            {
                var pagina = servico.RetrieveMultiple(consulta);
                foreach (var item in pagina.Entities)
                {
                    maior = Math.Max(maior, CodigoRegistroAmbiente.Sequencial(item.GetAttributeValue<string>("dgt_codigo"), baseCodigo));
                }
                if (!pagina.MoreRecords)
                {
                    return maior;
                }
                consulta.PageInfo.PageNumber++;
                consulta.PageInfo.PagingCookie = pagina.PagingCookie;
            }
        }
    }
}
