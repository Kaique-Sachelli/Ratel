# Arquitetura do JarvisV2

## Visao geral

Fluxo principal:

```text
Microfone ou texto
  -> Wake word / entrada do usuario
  -> Interpretador de comandos
  -> Roteador de habilidades
  -> IA conversacional ou automacao
  -> Resposta em texto
  -> Voz / HUD / acao local
```

## Componentes

### 1. Entrada

- Texto no terminal para MVP.
- Voz via `SpeechRecognition` como proximo passo.
- Wake word configuravel em `.env`.

### 2. Cerebro

- `AssistantCore` recebe mensagens.
- `CommandRouter` decide se a entrada e comando local ou pergunta para IA.
- `OpenAIClient` centraliza chamadas ao modelo.

### 3. Habilidades

- Abrir aplicativos.
- Pesquisar na internet pelo navegador.
- Modo dev/gamer.
- Status do sistema.
- Futuramente: Spotify, calendario, tarefas, memoria e Home Assistant.

### 4. Saida

- Terminal no MVP.
- Windows TTS quando disponivel.
- HUD web para visual futurista.

## Evolucao recomendada

- Adicionar API local FastAPI para conectar HUD e backend.
- Criar websocket para animar comandos em tempo real.
- Adicionar memoria persistente com SQLite.
- Integrar Home Assistant.
- Criar app Flutter mobile.
