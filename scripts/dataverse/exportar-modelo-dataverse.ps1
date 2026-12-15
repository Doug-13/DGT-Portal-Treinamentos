<#
.SYNOPSIS
  Exporta a ESTRUTURA do banco Dataverse do Portal DGT para análise:
  tabelas, colunas, opções, relacionamentos, soluções e quantidade de
  registros. SOMENTE LEITURA: não cria, não altera e não apaga nada.

.DESCRIPTION
  Gera uma pasta com arquivos CSV (separador ";", abrem no Excel) e um
  ZIP com todos eles, para enviar na conversa:

    01-tabelas.csv              uma linha por tabela (nome, conjunto, chave,
                                coluna principal, tipo de propriedade,
                                quantidade de registros, datas)
    02-colunas.csv              uma linha por coluna (tipo, obrigatoriedade,
                                tamanho, formato, destino do lookup, se é
                                personalizada, se tem auditoria)
    03-opcoes.csv               valores das colunas de escolha (locais e
                                globais)
    04-relacionamentos-1N.csv   lookups (tabela pai -> tabela filha, coluna,
                                comportamento ao excluir)
    05-relacionamentos-NN.csv   relacionamentos muitos-para-muitos
    06-solucoes-tabelas.csv     em quais soluções cada tabela está
    07-chaves-alternativas.csv  chaves alternativas (unicidade) das tabelas
    08-preenchimento.csv        (opcional, -ContarPreenchimento) quantos
                                registros têm cada coluna preenchida

  O que NÃO é exportado: nenhum valor de registro (nomes de pessoas,
  CPF, e-mails, conteúdos), nenhuma credencial. Só nomes técnicos e
  quantidades. O token de acesso fica só na memória desta execução.

.PARAMETER UrlAmbiente
  Endereço do ambiente. Ex.: https://suaorg.crm2.dynamics.com

.PARAMETER Prefixo
  Prefixo das tabelas a analisar (padrão "dgt_"). Use "*" para todas as
  tabelas personalizadas do ambiente (de qualquer prefixo).

.PARAMETER PastaSaida
  Onde gravar os arquivos. Padrão: .\analise-dataverse-AAAAMMDD-HHMM

.PARAMETER ContarPreenchimento
  Conta, para cada coluna personalizada, quantos registros a têm
  preenchida (mostra colunas que ninguém usa). Faz uma consulta por
  coluna: pode levar de 5 a 20 minutos.

.PARAMETER Token
  Opcional. Token de acesso já obtido. Se não for informado, o script
  usa o módulo Az.Accounts (Connect-AzAccount) para obter um.

.EXAMPLE
  .\exportar-modelo-dataverse.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com

.EXAMPLE
  .\exportar-modelo-dataverse.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -ContarPreenchimento
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [string] $Prefixo = 'dgt_',
  [string] $PastaSaida,
  [switch] $ContarPreenchimento,
  [string] $Token
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

if (-not $PastaSaida) {
  $PastaSaida = Join-Path (Get-Location) ("analise-dataverse-" + (Get-Date -Format 'yyyyMMdd-HHmm'))
}
New-Item -ItemType Directory -Force -Path $PastaSaida | Out-Null

# ------------------------------------------------------------
# Autenticação (mesmo padrão dos demais scripts)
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
  'Prefer'           = 'odata.include-annotations="*"'
}

# GET com nova tentativa quando o Dataverse pede para esperar (429/503).
function Get-Dv {
  param([string] $Caminho)
  $uri = if ($Caminho -match '^https?://') { $Caminho } else { "$Api/$Caminho" }
  for ($tentativa = 1; $tentativa -le 5; $tentativa++) {
    try {
      return Invoke-RestMethod -Method Get -Uri $uri -Headers $Cabecalhos
    }
    catch {
      $status = $null
      if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
      if (($status -eq 429 -or $status -eq 503) -and $tentativa -lt 5) {
        Start-Sleep -Seconds (5 * $tentativa)
        continue
      }
      throw
    }
  }
}

