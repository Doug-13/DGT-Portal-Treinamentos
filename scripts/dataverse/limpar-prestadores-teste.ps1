<#
.SYNOPSIS
  Exclui prestadores terceiros (colaboradores) de TESTE de um fornecedor e os
  documentos deles, SEM mexer no fornecedor.

.DESCRIPTION
  O portal está em produção: o script só age sobre o fornecedor informado
  por protocolo (-Protocolo) e só sobre os prestadores informados por nome
  (-Nomes) — ou todos os prestadores desse fornecedor (-TodosDoFornecedor).

  Exclui, das filhas para o pai:
    dgt_colaboradordocumento    Documentos dos prestadores escolhidos
    dgt_fornecedorcolaborador   Os prestadores escolhidos

  NÃO mexe em:
    • o fornecedor (dgt_fornecedor), seus documentos, consultas, ciclos,
      contratos e anotações;
    • o histórico do fornecedor (as linhas "Colaborador …" continuam lá,
      salvo com -IncluirHistorico — ver abaixo);
    • arquivos no SharePoint (apague à mão em Gestão de Fornecedores ›
      Documentos Compartilhados › Fornecedores › <fornecedor> › Colaboradores).

  -IncluirHistorico (opcional): exclui também as linhas do histórico do
  fornecedor cujo título começa com "Colaborador" e cuja descrição cita o
  nome de um dos prestadores excluídos.

  SEGURANÇA
    • Sem -Executar só SIMULA: mostra o fornecedor, os prestadores e quantos
      documentos seriam excluídos.
    • Com -Executar pede para digitar o protocolo para confirmar.
    • Nome que não existir, ou que existir em dois prestadores do mesmo
      fornecedor, faz o script PARAR sem alterar nada.
    • Nunca lê nem mostra CPF (a coluna dgt_cpf não é pedida), CNPJ ou dados
      bancários.

  PERMISSÃO
    Quem executa precisa de Excluir nessas tabelas (ex.: Administrador do
    sistema do ambiente).

.EXAMPLE
  # 1) Simular
  .\scripts\dataverse\limpar-prestadores-teste.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Protocolo FORN-2026-0007 -Nomes 'LEANDRO','MARCELO'

.EXAMPLE
  # 2) Excluir de verdade
  .\scripts\dataverse\limpar-prestadores-teste.ps1 -UrlAmbiente https://orga1bd9fe9.crm2.dynamics.com -Protocolo FORN-2026-0007 -Nomes 'LEANDRO','MARCELO' -Executar
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [Parameter(Mandatory = $true)] [string] $Protocolo,
  [string[]] $Nomes,
  [switch] $TodosDoFornecedor,
  [switch] $IncluirHistorico,
  [switch] $Executar,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

$Protocolo = $Protocolo.Trim().ToUpperInvariant()
if ($Protocolo -notmatch '^[A-Z0-9][A-Z0-9-]{2,40}$') {
  Write-Host "Protocolo inválido: $Protocolo" -ForegroundColor Red
  exit 1
}

