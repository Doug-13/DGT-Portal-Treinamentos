<#
.SYNOPSIS
  DGT Portal | Oportunidade no CIGAM quando a DEIP é aprovada (API oficial do CIGAM).

.DESCRIPTION
  Ambiente do PORTAL. Idempotente (só cria o que falta). Nenhuma senha passa por este script.
    [1] Plugin: envia a DLL nova e registra CriarOportunidadeCigamPlugin (passo síncrono da
        Custom API dgt_CriarOportunidadeCigam, criada aqui se faltar).
    [2] Demanda do B.O.M.: colunas "Oportunidade CIGAM" e "Representante CIGAM".
    [3] Proposta Técnica: campos cigamCliente, cigamContato, cigamRepresentante, cigamOportunidade.
    [4] Fluxo PUBLICADO da Proposta Técnica: tarefa "Criar oportunidade no CIGAM" entre a aprovação
        da DEIP e "Criar B.O.M."; o B.O.M. recebe cliente, oportunidade e representante.
    [5] Integração CRM-DYNAMICS: as entradas trazem os códigos do CIGAM; a saída devolve o número
        da oportunidade (dgt_numerooportunidadecigam) ao CRM.
    [6] Integração CIGAM-OPORTUNIDADE (endereço da API de Homologação). A SENHA é salva depois,
        no portal: Integrações › CIGAM-OPORTUNIDADE › Segredo.
  Rode ANTES, no CRM, a DGT_CRM_Fase24s_OportunidadeCigam.ps1 (cria o campo que recebe o número).
.EXAMPLE
  cd C:\DGT\DGT-Portal-Treinamentos\portal-treinamentos\server\DGT.Treinamentos.Plugins
  dotnet build -c Release
  & "$HOME\Downloads\DGT_Portal_OportunidadeCigam.ps1" -UsuarioCigam <login de integração> -Simular
  & "$HOME\Downloads\DGT_Portal_OportunidadeCigam.ps1" -UsuarioCigam <login de integração>
#>
#Requires -Version 7.5
[CmdletBinding()]
param(
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Solucao = 'DGTPortaldeConhecimentoeTreinamentos',
    [string]$Dll = (Join-Path (Get-Location) 'bin\Release\net462\DGT.Treinamentos.Plugins.dll'),
    [string]$Integracao = 'CRM-DYNAMICS',
    [string]$AmbienteChave = 'proposta-tecnica',
    [string]$UrlCigam = 'https://dgtportaishml.cigam.cloud/api/api',
    [string]$AmbienteCigam = 'Homologação',
    [Parameter(Mandatory = $true)][string]$UsuarioCigam,
    [string]$Situacao = 'EA',
    [string]$UnidadeNegocio = '001',
    [int]$Idioma = 1046,
    [switch]$Simular
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $UrlAmbiente
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; 'MSCRM.SolutionUniqueName' = $Solucao }
function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null, [switch]$Texto) {
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $Cab }
    if ($null -ne $Corpo) {
        $json = if ($Texto) { [string]$Corpo } else { $Corpo | ConvertTo-Json -Depth 30 -Compress }
        $p.Body = [Text.Encoding]::UTF8.GetBytes($json); $p.ContentType = 'application/json; charset=utf-8'
    }
    for ($i = 1; ; $i++) {
    try { return Invoke-RestMethod @p }
    catch {
        # Falha de rede (sem resposta HTTP): tenta de novo algumas vezes.
        if (-not $_.Exception.Response -and $i -lt 4) { Start-Sleep -Seconds (3 * $i); continue }
        $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
        $st = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
        if (-not $c) { $c = $_.Exception.GetType().Name }
        $int = $_.Exception.InnerException
        while ($int) { $c += " | $($int.GetType().Name): $($int.Message)"; $int = $int.InnerException }
        throw "Falha em $Metodo $($Caminho.Split('?')[0]) (HTTP $st): $(($c -split '\r?\n') -join ' ')"
    }
    }
}
function Conjunto([string]$tabela) { (Chamar GET "EntityDefinitions(LogicalName='$tabela')?`$select=EntitySetName").EntitySetName }
function Mudou([string]$m) { Write-Host "  + $m" -ForegroundColor Green; $script:mudancas++ }
function Js([string]$s) { ($s | ConvertTo-Json -Compress) }   # string JSON com aspas/escapes
$mudancas = 0
Write-Host "Portal: $UrlAmbiente$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan


