<#
.SYNOPSIS
  DGT CRM | Fase 24u — diminui a altura do "Painel da oportunidade" no formulário.

.DESCRIPTION
  O painel é um recurso da Web (HTML) dentro do formulário. A altura dele é fixa e vem do
  "Número de linhas" da célula (rowspan), não do conteúdo; por isso sobra espaço em branco.
  O script localiza os recursos da Web do formulário da Oportunidade, mostra quantas linhas
  cada um ocupa e reduz o painel para -Linhas (padrão: metade do atual). A rolagem fica
  "automática": se o conteúdo crescer, aparece barra de rolagem em vez de cortar.
  Use -Simular para só ver. Rode de novo com outro -Linhas para ajustar. Autenticação interativa.
.EXAMPLE
  .\DGT_CRM_Fase24u_PainelAltura.ps1 -Simular
  .\DGT_CRM_Fase24u_PainelAltura.ps1 -Linhas 10
#>
[CmdletBinding()]
param(
    [string]$EnvironmentUrl = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$SolutionUniqueName = 'DGTCRMIALab',
    [string]$Formulario = 'DGT IA Lab - Oportunidade',
    [string]$Rotulo = 'Painel',          # parte do rótulo ou do nome do recurso da Web
    [int]$Linhas = 0,                    # 0 = metade do atual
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

$CLASSE_WR = '{9FDF5F91-88B1-47F4-AD53-C11EFC01A01D}'
$forms = (Chamar GET "systemforms?`$select=formid,name,formxml&`$filter=objecttypecode eq 'opportunity' and type eq 2 and name eq '$Formulario'").value
if (-not $forms.Count) { throw "Formulário '$Formulario' não encontrado." }
$publicar = $false
foreach ($f in $forms) {
    Write-Host "`n[$($f.name)]" -ForegroundColor Cyan
    $doc = New-Object System.Xml.XmlDocument; $doc.PreserveWhitespace = $true; $doc.LoadXml($f.formxml)
    $ctls = @($doc.SelectNodes('//tabs//control') | Where-Object { $_.GetAttribute('classid').ToUpper() -eq $CLASSE_WR })
    if (-not $ctls.Count) { Info 'nenhum recurso da Web no corpo'; continue }
    $mudou = $false
    foreach ($ctl in $ctls) {
        $cell = $ctl.ParentNode; $row = $cell.ParentNode
        $rot = ($cell.SelectSingleNode('labels/label') | Select-Object -First 1 | ForEach-Object { $_.GetAttribute('description') })
        $url = ($ctl.SelectSingleNode('parameters/Url') | ForEach-Object { $_.InnerText })
        $atual = [int]($(if ($cell.GetAttribute('rowspan')) { $cell.GetAttribute('rowspan') } else { '1' }))
        $sec = $row.ParentNode.ParentNode   # rows -> section
        $nomeSec = $sec.GetAttribute('name')
        Write-Host ("  • {0} | recurso {1} | seção {2} | {3} linha(s)" -f $rot, $url, $nomeSec, $atual)
        if (-not (("$rot $url") -match [regex]::Escape($Rotulo))) { continue }

        $novo = if ($Linhas -gt 0) { $Linhas } else { [math]::Max(4, [math]::Ceiling($atual / 2)) }
        if ($novo -eq $atual) { Info "já ocupa $atual linha(s)"; continue }
        $cell.SetAttribute('rowspan', "$novo")
        # linhas vazias que acompanham a célula (o designer grava rowspan-1 <row/> logo abaixo)
        $vazias = @(); $prox = $row.NextSibling
        while ($prox) {
            if ($prox.NodeType -eq 'Element') { if ($prox.Name -eq 'row' -and -not $prox.SelectNodes('cell').Count) { $vazias += $prox } else { break } }
            $prox = $prox.NextSibling
        }
        $querVazias = $novo - 1
        if ($vazias.Count -gt $querVazias) { $vazias[$querVazias..($vazias.Count - 1)] | ForEach-Object { [void]$_.ParentNode.RemoveChild($_) } }
        elseif ($vazias.Count -lt $querVazias -and $vazias.Count -gt 0) {
            $ref = $vazias[-1]; for ($i = $vazias.Count; $i -lt $querVazias; $i++) { $n = $doc.CreateElement('row'); [void]$ref.ParentNode.InsertAfter($n, $ref); $ref = $n }
        }
        $par = $ctl.SelectSingleNode('parameters')
        if ($par) {
            $sc = $par.SelectSingleNode('Scrolling')
            if (-not $sc) { $sc = $doc.CreateElement('Scrolling'); [void]$par.AppendChild($sc) }
            $sc.InnerText = 'auto'
        }
        Ok "$rot : $atual → $novo linha(s) (rolagem automática)"
        $mudou = $true
    }
    if ($mudou -and -not $Simular) { Chamar PATCH "systemforms($($f.formid))" @{ formxml = $doc.OuterXml } | Out-Null; $publicar = $true }
}
if ($publicar) {
    Chamar POST 'PublishXml' @{ ParameterXml = '<importexportxml><entities><entity>opportunity</entity></entities></importexportxml>' } | Out-Null
    Ok 'publicado'
}
Write-Host "`nConcluído. Abra a oportunidade com Ctrl+F5. Ficou curto ou alto? Rode de novo com -Linhas <n>." -ForegroundColor Cyan
