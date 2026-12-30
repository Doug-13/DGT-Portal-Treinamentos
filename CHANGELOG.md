# Histórico de versões do Portal DGT

Anote as mudanças em "Não publicado" enquanto desenvolve, uma por linha,

começando por "- Novo:", "- Melhoria:" ou "- Correção:". No próximo

`.\Gerar-Versao.ps1` elas passam para a nova versão e aparecem em "Novidades".

## [Não publicado]

## [1.4.72] - 2026-12-30

- Correção: Arquitetura de Soluções — na etapa Suprimentos o item não pode mais ser cancelado: a janela do botão ⇄ (Negociação de valores e Ver detalhes) passa a ser "Trocar item ou alterar valor", só com Substituir por outro item e Alterar valor.

## [1.4.71] - 2026-12-30

- Melhoria: Arquitetura de Soluções — na Negociação de valores (etapa Suprimentos), cada linha ganhou o botão ⇄ "Trocar, cancelar ou alterar valor": substituir ou cancelar o item vale para todos os pontos (de todos os tipos de projeto) onde ele aparece, registrado no histórico de cada ponto; "Alterar valor" grava o preço negociado. Itens do projeto inteiro (licenças, servidor) só têm "Alterar valor". Quando a etapa está só para consulta, a tela explica quem pode negociar e o caminho do administrador.

## [1.4.70] - 2026-12-30

- Melhoria: Arquitetura de Soluções — na etapa Suprimentos (aba Ver detalhes), o botão de cada item abre "Trocar, cancelar ou alterar valor": além de substituir ou cancelar, o Suprimentos pode "Alterar valor" (preço negociado do mesmo item, com o preço do CIGAM ao lado; vazio volta ao CIGAM) e, ao substituir, informar o preço negociado do item que entra. O preço é gravado na hora e entra nas alterações para a Arquitetura aprovar; a tabela de itens do ponto mostra o preço negociado abaixo do preço do CIGAM.

## [1.4.69] - 2026-12-30

- Correção: Arquitetura de Soluções — em "Editar como administrador" e "Executar ação como administrador", as telas do módulo da etapa atual (ex.: Negociação de valores e trocas do Suprimentos, Seleção de kit, HH) ficam liberadas para o Administrador do Sistema alterar e salvar; antes ficavam só para consulta. Concluir a etapa como administrador continua pelo botão da etapa no painel do fluxo, com comentário.

## [1.4.68] - 2026-12-30

- Melhoria: Arquitetura de Soluções — na etapa Suprimentos (e na aprovação das alterações dele), a aba Seleção de kit abre em duas abas: "Negociação de valores" (padrão) e "Ver detalhes", com o kit de cada tipo de projeto (Aquisição, Locação 24/36 meses…) para consultar e trocar produtos por ponto. O kit completo não aparece mais abaixo da negociação.

## [1.4.67] - 2026-12-30

- Melhoria: Arquitetura de Soluções — menu ⋮ do Administrador do Sistema no B.O.M., como nos ambientes: "Editar como administrador" (corrige campos do fluxo sem mudar de etapa) e "Executar ação como administrador" (libera os botões da etapa atual no painel do fluxo; comentário obrigatório como justificativa; ação marcada como administrativa no histórico).
- Melhoria: Arquitetura de Soluções — a sequência de etapas do cabeçalho do B.O.M. passa a vir do fluxo publicado (etapas com pessoas, na ordem do processo): etapas novas no fluxo aparecem sozinhas. Etapas com tela no módulo abrem a aba; as demais mostram o que pedem ou o que foi preenchido, por quem e quando. Sem fluxo, continuam os passos fixos.
- Correção: Ambientes e B.O.M. — a ordem da sequência de etapas considera o caminho mais longo a partir do Início: uma etapa opcional (ex.: Suprimentos, só no edital) aparece antes da etapa que vem depois dela (ex.: Cálculo de HH), e voltas no fluxo não bagunçam a ordem.

## [1.4.66] - 2026-12-29

- Melhoria: Arquitetura de Soluções — negociação do Suprimentos (edital). Na etapa Suprimentos, a aba Seleção de kit mostra o quadro "Negociação de valores": o Suprimentos informa o preço negociado de cada código (o preço do CIGAM continua registrado e é o usado nos cálculos; os dois aparecem lado a lado, com diferença e totais) e troca produtos ponto a ponto na Seleção de kit ("Salvar trocas de produto"). "Concluir negociação" compara com o kit aprovado pela Arquitetura: com alterações, vai para a nova tarefa "Aprovar alterações do Suprimentos" (Arquitetura), que mostra o que mudou e aprova (segue ao Cálculo de HH) ou devolve ao Suprimentos com comentário; sem alterações, segue direto ao HH. O B.O.M. pronto mostra o preço negociado abaixo do preço do CIGAM e o total com os preços negociados. Nova etapa "Suprimentos" no B.O.M. (criar-fluxo-bom.ps1 cria a opção; sem ela, grava "Seleção de kit"). Fluxo ARQ-SOL v22 em docs/exemplos.

## [1.4.65] - 2026-12-29

- Melhoria: Arquitetura de Soluções — depois de concluir uma etapa, a página volta ao topo e o aviso diz a etapa atual do fluxo. Quando ela não tem tela no módulo (Suprimentos, Supply, Controladoria), o aviso indica concluí-la no painel do fluxo; antes a tela anterior ficava aberta e parecia que nada tinha avançado.

## [1.4.64] - 2026-12-29

- Melhoria: Arquitetura de Soluções — com vários tipos de projeto, a lista de itens do B.O.M. pronto fica agrupada por tipo (Aquisição, Locação…), cada grupo com o número de linhas e o subtotal; o CSV ganha a coluna "Tipo de projeto" e a lista copiada para o CIGAM traz o tipo no fim de cada linha. Cada item guarda o seu tipo, inclusive na lista congelada no envio (listas enviadas antes desta versão são agrupadas pela origem).

## [1.4.63] - 2026-12-29

- Correção: Arquitetura de Soluções — o envio do B.O.M. falhava no script da margem ("Não há itens para analisar"): a lista congelada agora vai junto para os scripts do fluxo (dados.bomEnviado: itens, preços do CIGAM e valores do HH).
- Correção: Arquitetura de Soluções — nas atividades sem tela no módulo (Suprimentos, Supply, Controladoria, scripts, CIGAM) a etapa do B.O.M. ia para "Dados da demanda"; agora fica "Enviado para aprovação" depois do envio (ou a última etapa do módulo antes dele).
- Correção: Arquitetura de Soluções — quando o fluxo volta para Seleção de kit, Cálculo de HH ou B.O.M. pronto por qualquer caminho (não só pela devolução do aprovador, ex.: Supply com alterações), a lista congelada é liberada para revisar e reenviar.
- Correção: Fluxos — campos preenchidos por um script do caminho (camposSaida) não são mais apagados ao voltar e reenviar: a análise da margem refeita mantém os valores ajustados pelo Supply.
- Melhoria: teste ponta a ponta do fluxo ARQ-SOL (pacote v21 em docs/exemplos) com dados reais do módulo e os scripts do pacote; com RELATORIO_FLUXO=1 grava temp/relatorio-fluxo-arq-sol.json com cada passo.

## [1.4.62] - 2026-12-29

- Correção: Arquitetura de Soluções — com vários tipos de projeto, trocar de aba na Seleção de kit não perde mais o que foi montado: cada aba guarda o seu rascunho, a aba com alteração não salva fica marcada e Salvar ou Concluir grava todos os tipos de uma vez.

## [1.4.61] - 2026-12-29

- Correção: Arquitetura de Soluções — nas etapas com tela própria (Dados da demanda, Go/No-Go, Seleção de kit, Cálculo de HH, B.O.M. pronto) o painel do fluxo não repete mais as instruções da atividade nem o aviso "Para concluir esta etapa, use…": a tela já explica a etapa e tem o botão.

## [1.4.60] - 2026-12-29

- Melhoria: Arquitetura de Soluções — com mais de um tipo de projeto na demanda, a Seleção de kit e o Cálculo de HH ganham uma aba por tipo (cada tipo montado do zero, com integração e manutenção próprias). O B.O.M. pronto mostra o "Compilado por tipo de projeto" e o total geral (soma dos tipos), que é o valor congelado no envio. Concluir o kit ou o HH exige todos os tipos preenchidos. B.O.M. com um só tipo continua igual.

## [1.4.59] - 2026-12-29

- Melhoria: Arquitetura de Soluções — Tipo de projeto (Dados da demanda) aceita várias opções. Todas ficam na coluna nova dgt_bom_tiposprojeto (rodar criar-fluxo-bom.ps1); a coluna de escolha antiga guarda a primeira. No fluxo ARQ-SOL, várias opções vão como lista (metadado Lista de várias opções). Sem a coluna nova, grava só a primeira, como antes.

## [1.4.58] - 2026-12-29

- Novo: tipo de metadado "Lista (várias opções)" (listaMultipla): caixas de marcar com as opções cadastradas; grava a lista das marcadas (["A","B"]). Em regras de exibição, decisões e filtros de visão vale "contém a opção". Obrigatória = ao menos uma marcada. Scripts recebem a lista em JSON e podem devolver ['A','B']. Disponível no editor de metadados, nos pacotes, na indexação (texto "A; B") e na skill criador-ambiente-dgt. Não existe como coluna de tabela.

## [1.4.57] - 2026-12-29

- Melhoria: Arquitetura de Soluções — na etapa Dados da demanda, os campos extras do fluxo (ex.: flags Locação e Venda) aparecem dentro da seção Identificação da tela, e não mais no painel acima dela.

## [1.4.56] - 2026-12-29

- Novo: tipo de metadado "Flag (caixa de marcação)", também como coluna de tabela. Grava sim/não como o Sim/Não (vale em regras de exibição, decisões, scripts, subprocesso e relatórios); desmarcada = Não; obrigatória = precisa estar marcada (ex.: "Li e concordo"). Disponível no editor de metadados, nos pacotes JSON e na skill criador-ambiente-dgt.

## [1.4.55] - 2026-12-29

- Novo: tabelas dos fluxos — coluna do tipo "Arquivo": cada linha tem o botão "Anexar arquivo" (salvo no SharePoint, na pasta dos anexos do registro) e o nome do arquivo vira link para abrir o documento, inclusive nas etapas só de leitura. Arquivos com o mesmo nome são numerados ("print (2).png"). Vale nos ambientes. Ver docs/pacote-processo.md.
- Melhoria: ambientes — ao consultar uma etapa ou um registro concluído, os campos de tabela aparecem inteiros (antes, só "3 linhas").
- Novo: Fornecedores — aba "Gestão de prestadores terceiros" (permissão nova "Gerencia prestadores terceiros" em Acessos, ou administrador do módulo): documentos de todos os prestadores por empresa ou em lista corrida, com filtros de vencimento (7/15/30/60 dias), cores (vencido/faltando, até 30 dias, em dia) e exportação para Excel, sem CPF. Ver docs/fornecedores.md, seção 7c.
- Melhoria: Fornecedores — Integrações = "Não" exige justificativa na Análise Suprimentos; o Jurídico vê (somente leitura) e a decisão vai para o histórico, o quadro do ciclo e o relatório de homologação. Pacote SUP-HOM atualizado. Ver seção 9f.
- Melhoria: Fornecedores — categorias "Prestador de serviço externo (campo)" (antigo "Terceirizado em campo") e "Prestador de serviço interno" (nova). O nome antigo vale como o externo até a migração (migrar-categorias-fornecedores.ps1, simulação por padrão); PGR e PCMSO valem para as duas; DLL do plugin atualizada (categoria da ficha). Ver seção 9f.
- Melhoria: Fornecedores — lista com coluna e filtro por UF.
- Correção: Fornecedores — "Voltar a pedir documentos" na Análise Suprimentos era bloqueada quando o ciclo pulou "Documentos pendentes" (documentação já completa / avanço automático). A ação vira "Pedir mais documentos" no pacote SUP-HOM (importar e publicar) e o administrador do módulo pode atualizar ciclos em andamento para a versão publicada (botão na aba Homologação). Ver docs/fornecedores.md, seção 7b.
- Correção: Fornecedores — "Enviar ao Jurídico" bloqueado com a ficha assinada registrada à mão em Documentos (assinaturas durante a queda do webhook ou no tipo antigo). Registrar/conferir a ficha assinada marca as declarações como assinadas (origem "registro manual", com histórico) e a trava aceita o documento Vigente. Script corrigir-ficha-assinada.ps1 (simulação por padrão) corrige os casos antigos. Ver docs/fornecedores.md, seção 9.

## [1.4.54] - 2026-12-28

- Novo: ambientes — motor no servidor (Fase 3, parte 1). Plugin IndexarValoresAmbientePlugin mantém dgt_ambientevalor a cada gravação de dgt_valoresjson, venha de onde vier (mesma regra do portal, na mesma transação). Plugin GerarCodigoRegistroAmbientePlugin define o código PREFIXO-ANO-0001 no servidor com contador travado por ambiente (sem códigos repetidos); o portal lê o código definitivo após criar. Rodar criar-tabelas-ambientes.ps1 (colunas dgt_sequencialano, dgt_ultimosequencial, dgt_bloqueiosequencial), atualizar a DLL, registrar os passos (docs/ambientes.md) e usar Reindexar registros uma vez por ambiente.

## [1.4.53] - 2026-12-28

