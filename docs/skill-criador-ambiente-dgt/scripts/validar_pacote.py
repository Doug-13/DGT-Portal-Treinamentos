#!/usr/bin/env python3
"""
Valida um pacote de AMBIENTE do Portal DGT (dgt-portal/pacote-processo@1)
e imprime a MATRIZ campo x atividade para conferencia.

Uso:
    python3 validar_pacote.py <arquivo.json>            # validacao + matriz
    python3 validar_pacote.py <arquivo.json> --matriz   # so a matriz (markdown)

Saida: ERROS (impedem publicar/importar ou deixam o ambiente incompleto)
e AVISOS (revisar com o usuario). Codigo de saida 1 se houver erro.

Espelha as regras de publicacao do portal (docs/pacote-processo.md) e
acrescenta as regras de COMPLETUDE desta skill:
  - todo metadado aparece em pelo menos uma atividade (ou e preenchido
    por script / subprocesso / assinatura);
  - todo campo obrigatorio pode ser preenchido (editavel) em alguma
    atividade;
  - campo usado em decisao, em "exibirQuando" ou como responsavel
    (campoUsuario) e preenchido ANTES de ser usado;
  - ambiente completo: visoes (com "Aguardando voce"), colunas e etapas;
  - colunas calculadas (A op B) e total; modoColunas com
    oculta/leitura/obrigatoria/opcional;
  - subprocesso com retornos (destinos existem; aguardar 'todos');
  - metadado "herdadoDoPai" (preenchido pelo subprocesso do pai) pode ser so leitura;
  - catalogo (cards) e registros com revisao.
"""
import json
import re
import sys
from collections import deque

TIPOS_CAMPO = {"texto", "textoLongo", "numero", "data", "simNao", "flag", "lista", "listaMultipla", "usuario",
               "area", "documento", "documentos", "tabela", "avaliacao", "componente", "titulo"}
# Campos que nao se preenchem (secao do formulario / tela propria).
TIPOS_SEM_VALOR = {"titulo"}
TIPOS_CONDICAO = {"simNao", "flag", "lista", "listaMultipla", "texto", "numero", "data", "avaliacao"}
TIPOS_COLUNA = {"texto", "textoLongo", "numero", "data", "simNao", "flag", "lista", "usuario",
                "documento", "documentos", "area", "arquivo", "calculado"}
OPERACOES = {"-", "+", "*", "/"}
# Metadados com "herdadoDoPai": preenchidos pelo subprocesso que cria o registro.
HERDADOS = set()
MODOS_COLUNA = {"oculta", "leitura", "obrigatoria", "opcional"}
CALCULOS_CARD = {"campo", "somaColuna", "somaProduto", "contagem", "cards"}
FORMATOS_CARD = {"moeda", "numero", "percentual", "data", "texto"}
TIPOS_ELEMENTO = {"inicio", "fim", "tarefaHumana", "tarefaSistema", "gateway",
                  "eventoRevisao", "eventoNotificacao", "subprocesso"}
TIPOS_RESP = {"autorRevisao", "gestorArea", "area", "cargoArea", "nivelHierarquico",
              "usuario", "campoUsuario"}
ICONES = {"workflow", "gavel", "fileText", "folder", "building", "package", "wallet",
          "users", "checkCircle", "barChart", "grid", "layers", "settings", "search",
          "megaphone", "activity", "bell", "clock", "alertTriangle"}
FILTROS = {"todos", "aguardandoVoce", "meus", "atrasados", "etapas", "situacao", "campo"}
COLUNAS_BASE = {"codigo", "titulo", "etapa", "prazo", "situacao", "solicitante", "area", "criadoEm", "revisao"}
CAMEL = re.compile(r"^[a-z][A-Za-z0-9]*$")

erros, avisos = [], []


def erro(msg):
    erros.append(msg)


def aviso(msg):
    avisos.append(msg)


