<#
.SYNOPSIS
  Cria no Power Automate o fluxo "DGT – Retorno de integrações" (gatilho HTTP)
  dentro da solução do portal. Um fluxo só, para todos os retornos.

.DESCRIPTION
  Idempotente (só cria o que falta). Nenhum segredo passa por este script.

    [1] Referência de conexão do Dataverse (dgt_RetornoIntegracoesDataverse).
    [2] Fluxo em nuvem "DGT – Retorno de integrações" (desligado), a partir de
        fluxo-retorno-integracoes.json (mesma pasta).

  O fluxo recebe  POST { integracao, rota, idExterno, dados }  e grava uma linha
  em "Recebimentos de integração" (dgt_integracaoentrada, situação pendente).
  Só aceita integrações CADASTRADAS e ATIVAS em Integrações no portal.
  Quem decide o que fazer com cada retorno é a regra de ENTRADA da integração
  (ex.: "avancar" grava campos e conclui a etapa de espera).

  DEPOIS DE RODAR (no navegador, uma vez):
    1. make.powerautomate.com › Soluções › DGT Portal… › Referências de conexão ›
       dgt_RetornoIntegracoesDataverse › escolha (ou crie) a conexão do Dataverse.
    2. Fluxos em nuvem › "DGT – Retorno de integrações" › Ativar.
    3. Abra o fluxo › gatilho "Retorno_recebido" › copie a URL HTTP POST.
       A URL VALE COMO SENHA: guarde-a só como credencial no sistema de fora.

.EXAMPLE
  cd C:\DGT\DGT-Portal-Treinamentos\portal-treinamentos\integracao-crm\power-automate
  .\criar-fluxo-retorno-integracoes.ps1 -Simular
  .\criar-fluxo-retorno-integracoes.ps1
#>
#Requires -Version 7
[CmdletBinding()]
param(
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Solucao = 'DGTPortaldeConhecimentoeTreinamentos',
    [string]$Definicao = (Join-Path $PSScriptRoot 'fluxo-retorno-integracoes.json'),
    [switch]$Simular
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"
$NomeFluxo = 'DGT – Retorno de integrações'
$Referencia = 'dgt_RetornoIntegracoesDataverse'
$Conector = '/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps'

if (-not (Test-Path $Definicao)) { throw "Definição não encontrada: $Definicao" }
$clientdata = Get-Content $Definicao -Raw -Encoding UTF8
$null = $clientdata | ConvertFrom-Json   # confere que o JSON é válido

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

Write-Host "Portal: $UrlAmbiente$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan

# ---------------------------------------------------------------- 1. referência de conexão
Write-Host "`n[1] Referência de conexão do Dataverse" -ForegroundColor Cyan
$ref = Um "connectionreferences?`$select=connectionreferenceid,connectionid&`$filter=connectionreferencelogicalname eq '$Referencia'"
if ($ref) { Info "já existe$(if (-not $ref.connectionid) { ' (SEM conexão: escolha a conexão no Power Automate)' })" }
elseif (-not $Simular) {
    Chamar POST 'connectionreferences' @{
        connectionreferencelogicalname = $Referencia
        connectionreferencedisplayname = 'DGT – Retorno de integrações (Dataverse)'
        connectorid = $Conector
        description = 'Conexão do Dataverse usada pelo fluxo DGT – Retorno de integrações.'
    } | Out-Null
    Mudou 'referência criada (escolha a conexão no Power Automate)'
} else { Mudou 'criaria a referência de conexão' }

# ---------------------------------------------------------------- 2. fluxo
Write-Host "`n[2] Fluxo $NomeFluxo" -ForegroundColor Cyan
$fluxo = Um "workflows?`$select=workflowid,statecode&`$filter=category eq 5 and name eq '$NomeFluxo'"
if ($fluxo) {
    Info "já existe ($(if ($fluxo.statecode -eq 1) { 'ativado' } else { 'desligado: ative no Power Automate' }))"
}
elseif (-not $Simular) {
    Chamar POST 'workflows' @{
        category = 5; type = 1; primaryentity = 'none'
        name = $NomeFluxo
        description = 'Recebe retornos de sistemas de fora (POST { integracao, rota, idExterno, dados }) e grava em Recebimentos de integração. Só integrações cadastradas e ativas no portal. A URL do gatilho vale como senha.'
        clientdata = $clientdata
    } | Out-Null
    Mudou 'fluxo criado (desligado)'
} else { Mudou 'criaria o fluxo (desligado)' }

$Token = $null
$Cab = $null
if ($Simular) { Write-Host "`n$mudancas mudança(s). Rode sem -Simular para gravar." -ForegroundColor Cyan; return }

Write-Host "`nConcluído ($mudancas mudança(s))." -ForegroundColor Cyan
Write-Host @"

Próximos passos (navegador):
  1. make.powerautomate.com › Soluções › DGT Portal de Conhecimento e Treinamentos ›
     Referências de conexão › $Referencia › escolha (ou crie) a conexão do Dataverse.
  2. Fluxos em nuvem › "$NomeFluxo" › Ativar.
  3. Abra o fluxo › gatilho "Retorno_recebido" › copie a URL HTTP POST e guarde-a
     como credencial no sistema de fora (vale como senha; não mande por e-mail/chat).
"@ -ForegroundColor Yellow
