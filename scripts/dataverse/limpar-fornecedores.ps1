<#
.SYNOPSIS
  Exclui do módulo Fornecedores SÓ os fornecedores informados por protocolo
  (ex.: cadastros de teste que ficaram em produção) e tudo o que é deles.

.DESCRIPTION
  O portal está em PRODUÇÃO: não existe mais "apagar tudo". O parâmetro
  -Protocolos é obrigatório; sem ele o script recusa rodar.

  Para cada protocolo (dgt_protocolo, ex.: FORN-2026-0001):
    1. Localiza o fornecedor. Se algum protocolo não for encontrado, o script
       PARA e não altera nada.
    2. Exclui só os registros ligados a esse fornecedor, das filhas para o pai:
         dgt_colaboradordocumento    Documentos dos colaboradores dele
         dgt_fornecedorcolaborador   Colaboradores
         dgt_fornecedordocumento     Documentos
         dgt_fornecedorconsulta      Consultas (CNPJá, CEIS, CNEP)
         dgt_fornecedorhistorico     Histórico do cadastro
         dgt_fornecedorcontrato      Contratos
         dgt_fornecedorhomologacao   Ciclos de homologação (com o estado do
                                     fluxo SUP-HOM, que fica no próprio ciclo)
         dgt_fornecedor              O fornecedor
    3. Com -IncluirEmails, exclui da fila dgt_implemail só as linhas desses
       fornecedores: assunto com o protocolo, ou dgt_motivo com o id do
       fornecedor, de um ciclo ou de um contrato dele (pedido de documentos,
       ficha recebida, documentos e contratos a vencer).

  NÃO mexe em:
    • nenhum outro fornecedor;
    • configuração (tipos de documento, acessos a colaboradores), estrutura,
      processo/fluxo SUP-HOM, áreas e usuários;
    • numeração do protocolo (em produção ela não volta);
    • notificações do fluxo SUP-HOM sem o protocolo no assunto;
    • arquivos no SharePoint (apague à mão as pastas desses fornecedores em
      Gestão de Fornecedores › Documentos Compartilhados › Fornecedores) e
      envelopes no Clicksign.

  SEGURANÇA
    • Sem -Executar o script só SIMULA: mostra razão social, protocolo e
      quantos registros de cada tabela seriam excluídos. Rode primeiro assim.
    • Com -Executar ele pede para digitar o(s) protocolo(s) para confirmar.
    • NÃO salva backup: os registros têm colunas protegidas (CNPJ, CPF, dados
      bancários) e um arquivo local as deixaria expostas.
    • O script só lê ids, razão social e protocolo: nunca lê nem mostra CNPJ,
      CPF, dados bancários ou e-mails.

  PERMISSÃO
    Quem executa precisa de Excluir nessas tabelas (ex.: Administrador do
    sistema do ambiente). Os perfis do portal não têm Excluir.

.EXAMPLE
  # 1) Simular
  .\limpar-fornecedores.ps1 -UrlAmbiente https://suaorg.crm2.dynamics.com -Protocolos FORN-2026-0001,FORN-2026-0002

.EXAMPLE
  # 2) Excluir de verdade, com os e-mails desses fornecedores
  .\limpar-fornecedores.ps1 -UrlAmbiente https://suaorg.crm2.dynamics.com -Protocolos FORN-2026-0001,FORN-2026-0002 -Executar -IncluirEmails
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [string[]] $Protocolos,
  [switch] $Executar,
  [switch] $IncluirEmails,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

# ------------------------------------------------------------
# 0) Protocolos (obrigatórios)
# ------------------------------------------------------------

# Aceita "-Protocolos A,B" e "-Protocolos 'A, B'".
$lista = @($Protocolos | ForEach-Object { "$_" -split '[,;\s]+' } | ForEach-Object { $_.Trim().ToUpperInvariant() } | Where-Object { $_ } | Select-Object -Unique)

