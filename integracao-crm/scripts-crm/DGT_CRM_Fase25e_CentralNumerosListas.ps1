<#
.SYNOPSIS
  DGT CRM | Fase 25e — Central Comercial: número de cada cartão = o que a lista mostra.
.DESCRIPTION
  - Oportunidades abertas: a lista deixa de cortar em 15 (mostra todas, como o número do cartão).
  - DEIPs pendentes: passa a contar as oportunidades da lista com DEIP pendente, considerando também
    a DEIP da aba DEIPs (não só o campo "DEIP principal"); o filtro mostra exatamente essas.
  - Leads, Atividades atrasadas e Fechadas: listas sem corte.
  Requer a 25c (e a 25d) já aplicadas. Se algum trecho não for encontrado, não publica nada.
.EXAMPLE
  .\DGT_CRM_Fase25e_CentralNumerosListas.ps1 -Simular
  .\DGT_CRM_Fase25e_CentralNumerosListas.ps1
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
if (-not $html.Contains('id="filtroCard"')) { throw 'Rode antes a DGT_CRM_Fase25c_CentralCartoesFiltro.ps1 (e a 25d).' }
if ($html.Contains('deips.__porOp')) { Write-Host '  = a página já está com os números iguais às listas' -ForegroundColor DarkGray; return }