- Novo: Evento de revisão sobre um documento válido abre uma NOVA revisão. Revisão sem letra (Rev.00, Rev.01) é documento válido e nunca é alterada: quando o fluxo chega num Evento de revisão com ela, o portal cria um novo registro de revisão (ex.: Rev.01A, em Elaboração, sem arquivo), o fluxo continua nele e o fluxo da revisão válida termina ali com um passo "Fluxo continua na nova revisão". Rascunhos (com letra, ex.: Rev.01A → Rev.01B → Rev.01) continuam renumerados no próprio registro. O status das etapas passa a ser gravado sempre na revisão do próprio fluxo.

## [1.4.52] - 2026-12-28

- Corrigido: revisão vigente passa a ser imutável. Depois de publicada, o portal não muda mais o status (não volta para Elaboração/Aprovação nem é cancelada) nem o número dela; ao tentar, aparece a mensagem "A revisão Rev.XX já está vigente... crie uma nova revisão". As ações do fluxo (status da etapa, evento de revisão, remover arquivo, publicar) só agem na revisão do próprio fluxo. Na exclusão de documento, a revisão que foi vigente fica inativa mas mantém o status.

## [1.4.51] - 2026-12-23

- Melhoria: ao abrir uma atividade anterior do registro (barra de etapas) e no quadro do Fim, os metadados aparecem como na tela de preenchimento — rótulo em cima, valor numa caixa de campo, a largura configurada no metadado (linha inteira, metade, 1/3...), títulos de seção e regras de exibição —, só que somente leitura. Tabelas aparecem como tabela travada.

## [1.4.50] - 2026-12-23

- Corrigido: registro encerrado passa a mostrar os "Metadados exibidos no fim" da versão publicada do fluxo, mesmo que o registro tenha começado numa versão anterior (antes, campos marcados no Fim depois do início do registro não apareciam e a tela mostrava só "Fluxo encerrado").

## [1.4.49] - 2026-12-23

- Corrigido: voltou a seta ‹ / › que recolhe o painel esquerdo do registro dos ambientes (Dados do documento, Histórico, Ver fluxo). Recolhido, o painel mostra só os ícones e a tela usa a largura toda; a escolha fica guardada no navegador. A seta tinha sumido numa atualização da tela do registro.
- Melhoria: Fornecedores — opção "Providenciado pela DGT" no tipo de documento (ex.: código de ética e conduta): o documento continua no checklist, mas sai dos e-mails de pedido ao fornecedor ("Ficha recebida" e "Documentos pendentes"). Coluna nova dgt_providenciadodgt (rodar criar-tabelas-fornecedores.ps1) e DLL do plugin. Ver docs/fornecedores.md, seção 9e.
- Correção: Fornecedores — webhook do Clicksign recusava a ficha assinada com "assinadoEm inválido" quando a data vinha com fuso (ex.: -03:00): o plugin lia a data do payload entre aspas. Datas ISO do payload passam a ser lidas corretamente (atualizar a DLL do plugin).
- Melhoria: Fornecedores — Configuração não segura do plugin com JSON inválido deixa de passar em silêncio: o plugin usa os padrões, registra no rastreamento (sem o conteúdo) e as consultas, o lote, a consulta manual e o reenvio da ficha mostram um aviso no portal. Chaves obsoletas (clicksignSignatarioDgtNome/Email) são ignoradas e só o nome delas vai ao rastreamento. Referência de todas as chaves em docs/fornecedores.md, seção 4 (atualizar a DLL do plugin).
- Correção: Fornecedores — com os dois tipos de ficha assinada cadastrados ("Ficha cadastral assinada (SUP-CPL-01)" e o antigo "Ficha de Cadastro SUP-CPL-01 assinada"), o plugin escolhia qualquer um; agora usa o ativo com o nome atual. "Criar sugestões" não cria mais o segundo tipo quando o antigo existe. Ver seção 9.
- Melhoria: Fornecedores (documentação) — registro do ajuste no Fluxo 1 do Power Automate (22/12/2026): envelope da ficha só com o representante legal; sequência final do escopo Assinatura_Clicksign. Ver seção 9.
- Melhoria: Fornecedores — a DGT (Suprimentos) deixou de assinar a ficha no Clicksign: o envelope enviado pelo portal tem só o representante legal. clicksignSignatarioDgtNome/Email não são mais exigidos na configuração do plugin (ficam ignorados). Ver docs/fornecedores.md, seções 9 e 9c.
- Melhoria: Fornecedores — "Colaboradores" passa a se chamar "Prestadores terceiros" nos rótulos (botão do detalhe, tela, aba Acessos, Tipos de documento e mensagens). Tabelas, colunas, pasta no SharePoint e o valor gravado "Colaborador" não mudam. Ver docs/fornecedores.md, seção 7c.
- Novo: Fornecedores — etapa opcional "Integrações" na homologação: na Análise Suprimentos o analista responde "Encaminhar para Integrações?"; com "Sim", depois da aprovação do Jurídico o ciclo passa pela tarefa da área SEG ("Integrações concluídas", comentário opcional) antes de concluir. Kanban com a coluna Integrações; ciclos em andamento não mudam. Pacote SUP-HOM atualizado (importar e publicar). Ver seção 7b.
- Correção: Fornecedores — falso alerta de procuração: a comparação do representante com o QSA passa a ser por palavras (ignora de/da/dos, aceita nome do meio faltando e inicial abreviada). Semelhança parcial vira "Conferir" (alerta sem exigir procuração) e Suprimentos pode marcar "Conferido: tem poderes" (histórico registra quem e quando; a consulta CNPJ não sobrescreve). Nomes do QSA continuam sem ser gravados. Ver seção 9b.
- Novo: Fornecedores › Acessos — permissões "Gerencia tipos de documento" (sem ser administrador do módulo) e "Executa consultas manuais", na coluna nova dgt_permissoes de dgt_fornecedoracesso (rodar criar-tabelas-fornecedores.ps1). Ver seção 3.
- Melhoria: Fornecedores — questionário de integridade só com Sim/Não nas telas de edição; fichas antigas com "Não se aplica / Não sei" continuam exibindo o valor. Ver seção 9e.
- Melhoria: Fornecedores — sugestões de tipos: comprovante bancário deixa de ser obrigatório e a ficha SUP-CPL-01 assinada passa a ser (o plugin cria esse tipo como obrigatório). A ficha assinada não entra nos pedidos de documentos ao fornecedor (chega pelo Clicksign). Ver seção 9e.
- Novo: Fornecedores — tipo "Outros anexos" para anexos avulsos (proposta, apresentação, e-mail salvo): vários arquivos, um não substitui o outro, cada um com título. Ver seção 9e.
- Novo: Fornecedores — aba "Anotações" no detalhe do fornecedor: anotações datadas e referências comerciais (empresa, contato, observação), gravadas no histórico; editar e excluir só pelo autor ou administrador. Ver seção 9e.
- Novo: Fornecedores — consultas complementares pela Infosimples (PGFN devedores, dívida ativa estadual, Sintegra, Comprot, MTE processos e transparência salarial), só resumo, com ponto de atenção; lote próprio ("complementares"). CND estadual: rota unificada opcional (rotaEstadualPadrao) para UF sem rota própria, exceto MG, PE, SP e SC. Ver seção 9e.
- Novo: Fornecedores — consulta manual de antecedentes criminais (Polícia Federal), só com a permissão "Executa consultas manuais" (conferida no plugin), texto legal fixo, CPF gravado só mascarado e PDF na subpasta "Consultas restritas" do SharePoint. Ver seção 9e.
- Melhoria: Fornecedores › Ficha — ao lado do "E-mail para pedidos / NF" (item 1), o administrador do módulo tem "Alterar e-mail", "Enviar solicitação de documentos" e "Enviar documento para assinatura". Para quando o fornecedor informa o site no lugar do e-mail: a ficha mostra "! não é um e-mail válido", o diálogo sugere os e-mails dos contatos da ficha, grava o antes e o depois no histórico e, ao salvar, oferece os dois envios na hora. Ver docs/fornecedores.md, seção 9d.

## [1.4.48] - 2026-12-23

- Corrigido: subprocesso que aguarda os registros agora grava quais já terminaram (o painel mostra "✓ terminado" e o retorno chega ao pai) e mostra o motivo quando o fluxo não consegue seguir para a próxima atividade (ex.: erro no script da etapa seguinte ou falta de permissão), em vez de ficar parado sem aviso.

## [1.4.47] - 2026-12-23

- Novo: retorno do subprocesso para o pai (ambientes) — em Subprocesso › "Valores que voltam para este registro": quando cada registro criado termina, Situação, Data em que terminou, Código ou qualquer campo dele voltam para a linha de origem da tabela do pai (ex.: Status, Data da implementação, Evidência e Link nas colunas do 5W2H). O pai segue sozinho quando o último filho termina ou é cancelado. No pacote JSON: subprocesso.retornos. Exemplos: Plano de ação (docs/exemplos/pacote-plano-de-acao-nc.json) e NC com plano de ação (docs/exemplos/pacote-nc-com-plano-de-acao.json).
- Melhoria: skill criador-ambiente-dgt — seção, colunas calculadas e total, modo de cada coluna por atividade, catálogo com cards, registros com revisão e "uma ação por pessoa" via subprocesso com retornos; validador confere retornos e aceita metadados herdados do pai.
- Removido: atividade múltipla (paralela) — o caso "uma ação por responsável" passa a ser feito com subprocesso (um registro de Plano de ação por linha do 5W2H). Etapas que estavam marcadas como múltiplas voltam a ser tarefas comuns; nada é apagado do histórico.

## [1.4.46] - 2026-12-22

- Novo: atividade múltipla (paralela) no fluxo — em Geral e prazo da etapa, "Uma instância por linha de uma tabela": cada linha (ex.: cada ação do plano 5W2H) vira uma instância da atividade para o usuário da coluna escolhida (tipo Usuário), no mesmo registro (sem criar outros documentos). Cada responsável responde os campos da atividade na sua instância (escolhe qual, se tiver mais de uma); a etapa só segue quando todas forem concluídas. No desenho, marcador BPMN ||| e "2 de 3 concluídas"; no registro, o painel das instâncias com responsável, situação e respostas; no histórico, a instância de cada ação; em Pendências, cada um vê só as suas. Visão configurável: todas as linhas e respostas, ou só a sua. No pacote JSON: "multiplo": {tabela, colunaResponsavel, colunaIdentificador, colunaDescricao, visao}.
- Correção: campo de usuário dentro de tabela — a lista de usuários ficava cortada pela rolagem da tabela (com uma linha só, não aparecia). Agora ela abre flutuando sobre a página, logo abaixo da célula.

## [1.4.45] - 2026-12-29

- Melhoria: Arquitetura de Soluções — metadados novos incluídos no fluxo ARQ-SOL pelo editor (ex.: flags Locação/Venda em Dados da demanda, análise de margem na aprovação) passam a aparecer no painel do fluxo também nas etapas com tela própria e na aprovação, e vão junto quando a etapa é concluída pelo botão da tela. Antes o painel escondia todos os campos dessas etapas.

## [1.4.44] - 2026-12-22

- Melhoria: colunas da tabela por etapa (Metadados da atividade › Colunas nesta etapa) passam a ter Obrigatória, Editável, Somente leitura e Não exibir — a obrigatoriedade vale só para a etapa (ex.: Resultado obrigatório na auditoria e opcional na revisão). Quando o campo inteiro está como Somente leitura, a tela explica que é preciso deixá-lo Opcional ou Obrigatório para ter colunas editáveis. No pacote JSON: modoColunas aceita "obrigatoria" e "opcional".
- Novo: cards configuráveis no catálogo (Personalizar telas › Apresentação › Cards): cada card tem nome, cálculo (valor de campo, soma de coluna, soma de coluna × coluna, quantidade de linhas ou conta entre dois cards), formato (R$, número, %, data, texto), "comparar com" (barra e "de X") e "No card da lista". Nas somas, "Se vazia, usar" troca a coluna na linha vazia (ex.: Quantidade Atual → Quantidade). No pacote JSON: telas.catalogo.cards.
- Melhoria: o registro do catálogo não mostra mais a tabela de itens no alto (os itens continuam na tabela do formulário); ficam só os cards e os alertas.
- Correção: no editor do Script, um campo marcado em "Campos que o script pode preencher" que deixou de existir (ex.: a chave mudou ao renomear o campo) aparece em vermelho para desmarcar — antes o aviso "não existe nos metadados" não tinha como ser resolvido.
- Correção: a importação do pacote JSON aceita campos do tipo "titulo" (seção do formulário) — o pacote exportado pelo portal era recusado com 'tipo "titulo" inválido'. Exemplo: docs/exemplos/pacote-auditoria-checklist.json (auditoria com tarefa Script que preenche o checklist com as 18 perguntas padrão).

## [1.4.43] - 2026-12-22

- Melhoria: ajustes e correções internas.

