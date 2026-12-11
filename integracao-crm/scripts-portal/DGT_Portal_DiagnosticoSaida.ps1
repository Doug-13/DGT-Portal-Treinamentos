<#
.SYNOPSIS
  DGT Portal | Por que a situação do Portal não volta para o CRM? (somente leitura)

.DESCRIPTION
  Confere, para um registro (ex.: PT-2026-0004), toda a cadeia da SAÍDA do conector:
    1. o registro: ambiente, etapa, campos com link/arquivo e se tem idOportunidadeCrm;
    2. as regras da CRM-DYNAMICS: saídas, ambiente de cada uma e linkPortal;
    3. o passo do plugin IntegracaoSaidaPlugin (ativo, assíncrono, atributos, imagens);
    4. os últimos trabalhos do sistema desse plugin (sucesso/erro e a mensagem);
    5. as falhas de envio gravadas em Erro de Automação;
    6. o log de rastreamento do plugin (se estiver ligado).
  Não altera nada e não lê o segredo. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_Portal_DiagnosticoSaida.ps1 -Codigo PT-2026-0004
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Codigo,
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Integracao = 'CRM-DYNAMICS'
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $UrlAmbiente
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; Prefer = 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"' }
function Ler([string]$c) { try { Invoke-RestMethod -Method GET -Uri "$Api/$c" -Headers $Cab } catch { Write-Host "  (sem acesso a: $($c.Split('?')[0]))" -ForegroundColor DarkGray; $null } }
function Conj([string]$tabela) { $d = Ler "EntityDefinitions(LogicalName='$tabela')?`$select=EntitySetName"; if ($d) { $d.EntitySetName } else { "$($tabela)s" } }
function Corte([string]$s, [int]$n = 300) { $s = ($s -replace '\s+', ' ').Trim(); if ($s.Length -gt $n) { $s.Substring(0, $n) + '…' } else { $s } }
function Titulo([string]$s) { Write-Host "`n=== $s ===" -ForegroundColor Cyan }
$F = '@OData.Community.Display.V1.FormattedValue'

