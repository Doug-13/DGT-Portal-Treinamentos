using System;
using System.Collections.Generic;
using System.Linq;
using System.ServiceModel;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // VALORES DOS CAMPOS DOS AMBIENTES NO SERVIDOR (dgt_ambientevalor)
    //
    // A cada gravação de dgt_valoresjson num registro de ambiente — venha
    // do portal, de uma integração, do Power Automate ou de uma edição
    // direta —, recria a cópia consultável dos campos em
    // dgt_ambientevalor (uma linha por campo simples e uma por célula de
    // tabela). A regra é a mesma do portal (ValoresAmbiente.cs ↔
    // valoresIndexados.ts).
    //
    // Roda DENTRO da mesma transação da gravação: a cópia nunca fica
    // diferente do registro. O portal continua sincronizando depois da
    // ação, mas encontra tudo igual e não grava nada (sem duplicidade).
    //
    // Usa o serviço do SISTEMA: quem usa o ambiente não precisa de
    // permissão de exclusão em dgt_ambientevalor.
    //
    // Sem a tabela dgt_ambientevalor (script não rodado), não faz nada.
    //
    // REGISTRO (Plugin Registration Tool) — dois passos:
    //   1) Mensagem: Create · Entidade: dgt_ambienteregistro
    //      Estágio: PostOperation (40) · SÍNCRONO
    //   2) Mensagem: Update · Entidade: dgt_ambienteregistro
    //      Estágio: PostOperation (40) · SÍNCRONO
    //      Atributos de filtragem: dgt_valoresjson
    // ================================================================
    public sealed class IndexarValoresAmbientePlugin : IPlugin
    {
        private const string TabelaRegistro = "dgt_ambienteregistro";
        private const string TabelaAmbiente = "dgt_ambiente";
        private const string TabelaValor = "dgt_ambientevalor";
        private const string TabelaMetadado = "dgt_processometadado";

        // Segurança: um registro com mais linhas que isto fica para o
        // "Reindexar registros" do portal (evita estourar o tempo do plugin).
        private const int MaximoOperacoes = 5000;

        public void Execute(IServiceProvider serviceProvider)
        {
            var contexto = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var rastro = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            var fabrica = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));

            if (!string.Equals(contexto.PrimaryEntityName, TabelaRegistro, StringComparison.OrdinalIgnoreCase) ||
                !(contexto.MessageName == "Create" || contexto.MessageName == "Update") ||
                !contexto.InputParameters.Contains("Target") ||
                !(contexto.InputParameters["Target"] is Entity alvo))
            {
                return;
            }

            // Update sem dgt_valoresjson: nada a fazer (o filtro do passo
            // já evita, mas confere de novo).
            if (contexto.MessageName == "Update" && !alvo.Attributes.Contains("dgt_valoresjson"))
            {
                return;
            }

            var registroId = contexto.MessageName == "Create" && contexto.OutputParameters.Contains("id")
                ? (Guid)contexto.OutputParameters["id"]
                : alvo.Id;

            if (registroId == Guid.Empty)
            {
                return;
            }

            var sistema = fabrica.CreateOrganizationService(null);

            List<ValoresAmbiente.LinhaGravada> gravadas;
            try
            {
                gravadas = LerGravadas(sistema, registroId);
            }
            catch (FaultException<OrganizationServiceFault> erro) when (TabelaAusente(erro))
            {
                rastro.Trace("dgt_ambientevalor não existe neste ambiente: nada a indexar.");
                return;
            }

            var registro = sistema.Retrieve(
                TabelaRegistro, registroId, new ColumnSet("dgt_valoresjson", "dgt_codigo", "dgt_ambiente"));

            var ambiente = registro.GetAttributeValue<EntityReference>("dgt_ambiente");
            if (ambiente == null)
            {
                return;
            }

            var metadados = LerMetadados(sistema, ambiente.Id);
            var novas = metadados.Any(meta => ValoresAmbiente.CampoGravado(meta.Tipo))
                ? ValoresAmbiente.Linhas(metadados, registro.GetAttributeValue<string>("dgt_valoresjson"))
                : new List<ValoresAmbiente.Linha>();

            // Usuário/área que não existem mais ficam só com o nome no texto.
            LimparVinculosInexistentes(sistema, novas);

            var plano = ValoresAmbiente.PlanoSincronizacao(gravadas, novas);
            if (plano.Vazio)
            {
                return;
            }

            var total = plano.Criar.Count + plano.Atualizar.Count + plano.Excluir.Count;
            if (total > MaximoOperacoes)
            {
                rastro.Trace($"Registro {registroId}: {total} alterações em dgt_ambientevalor — acima do limite; use Reindexar registros.");
                return;
            }

            var codigo = registro.GetAttributeValue<string>("dgt_codigo");

            foreach (var linha in plano.Criar)
            {
                var novo = Corpo(new Entity(TabelaValor), codigo, linha, false);
                novo["dgt_registro"] = new EntityReference(TabelaRegistro, registroId);
                novo["dgt_ambiente"] = new EntityReference(TabelaAmbiente, ambiente.Id);
                sistema.Create(novo);
            }

            foreach (var item in plano.Atualizar)
            {
                sistema.Update(Corpo(new Entity(TabelaValor, new Guid(item.Key)), codigo, item.Value, true));
            }

            foreach (var id in plano.Excluir)
            {
                sistema.Delete(TabelaValor, new Guid(id));
            }

            rastro.Trace($"Registro {registroId}: {plano.Criar.Count} criada(s), {plano.Atualizar.Count} atualizada(s), {plano.Excluir.Count} removida(s).");
        }

        private static bool TabelaAusente(FaultException<OrganizationServiceFault> erro) =>
            (erro.Message ?? "").IndexOf(TabelaValor, StringComparison.OrdinalIgnoreCase) >= 0 ||
            (erro.Message ?? "").IndexOf("Could not find", StringComparison.OrdinalIgnoreCase) >= 0 ||
            (erro.Message ?? "").IndexOf("does not exist", StringComparison.OrdinalIgnoreCase) >= 0;

        private static Entity Corpo(Entity entidade, string codigo, ValoresAmbiente.Linha linha, bool atualizacao)
        {
            entidade["dgt_name"] = ValoresAmbiente.Nome(codigo, linha);
            entidade["dgt_chave"] = linha.Chave;
            entidade["dgt_rotulo"] = Cortar(linha.Rotulo, 200);
            entidade["dgt_tipocampo"] = linha.Tipo;
            entidade["dgt_linha"] = linha.NumeroLinha;
            entidade["dgt_coluna"] = linha.Coluna;
            entidade["dgt_rotulocoluna"] = linha.RotuloColuna == null ? null : Cortar(linha.RotuloColuna, 200);
            entidade["dgt_valortexto"] = linha.Texto;
            entidade["dgt_valornumero"] = linha.Numero;
            entidade["dgt_valordata"] = linha.Data == null
                ? (DateTime?)null
                : DateTime.SpecifyKind(DateTime.ParseExact(linha.Data, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture), DateTimeKind.Utc);

            if (linha.UsuarioId != null)
            {
                entidade["dgt_usuario"] = new EntityReference("dgt_usuario", new Guid(linha.UsuarioId));
            }
            else if (atualizacao)
            {
                entidade["dgt_usuario"] = null;
            }

            if (linha.AreaId != null)
            {
                entidade["dgt_area"] = new EntityReference("dgt_area", new Guid(linha.AreaId));
            }
            else if (atualizacao)
            {
                entidade["dgt_area"] = null;
            }

            return entidade;
        }

        private static string Cortar(string texto, int tamanho) =>
            string.IsNullOrEmpty(texto) || texto.Length <= tamanho ? texto : texto.Substring(0, tamanho);

        private static List<ValoresAmbiente.LinhaGravada> LerGravadas(IOrganizationService servico, Guid registroId)
        {
            var consulta = new QueryExpression(TabelaValor)
            {
                ColumnSet = new ColumnSet(
                    "dgt_chave", "dgt_rotulo", "dgt_tipocampo", "dgt_linha", "dgt_coluna", "dgt_rotulocoluna",
                    "dgt_valortexto", "dgt_valornumero", "dgt_valordata", "dgt_usuario", "dgt_area"),
                PageInfo = new PagingInfo { Count = 5000, PageNumber = 1 }
            };
            consulta.Criteria.AddCondition("dgt_registro", ConditionOperator.Equal, registroId);

            var resultado = new List<ValoresAmbiente.LinhaGravada>();
            while (true)
            {
                var pagina = servico.RetrieveMultiple(consulta);
                foreach (var item in pagina.Entities)
                {
                    var linha = item.GetAttributeValue<int?>("dgt_linha");
                    var data = item.GetAttributeValue<DateTime?>("dgt_valordata");
                    var usuario = item.GetAttributeValue<EntityReference>("dgt_usuario");
                    var area = item.GetAttributeValue<EntityReference>("dgt_area");
                    var coluna = item.GetAttributeValue<string>("dgt_coluna");
                    resultado.Add(new ValoresAmbiente.LinhaGravada
                    {
                        Id = item.Id.ToString(),
                        Identidade = ValoresAmbiente.Identidade(
                            item.GetAttributeValue<string>("dgt_chave") ?? "",
                            linha.HasValue && linha.Value > 0 ? linha : null,
                            string.IsNullOrEmpty(coluna) ? null : coluna),
                        Assinatura = ValoresAmbiente.Assinatura(
                            item.GetAttributeValue<string>("dgt_rotulo"),
                            item.GetAttributeValue<string>("dgt_tipocampo"),
                            item.GetAttributeValue<string>("dgt_rotulocoluna"),
                            item.GetAttributeValue<string>("dgt_valortexto"),
                            item.GetAttributeValue<decimal?>("dgt_valornumero"),
                            data.HasValue ? data.Value.ToString("yyyy-MM-dd") : null,
                            usuario != null ? usuario.Id.ToString() : null,
                            area != null ? area.Id.ToString() : null)
                    });
                }
                if (!pagina.MoreRecords)
                {
                    return resultado;
                }
                consulta.PageInfo.PageNumber++;
                consulta.PageInfo.PagingCookie = pagina.PagingCookie;
            }
        }

        private static List<ValoresAmbiente.Metadado> LerMetadados(IOrganizationService servico, Guid ambienteId)
        {
            var ambiente = servico.Retrieve(TabelaAmbiente, ambienteId, new ColumnSet("dgt_processo"));
            var processo = ambiente.GetAttributeValue<EntityReference>("dgt_processo");
            if (processo == null)
            {
                return new List<ValoresAmbiente.Metadado>();
            }

            var consulta = new QueryExpression(TabelaMetadado)
            {
                ColumnSet = new ColumnSet("dgt_chave", "dgt_name", "dgt_tipo", "dgt_colunasjson", "dgt_ativo")
            };
            consulta.Criteria.AddCondition("dgt_processo", ConditionOperator.Equal, processo.Id);
            consulta.AddOrder("dgt_ordem", OrderType.Ascending);

            return servico.RetrieveMultiple(consulta).Entities
                // Excluídos ficam com dgt_ativo = Não (vazio conta como ativo).
                .Where(item => item.GetAttributeValue<bool?>("dgt_ativo") != false)
                .Select(item => ValoresAmbiente.LerMetadado(
                    item.GetAttributeValue<string>("dgt_chave"),
                    item.GetAttributeValue<string>("dgt_name"),
                    item.GetAttributeValue<string>("dgt_tipo"),
                    item.GetAttributeValue<string>("dgt_colunasjson")))
                .Where(meta => !string.IsNullOrEmpty(meta.Chave))
                .ToList();
        }

        private static void LimparVinculosInexistentes(IOrganizationService servico, List<ValoresAmbiente.Linha> linhas)
        {
            var usuarios = Existentes(servico, "dgt_usuario", linhas.Where(l => l.UsuarioId != null).Select(l => l.UsuarioId));
            var areas = Existentes(servico, "dgt_area", linhas.Where(l => l.AreaId != null).Select(l => l.AreaId));
            foreach (var linha in linhas)
            {
                if (linha.UsuarioId != null && !usuarios.Contains(linha.UsuarioId))
                {
                    linha.UsuarioId = null;
                }
                if (linha.AreaId != null && !areas.Contains(linha.AreaId))
                {
                    linha.AreaId = null;
                }
            }
        }

        private static HashSet<string> Existentes(IOrganizationService servico, string tabela, IEnumerable<string> ids)
        {
            var lista = ids.Distinct().ToList();
            var resultado = new HashSet<string>();
            for (var inicio = 0; inicio < lista.Count; inicio += 200)
            {
                var parte = lista.Skip(inicio).Take(200).Select(id => (object)new Guid(id)).ToArray();
                var consulta = new QueryExpression(tabela) { ColumnSet = new ColumnSet(false) };
                consulta.Criteria.AddCondition(tabela + "id", ConditionOperator.In, parte);
                foreach (var item in servico.RetrieveMultiple(consulta).Entities)
                {
                    resultado.Add(item.Id.ToString().ToLowerInvariant());
                }
            }
            return resultado;
        }
    }
}
