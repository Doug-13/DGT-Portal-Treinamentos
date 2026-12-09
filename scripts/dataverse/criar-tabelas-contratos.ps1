<#
.SYNOPSIS
  Cria no Dataverse as tabelas do módulo Contratos (fase 1):
    dgt_contrato               Espelho do contrato de cobrança do CIGAM
                               (chave alternativa dgt_chave_contrato em
                               dgt_name = código do contrato) + estado no
                               portal (esfera manual, aviso D-70)
    dgt_contratooportunidade   Uma linha por tentativa de oportunidade no
                               CRM (lookup dgt_contrato)
    dgt_contratosincronizacao  Uma linha por execução da sincronização
                               (padrão de dgt_cigamsincronizacao)

.DESCRIPTION
  Pode ser executado mais de uma vez: o que já existe é mantido e só o
  que falta é criado. Tudo é criado dentro da solução informada.

  Os nomes DEVEM ser iguais aos de
  src/webparts/portalTreinamentosWebPart/services/contratos/esquemaContratos.ts

  Situação, esfera e CRM são TEXTO (sem colunas de Escolha), como no
  restante do portal:
    dgt_esfera        Público | Privado | Sem esfera
    dgt_esferamanual  (vazio) | Público | Privado
    dgt_crm           Dynamics | RD Station
    dgt_situacao      oportunidade: Enviada | Criada | Erro
                      sincronização: Pendente | Em andamento | Concluída | Erro

  Chave alternativa dgt_chave_contrato sobre dgt_name (Texto 20). O código
  do contrato tem "/", "." e espaço (ex.: 039/2020, 01.2021, LOC FRT):
  o plugin da fase 2 faz upsert pelo SDK (KeyAttributeCollection), nunca
  por URL. A criação do índice da chave é assíncrona no Dataverse (alguns
  minutos; acompanhe em Tabelas > Contrato > Chaves).

  Nada é apagado: contrato que sai do CIGAM ativo fica com
  dgt_ativocigam = false; oportunidades e sincronizações só recebem
  linhas novas. A fila de e-mails (dgt_implemail) não muda: o aviso D-70
  usa dgt_tipo = contratoVencimento e dgt_motivo (200 caracteres) =
  contrato-venc:<código>:<aaaa-mm-dd>.

.EXAMPLE
  .\scripts\dataverse\criar-tabelas-contratos.ps1 -UrlAmbiente https://<org>.crm2.dynamics.com -Solucao NOME_EXCLUSIVO
#>

param(
  [Parameter(Mandatory = $true)] [string] $UrlAmbiente,
  [Parameter(Mandatory = $true)] [string] $Solucao,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

# ------------------------------------------------------------
# Autenticação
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
  'Authorization'              = "Bearer $Token"
  'Accept'                     = 'application/json'
  'OData-MaxVersion'           = '4.0'
  'OData-Version'              = '4.0'
  'MSCRM.SolutionUniqueName'   = $Solucao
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

  Invoke-RestMethod @parametros
}

function Test-Existe {
  param([string] $Caminho)
  try {
    Invoke-Dv -Metodo 'GET' -Caminho $Caminho | Out-Null
    return $true
  }
  catch {
    $status = $null
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    if ($status -eq 404) { return $false }
    throw
  }
}

# ------------------------------------------------------------
# Idioma base do ambiente (os rótulos precisam dele)
# ------------------------------------------------------------

$org = Invoke-Dv -Metodo 'GET' -Caminho 'organizations?$select=languagecode'
$Idioma = [int]$org.value[0].languagecode
Write-Host "Ambiente: $UrlAmbiente  |  Solução: $Solucao  |  Idioma base: $Idioma" -ForegroundColor Cyan

function Rotulo {
  param([string] $Texto)
  @{
    '@odata.type'   = 'Microsoft.Dynamics.CRM.Label'
    LocalizedLabels = @(
      @{
        '@odata.type' = 'Microsoft.Dynamics.CRM.LocalizedLabel'
        Label         = $Texto
        LanguageCode  = $Idioma
      }
    )
  }
}

# ------------------------------------------------------------
# Criadores
# ------------------------------------------------------------

