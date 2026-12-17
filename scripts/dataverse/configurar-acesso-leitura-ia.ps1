<#
.SYNOPSIS
  Configura no Dataverse o acesso SOMENTE LEITURA da extensão "Portal DGT
  (somente leitura)" (agente de IA do Claude Desktop):

    1. Função de segurança "Portal DGT - Leitura IA" na unidade de negócios raiz
       (cria se não existir; usa a existente se já foi criada pela tela).
    2. Privilégio Ler, nível Organização, nas tabelas liberadas para o agente.
    3. (opcional, -IncluirMetadados) Ler em Entidade, Atributo, Conjunto de
       opções e Relacionamento, para a extensão ler os rótulos de status ao vivo.
    4. (opcional, -ClientId) Usuário de aplicativo ligado ao App Registration,
       com SÓ essa função.

  No fim, confere a função: se houver qualquer privilégio que não seja de
  leitura, avisa. Com -RemoverNaoLeitura, remove esses privilégios DESTA
  função (as funções novas criadas pela tela já vêm com privilégios padrão
  de fluxos, processos, SharePoint e preferências de tela).

.DESCRIPTION
  Pode ser executado mais de uma vez: o que já existe é mantido.
  Use -Simular para ver o que seria feito sem gravar nada.

  Autenticação: a SUA conta (Connect-AzAccount), como os outros scripts de
  scripts/dataverse. Nenhuma credencial fica no script. Quem roda precisa
  poder editar funções de segurança (Administrador do Sistema ou
  Personalizador do Sistema) e, para -ClientId, criar usuários de
  aplicativo (Administrador do Sistema).

  Este script NÃO mexe em perfis de segurança de coluna: o usuário de
  aplicativo deve continuar FORA dos perfis de CNPJ, quadro societário e
  dados bancários.

.EXAMPLE
  # 1) Ver o que seria feito
  .\configurar-acesso-leitura-ia.ps1 -Simular

  # 2) Aplicar na função
  .\configurar-acesso-leitura-ia.ps1 -IncluirMetadados

  # 3) Tirar da função tudo que não for leitura (veja antes com -Simular)
  .\configurar-acesso-leitura-ia.ps1 -RemoverNaoLeitura -Simular
  .\configurar-acesso-leitura-ia.ps1 -RemoverNaoLeitura

  # 4) Aplicar e já criar/ligar o usuário de aplicativo
  .\configurar-acesso-leitura-ia.ps1 -IncluirMetadados -ClientId 00000000-0000-0000-0000-000000000000
#>

param(
  [string] $UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
  [string] $NomeFuncao  = 'Portal DGT - Leitura IA',
  [string] $ClientId,
  [switch] $IncluirMetadados,
  [switch] $RemoverNaoLeitura,
  [switch] $Simular,
  [string] $Token
)

$ErrorActionPreference = 'Stop'

$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"

# ------------------------------------------------------------
# Tabelas liberadas (mesma lista do catálogo da extensão)
# ------------------------------------------------------------

$Tabelas = @(
  # Implantações (só a de registros; NÃO dgt_implemail nem dgt_impllog)
  'dgt_implregistro',
  # Fornecedores
  'dgt_fornecedor', 'dgt_fornecedordocumento', 'dgt_tipodocumentofornecedor',
  'dgt_fornecedorconsulta', 'dgt_fornecedorhistorico',
  'dgt_fornecedorcontrato', 'dgt_fornecedorhomologacao',
  # Contratos
  'dgt_contrato', 'dgt_contratooportunidade', 'dgt_contratosincronizacao',
  # Kits e fabricantes
  'dgt_kitkit', 'dgt_kititem', 'dgt_kitcomposicao', 'dgt_cigamsincronizacao',
  'dgt_fabricante', 'dgt_certificacaofabricante', 'dgt_declaracaofabricante',
  # Cálculo de HH
  'dgt_hhcalculo',
  # Comercial / B.O.M.
  'dgt_bom_demanda', 'dgt_bom_bom', 'dgt_bom_analise', 'dgt_bom_analisenota',
  'dgt_bom_criterio', 'dgt_bom_demandaresponsavel', 'dgt_bom_ro', 'dgt_bom_rovalidade',
  # Licitações
  'dgt_licitacaoacompanhamento', 'dgt_licitacaoparecer',
  'dgt_licitacaoanaliseia', 'dgt_licitacaoalteracao',
  # Orçamento
  'dgt_orcamentoplanilha', 'dgt_orcamentolinha', 'dgt_orcamentoevento',
  'dgt_orcamentoalteracao', 'dgt_orcamentoplanoajuste',
  # Processos e documentos
  'dgt_processonegocio', 'dgt_documento', 'dgt_documentorevisao',
  'dgt_fluxo', 'dgt_tarefafluxo', 'dgt_desenhoprocesso',
  # Treinamentos
  'dgt_treinamento', 'dgt_trilha', 'dgt_usuariotreinamento', 'dgt_usuariotrilha',
  'dgt_certificado', 'dgt_certificadoexterno', 'dgt_avaliacao', 'dgt_tentativa',
  # Estrutura organizacional
  'dgt_area', 'dgt_setor', 'dgt_funcao', 'dgt_usuario', 'dgt_usuarioarea'
)