## [1.4.42] - 2026-12-17
- Melhoria: Colunas da tabela mostram a chave de cada coluna (usada em scripts e integrações). Em tabelas já usadas nas etapas, a chave de uma coluna nova não muda ao renomear (ex.: "coluna2").
- Melhoria: Testar script avisa quando o script devolve campos que não estão marcados em "Campos que o script pode preencher" (esses não são gravados).
- Melhoria: a tarefa Script pode preencher campos do tipo Tabela (devolva a lista de linhas em valores). Exemplo: docs/exemplos/script-atualizar-saldo-itens.js desconta a Quantidade Aderida da Quantidade Atual de cada item da ata.
- Melhoria: coluna calculada com soma ou subtração trata coluna vazia como 0 (Quantidade − Aderida sem adesão = Quantidade). Exemplo de script que soma as adesões por item e atualiza a tabela de itens: docs/exemplos/script-atualizar-saldo-itens.js.
- Novo: opção "Total" nas colunas Número e Calculado das tabelas (Processos › Metadados › Colunas da tabela): mostra a linha Σ Total com a soma da coluna no fim da tabela, no preenchimento e na leitura. No pacote JSON: "total": true na coluna.
- Novo: coluna "Calculado" nas tabelas dos metadados (Processos › Metadados › Colunas da tabela): coluna A − B (também +, × e ÷) da mesma linha, recalculada ao digitar e gravada no registro; aceita colunas Número, Data (Data − Data = dias) e outras calculadas. O portal avisa configuração inválida (coluna inexistente, tipo errado, cálculo circular). No pacote JSON: tipo "calculado" com "calculo": {a, operacao, b, casas}.
- Novo: "Registros com revisão" no cadastro do ambiente (Novo/Editar ambiente): o registro nasce Rev.00A e os eventos de revisão do fluxo numeram como nos documentos (sub-revisão, revisão, nova revisão, fechar); a revisão aparece no cabeçalho, nos cards, no histórico e na coluna "Revisão" da lista. No pacote JSON: ambiente.telas.revisao.ativa. O exemplo das atas abre Rev.01A ao revisar e fecha Rev.01 ao concluir.
- Novo: apresentação Catálogo para ambientes (Personalizar telas › Apresentação): mesmo fluxo e mesmas regras, com a lista em cards (valor, saldo, vigência, alertas, etapa) e o painel de itens e saldo no registro; o saldo vem de duas tabelas (itens e consumo, ex.: adesões) e o portal recusa consumo acima da quantidade ao concluir a etapa. Exemplo: atas de registro de preço (docs/exemplos/catalogo-atas.pacote.json).
- Novo: "Colar do Excel" nas tabelas dos formulários: cola linhas copiadas de planilha nas colunas da tabela (aceita 1.234,56 e dd/mm/aaaa).

- Novo: fluxo genérico "Retorno de integrações" (Power Automate, gatilho HTTP) para sistemas de fora devolverem resultados ao portal (ex.: o número da oportunidade criada pela automação da MAAX); grava em Recebimentos de integração e a regra de entrada "avancar" de cada integração decide o que fazer. Criador do fluxo: integracao-crm/power-automate/criar-fluxo-retorno-integracoes.ps1.
- Melhoria: entrada "avancar" acha o registro também pelo id (`registroPortal`) ou pelo código (`codigoPortal`) do registro no portal; a etapa e o botão podem ser informados pelo nome e pelo texto que aparecem no editor do fluxo.
- Melhoria: o script do fluxo recebe o id do registro (`entrada.registro.id`), para enviar a sistemas de fora e receber o retorno.
- Correção: tarefa Script e componente HTML davam "tempo limite" no SharePoint Online: a política de scripts (CSP) bloqueava o script do quadro isolado. O portal agora coloca o nonce da página nas tags <script> do quadro.

- Novo: script scripts/dataverse/excluir-projeto-implantacao.ps1 — exclui um projeto de Implantações pelo nome (ex.: "PROJETO TESTE"), com exclusão lógica igual à do painel (dgt_excluido), simulação por padrão, confirmação digitando o nome e arquivo de IDs para desfazer (-Restaurar). Ver docs/implantacoes.md, seção 12b.
- Melhoria: Fornecedores — scripts/dataverse/limpar-fornecedores.ps1 passa a exigir -Protocolos (ex.: -Protocolos FORN-2026-0001,FORN-2026-0002) e exclui só esses fornecedores e o que é deles (documentos, colaboradores e seus documentos, consultas, histórico, contratos e ciclos de homologação); com -IncluirEmails, só os e-mails desses protocolos. Para se algum protocolo não existir, simula por padrão e pede para digitar os protocolos antes de excluir. Sem -Protocolos o script recusa rodar; -ReiniciarProtocolo, -IncluirTiposDocumento e -IncluirAcessos foram removidos. Ver docs/fornecedores.md, seção 10b.
- Melhoria: Contratos — o botão "Sincronizar agora" saiu (criava um pedido que ninguém processava). O cabeçalho mostra "Sincronização diária às 06h (MaaxBot) · última: dd/mm hh:mm · N contrato(s) lido(s)" e alerta quando passam 30 horas sem sincronização concluída (lista e avisos D-70 podem estar desatualizados). docs/contratos.md descreve o desenho real: MaaxBot → fluxo "DGT - Contratos - Receber do MaaxBot" (sincronização e aviso D-70 na mesma execução).
- Melhoria: Ambientes › Visão geral — os cards de resumo ocupam sempre a largura da tela (sem espaço vazio à direita; quebram para a linha de baixo quando não cabem) e mostram o nome da visão em até duas linhas, sem cortar. Atualizar, Personalizar telas e Configuração foram para o menu ⋮ ao lado de "+ Novo(a)…" (Personalizar telas e Configuração só para quem administra o ambiente).

## [1.4.41] - 2026-12-11

- Novo: Ambientes — valores dos campos no banco para filtros e relatórios. A cada ação do fluxo, os valores do registro são gravados também na tabela dgt_ambientevalor, num lote único (tudo ou nada): uma linha por campo simples (valor em texto, número, data, usuário ou área) e uma por célula dos campos de tabela (com Linha e Coluna). O valor original continua no registro. Na Configuração do ambiente aparece o resumo dos campos gravados e o botão "Reindexar registros" (Administrador do Sistema). Nova fonte de dashboard "Ambientes — valores dos campos" e uso direto no Power BI. Rodar de novo criar-tabelas-ambientes.ps1.
- Correção: importação do pacote JSON passa a manter a "largura" dos campos (antes era descartada).
- Novo: skill criador-ambiente-dgt (docs/skill-criador-ambiente-dgt) — entrevista guiada em 7 fases e gera o pacote JSON de um ambiente completo (metadados, fluxo, matriz campo × atividade, regras de exibição, telas) só depois da confirmação; validador scripts/validar_pacote.py e exemplo docs/exemplos/pacote-nao-conformidades.json (testado no build).
- Novo: tarefa Script chama integrações com DGT.integracao('NOME', dados). Na tarefa, a seção "Integrações liberadas" lista as integrações cadastradas; o script monta os dados e o servidor (Custom API dgt_ChamarIntegracao) faz a chamada com o endereço e o segredo da integração, confere que a tarefa do fluxo libera a integração e devolve { ok, status, dados, texto, mensagem } ao script. Sem regras de autenticação, o segredo vai no cabeçalho x-webhook-token (webhooks da MAAX). No teste do editor nada é enviado. Instalar com instalar-chamar-integracao.ps1.
- Correção: a importação do pacote JSON passa a manter a ação nativa "Criar oportunidade no CIGAM" (antes só mantinha "Lançar B.O.M. no CIGAM").
- Correção: Implantações › Painel da carteira › Fluxo de caixa — o recebimento passa a seguir a regra do Financeiro: NF de implantação emitida no mês de faturamento com vencimento no último dia desse mês, ou seja, o valor entra no próprio mês de faturamento (antes: 1º dia útil do mês seguinte). Ex.: competência jan/27 → faturamento fev/27 → vencimento 28/02/27 → fev/27.
- Novo: Implantações › Painel da carteira — aba Fluxo de caixa (Financeiro): quando e quanto cada projeto recebe, por mês de recebimento (NF até o dia 10 do mês de faturamento e recebimento no 1º dia útil do mês seguinte, a regra do Acompanhamento mensal). Filtros por cliente, projeto, natureza, situação, período e base (previsto vigente, planejado ou vigente x planejado) e "Só entradas novas"; cards (a receber no período e no próximo mês, entradas novas, vigente − planejado); gráfico "Recebimento previsto · carteira" com tooltip por projeto e clique para filtrar; tabelas "Início de recebimento por projeto" e "Fluxo mensal por projeto"; Exportar Excel. Aparece com Painel da carteira e Faturamento (ver); o Excel pede Painel da carteira › Exportar.
- Melhoria: Administrar IA › Limites e consumo — seletor "De [mês] até [mês]" (até 24 meses, com virada de ano) para ver as chamadas e o consumo de cada área no período escolhido; abre no mês atual. O limite mensal e o "uso do limite" continuam sendo do mês atual. Avisa quando o período passa de 25.000 chamadas (totais podem ficar incompletos).
- Novo: Arquitetura › Seleção de kit — bloco "Softwares do projeto" para escolher os softwares Bridgefy: Data (pacote Basic, Business ou Enterprise, que entra com o start e o mensal, ou "cliente já tem plano ativo", mais a quantidade de cada adicional), GO (usuários do app de despacho) e Ela Segura (módulo do GO, por porte do município; bloqueado enquanto os portes não tiverem código CIGAM). Os itens entram na lista "Softwares do projeto" do B.O.M. com o código CIGAM; pendências de cadastro aparecem como aviso.
- Novo: Kits › Softwares — nova aba com os softwares da suíte Bridgefy: GO (7 portes do Ela Segura e o app de despacho) e Data (pacotes Basic, Business e Enterprise, start e mensal, e os adicionais BD04 a BD16), com referência, nome comercial, código CIGAM e situação do cadastro. Item com pendência aparece com selo e o texto da pendência; os portes do Ela Segura aparecem como "Aguardando código (Suprimentos)" e não podem ser escolhidos em B.O.M. nem em proposta. Sem preço, custo ou margem. Os itens ficam na tabela de itens dos kits (tipo software); use "Importar catálogo padrão" para gravá-los no Dataverse. Detalhes em docs/kits-softwares.md.
- Novo: Fornecedores › Documentos — no "Conferir" de um documento recebido por e-mail, o botão "Sugerir com IA" lê o arquivo (PDF, JPG ou PNG até 5 MB) e preenche o tipo, a emissão e a validade com o selo "Sugerido pela IA: confira", e avisa quando o CNPJ do documento não confere com o do fornecedor. Quem confere sempre confirma. Vem desligado: o administrador liga depois da validação de LGPD.
- Novo: Fornecedores › Ficha — botão "Reenviar para assinatura" no item 8 (administrador do módulo), para quando o fornecedor recusou a assinatura, o e-mail estava errado ou um dado foi corrigido. A ficha é gerada de novo no Clicksign com os dados atuais, o envelope anterior em andamento é cancelado, e o item 8 mostra "Aguardando assinatura (reenviada em dd/mm)". O e-mail do representante não fica gravado no portal.
- Melhoria: Fornecedores › Homologação — ao conferir ou descartar o último documento "A conferir", se não faltar nem estiver vencido nenhum documento obrigatório da empresa, a homologação avança sozinha de "Ficha recebida" ou "Documentos pendentes" para "Em análise (Suprimentos)", com registro no histórico. Se ainda faltar algo, aparece o aviso "Ainda faltam: …" e o ciclo fica onde está. Quem não responde pela etapa recebe o aviso para pedir o avanço a quem responde.
- Correção: Implantações › Importar vistoria com "Excluir do projeto" os pontos que não estão na planilha — os pontos novos passam a ser gravados primeiro e os antigos só são excluídos depois que a gravação deu certo; se a gravação falhar, nada é excluído. Antes, quando todos os pontos saíam, a importação excluía os antigos e parava antes de criar os novos, e o projeto ficava sem pontos (ex.: 11444).
- Melhoria: Implantações › G3 — o botão "Implantação dos pontos" e o "Número de pontos" aparecem sempre. Projeto sem pontos mostra como criar: definir a quantidade (cria a etapa "Implantação dos pontos" com Infraestrutura, Energia, Link, Ajuste, Ativação e Handover) ou importar a vistoria (cada linha vira um ponto).

- Novo: Contratos — novo módulo (menu Contratos, liberado em Usuários e acessos) que substitui o relatório "Contratos de Cobrança próximos da data de término": abas Vencendo (término em até 180 dias e vencidos, com dias em vermelho/amarelo/azul), Pendências (contratos sem esfera) e Todos os contratos; filtros por esfera, faixa, unidade, solução e busca; detalhe com observação completa, histórico de avisos e de oportunidades; exportação para Excel.
- Novo: Contratos — esfera do contratante pelo tipo de empresa do CIGAM (10 Público, 15 Privado); sem esfera vira pendência, e o administrador do módulo classifica como Público ou Privado (o objeto do contrato só sugere). A escolha fica no portal e já vale para o próximo aviso.
- Novo: Contratos — regra do aviso por e-mail 70 dias antes do término (um por contrato e término; aditivo gera novo aviso) testada no portal; o envio é pelo fluxo agendado "DGT - Contratos - Aviso D-70" e pela fila de e-mails do portal (docs/contratos.md).
- Novo: Contratos — cabeçalho com a última sincronização concluída (e aviso se a mais recente falhou) e botão "Sincronizar agora" para o administrador do módulo; a leitura do CIGAM vem na fase 2.
- Novo: Contratos — link direto ?pagina=contratos&contrato=<código> (e-mail do aviso) abre o contrato; aviso no canto da tela "N contrato(s) sem esfera aguardando classificação" para o administrador do módulo (configurável em Meu perfil › Avisos).
- Novo: Contratos — botão "Criar oportunidade" (Dynamics para público, RD Station para privado) já na tela, desabilitado até a fase 4 ("Disponível na fase 4").
- Script: rodar criar-tabelas-contratos.ps1 (tabelas dgt_contrato com a chave alternativa dgt_chave_contrato, dgt_contratooportunidade e dgt_contratosincronizacao).

## [1.4.40] - 2026-12-10

- Melhoria: ajustes e correções internas.

## [1.4.39] - 2026-12-08

- Melhoria: ajustes e correções internas.

## [1.4.38] - 2026-12-08

- Melhoria: ajustes e correções internas.

## [1.4.37] - 2026-12-08

