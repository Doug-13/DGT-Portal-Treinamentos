using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;
using Microsoft.Xrm.Sdk.Metadata;
using Microsoft.Xrm.Sdk.Metadata.Query;
using Microsoft.Xrm.Sdk.Query;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DGT.Treinamentos.Plugins
{
    // ================================================================
    // CUSTOM API dgt_ConsultarFornecedor  →  CNPJá  +  Portal da
    // Transparência (CEIS, CNEP, CEPIM e acordos de leniência)
    //
    // Chamada pelo portal (módulo Fornecedores) e, para a reconsulta
    // periódica, por um fluxo agendado do Power Automate (ação "lote").
    //
    // PayloadJson:
    //   { "acao": "previa", "cnpj": "00000000000000" }
    //       Antes do cadastro: diz se o CNPJ já existe e devolve os dados
    //       da Receita (CNPJá) para preencher o formulário. Não grava.
    //   { "acao": "consultar", "fornecedorId": "<guid>",
    //     "consultas": ["cnpj", "sancoes"] }
    //       Consulta e grava: dgt_fornecedorconsulta (uma linha por
    //       fonte) e os campos "da Receita"/última consulta do fornecedor.
    //   { "acao": "lote", "consultas": ["sancoes"], "limite": 20 }
    //       Fornecedores ativos cuja última consulta é mais antiga que
    //       "diasEntreConsultas" (ou nunca consultados), até o limite.
    //
    //   Certidões (Infosimples) — em "consultas" de "consultar"/"lote":
    //     "cnd_federal" (Receita/PGFN), "fgts" (Caixa/CRF), "cndt" (TST),
    //     "cnd_estadual", "cnd_municipal", "ceat" (CEAT do TRT da sede),
    //     "cnj_improbidade" (improbidade administrativa, CNJ, só por CNPJ)
    //     ou "certidoes" (todas). Fornecedor Suspenso ou inativo não é
    //     consultado (nem no lote). No lote, uma certidão com 2 erros 611
    //     ("dados incompletos", cobrado) seguidos não é tentada de novo.
    //     Cada certidão leva de segundos a ~1 min na fonte; a chamada tem
    //     ~105 s no total (limite do Dataverse). O portal pede UMA por vez;
    //     o que não couber no tempo volta como "pulada".
    //     Certidão regular → registra o documento (tipo cujo
    //     dgt_codigoconsulta é o código) e substitui a versão anterior.
    //   { "acao": "lote", "consultas": ["certidoes"], "limite": 20 }
    //       Renova as certidões que vencem em até "diasRenovacaoCertidoes"
    //       (ou que faltam). Para quando o tempo acaba: "haMais" = true.
    //   { "acao": "receberFicha", "ficha": { ... } }
    //       Resposta do Microsoft Forms (Ficha SUP-CPL-01) enviada pelo
    //       Power Automate. Cria (ou atualiza, se o CNPJ já existe) o
    //       fornecedor em "Em homologação", completa com a Receita e
    //       devolve { id, protocolo, novo, documentosPendentes[] }.
    //       Sem ciclo de homologação aberto, abre um (kanban: "Ficha recebida").
    //   { "acao": "localizarProtocolo", "assunto": "Re: [FORN-2026-0042] ..." }
    //       (ou "protocolo"). Fluxo 2, ANTES de salvar os anexos: devolve
    //       { encontrado, protocolo, fornecedorId, razaoSocial, pasta } —
    //       "pasta" é o nome exato da subpasta do fornecedor no SharePoint.
    //   { "acao": "receberDocumentos", "assunto": "...",
    //     "arquivos": [ { "nome": "contrato.pdf", "url": "https://..." } ] }
    //       Fluxo 2, DEPOIS de salvar: cada arquivo vira um documento
    //       "A conferir" (sem tipo/datas; a analista confere no portal).
    //       Não repete um link já registrado. Devolve
    //       { encontrado, protocolo, fornecedorId, razaoSocial, pasta, registrados, ignorados }.
    //   { "acao": "receberFichaAssinada", "protocolo": "FORN-2026-0001",
    //     "envelopeId": "<uuid>", "assinadoEm": "2026-12-08T14:30:00Z",
    //     "arquivo": { "nome": "Ficha_FORN-2026-0001.pdf", "url": "https://..." } }
    //       Webhook do Clicksign (Power Automate, depois de salvar o PDF no
    //       SharePoint): documento Vigente "Ficha cadastral assinada
    //       (SUP-CPL-01)", declarações assinadas e histórico. Mesmo envelope
    //       não duplica. Devolve { ok, fornecedorId, documentoId, duplicado }.
    //   receberFicha sem "declaracoesAceitas" (a pergunta saiu do Forms):
    //       declarações "Aguardando assinatura".
    //   { "acao": "enviarFichaAssinatura", "fornecedorId": "<guid>",
    //     "signatarioNome": "...", "signatarioEmail": "...", "motivo": "..." }
    //       Portal (administrador do módulo): reenvia a ficha para
    //       assinatura no Clicksign (API v3) — cancela o envelope anterior
    //       em andamento, gera a ficha pelo modelo (60 variáveis, sem CPF),
    //       signatário: só o representante legal; ativa e notifica.
    //       Token: registro CLICKSIGN em Integrações (lido como sistema).
    //       Grava dgt_assinaturaid / dgt_assinaturastatus = "Enviada" e
    //       volta as declarações para "Aguardando assinatura".
    //       Devolve { ok, envelopeId, avisos[] }. Regras em FichaClicksignEnvio.cs.
    //   { "acao": "estadoIaConferencia" }  →  { "ativo": false }
    //       O portal mostra o botão "Sugerir com IA" só com ativo = true.
    //   { "acao": "sugerirDocumentoIa", "fornecedorId": "<guid>", "documentoId": "<guid>",
    //     "arquivoNome": "x.pdf", "conteudoBase64": "...", "mimeType": "application/pdf" }
    //       Conferência de um documento "A conferir": a IA (Claude) sugere tipo,
    //       emissão e validade; o plugin compara os CNPJs do documento com o do
    //       fornecedor e devolve só cnpjConfere. PDF, JPG ou PNG até 5 MB.
    //       Desligada por padrão ("iaConferenciaDocumentos"). Chave, limite e
    //       consumo da IA: IaComum (Indicadores › Administrar IA), funcionalidade
    //       "fornecedores". Nada do arquivo nem da resposta é gravado ou registrado.
    //       Devolve { tipoId, tipoNome, confianca, dataEmissao, dataValidade,
    //       cnpjConfere, observacao }. Regras em SugestaoDocumentoIa.cs.
    //
    // ResultadoJson: ver cada ação (Responder*).
    //
    // REGISTRO (Plugin Registration Tool) — passo, como o do ClickUp:
    //   Message ........ dgt_ConsultarFornecedor
    //   Primary Entity . none
    //   Stage .......... PostOperation   ·   Mode: Synchronous
    //   Secure Configuration (SOMENTE AQUI ficam as chaves):
    //       { "cnpja": "<chave do CNPJá>", "transparencia": "<chave da API de dados>",
    //         "infosimples": "<token da Infosimples>" }
    //   Unsecure Configuration (opcional; valores padrão abaixo):
    //       { "cnpjaUrl": "https://api.cnpja.com",
    //         "cnpjaParametros": "",              (ex.: "maxAge=30" para usar cache)
    //         "transparenciaUrl": "https://api.portaldatransparencia.gov.br/api-de-dados",
    //         "transparenciaMaxPorMinuto": 150,   (chamadas/min ao Portal; mínimo 1; 429 encerra o lote)
    //         "diasEntreConsultas": 14,
    //         "limiteLote": 20,
    //         "infosimplesUrl": "https://api.infosimples.com/api/v2/consultas",
    //         "infosimplesTimeout": 90,           (segundos por certidão)
    //         "diasRenovacaoCertidoes": 15,
    //         "rotasEstaduais":  { "SC": "<rota>?inscricao_estadual={ie}" },
    //         "rotasMunicipais": { "SC/FLORIANOPOLIS": "<rota>" },
    //         "rotasTrt":        { "RS": "tribunal/trt4/ceat" },
    //         "rotaCnjImprobidade": "cnj/improbidade",   (vazio = sem cobertura)
    //         "areaSuprimentos": "SUY",           (sigla da área da 1ª etapa da homologação)
    //         "linkPortal": "https://...",        (link no e-mail "Ficha recebida"; opcional)
    //         "clicksignModelo": "<uuid do modelo da ficha>",       (reenvio da ficha)
    //         "iaConferenciaDocumentos": false,    (sugestão da IA no Conferir; padrão desligada)
    //         "iaConferenciaModelo": "claude-opus-5-5",
    //         "iaConferenciaEsforco": "low" }      (low | medium | high)
    //   O token do Clicksign NÃO fica aqui: é o registro CLICKSIGN da tela
    //   Integrações (dgt_integracaoconfiguracao, lido como sistema).
    //   rotasTrt (CEAT): TRT da sede do fornecedor, por UF ("RS") ou por
    //   cidade ("SP/CAMPINAS", para UF com mais de um TRT). Padrão: só RS
    //   (TRT4, rota confirmada). UF sem rota: "Sem cobertura".
    //   Rotas estaduais/municipais: o caminho da consulta na Infosimples
    //   (depois de /consultas/), conforme o catálogo contratado. Depois do
    //   "?" vão parâmetros extras; {cnpj}, {uf}, {ie} e {im} são trocados pelos
    //   dados do fornecedor. Sem rota: "Sem cobertura" (emissão manual).
    //   Sem a chave de uma fonte, a consulta dela responde "não
    //   configurada" e o resto funciona normalmente.
    //
    // LGPD:
    //   - o CNPJ é lido de dgt_fornecedor.dgt_cnpj (coluna protegida) com
    //     o usuário do sistema e NUNCA vai para o rastreamento;
    //   - do CNPJá só são gravados dados da EMPRESA: o quadro de sócios,
    //     telefones e e-mails não são lidos nem gravados;
    //   - CPFs eventualmente presentes em textos devolvidos são mascarados;
    //   - na ficha, sócios (com CPF) e dados bancários vão SÓ para colunas
    //     com segurança de campo (dgt_quadrosocietario, dgt_dadosbancarios)
    //     e nunca para o histórico ou o rastreamento.
    // ================================================================
    public sealed class ConsultarFornecedorPlugin : IPlugin
    {
        private const string TabelaFornecedor = "dgt_fornecedor";
        private const string TabelaConsulta = "dgt_fornecedorconsulta";
        private const string TabelaTipo = "dgt_tipodocumentofornecedor";
        private const string TabelaDocumento = "dgt_fornecedordocumento";
        private const string TabelaHistorico = "dgt_fornecedorhistorico";
        private const string TabelaCiclo = "dgt_fornecedorhomologacao";

        // Tempo total da chamada (o Dataverse encerra plugins síncronos em 2 min).
        private const int SegundosPorChamada = 105;

        private static readonly HttpClient Http =
            new HttpClient { Timeout = TimeSpan.FromSeconds(25) };

        // Certidões podem demorar na fonte: o prazo real vem do token de cancelamento.
        private static readonly HttpClient HttpLongo =
            new HttpClient { Timeout = TimeSpan.FromSeconds(SegundosPorChamada) };

        private sealed class Certidao
        {
            public Certidao(string codigo, string tipo, string nome, string rota, string rotaAlternativa = null)
            {
                Codigo = codigo; Tipo = tipo; Nome = nome; Rota = rota; RotaAlternativa = rotaAlternativa;
            }
            public string Codigo { get; }
            public string Tipo { get; }   // dgt_fornecedorconsulta.dgt_tipo
            public string Nome { get; }
            public string Rota { get; }   // null = estadual/municipal (configurável)
            // Segunda tentativa, na mesma chamada, quando a 1ª falha por
            // instabilidade da fonte (CertidoesInfosimples.Transitorio).
            public string RotaAlternativa { get; }
        }

        private static readonly Certidao[] Certidoes =
        {
            // PGFN oscila (611 "dados incompletos", 615 fora do ar): se a
            // 2ª via falhar por instabilidade, tenta emitir uma nova.
            new Certidao("cnd_federal", "CND_FEDERAL", "CND Federal (Receita/PGFN)", "receita-federal/pgfn?preferencia_emissao=2via", "receita-federal/pgfn/nova"),
            new Certidao("fgts", "FGTS", "Certificado de Regularidade do FGTS (CRF)", "caixa/regularidade"),
            new Certidao("cndt", "CNDT", "Certidão Negativa de Débitos Trabalhistas (CNDT)", "tst/cndt"),
            new Certidao("cnd_estadual", "CND_ESTADUAL", "CND Estadual", null),
            new Certidao("cnd_municipal", "CND_MUNICIPAL", "CND Municipal", null),
            new Certidao("ceat", "CEAT", "CEAT — ações trabalhistas (TRT da sede)", null),
            // Improbidade administrativa (CNJ), só por CNPJ. Rota configurável
            // ("rotaCnjImprobidade"); padrão cnj/improbidade.
            new Certidao("cnj_improbidade", "CNJ_IMPROBIDADE", "Certidão de improbidade administrativa (CNJ)", null)
        };

        private static readonly Regex Cpf =
            new Regex(@"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b", RegexOptions.Compiled);

        private static readonly int[] PesosDv1 = { 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2 };
        private static readonly int[] PesosDv2 = { 6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2 };

        private readonly string _chaveCnpja;
        private readonly string _chaveTransparencia;
        private readonly string _urlCnpja = "https://api.cnpja.com";
        private readonly string _parametrosCnpja = string.Empty;
        private readonly string _urlTransparencia = "https://api.portaldatransparencia.gov.br/api-de-dados";
        private readonly int _diasEntreConsultas = 14;
        private readonly int _limiteLote = 20;
        // Configuração (não estado): o limitador é criado a cada execução.
        private readonly int _transparenciaMaxPorMinuto = LimiteTransparencia.PadraoPorMinuto;
        private readonly string _chaveInfosimples;
        private readonly string _urlInfosimples = "https://api.infosimples.com/api/v2/consultas";
        private readonly int _timeoutInfosimples = 90;
        private readonly int _diasRenovacaoCertidoes = 15;
        // Sigla (dgt_area.dgt_sigla) da área que responde a 1ª etapa da
        // homologação (SUP-HOM) — gravada no ciclo aberto pela ficha.
        private readonly string _areaSuprimentos = HomologacaoFornecedor.SiglaSuprimentosPadrao;
        // Link do portal no aviso "Ficha recebida" (opcional).
        private readonly string _linkPortal = string.Empty;
        private readonly Dictionary<string, string> _rotasEstaduais = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, string> _rotasMunicipais = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, string> _rotasTrt = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["RS"] = "tribunal/trt4/ceat"
        };
        // Certidão de improbidade (CNJ): rota da Infosimples, consultada só por CNPJ.
        private readonly string _rotaCnjImprobidade = "cnj/improbidade";
        // CND estadual para UF sem rota própria (ex.: "sefaz/certidao-debitos?uf={uf}").
        // Vazio = desligado. MG, PE, SP e SC nunca usam (ConsultasComplementares).
        private readonly string _rotaEstadualPadrao = string.Empty;
        // Consultas complementares (sem documento). Rota vazia = "Sem cobertura".
        private readonly Dictionary<string, string> _rotasDividaAtiva = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, string> _rotasSintegra = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, string> _rotasComplementares = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly int _comprotAnos = 5;
        // Consultas manuais (permissão "Executa consultas manuais"): código → rota.
        private readonly Dictionary<string, string> _rotasConsultasManuais = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            [ConsultasComplementares.AntecedentesPf] = ConsultasComplementares.Antecedentes.RotaPadrao
        };
        // Envio da ficha (Clicksign): modelo. Só o representante assina.
        private readonly string _clicksignModelo = string.Empty;
        private const string UrlClicksignPadrao = "https://app.clicksign.com/api/v3";
        // Sugestão da IA na conferência: DESLIGADA por padrão (LGPD: os
        // documentos podem ter dados pessoais). Liga com
        // "iaConferenciaDocumentos": true na Configuração não segura.
        private readonly bool _iaConferencia;
        private readonly string _iaModelo = SugestaoDocumentoIa.ModeloPadrao;
        private readonly string _iaEsforco = SugestaoDocumentoIa.EsforcoPadrao;
        private readonly ConfiguracaoNaoSegura _configuracao;
        private const string UrlClaude = "https://api.anthropic.com/v1/messages";
        private const string VersaoApiClaude = "2023-06-01";

        // Leitura de PDF/imagem pela IA: até ~1,5 min (o Dataverse encerra em 2).
        private static readonly HttpClient HttpIa =
            new HttpClient { Timeout = TimeSpan.FromSeconds(95) };

        public ConsultarFornecedorPlugin(string unsecureConfig, string secureConfig)
        {
            _chaveCnpja = string.Empty;
            _chaveTransparencia = string.Empty;
            _chaveInfosimples = string.Empty;

            if (!string.IsNullOrWhiteSpace(secureConfig))
            {
                try
                {
                    var segura = JObject.Parse(secureConfig);
                    _chaveCnpja = ((string)segura["cnpja"] ?? string.Empty).Trim();
                    _chaveTransparencia = ((string)segura["transparencia"] ?? string.Empty).Trim();
                    _chaveInfosimples = ((string)segura["infosimples"] ?? string.Empty).Trim();
                }
                catch (JsonException)
                {
                    // Configuração segura inválida: as consultas avisam "não configurada".
                }
            }

            // JSON inválido: padrões + trace + aviso (ConfiguracaoNaoSegura).
            _configuracao = ConfiguracaoNaoSegura.Ler(unsecureConfig);
            if (_configuracao.Config != null)
            {
                try
                {
                    var config = _configuracao.Config;
                    _urlCnpja = Texto(config["cnpjaUrl"], _urlCnpja).TrimEnd('/');
                    _parametrosCnpja = Texto(config["cnpjaParametros"], string.Empty).TrimStart('?');
                    _urlTransparencia = Texto(config["transparenciaUrl"], _urlTransparencia).TrimEnd('/');
                    _transparenciaMaxPorMinuto = LimiteTransparencia.Normalizar((int?)config["transparenciaMaxPorMinuto"]);
                    _diasEntreConsultas = Math.Max(1, (int?)config["diasEntreConsultas"] ?? _diasEntreConsultas);
                    _limiteLote = Math.Min(40, Math.Max(1, (int?)config["limiteLote"] ?? _limiteLote));
                    _urlInfosimples = Texto(config["infosimplesUrl"], _urlInfosimples).TrimEnd('/');
                    _timeoutInfosimples = Math.Min(100, Math.Max(15, (int?)config["infosimplesTimeout"] ?? _timeoutInfosimples));
                    _diasRenovacaoCertidoes = Math.Max(1, (int?)config["diasRenovacaoCertidoes"] ?? _diasRenovacaoCertidoes);
                    _areaSuprimentos = Texto(config["areaSuprimentos"], _areaSuprimentos).Trim();
                    _linkPortal = Texto(config["linkPortal"], string.Empty).Trim();
                    LerRotas(config["rotasEstaduais"] as JObject, _rotasEstaduais);
                    LerRotas(config["rotasMunicipais"] as JObject, _rotasMunicipais);
                    LerRotas(config["rotasTrt"] as JObject, _rotasTrt);
                    if (config["rotaCnjImprobidade"] != null) { _rotaCnjImprobidade = Texto(config["rotaCnjImprobidade"], string.Empty).Trim(); }
                    _rotaEstadualPadrao = Texto(config["rotaEstadualPadrao"], string.Empty).Trim();
                    LerRotas(config["rotasDividaAtiva"] as JObject, _rotasDividaAtiva);
                    LerRotas(config["rotasSintegra"] as JObject, _rotasSintegra);
                    // "rotasComplementares": { "pgfn_devedores": "", ... } ("" desliga)
                    var complementares = config["rotasComplementares"] as JObject;
                    if (complementares != null)
                    {
                        foreach (var p in complementares.Properties()) { _rotasComplementares[p.Name.Trim()] = Texto(p.Value, string.Empty).Trim(); }
                    }
                    _comprotAnos = Math.Min(20, Math.Max(1, (int?)config["comprotAnos"] ?? _comprotAnos));
                    var manuais = config["rotasConsultasManuais"] as JObject;
                    if (manuais != null)
                    {
                        foreach (var p in manuais.Properties()) { _rotasConsultasManuais[p.Name.Trim()] = Texto(p.Value, string.Empty).Trim(); }
                    }
                    _clicksignModelo = Texto(config["clicksignModelo"], string.Empty).Trim();
                    _iaConferencia = (bool?)config["iaConferenciaDocumentos"] == true;
                    _iaModelo = Texto(config["iaConferenciaModelo"], _iaModelo).Trim();
                    _iaEsforco = SugestaoDocumentoIa.Esforco(Texto(config["iaConferenciaEsforco"], _iaEsforco));
                }
                catch (JsonException)
                {
                    // Mantém os padrões.
                }
            }
        }

        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var tracing = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            var fabrica = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var sistema = fabrica.CreateOrganizationService(null);

            var json = context.InputParameters.Contains("PayloadJson")
                ? context.InputParameters["PayloadJson"] as string
                : null;

            JObject payload;
            try
            {
                payload = JObject.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
            }
            catch (JsonException)
            {
                throw new InvalidPluginExecutionException("PayloadJson inválido.");
            }

            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;

            var acao = Texto(payload["acao"], string.Empty).ToLowerInvariant();
            foreach (var linha in _configuracao.LinhasTrace()) { tracing?.Trace(linha); }
            var usuario = NomeUsuario(sistema, context.InitiatingUserId);
            var prazo = DateTime.UtcNow.AddSeconds(SegundosPorChamada);
            // Um limitador por execução (nunca campo do plugin: a instância é reaproveitada).
            var limite = new LimiteTransparencia(_transparenciaMaxPorMinuto);
            JObject resultado;

            switch (acao)
            {
                case "previa":
                    resultado = Previa(sistema, tracing, Texto(payload["cnpj"], string.Empty));
                    break;

                case "consultar":
                    Guid id;
                    if (!Guid.TryParse(Texto(payload["fornecedorId"], string.Empty), out id))
                    {
                        throw new InvalidPluginExecutionException("fornecedorId inválido.");
                    }
                    resultado = Consultar(sistema, tracing, id, LerConsultas(payload), usuario, prazo, limite);
                    break;

                case "lote":
                    var consultasLote = LerConsultas(payload);
                    if (consultasLote.Any(ConsultasComplementares.EhComplementar))
                    {
                        if (consultasLote.Any(c => !ConsultasComplementares.EhComplementar(c)))
                        {
                            throw new InvalidPluginExecutionException("No lote, peça as consultas complementares (\"complementares\") separadamente.");
                        }
                        resultado = LoteComplementares(sistema, tracing, consultasLote, (int?)payload["limite"], usuario, prazo, limite);
                        break;
                    }
                    if (consultasLote.Any(EhCertidao) && consultasLote.Any(c => !EhCertidao(c)))
                    {
                        throw new InvalidPluginExecutionException("No lote, peça certidões separadamente de \"cnpj\"/\"sancoes\".");
                    }
                    resultado = consultasLote.Any(EhCertidao)
                        ? LoteCertidoes(sistema, tracing, consultasLote, (int?)payload["limite"], usuario, prazo, limite)
                        : Lote(sistema, tracing, consultasLote, (int?)payload["limite"], usuario, prazo, limite);
                    break;

                case "receberficha":
                    resultado = ReceberFicha(sistema, tracing, payload["ficha"] as JObject, usuario);
                    break;

                case "localizarprotocolo":
                    resultado = LocalizarProtocolo(sistema, Texto(payload["protocolo"], Texto(payload["assunto"], string.Empty)));
                    break;

                case "receberdocumentos":
                    resultado = ReceberDocumentos(sistema, payload, usuario);
                    break;

                case "receberfichaassinada":
                    resultado = ReceberFichaAssinada(sistema, payload, usuario);
                    break;

                case "enviarfichaassinatura":
                    resultado = EnviarFichaAssinatura(sistema, tracing, payload, usuario);
                    break;

                case "estadoiaconferencia":
                    resultado = new JObject { ["ativo"] = _iaConferencia };
                    break;

                case "sugerirdocumentoia":
                    resultado = SugerirDocumentoIa(sistema, tracing, payload, context.InitiatingUserId);
                    break;

                case "consultamanual":
                    resultado = ConsultaManual(sistema, tracing, payload, context.InitiatingUserId, usuario, prazo);
                    break;

                default:
                    throw new InvalidPluginExecutionException(
                        "acao deve ser \"previa\", \"consultar\", \"lote\", \"receberFicha\", \"localizarProtocolo\", \"receberDocumentos\", \"receberFichaAssinada\", \"enviarFichaAssinatura\", \"estadoIaConferencia\", \"sugerirDocumentoIa\" ou \"consultaManual\".");
            }

            if (_configuracao.Invalida && ConfiguracaoNaoSegura.AcaoDoPortal(acao))
            {
                ConfiguracaoNaoSegura.AnexarAviso(resultado, ConfiguracaoNaoSegura.AvisoInvalida);
            }

            context.OutputParameters["ResultadoJson"] = resultado.ToString(Formatting.None);
        }

        // ------------------------------------------------------------
        // Ações
        // ------------------------------------------------------------

        private JObject Previa(IOrganizationService sistema, ITracingService tracing, string cnpjInformado)
        {
            var cnpj = NormalizarCnpj(cnpjInformado);
            if (!CnpjValido(cnpj))
            {
                throw new InvalidPluginExecutionException("CNPJ inválido.");
            }

            var resultado = new JObject();

            var consulta = new QueryExpression(TabelaFornecedor)
            {
                ColumnSet = new ColumnSet("dgt_name", "dgt_ativo"),
                TopCount = 1
            };
            consulta.Criteria.AddCondition("dgt_cnpj", ConditionOperator.Equal, cnpj);
            var existente = sistema.RetrieveMultiple(consulta).Entities.FirstOrDefault();

            if (existente != null)
            {
                resultado["existente"] = new JObject
                {
                    ["id"] = existente.Id.ToString(),
                    ["razaoSocial"] = existente.GetAttributeValue<string>("dgt_name") ?? string.Empty,
                    ["ativo"] = existente.GetAttributeValue<bool?>("dgt_ativo") != false
                };
                return resultado;
            }

            if (_chaveCnpja.Length == 0)
            {
                resultado["aviso"] = "Consulta ao CNPJá não configurada: preencha os dados manualmente.";
                return resultado;
            }

            JObject office;
            string erro;
            if (!ConsultarCnpja(tracing, cnpj, out office, out erro))
            {
                resultado["aviso"] = erro;
                return resultado;
            }

            resultado["dados"] = DadosReceita(office);
            return resultado;
        }

        private JObject Consultar(IOrganizationService sistema, ITracingService tracing, Guid id, string[] consultas, string usuario, DateTime prazo, LimiteTransparencia limite, bool emLote = false)
        {
            var fornecedor = sistema.Retrieve(TabelaFornecedor, id,
                new ColumnSet("dgt_cnpj", "dgt_name", "dgt_nomefantasia", "dgt_uf", "dgt_cidade", "dgt_endereco", "dgt_inscricaoestadual", "dgt_inscricaomunicipal", "dgt_status", "dgt_ativo"));

            // Suspenso ou inativo não recebe consulta paga (Receita, sanções, certidões).
            if (fornecedor.GetAttributeValue<bool?>("dgt_ativo") == false || fornecedor.GetAttributeValue<string>("dgt_status") == "Suspenso")
            {
                throw new InvalidPluginExecutionException("Fornecedor suspenso ou inativo: reative o cadastro antes de consultar.");
            }

            var cnpj = NormalizarCnpj(fornecedor.GetAttributeValue<string>("dgt_cnpj"));
            if (!CnpjValido(cnpj))
            {
                throw new InvalidPluginExecutionException("O fornecedor não tem CNPJ válido no cadastro.");
            }

            var resultado = new JObject();
            var atualizacao = new Entity(TabelaFornecedor, id);

            if (consultas.Contains("cnpj"))
            {
                resultado["cnpj"] = ExecutarCnpj(sistema, tracing, fornecedor, cnpj, atualizacao, usuario);
            }

            if (consultas.Contains("sancoes"))
            {
                var ceis = ExecutarSancao(sistema, tracing, id, cnpj, "CEIS", "ceis", "codigoSancionado", usuario, prazo, limite);
                var cnep = ExecutarSancao(sistema, tracing, id, cnpj, "CNEP", "cnep", "codigoSancionado", usuario, prazo, limite);
                var cepim = ExecutarSancao(sistema, tracing, id, cnpj, "CEPIM", "cepim", "cnpjSancionado", usuario, prazo, limite);
                var leniencia = ExecutarSancao(sistema, tracing, id, cnpj, "LENIENCIA", "acordos-leniencia", "cnpjSancionado", usuario, prazo, limite);
                resultado["ceis"] = ceis;
                resultado["cnep"] = cnep;
                resultado["cepim"] = cepim;
                resultado["leniencia"] = leniencia;

                // Leniência é ACORDO (informação para análise), não sanção:
                // aparece na aba Consultas, mas não muda o resultado.
                // Cadastro pendente (limite/tempo): sem resultado e sem data,
                // para o fornecedor entrar no lote seguinte.
                var situacao = LimiteTransparencia.SituacaoSancoes(
                    (int)ceis["vigentes"] > 0 || (int)cnep["vigentes"] > 0 || (int)cepim["vigentes"] > 0,
                    !(bool)ceis["ok"] || !(bool)cnep["ok"] || !(bool)cepim["ok"] || !(bool)leniencia["ok"],
                    new[] { ceis, cnep, cepim, leniencia }.Any(c => (bool?)c["pendente"] == true));

                if (situacao == null)
                {
                    resultado["resultadoSancoes"] = "Não consultado";
                    resultado["sancoesPendentes"] = true;
                    resultado["mensagemSancoes"] = limite.Mensagem;
                }
                else
                {
                    resultado["resultadoSancoes"] = situacao;
                    atualizacao["dgt_resultadosancoes"] = situacao;
                    atualizacao["dgt_ultimaconsultasancoes"] = DateTime.UtcNow;
                }
            }

            var pedidas = Certidoes.Where(c => consultas.Contains(c.Codigo)).ToList();
            if (pedidas.Count > 0)
            {
                var certidoes = new JObject();
                foreach (var certidao in pedidas)
                {
                    // Cada certidão precisa de tempo para a fonte responder.
                    if ((prazo - DateTime.UtcNow).TotalSeconds < 25)
                    {
                        certidoes[certidao.Codigo] = new JObject
                        {
                            ["ok"] = false,
                            ["pulada"] = true,
                            ["mensagem"] = "Não executada: o tempo desta chamada acabou. Consulte de novo."
                        };
                        continue;
                    }
                    certidoes[certidao.Codigo] = ExecutarCertidao(sistema, tracing, fornecedor, cnpj, certidao, usuario, prazo, emLote);
                }
                resultado["certidoes"] = certidoes;
                atualizacao["dgt_ultimaconsultacertidoes"] = DateTime.UtcNow;
                ResumirCertidoes(sistema, id, atualizacao);
                resultado["resultadoCertidoes"] = (string)atualizacao["dgt_resultadocertidoes"];
            }

            var complementares = ConsultasComplementares.Todas.Where(c => consultas.Contains(c.Codigo)).ToList();
            if (complementares.Count > 0)
            {
                var itens = new JObject();
                foreach (var complementar in complementares)
                {
                    if ((prazo - DateTime.UtcNow).TotalSeconds < 25)
                    {
                        itens[complementar.Codigo] = new JObject { ["ok"] = false, ["pulada"] = true, ["mensagem"] = "Não executada: o tempo desta chamada acabou. Consulte de novo." };
                        continue;
                    }
                    itens[complementar.Codigo] = ExecutarComplementar(sistema, tracing, fornecedor, cnpj, complementar, usuario, prazo, emLote);
                }
                resultado["complementares"] = itens;
            }

            if (atualizacao.Attributes.Count > 0)
            {
                sistema.Update(atualizacao);
            }

            return resultado;
        }

        private JObject Lote(IOrganizationService sistema, ITracingService tracing, string[] consultas, int? limiteInformado, string usuario, DateTime prazo, LimiteTransparencia limiteTransparencia)
        {
            var limite = Math.Min(_limiteLote, Math.Max(1, limiteInformado ?? _limiteLote));
            var campoData = consultas.Contains("sancoes") ? "dgt_ultimaconsultasancoes" : "dgt_ultimaconsultacnpj";
            var corte = DateTime.UtcNow.AddDays(-_diasEntreConsultas);

            var consulta = new QueryExpression(TabelaFornecedor)
            {
                ColumnSet = new ColumnSet(false),
                TopCount = limite
            };
            consulta.Criteria.AddCondition("dgt_ativo", ConditionOperator.Equal, true);
            consulta.Criteria.AddCondition("dgt_status", ConditionOperator.NotIn, "Suspenso", "Descredenciado", "Reprovado");
            var filtroData = new FilterExpression(LogicalOperator.Or);
            filtroData.AddCondition(campoData, ConditionOperator.Null);
            filtroData.AddCondition(campoData, ConditionOperator.LessThan, corte);
            consulta.Criteria.AddFilter(filtroData);
            consulta.AddOrder(campoData, OrderType.Ascending);

            var ids = sistema.RetrieveMultiple(consulta).Entities.Select(e => e.Id).ToList();

            var sancoes = consultas.Contains("sancoes");
            int processados = 0, comRegistro = 0, erros = 0, pendentes = 0;
            var naoIniciados = new List<Guid>();
            foreach (var id in ids)
            {
                // Limite do Portal (429) ou tempo esgotado: o restante fica para o próximo lote.
                if (sancoes && limiteTransparencia.Interrompido)
                {
                    naoIniciados.Add(id);
                    continue;
                }
                try
                {
                    var r = Consultar(sistema, tracing, id, consultas, usuario, prazo, limiteTransparencia);
                    if ((bool?)r["sancoesPendentes"] == true)
                    {
                        pendentes++;
                        continue;
                    }
                    processados++;
                    var situacao = (string)r["resultadoSancoes"] ?? string.Empty;
                    if (situacao == "Com registro") { comRegistro++; }
                    if (situacao == "Erro na consulta") { erros++; }
                }
                catch (Exception ex)
                {
                    processados++;
                    erros++;
                    tracing.Trace("Lote: fornecedor {0} não consultado: {1}", id, ex.Message);
                }
            }

            pendentes += naoIniciados.Count;

            // 429: quem nem começou também fica registrado como "Não consultado"
            // (sem resultado e sem data). Só enquanto houver tempo; quem ficar
            // sem a linha entra no próximo lote do mesmo jeito.
            if (limiteTransparencia.Interrupcao == LimiteTransparencia.Motivo.LimiteAtingido)
            {
                foreach (var id in naoIniciados)
                {
                    if (DateTime.UtcNow >= prazo)
                    {
                        tracing.Trace("Lote: sem tempo para registrar os pendentes restantes.");
                        break;
                    }
                    RegistrarSancoesPendentes(sistema, id, LimiteTransparencia.MensagemLimite, usuario);
                }
            }

            return new JObject
            {
                ["processados"] = processados,
                ["comRegistro"] = comRegistro,
                ["erros"] = erros,
                ["pendentes"] = pendentes,
                ["limiteAtingido"] = limiteTransparencia.Interrupcao == LimiteTransparencia.Motivo.LimiteAtingido,
                ["tempoEsgotado"] = limiteTransparencia.Interrupcao == LimiteTransparencia.Motivo.SemTempo,
                ["haMais"] = ids.Count >= limite || pendentes > 0
            };
        }

        private static readonly string[] CadastrosSancao = { "CEIS", "CNEP", "CEPIM", "LENIENCIA" };

        private static void RegistrarSancoesPendentes(IOrganizationService sistema, Guid fornecedorId, string mensagem, string usuario)
        {
            foreach (var cadastro in CadastrosSancao)
            {
                RegistrarConsulta(sistema, fornecedorId, cadastro, "Não consultado", mensagem, "Portal da Transparência", usuario);
            }
        }

        // ------------------------------------------------------------
        // CNPJá
        // ------------------------------------------------------------

        private JObject ExecutarCnpj(IOrganizationService sistema, ITracingService tracing, Entity fornecedor, string cnpj, Entity atualizacao, string usuario)
        {
            if (_chaveCnpja.Length == 0)
            {
                RegistrarConsulta(sistema, fornecedor.Id, "CNPJ", "Não configurada", "Chave do CNPJá ausente na Configuração segura do passo.", "CNPJá", usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = "Consulta ao CNPJá não configurada." };
            }

            JObject office;
            string erro;
            if (!ConsultarCnpja(tracing, cnpj, out office, out erro))
            {
                RegistrarConsulta(sistema, fornecedor.Id, "CNPJ", "Erro", erro, "CNPJá", usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = erro };
            }

            var dados = DadosReceita(office);
            var situacao = (string)dados["situacaoCadastral"] ?? string.Empty;

            atualizacao["dgt_situacaocadastral"] = Limitar(situacao, 60);
            atualizacao["dgt_naturezajuridica"] = Limitar((string)dados["naturezaJuridica"], 200);
            atualizacao["dgt_porte"] = Limitar((string)dados["porte"], 100);
            atualizacao["dgt_cnaeprincipal"] = Limitar((string)dados["cnaePrincipal"], 300);
            atualizacao["dgt_ultimaconsultacnpj"] = DateTime.UtcNow;

            var dataSituacao = DataIso((string)dados["dataSituacao"]);
            if (dataSituacao.HasValue) { atualizacao["dgt_datasituacao"] = dataSituacao.Value; }
            var abertura = DataIso((string)dados["dataAbertura"]);
            if (abertura.HasValue) { atualizacao["dgt_dataabertura"] = abertura.Value; }

            // Cadastro vindo da ficha sem razão social: assume a da Receita.
            var nomeAtual = fornecedor.GetAttributeValue<string>("dgt_name") ?? string.Empty;
            if (string.IsNullOrWhiteSpace(nomeAtual) || nomeAtual == "(razão social pendente)")
            {
                atualizacao["dgt_name"] = Limitar((string)dados["razaoSocial"], 200);
                fornecedor["dgt_name"] = atualizacao["dgt_name"];
            }
            if (string.IsNullOrWhiteSpace(fornecedor.GetAttributeValue<string>("dgt_nomefantasia")))
            {
                atualizacao["dgt_nomefantasia"] = Limitar((string)dados["nomeFantasia"], 200);
            }

            // Endereço: só preenche o que está vazio (a equipe pode ter
            // ajustado à mão; a diferença vai para o resumo).
            if (string.IsNullOrWhiteSpace(fornecedor.GetAttributeValue<string>("dgt_uf"))) { atualizacao["dgt_uf"] = Limitar((string)dados["uf"], 2); }
            if (string.IsNullOrWhiteSpace(fornecedor.GetAttributeValue<string>("dgt_cidade"))) { atualizacao["dgt_cidade"] = Limitar((string)dados["cidade"], 120); }
            if (string.IsNullOrWhiteSpace(fornecedor.GetAttributeValue<string>("dgt_endereco"))) { atualizacao["dgt_endereco"] = Limitar((string)dados["endereco"], 400); }

            var resumo = new StringBuilder();
            resumo.AppendLine($"Situação cadastral: {situacao}" + (string.IsNullOrEmpty((string)dados["dataSituacao"]) ? string.Empty : $" desde {(string)dados["dataSituacao"]}"));
            resumo.AppendLine($"Razão social na Receita: {(string)dados["razaoSocial"]}");
            if (!string.Equals(Normalizar((string)dados["razaoSocial"]), Normalizar(fornecedor.GetAttributeValue<string>("dgt_name")), StringComparison.Ordinal))
            {
                resumo.AppendLine("ATENÇÃO: a razão social cadastrada é diferente da Receita. Confira e atualize o cadastro.");
            }
            resumo.AppendLine($"Atividade principal: {(string)dados["cnaePrincipal"]}");
            resumo.AppendLine($"Natureza jurídica: {(string)dados["naturezaJuridica"]} · Porte: {(string)dados["porte"]}");

            // Poderes de quem assina: o representante legal da ficha (item 8) consta
            // no QSA da Receita? Só o RESULTADO é gravado (dgt_representanteqsa);
            // os nomes do QSA não são gravados nem vão para o resumo.
            try
            {
                if (ColunaExiste(sistema, TabelaFornecedor, "dgt_representanteqsa"))
                {
                    var atual = sistema.Retrieve(TabelaFornecedor, fornecedor.Id, new ColumnSet("dgt_declaracoes", "dgt_representanteqsa"));
                    var dec = FichaFornecedorClicksign.LerDeclaracoes(atual.GetAttributeValue<string>("dgt_declaracoes"));
                    var representante = dec["representante"]?.Type == JTokenType.String ? (string)dec["representante"] : string.Empty;
                    var qsa = FichaFornecedorClicksign.RepresentanteNoQsa(representante, FichaFornecedorClicksign.NomesDoQsa(office));
                    // "Conferido" foi marcado pelo analista: não sobrescreve.
                    var conferido = string.Equals((atual.GetAttributeValue<string>("dgt_representanteqsa") ?? string.Empty).Trim(), FichaFornecedorClicksign.QsaConferido, StringComparison.Ordinal);
                    if (conferido) { qsa = FichaFornecedorClicksign.QsaConferido; }
                    else { atualizacao["dgt_representanteqsa"] = qsa; }
                    if (qsa == FichaFornecedorClicksign.QsaConsta) { resumo.AppendLine("Representante legal da ficha: consta no QSA da Receita."); }
                    else if (qsa == FichaFornecedorClicksign.QsaConferido) { resumo.AppendLine("Representante legal da ficha: poderes conferidos por Suprimentos."); }
                    else if (qsa == FichaFornecedorClicksign.QsaConferir) { resumo.AppendLine("ATENÇÃO: o nome do representante legal é parecido, mas não igual, a um nome do QSA da Receita: conferir os poderes no contrato social."); }
                    else if (qsa == FichaFornecedorClicksign.QsaNaoConsta) { resumo.AppendLine("ATENÇÃO: o representante legal da ficha não consta no QSA da Receita: exigir procuração."); }
                    else if (qsa == FichaFornecedorClicksign.QsaSemDados) { resumo.AppendLine("A Receita não devolveu o QSA: confira os poderes do representante pelo contrato social."); }
                }
            }
            catch (Exception ex)
            {
                tracing.Trace("CNPJ: comparação com o QSA não concluída: {0}", ex.Message);
            }

            var ativa = situacao.Equals("Ativa", StringComparison.OrdinalIgnoreCase);
            RegistrarConsulta(sistema, fornecedor.Id, "CNPJ", ativa ? "Ativa" : $"Situação: {situacao}", resumo.ToString(), "CNPJá (Receita Federal)", usuario);

            return new JObject
            {
                ["ok"] = true,
                ["mensagem"] = ativa ? "CNPJ ativo na Receita." : $"Atenção: situação cadastral \"{situacao}\"."
            };
        }

        private bool ConsultarCnpja(ITracingService tracing, string cnpj, out JObject office, out string erro)
        {
            office = null;
            erro = string.Empty;

            var url = $"{_urlCnpja}/office/{cnpj}" + (_parametrosCnpja.Length > 0 ? "?" + _parametrosCnpja : string.Empty);

            using (var requisicao = new HttpRequestMessage(HttpMethod.Get, url))
            {
                requisicao.Headers.TryAddWithoutValidation("Authorization", _chaveCnpja);
                requisicao.Headers.TryAddWithoutValidation("Accept", "application/json");

                HttpResponseMessage resposta;
                string conteudo;
                try
                {
                    resposta = Http.SendAsync(requisicao).GetAwaiter().GetResult();
                    conteudo = resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                }
                catch (Exception ex)
                {
                    tracing.Trace("CNPJá: falha de rede: {0}", ex.Message);
                    erro = "Não foi possível falar com o CNPJá agora. Tente de novo em instantes.";
                    return false;
                }

                var codigo = (int)resposta.StatusCode;
                if (!resposta.IsSuccessStatusCode)
                {
                    tracing.Trace("CNPJá respondeu {0}.", codigo);
                    erro = codigo == 401 || codigo == 403
                        ? "O CNPJá recusou a chave configurada no plugin (verifique a Configuração segura)."
                        : codigo == 404
                            ? "CNPJ não encontrado na base da Receita."
                            : codigo == 429
                                ? "Limite ou créditos do CNPJá esgotados. Tente mais tarde."
                                : $"O CNPJá respondeu com erro ({codigo}).";
                    return false;
                }

                try
                {
                    office = JObject.Parse(conteudo);
                    return true;
                }
                catch (JsonException)
                {
                    erro = "Resposta do CNPJá em formato inesperado.";
                    return false;
                }
            }
        }

        // Só dados da empresa (sem sócios, telefones e e-mails).
        private static JObject DadosReceita(JObject office)
        {
            var empresa = office["company"] as JObject ?? new JObject();
            var endereco = office["address"] as JObject ?? new JObject();
            var atividade = office["mainActivity"] as JObject;

            var partes = new List<string>();
            var rua = Juntar(" ", Texto(endereco["street"], string.Empty), Texto(endereco["number"], string.Empty));
            if (rua.Length > 0) { partes.Add(rua); }
            var complemento = Texto(endereco["details"], string.Empty);
            if (complemento.Length > 0) { partes.Add(complemento); }
            var bairro = Texto(endereco["district"], string.Empty);
            if (bairro.Length > 0) { partes.Add(bairro); }
            var cep = Texto(endereco["zip"], string.Empty);
            if (cep.Length > 0) { partes.Add("CEP " + cep); }

            return new JObject
            {
                ["razaoSocial"] = Mascarar(Texto(empresa["name"], string.Empty)),
                ["nomeFantasia"] = Mascarar(Texto(office["alias"], string.Empty)),
                ["situacaoCadastral"] = Texto(office["status"]?["text"], string.Empty),
                ["dataSituacao"] = Texto(office["statusDate"], string.Empty),
                ["dataAbertura"] = Texto(office["founded"], string.Empty),
                ["naturezaJuridica"] = Texto(empresa["nature"]?["text"], string.Empty),
                ["porte"] = Texto(empresa["size"]?["text"], string.Empty),
                ["cnaePrincipal"] = atividade == null ? string.Empty : Juntar(" - ", Texto(atividade["id"], string.Empty), Texto(atividade["text"], string.Empty)),
                ["uf"] = Texto(endereco["state"], string.Empty),
                ["cidade"] = Texto(endereco["city"], string.Empty),
                ["endereco"] = Mascarar(string.Join(" · ", partes))
            };
        }

        // ------------------------------------------------------------
        // Portal da Transparência (CEIS / CNEP / CEPIM / leniência)
        // CEIS e CNEP filtram por codigoSancionado; CEPIM e leniência,
        // por cnpjSancionado. Leniência é acordo, não sanção: só informa.
        // ------------------------------------------------------------

        private JObject ExecutarSancao(IOrganizationService sistema, ITracingService tracing, Guid fornecedorId, string cnpj, string cadastro, string rota, string parametro, string usuario, DateTime prazo, LimiteTransparencia limite)
        {
            if (_chaveTransparencia.Length == 0)
            {
                RegistrarConsulta(sistema, fornecedorId, cadastro, "Não configurada", "Chave da API do Portal da Transparência ausente na Configuração segura do passo.", "Portal da Transparência", usuario);
                return new JObject { ["ok"] = false, ["registros"] = 0, ["vigentes"] = 0, ["mensagem"] = "Consulta não configurada." };
            }

            var registros = new JArray();
            var erro = string.Empty;
            var pendente = false;

            for (var pagina = 1; pagina <= 5; pagina++)
            {
                // Intervalo mínimo entre chamadas, 429 anterior e tempo da execução
                // (reserva o timeout de uma chamada).
                if (!limite.AguardarVez(prazo - DateTime.UtcNow, Http.Timeout))
                {
                    pendente = true;
                    break;
                }

                var url = $"{_urlTransparencia}/{rota}?{parametro}={Uri.EscapeDataString(cnpj)}&pagina={pagina}";

                using (var requisicao = new HttpRequestMessage(HttpMethod.Get, url))
                {
                    requisicao.Headers.TryAddWithoutValidation("chave-api-dados", _chaveTransparencia);
                    requisicao.Headers.TryAddWithoutValidation("Accept", "application/json");

                    HttpResponseMessage resposta;
                    string conteudo;
                    try
                    {
                        resposta = Http.SendAsync(requisicao).GetAwaiter().GetResult();
                        conteudo = resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                    }
                    catch (Exception ex)
                    {
                        tracing.Trace("{0}: falha de rede: {1}", cadastro, ex.Message);
                        erro = "Não foi possível falar com o Portal da Transparência agora.";
                        break;
                    }

                    var codigo = (int)resposta.StatusCode;
                    if (codigo == 429)
                    {
                        // Para TODAS as chamadas restantes ao Portal nesta execução.
                        tracing.Trace("{0} respondeu 429: limite do Portal atingido; restante fica para o próximo lote.", cadastro);
                        limite.LimiteAtingido();
                        pendente = true;
                        break;
                    }
                    if (!resposta.IsSuccessStatusCode)
                    {
                        tracing.Trace("{0} respondeu {1}.", cadastro, codigo);
                        erro = codigo == 401 || codigo == 403
                            ? "O Portal da Transparência recusou a chave configurada no plugin."
                            : codigo == 405 || conteudo.TrimStart().StartsWith("<", StringComparison.Ordinal)
                                ? "O Portal da Transparência bloqueou a chamada (verificação de segurança do site). Tente mais tarde."
                                : $"O Portal da Transparência respondeu com erro ({codigo}).";
                        break;
                    }

                    JArray lista;
                    try
                    {
                        lista = JArray.Parse(conteudo);
                    }
                    catch (JsonException)
                    {
                        erro = "Resposta do Portal da Transparência em formato inesperado.";
                        break;
                    }

                    foreach (var item in lista)
                    {
                        registros.Add(item);
                    }

                    if (lista.Count == 0 || lista.Count < 15)
                    {
                        break;
                    }
                }
            }

            // Pendente (429 ou tempo): descarta páginas parciais; sem resultado.
            if (pendente)
            {
                RegistrarConsulta(sistema, fornecedorId, cadastro, "Não consultado", limite.Mensagem, "Portal da Transparência", usuario);
                return new JObject { ["ok"] = false, ["pendente"] = true, ["registros"] = 0, ["vigentes"] = 0, ["mensagem"] = limite.Mensagem };
            }

            if (erro.Length > 0 && registros.Count == 0)
            {
                RegistrarConsulta(sistema, fornecedorId, cadastro, "Erro", erro, "Portal da Transparência", usuario);
                return new JObject { ["ok"] = false, ["registros"] = 0, ["vigentes"] = 0, ["mensagem"] = erro };
            }

            var hoje = DateTime.UtcNow.AddHours(-3).Date;
            var vigentes = 0;
            var resumo = new StringBuilder();

            foreach (var item in registros.OfType<JObject>())
            {
                if (cadastro == "CEPIM")
                {
                    // Cadastro de entidades IMPEDIDAS: estar na lista é o impedimento.
                    vigentes++;
                    resumo.AppendLine(Mascarar(
                        $"[IMPEDIDA] {Texto(item["motivo"], "motivo não informado")} — {Texto(item["orgaoSuperior"]?["nome"], "órgão não informado")}" +
                        $" — convênio {Texto(item["convenio"]?["numero"], Texto(item["convenio"]?["codigo"], "não informado"))}" +
                        $" — referência {Texto(item["dataReferencia"], "?")}"));
                    continue;
                }

                if (cadastro == "LENIENCIA")
                {
                    var fimAcordo = DataBr(Texto(item["dataFimAcordo"], string.Empty));
                    var emVigor = !fimAcordo.HasValue || fimAcordo.Value >= hoje;
                    if (emVigor) { vigentes++; }
                    resumo.AppendLine(Mascarar(
                        $"[ACORDO {(emVigor ? "EM VIGOR" : "encerrado")}] {Texto(item["situacaoAcordo"], "situação não informada")}" +
                        $" — {Texto(item["orgaoResponsavel"], "órgão não informado")}" +
                        $" — {Texto(item["dataInicioAcordo"], "?")} a {Texto(item["dataFimAcordo"], "sem data de fim")}"));
                    continue;
                }

                var fim = DataBr(Texto(item["dataFimSancao"], string.Empty));
                var vigente = !fim.HasValue || fim.Value >= hoje;
                if (vigente) { vigentes++; }

                var tipo = Texto(item["tipoSancao"]?["descricaoResumida"], Texto(item["tipoSancao"]?["descricaoPortal"], "Sanção"));
                var orgao = Texto(item["orgaoSancionador"]?["nome"], "órgão não informado");
                var uf = Texto(item["orgaoSancionador"]?["siglaUf"], string.Empty);
                var inicio = Texto(item["dataInicioSancao"], "?");
                var termino = Texto(item["dataFimSancao"], string.Empty);

                resumo.AppendLine(Mascarar(
                    $"{(vigente ? "[VIGENTE]" : "[encerrada]")} {tipo} — {orgao}{(uf.Length > 0 ? "/" + uf : string.Empty)} — {inicio} a {(termino.Length > 0 ? termino : "sem data de fim")}"));
            }

            string resultado;
            if (registros.Count == 0)
            {
                resultado = "Nada consta";
                resumo.AppendLine($"Nenhum registro {(cadastro == "LENIENCIA" ? "de acordo de leniência" : "no " + cadastro)} para o CNPJ consultado.");
            }
            else
            {
                resultado = cadastro == "LENIENCIA"
                    ? (vigentes > 0 ? $"Acordo de leniência ({vigentes} em vigor)" : "Somente acordos encerrados")
                    : cadastro == "CEPIM"
                        ? $"Com registro ({vigentes} impedimento{(vigentes > 1 ? "s" : string.Empty)})"
                        : vigentes > 0 ? $"Com registro ({vigentes} vigente{(vigentes > 1 ? "s" : string.Empty)})" : "Somente sanções encerradas";
            }

            if (erro.Length > 0)
            {
                resumo.AppendLine($"Consulta incompleta: {erro}");
            }

            RegistrarConsulta(sistema, fornecedorId, cadastro, resultado, resumo.ToString(), "Portal da Transparência (CGU)", usuario);

            return new JObject
            {
                ["ok"] = erro.Length == 0,
                ["registros"] = registros.Count,
                ["vigentes"] = vigentes,
                ["mensagem"] = resultado
            };
        }

        // ------------------------------------------------------------
        // Certidões (Infosimples)
        // ------------------------------------------------------------

        private JObject LoteCertidoes(IOrganizationService sistema, ITracingService tracing, string[] consultas, int? limiteInformado, string usuario, DateTime prazo, LimiteTransparencia limiteTransparencia)
        {
            var limite = Math.Min(_limiteLote, Math.Max(1, limiteInformado ?? _limiteLote));
            var corte = HojeBrasilia().AddDays(_diasRenovacaoCertidoes);
            var pedidas = Certidoes.Where(c => consultas.Contains(c.Codigo)).ToList();

            var consulta = new QueryExpression(TabelaFornecedor)
            {
                ColumnSet = new ColumnSet(false),
                TopCount = limite
            };
            consulta.Criteria.AddCondition("dgt_ativo", ConditionOperator.Equal, true);
            consulta.Criteria.AddCondition("dgt_status", ConditionOperator.NotIn, "Suspenso", "Descredenciado", "Reprovado");
            var filtroVencimento = new FilterExpression(LogicalOperator.Or);
            filtroVencimento.AddCondition("dgt_vencimentocertidoes", ConditionOperator.Null);
            filtroVencimento.AddCondition("dgt_vencimentocertidoes", ConditionOperator.LessEqual, corte);
            consulta.Criteria.AddFilter(filtroVencimento);
            // Quem já foi tentado nas últimas 20 h fica para o dia seguinte.
            var filtroUltima = new FilterExpression(LogicalOperator.Or);
            filtroUltima.AddCondition("dgt_ultimaconsultacertidoes", ConditionOperator.Null);
            filtroUltima.AddCondition("dgt_ultimaconsultacertidoes", ConditionOperator.LessThan, DateTime.UtcNow.AddHours(-20));
            consulta.Criteria.AddFilter(filtroUltima);
            consulta.AddOrder("dgt_vencimentocertidoes", OrderType.Ascending);

            var ids = sistema.RetrieveMultiple(consulta).Entities.Select(e => e.Id).ToList();
            var tipos = TiposAutomaticos(sistema);

            int processados = 0, regulares = 0, irregulares = 0, erros = 0;
            var haMais = ids.Count >= limite;

            foreach (var id in ids)
            {
                if ((prazo - DateTime.UtcNow).TotalSeconds < 30)
                {
                    haMais = true;
                    break;
                }

                // Só as certidões ligadas a um tipo de documento e que faltam ou vencem logo.
                var vencimentos = VencimentosVigentes(sistema, id, tipos.Values);
                var renovar = pedidas
                    .Where(c => tipos.ContainsKey(c.Codigo))
                    .Where(c =>
                    {
                        DateTime? venc;
                        return !vencimentos.TryGetValue(tipos[c.Codigo], out venc) || !venc.HasValue || venc.Value <= corte;
                    })
                    .Select(c => c.Codigo)
                    .ToArray();

                try
                {
                    if (renovar.Length == 0)
                    {
                        var marcar = new Entity(TabelaFornecedor, id) { ["dgt_ultimaconsultacertidoes"] = DateTime.UtcNow };
                        ResumirCertidoes(sistema, id, marcar);
                        sistema.Update(marcar);
                        continue;
                    }

                    processados++;
                    var r = Consultar(sistema, tracing, id, renovar, usuario, prazo, limiteTransparencia, true);
                    foreach (var item in ((JObject)r["certidoes"]).Properties().Select(p => (JObject)p.Value))
                    {
                        if ((bool?)item["pulada"] == true) { haMais = true; }
                        else if ((bool?)item["regular"] == true) { regulares++; }
                        else if ((bool?)item["regular"] == false) { irregulares++; }
                        else if ((bool?)item["ok"] != true && (bool?)item["semCobertura"] != true && (bool?)item["parado611"] != true) { erros++; }
                    }
                }
                catch (Exception ex)
                {
                    erros++;
                    tracing.Trace("Lote de certidões: fornecedor {0} não consultado: {1}", id, ex.Message);
                }
            }

            return new JObject
            {
                ["processados"] = processados,
                ["regulares"] = regulares,
                ["irregulares"] = irregulares,
                ["erros"] = erros,
                ["haMais"] = haMais
            };
        }

        private JObject ExecutarCertidao(IOrganizationService sistema, ITracingService tracing, Entity fornecedor, string cnpj, Certidao certidao, string usuario, DateTime prazo, bool emLote = false)
        {
            const string Fonte = "Infosimples";

            // 611 ("dados incompletos") é cobrado: depois de N seguidos nesta
            // certidão, o lote não tenta mais (a consulta manual tenta sempre).
            if (emLote)
            {
                var ultimas = new QueryExpression(TabelaConsulta) { ColumnSet = new ColumnSet("dgt_resultado", "dgt_resumo"), TopCount = FichaFornecedorClicksign.Max611Seguidos };
                ultimas.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedor.Id);
                ultimas.Criteria.AddCondition("dgt_tipo", ConditionOperator.Equal, certidao.Tipo);
                ultimas.AddOrder("createdon", OrderType.Descending);
                var historico = sistema.RetrieveMultiple(ultimas).Entities
                    .Select(e => new KeyValuePair<string, string>(e.GetAttributeValue<string>("dgt_resultado") ?? string.Empty, e.GetAttributeValue<string>("dgt_resumo") ?? string.Empty));
                if (FichaFornecedorClicksign.Pular611(historico))
                {
                    tracing.Trace("{0}: {1} erros 611 seguidos; o lote não tenta de novo.", certidao.Tipo, FichaFornecedorClicksign.Max611Seguidos);
                    return new JObject { ["ok"] = false, ["parado611"] = true, ["mensagem"] = $"{FichaFornecedorClicksign.Max611Seguidos} erros 611 (dados incompletos) seguidos: o lote não tenta de novo. Confira o cadastro e consulte pelo portal." };
                }
            }

            if (_chaveInfosimples.Length == 0)
            {
                RegistrarConsulta(sistema, fornecedor.Id, certidao.Tipo, "Não configurada", "Token da Infosimples ausente na Configuração segura do passo.", Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = "Consulta à Infosimples não configurada." };
            }

            var uf = (fornecedor.GetAttributeValue<string>("dgt_uf") ?? string.Empty).Trim().ToUpperInvariant();
            var cidade = (fornecedor.GetAttributeValue<string>("dgt_cidade") ?? string.Empty).Trim();
            var rota = RotaDaCertidao(certidao, uf, cidade);

            if (string.IsNullOrWhiteSpace(rota))
            {
                var onde = certidao.Codigo == "cnj_improbidade" ? "a certidão de improbidade (rotaCnjImprobidade vazia)"
                    : certidao.Codigo == "cnd_estadual" || certidao.Codigo == "ceat"
                    ? (uf.Length > 0 ? (certidao.Codigo == "ceat" ? $"o TRT da UF {uf}" : $"a UF {uf}") : "fornecedor sem UF no cadastro")
                    : (cidade.Length > 0 ? $"{cidade}/{uf}" : "fornecedor sem cidade no cadastro");
                var texto = $"Não há rota da Infosimples configurada para {onde}. Emita a certidão no site do órgão e registre em Documentos.";
                RegistrarConsulta(sistema, fornecedor.Id, certidao.Tipo, "Sem cobertura", texto, Fonte, usuario);
                return new JObject { ["ok"] = false, ["semCobertura"] = true, ["mensagem"] = $"Sem cobertura automática para {onde}." };
            }

            JObject resposta;
            string erro;
            var chamou = ChamarRotaCertidao(tracing, fornecedor, cnpj, rota, uf, prazo, out resposta, out erro);
            var codigo = chamou ? ((int?)resposta["code"] ?? 0) : 0;

            // Fonte instável (PGFN oscila): uma segunda tentativa pela rota
            // alternativa, se ainda houver tempo nesta chamada.
            if ((!chamou || CertidoesInfosimples.Transitorio(codigo))
                && !string.IsNullOrWhiteSpace(certidao.RotaAlternativa)
                && (prazo - DateTime.UtcNow).TotalSeconds >= 40)
            {
                tracing.Trace("{0}: 1ª tentativa falhou ({1}); tentando a rota alternativa.", certidao.Tipo, chamou ? codigo.ToString(CultureInfo.InvariantCulture) : "rede");
                JObject resposta2;
                string erro2;
                if (ChamarRotaCertidao(tracing, fornecedor, cnpj, certidao.RotaAlternativa, uf, prazo, out resposta2, out erro2))
                {
                    var codigo2 = (int?)resposta2["code"] ?? 0;
                    // Fica com a 2ª resposta se deu certo ou se a 1ª nem chegou a responder.
                    if (codigo2 == 200 || !chamou)
                    {
                        resposta = resposta2; codigo = codigo2; chamou = true; erro = string.Empty;
                    }
                }
            }

            if (!chamou)
            {
                RegistrarConsulta(sistema, fornecedor.Id, certidao.Tipo, "Erro", erro, Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = erro };
            }

            if (codigo != 200)
            {
                var mensagem = Mascarar(Texto(resposta["code_message"], "a fonte não devolveu a certidão"));
                if (Regex.IsMatch(mensagem, "token|autentic", RegexOptions.IgnoreCase))
                {
                    mensagem += " (verifique o token na Configuração segura do passo)";
                }
                else if (codigo == 611)
                {
                    mensagem = FichaFornecedorClicksign.Mensagem611;
                }
                else if (CertidoesInfosimples.Transitorio(codigo))
                {
                    // Site do órgão fora do ar, lento ou instável: não é erro do cadastro.
                    mensagem += " O site do órgão está instável agora: tente de novo mais tarde (o lote diário tenta de novo sozinho).";
                }
                erro = Limitar($"Infosimples ({codigo}): {mensagem}", 1000);
                tracing.Trace("{0}: Infosimples respondeu código {1}.", certidao.Tipo, codigo);
                RegistrarConsulta(sistema, fornecedor.Id, certidao.Tipo, "Erro", erro, Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = erro };
            }

            var dado = (resposta["data"] as JArray)?.OfType<JObject>().FirstOrDefault() ?? new JObject();
            var comprovante = (resposta["site_receipts"] as JArray)?
                .Select(t => t.Type == JTokenType.String ? (string)t : string.Empty)
                .FirstOrDefault(u => u.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) ?? string.Empty;
            if (comprovante.Length == 0)
            {
                // Algumas rotas (ex.: CEAT) trazem o comprovante dentro de data[0].
                var noDado = Texto(dado["site_receipt"], string.Empty);
                if (noDado.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) { comprovante = noDado; }
            }

            var analise = AnalisarCertidao(dado, certidao.Codigo);
            var resultado = analise.Regular == true
                ? (analise.EfeitoNegativa ? "Regular (positiva com efeito de negativa)" : "Regular")
                : analise.Regular == false ? "Irregular" : "Verificar";

            var resumo = new StringBuilder();
            resumo.AppendLine($"{certidao.Nome}: {(analise.Situacao.Length > 0 ? analise.Situacao : resultado)}");
            if (analise.Emissao.HasValue) { resumo.AppendLine($"Emissão: {analise.Emissao.Value:dd/MM/yyyy}"); }
            resumo.AppendLine(analise.Validade.HasValue ? $"Validade: {analise.Validade.Value:dd/MM/yyyy}" : "Validade: não informada pela fonte");
            if (analise.Codigo.Length > 0) { resumo.AppendLine($"Código de controle: {analise.Codigo}"); }
            if (analise.Mensagem.Length > 0) { resumo.AppendLine(analise.Mensagem); }
            if (analise.Processos.Length > 0) { resumo.AppendLine(analise.Processos); }
            if (analise.Regular == null) { resumo.AppendLine("Não foi possível identificar se a certidão é negativa: abra o comprovante e confira."); }
            if (comprovante.Length > 0) { resumo.AppendLine($"Comprovante: {comprovante}"); }

            if (analise.Regular == true)
            {
                resumo.AppendLine(RegistrarDocumentoAutomatico(sistema, fornecedor.Id, certidao, analise.Emissao ?? HojeBrasilia(), analise.Validade, comprovante, analise.Codigo, usuario));
            }
            else if (analise.Regular == false)
            {
                RegistrarHistorico(sistema, fornecedor.Id, "Certidão irregular", $"{certidao.Nome}: a fonte indicou pendência. Veja a aba Consultas.", usuario);
            }

            RegistrarConsulta(sistema, fornecedor.Id, certidao.Tipo, resultado, resumo.ToString(), Fonte, usuario);

            return new JObject
            {
                ["ok"] = true,
                ["regular"] = analise.Regular.HasValue ? (JToken)analise.Regular.Value : JValue.CreateNull(),
                ["validade"] = analise.Validade.HasValue ? analise.Validade.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : string.Empty,
                ["mensagem"] = resultado
            };
        }

        private sealed class AnaliseCertidao
        {
            public bool? Regular;
            public bool EfeitoNegativa;
            public string Situacao = string.Empty;
            public DateTime? Emissao;
            public DateTime? Validade;
            public string Codigo = string.Empty;
            public string Mensagem = string.Empty;
            public string Processos = string.Empty;
        }

        // Os campos variam por fonte (PGFN, Caixa, TST, SEFAZ, prefeituras):
        // lê o que existir, na ordem do mais específico para o mais genérico.
        private static AnaliseCertidao AnalisarCertidao(JObject d, string codigoCertidao = "")
        {
            var a = new AnaliseCertidao();

            // CNJ (improbidade): campos próprios da fonte (CertidoesInfosimples).
            var situacaoCnj = string.Empty;
            var cnj = codigoCertidao == CertidoesInfosimples.CodigoImprobidade
                ? CertidoesInfosimples.ResultadoImprobidade(d, out situacaoCnj)
                : null;

            var certidaoCurta = Texto(d["certidao"], string.Empty);
            if (certidaoCurta.Length > 80) { certidaoCurta = string.Empty; }   // texto integral da certidão
            // titulo (prefeituras, ex.: Porto Alegre) e certidao_mensagem (SEFAZ RS).
            a.Situacao = Mascarar(Juntar(" · ", Texto(d["tipo"], string.Empty), Texto(d["situacao"], string.Empty), certidaoCurta,
                Texto(d["titulo"], string.Empty), Texto(d["certidao_mensagem"], string.Empty)));
            var chave = SemAcento(a.Situacao).ToUpperInvariant();

            var conseguiu = d["conseguiu_emitir_certidao_negativa"];
            var consta = d["consta"];
            var nadaConsta = d["nada_consta"];   // CEAT (TRT): true = nenhuma ação trabalhista

            if (cnj.HasValue)
            {
                a.Regular = cnj.Value;
                a.Situacao = situacaoCnj;
            }
            else if (nadaConsta != null && nadaConsta.Type == JTokenType.Boolean)
            {
                a.Regular = (bool)nadaConsta;
                if (a.Situacao.Length == 0) { a.Situacao = a.Regular == true ? "Nada consta" : "Constam ações trabalhistas"; }
                a.Processos = ResumirProcessos(d["grupos_processos"] as JArray);
            }
            else if (chave.Contains("EFEITO"))
            {
                a.Regular = true;
                a.EfeitoNegativa = true;
            }
            else if (conseguiu != null && conseguiu.Type == JTokenType.Boolean)
            {
                a.Regular = (bool)conseguiu;
            }
            else if (chave.Contains("IRREGULAR")) { a.Regular = false; }
            else if (chave.Contains("REGULAR")) { a.Regular = true; }
            else if (chave.Contains("POSITIVA")) { a.Regular = false; }
            else if (chave.Contains("NEGATIVA")) { a.Regular = true; }
            else if (consta != null && consta.Type == JTokenType.Boolean) { a.Regular = !(bool)consta; }

            a.Validade = PrimeiraData(d, "validade_data", "validade_fim_data", "normalizado_validade", "validade", "data_validade");
            a.Emissao = PrimeiraData(d, "emissao_data", "validade_inicio_data", "normalizado_expedicao", "expedicao", "data_emissao",
                "normalizado_datahora_emissao", "datahora_emissao", "datahora", "consulta_datahora");
            a.Codigo = Limitar(Mascarar(Juntar(" ", Texto(d["certidao_codigo"], string.Empty), Texto(d["crf"], string.Empty), Texto(d["codigo_controle"], string.Empty),
                Texto(d["codigo_autenticidade"], string.Empty))), 120);
            a.Mensagem = Limitar(Mascarar(Juntar(" ", Texto(d["mensagem"], string.Empty), Texto(d["observacoes"], string.Empty))), 600);
            return a;
        }

        // CEAT: grupos_processos = [{ vara, processos: [...] }]. Só varas e
        // números de processo (dados públicos), limitado para caber no resumo.
        private static string ResumirProcessos(JArray grupos)
        {
            if (grupos == null || grupos.Count == 0) { return string.Empty; }
            var linhas = new List<string>();
            var total = 0;
            foreach (var g in grupos.OfType<JObject>())
            {
                var processos = (g["processos"] as JArray)?
                    .Select(p => p.Type == JTokenType.Object ? Texto(p["numero"], Texto(p["processo"], string.Empty)) : Texto(p, string.Empty))
                    .Where(p => p.Length > 0)
                    .ToList() ?? new List<string>();
                total += processos.Count;
                if (linhas.Count < 10)
                {
                    var lista = processos.Count > 0 ? string.Join(", ", processos.Take(5)) : "sem número";
                    var mais = processos.Count > 5 ? $" (+{processos.Count - 5})" : string.Empty;
                    linhas.Add($"- {Texto(g["vara"], "vara não informada")}: {lista}{mais}");
                }
            }
            return Limitar(Mascarar($"Processos: {total}\n{string.Join("\n", linhas)}"), 1500);
        }

        private static DateTime? PrimeiraData(JObject d, params string[] campos)
        {
            foreach (var campo in campos)
            {
                var data = LerData(Texto(d[campo], string.Empty));
                if (data.HasValue) { return data; }
            }
            return null;
        }

        private static DateTime? LerData(string valor)
        {
            var v = (valor ?? string.Empty).Trim();
            DateTime data;
            var br = Regex.Match(v, @"^(\d{2}/\d{2}/\d{4})");
            if (br.Success && DateTime.TryParseExact(br.Groups[1].Value, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out data))
            {
                return DateTime.SpecifyKind(data.Date, DateTimeKind.Unspecified);
            }
            var iso = Regex.Match(v, @"^(\d{4}-\d{2}-\d{2})");
            if (iso.Success && DateTime.TryParseExact(iso.Groups[1].Value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out data))
            {
                return DateTime.SpecifyKind(data.Date, DateTimeKind.Unspecified);
            }
            return null;
        }

        // Monta os parâmetros da rota ("caminho?extra=valor") e chama a
        // Infosimples. {cnpj}, {ie}, {im} e {uf} são trocados pelos dados do
        // fornecedor. O token vai no corpo, nunca na URL.
        private bool ChamarRotaCertidao(ITracingService tracing, Entity fornecedor, string cnpj, string rota, string uf, DateTime prazo, out JObject resposta, out string erro)
        {
            var partes = rota.Split(new[] { '?' }, 2);
            var caminho = partes[0].Trim().Trim('/');
            var segundos = (int)Math.Max(10, Math.Min(_timeoutInfosimples, (prazo - DateTime.UtcNow).TotalSeconds - 10));

            var parametros = new List<KeyValuePair<string, string>>
            {
                new KeyValuePair<string, string>("token", _chaveInfosimples),
                new KeyValuePair<string, string>("timeout", segundos.ToString(CultureInfo.InvariantCulture)),
                new KeyValuePair<string, string>("cnpj", cnpj)
            };

            if (partes.Length > 1)
            {
                foreach (var par in partes[1].Split(new[] { '&' }, StringSplitOptions.RemoveEmptyEntries))
                {
                    var kv = par.Split(new[] { '=' }, 2);
                    var chave = Uri.UnescapeDataString(kv[0].Trim());
                    if (chave.Length == 0 || chave == "cnpj" || chave == "token" || chave == "timeout") { continue; }
                    var valor = kv.Length > 1 ? Uri.UnescapeDataString(kv[1].Trim()) : string.Empty;
                    valor = valor
                        .Replace("{cnpj}", cnpj)
                        .Replace("{uf}", uf)
                        .Replace("{ie}", Regex.Replace(fornecedor.GetAttributeValue<string>("dgt_inscricaoestadual") ?? string.Empty, "[^0-9A-Za-z]", string.Empty))
                        .Replace("{im}", Regex.Replace(fornecedor.GetAttributeValue<string>("dgt_inscricaomunicipal") ?? string.Empty, "[^0-9A-Za-z]", string.Empty));
                    parametros.Add(new KeyValuePair<string, string>(chave, valor));
                }
            }

            return ChamarInfosimples(tracing, caminho, parametros, prazo, out resposta, out erro);
        }

        private bool ChamarInfosimples(ITracingService tracing, string caminho, List<KeyValuePair<string, string>> parametros, DateTime prazo, out JObject resposta, out string erro)
        {
            resposta = null;
            erro = string.Empty;

            var restante = prazo - DateTime.UtcNow;
            if (restante.TotalSeconds < 5)
            {
                erro = "Não executada: o tempo desta chamada acabou. Consulte de novo.";
                return false;
            }

            // O token vai no CORPO (nunca na URL, que pode aparecer em logs).
            using (var cancelamento = new CancellationTokenSource(restante))
            using (var requisicao = new HttpRequestMessage(HttpMethod.Post, $"{_urlInfosimples}/{caminho}"))
            {
                requisicao.Content = new FormUrlEncodedContent(parametros);
                requisicao.Headers.TryAddWithoutValidation("Accept", "application/json");

                HttpResponseMessage http;
                string conteudo;
                try
                {
                    http = HttpLongo.SendAsync(requisicao, cancelamento.Token).GetAwaiter().GetResult();
                    conteudo = http.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                }
                catch (OperationCanceledException)
                {
                    erro = "A fonte demorou demais para responder. Tente de novo em instantes.";
                    return false;
                }
                catch (Exception ex)
                {
                    tracing.Trace("Infosimples: falha de rede: {0}", ex.GetType().Name);
                    erro = "Não foi possível falar com a Infosimples agora. Tente de novo em instantes.";
                    return false;
                }

                if (!http.IsSuccessStatusCode)
                {
                    var status = (int)http.StatusCode;
                    tracing.Trace("Infosimples respondeu HTTP {0}.", status);
                    erro = status == 401 || status == 403
                        ? "A Infosimples recusou o token configurado no plugin (verifique a Configuração segura)."
                        : status == 404
                            ? $"Rota \"{caminho}\" não encontrada na Infosimples (confira o catálogo contratado)."
                            : status == 429
                                ? "Limite de requisições da Infosimples atingido. Tente mais tarde."
                                : $"A Infosimples respondeu com erro ({status}).";
                    return false;
                }

                try
                {
                    resposta = JObject.Parse(conteudo);
                    return true;
                }
                catch (JsonException)
                {
                    erro = "Resposta da Infosimples em formato inesperado.";
                    return false;
                }
            }
        }

        // ------------------------------------------------------------
        // Consultas complementares (PGFN devedores, dívida ativa estadual,
        // Sintegra, Comprot, MTE). Só o resumo vai para dgt_fornecedorconsulta;
        // nada vira documento. Regras em ConsultasComplementares.
        // ------------------------------------------------------------

        private static DateTime AgoraBrasilia() =>
            DateTime.SpecifyKind(DateTime.UtcNow.AddHours(-3), DateTimeKind.Unspecified);

        private string RotaDaComplementar(ConsultasComplementares.Consulta consulta, string uf)
        {
            string rota;
            if (consulta.PorUf)
            {
                var mapa = consulta.Codigo == ConsultasComplementares.DividaAtiva ? _rotasDividaAtiva : _rotasSintegra;
                return uf.Length > 0 && mapa.TryGetValue(uf, out rota) ? rota : string.Empty;
            }
            return _rotasComplementares.TryGetValue(consulta.Codigo, out rota) ? rota : consulta.RotaPadrao;
        }

        private bool Parou611(IOrganizationService sistema, Guid fornecedorId, string tipo)
        {
            var ultimas = new QueryExpression(TabelaConsulta) { ColumnSet = new ColumnSet("dgt_resultado", "dgt_resumo"), TopCount = FichaFornecedorClicksign.Max611Seguidos };
            ultimas.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
            ultimas.Criteria.AddCondition("dgt_tipo", ConditionOperator.Equal, tipo);
            ultimas.AddOrder("createdon", OrderType.Descending);
            var historico = sistema.RetrieveMultiple(ultimas).Entities
                .Select(e => new KeyValuePair<string, string>(e.GetAttributeValue<string>("dgt_resultado") ?? string.Empty, e.GetAttributeValue<string>("dgt_resumo") ?? string.Empty));
            return FichaFornecedorClicksign.Pular611(historico);
        }

        private static string MensagemErroInfosimples(int codigo, JObject resposta)
        {
            var mensagem = Mascarar(Texto(resposta?["code_message"], "a fonte não respondeu"));
            if (Regex.IsMatch(mensagem, "token|autentic", RegexOptions.IgnoreCase)) { mensagem += " (verifique o token na Configuração segura do passo)"; }
            else if (codigo == 611) { mensagem = FichaFornecedorClicksign.Mensagem611; }
            else if (CertidoesInfosimples.Transitorio(codigo)) { mensagem += " O site do órgão está instável agora: tente de novo mais tarde."; }
            return Limitar($"Infosimples ({codigo}): {mensagem}", 1000);
        }

        private JObject ExecutarComplementar(IOrganizationService sistema, ITracingService tracing, Entity fornecedor, string cnpj, ConsultasComplementares.Consulta consulta, string usuario, DateTime prazo, bool emLote)
        {
            const string Fonte = "Infosimples";

            if (emLote && Parou611(sistema, fornecedor.Id, consulta.Tipo))
            {
                return new JObject { ["ok"] = false, ["parado611"] = true, ["mensagem"] = $"{FichaFornecedorClicksign.Max611Seguidos} erros 611 seguidos: o lote não tenta de novo." };
            }

            // Comprot fora do horário: não chama (sem custo) e não grava linha.
            if (consulta.Codigo == ConsultasComplementares.Comprot && !ConsultasComplementares.ComprotDisponivel(AgoraBrasilia()))
            {
                return new JObject { ["ok"] = false, ["pulada"] = true, ["mensagem"] = "O Comprot só atende de segunda a sexta, das 8h às 22h (Brasília): não consultado, sem custo." };
            }

            if (_chaveInfosimples.Length == 0)
            {
                RegistrarConsulta(sistema, fornecedor.Id, consulta.Tipo, "Não configurada", "Token da Infosimples ausente na Configuração segura do passo.", Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = "Consulta à Infosimples não configurada." };
            }

            var uf = (fornecedor.GetAttributeValue<string>("dgt_uf") ?? string.Empty).Trim().ToUpperInvariant();
            var rota = RotaDaComplementar(consulta, uf);
            if (string.IsNullOrWhiteSpace(rota))
            {
                var onde = consulta.PorUf ? (uf.Length > 0 ? $"a UF {uf}" : "fornecedor sem UF no cadastro") : "esta consulta (rota vazia na configuração)";
                RegistrarConsulta(sistema, fornecedor.Id, consulta.Tipo, "Sem cobertura", $"Não há rota da Infosimples configurada para {onde}.", Fonte, usuario);
                return new JObject { ["ok"] = false, ["semCobertura"] = true, ["mensagem"] = $"Sem cobertura automática para {onde}." };
            }
            if (consulta.Codigo == ConsultasComplementares.Comprot)
            {
                rota += (rota.Contains("?") ? "&" : "?") + ConsultasComplementares.ParametrosComprot(HojeBrasilia(), _comprotAnos);
            }

            JObject resposta;
            string erro;
            if (!ChamarRotaCertidao(tracing, fornecedor, cnpj, rota, uf, prazo, out resposta, out erro))
            {
                RegistrarConsulta(sistema, fornecedor.Id, consulta.Tipo, "Erro", erro, Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = erro };
            }

            var codigo = (int?)resposta["code"] ?? 0;
            var analise = ConsultasComplementares.Analisar(consulta.Codigo, codigo, resposta, HojeBrasilia(), _comprotAnos);
            if (analise == null)
            {
                erro = MensagemErroInfosimples(codigo, resposta);
                tracing.Trace("{0}: Infosimples respondeu código {1}.", consulta.Tipo, codigo);
                RegistrarConsulta(sistema, fornecedor.Id, consulta.Tipo, "Erro", erro, Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = erro };
            }

            var resumo = analise.Resumo;
            if (consulta.GuardaComprovante)
            {
                var comprovante = (resposta["site_receipts"] as JArray)?
                    .Select(t => t.Type == JTokenType.String ? (string)t : string.Empty)
                    .FirstOrDefault(u => u.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) ?? string.Empty;
                if (comprovante.Length > 0) { resumo += $"\nComprovante: {comprovante}"; }
            }
            // Nada do texto livre da fonte passa sem a máscara de CPF.
            RegistrarConsulta(sistema, fornecedor.Id, consulta.Tipo, analise.Texto, Mascarar(resumo), Fonte, usuario);
            if (analise.Atencao)
            {
                RegistrarHistorico(sistema, fornecedor.Id, "Consulta com ponto de atenção", $"{consulta.Nome}: {analise.Texto}. Veja a aba Consultas.", usuario);
            }
            return new JObject { ["ok"] = true, ["atencao"] = analise.Atencao, ["mensagem"] = analise.Texto };
        }

        // Lote das complementares: fornecedores ativos com alguma consulta
        // pedida sem resultado nos últimos diasEntreConsultas dias. Roda só as
        // que faltam; o Comprot fica de fora fora do horário dele.
        private JObject LoteComplementares(IOrganizationService sistema, ITracingService tracing, string[] consultas, int? limiteInformado, string usuario, DateTime prazo, LimiteTransparencia limiteTransparencia)
        {
            var limite = Math.Min(_limiteLote, Math.Max(1, limiteInformado ?? _limiteLote));
            var corte = DateTime.UtcNow.AddDays(-_diasEntreConsultas);
            var comprotAgora = ConsultasComplementares.ComprotDisponivel(AgoraBrasilia());
            var pedidas = ConsultasComplementares.Todas
                .Where(c => consultas.Contains(c.Codigo))
                .Where(c => c.Codigo != ConsultasComplementares.Comprot || comprotAgora)
                .ToList();
            if (pedidas.Count == 0)
            {
                return new JObject { ["processados"] = 0, ["atencao"] = 0, ["erros"] = 0, ["haMais"] = false, ["mensagem"] = "Nada a consultar agora (Comprot só de segunda a sexta, 8h–22h)." };
            }

            // Tipos já consultados no período, por fornecedor.
            var recentes = new Dictionary<Guid, HashSet<string>>();
            var q = new QueryExpression(TabelaConsulta) { ColumnSet = new ColumnSet("dgt_fornecedor", "dgt_tipo"), PageInfo = new PagingInfo { Count = 5000, PageNumber = 1 } };
            q.Criteria.AddCondition("dgt_tipo", ConditionOperator.In, pedidas.Select(c => (object)c.Tipo).ToArray());
            q.Criteria.AddCondition("createdon", ConditionOperator.GreaterEqual, corte);
            while (true)
            {
                var pagina = sistema.RetrieveMultiple(q);
                foreach (var e in pagina.Entities)
                {
                    var f = e.GetAttributeValue<EntityReference>("dgt_fornecedor");
                    if (f == null) { continue; }
                    HashSet<string> set;
                    if (!recentes.TryGetValue(f.Id, out set)) { set = new HashSet<string>(); recentes[f.Id] = set; }
                    set.Add(e.GetAttributeValue<string>("dgt_tipo") ?? string.Empty);
                }
                if (!pagina.MoreRecords) { break; }
                q.PageInfo.PageNumber++;
                q.PageInfo.PagingCookie = pagina.PagingCookie;
            }

            var qf = new QueryExpression(TabelaFornecedor) { ColumnSet = new ColumnSet(false), PageInfo = new PagingInfo { Count = 5000, PageNumber = 1 } };
            qf.Criteria.AddCondition("dgt_ativo", ConditionOperator.Equal, true);
            qf.Criteria.AddCondition("dgt_status", ConditionOperator.NotIn, "Suspenso", "Descredenciado", "Reprovado");
            qf.AddOrder("createdon", OrderType.Ascending);
            var devidos = new List<KeyValuePair<Guid, string[]>>();
            while (true)
            {
                var pagina = sistema.RetrieveMultiple(qf);
                foreach (var e in pagina.Entities)
                {
                    HashSet<string> feitos;
                    recentes.TryGetValue(e.Id, out feitos);
                    var faltam = pedidas.Where(c => feitos == null || !feitos.Contains(c.Tipo)).Select(c => c.Codigo).ToArray();
                    if (faltam.Length > 0) { devidos.Add(new KeyValuePair<Guid, string[]>(e.Id, faltam)); }
                }
                if (!pagina.MoreRecords) { break; }
                qf.PageInfo.PageNumber++;
                qf.PageInfo.PagingCookie = pagina.PagingCookie;
            }

            int processados = 0, atencao = 0, erros = 0;
            var haMais = devidos.Count > limite;
            foreach (var item in devidos.Take(limite))
            {
                if ((prazo - DateTime.UtcNow).TotalSeconds < 30) { haMais = true; break; }
                try
                {
                    processados++;
                    var r = Consultar(sistema, tracing, item.Key, item.Value, usuario, prazo, limiteTransparencia, true);
                    foreach (var c in ((JObject)r["complementares"] ?? new JObject()).Properties().Select(p => (JObject)p.Value))
                    {
                        if ((bool?)c["pulada"] == true) { haMais = haMais || (string)c["mensagem"] != null && ((string)c["mensagem"]).StartsWith("Não executada", StringComparison.Ordinal); }
                        else if ((bool?)c["atencao"] == true) { atencao++; }
                        else if ((bool?)c["ok"] != true && (bool?)c["semCobertura"] != true && (bool?)c["parado611"] != true) { erros++; }
                    }
                }
                catch (Exception ex)
                {
                    erros++;
                    tracing.Trace("Lote de consultas complementares: fornecedor {0} não consultado: {1}", item.Key, ex.GetType().Name);
                }
            }

            return new JObject { ["processados"] = processados, ["atencao"] = atencao, ["erros"] = erros, ["haMais"] = haMais };
        }

        // ------------------------------------------------------------
        // Consulta manual (antecedentes criminais da PF). Só para quem tem a
        // permissão "consultasManuais" em dgt_fornecedoracesso. CPF, nome e
        // data de nascimento só trafegam nesta chamada: nunca em log,
        // rastreamento, histórico ou mensagem de erro. Grava só o resultado,
        // nome e CPF mascarado. O PDF volta em base64 para o portal salvar na
        // pasta restrita do SharePoint (o plugin não grava no SharePoint).
        // ------------------------------------------------------------

        private const string TabelaAcessoFornecedor = "dgt_fornecedoracesso";
        private const int MaxBytesComprovante = 4 * 1024 * 1024;

        private static Guid? UsuarioPortal(IOrganizationService sistema, Guid usuarioSistemaId)
        {
            var usuarioSistema = sistema.Retrieve("systemuser", usuarioSistemaId, new ColumnSet("azureactivedirectoryobjectid", "internalemailaddress", "domainname"));
            var objectId = usuarioSistema.GetAttributeValue<Guid?>("azureactivedirectoryobjectid");
            var email = usuarioSistema.GetAttributeValue<string>("internalemailaddress") ?? string.Empty;
            var upn = usuarioSistema.GetAttributeValue<string>("domainname") ?? string.Empty;
            var consulta = new QueryExpression("dgt_usuario") { ColumnSet = new ColumnSet(false), TopCount = 1 };
            var filtro = new FilterExpression(LogicalOperator.Or);
            if (objectId.HasValue) { filtro.AddCondition("dgt_entraobjectid", ConditionOperator.Equal, objectId.Value.ToString()); }
            if (email.Length > 0) { filtro.AddCondition("dgt_email", ConditionOperator.Equal, email); }
            if (upn.Length > 0) { filtro.AddCondition("dgt_upn", ConditionOperator.Equal, upn); }
            if (filtro.Conditions.Count == 0) { return null; }
            consulta.Criteria.AddFilter(filtro);
            var usuario = sistema.RetrieveMultiple(consulta).Entities.FirstOrDefault();
            return usuario?.Id;
        }

        // Permissão conferida no servidor (a tela também esconde).
        private static bool TemPermissaoConsultaManual(IOrganizationService sistema, Guid usuarioSistemaId)
        {
            if (!ColunaExiste(sistema, TabelaAcessoFornecedor, "dgt_permissoes")) { return false; }
            var usuario = UsuarioPortal(sistema, usuarioSistemaId);
            if (!usuario.HasValue) { return false; }
            var consulta = new QueryExpression(TabelaAcessoFornecedor) { ColumnSet = new ColumnSet("dgt_permissoes"), TopCount = 1 };
            consulta.Criteria.AddCondition("dgt_usuarioid", ConditionOperator.Equal, usuario.Value.ToString());
            consulta.AddOrder("modifiedon", OrderType.Descending);
            var linha = sistema.RetrieveMultiple(consulta).Entities.FirstOrDefault();
            if (linha == null) { return false; }
            try
            {
                var lista = JArray.Parse(linha.GetAttributeValue<string>("dgt_permissoes") ?? "[]");
                return lista.Any(t => t.Type == JTokenType.String && string.Equals(((string)t).Trim(), "consultasManuais", StringComparison.Ordinal));
            }
            catch (JsonException)
            {
                return false;
            }
        }

        private JObject ConsultaManual(IOrganizationService sistema, ITracingService tracing, JObject payload, Guid usuarioSistemaId, string usuario, DateTime prazo)
        {
            Guid fornecedorId;
            if (!Guid.TryParse(Texto(payload["fornecedorId"], string.Empty), out fornecedorId))
            {
                throw new InvalidPluginExecutionException("fornecedorId inválido.");
            }
            var codigo = Texto(payload["codigo"], string.Empty).Trim().ToLowerInvariant();
            string rota;
            if (codigo != ConsultasComplementares.AntecedentesPf || !_rotasConsultasManuais.TryGetValue(codigo, out rota) || string.IsNullOrWhiteSpace(rota))
            {
                throw new InvalidPluginExecutionException("Consulta manual desconhecida ou sem rota configurada.");
            }
            if (!TemPermissaoConsultaManual(sistema, usuarioSistemaId))
            {
                throw new InvalidPluginExecutionException("Sem a permissão \"Executa consultas manuais\" (aba Acessos do módulo Fornecedores).");
            }

            var fornecedor = sistema.Retrieve(TabelaFornecedor, fornecedorId, new ColumnSet("dgt_status", "dgt_ativo"));
            if (fornecedor.GetAttributeValue<bool?>("dgt_ativo") == false || fornecedor.GetAttributeValue<string>("dgt_status") == "Suspenso")
            {
                throw new InvalidPluginExecutionException("Fornecedor suspenso ou inativo: reative o cadastro antes de consultar.");
            }
            if (_chaveInfosimples.Length == 0)
            {
                throw new InvalidPluginExecutionException("Consulta à Infosimples não configurada (token ausente na Configuração segura do passo).");
            }

            var parametros = payload["parametros"] as JObject ?? new JObject();
            var nome = Regex.Replace(Texto(parametros["nome"], string.Empty), @"\s+", " ").Trim();
            var nascimento = Texto(parametros["nascimento"], string.Empty).Trim();
            var cpf = ConsultasComplementares.SoDigitos(Texto(parametros["cpf"], string.Empty));
            var invalido = ConsultasComplementares.ValidarAntecedentes(nome, nascimento, cpf, HojeBrasilia());
            if (invalido.Length > 0)
            {
                throw new InvalidPluginExecutionException(invalido);
            }

            var segundos = (int)Math.Max(10, Math.Min(_timeoutInfosimples, (prazo - DateTime.UtcNow).TotalSeconds - 15));
            var envio = new List<KeyValuePair<string, string>>
            {
                new KeyValuePair<string, string>("token", _chaveInfosimples),
                new KeyValuePair<string, string>("timeout", segundos.ToString(CultureInfo.InvariantCulture)),
                new KeyValuePair<string, string>("nome", nome),
                new KeyValuePair<string, string>("birthdate", nascimento),
                new KeyValuePair<string, string>("cpf", cpf)
            };

            var consulta = ConsultasComplementares.Antecedentes;
            const string Fonte = "Infosimples (consulta manual)";
            JObject resposta;
            string erro;
            if (!ChamarInfosimples(tracing, rota.Trim().Trim('/'), envio, prazo, out resposta, out erro))
            {
                RegistrarConsulta(sistema, fornecedorId, consulta.Tipo, "Erro", $"Pessoa consultada: {Limitar(nome, 200)} · CPF {ConsultasComplementares.MascararCpf(cpf)}\n{erro}", Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = erro };
            }

            var codigoResposta = (int?)resposta["code"] ?? 0;
            var analise = ConsultasComplementares.AnalisarAntecedentes(codigoResposta, resposta, nome, cpf);
            if (analise == null)
            {
                erro = MensagemErroInfosimples(codigoResposta, resposta);
                tracing.Trace("{0}: Infosimples respondeu código {1}.", consulta.Tipo, codigoResposta);
                RegistrarConsulta(sistema, fornecedorId, consulta.Tipo, "Erro", $"Pessoa consultada: {Limitar(nome, 200)} · CPF {ConsultasComplementares.MascararCpf(cpf)}\n{erro}", Fonte, usuario);
                return new JObject { ["ok"] = false, ["mensagem"] = erro };
            }

            var consultaId = RegistrarConsulta(sistema, fornecedorId, consulta.Tipo, analise.Texto, Mascarar(analise.Resumo), Fonte, usuario);
            // Histórico visível a todo o módulo: sem nome, CPF nem resultado.
            RegistrarHistorico(sistema, fornecedorId, "Consulta manual executada", "Consulta restrita registrada (visível só para quem tem a permissão \"Executa consultas manuais\").", usuario);

            var retorno = new JObject
            {
                ["ok"] = true,
                ["consultaId"] = consultaId.ToString(),
                ["resultado"] = analise.Texto
            };

            // PDF da certidão (contém o CPF): volta para o portal salvar na
            // pasta restrita. Nunca é gravado no Dataverse.
            var comprovante = (resposta["site_receipts"] as JArray)?
                .Select(t => t.Type == JTokenType.String ? (string)t : string.Empty)
                .FirstOrDefault(u => u.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) ?? string.Empty;
            if (comprovante.Length > 0 && (prazo - DateTime.UtcNow).TotalSeconds > 8)
            {
                try
                {
                    using (var cancelamento = new CancellationTokenSource(prazo - DateTime.UtcNow))
                    using (var http = HttpLongo.GetAsync(comprovante, cancelamento.Token).GetAwaiter().GetResult())
                    {
                        var bytes = http.IsSuccessStatusCode ? http.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult() : new byte[0];
                        if (bytes.Length > 0 && bytes.Length <= MaxBytesComprovante)
                        {
                            var tipo = http.Content.Headers.ContentType?.MediaType ?? string.Empty;
                            retorno["arquivoBase64"] = Convert.ToBase64String(bytes);
                            retorno["arquivoExtensao"] = tipo.IndexOf("pdf", StringComparison.OrdinalIgnoreCase) >= 0 ? ".pdf" : tipo.IndexOf("html", StringComparison.OrdinalIgnoreCase) >= 0 ? ".html" : ".pdf";
                        }
                    }
                }
                catch (Exception ex)
                {
                    tracing.Trace("Consulta manual: comprovante não baixado ({0}).", ex.GetType().Name);
                }
            }
            if (retorno["arquivoBase64"] == null)
            {
                retorno["aviso"] = "O comprovante da fonte não pôde ser baixado agora. O resultado ficou registrado.";
            }
            return retorno;
        }

        private string RotaDaCertidao(Certidao certidao, string uf, string cidade)
        {
            if (certidao.Rota != null) { return certidao.Rota; }
            if (certidao.Codigo == "cnj_improbidade") { return _rotaCnjImprobidade; }
            string rota;
            if (certidao.Codigo == "ceat")
            {
                // Cidade primeiro (UF com mais de um TRT), depois a UF.
                if (uf.Length > 0 && cidade.Length > 0 && _rotasTrt.TryGetValue(ChaveMunicipio(uf, cidade), out rota)) { return rota; }
                return uf.Length > 0 && _rotasTrt.TryGetValue(uf, out rota) ? rota : string.Empty;
            }
            if (certidao.Codigo == "cnd_estadual")
            {
                if (uf.Length > 0 && _rotasEstaduais.TryGetValue(uf, out rota)) { return rota; }
                // Rota unificada (parâmetro uf) para UF sem rota própria, se configurada.
                return _rotaEstadualPadrao.Length > 0 && ConsultasComplementares.UsaRotaEstadualPadrao(uf) ? _rotaEstadualPadrao : string.Empty;
            }
            return uf.Length > 0 && cidade.Length > 0 && _rotasMunicipais.TryGetValue(ChaveMunicipio(uf, cidade), out rota) ? rota : string.Empty;
        }

        private static string ChaveMunicipio(string uf, string cidade) =>
            Regex.Replace(SemAcento($"{uf}/{cidade}").ToUpperInvariant(), @"\s+", " ").Trim();

        private static void LerRotas(JObject origem, Dictionary<string, string> destino)
        {
            if (origem == null) { return; }
            foreach (var p in origem.Properties())
            {
                var rota = Texto(p.Value, string.Empty);
                if (rota.Length == 0) { continue; }
                var chave = p.Name.Contains("/")
                    ? ChaveMunicipio(p.Name.Split('/')[0].Trim(), p.Name.Substring(p.Name.IndexOf('/') + 1).Trim())
                    : p.Name.Trim().ToUpperInvariant();
                destino[chave] = rota;
            }
        }

        // Código da certidão → id do tipo de documento ligado a ela (dgt_codigoconsulta).
        private static Dictionary<string, Guid> TiposAutomaticos(IOrganizationService sistema)
        {
            var consulta = new QueryExpression(TabelaTipo) { ColumnSet = new ColumnSet("dgt_codigoconsulta") };
            consulta.Criteria.AddCondition("dgt_ativo", ConditionOperator.Equal, true);
            consulta.Criteria.AddCondition("dgt_codigoconsulta", ConditionOperator.NotNull);
            var mapa = new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);
            foreach (var t in sistema.RetrieveMultiple(consulta).Entities)
            {
                var codigo = (t.GetAttributeValue<string>("dgt_codigoconsulta") ?? string.Empty).Trim();
                if (codigo.Length > 0 && !mapa.ContainsKey(codigo)) { mapa[codigo] = t.Id; }
            }
            return mapa;
        }

        // Tipo → maior validade entre as versões vigentes do fornecedor (null = sem validade).
        private static Dictionary<Guid, DateTime?> VencimentosVigentes(IOrganizationService sistema, Guid fornecedorId, IEnumerable<Guid> tipos)
        {
            var mapa = new Dictionary<Guid, DateTime?>();
            var lista = tipos.Distinct().Cast<object>().ToArray();
            if (lista.Length == 0) { return mapa; }

            var consulta = new QueryExpression(TabelaDocumento) { ColumnSet = new ColumnSet("dgt_tipodocumento", "dgt_datavencimento") };
            consulta.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
            consulta.Criteria.AddCondition("dgt_situacao", ConditionOperator.Equal, "Vigente");
            consulta.Criteria.AddCondition("dgt_tipodocumento", ConditionOperator.In, lista);

            foreach (var d in sistema.RetrieveMultiple(consulta).Entities)
            {
                var tipo = d.GetAttributeValue<EntityReference>("dgt_tipodocumento");
                if (tipo == null) { continue; }
                var venc = d.GetAttributeValue<DateTime?>("dgt_datavencimento");
                DateTime? atual;
                if (!mapa.TryGetValue(tipo.Id, out atual) || (venc.HasValue && (!atual.HasValue || venc.Value > atual.Value)))
                {
                    mapa[tipo.Id] = venc;
                }
            }
            return mapa;
        }

        private static string RegistrarDocumentoAutomatico(IOrganizationService sistema, Guid fornecedorId, Certidao certidao, DateTime emissao, DateTime? validade, string comprovante, string codigo, string usuario)
        {
            var consultaTipo = new QueryExpression(TabelaTipo) { ColumnSet = new ColumnSet("dgt_name", "dgt_validadedias"), TopCount = 1 };
            consultaTipo.Criteria.AddCondition("dgt_codigoconsulta", ConditionOperator.Equal, certidao.Codigo);
            consultaTipo.Criteria.AddCondition("dgt_ativo", ConditionOperator.Equal, true);
            var tipo = sistema.RetrieveMultiple(consultaTipo).Entities.FirstOrDefault();

            if (tipo == null)
            {
                return "Nenhum tipo de documento está ligado a esta certidão (Tipos de documento › Consulta automática): o documento não foi registrado.";
            }

            var nomeTipo = tipo.GetAttributeValue<string>("dgt_name") ?? certidao.Nome;
            if (!validade.HasValue)
            {
                var dias = tipo.GetAttributeValue<int?>("dgt_validadedias");
                if (dias.HasValue && dias.Value > 0) { validade = emissao.AddDays(dias.Value); }
            }

            var consultaDoc = new QueryExpression(TabelaDocumento) { ColumnSet = new ColumnSet("dgt_dataemissao", "dgt_datavencimento") };
            consultaDoc.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
            consultaDoc.Criteria.AddCondition("dgt_tipodocumento", ConditionOperator.Equal, tipo.Id);
            consultaDoc.Criteria.AddCondition("dgt_situacao", ConditionOperator.Equal, "Vigente");
            var vigentes = sistema.RetrieveMultiple(consultaDoc).Entities;

            // A 2ª via devolve a mesma certidão: não duplica.
            if (vigentes.Any(v =>
                v.GetAttributeValue<DateTime?>("dgt_dataemissao")?.Date == emissao.Date &&
                v.GetAttributeValue<DateTime?>("dgt_datavencimento")?.Date == validade?.Date))
            {
                return $"Documento \"{nomeTipo}\" já estava registrado com estas datas.";
            }

            var documento = new Entity(TabelaDocumento);
            documento["dgt_name"] = Limitar(nomeTipo, 200);
            documento["dgt_fornecedor"] = new EntityReference(TabelaFornecedor, fornecedorId);
            documento["dgt_tipodocumento"] = new EntityReference(TabelaTipo, tipo.Id);
            documento["dgt_dataemissao"] = DateTime.SpecifyKind(emissao.Date, DateTimeKind.Unspecified);
            if (validade.HasValue) { documento["dgt_datavencimento"] = DateTime.SpecifyKind(validade.Value.Date, DateTimeKind.Unspecified); }
            documento["dgt_arquivourl"] = Limitar(comprovante, 2000);
            documento["dgt_observacoes"] = Limitar(
                "Emitida automaticamente pela Infosimples" + (codigo.Length > 0 ? $" (código {codigo})" : string.Empty) +
                ". O link é o comprovante guardado pela Infosimples.", 4000);
            documento["dgt_situacao"] = "Vigente";
            documento["dgt_responsavelnome"] = Limitar(usuario + " (automático)", 200);
            sistema.Create(documento);

            foreach (var anterior in vigentes)
            {
                sistema.Update(new Entity(TabelaDocumento, anterior.Id) { ["dgt_situacao"] = "Substituído" });
            }

            var datas = $"emissão {emissao:dd/MM/yyyy}" + (validade.HasValue ? $", validade {validade.Value:dd/MM/yyyy}" : ", sem validade informada");
            RegistrarHistorico(sistema, fornecedorId, vigentes.Count > 0 ? "Documento renovado" : "Documento registrado",
                $"{nomeTipo}: {datas} (emitida automaticamente pela Infosimples).", usuario);

            return $"Documento \"{nomeTipo}\" registrado ({datas}).";
        }

        // Resultado geral (última consulta de cada certidão) e a menor
        // validade entre as certidões automáticas vigentes.
        private static void ResumirCertidoes(IOrganizationService sistema, Guid fornecedorId, Entity atualizacao)
        {
            var consulta = new QueryExpression(TabelaConsulta) { ColumnSet = new ColumnSet("dgt_tipo", "dgt_resultado"), TopCount = 60 };
            consulta.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
            consulta.Criteria.AddCondition("dgt_tipo", ConditionOperator.In, Certidoes.Select(c => (object)c.Tipo).ToArray());
            consulta.AddOrder("createdon", OrderType.Descending);

            var ultimas = new Dictionary<string, string>();
            foreach (var linha in sistema.RetrieveMultiple(consulta).Entities)
            {
                var tipo = linha.GetAttributeValue<string>("dgt_tipo") ?? string.Empty;
                var resultado = linha.GetAttributeValue<string>("dgt_resultado") ?? string.Empty;
                if (resultado == "Sem cobertura" || resultado == "Não configurada" || ultimas.ContainsKey(tipo)) { continue; }
                ultimas[tipo] = resultado;
            }

            atualizacao["dgt_resultadocertidoes"] =
                ultimas.Values.Any(r => r.StartsWith("Irregular", StringComparison.Ordinal)) ? "Com pendência"
                : ultimas.Values.Any(r => r.StartsWith("Erro", StringComparison.Ordinal) || r.StartsWith("Verificar", StringComparison.Ordinal)) ? "Verificar"
                : ultimas.Count > 0 ? "Regular"
                : "Não consultado";

            var tipos = TiposAutomaticos(sistema).Values;
            var vencimentos = VencimentosVigentes(sistema, fornecedorId, tipos).Values.Where(v => v.HasValue).Select(v => v.Value).ToList();
            atualizacao["dgt_vencimentocertidoes"] = vencimentos.Count > 0 ? (object)DateTime.SpecifyKind(vencimentos.Min().Date, DateTimeKind.Unspecified) : null;
        }

        // ------------------------------------------------------------
        // Ficha de Cadastro (Microsoft Forms → Power Automate)
        // ------------------------------------------------------------

        private JObject ReceberFicha(IOrganizationService sistema, ITracingService tracing, JObject ficha, string usuario)
        {
            if (ficha == null)
            {
                throw new InvalidPluginExecutionException("Informe \"ficha\" com as respostas do formulário.");
            }

            var cnpj = NormalizarCnpj(Campo(ficha, "cnpj", 30));
            if (!CnpjValido(cnpj))
            {
                throw new InvalidPluginExecutionException("CNPJ inválido na ficha.");
            }

            var busca = new QueryExpression(TabelaFornecedor)
            {
                ColumnSet = new ColumnSet("dgt_name", "dgt_dadosbancarios", "dgt_status"),
                TopCount = 1
            };
            busca.Criteria.AddCondition("dgt_cnpj", ConditionOperator.Equal, cnpj);
            var existente = sistema.RetrieveMultiple(busca).Entities.FirstOrDefault();
            var novo = existente == null;

            var registro = novo ? new Entity(TabelaFornecedor) : new Entity(TabelaFornecedor, existente.Id);
            var tipoSolicitacao = Campo(ficha, "tipoSolicitacao", 60);
            if (tipoSolicitacao.Length == 0) { tipoSolicitacao = novo ? "Cadastro inicial" : "Atualização periódica"; }

            registro["dgt_tiposolicitacao"] = tipoSolicitacao;
            registro["dgt_ficharecebidaem"] = DateTime.UtcNow;

            // Item 1 — só sobrescreve com o que veio preenchido.
            Preencher(registro, "dgt_nomefantasia", Campo(ficha, "nomeFantasia", 200));
            Preencher(registro, "dgt_inscricaoestadual", Campo(ficha, "inscricaoEstadual", 30));
            Preencher(registro, "dgt_inscricaomunicipal", Campo(ficha, "inscricaoMunicipal", 30));
            Preencher(registro, "dgt_endereco", Campo(ficha, "endereco", 400));
            Preencher(registro, "dgt_cidade", Campo(ficha, "cidade", 120));
            Preencher(registro, "dgt_uf", Campo(ficha, "uf", 2).ToUpperInvariant());
            Preencher(registro, "dgt_cep", Campo(ficha, "cep", 9));
            Preencher(registro, "dgt_telefone", Campo(ficha, "telefone", 40));
            Preencher(registro, "dgt_site", Campo(ficha, "site", 200));
            Preencher(registro, "dgt_emailpedidos", Campo(ficha, "emailPedidos", 200));
            Preencher(registro, "dgt_portedeclarado", Campo(ficha, "porte", 30));

            var categorias = Lista(ficha["categoriaFornecimento"]);
            var outros = Campo(ficha, "categoriaOutros", 200);
            if (outros.Length > 0) { categorias.Add("Outros: " + outros); }
            Preencher(registro, "dgt_categoriafornecimento", Limitar(string.Join("; ", categorias), 300));
            Preencher(registro, "dgt_descricaofornecimento", Campo(ficha, "descricaoFornecimento", 4000));

            // Item 2 — contatos ("Nome — cargo | e-mail | telefone").
            var contatos = ficha["contatos"] as JObject ?? new JObject();
            Preencher(registro, "dgt_contatocomercial", ContatoFicha(contatos["comercial"] as JObject));
            Preencher(registro, "dgt_contatofiscal", ContatoFicha(contatos["fiscal"] as JObject));
            Preencher(registro, "dgt_contatofinanceiro", ContatoFicha(contatos["financeiro"] as JObject));
            Preencher(registro, "dgt_contatointegridade", ContatoFicha(contatos["integridade"] as JObject));

            // Item 3 — quadro societário (coluna protegida).
            var socios = new JArray();
            foreach (var s in (ficha["socios"] as JArray ?? new JArray()).OfType<JObject>().Take(30))
            {
                var nome = Campo(s, "nome", 200);
                if (nome.Length == 0) { continue; }
                socios.Add(new JObject
                {
                    ["nome"] = nome,
                    ["cargo"] = Campo(s, "cargo", 120),
                    ["cpf"] = Regex.Replace(Campo(s, "cpf", 20), "[^0-9]", string.Empty),
                    ["participacao"] = Campo(s, "participacao", 20)
                });
            }
            var quadro = new JObject
            {
                ["socios"] = socios,
                ["participaOutras"] = SimNao(Campo(ficha, "participaOutrasSociedades", 20)),
                ["outrasSociedades"] = Campo(ficha, "outrasSociedades", 1500),
                ["grupoEconomico"] = SimNao(Campo(ficha, "grupoEconomico", 20)),
                ["grupoEconomicoDetalhe"] = Campo(ficha, "grupoEconomicoDetalhe", 1500)
            };
            registro["dgt_quadrosocietario"] = Limitar(quadro.ToString(Formatting.None), 8000);

            // Item 4 — enquadramento tributário.
            Preencher(registro, "dgt_regimetributario", Campo(ficha, "regimeTributario", 60));
            Preencher(registro, "dgt_faixafaturamento", Campo(ficha, "faixaFaturamento", 100));
            Preencher(registro, "dgt_anexosimples", Campo(ficha, "anexoSimples", 200));
            Preencher(registro, "dgt_previsaomudancaregime", Campo(ficha, "previsaoMudancaRegime", 50));

            // Item 5 — dados bancários (coluna protegida). Alteração exige
            // confirmação por telefone: volta para "não conferido".
            var banco = ficha["banco"] as JObject ?? new JObject();
            var bancario = new JObject
            {
                ["banco"] = Campo(banco, "banco", 120),
                ["agencia"] = Campo(banco, "agencia", 20),
                ["conta"] = Campo(banco, "conta", 30),
                ["tipoChavePix"] = Campo(banco, "tipoChavePix", 30),
                ["chavePix"] = Campo(banco, "chavePix", 120),
                ["titular"] = Campo(banco, "titular", 200),
                ["cnpjTitular"] = NormalizarCnpj(Campo(banco, "cnpjTitular", 30))
            };
            var bancarioJson = bancario.Properties().Any(p => ((string)p.Value).Length > 0) ? bancario.ToString(Formatting.None) : string.Empty;
            var bancoAnterior = novo ? string.Empty : (existente.GetAttributeValue<string>("dgt_dadosbancarios") ?? string.Empty);
            var bancoAlterado = bancarioJson.Length > 0 && !string.Equals(bancarioJson, bancoAnterior, StringComparison.Ordinal);
            if (bancoAlterado)
            {
                registro["dgt_dadosbancarios"] = bancarioJson;
                registro["dgt_bancarioconferido"] = false;
            }

            // Item 6 — questionário de integridade.
            var respostas = new JObject();
            var questionario = ficha["questionario"] as JObject ?? new JObject();
            foreach (var p in questionario.Properties())
            {
                respostas[Limitar(p.Name, 10)] = RespostaQuestionario(Texto(p.Value, string.Empty));
            }
            registro["dgt_questionario"] = Limitar(respostas.ToString(Formatting.None), 2000);
            Preencher(registro, "dgt_certificacoes", Campo(ficha, "certificacoes", 2000));
            Preencher(registro, "dgt_detalhamentopositivas", Campo(ficha, "detalhamentoPositivas", 4000));

            // Item 8 — declarações. A assinatura vem pelo Clicksign (ação
            // receberFichaAssinada): sem a pergunta de aceite no Forms, ficam
            // "Aguardando assinatura"; respostas antigas com a pergunta seguem iguais.
            var declaracoes = FichaFornecedorClicksign.Declaracoes(ficha,
                Campo(ficha, "representanteNome", 200),
                Campo(ficha, "representanteCargo", 120),
                Campo(ficha, "local", 120),
                DateTime.UtcNow.AddHours(-3));
            registro["dgt_declaracoes"] = declaracoes.ToString(Formatting.None);

            Guid id;
            if (novo)
            {
                var razao = Campo(ficha, "razaoSocial", 200);
                var categoriaFicha = string.Join(" ", categorias);
                registro["dgt_name"] = razao.Length > 0 ? razao : "(razão social pendente)";
                registro["dgt_cnpj"] = cnpj;
                registro["dgt_status"] = "Em homologação";
                registro["dgt_resultadohomologacao"] = "Pendente";
                registro["dgt_origem"] = "Formulário";
                registro["dgt_categoria"] = CategoriaInterna(categoriaFicha);
                registro["dgt_resultadosancoes"] = "Não consultado";
                registro["dgt_resultadocertidoes"] = "Não consultado";
                registro["dgt_responsavelnome"] = "Formulário do fornecedor";
                registro["dgt_ativo"] = true;
                if (!registro.Contains("dgt_bancarioconferido")) { registro["dgt_bancarioconferido"] = false; }
                id = sistema.Create(registro);

                RegistrarHistorico(sistema, id, "Ficha recebida",
                    $"Cadastro criado pela Ficha de Cadastro (formulário) — {tipoSolicitacao}.", usuario);
            }
            else
            {
                id = existente.Id;
                sistema.Update(registro);
                RegistrarHistorico(sistema, id, "Ficha recebida",
                    $"{tipoSolicitacao}: dados da ficha atualizados pelo formulário." +
                    (bancoAlterado ? "\nDados bancários alterados: confirmar por contato telefônico independente antes de pagar (SUP-CPL-01, item 5)." : string.Empty),
                    usuario);
            }

            // Receita: completa razão social, CNAE, natureza, porte e endereço vazios.
            if (_chaveCnpja.Length > 0)
            {
                try
                {
                    var fornecedor = sistema.Retrieve(TabelaFornecedor, id,
                        new ColumnSet("dgt_cnpj", "dgt_name", "dgt_nomefantasia", "dgt_uf", "dgt_cidade", "dgt_endereco"));
                    var atualizacao = new Entity(TabelaFornecedor, id);
                    ExecutarCnpj(sistema, tracing, fornecedor, cnpj, atualizacao, usuario);
                    if (atualizacao.Attributes.Count > 0) { sistema.Update(atualizacao); }
                }
                catch (Exception ex)
                {
                    tracing.Trace("Ficha: consulta à Receita não concluída: {0}", ex.Message);
                }
            }

            var gravado = sistema.Retrieve(TabelaFornecedor, id, new ColumnSet("dgt_protocolo", "dgt_name", "dgt_categoria"));
            var categoria = gravado.GetAttributeValue<string>("dgt_categoria") ?? string.Empty;

            AbrirCicloSeNecessario(sistema, tracing, id, tipoSolicitacao, gravado.GetAttributeValue<string>("dgt_protocolo") ?? string.Empty, usuario, _areaSuprimentos,
                gravado.GetAttributeValue<string>("dgt_name") ?? string.Empty, _linkPortal);

            return new JObject
            {
                ["id"] = id.ToString(),
                ["protocolo"] = gravado.GetAttributeValue<string>("dgt_protocolo") ?? string.Empty,
                ["novo"] = novo,
                ["razaoSocial"] = gravado.GetAttributeValue<string>("dgt_name") ?? string.Empty,
                ["pasta"] = DocumentosRecebidosFornecedor.NomePasta(gravado.GetAttributeValue<string>("dgt_name"), id),
                ["dadosBancariosAlterados"] = !novo && bancoAlterado,
                ["documentosPendentes"] = new JArray(DocumentosParaEnviar(sistema, categoria).Cast<object>().ToArray()),
                // Prestador (externo ou interno): o Fluxo 1 anexa a planilha de
                // prestadores terceiros (Nome, CPF, Função) ao primeiro e-mail.
                ["anexarPlanilhaPrestadores"] = CategoriasFornecedor.EhPrestador(categoria)
            };
        }

        // ------------------------------------------------------------
        // Documentos recebidos por e-mail (Fluxo 2)
        // ------------------------------------------------------------

        // Fornecedor do protocolo (o atual do cadastro ou o de um ciclo antigo).
        private static JObject LocalizarProtocolo(IOrganizationService sistema, string texto)
        {
            var protocolo = DocumentosRecebidosFornecedor.ExtrairProtocolo(texto);
            var resposta = new JObject { ["encontrado"] = false, ["protocolo"] = protocolo };
            if (protocolo.Length == 0)
            {
                resposta["motivo"] = "Nenhum protocolo FORN-AAAA-NNNN no texto.";
                return resposta;
            }

            Entity fornecedor = null;
            var consulta = new QueryExpression(TabelaFornecedor) { ColumnSet = new ColumnSet("dgt_name"), TopCount = 1 };
            consulta.Criteria.AddCondition("dgt_protocolo", ConditionOperator.Equal, protocolo);
            fornecedor = sistema.RetrieveMultiple(consulta).Entities.FirstOrDefault();

            if (fornecedor == null)
            {
                try
                {
                    var porCiclo = new QueryExpression(TabelaCiclo) { ColumnSet = new ColumnSet("dgt_fornecedor"), TopCount = 1 };
                    porCiclo.Criteria.AddCondition("dgt_protocolo", ConditionOperator.Equal, protocolo);
                    var ciclo = sistema.RetrieveMultiple(porCiclo).Entities.FirstOrDefault();
                    var referencia = ciclo?.GetAttributeValue<EntityReference>("dgt_fornecedor");
                    if (referencia != null)
                    {
                        fornecedor = sistema.Retrieve(TabelaFornecedor, referencia.Id, new ColumnSet("dgt_name"));
                    }
                }
                catch (Exception)
                {
                    // Tabela de ciclos ainda não criada: fica só o cadastro.
                }
            }

            if (fornecedor == null)
            {
                resposta["motivo"] = "Protocolo não encontrado.";
                return resposta;
            }

            var razao = fornecedor.GetAttributeValue<string>("dgt_name") ?? string.Empty;
            resposta["encontrado"] = true;
            resposta["fornecedorId"] = fornecedor.Id.ToString();
            resposta["razaoSocial"] = razao;
            resposta["pasta"] = DocumentosRecebidosFornecedor.NomePasta(razao, fornecedor.Id);
            return resposta;
        }

        // Cada arquivo salvo pelo fluxo vira um documento "A conferir".
        private static JObject ReceberDocumentos(IOrganizationService sistema, JObject payload, string usuario)
        {
            var resposta = LocalizarProtocolo(sistema, Texto(payload["protocolo"], Texto(payload["assunto"], string.Empty)));
            if ((bool?)resposta["encontrado"] != true)
            {
                resposta["registrados"] = 0;
                return resposta;
            }

            var fornecedorId = Guid.Parse((string)resposta["fornecedorId"]);
            var protocolo = (string)resposta["protocolo"];

            var recebidos = (payload["arquivos"] as JArray ?? new JArray()).OfType<JObject>()
                .Select(a => new DocumentosRecebidosFornecedor.Arquivo { Nome = Texto(a["nome"], string.Empty), Url = Texto(a["url"], string.Empty) })
                .ToList();

            var consulta = new QueryExpression(TabelaDocumento) { ColumnSet = new ColumnSet("dgt_arquivourl") };
            consulta.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
            var jaRegistradas = sistema.RetrieveMultiple(consulta).Entities
                .Select(d => d.GetAttributeValue<string>("dgt_arquivourl") ?? string.Empty)
                .Where(u => u.Length > 0)
                .ToList();

            var novos = DocumentosRecebidosFornecedor.FiltrarNovos(recebidos, jaRegistradas);
            var agora = DateTime.UtcNow.AddHours(-3);

            foreach (var arquivo in novos)
            {
                var nome = Mascarar(arquivo.Nome);
                var documento = new Entity(TabelaDocumento);
                documento["dgt_name"] = Limitar(nome, 200);
                documento["dgt_fornecedor"] = new EntityReference(TabelaFornecedor, fornecedorId);
                documento["dgt_arquivourl"] = Limitar(arquivo.Url, 2000);
                documento["dgt_arquivonome"] = Limitar(nome, 255);
                documento["dgt_observacoes"] = Limitar($"Recebido por e-mail (protocolo {protocolo}) em {agora:dd/MM/yyyy HH:mm}.", 4000);
                documento["dgt_situacao"] = DocumentosRecebidosFornecedor.SituacaoAConferir;
                documento["dgt_responsavelnome"] = Limitar($"E-mail ({protocolo})", 200);
                sistema.Create(documento);
            }

            if (novos.Count > 0)
            {
                RegistrarHistorico(sistema, fornecedorId, "Documentos recebidos por e-mail",
                    $"{novos.Count} arquivo(s) a conferir (protocolo {protocolo}): " +
                    string.Join("; ", novos.Select(n => Mascarar(n.Nome))), usuario);
            }

            resposta["registrados"] = novos.Count;
            resposta["ignorados"] = recebidos.Count - novos.Count;
            return resposta;
        }

        // ------------------------------------------------------------
        // Ficha assinada no Clicksign (fluxo do webhook, depois de salvar
        // o PDF na pasta do fornecedor no SharePoint)
        //   { "acao": "receberFichaAssinada", "protocolo": "FORN-2026-0001",
        //     "envelopeId": "<uuid>", "assinadoEm": "2026-12-08T14:30:00Z",
        //     "arquivo": { "nome": "Ficha_FORN-2026-0001.pdf", "url": "https://..." } }
        // → documento Vigente "Ficha cadastral assinada (SUP-CPL-01)" (sem
        // validade, não passa por "A conferir"), declarações marcadas como
        // assinadas e histórico. O mesmo envelope (ou o mesmo arquivo) não
        // duplica: responde ok com duplicado = true.
        // ------------------------------------------------------------
        private static JObject ReceberFichaAssinada(IOrganizationService sistema, JObject payload, string usuario)
        {
            var arquivo = payload["arquivo"] as JObject ?? new JObject();
            var envelopeId = Texto(payload["envelopeId"], string.Empty).Trim();
            var url = Texto(arquivo["url"], string.Empty).Trim();
            DateTime assinadoEm;
            var invalido = FichaFornecedorClicksign.ValidarAssinatura(Texto(payload["protocolo"], string.Empty), envelopeId,
                Texto(payload["assinadoEm"], string.Empty), url, out assinadoEm);
            if (invalido.Length > 0)
            {
                throw new InvalidPluginExecutionException("receberFichaAssinada: " + invalido);
            }

            var local = LocalizarProtocolo(sistema, Texto(payload["protocolo"], string.Empty));
            if ((bool?)local["encontrado"] != true)
            {
                throw new InvalidPluginExecutionException(
                    $"receberFichaAssinada: protocolo \"{(string)local["protocolo"]}\" não encontrado ({(string)local["motivo"]}). Confira o protocolo enviado ao Clicksign.");
            }

            var fornecedorId = Guid.Parse((string)local["fornecedorId"]);
            var protocolo = (string)local["protocolo"];
            var fornecedor = sistema.Retrieve(TabelaFornecedor, fornecedorId, new ColumnSet("dgt_declaracoes"));
            var declaracoes = FichaFornecedorClicksign.LerDeclaracoes(fornecedor.GetAttributeValue<string>("dgt_declaracoes"));

            if (FichaFornecedorClicksign.EnvelopeJaRecebido(declaracoes, envelopeId))
            {
                return new JObject
                {
                    ["ok"] = true,
                    ["fornecedorId"] = fornecedorId.ToString(),
                    ["documentoId"] = Texto(declaracoes["documentoId"], string.Empty),
                    ["duplicado"] = true
                };
            }

            // Mesmo PDF já registrado (envelope repetido com outro id): reaproveita o documento.
            var porArquivo = new QueryExpression(TabelaDocumento) { ColumnSet = new ColumnSet(false), TopCount = 1 };
            porArquivo.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
            porArquivo.Criteria.AddCondition("dgt_arquivourl", ConditionOperator.Equal, Limitar(url, 2000));
            var existente = sistema.RetrieveMultiple(porArquivo).Entities.FirstOrDefault();

            var brasilia = assinadoEm.AddHours(-3);
            var duplicado = existente != null;
            Guid documentoId;
            if (duplicado)
            {
                documentoId = existente.Id;
            }
            else
            {
                var tipoId = TipoFichaAssinada(sistema);
                var anteriores = new List<Entity>();
                if (tipoId.HasValue)
                {
                    var consulta = new QueryExpression(TabelaDocumento) { ColumnSet = new ColumnSet(false) };
                    consulta.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
                    consulta.Criteria.AddCondition("dgt_tipodocumento", ConditionOperator.Equal, tipoId.Value);
                    consulta.Criteria.AddCondition("dgt_situacao", ConditionOperator.Equal, "Vigente");
                    anteriores = sistema.RetrieveMultiple(consulta).Entities.ToList();
                }

                var nome = Mascarar(Texto(arquivo["nome"], $"Ficha {protocolo} assinada.pdf"));
                var documento = new Entity(TabelaDocumento);
                documento["dgt_name"] = Limitar(FichaFornecedorClicksign.TipoFichaAssinada, 200);
                documento["dgt_fornecedor"] = new EntityReference(TabelaFornecedor, fornecedorId);
                if (tipoId.HasValue) { documento["dgt_tipodocumento"] = new EntityReference(TabelaTipo, tipoId.Value); }
                documento["dgt_dataemissao"] = DateTime.SpecifyKind(brasilia.Date, DateTimeKind.Unspecified);
                documento["dgt_arquivourl"] = Limitar(url, 2000);
                documento["dgt_arquivonome"] = Limitar(nome, 255);
                documento["dgt_observacoes"] = Limitar(
                    $"Ficha SUP-CPL-01 e declarações (item 8) assinadas no Clicksign em {brasilia:dd/MM/yyyy HH:mm} (protocolo {protocolo}, envelope {envelopeId}).", 4000);
                documento["dgt_situacao"] = "Vigente";
                documento["dgt_responsavelnome"] = FichaFornecedorClicksign.ResponsavelAutomatico;
                documentoId = sistema.Create(documento);

                foreach (var anterior in anteriores)
                {
                    sistema.Update(new Entity(TabelaDocumento, anterior.Id) { ["dgt_situacao"] = "Substituído" });
                }
            }

            var marcadas = FichaFornecedorClicksign.MarcarAssinadas(declaracoes, envelopeId, assinadoEm, documentoId.ToString(), Limitar(url, 2000));
            try
            {
                sistema.Update(new Entity(TabelaFornecedor, fornecedorId) { ["dgt_declaracoes"] = marcadas.ToString(Formatting.None) });
            }
            catch (Exception)
            {
                // Coluna ainda com 1000 caracteres (script não rodado de novo): sem o link,
                // que continua no documento.
                marcadas["documentoUrl"] = string.Empty;
                sistema.Update(new Entity(TabelaFornecedor, fornecedorId) { ["dgt_declaracoes"] = marcadas.ToString(Formatting.None) });
            }

            if (!duplicado)
            {
                RegistrarHistorico(sistema, fornecedorId, "Ficha assinada no Clicksign",
                    $"Protocolo {protocolo}: ficha e declarações (item 8) assinadas em {brasilia:dd/MM/yyyy HH:mm}. Documento \"{FichaFornecedorClicksign.TipoFichaAssinada}\" registrado.",
                    usuario);
            }

            return new JObject
            {
                ["ok"] = true,
                ["fornecedorId"] = fornecedorId.ToString(),
                ["documentoId"] = documentoId.ToString(),
                ["duplicado"] = duplicado
            };
        }

        // Tipo do documento da ficha assinada: o que já existir (nome atual ou
        // o da sugestão antiga); sem nenhum, cria (sem validade, Interno).
        private static Guid? TipoFichaAssinada(IOrganizationService sistema)
        {
            try
            {
                // Com os dois nomes cadastrados, vale o ativo com o nome atual
                // (antes era o primeiro que o Dataverse devolvesse).
                var consulta = new QueryExpression(TabelaTipo) { ColumnSet = new ColumnSet("dgt_name", "dgt_ativo") };
                consulta.Criteria.AddCondition("dgt_name", ConditionOperator.In, FichaFornecedorClicksign.NomesTipoFichaAssinada.Cast<object>().ToArray());
                var tipo = sistema.RetrieveMultiple(consulta).Entities
                    .OrderBy(t => FichaFornecedorClicksign.PrioridadeTipoFichaAssinada(
                        t.GetAttributeValue<string>("dgt_name"), t.GetAttributeValue<bool?>("dgt_ativo") != false))
                    .FirstOrDefault();
                if (tipo != null) { return tipo.Id; }

                var novo = new Entity(TabelaTipo);
                novo["dgt_name"] = FichaFornecedorClicksign.TipoFichaAssinada;
                novo["dgt_descricao"] = "Ficha consolidada com as declarações do item 8, assinada no Clicksign pelo representante legal. Registrada automaticamente.";
                // Obrigatório desde a reunião com Suprimentos (dez/2026).
                novo["dgt_obrigatorio"] = true;
                novo["dgt_exigevalidade"] = false;
                novo["dgt_visibilidade"] = "Interno";
                novo["dgt_ordem"] = 100;
                novo["dgt_ativo"] = true;
                if (ColunaExiste(sistema, TabelaTipo, "dgt_aplicaa")) { novo["dgt_aplicaa"] = "Empresa"; }
                return sistema.Create(novo);
            }
            catch (Exception)
            {
                // Sem o tipo o documento entra pelo nome, sem ligação.
                return null;
            }
        }

        // ------------------------------------------------------------
        // Reenvio da ficha para assinatura (Clicksign API v3)
        //   { "acao": "enviarFichaAssinatura", "fornecedorId": "<guid>",
        //     "signatarioNome": "...", "signatarioEmail": "...", "motivo": "..." }
        // Regras e sequência em FichaClicksignEnvio.cs. O token vem do
        // registro CLICKSIGN (Integrações) e nunca vai para log, trace,
        // mensagem de erro ou URL. Histórico sem e-mail e sem CPF.
        // ------------------------------------------------------------
        private JObject EnviarFichaAssinatura(IOrganizationService sistema, ITracingService tracing, JObject payload, string usuario)
        {
            Guid id;
            if (!Guid.TryParse(Texto(payload["fornecedorId"], string.Empty), out id))
            {
                throw new InvalidPluginExecutionException("fornecedorId inválido.");
            }

            var nomeSignatario = Limitar(Texto(payload["signatarioNome"], string.Empty), 200);
            var emailSignatario = Texto(payload["signatarioEmail"], string.Empty);
            var motivo = Limitar(Texto(payload["motivo"], string.Empty), 500);
            if (nomeSignatario.Length == 0) { throw new InvalidPluginExecutionException("Informe o nome do signatário."); }
            var erroEmail = FichaClicksignEnvio.ValidarEmail(emailSignatario);
            if (erroEmail.Length > 0) { throw new InvalidPluginExecutionException(erroEmail); }
            if (motivo.Length == 0) { throw new InvalidPluginExecutionException("Informe o motivo do reenvio."); }

            // Só o representante assina (a DGT deixou de assinar em dez/2026):
            // basta o modelo. clicksignSignatarioDgt* na configuração são ignorados.
            if (_clicksignModelo.Length == 0)
            {
                throw new InvalidPluginExecutionException(_configuracao.Invalida
                    ? ConfiguracaoNaoSegura.AvisoInvalida
                    : "Envio ao Clicksign não configurado: informe clicksignModelo na Configuração não segura do passo dgt_ConsultarFornecedor.");
            }

            var temAssinatura = ColunaExiste(sistema, TabelaFornecedor, "dgt_assinaturaid") && ColunaExiste(sistema, TabelaFornecedor, "dgt_assinaturastatus");
            var colunas = new List<string>
            {
                "dgt_name", "dgt_protocolo", "dgt_status", "dgt_ativo", "dgt_tiposolicitacao", "dgt_nomefantasia", "dgt_cnpj",
                "dgt_inscricaoestadual", "dgt_inscricaomunicipal", "dgt_endereco", "dgt_cidade", "dgt_uf", "dgt_cep",
                "dgt_telefone", "dgt_site", "dgt_emailpedidos", "dgt_portedeclarado", "dgt_porte",
                "dgt_categoriafornecimento", "dgt_descricaofornecimento",
                "dgt_contatocomercial", "dgt_contatofiscal", "dgt_contatofinanceiro", "dgt_contatointegridade",
                "dgt_quadrosocietario", "dgt_regimetributario", "dgt_faixafaturamento", "dgt_anexosimples",
                "dgt_previsaomudancaregime", "dgt_questionario", "dgt_certificacoes", "dgt_detalhamentopositivas",
                "dgt_declaracoes"
            };
            if (temAssinatura) { colunas.Add("dgt_assinaturaid"); }

            // Como sistema: o quadro societário e o CNPJ são colunas protegidas.
            var f = sistema.Retrieve(TabelaFornecedor, id, new ColumnSet(colunas.ToArray()));
            Func<string, string> col = nome => (f.GetAttributeValue<string>(nome) ?? string.Empty).Trim();

            var bloqueio = FichaClicksignEnvio.Bloqueio(col("dgt_status"), f.GetAttributeValue<bool?>("dgt_ativo"));
            if (bloqueio.Length > 0) { throw new InvalidPluginExecutionException(bloqueio); }

            var protocolo = col("dgt_protocolo");
            if (protocolo.Length == 0)
            {
                throw new InvalidPluginExecutionException("Fornecedor sem protocolo: o retorno do Clicksign não teria como ser vinculado a ele.");
            }

            var integracao = IntegracaoComum.Ler(sistema, IntegracaoComum.Clicksign, tracing);
            if (integracao.Segredo.Length == 0)
            {
                throw new InvalidPluginExecutionException("Token do Clicksign não configurado: salve-o na tela Integrações (registro CLICKSIGN).");
            }
            var baseUrl = IntegracaoComum.Escolher(integracao.Url, UrlClicksignPadrao).TrimEnd('/');
            var erroUrl = IntegracaoComum.ValidarUrl(baseUrl);
            if (erroUrl.Length > 0) { throw new InvalidPluginExecutionException("Endereço do Clicksign (Integrações): " + erroUrl); }

            var parametros = new ParametrosEnvioFicha
            {
                Dados = new DadosFichaEnvio
                {
                    Protocolo = protocolo,
                    TipoSolicitacao = col("dgt_tiposolicitacao"),
                    RazaoSocial = col("dgt_name"),
                    NomeFantasia = col("dgt_nomefantasia"),
                    Cnpj = col("dgt_cnpj"),
                    InscricaoEstadual = col("dgt_inscricaoestadual"),
                    InscricaoMunicipal = col("dgt_inscricaomunicipal"),
                    Endereco = col("dgt_endereco"),
                    Cidade = col("dgt_cidade"),
                    Uf = col("dgt_uf"),
                    Cep = col("dgt_cep"),
                    Telefone = col("dgt_telefone"),
                    Site = col("dgt_site"),
                    EmailPedidos = col("dgt_emailpedidos"),
                    // Porte declarado na ficha; sem ele, o da Receita.
                    Porte = col("dgt_portedeclarado").Length > 0 ? col("dgt_portedeclarado") : col("dgt_porte"),
                    CategoriaFornecimento = col("dgt_categoriafornecimento"),
                    DescricaoFornecimento = col("dgt_descricaofornecimento"),
                    ContatoComercial = col("dgt_contatocomercial"),
                    ContatoFiscal = col("dgt_contatofiscal"),
                    ContatoFinanceiro = col("dgt_contatofinanceiro"),
                    ContatoIntegridade = col("dgt_contatointegridade"),
                    QuadroSocietarioJson = col("dgt_quadrosocietario"),
                    RegimeTributario = col("dgt_regimetributario"),
                    FaixaFaturamento = col("dgt_faixafaturamento"),
                    AnexoSimples = col("dgt_anexosimples"),
                    PrevisaoMudancaRegime = col("dgt_previsaomudancaregime"),
                    QuestionarioJson = col("dgt_questionario"),
                    Certificacoes = col("dgt_certificacoes"),
                    DetalhamentoPositivas = col("dgt_detalhamentopositivas"),
                    DeclaracoesJson = col("dgt_declaracoes")
                },
                Representante = new Signatario { Nome = nomeSignatario, Email = emailSignatario.Trim() },
                ChaveModelo = _clicksignModelo,
                EnvelopeAnteriorId = temAssinatura ? col("dgt_assinaturaid") : string.Empty,
                DataEnvio = HojeBrasilia()
            };

            ResultadoEnvioFicha enviado;
            try
            {
                enviado = FichaClicksignEnvio.Enviar(new ClicksignHttp(baseUrl, integracao.Segredo), parametros);
            }
            catch (FalhaClicksign ex)
            {
                // A mensagem já vem sem token, e-mail e CPF.
                tracing.Trace("Clicksign: reenvio da ficha não concluído: {0}", ex.Message);
                throw new InvalidPluginExecutionException(ex.Message);
            }
            tracing.Trace("Clicksign: ficha reenviada (envelope criado; anterior cancelado: {0}; avisos: {1}).", enviado.AnteriorCancelado, enviado.Avisos.Count);

            var atualizacao = new Entity(TabelaFornecedor, id);
            atualizacao["dgt_declaracoes"] = FichaFornecedorClicksign
                .MarcarReenviada(FichaFornecedorClicksign.LerDeclaracoes(col("dgt_declaracoes")), HojeBrasilia())
                .ToString(Formatting.None);
            if (temAssinatura)
            {
                atualizacao["dgt_assinaturaid"] = Limitar(enviado.EnvelopeId, 100);
                atualizacao["dgt_assinaturastatus"] = FichaClicksignEnvio.StatusEnviada;
            }
            else
            {
                enviado.Avisos.Add("Colunas da assinatura ainda não existem (rode de novo criar-tabelas-fornecedores.ps1): o envelope não ficou gravado no cadastro.");
            }

            try
            {
                sistema.Update(atualizacao);
            }
            catch (Exception ex)
            {
                // O envelope já foi enviado: avisa em vez de falhar.
                tracing.Trace("Clicksign: envelope enviado, mas o cadastro não foi atualizado: {0}", ex.Message);
                enviado.Avisos.Add("Envelope enviado, mas o cadastro não foi atualizado (situação da assinatura). Avise o administrador.");
            }

            RegistrarHistorico(sistema, id, "Ficha reenviada para assinatura",
                $"Protocolo {protocolo}: ficha reenviada para assinatura no Clicksign (representante legal).\n" +
                $"Motivo: {FichaClicksignEnvio.SemDadosPessoais(motivo)}" +
                (parametros.EnvelopeAnteriorId.Length > 0
                    ? (enviado.AnteriorCancelado ? "\nEnvelope anterior cancelado." : "\nEnvelope anterior não cancelado (conferir no Clicksign).")
                    : string.Empty),
                usuario);

            return new JObject
            {
                ["ok"] = true,
                ["envelopeId"] = enviado.EnvelopeId,
                ["avisos"] = new JArray(enviado.Avisos.Cast<object>().ToArray())
            };
        }

        // ------------------------------------------------------------
        // Sugestão da IA na conferência ("A conferir")
        // Regras em SugestaoDocumentoIa.cs. NUNCA registra (trace, log,
        // histórico, Dataverse) o arquivo, o base64 ou a resposta da IA:
        // só modelo, tokens e motivo de parada. O único registro gravado é
        // o consumo em dgt_iaconsumo (sem conteúdo), como nas outras IAs.
        // ------------------------------------------------------------
        private JObject SugerirDocumentoIa(IOrganizationService sistema, ITracingService tracing, JObject payload, Guid usuarioId)
        {
            if (!_iaConferencia)
            {
                throw new InvalidPluginExecutionException("A sugestão por IA na conferência está desligada (iaConferenciaDocumentos).");
            }

            Guid fornecedorId, documentoId;
            if (!Guid.TryParse(Texto(payload["fornecedorId"], string.Empty), out fornecedorId)) { throw new InvalidPluginExecutionException("fornecedorId inválido."); }
            if (!Guid.TryParse(Texto(payload["documentoId"], string.Empty), out documentoId)) { throw new InvalidPluginExecutionException("documentoId inválido."); }

            // O base64 é lido direto do token (Texto() faria cópias e trims).
            var base64 = payload["conteudoBase64"]?.Type == JTokenType.String ? ((string)payload["conteudoBase64"] ?? string.Empty).Trim() : string.Empty;
            var mime = SugestaoDocumentoIa.Mime(Texto(payload["mimeType"], string.Empty), Texto(payload["arquivoNome"], string.Empty));
            var invalido = SugestaoDocumentoIa.ValidarArquivo(mime, base64);
            if (invalido.Length > 0) { throw new InvalidPluginExecutionException(invalido); }

            // O documento precisa ser deste fornecedor e estar "A conferir".
            var consultaDoc = new QueryExpression(TabelaDocumento) { ColumnSet = new ColumnSet("dgt_situacao"), TopCount = 1 };
            consultaDoc.Criteria.AddCondition("dgt_fornecedordocumentoid", ConditionOperator.Equal, documentoId);
            consultaDoc.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
            var documento = sistema.RetrieveMultiple(consultaDoc).Entities.FirstOrDefault();
            if (documento == null || documento.GetAttributeValue<string>("dgt_situacao") != DocumentosRecebidosFornecedor.SituacaoAConferir)
            {
                throw new InvalidPluginExecutionException("Documento não encontrado entre os \"A conferir\" deste fornecedor. Atualize a tela.");
            }

            // Tipos ativos da EMPRESA (tipo de colaborador nunca entra no Conferir).
            var consultaTipos = new QueryExpression(TabelaTipo) { ColumnSet = new ColumnSet("dgt_name") };
            consultaTipos.Criteria.AddCondition("dgt_ativo", ConditionOperator.Equal, true);
            if (ColunaExiste(sistema, TabelaTipo, "dgt_aplicaa"))
            {
                var aplica = new FilterExpression(LogicalOperator.Or);
                aplica.AddCondition("dgt_aplicaa", ConditionOperator.Null);
                aplica.AddCondition("dgt_aplicaa", ConditionOperator.NotEqual, "Colaborador");
                consultaTipos.Criteria.AddFilter(aplica);
            }
            var tipos = sistema.RetrieveMultiple(consultaTipos).Entities
                .Select(t => new TipoDocumentoIa { Id = t.Id.ToString(), Nome = Limitar(t.GetAttributeValue<string>("dgt_name"), 150) })
                .Where(t => t.Nome.Length > 0)
                .ToList();
            if (tipos.Count == 0)
            {
                throw new InvalidPluginExecutionException("Nenhum tipo de documento ativo para sugerir.");
            }

            // Chave, área, limite e consumo: como as outras IAs do portal.
            var configIa = IaComum.LerConfiguracao(sistema, tracing);
            var chave = IaComum.ObterChave(configIa, string.Empty);
            if (string.IsNullOrWhiteSpace(chave))
            {
                throw new InvalidPluginExecutionException("Chave da IA não configurada: salve-a em Indicadores › Administrar IA.");
            }
            var area = IaComum.ResolverArea(sistema, usuarioId,
                IaComum.AreaDaFuncionalidade(sistema, configIa, "fornecedores", _areaSuprimentos, tracing), tracing);
            IaComum.VerificarLimite(sistema, configIa, area, tracing);

            var corpo = SugestaoDocumentoIa.Pedido(_iaModelo, _iaEsforco, tipos, mime, base64);

            string conteudo;
            int codigo;
            using (var requisicao = new HttpRequestMessage(HttpMethod.Post, UrlClaude))
            {
                requisicao.Headers.Add("x-api-key", chave);
                requisicao.Headers.Add("anthropic-version", VersaoApiClaude);
                requisicao.Headers.Add("anthropic-beta", SugestaoDocumentoIa.BetaFallback);
                requisicao.Content = new StringContent(corpo.ToString(Formatting.None), Encoding.UTF8, "application/json");
                try
                {
                    using (var resposta = HttpIa.SendAsync(requisicao).GetAwaiter().GetResult())
                    {
                        codigo = (int)resposta.StatusCode;
                        conteudo = resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                    }
                }
                catch (Exception ex)
                {
                    tracing.Trace("Sugestão IA: falha de rede ou tempo esgotado ({0}).", ex.GetType().Name);
                    throw new InvalidPluginExecutionException("A IA não respondeu a tempo. Confira o documento manualmente ou tente de novo.");
                }
            }

            if (codigo < 200 || codigo >= 300)
            {
                // Só o código: o corpo de erro não é registrado.
                tracing.Trace("Sugestão IA: Anthropic respondeu {0}.", codigo);
                throw new InvalidPluginExecutionException(
                    codigo == 401 || codigo == 403 ? "A IA recusou a chave configurada (Indicadores › Administrar IA)."
                    : codigo == 429 ? "Limite de uso da IA atingido. Tente de novo em alguns minutos."
                    : codigo == 413 ? SugestaoDocumentoIa.MensagemArquivoGrande
                    : $"A IA respondeu com erro ({codigo}). Confira o documento manualmente.");
            }

            JObject uso;
            try
            {
                uso = JObject.Parse(conteudo)["usage"] as JObject ?? new JObject();
            }
            catch (JsonException)
            {
                uso = new JObject();
            }
            var entrada = (int?)uso["input_tokens"] ?? 0;
            var saida = (int?)uso["output_tokens"] ?? 0;
            IaComum.RegistrarConsumo(sistema, configIa, usuarioId, area, "Fornecedores", "Sugestão na conferência de documento",
                _iaModelo, entrada, saida, tracing);

            SugestaoIa sugestao;
            try
            {
                sugestao = SugestaoDocumentoIa.InterpretarResposta(conteudo, tipos);
            }
            catch (FormatException ex)
            {
                tracing.Trace("Sugestão IA: resposta não aproveitada ({0}).", ex.Message);
                throw new InvalidPluginExecutionException(ex.Message + " Confira o documento manualmente.");
            }

            // CNPJ do fornecedor (coluna protegida, lida como sistema): só a comparação volta.
            var fornecedor = sistema.Retrieve(TabelaFornecedor, fornecedorId, new ColumnSet("dgt_cnpj"));
            var confere = SugestaoDocumentoIa.CnpjConfere(fornecedor.GetAttributeValue<string>("dgt_cnpj"), sugestao.CnpjsEncontrados);

            tracing.Trace("Sugestão IA ok · modelo {0} · tokens {1}/{2} · tipo {3} · CNPJ {4}.",
                _iaModelo, entrada, saida, sugestao.TipoId != null ? "sugerido" : "sem tipo",
                confere.HasValue ? (confere.Value ? "confere" : "não confere") : "não encontrado");

            return SugestaoDocumentoIa.RespostaAoPortal(sugestao, confere);
        }

        // Cliente HTTP real do Clicksign. Token só no cabeçalho
        // Authorization (sem "Bearer"); nada é registrado.
        private sealed class ClicksignHttp : IClicksignHttp
        {
            private readonly string _baseUrl;
            private readonly string _token;

            internal ClicksignHttp(string baseUrl, string token)
            {
                _baseUrl = baseUrl;
                _token = token;
            }

            public RespostaClicksign Enviar(string metodo, string caminho, string contentType, string corpo)
            {
                using (var requisicao = new HttpRequestMessage(new HttpMethod(metodo), $"{_baseUrl}/{caminho}"))
                {
                    requisicao.Headers.TryAddWithoutValidation("Authorization", _token);
                    requisicao.Headers.TryAddWithoutValidation("Accept", FichaClicksignEnvio.ContentTypeJsonApi);
                    if (!string.IsNullOrEmpty(corpo))
                    {
                        requisicao.Content = new StringContent(corpo, Encoding.UTF8);
                        // Sem "charset": o JSON:API recusa outros parâmetros no media type.
                        requisicao.Content.Headers.ContentType = MediaTypeHeaderValue.Parse(contentType);
                    }
                    using (var resposta = Http.SendAsync(requisicao).GetAwaiter().GetResult())
                    {
                        return new RespostaClicksign
                        {
                            Status = (int)resposta.StatusCode,
                            Corpo = resposta.Content == null ? string.Empty : resposta.Content.ReadAsStringAsync().GetAwaiter().GetResult()
                        };
                    }
                }
            }
        }

        // Homologação: a ficha que chega abre um ciclo novo na coluna
        // "Ficha recebida" se o fornecedor não tem ciclo em aberto. A etapa
        // segue o motor de fluxos (SUP-HOM) no portal; aqui o ciclo nasce
        // SEM instância, mas já com a etapa e a área Suprimentos
        // (PrepararCicloParaFluxo) para o aviso da 1ª etapa sair. Sem a
        // tabela (script ainda não rodado), só registra no rastreamento.
        private static void AbrirCicloSeNecessario(IOrganizationService sistema, ITracingService tracing, Guid fornecedorId, string motivo, string protocolo, string usuario, string siglaSuprimentos,
            string razaoSocial, string linkPortal)
        {
            try
            {
                var consulta = new QueryExpression(TabelaCiclo) { ColumnSet = new ColumnSet("dgt_concluidoem", "dgt_numero") };
                consulta.Criteria.AddCondition("dgt_fornecedor", ConditionOperator.Equal, fornecedorId);
                var ciclos = sistema.RetrieveMultiple(consulta).Entities;
                if (ciclos.Any(c => !c.GetAttributeValue<DateTime?>("dgt_concluidoem").HasValue)) { return; }

                var numero = ciclos.Count == 0 ? 1 : ciclos.Max(c => c.GetAttributeValue<int?>("dgt_numero") ?? 0) + 1;
                var ciclo = new Entity(TabelaCiclo);
                ciclo["dgt_name"] = Limitar($"Ciclo {numero} — {motivo}", 200);
                ciclo["dgt_fornecedor"] = new EntityReference(TabelaFornecedor, fornecedorId);
                ciclo["dgt_numero"] = numero;
                ciclo["dgt_motivo"] = Limitar(motivo, 60);
                ciclo["dgt_etapa"] = "Ficha recebida";
                ciclo["dgt_etapadesde"] = DateTime.UtcNow;
                ciclo["dgt_protocolo"] = Limitar(protocolo, 30);
                ciclo["dgt_resultadohomologacao"] = "Pendente";
                ciclo["dgt_responsavelnome"] = Limitar(usuario, 200);
                var cicloId = sistema.Create(ciclo);
                var areaId = PrepararCicloParaFluxo(sistema, tracing, cicloId, siglaSuprimentos);
                if (areaId.HasValue)
                {
                    AvisarFichaRecebida(sistema, tracing, cicloId, areaId.Value, razaoSocial, protocolo, motivo, linkPortal);
                }

                RegistrarHistorico(sistema, fornecedorId, "Homologação: ciclo aberto",
                    $"Ciclo {numero} ({motivo}) aberto na coluna \"Ficha recebida\" pela ficha {protocolo}.", usuario);
            }
            catch (Exception ex)
            {
                tracing.Trace("Ficha: ciclo de homologação não aberto: {0}", ex.Message);
            }
        }

        // Colunas do motor (dgt_etapaatual, dgt_responsaveisetapa). Em
        // separado: sem elas (script não rodado) ou sem a área cadastrada,
        // o ciclo continua aberto e o portal resolve ao abrir.
        // Devolve a área Supply encontrada (para o aviso por e-mail).
        private static Guid? PrepararCicloParaFluxo(IOrganizationService sistema, ITracingService tracing, Guid cicloId, string siglaSuprimentos)
        {
            Guid? areaId = null;
            try
            {
                var sigla = string.IsNullOrWhiteSpace(siglaSuprimentos) ? HomologacaoFornecedor.SiglaSuprimentosPadrao : siglaSuprimentos.Trim();
                var consulta = new QueryExpression("dgt_area") { ColumnSet = new ColumnSet("dgt_name", "dgt_sigla"), TopCount = 1 };
                consulta.Criteria.AddCondition("dgt_sigla", ConditionOperator.Equal, sigla);
                var area = sistema.RetrieveMultiple(consulta).Entities.FirstOrDefault();

                // Sem as colunas do fluxo (script não rodado): não tenta gravar.
                // Chamada que falha dentro do plugin desfaz a transação inteira.
                if (!ColunaExiste(sistema, TabelaCiclo, "dgt_etapaatual") || !ColunaExiste(sistema, TabelaCiclo, "dgt_responsaveisetapa"))
                {
                    tracing.Trace("Ficha: colunas do fluxo ainda não existem no ciclo.");
                    return null;
                }

                var atualizacao = new Entity(TabelaCiclo, cicloId);
                atualizacao["dgt_etapaatual"] = HomologacaoFornecedor.EtapaInicial;
                if (area != null)
                {
                    areaId = area.Id;
                    atualizacao["dgt_responsaveisetapa"] = HomologacaoFornecedor.ResponsaveisDaArea(area.Id, sigla, area.GetAttributeValue<string>("dgt_name"));
                }
                else
                {
                    tracing.Trace("Ficha: área de sigla {0} não encontrada; o ciclo fica sem responsáveis até ser aberto no portal.", sigla);
                }
                sistema.Update(atualizacao);
            }
            catch (Exception ex)
            {
                tracing.Trace("Ficha: ciclo aberto sem as colunas do fluxo: {0}", ex.Message);
            }
            return areaId;
        }

        // A coluna existe? Consulta de metadados que NÃO falha quando a
        // tabela ou a coluna não existem (devolve vazio).
        private static bool ColunaExiste(IOrganizationService sistema, string tabela, string coluna)
        {
            var consulta = new EntityQueryExpression
            {
                Criteria = new MetadataFilterExpression(LogicalOperator.And),
                Properties = new MetadataPropertiesExpression("LogicalName", "Attributes"),
                AttributeQuery = new AttributeQueryExpression
                {
                    Criteria = new MetadataFilterExpression(LogicalOperator.And),
                    Properties = new MetadataPropertiesExpression("LogicalName")
                }
            };
            consulta.Criteria.Conditions.Add(new MetadataConditionExpression("LogicalName", MetadataConditionOperator.Equals, tabela));
            consulta.AttributeQuery.Criteria.Conditions.Add(new MetadataConditionExpression("LogicalName", MetadataConditionOperator.Equals, coluna));
            var resposta = (RetrieveMetadataChangesResponse)sistema.Execute(new RetrieveMetadataChangesRequest { Query = consulta });
            return resposta.EntityMetadata.Any(e => e.Attributes != null && e.Attributes.Any(a => a.LogicalName == coluna));
        }

        // Aviso "Ficha recebida" a cada membro ativo da área Supply, pela
        // fila padrão de e-mails do portal (dgt_implemail). Quem envia é o
        // fluxo central do Power Automate. Falha aqui não impede a ficha.
        private static void AvisarFichaRecebida(IOrganizationService sistema, ITracingService tracing, Guid cicloId, Guid areaId,
            string razaoSocial, string protocolo, string motivo, string linkPortal)
        {
            try
            {
                if (!ColunaExiste(sistema, "dgt_implemail", "dgt_status"))
                {
                    tracing.Trace("Ficha: fila de e-mails (dgt_implemail) não existe; aviso não enviado.");
                    return;
                }
                var comRemetente = ColunaExiste(sistema, "dgt_implemail", "dgt_remetente");

                var vinculos = new QueryExpression("dgt_usuarioarea") { ColumnSet = new ColumnSet("dgt_usuario", "dgt_ativo") };
                vinculos.Criteria.AddCondition("dgt_area", ConditionOperator.Equal, areaId);
                var usuarios = sistema.RetrieveMultiple(vinculos).Entities
                    .Where(v => v.GetAttributeValue<bool?>("dgt_ativo") != false)
                    .Select(v => v.GetAttributeValue<EntityReference>("dgt_usuario"))
                    .Where(u => u != null)
                    .Select(u => u.Id)
                    .Distinct()
                    .ToList();

                var emails = new List<string>();
                foreach (var usuarioId in usuarios)
                {
                    var u = sistema.Retrieve("dgt_usuario", usuarioId, new ColumnSet("dgt_email", "dgt_ativo"));
                    var email = (u.GetAttributeValue<string>("dgt_email") ?? string.Empty).Trim();
                    if (u.GetAttributeValue<bool?>("dgt_ativo") != false && email.Contains("@") && !emails.Contains(email, StringComparer.OrdinalIgnoreCase))
                    {
                        emails.Add(email);
                    }
                }

                var assunto = HomologacaoFornecedor.AssuntoFichaRecebida(razaoSocial, protocolo);
                var corpo = HomologacaoFornecedor.CorpoFichaRecebida(razaoSocial, protocolo, motivo, linkPortal);

                foreach (var email in emails)
                {
                    var linha = new Entity("dgt_implemail");
                    linha["dgt_name"] = assunto;
                    linha["dgt_para"] = Limitar(email, 320);
                    linha["dgt_corpo"] = corpo;
                    linha["dgt_tipo"] = HomologacaoFornecedor.TipoEmailFichaRecebida;
                    linha["dgt_motivo"] = HomologacaoFornecedor.MotivoFichaRecebida(cicloId, email);
                    linha["dgt_status"] = "Pendente";
                    if (comRemetente)
                    {
                        linha["dgt_remetente"] = HomologacaoFornecedor.RemetenteFornecedores;
                    }
                    sistema.Create(linha);
                }

                if (emails.Count == 0)
                {
                    tracing.Trace("Ficha: nenhum membro ativo com e-mail na área Supply; aviso não enviado.");
                }
            }
            catch (Exception ex)
            {
                tracing.Trace("Ficha: aviso por e-mail não gravado na fila: {0}", ex.Message);
            }
        }

        // Obrigatórios da categoria que o fornecedor precisa ENVIAR
        // (os ligados a uma consulta automática a DGT emite sozinha).
        private static List<string> DocumentosParaEnviar(IOrganizationService sistema, string categoria)
        {
            var consulta = new QueryExpression(TabelaTipo) { ColumnSet = new ColumnSet("dgt_name", "dgt_categorias", "dgt_codigoconsulta", "dgt_ordem") };
            consulta.Criteria.AddCondition("dgt_ativo", ConditionOperator.Equal, true);
            consulta.Criteria.AddCondition("dgt_obrigatorio", ConditionOperator.Equal, true);
            // Tipos de COLABORADOR (dgt_aplicaa) não são documentos da empresa:
            // ficam fora da lista do e-mail ao fornecedor.
            if (ColunaExiste(sistema, TabelaTipo, "dgt_aplicaa"))
            {
                var empresa = new FilterExpression(LogicalOperator.Or);
                empresa.AddCondition("dgt_aplicaa", ConditionOperator.Null);
                empresa.AddCondition("dgt_aplicaa", ConditionOperator.NotEqual, "Colaborador");
                consulta.Criteria.AddFilter(empresa);
            }
            // Documento feito pela DGT (ex.: código de ética e conduta): fica no
            // checklist, mas não se pede ao fornecedor.
            if (ColunaExiste(sistema, TabelaTipo, "dgt_providenciadodgt"))
            {
                consulta.ColumnSet.AddColumn("dgt_providenciadodgt");
            }
            consulta.AddOrder("dgt_ordem", OrderType.Ascending);

            return sistema.RetrieveMultiple(consulta).Entities
                .Where(t => string.IsNullOrWhiteSpace(t.GetAttributeValue<string>("dgt_codigoconsulta")))
                .Where(t => t.GetAttributeValue<bool?>("dgt_providenciadodgt") != true)
                // A ficha assinada é obrigatória, mas chega pelo Clicksign:
                // não se pede ao fornecedor.
                .Where(t => !FichaFornecedorClicksign.NomesTipoFichaAssinada.Contains(
                    (t.GetAttributeValue<string>("dgt_name") ?? string.Empty).Trim(), StringComparer.OrdinalIgnoreCase))
                // Nomes atuais dos dois lados ("Terceirizado em campo" = externo).
                .Where(t => CategoriasFornecedor.TipoSeAplica(t.GetAttributeValue<string>("dgt_categorias"), categoria))
                .Select(t => t.GetAttributeValue<string>("dgt_name") ?? string.Empty)
                .Where(n => n.Length > 0)
                .ToList();
        }

        // Regras em CategoriasFornecedor (prestador externo/interno, dez/2026).
        private static string CategoriaInterna(string declarada) => CategoriasFornecedor.DaFicha(declarada);

        private static string Campo(JObject origem, string nome, int tamanho) =>
            origem == null ? string.Empty : Limitar(Texto(origem[nome], string.Empty), tamanho);

        private static void Preencher(Entity registro, string coluna, string valor)
        {
            if (!string.IsNullOrWhiteSpace(valor)) { registro[coluna] = valor; }
        }

        // Aceita lista JSON ou texto do Forms (["a","b"] ou "a;b").
        private static List<string> Lista(JToken token)
        {
            if (token is JArray arr)
            {
                return arr.Select(t => Texto(t, string.Empty)).Where(t => t.Length > 0).ToList();
            }
            var texto = Texto(token, string.Empty);
            if (texto.StartsWith("[", StringComparison.Ordinal))
            {
                try { return Lista(JArray.Parse(texto)); }
                catch (JsonException) { /* segue como texto */ }
            }
            return texto.Split(new[] { ';' }, StringSplitOptions.RemoveEmptyEntries).Select(t => t.Trim()).Where(t => t.Length > 0).ToList();
        }

        private static string ContatoFicha(JObject c)
        {
            if (c == null) { return string.Empty; }
            var nome = Juntar(" — ", Campo(c, "nome", 150), Campo(c, "cargo", 100));
            var partes = new[] { nome, Campo(c, "email", 150), Campo(c, "telefone", 40) }.Select(v => v.Replace("|", "/")).ToArray();
            return partes.Any(p => p.Length > 0) ? Limitar(string.Join(" | ", partes), 500) : string.Empty;
        }

        private static string SimNao(string valor)
        {
            var v = SemAcento(valor).Trim().ToUpperInvariant();
            return v.StartsWith("S", StringComparison.Ordinal) ? "Sim" : v.StartsWith("N", StringComparison.Ordinal) ? "Não" : string.Empty;
        }

        private static string RespostaQuestionario(string valor)
        {
            var v = SemAcento(valor).Trim().ToUpperInvariant();
            if (v == "SIM" || v == "S") { return "Sim"; }
            if (v == "NAO" || v == "N") { return "Não"; }
            return v.Length == 0 ? string.Empty : "Não se aplica / Não sei";
        }

        private static bool Aceite(JToken token) => FichaFornecedorClicksign.Aceite(token);

        private static void RegistrarHistorico(IOrganizationService sistema, Guid fornecedorId, string acao, string descricao, string usuario)
        {
            var linha = new Entity(TabelaHistorico);
            linha["dgt_name"] = Limitar(acao, 200);
            linha["dgt_fornecedor"] = new EntityReference(TabelaFornecedor, fornecedorId);
            linha["dgt_descricao"] = Limitar(descricao, 4000);
            linha["dgt_usuarionome"] = Limitar(usuario, 200);
            sistema.Create(linha);
        }

        private static bool EhCertidao(string codigo) => Certidoes.Any(c => c.Codigo == codigo);

        private static DateTime HojeBrasilia() =>
            DateTime.SpecifyKind(DateTime.UtcNow.AddHours(-3).Date, DateTimeKind.Unspecified);

        private static string SemAcento(string texto)
        {
            var decomposto = (texto ?? string.Empty).Normalize(NormalizationForm.FormD);
            var sb = new StringBuilder(decomposto.Length);
            foreach (var ch in decomposto)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark) { sb.Append(ch); }
            }
            return sb.ToString().Normalize(NormalizationForm.FormC);
        }

        // ------------------------------------------------------------
        // Gravação e auxiliares
        // ------------------------------------------------------------

        private static Guid RegistrarConsulta(IOrganizationService sistema, Guid fornecedorId, string tipo, string resultado, string resumo, string fonte, string usuario)
        {
            var linha = new Entity(TabelaConsulta);
            linha["dgt_name"] = Limitar($"{tipo} — {resultado}", 200);
            linha["dgt_fornecedor"] = new EntityReference(TabelaFornecedor, fornecedorId);
            linha["dgt_tipo"] = tipo;
            linha["dgt_resultado"] = Limitar(resultado, 100);
            linha["dgt_resumo"] = Limitar(resumo, 4000);
            linha["dgt_fonte"] = Limitar(fonte, 100);
            linha["dgt_executadopor"] = Limitar(usuario, 200);
            return sistema.Create(linha);
        }

        private static string[] LerConsultas(JObject payload)
        {
            var lista = payload["consultas"] as JArray;
            if (lista == null)
            {
                return new[] { "cnpj", "sancoes" };
            }

            var pedidas = new List<string>();
            foreach (var item in lista.Select(c => ((string)c ?? string.Empty).Trim().ToLowerInvariant()))
            {
                if (item == "certidoes") { pedidas.AddRange(Certidoes.Select(c => c.Codigo)); }
                else if (item == "complementares") { pedidas.AddRange(ConsultasComplementares.Todas.Select(c => c.Codigo)); }
                else if (item == "cnpj" || item == "sancoes" || EhCertidao(item) || ConsultasComplementares.EhComplementar(item)) { pedidas.Add(item); }
            }

            var consultas = pedidas.Distinct().ToArray();
            if (consultas.Length == 0)
            {
                throw new InvalidPluginExecutionException(
                    "Informe consultas: \"cnpj\", \"sancoes\", \"certidoes\", \"complementares\" ou " +
                    string.Join(", ", Certidoes.Select(c => $"\"{c.Codigo}\"")) + ".");
            }
            return consultas;
        }

        private static string NomeUsuario(IOrganizationService sistema, Guid usuarioId)
        {
            try
            {
                var usuario = sistema.Retrieve("systemuser", usuarioId, new ColumnSet("fullname"));
                return usuario.GetAttributeValue<string>("fullname") ?? "Automação";
            }
            catch (Exception)
            {
                return "Automação";
            }
        }

        public static string NormalizarCnpj(string valor) =>
            Regex.Replace((valor ?? string.Empty).ToUpperInvariant(), "[^0-9A-Z]", string.Empty);

        // Numérico e alfanumérico (valor do caractere = ASCII − 48).
        public static bool CnpjValido(string cnpj)
        {
            if (cnpj == null || !Regex.IsMatch(cnpj, "^[0-9A-Z]{12}[0-9]{2}$"))
            {
                return false;
            }
            if (cnpj.Distinct().Count() == 1)
            {
                return false;
            }
            var dv1 = Digito(cnpj.Substring(0, 12), PesosDv1);
            var dv2 = Digito(cnpj.Substring(0, 12) + dv1.ToString(CultureInfo.InvariantCulture), PesosDv2);
            return cnpj.Substring(12) == $"{dv1}{dv2}";
        }

        private static int Digito(string baseCnpj, int[] pesos)
        {
            var soma = 0;
            for (var i = 0; i < pesos.Length; i++)
            {
                soma += (baseCnpj[i] - 48) * pesos[i];
            }
            var resto = soma % 11;
            return resto < 2 ? 0 : 11 - resto;
        }

        private static string Texto(JToken token, string padrao)
        {
            if (token == null || token.Type == JTokenType.Null)
            {
                return padrao;
            }
            // Datas ISO viram texto ISO (antes saíam entre aspas e eram recusadas).
            var valor = FichaFornecedorClicksign.TextoDoToken(token);
            return string.IsNullOrWhiteSpace(valor) ? padrao : valor.Trim();
        }

        private static string Juntar(string separador, params string[] partes) =>
            string.Join(separador, partes.Where(p => !string.IsNullOrWhiteSpace(p)));

        private static string Limitar(string valor, int tamanho)
        {
            var v = (valor ?? string.Empty).Trim();
            return v.Length > tamanho ? v.Substring(0, tamanho) : v;
        }

        private static string Mascarar(string texto) =>
            Cpf.Replace(texto ?? string.Empty, "[dado removido]");

        private static string Normalizar(string texto) =>
            Regex.Replace((texto ?? string.Empty).ToUpperInvariant(), @"\s+", " ").Trim();

        private static DateTime? DataIso(string valor)
        {
            DateTime data;
            return DateTime.TryParseExact((valor ?? string.Empty).Length >= 10 ? valor.Substring(0, 10) : valor,
                "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out data)
                ? (DateTime?)DateTime.SpecifyKind(data, DateTimeKind.Unspecified)
                : null;
        }

        private static DateTime? DataBr(string valor)
        {
            DateTime data;
            return DateTime.TryParseExact(valor ?? string.Empty, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out data)
                ? (DateTime?)data.Date
                : null;
        }
    }
}
