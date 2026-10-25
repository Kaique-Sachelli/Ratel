# Agente de arquivos do Ratel

Etapa adicionada em 24/10/2026. O Ratel usa diretamente a API local do Ollama com chamadas de ferramentas; a extensão Cline do VS Code não é necessária para usar este modo. Uma integração com o Cline CLI seria um adaptador adicional, separado desta implementação.

## Como usar

1. Feche e abra novamente o Ratel para carregar o código atualizado.
2. Mantenha o Ollama funcionando com `qwen3.5:4b` instalado.
3. Clique em **Arquivos do PC**, no topo da janela, e escolha a pasta.
4. O seletor passa para **Agente de arquivos**. Envie um pedido pequeno, por exemplo: “Liste os arquivos e subpastas desta pasta”.
5. Para organizar: “Crie a pasta Textos e mova o arquivo notas.txt para ela”. Confirme ou recuse cada alteração na janela do Ratel.

A pasta selecionada é salva nas preferências do aplicativo. Ao reiniciar, o acesso de leitura precisa ser autorizado novamente. A troca de pasta é bloqueada durante uma tarefa. Não execute duas tarefas de arquivos simultâneas.

## Capacidades e limites

- Listar pastas por páginas de 80 entradas; explorar subpastas em chamadas separadas.
- Ler texto UTF-8 de até 128 KB, em trechos de 6.000 caracteres.
- Criar e substituir arquivos de texto; criar pastas; mover e renomear arquivos ou pastas.
- Enviar itens à Lixeira do Windows, sem exclusão permanente pelo agente.
- PDF, Word, Excel, imagens e outros binários podem ser listados e organizados; seu conteúdo não é editado neste modo.
- Cada criação, edição, movimentação e envio à Lixeira exige confirmação nativa.
- Na substituição de texto, o original fica em `file-agent-backups` dentro da pasta de dados do aplicativo (`app.getPath('userData')`). O caminho da cópia é devolvido à IA e pode ser solicitado na conversa. Não há restauração automática pela interface nesta versão.
- Caminhos fora da pasta autorizada, links e junções são bloqueados. Não há ferramenta para executar comandos do terminal.
- Modelo padrão: `qwen3.5:4b`; contexto solicitado: 4.096 tokens; uma tarefa por vez; até 12 rodadas e 5 minutos por tarefa.
- Cancelamento interrompe novas ações; alterações já confirmadas e concluídas são mantidas. Se uma confirmação estiver aberta, feche-a para encerrar a espera.
- Esta versão entrega o texto após cada rodada de resposta, em vez de transmitir cada token durante a geração.
- Modelos identificados como remotos/nuvem e servidores externos são recusados neste modo.
- A restrição é aplicada nas ferramentas do aplicativo; não constitui isolamento completo contra outro processo alterando o sistema de arquivos simultaneamente.

## Arquitetura

`Interface Ratel → ProviderManager (agent:files) → IPC Electron → file-agent.js → Ollama /api/chat → file-tools.js → confirmação e arquivos`

`file-agent.js` mantém o ciclo de chamadas, cancelamento e autorização da pasta por janela. `file-tools.js` valida os caminhos, aplica as alterações e cria cópias dos textos substituídos. A seleção do agente utiliza o histórico existente da conversa; os resultados completos das ferramentas são limitados ao ciclo atual.

## Verificação

Execute `node --test tests/file-agent.test.js`. O teste de junção real pode ser ignorado quando o sandbox do Windows impede a criação da junção. Os demais testes cobrem edição com cópia do original, recusa, cancelamento, escape de caminho, movimentação, conteúdo binário, uso de ferramentas e recusa de servidor externo/nuvem.

Também foi realizada leitura real com o Ollama e `qwen3.5:4b`, usando exclusivamente um arquivo de teste. A edição de documentos reais do usuário não foi usada como teste.

## Referências técnicas

- https://github.com/ollama/ollama/blob/main/docs/capabilities/tool-calling.mdx
- https://github.com/cline/cline/blob/main/docs/usage/cli-overview.mdx
- https://github.com/ollama/ollama/blob/main/docs/integrations/cline-cli.mdx
