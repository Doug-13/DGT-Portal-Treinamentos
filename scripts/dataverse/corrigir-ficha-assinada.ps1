<#
.SYNOPSIS
  Fornecedores com a ficha assinada (SUP-CPL-01) registrada em Documentos,
  mas com as declarações do item 8 ainda não "assinadas" — o que travava
  "Enviar ao Jurídico" no cadastro inicial.

.DESCRIPTION
  Casos de dez/2026: assinaturas durante a queda do webhook do Clicksign
  (8 a 18/12) ou fichas ligadas ao tipo antigo, registradas à mão em
  Documentos. O registro manual não mudava dgt_declaracoes, que só o
  webhook (receberFichaAssinada) gravava.

  O script:
    1. localiza os tipos de documento da ficha assinada (nome atual
       "Ficha cadastral assinada (SUP-CPL-01)" e o antigo
       "Ficha de Cadastro SUP-CPL-01 assinada");
    2. lista os fornecedores com documento VIGENTE desses tipos e
       declarações sem a assinatura;
    3. com -Executar, marca as declarações como assinadas (data = emissão do
       documento mais recente, origem "correção manual", sem envelope) e
       registra no histórico do fornecedor.

  Desde o portal de 24/12/2026 o registro/conferência da ficha já marca
  sozinho; o script é para os casos anteriores.

  SEGURANÇA
    • Sem -Executar só SIMULA (lista razão social, protocolo e emissão).
    • Não lê nem mostra CNPJ, CPF, dados bancários ou e-mails. O JSON das
      declarações (representante, cargo, local) é lido para ser regravado,
      mas não é exibido.
    • -Protocolos limita a correção a fornecedores específicos.

.EXAMPLE
  # 1) Simular
  .\scripts\dataverse\corrigir-ficha-assinada.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com

.EXAMPLE
  # 2) Corrigir (todos os listados, ou só alguns)
  .\scripts\dataverse\corrigir-ficha-assinada.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Executar
  .\scripts\dataverse\corrigir-ficha-assinada.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Protocolos FORN-2026-0004 -Executar
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [string[]] $Protocolos,
  [switch] $Executar,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

$NomesTipoFicha = @('Ficha cadastral assinada (SUP-CPL-01)', 'Ficha de Cadastro SUP-CPL-01 assinada')
$Origem = 'correção manual'

$filtroProtocolos = @($Protocolos | ForEach-Object { "$_" -split '[,;\s]+' } | ForEach-Object { $_.Trim().ToUpperInvariant() } | Where-Object { $_ } | Select-Object -Unique)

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

function Format-Data([string] $Iso) {
  if ($Iso -match '^(\d{4})-(\d{2})-(\d{2})') { return "$($Matches[3])/$($Matches[2])/$($Matches[1])" }
  return $Iso
}

# ------------------------------------------------------------
# 1) Tipos da ficha assinada e documentos Vigentes
# ------------------------------------------------------------

Write-Host ''
Write-Host "Ambiente: $UrlAmbiente" -ForegroundColor Cyan
if (-not $Executar) { Write-Host 'SIMULAÇÃO — nada será alterado.' -ForegroundColor Cyan }

$conjFornecedor = Get-Conjunto 'dgt_fornecedor'
$conjTipo = Get-Conjunto 'dgt_tipodocumentofornecedor'
$conjDocumento = Get-Conjunto 'dgt_fornecedordocumento'
$conjHistorico = Get-Conjunto 'dgt_fornecedorhistorico'
if (-not ($conjFornecedor -and $conjTipo -and $conjDocumento -and $conjHistorico)) {
  Write-Host 'Tabelas do módulo Fornecedores não encontradas neste ambiente.' -ForegroundColor Red
  exit 1
}