$PrivilegiosMetadados = @('prvReadEntity', 'prvReadAttribute', 'prvReadOptionSet', 'prvReadRelationship')

# ------------------------------------------------------------
# Autenticação (sua conta; nada gravado em disco)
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
    $json = $Corpo | ConvertTo-Json -Depth 10
    $parametros.Body = [System.Text.Encoding]::UTF8.GetBytes($json)
  }

  Invoke-RestMethod @parametros
}

function Write-Simulado {
  param([string] $Texto)
  Write-Host "  [simulação] $Texto" -ForegroundColor DarkYellow
}

if ($Simular) {
  Write-Host "`nMODO SIMULAÇÃO: nada será gravado." -ForegroundColor Yellow
}

# ------------------------------------------------------------
# 1) Unidade de negócios raiz e função de segurança
# ------------------------------------------------------------

Write-Host "`n1) Função de segurança" -ForegroundColor Cyan

$raiz = (Invoke-Dv 'GET' 'businessunits?$select=businessunitid,name&$filter=_parentbusinessunitid_value eq null').value[0]
if (-not $raiz) { throw 'Unidade de negócios raiz não encontrada.' }
Write-Host "  Unidade raiz: $($raiz.name)"

$nomeFiltro = $NomeFuncao.Replace("'", "''")
$caminhoFuncao = "roles?`$select=roleid,name&`$filter=name eq '$nomeFiltro' and _businessunitid_value eq $($raiz.businessunitid)"
$funcao = (Invoke-Dv 'GET' $caminhoFuncao).value | Select-Object -First 1

if ($funcao) {
  Write-Host "  = função '$NomeFuncao' já existe ($($funcao.roleid))"
}
elseif ($Simular) {
  Write-Simulado "criaria a função '$NomeFuncao' na unidade raiz"
}
else {
  Write-Host "  + criando a função '$NomeFuncao'..." -ForegroundColor Green
  Invoke-Dv 'POST' 'roles' @{
    'name'                     = $NomeFuncao
    'businessunitid@odata.bind' = "/businessunits($($raiz.businessunitid))"
  } | Out-Null
  $funcao = (Invoke-Dv 'GET' $caminhoFuncao).value | Select-Object -First 1
  if (-not $funcao) { throw 'A função foi criada mas não foi encontrada em seguida. Rode o script de novo.' }
}

# ------------------------------------------------------------
# 2) Privilégios de leitura nas tabelas
# ------------------------------------------------------------

Write-Host "`n2) Ler (Organização) em $($Tabelas.Count) tabelas" -ForegroundColor Cyan

$privilegios = @()
$naoEncontradas = @()

foreach ($t in $Tabelas) {
  try {
    $def = Invoke-Dv 'GET' "EntityDefinitions(LogicalName='$t')?`$select=LogicalName,Privileges"
  }
  catch {
    $naoEncontradas += $t
    Write-Host "  ! $t não encontrada no ambiente (pulada)" -ForegroundColor Yellow
    continue
  }
  $ler = $def.Privileges | Where-Object { $_.PrivilegeType -eq 'Read' } | Select-Object -First 1
  if (-not $ler) {
    Write-Host "  ! $t sem privilégio de leitura definido (pulada)" -ForegroundColor Yellow
    continue
  }
  $privilegios += [pscustomobject]@{ Tabela = $t; Nome = $ler.Name; Id = $ler.PrivilegeId }
  Write-Host "  - $t -> $($ler.Name)"
}

if ($IncluirMetadados) {
  Write-Host "`n3) Ler (Organização) nos metadados" -ForegroundColor Cyan
  $filtro = ($PrivilegiosMetadados | ForEach-Object { "name eq '$_'" }) -join ' or '
  foreach ($p in (Invoke-Dv 'GET' "privileges?`$select=privilegeid,name&`$filter=$filtro").value) {
    $privilegios += [pscustomobject]@{ Tabela = '(metadados)'; Nome = $p.name; Id = $p.privilegeid }
    Write-Host "  - $($p.name)"
  }
}

if ($privilegios.Count -gt 0) {
  if ($Simular -or -not $funcao) {
    Write-Simulado "adicionaria $($privilegios.Count) privilégios de leitura, nível Organização"
  }
  else {
    $lista = @($privilegios | ForEach-Object {
      @{
        'Depth'          = 'Global'          # Global = Organização
        'PrivilegeId'    = $_.Id
        'BusinessUnitId' = $raiz.businessunitid
        'PrivilegeName'  = $_.Nome
      }
    })
    Invoke-Dv 'POST' "roles($($funcao.roleid))/Microsoft.Dynamics.CRM.AddPrivilegesRole" @{ 'Privileges' = $lista } | Out-Null
    Write-Host "  + $($privilegios.Count) privilégios gravados" -ForegroundColor Green
  }
}

# ------------------------------------------------------------
# 4) Usuário de aplicativo (opcional)
# ------------------------------------------------------------

