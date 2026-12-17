<#
.SYNOPSIS
  Instala a Custom API dgt_ChamarIntegracao (DGT.integracao no script do fluxo).

.DESCRIPTION
  Idempotente (só cria o que falta). Nenhum segredo passa por este script.
    [1] Envia a DLL nova do assembly DGT.Treinamentos.Plugins.
    [2] Registra o tipo ChamarIntegracaoPlugin.
    [3] Cria a Custom API dgt_ChamarIntegracao (PayloadJson -> ResultadoJson),
        exigindo o privilégio de gravar registros de ambiente.
    [4] Registra o passo síncrono (PostOperation) da Custom API.

  O endereço e o segredo de cada integração continuam em Integrações, no portal.

.EXAMPLE
  cd C:\DGT\DGT-Portal-Treinamentos\portal-treinamentos\server\DGT.Treinamentos.Plugins
  dotnet build -c Release
  ..\..\scripts\dataverse\instalar-chamar-integracao.ps1 -Simular
  ..\..\scripts\dataverse\instalar-chamar-integracao.ps1
#>
#Requires -Version 7
[CmdletBinding()]
param(
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Solucao = 'DGTPortaldeConhecimentoeTreinamentos',
    [string]$Dll = (Join-Path (Get-Location) 'bin\Release\net462\DGT.Treinamentos.Plugins.dll'),
    [switch]$Simular
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

if (-not (Get-Module -ListAvailable -Name Az.Accounts)) { Install-Module Az.Accounts -Scope CurrentUser -Force -AllowClobber }
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $UrlAmbiente
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; 'MSCRM.SolutionUniqueName' = $Solucao }

function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null) {
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $Cab }
    if ($null -ne $Corpo) {
        $p.Body = [Text.Encoding]::UTF8.GetBytes(($Corpo | ConvertTo-Json -Depth 20 -Compress))
        $p.ContentType = 'application/json; charset=utf-8'
    }
    try { return Invoke-RestMethod @p }
    catch {
        $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
        $st = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
        throw "Falha em $Metodo $($Caminho.Split('?')[0]) (HTTP $st): $c"
    }
}
function Um([string]$Caminho) { $r = Chamar GET $Caminho; if ($r.value.Count) { return $r.value[0] } else { return $null } }
function Info([string]$m) { Write-Host "  = $m" -ForegroundColor DarkGray }
function Mudou([string]$m) { Write-Host "  + $m" -ForegroundColor Green; $script:mudancas++ }
$mudancas = 0

$NS = 'DGT.Treinamentos.Plugins'
$NomeApi = 'dgt_ChamarIntegracao'
$tn = "$NS.ChamarIntegracaoPlugin"

Write-Host "Portal: $UrlAmbiente$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan

# ---------------------------------------------------------------- 1. DLL
Write-Host "`n[1] DLL" -ForegroundColor Cyan
if (-not (Test-Path $Dll)) { throw "DLL não encontrada: $Dll`nRode antes, na pasta server\DGT.Treinamentos.Plugins: dotnet build -c Release" }
$arquivo = Get-Item $Dll
if ($arquivo.LastWriteTime -lt [datetime]'2026-12-15') { throw "A DLL é de $($arquivo.LastWriteTime.ToString('dd/MM/yyyy HH:mm')): rode dotnet build -c Release com o código novo." }
$asm = Um "pluginassemblies?`$select=pluginassemblyid&`$filter=name eq '$NS'"
if (-not $asm) { throw "Assembly $NS não encontrado (o primeiro registro é pelo Plugin Registration Tool)." }
if (-not $Simular) { Chamar PATCH "pluginassemblies($($asm.pluginassemblyid))" @{ content = [Convert]::ToBase64String([IO.File]::ReadAllBytes($arquivo.FullName)) } | Out-Null }
Mudou "DLL de $($arquivo.LastWriteTime.ToString('dd/MM/yyyy HH:mm'))$(if ($Simular) { ' seria enviada' } else { ' enviada' })"