$filtroNomes = ($NomesTipoFicha | ForEach-Object { "dgt_name eq '$($_ -replace "'", "''")'" }) -join ' or '
$tipos = @(Get-Todos "$conjTipo`?`$select=dgt_tipodocumentofornecedorid,dgt_name&`$filter=$filtroNomes")
if ($tipos.Count -eq 0) {
  Write-Host 'Nenhum tipo de documento de ficha assinada cadastrado: nada a corrigir.' -ForegroundColor Yellow
  exit 0
}
Write-Host "Tipos da ficha assinada: $(@($tipos | ForEach-Object { $_.dgt_name }) -join ' | ')"

$filtroTipos = ($tipos | ForEach-Object { "_dgt_tipodocumento_value eq $($_.dgt_tipodocumentofornecedorid)" }) -join ' or '
$documentos = @(Get-Todos "$conjDocumento`?`$select=dgt_fornecedordocumentoid,_dgt_fornecedor_value,dgt_dataemissao,dgt_arquivourl,createdon&`$filter=dgt_situacao eq 'Vigente' and ($filtroTipos)&`$orderby=createdon desc")

# Documento mais recente por fornecedor.
$porFornecedor = @{}
foreach ($d in $documentos) {
  $fid = $d._dgt_fornecedor_value
  if ($fid -and -not $porFornecedor.ContainsKey($fid)) { $porFornecedor[$fid] = $d }
}
Write-Host "Fornecedores com ficha assinada Vigente em Documentos: $($porFornecedor.Count)"

# ------------------------------------------------------------
# 2) Quais ainda não estão "assinadas"
# ------------------------------------------------------------

$pendentes = @()
foreach ($fid in $porFornecedor.Keys) {
  $f = Invoke-Dv -Metodo 'GET' -Caminho "$conjFornecedor($fid)?`$select=dgt_name,dgt_protocolo,dgt_declaracoes"
  if ($filtroProtocolos.Count -gt 0 -and ($filtroProtocolos -notcontains ("$($f.dgt_protocolo)".ToUpperInvariant()))) { continue }

  $declaracoes = $null
  if ($f.dgt_declaracoes) {
    try { $declaracoes = $f.dgt_declaracoes | ConvertFrom-Json } catch { $declaracoes = $null }
  }
  if ($declaracoes -and $declaracoes.assinadoEm) { continue }

  $doc = $porFornecedor[$fid]
  $emissao = "$($doc.dgt_dataemissao)"
  if ($emissao -notmatch '^\d{4}-\d{2}-\d{2}') {
    Write-Host "  ! $($f.dgt_name) ($($f.dgt_protocolo)): documento sem data de emissão — corrija à mão." -ForegroundColor Yellow
    continue
  }
  $pendentes += [pscustomobject]@{
    Id          = $fid
    Nome        = $f.dgt_name
    Protocolo   = $f.dgt_protocolo
    Emissao     = $emissao.Substring(0, 10)
    DocumentoId = $doc.dgt_fornecedordocumentoid
    Url         = $doc.dgt_arquivourl
    Declaracoes = $declaracoes
    Situacao    = if ($declaracoes -and $declaracoes.situacao) { $declaracoes.situacao } elseif ($declaracoes) { 'sem assinatura' } else { 'sem declarações' }
  }
}

if ($pendentes.Count -eq 0) {
  Write-Host ''
  Write-Host 'Nenhum fornecedor a corrigir.' -ForegroundColor Green
  exit 0
}

Write-Host ''
Write-Host "A corrigir: $($pendentes.Count)" -ForegroundColor Cyan
$pendentes | Sort-Object Nome | ForEach-Object {
  Write-Host ("  - {0} ({1}) · ficha emitida em {2} · declarações hoje: {3}" -f $_.Nome, $_.Protocolo, (Format-Data $_.Emissao), $_.Situacao)
}

if (-not $Executar) {
  Write-Host ''
  Write-Host 'Para corrigir, rode de novo com -Executar (opcional: -Protocolos para limitar).' -ForegroundColor Cyan
  exit 0
}

# ------------------------------------------------------------
# 3) Correção
# ------------------------------------------------------------

Write-Host ''
$ok = 0
foreach ($p in $pendentes) {
  try {
    $novo = [ordered]@{ aceitas = $false; representante = ''; cargo = ''; local = ''; data = '' }
    if ($p.Declaracoes) {
      foreach ($prop in $p.Declaracoes.PSObject.Properties) { $novo[$prop.Name] = $prop.Value }
    }
    $novo['aceitas'] = $true
    $novo['situacao'] = 'Assinadas'
    $novo['assinadoEm'] = "$($p.Emissao)T15:00:00Z"
    $novo['origem'] = $Origem
    $novo['documentoId'] = $p.DocumentoId
    if ($p.Url) { $novo['documentoUrl'] = $p.Url } else { $novo.Remove('documentoUrl') }
    $novo.Remove('envelopeId')

    $json = ($novo | ConvertTo-Json -Depth 10 -Compress)
    Invoke-Dv -Metodo 'PATCH' -Caminho "$conjFornecedor($($p.Id))" -Corpo @{ dgt_declaracoes = $json } | Out-Null

    Invoke-Dv -Metodo 'POST' -Caminho $conjHistorico -Corpo @{
      dgt_name                  = 'Ficha marcada como assinada (correção manual)'
      'dgt_Fornecedor@odata.bind' = "/$conjFornecedor($($p.Id))"
      dgt_descricao             = "Ficha cadastral assinada (SUP-CPL-01) já registrada em Documentos: declarações do item 8 marcadas como assinadas em $($p.Emissao) (script corrigir-ficha-assinada.ps1; sem envelope do Clicksign)."
      dgt_usuarionome           = 'Script corrigir-ficha-assinada'
    } | Out-Null

    Write-Host "  OK  $($p.Nome) ($($p.Protocolo))" -ForegroundColor Green
    $ok++
  }
  catch {
    Write-Host "  ERRO $($p.Nome) ($($p.Protocolo)): $($_.Exception.Message)" -ForegroundColor Red
  }
}

Write-Host ''
Write-Host "Corrigidos: $ok de $($pendentes.Count)." -ForegroundColor Cyan