$trocas = @(
    @('ICAgICAgdmFyIGRlaXBzID0ge307IHJbNV0uZm9yRWFjaChmdW5jdGlvbihkKXsgZGVpcHNbZC5kZ3RfZGVpcGlkXSA9IGQ7IH0pOw==','ICAgICAgdmFyIGRlaXBzID0ge307IHJbNV0uZm9yRWFjaChmdW5jdGlvbihkKXsgZGVpcHNbZC5kZ3RfZGVpcGlkXSA9IGQ7IH0pOwogICAgICAvLyBERUlQIGRhIGFiYSBERUlQcyAoc2VtIERFSVAgcHJpbmNpcGFsKTogYSBtYWlzIHJlY2VudGUgbsOjbyBjYW5jZWxhZGEgZGUgY2FkYSBvcG9ydHVuaWRhZGUKICAgICAgZGVpcHMuX19wb3JPcCA9IHt9OyByWzVdLmZvckVhY2goZnVuY3Rpb24oZCl7IHZhciBvcCA9IGQuX2RndF9vcG9ydHVuaWRhZGVpZF92YWx1ZTsgaWYoIW9wIHx8IERFSVBfU0lUW2QuZGd0X3NpdHVhY2FvXT09PTQpeyByZXR1cm47IH0gdmFyIGEgPSBkZWlwcy5fX3Bvck9wW29wXTsgaWYoIWEgfHwgKGQuY3JlYXRlZG9ufHwiIikgPiAoYS5jcmVhdGVkb258fCIiKSl7IGRlaXBzLl9fcG9yT3Bbb3BdID0gZDsgfSB9KTs='),
    @('ZGd0X2RlaXBzPyRzZWxlY3Q9ZGd0X25hbWUsZGd0X3NpdHVhY2FvLF9kZ3Rfb3BvcnR1bmlkYWRlaWRfdmFsdWUsX293bmVyaWRfdmFsdWUm','ZGd0X2RlaXBzPyRzZWxlY3Q9ZGd0X25hbWUsZGd0X3NpdHVhY2FvLF9kZ3Rfb3BvcnR1bmlkYWRlaWRfdmFsdWUsX293bmVyaWRfdmFsdWUsY3JlYXRlZG9uJg=='),
    @('ICAgIHZhciBmID0gZnVuaWxEZShvKSwgZCA9IGRlaXBzW28uX2RndF9kZWlwcHJpbmNpcGFsaWRfdmFsdWVdOw==','ICAgIHZhciBmID0gZnVuaWxEZShvKSwgZCA9IGRlaXBzW28uX2RndF9kZWlwcHJpbmNpcGFsaWRfdmFsdWVdIHx8IChkZWlwcy5fX3Bvck9wICYmIGRlaXBzLl9fcG9yT3Bbby5vcHBvcnR1bml0eWlkXSk7'),
    @('ICAgIGYuZGVpcElkID0gby5fZGd0X2RlaXBwcmluY2lwYWxpZF92YWx1ZXx8bnVsbDs=','ICAgIGYuZGVpcElkID0gby5fZGd0X2RlaXBwcmluY2lwYWxpZF92YWx1ZSB8fCAoZCA/IGQuZGd0X2RlaXBpZCA6IG51bGwpOw=='),
    @('ICAgIHZhciBkZWlwUGVuZCA9IGRlaXBzLmZpbHRlcihmdW5jdGlvbih4KXsgcmV0dXJuIGVxdWlwZSA/IHguc2l0PT09MiA6ICh4LnNpdCE9PTMgJiYgeC5zaXQhPT00KTsgfSkubGVuZ3RoOw==','ICAgIHZhciBkZWlwUGVuZGVudGUgPSBmdW5jdGlvbihvKXsgcmV0dXJuIG8uZGVpcElkICYmIChlcXVpcGUgPyBvLmRlaXBTaXQ9PT0yIDogKG8uZGVpcFNpdCE9PTMgJiYgby5kZWlwU2l0IT09NCkpOyB9OwogICAgdmFyIGRlaXBQZW5kID0gb3BvcnQuZmlsdGVyKGRlaXBQZW5kZW50ZSkubGVuZ3RoOyAgIC8vIG1lc21hcyBvcG9ydHVuaWRhZGVzIHF1ZSBvIGZpbHRybyBkbyBjYXJ0w6NvIG1vc3RyYQ=='),
    @('ICAgICAgY2FzZSAiZGVpcCI6IGZPID0gb3BvcnQuZmlsdGVyKGZ1bmN0aW9uKG8peyByZXR1cm4gby5kZWlwSWQgJiYgKGVxdWlwZSA/IG8uZGVpcFNpdD09PTIgOiAoby5kZWlwU2l0IT09MyAmJiBvLmRlaXBTaXQhPT00KSk7IH0pOyBicmVhazs=','ICAgICAgY2FzZSAiZGVpcCI6IGZPID0gb3BvcnQuZmlsdGVyKGRlaXBQZW5kZW50ZSk7IGJyZWFrOw=='),
    @('ICAgIGNvcnBvLmlubmVySFRNTCA9IGxpc3RhLnNsaWNlKDAsMTUpLm1hcChmdW5jdGlvbihvKXs=','ICAgIGNvcnBvLmlubmVySFRNTCA9IGxpc3RhLm1hcChmdW5jdGlvbihvKXs='),
    @('ICAgIGNvcnBvLmlubmVySFRNTCA9IGxpc3RhLnNsaWNlKDAsNDApLm1hcChmdW5jdGlvbihsKXs=','ICAgIGNvcnBvLmlubmVySFRNTCA9IGxpc3RhLm1hcChmdW5jdGlvbihsKXs='),
    @('YXRyYXNhZGFzLnNsaWNlKDAsNikubWFwKGZ1bmN0aW9uKGEpe3JldHVybiBpdGVtQWdlbmRhKGEsdHJ1ZSxmYWxzZSxlcXVpcGUpO30pLmpvaW4oIiIp','YXRyYXNhZGFzLm1hcChmdW5jdGlvbihhKXtyZXR1cm4gaXRlbUFnZW5kYShhLHRydWUsZmFsc2UsZXF1aXBlKTt9KS5qb2luKCIiKQ=='),
    @('ICAgIGFsdm8uaW5uZXJIVE1MID0gbGlzdGEuc2xpY2UoMCwxMCkubWFwKGZ1bmN0aW9uKG8pewogICAgICB2YXIgZGlhID0gby5kYXRh','ICAgIGFsdm8uaW5uZXJIVE1MID0gbGlzdGEubWFwKGZ1bmN0aW9uKG8pewogICAgICB2YXIgZGlhID0gby5kYXRh')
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
Write-Host '  + DEIPs pendentes = oportunidades da lista com DEIP pendente (inclui a DEIP da aba DEIPs)' -ForegroundColor Green
Write-Host '  + listas sem limite: todas as oportunidades, leads, atrasadas e fechadas aparecem' -ForegroundColor Green
if ($Simular) { Write-Host "`nTudo encontrado. Rode sem -Simular para publicar." -ForegroundColor Cyan; return }
Chamar PATCH "webresourceset($id)" @{ content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($html)) } | Out-Null
Chamar POST 'PublishXml' @{ ParameterXml = "<importexportxml><webresources><webresource>$id</webresource></webresources></importexportxml>" } | Out-Null
Write-Host '  + página publicada' -ForegroundColor Green
Write-Host 'Concluído. Abra a Central Comercial e atualize (Ctrl+F5).' -ForegroundColor Cyan
