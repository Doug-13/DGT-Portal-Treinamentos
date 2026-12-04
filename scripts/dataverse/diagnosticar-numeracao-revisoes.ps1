<#
.SYNOPSIS
  Procura documentos com problema na NUMERAÇÃO DAS REVISÕES (somente leitura).

.DESCRIPTION
  Lê dgt_documento e dgt_documentorevisao e aponta:

    1. ROTULO_INVALIDO    → dgt_revisao fora do padrão Rev.NN[letra]
                            (ex.: "Atualização"). É o caso que travou a
                            publicação: o fluxo cai em Rev.00.
    2. ESTADO_INVALIDO    → o número guardado no estado do fluxo
                            (dgt_estadofluxojson, campo "revisao") está fora
                            do padrão.
    3. ESTADO_DIFERENTE   → o número do estado do fluxo é diferente do
                            dgt_revisao da própria revisão.
    4. NUMERO_REPETIDO    → duas revisões (não canceladas) do mesmo
                            documento com o mesmo número.
    5. MAIS_DE_UMA_VIGENTE→ o documento tem mais de uma revisão Vigente.
    6. REVISAO_ATUAL_INVALIDA → dgt_revisaoatual do documento fora do padrão.

  NÃO ALTERA NADA. Para cada problema de número, mostra um número
  SUGERIDO: revisão em andamento → com letra (Rev.01A); revisão já
  publicada (Vigente, Obsoleta...) → sem letra (Rev.01). Confira antes
  de corrigir.

  O resultado também é salvo em CSV (abre no Excel).

.PARAMETER UrlAmbiente
  Endereço do ambiente. Ex.: https://suaorg.crm2.dynamics.com

.PARAMETER ArquivoCsv
  Onde salvar o resultado. Padrão: .\diagnostico-revisoes-AAAAMMDD-HHMMSS.csv

.PARAMETER Token
  Opcional. Sem ele, o script usa o módulo Az.Accounts (Connect-AzAccount).

.EXAMPLE
  .\diagnosticar-numeracao-revisoes.ps1 -UrlAmbiente https://suaorg.crm2.dynamics.com
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [string] $ArquivoCsv,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