$listaNomes = @($Nomes | ForEach-Object { "$_" -split '[,;]' } | ForEach-Object { $_.Trim() } | Where-Object { $_ } | Select-Object -Unique)
if ($listaNomes.Count -eq 0 -and -not $TodosDoFornecedor) {
  Write-Host 'Informe -Nomes (ex.: -Nomes ''LEANDRO'',''MARCELO'') ou -TodosDoFornecedor.' -ForegroundColor Red
  exit 1
}
if ($listaNomes.Count -gt 0 -and $TodosDoFornecedor) {
  Write-Host 'Use -Nomes OU -TodosDoFornecedor, não os dois.' -ForegroundColor Red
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

function Get-Conjunto {
  param([string] $Tabela)
  try {
    return (Invoke-Dv -Metodo 'GET' -Caminho "EntityDefinitions(LogicalName='$Tabela')?`$select=EntitySetName").EntitySetName
  }
  catch {
    return $null
  }
}

# ------------------------------------------------------------
# 1) Fornecedor e prestadores
# ------------------------------------------------------------

Write-Host ''
Write-Host "Ambiente: $UrlAmbiente" -ForegroundColor Cyan
if (-not $Executar) { Write-Host 'SIMULAÇÃO — nada será alterado.' -ForegroundColor Cyan }

$conjFornecedor = Get-Conjunto 'dgt_fornecedor'
$conjColaborador = Get-Conjunto 'dgt_fornecedorcolaborador'
$conjDocColaborador = Get-Conjunto 'dgt_colaboradordocumento'
$conjHistorico = Get-Conjunto 'dgt_fornecedorhistorico'
if (-not ($conjFornecedor -and $conjColaborador)) {
  Write-Host 'Tabelas de fornecedores/prestadores não encontradas neste ambiente.' -ForegroundColor Red
  exit 1
}

$achados = @(Get-Todos "$conjFornecedor`?`$select=dgt_fornecedorid,dgt_name,dgt_protocolo&`$filter=dgt_protocolo eq '$Protocolo'")
if ($achados.Count -ne 1) {
  Write-Host "Fornecedor com protocolo $Protocolo $(if ($achados.Count -eq 0) { 'não encontrado' } else { 'aparece mais de uma vez' }). Nada foi alterado." -ForegroundColor Red
  exit 1
}
$fornecedor = $achados[0]
Write-Host ''
Write-Host "Fornecedor: $($fornecedor.dgt_name) ($($fornecedor.dgt_protocolo)) — NÃO será alterado." -ForegroundColor Cyan

# Só id, nome, função e situação (sem CPF).
$prestadores = @(Get-Todos "$conjColaborador`?`$select=dgt_fornecedorcolaboradorid,dgt_name,dgt_funcao,dgt_ativo&`$filter=_dgt_fornecedor_value eq $($fornecedor.dgt_fornecedorid)")

$escolhidos = @()
if ($TodosDoFornecedor) {
  $escolhidos = $prestadores
}
else {
  $problemas = @()
  foreach ($nome in $listaNomes) {
    $iguais = @($prestadores | Where-Object { ("$($_.dgt_name)").Trim() -ieq $nome })
    if ($iguais.Count -eq 0) { $problemas += "  - ""$nome"": não encontrado neste fornecedor" }
    elseif ($iguais.Count -gt 1) { $problemas += "  - ""$nome"": $($iguais.Count) prestadores com esse nome (exclua pelo portal ou ajuste os nomes)" }
    else { $escolhidos += $iguais[0] }
  }
  if ($problemas.Count -gt 0) {
    Write-Host ''
    Write-Host 'O script parou e NADA foi alterado:' -ForegroundColor Red
    $problemas | ForEach-Object { Write-Host $_ -ForegroundColor Red }
    Write-Host ''
    Write-Host "Prestadores deste fornecedor: $(@($prestadores | ForEach-Object { $_.dgt_name }) -join ', ')"
    exit 1
  }
}

if ($escolhidos.Count -eq 0) {
  Write-Host 'Nenhum prestador a excluir.' -ForegroundColor Green
  exit 0
}

# Documentos de cada prestador.
$plano = @()
foreach ($p in $escolhidos) {
  $docs = @()
  if ($conjDocColaborador) {
    $docs = @(Get-Todos "$conjDocColaborador`?`$select=dgt_colaboradordocumentoid&`$filter=_dgt_colaborador_value eq $($p.dgt_fornecedorcolaboradorid)" | ForEach-Object { $_.dgt_colaboradordocumentoid })
  }
  $historico = @()
  if ($IncluirHistorico -and $conjHistorico) {
    $nomeSeguro = ("$($p.dgt_name)").Trim() -replace "'", "''"
    $historico = @(Get-Todos "$conjHistorico`?`$select=dgt_fornecedorhistoricoid&`$filter=_dgt_fornecedor_value eq $($fornecedor.dgt_fornecedorid) and startswith(dgt_name,'Colaborador') and contains(dgt_descricao,'$nomeSeguro')" | ForEach-Object { $_.dgt_fornecedorhistoricoid })
  }
  $plano += [pscustomobject]@{ Id = $p.dgt_fornecedorcolaboradorid; Nome = $p.dgt_name; Funcao = $p.dgt_funcao; Ativo = $p.dgt_ativo; Documentos = $docs; Historico = $historico }
}

Write-Host ''
Write-Host "Prestadores a excluir: $($plano.Count)" -ForegroundColor Cyan
foreach ($p in $plano) {
  $extra = if ($IncluirHistorico) { " · $($p.Historico.Count) linha(s) de histórico" } else { '' }
  Write-Host ("  - {0}{1}{2} · {3} documento(s){4}" -f $p.Nome, $(if ($p.Funcao) { " ($($p.Funcao))" } else { '' }), $(if ($p.Ativo -eq $false) { ' · inativo' } else { '' }), $p.Documentos.Count, $extra)
}

if (-not $Executar) {
  Write-Host ''
  Write-Host 'Para excluir, rode de novo com -Executar.' -ForegroundColor Cyan
  exit 0
}

# ------------------------------------------------------------
# 2) Confirmação e exclusão
# ------------------------------------------------------------

Write-Host ''
$digitado = Read-Host "Digite o protocolo $Protocolo para confirmar a exclusão"
if ($digitado.Trim().ToUpperInvariant() -ne $Protocolo) {
  Write-Host 'Protocolo diferente: nada foi excluído.' -ForegroundColor Yellow
  exit 1
}

$erros = 0
foreach ($p in $plano) {
  try {
    foreach ($id in $p.Documentos) { Invoke-Dv -Metodo 'DELETE' -Caminho "$conjDocColaborador($id)" | Out-Null }
    foreach ($id in $p.Historico) { Invoke-Dv -Metodo 'DELETE' -Caminho "$conjHistorico($id)" | Out-Null }
    Invoke-Dv -Metodo 'DELETE' -Caminho "$conjColaborador($($p.Id))" | Out-Null
    Write-Host "  OK  $($p.Nome) ($($p.Documentos.Count) documento(s))" -ForegroundColor Green
  }
  catch {
    $erros++
    Write-Host "  ERRO $($p.Nome): $($_.Exception.Message)" -ForegroundColor Red
  }
}

Write-Host ''
Write-Host "Concluído: $($plano.Count - $erros) de $($plano.Count) prestador(es) excluído(s). O fornecedor não foi alterado." -ForegroundColor Cyan
Write-Host 'Arquivos no SharePoint (pasta Colaboradores do fornecedor) não são apagados pelo script.' -ForegroundColor Yellow
