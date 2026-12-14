/*
 * DGT CRM | Fases 23/24 — Oportunidade ↔ Proposta Técnica no Portal DGT
 * Recurso da Web: dgt_/integracao/oportunidade_portal.js
 * Registro: formulário da Oportunidade, OnLoad -> DGT.Portal.Oportunidade.onLoad (passar contexto de execução)
 *
 *  - Oportunidade NOVA: ao salvar pela primeira vez, abre o documento da Proposta Técnica no Portal
 *    (aviso "proposta-tecnica", com os campos da oportunidade).
 *  - Travas e avisos por etapa vêm de Configurações › Metas de etapa (sem código):
 *      "Portal: etapas que liberam a saída"  a oportunidade só sai da etapa com o documento do Portal
 *                                             numa dessas etapas (ou concluído). Gestor pode avançar assim mesmo.
 *      "Portal: exige DEIP para sair"         só sai com a DEIP principal vinculada.
 *      "Portal: aviso enviado ao sair"        ao sair (avançar), envia esse aviso ao Portal (ex.: deip-enviada),
 *                                             que conclui a etapa "Aguardando CRM" correspondente.
 *  - DEIP: com o documento em "Aguardando CRM: DEIP" e a DEIP principal vinculada, a DEIP vai sozinha
 *    ao Portal (ao abrir ou salvar a oportunidade), qualquer que seja a etapa do CRM.
 *  - "Enviar para a Proposta Técnica" (seção Portal DGT): sem documento, abre; com o documento numa
 *    espera "Aguardando CRM: ...", envia o aviso dela (ex.: reenviar a DEIP depois de ajustes).
 *  - Travas do Portal não têm exceção pelo CRM: só o Portal libera (ou a Meta de etapa é alterada).
 *  - Situação, etapa, código, link e parecer voltam sozinhos do Portal (campos "Portal").
 * Validação de interface (como as demais travas do funil).
 */