def carregar(caminho):
    with open(caminho, encoding="utf-8") as f:
        return json.load(f)


def validar(p):
    HERDADOS.clear()
    HERDADOS.update(m.get("chave") for m in p.get("metadados") or [] if m.get("herdadoDoPai"))
    if p.get("formato") != "dgt-portal/pacote-processo@1":
        erro('"formato" deve ser "dgt-portal/pacote-processo@1".')

    proc = p.get("processo") or {}
    so_ambiente = not p.get("processo") and not p.get("fluxo")
    if so_ambiente:
        aviso("Pacote só com ambiente (fluxo existente): processo, campos e fluxo não são conferidos aqui.")
    elif not re.match(r"^[A-Z0-9][A-Z0-9.\-]{1,29}$", str(proc.get("codigo", ""))):
        erro("processo.codigo: 2-30 caracteres em MAIUSCULAS (letras, numeros, '.', '-'), ex.: COM-SOL.")
    if not so_ambiente and not str(proc.get("nome", "")).strip():
        erro("processo.nome e obrigatorio.")
    if not so_ambiente and not str(proc.get("area", "")).strip():
        aviso("processo.area (sigla da area dona) nao informada.")

    # ---------------- metadados ----------------
    metas = {}
    for i, m in enumerate(p.get("metadados") or []):
        ch = m.get("chave", "")
        onde = f"metadado {i + 1} ({ch or '?'})"
        if not CAMEL.match(ch):
            erro(f"{onde}: chave em camelCase sem acento, comecando por minuscula.")
        if ch in metas:
            erro(f"{onde}: chave repetida.")
        if m.get("tipo") not in TIPOS_CAMPO:
            erro(f"{onde}: tipo invalido '{m.get('tipo')}'.")
        if not str(m.get("rotulo", "")).strip():
            erro(f"{onde}: rotulo obrigatorio.")
        if m.get("tipo") in ("lista", "listaMultipla") and not m.get("opcoes"):
            erro(f"{onde}: lista sem 'opcoes'.")
        if m.get("tipo") == "tabela":
            cols = m.get("colunas") or []
            if not cols:
                erro(f"{onde}: tabela sem 'colunas'.")
            for c in cols:
                if not CAMEL.match(c.get("chave", "")):
                    erro(f"{onde}: coluna '{c.get('chave')}' fora do padrao camelCase.")
                if c.get("tipo") not in TIPOS_COLUNA:
                    erro(f"{onde}: coluna '{c.get('chave')}' com tipo invalido '{c.get('tipo')}'.")
                if c.get("tipo") == "lista" and not c.get("opcoes"):
                    erro(f"{onde}: coluna lista '{c.get('chave')}' sem opcoes.")
                if c.get("total") and c.get("tipo") not in ("numero", "calculado"):
                    aviso(f"{onde}: coluna '{c.get('chave')}' com total, mas so Numero/Calculado somam.")
            validar_calculadas(onde, cols)
        if m.get("tipo") == "avaliacao":
            av = m.get("avaliacao") or {}
            if not av.get("criterios"):
                erro(f"{onde}: avaliacao sem criterios.")
            if not any(f.get("minimo") == 0 for f in av.get("faixas") or []):
                erro(f"{onde}: avaliacao precisa de uma faixa com minimo 0.")
        if m.get("tipo") == "componente" and not m.get("componente"):
            erro(f"{onde}: componente sem configuracao.")
        metas[ch] = m

    for ch, m in metas.items():
        r = m.get("exibirQuando")
        if r:
            alvo = metas.get(r.get("campo"))
            if not alvo:
                erro(f"metadado {ch}: exibirQuando usa campo inexistente '{r.get('campo')}'.")
            elif alvo["tipo"] not in TIPOS_CONDICAO - {"avaliacao"}:
                erro(f"metadado {ch}: exibirQuando usa '{alvo['chave']}' ({alvo['tipo']}); use simNao, lista, texto, numero ou data.")
            elif alvo["tipo"] in ("lista", "listaMultipla") and r.get("valor") not in (alvo.get("opcoes") or []):
                erro(f"metadado {ch}: exibirQuando.valor '{r.get('valor')}' nao e opcao de '{alvo['chave']}'.")
            elif alvo["tipo"] in ("simNao", "flag") and r.get("valor") not in ("sim", "nao"):
                erro(f"metadado {ch}: exibirQuando.valor de Sim/Nao deve ser 'sim' ou 'nao'.")

    # ---------------- fluxo ----------------
    fluxo = p.get("fluxo")
    amb = p.get("ambiente")
    if not fluxo:
        if amb and amb.get("fluxo"):
            aviso("Pacote sem fluxo: o ambiente usara o fluxo existente "
                  f"'{amb.get('fluxo')}'. A matriz nao pode ser conferida aqui.")
            validar_ambiente(amb, {}, metas, [])
            return None
        erro("Pacote sem 'fluxo' (esta skill entrega o ambiente COMPLETO, com fluxo).")
        return None

    els = {}
    for e in fluxo.get("elementos") or []:
        i = e.get("id", "")
        if not i or i in els:
            erro(f"elemento com id vazio ou repetido: '{i}'.")
        if e.get("tipo") not in TIPOS_ELEMENTO:
            erro(f"elemento {i}: tipo invalido '{e.get('tipo')}'.")
        els[i] = e
    trans = fluxo.get("transicoes") or []
    saidas = {i: [] for i in els}
    for t in trans:
        if t.get("de") not in els or t.get("para") not in els:
            erro(f"transicao {t.get('de')} -> {t.get('para')}: id inexistente.")
            continue
        saidas[t["de"]].append(t)

    inicios = [i for i, e in els.items() if e.get("tipo") == "inicio"]
    fins = [i for i, e in els.items() if e.get("tipo") == "fim"]
    if len(inicios) != 1:
        erro("O fluxo precisa de exatamente um 'inicio'.")
    if not fins:
        erro("O fluxo precisa de ao menos um 'fim'.")

    # ordem (BFS sem retornos) e alcance
    ordem, vistos = [], set()
    if inicios:
        fila = deque([inicios[0]])
        while fila:
            atual = fila.popleft()
            if atual in vistos:
                continue
            vistos.add(atual)
            ordem.append(atual)
            for t in saidas.get(atual, []):
                if not t.get("excecao"):
                    fila.append(t["para"])
        # alcance incluindo retornos
        alc, fila = set(), deque([inicios[0]])
        while fila:
            a = fila.popleft()
            if a in alc:
                continue
            alc.add(a)
            for t in saidas.get(a, []):
                fila.append(t["para"])
        for i in els:
            if i not in alc:
                erro(f"elemento {i}: nao e alcancavel a partir do inicio.")
        for i in els:
            if i not in vistos and i in alc:
                ordem.append(i)

    pos = {i: n for n, i in enumerate(ordem)}

    for i, e in els.items():
        tipo = e.get("tipo")
        if tipo != "fim" and not saidas[i]:
            erro(f"elemento {i}: sem ligacao de saida.")
        if tipo in ("subprocesso", "eventoRevisao") or (tipo == "tarefaSistema" and e.get("acaoSistema") in ("executarScript", "assinaturaDigital")):
            if len(saidas[i]) != 1:
                erro(f"elemento {i} ({tipo}): deve ter exatamente uma saida (ponha uma decisao depois).")
        if tipo == "tarefaSistema" and e.get("acaoSistema") not in ("executarScript", "assinaturaDigital"):
            aviso(f"elemento {i}: acao '{e.get('acaoSistema')}' e de DOCUMENTO; no ambiente ela apenas segue adiante.")
        if tipo == "eventoRevisao":
            aviso(f"elemento {i}: evento de revisao e de DOCUMENTO; ignorado no ambiente.")
        if tipo == "tarefaSistema" and e.get("acaoSistema") == "assinaturaDigital":
            a = e.get("assinatura") or {}
            if a.get("documento") != "anexosRegistro":
                erro(f"elemento {i}: no ambiente a assinatura usa 'anexosRegistro' (ligue os anexos no ambiente).")
            if not a.get("signatarios"):
                erro(f"elemento {i}: assinatura sem signatarios.")
        if tipo == "gateway":
            if len(saidas[i]) < 2:
                erro(f"decisao {i}: precisa de ao menos dois caminhos.")
            padroes = [t for t in saidas[i] if t.get("padrao")]
            if len(padroes) > 1:
                erro(f"decisao {i}: mais de um caminho padrao.")
            if not padroes:
                aviso(f"decisao {i}: sem caminho 'padrao' (o que acontece se nenhuma condicao bater?).")
            for t in saidas[i]:
                if not t.get("padrao") and not t.get("quando"):
                    erro(f"decisao {i} -> {t['para']}: caminho sem condicao e sem 'padrao'.")
        if tipo == "tarefaHumana":
            validar_etapa(i, e, saidas[i], els, metas)

    # condicoes por campo: tipo valido e preenchido antes
    for t in trans:
        q = t.get("quando") or {}
        if "campo" in q:
            m = metas.get(q["campo"])
            if not m:
                erro(f"caminho {t['de']} -> {t['para']}: campo '{q['campo']}' inexistente.")
                continue
            if m["tipo"] not in TIPOS_CONDICAO:
                erro(f"caminho {t['de']} -> {t['para']}: campo '{q['campo']}' ({m['tipo']}) nao pode ser condicao.")
            if not preenchido_antes(q["campo"], t["de"], els, pos):
                aviso(f"caminho {t['de']} -> {t['para']}: '{q['campo']}' nao e preenchido (editavel) em nenhuma atividade antes desta decisao.")
        # etapa -> decisao com botao: so e problema se a decisao trata
        # outros botoes da etapa (eles nunca chegariam a ela).
        if "resultado" in q and els.get(t.get("para"), {}).get("tipo") == "gateway" and els.get(t.get("de"), {}).get("tipo") == "tarefaHumana":
            tratados = {(x.get("quando") or {}).get("resultado") for x in saidas[t["para"]]}
            outros = {a.get("resultado") for a in els[t["de"]].get("acoes") or []} - {q["resultado"]}
            barrados = (tratados & outros) - {(x.get("quando") or {}).get("resultado") for x in saidas[t["de"]] if x is not t}
            if barrados:
                erro(f"ligacao {t['de']} -> {t['para']} (etapa -> decisao) so deixa passar '{q['resultado']}': "
                     f"{', '.join(sorted(barrados))} nunca chega(m) a decisao. Tire o 'quando' dessa ligacao.")

    # responsaveis campoUsuario preenchido antes
    for i, e in els.items():
        for r in e.get("responsaveis") or []:
            if r.get("tipo") == "campoUsuario":
                if r.get("campo") not in metas or metas[r["campo"]]["tipo"] != "usuario":
                    erro(f"etapa {i}: responsavel campoUsuario usa '{r.get('campo')}', que nao e metadado do tipo usuario.")
                elif not preenchido_antes(r["campo"], i, els, pos, incluir_proprio=False):
                    aviso(f"etapa {i}: responsavel vem do campo '{r['campo']}', mas ele nao e preenchido numa atividade anterior (cai no autor).")

    # completude dos metadados
    preenchidos_por_sistema = campos_preenchidos_por_sistema(els)
    for ch, m in metas.items():
        usos = [(i, c) for i, e in els.items() if e.get("tipo") == "tarefaHumana"
                for c in (e.get("campos") or []) if c.get("chave") == ch]
        if not usos and ch not in preenchidos_por_sistema:
            erro(f"metadado '{ch}' nao aparece em nenhuma atividade (inclua numa etapa ou remova).")
        editavel = any(not c.get("somenteLeitura") for _, c in usos)
        if usos and not editavel and ch not in preenchidos_por_sistema and m.get("tipo") not in TIPOS_SEM_VALOR and not m.get("herdadoDoPai"):
            erro(f"metadado '{ch}' so aparece como Somente leitura: ninguem consegue preencher.")
        if m.get("exibirQuando") and not preenchido_antes(m["exibirQuando"].get("campo"), None, els, pos):
            aviso(f"metadado '{ch}': a condicao de exibicao depende de '{m['exibirQuando'].get('campo')}', que nao e preenchido em nenhuma atividade.")

    validar_retornos(els, metas)
    validar_ambiente(amb, els, metas, ordem)
    return ordem, els, metas


