/* DGT CRM | DEIP só depois do Diagnóstico técnico concluído no Portal DGT.
   Web resource: dgt_/integracao/deip_trava.js — formulários da DEIP (principal e criação rápida).
   OnLoad: DGT.DeipTrava.onLoad | OnSave: DGT.DeipTrava.onSave | dgt_oportunidadeid OnChange: DGT.DeipTrava.onChange
   Só vale para DEIP NOVA (ou quando a oportunidade da DEIP é trocada); DEIP já existente edita normal. */
var DGT = window.DGT || {};
DGT.DeipTrava = (function () {
    "use strict";
    var NOTIF = "dgt_deip_trava";
    var LIBERADAS = ["aguardando crm: deip", "avaliacao da deip", "aguardando crm: apresentacao de solucoes", "criar b.o.m.", "b.o.m. concluido"];
    var estado = { checado: false, liberado: true, motivo: "", oportunidadeOriginal: "" };

    function norm(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase(); }
    function semChaves(id) { return String(id || "").replace(/[{}]/g, "").toLowerCase(); }
    function oportunidadeDe(fc) {
        var a = fc.getAttribute("dgt_oportunidadeid");
        var v = a ? a.getValue() : null;
        return v && v.length ? semChaves(v[0].id) : "";
    }
    // Precisa conferir? DEIP nova, ou DEIP existente cuja oportunidade foi trocada.
    function precisaConferir(fc) {
        var novo = fc.ui.getFormType() === 1;
        var op = oportunidadeDe(fc);
        return !!op && (novo || op !== estado.oportunidadeOriginal);
    }

    function conferir(fc) {
        fc.ui.clearFormNotification(NOTIF);
        estado.checado = false;
        if (!precisaConferir(fc)) { estado.checado = true; estado.liberado = true; return Promise.resolve(); }
        var op = oportunidadeDe(fc);
        return Xrm.WebApi.retrieveRecord("opportunity", op, "?$select=dgt_portalcodigo,dgt_portaletapa,dgt_portalsituacao,dgt_diagsituacao")
            .then(function (o) {
                var etapa = norm(o.dgt_portaletapa), situacao = norm(o.dgt_portalsituacao);
                var ok = norm(o.dgt_diagsituacao) === "concluido" || situacao === "concluido" || LIBERADAS.indexOf(etapa) >= 0;
                estado.liberado = ok;
                estado.motivo = ok ? "" : !o.dgt_portalcodigo
                    ? "A Proposta Técnica desta oportunidade ainda não foi aberta no Portal DGT. Salve a oportunidade e aguarde a abertura; a DEIP é criada depois do Diagnóstico técnico."
                    : "A DEIP só pode ser criada depois que a Arquitetura concluir o Diagnóstico técnico no Portal DGT (Proposta Técnica " + o.dgt_portalcodigo +
                      ", etapa atual: " + (o.dgt_portaletapa || "—") + "). A oportunidade recebe um aviso e uma tarefa quando for a hora.";
                if (!ok) { fc.ui.setFormNotification(estado.motivo, "ERROR", NOTIF); }
            })
            .catch(function () { estado.liberado = true; })   // sem leitura: não trava (a trava da etapa no CRM continua valendo)
            .then(function () { estado.checado = true; });
    }

    function onLoad(ctx) {
        var fc = ctx.getFormContext();
        estado.oportunidadeOriginal = fc.ui.getFormType() === 1 ? "" : oportunidadeDe(fc);
        conferir(fc);
    }
    function onChange(ctx) { conferir(ctx.getFormContext()); }
    function onSave(ctx) {
        var fc = ctx.getFormContext();
        if (!precisaConferir(fc)) { return; }
        if (!estado.checado) {
            ctx.getEventArgs().preventDefault();
            Xrm.Navigation.openAlertDialog({ title: "DEIP", text: "Conferindo o Diagnóstico técnico no Portal DGT… tente salvar de novo em alguns segundos." });
            return;
        }
        if (!estado.liberado) {
            ctx.getEventArgs().preventDefault();
            Xrm.Navigation.openAlertDialog({ title: "DEIP ainda não liberada", text: estado.motivo });
        }
    }
    return { onLoad: onLoad, onSave: onSave, onChange: onChange };
})();