- Novo: Integrações › entrada do tipo "avançar" — um sistema de fora conclui a etapa de espera ("Aguardando …") de um registro que já existe, achado por um campo (ex.: idOportunidadeCrm), gravando os dados recebidos; o servidor confere o recebimento antes de aceitar. Novo marcador {pastaAnexos} nas saídas (link da pasta de anexos do registro). Usado pela Proposta Técnica: o CRM avança as esperas "Aguardando CRM" ao enviar a DEIP e ao concluir a Apresentação de Soluções.

- Melhoria: Fornecedores — documentos passam a ser gravados no site próprio Gestão de Fornecedores (acesso restrito), em Documentos Compartilhados › Fornecedores › <fornecedor (código)> › Colaboradores/<colaborador (código)>, Homologação, Contratos e Docs antigos. Ao renovar um documento, o arquivo da versão anterior vai para Docs antigos (do fornecedor ou do colaborador). Ajustar nos fluxos do Power Automate o site e a pasta de destino dos anexos.

- Novo: Implantações › Assistente IA — pode PROPOR 6 alterações (concluir atividade, registrar início, atribuir responsável, observação na atividade, criar ação da carteira, concluir ação da carteira). Cada uma aparece num cartão com Confirmar/Cancelar e só grava ao confirmar, com as permissões de quem confirmou (Projetos › Editar), entrando no Histórico de atividades. A IA nunca grava sozinha.

- Novo: Fornecedores — ficha assinada no Clicksign: ação "receberFichaAssinada" no plugin (documento Vigente "Ficha cadastral assinada (SUP-CPL-01)", declarações assinadas, histórico; o mesmo envelope não duplica). Ficha do Forms sem a pergunta de aceite fica "Aguardando assinatura". Aba Ficha mostra "Assinadas em dd/mm/aaaa (Clicksign)" com link; relatório de homologação cita a situação. No ciclo "Cadastro inicial", Suprimentos só envia ao Jurídico com a ficha assinada. Registro CLICKSIGN no script de integrações (sem segredo).
- Melhoria: Fornecedores — fornecedor Suspenso ou inativo não recebe pedido de documentos, consultas (manuais e nos lotes) nem abertura de ciclo; ao reativar, o portal sugere abrir um ciclo "Atualização periódica".
- Novo: Fornecedores — revisão periódica da base na Visão geral e em Pendências ("Revisão vencida" e "Revisão em até 30 dias"), com atalho para abrir o ciclo de atualização periódica; validade padrão de 6 meses quando a aprovação não informa.
- Novo: Fornecedores — representante legal da ficha comparado ao QSA da Receita (só o resultado é gravado): "Não consta" mostra o alerta de procuração e exige o documento "Procuração / instrumento de poderes".
- Novo: Fornecedores — certidão de improbidade administrativa (CNJ) pela Infosimples, só por CNPJ (rota configurável).
- Melhoria: Fornecedores — Infosimples 611 com mensagem própria; no lote, a certidão com 2 erros 611 seguidos não é tentada de novo.
- Melhoria: Fornecedores — botão "Devolver a Suprimentos" em âmbar (não parece reprovação).
- Script: rodar de novo criar-tabelas-fornecedores.ps1 (coluna dgt_representanteqsa, dgt_declaracoes com 4000 caracteres, tipos "Ficha cadastral assinada (SUP-CPL-01)" e "Procuração / instrumento de poderes") e criar-integracoes-configuracao.ps1 (registro CLICKSIGN); atualizar a DLL do plugin.

- Melhoria: Implantações › Equipes de campo › Programar por período — a distribuição entre os dias passa a ser por atividade, e não por ponto: cada atividade marcada ocupa um lugar ("Atividades por dia"), na ordem da rota e, dentro do ponto, na ordem do cronograma (ex.: 1 ponto com Ajuste e Ativação em 5 dias = Ajuste no 1º dia e Ativação no 2º). A revisão mostra as atividades de cada dia.

- Correção: Implantações › Implantação dos pontos — o menu do ponto (modalidade e responsabilidades), o menu de etapa do ponto e o sinaleiro de risco do cronograma não saem mais da tela nas linhas do fim da lista: abre para cima quando falta espaço e rola por dentro quando é maior que a tela.

- Correção: Implantações › Cronograma — grupo com uma atividade de mesmo nome (atividade-resumo, mostrada como a própria linha do grupo e sem datas editáveis) não fica mais preso abaixo de 100%, "Em andamento" ou "atrasado" com todas as atividades filhas concluídas: a atividade-resumo deixa de entrar no %, status, realizado, atraso e curva do grupo, da etapa, do projeto e da carteira (ex.: 11121, grupo 3.1).

## [1.4.36] - 2026-12-07

- Melhoria: ajustes e correções internas.

## [1.4.35] - 2026-12-07

- Novo: Integrações › cadastro completo — “+ Nova integração” com modelos (Dynamics/Dataverse com Entra ID, API com chave no cabeçalho, só recebimento, ou só endereço e segredo para plugin dedicado); lista com o estado de cada integração (endereço, segredo, entradas e saídas); abas Dados, Segredo, Regras do conector e Monitoramento; editor visual das regras (ambientes e áreas em listas, eventos, de/para e corpo com marcadores) com modo JSON; desativar/reativar sem apagar o histórico; “Verificar configuração” passa a pedir um token ao Entra ID (sem chamar o sistema de fora); as regras são validadas também no servidor e registram quem e quando alterou. Requer a DLL nova (GerenciarIntegracaoPlugin) e rodar de novo scripts/dataverse/criar-integracoes-conector.ps1.
- Novo: Integrações › conector — cada integração passa a ter regras de entradas e saídas (JSON validado na tela, sem segredos): um sistema de fora grava um pacote em Recebimentos de integração e o portal cria o registro no ambiente indicado, com o fluxo iniciado e os campos preenchidos; quando o registro começa, muda de etapa, conclui ou é cancelado, o plugin IntegracaoSaidaPlugin avisa o sistema de fora (autenticação Entra ID com o segredo protegido). Recebimentos e falhas de envio (registradas em Erro de Automação) aparecem na tela, com Reprocessar. Requer scripts/dataverse/criar-integracoes-conector.ps1, o registro dos plugins ProcessarEntradaIntegracaoPlugin e IntegracaoSaidaPlugin e docs/integracoes-conector.md.
- Novo: link direto para um registro de ambiente: <página do portal>?ambiente=<chave>&registro=<id> (usado pelo CRM para abrir a Proposta Técnica).
- Novo: integração CRM-DYNAMICS — a oportunidade na etapa Diagnóstico técnico abre a Proposta Técnica no portal e recebe de volta a situação, a etapa, o código e o link.
- Melhoria: Implantações › Painel da carteira — situação dos projetos (rosca "Status em aberto", cores e filtros) com nova prioridade: 1) Fora do prazo contratual (prazo de implantação com os aditivos de prazo vencido); 2) Atenção (prazo contratual em até 15 dias ou cronograma vigente terminando depois do prazo); 3) Atraso administrativo (marcado no painel do projeto); 4) Em atraso (ações da carteira vencidas ou atividades do cronograma vencidas e não concluídas — as ações passam a contar e o limite/T.A.D. deixam de entrar aqui); 5) Dentro do prazo (antes "No prazo").
- Novo: Implantações › Físico x financeiro e Controladoria — o previsto de faturamento (planejado e vigente) passa a ser digitado, mês a mês, no Físico x financeiro de cada projeto (botão "Editar previsto", para quem edita o faturamento). Não há mais cálculo automático pelo cronograma e pelo T.A.D.; a Controladoria lê esses valores como estão (fluxo de caixa da carteira e de cada projeto). Projeto sem previsto digitado fica sem previsto; o card Previsto da Controladoria conta esses projetos e os que têm boletim no período aparecem marcados na tabela. O editor tem "Preencher com o cálculo atual" (ponto de partida), "Copiar planejado para o vigente" e preenchimento por intervalo de meses; o previsto fica num registro próprio do projeto (config/previsto, permissão de Faturamento) e cada gravação entra no Histórico de atividades. A 1ª parcela cheia prevista do Painel da carteira também passa a sair do previsto vigente digitado.
- Melhoria: Implantações › Físico x financeiro — o realizado do projeto mostra todo o faturado, também na locação depois da 1ª parcela cheia, para fechar o fluxo de caixa.
- Correção: Implantações › Painel da carteira — os números de cada projeto usam sempre a revisão em vigor do cronograma; a revisão escolhida na tela de um projeto não interfere mais nos outros.
- Correção: Implantações › Controladoria — a coluna do projeto não fica mais sobreposta pelos valores ao rolar a tabela para o lado (linhas de aumento da recorrência).
- Melhoria: Implantações › Painel da carteira (Administrativo e Controladoria) — clicar num projeto pergunta "Deseja acessar o projeto…?" antes de sair da carteira. A barra de projetos continua abrindo direto.
- Novo: Implantações › Gestão de equipes › Equipes de campo — cada equipe tem um supervisor (pessoas do subsetor Implantação, ex.: Leonardo Sauter e André Torres), escolhido em "Gerenciar equipes", e a agenda ganhou o filtro "Supervisor" (todos por padrão).

## [1.4.34] - 2026-12-01

- Novo: Fornecedores — aba "Acessos" (administrador do módulo): define, pessoa a pessoa, quem vê os colaboradores dos terceiros — Não vê (sem o botão Colaboradores e sem as linhas do histórico sobre eles), Vê sem CPF (padrão; o CPF nem é lido) ou Vê tudo. Administradores veem sempre tudo. Rodar de novo criar-tabelas-fornecedores.ps1 (tabela dgt_fornecedoracesso) e dar Ler a todos do módulo e Criar/Gravar ao administrador do módulo.
- Melhoria: Fornecedores — limite de requisições do Portal da Transparência no plugin: intervalo mínimo entre chamadas pela configuração "transparenciaMaxPorMinuto" (padrão 150/min); HTTP 429 encerra as chamadas restantes da execução e os fornecedores não consultados ficam "Não consultado", sem resultado nem data da última consulta, para o próximo lote; o lote também para quando o tempo da execução não comporta a próxima chamada e devolve os pendentes. Atualizar a DLL no Plugin Registration; no fluxo de reconsulta de sanções, parar o "Fazer até" quando limiteAtingido = true.

## [1.4.33] - 2026-11-27

- Melhoria: Arquitetura de Soluções — histórico do B.O.M. sempre visível no fim da tela (ações, decisões, devoluções, comentários, etapas iniciadas com responsáveis e prazo, quem e quando).
- Melhoria: Arquitetura de Soluções — fora da atividade atual, as telas ficam só para consulta (inclusive notas, justificativas, parecer e anexos da Matriz Go/No-Go). Removidos os botões de atalho entre telas ("Ver a Seleção de kit", "Ver o Cálculo de HH", "Ir para…"): a navegação é pela barra de etapas.

- Melhoria: Arquitetura de Soluções — fluxo ARQ-SOL refeito com decisões: cada atividade tem uma única saída e uma decisão (gateway) distribui os caminhos (avançar, voltar, ajustar, encerrar, aprovar, devolver). Botão "Atualizar o fluxo em Processos" cria a nova versão para quem já tinha o modelo antigo.
- Melhoria: Arquitetura de Soluções — o B.O.M. segue sempre o fluxo publicado: ao publicar uma versão nova, os B.O.M. em andamento passam para ela na mesma etapa (prazo, valores e histórico mantidos). Com o fluxo ativo, nenhuma tela altera dados fora do fluxo, nem quando o fluxo do B.O.M. não pôde ser lido.

- Novo: Arquitetura de Soluções — botão "Criar o fluxo em Processos" (Administrador): cria o processo ARQ-SOL, os campos e o fluxo padrão do B.O.M. pelo importador de Processos, publicado ou como rascunho. O fluxo passa a aparecer em Processos → Fluxos, onde é alterado pelo editor. A visão geral mostra o que falta (processo, fluxo publicado, coluna) e o atalho "Abrir em Processos".

