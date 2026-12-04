<#
.SYNOPSIS
  Cria no Dataverse o CONECTOR das Integrações (entradas e saídas configuráveis),
  sobre a configuração já criada por criar-integracoes-configuracao.ps1:

    dgt_integracaoconfiguracao.dgt_configuracaojson (+ atualizadas em/por)
        Regras do conector de cada integração (entradas, saídas, autenticação).
        Sem segredo: o segredo continua na coluna protegida dgt_segredo.
        Novas integrações são criadas pela tela Integrações (+ Nova integração).
    dgt_integracaoentrada   (Recebimento de integração)
        O sistema de fora grava aqui o pacote (JSON) que vira um registro
        de ambiente no portal. Processado pela Custom API
        dgt_ProcessarEntradaIntegracao (plugin ProcessarEntradaIntegracaoPlugin).
    Falhas de envio para fora (plugin IntegracaoSaidaPlugin) vão para a tabela
    que já existe dgt_erroautomacao (Erro de Automação), com fluxo "Integração <nome>".
    dgt_ProcessarEntradaIntegracao  (Custom API)
    Perfil "DGT - Integração (aplicativo)"
        Para o usuário de aplicativo do sistema de fora: só grava e lê
        recebimentos. Não vê nenhuma outra tabela do portal.
    Linha CRM-DYNAMICS em Integrações (sem segredo; regras de exemplo).

.DESCRIPTION
  Pode ser executado mais de uma vez: o que já existe é mantido (a configuração
  JSON de uma integração existente NUNCA é sobrescrita).
  Pré-requisito: criar-integracoes-configuracao.ps1 e criar-tabelas-ambientes.ps1.
  Os nomes DEVEM ser iguais aos de
    server/DGT.Treinamentos.Plugins/IntegracaoConector.cs
    services/integracoes/conectorIntegracao.ts
.EXAMPLE
  .\scripts\dataverse\criar-integracoes-conector.ps1 -UrlAmbiente https://<org>.crm2.dynamics.com -Solucao DGTPortaldeConhecimentoeTreinamentos -UrlCrm https://orgdfea9cfb.crm3.dynamics.com
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [Parameter(Mandatory = $true)] [string] $Solucao,
  # Endereço do Dynamics (CRM) usado na linha de exemplo CRM-DYNAMICS.
  [string] $UrlCrm = '',
  # Id (GUID) do aplicativo registrado no Entra ID: cria o usuário de aplicativo
  # neste ambiente com o perfil "DGT - Integração (aplicativo)". Nunca o segredo.
  [string] $ClientIdAplicativo = '',
  [string] $Token
)

$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$UrlCrm = $UrlCrm.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

# ------------------------------------------------------------
# Autenticação (interativa; nenhuma credencial é gravada)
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
  'Authorization'            = "Bearer $Token"
  'Accept'                   = 'application/json'
  'OData-MaxVersion'         = '4.0'
  'OData-Version'            = '4.0'
  'MSCRM.SolutionUniqueName' = $Solucao
}

function Invoke-Dv {
  param([string] $Metodo, [string] $Caminho, $Corpo)
  $parametros = @{
    Method      = $Metodo
    Uri         = "$Api/$Caminho"
    Headers     = $Cabecalhos
    ContentType = 'application/json; charset=utf-8'
  }
  if ($null -ne $Corpo) {
    $json = $Corpo | ConvertTo-Json -Depth 30
    $parametros.Body = [System.Text.Encoding]::UTF8.GetBytes($json)
  }
  # Metadados recém-criados demoram a aparecer: repete erros transitórios.
  for ($tentativa = 1; ; $tentativa++) {
    try { return Invoke-RestMethod @parametros }
    catch {
      $mensagem = Get-ErroDv $_
      if ($tentativa -lt 8 -and $mensagem -match '0x80071151|0x80044182|0x80040216|not found in cache|undeclared property|An unexpected error occurred|try again') {
        Start-Sleep -Seconds ([Math]::Min(10 * $tentativa, 60))
        continue
      }
      throw
    }
  }
}

function Get-ErroDv {
  param($Registro)
  $texto = $null
  if ($Registro.ErrorDetails -and $Registro.ErrorDetails.Message) {
    $texto = $Registro.ErrorDetails.Message
    try {
      $json = $texto | ConvertFrom-Json
      if ($json.error.message) { $texto = $json.error.message }
    }
    catch { }
  }
  if (-not $texto) { $texto = $Registro.Exception.Message }
  return $texto
}