# Tabela com a coluna principal dgt_Name (tamanho e rótulo informados).
function New-Tabela {
  param([string] $Schema, [string] $Nome, [string] $Plural, [string] $Descricao, [string] $RotuloNome = 'Nome', [int] $TamanhoNome = 200)

  $logico = $Schema.ToLower()

  if (Test-Existe "EntityDefinitions(LogicalName='$logico')?`$select=LogicalName") {
    Write-Host "  = tabela $logico já existe"
    return
  }

  Write-Host "  + criando tabela $logico..." -ForegroundColor Green

  Invoke-Dv -Metodo 'POST' -Caminho 'EntityDefinitions' -Corpo @{
    '@odata.type'          = 'Microsoft.Dynamics.CRM.EntityMetadata'
    SchemaName             = $Schema
    DisplayName            = Rotulo $Nome
    DisplayCollectionName  = Rotulo $Plural
    Description            = Rotulo $Descricao
    OwnershipType          = 'UserOwned'
    IsActivity             = $false
    HasActivities          = $false
    HasNotes               = $false
    Attributes             = @(
      @{
        '@odata.type'  = 'Microsoft.Dynamics.CRM.StringAttributeMetadata'
        SchemaName     = 'dgt_Name'
        IsPrimaryName  = $true
        RequiredLevel  = @{ Value = 'None' }
        MaxLength      = $TamanhoNome
        FormatName     = @{ Value = 'Text' }
        DisplayName    = Rotulo $RotuloNome
      }
    )
  } | Out-Null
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
  New-Coluna $Tabela $Schema @{
    '@odata.type' = 'Microsoft.Dynamics.CRM.StringAttributeMetadata'
    DisplayName   = Rotulo $Nome
    MaxLength     = $Tamanho
    FormatName    = @{ Value = 'Text' }
  }
}

function New-TextoLongo {
  param([string] $Tabela, [string] $Schema, [string] $Nome, [int] $Tamanho)
  New-Coluna $Tabela $Schema @{
    '@odata.type' = 'Microsoft.Dynamics.CRM.MemoAttributeMetadata'
    DisplayName   = Rotulo $Nome
    MaxLength     = $Tamanho
    Format        = 'TextArea'
  }
}

function New-Inteiro {
  param([string] $Tabela, [string] $Schema, [string] $Nome)
  New-Coluna $Tabela $Schema @{
    '@odata.type' = 'Microsoft.Dynamics.CRM.IntegerAttributeMetadata'
    DisplayName   = Rotulo $Nome
    Format        = 'None'
    MinValue      = -2147483648
    MaxValue      = 2147483647
  }
}

function New-SimNao {
  param([string] $Tabela, [string] $Schema, [string] $Nome, [bool] $Padrao = $false)
  New-Coluna $Tabela $Schema @{
    '@odata.type' = 'Microsoft.Dynamics.CRM.BooleanAttributeMetadata'
    DisplayName   = Rotulo $Nome
    DefaultValue  = $Padrao
    OptionSet     = @{
      '@odata.type'  = 'Microsoft.Dynamics.CRM.BooleanOptionSetMetadata'
      OptionSetType  = 'Boolean'
      TrueOption     = @{ Value = 1; Label = Rotulo 'Sim' }
      FalseOption    = @{ Value = 0; Label = Rotulo 'Não' }
    }
  }
}

function New-DataHora {
  param([string] $Tabela, [string] $Schema, [string] $Nome)
  New-Coluna $Tabela $Schema @{
    '@odata.type'    = 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata'
    DisplayName      = Rotulo $Nome
    Format           = 'DateAndTime'
    DateTimeBehavior = @{ Value = 'UserLocal' }
  }
}

# Decimal (18,2): valor da parcela, sem depender de moeda.
function New-Decimal {
  param([string] $Tabela, [string] $Schema, [string] $Nome)
  New-Coluna $Tabela $Schema @{
    '@odata.type' = 'Microsoft.Dynamics.CRM.DecimalAttributeMetadata'
    DisplayName   = Rotulo $Nome
    Precision     = 2
    MinValue      = 0
    MaxValue      = 100000000000
  }
}

# Data sem hora (não muda com o fuso do usuário)
function New-SomenteData {
  param([string] $Tabela, [string] $Schema, [string] $Nome)
  New-Coluna $Tabela $Schema @{
    '@odata.type'    = 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata'
    DisplayName      = Rotulo $Nome
    Format           = 'DateOnly'
    DateTimeBehavior = @{ Value = 'DateOnly' }
  }
}

