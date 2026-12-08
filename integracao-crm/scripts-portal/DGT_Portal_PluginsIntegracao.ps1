<#
.SYNOPSIS
  DGT Portal | Plugins do conector das integrações: atualiza a DLL e registra os passos que faltam.

.DESCRIPTION
  Ambiente do portal. Idempotente: só cria o que falta.
    1. Atualiza o assembly DGT.Treinamentos.Plugins com a DLL compilada (dotnet build -c Release).
    2. Registra os tipos novos: ProcessarEntradaIntegracaoPlugin e IntegracaoSaidaPlugin.
    3. Passos:
         ProcessarEntradaIntegracaoPlugin  mensagem dgt_ProcessarEntradaIntegracao · PostOperation · síncrono
         IntegracaoSaidaPlugin             Update de dgt_ambienteregistro (dgt_etapaatual, dgt_situacao)
                                           PostOperation · assíncrono · imagens Pre "Pre" e Post "Post"
         GerenciarIntegracaoPlugin         só confere (já registrado: a DLL nova traz as ações novas)
  Não mexe nos outros plugins. Autenticação interativa; nenhuma credencial é gravada. Renomeie para .ps1.
.EXAMPLE
  cd C:\DGT\DGT-Portal-Treinamentos\portal-treinamentos\server\DGT.Treinamentos.Plugins
  dotnet build -c Release
  & "$HOME\Downloads\DGT_Portal_PluginsIntegracao.ps1"
#>
[CmdletBinding()]
param(
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Solucao = 'DGTPortaldeConhecimentoeTreinamentos',
    [string]$Dll = (Join-Path (Get-Location) 'bin\Release\net462\DGT.Treinamentos.Plugins.dll')
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"
$NS = 'DGT.Treinamentos.Plugins'

if (-not (Test-Path $Dll)) { throw "DLL não encontrada: $Dll`nRode antes, na pasta server\DGT.Treinamentos.Plugins: dotnet build -c Release" }
$arquivo = Get-Item $Dll
if ($arquivo.LastWriteTime -lt [datetime]'2026-12-04') { throw "A DLL é de $($arquivo.LastWriteTime.ToString('dd/MM/yyyy HH:mm')) (antes do patch). Confira se está no branch integracao-conector-crm e rode dotnet build -c Release." }

Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $UrlAmbiente
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; 'MSCRM.SolutionUniqueName' = $Solucao }

function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null) {
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $Cab }
    if ($null -ne $Corpo) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($Corpo | ConvertTo-Json -Depth 10 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
    for ($i = 1; ; $i++) {
        try { return Invoke-RestMethod @p }
        catch {
            $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
            if ($i -lt 5 -and $c -match '429|Too Many|try again|being processed') { Start-Sleep -Seconds (10 * $i); continue }
            Write-Host "  x falhou: $Metodo $($Caminho.Split('?')[0])" -ForegroundColor Red
            Write-Host "    $(($c -split '\r?\n')[0])" -ForegroundColor Red
            throw
        }
    }
}
function Um([string]$Caminho) { $r = Chamar GET $Caminho; if ($r.value.Count) { return $r.value[0] } else { return $null } }
function Ok([string]$m) { Write-Host "  + $m" -ForegroundColor Green }
function Info([string]$m) { Write-Host "  = $m" -ForegroundColor DarkGray }

# ---------------------------------------------------------------- 1. assembly
Write-Host "`n[1] Assembly $NS" -ForegroundColor Cyan
$asm = Um "pluginassemblies?`$select=pluginassemblyid,name,version,modifiedon&`$filter=name eq '$NS'"
if (-not $asm) { throw "Assembly $NS não encontrado no ambiente. O primeiro registro é feito pelo Plugin Registration Tool (Register New Assembly)." }
Chamar PATCH "pluginassemblies($($asm.pluginassemblyid))" @{ content = [Convert]::ToBase64String([IO.File]::ReadAllBytes($arquivo.FullName)) } | Out-Null
Ok "DLL de $($arquivo.LastWriteTime.ToString('dd/MM/yyyy HH:mm')) enviada"

# ---------------------------------------------------------------- 2. tipos
Write-Host "`n[2] Tipos de plugin" -ForegroundColor Cyan
$tipos = @{}
foreach ($nome in 'ProcessarEntradaIntegracaoPlugin', 'IntegracaoSaidaPlugin', 'GerenciarIntegracaoPlugin') {
    $tn = "$NS.$nome"
    $tipo = Um "plugintypes?`$select=plugintypeid&`$filter=typename eq '$tn'"
    if ($tipo) { Info "já existe: $nome" }
    else {
        Chamar POST 'plugintypes' @{ typename = $tn; name = $tn; friendlyname = $nome; 'pluginassemblyid@odata.bind' = "/pluginassemblies($($asm.pluginassemblyid))" } | Out-Null
        $tipo = Um "plugintypes?`$select=plugintypeid&`$filter=typename eq '$tn'"
        Ok "registrado: $nome"
    }
    $tipos[$nome] = $tipo.plugintypeid
}

