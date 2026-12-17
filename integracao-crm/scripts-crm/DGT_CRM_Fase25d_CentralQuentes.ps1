<#
.SYNOPSIS
  DGT CRM | Fase 25d — Central Comercial: cartão "Quentes e muito quentes" conta leads e oportunidades.
.EXAMPLE
  .\DGT_CRM_Fase25d_CentralQuentes.ps1
#>
[CmdletBinding()]
param(
    [string]$EnvironmentUrl = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$SolutionUniqueName = 'DGTCRMIALab',
    [string]$Pagina = 'dgt_/centralcomercial/index.html',
    [switch]$Simular
)
$ErrorActionPreference = 'Stop'
$EnvironmentUrl = $EnvironmentUrl.TrimEnd('/')
$Api = "$EnvironmentUrl/api/data/v9.2"
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $EnvironmentUrl
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; 'MSCRM.SolutionUniqueName' = $SolutionUniqueName }
function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null) {
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $Cab }
    if ($null -ne $Corpo) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($Corpo | ConvertTo-Json -Depth 20 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
    try { return Invoke-RestMethod @p }
    catch {
        $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
        throw "Falha em $Metodo $($Caminho.Split('?')[0]): $(($c -split '\r?\n')[0])"
    }
}
function B([string]$x) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($x)) }
Write-Host "Ambiente: $EnvironmentUrl$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan

$wr = (Chamar GET "webresourceset?`$select=webresourceid,content&`$filter=name eq '$Pagina'").value
if (-not $wr.Count) { throw "Página $Pagina não encontrada." }
$id = $wr[0].webresourceid
$html = (B $wr[0].content) -replace "`r`n", "`n"
if (-not $html.Contains('id="filtroCard"')) { throw 'Rode antes a DGT_CRM_Fase25c_CentralCartoesFiltro.ps1.' }

$de = B 'ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoIm5RdWVudGVzIikudGV4dENvbnRlbnQgPSBsZWFkcy5maWx0ZXIoZnVuY3Rpb24obCl7IHJldHVybiBsLnRlbXA9PT0xIHx8IGwudGVtcD09PTI7IH0pLmxlbmd0aDs='
$para = B 'ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoIm5RdWVudGVzIikudGV4dENvbnRlbnQgPSBsZWFkcy5jb25jYXQob3BvcnQpLmZpbHRlcihmdW5jdGlvbihsKXsgcmV0dXJuIGwudGVtcD09PTEgfHwgbC50ZW1wPT09MjsgfSkubGVuZ3RoOw=='
if ($html.Contains($para)) { Write-Host '  = o cartão já conta leads e oportunidades' -ForegroundColor DarkGray; return }
if (([regex]::Matches($html, [regex]::Escape($de))).Count -ne 1) { Write-Host '  ! trecho da contagem não encontrado; nada foi alterado.' -ForegroundColor Yellow; return }
$html = $html.Replace($de, $para)
Write-Host '  + "Quentes e muito quentes" passa a contar leads E oportunidades' -ForegroundColor Green
if ($Simular) { Write-Host "`nRode sem -Simular para publicar." -ForegroundColor Cyan; return }
Chamar PATCH "webresourceset($id)" @{ content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($html)) } | Out-Null
Chamar POST 'PublishXml' @{ ParameterXml = "<importexportxml><webresources><webresource>$id</webresource></webresources></importexportxml>" } | Out-Null
Write-Host '  + página publicada' -ForegroundColor Green
Write-Host 'Concluído. Abra a Central Comercial e atualize (Ctrl+F5).' -ForegroundColor Cyan