window.DGT = window.DGT || {};
window.DGT.Portal = window.DGT.Portal || {};
window.DGT.Portal.Oportunidade = (function () {
    "use strict";

    var ROTA_ABRIR = "proposta-tecnica";
    var ROTA_DEIP = "deip-enviada";
    var ETAPA_PORTAL_DEIP = "Aguardando CRM: DEIP";
    // Espera do Portal → aviso que a conclui.
    var ESPERAS = { "aguardando crm: deip": "deip-enviada", "aguardando crm: apresentacao de solucoes": "apresentacao-concluida" };
    var enviandoDeip = false;
    var CONCLUIDO = "Concluído";
    var PAPEIS_LIBERAM = ["DGT - Gestor", "Administrador do Sistema", "System Administrator"];
    var F = "@OData.Community.Display.V1.FormattedValue";
    var MODALIDADE_POR_ORIGEM = { 776330005: "Edital / licitação", 776330004: "Adesão a ata", 776330001: "Aditivo de contrato" };
    var UFS = { "rio grande do sul": "RS", "santa catarina": "SC", "parana": "PR", "sao paulo": "SP" };
    var ROTULO_AVISO = { "proposta-tecnica": "abertura da Proposta Técnica", "deip-enviada": "DEIP", "apresentacao-concluida": "Apresentação de Soluções concluída" };
    var liberado = false;
    var etapaAnterior = "";
    var regras = null;

    function norm(s) { return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase(); }
    function semChaves(id) { return (id || "").replace(/[{}]/g, "").toLowerCase(); }
    function val(fc, n) { var a = fc.getAttribute(n); return a ? a.getValue() : null; }
    function setVal(fc, n, v) { var a = fc.getAttribute(n); if (a) { a.setValue(v); a.setSubmitMode("always"); } }
    function iso(d) { function z(n) { return (n < 10 ? "0" : "") + n; } return d ? d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) : ""; }
    function alerta(texto) { return Xrm.Navigation.openAlertDialog({ title: "Proposta Técnica — Portal DGT", text: texto }); }
    function etapaAtiva(fc) { var e = fc.data.process && fc.data.process.getActiveStage(); return e ? e.getName() : ""; }
    function lista(texto) { return (texto || "").split(/[;\n]+/).map(function (s) { return norm(s); }).filter(function (s) { return !!s; }); }
    function pode(nomes) {
        var ok = false;
        Xrm.Utility.getGlobalContext().userSettings.roles.forEach(function (r) { if (nomes.indexOf(r.name) >= 0) { ok = true; } });
        return ok;
    }
    function ler(tabela, id, consulta) {
        if (!id) { return Promise.resolve(null); }
        return Xrm.WebApi.retrieveRecord(tabela, semChaves(id), consulta || "").catch(function () { return null; });
    }
    function uf(valor) {
        var v = (valor || "").trim();
        if (/^[A-Za-z]{2}$/.test(v)) { v = v.toUpperCase(); return ["RS", "SC", "PR", "SP"].indexOf(v) >= 0 ? v : "Outro"; }
        return UFS[norm(v)] || (v ? "Outro" : "");
    }
    function primeiro(registro, nomes) {
        for (var i = 0; i < nomes.length; i++) { if (registro && typeof registro[nomes[i]] === "string" && registro[nomes[i]].trim()) { return registro[nomes[i]].trim(); } }
        return "";
    }
    function resumoDiagnostico(d) {
        if (!d) { return ""; }
        var chaves = Object.keys(d).filter(function (k) { return k.indexOf("@") < 0 && typeof d[k] === "string"; });
        var direto = chaves.filter(function (k) { return /resumo/i.test(k) && d[k].trim(); })[0];
        if (direto) { return d[direto].trim(); }
        for (var i = 0; i < chaves.length; i++) {
            var t = d[chaves[i]].trim();
            if (t.charAt(0) === "{" && t.indexOf("resumo_executivo") > 0) {
                try { var j = JSON.parse(t); if (j.resumo_executivo) { return String(j.resumo_executivo); } } catch (e) { /* segue */ }
            }
        }
        return "";
    }

    // ------------------------------------------------------------ regras por etapa (Metas de etapa)
    function carregarRegras() {
        if (regras) { return Promise.resolve(regras); }
        return Xrm.WebApi.retrieveMultipleRecords("dgt_metaetapa", "?$select=dgt_name,dgt_metadias,dgt_portalliberaem,dgt_portalexigedeip,dgt_portalsinal")
            .catch(function () { return Xrm.WebApi.retrieveMultipleRecords("dgt_metaetapa", "?$select=dgt_name,dgt_metadias"); })
            .then(function (r) { regras = r.entities; return regras; })
            .catch(function () { regras = []; return regras; });
    }
    function regraDa(etapa) {
        return (regras || []).filter(function (m) { return norm(m.dgt_name) === norm(etapa); })[0] || null;
    }

    // DEIP da oportunidade: a DEIP principal (campo) ou, sem ela, a DEIP ativa mais recente
    // ligada à oportunidade (criada pela aba DEIPs / "Criar DEIP").
    function deipDa(fc) {
        var campo = val(fc, "dgt_deipprincipalid");
        if (campo && campo.length) { return Promise.resolve(semChaves(campo[0].id)); }
        if (!fc.data.entity.getId()) { return Promise.resolve(null); }
        var opId = semChaves(fc.data.entity.getId());
        return Xrm.WebApi.retrieveRecord("opportunity", opId, "?$select=_dgt_deipprincipalid_value")
            .then(function (r) { return r._dgt_deipprincipalid_value || null; })
            .catch(function () { return null; })
            .then(function (principal) {
                if (principal) { return principal; }
                return Xrm.WebApi.retrieveMultipleRecords("dgt_deip",
                    "?$select=dgt_deipid&$filter=_dgt_oportunidadeid_value eq " + opId + " and statecode eq 0&$orderby=createdon desc&$top=1")
                    .then(function (r) { return r.entities.length ? r.entities[0].dgt_deipid : null; })
                    .catch(function () { return null; });
            });
    }

    // Aviso que a espera atual do Portal pede (vazio se o documento não está esperando o CRM).
    function avisoDaEspera(fc) {
        return ESPERAS[norm(val(fc, "dgt_portaletapa"))] || "";
    }

    // Última alteração da DEIP (a própria DEIP ou um item dela).
    function alteradaEm(deipId) {
        return Promise.all([
            ler("dgt_deip", deipId, "?$select=modifiedon"),
            Xrm.WebApi.retrieveMultipleRecords("dgt_deipitem", "?$select=modifiedon&$filter=_dgt_deipid_value eq " + semChaves(deipId) + "&$orderby=modifiedon desc&$top=1")
                .then(function (r) { return r.entities[0] || null; }).catch(function () { return null; })
        ]).then(function (r) {
            var datas = r.filter(function (x) { return x && x.modifiedon; }).map(function (x) { return new Date(x.modifiedon).getTime(); });
            return datas.length ? Math.max.apply(null, datas) : 0;
        });
    }

    // DEIP pendente para a espera "Aguardando CRM: DEIP": envia sozinha (ao abrir/salvar, ao
    // atualizar a grade de DEIPs e ao avançar). Primeira vez: sempre. DEIP devolvida pela
    // Arquitetura: reenvia sozinha quando a DEIP (ou um item) foi alterada depois do último envio.
    function enviarDeipSePendente(fc) {
        if (enviandoDeip || !fc.data.entity.getId() || avisoDaEspera(fc) !== ROTA_DEIP) {
            return Promise.resolve();
        }
        enviandoDeip = true;
        var opId = semChaves(fc.data.entity.getId());
        return deipDa(fc).then(function (deipId) {
            if (!deipId) {
                // Só cobra a DEIP na etapa do CRM que a exige (Metas de etapa: "exige DEIP").
                var r = regraDa(etapaAtiva(fc));
                if (r && r.dgt_portalexigedeip) {
                    fc.ui.setFormNotification("Crie a DEIP desta oportunidade (aba DEIPs) para sair de \"" + etapaAtiva(fc) + "\": ela é enviada sozinha para a Arquitetura.", "WARNING", "dgt_portal_deip");
                }
                return;
            }
            fc.ui.clearFormNotification("dgt_portal_deip");
            if (val(fc, "dgt_portalrota") !== ROTA_DEIP) { return enviar(fc, ROTA_DEIP); }
            // Já enviada: só reenvia se foi corrigida depois do último envio.
            return Promise.all([alteradaEm(deipId), ler("opportunity", opId, "?$select=dgt_portalsolicitadoem")]).then(function (r) {
                var ultimoEnvio = r[1] && r[1].dgt_portalsolicitadoem ? new Date(r[1].dgt_portalsolicitadoem).getTime() : 0;
                if (r[0] && r[0] > ultimoEnvio) { return enviar(fc, ROTA_DEIP); }
                if (deipDevolvida(fc)) {
                    fc.ui.setFormNotification("Depois de corrigir a DEIP (aba DEIPs), salve-a: ela volta sozinha para a Arquitetura.", "INFO", "dgt_portal_deip");
                }
            });
        }).then(function () { enviandoDeip = false; }, function () { enviandoDeip = false; });
    }

    // ------------------------------------------------------------ DEIP → campos do Portal
    // Texto da opção (escolha ou múltipla escolha), "Sim/Não" e número, prontos para leitura.
    function fmt(r, n) {
        if (!r || r[n] === null || r[n] === undefined || r[n] === "") { return ""; }
        var t = r[n + F];
        if (typeof r[n] === "boolean") { return r[n] ? "Sim" : "Não"; }
        return String(t !== undefined && t !== null ? t : r[n]).replace(/;\s*/g, ", ").trim();
    }
    // Linhas "Rótulo: valor" só com o que foi preenchido.
    function linhas(r, campos) {
        return campos.map(function (c) { var v = fmt(r, c[0]); return v ? c[1] + ": " + v : ""; })
            .filter(function (t) { return !!t; }).join("\n");
    }
    function dadosDaDeip(dp, itens, ata, aditivo) {
        if (!dp) { return {}; }
        var solucoes = linhas(dp, [["dgt_escopoocr", "Leitura de placas (OCR)"], ["dgt_escopovideo", "Videomonitoramento"],
            ["dgt_escoposeguranca", "Segurança e acesso"], ["dgt_escopocentral", "Central e integração"], ["dgt_escoposervicos", "Serviços"]]);
        var infra = [
            linhas(dp, [["dgt_linkpontosresponsavel", "Links dos pontos — responsável"], ["dgt_linkpontostipo", "Links dos pontos — tipo"],
                ["dgt_linkpontosoperadora", "Links dos pontos — operadora"], ["dgt_linkpontosvelocidade", "Links dos pontos — velocidade"], ["dgt_linkpontosobs", "Links dos pontos — observações"]]),
            linhas(dp, [["dgt_linkcentralresponsavel", "Link da central — responsável"], ["dgt_linkcentraltipo", "Link da central — tipo"],
                ["dgt_linkcentraloperadora", "Link da central — operadora"], ["dgt_linkcentralvelocidade", "Link da central — velocidade"], ["dgt_linkcentralobs", "Link da central — outras informações"]]),
            linhas(dp, [["dgt_energiaresponsavel", "Energia — quem providencia"], ["dgt_energiacondicoes", "Energia — condições"],
                ["dgt_integracoes", "Integrações"], ["dgt_servidorgerenciador", "Servidor / gerenciador"], ["dgt_rackservidor", "Rack para servidor"], ["dgt_rackservidorobs", "Rack — observações"]])
        ].filter(function (t) { return !!t; }).join("\n\n");
        var apoio = linhas(dp, [["dgt_estacoestrabalho", "Estações de trabalho"], ["dgt_estacoestrabalhoqtd", "Estações de trabalho — qtd."],
            ["dgt_monitoresvideowall", "Monitores de videowall"], ["dgt_monitoresvideowallqtd", "Monitores de videowall — qtd."],
            ["dgt_mobilia", "Mobília"], ["dgt_mobiliafinalidade", "Mobília — qtd./finalidade"],
            ["dgt_arcondicionado", "Condicionador de ar"], ["dgt_arcondicionadoqtd", "Condicionador de ar — qtd."], ["dgt_preferenciaproduto", "Preferência de produto"]]);
        var solucao = linhas(dp, [["dgt_qtdpontos", "Quantidade de pontos"], ["dgt_camerasporponto", "Câmeras por ponto"],
            ["dgt_tiposcameras", "Tipos de câmeras"], ["dgt_softwares", "Softwares"]]);
        var tabela = (itens || []).map(function (i) {
            return { categoria: fmt(i, "dgt_categoria"), descricao: fmt(i, "dgt_descricao") || fmt(i, "dgt_name"),
                quantidade: fmt(i, "dgt_quantidade"), unidade: fmt(i, "dgt_unidade"), observacao: fmt(i, "dgt_observacao") };
        });
        var complemento = [
            ata ? "Adesão à Ata\n" + linhas(ata, [["dgt_numeroata", "Ata"], ["dgt_orgaogerenciador", "Órgão gerenciador"], ["dgt_orgaoparticipante", "Órgão participante"],
                ["dgt_objetoata", "Objeto"], ["dgt_fornecedor", "Fornecedor"], ["dgt_vigenciainicio", "Início da vigência"], ["dgt_vigenciafim", "Fim da vigência"],
                ["dgt_itensquantitativos", "Itens e quantitativos"], ["dgt_valorreferencia", "Valor de referência"], ["dgt_tabelaanexada", "Tabela anexada"],
                ["dgt_situacaocomplemento", "Situação"], ["dgt_observacoes", "Observações"]]) : "",
            aditivo ? "Aditivo contratual\n" + linhas(aditivo, [["dgt_numerocontrato", "Contrato"], ["dgt_contratante", "Contratante"], ["dgt_contratado", "Contratado"],
                ["dgt_tipoaditivo", "Tipo de aditivo"], ["dgt_descricao", "Descrição"], ["dgt_justificativa", "Justificativa"],
                ["dgt_vigenciaoriginalfim", "Vigência original (fim)"], ["dgt_vigenciarevisadafim", "Vigência revisada (fim)"],
                ["dgt_valororiginal", "Valor original"], ["dgt_valoralterado", "Valor alterado"], ["dgt_itensafetados", "Itens afetados"],
                ["dgt_tabelaanexada", "Tabela anexada"], ["dgt_situacaocomplemento", "Situação"], ["dgt_observacoes", "Observações"]]) : ""
        ].filter(function (t) { return !!t; }).join("\n\n");
        return {
            deipObjeto: fmt(dp, "dgt_objeto"),
            deipModalidade: fmt(dp, "dgt_modalidade"),
            deipSolucoes: solucoes,
            deipSolucao: solucao,
            deipItens: tabela.length ? JSON.stringify(tabela) : "",
            deipInfraestrutura: infra,
            deipApoio: apoio,
            deipComplemento: complemento,
            deipResponsavelTecnico: fmt(dp, "_dgt_responsaveltecnicoid_value"),
            deipLink: Xrm.Utility.getGlobalContext().getCurrentAppUrl() + "&pagetype=entityrecord&etn=dgt_deip&id=" + semChaves(dp.dgt_deipid)
        };
    }
    function listaDe(tabela, filtro) {
        return Xrm.WebApi.retrieveMultipleRecords(tabela, "?$filter=" + filtro).then(function (r) { return r.entities; }).catch(function () { return []; });
    }

    // ------------------------------------------------------------ Conta (município) › Cliente potencial (secretaria/órgão)
    var CAMPO_CLIENTE = "dgt_clientepotencialid";
    function clienteCigam(fc) { return val(fc, CAMPO_CLIENTE) || val(fc, "parentaccountid"); }

    // ------------------------------------------------------------ pacote para o Portal
    function montarPacote(fc, rota) {
        var opId = semChaves(fc.data.entity.getId());
        var conta = val(fc, "parentaccountid"), contato = val(fc, "parentcontactid"), dono = val(fc, "ownerid");
        var clientePot = val(fc, CAMPO_CLIENTE);
        var origem = val(fc, "dgt_origemoportunidade");

        return Promise.all([deipDa(fc), carregarRegras()]).then(function (base) {
            var deipId = base[0];
            return Promise.all([
                ler("account", conta && conta[0].id, "?$select=name,dgt_codigocigam,dgt_municipiodereferencia,dgt_ufdereferencia,dgt_codigoibgedomunicipio,_dgt_municipioid_value,_dgt_regiaoid_value,_dgt_areaatuacaoid_value"),
                ler("contact", contato && contato[0].id, "?$select=fullname,jobtitle,emailaddress1,telephone1,mobilephone,dgt_codigocigam"),
                dono && dono[0].entityType === "systemuser" ? ler("systemuser", dono[0].id, "?$select=fullname,internalemailaddress,dgt_representantecigam") : Promise.resolve(null),
                ler("dgt_deip", deipId),
                conta ? Xrm.WebApi.retrieveMultipleRecords("dgt_diagnosticoseguranca",
                    "?$filter=_dgt_cliente_value eq " + semChaves(conta[0].id) + " and dgt_statusanaliseia eq 727100002&$orderby=dgt_datageracaoia desc&$top=1")
                    .then(function (r) { return r.entities[0] || null; }).catch(function () { return null; }) : Promise.resolve(null),
                Xrm.WebApi.retrieveRecord("opportunity", opId, "?$select=dgt_numero,description").catch(function () { return {}; }),
                deipId ? listaDe("dgt_deipitem", "_dgt_deipid_value eq " + semChaves(deipId) + " and statecode eq 0&$orderby=createdon asc") : Promise.resolve([]),
                deipId ? listaDe("dgt_deipadesaoata", "_dgt_deipid_value eq " + semChaves(deipId) + " and statecode eq 0&$orderby=createdon desc&$top=1") : Promise.resolve([]),
                deipId ? listaDe("dgt_deipaditivocontratual", "_dgt_deipid_value eq " + semChaves(deipId) + " and statecode eq 0&$orderby=createdon desc&$top=1") : Promise.resolve([]),
                ler("account", clientePot && clientePot[0].id, "?$select=name,dgt_codigocigam")
            ]);
        }).then(function (r) {
            var acc = r[0] || {}, ct = r[1] || {}, us = r[2] || {}, dp = r[3], diag = r[4], op = r[5] || {};
            var deipDados = dadosDaDeip(dp, r[6], (r[7] || [])[0], (r[8] || [])[0]);
            var meta = regraDa(etapaAtiva(fc));
            var prazo = null;
            if (meta && meta.dgt_metadias != null) { prazo = new Date(); prazo.setDate(prazo.getDate() + meta.dgt_metadias); }
            var temp = fc.getAttribute("dgt_temperatura");
            var origemAttr = fc.getAttribute("dgt_origemoportunidade");
            var escopoDeip = primeiro(dp, ["dgt_escopodetalhado", "dgt_escopo", "dgt_descricaoescopo", "dgt_escopoprojeto", "dgt_descricao", "dgt_objetodescricao", "dgt_observacoes"]);
            var fechamento = val(fc, "estimatedclosedate");
            var pacote = {
                _aviso: rota,
                _etapaCrm: etapaAtiva(fc),
                numeroCrm: op.dgt_numero || "",
                idOportunidadeCrm: opId,
                linkCrm: Xrm.Utility.getGlobalContext().getCurrentAppUrl() + "&pagetype=entityrecord&etn=opportunity&id=" + opId,
                oportunidade: val(fc, "name") || "",
                origemCrm: origemAttr ? (origemAttr.getText() || "") : "",
                canal: "Público",
                modalidade: MODALIDADE_POR_ORIGEM[origem] || "Proposta Técnica",
                valorEstimado: val(fc, "estimatedvalue"),
                dataPrevistaFechamento: iso(fechamento),
                temperatura: temp ? (temp.getText() || "") : "",
                dataEntrada: rota === ROTA_ABRIR ? iso(new Date()) : "",
                prazoEntrega: rota === ROTA_ABRIR ? iso(prazo) : "",
                executivoVendas: us.internalemailaddress || "",
                executivoEmail: us.internalemailaddress || "",
                cliente: (r[9] && r[9].name) ? r[9].name + " — " + (acc.name || (conta ? conta[0].name : "")) : (acc.name || (conta ? conta[0].name : "")),
                conta: acc.name || (conta ? conta[0].name : ""),
                clientePotencial: (r[9] && r[9].name) || "",
                cigamCliente: (r[9] ? r[9].dgt_codigocigam : acc.dgt_codigocigam) || "",
                cigamContato: ct.dgt_codigocigam || "",
                cigamRepresentante: us.dgt_representantecigam || "",
                municipio: acc.dgt_municipiodereferencia || acc["_dgt_municipioid_value" + F] || "",
                uf: uf(acc["dgt_ufdereferencia" + F] || ""),
                codigoIbge: acc.dgt_codigoibgedomunicipio ? String(acc.dgt_codigoibgedomunicipio) : "",
                regiao: acc["_dgt_regiaoid_value" + F] || "",
                areaAtuacao: acc["_dgt_areaatuacaoid_value" + F] || "",
                contatoNome: ct.fullname || "",
                contatoCargo: ct.jobtitle || "",
                contatoEmail: ct.emailaddress1 || "",
                contatoTelefone: ct.telephone1 || ct.mobilephone || "",
                deip: dp ? (dp.dgt_name || "") : "",
                deipSituacao: dp ? (dp["dgt_situacao" + F] || "") : "",
                tiposProjetoDeip: dp ? String(dp["dgt_tipoprojeto" + F] || "").replace(/;\s*/g, ", ") : "",
                escopo: escopoDeip || op.description || "",
                diagnosticoIa: resumoDiagnostico(diag)
            };
            Object.keys(deipDados).forEach(function (k) { pacote[k] = deipDados[k]; });
            Object.keys(pacote).forEach(function (k) { if (pacote[k] === null || pacote[k] === undefined || pacote[k] === "") { delete pacote[k]; } });
            return pacote;
        });
    }

    // Histórico na linha do tempo: anotação na oportunidade (o que o CRM fez; o Portal grava o dele).
    function anotar(id, assunto, texto) {
        if (!id) { return Promise.resolve(); }
        var quem = "";
        try { quem = Xrm.Utility.getGlobalContext().userSettings.userName || ""; } catch (e) { quem = ""; }
        var agora = new Date();
        function z(n) { return (n < 10 ? "0" : "") + n; }
        var quando = z(agora.getDate()) + "/" + z(agora.getMonth() + 1) + " " + z(agora.getHours()) + ":" + z(agora.getMinutes());
        return Xrm.WebApi.createRecord("annotation", {
            subject: assunto.substring(0, 500),
            notetext: quando + (quem ? " · " + quem : "") + (texto ? ": " + texto : ""),
            "objectid_opportunity@odata.bind": "/opportunities(" + semChaves(id) + ")"
        }).catch(function () { /* histórico é complementar: não interrompe o processo */ });
    }

    // Grava o pacote direto no registro (Web API, sem salvar o formulário: assim não colide com um
    // salvamento em andamento, como no primeiro salvamento ou na troca de etapa). O fluxo
    // "DGT - Enviar oportunidade ao Portal" leva o pacote ao Portal.
    function enviar(fc, rota) {
        var id = semChaves(fc.data.entity.getId());
        if (!id) { return alerta("Salve a oportunidade antes de enviar ao Portal DGT."); }
        var rotulo = ROTULO_AVISO[rota] || rota;
        fc.ui.setFormNotification("Enviando ao Portal DGT: " + rotulo + "…", "INFO", "dgt_portal");
        var campos;
        return montarPacote(fc, rota).then(function (pacote) {
            campos = {
                dgt_portalrota: rota,
                dgt_portalpayload: JSON.stringify(pacote),
                dgt_portalsolicitadoem: new Date().toISOString(),
                dgt_portalmensagem: "Aviso enviado ao Portal: " + rotulo + "."
            };
            if (rota === ROTA_ABRIR) { campos.dgt_portalsituacao = "Aguardando envio"; }
            return Xrm.WebApi.updateRecord("opportunity", id, campos);
        }).then(function () {
            // Mostra no formulário sem marcá-lo para salvar de novo.
            Object.keys(campos).forEach(function (n) {
                var a = fc.getAttribute(n);
                if (!a) { return; }
                a.setValue(n === "dgt_portalsolicitadoem" ? new Date(campos[n]) : campos[n]);
                a.setSubmitMode("never");
            });
            fc.ui.setFormNotification("Enviado ao Portal DGT (" + rotulo + "). A situação aparece na seção Portal DGT em alguns minutos.", "INFO", "dgt_portal");
            fc.ui.clearFormNotification("dgt_portal_ajuste");
            if (rota === ROTA_DEIP) { concluirTarefasDeip(id); }
            var detalhe = rota === ROTA_DEIP && campos.dgt_portalpayload ? (function () {
                try { var p = JSON.parse(campos.dgt_portalpayload); return (p.deip ? "DEIP \"" + p.deip + "\"" : "DEIP") + " enviada para a avaliação da Arquitetura."; } catch (e) { return ""; }
            })() : "";
            anotar(id, "CRM → Portal DGT: " + rotulo, detalhe || ("Aviso enviado ao Portal (" + rotulo + ")."));
        }).catch(function (e) {
            fc.ui.setFormNotification("Não foi possível enviar ao Portal: " + (e.message || String(e)), "ERROR", "dgt_portal");
        });
    }

    // Botão "Enviar ao Portal": abre o documento ou reenvia a DEIP, conforme a situação.
    function enviarManual(fc) {
        var codigo = val(fc, "dgt_portalcodigo"), etapaPortal = val(fc, "dgt_portaletapa") || "", situacao = val(fc, "dgt_portalsituacao") || "";
        if (!codigo || situacao === "Cancelado") {
            if (val(fc, "dgt_portalsolicitadoem") && val(fc, "dgt_portalrota") === ROTA_ABRIR && !codigo && situacao !== "Falha no envio") {
                return Xrm.Navigation.openConfirmDialog({ title: "Proposta Técnica — Portal DGT", text: "A abertura no Portal já foi pedida e ainda não voltou. Pedir de novo? (O Portal não cria dois documentos para a mesma oportunidade.)" })
                    .then(function (r) { if (r.confirmed) { return enviar(fc, ROTA_ABRIR); } });
            }
            return enviar(fc, ROTA_ABRIR);
        }
        var aviso = avisoDaEspera(fc);
        if (aviso === ROTA_DEIP) {
            return deipDa(fc).then(function (deipId) {
                if (!deipId) { return alerta("Crie a DEIP desta oportunidade (aba DEIPs) antes de enviá-la ao Portal."); }
                return enviar(fc, ROTA_DEIP);
            });
        }
        if (aviso) {
            return Xrm.Navigation.openConfirmDialog({ title: "Proposta Técnica — Portal DGT", text: "A Proposta Técnica " + codigo + " está em \"" + etapaPortal + "\". Enviar agora o aviso \"" + (ROTULO_AVISO[aviso] || aviso) + "\"?" })
                .then(function (r) { if (r.confirmed) { return enviar(fc, aviso); } });
        }
        return alerta("A Proposta Técnica " + codigo + " está em \"" + (etapaPortal || situacao) + "\" no Portal DGT. Não há nada a enviar agora: o Portal avança sozinho quando a oportunidade muda de etapa.");
    }

    // ------------------------------------------------------------ travas ao avançar de etapa
    function onPreStageChange(ctx) {
        var fc = ctx.getFormContext(), args = ctx.getEventArgs();
        if (liberado) { liberado = false; return; }
        if (args.getDirection() !== "Next") { return; }
        var regra = regraDa(etapaAtiva(fc));
        if (!regra) { return; }

        var liberaEm = lista(regra.dgt_portalliberaem);
        var etapaPortal = val(fc, "dgt_portaletapa") || "", situacao = val(fc, "dgt_portalsituacao") || "", codigo = val(fc, "dgt_portalcodigo");
        var portalOk = !liberaEm.length || situacao === CONCLUIDO || liberaEm.indexOf(norm(etapaPortal)) >= 0;

        if (regra.dgt_portalexigedeip && !val(fc, "dgt_deipprincipalid")) {
            // O campo pode não estar no formulário: confere no registro antes de barrar.
            args.preventDefault();
            deipDa(fc).then(function (deipId) {
                if (!deipId) { alerta("Para sair de \"" + etapaAtiva(fc) + "\" a oportunidade precisa ter uma DEIP (aba DEIPs): os dados dela vão para a Arquitetura de Soluções no Portal DGT."); return; }
                if (!portalOk) { barrar(fc, etapaPortal, situacao, codigo, regra); return; }
                // DEIP ainda não enviada à Arquitetura: envia antes de avançar.
                enviarDeipSePendente(fc).then(function () { avancar(fc); });
            });
            return;
        }
        if (!portalOk) { args.preventDefault(); barrar(fc, etapaPortal, situacao, codigo, regra); }
    }

    function barrar(fc, etapaPortal, situacao, codigo, regra) {
        var esperadas = (regra.dgt_portalliberaem || "").split(/[;\n]+/).map(function (s) { return s.trim(); }).filter(function (s) { return !!s; });
        var texto = (codigo
            ? "A Proposta Técnica " + codigo + " está em \"" + (etapaPortal || situacao || "?") + "\" no Portal DGT."
            : "A Proposta Técnica ainda não foi aberta no Portal DGT" + (situacao ? " (situação: " + situacao + ")" : "") + ".") +
            " Para sair de \"" + etapaAtiva(fc) + "\" ela precisa estar em: " + esperadas.join(", ") + ".";
        // Sem exceção pelo CRM: quem libera é o Portal (a Arquitetura conclui a etapa lá).
        if (avisoDaEspera(fc) !== ROTA_DEIP) { alerta(texto); return; }
        // A Arquitetura aguarda a DEIP: se ela existe e ainda não foi, envia agora.
        deipDa(fc).then(function (deipId) {
            if (!deipId) { alerta(texto + " A Arquitetura aguarda a DEIP: crie a DEIP desta oportunidade (aba DEIPs)."); return; }
            if (val(fc, "dgt_portalrota") === ROTA_DEIP) {
                alerta(texto + " A DEIP já foi enviada: aguarde a avaliação da Arquitetura no Portal (ou, depois de ajustes, use \"Enviar para a Proposta Técnica\").");
                return;
            }
            return enviar(fc, ROTA_DEIP).then(function () {
                alerta(texto + " A DEIP foi enviada agora à Arquitetura; a etapa é liberada quando ela for aprovada no Portal.");
            });
        });
    }

    function avancar(fc) {
        liberado = true;
        fc.data.process.moveNext(function (status) { if (status !== "success") { liberado = false; alerta("Não foi possível avançar a etapa (" + status + ")."); } });
    }

    // Depois de avançar: envia o aviso configurado para a etapa que ficou para trás.
    function onStageChange(ctx) {
        var fc = ctx.getFormContext(), args = ctx.getEventArgs();
        var saiu = etapaAnterior;
        etapaAnterior = etapaAtiva(fc);
        var volta = args && args.getDirection && args.getDirection() !== "Next";
        if (saiu && saiu !== etapaAnterior) {
            anotar(semChaves(fc.data.entity.getId()), "CRM: etapa " + (volta ? "voltou para" : "avançou para") + " \"" + etapaAnterior + "\"",
                (volta ? "Voltou de \"" : "Saiu de \"") + saiu + "\".");
        }
        if (volta) { return; }
        lembrarDeip(fc);
        var regra = regraDa(saiu);
        var sinal = regra && (regra.dgt_portalsinal || "").trim();
        if (!sinal) { return; }
        if (!val(fc, "dgt_portalcodigo")) {
            fc.ui.setFormNotification("O aviso \"" + (ROTULO_AVISO[sinal] || sinal) + "\" não foi enviado: a Proposta Técnica ainda não existe no Portal DGT.", "WARNING", "dgt_portal");
            return;
        }
        enviar(fc, sinal);
    }

    // Entrou numa etapa que só sai com a DEIP (Metas de etapa: "exige DEIP") e ainda não há DEIP:
    // cria a tarefa "DEIP: criar e enviar para a Arquitetura" para o dono (uma só).
    function lembrarDeip(fc) {
        var regra = regraDa(etapaAtiva(fc));
        var id = semChaves(fc.data.entity.getId());
        if (!regra || !regra.dgt_portalexigedeip || !id) { return; }
        deipDa(fc).then(function (deipId) {
            if (deipId) { return null; }
            return Xrm.WebApi.retrieveMultipleRecords("task", "?$select=activityid&$filter=_regardingobjectid_value eq " + id +
                " and statecode eq 0 and startswith(subject,'DEIP: criar')&$top=1").then(function (r) {
                if (r.entities.length) { return null; }
                var prazo = new Date(); prazo.setDate(prazo.getDate() + 3);
                var tarefa = {
                    subject: "DEIP: criar e enviar para a Arquitetura (" + (val(fc, "dgt_portalcodigo") || val(fc, "name") || "") + ")",
                    description: "A oportunidade está em \"" + etapaAtiva(fc) + "\", que só avança com a DEIP.\n\nCrie a DEIP na aba DEIPs: ela vai sozinha para a avaliação da Arquitetura. Esta tarefa é concluída no envio.",
                    scheduledend: prazo.toISOString(),
                    prioritycode: 1
                };
                var com = function (nav) { var t = JSON.parse(JSON.stringify(tarefa)); t[nav + "@odata.bind"] = "/opportunities(" + id + ")"; return t; };
                return Xrm.WebApi.createRecord("task", com("regardingobjectid_opportunity_task"))
                    .catch(function () { return Xrm.WebApi.createRecord("task", com("regardingobjectid_opportunity")); });
            });
        }).catch(function () { return null; });
    }

    // DEIP devolvida: o documento voltou para "Aguardando CRM: DEIP" com o parecer da Arquitetura.
    function deipDevolvida(fc) {
        var msg = val(fc, "dgt_portalmensagem");
        return norm(val(fc, "dgt_portaletapa")) === norm(ETAPA_PORTAL_DEIP) && !!msg && !/^Aviso enviado/.test(msg) ? msg : "";
    }

    function mostrarSituacao(fc) {
        var situacao = val(fc, "dgt_portalsituacao"), codigo = val(fc, "dgt_portalcodigo"), etapa = val(fc, "dgt_portaletapa"), msg = val(fc, "dgt_portalmensagem");
        fc.ui.clearFormNotification("dgt_portal");
        fc.ui.clearFormNotification("dgt_portal_ajuste");
        if (msg && /falha/i.test(situacao || "")) { fc.ui.setFormNotification("Portal DGT: " + msg, "ERROR", "dgt_portal"); return; }
        var parecer = deipDevolvida(fc);
        if (parecer) {
            fc.ui.setFormNotification("DEIP DEVOLVIDA PARA AJUSTES pela Arquitetura de Soluções (Proposta Técnica " + (codigo || "") + "). O que ajustar: " + parecer +
                " — Abra a DEIP na aba DEIPs, faça os ajustes e salve: ela volta sozinha para a Arquitetura.", "ERROR", "dgt_portal_ajuste");
            return;
        }
        if (codigo) {
            fc.ui.setFormNotification("Proposta Técnica " + codigo + " no Portal DGT: " + (situacao || "") + (etapa && situacao !== CONCLUIDO ? " — etapa " + etapa : "") + ".",
                situacao === CONCLUIDO ? "INFO" : "WARNING", "dgt_portal");
        }
    }

    // Reenvio da DEIP: conclui as tarefas "DEIP ..." abertas pelo fluxo de avisos.
    function concluirTarefasDeip(id) {
        return Xrm.WebApi.retrieveMultipleRecords("task", "?$select=activityid&$filter=_regardingobjectid_value eq " + id +
            " and statecode eq 0 and (startswith(subject,'DEIP devolvida') or startswith(subject,'DEIP: criar'))")
            .then(function (r) {
                return Promise.all(r.entities.map(function (t) {
                    return Xrm.WebApi.updateRecord("task", t.activityid, { statecode: 1, statuscode: 5 }).catch(function () { return null; });
                }));
            }).catch(function () { return null; });
    }

    // Campos do Portal: só leitura no formulário (quem preenche é o Portal / o fluxo).
    var CAMPOS_PORTAL = ["dgt_portalcodigo", "dgt_portalsituacao", "dgt_portaletapa", "dgt_portallink", "dgt_portalatualizadoem",
        "dgt_portalenviadoem", "dgt_portalmensagem", "dgt_portalanexos", "dgt_portalrota", "dgt_portalsolicitadoem", "dgt_portalpayload", "dgt_portalregistroid",
        "dgt_diagsituacao", "dgt_diagconcluidoem", "dgt_deipsituacaoportal", "dgt_deipparecer", "dgt_deipavaliadaem",
        "dgt_bomsituacao", "dgt_bomconcluidoem", "dgt_numerooportunidadecigam"];
    function travarCampos(fc) {
        CAMPOS_PORTAL.forEach(function (n) {
            var a = fc.getAttribute(n);
            if (a && a.controls) { a.controls.forEach(function (c) { if (c.setDisabled) { c.setDisabled(true); } }); }
        });
        // "Enviar para a Proposta Técnica" só aparece quando é preciso agir: falha no envio ou
        // abertura que não voltou do Portal. DEIP e avisos de etapa vão sozinhos.
        var codigo = val(fc, "dgt_portalcodigo"), situacao = val(fc, "dgt_portalsituacao") || "";
        var precisa = /falha/i.test(situacao) || situacao === "Cancelado" || (!codigo && !!fc.data.entity.getId());
        var b = fc.getAttribute("dgt_enviarproposta");
        if (b && b.controls) { b.controls.forEach(function (c) { if (c.setVisible) { c.setVisible(precisa); } }); }
    }

    // Códigos do CIGAM exigidos para criar a oportunidade no CIGAM quando a DEIP for aprovada.
    // Só avisa (não trava): Conta, contato e dono precisam estar vinculados ao CIGAM.
    function avisarCodigosCigam(fc) {
        if (val(fc, "dgt_numerooportunidadecigam")) { fc.ui.clearFormNotification("dgt_portal_cigam"); return Promise.resolve(); }
        var conta = clienteCigam(fc), contato = val(fc, "parentcontactid"), dono = val(fc, "ownerid");
        return Promise.all([
            ler("account", conta && conta[0].id, "?$select=dgt_codigocigam"),
            ler("contact", contato && contato[0].id, "?$select=dgt_codigocigam"),
            dono && dono[0].entityType === "systemuser" ? ler("systemuser", dono[0].id, "?$select=dgt_representantecigam") : Promise.resolve(null)
        ]).then(function (r) {
            var faltam = [];
            if (!conta || !(r[0] && r[0].dgt_codigocigam)) { faltam.push(val(fc, CAMPO_CLIENTE) ? "o Cliente potencial sem Código CIGAM" : "a Conta sem Código CIGAM"); }
            if (!contato) { faltam.push("sem contato na oportunidade"); }
            else if (!(r[1] && r[1].dgt_codigocigam)) { faltam.push("o contato sem Código CIGAM"); }
            if (!(r[2] && r[2].dgt_representantecigam)) { faltam.push("o dono sem código de representante no CIGAM"); }
            if (faltam.length) {
                fc.ui.setFormNotification("CIGAM: " + faltam.join(", ") + ". A oportunidade no CIGAM é criada quando a Arquitetura aprova a DEIP; sem esses códigos a aprovação não é concluída.", "WARNING", "dgt_portal_cigam");
            } else {
                fc.ui.clearFormNotification("dgt_portal_cigam");
            }
        }).catch(function () { /* aviso opcional */ });
    }

    // ---- trava: a oportunidade só é salva com Conta e contato vinculados ao CIGAM
    var cigamValidado = false, cigamOk = null;   // null = ainda não verificado
    function codigo(x) { return String(x || "").trim(); }
    function verificarCigamSalvar(fc, aoSalvar) {
        var porCliente = !!val(fc, CAMPO_CLIENTE), campoCliente = porCliente ? CAMPO_CLIENTE : "parentaccountid";
        var nomeCliente = porCliente ? "do Cliente potencial" : "da Conta";
        var conta = clienteCigam(fc), contato = val(fc, "parentcontactid");
        var ctlContato = fc.getControl("parentcontactid"), ctlConta = fc.getControl(campoCliente);
        ["parentaccountid", CAMPO_CLIENTE].forEach(function (n) { var c = fc.getControl(n); if (c && c.clearNotification) { c.clearNotification("dgt_cigam"); } });
        if (ctlContato && ctlContato.clearNotification) { ctlContato.clearNotification("dgt_cigam"); }
        if (ctlConta && ctlConta.clearNotification) { ctlConta.clearNotification("dgt_cigam"); }
        return Promise.all([
            ler("account", conta && conta[0].id, "?$select=dgt_codigocigam"),
            ler("contact", contato && contato[0].id, "?$select=dgt_codigocigam")
        ]).then(function (r) {
            var erros = [], cConta = codigo(r[0] && r[0].dgt_codigocigam), cContato = codigo(r[1] && r[1].dgt_codigocigam);
            if (!conta) { erros.push([null, "Informe a Conta (vinculada ao CIGAM)."]); }
            else if (!cConta) { erros.push([campoCliente, (porCliente ? "Este Cliente potencial não está vinculado" : "Esta Conta não está vinculada") + " ao CIGAM (sem Código CIGAM)."]); }
            if (!contato) { erros.push([null, "Informe o contato: ele precisa estar cadastrado no CIGAM."]); }
            else if (!cContato) { erros.push(["parentcontactid", "Este contato não está cadastrado no CIGAM (sem Código CIGAM). Escolha um contato " + nomeCliente + " que tenha Código CIGAM."]); }
            else if (cConta && cContato.split("-")[0] !== cConta) { erros.push(["parentcontactid", "Este contato é de outro cliente no CIGAM (" + cContato + "). Escolha um contato " + nomeCliente + " (" + cConta + ")."]); }
            erros.forEach(function (e) { var c = e[0] && fc.getControl(e[0]); if (c && c.setNotification) { c.setNotification(e[1], "dgt_cigam"); } });
            cigamOk = !erros.length;
            if (!aoSalvar) { erros = erros.filter(function (e) { return e[0]; }); }
            if (erros.length) {
                fc.ui.setFormNotification((aoSalvar ? "Não foi possível salvar: " : "CIGAM: ") + erros.map(function (e) { return e[1]; }).join(" "), "ERROR", "dgt_cigam_trava");
            } else {
                fc.ui.clearFormNotification("dgt_cigam_trava");
            }
            return !erros.length;
        });
    }
    // O resultado fica em cache (verificado ao abrir e ao trocar Conta/Cliente potencial/contato), porque o
    // Dynamics não aceita barrar e refazer o salvamento disparado pelo "Próximo Estágio" ou pelo salvamento automático.
    function onSaveCigam(ctx) {
        var fc = ctx.getFormContext(), args = ctx.getEventArgs();
        if (cigamValidado) { return; }
        var modo = args.getSaveMode ? args.getSaveMode() : 1;
        if (cigamOk === true) { return; }
        if (cigamOk === false) {
            if (modo === 70) { args.preventDefault(); return; }       // salvamento automático: só não salva
            args.preventDefault();
            verificarCigamSalvar(fc, true).catch(function () {});
            return;
        }
        // ainda não verificado: só no salvamento manual de uma oportunidade nova espera a verificação
        if (fc.ui.getFormType() !== 1 || [1, 2, 59].indexOf(modo) < 0) { return; }
        args.preventDefault();
        verificarCigamSalvar(fc, true).then(function (ok) {
            if (ok) {
                cigamValidado = true;
                fc.data.save().then(function () { cigamValidado = false; if (modo === 2) { fc.ui.close(); } }, function () { cigamValidado = false; });
            }
        }).catch(function () {
            fc.ui.setFormNotification("Não foi possível verificar os códigos CIGAM. Tente salvar de novo.", "ERROR", "dgt_cigam_trava");
        });
    }

    // ---- busca de contato: só os contatos da Conta escolhida que estão no CIGAM
    function filtrarContatos(fc) {
        var ctl = fc.getControl("parentcontactid");
        if (!ctl || !ctl.addPreSearch) { return; }
        ctl.addPreSearch(function () {
            if (ctl.clearNotification) { ctl.clearNotification("dgt_cigam"); }
            var conta = clienteCigam(fc);
            if (!conta) { return; }
            ctl.addCustomFilter('<filter type="and">' +
                '<condition attribute="parentcustomerid" operator="eq" value="' + semChaves(conta[0].id) + '" />' +
                '<condition attribute="dgt_codigocigam" operator="not-null" />' +
                '</filter>', "contact");
        });
    }

    // ---- etapas do processo de vendas: só o botão "Próximo Estágio", sem campos para preencher
    function ocultarCamposEtapas(fc) {
        try {
            fc.ui.controls.forEach(function (c) {
                var n = c.getName ? c.getName() : "";
                if (n.indexOf("header_process_") === 0 && c.setVisible) { c.setVisible(false); }
            });
        } catch (e) { /* sem processo no formulário */ }
    }

    // ---- Conta = município (customerid/parentaccountid, o Dynamics trata os dois como um só);
    //      Cliente potencial = secretaria/órgão (dgt_clientepotencialid), da mesma cidade ou filha da Conta.
    var municipioDaConta = null;
    function sincronizarClientePotencial(fc) {
        var conta = fc.getAttribute("parentaccountid"), cliente = fc.getAttribute("customerid");
        var pot = fc.getAttribute(CAMPO_CLIENTE), ctlPot = fc.getControl(CAMPO_CLIENTE);
        if (!conta) { return; }
        function lerMunicipio() {
            var c = conta.getValue();
            municipioDaConta = null;
            return ler("account", c && c[0].id, "?$select=_dgt_municipioid_value").then(function (a) { municipioDaConta = a && a._dgt_municipioid_value; });
        }
        function copiar() {
            var c = conta.getValue();
            if (!cliente || !c) { return; }
            var atual = cliente.getValue();
            if (!atual || semChaves(atual[0].id) !== semChaves(c[0].id)) { cliente.setValue([{ id: c[0].id, name: c[0].name, entityType: "account" }]); }
        }
        conta.addOnChange(function () {
            copiar();
            lerMunicipio().then(function () {
                var v = pot && pot.getValue(), c = conta.getValue();
                if (!v || !c) { return; }
                return ler("account", v[0].id, "?$select=_dgt_municipioid_value,_parentaccountid_value").then(function (a) {
                    var ok = a && (semChaves(a._parentaccountid_value) === semChaves(c[0].id) || (municipioDaConta && semChaves(a._dgt_municipioid_value) === semChaves(municipioDaConta)));
                    if (!ok) { pot.setValue(null); }
                });
            });
        });
        if (pot) { pot.addOnChange(function () { verificarCigamSalvar(fc).catch(function () {}); }); }
        if (ctlPot && ctlPot.addPreSearch) {
            ctlPot.addPreSearch(function () {
                var c = conta.getValue();
                if (!c) { return; }
                var id = semChaves(c[0].id);
                ctlPot.addCustomFilter('<filter type="and"><condition attribute="accountid" operator="ne" value="' + id + '" />' +
                    '<filter type="or"><condition attribute="parentaccountid" operator="eq" value="' + id + '" />' +
                    (municipioDaConta ? '<condition attribute="dgt_municipioid" operator="eq" value="' + semChaves(municipioDaConta) + '" />' : '') +
                    '</filter></filter>', "account");
            });
        }
        lerMunicipio();
        if (fc.ui.getFormType() === 1) { copiar(); }
    }

    function onLoad(ctx) {
        var fc = ctx.getFormContext();
        carregarRegras();
        mostrarSituacao(fc);
        travarCampos(fc);
        if (norm(val(fc, "dgt_portaletapa")) === "diagnostico tecnico") {
            fc.ui.setFormNotification("Diagnóstico técnico em elaboração pela Arquitetura no Portal DGT. A DEIP é criada depois dele, na Apresentação de Soluções (você recebe uma tarefa).", "INFO", "dgt_portal_deip");
        }
        etapaAnterior = etapaAtiva(fc);
        avisarCodigosCigam(fc);
        fc.data.entity.addOnPostSave(function () { avisarCodigosCigam(fc); });
        fc.data.entity.addOnSave(onSaveCigam);
        verificarCigamSalvar(fc).catch(function () { cigamOk = null; });
        filtrarContatos(fc);
        sincronizarClientePotencial(fc);
        ["parentaccountid", "parentcontactid"].forEach(function (n) {
            var a = fc.getAttribute(n);
            if (a) { a.addOnChange(function () { verificarCigamSalvar(fc).catch(function () {}); }); }
        });

        var botao = fc.getAttribute("dgt_enviarproposta");
        if (botao) {
            botao.addOnChange(function () {
                if (botao.getValue() !== true) { return; }
                botao.setValue(false);
                enviarManual(fc);
            });
        }

        // DEIP pendente para o Portal: envia ao abrir (se já vinculada) e depois de cada salvamento.
        carregarRegras().then(function () { return enviarDeipSePendente(fc); });
        fc.data.entity.addOnPostSave(function () { enviarDeipSePendente(fc); });
        // DEIP criada pela grade de DEIPs do formulário: ao atualizar a grade, envia sozinha.
        try {
            fc.ui.controls.forEach(function (c) {
                if (c.getControlType && c.getControlType() === "subgrid" && c.getEntityName && c.getEntityName() === "dgt_deip" && c.addOnLoad) {
                    c.addOnLoad(function () { enviarDeipSePendente(fc); });
                }
            });
        } catch (e) { /* sem grade de DEIP no formulário */ }

        // Oportunidade nova: abre a Proposta Técnica no primeiro salvamento.
        if (fc.ui.getFormType() === 1) {
            var aberta = false;
            fc.data.entity.addOnPostSave(function () {
                if (aberta || val(fc, "dgt_portalsolicitadoem") || val(fc, "dgt_portalcodigo")) { return; }
                aberta = true;
                enviar(fc, ROTA_ABRIR);
            });
        }

        ocultarCamposEtapas(fc);
        if (!fc.data || !fc.data.process) { return; }
        fc.data.process.addOnPreStageChange(onPreStageChange);
        fc.data.process.addOnStageChange(onStageChange);
        fc.data.process.addOnStageChange(function () { ocultarCamposEtapas(fc); });
        if (fc.data.process.addOnStageSelected) { fc.data.process.addOnStageSelected(function () { ocultarCamposEtapas(fc); }); }
    }

    return { onLoad: onLoad, enviar: enviar, enviarManual: enviarManual, montarPacote: montarPacote };
})();