function Test-Existe {
  param([string] $Caminho)
  try {
    Invoke-RestMethod -Method GET -Uri "$Api/$Caminho" -Headers $Cabecalhos | Out-Null
    return $true
  }
  catch {
    $status = $null
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    if ($status -eq 404) { return $false }
    throw
  }
}

$org = Invoke-Dv -Metodo 'GET' -Caminho 'organizations?$select=languagecode'
$Idioma = [int]$org.value[0].languagecode
Write-Host "Ambiente: $UrlAmbiente  |  Solução: $Solucao  |  Idioma base: $Idioma" -ForegroundColor Cyan

function Rotulo {
  param([string] $Texto)
  @{
    '@odata.type'   = 'Microsoft.Dynamics.CRM.Label'
    LocalizedLabels = @(
      @{ '@odata.type' = 'Microsoft.Dynamics.CRM.LocalizedLabel'; Label = $Texto; LanguageCode = $Idioma }
    )
  }
}

function New-Tabela {
  param([string] $Schema, [string] $Nome, [string] $Plural, [string] $Descricao)
  $logico = $Schema.ToLower()
  if (Test-Existe "EntityDefinitions(LogicalName='$logico')?`$select=LogicalName") {
    Write-Host "  = tabela $logico já existe"
    return
  }
  Write-Host "  + criando tabela $logico..." -ForegroundColor Green
  Invoke-Dv -Metodo 'POST' -Caminho 'EntityDefinitions' -Corpo @{
    '@odata.type'         = 'Microsoft.Dynamics.CRM.EntityMetadata'
    SchemaName            = $Schema
    DisplayName           = Rotulo $Nome
    DisplayCollectionName = Rotulo $Plural
    Description           = Rotulo $Descricao
    OwnershipType         = 'UserOwned'
    IsActivity            = $false
    HasActivities         = $false
    HasNotes              = $false
    Attributes            = @(
      @{
        '@odata.type' = 'Microsoft.Dynamics.CRM.StringAttributeMetadata'
        SchemaName    = 'dgt_Name'
        IsPrimaryName = $true
        RequiredLevel = @{ Value = 'None' }
        MaxLength     = 200
        FormatName    = @{ Value = 'Text' }
        DisplayName   = Rotulo 'Nome'
      }
    )
  } | Out-Null
  Start-Sleep -Seconds 30
}

function New-Coluna {
  param([string] $Tabela, [string] $Schema, [hashtable] $Corpo)
  $logico = $Schema.ToLower()
  if (Test-Existe "EntityDefinitions(LogicalName='$Tabela')/Attributes(LogicalName='$logico')?`$select=LogicalName") {
    Write-Host "  = $Tabela.$logico já existe"
    return
  }
  Write-Host "  + $Tabela.$logico" -ForegroundColor Green
  $Corpo.SchemaName = $Schema
  $Corpo.RequiredLevel = @{ Value = 'None' }
  Invoke-Dv -Metodo 'POST' -Caminho "EntityDefinitions(LogicalName='$Tabela')/Attributes" -Corpo $Corpo | Out-Null
}

