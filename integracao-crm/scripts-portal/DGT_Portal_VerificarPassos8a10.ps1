<#
.SYNOPSIS
  DGT | Confere a configuração dos passos 8 a 10 (Proposta Técnica → B.O.M. → CRM). Somente leitura.

.DESCRIPTION
  Portal (Dataverse do portal):
    1. Processo do B.O.M. (ARQ-SOL ou ARQ-BOM) e fluxo publicado;
    2. Tabela do B.O.M. com a coluna do fluxo (dgt_bom_fluxoestado);
    3. Ambiente da Proposta Técnica (ativo) e a etapa Subprocesso do fluxo publicado:
       aponta para o processo do B.O.M.? autor, aguardar, campo de referências e mapeamentos.
  CRM:
    4. Metas de etapa: trava de "Diagnóstico técnico" e aviso de "Apresentação de soluções",
       comparadas com as etapas do processo de vendas.
  Não altera nada. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_Portal_VerificarPassos8a10.ps1
#>
[CmdletBinding()]
param(
    [string]$UrlPortal = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$UrlCrm = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$ChaveAmbiente = 'proposta-tecnica'
)
$ErrorActionPreference = 'Stop'
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
function Conectar([string]$Url) {
    $t = Get-AzAccessToken -ResourceUrl $Url.TrimEnd('/')
    $tok = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
    @{ Api = "$($Url.TrimEnd('/'))/api/data/v9.2"; Cab = @{ Authorization = "Bearer $tok"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; Prefer = 'odata.include-annotations="*"' } }
}
function Ler($A, [string]$c) { try { Invoke-RestMethod -Method GET -Uri "$($A.Api)/$c" -Headers $A.Cab } catch { Write-Host "  (falhou: $($c.Split('?')[0]) — $($_.Exception.Message))" -ForegroundColor Yellow; $null } }
function Conjunto($A, [string]$tabela) { (Ler $A "EntityDefinitions(LogicalName='$tabela')?`$select=EntitySetName").EntitySetName }
function Titulo([string]$s) { Write-Host "`n=== $s ===" -ForegroundColor Cyan }
function Ok([string]$s) { Write-Host "  OK  $s" -ForegroundColor Green }
function Falta([string]$s) { Write-Host "  !!  $s" -ForegroundColor Red; $script:Problemas++ }
function Info([string]$s) { Write-Host "      $s" }
function Norm([string]$s) { ([string]$s).Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}', '' -replace '\s+', ' ' | ForEach-Object { $_.Trim().ToLowerInvariant() } }
$Problemas = 0
$P = Conectar $UrlPortal

# ---------------------------------------------------------------- 1
Titulo '1. Processo do B.O.M. (Arquitetura de Soluções)'
$cjProc = Conjunto $P 'dgt_processo'
$cjFluxo = Conjunto $P 'dgt_fluxo'
$procBom = $null
foreach ($cod in 'ARQ-SOL', 'ARQ-BOM') {
    $r = (Ler $P "$($cjProc)?`$select=dgt_processoid,dgt_codigo,dgt_name&`$filter=dgt_codigo eq '$cod'").value
    if ($r -and $r.Count) { $procBom = $r[0]; break }
}
if (-not $procBom) { Falta 'Nenhum processo ARQ-SOL/ARQ-BOM: crie em Arquitetura de Soluções › "Criar o fluxo em Processos".' }
else {
    Ok "$($procBom.dgt_codigo) — $($procBom.dgt_name) ($($procBom.dgt_processoid))"
    $pub = (Ler $P "$($cjFluxo)?`$select=dgt_versao,dgt_situacao&`$filter=_dgt_processo_value eq $($procBom.dgt_processoid) and dgt_situacao eq 'publicado'").value
    if ($pub -and $pub.Count) { Ok "fluxo publicado (versão $($pub[0].dgt_versao))" } else { Falta 'o fluxo do B.O.M. não está publicado: o B.O.M. é criado, mas o fluxo dele não começa ao abrir.' }
}

# ---------------------------------------------------------------- 2
Titulo '2. Tabela do B.O.M.'
$cjBom = Conjunto $P 'dgt_bom_bom'
$t = Ler $P "$($cjBom)?`$select=dgt_name,dgt_bom_fluxoestado&`$top=1"
if ($t) { Ok 'dgt_bom_bom legível, com dgt_bom_fluxoestado' } else { Falta 'dgt_bom_bom ou a coluna dgt_bom_fluxoestado não pôde ser lida (execute scripts/dataverse/criar-fluxo-bom.ps1).' }