# GET de uma coleção, seguindo as páginas (@odata.nextLink).
function Get-DvTodos {
  param([string] $Caminho)
  $itens = New-Object System.Collections.Generic.List[object]
  $resposta = Get-Dv $Caminho
  while ($true) {
    if ($resposta.value) { $resposta.value | ForEach-Object { $itens.Add($_) } }
    $proxima = $resposta.'@odata.nextLink'
    if (-not $proxima) { break }
    $resposta = Get-Dv $proxima
  }
  return $itens
}

function Rotulo {
  param($Label)
  if ($null -eq $Label) { return '' }
  if ($Label.UserLocalizedLabel -and $Label.UserLocalizedLabel.Label) { return $Label.UserLocalizedLabel.Label }
  if ($Label.LocalizedLabels -and $Label.LocalizedLabels.Count -gt 0) { return $Label.LocalizedLabels[0].Label }
  return ''
}

# Grava uma lista em CSV (";" e UTF-8 com BOM, para o Excel). Recebe
# sempre um array comum: listas genéricas (.NET) quebram o Export-Csv em
# algumas versões do PowerShell. Se o CSV falhar, grava em JSON para não
# perder a coleta.
function Salvar {
  param([object[]] $Linhas, [string] $Arquivo)
  $caminho = Join-Path $PastaSaida $Arquivo
  $Linhas = @($Linhas | Where-Object { $null -ne $_ })
  $quantidade = $Linhas.Length
  try {
    if ($quantidade -gt 0) {
      if ($PSVersionTable.PSVersion.Major -ge 6) {
        $Linhas | Export-Csv -Path $caminho -Encoding utf8BOM -Delimiter ';'
      }
      else {
        $Linhas | Export-Csv -Path $caminho -NoTypeInformation -Encoding UTF8 -Delimiter ';'
      }
    }
    else {
      Set-Content -Path $caminho -Value 'sem dados' -Encoding UTF8
    }
    Write-Host ("   {0} ({1} linha(s))" -f $Arquivo, $quantidade)
  }
  catch {
    $json = [System.IO.Path]::ChangeExtension($caminho, '.json')
    $Linhas | ConvertTo-Json -Depth 4 | Set-Content -Path $json -Encoding UTF8
    Write-Host ("   {0}: CSV falhou ({1}); gravado em JSON." -f $Arquivo, $_.Exception.Message) -ForegroundColor Yellow
  }
}

function Pertence {
  param([string] $NomeLogico)
  if ($Prefixo -eq '*') { return $true }
  return $NomeLogico -like "$Prefixo*"
}

# ------------------------------------------------------------
# 1) Tabelas
# ------------------------------------------------------------

Write-Host "`n1) Tabelas" -ForegroundColor Cyan

$entidades =
  (Get-Dv ("EntityDefinitions?`$select=LogicalName,SchemaName,EntitySetName,DisplayName,DisplayCollectionName,Description," +
           "PrimaryIdAttribute,PrimaryNameAttribute,OwnershipType,IsCustomEntity,IsActivity,IsIntersect,IsAuditEnabled," +
           "ChangeTrackingEnabled,CreatedOn,ModifiedOn,ObjectTypeCode,MetadataId" +
           "&`$filter=IsCustomEntity eq true")).value |
  Where-Object { Pertence $_.LogicalName } |
  Sort-Object LogicalName

if (-not $entidades -or @($entidades).Count -eq 0) {
  throw "Nenhuma tabela personalizada com o prefixo '$Prefixo' foi encontrada."
}

Write-Host ("   {0} tabela(s) com o prefixo '{1}'" -f @($entidades).Count, $Prefixo)

# Quantidade de registros (fotografia do Dataverse, atualizada a cada
# poucas horas: serve para saber o que está vazio ou quase vazio).
$contagens = @{}
$nomes = @($entidades | Where-Object { -not $_.IsIntersect } | ForEach-Object { $_.LogicalName })
for ($i = 0; $i -lt $nomes.Count; $i += 50) {
  $lote = $nomes[$i..([Math]::Min($i + 49, $nomes.Count - 1))]
  $lista = ($lote | ForEach-Object { "'$_'" }) -join ','
  try {
    $r = Get-Dv ("RetrieveTotalRecordCount(EntityNames=@p)?@p=[" + [uri]::EscapeDataString($lista) + "]")
    $chaves = $r.EntityRecordCountCollection.Keys
    $valores = $r.EntityRecordCountCollection.Values
    for ($k = 0; $k -lt $chaves.Count; $k++) { $contagens[$chaves[$k]] = $valores[$k] }
  }
  catch {
    Write-Host "   Aviso: não foi possível contar os registros de um lote ($($_.Exception.Message))." -ForegroundColor Yellow
  }
}