def validar_etapa(i, e, saidas, els, metas):
    if not e.get("responsaveis"):
        erro(f"etapa {i}: sem responsaveis.")
    for r in e.get("responsaveis") or []:
        if r.get("tipo") not in TIPOS_RESP:
            erro(f"etapa {i}: responsavel com tipo invalido '{r.get('tipo')}'.")
        if r.get("tipo") == "usuario" and not r.get("email"):
            erro(f"etapa {i}: responsavel 'usuario' sem e-mail.")
        if r.get("tipo") in ("area",) and not r.get("area"):
            erro(f"etapa {i}: responsavel 'area' sem sigla.")
    acoes = e.get("acoes") or [{"chave": "concluir", "resultado": "concluido"}]
    resultados = [a.get("resultado") for a in acoes]
    if len(set(resultados)) != len(resultados):
        erro(f"etapa {i}: dois botoes com o mesmo resultado.")
    for a in acoes:
        if not CAMEL.match(a.get("chave", "")):
            erro(f"etapa {i}: botao '{a.get('chave')}' com chave fora do padrao.")
    if len(acoes) > 1:
        destinos_gateway = [t for t in saidas if els.get(t["para"], {}).get("tipo") == "gateway"]
        if not destinos_gateway:
            cobertos = {(t.get("quando") or {}).get("resultado") for t in saidas}
            for r in resultados:
                if r not in cobertos and not any(not t.get("quando") for t in saidas):
                    erro(f"etapa {i}: o botao de resultado '{r}' nao leva a lugar nenhum.")
    p = e.get("prazoDiasUteis")
    if p is not None and not (0 <= p <= 365):
        erro(f"etapa {i}: prazoDiasUteis entre 0 e 365.")
    if p is None:
        aviso(f"etapa {i}: sem prazo (prazoDiasUteis).")
    vistos = set()
    for c in e.get("campos") or []:
        ch = c.get("chave")
        if ch not in metas:
            erro(f"etapa {i}: campo '{ch}' nao existe em metadados.")
        if ch in vistos:
            erro(f"etapa {i}: campo '{ch}' repetido.")
        vistos.add(ch)
        if c.get("obrigatorio") and c.get("somenteLeitura"):
            erro(f"etapa {i}: campo '{ch}' nao pode ser obrigatorio e somente leitura ao mesmo tempo.")
        if c.get("mostrarQuando") or c.get("obrigatorioQuando"):
            aviso(f"etapa {i}: campo '{ch}' usa regra na etapa (formato antigo); prefira 'exibirQuando' no metadado.")
        mc = c.get("modoColunas")
        if mc:
            meta = metas.get(ch, {})
            cols = {x.get("chave") for x in meta.get("colunas") or []}
            for col, modo in mc.items():
                if col not in cols:
                    erro(f"etapa {i}: modoColunas cita coluna inexistente '{col}' em '{ch}'.")
                if modo not in MODOS_COLUNA:
                    erro(f"etapa {i}: modoColunas.{col} deve ser 'oculta', 'leitura', 'obrigatoria' ou 'opcional'.")