- Novo: Arquitetura de Soluções — o B.O.M. passa a seguir o fluxo do processo ARQ-SOL (motor de fluxos): cada B.O.M. tem a própria instância, com etapa atual, responsáveis, prazo em dias úteis (selo de atraso) e histórico de ações, comentários e decisões. As telas do módulo continuam sendo o lugar de preencher; o botão de conclusão de cada tela grava os dados e avança o fluxo no mesmo clique.
- Novo: Arquitetura de Soluções — aprovação do B.O.M.: o envio deixa o B.O.M. "Aguardando aprovação"; o aprovador (configurável no editor do fluxo, padrão: Gestor da área) aprova ou devolve com comentário obrigatório para B.O.M. pronto, Seleção de kit ou Cálculo de HH. A devolução libera a lista congelada e guarda o envio anterior.
- Novo: Arquitetura de Soluções — Go/No-Go no fluxo: o resultado calculado pelo módulo direciona GO, GO com restrição (parecer obrigatório para liberar o kit) e NO-GO (encerrar a demanda ou reabrir a análise).
- Melhoria: Arquitetura de Soluções — visão geral com os filtros "Aguardando você", "Aguardando aprovação" e "Aprovados" e a coluna "Prazo da etapa". Só os responsáveis pela etapa atual alteram os dados dela; ações simultâneas na mesma etapa são gravadas uma só vez.
- Correção: digitar ":" (teclado ABNT2) ou "?" em campos do portal não abre mais o diálogo "Atalhos de teclado" do SharePoint.
- Melhoria: Fornecedores — CND Federal: quando a PGFN está instável (Infosimples 611, 615 e similares), o plugin tenta de novo pela emissão nova na mesma chamada; a mensagem de instabilidade vale para todos esses códigos. Rotas estaduais aceitam {uf}.
- Correção: ":" (teclado ABNT2) não abre mais os "Atalhos de teclado" do SharePoint em nenhum lugar da página, nem fora de campos; nos campos do painel de Implantações (shadow root), ":" e "?" também ficam protegidos. O "?" de verdade fora de campos continua abrindo os atalhos.
- Novo: Fornecedores — botão "Editar dados da ficha" (administrador do módulo): solicitação, dados declarados, contatos, enquadramento tributário, textos de integridade e declarações (item 8), com antes → depois e motivo no histórico.
- Novo: Fornecedores — botão "Solicitar documentos" na aba Ficha (administrador do módulo): escolhe os documentos (pendentes já marcados); o pedido vai sempre para o "E-mail para pedidos / NF" da ficha e sempre de fornecedores@ (fila de e-mails, protocolo no assunto) e fica no histórico. O pedido automático é só o primeiro e-mail (Fluxo 1); desligar o D2 no Power Automate.
- Melhoria: Fornecedores — e-mail dos documentos passa a ser fornecedores@dgt.com.br (tela da ficha e documentação).
- Novo: script scripts/dataverse/limpar-fornecedores.ps1 para limpar os dados de teste do módulo Fornecedores (simula por padrão).
- Novo: Fornecedores — notificações nativas da homologação (fila padrão de e-mails, dgt_implemail): "Quando a atividade começar" nas 4 etapas do SUP-HOM e evento "Resultado da homologação" para a área Supply, já no pacote; aviso "Nova ficha" para a área Supply gravado pelo plugin. Criação tardia da instância e migração de ciclo antigo não notificam. Os e-mails levam o remetente "fornecedores" (coluna nova dgt_remetente) para sair de fornecedores@ quando o fluxo central tiver a caixa.
- Novo: Fornecedores — relatório de homologação em PDF: botão "Gerar relatório" no card (prévia com a fase atual) e geração automática na conclusão (relatório final, registrado como documento "Relatório de homologação"). Salvo na pasta do fornecedor › Homologação e listado em "Relatórios emitidos". Sem dados bancários e sem CPF; CNPJ só para quem tem o perfil de campo.
- Novo: Fornecedores — tipos de documento de colaborador cadastráveis (Tipos de documento › Colaborador), cada um obrigatório para todos os colaboradores ou opcional. Pendência: obrigatório faltando ou vencido; opcional só quando vence. ASO e NR aplicável criados pelo script; registros antigos continuam valendo.
- Melhoria: Processos — no pacote JSON, destinatário de notificação do tipo Área aceita a sigla ("area": "SUY"), como os responsáveis.
- Correção: Fornecedores — as notificações configuradas no processo SUP-HOM não eram enviadas (o serviço da homologação não usava o despachante de notificações do motor).
- Atenção (deploy): Fornecedores — rodar de novo scripts/dataverse/criar-tabelas-fornecedores.ps1 (tipos de colaborador, relatórios, remetente na fila); aplicar as notificações no SUP-HOM (reimportar o pacote ou "Aplicar alterações" no editor); Criar e Ler (nível Usuário) em dgt_implemail para Suprimentos e Jurídico, com o fluxo de e-mail central ativo; Jurídico: permissões nas tabelas, módulo liberado, gravação na pasta Contratos Fornecedores e perfil de campo do CNPJ (docs/fornecedores.md, seção 3).

## [1.4.32] - 2026-11-25

- Melhoria: Arquitetura de Soluções — Cálculo de HH: ao responder "Sim", o valor HH de desenvolvimento vem preenchido com R$ 350,00 e o valor do ponto da manutenção com R$ 96,92 (editáveis).
- Melhoria: Arquitetura de Soluções — Cálculo de HH do B.O.M. e componente de HH dos fluxos não mostram mais HH por ponto, pontos e HH dos pontos (derivam de salários). Os cálculos continuam; "Cobre o HH?" mostra só Sim/Não, sem a diferença em R$.
- Correção: Arquitetura de Soluções — B.O.M. pronto: o botão "Baixar PDF" gera e baixa o arquivo .pdf na hora (jsPDF), com capa, indicadores, itens, alterações nos kits, integração/manutenção, totais do projeto e numeração de páginas. Antes abria uma janela de impressão, bloqueada como pop-up e sem download.
- Novo: Arquitetura de Soluções — o Cálculo de HH usa o valor total dos itens da Seleção de kit (preços do CIGAM) no lugar do custo digitado: calcula o valor pelo % fixo de Implantação (7%) e Supply (0,5%), mostra se esse valor cobre o HH dos pontos e soma os "Totais do projeto" (itens + Implantação + Supply + integração + manutenção). Os totais aparecem no B.O.M. pronto (indicador, tela e PDF) e são congelados no envio para aprovação.
- Novo: Arquitetura de Soluções — Cálculo de HH: perguntas "Tem integração?" (nº de horas × valor HH de desenvolvimento + taxa BDI) e "Tem contrato de manutenção?" (nº de pontos × valor do ponto). Com "Sim", abrem as colunas para preencher e o total. As respostas ficam gravadas no B.O.M. (quem salvou e quando), são obrigatórias para avançar e aparecem no B.O.M. pronto e no PDF.
- Melhoria: Arquitetura de Soluções — na tabela do Cálculo de HH do B.O.M., as áreas passam a ser Implantação (% fixo 7%) e Supply (% fixo 0,5%). O menu Cálculo de HH não muda.
- Novo: Arquitetura de Soluções — Seleção de kit: cada item do kit gerado pode ser trocado por outro (do catálogo ou informado à mão) ou cancelado, com motivo obrigatório. O item removido aparece riscado e o novo destacado, com quem fez e quando; quantidade igual à do item removido (acompanha o kit) ou outra por ponto.
- Novo: Arquitetura de Soluções — histórico das alterações de itens por ponto (quem, data e hora, motivo, situação). Desfazer não apaga: a alteração fica registrada como desfeita, com quem desfez e quando. Alteração cujo item saiu do kit (configuração mudou) fica como "não aplicada", com aviso.
- Novo: Arquitetura de Soluções — B.O.M. pronto mostra, no kit de cada ponto, o item removido e o adicionado com o histórico; selo "substituto" na lista de itens; seção "Alterações nos kits" na tela e no PDF. O histórico é congelado junto no envio para aprovação.
- Novo: dashboards criados pela IA respeitam o acesso de quem cria — a IA só monta indicadores com as fontes de dados que o usuário pode ver.
- Melhoria: ajustes na criação de dashboards pela IA (instruções do assistente, tela de criação e exibição na página Indicadores).

- Novo: Kits e B.O.M. — consulta e atualização de preços de itens pela integração com o CIGAM, com plugin no servidor, testes e documentação das APIs de consulta.
- Novo: Processos — tela Desenhos de Processo, com componentes de desenho e serviço para armazenamento e consulta dos desenhos vinculados aos processos.
- Melhoria: Arquitetura de Soluções — montagem do B.O.M. e catálogo de itens atualizados para contemplar os valores provenientes do CIGAM.
- Melhoria: testes da montagem do B.O.M., dos complementos de HH e da integração de preços com o CIGAM.
- Melhoria: navegação e permissões de rota atualizadas para contemplar Desenhos de Processo.
- Novo: script scripts/dataverse/criar-tabela-desenhos-processo.ps1 para criação da estrutura de armazenamento dos desenhos no Dataverse.

## [1.4.30] - 2026-11-23

- Novo: Fornecedores — homologação no motor de fluxos (processo SUP-HOM, Processos → Fluxos): Ficha recebida → Documentos pendentes → Análise Suprimentos → Análise Jurídico → Homologado/Reprovado. Responsáveis por área (Suprimentos e Jurídico); quem decide é o Jurídico (Aprovar, Aprovar com ressalvas, Não homologar → Reprovado, Devolver a Suprimentos). Pacote para importar: docs/exemplos/pacote-homologacao-fornecedor.json. Piloto: quem pode agir é conferido no navegador.
- Novo: Fornecedores — aba Pendências ("Aguardando você"): ciclos em que o usuário responde a etapa atual.
- Melhoria: Fornecedores — kanban de homologação só para visualização (inclusive para o administrador): sem arrastar, sem ← / → e sem "Mover para"; o card mostra etapa, tempo na etapa, prazo e quem responde. A etapa só muda pelos botões do fluxo, com comentário e histórico.
- Novo: Fornecedores — contratos do fornecedor (nome, projeto, assinatura, vigência, arquivo), com aba no fornecedor e visão geral no módulo; filtro por projeto e por vencimento; encerrar em vez de excluir.
- Novo: Fornecedores — Conferir → Contrato: o arquivo recebido por e-mail (ex.: retorno do Clicksign) vira contrato com o mesmo arquivo e sai da fila como "Convertido em contrato".
- Novo: Fornecedores — colunas para os avisos do Power Automate (etapa da homologação, documentos pendentes, avisos de vencimento) e instruções dos fluxos 2b (retorno do Clicksign), D2 (aviso de etapa) e D3 (vencimentos ao fornecedor e de contratos) em docs/fornecedores.md.
- Atenção (deploy): rodar de novo scripts/dataverse/criar-tabelas-fornecedores.ps1, atualizar a DLL dos plugins (o ciclo aberto pela ficha já sai com a área Suprimentos; nova chave opcional "areaSuprimentos" na Configuração não segura), importar e publicar o processo SUP-HOM e vincular as pessoas às áreas Suprimentos e Jurídico.
- Novo: Fluxos — aba Notificações nas atividades: avisa os responsáveis da atividade por e-mail quando ela começa ou é concluída (opcional: só para certos botões, ex.: Reprovar). Caixa "Notificar também via Teams" envia também uma mensagem no chat do Teams de cada responsável. Assunto e mensagem aceitam marcadores ({registro}, {etapa}, {acao}, {comentario}, {prazo}, {link}, {campo:chave}...).
- Novo: Fluxos — evento de notificação (círculo com carta) na paleta do editor: ao passar por ele, o fluxo envia a notificação configurada (autor, área, usuário, campo Usuário ou e-mails fixos; e-mail e/ou Teams) e segue sem parar. Duplo clique abre a configuração. Também no pacote JSON do processo (`notificacoes`).
- Novo: sino de notificações no cabeçalho, com o número de avisos não lidos; abre a lista dos últimos avisos (fluxo, treinamentos, orçamento, licitações), leva ao destino e marca como lido.
- Melhoria: as notificações usam a fila de e-mails existente (dgt_implemail, tipo "notificacaoFluxo"), uma linha por destinatário e sem duplicar; o fluxo de e-mail atual não muda. Falha ao registrar a notificação não desfaz a ação do fluxo (aviso na tela).
- Atenção (deploy): dar Criar e Ler (nível Usuário) em "E-mails de implantações" (dgt_implemail) aos perfis Colaboradores, Gestores e Administradores, e criar o fluxo "DGT - Notificações Teams" (filtro dgt_status eq 'PendenteTeams'). Passo a passo em docs/notificacoes-fluxo.md.
- Melhoria: RH e Pessoas — certificações, declarações e terceiros passam a gravar também o vínculo com os cadastros de fabricante e área (o texto continua igual). Lista de áreas vem do cadastro de áreas; aviso quando o fabricante digitado não está cadastrado.
- Novo: RH e Pessoas — terceiro pode ser vinculado a um colaborador de fornecedor (campo opcional). O RH vê só nome, função e fornecedor; CPF, ASO e NR continuam apenas em Fornecedores.
- Melhoria: Registros de Oportunidade — o fabricante passa a oferecer também os fabricantes do cadastro e grava o vínculo com o cadastro (validade e filtros não mudam).
- Atenção (deploy): rodar scripts/dataverse/criar-colunas-alinhamento.ps1 e migrar-referencias-alinhamento.ps1 (ver docs/alinhamento-tabelas.md, fases 3 e 5). Sem as colunas, o portal funciona como antes.

## [1.4.28] - 2026-11-17

