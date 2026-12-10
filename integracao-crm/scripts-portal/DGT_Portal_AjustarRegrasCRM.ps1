<#
.SYNOPSIS
  DGT Portal | Ajusta as Regras do conector da CRM-DYNAMICS para o fluxo novo da Proposta Técnica.

.DESCRIPTION
  Lê as regras atuais (sem o segredo), mostra o que muda e grava pela Custom API dgt_GerenciarIntegracao
  (a mesma da tela Integrações: valida no servidor e registra quem/quando).
    - Saída "situacao-proposta": ambiente = proposta-tecnica (troca o texto de exemplo <...>);
      corpo + dgt_portalanexos = {campo:arquivoDiagnosticoTecnico.url} e dgt_portalmensagem = {campo:parecerDeip}.
    - Entradas novas do tipo "avançar": deip-enviada (etapa aguardaDeip, grava os dados da DEIP)
      e apresentacao-concluida (etapa aguardaApresentacao).
    - Entrada "proposta-tecnica": ambiente conferido.
  O que já estiver certo fica como está (autenticação, tenant, aplicativo, link do portal...).
  Use -Simular para só ver. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_Portal_AjustarRegrasCRM.ps1 -Simular
  .\DGT_Portal_AjustarRegrasCRM.ps1
#>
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
function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null) {
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $Cab }
    if ($null -ne $Corpo) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($Corpo | ConvertTo-Json -Depth 30 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
    try { return Invoke-RestMethod @p }
    catch {
        $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
        throw "Falha em $Metodo $($Caminho.Split('?')[0]): $(($c -split '\r?\n')[0])"
    }
}
function Mudou([string]$m) { Write-Host "  + $m" -ForegroundColor Green; $script:mudancas++ }
$mudancas = 0

$conj = (Chamar GET "EntityDefinitions(LogicalName='dgt_integracaoconfiguracao')?`$select=EntitySetName").EntitySetName
$cfg = (Chamar GET "$($conj)?`$select=dgt_name,dgt_configuracaojson&`$filter=dgt_name eq '$Integracao'").value | Select-Object -First 1
if (-not $cfg) { throw "Integração $Integracao não encontrada." }
$regras = $cfg.dgt_configuracaojson | ConvertFrom-Json
Write-Host "Integração $Integracao$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan

# ---------------- saídas
$saida = @($regras.saidas) | Where-Object { $_ -and $_.chave -eq 'situacao-proposta' } | Select-Object -First 1
if (-not $saida) { throw 'Saída "situacao-proposta" não encontrada nas regras.' }
if ($saida.ambiente -ne $AmbienteChave) { Mudou "saída situacao-proposta: ambiente '$($saida.ambiente)' → '$AmbienteChave'"; $saida.ambiente = $AmbienteChave }
$novosCorpo = [ordered]@{ dgt_portalanexos = '{campo:arquivoDiagnosticoTecnico.url}'; dgt_portalmensagem = '{campo:parecerDeip}' }
foreach ($k in $novosCorpo.Keys) {
    if (-not ($saida.corpo.PSObject.Properties.Name -contains $k)) {
        $saida.corpo | Add-Member -NotePropertyName $k -NotePropertyValue $novosCorpo[$k]
        Mudou "saída situacao-proposta: corpo $k = $($novosCorpo[$k])"
    }
}

# ---------------- entradas
$entradas = [System.Collections.ArrayList]@(@($regras.entradas) | Where-Object { $_ })
foreach ($e in $entradas) {
    if ($e.chave -eq 'proposta-tecnica' -and $e.ambiente -ne $AmbienteChave) { Mudou "entrada proposta-tecnica: ambiente '$($e.ambiente)' → '$AmbienteChave'"; $e.ambiente = $AmbienteChave }
}
$novas = @(
    [pscustomobject][ordered]@{ chave = 'deip-enviada'; acao = 'avancar'; ambiente = $AmbienteChave; buscarPor = 'idOportunidadeCrm'; etapa = 'aguardaDeip'; botao = 'liberadoCrm'
        campos = [pscustomobject][ordered]@{ deip = 'deip'; deipSituacao = 'deipSituacao'; tiposProjetoDeip = 'tiposProjetoDeip'; escopo = 'escopo' } },
    [pscustomobject][ordered]@{ chave = 'apresentacao-concluida'; acao = 'avancar'; ambiente = $AmbienteChave; buscarPor = 'idOportunidadeCrm'; etapa = 'aguardaApresentacao'; botao = 'liberadoCrm'
        campos = [pscustomobject]@{ idOportunidadeCrm = '' } }
)
foreach ($n in $novas) {
    if (-not ($entradas | Where-Object { $_.chave -eq $n.chave })) { [void]$entradas.Add($n); Mudou "entrada nova $($n.chave): avançar etapa $($n.etapa) (botão $($n.botao))" }
}
$regras.entradas = @($entradas)

$placeholders = [regex]::Matches(($regras | ConvertTo-Json -Depth 30), '<[^<>"]{2,60}>') | ForEach-Object { $_.Value } | Select-Object -Unique
if ($placeholders) { Write-Host "  ! ainda há textos de exemplo nas regras: $($placeholders -join ', ') — complete na tela Integrações" -ForegroundColor Yellow }

if ($mudancas -eq 0) { Write-Host '  = nada a mudar' -ForegroundColor DarkGray; return }
if ($Simular) { Write-Host "`n$mudancas mudança(s). Rode sem -Simular para gravar." -ForegroundColor Cyan; return }

$json = $regras | ConvertTo-Json -Depth 30
$resp = Chamar POST 'dgt_GerenciarIntegracao' @{ PayloadJson = (@{ acao = 'salvarConfiguracao'; integracao = $Integracao; configuracaoJson = $json } | ConvertTo-Json -Depth 5 -Compress) }
$res = $resp.ResultadoJson | ConvertFrom-Json
if ($res.ok) { Write-Host "`n  ✓ $($res.mensagem)" -ForegroundColor Green } else { Write-Host "`n  x $($res.mensagem)" -ForegroundColor Red }
