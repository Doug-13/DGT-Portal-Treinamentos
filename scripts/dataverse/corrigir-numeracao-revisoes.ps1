<#
.SYNOPSIS
  Corrige revisões com número fora do padrão (ex.: "Atualização" → Rev.01A).

.DESCRIPTION
  Para cada revisão cujo dgt_revisao não está no formato Rev.NN[letra]:
    • dgt_revisao          → número sugerido (próxima revisão em trabalho);
    • dgt_name             → troca o texto antigo pelo número novo;
    • dgt_estadofluxojson  → campo "revisao" do estado do fluxo.

  O número sugerido é o maior número válido das outras revisões do
  documento criadas antes dela + 1. Revisão em andamento ganha letra
  (Rev.00 → Rev.01A); revisão já publicada (Vigente, Obsoleta...) fica
  sem letra (Rev.01). Sem revisão anterior válida: Rev.00A / Rev.00.

  SEGURANÇA
    • Sem -Executar só SIMULA (mostra o que mudaria).
    • Com -Executar pede para digitar CORRIGIR e salva BACKUP em JSON
      dos registros antes de alterar.
    • -Documento ARQ-POP-012 limita a um documento (pode repetir com vírgula).

  Não mexe em arquivos do SharePoint: a pasta antiga (ex.: .../Atualização/)
  continua onde está; o endereço do arquivo na revisão não muda.

.EXAMPLE
  .\corrigir-numeracao-revisoes.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com
.EXAMPLE
  .\corrigir-numeracao-revisoes.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Executar
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [string[]] $Documento,
  [switch] $Executar,
  [string] $PastaBackup,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

if (-not $PastaBackup) {
  $PastaBackup = ".\backup-revisoes-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
}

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
  'Prefer'           = 'odata.maxpagesize=500,odata.include-annotations="OData.Community.Display.V1.FormattedValue"'
}

function Invoke-Dv {
  param([string] $Caminho)
  $uri = if ($Caminho -like 'http*') { $Caminho } else { "$Api/$Caminho" }
  Invoke-RestMethod -Method GET -Uri $uri -Headers $Cabecalhos
}

function Get-Todos {
  param([string] $Caminho)
  $lista = @()
  $proxima = $Caminho
  while ($proxima) {
    $resposta = Invoke-Dv $proxima
    $lista += $resposta.value
    $proxima = $resposta.'@odata.nextLink'
  }
  return $lista
}

function Get-Conjunto {
  param([string] $Tabela)
  (Invoke-Dv "EntityDefinitions(LogicalName='$Tabela')?`$select=EntitySetName").EntitySetName
}

function Test-Coluna {
  param([string] $Tabela, [string] $Coluna)
  try {
    Invoke-Dv "EntityDefinitions(LogicalName='$Tabela')/Attributes(LogicalName='$Coluna')?`$select=LogicalName" | Out-Null
    return $true
  }
  catch { return $false }
}

# ------------------------------------------------------------
# Regras de numeração (iguais a utils/numeracaoRevisao.ts)
# ------------------------------------------------------------

$PadraoRevisao = '^Rev\.(\d{2,})([A-Za-z]*)$'

function Test-Rotulo {
  param([string] $Rotulo)
  return ([string]$Rotulo).Trim() -match $PadraoRevisao
}

function Get-NumeroRevisao {
  param([string] $Rotulo)
  $m = [regex]::Match(([string]$Rotulo).Trim(), $PadraoRevisao)
  if ($m.Success) { return [int]$m.Groups[1].Value }
  return $null
}

# Texto do status: rótulo da lista de opções quando existir.
function Get-Status {
  param($Registro)
  $rotulo = $Registro.'dgt_status@OData.Community.Display.V1.FormattedValue'
  if ($rotulo) { return $rotulo }
  return [string]$Registro.dgt_status
}

function Get-Normalizado {
  param([string] $Texto)
  $t = ([string]$Texto).Trim().ToLowerInvariant().Normalize([Text.NormalizationForm]::FormD)
  return (-join ($t.ToCharArray() | Where-Object {
    [Globalization.CharUnicodeInfo]::GetUnicodeCategory($_) -ne [Globalization.UnicodeCategory]::NonSpacingMark
  }))
}

# Número sugerido para uma revisão com número inválido:
#   • revisão em andamento (elaboração, revisão, aprovação) → próxima
#     revisão EM TRABALHO, com letra: maior número + 1 + "A" (Rev.01A);
#   • revisão já publicada (Vigente, Obsoleta, Substituída...) → número
#     FECHADO, sem letra: maior número + 1 (Rev.01);
#   • sem nenhuma outra revisão válida → Rev.00A ou Rev.00.
# O "maior número" considera só as revisões criadas ANTES desta.
function Get-Sugestao {
  param($RevisoesDoDocumento, $Revisao)
  $publicada = (Get-Normalizado (Get-Status $Revisao)) -in @('vigente', 'obsoleta', 'substituida', 'publicada')
  $numeros = @(
    $RevisoesDoDocumento |
      Where-Object {
        $_.dgt_documentorevisaoid -ne $Revisao.dgt_documentorevisaoid -and
        (-not $Revisao.createdon -or -not $_.createdon -or [datetime]$_.createdon -lt [datetime]$Revisao.createdon)
      } |
      ForEach-Object { Get-NumeroRevisao $_.dgt_revisao } |
      Where-Object { $null -ne $_ }
  )
  $proximo = if ($numeros.Count -eq 0) { 0 } else { [int]($numeros | Measure-Object -Maximum).Maximum + 1 }
  $letra = if ($publicada) { '' } else { 'A' }
  return ('Rev.{0:D2}{1}' -f $proximo, $letra)
}