$linhasTabelas = foreach ($e in $entidades) {
  [pscustomobject]@{
    Tabela            = $e.LogicalName
    NomeEsquema       = $e.SchemaName
    ConjuntoApi       = $e.EntitySetName
    Exibicao          = (Rotulo $e.DisplayName)
    ExibicaoPlural    = (Rotulo $e.DisplayCollectionName)
    Descricao         = ((Rotulo $e.Description) -replace "[\r\n]+", ' ')
    ColunaChave       = $e.PrimaryIdAttribute
    ColunaPrincipal   = $e.PrimaryNameAttribute
    Propriedade       = $e.OwnershipType
    Intersecao        = $e.IsIntersect
    Atividade         = $e.IsActivity
    Auditoria         = $e.IsAuditEnabled.Value
    ControleAlteracao = $e.ChangeTrackingEnabled
    Registros         = $(if ($contagens.ContainsKey($e.LogicalName)) { $contagens[$e.LogicalName] } else { '' })
    CriadaEm          = $e.CreatedOn
    AlteradaEm        = $e.ModifiedOn
  }
}

# ------------------------------------------------------------
# 2) Colunas e 3) opções
# ------------------------------------------------------------

Write-Host "`n2) Colunas e opções" -ForegroundColor Cyan

$linhasColunas = New-Object System.Collections.Generic.List[object]
$linhasOpcoes = New-Object System.Collections.Generic.List[object]

$total = @($entidades).Count
$n = 0