if ($ClientId) {

  Write-Host "`n4) Usuário de aplicativo" -ForegroundColor Cyan

  $guid = [guid]::Empty
  if (-not [guid]::TryParse($ClientId, [ref] $guid)) { throw 'ClientId inválido: use o ID do aplicativo (cliente) do App Registration.' }

  $usuario = (Invoke-Dv 'GET' "systemusers?`$select=systemuserid,fullname,isdisabled&`$filter=applicationid eq $guid").value | Select-Object -First 1

  if ($usuario) {
    Write-Host "  = usuário de aplicativo já existe: $($usuario.fullname)"
  }
  elseif ($Simular) {
    Write-Simulado 'criaria o usuário de aplicativo na unidade raiz'
  }
  else {
    Write-Host '  + criando usuário de aplicativo...' -ForegroundColor Green
    Invoke-Dv 'POST' 'systemusers' @{
      'applicationid'             = $guid.ToString()
      'businessunitid@odata.bind' = "/businessunits($($raiz.businessunitid))"
    } | Out-Null
    $usuario = (Invoke-Dv 'GET' "systemusers?`$select=systemuserid,fullname,isdisabled&`$filter=applicationid eq $guid").value | Select-Object -First 1
    if (-not $usuario) { throw 'Não foi possível criar o usuário de aplicativo pela API. Crie pela tela (Aplicativos do S2S) e rode o script de novo.' }
  }

  if ($usuario -and $funcao) {
    $funcoesAtuais = (Invoke-Dv 'GET' "systemusers($($usuario.systemuserid))/systemuserroles_association?`$select=roleid,name").value
    $outras = @($funcoesAtuais | Where-Object { $_.roleid -ne $funcao.roleid })

    if ($funcoesAtuais | Where-Object { $_.roleid -eq $funcao.roleid }) {
      Write-Host "  = já tem a função '$NomeFuncao'"
    }
    elseif ($Simular) {
      Write-Simulado "atribuiria a função '$NomeFuncao' ao usuário"
    }
    else {
      Invoke-Dv 'POST' "systemusers($($usuario.systemuserid))/systemuserroles_association/`$ref" @{
        '@odata.id' = "$Api/roles($($funcao.roleid))"
      } | Out-Null
      Write-Host "  + função '$NomeFuncao' atribuída" -ForegroundColor Green
    }

    if ($outras.Count -gt 0) {
      Write-Host "  ! ATENÇÃO: o usuário também tem: $(($outras | ForEach-Object { $_.name }) -join ', '). Remova pela tela; ele deve ter SÓ '$NomeFuncao'." -ForegroundColor Red
    }
  }
}

# ------------------------------------------------------------
# Conferência final
# ------------------------------------------------------------

Write-Host "`nConferência" -ForegroundColor Cyan

if ($funcao) {
  $atuais = (Invoke-Dv 'GET' "roles($($funcao.roleid))/roleprivileges_association?`$select=name,privilegeid").value
  $naoLeitura = @($atuais | Where-Object { $_.name -notlike 'prvRead*' })
  Write-Host "  Privilégios na função: $(@($atuais).Count)"

  if ($naoLeitura.Count -gt 0 -and $RemoverNaoLeitura) {
    foreach ($p in $naoLeitura) {
      if ($Simular) {
        Write-Simulado "removeria $($p.name)"
      }
      else {
        Invoke-Dv 'POST' "roles($($funcao.roleid))/Microsoft.Dynamics.CRM.RemovePrivilegeRole" @{
          'Privilege' = @{
            '@odata.type' = 'Microsoft.Dynamics.CRM.privilege'
            'privilegeid' = $p.privilegeid
          }
        } | Out-Null
        Write-Host "  - removido $($p.name)" -ForegroundColor Green
      }
    }
    if (-not $Simular) {
      $atuais = (Invoke-Dv 'GET' "roles($($funcao.roleid))/roleprivileges_association?`$select=name,privilegeid").value
      $naoLeitura = @($atuais | Where-Object { $_.name -notlike 'prvRead*' })
      Write-Host "  Privilégios na função após a limpeza: $(@($atuais).Count)"
    }
  }

  if ($naoLeitura.Count -gt 0) {
    Write-Host "  ! ATENÇÃO: a função tem $($naoLeitura.Count) privilégios que NÃO são de leitura: $(($naoLeitura | ForEach-Object { $_.name }) -join ', ')" -ForegroundColor Red
    if (-not $RemoverNaoLeitura) {
      Write-Host '    Para tirar: rode de novo com -RemoverNaoLeitura (teste antes com -Simular).' -ForegroundColor Red
    }
  }
  else {
    Write-Host '  OK: só há privilégios de leitura.' -ForegroundColor Green
  }
}

if ($naoEncontradas.Count -gt 0) {
  Write-Host "  Tabelas não encontradas: $($naoEncontradas -join ', ')" -ForegroundColor Yellow
}

Write-Host "`nConcluído." -ForegroundColor Green
Write-Host 'Lembrete: o usuário de aplicativo NÃO deve entrar nos perfis de segurança de coluna (CNPJ, quadro societário, dados bancários).'