if ($lista.Count -eq 0) {
  Write-Host 'Informe -Protocolos (ex.: -Protocolos FORN-2026-0001,FORN-2026-0002).' -ForegroundColor Red
  Write-Host 'O portal está em produção: o script não apaga todos os fornecedores.' -ForegroundColor Red
  exit 1
}

$invalidos = @($lista | Where-Object { $_ -notmatch '^[A-Z0-9][A-Z0-9-]{2,40}$' })
if ($invalidos.Count -gt 0) {
  Write-Host "Protocolo(s) inválido(s): $($invalidos -join ', ')" -ForegroundColor Red
  exit 1
}

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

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

# Nome do conjunto (EntitySetName) da tabela, ou $null se não existir.
function Get-Conjunto {
  param([string] $Tabela)
  try {
    return (Invoke-Dv -Metodo 'GET' -Caminho "EntityDefinitions(LogicalName='$Tabela')?`$select=EntitySetName").EntitySetName
  }
  catch {
    return $null
  }
}

function Test-Coluna {
  param([string] $Tabela, [string] $Coluna)
  try {
    Invoke-Dv -Metodo 'GET' -Caminho "EntityDefinitions(LogicalName='$Tabela')/Attributes(LogicalName='$Coluna')?`$select=LogicalName" | Out-Null
    return $true
  }
  catch {
    return $false
  }
}

# Ids de uma tabela filha ligados a um pai (só a chave: nenhuma coluna protegida é lida).
function Get-Ids {
  param([string] $Conjunto, [string] $Tabela, [string] $Lookup, [string] $PaiId)
  if (-not $Conjunto) { return @() }
  $chave = "${Tabela}id"
  return @(Get-Todos "$Conjunto`?`$select=$chave&`$filter=_${Lookup}_value eq $PaiId" | ForEach-Object { $_.$chave })
}

# ------------------------------------------------------------
# 1) Localizar os fornecedores (para tudo se faltar algum)
# ------------------------------------------------------------

Write-Host ''
Write-Host "Ambiente: $UrlAmbiente" -ForegroundColor Cyan
if (-not $Executar) { Write-Host 'SIMULAÇÃO — nada será alterado.' -ForegroundColor Cyan }

$conjFornecedor = Get-Conjunto 'dgt_fornecedor'
if (-not $conjFornecedor) {
  Write-Host 'A tabela dgt_fornecedor não existe neste ambiente.' -ForegroundColor Red
  exit 1
}

$fornecedores = @()
$naoEncontrados = @()
foreach ($protocolo in $lista) {
  $achados = @(Get-Todos "$conjFornecedor`?`$select=dgt_fornecedorid,dgt_name,dgt_protocolo&`$filter=dgt_protocolo eq '$protocolo'")
  if ($achados.Count -eq 0) {
    $naoEncontrados += $protocolo
    continue
  }
  foreach ($f in $achados) {
    $fornecedores += [pscustomobject]@{ Id = $f.dgt_fornecedorid; Nome = $f.dgt_name; Protocolo = $f.dgt_protocolo }
  }
}

if ($naoEncontrados.Count -gt 0) {
  Write-Host ''
  Write-Host "Protocolo(s) não encontrado(s): $($naoEncontrados -join ', ')" -ForegroundColor Red
  Write-Host 'Nada foi alterado. Confira os protocolos e rode de novo.' -ForegroundColor Red
  exit 1
}

# ------------------------------------------------------------
# 2) O que será excluído, por fornecedor (filhas primeiro)
# ------------------------------------------------------------

$conj = @{}
foreach ($t in 'dgt_colaboradordocumento', 'dgt_fornecedorcolaborador', 'dgt_fornecedordocumento', 'dgt_fornecedorconsulta', 'dgt_fornecedorhistorico', 'dgt_fornecedorcontrato', 'dgt_fornecedorhomologacao') {
  $conj[$t] = Get-Conjunto $t
  if (-not $conj[$t]) { Write-Host "  - $t não existe neste ambiente (ignorada)" -ForegroundColor DarkGray }
}