if (-not $ArquivoCsv) {
  $ArquivoCsv = ".\diagnostico-revisoes-$(Get-Date -Format 'yyyyMMdd-HHmmss').csv"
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
  # Inclui os rótulos das listas de opções (dgt_status vem como número).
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

# ------------------------------------------------------------
# Leitura
# ------------------------------------------------------------

Write-Host 'Lendo documentos e revisões...' -ForegroundColor Cyan

$conjDoc = Get-Conjunto 'dgt_documento'
$conjRev = Get-Conjunto 'dgt_documentorevisao'
$temEstado = Test-Coluna 'dgt_documentorevisao' 'dgt_estadofluxojson'

$documentos = Get-Todos "$conjDoc`?`$select=dgt_documentoid,dgt_codigo,dgt_titulo,dgt_revisaoatual,dgt_status"

$camposRev = 'dgt_documentorevisaoid,dgt_name,dgt_revisao,dgt_status,createdon,_dgt_documento_value'
if ($temEstado) { $camposRev += ',dgt_estadofluxojson' }

$revisoes = Get-Todos "$conjRev`?`$select=$camposRev"

Write-Host ("  {0} documentos, {1} revisões." -f $documentos.Count, $revisoes.Count)
if (-not $temEstado) {
  Write-Host '  Coluna dgt_estadofluxojson não existe: verificações do estado do fluxo puladas.' -ForegroundColor Yellow
}

$docPorId = @{}
foreach ($d in $documentos) { $docPorId[$d.dgt_documentoid] = $d }

$problemas = New-Object System.Collections.Generic.List[object]

function Add-Problema {
  param($Doc, $Rev, [string] $Tipo, [string] $Detalhe, [string] $Sugestao)
  $problemas.Add([pscustomobject]@{
    Tipo          = $Tipo
    Documento     = if ($Doc) { $Doc.dgt_codigo } else { '(sem documento)' }
    Titulo        = if ($Doc) { $Doc.dgt_titulo } else { '' }
    Revisao       = if ($Rev) { $Rev.dgt_revisao } else { '' }
    StatusRevisao = if ($Rev) { Get-Status $Rev } else { '' }
    CriadaEm      = if ($Rev) { $Rev.createdon } else { '' }
    Detalhe       = $Detalhe
    Sugestao      = $Sugestao
    RevisaoId     = if ($Rev) { $Rev.dgt_documentorevisaoid } else { '' }
    DocumentoId   = if ($Doc) { $Doc.dgt_documentoid } else { '' }
  }) | Out-Null
}

# ------------------------------------------------------------
# Verificações por documento
# ------------------------------------------------------------

$grupos = $revisoes | Group-Object -Property _dgt_documento_value

foreach ($grupo in $grupos) {

  $doc = $docPorId[$grupo.Name]
  $revs = @($grupo.Group)
  $ativas = @($revs | Where-Object { (Get-Normalizado (Get-Status $_)) -ne 'cancelada' })

  foreach ($rev in $revs) {

    # 1) número fora do padrão
    if (-not (Test-Rotulo $rev.dgt_revisao)) {
      Add-Problema $doc $rev 'ROTULO_INVALIDO' `
        ("dgt_revisao = '{0}'" -f $rev.dgt_revisao) `
        (Get-Sugestao $revs $rev)
    }

    # 2 e 3) estado do fluxo
    if ($temEstado -and $rev.dgt_estadofluxojson) {
      $rotuloEstado = $null
      try {
        $estado = $rev.dgt_estadofluxojson | ConvertFrom-Json
        $rotuloEstado = $estado.revisao
      }
      catch {
        Add-Problema $doc $rev 'ESTADO_ILEGIVEL' 'dgt_estadofluxojson não é um JSON válido' ''
      }

      if ($rotuloEstado) {
        if (-not (Test-Rotulo $rotuloEstado)) {
          Add-Problema $doc $rev 'ESTADO_INVALIDO' `
            ("estado do fluxo: revisao = '{0}'" -f $rotuloEstado) `
            (Get-Sugestao $revs $rev)
        }
        elseif ($rotuloEstado.Trim() -ne ([string]$rev.dgt_revisao).Trim()) {
          Add-Problema $doc $rev 'ESTADO_DIFERENTE' `
            ("estado do fluxo = '{0}', dgt_revisao = '{1}'" -f $rotuloEstado, $rev.dgt_revisao) `
            'Conferir qual dos dois está certo'
        }
      }
    }
  }

  # 4) número repetido no mesmo documento
  $ativas |
    Where-Object { $_.dgt_revisao } |
    Group-Object -Property { ([string]$_.dgt_revisao).Trim().ToLowerInvariant() } |
    Where-Object { $_.Count -gt 1 } |
    ForEach-Object {
      foreach ($rev in $_.Group) {
        Add-Problema $doc $rev 'NUMERO_REPETIDO' `
          ("{0} revisões com o número '{1}'" -f $_.Count, $rev.dgt_revisao) `
          'Manter o número na revisão correta e renumerar a outra'
      }
    }

  # 5) mais de uma vigente
  $vigentes = @($ativas | Where-Object { (Get-Normalizado (Get-Status $_)) -eq 'vigente' })
  if ($vigentes.Count -gt 1) {
    foreach ($rev in $vigentes) {
      Add-Problema $doc $rev 'MAIS_DE_UMA_VIGENTE' `
        ("{0} revisões vigentes no documento" -f $vigentes.Count) `
        'Só a mais recente deve ficar Vigente'
    }
  }
}

# 6) revisão atual do documento
foreach ($doc in $documentos) {
  if ($doc.dgt_revisaoatual -and -not (Test-Rotulo $doc.dgt_revisaoatual)) {
    Add-Problema $doc $null 'REVISAO_ATUAL_INVALIDA' `
      ("dgt_revisaoatual do documento = '{0}'" -f $doc.dgt_revisaoatual) `
      'Ajustar para o número da revisão vigente'
  }
}

# ------------------------------------------------------------
# Resultado
# ------------------------------------------------------------

Write-Host ''

if ($problemas.Count -eq 0) {
  Write-Host 'Nenhum problema de numeração encontrado.' -ForegroundColor Green
  return
}

$docsAfetados = @($problemas | Select-Object -ExpandProperty DocumentoId -Unique).Count

Write-Host ("{0} problema(s) em {1} documento(s):" -f $problemas.Count, $docsAfetados) -ForegroundColor Yellow
Write-Host ''

$problemas | Group-Object Tipo | Sort-Object Name | ForEach-Object {
  Write-Host ("  {0,-24} {1}" -f $_.Name, $_.Count)
}

Write-Host ''

$problemas |
  Sort-Object Documento, Tipo |
  Format-Table Documento, Tipo, Revisao, StatusRevisao, Detalhe, Sugestao -AutoSize -Wrap

$problemas |
  Sort-Object Documento, Tipo |
  Export-Csv -Path $ArquivoCsv -Encoding UTF8 -Delimiter ';'

Write-Host ("Resultado salvo em: {0}" -f (Resolve-Path $ArquivoCsv)) -ForegroundColor Cyan
Write-Host 'Nada foi alterado no Dataverse.' -ForegroundColor Cyan
