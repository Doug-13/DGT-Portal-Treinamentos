<#
.SYNOPSIS
  DGT CRM | Contas de teste a partir do cadastro do CIGAM (órgãos públicos, unidade 001).

.DESCRIPTION
  1. Cria na Conta (account), se ainda não existirem:
       dgt_codigocigam  "Código CIGAM"  (texto 10) + chave alternativa dgt_key_codigocigam (não deixa repetir)
       dgt_cnpj         "CNPJ"          (texto 18)
       dgt_cigamsincronizadoem "Sincronizado com o CIGAM em" (data e hora)
  2. Coloca Código CIGAM e CNPJ (somente leitura) logo abaixo do nome no formulário da Conta.
  3. Lê o CSV (DGT_CIGAM_OrgaosPublicos_Unidade001.csv) e, para cada linha com Importar = S,
     cria ou atualiza a Conta pelo Código CIGAM (upsert pela chave alternativa):
       nome = Razão social, CNPJ, cidade/UF/CEP do endereço 1 e o Município (dgt_municipioid)
       quando houver um município com o mesmo nome e UF na tabela de Municípios.
  Não apaga nada. Contas já existentes sem código não são tocadas. Rodar de novo só atualiza.
  Só pessoa jurídica (CNPJ com 14 dígitos): linhas com outro formato são recusadas.
  Use -Simular para só mostrar. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_CRM_ContasTesteCIGAM.ps1 -Simular
  .\DGT_CRM_ContasTesteCIGAM.ps1
  .\DGT_CRM_ContasTesteCIGAM.ps1 -Limite 20      # só as 20 primeiras, para um teste rápido
#>
[CmdletBinding()]
param(
    [string]$EnvironmentUrl = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$SolutionUniqueName = 'DGTCRMIALab',
    [string]$Csv = (Join-Path $PSScriptRoot 'DGT_CIGAM_OrgaosPublicos_Unidade001.csv'),
    [string]$FormularioConta = 'DGT IA Lab - Conta Institucional',
    [int]$Limite = 0,
    [int]$Idioma = 1046,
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
function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null, [hashtable]$Extra = @{}) {
    $h = $Cab.Clone(); foreach ($k in $Extra.Keys) { $h[$k] = $Extra[$k] }
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $h }
    if ($null -ne $Corpo) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($Corpo | ConvertTo-Json -Depth 20 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
    try { return Invoke-RestMethod @p }
    catch {
        $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
        throw "Falha em $Metodo $($Caminho.Split('?')[0]): $(($c -split '\r?\n')[0])"
    }
}
function Existe([string]$Caminho) { try { Chamar GET $Caminho | Out-Null; $true } catch { $false } }
function Ok([string]$m) { Write-Host "  + $m" -ForegroundColor Green }
function Info([string]$m) { Write-Host "  = $m" -ForegroundColor DarkGray }
function Aviso([string]$m) { Write-Host "  ! $m" -ForegroundColor Yellow }
function Rot([string]$x) { @{ '@odata.type' = 'Microsoft.Dynamics.CRM.Label'; LocalizedLabels = @(@{ '@odata.type' = 'Microsoft.Dynamics.CRM.LocalizedLabel'; Label = $x; LanguageCode = $Idioma }) } }
function Req([string]$v) { @{ Value = $v; CanBeChanged = $true; ManagedPropertyLogicalName = 'canmodifyrequirementlevelsettings' } }
function SemAcento([string]$s) { if (-not $s) { return '' }; $n = $s.Normalize([Text.NormalizationForm]::FormD); (-join ($n.ToCharArray() | Where-Object { [Globalization.CharUnicodeInfo]::GetUnicodeCategory($_) -ne 'NonSpacingMark' })).ToUpperInvariant().Trim() }
Write-Host "Ambiente: $EnvironmentUrl$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan

if (-not (Test-Path $Csv)) { throw "CSV não encontrado: $Csv (deixe-o na mesma pasta do script ou use -Csv)" }
$linhas = @(Import-Csv $Csv -Delimiter ';' -Encoding UTF8 | Where-Object { "$($_.Importar)".Trim().ToUpper() -eq 'S' })
if ($Limite -gt 0) { $linhas = @($linhas | Select-Object -First $Limite) }
Write-Host "CSV: $($linhas.Count) linha(s) marcadas para importar" -ForegroundColor Cyan