- Novo: Fornecedores — homologação em kanban (Ficha recebida → Documentos pendentes → Em análise → Aguardando Jurídico → Homologado/Reprovado), um card por ciclo; ciclo concluído fica somente leitura e renovação abre um ciclo novo. A ficha recebida pelo formulário abre o ciclo sozinha. Aba Homologações com o quadro de todos os fornecedores.
- Novo: Fornecedores — botão Colaboradores: colaboradores do prestador (nome, função, CPF protegido, observações) com ASO e NR aplicável, validade e versões.
- Novo: Fornecedores — documentos recebidos por e-mail (com o protocolo) entram sozinhos como "A conferir": a analista abre o arquivo, escolhe o tipo e as datas (Conferir) ou descarta. Fila na aba Documentos e na Visão geral; "A conferir" não conta como documento entregue. Novas ações do servidor para o fluxo do e-mail: localizarProtocolo e receberDocumentos.
- Novo: Fornecedores — certidão CEAT (ações trabalhistas, TRT da sede) pela Infosimples; RS (TRT4) já configurado, demais TRTs por rota.
- Novo: Licitações — tarefa do ClickUp com os prazos Análise Inicial (7 dias úteis antes do pregão) e Análise Técnica (6 dias úteis antes). Botão "⚡ Urgente" no parecer Participar e no Acompanhamento: define só a prioridade Urgente.
- Melhoria: Licitações — prazos SLA do ClickUp com piso (data de acionamento + 1 dia útil) e teto (pregão − 1 dia útil); Impugnação respeita o limite legal (3 dias úteis antes do pregão) e, fora dele, fica vazia com a etiqueta "impugnacao-fora-do-prazo". Prazos às 18:00 (Brasília). Data de acionamento gravada uma vez na criação; o "Atualizar campos" recalcula a partir dela, nunca de hoje. Feriados extras (municipais, pontos facultativos) configuráveis no plugin, somados aos nacionais. Edital sem encerramento: tarefa com a etiqueta "sem-data-pregao".
- Melhoria: Licitações — todos os campos personalizados vão no mesmo POST de criação da tarefa (a automação de criação do ClickUp já os encontra preenchidos).
- Atenção (deploy): o plugin do ClickUp NÃO grava mais o vencimento (due_date), nem na criação nem no "Atualizar campos". O vencimento passa a depender das automações do ClickUp, que precisam estar ajustadas no deploy.
- Limitação conhecida: o encerramento do PNCP é interpretado como horário de Brasília; editais de MT (e outros fusos) podem ter 1h de diferença na Data Pregão. Os prazos (dias de calendário, às 18:00) não são afetados.
- Novo: Implantações — botão "Configurar IA" no Assistente (só administrador do módulo): define o comportamento das respostas, com versões. Padrão novo: respostas objetivas para a diretoria (resposta direta + até 5 tópicos, sem reproduzir gráficos e listas que o painel já mostra).
- Correção: Implantações — o Assistente não corta mais a resposta com o aviso "Resposta interrompida por tamanho": quando o limite é atingido, o portal pede a continuação e entrega o texto inteiro.
- Correção: Implantações — caixa de pergunta do Assistente com tamanho normal (antes herdava a altura mínima de 170px dos diálogos).
- Novo: colunas de tabela por atividade — no campo de tabela de cada etapa, cada coluna pode ser editável, somente leitura ou não exibida (ex.: o auditor não vê o Grau da NC; a coordenação vê o Resultado só para leitura). Colunas ocultas mantêm os valores e não são exigidas na etapa. Também no pacote JSON (`modoColunas`).
- Correção: subprocesso com "Aguardar todos serem concluídos" seguia na hora quando o fluxo voltava a ele e as linhas já tinham registro ("nenhum documento criado — fluxo retomado"), mesmo com os registros anteriores em andamento; agora a nova passagem espera também os registros/documentos ainda abertos (ambientes e documentos).
- Melhoria: "Documentos relacionados" do registro em cartões clicáveis, com situação e etapa atual de cada referência; o link abre o registro (inclusive em outro ambiente, ex.: RNC em Não Conformidades) ou o documento.
- Melhoria: edição direta do fluxo — a versão em uso abre já editável; "Aplicar alterações" grava, publica e leva os registros em andamento dos ambientes para o desenho novo, na mesma etapa e sem reiniciar o prazo. O rascunho continua disponível ("Criar rascunho") para mudanças grandes.
- Correção: subprocesso em registros de ambiente — antes era ignorado (...)

## [1.4.27] - 2026-11-16

- Novo: criação de dashboards com apoio de IA, permitindo gerar estruturas iniciais a partir das fontes disponíveis no portal.
- Novo: editor visual de dashboards para ajustar componentes, indicadores e organização das informações.
- Novo: plugin no servidor para geração de dashboards com IA.
- Novo: documentação e scripts de configuração da criação de dashboards por IA no Dataverse.
- Novo: exemplo de dashboard para Treinamentos, disponível como modelo de referência.
- Novo: integração de valores e preços do CIGAM com a estrutura de Kits/B.O.M.
- Novo: scripts para criação das colunas de valores do CIGAM e diagnóstico das tabelas e colunas do Dataverse.
- Melhoria: módulo Indicadores ampliado com novas fontes de dados, modelos de dashboard e recursos de edição.
- Melhoria: gráficos e visualização dos dashboards atualizados para suportar os novos modelos e fontes de informação.
- Melhoria: catálogo de Kits atualizado para utilizar informações de valores e preços integradas.
- Melhoria: identidade visual do portal centralizada com novos tokens de design para padronização das telas.
- Melhoria: documentação técnica de IA e dashboards ampliada com orientações de configuração e uso.
- Novo: filtros de período (de mês / até mês) e por campo (até 4 listas, ex.: status, tipo, responsável) nos dashboards; valem também para a IA do painel.
- Melhoria: fontes de documentos com processo, datas e meses de cadastro e abertura, etapa e situação do fluxo, motivo e retreinamento; nova fonte "Documentos — histórico de revisões do ano" (aprovação, vigência e dias até aprovar).

- Novo: Fornecedores — certidões automáticas pela Infosimples (CND Federal, FGTS, CNDT; estadual e municipal por rota configurável): certidão regular entra sozinha em Documentos, irregular vai para Consultas e histórico; lote diário renova as que vencem. Token na Configuração segura do passo do plugin.
- Novo: Fornecedores — Ficha de Cadastro SUP-CPL-01 recebida pelo Microsoft Forms (ação receberFicha), com protocolo FORN-AAAA-NNNN e lista de documentos a enviar por e-mail; abas Ficha (itens 1 a 8, questionário com respostas de atenção destacadas) e Homologação (item 9: checklist com sugestões do sistema, risco, resultado, validade do cadastro). Status Reprovado.
- Novo: Fornecedores — quadro societário e dados bancários em colunas com segurança de campo (perfis próprios), exibidos mascarados e sem valores no histórico.
- Melhoria: Fornecedores — anexos gravados no site de Suprimentos (Contratos Fornecedores), numa subpasta por fornecedor, com a permissão de quem anexa; o portal não cria bibliotecas fora do próprio site.
- Correção: script criar-tabelas-fornecedores.ps1 começava com o BOM escrito como texto e não executava.

- Novo: Implantações — acessos controlados dentro do painel (Gestão de usuários, Setores, Perfis e permissões) e Histórico de atividades; no portal, só o Administrador do módulo.
- Novo: Implantações — e-mails com horário por dia da semana e vários dias no mês; tecla F para tela cheia.
- Melhoria: o assistente IA do Implantações registra o consumo na área de Implantações (Administrar IA).

## [1.4.26] - 2026-11-13

- Melhoria: ajustes e correções internas.

## [1.4.25] - 2026-11-13

- Melhoria: ajustes e correções internas.

## [1.4.24] - 2026-11-13

- Melhoria: botão Tela cheia no cabeçalho do portal e banner dos ambientes exibido somente na visão geral.

- Melhoria: Conformidade de treinamentos exibe as áreas dos usuários e permite filtrar a tabela e os indicadores por área.

- Melhoria: registro de ambiente — saiu o quadro "Campos preenchidos" do rodapé (a etapa mostra só os campos configurados); "Cancelar registro" virou o menu ⋮ do Administrador do Sistema, com "Editar como administrador" (salva os campos da etapa atual sem mudar etapa nem situação, com validações e registro no histórico). Cancelamento restrito ao Administrador do Sistema. Plugin ValidarAcaoAdministrativaRegistroPlugin valida as duas ações no servidor.
- Melhoria: mapeamento pai → filho do subprocesso — compatibilidade por par (bloqueia publicação se incompatível), "somente leitura no filho", "Mapear automaticamente" e "Criar no filho" (mesma chave). Valores ajustados ao tipo do campo do filho na criação, com registro do que não foi aproveitado.
- Correção: valores herdados do documento pai não são mais apagados quando o fluxo filho tem uma devolução e o campo aparece editável numa etapa ainda não percorrida.
- Melhoria: tela de execução da atividade — painel esquerdo com "Dados do documento", "Histórico" (eventos do registro) e "Ver fluxo" (sempre recolhido ao abrir); sequência de atividades compacta, com cores por situação, destaque da etapa atual e rolagem horizontal; nova opção do ambiente "Mostrar sequência de atividades no topo" (com Ocultar/Mostrar na tela; ambientes antigos continuam mostrando).
- Melhoria: regra de exibição ("exibir só quando") passa a ser definida no campo, em Metadados do processo, e vale em todas as atividades que exibem o campo (inclusive versões publicadas). A atividade fica só com o modo (Não exibir/Opcional/Obrigatório/Somente leitura); regras antigas criadas na atividade continuam funcionando e aparecem como "regra antiga desta etapa".
- Correção: regras de exibição dos campos ("exibir só quando") agora valem também nas etapas dos ambientes — antes o campo condicional aparecia sempre. No editor da atividade, as opções passaram a se chamar "Opcional/Obrigatório — exibir só quando…", o campo condicional ganha a etiqueta "condicional" e há uma explicação no topo do bloco.
- Novo: tarefa "Assinatura digital" no fluxo (Clicksign, via Power Automate) — o fluxo para até o documento ser assinado; o portal cria o pedido em dgt_assinatura, acompanha os signatários e libera o fluxo com a situação final (recusa/expiração podem seguir para uma decisão). Script criar-tabelas-assinatura.ps1 e guia em docs/assinatura-digital.md.
- Melhoria: aba Metadados do editor da atividade — no topo, "Metadados da atividade" só com os campos que a etapa exibe (modo por campo; "Não exibir" tira da lista); abaixo, "Campos nesta etapa" recolhido, com busca, para adicionar metadados do processo ainda não vinculados. A definição dos campos (nome, tipo, opções, ajuda) fica só nos metadados do processo.
- Correção: nos ambientes, campos dos tipos Área, Documento e Documentos (e colunas desses tipos em tabelas) agora são editáveis nas etapas — antes só exibiam o valor.
- Novo: anexos nos registros de ambiente (SharePoint) — ligados em Editar ambiente → Anexos; cada etapa do fluxo define se os anexos são só consulta, opcionais (incluir/substituir/remover) ou obrigatórios.
- Melhoria: tela do registro de ambiente em duas colunas — dados do registro, Ver fluxo e documentos relacionados à esquerda; campos da etapa à direita (opção "Disposição" em Personalizar telas).
- Novo: tarefa "Script" no fluxo (caixa com engrenagem) — roda isolado, consulta o Dataverse (fontes liberadas) ou APIs (endereços liberados, ex.: CEP) e preenche campos antes de o fluxo seguir; pode bloquear a ação com uma mensagem. Teste do script no editor. Guia em docs/scripts.md.
- Correção: ligação etapa → decisão com botão (que impedia os outros botões, ex.: Devolver, de chegarem à decisão) — mensagem aponta a ligação exata, botão "Corrigir automaticamente" no editor, aviso na aba Caminhos e correção automática na importação JSON.
- Novo: estrutura para dashboards no próprio portal, com visualização e componentes de gráficos, acompanhada de documentação em docs/dashboards/.
- Novo: telas de Plano de Contas e Responsáveis no Planejamento Orçamentário.
- Melhoria: gestão de dashboards e integração com a página de Indicadores e os serviços de dados.
- Melhoria: catálogo e lógica dos kits, montagem do B.O.M. e seleção de kits na Arquitetura de Soluções.
- Melhoria: telas do Planejamento Orçamentário, incluindo planilhas individuais e consolidadas, contas por área, inclusão de linhas e tabela de orçamento.
- Melhoria: regras e serviços de cálculo do orçamento, fórmulas, DRE e estrutura do plano de contas.
- Melhoria: etapas, painel e serviços do fluxo orçamentário, com ajustes na resolução e configuração de responsáveis dos processos.
- Melhoria: scripts de criação de tabelas de dashboards e orçamento e de limpeza dos dados orçamentários.
- Melhoria: inclusão de arquivos de testes para fórmulas orçamentárias, importação do executado por CSV, plano de ajustes e configuração de responsáveis.
- Novo: módulo "Implantações" — painel de gestão de implantações (carteira, cronogramas, físico x financeiro, Controladoria, PMO, equipes de campo, roteirização e assistente IA) dentro do portal, com acesso pelo módulo em Usuários e acessos e permissões pelo perfil do portal; dados no Dataverse (dgt_implregistro) e importação da base antiga. Guia em docs/implantacoes.md.
- Novo: Controladoria avisa quando há faturamento atrasado no período, mesmo com diferença positiva.
- Novo: e-mails do painel (relatório semanal, resumo gerencial e cronograma para o cliente) com recorrência, prévia, teste e "Enviar agora", enviados pela fila dgt_implemail e pelo fluxo do Power Automate.
- Novo: agendamento de campo por período distribui os pontos por proximidade (uma região por dia).
- Novo: tela cheia no módulo Implantações.
- Melhoria: stakeholders com e-mail e telefone em campos separados.
- Melhoria: exportações em PDF e Excel e mapa da roteirização com bibliotecas do pacote do portal (jsPDF, ExcelJS, Leaflet); importação de vistoria aceita .xlsx e .csv.
- Novo: seleção de servidor na Seleção de kit (Arquitetura) — bloco "Servidores da central" escolhe o servidor de gravação (Digifort, Milestone) e o de analítico (IPX) pelo memorial de cálculo: premissas, compressão, câmeras com reserva, faixa recomendada, distribuição, GPU, processador e SO; o servidor, os discos, o SO e as licenças de VMS só entram no B.O.M. depois de "Adicionar à central".
- Melhoria: as licenças do Digifort passam a ser geradas pelo seletor de servidor (base por servidor + packs pela necessidade); o campo "Servidores" saiu do bloco Projeto. Seleções antigas com Digifort pedem a seleção do servidor para concluir.
- Novo: Milestone como VMS do projeto (licença por câmera e discos de vigilância vêm do seletor de servidor).
- Novo: aba "Servidores" em Kits — as 43 linhas dos memoriais (Digifort, Milestone, IPX), fichas com premissas e alertas editáveis, "Baixar modelo CSV" e "Importar planilha"; linhas com memorial incompleto ficam fora do seletor.
- Novo: aba "Wiki" em Kits — como as soluções, estruturas, controle de acesso, VMS de terceiros e servidores funcionam, sem modelos nem códigos, com links para as abas que definem os kits.
- Melhoria: resolução (MP) no cadastro de câmeras, conferida contra a premissa dos memoriais de servidor.

## [1.4.22] - 2026-11-09

- Melhoria: ajustes e correções internas.

