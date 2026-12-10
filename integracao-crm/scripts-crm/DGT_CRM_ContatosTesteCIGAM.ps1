<#
.SYNOPSIS
  DGT CRM | Contatos de teste a partir do CIGAM (contatos das Contas importadas).

.DESCRIPTION
  1. Cria no Contato, se ainda não existir:
       dgt_codigocigam "Código CIGAM" (texto 20) = <código da empresa>-<sequência do contato>, ex.: 001351-3
       + chave alternativa dgt_key_contato_codigocigam (o mesmo contato do CIGAM nunca gera dois Contatos).
     A sequência é o CodigoContato que a API Oportunidade/Criar do CIGAM espera.
  2. Coloca o Código CIGAM (somente leitura) nos formulários principais do Contato cujo nome começa por "DGT".
  3. Lê o CSV (DGT_CIGAM_Contatos_Unidade001.csv) e, para cada linha com Importar = S, cria ou atualiza o
     Contato pelo Código CIGAM: nome, cargo, setor, e-mail e telefone corporativos, ligado à Conta
     pelo Código CIGAM da empresa (a Conta precisa existir — rode antes o DGT_CRM_ContasTesteCIGAM.ps1).
  Só dados de identificação corporativa: nada de CPF, nascimento, celular ou e-mail pessoal.
  Não apaga nada. Rodar de novo só atualiza. Use -Simular para só mostrar. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_CRM_ContatosTesteCIGAM.ps1 -Simular
  .\DGT_CRM_ContatosTesteCIGAM.ps1 -Limite 20
  .\DGT_CRM_ContatosTesteCIGAM.ps1
