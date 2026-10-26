# Ferramentas do Ratel

Atualização de 26/10/2026.

Abra “Ferramentas do Ratel” na barra lateral. Ctrl+K abre a busca geral; Ctrl+F continua buscando nas conversas.

## Tarefas e retomada
O painel mostra as etapas reais do agente de arquivos, a última atividade e o pedido original. A faixa no chat aparece durante a execução ou enquanto o agente aguarda uma confirmação. Após uma interrupção, “Preparar continuação” coloca o pedido no chat para revisão, com instrução para conferir o estado atual antes de agir.
Missões da Central do Agente possuem plano visível e retomam do checkpoint com “Retomar”. O computador não precisa ficar ligado entre sessões; o agente só trabalha com o aplicativo e o computador funcionando.

## Alterações
Novas criações, edições, movimentos e envios à Lixeira feitos pelo agente “Arquivos do PC” são registrados. “Comparar / recuperar” mostra antes, depois e conteúdo atual para edições de texto. A recuperação pede confirmação e verifica se o item foi modificado depois da ação; se mudou, preserva suas edições e recusa a substituição.
Arquivos novos desfeitos são enviados à Lixeira. Pastas criadas só são removidas se continuam vazias. Movimentos só são revertidos se o caminho original está livre. Itens enviados à Lixeira são restaurados pelo Windows.
O painel não importa retroativamente backups antigos e não acompanha alterações de programas externos.
Comparações de pastas são limitadas a 3.000 itens; arquivos acima de 10 MB impedem recuperação automática da operação de organização. Edição de texto continua limitada a 128 KB.

## Permissões
Escolha pastas pelo seletor. Para cada pasta, controle listagem, leitura, escrita, criação de pastas, movimentos e Lixeira.
Leitura e listagem podem ser permitidas ou bloqueadas. Escrita, criação e movimento podem pedir confirmação, ser permitidos automaticamente ou bloqueados. Envio à Lixeira sempre exige confirmação quando permitido.
Revogar uma pasta bloqueia as próximas operações do agente. As permissões são salvas e aplicadas no processo principal. O controle de lançamento permite desabilitar o lançador de ferramentas externas.
Estas regras controlam o agente de arquivos do Ratel. Cline e outras ferramentas externas usam suas próprias permissões.

## Memórias
A tela Memórias mostra conversa de origem, número da mensagem e data. “Corrigir” edita o resumo; correções manuais são preservadas ao sincronizar. “Fixar” prioriza a memória no contexto, respeitando o limite de tokens.
Com uma conversa aberta, marque “Não criar nem usar memórias nesta conversa”. Os resumos existentes são removidos, incluindo notas gerenciadas no cofre conectado, e novas mensagens não geram memórias. O histórico original permanece. Ao reativar, novas mensagens podem gerar novos resumos.
Memórias e instruções enviadas em uma resposta já em andamento não podem ser retiradas retroativamente; o painel exige aguardar ou cancelar essa resposta para alterações.

## Oportunidades
A Central do Agente, no Modo Dark, organiza os resultados em Analisar, Candidatar, Candidatado e Concluído, com filtro para descartadas. O seletor do cartão muda a etapa e salva a mudança. Essa mudança registra seu acompanhamento; não envia uma candidatura.
Os cartões preservam fonte, data de verificação, descrição, valor e requisitos quando encontrados, além da avaliação da IA.

## Busca geral
Busca conversas, memórias, missões, oportunidades, atividades e nomes/caminhos de arquivos nas pastas autorizadas. Não indexa o conteúdo dos arquivos.
A exploração de arquivos é limitada a 2.000 itens e cinco níveis, ignora links/junções, node_modules, .git e .cache. Até 150 resultados por consulta. O painel avisa quando atingir limites.

## Diagnóstico
Verifica conexão com Ollama e Forge, modelos carregados, RAM do sistema e do aplicativo, VRAM/GPU via nvidia-smi e erros recentes de missões/tarefas. Dados indisponíveis são identificados; são medições sob demanda.

## Atalhos
Crie, edite e exclua instruções salvas para chat, agente de arquivos ou missão. “Usar” prepara o pedido para revisão; não o envia automaticamente. Os atalhos também aparecem ao digitar “/” no chat.
Dados adicionais ficam em ratel-tools.json na pasta de dados do aplicativo, junto do estado existente. Este recurso não muda a localização das memórias ou do cofre.

## Validação
85 testes aprovados, um teste de junção ignorado pela limitação do ambiente. Verificação de interface com dados fictícios cobrindo as seis abas, memória editável, privacidade por conversa e mudança de etapa das oportunidades. Prévia visual conferida no navegador local.