## [1.4.21] - 2026-11-09

- Melhoria: ajustes e correções internas.

## [1.4.20] - 2026-11-08

- Melhoria: ajustes e correções internas.

## [1.4.19] - 2026-11-06

- Novo: excluir ou desativar ambientes (Configuração do ambiente), com opção de excluir junto o processo/fluxo; reativar/excluir ambientes desativados no "+ Adicionar ambiente"; botão Remover no processo aberto. A remoção de fluxo agora é bloqueada enquanto um ambiente usa o fluxo.
- Novo: componente nativo "Cálculo de HH" — a tela da Arquitetura ligada à Seleção de kit do registro; grava o resultado e a versão de HH aplicada. Exemplo da Arquitetura inteira como ambiente configurável (docs/exemplos/pacote-arquitetura-bom.json).
- Novo: tipo de campo "Componente" — telas personalizadas em etapas de fluxo: nativas (Montador de B.O.M. da Arquitetura, a mesma tela de Seleção de kit) ou HTML isolado (iframe sandbox) com ponte de dados somente leitura para tabelas e colunas liberadas; o "válido" da tela libera o Concluir da etapa. Guia em docs/componentes.md.
- Novo: "Importar JSON" e "Exportar JSON" no editor do fluxo — atualiza o processo aberto com um pacote JSON (novo rascunho do fluxo, campos novos e, se marcado, atualização dos campos existentes).
- Novo: tipo de campo "Avaliação" (modelo Matriz Go/No-Go) — critérios com nota colorida (vermelho → verde), peso, justificativa, pontuação ponderada (0–100) ou por soma, faixas com sinaleira e "Onde perde pontos"; a faixa decide caminhos do fluxo e filtra visões dos ambientes. Configurado em Processos → Metadados (com modelo Go/No-Go pronto).
- Melhoria: pacote JSON sem fluxo — o ambiente usa um fluxo existente ("ambiente.fluxo" ou escolha na importação); botão "Abrir o ambiente" ao final da importação e lista das siglas de área quando uma não é encontrada.
- Novo: importar e exportar processos em JSON ("pacote de processo") — um arquivo cria o processo, os campos, o fluxo (rascunho ou publicado) e o ambiente com as telas; ideal para gerar fluxos por IA. Botões em Processos → Fluxos, no "+ Adicionar ambiente" e na Configuração do ambiente. Formato em docs/pacote-processo.md.
- Novo: telas configuráveis nos ambientes (modelo Arquitetura de Soluções) — visão geral com cards de resumo (visões com filtro) e colunas escolhidas, tela do registro com barra de etapas do processo; tudo editável em "Personalizar telas" e gerado do fluxo quando não configurado.

## [1.4.18] - 2026-11-04

- Melhoria: ajustes e correções internas.

## [1.4.17] - 2026-11-04

- Melhoria: ajustes e correções internas.

## [1.4.16] - 2026-11-04

- Novo: subprocesso com condição por linha — cria documentos só para as linhas em que uma coluna Lista ou Sim/Não tem os valores escolhidos (ex.: só as não conformidades).
- Novo: subprocesso com a opção "Aguardar todos serem concluídos" — o documento pai (ex.: auditoria) fica parado até o fluxo de todos os documentos criados (ex.: ações das não conformidades) chegar ao fim; a aba Fluxo mostra a situação de cada um, e o Administrador pode liberar sem esperar, com motivo.
- Novo: ao criar um ambiente é possível usar um fluxo já existente de Processos → Fluxos (além de criar um novo); o fluxo do ambiente pode ser trocado em Configuração → Trocar fluxo, e a tela avisa quando o fluxo tem etapas próprias de documentos.
- Novo: "+ Adicionar ambiente" no menu lateral (Administrador) — cria ambientes como Processo, Licitações ou Compras sem código novo; cada ambiente ganha um processo com fluxo próprio, desenhado em Processos → Fluxos.
- Novo: ambientes liberados em Usuários e acessos exatamente como os módulos atuais (módulo liberado, liberação padrão por perfil e Administrador do módulo).
- Novo: registros de ambiente com código automático (PREFIXO-ANO-0001) que seguem o fluxo publicado: etapas, responsáveis, campos, prazos e histórico; abas Aguardando você, Meus registros, Todos e Configuração.
- Novo: script scripts/dataverse/criar-tabelas-ambientes.ps1 e guia docs/ambientes.md.
- Novo: Subprocesso nos fluxos (paleta do editor) — ao passar por ele, o documento cria documentos que seguem outro fluxo, um por linha de uma tabela (ex.: ações de uma auditoria) ou um único, já com o fluxo iniciado, e os referencia num campo "Documentos referenciados" (ligação visível na aba Referências dos dois documentos).
- Novo: coluna do tipo Usuário nas tabelas dos metadados (ex.: Responsável de cada ação, usado como autor do documento criado pelo subprocesso).
- Novo: módulo de HH para cadastro, consulta e utilização de horas na composição de soluções e B.O.M.
- Novo: etapa de HH no fluxo de Arquitetura de Soluções, permitindo complementar o B.O.M. com esforço estimado.
- Novo: cadastro e gestão de fabricantes e terceiros no módulo de RH.
- Novo: estrutura de dados no Dataverse para fabricantes, terceiros e informações de HH.
- Novo: opção para remover fluxos de processos, com validações para evitar exclusões indevidas.
- Melhoria: módulo de Kits ampliado com ajustes no catálogo de itens, composição de kits, visão geral e integração com a montagem do B.O.M.
- Melhoria: seleção de kits na Arquitetura de Soluções aprimorada para utilizar a estrutura atualizada de itens e composição.
- Melhoria: acompanhamento de licitações aprimorado, incluindo ajustes nos pareceres, análise por IA e informações da oportunidade.
- Melhoria: integração das licitações com pastas e documentos no SharePoint.
- Melhoria: pré-visualização de editais e relatório de licitações atualizados para apresentar as informações de forma mais completa.
- Melhoria: serviços de consulta ao PNCP e acompanhamento de licitações revisados para melhorar o tratamento dos dados retornados.
- Melhoria: gestão de certificados e informações de RH atualizada para suportar os novos cadastros relacionados a fabricantes e terceiros.
- Melhoria: permissões e rotas do Portal DGT atualizadas para contemplar os novos módulos e funcionalidades.
- Novo: menu ⋮ nos cartões de Fluxos (Administrador) com "Remover fluxo": com documentos vinculados, oferece a transferência para outro fluxo; sem documentos, remove o fluxo e todos os dados ligados a ele (versões, metadados, pendências, histórico do fluxo e exceções); se revisões já passaram pelo fluxo, ele é arquivado para preservar o histórico.

## [1.4.15] - 2026-10-28

- Novo: metadado do tipo Usuário nos processos — o campo busca os usuários ativos da plataforma por nome ou e-mail e grava nome e e-mail junto, para o histórico continuar legível.
- Novo: responsável de etapa "Usuário de um metadado" — a etapa vai para a pessoa escolhida num campo do tipo Usuário (ex.: "Responsável pelo processo"); se o campo estiver vazio, vai para o autor da revisão.
- Novo: metadados "Documento referenciado" (um) e "Documentos referenciados (vários)", com filtro por área e por processo, busca por código ou título e link para abrir o documento.
- Novo: aba Referências no documento, com o que ele referencia, quem o referencia (ex.: o filho mostra o pai) e os treinamentos vinculados.
- Novo: referências entre um documento e um treinamento criam automaticamente o vínculo treinamento × documento, usado no retreinamento por revisão documental (nada é apagado ao remover a referência).
- Novo: "Documentos de referência" no cadastro do treinamento, para vincular POPs, ITs e políticas ao curso sem depender de metadados do fluxo.
- Novo: lista de Documentos agrupada por Área › Processo (padrão ligado), com grupos recolhíveis, "Expandir tudo" e opção para desligar o agrupamento (a escolha fica guardada no navegador).
- Novo: "Minhas pendências" na Visão geral de Treinamentos, reunindo etapas do fluxo de treinamentos, documentos aguardando o usuário e treinamentos para realizar.
- Novo: resultado da avaliação com os botões "Sair" e "Ir para o próximo" (abre o próximo treinamento liberado); se reprovado, "Revisar módulos".
- Novo: "Concluir e ir para o próximo" no módulo, que grava a conclusão e abre o módulo seguinte; na revisão de módulo concluído, "Próximo módulo".
- Melhoria: status dos documentos com cores e ícones (✓ Vigente, ✎ Elaboração, ⟳ Revisão, ⏳ Aprovação, ⊘ Cancelada, ✕ Obsoleta); a etapa que aguarda o usuário ganha destaque "SUA VEZ".
- Melhoria: Visão geral de Treinamentos mais limpa — "Continuar treinamento", "Meus treinamentos", "Próximos treinamentos" e "Trilhas em andamento" só aparecem quando têm conteúdo; sem pendências, uma linha "Tudo em dia".
- Correção: documento publicado ou revisão com fluxo concluído/cancelado não aparece mais como pendência do responsável (antes voltava para a 1ª etapa do fluxo); avisos de etapas em revisões encerradas não são mais exibidos.
- Novo: Arquitetura de Soluções — cadastro de Kits (B.O.M.). Requer scripts/dataverse/criar-tabelas-kits.ps1.

## [1.4.14] - 2026-10-26

- Novo: "⟳ Atualizar todos os módulos por JSON" na etapa de edição dos módulos — um JSON com todos os módulos atualiza cada módulo existente correspondente (sugestão pelo título e, depois, pela posição, ajustável na prévia em "Atualiza") e cria os que não têm correspondência; módulos fora do JSON ficam como estão.

- Correção: revisão que ficou parada numa etapa de publicação (status "Vigente") depois de troca de processo ou de versão do fluxo agora mostra "Publicação pendente" com o botão "Concluir publicação", que publica a revisão (documento vigente, anterior obsoleta, retreinamento conforme o fluxo). A troca de fluxo também avisa quando a revisão cai numa etapa de publicação.

- Novo: na etapa de edição dos módulos (assistente do treinamento), "Atualizar por JSON" no menu do módulo substitui título, descrição, duração, obrigatoriedade e conteúdos pelos do JSON (com prévia e imagens), mantendo ordem, situação e vínculos do módulo. Conteúdos com respostas de colaboradores são desativados, não apagados.
- Melhoria: "Excluir módulo" passa a aparecer só na etapa de edição dos módulos, para quem está editando o treinamento (não só o Administrador); continua bloqueado para módulos já iniciados ou com respostas.

