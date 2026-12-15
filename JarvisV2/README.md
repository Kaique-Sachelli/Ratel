# JarvisV2

Assistente pessoal estilo JARVIS para PC, criado como MVP evolutivo com voz, IA, automacoes locais, comandos personalizados e uma HUD futurista.

## O que ja vem pronto

- Backend em Python organizado por modulos.
- Integracao preparada para OpenAI.
- Camada de voz com Windows TTS e modo texto como fallback.
- Reconhecimento de voz opcional com Whisper ou Vosk.
- Executor de comandos para abrir programas, pesquisar na web e acionar rotinas.
- Interface HUD futurista em HTML/CSS/JS.
- Roadmap, arquitetura, stack e backlog inicial.
- Arquivos `.env.example`, `requirements.txt` e scripts de execucao.

## Como rodar o MVP

1. Entre na pasta do backend:

```powershell
cd C:\Users\Kaique\Desktop\JarvisV2\backend
```

2. Crie e ative um ambiente virtual:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

3. Instale dependencias:

```powershell
pip install -r requirements.txt
```

4. Copie o `.env.example` para `.env` e coloque sua chave da OpenAI:

```powershell
Copy-Item ..\.env.example .env
```

5. Rode no modo texto:

```powershell
python -m jarvis.main --mode text
```

6. Abra a HUD:

```powershell
start C:\Users\Kaique\Desktop\JarvisV2\frontend\hud\index.html
```

## Comandos de exemplo

- `jarvis abrir navegador`
- `jarvis abrir vscode`
- `jarvis pesquisar inteligencia artificial`
- `jarvis modo dev`
- `jarvis status`
- `jarvis sair`

## Estrutura

```text
JarvisV2/
  backend/       Core Python do assistente
  frontend/      HUD visual futurista
  docs/          Arquitetura, stack e roadmap
  config/        Comandos e perfis
  scripts/       Scripts auxiliares
  tests/         Base para testes
```