# ---------------------------------------------------------------- 2. tipo do plugin
Write-Host "`n[2] Tipo ChamarIntegracaoPlugin" -ForegroundColor Cyan
$tipo = Um "plugintypes?`$select=plugintypeid&`$filter=typename eq '$tn'"
if ($tipo) { Info 'já registrado' }
elseif (-not $Simular) {
    Chamar POST 'plugintypes' @{ typename = $tn; name = $tn; friendlyname = 'ChamarIntegracaoPlugin'; 'pluginassemblyid@odata.bind' = "/pluginassemblies($($asm.pluginassemblyid))" } | Out-Null
    $tipo = Um "plugintypes?`$select=plugintypeid&`$filter=typename eq '$tn'"
    Mudou 'tipo registrado'
} else { Mudou 'registraria o tipo' }

# ---------------------------------------------------------------- 3. Custom API
Write-Host "`n[3] Custom API $NomeApi" -ForegroundColor Cyan
if (Um "customapis?`$select=customapiid&`$filter=uniquename eq '$NomeApi'") { Info 'já existe' }
elseif (-not $Simular) {
    # Só quem pode gravar registros de ambiente chama a API.
    $priv = (Chamar GET "privileges?`$select=name&`$filter=startswith(name,'prvWritedgt_')").value |
        Where-Object { $_.name.ToLower() -eq 'prvwritedgt_ambienteregistro' } | Select-Object -First 1
    $corpo = @{ uniquename = $NomeApi; name = $NomeApi; displayname = 'Chamar integração (script do fluxo)'
        description = 'Chama o sistema de uma integração (endereço e segredo de Integrações) a partir da tarefa Executar script de um ambiente (plugin ChamarIntegracaoPlugin).'
        bindingtype = 0; isfunction = $false; isprivate = $false; allowedcustomprocessingsteptype = 2
        CustomAPIRequestParameters = @(@{ uniquename = 'PayloadJson'; name = 'PayloadJson'; displayname = 'PayloadJson'; description = 'Entrada (JSON).'; type = 10; isoptional = $true })
        CustomAPIResponseProperties = @(@{ uniquename = 'ResultadoJson'; name = 'ResultadoJson'; displayname = 'ResultadoJson'; description = 'Resultado (JSON).'; type = 10 }) }
    if ($priv) { $corpo.executeprivilegename = $priv.name }
    Chamar POST 'customapis' $corpo | Out-Null
    Mudou 'Custom API criada'
} else { Mudou 'criaria a Custom API' }

# ---------------------------------------------------------------- 4. passo síncrono
Write-Host "`n[4] Passo do plugin" -ForegroundColor Cyan
if (-not $Simular) {
    $msg = $null
    for ($i = 0; $i -lt 12 -and -not $msg; $i++) { $msg = Um "sdkmessages?`$select=sdkmessageid&`$filter=name eq '$NomeApi'"; if (-not $msg) { Start-Sleep -Seconds 10 } }
    if (-not $msg) { throw "A mensagem $NomeApi ainda não apareceu. Rode o script de novo em alguns minutos." }
    $passo = Um "sdkmessageprocessingsteps?`$select=sdkmessageprocessingstepid,statecode&`$filter=_eventhandler_value eq $($tipo.plugintypeid) and _sdkmessageid_value eq $($msg.sdkmessageid)"
    if ($passo) { Info "já existe$(if ($passo.statecode -ne 0) { ' (DESATIVADO: ative no Plugin Registration Tool)' })" }
    else {
        Chamar POST 'sdkmessageprocessingsteps' @{ name = "$tn`: $NomeApi"; stage = 40; mode = 0; rank = 1; supporteddeployment = 0
            'eventhandler_plugintype@odata.bind' = "/plugintypes($($tipo.plugintypeid))"; 'sdkmessageid@odata.bind' = "/sdkmessages($($msg.sdkmessageid))" } | Out-Null
        Mudou 'passo síncrono registrado'
    }
} else { Mudou 'registraria o passo síncrono' }

$Token = $null
$Cab = $null
if ($Simular) { Write-Host "`n$mudancas mudança(s). Rode sem -Simular para gravar." -ForegroundColor Cyan }
else { Write-Host "`nConcluído ($mudancas mudança(s))." -ForegroundColor Cyan }