# ---------------------------------------------------------------- 3
Titulo "3. Ambiente '$ChaveAmbiente' e a etapa Subprocesso"
$cjAmb = Conjunto $P 'dgt_ambiente'
$amb = (Ler $P "$($cjAmb)?`$select=dgt_ambienteid,dgt_name,dgt_ativo,_dgt_processo_value&`$filter=dgt_chave eq '$ChaveAmbiente'").value
if (-not $amb -or -not $amb.Count) { Falta "ambiente '$ChaveAmbiente' não encontrado." }
else {
    $amb = $amb[0]
    if ($amb.dgt_ativo) { Ok "$($amb.dgt_name) (ativo)" } else { Falta "$($amb.dgt_name) está INATIVO." }
    $fx = (Ler $P "$($cjFluxo)?`$select=dgt_versao,dgt_definicaojson&`$filter=_dgt_processo_value eq $($amb._dgt_processo_value) and dgt_situacao eq 'publicado'").value
    if (-not $fx -or -not $fx.Count) { Falta 'o fluxo da Proposta Técnica não está publicado.' }
    else {
        $def = $fx[0].dgt_definicaojson | ConvertFrom-Json
        Ok "fluxo publicado versão $($fx[0].dgt_versao): $(($def.elementos | ForEach-Object { $_.nome }) -join ' → ')"
        $sub = @($def.elementos | Where-Object { $_.tipo -eq 'subprocesso' })
        if (-not $sub.Count) { Falta 'o fluxo não tem etapa Subprocesso (Criar B.O.M.).' }
        foreach ($e in $sub) {
            $c = $e.subprocesso
            Info "Etapa '$($e.nome)': fluxo $($c.fluxoNome) | origem $($c.origem) | autor $($c.autor) | aguardar $($c.aguardar) | referências '$($c.campoReferencias)'"
            if ($procBom -and ($c.fluxoId -replace '[{}]', '').ToLower() -eq ([string]$procBom.dgt_processoid).ToLower()) { Ok 'aponta para o processo do B.O.M.' }
            else { Falta "aponta para '$($c.fluxoId)', não para o processo do B.O.M." }
            if ($c.aguardar -ne 'todos') { Falta 'aguardar não é "todos": a Proposta Técnica terminaria sem esperar o B.O.M.' }
            Info ("Mapeamentos: " + (($c.mapeamentos | ForEach-Object { "$($_.origem)→$($_.destino)" }) -join ', '))
        }
    }
}

# ---------------------------------------------------------------- 4
Titulo '4. CRM — Metas de etapa x processo de vendas'
$C = Conectar $UrlCrm
$cjMeta = Conjunto $C 'dgt_metaetapa'
$metas = (Ler $C "$($cjMeta)?`$select=dgt_name,dgt_portalliberaem,dgt_portalexigedeip,dgt_portalsinal").value
$bpf = (Ler $C "workflows?`$select=workflowid,name&`$filter=category eq 4 and name eq 'DGT - Processo de Vendas (Cliente atual e editais)'").value
$etapas = @()
if ($bpf -and $bpf.Count) {
    $etapas = @((Ler $C "processstages?`$select=stagename,stagecategory&`$filter=_processid_value eq $($bpf[0].workflowid)").value | ForEach-Object { $_.stagename })
    Info ("Etapas do processo: " + ($etapas -join ' | '))
}
$diag = $metas | Where-Object { (Norm $_.dgt_name) -eq 'diagnostico tecnico' } | Select-Object -First 1
$apre = $metas | Where-Object { (Norm $_.dgt_name) -eq 'apresentacao de solucoes' } | Select-Object -First 1
if ($diag -and (Norm $diag.dgt_portalliberaem) -match 'aguardando crm: apresentacao de solucoes') { Ok "Diagnóstico técnico só sai com o Portal em: $($diag.dgt_portalliberaem)" } else { Falta 'Diagnóstico técnico sem a trava "Aguardando CRM: Apresentação de Soluções; Criar B.O.M.; B.O.M. concluído".' }
if ($apre -and $apre.dgt_portalsinal -eq 'apresentacao-concluida') { Ok 'Apresentação de soluções envia "apresentacao-concluida" ao avançar' } else { Falta 'Apresentação de soluções sem o aviso apresentacao-concluida.' }
foreach ($m in @($diag, $apre) | Where-Object { $_ }) {
    if ($etapas.Count -and -not ($etapas | Where-Object { (Norm $_) -eq (Norm $m.dgt_name) })) { Falta "Meta '$($m.dgt_name)' não corresponde a nenhuma etapa do processo de vendas." }
}

Write-Host ''
if ($Problemas) { Write-Host "$Problemas ponto(s) a corrigir. Me envie esta saída." -ForegroundColor Yellow } else { Write-Host 'Tudo certo para os passos 8 a 10.' -ForegroundColor Green }
