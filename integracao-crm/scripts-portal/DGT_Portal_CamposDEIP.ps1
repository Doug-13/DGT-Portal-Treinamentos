<#
.SYNOPSIS
  DGT Portal | Mostra os dados da DEIP na Proposta Técnica (etapa Avaliação da DEIP).

.DESCRIPTION
  Portal (Dataverse do portal), sem tabelas novas:
    1. Campos novos no processo do ambiente Proposta Técnica (Objeto, Modalidade, Soluções,
       Solução, Itens da DEIP [tabela], Infraestrutura, Itens de apoio, Complemento, Responsável
       técnico, Link da DEIP). Campos que já existem não são alterados.
    2. Etapa "Avaliação da DEIP" do fluxo PUBLICADO: os campos entram como somente leitura
       (vale também para os registros em andamento).
    3. Integração CRM-DYNAMICS, entrada "deip-enviada": leva os campos novos.
  Rode depois a Fase 24f no CRM (o CRM passa a enviar esses dados).
  Use -Simular para só ver. Autenticação interativa (Az.Accounts).
.EXAMPLE
  .\DGT_Portal_CamposDEIP.ps1 -Simular
  .\DGT_Portal_CamposDEIP.ps1
#>
[CmdletBinding()]
param(
    [string]$UrlAmbiente = 'https://orga1bd9fe9.crm2.dynamics.com',
    [string]$Integracao = 'CRM-DYNAMICS',
    [string]$AmbienteChave = 'proposta-tecnica',
    [string]$Etapa = 'Avaliação da DEIP',
    [switch]$Simular
)
$ErrorActionPreference = 'Stop'
$UrlAmbiente = $UrlAmbiente.TrimEnd('/')
$Api = "$UrlAmbiente/api/data/v9.2"
Import-Module Az.Accounts
if (-not (Get-AzContext)) { Connect-AzAccount | Out-Null }
$t = Get-AzAccessToken -ResourceUrl $UrlAmbiente
$Token = if ($t.Token -is [securestring]) { [System.Net.NetworkCredential]::new('', $t.Token).Password } else { $t.Token }
$Cab = @{ Authorization = "Bearer $Token"; 'OData-MaxVersion' = '4.0'; 'OData-Version' = '4.0'; Accept = 'application/json' }
function Chamar([string]$Metodo, [string]$Caminho, $Corpo = $null, [switch]$Texto) {
    $p = @{ Method = $Metodo; Uri = "$Api/$Caminho"; Headers = $Cab }
    if ($null -ne $Corpo) {
        $json = if ($Texto) { [string]$Corpo } else { $Corpo | ConvertTo-Json -Depth 30 -Compress }
        $p.Body = [Text.Encoding]::UTF8.GetBytes($json); $p.ContentType = 'application/json; charset=utf-8'
    }
    try { return Invoke-RestMethod @p }
    catch {
        $c = if ($_.ErrorDetails.Message) { try { ($_.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $_.ErrorDetails.Message } } else { $_.Exception.Message }
        throw "Falha em $Metodo $($Caminho.Split('?')[0]): $(($c -split '\r?\n')[0])"
    }
}
function Conjunto([string]$tabela) { (Chamar GET "EntityDefinitions(LogicalName='$tabela')?`$select=EntitySetName").EntitySetName }
function Mudou([string]$m) { Write-Host "  + $m" -ForegroundColor Green; $script:mudancas++ }
function Js([string]$s) { ($s | ConvertTo-Json -Compress) }   # string JSON com aspas/escapes
$mudancas = 0
Write-Host "Portal: $UrlAmbiente$(if ($Simular) { '  (SIMULAÇÃO: nada será gravado)' })" -ForegroundColor Cyan

# ---------------------------------------------------------------- campos
$colunasItens = @(
    @{ chave = 'categoria'; rotulo = 'Categoria'; tipo = 'texto' },
    @{ chave = 'descricao'; rotulo = 'Descrição'; tipo = 'textoLongo' },
    @{ chave = 'quantidade'; rotulo = 'Quantidade'; tipo = 'texto' },
    @{ chave = 'unidade'; rotulo = 'Unidade'; tipo = 'texto' },
    @{ chave = 'observacao'; rotulo = 'Observação'; tipo = 'textoLongo' }
)
$campos = @(
    @{ chave = 'deipObjeto'; rotulo = 'Objeto (DEIP)'; tipo = 'texto'; ajuda = 'Objeto da DEIP. Preenchido pelo CRM.' },
    @{ chave = 'deipModalidade'; rotulo = 'Modalidade (DEIP)'; tipo = 'texto'; ajuda = 'Venda ou locação, conforme a DEIP. Preenchido pelo CRM.' },
    @{ chave = 'deipSolucoes'; rotulo = 'Soluções / escopo (DEIP)'; tipo = 'textoLongo'; ajuda = 'OCR, videomonitoramento, segurança, central e serviços marcados na DEIP.' },
    @{ chave = 'deipSolucao'; rotulo = 'Solução — pontos, câmeras e softwares (DEIP)'; tipo = 'textoLongo'; ajuda = 'Quantidade de pontos, câmeras por ponto, tipos de câmeras e softwares.' },
    @{ chave = 'deipItens'; rotulo = 'Itens e quantitativos (DEIP)'; tipo = 'tabela'; colunas = $colunasItens; ajuda = 'Itens da DEIP no CRM.' },
    @{ chave = 'deipInfraestrutura'; rotulo = 'Ambiente e infraestrutura (DEIP)'; tipo = 'textoLongo'; ajuda = 'Links dos pontos e da central, energia, integrações, servidor e rack.' },
    @{ chave = 'deipApoio'; rotulo = 'Itens de apoio (DEIP)'; tipo = 'textoLongo'; ajuda = 'Estações, videowall, mobília, ar-condicionado e preferência de produto.' },
    @{ chave = 'deipComplemento'; rotulo = 'Complemento (Adesão à Ata / Aditivo)'; tipo = 'textoLongo'; ajuda = 'Dados do complemento da DEIP, quando houver.' },
    @{ chave = 'deipResponsavelTecnico'; rotulo = 'Responsável técnico (DEIP)'; tipo = 'texto'; ajuda = 'Responsável técnico indicado na DEIP.' },
    @{ chave = 'deipLink'; rotulo = 'Abrir a DEIP no CRM'; tipo = 'texto'; ajuda = 'Abre a DEIP no Dynamics (só para quem tem acesso ao CRM).' }
)

# ---------------------------------------------------------------- 1. processo e metadados
$cjAmb = Conjunto 'dgt_ambiente'
$amb = (Chamar GET "$($cjAmb)?`$select=dgt_ambienteid,dgt_name,_dgt_processo_value&`$filter=dgt_chave eq '$AmbienteChave'").value | Select-Object -First 1
if (-not $amb) { throw "Ambiente '$AmbienteChave' não encontrado." }
$procId = $amb._dgt_processo_value
Write-Host "`n[1] Campos do processo ($($amb.dgt_name))" -ForegroundColor Cyan
$cjMeta = Conjunto 'dgt_processometadado'
$cjProc = Conjunto 'dgt_processo'
$metas = @((Chamar GET "$($cjMeta)?`$select=dgt_processometadadoid,dgt_chave,dgt_ordem,dgt_ativo&`$filter=_dgt_processo_value eq $procId").value)
$ordem = [int](($metas | Measure-Object -Property dgt_ordem -Maximum).Maximum)   # Measure-Object devolve decimal; a coluna é inteira
foreach ($c in $campos) {
    $existe = $metas | Where-Object { $_.dgt_chave -eq $c.chave } | Select-Object -First 1
    if ($existe -and $existe.dgt_ativo -ne $false) { Write-Host "  = $($c.chave) já existe" -ForegroundColor DarkGray; continue }
    $ordem++
    $corpo = @{ dgt_name = $c.rotulo; dgt_chave = $c.chave; dgt_tipo = $c.tipo; dgt_ordem = [int]$ordem; dgt_ajuda = $c.ajuda; dgt_ativo = $true; dgt_opcoesjson = ''
        dgt_colunasjson = $(if ($c.colunas) { ConvertTo-Json @($c.colunas) -Depth 5 -Compress } else { '' }) }
    if (-not $Simular) {
        if ($existe) { Chamar PATCH "$cjMeta($($existe.dgt_processometadadoid))" $corpo | Out-Null }
        else { $corpo['dgt_Processo@odata.bind'] = "/$cjProc($procId)"; Chamar POST $cjMeta $corpo | Out-Null }
    }
    Mudou "campo $($c.chave) ($($c.tipo))$(if ($existe) { ' reativado' })"
}

# ---------------------------------------------------------------- 2. etapa do fluxo publicado
Write-Host "`n[2] Etapa '$Etapa' do fluxo publicado" -ForegroundColor Cyan
$cjFluxo = Conjunto 'dgt_fluxo'
$fx = (Chamar GET "$($cjFluxo)?`$select=dgt_fluxoid,dgt_versao,dgt_definicaojson&`$filter=_dgt_processo_value eq $procId and dgt_situacao eq 'publicado'").value | Select-Object -First 1
if (-not $fx) { throw 'O fluxo da Proposta Técnica não tem versão publicada.' }
$def = [string]$fx.dgt_definicaojson
$iNome = $def.IndexOf('"nome":' + (Js $Etapa))
if ($iNome -lt 0) { throw "Etapa '$Etapa' não encontrada no fluxo publicado (versão $($fx.dgt_versao))." }
# Início do objeto da etapa (a "{" que contém o nome) e o "campos":[ dele.
$prof = 0; $iObj = -1
for ($i = $iNome; $i -ge 0; $i--) {
    $ch = $def[$i]
    if ($ch -eq '}') { $prof++ } elseif ($ch -eq '{') { if ($prof -eq 0) { $iObj = $i; break } else { $prof-- } }
}
function FimDoBloco([string]$s, [int]$abre) {
    # índice do fechamento correspondente ao [ ou { em $abre (respeita strings)
    $d = 0; $str = $false; $esc = $false
    for ($k = $abre; $k -lt $s.Length; $k++) {
        $x = $s[$k]
        if ($str) { if ($esc) { $esc = $false } elseif ($x -eq '\') { $esc = $true } elseif ($x -eq '"') { $str = $false }; continue }
        if ($x -eq '"') { $str = $true } elseif ($x -eq '[' -or $x -eq '{') { $d++ } elseif ($x -eq ']' -or $x -eq '}') { $d--; if ($d -eq 0) { return $k } }
    }
    return -1
}
$fimObj = FimDoBloco $def $iObj
$iCampos = $def.IndexOf('"campos":[', $iObj)
if ($iObj -lt 0 -or $fimObj -lt 0 -or $iCampos -lt 0 -or $iCampos -gt $fimObj) { throw "Não consegui localizar os campos da etapa '$Etapa' na definição publicada." }
$abre = $iCampos + '"campos":'.Length
$fecha = FimDoBloco $def $abre
$trechoCampos = $def.Substring($abre, $fecha - $abre + 1)
$novos = @()
foreach ($c in $campos) {
    if ($trechoCampos.Contains('"chave":' + (Js $c.chave))) { Write-Host "  = $($c.chave) já está na etapa" -ForegroundColor DarkGray; continue }
    $obj = [ordered]@{ chave = $c.chave; rotulo = $c.rotulo; tipo = $c.tipo; obrigatorio = $false; somenteLeitura = $true; ajuda = $c.ajuda }
    if ($c.colunas) { $obj.colunas = @($c.colunas | ForEach-Object { [ordered]@{ chave = $_.chave; rotulo = $_.rotulo; tipo = $_.tipo } }) }
    $novos += ($obj | ConvertTo-Json -Depth 6 -Compress)
    Mudou "etapa: $($c.chave) (somente leitura)"
}
if ($novos.Count) {
    $vazio = $trechoCampos.Trim() -eq '[]'
    $novoDef = $def.Substring(0, $fecha) + $(if ($vazio) { '' } else { ',' }) + ($novos -join ',') + $def.Substring($fecha)
    $null = $novoDef | ConvertFrom-Json   # confere que o JSON continua válido
    if (-not $Simular) { Chamar PATCH "$cjFluxo($($fx.dgt_fluxoid))" @{ dgt_definicaojson = $novoDef } | Out-Null }
}

# ---------------------------------------------------------------- 3. entrada deip-enviada
Write-Host "`n[3] Integração $Integracao — entrada deip-enviada" -ForegroundColor Cyan
$cjCfg = Conjunto 'dgt_integracaoconfiguracao'
$cfg = (Chamar GET "$($cjCfg)?`$select=dgt_name,dgt_configuracaojson&`$filter=dgt_name eq '$Integracao'").value | Select-Object -First 1
if (-not $cfg) { throw "Integração $Integracao não encontrada." }
$regras = $cfg.dgt_configuracaojson | ConvertFrom-Json
$ent = @($regras.entradas) | Where-Object { $_ -and $_.chave -eq 'deip-enviada' } | Select-Object -First 1
if (-not $ent) { throw 'Entrada deip-enviada não encontrada (rode antes DGT_Portal_AjustarRegrasCRM.ps1).' }
$mudouRegra = $false
foreach ($k in @($campos | ForEach-Object { $_.chave }) + @('escopo')) {
    if (-not ($ent.campos.PSObject.Properties.Name -contains $k)) { $ent.campos | Add-Member -NotePropertyName $k -NotePropertyValue $k; $mudouRegra = $true; Mudou "entrada leva $k" }
}
if ($mudouRegra -and -not $Simular) {
    $json = $regras | ConvertTo-Json -Depth 30
    $resp = Chamar POST 'dgt_GerenciarIntegracao' @{ PayloadJson = (@{ acao = 'salvarConfiguracao'; integracao = $Integracao; configuracaoJson = $json } | ConvertTo-Json -Depth 5 -Compress) }
    $res = $resp.ResultadoJson | ConvertFrom-Json
    if ($res.ok) { Write-Host "  ✓ $($res.mensagem)" -ForegroundColor Green } else { throw "Regras não salvas: $($res.mensagem)" }
}

Write-Host ''
if ($mudancas -eq 0) { Write-Host 'Nada a mudar: já está configurado.' -ForegroundColor DarkGray }
elseif ($Simular) { Write-Host "$mudancas mudança(s). Rode sem -Simular para gravar." -ForegroundColor Cyan }
else { Write-Host "Concluído ($mudancas mudança(s)). Agora rode no CRM a DGT_CRM_Fase24f_DadosDEIP.ps1 e reenvie a DEIP." -ForegroundColor Cyan }