function Um([string]$Caminho) { $r = Chamar GET $Caminho; if ($r.value.Count) { return $r.value[0] } else { return $null } }
function Info([string]$m) { Write-Host "  = $m" -ForegroundColor DarkGray }
$NS = 'DGT.Treinamentos.Plugins'
$NomeApi = 'dgt_CriarOportunidadeCigam'
function Rot([string]$x) { @{ '@odata.type' = 'Microsoft.Dynamics.CRM.Label'; LocalizedLabels = @(@{ '@odata.type' = 'Microsoft.Dynamics.CRM.LocalizedLabel'; Label = $x; LanguageCode = $Idioma }) } }
function Existe([string]$Caminho) { try { Chamar GET $Caminho | Out-Null; $true } catch { $false } }

# ---------------------------------------------------------------- 1. plugin e Custom API
Write-Host "`n[1] Plugin e Custom API $NomeApi" -ForegroundColor Cyan
if (-not (Test-Path $Dll)) { throw "DLL não encontrada: $Dll`nRode antes, na pasta server\DGT.Treinamentos.Plugins: dotnet build -c Release" }
$arquivo = Get-Item $Dll
if ($arquivo.LastWriteTime -lt [datetime]'2026-12-10') { throw "A DLL é de $($arquivo.LastWriteTime.ToString('dd/MM/yyyy HH:mm')): aplique o patch e rode dotnet build -c Release." }
$asm = Um "pluginassemblies?`$select=pluginassemblyid&`$filter=name eq '$NS'"
if (-not $asm) { throw "Assembly $NS não encontrado (o primeiro registro é pelo Plugin Registration Tool)." }
if (-not $Simular) { Chamar PATCH "pluginassemblies($($asm.pluginassemblyid))" @{ content = [Convert]::ToBase64String([IO.File]::ReadAllBytes($arquivo.FullName)) } | Out-Null }
Mudou "DLL de $($arquivo.LastWriteTime.ToString('dd/MM/yyyy HH:mm'))$(if ($Simular) { ' seria enviada' } else { ' enviada' })"
$tn = "$NS.CriarOportunidadeCigamPlugin"
$tipo = Um "plugintypes?`$select=plugintypeid&`$filter=typename eq '$tn'"
if ($tipo) { Info 'tipo CriarOportunidadeCigamPlugin já registrado' }
elseif (-not $Simular) {
    Chamar POST 'plugintypes' @{ typename = $tn; name = $tn; friendlyname = 'CriarOportunidadeCigamPlugin'; 'pluginassemblyid@odata.bind' = "/pluginassemblies($($asm.pluginassemblyid))" } | Out-Null
    $tipo = Um "plugintypes?`$select=plugintypeid&`$filter=typename eq '$tn'"
    Mudou 'tipo CriarOportunidadeCigamPlugin registrado'
} else { Mudou 'registraria o tipo CriarOportunidadeCigamPlugin' }
if (Um "customapis?`$select=customapiid&`$filter=uniquename eq '$NomeApi'") { Info "Custom API $NomeApi já existe" }
elseif (-not $Simular) {
    $priv = (Chamar GET "privileges?`$select=name&`$filter=startswith(name,'prvWritedgt_')").value | Where-Object { $_.name.ToLower() -eq 'prvwritedgt_ambienteregistro' } | Select-Object -First 1
    $corpo = @{ uniquename = $NomeApi; name = $NomeApi; displayname = 'Criar oportunidade no CIGAM'
        description = 'Cria a oportunidade no CIGAM (API oficial) com os códigos vindos do CRM (plugin CriarOportunidadeCigamPlugin).'
        bindingtype = 0; isfunction = $false; isprivate = $false; allowedcustomprocessingsteptype = 2
        CustomAPIRequestParameters = @(@{ uniquename = 'PayloadJson'; name = 'PayloadJson'; displayname = 'PayloadJson'; description = 'Entrada (JSON).'; type = 10; isoptional = $true })
        CustomAPIResponseProperties = @(@{ uniquename = 'ResultadoJson'; name = 'ResultadoJson'; displayname = 'ResultadoJson'; description = 'Resultado (JSON).'; type = 10 }) }
    if ($priv) { $corpo.executeprivilegename = $priv.name }
    Chamar POST 'customapis' $corpo | Out-Null
    Mudou "Custom API $NomeApi criada"
} else { Mudou "criaria a Custom API $NomeApi" }
if (-not $Simular) {
    $msg = $null
    for ($i = 0; $i -lt 12 -and -not $msg; $i++) { $msg = Um "sdkmessages?`$select=sdkmessageid&`$filter=name eq '$NomeApi'"; if (-not $msg) { Start-Sleep -Seconds 10 } }
    if (-not $msg) { throw "A mensagem $NomeApi ainda não apareceu. Rode o script de novo em alguns minutos." }
    $passo = Um "sdkmessageprocessingsteps?`$select=sdkmessageprocessingstepid,statecode&`$filter=_eventhandler_value eq $($tipo.plugintypeid) and _sdkmessageid_value eq $($msg.sdkmessageid)"
    if ($passo) { Info "passo já existe$(if ($passo.statecode -ne 0) { ' (DESATIVADO: ative no Plugin Registration Tool)' })" }
    else {
        Chamar POST 'sdkmessageprocessingsteps' @{ name = "$tn`: $NomeApi"; stage = 40; mode = 0; rank = 1; supporteddeployment = 0
            'eventhandler_plugintype@odata.bind' = "/plugintypes($($tipo.plugintypeid))"; 'sdkmessageid@odata.bind' = "/sdkmessages($($msg.sdkmessageid))" } | Out-Null
        Mudou 'passo síncrono registrado'
    }
}

