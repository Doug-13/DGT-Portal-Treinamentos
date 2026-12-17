<#
.SYNOPSIS
  Exclui UM projeto do módulo Implantações (ex.: projeto de teste), pelo
  nome, do mesmo jeito que o painel exclui: exclusão LÓGICA.

.DESCRIPTION
  O painel guarda tudo em dgt_implregistro, uma linha por documento:
    • a entrada do projeto na lista: dgt_balde = '_root', dgt_colecao =
      'projetos', dgt_chave = <id do projeto>;
    • os dados do projeto (cronograma, boletins, previsto, configurações...):
      dgt_balde = <id do projeto>.

  O script marca essas linhas com dgt_excluido = true. NADA é apagado: o
  painel deixa de mostrar o projeto (na carteira, na Controladoria, no Fluxo
  de caixa e na barra de projetos), inclusive para quem está com o painel
  aberto (sincronização a cada 30 s).

  Antes de excluir, grava no diretório atual um arquivo com os IDs das linhas
  marcadas (só IDs, sem dados). Para desfazer, rode com -Restaurar e esse
  arquivo.

  NÃO mexe em: e-mails já enviados (dgt_implemail), histórico de atividades
  (dgt_impllog) e referências ao projeto em outras configurações (alocação de
  pessoas, por exemplo): o painel ignora projetos que não estão na lista.

  SEGURANÇA
    • Sem -Executar o script só SIMULA: mostra o projeto encontrado e quantas
      linhas seriam marcadas, por coleção.
    • Com -Executar ele pede para digitar o nome do projeto para confirmar.
    • Nome que não existe (ou que bate com mais de um projeto): o script para
      e lista os parecidos. Use então -ProjetoId.

  PERMISSÃO
    Quem executa precisa de Gravar em dgt_implregistro (o Administrador do
    módulo Implantações já tem).

.EXAMPLE
  # 1) Simular
  .\excluir-projeto-implantacao.ps1 -UrlAmbiente https://suaorg.crm2.dynamics.com -Projeto "PROJETO TESTE"

.EXAMPLE
  # 2) Excluir (grava excluir-projeto-<id>-<data>.txt para poder desfazer)
  .\excluir-projeto-implantacao.ps1 -UrlAmbiente https://suaorg.crm2.dynamics.com -Projeto "PROJETO TESTE" -Executar

.EXAMPLE
  # 3) Desfazer
  .\excluir-projeto-implantacao.ps1 -UrlAmbiente https://suaorg.crm2.dynamics.com -Restaurar .\excluir-projeto-<id>-<data>.txt
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [string] $Projeto,
  [string] $ProjetoId,
  [switch] $Executar,
  [string] $Restaurar,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