- Novo: conteúdos do módulo podem ser reposicionados arrastando e soltando (linha ciano indica onde o conteúdo vai cair); os botões ↑ ↓ continuam.
- Correção: reposicionar conteúdos funciona mesmo com ordens repetidas ou com buracos — a ordem é renumerada (1, 2, 3…) a cada movimento, e o número exibido (#) é a posição real.

- Novo: Arquitetura de Soluções — Modalidade com Dispensa de Licitação, Inexigibilidade e MIP; "Proposta direta" passa a "Proposta Técnica". A modalidade depende do canal: Público com as modalidades de proposta, Privado só com Proposta Comercial (preenchida automaticamente). Requer scripts/dataverse/atualizar-opcoes-bom.ps1.
- Novo: Tipo de projeto com "Locação 48 meses".
- Novo: anexos na Matriz Go/No-Go (SharePoint, biblioteca "Arquitetura de Soluções", pasta Go-No-Go/\<B.O.M.>).
- Melhoria: removidos os campos "Tipo de entrega" e "Pontos estimados" dos Dados da demanda (os valores já gravados são mantidos); a Modalidade passa a ser obrigatória para concluir a etapa.

- Novo: regra de exibição dos campos no editor de fluxo — "Obrigatório quando…" e "Opcional quando…", com "Mostrar quando [campo] for [valor]" editável (ex.: a justificativa da dispensa só aparece quando "Esta revisão exige treinamento?" = Não).

- Novo: em Documentos recentes, a coluna "Etapa atual" mostra em que atividade do fluxo cada documento está (destacada quando aguarda você, com o prazo ao passar o mouse).
- Correção: a coluna Responsável passa a mostrar o responsável pela etapa atual do fluxo (como na tela do documento); o responsável do cadastro aparece ao passar o mouse. A coluna Revisão mostra a revisão em andamento (ex.: Rev.00 após a renumeração).
- Melhoria: removida a coluna lateral da tela de Documentos ("Meus documentos favoritos" e "Links úteis"); a lista passa a ocupar a largura toda.

- Novo: o Catálogo de treinamentos passa a aparecer para o Gestor, mostrando só os treinamentos das áreas dele (áreas de gestão; sem elas, as áreas em que está vinculado). O topo indica as áreas exibidas. O Gestor também pode usar "Testar como colaborador".

## [1.4.13] - 2026-10-23

- Melhoria: ajustes e correções internas.

## [1.4.12] - 2026-10-22

- Melhoria: ajustes e correções internas.

## [1.4.11] - 2026-10-21

- Melhoria: ajustes e correções internas.

## [1.4.10] - 2026-10-21

- Melhoria: ajustes e correções internas.

## [1.4.9] - 2026-10-21

- Melhoria: ajustes e correções internas.

## [1.4.8] - 2026-10-21

- Melhoria: ajustes e correções internas.

## [1.4.7] - 2026-10-19

- Melhoria: ajustes e correções internas.

## [1.4.6] - 2026-10-19

- Novo: Planejamento orçamentário — cada gestor preenche a sua planilha anual (contas do plano de contas × janeiro a dezembro), podendo adicionar e remover linhas, e envia ao concluir.
- Novo: visão "Todas as planilhas" para o Administrador, com consolidado por grupo, consulta de cada planilha, reabertura e exportação CSV no layout da planilha de orçamento.
- Novo: aprovação das planilhas do Planejamento orçamentário pelo fluxo CONT-001, com a tela Aprovações e o painel do fluxo na planilha.
- Novo: etapas do fluxo de aprovação exibidas no Planejamento orçamentário, mostrando em que ponto está cada planilha.
- Novo: painel de Acompanhamento de licitações, com o registro das licitações acompanhadas e um retrato (snapshot) do edital no momento do acompanhamento.
- Novo: aba Estrutura da área em RH e Pessoas, com a hierarquia das áreas e o cargo de cada pessoa na área.
- Novo: scripts criar-tabelas-acompanhamento-licitacoes.ps1 e criar-coluna-cargo-area.ps1 para o Dataverse.
- Melhoria: os responsáveis das etapas do fluxo passam a considerar a hierarquia das áreas.
- Melhoria: análise por IA das licitações ajustada (provedores e montagem da análise).
- Correção: todo treinamento passa a nascer obrigatoriamente vinculado ao fluxo de treinamentos. Antes de criar, o portal confere o tipo TRN, o processo TRE-001 e o fluxo publicado; se o vínculo falhar, a criação é desfeita e nada fica gravado.
- Correção: treinamento fora do fluxo não pode ser ativado nem editado: a lista mostra "⚠ Fora do fluxo de treinamentos" e o botão "Vincular ao fluxo" no lugar de Editar.
- Correção: ajustes na remoção de treinamento na Gestão.

## [1.4.4] - 2026-10-09

- Melhoria: ajustes e correções internas.

## [1.4.3] - 2026-10-09

- Melhoria: ajustes e correções internas.

## [1.4.2] - 2026-10-09

- Melhoria: ajustes e correções internas.

## [1.4.1] - 2026-10-09

- Novo: revisão de treinamento (Rev.01, Rev.02…) com motivo, alterações e opção de retreinar quem já concluiu, sem apagar conclusões anteriores.
- Novo: histórico de revisões do treinamento na Gestão e revisão atual ao lado do código.
- Novo: "Adicionar usuários" em Usuários e acessos, que cadastra no portal com um clique as pessoas já liberadas no ambiente, com opção de vincular à área.
- Novo: parecer "Participar / Não participar" com justificativa e histórico nas licitações, no cartão da busca e na pré-visualização do edital.
- Novo: filtro por parecer na lista de licitações (sem parecer, participar, não participar).
- Novo: módulos concluídos podem ser revisados e as verificações refeitas a qualquer momento, sem alterar a conclusão, a nota ou o certificado.
- Melhoria: certificados em cards com prévia do PDF, selo de validade, filtros, busca e visualização dentro do portal.
- Melhoria: a tela Certificados mostra o número, a revisão do treinamento em que o colaborador foi treinado e abre/baixa o PDF gerado pelo fluxo.
- Melhoria: o código do treinamento aparece nos cards de Meus treinamentos.
- Melhoria: a tela Novidades mostra 5 itens por versão, com "Ver mais".
- Correção: "Concluir módulo" grava a conclusão e o progresso do treinamento é calculado pelos módulos concluídos (antes ficava fixo em 50% na tela inicial).
- Correção: o módulo só pode ser concluído dentro dele, depois de responder corretamente as perguntas obrigatórias.
- Correção: a avaliação é liberada ao concluir os módulos obrigatórios, abre a avaliação ativa que tem questões e mostra o motivo real quando não pode ser aberta.
- Correção: atribuir um treinamento que o usuário já possui (por outra trilha ou individualmente) não cria mais duplicidade.

## [1.4.0] - 2026-10-08

- Novo: tela Registros de Oportunidade no módulo Arquitetura de Soluções, centralizando as oportunidades vinculadas aos B.O.M.
- Novo: integração com registros de oportunidade (R.O.) para carregar e utilizar dados da demanda no fluxo de Arquitetura de Soluções.
- Melhoria: Matriz Go/No-Go atualizada para utilizar as informações da oportunidade e apoiar a avaliação da demanda.
- Melhoria: navegação do módulo Arquitetura de Soluções ampliada com novas rotas e acesso aos Registros de Oportunidade.
- Melhoria: controle de acesso ao módulo Arquitetura ajustado nas telas Usuários e acessos, menus e permissões de rota.
- Melhoria: interface e ícones do módulo Arquitetura atualizados para manter o padrão visual do Portal DGT.
- Novo: integração dos Indicadores com o ClickUp, com sincronização de dados para acompanhamento das iniciativas e resultados no portal.
- Novo: plugin de sincronização com o ClickUp e documentação técnica da integração dos Indicadores.
- Novo: configuração avançada da Pergunta rápida nos módulos, com modal próprio para definir e editar as opções da atividade.
- Melhoria: gestão de módulos e avaliações aprimorada, com ações reorganizadas e edição de conteúdos mais consistente.
- Melhoria: controle de acesso aos Indicadores refinado, respeitando perfil do usuário, permissões por módulo e papéis por área.
- Melhoria: tela Usuários e acessos atualizada para facilitar a administração das permissões dos módulos do portal.
- Melhoria: navegação e permissões das rotas ajustadas para refletir corretamente os módulos disponíveis para cada usuário.
- Novo: script para adicionar o papel de Editor de Área no Dataverse, permitindo ampliar a configuração de permissões por área.
- Correção: Indicadores (dados sensíveis) liberados por padrão só para Gestores e Administradores; Colaboradores e Editores acessam apenas com o módulo marcado em Usuários e acessos.
- Novo: módulo Arquitetura de Soluções, com a Visão geral dos B.O.M., Novo B.O.M., Dados da demanda e Matriz Go/No-Go (seleção de kit e cálculo de HH em definição).
- Novo: colunas "Criado em" e "Vencimento" na lista de documentos e no detalhe; o documento deve ser revisado 1 ano após a criação ou a última publicação, com aviso nos últimos 30 dias e quando vencido.
- Correção: a publicação pelo fluxo do processo passa a definir o prazo da próxima revisão (periodicidade de 12 meses).

## [1.3.0] - 2026-10-06

- Melhoria: histórico único na aba Histórico, no formato da tramitação, com quem executou cada ação e quem disparou os passos automáticos.
- Melhoria: o primeiro evento do histórico aparece como "Documento criado".
- Melhoria: ao criar um documento, ele abre direto na primeira etapa do fluxo, e a lista de documentos já mostra o novo documento.
- Melhoria: no Novo documento, o campo Aprovador passou a ser "Gestor da área"; quem executa cada etapa é definido no fluxo do processo.
- Melhoria: a aba Fluxo de revisão mostra o desenho do fluxo; a etapa atual, os metadados e os botões ficam na aba Revisão.
- Melhoria: a aba Fluxo de revisão sempre mostra o fluxo; sem revisão em andamento, exibe o caminho percorrido pela última revisão.
- Melhoria: a caixa de responsável mostra quem responde pela etapa atual — o criador, o usuário, a área (todos da área podem executar) ou o gestor da área.
- Correção: os metadados preenchidos em uma etapa seguem para as próximas etapas.
- Correção: o novo documento é vinculado ao processo antes de abrir, e a aba Revisão já mostra a etapa do fluxo.
- Correção: a publicação do fluxo é bloqueada quando uma etapa "Vigente" leva a outra etapa "Vigente".

## [1.2.0] - 2026-10-05

- Melhoria: ajustes e correções internas.

## [1.1.0] - 2026-10-05

- Novo: menu do usuário (clique no nome, no topo) com Meu perfil, Usuários e acessos e Áreas e acessos.
- Novo: tela Meu perfil, com as áreas, o papel em cada área e o que o usuário acessa no portal.
- Novo: tela Usuários e acessos para administradores (todos os usuários) e gestores (somente as pessoas das suas áreas), com perfil no portal, papéis por área e módulos.
- Novo: papel por área — a mesma pessoa pode ser Membro em uma área e Gestor em outra; ser Gestor de uma área libera equipe, atribuição, aprovação e gestão de pessoas somente naquela área.
- Novo: módulos liberados por usuário (Treinamentos, Documentos, Processos, Licitações e Indicadores); módulos não liberados somem do menu.
- Novo: script scripts/dataverse/criar-coluna-modulos-acesso.ps1, que cria a coluna "Módulos de acesso" na tabela Usuário.
- Novo: módulo Licitações, com busca de oportunidades no PNCP por assunto, UF, período, modalidades, palavras, valor e score de aderência.
- Novo: teste de conexão com o PNCP na aba Licitações, com diagnóstico de rede e CORS.
- Novo: pré-visualização do edital com resumo, ficha técnica, itens, documentos e o edital aberto dentro do portal.
- Novo: "Copiar resumo" e "Imprimir ficha" do edital, e relatório da busca para salvar em PDF.
- Novo: módulo Processos no menu, com área, metadados e documentos vinculados a cada processo.
- Novo: editor visual do fluxo de revisão de cada processo, com etapas, decisões, caminhos, responsáveis, prazos e botões configuráveis.
- Novo: versões do fluxo do processo (rascunho, publicada e arquivada); revisões em andamento continuam na versão em que começaram.
- Novo: consulta da configuração de cada etapa, decisão e evento nas versões publicadas e arquivadas do fluxo (somente leitura).
- Novo: metadados do processo, inclusive o tipo Tabela, exibidos nas etapas na ordem definida no processo.
- Novo: evento de revisão no fluxo (círculo com "R"), com os tipos Sub-revisão, Revisão, Nova revisão e Fechar revisão.
- Novo: numeração de revisão e sub-revisão — o documento nasce Rev.00A, cada ajuste gera a próxima letra (00B, 00C) e a aprovação fecha no número (Rev.00); a revisão seguinte nasce Rev.01A.
- Novo: status "Vigente" na etapa do fluxo: ao chegar nela a revisão é publicada e o fluxo da revisão termina.
- Novo: o retreinamento na publicação é decidido pelo caminho do fluxo (ex.: passar por "Revisar Treinamento").
- Novo: confirmação ao clicar em uma ação do fluxo, mostrando a próxima atividade, o responsável, o prazo, a mudança de número da revisão e o que o sistema fará automaticamente, com o comentário.
- Novo: no Novo documento é possível escolher o processo, e o Aprovador passa a ser o responsável da etapa de aprovação do fluxo.
- Novo: revisões de documentos vinculados a um processo seguem as etapas do fluxo, com as ações da etapa direto na aba Revisão.
- Novo: aba "Fluxo de revisão" no documento, com o desenho do fluxo, a etapa atual e o histórico da tramitação.
- Novo: a publicação da revisão é feita pelo fluxo, com ou sem retreinamento, e o status do documento acompanha cada etapa.
- Novo: setas ‹ › para navegar entre as revisões do documento e lista dos números anteriores da revisão.
- Novo: a aba Histórico do documento mostra todos os passos do fluxo, com o número da revisão de cada momento.
- Melhoria: cores no histórico — verde para aprovação, vermelho para reprovação, laranja para sub-revisão, índigo para revisão e verde escuro para publicação.
- Melhoria: tela de detalhe do documento mais limpa, sem informações repetidas e com campos exibidos só quando têm valor.
- Melhoria: os caminhos de uma decisão mostram o percurso depois dos eventos (ex.: "→ Revisão → Elaboração"), evitando confundir destinos com o mesmo nome.
- Melhoria: membros da área veem todos os documentos da área, e quem responde por uma etapa vê o documento mesmo fora da sua área.
- Melhoria: "Minhas pendências" mostra as etapas do fluxo que aguardam o usuário.
- Melhoria: a barra de resumo do documento mostra o responsável pelo documento, e o responsável da etapa aparece no quadro do fluxo.
- Correção: uma reprovação nunca conclui, publica ou avança o documento; o fluxo é bloqueado na publicação da versão e na execução.
- Correção: a aprovação nunca pula número de revisão (Rev.00A → Rev.00, e não Rev.01).
- Correção: a revisão publicada nunca fica com letra (Rev.01B é publicada como Rev.01).
- Correção: a gravação do fluxo não é mais recusada como conflito depois das tarefas automáticas.
- Correção: "Criar treinamento" sempre abre um cadastro em branco, e não o último treinamento editado.
- Correção: a pré-visualização do edital não fica mais cortada nem atrás da barra do SharePoint.
- Correção: Licitações aparece no menu somente para quem tem o módulo liberado, igual ao que mostra o perfil.
- Correção: o "Autor da revisão" é quem criou a revisão, e somente os responsáveis da etapa veem os botões de ação.
- Correção: as pendências de revisões com fluxo vão para os responsáveis da etapa, e não para o aprovador do cadastro.
- Correção: o Novo documento não falha mais quando sobrou um arquivo de uma tentativa anterior, nem cria documento sem revisão se o envio do arquivo falhar.
- Melhoria: ações secundárias agrupadas no menu ⋮ (módulos: Desativar e Remover; treinamentos: Histórico, Desativar e Remover).
- Novo: remover módulo (somente administradores, para módulos que nenhum colaborador iniciou).
- Novo: arrastar e soltar os módulos para mudar a ordem.
- Correção: a numeração dos módulos segue a posição e nunca se repete.
- Novo: controle de versão do portal, com número visível e tela de Novidades.
- Novo: botão Remover treinamento (somente administradores, para treinamentos nunca atribuídos).
- Novo: capa do treinamento na lista da Gestão e descrição com "Ver mais".
- Melhoria: áreas da tela Documentos em formato compacto, com busca e "Mostrar todas".
- Novo: aba Catálogo e modo de teste do treinamento (visão do colaborador, sem registros).
- Correção: editar um treinamento não cria mais uma cópia.
- Correção: validação do tamanho e conversão automática do link da imagem do SharePoint.
