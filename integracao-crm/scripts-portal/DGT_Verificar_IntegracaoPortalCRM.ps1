<#
.SYNOPSIS
  DGT | Conferência: o que já foi aplicado da integração CRM ↔ Portal DGT (Proposta Técnica).

.DESCRIPTION
  SOMENTE LEITURA: não cria, não altera e não apaga nada.
  Confere os dois ambientes e o repositório do portal e mostra, item a item, FEITO / PENDENTE
  e o que fazer em cada pendência:

    Portal (Dataverse do portal)  script do conector, Custom APIs, perfil e usuário de aplicativo,
                                  DLL e passos dos plugins, integração CRM-DYNAMICS (regras e segredo),
                                  ambiente da Proposta Técnica, recebimentos.
    CRM (Dynamics)                Fase 23: colunas da oportunidade, script do formulário, perfil e
                                  usuário de aplicativo, solução e fluxo "DGT - Enviar oportunidade ao Portal".
    Repositório (opcional)        branch integracao-conector-crm enviado e juntado ao main.

  O segredo nunca é lido: da integração só se confere se existe o final do segredo (…xxxx).
  Autenticação interativa (Az.Accounts). Renomeie para .ps1.
.EXAMPLE
  .\DGT_Verificar_IntegracaoPortalCRM.ps1 -UrlPortal "https://orga1bd9fe9.crm2.dynamics.com" -UrlCrm "https://orgdfea9cfb.crm3.dynamics.com" -PastaRepositorio "C:\DGT\DGT-Portal-Treinamentos\portal-treinamentos"
#>
[CmdletBinding()]
param(
    [string]$UrlPortal = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$UrlCrm = 'https://orgdfea9cfb.crm3.dynamics.com',
    [string]$PastaRepositorio = '',
    [string]$FormularioOportunidade = 'DGT IA Lab - Oportunidade'
)
$ErrorActionPreference = 'Stop'
$UrlPortal = $UrlPortal.TrimEnd('/'); $UrlCrm = $UrlCrm.TrimEnd('/')
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }

