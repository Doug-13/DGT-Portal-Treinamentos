<#
.SYNOPSIS
  DGT Portal | Mostra onde um registro de ambiente guarda os seus dados e arquivos (somente leitura).

.DESCRIPTION
  Lê o registro pelo código (ex.: PT-2026-0004) e lista:
    - os campos gravados em dgt_valoresjson (chave e início do valor);
    - qualquer valor com cara de link/arquivo (http, .pdf, .docx, .html...) em valores e no estado do fluxo.
  Não altera nada. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_Portal_VerRegistro.ps1 -Codigo PT-2026-0004
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Codigo,
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com'
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $UrlAmbiente
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json' }
function Ler([string]$c) { Invoke-RestMethod -Method GET -Uri "$Api/$c" -Headers $Cab }

$conj = (Ler "EntityDefinitions(LogicalName='dgt_ambienteregistro')?`$select=EntitySetName").EntitySetName
$r = (Ler "$($conj)?`$select=dgt_codigo,dgt_name,dgt_etapaatual,dgt_situacao,dgt_valoresjson,dgt_fluxoestado&`$filter=dgt_codigo eq '$($Codigo.Replace("'", "''"))'").value
if (-not $r.Count) { throw "Registro $Codigo não encontrado." }
$reg = $r[0]
Write-Host "`n$($reg.dgt_codigo) — $($reg.dgt_name)  |  etapa: $($reg.dgt_etapaatual)  |  situação: $($reg.dgt_situacao)" -ForegroundColor Cyan

Write-Host "`nCampos (dgt_valoresjson):" -ForegroundColor Cyan
$valores = if ($reg.dgt_valoresjson) { $reg.dgt_valoresjson | ConvertFrom-Json } else { $null }
if ($valores) {
    foreach ($p in $valores.PSObject.Properties) {
        $v = if ($p.Value -is [string]) { $p.Value } else { ($p.Value | ConvertTo-Json -Compress -Depth 5) }
        if ($v.Length -gt 140) { $v = $v.Substring(0, 140) + '…' }
        Write-Host ("  {0,-28} {1}" -f $p.Name, $v)
    }
} else { Write-Host '  (vazio)' }

Write-Host "`nLinks e arquivos encontrados:" -ForegroundColor Cyan
$achou = $false
foreach ($fonte in @(@{ Nome = 'valores'; Texto = [string]$reg.dgt_valoresjson }, @{ Nome = 'estado do fluxo'; Texto = [string]$reg.dgt_fluxoestado })) {
    foreach ($m in [regex]::Matches($fonte.Texto, '"([A-Za-z0-9_]+)"\s*:\s*"([^"]*(https?://|/sites/|\.pdf|\.docx?|\.xlsx?|\.html?|\.pptx?)[^"]*)"')) {
        $achou = $true
        $v = $m.Groups[2].Value; if ($v.Length -gt 200) { $v = $v.Substring(0, 200) + '…' }
        Write-Host ("  [{0}] {1} = {2}" -f $fonte.Nome, $m.Groups[1].Value, $v) -ForegroundColor Green
    }
}
if (-not $achou) { Write-Host '  nenhum: o arquivo fica só na pasta de anexos do SharePoint (não no registro).' -ForegroundColor Yellow }
