# Central do Agente

Disponível no **Modo Dark**, pelo botão **Central do Agente** na barra lateral. Reinicie o Ratel depois desta atualização para carregar a nova integração desktop.

## O que esta versão faz

- Exibe uma estação ilustrada e um agente animado. A animação acompanha os estados reais de consulta, análise, espera, pausa e conclusão.
- Pesquisa links públicos, organiza resultados sem duplicar URLs e usa um modelo local do Ollama para analisá-los. Os resultados são pistas de oportunidades; disponibilidade, contratante e requisitos precisam ser conferidos no site de origem.
- Oferece focos para freelas, possíveis clientes, vendas/afiliados e missões personalizadas.
- Guarda conversa e logs no canal à direita, com filtros separados. Ajuda a preparar rascunhos de propostas e planos de produto na conversa.
- Permite selecionar/descartar resultados, reabrir missões anteriores e exportar a missão em Markdown.
- Registra receitas e despesas informadas pelo usuário, com estorno que preserva o histórico. Não há carteira, banco ou transação financeira integrada.

## Pausa, retomada e limites

**Pausar** cancela a consulta ou a análise em andamento, mantendo as etapas concluídas. **Retomar** continua a partir do último ponto salvo. Uma consulta interrompida pode ser repetida; links já salvos são deduplicados.

Ao fechar o aplicativo, suspender o computador ou sair do Modo Dark, a missão pausa. Depois de uma queda ou encerramento inesperado, a próxima abertura também recupera a missão como pausada. O agente não trabalha com o PC desligado e não retoma sozinho.

Enviar uma mensagem pausa a pesquisa para responder. Ao terminar a conversa, a busca continua pausada até você retomá-la.

É possível definir quantidade de rodadas, intervalo entre rodadas, limite de minutos ativos e teto de despesas. O teto usa os lançamentos manuais; receitas não aumentam automaticamente o limite autorizado. O valor inicial de zero reais permite apenas recursos sem cobrança por chamada. O Ollama local não fornece medição de energia nem de despesas externas.

Salvar o formulário inicia uma nova missão e arquiva a anterior. Retomar usa as configurações já salvas daquela missão.

## Dados e acesso à internet

As missões, resultados, conversa, logs e lançamentos ficam em `ratel-agent-studio.json`, na pasta de dados do Ratel (`%APPDATA%\ratel`). O arquivo é separado do histórico do chat principal e do cofre do Obsidian. As missões arquivadas permanecem nesse mesmo arquivo.

Objetivo, habilidades e região compõem consultas enviadas ao DuckDuckGo. Não inclua senhas, documentos ou informações privadas nesses campos. A análise é enviada ao Ollama local: o endereço deve ser de loopback e modelos remotos são recusados após consulta ao Ollama. A interface não promete pesquisa totalmente offline.

O acesso público do buscador pode mudar ou solicitar verificação. Nesse caso, a etapa é interrompida com um registro de erro e os resultados anteriores são preservados. Não há resolução automática de CAPTCHA ou tentativa de contornar bloqueios.

## Limites de autonomia

Esta versão pesquisa e prepara material para sua avaliação. Não publica sites, não envia propostas ou mensagens a clientes, não realiza vendas ou investimentos, não cria carteiras de cripto e não se replica. Novas missões são iniciadas pelo usuário. Receitas exibidas são somente os lançamentos feitos pelo usuário, sem promessa de ganhos.

## Validação

Testes cobrem pausa e cancelamento, resposta atrasada, retomada após reinício, recuperação de queda, preservação da conversa, espera entre rodadas, deduplicação, arquivos inválidos, limites de tempo/orçamento, registro e estorno, restrição ao modo Dark e recusa de modelos remotos. A interface também foi exercitada com o controlador real e serviços substituídos por dados de teste, e seu visual foi conferido em uma prévia local no navegador. A busca pública foi consultada com sucesso e devolveu páginas de projetos da Workana. Em uma verificação separada, o controlador usou o Ollama real com `qwen3.5:4b`, analisou dois resultados, registrou a resposta e concluiu a missão. A suíte completa teve 59 testes aprovados e um teste de junção de arquivos ignorado pelo ambiente.

## Atualização: pesquisa aprofundada e retorno visual

- O canal à direita mostra a etapa, pontos animados, tempo decorrido, resposta recebida em partes e botão **Parar**. O indicador continua visível mesmo quando o canal está filtrado em Conversa.
- O agente abre páginas em uma janela de navegador própria e visível, rola a página, lê descrição e dados estruturados e segue links internos de anúncios. Ele não controla o cursor geral do Windows nem outras aplicações.
- A navegação automática é de leitura. Permissões de câmera/microfone/localização, downloads e novas janelas são recusados. Requisições de escrita são bloqueadas enquanto o agente está no controle; o modo manual pausa a pesquisa e permite que o usuário interaja com o site.
- **Assumir navegador** pausa a missão e mostra a página que precisa de sua intervenção, quando houver uma. Login e CAPTCHA são feitos pelo usuário. Bloqueios não são contornados; outras fontes públicas podem ser examinadas.
- Catálogos e plataformas ficam em **Fontes examinadas e descartes**. Anúncios identificados como encerrados não entram no radar. Páginas individuais precisam ter descrição/requisitos ou dados estruturados de vaga para contar como oportunidades.
- O radar mostra evidências, data da leitura, empresa e valor quando publicados. A leitura da página não garante a confiabilidade do contratante, a disponibilidade atual da vaga ou a contratação.
- No foco de freelas, a pesquisa usa seis consultas iniciais, segue links e refina as consultas quando não encontra oportunidades suficientes. Meta inicial: cinco oportunidades e limite inicial: dezoito páginas, configuráveis em Ritmo e limites.
- **Aprofundar busca** continua a mesma missão e preserva o histórico. No chat, /buscar oportunidades específicas, procure oportunidades e /abrir https://… também executam pesquisa real. Mensagens comuns continuam como conversa com a IA.
- O progresso de leitura fica salvo: pausa, fechamento do navegador, fechamento do Ratel e suspensão interrompem a tarefa; retomar continua do ponto pendente.