# ---------------------------------------------------------------- 2. colunas da demanda do B.O.M.
Write-Host "`n[2] Demanda do B.O.M." -ForegroundColor Cyan
foreach ($c in @(@('dgt_bom_OportunidadeCigam', 'Oportunidade CIGAM'), @('dgt_bom_RepresentanteCigam', 'Representante CIGAM'))) {
    $l = $c[0].ToLower()
    if (Existe "EntityDefinitions(LogicalName='dgt_bom_demanda')/Attributes(LogicalName='$l')?`$select=LogicalName") { Info "$l já existe"; continue }
    if (-not $Simular) {
        Chamar POST "EntityDefinitions(LogicalName='dgt_bom_demanda')/Attributes" @{ '@odata.type' = 'Microsoft.Dynamics.CRM.StringAttributeMetadata'; SchemaName = $c[0]
            DisplayName = (Rot $c[1]); MaxLength = 20; FormatName = @{ Value = 'Text' }; RequiredLevel = @{ Value = 'None' } } | Out-Null
    }
    Mudou "coluna $l"
}

# ---------------------------------------------------------------- 3. campos da Proposta Técnica
$campos = @(
    @{ chave = 'cigamCliente'; rotulo = 'Código do cliente no CIGAM'; ajuda = 'Conta › Código CIGAM no CRM. Preenchido pelo CRM (Dynamics).' },
    @{ chave = 'cigamContato'; rotulo = 'Código do contato no CIGAM'; ajuda = 'Contato da oportunidade › Código CIGAM (<cliente>-<sequência>). Preenchido pelo CRM.' },
    @{ chave = 'cigamRepresentante'; rotulo = 'Representante no CIGAM'; ajuda = 'Código de representante do dono da oportunidade (Usuário › Representante CIGAM). Preenchido pelo CRM.' },
    @{ chave = 'cigamOportunidade'; rotulo = 'Nº da oportunidade no CIGAM'; ajuda = 'Criada no CIGAM quando a DEIP é aprovada. Vai para o CRM e para o B.O.M.' }
)
$cjAmb = Conjunto 'dgt_ambiente'
$amb = (Chamar GET "$($cjAmb)?`$select=dgt_ambienteid,dgt_name,_dgt_processo_value&`$filter=dgt_chave eq '$AmbienteChave'").value | Select-Object -First 1
if (-not $amb) { throw "Ambiente '$AmbienteChave' não encontrado." }
$procId = $amb._dgt_processo_value
Write-Host "`n[3] Campos do processo ($($amb.dgt_name))" -ForegroundColor Cyan
$cjMeta = Conjunto 'dgt_processometadado'; $cjProc = Conjunto 'dgt_processo'
$metas = @((Chamar GET "$($cjMeta)?`$select=dgt_processometadadoid,dgt_chave,dgt_ordem,dgt_ativo&`$filter=_dgt_processo_value eq $procId").value)
$ordem = [int](($metas | Measure-Object -Property dgt_ordem -Maximum).Maximum)
foreach ($c in $campos) {
    $existe = $metas | Where-Object { $_.dgt_chave -eq $c.chave } | Select-Object -First 1
    if ($existe -and $existe.dgt_ativo -ne $false) { Info "$($c.chave) já existe"; continue }
    $ordem++
    $corpo = @{ dgt_name = $c.rotulo; dgt_chave = $c.chave; dgt_tipo = 'texto'; dgt_ordem = [int]$ordem; dgt_ajuda = $c.ajuda; dgt_ativo = $true; dgt_opcoesjson = ''; dgt_colunasjson = '' }
    if (-not $Simular) {
        if ($existe) { Chamar PATCH "$cjMeta($($existe.dgt_processometadadoid))" $corpo | Out-Null }
        else { $corpo['dgt_Processo@odata.bind'] = "/$cjProc($procId)"; Chamar POST $cjMeta $corpo | Out-Null }
    }
    Mudou "campo $($c.chave)"
}

