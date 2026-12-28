<#
.SYNOPSIS
  Migra a categoria "Terceirizado em campo" para "Prestador de serviço
  externo (campo)" nos fornecedores e nos tipos de documento.

.DESCRIPTION
  Pedido de Suprimentos (dez/2026): "Terceirizado em campo" passou a
  "Prestador de serviço externo (campo)" e entrou "Prestador de serviço
  interno" (trabalha dentro da DGT). O portal e o plugin já tratam o nome
  antigo como o externo; este script deixa os registros com o nome novo.

    dgt_fornecedor.dgt_categoria
      "Terceirizado em campo" → "Prestador de serviço externo (campo)"

    dgt_tipodocumentofornecedor.dgt_categorias (lista "A;B")
      "Terceirizado em campo" → "Prestador de serviço externo (campo)" e
      "Prestador de serviço interno" (decisão: PGR, PCMSO e demais tipos
      exigidos do terceirizado valem para os dois). Ajuste depois, em Tipos
      de documento, o que não valer para o interno.

  Ninguém vira "Prestador de serviço interno" sozinho: reclassifique à mão
  (Dados › Editar) os fornecedores que trabalham dentro da DGT.

  SEGURANÇA
    • Sem -Executar só SIMULA: lista quantos e quais registros mudam.
    • Lê só id, razão social, protocolo e categoria (nada de CNPJ, CPF ou
      dados bancários).

.EXAMPLE
  .\scripts\dataverse\migrar-categorias-fornecedores.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com
  .\scripts\dataverse\migrar-categorias-fornecedores.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Executar
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [switch] $Executar,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

$Antiga = 'Terceirizado em campo'
$Externo = 'Prestador de serviço externo (campo)'
$Interno = 'Prestador de serviço interno'

# ------------------------------------------------------------
# Autenticação (mesma dos demais scripts)
# ------------------------------------------------------------