def validar_calculadas(onde, cols):
    """Colunas 'calculado': A (operacao) B da mesma linha."""
    por_chave = {c.get("chave"): c for c in cols}
    for c in cols:
        if c.get("tipo") != "calculado":
            continue
        k = c.get("calculo") or {}
        nome = f"{onde}: coluna calculada '{c.get('chave')}'"
        if k.get("operacao") not in OPERACOES:
            erro(f"{nome}: operacao deve ser -, +, * ou /.")
        tipos = []
        for lado in ("a", "b"):
            alvo = por_chave.get(k.get(lado))
            if not alvo:
                erro(f"{nome}: calculo.{lado} '{k.get(lado)}' nao e coluna da tabela.")
            elif alvo.get("chave") == c.get("chave"):
                erro(f"{nome}: nao pode usar ela mesma.")
            elif alvo.get("tipo") not in ("numero", "data", "calculado"):
                erro(f"{nome}: calculo.{lado} precisa ser coluna numero, data ou calculado.")
            else:
                tipos.append(alvo.get("tipo"))
        if "data" in tipos and not (tipos == ["data", "data"] and k.get("operacao") == "-"):
            erro(f"{nome}: datas so podem ser subtraidas de outra data (resultado em dias).")
        if c.get("obrigatoria"):
            aviso(f"{nome}: 'obrigatoria' e ignorado (o portal preenche).")


