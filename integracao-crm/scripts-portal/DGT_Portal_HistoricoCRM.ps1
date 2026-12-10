<#
.SYNOPSIS
  DGT Portal | Histórico do Portal na linha do tempo da oportunidade (CRM).

.DESCRIPTION
  Integração CRM-DYNAMICS: saída nova "historico-crm". A cada mudança de etapa, início,
  conclusão ou cancelamento da Proposta Técnica, o Portal cria uma ANOTAÇÃO na oportunidade:
     Assunto: Portal DGT · PT-2026-0018 · Avaliação da DEIP
     Texto:   10/12 16:47 · Fulano: Aprovar DEIP (Avaliação da DEIP) — parecer
              10/12 16:47 · Sistema: Script: Oportunidade 4148 criada no CIGAM (...)
  O texto vem do marcador {historico} (DLL nova: rode antes DGT_Portal_PluginsIntegracao.ps1).
  O usuário do aplicativo da integração no CRM precisa poder criar Anotações.
  Use -Simular para só ver. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_Portal_HistoricoCRM.ps1 -Simular
  .\DGT_Portal_HistoricoCRM.ps1
#>
#Requires -Version 7.5
[CmdletBinding()]
param(
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Integracao = 'CRM-DYNAMICS',
    [string]$AmbienteChave = 'proposta-tecnica',
    [switch]$Simular
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $UrlAmbiente
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json' }
function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null, [switch]$Texto) {
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $Cab }
    if ($null -ne $Corpo) {
        $json = if ($Texto) { [string]$Corpo } else { $Corpo | ConvertTo-Json -Depth 30 -Compress }
        $p.Body = [Text.Encoding]::UTF8.GetBytes($json); $p.ContentType = 'application/json; charset=utf-8'
    }
    try { return Invoke-RestMethod @p }
    catch {
        $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
        throw "Falha em $Metodo $($Caminho.Split('?')[0]): $(($c -split '\r?\n')[0])"
    }
}
function Conjunto([string]$tabela) { (Chamar GET "EntityDefinitions(LogicalName='$tabela')?`$select=EntitySetName").EntitySetName }
function Mudou([string]$m) { Write-Host "  + $m" -ForegroundColor Green; $script:mudancas++ }
function Js([string]$s) { ($s | ConvertTo-Json -Compress) }   # string JSON com aspas/escapes
$mudancas = 0
Write-Host "Portal: $UrlAmbiente$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan


Write-Host "`nIntegração $Integracao — saída historico-crm" -ForegroundColor Cyan
$cjCfg = Conjunto 'dgt_integracaoconfiguracao'
$cfg = (Chamar GET "$($cjCfg)?`$select=dgt_name,dgt_configuracaojson&`$filter=dgt_name eq '$Integracao'").value | Select-Object -First 1
if (-not $cfg) { throw "Integração $Integracao não encontrada." }
$regras = $cfg.dgt_configuracaojson | ConvertFrom-Json -Depth 100 -DateKind String
$base = @($regras.saidas) | Where-Object { $_ -and $_.chave -eq 'situacao-proposta' } | Select-Object -First 1
$urlBase = if ($base) { [string]$base.url } else { '{url}/api/data/v9.2/opportunities({campo:idOportunidadeCrm})' }
$nova = [pscustomobject][ordered]@{
    chave = 'historico-crm'; ambiente = $AmbienteChave; eventos = @('inicio', 'etapa', 'concluido', 'cancelado'); metodo = 'POST'
    url = $urlBase.TrimEnd('/') + '/Opportunity_Annotation'
    corpo = [pscustomobject][ordered]@{ subject = 'Portal DGT · {codigo} · {etapaAtual} ({situacao})'; notetext = '{historico}' }
}
$atual = @($regras.saidas) | Where-Object { $_ -and $_.chave -eq 'historico-crm' } | Select-Object -First 1
if ($atual) {
    if (($atual | ConvertTo-Json -Depth 10 -Compress) -eq ($nova | ConvertTo-Json -Depth 10 -Compress)) { Write-Host '  = já configurada' -ForegroundColor DarkGray }
    else { $regras.saidas = @(@($regras.saidas) | Where-Object { $_.chave -ne 'historico-crm' }) + @($nova); Mudou 'saída historico-crm atualizada' }
} else {
    $regras.saidas = @(@($regras.saidas) | Where-Object { $_ }) + @($nova)
    Mudou "saída historico-crm: POST $($nova.url)"
}
if ($mudancas -and -not $Simular) {
    $json = $regras | ConvertTo-Json -Depth 100
    $res = (Chamar POST 'dgt_GerenciarIntegracao' @{ PayloadJson = (@{ acao = 'salvarConfiguracao'; integracao = $Integracao; configuracaoJson = $json } | ConvertTo-Json -Depth 5 -Compress) }).ResultadoJson | ConvertFrom-Json
    if ($res.ok) { Write-Host "  ✓ $($res.mensagem)" -ForegroundColor Green } else { throw "Regras não salvas: $($res.mensagem)" }
}
Write-Host ''
if ($mudancas -eq 0) { Write-Host 'Nada a mudar.' -ForegroundColor DarkGray } elseif ($Simular) { Write-Host 'Rode sem -Simular para gravar.' -ForegroundColor Cyan } else { Write-Host 'Concluído. Vale a partir da próxima mudança de etapa da Proposta Técnica.' -ForegroundColor Cyan }