# ---------------------------------------------------------------- 3. passos
function Passo([string]$Tipo, [string]$Mensagem, [string]$Tabela, [int]$Modo, [string]$Atributos, [string]$Nome) {
    $msg = Um "sdkmessages?`$select=sdkmessageid&`$filter=name eq '$Mensagem'"
    if (-not $msg) { throw "Mensagem $Mensagem não encontrada (Custom API criada há pouco? aguarde alguns minutos e rode de novo)." }
    $existe = Um "sdkmessageprocessingsteps?`$select=sdkmessageprocessingstepid,statecode,mode&`$filter=_eventhandler_value eq $($tipos[$Tipo]) and _sdkmessageid_value eq $($msg.sdkmessageid)"
    if ($existe) {
        Info "passo já existe: $Nome$(if ($existe.statecode -ne 0) { ' (DESATIVADO: ative no Plugin Registration Tool)' })"
        return $existe.sdkmessageprocessingstepid
    }
    $corpo = @{
        name = $Nome; stage = 40; mode = $Modo; rank = 1; supporteddeployment = 0
        asyncautodelete = ($Modo -eq 1)
        'eventhandler_plugintype@odata.bind' = "/plugintypes($($tipos[$Tipo]))"
        'sdkmessageid@odata.bind' = "/sdkmessages($($msg.sdkmessageid))"
    }
    if ($Tabela) {
        $filtro = Um "sdkmessagefilters?`$select=sdkmessagefilterid&`$filter=_sdkmessageid_value eq $($msg.sdkmessageid) and primaryobjecttypecode eq '$Tabela'"
        if (-not $filtro) { throw "Filtro da mensagem $Mensagem para $Tabela não encontrado." }
        $corpo['sdkmessagefilterid@odata.bind'] = "/sdkmessagefilters($($filtro.sdkmessagefilterid))"
    }
    if ($Atributos) { $corpo.filteringattributes = $Atributos }
    Chamar POST 'sdkmessageprocessingsteps' $corpo | Out-Null
    Ok "passo criado: $Nome"
    return (Um "sdkmessageprocessingsteps?`$select=sdkmessageprocessingstepid&`$filter=_eventhandler_value eq $($tipos[$Tipo]) and _sdkmessageid_value eq $($msg.sdkmessageid)").sdkmessageprocessingstepid
}
function Imagem([string]$Passo, [string]$Alias, [int]$Tipo, [string]$Atributos) {
    if (Um "sdkmessageprocessingstepimages?`$select=entityalias&`$filter=_sdkmessageprocessingstepid_value eq $Passo and entityalias eq '$Alias'") { Info "imagem já existe: $Alias"; return }
    $corpo = @{ name = $Alias; entityalias = $Alias; imagetype = $Tipo; messagepropertyname = 'Target'; 'sdkmessageprocessingstepid@odata.bind' = "/sdkmessageprocessingsteps($Passo)" }
    if ($Atributos) { $corpo.attributes = $Atributos }
    Chamar POST 'sdkmessageprocessingstepimages' $corpo | Out-Null
    Ok "imagem criada: $Alias"
}

Write-Host "`n[3] Passos" -ForegroundColor Cyan
Passo 'ProcessarEntradaIntegracaoPlugin' 'dgt_ProcessarEntradaIntegracao' '' 0 '' "$NS.ProcessarEntradaIntegracaoPlugin: dgt_ProcessarEntradaIntegracao" | Out-Null
$saida = Passo 'IntegracaoSaidaPlugin' 'Update' 'dgt_ambienteregistro' 1 'dgt_etapaatual,dgt_situacao' "$NS.IntegracaoSaidaPlugin: Update de dgt_ambienteregistro"
Imagem $saida 'Pre' 0 'dgt_etapaatual,dgt_situacao'
Imagem $saida 'Post' 1 ''
Passo 'GerenciarIntegracaoPlugin' 'dgt_GerenciarIntegracao' '' 0 '' "$NS.GerenciarIntegracaoPlugin: dgt_GerenciarIntegracao" | Out-Null

Write-Host "`nConcluído." -ForegroundColor Cyan
Write-Host '  Próximo: publicar o pacote do portal e configurar Integrações › CRM-DYNAMICS (Segredo e Regras do conector).'