def validar_cards(cards, metas):
    ids = [c.get("id") for c in cards]
    for c in cards:
        nome = f"telas.catalogo.cards '{c.get('id')}'"
        calc = c.get("calculo")
        if calc not in CALCULOS_CARD:
            erro(f"{nome}: calculo invalido '{calc}'.")
        if c.get("formato") not in FORMATOS_CARD:
            erro(f"{nome}: formato invalido '{c.get('formato')}'.")
        if calc == "cards":
            for k in ("cardA", "cardB"):
                if c.get(k) not in ids or c.get(k) == c.get("id"):
                    erro(f"{nome}: {k} deve ser o id de outro card.")
            if c.get("operacao", "-") not in OPERACOES:
                erro(f"{nome}: operacao deve ser -, +, * ou /.")
        elif calc in CALCULOS_CARD:
            m = metas.get(c.get("campo"))
            if not m:
                erro(f"{nome}: campo '{c.get('campo')}' nao existe em metadados.")
            elif calc != "campo" and m.get("tipo") != "tabela":
                erro(f"{nome}: '{m['chave']}' precisa ser tabela.")
            elif calc in ("somaColuna", "somaProduto"):
                cols = {x.get("chave") for x in m.get("colunas") or []}
                exig = ["colunaA", "colunaB"] if calc == "somaProduto" else ["colunaA"]
                for k in exig + (["colunaASeVazia"] if c.get("colunaASeVazia") else []):
                    if c.get(k) not in cols:
                        erro(f"{nome}: {k} '{c.get(k)}' nao e coluna de '{m['chave']}'.")
        if c.get("compararCom") and c["compararCom"] not in ids:
            erro(f"{nome}: compararCom aponta para card inexistente.")