foreach ($e in $entidades) {

  $n++
  Write-Host ("   [{0}/{1}] {2}" -f $n, $total, $e.LogicalName)
  $base = "EntityDefinitions(LogicalName='$($e.LogicalName)')/Attributes"

  $atributos = (Get-Dv ("$base`?`$select=LogicalName,SchemaName,AttributeType,AttributeTypeName,DisplayName,Description," +
                        "RequiredLevel,IsCustomAttribute,IsPrimaryId,IsPrimaryName,AttributeOf,IsValidForCreate," +
                        "IsValidForUpdate,IsAuditEnabled,IsSecured,IsLogical,SourceType,CreatedOn")).value

  # Detalhes por tipo (cada consulta traz só as colunas daquele tipo).
  $detalhe = @{}
  $tipos = @(
    @{ Tipo = 'StringAttributeMetadata';   Sel = 'LogicalName,MaxLength,FormatName' },
    @{ Tipo = 'MemoAttributeMetadata';     Sel = 'LogicalName,MaxLength,Format' },
    @{ Tipo = 'IntegerAttributeMetadata';  Sel = 'LogicalName,MinValue,MaxValue,Format' },
    @{ Tipo = 'DecimalAttributeMetadata';  Sel = 'LogicalName,Precision,MinValue,MaxValue' },
    @{ Tipo = 'MoneyAttributeMetadata';    Sel = 'LogicalName,Precision' },
    @{ Tipo = 'DateTimeAttributeMetadata'; Sel = 'LogicalName,Format,DateTimeBehavior' },
    @{ Tipo = 'LookupAttributeMetadata';   Sel = 'LogicalName,Targets' }
  )
  foreach ($t in $tipos) {
    try {
      (Get-Dv "$base/Microsoft.Dynamics.CRM.$($t.Tipo)?`$select=$($t.Sel)").value | ForEach-Object {
        $info = @()
        if ($null -ne $_.MaxLength) { $info += "tamanho=$($_.MaxLength)" }
        if ($_.FormatName -and $_.FormatName.Value) { $info += "formato=$($_.FormatName.Value)" }
        elseif ($_.Format -and ($_.Format -is [string])) { $info += "formato=$($_.Format)" }
        if ($null -ne $_.Precision) { $info += "precisao=$($_.Precision)" }
        if ($_.DateTimeBehavior -and $_.DateTimeBehavior.Value) { $info += "comportamento=$($_.DateTimeBehavior.Value)" }
        $detalhe[$_.LogicalName] = @{
          Info    = ($info -join ' ')
          Destino = $(if ($_.Targets) { ($_.Targets -join ',') } else { '' })
        }
      }
    }
    catch {
      Write-Host "     Aviso: detalhes de $($t.Tipo) indisponíveis ($($_.Exception.Message))." -ForegroundColor Yellow
    }
  }

  # Opções das colunas de escolha (simples, múltipla, status).
  foreach ($tipoOpcao in @('PicklistAttributeMetadata', 'MultiSelectPicklistAttributeMetadata', 'StatusAttributeMetadata', 'StateAttributeMetadata')) {
    try {
      $escolhas = (Get-Dv "$base/Microsoft.Dynamics.CRM.$tipoOpcao`?`$select=LogicalName&`$expand=OptionSet(`$select=Name,IsGlobal,Options)").value
      foreach ($c in $escolhas) {
        if (-not $c.OptionSet) { continue }
        $nomeConjunto = $c.OptionSet.Name
        if (-not $detalhe.ContainsKey($c.LogicalName)) { $detalhe[$c.LogicalName] = @{ Info = ''; Destino = '' } }
        $detalhe[$c.LogicalName].Info = ("opcoes=" + $nomeConjunto + $(if ($c.OptionSet.IsGlobal) { ' (global)' } else { '' }))
        foreach ($o in $c.OptionSet.Options) {
          $item = [pscustomobject]@{
            Tabela        = $e.LogicalName
            Coluna        = $c.LogicalName
            ConjuntoOpcao = $nomeConjunto
            Global        = $c.OptionSet.IsGlobal
            Valor         = $o.Value
            Rotulo        = (Rotulo $o.Label)
          }
          $linhasOpcoes.Add($item)
        }
      }
    }
    catch {
      Write-Host "     Aviso: opções de $tipoOpcao indisponíveis ($($_.Exception.Message))." -ForegroundColor Yellow
    }
  }

  foreach ($a in $atributos) {
    # Colunas "sombra" (ex.: nome do lookup, valor base de moeda) poluem a
    # análise: ficam marcadas em ColunaDe e podem ser filtradas no Excel.
    $d = $detalhe[$a.LogicalName]
    $item = [pscustomobject]@{
      Tabela          = $e.LogicalName
      Coluna          = $a.LogicalName
      NomeEsquema     = $a.SchemaName
      Exibicao        = (Rotulo $a.DisplayName)
      Descricao       = ((Rotulo $a.Description) -replace "[\r\n]+", ' ')
      Tipo            = $a.AttributeType
      TipoNome        = $(if ($a.AttributeTypeName) { $a.AttributeTypeName.Value } else { '' })
      Detalhe         = $(if ($d) { $d.Info } else { '' })
      Destino         = $(if ($d) { $d.Destino } else { '' })
      Obrigatoria     = $(if ($a.RequiredLevel) { $a.RequiredLevel.Value } else { '' })
      Personalizada   = $a.IsCustomAttribute
      ChavePrimaria   = $a.IsPrimaryId
      ColunaPrincipal = $a.IsPrimaryName
      ColunaDe        = $a.AttributeOf
      Calculada       = $(if ($a.SourceType -eq 1) { 'calculada' } elseif ($a.SourceType -eq 2) { 'acumulada' } else { '' })
      Auditoria       = $(if ($a.IsAuditEnabled) { $a.IsAuditEnabled.Value } else { '' })
      Protegida       = $a.IsSecured
      CriadaEm        = $a.CreatedOn
    }
    $linhasColunas.Add($item)
  }
}

# ------------------------------------------------------------
# 4) e 5) Relacionamentos
# ------------------------------------------------------------

Write-Host "`n3) Relacionamentos" -ForegroundColor Cyan

