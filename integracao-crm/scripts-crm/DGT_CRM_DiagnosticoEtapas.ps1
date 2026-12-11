<#
.SYNOPSIS
  DGT | Por que a oportunidade avançou sem o Portal e o aviso da DEIP não foi? (somente leitura)

.DESCRIPTION
  Para uma oportunidade (ex.: OPO-2026-0020) mostra:
    CRM    1. a oportunidade: etapa atual, campos Portal (aviso, envio, mensagem) e DEIP;
           2. as Metas de etapa com as colunas Portal, comparadas com as etapas do processo (BPF);
           3. os formulários da Oportunidade: bibliotecas e funções que rodam ao carregar
              (mostra se há outro script de funil que também trava etapas);
           4. a versão do script oportunidade_portal.js publicada.
    Portal 5. os recebimentos dessa oportunidade (aviso, situação, mensagem).
  Não altera nada. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_CRM_DiagnosticoEtapas.ps1 -Numero OPO-2026-0020
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Numero,
    [string]$UrlCrm = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$UrlPortal = 'https://orga1bd9fe9.crm2.dynamics.com'
)
$ErrorActionPreference = 'Stop'
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
function Conectar([string]$Url) {
    $t = Get-AzAccessToken -ResourceUrl $Url.TrimEnd('/')
    $tok = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
    @{ Api = "$($Url.TrimEnd('/'))/api/data/v9.2"; Cab = @{ Authorization = "Bearer $tok"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; Prefer = 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"' } }
}
function Ler($A, [string]$c) { try { Invoke-RestMethod -Method GET -Uri "$($A.Api)/$c" -Headers $A.Cab } catch { Write-Host "  (falhou: $($c.Split('?')[0]) — $($_.Exception.Message.Split([char]10)[0]))" -ForegroundColor DarkGray; $null } }
function Titulo([string]$s) { Write-Host "`n=== $s ===" -ForegroundColor Cyan }
function Norm([string]$s) { ([string]$s).Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}', '' -replace '\s+', ' ' | ForEach-Object { $_.Trim().ToLowerInvariant() } }
$F = '@OData.Community.Display.V1.FormattedValue'
$C = Conectar $UrlCrm

# ---------------------------------------------------------------- 1
Titulo "1. Oportunidade $Numero"
$op = (Ler $C "opportunities?`$select=opportunityid,name,stepname,_dgt_deipprincipalid_value,dgt_portalrota,dgt_portalsolicitadoem,dgt_portalenviadoem,dgt_portalsituacao,dgt_portaletapa,dgt_portalcodigo,dgt_portalmensagem,dgt_portalatualizadoem,dgt_portalanexos&`$filter=dgt_numero eq '$Numero'").value | Select-Object -First 1
if (-not $op) { throw "Oportunidade $Numero não encontrada." }
Write-Host "  $($op.name)  |  etapa (stepname): $($op.stepname)"
Write-Host "  DEIP principal: $(if ($op._dgt_deipprincipalid_value) { $op."_dgt_deipprincipalid_value$F" } else { '(vazia)' })"
Write-Host "  Portal: código $($op.dgt_portalcodigo) | situação $($op.dgt_portalsituacao) | etapa $($op.dgt_portaletapa) | atualizado $($op.dgt_portalatualizadoem)"
Write-Host "  Último aviso: $($op.dgt_portalrota) | pedido em $($op.dgt_portalsolicitadoem) | enviado em $($op.dgt_portalenviadoem)"
Write-Host "  Mensagem: $($op.dgt_portalmensagem)"
Write-Host "  Arquivos no Portal: $($op.dgt_portalanexos)"

# ---------------------------------------------------------------- 2
Titulo '2. Metas de etapa × etapas do processo'
$conjMeta = (Ler $C "EntityDefinitions(LogicalName='dgt_metaetapa')?`$select=EntitySetName").EntitySetName
$metas = @((Ler $C "$($conjMeta)?`$select=dgt_name,dgt_metadias,dgt_portalliberaem,dgt_portalexigedeip,dgt_portalsinal").value)
$etapasBpf = @()
$bpf = (Ler $C "workflows?`$select=workflowid,name&`$filter=category eq 4 and statecode eq 1 and primaryentity eq 'opportunity'").value
foreach ($w in $bpf) {
    $st = (Ler $C "processstages?`$select=stagename,stagecategory&`$filter=_processid_value eq $($w.workflowid)").value
    Write-Host "  Processo ativo: $($w.name) — etapas: $((@($st) | ForEach-Object stagename) -join ' → ')"
    $etapasBpf += @($st | ForEach-Object stagename)
}
foreach ($m in $metas | Sort-Object dgt_name) {
    $temEtapa = @($etapasBpf | Where-Object { (Norm $_) -eq (Norm $m.dgt_name) }).Count -gt 0
    Write-Host ("  {0,-30} libera: {1} | exige DEIP: {2} | aviso: {3}{4}" -f $m.dgt_name, $m.dgt_portalliberaem, $m.dgt_portalexigedeip, $m.dgt_portalsinal, $(if ($temEtapa) { '' } else { '   (NÃO bate com nenhuma etapa do processo!)' })) -ForegroundColor $(if ($temEtapa) { 'Gray' } else { 'Yellow' })
}

# ---------------------------------------------------------------- 3
Titulo '3. Formulários da Oportunidade (scripts ao carregar)'
foreach ($f in (Ler $C "systemforms?`$select=formid,name,formxml,formactivationstate&`$filter=objecttypecode eq 'opportunity' and type eq 2").value) {
    $libs = [regex]::Matches($f.formxml, '<Library name="([^"]+)"') | ForEach-Object { $_.Groups[1].Value }
    $onload = [regex]::Match($f.formxml, '<event name="onload"[^>]*>.*?</event>', 'Singleline').Value
    $funcs = [regex]::Matches($onload, 'functionName="([^"]+)"') | ForEach-Object { $_.Groups[1].Value }
    Write-Host ("  {0} ({1}){2}" -f $f.name, $(if ($f.formactivationstate -eq 1) { 'ativo' } else { 'inativo' }), $(if ($f.formxml -match 'oportunidade_portal\.js') { '  ← tem o script do Portal' } else { '' })) -ForegroundColor $(if ($f.formxml -match 'oportunidade_portal\.js') { 'Green' } else { 'Gray' })
    Write-Host "    bibliotecas: $($libs -join ', ')"
    Write-Host "    ao carregar: $($funcs -join ', ')"
}

# ---------------------------------------------------------------- 4
Titulo '4. Scripts publicados'
foreach ($wr in (Ler $C "webresourceset?`$select=name,modifiedon,content&`$filter=webresourcetype eq 3 and startswith(name,'dgt_')").value) {
    $js = try { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($wr.content)) } catch { '' }
    if ($js -notmatch 'PreStageChange|moveNext|StageChange') { continue }
    $marca = if ($wr.name -like '*oportunidade_portal*') { if ($js -match '_aviso' -and $js -match 'updateRecord') { '(versão de hoje)' } else { '(versão ANTIGA)' } } else { '(outro script que mexe em etapas)' }
    Write-Host "  $($wr.name)  alterado $($wr.modifiedon)  $marca"
}

# ---------------------------------------------------------------- 5
Titulo '5. Recebimentos no Portal desta oportunidade'
try {
    $P = Conectar $UrlPortal
    $conjE = (Ler $P "EntityDefinitions(LogicalName='dgt_integracaoentrada')?`$select=EntitySetName").EntitySetName
    $rec = (Ler $P "$($conjE)?`$select=dgt_rota,dgt_situacao,dgt_mensagem,dgt_registrocodigo,createdon,dgt_processadoem&`$filter=dgt_idexterno eq '$($op.opportunityid)'&`$orderby=createdon asc").value
    if (-not $rec) { Write-Host '  nenhum' }
    foreach ($r in $rec) { Write-Host ("  {0}  {1,-24} {2,-11} {3}  {4}" -f $r.createdon, $r.dgt_rota, $r.dgt_situacao, $r.dgt_registrocodigo, (($r.dgt_mensagem -replace '\s+', ' ') -replace '^(.{220}).*', '$1…')) }
} catch { Write-Host "  não foi possível ler o Portal: $($_.Exception.Message)" -ForegroundColor DarkGray }

Write-Host "`nCole esta saída no chat." -ForegroundColor Cyan