function Invoke-Patch {
  param([string] $Caminho, $Corpo)
  $json = $Corpo | ConvertTo-Json -Depth 5
  $h = $Cabecalhos.Clone()
  $h['If-Match'] = '*'
  Invoke-RestMethod -Method PATCH -Uri "$Api/$Caminho" -Headers $h `
    -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) | Out-Null
}

Write-Host 'Lendo documentos e revisões...' -ForegroundColor Cyan

$conjDoc = Get-Conjunto 'dgt_documento'
$conjRev = Get-Conjunto 'dgt_documentorevisao'
$temEstado = Test-Coluna 'dgt_documentorevisao' 'dgt_estadofluxojson'

$documentos = Get-Todos "$conjDoc`?`$select=dgt_documentoid,dgt_codigo"
$docPorId = @{}
foreach ($d in $documentos) { $docPorId[$d.dgt_documentoid] = $d }

$camposRev = 'dgt_documentorevisaoid,dgt_name,dgt_revisao,dgt_status,createdon,_dgt_documento_value'
if ($temEstado) { $camposRev += ',dgt_estadofluxojson' }
$revisoes = Get-Todos "$conjRev`?`$select=$camposRev"

$alteracoes = @()

foreach ($grupo in ($revisoes | Group-Object _dgt_documento_value)) {
  $doc = $docPorId[$grupo.Name]
  $codigo = if ($doc) { $doc.dgt_codigo } else { '' }
  if ($Documento -and ($Documento -notcontains $codigo)) { continue }

  $revs = @($grupo.Group)

  foreach ($rev in $revs) {
    if (Test-Rotulo $rev.dgt_revisao) { continue }

    $novo = Get-Sugestao $revs $rev
    $antigo = ([string]$rev.dgt_revisao).Trim()

    $corpo = @{ dgt_revisao = $novo }

    if ($rev.dgt_name -and $antigo -and $rev.dgt_name.Contains($antigo)) {
      $corpo.dgt_name = $rev.dgt_name.Replace($antigo, $novo)
    }
    elseif ($codigo) {
      $corpo.dgt_name = "$codigo - $novo"
    }

    if ($temEstado -and $rev.dgt_estadofluxojson) {
      try {
        $estado = $rev.dgt_estadofluxojson | ConvertFrom-Json
        if ($estado.PSObject.Properties.Name -contains 'revisao' -and -not (Test-Rotulo $estado.revisao)) {
          $estado.revisao = $novo
          $corpo.dgt_estadofluxojson = ($estado | ConvertTo-Json -Depth 50 -Compress)
        }
      }
      catch {
        Write-Host ("  {0}: estado do fluxo ilegível, não será alterado." -f $codigo) -ForegroundColor Yellow
      }
    }

    $alteracoes += [pscustomobject]@{
      Documento = $codigo
      Status    = Get-Status $rev
      De        = $antigo
      Para      = $novo
      Estado    = if ($corpo.ContainsKey('dgt_estadofluxojson')) { 'sim' } else { 'não' }
      Id        = $rev.dgt_documentorevisaoid
      Corpo     = $corpo
      Original  = $rev
    }
  }
}

if ($alteracoes.Count -eq 0) {
  Write-Host 'Nenhuma revisão com número fora do padrão.' -ForegroundColor Green
  return
}

Write-Host ''
$alteracoes | Format-Table Documento, Status, De, Para, @{ n = 'Estado do fluxo'; e = { $_.Estado } } -AutoSize

if (-not $Executar) {
  Write-Host 'SIMULAÇÃO: nada foi alterado. Para aplicar, rode de novo com -Executar.' -ForegroundColor Cyan
  return
}

$confirma = Read-Host 'Digite CORRIGIR para alterar essas revisões'
if ($confirma -cne 'CORRIGIR') {
  Write-Host 'Cancelado. Nada foi alterado.' -ForegroundColor Yellow
  return
}

New-Item -ItemType Directory -Path $PastaBackup -Force | Out-Null
$arquivoBackup = Join-Path $PastaBackup 'revisoes-antes.json'
$alteracoes | ForEach-Object { $_.Original } | ConvertTo-Json -Depth 10 |
  Out-File -FilePath $arquivoBackup -Encoding utf8
Write-Host ("Backup salvo em: {0}" -f (Resolve-Path $arquivoBackup)) -ForegroundColor Cyan

$ok = 0
foreach ($a in $alteracoes) {
  try {
    Invoke-Patch "$conjRev($($a.Id))" $a.Corpo
    Write-Host ("  OK   {0}: {1} → {2}" -f $a.Documento, $a.De, $a.Para) -ForegroundColor Green
    $ok++
  }
  catch {
    Write-Host ("  ERRO {0}: {1}" -f $a.Documento, $_.Exception.Message) -ForegroundColor Red
  }
}

Write-Host ''
Write-Host ("{0} de {1} revisões corrigidas. Recarregue o portal (Ctrl+F5)." -f $ok, $alteracoes.Count) -ForegroundColor Cyan