function New-Texto {
  param([string] $Tabela, [string] $Schema, [string] $Nome, [int] $Tamanho)
  New-Coluna $Tabela $Schema @{ '@odata.type' = 'Microsoft.Dynamics.CRM.StringAttributeMetadata'; DisplayName = Rotulo $Nome; MaxLength = $Tamanho; FormatName = @{ Value = 'Text' } }
}
function New-TextoLongo {
  param([string] $Tabela, [string] $Schema, [string] $Nome, [int] $Tamanho)
  New-Coluna $Tabela $Schema @{ '@odata.type' = 'Microsoft.Dynamics.CRM.MemoAttributeMetadata'; DisplayName = Rotulo $Nome; MaxLength = $Tamanho; Format = 'TextArea' }
}
function New-Inteiro {
  param([string] $Tabela, [string] $Schema, [string] $Nome)
  New-Coluna $Tabela $Schema @{ '@odata.type' = 'Microsoft.Dynamics.CRM.IntegerAttributeMetadata'; DisplayName = Rotulo $Nome; Format = 'None'; MinValue = -2147483648; MaxValue = 2147483647 }
}
function New-DataHora {
  param([string] $Tabela, [string] $Schema, [string] $Nome)
  New-Coluna $Tabela $Schema @{ '@odata.type' = 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata'; DisplayName = Rotulo $Nome; Format = 'DateAndTime'; DateTimeBehavior = @{ Value = 'UserLocal' } }
}

function Get-Privilegio {
  param([string] $Nome)
  $r = Invoke-Dv -Metodo 'GET' -Caminho "privileges?`$select=privilegeid,name&`$filter=name eq '$Nome'"
  if ($r.value.Count -gt 0) { return $r.value[0] }
  return $null
}

# ------------------------------------------------------------
# 1) Configuração do conector na integração
# ------------------------------------------------------------

Write-Host "`n1) dgt_integracaoconfiguracao.dgt_configuracaojson" -ForegroundColor Cyan
if (-not (Test-Existe "EntityDefinitions(LogicalName='dgt_integracaoconfiguracao')?`$select=LogicalName")) {
  throw 'A tabela dgt_integracaoconfiguracao não existe. Rode antes scripts/dataverse/criar-integracoes-configuracao.ps1.'
}
New-TextoLongo 'dgt_integracaoconfiguracao' 'dgt_ConfiguracaoJson' 'Regras do conector (JSON)' 100000
New-DataHora   'dgt_integracaoconfiguracao' 'dgt_ConfiguracaoAtualizadaEm'  'Regras atualizadas em'
New-Texto      'dgt_integracaoconfiguracao' 'dgt_ConfiguracaoAtualizadaPor' 'Regras atualizadas por' 200

# ------------------------------------------------------------
# 2) Recebimentos
# ------------------------------------------------------------

Write-Host "`n2) Tabela dgt_integracaoentrada (Recebimento de integração)" -ForegroundColor Cyan
New-Tabela 'dgt_IntegracaoEntrada' 'Recebimento de integração' 'Recebimentos de integração' 'Pacote enviado por um sistema externo para virar um registro de ambiente no portal. Nunca apagado: o histórico fica aqui.'
$E = 'dgt_integracaoentrada'
New-Texto      $E 'dgt_Integracao'      'Integração' 100
New-Texto      $E 'dgt_Rota'            'Entrada (rota)' 100
New-Texto      $E 'dgt_IdExterno'       'Identificador no sistema de origem' 200
New-TextoLongo $E 'dgt_PayloadJson'     'Dados recebidos (JSON)' 100000
New-Texto      $E 'dgt_Situacao'        'Situação' 20
New-TextoLongo $E 'dgt_Mensagem'        'Mensagem' 4000
New-Texto      $E 'dgt_RegistroId'      'Registro criado (id)' 50
New-Texto      $E 'dgt_RegistroCodigo'  'Registro criado (código)' 50
New-Texto      $E 'dgt_AmbienteChave'   'Ambiente do registro' 100
New-Inteiro    $E 'dgt_Tentativas'      'Tentativas'
New-DataHora   $E 'dgt_ReservadoEm'     'Reservado em'
New-DataHora   $E 'dgt_ProcessadoEm'    'Processado em'

Write-Host "`n   Publicando..." -ForegroundColor Cyan
Invoke-Dv -Metodo 'POST' -Caminho 'PublishXml' -Corpo @{
  ParameterXml = '<importexportxml><entities><entity>dgt_integracaoconfiguracao</entity><entity>dgt_integracaoentrada</entity></entities></importexportxml>'
} | Out-Null

# ------------------------------------------------------------
# 4) Custom API dgt_ProcessarEntradaIntegracao
# ------------------------------------------------------------

Write-Host "`n4) Custom API dgt_ProcessarEntradaIntegracao" -ForegroundColor Cyan
$consulta = Invoke-Dv -Metodo 'GET' -Caminho "customapis?`$select=customapiid&`$filter=uniquename eq 'dgt_ProcessarEntradaIntegracao'"
if ($consulta.value.Count -gt 0) {
  Write-Host '  = Custom API já existe'
}
else {
  Write-Host '  + criando Custom API...' -ForegroundColor Green
  Invoke-Dv -Metodo 'POST' -Caminho 'customapis' -Corpo @{
    uniquename                      = 'dgt_ProcessarEntradaIntegracao'
    name                            = 'dgt_ProcessarEntradaIntegracao'
    displayname                     = 'Processar recebimento de integração'
    description                     = 'Reserva os recebimentos pendentes para os ambientes liberados ao usuário e registra o resultado (plugin ProcessarEntradaIntegracaoPlugin). Roda como SYSTEM: o navegador nunca lê a configuração da integração.'
    bindingtype                     = 0
    isfunction                      = $false
    isprivate                       = $false
    allowedcustomprocessingsteptype = 2
    CustomAPIRequestParameters      = @(
      @{ uniquename = 'PayloadJson'; name = 'PayloadJson'; displayname = 'PayloadJson'; description = 'Ação e dados (JSON).'; type = 10; isoptional = $false }
    )
    CustomAPIResponseProperties     = @(
      @{ uniquename = 'ResultadoJson'; name = 'ResultadoJson'; displayname = 'ResultadoJson'; description = 'Resultado (JSON).'; type = 10 }
    )
  } | Out-Null
}

# ------------------------------------------------------------
# 5) Perfil do usuário de aplicativo (sistema de fora)
# ------------------------------------------------------------

Write-Host "`n5) Perfil 'DGT - Integração (aplicativo)'" -ForegroundColor Cyan
$raiz = (Invoke-Dv -Metodo 'GET' -Caminho 'businessunits?$select=businessunitid&$filter=_parentbusinessunitid_value eq null').value[0].businessunitid
$perfil = (Invoke-Dv -Metodo 'GET' -Caminho "roles?`$select=roleid&`$filter=name eq 'DGT - Integração (aplicativo)' and _businessunitid_value eq $raiz").value
if ($perfil.Count -gt 0) {
  $perfilId = $perfil[0].roleid
  Write-Host '  = perfil já existe'
}
else {
  Invoke-Dv -Metodo 'POST' -Caminho 'roles' -Corpo @{ name = 'DGT - Integração (aplicativo)'; 'businessunitid@odata.bind' = "/businessunits($raiz)" } | Out-Null
  $perfilId = (Invoke-Dv -Metodo 'GET' -Caminho "roles?`$select=roleid&`$filter=name eq 'DGT - Integração (aplicativo)' and _businessunitid_value eq $raiz").value[0].roleid
  Write-Host '  + perfil criado' -ForegroundColor Green
}
$privs = @()
foreach ($nome in 'prvCreatedgt_integracaoentrada', 'prvReaddgt_integracaoentrada', 'prvWritedgt_integracaoentrada') {
  $p = Get-Privilegio $nome
  if ($p) { $privs += @{ Depth = 'Global'; PrivilegeId = $p.privilegeid; BusinessUnitId = $raiz } }
  else { Write-Host "  ! privilégio $nome ainda não apareceu: rode o script de novo em alguns minutos" -ForegroundColor Yellow }
}
if ($privs.Count -gt 0) {
  Invoke-Dv -Metodo 'POST' -Caminho "roles($perfilId)/Microsoft.Dynamics.CRM.AddPrivilegesRole" -Corpo @{ Privileges = $privs } | Out-Null
  Write-Host '  + Criar, Ler e Gravar em Recebimento de integração (Organização)' -ForegroundColor Green
}

if ($ClientIdAplicativo) {
  if ($ClientIdAplicativo -notmatch '^[0-9a-fA-F-]{36}$') { throw 'ClientIdAplicativo: informe o id do aplicativo (GUID), nunca o segredo.' }
  $usuario = (Invoke-Dv -Metodo 'GET' -Caminho "systemusers?`$select=systemuserid&`$filter=applicationid eq $ClientIdAplicativo").value
  if ($usuario.Count -gt 0) {
    $usuarioId = $usuario[0].systemuserid
    Write-Host '  = usuário de aplicativo já existe'
  }
  else {
    Invoke-Dv -Metodo 'POST' -Caminho 'systemusers' -Corpo @{ applicationid = $ClientIdAplicativo; 'businessunitid@odata.bind' = "/businessunits($raiz)" } | Out-Null
    $usuarioId = (Invoke-Dv -Metodo 'GET' -Caminho "systemusers?`$select=systemuserid&`$filter=applicationid eq $ClientIdAplicativo").value[0].systemuserid
    Write-Host '  + usuário de aplicativo criado' -ForegroundColor Green
  }
  try {
    Invoke-Dv -Metodo 'POST' -Caminho "systemusers($usuarioId)/systemuserroles_association/`$ref" -Corpo @{ '@odata.id' = "$Api/roles($perfilId)" } | Out-Null
  }
  catch { }
  $basico = (Invoke-Dv -Metodo 'GET' -Caminho "roles?`$select=roleid&`$filter=(name eq 'Basic User' or name eq 'Usuário Básico') and _businessunitid_value eq $raiz").value
  foreach ($r in $basico) {
    try { Invoke-Dv -Metodo 'POST' -Caminho "systemusers($usuarioId)/systemuserroles_association/`$ref" -Corpo @{ '@odata.id' = "$Api/roles($($r.roleid))" } | Out-Null } catch { }
  }
  Write-Host '  + perfis "DGT - Integração (aplicativo)" e Usuário Básico atribuídos ao aplicativo' -ForegroundColor Green
}

# ------------------------------------------------------------
# 6) Linha CRM-DYNAMICS (sem segredo)
# ------------------------------------------------------------

Write-Host "`n6) Integração CRM-DYNAMICS" -ForegroundColor Cyan
$conjunto = (Invoke-Dv -Metodo 'GET' -Caminho "EntityDefinitions(LogicalName='dgt_integracaoconfiguracao')?`$select=EntitySetName").EntitySetName
$existente = Invoke-Dv -Metodo 'GET' -Caminho "$($conjunto)?`$select=dgt_integracaoconfiguracaoid&`$filter=dgt_name eq 'CRM-DYNAMICS'"
if ($existente.value.Count -gt 0) {
  Write-Host '  = CRM-DYNAMICS já existe (configuração mantida)'
}
else {
  $exemplo = [ordered]@{
    autenticacao = [ordered]@{ tipo = 'entraId'; tenantId = '<id do locatário (tenant)>'; clientId = '<id do aplicativo registrado>'; recurso = $UrlCrm }
    linkPortal   = '<endereço da página do portal no SharePoint>'
    entradas     = @(
      [ordered]@{
        chave         = 'proposta-tecnica'
        ambiente      = '<chave do ambiente Proposta Técnica>'
        area          = '<sigla da área>'
        titulo        = '{oportunidade} — {cliente}'
        descricao     = 'Aberta pelo CRM (oportunidade {numeroCrm}).'
        solicitante   = [ordered]@{ campoEmail = 'executivoEmail'; padrao = '' }
        camposUsuario = @('executivoVendas')
        campos        = [ordered]@{ '*' = '*' }
        duplicado     = 'ignorar'
      }
    )
    saidas       = @(
      [ordered]@{
        chave    = 'situacao-proposta'
        ambiente = '<chave do ambiente Proposta Técnica>'
        eventos  = @('inicio', 'etapa', 'concluido', 'cancelado')
        metodo   = 'PATCH'
        url      = '{url}/api/data/v9.2/opportunities({campo:idOportunidadeCrm})'
        corpo    = [ordered]@{
          dgt_portalregistroid   = '{registroId}'
          dgt_portalcodigo       = '{codigo}'
          dgt_portalsituacao     = '{situacao}'
          dgt_portaletapa        = '{etapaAtual}'
          dgt_portallink         = '{link}'
          dgt_portalatualizadoem = '{agora}'
        }
      }
    )
  }
  Invoke-Dv -Metodo 'POST' -Caminho $conjunto -Corpo @{
    dgt_name              = 'CRM-DYNAMICS'
    dgt_descricao         = 'Dynamics 365 (CRM comercial): recebe oportunidades na etapa Diagnóstico técnico e devolve a situação da Proposta Técnica.'
    dgt_url               = $UrlCrm
    dgt_ambiente          = 'Produção'
    dgt_configuracaojson  = ($exemplo | ConvertTo-Json -Depth 20)
  } | Out-Null
  Write-Host '  + CRM-DYNAMICS criada (complete as regras e o segredo no portal: Integrações)' -ForegroundColor Green
}

Write-Host "`nConcluído." -ForegroundColor Green
Write-Host 'Próximos passos:' -ForegroundColor Green
Write-Host '  1. Plugins (Implantar-Plugins.ps1 ou Plugin Registration Tool), depois de compilar a DLL nova:'
Write-Host '       ProcessarEntradaIntegracaoPlugin: Message dgt_ProcessarEntradaIntegracao, PostOperation, Synchronous.'
Write-Host '       IntegracaoSaidaPlugin: Update de dgt_ambienteregistro, atributos dgt_etapaatual e dgt_situacao,'
Write-Host '         PostOperation, Asynchronous, Pre Image "Pre" (dgt_etapaatual, dgt_situacao) e Post Image "Post" (todas as colunas).'
Write-Host '  2. Administradores: Ler e Gravar em Recebimento de integração (Organização) e Ler em Erro de Automação, para acompanhar e reprocessar.'
Write-Host '  3. Usuário de aplicativo do sistema de fora: perfil "DGT - Integração (aplicativo)".'
Write-Host '  4. GerenciarIntegracaoPlugin: atualize a DLL (ações criar, salvarConfiguracao, desativar/reativar e verificar com teste do Entra ID).'
Write-Host '  5. Portal: menu do usuário › Integrações › CRM-DYNAMICS › Regras do conector e Segredo. Outras integrações: + Nova integração.'