# ---------------------------------------------------------------- 1. registro
Titulo "1. Registro $Codigo"
$reg = (Ler "$(Conj 'dgt_ambienteregistro')?`$select=dgt_ambienteregistroid,dgt_codigo,dgt_etapaatual,dgt_situacao,dgt_valoresjson,modifiedon,_dgt_ambiente_value&`$filter=dgt_codigo eq '$($Codigo.Replace("'", "''"))'").value | Select-Object -First 1
if (-not $reg) { throw "Registro $Codigo não encontrado." }
$amb = Ler "$(Conj 'dgt_ambiente')($($reg._dgt_ambiente_value))?`$select=dgt_chave,dgt_name"
$valores = if ($reg.dgt_valoresjson) { $reg.dgt_valoresjson | ConvertFrom-Json } else { $null }
Write-Host "  ambiente: $($amb.dgt_name) (chave $($amb.dgt_chave))  |  etapa: $($reg.dgt_etapaatual)  |  situação: $($reg.dgt_situacao)  |  alterado: $($reg.modifiedon)"
Write-Host "  idOportunidadeCrm: $(if ($valores -and $valores.idOportunidadeCrm) { $valores.idOportunidadeCrm } else { '(VAZIO: a saída não dispara sem ele)' })"
if ($valores) {
    foreach ($p in $valores.PSObject.Properties) {
        $v = if ($p.Value -is [string]) { $p.Value } else { $p.Value | ConvertTo-Json -Compress -Depth 5 }
        if ($p.Name -match 'arquivo|anexo|diagnostico|parecer' -or $v -match 'https?://|/sites/|\.(pdf|docx?|xlsx?|html?)') { Write-Host ("  campo {0,-26} {1}" -f $p.Name, (Corte $v 200)) -ForegroundColor Green }
    }
}

# ---------------------------------------------------------------- 2. regras
Titulo "2. Regras da integração $Integracao"
$cfg = (Ler "$(Conj 'dgt_integracaoconfiguracao')?`$select=dgt_name,dgt_url,dgt_segredofinal,dgt_configuracaojson,statecode&`$filter=dgt_name eq '$Integracao'").value | Select-Object -First 1
if (-not $cfg) { Write-Host '  integração não encontrada' -ForegroundColor Red }
else {
    Write-Host "  ativa: $($cfg.statecode -eq 0)  |  endereço: $($cfg.dgt_url)  |  segredo salvo: $([bool]$cfg.dgt_segredofinal)"
    $regras = $null; try { $regras = $cfg.dgt_configuracaojson | ConvertFrom-Json } catch { Write-Host '  regras com JSON inválido' -ForegroundColor Red }
    if ($regras) {
        Write-Host "  autenticação: $($regras.autenticacao.tipo)  |  linkPortal: $(if ($regras.linkPortal) { $regras.linkPortal } else { '(vazio: {link} e {pastaAnexos} saem vazios)' })"
        foreach ($s in @($regras.saidas)) {
            if (-not $s) { continue }
            $bate = $s.ambiente -eq $amb.dgt_chave
            Write-Host ("  saída {0}: ambiente '{1}' {2} | eventos {3} | {4} {5}" -f $s.chave, $s.ambiente, $(if ($bate) { '(= ambiente do registro)' } else { '(DIFERENTE do ambiente do registro!)' }), (@($s.eventos) -join ','), $s.metodo, $s.url) -ForegroundColor $(if ($bate) { 'Gray' } else { 'Red' })
            if ($s.corpo) { Write-Host "    corpo: $(($s.corpo.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join '; ')" -ForegroundColor DarkGray }
        }
        foreach ($e in @($regras.entradas)) { if ($e) { Write-Host ("  entrada {0}: {1} | ambiente '{2}'{3}" -f $e.chave, $(if ($e.acao) { $e.acao } else { 'criar' }), $e.ambiente, $(if ($e.acao -eq 'avancar') { " | etapa $($e.etapa) | botão $($e.botao)" } else { '' })) -ForegroundColor DarkGray } }
    }
}

# ---------------------------------------------------------------- 3. passo do plugin
Titulo '3. Passo do plugin IntegracaoSaidaPlugin'
$tipo = (Ler "plugintypes?`$select=plugintypeid,typename&`$filter=typename eq 'DGT.Treinamentos.Plugins.IntegracaoSaidaPlugin'").value | Select-Object -First 1
if (-not $tipo) { Write-Host '  plugin NÃO registrado (atualize a DLL)' -ForegroundColor Red }
else {
    foreach ($st in (Ler "sdkmessageprocessingsteps?`$select=sdkmessageprocessingstepid,name,stage,mode,statecode,filteringattributes&`$filter=_eventhandler_value eq $($tipo.plugintypeid)").value) {
        $img = (Ler "sdkmessageprocessingstepimages?`$select=entityalias,imagetype,attributes&`$filter=_sdkmessageprocessingstepid_value eq $($st.sdkmessageprocessingstepid)").value
        Write-Host ("  {0}: {1} · estágio {2} · {3} · atributos [{4}] · imagens [{5}]" -f $st.name, $(if ($st.statecode -eq 0) { 'ATIVO' } else { 'DESATIVADO' }), $st.stage, $(if ($st.mode -eq 1) { 'assíncrono' } else { 'síncrono' }), $st.filteringattributes, (($img | ForEach-Object { "$($_.entityalias)" }) -join ', ')) -ForegroundColor $(if ($st.statecode -eq 0) { 'Gray' } else { 'Red' })
    }
}

# ---------------------------------------------------------------- 4. trabalhos do sistema
Titulo '4. Últimos trabalhos do sistema do plugin (assíncrono)'
$jobs = (Ler "asyncoperations?`$select=name,statuscode,createdon,completedon,friendlymessage,message&`$filter=contains(name,'IntegracaoSaidaPlugin')&`$orderby=createdon desc&`$top=8").value
if (-not $jobs) { Write-Host '  nenhum trabalho: o plugin não foi disparado (passo, atributos ou etapa não mudou depois do registro do passo)' -ForegroundColor Yellow }
foreach ($j in $jobs) {
    Write-Host ("  {0}  {1}  {2}" -f $j.createdon, $j."statuscode$F", (Corte "$($j.friendlymessage) $($j.message)" 400)) -ForegroundColor $(if ($j.statuscode -eq 30) { 'Green' } elseif ($j.statuscode -eq 31) { 'Red' } else { 'Gray' })
}

# ---------------------------------------------------------------- 5. erro de automação
Titulo "5. Falhas de envio (Erro de Automação · Integração $Integracao)"
$falhas = (Ler "$(Conj 'dgt_erroautomacao')?`$select=dgt_etapa,dgt_mensagemerro,dgt_detalhes,createdon&`$filter=dgt_fluxo eq 'Integração $Integracao'&`$orderby=createdon desc&`$top=6").value
if (-not $falhas) { Write-Host '  nenhuma' }
foreach ($x in $falhas) { Write-Host ("  {0}  {1}`n    {2}`n    {3}" -f $x.createdon, $x.dgt_etapa, (Corte $x.dgt_mensagemerro 300), (Corte $x.dgt_detalhes 300)) -ForegroundColor Red }

# ---------------------------------------------------------------- 6. rastreamento
Titulo '6. Log de rastreamento do plugin (se ligado)'
$logs = (Ler "plugintracelogs?`$select=createdon,messageblock,exceptiondetails&`$filter=typename eq 'DGT.Treinamentos.Plugins.IntegracaoSaidaPlugin'&`$orderby=createdon desc&`$top=4").value
if (-not $logs) { Write-Host '  sem registros (o log de rastreamento pode estar desligado)' }
foreach ($l in $logs) { Write-Host ("  {0}`n    {1}`n    {2}" -f $l.createdon, (Corte $l.messageblock 500), (Corte $l.exceptiondetails 300)) }

Write-Host "`nCole esta saída no chat." -ForegroundColor Cyan