# Lookup (relacionamento 1:N) para outra tabela
function New-Lookup {
  param([string] $Tabela, [string] $Schema, [string] $Nome, [string] $Referenciada, [string] $Relacionamento)

  $logico = $Schema.ToLower()

  if (Test-Existe "EntityDefinitions(LogicalName='$Tabela')/Attributes(LogicalName='$logico')?`$select=LogicalName") {
    Write-Host "  = $Tabela.$logico já existe"
    return
  }

  Write-Host "  + $Tabela.$logico (lookup → $Referenciada)" -ForegroundColor Green

  Invoke-Dv -Metodo 'POST' -Caminho 'RelationshipDefinitions' -Corpo @{
    '@odata.type'        = 'Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata'
    SchemaName           = $Relacionamento
    ReferencedEntity     = $Referenciada
    ReferencingEntity    = $Tabela
    CascadeConfiguration = @{
      Assign   = 'NoCascade'
      Delete   = 'RemoveLink'
      Merge    = 'NoCascade'
      Reparent = 'NoCascade'
      Share    = 'NoCascade'
      Unshare  = 'NoCascade'
    }
    Lookup               = @{
      '@odata.type' = 'Microsoft.Dynamics.CRM.LookupAttributeMetadata'
      SchemaName    = $Schema
      DisplayName   = Rotulo $Nome
      RequiredLevel = @{ Value = 'None' }
    }
  } | Out-Null
}

# Chave alternativa (mesmo padrão de criar-tabelas-implantacoes.ps1)
function New-ChaveAlternativa {
  param([string] $Tabela, [string] $Schema, [string] $Nome, [string[]] $Colunas)

  $logico = $Schema.ToLower()

  if (Test-Existe "EntityDefinitions(LogicalName='$Tabela')/Keys(LogicalName='$logico')?`$select=LogicalName") {
    Write-Host "  = chave $Tabela.$logico já existe"
    return
  }

  Write-Host "  + chave alternativa $Tabela.$logico" -ForegroundColor Green

  Invoke-Dv -Metodo 'POST' -Caminho "EntityDefinitions(LogicalName='$Tabela')/Keys" -Corpo @{
    SchemaName    = $Schema
    DisplayName   = Rotulo $Nome
    KeyAttributes = $Colunas
  } | Out-Null
}

# ------------------------------------------------------------
# 1) Tabelas
# ------------------------------------------------------------

Write-Host "`n1) Tabelas" -ForegroundColor Cyan

New-Tabela 'dgt_Contrato' 'Contrato' 'Contratos' 'Contrato de cobrança do CIGAM (natureza C, situação A), sincronizado pelo plugin SincronizarContratosCigamPlugin. Estado no portal: esfera manual e aviso D-70.' 'Contrato (código no CIGAM)' 20
New-Tabela 'dgt_ContratoOportunidade' 'Oportunidade de contrato' 'Oportunidades de contrato' 'Oportunidade de renovação criada no CRM (Dynamics ou RD Station) a partir de um contrato: uma linha por tentativa.'
New-Tabela 'dgt_ContratoSincronizacao' 'Sincronização de contratos' 'Sincronizações de contratos' 'Execução da sincronização CIGAM → portal (criada pelo fluxo agendado ou pelo botão Sincronizar agora; processada pelo plugin).'

# ------------------------------------------------------------
# 2) Colunas de dgt_contrato
# ------------------------------------------------------------

Write-Host "`n2) Colunas de dgt_contrato (dgt_name = código do contrato, Texto 20)" -ForegroundColor Cyan
$T = 'dgt_contrato'
New-Texto       $T 'dgt_Descricao'            'Descrição' 60
New-Texto       $T 'dgt_Unidade'              'Unidade de negócio' 3
New-Texto       $T 'dgt_Solucao'              'Solução' 100
New-Texto       $T 'dgt_Projeto'              'Projeto' 100
New-Texto       $T 'dgt_ContratanteCodigo'    'Contratante (código)' 6
New-Texto       $T 'dgt_ContratanteNome'      'Contratante' 100
New-Texto       $T 'dgt_Municipio'            'Município' 100
New-Texto       $T 'dgt_Uf'                   'UF' 2
New-Texto       $T 'dgt_TipoEmpresaCigam'     'Tipo de empresa (CIGAM)' 2
New-Texto       $T 'dgt_Objeto'               'Objeto do contrato (CIGAM)' 10
New-Texto       $T 'dgt_EsferaManual'         'Esfera definida no portal (Público, Privado)' 20
New-Texto       $T 'dgt_EsferaManualPor'      'Esfera definida por' 200
New-DataHora    $T 'dgt_EsferaManualEm'       'Esfera definida em'
New-Texto       $T 'dgt_Esfera'               'Esfera (Público, Privado, Sem esfera)' 20
New-SomenteData $T 'dgt_DataInicio'           'Data de início'
New-SomenteData $T 'dgt_DataTermino'          'Data de término'
New-SimNao      $T 'dgt_PrazoIndeterminado'   'Prazo indeterminado'
New-SimNao      $T 'dgt_RenovacaoAutomatica'  'Renovação automática'
New-Decimal     $T 'dgt_ValorParcela'         'Valor da parcela'
New-Texto       $T 'dgt_Observacao'           'Observação' 2000
New-SimNao      $T 'dgt_AtivoCigam'           'Ativo no CIGAM' $true
New-DataHora    $T 'dgt_SincronizadoEm'       'Sincronizado em'
New-DataHora    $T 'dgt_AvisoEm'              'Aviso D-70 gravado em'
New-SomenteData $T 'dgt_AvisoTermino'         'Término que gerou o aviso'