# ---------------------------------------------------------------- 4. fluxo publicado
Write-Host "`n[4] Fluxo publicado da Proposta Técnica" -ForegroundColor Cyan
$cjFluxo = Conjunto 'dgt_fluxo'
$fx = (Chamar GET "$($cjFluxo)?`$select=dgt_fluxoid,dgt_versao,dgt_definicaojson&`$filter=_dgt_processo_value eq $procId and dgt_situacao eq 'publicado'").value | Select-Object -First 1
if (-not $fx) { throw 'O fluxo da Proposta Técnica não tem versão publicada.' }
$def = $fx.dgt_definicaojson | ConvertFrom-Json -Depth 100 -DateKind String
$els = [System.Collections.ArrayList]@($def.elementos)
$avaliacao = $els | Where-Object { $_.nome -eq 'Avaliação da DEIP' } | Select-Object -First 1
$bom = $els | Where-Object { $_.tipo -eq 'subprocesso' -and $_.nome -eq 'Criar B.O.M.' } | Select-Object -First 1
if (-not $avaliacao -or -not $bom) { throw 'Não encontrei as etapas "Avaliação da DEIP" e "Criar B.O.M." no fluxo publicado.' }
$mudouFluxo = $false
$tarefa = $els | Where-Object { $_.tipo -eq 'tarefaSistema' -and $_.script -and $_.script.acaoNativa -eq 'criarOportunidadeCigam' } | Select-Object -First 1
function Centro($e, [string]$lado) {
    $p = $e.posicao
    if ($lado -eq 'saida') { return [pscustomobject]@{ x = [int]($p.x + $p.largura); y = [int]($p.y + $p.altura / 2) } }
    return [pscustomobject]@{ x = [int]$p.x; y = [int]($p.y + $p.altura / 2) }
}
if ($tarefa) {
    Info "tarefa '$($tarefa.nome)' já existe"
    if ([string]$tarefa.script.parametros.usuario -ne $UsuarioCigam) { $tarefa.script.parametros.usuario = $UsuarioCigam; $mudouFluxo = $true; Mudou 'usuário de integração atualizado na tarefa' }
} else {
    $pa = $avaliacao.posicao; $pb = $bom.posicao
    $tarefa = [pscustomobject][ordered]@{
        id = 'criarOportunidadeCigam'; tipo = 'tarefaSistema'; nome = 'Criar oportunidade no CIGAM'
        descricao = 'Cria a oportunidade no CIGAM com cliente, contato e representante vindos do CRM. Se faltar algum código, a aprovação da DEIP não é concluída e a mensagem diz o que corrigir.'
        responsaveis = @(); acoes = @(); campos = @(); acaoSistema = 'executarScript'
        posicao = [pscustomobject]@{ x = [int](($pa.x + $pb.x) / 2); y = [int]([Math]::Max($pa.y + $pa.altura, $pb.y + $pb.altura) + 60); largura = 170; altura = 70 }
        script = [pscustomobject][ordered]@{ acaoNativa = 'criarOportunidadeCigam'; parametros = [pscustomobject][ordered]@{ usuario = $UsuarioCigam; situacao = $Situacao; unidadeNegocio = $UnidadeNegocio; eventoGerador = 'LEAD' }; codigo = ''; camposSaida = @('cigamOportunidade') }
    }
    [void]$els.Insert($els.IndexOf($bom), $tarefa)
    $def.elementos = @($els)
    $mudouFluxo = $true; Mudou "tarefa 'Criar oportunidade no CIGAM' antes de 'Criar B.O.M.'"
}
$transicoes = [System.Collections.ArrayList]@($def.transicoes)
# Toda seta que chega em "Criar B.O.M." passa a chegar na tarefa nova (a tarefa segue para o B.O.M.).
$nomeDe = @{}; foreach ($e in $els) { $nomeDe[$e.id] = $e.nome }
$entradas = @($transicoes | Where-Object { $_.destinoId -eq $bom.id -and $_.origemId -ne $tarefa.id })
if (-not $entradas.Count -and -not ($transicoes | Where-Object { $_.destinoId -eq $tarefa.id })) {
    $saidas = ($transicoes | Where-Object { $_.origemId -eq $avaliacao.id } | ForEach-Object { "$($nomeDe[$_.origemId]) → $($nomeDe[$_.destinoId])" }) -join '; '
    throw "Nenhuma seta chega em 'Criar B.O.M.' no fluxo publicado. Setas da Avaliação da DEIP: $saidas"
}
foreach ($t in $entradas) {
    $origem = $els | Where-Object { $_.id -eq $t.origemId } | Select-Object -First 1
    $t.destinoId = $tarefa.id
    if ($origem) { $t.pontos = @((Centro $origem 'saida'), (Centro $tarefa 'entrada')) }
    if ($t.PSObject.Properties.Name -contains 'rotuloPosicao') { $t.PSObject.Properties.Remove('rotuloPosicao') }
    $mudouFluxo = $true; Mudou "$($nomeDe[$t.origemId])$(if ($t.rotulo) { " ($($t.rotulo))" }) → $($tarefa.nome)"
}
$outraEtapa = $entradas | Where-Object { $o = $_.origemId; $e = $els | Where-Object { $_.id -eq $o } | Select-Object -First 1; $e -and $e.tipo -eq 'tarefaHumana' -and $e.id -ne $avaliacao.id }
if ($outraEtapa) {
    Write-Host "  ! A aprovação da DEIP não leva direto ao B.O.M. (ainda passa por outra etapa). A oportunidade será criada quando o fluxo chegar ao B.O.M." -ForegroundColor Yellow
    Write-Host "    Setas da Avaliação da DEIP: $(($transicoes | Where-Object { $_.origemId -eq $avaliacao.id } | ForEach-Object { "$($nomeDe[$_.destinoId])$(if ($_.rotulo) { " ($($_.rotulo))" })" }) -join '; ')" -ForegroundColor Yellow
}
if (-not ($transicoes | Where-Object { $_.origemId -eq $tarefa.id -and $_.destinoId -eq $bom.id })) {
    [void]$transicoes.Add([pscustomobject][ordered]@{ id = 't_cigam_bom'; origemId = $tarefa.id; destinoId = $bom.id; tipoCondicao = 'sempre'; padrao = $false; excecao = $false
        pontos = @((Centro $tarefa 'saida'), (Centro $bom 'entrada')) })
    $mudouFluxo = $true; Mudou "$($tarefa.nome) → Criar B.O.M."
}
$def.transicoes = @($transicoes)
$maps = [System.Collections.ArrayList]@($bom.subprocesso.mapeamentos)
foreach ($k in 'cigamCliente', 'cigamOportunidade', 'cigamRepresentante') {
    if ($maps | Where-Object { $_.destino -eq $k }) { Info "B.O.M. já recebe $k"; continue }
    [void]$maps.Add([pscustomobject]@{ origem = "campo:$k"; destino = $k }); $mudouFluxo = $true; Mudou "B.O.M. recebe $k"
}
$bom.subprocesso.mapeamentos = @($maps)
if ($mudouFluxo -and -not $Simular) {
    $novo = $def | ConvertTo-Json -Depth 100 -Compress
    $null = $novo | ConvertFrom-Json -Depth 100
    Chamar PATCH "$cjFluxo($($fx.dgt_fluxoid))" @{ dgt_definicaojson = $novo } | Out-Null
}