$umParaMuitos =
  Get-DvTodos ("RelationshipDefinitions/Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata?`$select=SchemaName," +
               "ReferencedEntity,ReferencedAttribute,ReferencingEntity,ReferencingAttribute,CascadeConfiguration," +
               "IsCustomRelationship,IsHierarchical&`$filter=IsCustomRelationship eq true")

$linhas1N = foreach ($r in $umParaMuitos) {
  if (-not ((Pertence $r.ReferencedEntity) -or (Pertence $r.ReferencingEntity))) { continue }
  [pscustomobject]@{
    Relacionamento = $r.SchemaName
    TabelaPai      = $r.ReferencedEntity
    ColunaPai      = $r.ReferencedAttribute
    TabelaFilha    = $r.ReferencingEntity
    ColunaLookup   = $r.ReferencingAttribute
    AoExcluir      = $r.CascadeConfiguration.Delete
    AoAtribuir     = $r.CascadeConfiguration.Assign
    AoCompartilhar = $r.CascadeConfiguration.Share
    Hierarquico    = $r.IsHierarchical
  }
}

$muitosParaMuitos =
  Get-DvTodos ("RelationshipDefinitions/Microsoft.Dynamics.CRM.ManyToManyRelationshipMetadata?`$select=SchemaName," +
               "Entity1LogicalName,Entity2LogicalName,IntersectEntityName,IsCustomRelationship&`$filter=IsCustomRelationship eq true")

$linhasNN = foreach ($r in $muitosParaMuitos) {
  if (-not ((Pertence $r.Entity1LogicalName) -or (Pertence $r.Entity2LogicalName))) { continue }
  [pscustomobject]@{
    Relacionamento   = $r.SchemaName
    Tabela1          = $r.Entity1LogicalName
    Tabela2          = $r.Entity2LogicalName
    TabelaIntersecao = $r.IntersectEntityName
  }
}

# ------------------------------------------------------------
# 6) Soluções de cada tabela e 7) chaves alternativas
# ------------------------------------------------------------

Write-Host "`n4) Soluções e chaves alternativas" -ForegroundColor Cyan

# Identificador interno de cada tabela (é o que a solução referencia).
$porId = @{}
foreach ($e in $entidades) { $porId[[string]$e.MetadataId] = $e.LogicalName }

$linhasSolucoes = New-Object System.Collections.Generic.List[object]
try {
  $componentes = Get-DvTodos ("solutioncomponents?`$select=objectid,componenttype&`$filter=componenttype eq 1" +
                              "&`$expand=solutionid(`$select=uniquename,friendlyname,ismanaged,version)")
  foreach ($c in $componentes) {
    $nome = $porId[[string]$c.objectid]
    if (-not $nome -or -not $c.solutionid) { continue }
    if ($c.solutionid.uniquename -in @('Active', 'Default', 'Basic')) { continue }
    $item = [pscustomobject]@{
      Tabela     = $nome
      Solucao    = $c.solutionid.uniquename
      Exibicao   = $c.solutionid.friendlyname
      Gerenciada = $c.solutionid.ismanaged
      Versao     = $c.solutionid.version
    }
    $linhasSolucoes.Add($item)
  }
}
catch {
  Write-Host "   Aviso: não foi possível ler as soluções ($($_.Exception.Message))." -ForegroundColor Yellow
}

$linhasChaves = New-Object System.Collections.Generic.List[object]
foreach ($e in $entidades) {
  try {
    (Get-Dv "EntityDefinitions(LogicalName='$($e.LogicalName)')/Keys?`$select=LogicalName,KeyAttributes,EntityKeyIndexStatus").value | ForEach-Object {
      $item = [pscustomobject]@{
        Tabela  = $e.LogicalName
        Chave   = $_.LogicalName
        Colunas = ($_.KeyAttributes -join ',')
        Status  = $_.EntityKeyIndexStatus
      }
      $linhasChaves.Add($item)
    }
  }
  catch { }
}

# ------------------------------------------------------------
# 8) Preenchimento das colunas (opcional)
# ------------------------------------------------------------

$linhasPreenchimento = New-Object System.Collections.Generic.List[object]