$conjEmail = $null
if ($IncluirEmails) {
  $conjEmail = Get-Conjunto 'dgt_implemail'
  if (-not $conjEmail) { Write-Host '  - dgt_implemail não existe neste ambiente: e-mails ignorados' -ForegroundColor DarkGray }
}

$plano = @()      # uma linha por fornecedor × tabela
$resumo = @()     # uma linha por fornecedor (tela)

foreach ($f in $fornecedores) {

  $colaboradores = Get-Ids $conj['dgt_fornecedorcolaborador'] 'dgt_fornecedorcolaborador' 'dgt_fornecedor' $f.Id
  $docsColab = @()
  foreach ($c in $colaboradores) {
    $docsColab += Get-Ids $conj['dgt_colaboradordocumento'] 'dgt_colaboradordocumento' 'dgt_colaborador' $c
  }
  $contratos = Get-Ids $conj['dgt_fornecedorcontrato'] 'dgt_fornecedorcontrato' 'dgt_fornecedor' $f.Id
  $ciclos = Get-Ids $conj['dgt_fornecedorhomologacao'] 'dgt_fornecedorhomologacao' 'dgt_fornecedor' $f.Id

  $porTabela = [ordered]@{
    'dgt_colaboradordocumento'  = $docsColab
    'dgt_fornecedorcolaborador' = $colaboradores
    'dgt_fornecedordocumento'   = (Get-Ids $conj['dgt_fornecedordocumento'] 'dgt_fornecedordocumento' 'dgt_fornecedor' $f.Id)
    'dgt_fornecedorconsulta'    = (Get-Ids $conj['dgt_fornecedorconsulta'] 'dgt_fornecedorconsulta' 'dgt_fornecedor' $f.Id)
    'dgt_fornecedorhistorico'   = (Get-Ids $conj['dgt_fornecedorhistorico'] 'dgt_fornecedorhistorico' 'dgt_fornecedor' $f.Id)
    'dgt_fornecedorcontrato'    = $contratos
    'dgt_fornecedorhomologacao' = $ciclos
  }

  # E-mails: assunto com o protocolo, ou motivo com o id do fornecedor, de um ciclo
  # (com e sem hífens: o plugin grava o ciclo sem hífens) ou de um contrato dele.
  $emails = @()
  if ($conjEmail) {
    $termos = @($f.Id) + @($ciclos) + @($ciclos | ForEach-Object { $_ -replace '-', '' }) + @($contratos)
    $condicoes = @("contains(dgt_name,'$($f.Protocolo)')") + @($termos | ForEach-Object { "contains(dgt_motivo,'$_')" })
    # Filtro em lotes (URL curta) e conferência do protocolo inteiro no assunto
    # (FORN-2026-0001 não pode pegar FORN-2026-00010).
    $vistos = @{}
    for ($i = 0; $i -lt $condicoes.Count; $i += 15) {
      $lote = $condicoes[$i..([Math]::Min($i + 14, $condicoes.Count - 1))] -join ' or '
      foreach ($linha in (Get-Todos "$conjEmail`?`$select=dgt_implemailid,dgt_name,dgt_motivo&`$filter=$lote")) {
        if ($vistos.ContainsKey($linha.dgt_implemailid)) { continue }
        $peloAssunto = "$($linha.dgt_name)" -match ('(^|[^A-Z0-9])' + [regex]::Escape($f.Protocolo) + '($|[^0-9])')
        $peloMotivo = $false
        foreach ($t in $termos) { if ("$($linha.dgt_motivo)" -like "*$t*") { $peloMotivo = $true; break } }
        if ($peloAssunto -or $peloMotivo) {
          $vistos[$linha.dgt_implemailid] = $true
          $emails += $linha.dgt_implemailid
        }
      }
    }
  }

  foreach ($t in $porTabela.Keys) {
    if ($conj[$t]) { $plano += [pscustomobject]@{ Fornecedor = $f; Tabela = $t; Conjunto = $conj[$t]; Ids = @($porTabela[$t]) } }
  }
  if ($conjEmail) { $plano += [pscustomobject]@{ Fornecedor = $f; Tabela = 'dgt_implemail'; Conjunto = $conjEmail; Ids = @($emails) } }
  $plano += [pscustomobject]@{ Fornecedor = $f; Tabela = 'dgt_fornecedor'; Conjunto = $conjFornecedor; Ids = @($f.Id) }

  $linhaResumo = [ordered]@{ Protocolo = $f.Protocolo; 'Razão social' = $f.Nome }
  foreach ($t in $porTabela.Keys) { $linhaResumo[($t -replace '^dgt_', '')] = @($porTabela[$t]).Count }
  if ($conjEmail) { $linhaResumo['e-mails'] = $emails.Count }
  $resumo += [pscustomobject]$linhaResumo
}