# ---------------------------------------------------------------- 5. regras do CRM-DYNAMICS
Write-Host "`n[5] Integração $Integracao" -ForegroundColor Cyan
$cjCfg = Conjunto 'dgt_integracaoconfiguracao'
$cfg = (Chamar GET "$($cjCfg)?`$select=dgt_name,dgt_configuracaojson&`$filter=dgt_name eq '$Integracao'").value | Select-Object -First 1
if (-not $cfg) { throw "Integração $Integracao não encontrada." }
$regras = $cfg.dgt_configuracaojson | ConvertFrom-Json -Depth 100 -DateKind String
$mudouRegra = $false
foreach ($ent in @($regras.entradas) | Where-Object { $_ -and $_.campos }) {
    foreach ($k in 'cigamCliente', 'cigamContato', 'cigamRepresentante') {
        if ($ent.campos.PSObject.Properties.Name -contains $k) { continue }
        $ent.campos | Add-Member -NotePropertyName $k -NotePropertyValue $k; $mudouRegra = $true; Mudou "entrada $($ent.chave) leva $k"
    }
}
$sai = @($regras.saidas) | Where-Object { $_ -and $_.chave -eq 'situacao-proposta' } | Select-Object -First 1
if (-not $sai) { Write-Host "  ! saída situacao-proposta não encontrada: o número não volta ao CRM" -ForegroundColor Yellow }
elseif (-not ($sai.corpo.PSObject.Properties.Name -contains 'dgt_numerooportunidadecigam')) {
    $sai.corpo | Add-Member -NotePropertyName 'dgt_numerooportunidadecigam' -NotePropertyValue '{campo:cigamOportunidade}'
    $mudouRegra = $true; Mudou 'saída situacao-proposta devolve dgt_numerooportunidadecigam'
}
if ($mudouRegra -and -not $Simular) {
    $json = $regras | ConvertTo-Json -Depth 100
    $res = (Chamar POST 'dgt_GerenciarIntegracao' @{ PayloadJson = (@{ acao = 'salvarConfiguracao'; integracao = $Integracao; configuracaoJson = $json } | ConvertTo-Json -Depth 5 -Compress) }).ResultadoJson | ConvertFrom-Json
    if ($res.ok) { Write-Host "  ✓ $($res.mensagem)" -ForegroundColor Green } else { throw "Regras não salvas: $($res.mensagem)" }
}

