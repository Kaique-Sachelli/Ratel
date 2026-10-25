# Preparação dos prompts de imagem

Reinicie o Ratel e ative **Imagem**. A opção **Detalhar prompt** vem ativada e pode ser desmarcada para enviar o pedido original diretamente.

## Fluxo

1. O Ratel verifica se a API do Forge está disponível e identifica o checkpoint ativo.
2. Quando suportado, descarrega temporariamente o checkpoint de imagem antes de usar o Qwen, para reduzir a disputa por VRAM.
3. O `qwen3.5:4b` local transforma o pedido em uma descrição visual em inglês, mantendo os elementos especificados. O pedido original não é enviado a uma API externa por esse aprimoramento.
4. O Ratel valida textos entre aspas, números, tags LoRA e um conjunto de traduções visuais inequívocas, incluindo objetos, animais, cores e estilos comuns. Não há garantia automática de fidelidade semântica completa; a lista de âncoras é limitada.
5. O modelo de texto é descarregado, o checkpoint de imagem é recarregado e o prompt preparado segue para o Forge.

O reescritor recebe orientações para detalhar assunto, ação, ambiente, composição, iluminação, materiais e estilo somente quando relevantes. Um logo vetorial não deve virar uma fotografia; o pedido não deve ganhar personagens, gênero ou cenário diferente sem necessidade.

O prompt negativo usa uma lista curta de defeitos acidentais. Ela evita bloquear desfoque ou marca d'água quando esses efeitos são pedidos. Um prompt negativo fornecido explicitamente por código é preservado, inclusive se estiver vazio.

## Transparência e falhas

- Ao terminar, **Ver prompt enviado ao gerador** mostra o pedido original, o prompt utilizado, o prompt negativo e se houve aprimoramento.
- Se o Qwen não responder, retornar JSON inválido, perder um elemento protegido ou o Forge não oferecer descarregamento de checkpoint, o pedido original é preservado. O motivo fica registrado junto da imagem.
- Pedidos com mais de 6.000 caracteres são preservados sem reescrita para evitar truncar instruções.
- Cancelar interrompe a preparação ou a geração. O botão **Gerar novamente** volta ao pedido original, para não expandir repetidamente um prompt já expandido.
- O aprimoramento pode adicionar tempo à geração. No teste real com um pedido de logo, a reescrita levou aproximadamente 18 segundos neste notebook; outros pedidos podem variar.
- Os parâmetros existentes de geração (512 × 512, 20 passos e CFG 7) foram mantidos. Um prompt melhor não garante uma boa imagem: checkpoint e parâmetros também influenciam o resultado.

## Verificação

Treze testes em `tests/image-prompts.test.js` passaram, incluindo a passagem pelo processo principal até o corpo enviado à API do Forge, com os serviços simulados. A interface também foi verificada em DOM com dados de teste. O Qwen foi testado de verdade; o Forge estava indisponível, então não houve avaliação visual de uma imagem nesta alteração.