Write-Host ''
Write-Host 'Fornecedores e registros que serão excluídos:' -ForegroundColor Cyan
$resumo | Format-List | Out-String -Width 200 | Write-Host

$total = ($plano | ForEach-Object { $_.Ids.Count } | Measure-Object -Sum).Sum
Write-Host "Total: $total registro(s) de $($fornecedores.Count) fornecedor(es)." -ForegroundColor Yellow

if (-not $Executar) {
  Write-Host ''
  Write-Host 'Simulação concluída. Para executar de verdade, rode de novo com -Executar.' -ForegroundColor Green
  return
}

# ------------------------------------------------------------
# 3) Confirmação: digitar os protocolos
# ------------------------------------------------------------

Write-Host ''
$resposta = Read-Host "Para confirmar, digite o(s) protocolo(s) separados por vírgula ($($lista -join ', '))"
$digitados = @("$resposta" -split '[,;\s]+' | ForEach-Object { $_.Trim().ToUpperInvariant() } | Where-Object { $_ } | Select-Object -Unique | Sort-Object)
if ((@($lista | Sort-Object) -join ',') -cne ($digitados -join ',')) {
  Write-Host 'Os protocolos digitados não conferem. Cancelado: nada foi alterado.' -ForegroundColor Yellow
  return
}

# ------------------------------------------------------------
# 4) Exclusão (por fornecedor, das filhas para o pai)
# ------------------------------------------------------------

$falhas = @()
$feitas = 0

foreach ($item in $plano) {
  $i = 0
  foreach ($id in $item.Ids) {
    $i++
    Write-Progress -Activity "Excluindo $($item.Tabela) — $($item.Fornecedor.Protocolo)" -Status "$i de $($item.Ids.Count)" -PercentComplete (100 * $i / [Math]::Max(1, $item.Ids.Count))
    try {
      Invoke-Dv -Metodo 'DELETE' -Caminho "$($item.Conjunto)($id)" | Out-Null
      $feitas++
    }
    catch {
      $status = $null
      if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
      # 404 = já foi excluído em cascata pelo pai.
      if ($status -ne 404) { $falhas += "$($item.Fornecedor.Protocolo) · $($item.Tabela) $id : $($_.Exception.Message)" }
    }
  }
  Write-Progress -Activity "Excluindo $($item.Tabela)" -Completed
}

# ------------------------------------------------------------
# 5) Resultado
# ------------------------------------------------------------

Write-Host ''
Write-Host "Concluído: $feitas registro(s) excluído(s)." -ForegroundColor Green

if ($falhas.Count -gt 0) {
  Write-Host "$($falhas.Count) falha(s):" -ForegroundColor Red
  $falhas | Select-Object -First 20 | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
  Write-Host 'Pode rodar o script de novo com os mesmos protocolos: ele só pega o que sobrou.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host 'Falta à mão: apagar as pastas desses fornecedores no SharePoint (site Gestão de Fornecedores › Documentos Compartilhados › Fornecedores) e cancelar envelopes de teste no Clicksign, se houver.' -ForegroundColor Cyan
