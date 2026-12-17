<#
.SYNOPSIS
  DGT CRM | Fase 25f — Central Comercial: com um cartão ativo, a tela mostra só o que ele resume.
.DESCRIPTION
  Leads abertos → só a lista de leads | Quentes / Etapas vencidas → leads e oportunidades filtrados
  Atividades atrasadas → só a agenda, só com as atrasadas | Oportunidades abertas / DEIPs pendentes → só oportunidades
  Visitas → só a Visão da semana | Fechadas → só Fechadas recentemente | Diagnósticos → só Inteligência DGT
  Clicar de novo no cartão ou em "Limpar filtro" volta à tela completa. Requer 25c, 25d e 25e.
.EXAMPLE
  .\DGT_CRM_Fase25f_CentralFocoCartao.ps1 -Simular
  .\DGT_CRM_Fase25f_CentralFocoCartao.ps1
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
if (-not $html.Contains('deips.__porOp')) { throw 'Rode antes a 25c, a 25d e a 25e (Central Comercial).' }
if ($html.Contains('function aplicarFoco')) { Write-Host '  = a página já mostra só a parte do cartão' -ForegroundColor DarkGray; return }

$trocas = @(
    @('ICBmdW5jdGlvbiBtYXJjYXJDYXJkKCl7Cg==','ICAvLyBmb2NvOiBjb20gdW0gY2FydMOjbyBhdGl2bywgYSB0ZWxhIG1vc3RyYSBzw7MgYSBwYXJ0ZSBxdWUgZWxlIHJlc3VtZQogIHZhciBGT0NPID0ge2xlYWRzOlsibGVhZHMiXSwgcXVlbnRlczpbImxlYWRzIiwib3BvcnQiXSwgdmVuY2lkYXM6WyJsZWFkcyIsIm9wb3J0Il0sIGF0cmFzYWRhczpbImFnZW5kYSJdLAogICAgb3BvcnQ6WyJvcG9ydCJdLCBkZWlwOlsib3BvcnQiXSwgdmlzaXRhczpbInNlbWFuYSJdLCBnYW5oYXM6WyJnYW5oYXMiXSwgaWE6WyJpYSJdfTsKICBmdW5jdGlvbiBwYXJ0ZXNEYVRlbGEoKXsKICAgIHZhciBzZWMgPSBmdW5jdGlvbihpZCl7IHZhciBoID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpOyByZXR1cm4gaCA/IGguY2xvc2VzdCgic2VjdGlvbiIpIDogbnVsbDsgfTsKICAgIHZhciBjb3Jwb0wgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgiY29ycG9MZWFkcyIpLCBjb3Jwb08gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgiY29ycG9PcG9ydCIpOwogICAgdmFyIGNhYkwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgidExlYWRzIikuY2xvc2VzdCgiLmJsb2NvLWNhYiIpLCBzZWNMID0gc2VjKCJ0TGVhZHMiKTsKICAgIHZhciBjYWJPID0gc2VjTCA/IHNlY0wucXVlcnlTZWxlY3RvcigiLmJsb2NvLWNhYi5pbmQiKSA6IG51bGw7CiAgICByZXR1cm4gewogICAgICBzZW1hbmE6IFtkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgic2VtYW5hV3JhcCIpXSwKICAgICAgbGVhZHM6IFtjYWJMLCBzZWNMID8gc2VjTC5xdWVyeVNlbGVjdG9yKCIubGVnZW5kYSIpIDogbnVsbCwgY29ycG9MID8gY29ycG9MLmNsb3Nlc3QoIi5yb2xhZ2VtIikgOiBudWxsXSwKICAgICAgb3BvcnQ6IFtjYWJPLCBjb3Jwb08gPyBjb3Jwb08uY2xvc2VzdCgiLnJvbGFnZW0iKSA6IG51bGxdLAogICAgICBhZ2VuZGE6IFtzZWMoInRBZ2VuZGEiKV0sIGdhbmhhczogW3NlYygidEdhbmhhcyIpXSwgaWE6IFtzZWMoInRJQSIpXSwKICAgICAgX3NlY0w6IHNlY0wsIF9sYXRlcmFsOiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCIubGF0ZXJhbCIpLCBfbWFpbjogZG9jdW1lbnQucXVlcnlTZWxlY3RvcigibWFpbiIpCiAgICB9OwogIH0KICBmdW5jdGlvbiBhcGxpY2FyRm9jbygpewogICAgdmFyIHAgPSBwYXJ0ZXNEYVRlbGEoKSwgcXVlciA9IEZPQ09bZXN0YWRvLmNhcmRdIHx8IG51bGw7CiAgICBbInNlbWFuYSIsImxlYWRzIiwib3BvcnQiLCJhZ2VuZGEiLCJnYW5oYXMiLCJpYSJdLmZvckVhY2goZnVuY3Rpb24oayl7CiAgICAgIHZhciBtb3N0cmEgPSAhcXVlciB8fCBxdWVyLmluZGV4T2YoaykgPj0gMDsKICAgICAgcFtrXS5mb3JFYWNoKGZ1bmN0aW9uKGVsKXsgaWYoZWwpeyBlbC5zdHlsZS5kaXNwbGF5ID0gbW9zdHJhID8gIiIgOiAibm9uZSI7IH0gfSk7CiAgICB9KTsKICAgIHZhciB0ZW1NYWluID0gIXF1ZXIgfHwgcXVlci5pbmRleE9mKCJsZWFkcyIpID49IDAgfHwgcXVlci5pbmRleE9mKCJvcG9ydCIpID49IDA7CiAgICB2YXIgdGVtTGF0ZXJhbCA9ICFxdWVyIHx8IHF1ZXIuaW5kZXhPZigiYWdlbmRhIikgPj0gMCB8fCBxdWVyLmluZGV4T2YoImdhbmhhcyIpID49IDAgfHwgcXVlci5pbmRleE9mKCJpYSIpID49IDA7CiAgICBpZihwLl9zZWNMKXsgcC5fc2VjTC5zdHlsZS5kaXNwbGF5ID0gdGVtTWFpbiA/ICIiIDogIm5vbmUiOyB9CiAgICBpZihwLl9sYXRlcmFsKXsgcC5fbGF0ZXJhbC5zdHlsZS5kaXNwbGF5ID0gdGVtTGF0ZXJhbCA/ICIiIDogIm5vbmUiOyB9CiAgICBpZihwLl9tYWluKXsgcC5fbWFpbi5zdHlsZS5ncmlkVGVtcGxhdGVDb2x1bW5zID0gKHRlbU1haW4gJiYgdGVtTGF0ZXJhbCkgPyAiIiA6ICJtaW5tYXgoMCwxZnIpIjsgcC5fbWFpbi5zdHlsZS5kaXNwbGF5ID0gKHRlbU1haW4gfHwgdGVtTGF0ZXJhbCkgPyAiIiA6ICJub25lIjsgfQogIH0KICBmdW5jdGlvbiBtYXJjYXJDYXJkKCl7CiAgICBhcGxpY2FyRm9jbygpOwo='),
    @('ICBmdW5jdGlvbiBkZXNlbmhhckFnZW5kYShhdHJhc2FkYXMsIGhvamVMLCBzZW1hbmEsIGVxdWlwZSl7CiAgICB2YXIgaHRtbCA9ICIiOw==','ICBmdW5jdGlvbiBkZXNlbmhhckFnZW5kYShhdHJhc2FkYXMsIGhvamVMLCBzZW1hbmEsIGVxdWlwZSl7CiAgICB2YXIgaHRtbCA9ICIiOwogICAgaWYoZXN0YWRvLmNhcmQ9PT0iYXRyYXNhZGFzIil7CiAgICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCJhZ2VuZGEiKS5pbm5lckhUTUwgPSBhdHJhc2FkYXMubGVuZ3RoID8gJzxkaXYgY2xhc3M9ImdydXBvIGctYXRyYXNvIj5BdHJhc2FkYXMgKCcrYXRyYXNhZGFzLmxlbmd0aCsnKTwvZGl2PicgKyBhdHJhc2FkYXMubWFwKGZ1bmN0aW9uKGEpe3JldHVybiBpdGVtQWdlbmRhKGEsdHJ1ZSxmYWxzZSxlcXVpcGUpO30pLmpvaW4oIiIpIDogJzxkaXYgY2xhc3M9InZhemlvIj5OZW5odW1hIGF0aXZpZGFkZSBhdHJhc2FkYS48L2Rpdj4nOwogICAgICByZXR1cm47CiAgICB9')
)
$falta = @()
foreach ($tr in $trocas) {
    $de = B $tr[0]; $para = B $tr[1]
    $n = ([regex]::Matches($html, [regex]::Escape($de))).Count
    if ($n -ne 1) { $falta += ($de.Split("`n")[0].Trim()); continue }
    $html = $html.Replace($de, $para)
}
if ($falta.Count) {
    Write-Host '  ! A página publicada é diferente da esperada; nada foi alterado. Trechos não encontrados:' -ForegroundColor Yellow
    $falta | ForEach-Object { Write-Host "    - $_" -ForegroundColor Yellow }
    return
}
Write-Host '  + cartão ativo mostra só a parte da tela que ele resume' -ForegroundColor Green
if ($Simular) { Write-Host "`nTudo encontrado. Rode sem -Simular para publicar." -ForegroundColor Cyan; return }
Chamar PATCH "webresourceset($id)" @{ content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($html)) } | Out-Null
Chamar POST 'PublishXml' @{ ParameterXml = "<importexportxml><webresources><webresource>$id</webresource></webresources></importexportxml>" } | Out-Null
Write-Host '  + página publicada' -ForegroundColor Green
Write-Host 'Concluído. Abra a Central Comercial e atualize (Ctrl+F5).' -ForegroundColor Cyan