def campos_preenchidos_por_sistema(els):
    s = set()
    for e in els.values():
        if e.get("tipo") == "tarefaSistema":
            sc = e.get("script") or {}
            s.update(sc.get("camposSaida") or [])
            a = e.get("assinatura") or {}
            for k in ("campoSituacao", "campoLink"):
                if a.get(k):
                    s.add(a[k])
        if e.get("tipo") == "subprocesso":
            sub = e.get("subprocesso") or {}
            if sub.get("campoReferencias"):
                s.add(sub["campoReferencias"])
            if sub.get("origem") == "unico":
                s.update(r.get("destino") for r in sub.get("retornos") or [] if r.get("destino"))
    return s


def preenchido_antes(campo, elemento_id, els, pos, incluir_proprio=True):
    limite = pos.get(elemento_id, 10 ** 6) if elemento_id else 10 ** 6
    sistema = campos_preenchidos_por_sistema(els) | HERDADOS
    if campo in sistema:
        return True
    for i, e in els.items():
        if e.get("tipo") != "tarefaHumana":
            continue
        p = pos.get(i, 10 ** 6)
        if p < limite or (incluir_proprio and i == elemento_id):
            for c in e.get("campos") or []:
                if c.get("chave") == campo and not c.get("somenteLeitura"):
                    return True
    return False