if (-not $Restaurar -and -not $Projeto -and -not $ProjetoId) {
  Write-Host 'Informe -Projeto "<nome do projeto>" (ou -ProjetoId), ou -Restaurar <arquivo>.' -ForegroundColor Red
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

function Set-Excluido {
  param([string] $Conjunto, [string] $Id, [bool] $Valor)
  Invoke-Dv -Metodo 'PATCH' -Caminho "$Conjunto($Id)" -Corpo @{ dgt_excluido = $Valor } | Out-Null
}

$conjunto = (Invoke-Dv -Metodo 'GET' -Caminho "EntityDefinitions(LogicalName='dgt_implregistro')?`$select=EntitySetName").EntitySetName

Write-Host ''
Write-Host "Ambiente: $UrlAmbiente" -ForegroundColor Cyan

# ------------------------------------------------------------
# Restaurar (desfazer uma exclusão feita por este script)
# ------------------------------------------------------------

if ($Restaurar) {
  if (-not (Test-Path $Restaurar)) {
    Write-Host "Arquivo não encontrado: $Restaurar" -ForegroundColor Red
    exit 1
  }
  $ids = @(Get-Content $Restaurar | Where-Object { $_ -match '^[0-9a-fA-F-]{36}$' })
  Write-Host "$($ids.Count) linha(s) a restaurar (dgt_excluido = false)." -ForegroundColor Yellow
  if (-not $Executar) {
    Write-Host 'Simulação concluída. Para restaurar de verdade, rode de novo com -Executar.' -ForegroundColor Green
    return
  }
  $falhas = 0
  foreach ($id in $ids) {
    try { Set-Excluido $conjunto $id $false } catch { $falhas++ }
  }
  Write-Host "Restauradas: $($ids.Count - $falhas). Falhas: $falhas." -ForegroundColor Green
  Write-Host 'Peça para quem está com o painel aberto recarregar a página.' -ForegroundColor Cyan
  return
}

if (-not $Executar) { Write-Host 'SIMULAÇÃO — nada será alterado.' -ForegroundColor Cyan }

# ------------------------------------------------------------
# 1) Localizar o projeto na lista (_root / projetos)
# ------------------------------------------------------------

$lista = @(Get-Todos "$conjunto`?`$select=dgt_implregistroid,dgt_chave,dgt_dados&`$filter=dgt_balde eq '_root' and dgt_colecao eq 'projetos' and dgt_excluido ne true" | ForEach-Object {
    $dados = $null
    try { $dados = $_.dgt_dados | ConvertFrom-Json } catch { }
    [pscustomobject]@{
      LinhaId   = $_.dgt_implregistroid
      Id        = $_.dgt_chave
      Nome      = if ($dados -and $dados.nome) { "$($dados.nome)" } else { '' }
      Cliente   = if ($dados -and $dados.cliente) { "$($dados.cliente)" } else { '' }
      Encerrado = [bool]($dados -and $dados.encerrado)
    }
  })

$alvo = @()
if ($ProjetoId) {
  $alvo = @($lista | Where-Object { $_.Id -eq $ProjetoId })
}
else {
  $nomeBusca = $Projeto.Trim()
  $alvo = @($lista | Where-Object { $_.Nome.Trim() -ieq $nomeBusca })
}

if ($alvo.Count -ne 1) {
  if ($alvo.Count -eq 0) {
    Write-Host "Projeto não encontrado: $(if ($ProjetoId) { $ProjetoId } else { $Projeto })" -ForegroundColor Red
  }
  else {
    Write-Host "Mais de um projeto com esse nome. Use -ProjetoId:" -ForegroundColor Red
  }
  $parecidos = @($lista | Where-Object { $Projeto -and $_.Nome -like "*$($Projeto.Trim())*" })
  if ($parecidos.Count -gt 0) {
    $parecidos | Select-Object Id, Nome, Cliente, Encerrado | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
  }
  Write-Host 'Nada foi alterado.' -ForegroundColor Red
  exit 1
}

$p = $alvo[0]

# ------------------------------------------------------------
# 2) Linhas do projeto (dgt_balde = id do projeto)
# ------------------------------------------------------------

$linhas = @(Get-Todos "$conjunto`?`$select=dgt_implregistroid,dgt_colecao&`$filter=dgt_balde eq '$($p.Id)' and dgt_excluido ne true")

Write-Host ''
Write-Host 'Projeto encontrado:' -ForegroundColor Cyan
Write-Host "  Nome:      $($p.Nome)"
Write-Host "  Cliente:   $(if ($p.Cliente) { $p.Cliente } else { '–' })"
Write-Host "  Id:        $($p.Id)"
Write-Host "  Encerrado: $(if ($p.Encerrado) { 'sim' } else { 'não' })"
Write-Host ''
Write-Host 'Linhas que serão marcadas como excluídas, por coleção:' -ForegroundColor Cyan
$linhas | Group-Object dgt_colecao | Sort-Object Name | ForEach-Object { [pscustomobject]@{ Colecao = $_.Name; Linhas = $_.Count } } |
  Format-Table -AutoSize | Out-String -Width 200 | Write-Host
Write-Host "Total: $($linhas.Count + 1) linha(s) (dados do projeto + a entrada na lista de projetos)." -ForegroundColor Yellow

if (-not $Executar) {
  Write-Host ''
  Write-Host 'Simulação concluída. Para excluir de verdade, rode de novo com -Executar.' -ForegroundColor Green
  return
}

# ------------------------------------------------------------
# 3) Confirmação: digitar o nome do projeto
# ------------------------------------------------------------

Write-Host ''
$resposta = Read-Host "Para confirmar, digite o nome do projeto ($($p.Nome))"
if ("$resposta".Trim() -ine $p.Nome.Trim()) {
  Write-Host 'O nome digitado não confere. Cancelado: nada foi alterado.' -ForegroundColor Yellow
  return
}

# ------------------------------------------------------------
# 4) Arquivo para desfazer e exclusão lógica
#    (dados primeiro; a entrada na lista por último: se algo falhar, o
#    projeto continua visível e dá para rodar de novo)
# ------------------------------------------------------------

$ids = @($linhas | ForEach-Object { $_.dgt_implregistroid }) + @($p.LinhaId)
$arquivo = Join-Path (Get-Location) ("excluir-projeto-{0}-{1}.txt" -f $p.Id, (Get-Date -Format 'yyyyMMdd-HHmmss'))
Set-Content -Path $arquivo -Value $ids -Encoding UTF8
Write-Host "IDs gravados para desfazer: $arquivo" -ForegroundColor DarkGray

$falhas = @()
$i = 0
foreach ($id in $ids) {
  $i++
  Write-Progress -Activity "Excluindo $($p.Nome)" -Status "$i de $($ids.Count)" -PercentComplete (100 * $i / [Math]::Max(1, $ids.Count))
  try {
    Set-Excluido $conjunto $id $true
  }
  catch {
    $falhas += "$id : $($_.Exception.Message)"
  }
}
Write-Progress -Activity "Excluindo $($p.Nome)" -Completed

Write-Host ''
Write-Host "Concluído: $($ids.Count - $falhas.Count) linha(s) marcada(s) como excluída(s)." -ForegroundColor Green
if ($falhas.Count -gt 0) {
  Write-Host "$($falhas.Count) falha(s):" -ForegroundColor Red
  $falhas | Select-Object -First 20 | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
  Write-Host 'Pode rodar o script de novo: ele só pega o que sobrou.' -ForegroundColor Yellow
}
Write-Host 'Quem está com o painel aberto vê a mudança em até 30 s (ou ao recarregar a página).' -ForegroundColor Cyan
Write-Host "Para desfazer: .\excluir-projeto-implantacao.ps1 -UrlAmbiente $UrlAmbiente -Restaurar `"$arquivo`" -Executar" -ForegroundColor DarkGray
