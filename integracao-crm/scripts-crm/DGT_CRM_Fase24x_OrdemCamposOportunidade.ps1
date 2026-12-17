<#
.SYNOPSIS
  DGT CRM | Fase 24x — ordem dos campos da seção "Oportunidade".

.DESCRIPTION
  No formulário DGT IA Lab - Oportunidade, deixa a seção onde está o "Nome do Projeto" nesta ordem:
    Nome do Projeto, Conta (prefeitura / instituição), Cliente potencial, Origem da oportunidade, Contato.
  Os campos são achados pelo rótulo que aparece no formulário (ou o nome da coluna). Outros campos da seção
  continuam depois deles. Nenhum campo é criado ou retirado. Use -Simular para só ver. Idempotente.
.EXAMPLE
  .\DGT_CRM_Fase24x_OrdemCamposOportunidade.ps1 -Simular
  .\DGT_CRM_Fase24x_OrdemCamposOportunidade.ps1
#>
[CmdletBinding()]
param(
    [string]$EnvironmentUrl = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$SolutionUniqueName = 'DGTCRMIALab',
    [string]$Formulario = 'DGT IA Lab - Oportunidade',
    [string[]]$Ordem = @('Nome do Projeto', 'Conta (prefeitura / instituição)', 'Cliente potencial', 'Origem da oportunidade', 'Contato'),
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
function Ok([string]$m) { Write-Host "  + $m" -ForegroundColor Green }
function Info([string]$m) { Write-Host "  = $m" -ForegroundColor DarkGray }
Write-Host "Ambiente: $EnvironmentUrl$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan

function Norm([string]$x) { (($x -replace '\s+', ' ').Trim().ToLowerInvariant().Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}', '') }

# rótulos das colunas da oportunidade (para campos sem rótulo próprio no formulário)
$meta = @{}
foreach ($a in (Chamar GET "EntityDefinitions(LogicalName='opportunity')/Attributes?`$select=LogicalName,DisplayName").value) {
    $l = $a.DisplayName.UserLocalizedLabel.Label; if ($l) { $meta[$a.LogicalName] = $l }
}
$alvo = $Ordem | ForEach-Object { Norm $_ }

$forms = (Chamar GET "systemforms?`$select=formid,name,formxml&`$filter=objecttypecode eq 'opportunity' and type eq 2 and name eq '$Formulario'").value
if (-not $forms.Count) { throw "Formulário '$Formulario' não encontrado." }
$publicar = $false
foreach ($f in $forms) {
    $doc = New-Object System.Xml.XmlDocument; $doc.PreserveWhitespace = $true; $doc.LoadXml($f.formxml)
    $ctlNome = $doc.SelectSingleNode("//tabs//control[@datafieldname='name']")
    if (-not $ctlNome) { Info "$($f.name): sem Nome do Projeto no corpo"; continue }
    $rows = $ctlNome.ParentNode.ParentNode.ParentNode      # control > cell > row > rows
    $linhas = @($rows.SelectNodes('row'))
    $info = foreach ($r in $linhas) {
        $c = $r.SelectSingleNode('cell'); $ctl = if ($c) { $c.SelectSingleNode('control') } else { $null }
        $rot = if ($c) { ($c.SelectSingleNode('labels/label') | Select-Object -First 1 | ForEach-Object { $_.GetAttribute('description') }) } else { '' }
        $campo = if ($ctl) { $ctl.GetAttribute('datafieldname') } else { '' }
        if (-not $rot -and $campo) { $rot = $meta[$campo] }
        [pscustomobject]@{ Row = $r; Rotulo = "$rot"; Campo = $campo; Pos = [array]::IndexOf($alvo, (Norm "$rot")) }
    }
    $antes = ($info | ForEach-Object { if ($_.Rotulo) { $_.Rotulo } else { '(vazio)' } }) -join ' | '
    $faltam = $Ordem | Where-Object { $alvo.IndexOf((Norm $_)) -notin $info.Pos }
    if ($faltam) { Write-Host "  ! $($f.name): não achei na seção: $($faltam -join ', ')" -ForegroundColor Yellow }
    $nova = @($info | Where-Object { $_.Pos -ge 0 } | Sort-Object Pos) + @($info | Where-Object { $_.Pos -lt 0 })
    $depois = ($nova | ForEach-Object { if ($_.Rotulo) { $_.Rotulo } else { '(vazio)' } }) -join ' | '
    if ($antes -eq $depois) { Info "$($f.name): já está nessa ordem"; continue }
    foreach ($i in $info) { [void]$rows.RemoveChild($i.Row) }
    foreach ($n in $nova) { [void]$rows.AppendChild($n.Row) }
    Write-Host "  antes : $antes" -ForegroundColor DarkGray
    Ok "$($f.name): $depois"
    if (-not $Simular) { Chamar PATCH "systemforms($($f.formid))" @{ formxml = $doc.OuterXml } | Out-Null; $publicar = $true }
}
if ($publicar) {
    Chamar POST 'PublishXml' @{ ParameterXml = '<importexportxml><entities><entity>opportunity</entity></entities></importexportxml>' } | Out-Null
    Ok 'publicado'
}
Write-Host "`nConcluído. Abra a oportunidade com Ctrl+F5." -ForegroundColor Cyan
