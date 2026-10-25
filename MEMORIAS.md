# Memórias compartilhadas do Ratel

Abra novamente o Ratel e clique em **Memórias**, na barra lateral.

- Os chats completos continuam em `ratel-state.json`.
- As memórias ficam separadas em `ratel-memories.json`, na mesma pasta de dados do aplicativo (`app.getPath('userData')`; normalmente `%APPDATA%\ratel`).
- Cada mensagem textual do usuário gera uma lembrança compacta. A resposta correspondente é incorporada quando concluída. Mensagens de erro não são lembradas como respostas.
- Os chats existentes são importados ao consultar as memórias ou iniciar a próxima resposta. Novas mensagens são sincronizadas no salvamento normal do chat.
- Os resumos são extraídos e reduzidos localmente, sem executar uma segunda IA. Não são um resumo semântico completo: textos extensos podem perder detalhes no cartão. O histórico integral é mantido.
- A busca consulta também o texto original dos chats ainda disponíveis e traz trechos relevantes para a resposta. Esta versão usa correspondência textual; não possui embeddings ou garantia de recordar qualquer fato por qualquer formulação.
- Cada resposta recebe um conjunto limitado de lembranças relevantes, respeitando o espaço do modelo. A memória não substitui o histórico nem amplia o limite de contexto da IA.
- O botão **Abrir conversa** leva ao chat de origem, quando ele ainda existe.
- **Excluir memória** remove a lembrança e registra apenas seu identificador como excluído, para impedir a reimportação automática da mesma mensagem. O conteúdo original do chat permanece no histórico.
- **Excluir todas** pede confirmação. Novas mensagens posteriores continuam podendo gerar novas lembranças.
- Desativar **Usar memórias nas respostas** pausa a consulta, mas continua salvando os resumos.
- Ao excluir memórias ou pausar seu uso, o Ratel inicia novas sessões dos agentes para evitar reutilizar memórias injetadas em sessões anteriores. O texto já presente nas mensagens da conversa atual continua visível ao modelo.
- A remoção não desfaz respostas já geradas nem apaga dados que tenham sido enviados anteriormente a um provedor externo. Os modelos recebem o contexto das lembranças selecionadas quando usados no Ratel.
- Arquivos anexados, imagens e resultados de ferramentas não são copiados integralmente para as memórias. O que é lembrado é o texto da conversa. Não há duplicação dos arquivos do computador.

Os arquivos JSON são locais e legíveis, sem criptografia própria do Ratel. O armazenamento não acessa câmera ou microfone.

## Sincronização com Obsidian

Após reiniciar, o Ratel usa inicialmente o cofre exportado em `outputs\Memorias-Ratel-Obsidian`. Na tela **Memórias**, os botões **Escolher cofre**, **Sincronizar agora** e **Desconectar** permitem gerenciar essa conexão.

- Enquanto o Ratel estiver aberto, ele verifica o cofre a cada 3 segundos, além de sincronizar ao salvar e consultar memórias. Com o Ratel fechado, as edições serão importadas na próxima abertura.
- Novas memórias são exportadas e alterações nas notas identificadas pelo campo `ratel_memory_id` são importadas. A edição manual passa a prevalecer sobre o resumo gerado do histórico.
- Excluir uma nota identificada esquece a memória após confirmar sua ausência em duas verificações. Isso evita interpretar o salvamento temporário de um editor como exclusão.
- Excluir uma memória no Ratel envia sua nota à Lixeira do Windows. O texto da conversa original continua no histórico.
- Notas comuns, novas notas sem o identificador do Ratel, configurações `.obsidian` e pastas de plugins não são importadas nem alteradas.
- Renomear ou mover uma nota dentro do cofre preserva sua ligação pelo identificador. Não remova esse campo; notas duplicadas com o mesmo identificador precisam ter a cópia desassociada antes de prosseguir.
- Quando os dois lados mudam antes de sincronizar, a versão da nota do Obsidian prevalece e a versão do Ratel fica em **Conflitos Ratel**. Um conflito entre exclusão no Ratel e edição no Obsidian também preserva uma cópia da edição.
- Um cofre inacessível pausa sua sincronização e mostra o erro na tela de memórias; isso não é tratado como exclusão de todas as notas.
- O arquivo `.ratel-sync.json` é o registro técnico dos arquivos sincronizados. Preserve-o para manter a detecção de alterações e exclusões.
- A nota **Ratel - Índice** é atualizada com links para as memórias. Não há transmissão para serviços externos nesta sincronização de pastas.

Teste adicional: `node --test tests/obsidian-sync.test.js`.

Validação: `node --test tests/memory.test.js` cobre persistência, exclusão sem reimportação, limpeza, busca nos originais, pausa, edição de chats, paginação, IPC, inclusão de contexto e cancelamento.