if ($ContarPreenchimento) {

  Write-Host "`n5) Preenchimento das colunas (pode demorar)" -ForegroundColor Cyan

  $tiposContaveis = @('String', 'Memo', 'Integer', 'BigInt', 'Decimal', 'Double', 'Money', 'DateTime', 'Boolean', 'Picklist', 'Lookup', 'Customer', 'Owner', 'Uniqueidentifier')

  foreach ($e in $entidades) {
    if ($e.IsIntersect) { continue }
    $qtd = if ($contagens.ContainsKey($e.LogicalName)) { [int64]$contagens[$e.LogicalName] } else { -1 }
    if ($qtd -eq 0) { continue }
    Write-Host ("   {0}" -f $e.LogicalName)
    $colunas = $linhasColunas.ToArray() | Where-Object { $_.Tabela -eq $e.LogicalName -and $_.Personalizada -and -not $_.ColunaDe -and -not $_.ChavePrimaria -and $_.Calculada -eq '' -and ($tiposContaveis -contains $_.Tipo) }
    foreach ($c in $colunas) {
      $campo = if ($c.Tipo -in @('Lookup', 'Customer', 'Owner')) { "_$($c.Coluna)_value" } else { $c.Coluna }
      try {
        $r = Get-Dv ("$($e.EntitySetName)?`$select=$($e.PrimaryIdAttribute)&`$filter=$campo ne null&`$count=true&`$top=1")
        $preenchidos = $r.'@odata.count'
        $limite = $r.'@Microsoft.Dynamics.CRM.totalrecordcountlimitexceeded'
        $item = [pscustomobject]@{
          Tabela      = $e.LogicalName
          Coluna      = $c.Coluna
          Tipo        = $c.Tipo
          Preenchidos = $(if ($limite) { "$preenchidos+" } else { $preenchidos })
          Registros   = $(if ($qtd -ge 0) { $qtd } else { '' })
        }
        $linhasPreenchimento.Add($item)
      }
      catch {
        $linhasPreenchimento.Add([pscustomobject]@{ Tabela = $e.LogicalName; Coluna = $c.Coluna; Tipo = $c.Tipo; Preenchidos = 'não foi possível contar'; Registros = '' })
      }
    }
  }
}

# ------------------------------------------------------------
# Gravação
# ------------------------------------------------------------

Write-Host "`nGravando em $PastaSaida" -ForegroundColor Cyan

Salvar -Linhas @($linhasTabelas)            -Arquivo '01-tabelas.csv'
Salvar -Linhas $linhasColunas.ToArray()     -Arquivo '02-colunas.csv'
Salvar -Linhas $linhasOpcoes.ToArray()      -Arquivo '03-opcoes.csv'
Salvar -Linhas @($linhas1N)                 -Arquivo '04-relacionamentos-1N.csv'
Salvar -Linhas @($linhasNN)                 -Arquivo '05-relacionamentos-NN.csv'
Salvar -Linhas $linhasSolucoes.ToArray()    -Arquivo '06-solucoes-tabelas.csv'
Salvar -Linhas $linhasChaves.ToArray()      -Arquivo '07-chaves-alternativas.csv'
if ($ContarPreenchimento) { Salvar -Linhas $linhasPreenchimento.ToArray() -Arquivo '08-preenchimento.csv' }

$resumo = @(
  "Ambiente: $UrlAmbiente",
  "Prefixo: $Prefixo",
  "Gerado em: $(Get-Date -Format 'dd/MM/yyyy HH:mm')",
  "Tabelas: $(@($linhasTabelas).Count)",
  "Colunas: $($linhasColunas.Count) (personalizadas: $(@($linhasColunas.ToArray() | Where-Object { $_.Personalizada }).Count))",
  "Relacionamentos 1:N: $(@($linhas1N).Count)  N:N: $(@($linhasNN).Count)"
)
Set-Content -Path (Join-Path $PastaSaida '00-resumo.txt') -Value $resumo -Encoding UTF8

$zip = "$PastaSaida.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $PastaSaida '*') -DestinationPath $zip

$Token = $null
$Cabecalhos = $null

Write-Host "`nConcluído." -ForegroundColor Green
$resumo | ForEach-Object { Write-Host "   $_" }
Write-Host "`nEnvie na conversa o arquivo:`n   $zip" -ForegroundColor Green