Write-Host "`n2b) Chave alternativa (upsert pelo código do contrato)" -ForegroundColor Cyan
New-ChaveAlternativa 'dgt_contrato' 'dgt_chave_contrato' 'Código do contrato' @('dgt_name')

# ------------------------------------------------------------
# 3) Colunas de dgt_contratooportunidade
# ------------------------------------------------------------

Write-Host "`n3) Colunas de dgt_contratooportunidade (dgt_name = nome da oportunidade)" -ForegroundColor Cyan
$T = 'dgt_contratooportunidade'
New-Lookup      $T 'dgt_Contrato'             'Contrato' 'dgt_contrato' 'dgt_contrato_dgt_contratooportunidade'
New-Texto       $T 'dgt_Crm'                  'CRM (Dynamics, RD Station)' 20
New-SomenteData $T 'dgt_Termino'              'Término do contrato no pedido'
New-Texto       $T 'dgt_Situacao'             'Situação (Enviada, Criada, Erro)' 20
New-Texto       $T 'dgt_IdExterno'            'Id da oportunidade no CRM' 100
New-Texto       $T 'dgt_LinkExterno'          'Link da oportunidade no CRM' 500
New-Texto       $T 'dgt_Http'                 'Status HTTP do CRM' 20
New-Texto       $T 'dgt_Mensagem'             'Mensagem do CRM' 2000
New-Texto       $T 'dgt_Justificativa'        'Justificativa (nova oportunidade no mesmo término)' 2000
New-SimNao      $T 'dgt_Reenvio'              'Reenvio'
New-Texto       $T 'dgt_SolicitadoPor'        'Solicitado por' 200

# ------------------------------------------------------------
# 4) Colunas de dgt_contratosincronizacao
# ------------------------------------------------------------

Write-Host "`n4) Colunas de dgt_contratosincronizacao" -ForegroundColor Cyan
$T = 'dgt_contratosincronizacao'
New-Texto       $T 'dgt_Situacao'             'Situação (Pendente, Em andamento, Concluída, Erro)' 20
New-Texto       $T 'dgt_SolicitadoPor'        'Solicitado por' 200
New-DataHora    $T 'dgt_Inicio'               'Início'
New-DataHora    $T 'dgt_Fim'                  'Fim'
New-Inteiro     $T 'dgt_Lidos'                'Contratos lidos'
New-Inteiro     $T 'dgt_Criados'              'Contratos criados'
New-Inteiro     $T 'dgt_Atualizados'          'Contratos atualizados'
New-Inteiro     $T 'dgt_Desativados'          'Contratos desativados'
New-TextoLongo  $T 'dgt_Erro'                 'Resumo do erro' 4000

# ------------------------------------------------------------
# 5) Publicação
# ------------------------------------------------------------

Write-Host "`n5) Publicando..." -ForegroundColor Cyan

Invoke-Dv -Metodo 'POST' -Caminho 'PublishXml' -Corpo @{
  ParameterXml = '<importexportxml><entities><entity>dgt_contrato</entity><entity>dgt_contratooportunidade</entity><entity>dgt_contratosincronizacao</entity></entities></importexportxml>'
} | Out-Null

Write-Host "`nConcluído." -ForegroundColor Green
Write-Host 'Próximos passos:' -ForegroundColor Green
Write-Host '  1. Chave alternativa dgt_chave_contrato: o índice é criado em segundo plano.'
Write-Host '     Confira em Tabelas > Contrato > Chaves (Status = Ativo) antes de registrar o plugin da fase 2.'
Write-Host '  2. Funções de segurança (as permissões do módulo são controladas no portal):'
Write-Host '       dgt_contrato              -> Ler para quem tem o módulo; Gravar para o administrador do módulo'
Write-Host '                                    (a tela só grava dgt_esferamanual, dgt_esfera e quem/quando classificou).'
Write-Host '       dgt_contratooportunidade  -> Criar e Ler para quem pode criar oportunidade.'
Write-Host '       dgt_contratosincronizacao -> Ler para quem tem o módulo; Criar para o administrador do módulo.'
Write-Host '       Conta de automação (plugin e fluxos) grava tudo. NÃO conceda Excluir.'
Write-Host '  3. Portal: libere o módulo "Contratos" em Usuários e acessos (e "Administrador do módulo" para quem classifica).'
Write-Host '  4. Fluxos agendados e fila de e-mails: docs/contratos.md.'