if (-not $Token) {
  if (-not (Get-Module -ListAvailable -Name Az.Accounts)) {
    Write-Host 'Instalando o módulo Az.Accounts (apenas para o seu usuário)...' -ForegroundColor Yellow
    Install-Module Az.Accounts -Scope CurrentUser -Force -AllowClobber
  }
  Import-Module Az.Accounts
  if (-not (Get-AzContext)) {
    Connect-AzAccount | Out-Null
  }
  $resultadoToken = Get-AzAccessToken -ResourceUrl $UrlAmbiente
  if ($resultadoToken.Token -is [System.Security.SecureString]) {
    $ptr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($resultadoToken.Token)
    try { $Token = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  }
  else {
    $Token = $resultadoToken.Token
  }
}

$Cabecalhos = @{
  'Authorization'    = "Bearer $Token"
  'Accept'           = 'application/json'
  'OData-MaxVersion' = '4.0'
  'OData-Version'    = '4.0'
  'Prefer'           = 'odata.maxpagesize=500'
}

function Invoke-Dv {
  param([string] $Metodo, [string] $Caminho, $Corpo)
  $uri = if ($Caminho -like 'http*') { $Caminho } else { "$Api/$Caminho" }
  $parametros = @{
    Method      = $Metodo
    Uri         = $uri
    Headers     = $Cabecalhos
    ContentType = 'application/json; charset=utf-8'
  }
  if ($null -ne $Corpo) {
    $json = $Corpo | ConvertTo-Json -Depth 30
    $parametros.Body = [System.Text.Encoding]::UTF8.GetBytes($json)
  }
  Invoke-RestMethod @parametros
}

function Get-Todos {
  param([string] $Caminho)
  $lista = @()
  $proxima = $Caminho
  while ($proxima) {
    $resposta = Invoke-Dv -Metodo 'GET' -Caminho $proxima
    $lista += $resposta.value
    $proxima = $resposta.'@odata.nextLink'
  }
  return $lista
}

function Get-Conjunto {
  param([string] $Tabela)
  try {
    return (Invoke-Dv -Metodo 'GET' -Caminho "EntityDefinitions(LogicalName='$Tabela')?`$select=EntitySetName").EntitySetName
  }
  catch {
    return $null
  }
}

# Lista "A;B" com o nome antigo trocado pelos dois novos (sem repetir).
function Convert-Categorias([string] $Lista) {
  $saida = New-Object System.Collections.Generic.List[string]
  foreach ($c in ("$Lista" -split ';')) {
    $c = $c.Trim()
    if (-not $c) { continue }
    if ($c -ieq $Antiga) {
      foreach ($novo in @($Externo, $Interno)) { if (-not $saida.Contains($novo)) { $saida.Add($novo) } }
    }
    elseif (-not $saida.Contains($c)) {
      $saida.Add($c)
    }
  }
  return ($saida -join ';')
}

Write-Host ''
Write-Host "Ambiente: $UrlAmbiente" -ForegroundColor Cyan
if (-not $Executar) { Write-Host 'SIMULAÇÃO — nada será alterado.' -ForegroundColor Cyan }

$conjFornecedor = Get-Conjunto 'dgt_fornecedor'
$conjTipo = Get-Conjunto 'dgt_tipodocumentofornecedor'
if (-not ($conjFornecedor -and $conjTipo)) {
  Write-Host 'Tabelas do módulo Fornecedores não encontradas neste ambiente.' -ForegroundColor Red
  exit 1
}

# ------------------------------------------------------------
# 1) Fornecedores
# ------------------------------------------------------------

$fornecedores = @(Get-Todos "$conjFornecedor`?`$select=dgt_fornecedorid,dgt_name,dgt_protocolo,dgt_categoria&`$filter=dgt_categoria eq '$Antiga'")
Write-Host ''
Write-Host "Fornecedores com ""$Antiga"": $($fornecedores.Count) → ""$Externo""" -ForegroundColor Cyan
$fornecedores | Sort-Object dgt_name | ForEach-Object { Write-Host "  - $($_.dgt_name) ($($_.dgt_protocolo))" }

# ------------------------------------------------------------
# 2) Tipos de documento
# ------------------------------------------------------------

$tipos = @(Get-Todos "$conjTipo`?`$select=dgt_tipodocumentofornecedorid,dgt_name,dgt_categorias&`$filter=contains(dgt_categorias,'$Antiga')")
$tiposMudam = @()
foreach ($t in $tipos) {
  $nova = Convert-Categorias $t.dgt_categorias
  if ($nova -ne "$($t.dgt_categorias)") {
    $tiposMudam += [pscustomobject]@{ Id = $t.dgt_tipodocumentofornecedorid; Nome = $t.dgt_name; Antes = $t.dgt_categorias; Depois = $nova }
  }
}
Write-Host ''
Write-Host "Tipos de documento com ""$Antiga"": $($tiposMudam.Count)" -ForegroundColor Cyan
$tiposMudam | Sort-Object Nome | ForEach-Object { Write-Host "  - $($_.Nome): ""$($_.Antes)"" → ""$($_.Depois)""" }

if ($fornecedores.Count -eq 0 -and $tiposMudam.Count -eq 0) {
  Write-Host ''
  Write-Host 'Nada a migrar.' -ForegroundColor Green
  exit 0
}

if (-not $Executar) {
  Write-Host ''
  Write-Host 'Para gravar, rode de novo com -Executar.' -ForegroundColor Cyan
  exit 0
}

# ------------------------------------------------------------
# 3) Gravação
# ------------------------------------------------------------

Write-Host ''
$erros = 0
foreach ($f in $fornecedores) {
  try {
    Invoke-Dv -Metodo 'PATCH' -Caminho "$conjFornecedor($($f.dgt_fornecedorid))" -Corpo @{ dgt_categoria = $Externo } | Out-Null
    Write-Host "  OK  $($f.dgt_name)" -ForegroundColor Green
  }
  catch {
    $erros++
    Write-Host "  ERRO $($f.dgt_name): $($_.Exception.Message)" -ForegroundColor Red
  }
}
foreach ($t in $tiposMudam) {
  try {
    Invoke-Dv -Metodo 'PATCH' -Caminho "$conjTipo($($t.Id))" -Corpo @{ dgt_categorias = $t.Depois } | Out-Null
    Write-Host "  OK  tipo $($t.Nome)" -ForegroundColor Green
  }
  catch {
    $erros++
    Write-Host "  ERRO tipo $($t.Nome): $($_.Exception.Message)" -ForegroundColor Red
  }
}

Write-Host ''
Write-Host "Concluído: $($fornecedores.Count) fornecedor(es) e $($tiposMudam.Count) tipo(s); erros: $erros." -ForegroundColor Cyan
Write-Host "Lembre: reclassifique à mão os fornecedores que trabalham DENTRO da DGT como ""$Interno""." -ForegroundColor Yellow