def validar_ambiente(amb, els, metas, ordem):
    if not amb:
        erro("Pacote sem 'ambiente' (esta skill entrega o ambiente completo, com o item no menu).")
        return
    for k in ("nome", "prefixoCodigo", "rotuloRegistro"):
        if not str(amb.get(k, "")).strip():
            erro(f"ambiente.{k} e obrigatorio.")
    if amb.get("chave") and not re.match(r"^[a-z0-9]+(-[a-z0-9]+)*$", amb["chave"]):
        erro("ambiente.chave: minusculas e hifen (ex.: nao-conformidades).")
    if not re.match(r"^[A-Z0-9]{2,6}$", str(amb.get("prefixoCodigo", ""))):
        erro("ambiente.prefixoCodigo: 2-6 letras/numeros maiusculos.")
    if amb.get("icone") and amb["icone"] not in ICONES:
        erro(f"ambiente.icone invalido '{amb['icone']}'.")
    if not amb.get("liberadoParaTodos") and not amb.get("perfisPadrao"):
        aviso("ambiente sem liberacao padrao: so aparece para quem for liberado em Usuarios e acessos.")
    telas = amb.get("telas")
    if not telas:
        erro("ambiente.telas ausente (visoes, colunas e etapas fazem parte do ambiente completo).")
        return
    visoes = telas.get("visoes") or []
    if not any((v.get("filtro") or {}).get("tipo") == "aguardandoVoce" for v in visoes):
        erro("telas.visoes: inclua 'Aguardando voce' (filtro aguardandoVoce).")
    humanas = {i for i, e in els.items() if e.get("tipo") == "tarefaHumana"}
    for v in visoes:
        f = v.get("filtro") or {}
        if f.get("tipo") not in FILTROS:
            erro(f"visao '{v.get('nome')}': filtro invalido '{f.get('tipo')}'.")
        if f.get("tipo") == "etapas" and els:
            for x in f.get("etapas") or []:
                # Atividades humanas e subprocessos que aguardam (o registro fica parado neles).
                if x not in humanas and not (els.get(x) or {}).get("tipo") == "subprocesso":
                    erro(f"visao '{v.get('nome')}': etapa '{x}' nao e atividade do fluxo.")
        if f.get("tipo") == "campo":
            m = metas.get(f.get("campo"))
            if not m or m["tipo"] not in ("lista", "listaMultipla", "simNao", "flag", "avaliacao"):
                erro(f"visao '{v.get('nome')}': filtro por campo exige campo lista/simNao/avaliacao.")
    rev = telas.get("revisao") or {}
    if "revisao" in (telas.get("colunas") or []) and not rev.get("ativa"):
        aviso("telas.colunas usa 'revisao', mas telas.revisao.ativa nao esta ligado (coluna fica vazia).")
    if rev.get("ativa") and not any(e.get("tipo") == "eventoRevisao" for e in els.values()):
        aviso("telas.revisao.ativa sem nenhum eventoRevisao no fluxo: o registro fica sempre na Rev.00A.")
    if telas.get("apresentacao") not in (None, "lista", "catalogo"):
        erro("telas.apresentacao deve ser 'lista' ou 'catalogo'.")
    if telas.get("apresentacao") == "catalogo":
        validar_cards((telas.get("catalogo") or {}).get("cards") or [], metas)
    for c in telas.get("colunas") or []:
        if c.startswith("campo:"):
            if metas and c[6:] not in metas:
                erro(f"telas.colunas: '{c}' nao existe em metadados.")
        elif c not in COLUNAS_BASE:
            erro(f"telas.colunas: coluna invalida '{c}'.")
    if els:
        ids = [x.get("id") for x in telas.get("etapas") or []]
        for x in ids:
            if x not in humanas:
                erro(f"telas.etapas: '{x}' nao e atividade do fluxo.")
        faltam = [i for i in ordem if i in humanas and i not in ids]
        if faltam:
            aviso(f"telas.etapas nao lista: {', '.join(faltam)} (ficam fora da barra de sequencia).")


