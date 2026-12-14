<#
.SYNOPSIS
  DGT CRM | Fase 25c — Central Comercial: clicar nos cartões de cima filtra as listas abaixo.

.DESCRIPTION
  Na página Central Comercial (dgt_/centralcomercial/index.html), os cartões viram filtros:
    Quentes e muito quentes → leads e oportunidades quentes/muito quentes
    Etapas vencidas         → leads e oportunidades com a etapa vencida
    Atividades atrasadas    → agenda só com as atrasadas
    DEIPs pendentes         → oportunidades com DEIP pendente
    Leads abertos, Oportunidades abertas, Visitas, Fechadas, Diagnósticos → leva até a seção
  Clicar de novo no cartão (ou em "Limpar filtro") volta a mostrar tudo. Os números dos cartões não mudam.
  O script lê a página publicada e aplica só esses trechos; se algum trecho não existir, não publica nada.
  Use -Simular para só conferir. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_CRM_Fase25c_CentralCartoesFiltro.ps1 -Simular
  .\DGT_CRM_Fase25c_CentralCartoesFiltro.ps1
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
if ($html.Contains('id="filtroCard"')) { Write-Host '  = a página já tem os cartões com filtro' -ForegroundColor DarkGray; return }

$trocas = @(
    @('ICBAbWVkaWEgKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246bm8tcHJlZmVyZW5jZSl7IC5udW1lcm97dHJhbnNpdGlvbjpiYWNrZ3JvdW5kIC4yc30gfQ==','ICAubnVtZXJvW2RhdGEtY2FyZF17Y3Vyc29yOnBvaW50ZXJ9Lm51bWVyb1tkYXRhLWNhcmRdOmhvdmVye2JhY2tncm91bmQ6cmdiYSgyNTUsMjU1LDI1NSwuMTIpfS5udW1lcm8uYXRpdm97b3V0bGluZToycHggc29saWQgIzA1QzNERDtvdXRsaW5lLW9mZnNldDotMnB4O2JhY2tncm91bmQ6cmdiYSg1LDE5NSwyMjEsLjE4KX0KICAjZmlsdHJvQ2FyZHttYXJnaW46MTBweCAyNHB4IDA7cGFkZGluZzo4cHggMTJweDtiYWNrZ3JvdW5kOiNFNkY5RkM7Ym9yZGVyLWxlZnQ6NHB4IHNvbGlkICMwNUMzREQ7Zm9udC1zaXplOjEzcHg7ZGlzcGxheTpmbGV4O2dhcDoxMHB4O2FsaWduLWl0ZW1zOmNlbnRlcn0jZmlsdHJvQ2FyZFtoaWRkZW5de2Rpc3BsYXk6bm9uZX0jZmlsdHJvQ2FyZCBidXR0b257Ym9yZGVyOjFweCBzb2xpZCAjMDVDM0REO2JhY2tncm91bmQ6I2ZmZjtwYWRkaW5nOjJweCAxMHB4O2N1cnNvcjpwb2ludGVyO2ZvbnQ6aW5oZXJpdH0KICBAbWVkaWEgKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246bm8tcHJlZmVyZW5jZSl7IC5udW1lcm97dHJhbnNpdGlvbjpiYWNrZ3JvdW5kIC4yc30gfQ=='),
    @('PGRpdiBpZD0iYXZpc29zIj48L2Rpdj4=','PGRpdiBpZD0iZmlsdHJvQ2FyZCIgaGlkZGVuPjwvZGl2Pgo8ZGl2IGlkPSJhdmlzb3MiPjwvZGl2Pg=='),
    @('c2VtYW5hOm51bGwsIGRhZG9zOm51bGwsIGdlc3RvcjpmYWxzZX07','c2VtYW5hOm51bGwsIGRhZG9zOm51bGwsIGdlc3RvcjpmYWxzZSwgY2FyZDpudWxsfTs='),
    @('ICAgIGRlc2VuaGFyTGVhZHMobGVhZHMsIHByb3hpbWEsIGVxdWlwZSk7CiAgICBkZXNlbmhhck9wb3J0KG9wb3J0LCBlcXVpcGUpOwogICAgZGVzZW5oYXJBZ2VuZGEoYXRyYXNhZGFzLCBhZ2VuZGFEYXRhZGEuZmlsdGVyKGZ1bmN0aW9uKGEpe3JldHVybiBhLmZpbT49aG9qZSAmJiBhLmZpbTxhbWFuaGE7fSksIGFnZW5kYURhdGFkYS5maWx0ZXIoZnVuY3Rpb24oYSl7cmV0dXJuIGEuZmltPj1hbWFuaGEgJiYgYS5maW08ZW03O30pLCBlcXVpcGUpOw==','ICAgIC8vIGZpbHRybyBkbyBjYXJ0w6NvIGNsaWNhZG8gKG9zIG7Dum1lcm9zIGRlIGNpbWEgbsOjbyBtdWRhbSkKICAgIHZhciBmTCA9IGxlYWRzLCBmTyA9IG9wb3J0LCBzb0F0cmFzYWRhcyA9IGZhbHNlOwogICAgdmFyIHZlbmNpZGEgPSBmdW5jdGlvbih4KXsgcmV0dXJuIHgucHJhem8gJiYgZGlhWmVybyh4LnByYXpvKSA8IGhvamU7IH07CiAgICBzd2l0Y2goZXN0YWRvLmNhcmQpewogICAgICBjYXNlICJxdWVudGVzIjogZkwgPSBsZWFkcy5maWx0ZXIoZnVuY3Rpb24obCl7IHJldHVybiBsLnRlbXA9PT0xIHx8IGwudGVtcD09PTI7IH0pOyBmTyA9IG9wb3J0LmZpbHRlcihmdW5jdGlvbihvKXsgcmV0dXJuIG8udGVtcD09PTEgfHwgby50ZW1wPT09MjsgfSk7IGJyZWFrOwogICAgICBjYXNlICJ2ZW5jaWRhcyI6IGZMID0gbGVhZHMuZmlsdGVyKHZlbmNpZGEpOyBmTyA9IG9wb3J0LmZpbHRlcih2ZW5jaWRhKTsgYnJlYWs7CiAgICAgIGNhc2UgImF0cmFzYWRhcyI6IHNvQXRyYXNhZGFzID0gdHJ1ZTsgYnJlYWs7CiAgICAgIGNhc2UgImRlaXAiOiBmTyA9IG9wb3J0LmZpbHRlcihmdW5jdGlvbihvKXsgcmV0dXJuIG8uZGVpcElkICYmIChlcXVpcGUgPyBvLmRlaXBTaXQ9PT0yIDogKG8uZGVpcFNpdCE9PTMgJiYgby5kZWlwU2l0IT09NCkpOyB9KTsgYnJlYWs7CiAgICB9CiAgICBkZXNlbmhhckxlYWRzKGZMLCBwcm94aW1hLCBlcXVpcGUpOwogICAgZGVzZW5oYXJPcG9ydChmTywgZXF1aXBlKTsKICAgIGRlc2VuaGFyQWdlbmRhKGF0cmFzYWRhcywgc29BdHJhc2FkYXMgPyBbXSA6IGFnZW5kYURhdGFkYS5maWx0ZXIoZnVuY3Rpb24oYSl7cmV0dXJuIGEuZmltPj1ob2plICYmIGEuZmltPGFtYW5oYTt9KSwgc29BdHJhc2FkYXMgPyBbXSA6IGFnZW5kYURhdGFkYS5maWx0ZXIoZnVuY3Rpb24oYSl7cmV0dXJuIGEuZmltPj1hbWFuaGEgJiYgYS5maW08ZW03O30pLCBlcXVpcGUpOwogICAgbWFyY2FyQ2FyZCgpOw=='),
    @('ICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCIuZXNjb3BvIGJ1dHRvbiIpLmZvckVhY2goZnVuY3Rpb24oYil7','ICAvLyAtLS0tLS0tLS0tIGNhcnTDtWVzIGRlIGNpbWEgZmlsdHJhbSBhcyBsaXN0YXMgYWJhaXhvIC0tLS0tLS0tLS0KICB2YXIgQ0FSVE9FUyA9IHsiay1sZWFkcyI6WyJsZWFkcyIsIkxlYWRzIGFiZXJ0b3MiLCJ0TGVhZHMiXSwgImstcXVlbnRlcyI6WyJxdWVudGVzIiwiUXVlbnRlcyBlIG11aXRvIHF1ZW50ZXMiLCJ0TGVhZHMiXSwgImstdmVuY2lkYXMiOlsidmVuY2lkYXMiLCJFdGFwYXMgdmVuY2lkYXMiLCJ0TGVhZHMiXSwKICAgICJrLWF0cmFzbyI6WyJhdHJhc2FkYXMiLCJBdGl2aWRhZGVzIGF0cmFzYWRhcyIsInRBZ2VuZGEiXSwgImstb3BvcnQiOlsib3BvcnQiLCJPcG9ydHVuaWRhZGVzIGFiZXJ0YXMiLCJjb3Jwb09wb3J0Il0sICJrLWRlaXAiOlsiZGVpcCIsIkRFSVBzIHBlbmRlbnRlcyIsImNvcnBvT3BvcnQiXSwKICAgICJrLXZpc2l0YXMiOlsidmlzaXRhcyIsIlZpc2l0YXMiLCJ0U2VtYW5hIl0sICJrLWdhbmhhcyI6WyJnYW5oYXMiLCJGZWNoYWRhcyIsInRHYW5oYXMiXSwgImstaWEiOlsiaWEiLCJEaWFnbsOzc3RpY29zIHBhcmEgcmV2aXNhciIsInRJQSJdfTsKICBmdW5jdGlvbiBpbmZvQ2FyZChrKXsgZm9yKHZhciBjIGluIENBUlRPRVMpeyBpZihDQVJUT0VTW2NdWzBdPT09ayl7IHJldHVybiBDQVJUT0VTW2NdOyB9IH0gcmV0dXJuIG51bGw7IH0KICBmdW5jdGlvbiBtYXJjYXJDYXJkKCl7CiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCIubnVtZXJvW2RhdGEtY2FyZF0iKS5mb3JFYWNoKGZ1bmN0aW9uKG4peyB2YXIgb24gPSBuLmdldEF0dHJpYnV0ZSgiZGF0YS1jYXJkIik9PT1lc3RhZG8uY2FyZDsgbi5jbGFzc0xpc3QudG9nZ2xlKCJhdGl2byIsIG9uKTsgbi5zZXRBdHRyaWJ1dGUoImFyaWEtcHJlc3NlZCIsIFN0cmluZyhvbikpOyB9KTsKICAgIHZhciBib3ggPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgiZmlsdHJvQ2FyZCIpLCBpbmYgPSBpbmZvQ2FyZChlc3RhZG8uY2FyZCk7CiAgICBpZighYm94KXsgcmV0dXJuOyB9CiAgICBpZighaW5mKXsgYm94LmhpZGRlbiA9IHRydWU7IGJveC5pbm5lckhUTUwgPSAiIjsgcmV0dXJuOyB9CiAgICBib3guaGlkZGVuID0gZmFsc2U7CiAgICBib3guaW5uZXJIVE1MID0gJzxzcGFuPkZpbHRybyBkbyBjYXJ0w6NvOiA8Yj4nK2VzYyhpbmZbMV0pKyc8L2I+PC9zcGFuPjxidXR0b24gdHlwZT0iYnV0dG9uIiBpZD0ibGltcGFyQ2FyZCI+TGltcGFyIGZpbHRybzwvYnV0dG9uPic7CiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgibGltcGFyQ2FyZCIpLmFkZEV2ZW50TGlzdGVuZXIoImNsaWNrIiwgZnVuY3Rpb24oKXsgZXN0YWRvLmNhcmQgPSBudWxsOyBpZihlc3RhZG8uZGFkb3MpeyBkZXNlbmhhcihlc3RhZG8uZGFkb3MpOyB9IH0pOwogIH0KICBPYmplY3Qua2V5cyhDQVJUT0VTKS5mb3JFYWNoKGZ1bmN0aW9uKGNscyl7CiAgICB2YXIgbiA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoIi5udW1lcm8uIitjbHMpOyBpZighbil7IHJldHVybjsgfQogICAgbi5zZXRBdHRyaWJ1dGUoImRhdGEtY2FyZCIsIENBUlRPRVNbY2xzXVswXSk7IG4uc2V0QXR0cmlidXRlKCJyb2xlIiwiYnV0dG9uIik7IG4uc2V0QXR0cmlidXRlKCJ0YWJpbmRleCIsIjAiKTsgbi5zZXRBdHRyaWJ1dGUoImFyaWEtcHJlc3NlZCIsImZhbHNlIik7CiAgICB2YXIgaXIgPSBmdW5jdGlvbigpewogICAgICB2YXIgayA9IENBUlRPRVNbY2xzXVswXTsKICAgICAgZXN0YWRvLmNhcmQgPSBlc3RhZG8uY2FyZD09PWsgPyBudWxsIDogazsKICAgICAgaWYoZXN0YWRvLmNhcmQ9PT0ibGVhZHMiIHx8IGVzdGFkby5jYXJkPT09InF1ZW50ZXMiIHx8IGVzdGFkby5jYXJkPT09InZlbmNpZGFzIil7CiAgICAgICAgZXN0YWRvLnRlbXAgPSAidG9kb3MiOwogICAgICAgIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoIi5maWx0cm9zIGJ1dHRvbiIpLmZvckVhY2goZnVuY3Rpb24oeCl7IHguc2V0QXR0cmlidXRlKCJhcmlhLXByZXNzZWQiLCBTdHJpbmcoeC5nZXRBdHRyaWJ1dGUoImRhdGEtdGVtcCIpPT09InRvZG9zIikpOyB9KTsKICAgICAgfQogICAgICBpZihlc3RhZG8uZGFkb3MpeyBkZXNlbmhhcihlc3RhZG8uZGFkb3MpOyB9CiAgICAgIHZhciBhbHZvID0gZXN0YWRvLmNhcmQgJiYgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoQ0FSVE9FU1tjbHNdWzJdKTsKICAgICAgaWYoYWx2byl7IChhbHZvLmNsb3Nlc3QoInNlY3Rpb24iKXx8YWx2bykuc2Nyb2xsSW50b1ZpZXcoe2JlaGF2aW9yOiJzbW9vdGgiLCBibG9jazoic3RhcnQifSk7IH0KICAgIH07CiAgICBuLmFkZEV2ZW50TGlzdGVuZXIoImNsaWNrIiwgaXIpOwogICAgbi5hZGRFdmVudExpc3RlbmVyKCJrZXlkb3duIiwgZnVuY3Rpb24oZXYpeyBpZihldi5rZXk9PT0iRW50ZXIiIHx8IGV2LmtleT09PSIgIil7IGV2LnByZXZlbnREZWZhdWx0KCk7IGlyKCk7IH0gfSk7CiAgfSk7CgogIGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoIi5lc2NvcG8gYnV0dG9uIikuZm9yRWFjaChmdW5jdGlvbihiKXs=')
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
Write-Host '  + cartões clicáveis, faixa "Filtro do cartão" e filtros nas listas' -ForegroundColor Green
if ($Simular) { Write-Host "`nTudo encontrado. Rode sem -Simular para publicar." -ForegroundColor Cyan; return }
Chamar PATCH "webresourceset($id)" @{ content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($html)) } | Out-Null
Chamar POST 'PublishXml' @{ ParameterXml = "<importexportxml><webresources><webresource>$id</webresource></webresources></importexportxml>" } | Out-Null
Write-Host '  + página publicada' -ForegroundColor Green
Write-Host 'Concluído. Abra a Central Comercial e atualize (Ctrl+F5).' -ForegroundColor Cyan