#>
[CmdletBinding()]
param(
    [string]$EnvironmentUrl = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$SolutionUniqueName = 'DGTCRMIALab',
    [string]$Csv = (Join-Path $PSScriptRoot 'DGT_CIGAM_Contatos_Unidade001.csv'),
    [string]$PrefixoFormulario = 'DGT',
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
Write-Host "CSV: $($linhas.Count) contato(s) marcados para importar" -ForegroundColor Cyan

# [1] Coluna e chave
Write-Host "`n[1] Coluna do Contato"
$EC = "EntityDefinitions(LogicalName='contact')"
$KEY = 'dgt_key_contato_codigocigam'
if (Existe "$EC/Attributes(LogicalName='dgt_codigocigam')?`$select=MetadataId") { Info "coluna já existe: dgt_codigocigam" }
elseif ($Simular) { Ok "criaria a coluna dgt_codigocigam (Código CIGAM)" }
else {
    Chamar POST "$EC/Attributes" @{ '@odata.type' = 'Microsoft.Dynamics.CRM.StringAttributeMetadata'; SchemaName = 'dgt_codigocigam'; MaxLength = 20; FormatName = @{ Value = 'Text' }
        DisplayName = (Rot 'Código CIGAM'); Description = (Rot 'Contato no CIGAM: <código da empresa>-<sequência do contato>. A sequência é o CodigoContato usado ao criar oportunidades no CIGAM.'); RequiredLevel = (Req 'None') } | Out-Null
    Ok "coluna criada: dgt_codigocigam"
}
$temChave = $false
if (-not $Simular -or (Existe "$EC/Attributes(LogicalName='dgt_codigocigam')?`$select=MetadataId")) {
    $temChave = @((Chamar GET "$EC/Keys?`$select=LogicalName").value | Where-Object { $_.LogicalName -eq $KEY }).Count -gt 0
}
if ($temChave) { Info "chave já existe: $KEY" }
elseif ($Simular) { Ok "criaria a chave alternativa $KEY (Código CIGAM único)" }
else {
    Start-Sleep -Seconds 5
    try {
        Chamar POST "$EC/Keys" @{ SchemaName = $KEY; DisplayName = (Rot 'Código CIGAM'); KeyAttributes = @('dgt_codigocigam') } | Out-Null
        Ok "chave criada: $KEY"
    } catch {
        if ($_.Exception.Message -match 'exist|já|duplicat|in progress|andamento') { Info "chave já em criação: $KEY" } else { throw }
    }
}
if (-not $Simular) {
    for ($i = 0; $i -lt 90; $i++) {
        $k = @((Chamar GET "$EC/Keys?`$select=LogicalName,EntityKeyIndexStatus").value | Where-Object { $_.LogicalName -eq $KEY })
        $st = if ($k.Count) { $k[0].EntityKeyIndexStatus } else { 'em criação' }
        if ($st -eq 'Active') { Info "chave ativa"; break }
        if ($st -eq 'Failed') { throw "A chave $KEY falhou ao ativar (há Contatos com o mesmo Código CIGAM?)" }
        if ($i -eq 89) { throw "A chave $KEY ainda não ficou ativa (situação: $st). Rode o script de novo em alguns minutos." }
        if ($i -eq 0) { Write-Host "  … aguardando a chave ficar ativa ($st)" -ForegroundColor DarkGray }
        Start-Sleep -Seconds 10
    }
    $ka = @((Chamar GET "EntityDefinitions(LogicalName='account')/Keys?`$select=LogicalName,EntityKeyIndexStatus").value | Where-Object { $_.LogicalName -eq 'dgt_key_codigocigam' })
    if (-not $ka.Count -or $ka[0].EntityKeyIndexStatus -ne 'Active') { throw "A Conta ainda não tem a chave Código CIGAM ativa. Rode antes o DGT_CRM_ContasTesteCIGAM.ps1." }
}

# [2] Formulários
Write-Host "`n[2] Formulários do Contato (nome começando por '$PrefixoFormulario')"
$forms = @((Chamar GET "systemforms?`$select=formid,name,formxml&`$filter=objecttypecode eq 'contact' and type eq 2 and startswith(name,'$PrefixoFormulario')").value)
if (-not $forms.Count) { Aviso "nenhum formulário encontrado — o campo fica disponível para incluir pelo editor" }
foreach ($f in $forms) {
    $xml = New-Object System.Xml.XmlDocument; $xml.LoadXml($f.formxml)
    if ($xml.SelectSingleNode("//control[@datafieldname='dgt_codigocigam']")) { Info "$($f.name): já tem o Código CIGAM"; continue }
    $ref = $xml.SelectSingleNode("//control[@datafieldname='parentcustomerid']")
    if (-not $ref) { $ref = $xml.SelectSingleNode("//control[@datafieldname='lastname']") }
    if (-not $ref) { $ref = $xml.SelectSingleNode("//control[@datafieldname='fullname']") }
    if (-not $ref) { Aviso "$($f.name): sem Nome/Conta para posicionar — inclua pelo editor"; continue }
    $rowRef = $ref.ParentNode.ParentNode
    $row = $xml.CreateElement('row')
    $cell = $xml.CreateElement('cell'); $cell.SetAttribute('id', "{$([guid]::NewGuid())}"); $cell.SetAttribute('showlabel', 'true')
    $labels = $xml.CreateElement('labels'); $lb = $xml.CreateElement('label'); $lb.SetAttribute('description', 'Código CIGAM'); $lb.SetAttribute('languagecode', "$Idioma"); [void]$labels.AppendChild($lb); [void]$cell.AppendChild($labels)
    $ctl = $xml.CreateElement('control'); $ctl.SetAttribute('id', 'dgt_codigocigam'); $ctl.SetAttribute('classid', '{4273EDBD-AC1D-40d3-9FB2-095C621B552D}'); $ctl.SetAttribute('datafieldname', 'dgt_codigocigam'); $ctl.SetAttribute('disabled', 'true')
    [void]$cell.AppendChild($ctl); [void]$row.AppendChild($cell)
    [void]$rowRef.ParentNode.InsertAfter($row, $rowRef)
    if ($Simular) { Ok "$($f.name): incluiria o Código CIGAM (somente leitura)"; continue }
    Chamar PATCH "systemforms($($f.formid))" @{ formxml = $xml.OuterXml } | Out-Null
    Ok "$($f.name): Código CIGAM incluído (somente leitura)"
}
if (-not $Simular -and $forms.Count) {
    Chamar POST 'PublishXml' @{ ParameterXml = '<importexportxml><entities><entity>contact</entity></entities></importexportxml>' } | Out-Null
    Ok "publicado"
}

# [3] Contatos
Write-Host "`n[3] Contatos (upsert pelo Código CIGAM)"
$contas = @{}
if (-not $Simular -or (Existe "EntityDefinitions(LogicalName='account')/Attributes(LogicalName='dgt_codigocigam')?`$select=MetadataId")) {
    $url = "$Api/accounts?`$select=accountid,dgt_codigocigam&`$filter=dgt_codigocigam ne null"
    while ($url) { $pg = Invoke-RestMethod -Method GET -Uri $url -Headers $Cab; foreach ($a in $pg.value) { $contas["$($a.dgt_codigocigam)"] = $a.accountid }; $url = $pg.'@odata.nextLink' }
}
Info "$($contas.Count) Conta(s) com Código CIGAM no CRM"
$criados = 0; $atualizados = 0; $semConta = 0; $erros = 0
foreach ($l in $linhas) {
    $chave = "$($l.ChaveContato)".Trim(); $emp = "$($l.CodigoCIGAM)".Trim()
    if (-not $chave) { continue }
    if (-not $contas.ContainsKey($emp)) { $semConta++; if (-not $Simular) { Aviso "${chave}: Conta $emp não está no CRM — contato ignorado" }; continue }
    $nome = "$($l.Nome)".Trim(); $partes = $nome -split '\s+', 2
    $d = [ordered]@{ lastname = if ($partes.Count -gt 1) { $partes[1] } else { $partes[0] } }
    if ($partes.Count -gt 1) { $d.firstname = $partes[0] }
    if ($l.Cargo) { $d.jobtitle = "$($l.Cargo)".Trim() }
    if ($l.Setor) { $d.department = "$($l.Setor)".Trim() }
    if ($l.Email) { $d.emailaddress1 = "$($l.Email)".Trim() }
    if ($l.Telefone) { $d.telephone1 = "$($l.Telefone)".Trim() }
    $d['parentcustomerid_account@odata.bind'] = "/accounts($($contas[$emp]))"
    if ($Simular) { Info "$chave  $nome$(if ($l.Cargo) { " — $($l.Cargo)" })"; continue }
    $chUrl = [uri]::EscapeDataString($chave)
    try {
        $existe = @((Chamar GET "contacts?`$select=contactid&`$filter=dgt_codigocigam eq '$chUrl'").value).Count -gt 0
        Chamar PATCH "contacts(dgt_codigocigam='$chUrl')" $d | Out-Null
        if ($existe) { $atualizados++ } else { $criados++ }
    } catch { Aviso "$chave ${nome}: $($_.Exception.Message)"; $erros++ }
}
Write-Host ""
if ($Simular) { Write-Host "Simulação: $($linhas.Count - $semConta) contato(s) seriam criados/atualizados; $semConta sem a Conta no CRM." -ForegroundColor Cyan }
else { Write-Host "Concluído: $criados criado(s), $atualizados atualizado(s), $semConta sem Conta no CRM, $erros com erro." -ForegroundColor Cyan }