def matriz(ordem, els, metas):
    etapas = [i for i in ordem if els[i].get("tipo") == "tarefaHumana"]
    cab = "| Campo (tipo) | " + " | ".join(f"{n + 1}. {els[i].get('nome', i)}" for n, i in enumerate(etapas)) + " |"
    linhas = [cab, "|" + "---|" * (len(etapas) + 1)]
    sistema = campos_preenchidos_por_sistema(els)
    for ch, m in metas.items():
        cel = []
        for i in etapas:
            c = next((x for x in els[i].get("campos") or [] if x.get("chave") == ch), None)
            if not c:
                cel.append("—")
            elif c.get("somenteLeitura"):
                cel.append("L")
            elif c.get("obrigatorio"):
                cel.append("O")
            else:
                cel.append("E")
        extra = []
        if m.get("exibirQuando"):
            extra.append(f"só se {m['exibirQuando']['campo']}={m['exibirQuando']['valor']}")
        if ch in sistema:
            extra.append("preenchido pelo sistema")
        if m.get("tipo") == "titulo":
            extra.append("seção")
        nome = f"{m.get('rotulo')} (`{ch}`, {m.get('tipo')})" + (f" — {'; '.join(extra)}" if extra else "")
        linhas.append(f"| {nome} | " + " | ".join(cel) + " |")
    linhas.append("")
    linhas.append("Legenda: O = obrigatório · E = editável (opcional) · L = somente leitura · — = não exibir")
    return "\n".join(linhas)


def validar_retornos(els, metas):
    """subprocesso.retornos: valores do filho que voltam para o pai."""
    for i, e in els.items():
        if e.get("tipo") != "subprocesso":
            continue
        sub = e.get("subprocesso") or {}
        rets = sub.get("retornos") or []
        if not rets:
            continue
        if sub.get("aguardar") != "todos":
            aviso(f"subprocesso {i}: 'retornos' so e aplicado com aguardar 'todos'.")
        if sub.get("origem", "tabela") == "tabela":
            t = metas.get(sub.get("campoTabela")) or {}
            validos = {c.get("chave") for c in t.get("colunas") or []}
            onde = f"coluna da tabela '{sub.get('campoTabela')}'"
        else:
            validos = set(metas.keys())
            onde = "metadado deste processo"
        for r, ret in enumerate(rets):
            o = ret.get("origem") or ""
            if o not in ("situacao", "concluidoEm", "codigo") and not o.startswith("campo:"):
                erro(f"subprocesso {i}: retornos[{r}].origem deve ser situacao, concluidoEm, codigo ou campo:<chave do filho>.")
            if ret.get("destino") not in validos:
                erro(f"subprocesso {i}: retornos[{r}].destino '{ret.get('destino')}' nao e {onde}.")


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    pacote = carregar(sys.argv[1])
    r = validar(pacote)
    if "--matriz" in sys.argv:
        if r:
            print(matriz(*r))
        sys.exit(0)
    print(f"ERROS ({len(erros)})")
    for e in erros:
        print(f"  ✕ {e}")
    print(f"AVISOS ({len(avisos)})")
    for a in avisos:
        print(f"  ⚠ {a}")
    if r:
        print("\nMATRIZ CAMPO × ATIVIDADE\n")
        print(matriz(*r))
    sys.exit(1 if erros else 0)


if __name__ == "__main__":
    main()