# ---------------------------------------------------------------- 6. integração CIGAM-OPORTUNIDADE
Write-Host "`n[6] Integração CIGAM-OPORTUNIDADE" -ForegroundColor Cyan
$cig = (Chamar GET "$($cjCfg)?`$select=dgt_name,dgt_url,dgt_segredofinal&`$filter=dgt_name eq 'CIGAM-OPORTUNIDADE'").value | Select-Object -First 1
if ($cig) { Info "já existe (endereço: $($cig.dgt_url); senha: $(if ($cig.dgt_segredofinal) { 'salva' } else { 'NÃO salva' }))" }
elseif (-not $Simular) {
    $res = (Chamar POST 'dgt_GerenciarIntegracao' @{ PayloadJson = (@{ acao = 'criar'; integracao = 'CIGAM-OPORTUNIDADE'; url = $UrlCigam; ambiente = $AmbienteCigam
        descricao = 'API oficial do CIGAM: cria a oportunidade quando a DEIP é aprovada. Segredo = senha do usuário de integração.' } | ConvertTo-Json -Compress) }).ResultadoJson | ConvertFrom-Json
    if ($res.ok) { Mudou "criada ($UrlCigam, $AmbienteCigam)" } else { throw $res.mensagem }
} else { Mudou "criaria a integração ($UrlCigam, $AmbienteCigam)" }

Write-Host ''
if ($Simular) { Write-Host "$mudancas mudança(s). Rode sem -Simular para gravar." -ForegroundColor Cyan }
else {
    Write-Host "Concluído ($mudancas mudança(s))." -ForegroundColor Cyan
    Write-Host '  Falta: no portal, Integrações › CIGAM-OPORTUNIDADE › Segredo = senha do usuário de integração (digite só lá).' -ForegroundColor Yellow
}