# [1] Colunas e chave
Write-Host "`n[1] Colunas da Conta"
$EA = "EntityDefinitions(LogicalName='account')"
$colunas = @(
    @{ n = 'dgt_codigocigam'; r = 'Código CIGAM'; d = 'Código do cliente no CIGAM (GEEMPRES.Cd_empresa). É o mesmo ID usado no ERP.'; t = 'texto'; tam = 10 },
    @{ n = 'dgt_cnpj'; r = 'CNPJ'; d = 'CNPJ (somente números), conforme o cadastro do CIGAM.'; t = 'texto'; tam = 18 },
    @{ n = 'dgt_cigamsincronizadoem'; r = 'Sincronizado com o CIGAM em'; d = 'Última leitura dos dados do cliente no CIGAM.'; t = 'data' }
)
foreach ($c in $colunas) {
    if (Existe "$EA/Attributes(LogicalName='$($c.n)')?`$select=MetadataId") { Info "coluna já existe: $($c.n)"; continue }
    if ($Simular) { Ok "criaria a coluna $($c.n) ($($c.r))"; continue }
    $corpo = if ($c.t -eq 'texto') {
        @{ '@odata.type' = 'Microsoft.Dynamics.CRM.StringAttributeMetadata'; SchemaName = $c.n; MaxLength = $c.tam; FormatName = @{ Value = 'Text' } }
    } else {
        @{ '@odata.type' = 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata'; SchemaName = $c.n; Format = 'DateAndTime'; DateTimeBehavior = @{ Value = 'UserLocal' } }
    }
    $corpo.DisplayName = (Rot $c.r); $corpo.Description = (Rot $c.d); $corpo.RequiredLevel = (Req 'None')
    Chamar POST "$EA/Attributes" $corpo | Out-Null
    Ok "coluna criada: $($c.n)"
}
$temChave = @((Chamar GET "$EA/Keys?`$select=LogicalName").value | Where-Object { $_.LogicalName -eq 'dgt_key_codigocigam' }).Count -gt 0
if ($temChave) { Info "chave já existe: dgt_key_codigocigam" }
elseif ($Simular) { Ok "criaria a chave alternativa dgt_key_codigocigam (Código CIGAM único)" }
else {
    Start-Sleep -Seconds 5
    try {
        Chamar POST "$EA/Keys" @{ SchemaName = 'dgt_key_codigocigam'; DisplayName = (Rot 'Código CIGAM'); KeyAttributes = @('dgt_codigocigam') } | Out-Null
        Ok "chave criada: dgt_key_codigocigam"
    } catch {
        if ($_.Exception.Message -match 'exist|já|duplicat|in progress|andamento') { Info "chave já em criação: dgt_key_codigocigam" } else { throw }
    }
}
if (-not $Simular) {
    for ($i = 0; $i -lt 90; $i++) {
        $k = @((Chamar GET "$EA/Keys?`$select=LogicalName,EntityKeyIndexStatus").value | Where-Object { $_.LogicalName -eq 'dgt_key_codigocigam' })
        $st = if ($k.Count) { $k[0].EntityKeyIndexStatus } else { 'em criação' }
        if ($st -eq 'Active') { Info "chave ativa"; break }
        if ($st -eq 'Failed') { throw "A chave dgt_key_codigocigam falhou ao ativar (há Contas com o mesmo Código CIGAM?)" }
        if ($i -eq 89) { throw "A chave dgt_key_codigocigam ainda não ficou ativa (situação: $st). Rode o script de novo em alguns minutos." }
        if ($i -eq 0) { Write-Host "  … aguardando a chave ficar ativa ($st)" -ForegroundColor DarkGray }
        Start-Sleep -Seconds 10
    }
}

# [2] Formulário
Write-Host "`n[2] Formulário '$FormularioConta'"
$forms = @((Chamar GET "systemforms?`$select=formid,name,formxml&`$filter=objecttypecode eq 'account' and type eq 2 and name eq '$FormularioConta'").value)
if (-not $forms.Count) { Aviso "formulário não encontrado — os campos ficam disponíveis para incluir pelo editor" }
foreach ($f in $forms) {
    $xml = New-Object System.Xml.XmlDocument; $xml.LoadXml($f.formxml)
    $cName = $xml.SelectSingleNode("//control[@datafieldname='name']")
    if (-not $cName) { Aviso "$($f.name): sem o campo Nome — inclua pelo editor"; continue }
    $rowName = $cName.ParentNode.ParentNode
    $novos = @()
    foreach ($par in @(@('dgt_cnpj', 'CNPJ'), @('dgt_codigocigam', 'Código CIGAM'))) {
        if ($xml.SelectSingleNode("//control[@datafieldname='$($par[0])']")) { Info "$($f.name): já tem $($par[0])"; continue }
        $row = $xml.CreateElement('row')
        $cell = $xml.CreateElement('cell'); $cell.SetAttribute('id', "{$([guid]::NewGuid())}"); $cell.SetAttribute('showlabel', 'true')
        $labels = $xml.CreateElement('labels'); $lb = $xml.CreateElement('label'); $lb.SetAttribute('description', $par[1]); $lb.SetAttribute('languagecode', "$Idioma"); [void]$labels.AppendChild($lb); [void]$cell.AppendChild($labels)
        $ctl = $xml.CreateElement('control'); $ctl.SetAttribute('id', $par[0]); $ctl.SetAttribute('classid', '{4273EDBD-AC1D-40d3-9FB2-095C621B552D}'); $ctl.SetAttribute('datafieldname', $par[0]); $ctl.SetAttribute('disabled', 'true')
        [void]$cell.AppendChild($ctl); [void]$row.AppendChild($cell)
        [void]$rowName.ParentNode.InsertAfter($row, $rowName)
        $novos += $par[1]
    }
    if (-not $novos.Count) { continue }
    if ($Simular) { Ok "$($f.name): incluiria $($novos -join ', ') abaixo do nome (somente leitura)"; continue }
    Chamar PATCH "systemforms($($f.formid))" @{ formxml = $xml.OuterXml } | Out-Null
    Ok "$($f.name): $($novos -join ', ') abaixo do nome (somente leitura)"
}
if (-not $Simular) {
    Chamar POST 'PublishXml' @{ ParameterXml = '<importexportxml><entities><entity>account</entity></entities></importexportxml>' } | Out-Null
    Ok "publicado"
}

# [3] Municípios para o vínculo
$mun = @{}
$url = "$Api/dgt_municipios?`$select=dgt_municipioid,dgt_name,dgt_uf"
while ($url) {
    $pg = Invoke-RestMethod -Method GET -Uri $url -Headers $Cab
    foreach ($m in $pg.value) { $mun["$(SemAcento $m.dgt_name)|$(SemAcento $m.dgt_uf)"] = $m.dgt_municipioid }
    $url = $pg.'@odata.nextLink'
}
Info "$($mun.Count) município(s) na tabela de Municípios"

# [4] Contas
Write-Host "`n[3] Contas (upsert pelo Código CIGAM)"
$agora = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
$criadas = 0; $atualizadas = 0; $semMun = 0; $erros = 0
foreach ($l in $linhas) {
    $cod = "$($l.CodigoCIGAM)".Trim(); $cnpj = ("$($l.CNPJ)" -replace '\D', '')
    if (-not $cod) { continue }
    if ($cnpj.Length -ne 14) { Aviso "${cod}: CNPJ inválido — linha ignorada (só pessoa jurídica)"; $erros++; continue }
    $d = [ordered]@{ name = "$($l.RazaoSocial)".Trim(); dgt_cnpj = $cnpj; dgt_cigamsincronizadoem = $agora }
    if ($l.Municipio) { $d.address1_city = "$($l.Municipio)".Trim() }
    if ($l.UF) { $d.address1_stateorprovince = "$($l.UF)".Trim() }
    if ($l.CEP) { $d.address1_postalcode = "$($l.CEP)".Trim() }
    $chave = "$(SemAcento $l.Municipio)|$(SemAcento $l.UF)"
    if ($l.Municipio -and $mun.ContainsKey($chave)) { $d['dgt_municipioid@odata.bind'] = "/dgt_municipios($($mun[$chave]))" } else { $semMun++ }
    $codUrl = [uri]::EscapeDataString($cod)
    if ($Simular) {
        Info "$cod  $($d.name)  [$($l.Municipio)/$($l.UF)]"
        continue
    }
    try {
        $existe = @((Chamar GET "accounts?`$select=accountid&`$filter=dgt_codigocigam eq '$codUrl'").value).Count -gt 0
        Chamar PATCH "accounts(dgt_codigocigam='$codUrl')" $d | Out-Null
        if ($existe) { $atualizadas++ } else { $criadas++ }
    } catch { Aviso "$cod $($d.name): $($_.Exception.Message)"; $erros++ }
}
Write-Host ""
if ($Simular) { Write-Host "Simulação: $($linhas.Count) conta(s) seriam criadas/atualizadas; $semMun sem município correspondente na tabela de Municípios." -ForegroundColor Cyan }
else { Write-Host "Concluído: $criadas criada(s), $atualizadas atualizada(s), $erros com erro, $semMun sem município vinculado." -ForegroundColor Cyan }
Write-Host "  O Código CIGAM é único: o mesmo código nunca gera duas Contas. Para refazer, rode de novo (só atualiza)." -ForegroundColor DarkGray
