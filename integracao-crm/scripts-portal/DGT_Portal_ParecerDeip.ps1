<#
.SYNOPSIS
  DGT Portal | O parecer da Arquitetura sobre a DEIP vai para o CRM (também na devolução para ajustes).

.DESCRIPTION
  Ao "Solicitar ajustes", o fluxo volta para "Aguardando CRM: DEIP" e o campo do parecer da etapa
  Avaliação da DEIP é limpo (o fluxo limpa campos das etapas à frente). Por isso o CRM recebia a
  mensagem vazia. Esta regra passa a ler o parecer do HISTÓRICO da etapa ({parecerEtapa:...}):
    saída situacao-proposta: dgt_portalmensagem e dgt_deipparecer = {parecerEtapa:Avaliação da DEIP}
  Requer a DLL dos plugins atualizada (marcador novo). Use -Simular para só ver.
  Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_Portal_ParecerDeip.ps1 -Simular
  .\DGT_Portal_ParecerDeip.ps1
#>
[CmdletBinding()]
param(
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Integracao = 'CRM-DYNAMICS',
    [string]$AmbienteChave = 'proposta-tecnica',
    [string]$Etapa = 'Avaliação da DEIP',
    [string]$Saida = 'situacao-proposta',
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


# ---------------------------------------------------------------- regra de saída
Write-Host "`nIntegração $Integracao — saída $Saida" -ForegroundColor Cyan
$cjCfg = Conjunto 'dgt_integracaoconfiguracao'
$cfg = (Chamar GET "$($cjCfg)?`$select=dgt_name,dgt_configuracaojson&`$filter=dgt_name eq '$Integracao'").value | Select-Object -First 1
if (-not $cfg) { throw "Integração $Integracao não encontrada." }
$regras = $cfg.dgt_configuracaojson | ConvertFrom-Json
$sai = @($regras.saidas) | Where-Object { $_ -and $_.chave -eq $Saida } | Select-Object -First 1
if (-not $sai) { throw "Saída '$Saida' não encontrada. Saídas: $((@($regras.saidas) | ForEach-Object { $_.chave }) -join ', ')" }
$novo = "{parecerEtapa:$Etapa}"
$valores = [ordered]@{ dgt_portalmensagem = $novo; dgt_deipparecer = $novo }
foreach ($k in $valores.Keys) {
    $atual = if ($sai.corpo.PSObject.Properties.Name -contains $k) { [string]$sai.corpo.$k } else { $null }
    if ($atual -eq $valores[$k]) { Write-Host "  = $k já é $($valores[$k])" -ForegroundColor DarkGray; continue }
    if ($null -eq $atual) { $sai.corpo | Add-Member -NotePropertyName $k -NotePropertyValue $valores[$k] } else { $sai.corpo.$k = $valores[$k] }
    Mudou "$k : [$atual] → $($valores[$k])"
}
if ($mudancas -and -not $Simular) {
    $json = $regras | ConvertTo-Json -Depth 30
    $resp = Chamar POST 'dgt_GerenciarIntegracao' @{ PayloadJson = (@{ acao = 'salvarConfiguracao'; integracao = $Integracao; configuracaoJson = $json } | ConvertTo-Json -Depth 5 -Compress) }
    $res = $resp.ResultadoJson | ConvertFrom-Json
    if ($res.ok) { Write-Host "  ✓ $($res.mensagem)" -ForegroundColor Green } else { throw "Regras não salvas: $($res.mensagem)" }
}
Write-Host ''
if ($mudancas -eq 0) { Write-Host 'Nada a mudar.' -ForegroundColor DarkGray } elseif ($Simular) { Write-Host 'Rode sem -Simular para gravar.' -ForegroundColor Cyan } else { Write-Host 'Concluído. Vale a partir da próxima mudança de etapa da Proposta Técnica.' -ForegroundColor Cyan }