$Resultado = New-Object System.Collections.Generic.List[object]
function Item([string]$Area, [string]$Nome, [bool]$Feito, [string]$Fazer, [string]$Detalhe = '') {
    $Resultado.Add([pscustomobject]@{ Area = $Area; Item = $Nome; Situacao = $(if ($Feito) { 'FEITO' } else { 'PENDENTE' }); Detalhe = $Detalhe; Fazer = $(if ($Feito) { '' } else { $Fazer }) })
    if ($Feito) { Write-Host ("  [x] {0}{1}" -f $Nome, $(if ($Detalhe) { " — $Detalhe" } else { '' })) -ForegroundColor Green }
    else { Write-Host ("  [ ] {0}{1}" -f $Nome, $(if ($Detalhe) { " — $Detalhe" } else { '' })) -ForegroundColor Yellow; Write-Host "      → $Fazer" -ForegroundColor DarkYellow }
}
function Conectar([string]$Url) {
    $t = Get-AzAccessToken -ResourceUrl $Url
    $tok = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
    return @{ Api = "$Url/api/data/v9.2"; Cab = @{ Authorization = "Bearer $tok"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json'; Prefer = 'odata.include-annotations="*"' } }
}
# GET que devolve $null quando não existe (404) ou não há permissão.
function Ler($Amb, [string]$Caminho) {
    try { return Invoke-RestMethod -Method GET -Uri "$($Amb.Api)/$Caminho" -Headers $Amb.Cab }
    catch { return $null }
}
function Lista($Amb, [string]$Caminho) { $r = Ler $Amb $Caminho; if ($r -and $r.value) { return @($r.value) } else { return @() } }
function TemColuna($Amb, [string]$Tabela, [string]$Coluna) { return [bool](Ler $Amb "EntityDefinitions(LogicalName='$Tabela')/Attributes(LogicalName='$Coluna')?`$select=LogicalName") }
function TemTabela($Amb, [string]$Tabela) { return [bool](Ler $Amb "EntityDefinitions(LogicalName='$Tabela')?`$select=LogicalName") }
function Conjunto($Amb, [string]$Tabela) { $d = Ler $Amb "EntityDefinitions(LogicalName='$Tabela')?`$select=EntitySetName"; if ($d) { return $d.EntitySetName } else { return "$($Tabela)s" } }
function Esc([string]$v) { return $v.Replace("'", "''") }
function PerfilComApp($Amb, [string]$Perfil) {
    $r = Lista $Amb "roles?`$select=roleid,name&`$filter=name eq '$(Esc $Perfil)'&`$expand=systemuserroles_association(`$select=fullname,applicationid,isdisabled)"
    if (-not $r.Count) { return @{ Existe = $false; Apps = @() } }
    $apps = @($r | ForEach-Object { $_.systemuserroles_association } | Where-Object { $_.applicationid -and -not $_.isdisabled })
    return @{ Existe = $true; Apps = $apps }
}

# =====================================================================
Write-Host "`n=== PORTAL DGT ($UrlPortal) ===" -ForegroundColor Cyan
$P = Conectar $UrlPortal
$script = 'rode scripts\dataverse\criar-integracoes-conector.ps1 -UrlAmbiente <portal> -Solucao <solução do portal> -UrlCrm <crm> -ClientIdAplicativo <id do aplicativo>'

Write-Host "`n[1] Estrutura (script criar-integracoes-conector.ps1)" -ForegroundColor Cyan
Item 'Portal' 'Coluna Regras do conector (dgt_configuracaojson)' (TemColuna $P 'dgt_integracaoconfiguracao' 'dgt_configuracaojson') $script
Item 'Portal' 'Colunas "Regras atualizadas em/por" (versão nova do script)' (TemColuna $P 'dgt_integracaoconfiguracao' 'dgt_configuracaoatualizadaem') "rode de novo o mesmo script (versão do patch de 04/12): $script"
Item 'Portal' 'Tabela Recebimento de integração (dgt_integracaoentrada)' (TemTabela $P 'dgt_integracaoentrada') $script
foreach ($api in 'dgt_ProcessarEntradaIntegracao', 'dgt_GerenciarIntegracao') {
    $c = Lista $P "customapis?`$select=uniquename&`$filter=uniquename eq '$api'"
    Item 'Portal' "Custom API $api" ([bool]$c.Count) $script
}
$perfil = PerfilComApp $P 'DGT - Integração (aplicativo)'
Item 'Portal' 'Perfil "DGT - Integração (aplicativo)"' $perfil.Existe $script
Item 'Portal' 'Usuário de aplicativo com esse perfil' ([bool]$perfil.Apps.Count) "rode o script com -ClientIdAplicativo <id do aplicativo do Entra ID>" (($perfil.Apps | ForEach-Object fullname) -join ', ')

Write-Host "`n[2] Plugins (DLL e passos)" -ForegroundColor Cyan
$asm = Lista $P "pluginassemblies?`$select=name,version,modifiedon&`$filter=startswith(name,'DGT.Treinamentos')"
$asmData = if ($asm.Count) { [datetime]$asm[0].modifiedon } else { [datetime]::MinValue }
Item 'Portal' 'DLL atualizada depois do patch de 04/12/2026' ($asmData -ge [datetime]'2026-12-04') 'dotnet build -c Release em server\DGT.Treinamentos.Plugins e "Update" do assembly no Plugin Registration Tool' $(if ($asm.Count) { "última atualização $($asmData.ToLocalTime().ToString('dd/MM/yyyy HH:mm'))" } else { 'assembly não encontrado' })
$passos = @(
    @{ Tipo = 'ProcessarEntradaIntegracaoPlugin'; Fazer = 'registre o passo: mensagem dgt_ProcessarEntradaIntegracao, PostOperation, síncrono'; Imagens = 0 },
    @{ Tipo = 'IntegracaoSaidaPlugin'; Fazer = 'registre o passo: Update de dgt_ambienteregistro (dgt_etapaatual, dgt_situacao), PostOperation, ASSÍNCRONO, imagens Pre "Pre" e Post "Post"'; Imagens = 2 },
    @{ Tipo = 'GerenciarIntegracaoPlugin'; Fazer = 'registre o passo: mensagem dgt_GerenciarIntegracao, PostOperation, síncrono'; Imagens = 0 }
)
foreach ($p in $passos) {
    $tipo = Lista $P "plugintypes?`$select=plugintypeid,typename&`$filter=endswith(typename,'.$($p.Tipo)')"
    if (-not $tipo.Count) { Item 'Portal' "Plugin $($p.Tipo) na DLL" $false 'atualize o assembly (DLL nova) no Plugin Registration Tool'; continue }
    $st = Lista $P "sdkmessageprocessingsteps?`$select=sdkmessageprocessingstepid,name,mode,stage,statecode&`$filter=_plugintypeid_value eq $($tipo[0].plugintypeid)"
    $ativo = @($st | Where-Object { $_.statecode -eq 0 })
    $det = if ($ativo.Count) { "$($ativo.Count) passo(s) ativo(s), modo $(if ($ativo[0].mode -eq 1) { 'assíncrono' } else { 'síncrono' })" } else { '' }
    $ok = [bool]$ativo.Count
    if ($ok -and $p.Imagens) {
        $img = Lista $P "sdkmessageprocessingstepimages?`$select=entityalias&`$filter=_sdkmessageprocessingstepid_value eq $($ativo[0].sdkmessageprocessingstepid)"
        $det += ", imagens: $((($img | ForEach-Object entityalias) -join ', '))"
        if ($img.Count -lt $p.Imagens -or $ativo[0].mode -ne 1) { $ok = $false }
    }
    Item 'Portal' "Passo do $($p.Tipo)" $ok $p.Fazer $det
}

Write-Host "`n[3] Integração CRM-DYNAMICS (tela Integrações)" -ForegroundColor Cyan
$colsInt = 'dgt_name,dgt_url,dgt_segredofinal,statecode' + $(if (TemColuna $P 'dgt_integracaoconfiguracao' 'dgt_configuracaojson') { ',dgt_configuracaojson' } else { '' })
$crmInt = Lista $P "$(Conjunto $P 'dgt_integracaoconfiguracao')?`$select=$colsInt&`$filter=dgt_name eq 'CRM-DYNAMICS'"
$regras = $null
if (-not $crmInt.Count) {
    Item 'Portal' 'Integração CRM-DYNAMICS cadastrada' $false "$script (ou + Nova integração na tela)"
} else {
    $i = $crmInt[0]
    Item 'Portal' 'Integração CRM-DYNAMICS cadastrada e ativa' ($i.statecode -eq 0) 'Integrações › CRM-DYNAMICS › Dados › Reativar integração'
    Item 'Portal' 'Endereço do CRM salvo' ([bool]$i.dgt_url) 'Integrações › CRM-DYNAMICS › Dados › endereço do CRM' $i.dgt_url
    Item 'Portal' 'Segredo do aplicativo salvo no portal' ([bool]$i.dgt_segredofinal) 'Integrações › CRM-DYNAMICS › Segredo (cole o client secret direto na tela, nunca por e-mail ou chat)' $(if ($i.dgt_segredofinal) { "final $($i.dgt_segredofinal)" } else { '' })
    $json = [string]$i.dgt_configuracaojson
    try { if ($json.Trim()) { $regras = $json | ConvertFrom-Json } } catch { $regras = $null }
    $marcas = if ($json) { [regex]::Matches($json, '<[^<>"]{2,40}>').Count } else { 0 }
    Item 'Portal' 'Regras do conector completas (sem <exemplos>)' ([bool]$regras -and $marcas -eq 0) 'Integrações › CRM-DYNAMICS › Regras do conector: preencha tenantId, clientId, link do portal, ambiente e área, depois Verificar configuração' $(if (-not $json.Trim()) { 'sem regras' } elseif (-not $regras) { 'JSON inválido' } elseif ($marcas) { "$marcas campo(s) ainda com <exemplo>" } else { "$(@($regras.entradas).Count) entrada(s), $(@($regras.saidas).Count) saída(s)" })
}

Write-Host "`n[4] Processo da Proposta Técnica" -ForegroundColor Cyan
$amb = Lista $P "$(Conjunto $P 'dgt_ambiente')?`$select=dgt_chave,dgt_name,dgt_ativo&`$filter=contains(dgt_name,'Proposta')"
Item 'Portal' 'Ambiente da Proposta Técnica existe' ([bool]$amb.Count) 'crie o ambiente AMB-PROPOSTA-TECNICA no portal' (($amb | ForEach-Object { "$($_.dgt_name) (chave $($_.dgt_chave))" }) -join '; ')
if ($regras -and $amb.Count) {
    $chaves = @($amb | ForEach-Object dgt_chave)
    $usadas = @(@($regras.entradas) + @($regras.saidas) | Where-Object { $_ } | ForEach-Object ambiente | Select-Object -Unique)
    $erradas = @($usadas | Where-Object { $chaves -notcontains $_ })
    Item 'Portal' 'Regras apontam para o ambiente certo' (-not $erradas.Count -and $usadas.Count) "Regras do conector › Ambiente de destino: escolha $($chaves -join ' ou ')" $(if ($erradas.Count) { "usando: $($erradas -join ', ')" } else { '' })
}
if (TemTabela $P 'dgt_integracaoentrada') {
    $rec = Lista $P "$(Conjunto $P 'dgt_integracaoentrada')?`$select=dgt_situacao,dgt_registrocodigo,createdon&`$filter=dgt_integracao eq 'CRM-DYNAMICS'&`$orderby=createdon desc&`$top=20"
    $proc = @($rec | Where-Object { $_.dgt_situacao -eq 'processado' })
    Item 'Portal' 'Teste ponta a ponta: recebimento do CRM virou registro' ([bool]$proc.Count) 'depois de tudo acima: mova uma oportunidade de teste para Diagnóstico técnico no CRM e abra o portal' $(if ($rec.Count) { "$($rec.Count) recebimento(s), $($proc.Count) processado(s), $(@($rec | Where-Object { $_.dgt_situacao -eq 'erro' }).Count) com erro" } else { 'nenhum recebimento ainda' })
}

# =====================================================================
Write-Host "`n=== CRM DGT ($UrlCrm) — Fase 23 ===" -ForegroundColor Cyan
$C = Conectar $UrlCrm
$fase23 = 'rode DGT_CRM_Fase23_IntegracaoPortal.ps1 -EnvironmentUrl <crm> -UrlPortal <portal> -ClientIdAplicativo <id do aplicativo>'

Write-Host "`n[5] Oportunidade" -ForegroundColor Cyan
$faltam = @('dgt_numero', 'dgt_portalpayload', 'dgt_portalsituacao', 'dgt_portalcodigo', 'dgt_portallink', 'dgt_enviarproposta') | Where-Object { -not (TemColuna $C 'opportunity' $_) }
Item 'CRM' 'Colunas da integração na Oportunidade' (-not $faltam.Count) $fase23 $(if ($faltam.Count) { "faltam: $($faltam -join ', ')" } else { '' })
$sem = Ler $C "opportunities?`$select=opportunityid&`$filter=dgt_numero eq null&`$top=1"
if (-not $faltam.Count) { Item 'CRM' 'Oportunidades numeradas (OPO-AAAA-0001)' (-not ($sem -and $sem.value.Count)) $fase23 }
$wr = Lista $C "webresourceset?`$select=name&`$filter=name eq 'dgt_/integracao/oportunidade_portal.js'"
Item 'CRM' 'Script dgt_/integracao/oportunidade_portal.js' ([bool]$wr.Count) $fase23
$form = Lista $C "systemforms?`$select=formxml&`$filter=objecttypecode eq 'opportunity' and type eq 2 and name eq '$(Esc $FormularioOportunidade)'"
$noForm = [bool]($form.Count -and $form[0].formxml -match 'oportunidade_portal\.js' -and $form[0].formxml -match 'sec_dgt_portal')
Item 'CRM' "Formulário '$FormularioOportunidade' com a seção Portal e o script" $noForm $fase23

Write-Host "`n[6] Acesso e fluxo" -ForegroundColor Cyan
$pc = PerfilComApp $C 'DGT - Integração Portal (aplicativo)'
Item 'CRM' 'Perfil "DGT - Integração Portal (aplicativo)"' $pc.Existe $fase23
Item 'CRM' 'Usuário de aplicativo com esse perfil' ([bool]$pc.Apps.Count) "$fase23 (com -ClientIdAplicativo)" (($pc.Apps | ForEach-Object fullname) -join ', ')
$sol = Lista $C "solutions?`$select=version&`$filter=uniquename eq 'DGTCRMIntegracaoPortal'"
Item 'CRM' 'Solução DGTCRMIntegracaoPortal importada' ([bool]$sol.Count) 'Power Apps › Soluções › Importar DGTCRMIntegracaoPortal_1_0_0_0.zip (gerado pela Fase 23 na pasta onde o script rodou), escolhendo a conexão Dataverse do aplicativo' $(if ($sol.Count) { "versão $($sol[0].version)" } else { '' })
$fl = Lista $C "workflows?`$select=name,statecode&`$filter=category eq 5 and name eq 'DGT - Enviar oportunidade ao Portal'"
Item 'CRM' 'Fluxo "DGT - Enviar oportunidade ao Portal" ligado' ([bool]($fl.Count -and $fl[0].statecode -eq 1)) 'Power Automate › Soluções › DGTCRMIntegracaoPortal › abra o fluxo, confira a conexão e clique em Ativar' $(if ($fl.Count -and $fl[0].statecode -ne 1) { 'importado, mas desligado' } else { '' })
if (-not $faltam.Count) {
    $env = Ler $C "opportunities?`$select=dgt_numero,dgt_portalsituacao,dgt_portalcodigo&`$filter=dgt_portalsolicitadoem ne null&`$orderby=dgt_portalsolicitadoem desc&`$top=5"
    $envs = if ($env) { @($env.value) } else { @() }
    $volta = @($envs | Where-Object { $_.dgt_portalcodigo })
    Item 'CRM' 'Retorno do portal chegou numa oportunidade (código da Proposta)' ([bool]$volta.Count) 'último passo do teste ponta a ponta (depende da saída do portal e do IntegracaoSaidaPlugin)' $(if ($envs.Count) { (($envs | ForEach-Object { "$($_.dgt_numero): $($_.dgt_portalsituacao)" }) -join '; ') } else { 'nenhuma oportunidade enviada ainda' })
}

# =====================================================================
if ($PastaRepositorio) {
    Write-Host "`n=== REPOSITÓRIO DO PORTAL ===" -ForegroundColor Cyan
    Push-Location $PastaRepositorio
    try {
        git fetch --quiet origin 2>$null
        $remoto = [bool](git ls-remote --heads origin integracao-conector-crm)
        Item 'Repositório' 'Branch integracao-conector-crm no GitHub' $remoto 'git push -u origin integracao-conector-crm'
        $junto = $false
        if ($remoto) { git merge-base --is-ancestor origin/integracao-conector-crm origin/main 2>$null; $junto = ($LASTEXITCODE -eq 0) }
        Item 'Repositório' 'Branch juntado ao main (pull request aprovado)' $junto 'abra e aprove o pull request do branch integracao-conector-crm'
    } finally { Pop-Location }
}

# =====================================================================
Write-Host "`n=== RESUMO ===" -ForegroundColor Cyan
$pend = @($Resultado | Where-Object Situacao -eq 'PENDENTE')
Write-Host ("  {0} feito(s), {1} pendente(s)" -f ($Resultado.Count - $pend.Count), $pend.Count)
Write-Host "  Pendentes, na ordem de execução:" -ForegroundColor Yellow
$n = 0; foreach ($r in $pend) { $n++; Write-Host ("  {0,2}. [{1}] {2}`n      → {3}" -f $n, $r.Area, $r.Item, $r.Fazer) }
Write-Host '  (Sistema: Portal → CRM → teste. Cole este resumo no chat para seguirmos.)' -ForegroundColor DarkGray
Write-Host '  "Portal (manual)": pacote do portal publicado com a tela Integrações nova — confira abrindo Integrações: deve ter "+ Nova integração".' -ForegroundColor DarkGray
