# Histórico de Versões e Atualizações – Ratel

> **Política de Versionamento do Ratel**
> - **Versão atual:** `V3.2` (`package.json`: `3.2.0` · Inicialização: `RATEL V3.2 · NEURAL ENGINE`)
> - **Incremento padrão:** a cada nova funcionalidade ou melhoria solicitada e implementada, incrementar o número secundário (`V3.0` → `V3.1` → `V3.2` → …).
> - **Mudança de geração (Major):** quando o usuário decidir virar de versão principal (ex.: `V4.0`), reiniciar o ciclo (`V4.0`, `V4.1`, …).
> - **Checklist obrigatório a cada atualização implementada:**
>   1. Registrar a nova versão com data e lista de mudanças neste `CHANGELOG.md`.
>   2. Atualizar `"version"` em `package.json` (ex.: `3.1.0`).
>   3. Atualizar `data-version="V3.x"` e o título do preloader (`RATEL V3.x · NEURAL ENGINE`) em `index.html` (lido automaticamente por `ratel-2-0-fx.js`).

---

## [V3.2] — 26/12/2026
### Adicionado & Melhorado
- **📘 50 Playbooks Metodológicos de Mercado (`director-playbooks.js`):**
  - As 50 habilidades dos 12 especialistas deixaram de ser apenas títulos e passaram a ser **Playbooks estruturados** pesquisados em referências atuais de mercado (2025/2026): **JTBD 4 Forces**, **PAS + Hook-Retain-Reward** (40–125 caracteres), **Meta Andromeda + teste criativo 3-2-2** com guardrails de 3× CPA, **Google Ads STAG + negativação**, **Core Web Vitals (LCP/INP/CLS)**, **GA4 + Meta CAPI** com deduplicação `event_id` e taxonomia UTM minúscula, **BANT+ / SPIN / SPICED**, **Precificação por Valor em 3 planos + Mutual Action Plan**, **Onboarding TTFV** e **Unit Economics (CAC / LTV / Payback / NRR / WBR)**.
  - Cada playbook contém **Framework**, **Objetivo**, **Passo a passo operacional**, **Formato obrigatório de saída** e **Checklist de qualidade**.
- **Injeção automática de Playbooks nos prompts (`director-team.js`):**
  - Quando o Diretor aciona um especialista, o motor seleciona automaticamente os playbooks mais aderentes ao pedido (ou executa o playbook exato escolhido via `forcedPlaybookId`) e injeta framework, etapas, formato e checklist diretamente no prompt do modelo.
- **Navegador, Inspetor e Editor de Playbooks na UI (`director-team-ui.js` + `index.html` + `main.js` + `preload.js`):**
  - Todas as tags de habilidades na Roda 3D agora são clicáveis para abrir o Playbook completo e executá-lo em 1 clique (`▶ Executar Playbook`).
  - Nova sub-aba **`📘 Playbooks (50)`** com busca instantânea por nome/framework/especialista, edição de qualquer playbook existente, botão **Restaurar padrão** e criação de **novos playbooks personalizados** salvos em `director-team.json`.
- **Inicialização atualizada:** preloader exibindo **`RATEL V3.2 · NEURAL ENGINE`** (`package.json` `3.2.0`).

---

## [V3.1] — 26/12/2026
### Adicionado
- **🏛️ Diretor & Equipe IA (3ª aba da Central do Agente no Modo Dark):**
  - **Roda 3D Interativa em tempo real (`director-wheel-3d.js`):** projeção perspectiva 3D leve em Canvas 2D com controle de câmera por arraste 360° (yaw/pitch), Zoom via scroll ou botões (`−`/`+`), 4 presets de câmera (*Perspectiva*, *Topo*, *Baixa*, *Diretor*), destaque 3D elevado + feixes luminosos viajando do **Diretor** até o especialista atuando ao vivo, e pausa automática quando a aba está oculta.
  - **Explicador interativo por clique (`director-team-ui.js`):** clicar no Diretor, em qualquer um dos **7 Setores** (*Pesquisa, Conteúdo, Divulgação, Interessados, Propostas, Clientes, Números*) ou nos **12 Especialistas** abre na hora o cartão explicando o que aquela área faz, como é feito, qual ferramenta do Ratel integra, suas habilidades (total de **50 habilidades**) e botão para acioná-lo diretamente.
  - **Motor Multi-Agente + Perfil Base Prifma Core (`director-team.js`):** chat único com o Diretor, núcleo editável da empresa (*Voz, Regras, Oferta, Time*) já pré-configurado para a **Prifma Core** (com suporte a múltiplas empresas), aprovação humana (`Aprovar` / `Pedir ajuste`) e ciclo **⭐ Virou Modelo** que salva Templates Vencedores (inclusive no Obsidian) e realimenta automaticamente o setor **Pesquisa**.
- **Inicialização atualizada:** preloader exibindo **`RATEL V3.1 · NEURAL ENGINE`** (`package.json` `3.1.0`).

---

## [V3.0] — 26/12/2026 *(Início do ciclo V3)*
### Adicionado & Consolidado
- **Sistema oficial de versionamento e changelog (`CHANGELOG.md`):** registro contínuo de todas as implementações e sincronização automática da versão exibida na tela de inicialização (`RATEL V3.0 · NEURAL ENGINE`).
- **Preloader dinâmico por versão (`index.html` + `ratel-2-0-fx.js` + `package.json`):** `ratel-2-0-fx.js` agora lê `data-version` do `<body>` para renderizar sempre o número da versão atual na inicialização.
- **Ponte USB/ADB autossuficiente (`vendor/platform-tools/adb.exe` + `usb-bridge.js` + `context-manager-ui.js`):**
  - ADB oficial do Google embutido no projeto (sem depender de Android SDK instalado no Windows).
  - Detecção simultânea validada para 2 celulares Android via USB (Galaxy S21 FE + Galaxy A21s).
  - Feedback visual ao clicar em *"Escanear Celulares USB"* (`⏳ Escaneando USB…` + toast) e recarregamento imediato dos cartões ao vincular **IA Auxiliar** ou **Monitor**.

---

## [V2.0] — 01/12/2026 a 16/12/2026 *(Geração V2 concluída)*
### Principais Marcos Implementados
- **Interface Ratel 2.0 & Otimização 60 FPS:** 5 cenários animados 3D/shaders, HUD técnica (`HUD ON/OFF`), dock magnético, seletor de **Esforço** interativo, comparação de **2 IAs**, perfis de desempenho (`Alto / Equilibrado / Turbo`), *Auto-Throttle* durante inferência e `ResizeObserver` / sprite cache.
- **Núcleo Jarvis (`jarvis-core.js`, `jarvis-hardware.js`, `jarvis-sensors.js`):** EventBus + Máquina de Estados validada (7 estados), comandos instantâneos 0 ms sem IA (volume CoreAudio, brilho WMI, mídia/Spotify Win32, apps, `modo dev/foco/gamer`, hora/data e telemetria CPU/RAM/GPU/bateria) + sensores opcionais (Wake Word `"Ratel"`, espectro FFT 64 bandas e webcam de presença econômica).
- **Conversação Natural (`natural-conversation.js` + `orbital-orb.js`):** diálogo por voz neural PT-BR com streaming frase-a-frase e *barge-in*.
- **Curador Inteligente de Memórias (`memory-curator.js`):** filtragem de mensagens triviais, nomeação semântica e criação dinâmica de pastas temáticas no Obsidian.
- **Gerenciador de Contexto & Checkpoints (`context-checkpoint-manager.js`, `resource-manager.js`):** salvamento automático de checkpoints no Obsidian e continuidade transparente em tarefas longas.
- **Modo Dark Expandido:** **App Builder Live** (exclusivo Modo Dark), **Prospector Google Maps** e **Funções Extras** (6 abas: Conversor Universal Offline, Imagens IA com **FLUX.1 Dev NF4 12B** rodando em camadas na RTX 2050 4 GB + `--vae-in-cpu`, Vídeo & Modelos com Chat Diretor, Estúdio IA com Drive/Prifma/Carrossel/Reels/Mobile, Planilhas IA e Inspetor & Hash SHA-256/MD5).
- **Modo Anônimo (`Ctrl+Shift+N`):** conversas, imagens e vídeos efêmeros em pasta temporária com expurgo automático ao fechar.
- **Cyber Lab (Sentinel Deck):** ambiente isolado em roxo/verde com transição **Caveira Binária** (ida e volta), 3 cenários exclusivos, modelo dedicado `deephat:7b` (verificado por SHA-256), Dataset Híbrido (RAG isolado) e aba *Funções Cyber*.
- **Multiplataforma Android (`android-node/ratel-node.apk`):** app nativo **Ratel Node 2.0** para usar celulares antigos como Nó Auxiliar de IA e Monitor Mobile via USB/ADB ou Wi-Fi LAN.
- **Documentação e Roteiros:** `DOCUMENTACAO_RATEL_V1.docx`, `DOCUMENTACAO_RATEL_V2.docx`, `ROTEIRO_APRESENTACAO_RATEL_V1.docx` e `ROTEIRO_APRESENTACAO_RATEL_V2.docx`.

---

## [V1.0] — 24/10/2026 a 30/11/2026 *(Base Soberana Local)*
### Principais Marcos Implementados
- Protótipo inicial em arquivo único (`ratel.html`) evoluído para aplicativo desktop **Electron** (`main.js`, `preload.js`, `app.js`).
- Chat local em streaming via **Ollama** e motor CUDA embarcado (`llama-engine.js`) com modo *Pensar*, anexos locais (`file-reader.js`) e lançador de ferramentas externas (`providers.js`).
- **Memória Persistente** (`ratel-memories.json`) com sincronização bidirecional para cofres **Obsidian** (`obsidian-sync.js`).
- **Agente Local de Arquivos** (`file-agent.js`, `file-tools.js`) restrito à pasta autorizada, com confirmação humana, backups automáticos e envio exclusivo à Lixeira.
- **Modo Dark** (duplo clique no mascote + animação *Haki*) liberando a **Central do Agente** com missões e checkpoints.
- Painel **Ferramentas do Ratel (`Ctrl+K`)** (Tarefas, Alterações/Desfazer, Permissões, Memórias, Busca Geral, Diagnóstico e Atalhos `/`), notificações desktop na bandeja e primeira integração com **Stable Diffusion WebUI Forge**.
