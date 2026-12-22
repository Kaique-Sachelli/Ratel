# Projeto Integrador

**Disciplina:** TTI206 – Desenvolvimento Multiplataformas  
**Nome do Projeto:** Ratel v2.0 – Ecossistema Multiplataforma (Desktop + Android) de Inteligência Artificial Local, Agentes Autônomos, Mídia e Cibersegurança

---

## Integrantes do Grupo

| RA | Nome Completo |
| :--- | :--- |
| `[Preencher RA]` | Kaique Sachelli |
| `[Preencher RA]` | `[Preencher Nome Completo]` |
| `[Preencher RA]` | `[Preencher Nome Completo]` |
| `[Preencher RA]` | `[Preencher Nome Completo]` |
| `[Preencher RA]` | `[Preencher Nome Completo]` |
| `[Preencher RA]` | `[Preencher Nome Completo]` |

---

## Sumário

1. [Descrição/Resumo do Projeto](#1-descriçãoresumo-do-projeto)
2. [Tecnologias Empregadas](#2-tecnologias-empregadas)
3. [Definição de Papéis no Projeto](#3-definição-de-papéis-no-projeto)
4. [Levantamento dos Requisitos do Sistema de Software – Product Backlog](#4-levantamento-dos-requisitos-do-sistema-de-software--product-backlog)
5. [Modelo de Banco de Dados](#5-modelo-de-banco-de-dados)
6. [Planejamento da Sprint 1 – Sprint Backlog](#6-planejamento-da-sprint-1--sprint-backlog)
   - [6.1. Implementação e Testes – Sprint 1](#61-implementação-e-testes--sprint-1)
   - [6.2. Review da Sprint 1](#62-review-da-sprint-1)
   - [6.3. Retrospectiva da Sprint 1](#63-retrospectiva-da-sprint-1)
7. [Sprint 2](#7-sprint-2)
   - [7.1. Planejamento da Sprint 2 – Sprint Backlog](#71-planejamento-da-sprint-2--sprint-backlog)
   - [7.2. Implementação e Testes – Sprint 2](#72-implementação-e-testes--sprint-2)
   - [7.3. Review da Sprint 2](#73-review-da-sprint-2)
   - [7.4. Retrospectiva da Sprint 2](#74-retrospectiva-da-sprint-2)
8. [Registro da Apresentação ao Parceiro](#8-registro-da-apresentação-ao-parceiro)
9. [Registro de Telas do Software Final](#9-registro-de-telas-do-software-final)
10. [Referências](#10-referências)
11. [Apêndice I](#11-apêndice-i)

---

## 1. Descrição/Resumo do Projeto

### 1.1. Apresentação do Projeto
O **Ratel v2.0** representa a evolução arquitetural, visual e multiplataforma do Ratel v1.0, transformando o assistente desktop em um **ecossistema integrado Desktop (Electron/Windows) + Mobile (Android APK nativo `Ratel Node 2.0`)**. A versão 2.0 introduz três universos operacionais distintos — **Modo Padrão**, **Modo Dark** e **Cyber Lab (Sentinel Deck)** —, além de otimização de renderização 60 FPS com *Auto-Throttle* de GPU, **Conversação Natural** por voz neural em tempo real, **Curador Inteligente de Memórias** no Obsidian, **Gerenciador de Contexto com Checkpoints automáticos**, **App Builder Live**, **Prospector Google Maps**, **Estúdio de Conteúdo**, **Funções Extras** (conversor offline, criação de imagens com **FLUX.1 Dev NF4 12B** rodando em camadas e geração de vídeos com **Modo Anônimo**), expansão computacional via **celulares Android (USB/ADB e LAN)** e o **Núcleo Jarvis** (EventBus, FSM validada, comandos nativos de hardware/mídia em 0 ms, Wake Word, FFT 64 bandas e detecção econômica de presença).

### 1.2. Contexto do Problema a Ser Resolvido
Após a validação da v1.0 em uso real em hardware intermediário (notebook com **8 GB RAM DDR5** e **NVIDIA RTX 2050 4 GB VRAM**), emergiram seis desafios técnicos de segunda geração:
1. **Saturação de janela de contexto em tarefas extensas:** conversas longas atingiam o limite de tokens, forçando o usuário a recomeçar e reexplicar o progresso manualmente.
2. **Poluição do cofre Obsidian:** salvar toda mensagem (como *"oi"* ou *"ok"*) inflava o cofre sem organização semântica por tema.
3. **Limitação de RAM/VRAM com modelos grandes:** rodar modelos de imagem de 12 bilhões de parâmetros (FLUX.1 Dev) e manter efeitos visuais fluidos em 8 GB RAM / 4 GB VRAM causava quedas de FPS e erros de falta de memória.
4. **Necessidade de isolamento para cibersegurança defensiva:** regras e datasets técnicos de segurança não podiam vazar para o chat comum nem para as memórias pessoais.
5. **Privacidade efêmera em criações sensíveis:** necessidade de um Modo Anônimo completo para conversas, imagens e vídeos sem deixar rastros permanentes.
6. **Subaproveitamento de dispositivos secundários:** smartphones Android parados podiam atuar como nós auxiliares de IA e monitores móveis de telemetria conectados via cabo USB ou rede local.

### 1.3. Objetivo do Sistema e Benefícios Esperados
**Objetivo Geral:** consolidar uma plataforma multiplataforma (Desktop Electron + Android Nativo) soberana, modular e otimizada para hardware de consumo, unificando produtividade, criação multimídia, cibersegurança isolada, automação de hardware e processamento distribuído em rede/USB.

**Benefícios Esperados:**
- **Multiplataforma de verdade (PC + Android):** o aplicativo Android `Ratel Node 2.0` conecta-se ao PC via ponte ADB/USB (`<1 ms` de latência) ou Wi-Fi LAN, atuando como **Nó Auxiliar de IA** ou **Monitor Mobile** de RAM/GPU.
- **Execução viável de modelos pesados em 4 GB VRAM:** estratégia de carregamento em camadas (`--always-low-vram --always-offload-from-vram --vae-in-cpu`) permite gerar imagens com **FLUX.1 Dev NF4 (12B)** na RTX 2050.
- **Desempenho adaptativo:** perfis `Alto / Equilibrado / Turbo`, pausa automática de cenários encobertos e *Auto-Throttle* durante inferência.
- **Memória inteligente e contexto contínuo:** curadoria automática de memórias em grupos temáticos no Obsidian e reinício transparente de contexto com continuidade por **Checkpoint**.
- **Comandos instantâneos estilo Jarvis (0 ms):** controle nativo de volume, brilho, mídia/Spotify, telemetria e modos de ambiente sem acordar a IA.

### 1.4. Público-Alvo e Stakeholders Envolvidos
- **Público-alvo:** desenvolvedores full-stack, analistas de cibersegurança defensiva, criadores de conteúdo/pequenas empresas (ex.: *Prifma Core*), freelancers em prospecção local e entusiastas de IA local em notebooks de entrada/intermediários.
- **Stakeholders:** parceiro avaliador, usuário final, equipe TTI206 e professores orientadores.

### 1.5. Escopo do Projeto (Versão 2.0)

| O que SERÁ implementado (Escopo v2.0) | O que NÃO será implementado na v2.0 (Fora de Escopo) |
| :--- | :--- |
| Interface **Ratel 2.0** (cenários 60 FPS, HUD técnica, seletor de Esforço, 2 IAs lado a lado e perfis `Alto/Equilibrado/Turbo`). | Serviço SaaS multi-tenant hospedado em nuvem pública com cobrança por assinatura. |
| **Conversação Natural** (vozes neurais PT-BR, streaming frase-a-frase e *barge-in*) + **Curador Inteligente Obsidian** (filtro + grupos dinâmicos). | Clonagem de voz de terceiros sem consentimento ou síntese comercial paga obrigatória. |
| **App Builder Live** (Modo Dark), **Prospector Google Maps**, **Conversor Offline** e **Estúdio de Conteúdo** (Drive/identidade visual). | Publicação automática não assistida em redes sociais ou envio massivo de spam/cold messages. |
| **Imagens IA (Flux 12B por camadas + Chat Diretor)**, **Vídeos IA** e **Modo Anônimo (`Ctrl+Shift+N`)** com expurgo automático. | Renderização de longas-metragens ou edição de vídeo não linear completa em linha do tempo multipista. |
| **Cyber Lab (Sentinel Deck)** isolado com `deephat:7b`, **RAG Híbrido** (dataset 1.000 exemplos) e transição da **Caveira Binária** (ida e volta). | Execução ofensiva automatizada contra alvos externos ou remoção de controles de segurança de terceiros. |
| **Gerenciador de Contexto com Checkpoint automático** + **App Android `Ratel Node 2.0`** (USB/ADB + LAN) + **Núcleo Jarvis** (FSM, EventBus, Hardware Windows, Wake Word, FFT 64 bandas e Webcam Econômica). | Versão nativa iOS (App Store) ou cluster distribuído pela internet pública (WAN). |

---

## 2. Tecnologias Empregadas

### 2.1. Linguagens de Programação Utilizadas
- **JavaScript (ES2022+):** núcleo desktop (Electron Main, Preload e Renderer) — arquitetura modular com mais de 40 módulos desacoplados.
- **Java (Android SDK / Gradle):** aplicativo móvel nativo **Ratel Node 2.0** (`android-node/app/src/main/java/com/ratel/node/MainActivity.java`) empacotado em `ratel-node.apk`.
- **Python 3.10 / 3.12:** worker auxiliar do Estúdio de Conteúdo (`content-studio-worker.py`) e runtime do Stable Diffusion WebUI Forge (PyTorch 2.3.1 + CUDA 12.1 + bitsandbytes NF4).
- **PowerShell / C# Inline (Win32 COM & WMI):** controle nativo de áudio (CoreAudio `IAudioEndpointVolume`), brilho (`WmiMonitorBrightnessMethods`) e teclas de mídia (`user32.dll keybd_event`) sem dependências externas.
- **HTML5, CSS3, SVG e Canvas 2D:** interfaces dos três universos (Normal, Modo Dark, Cyber Lab), animações 60 FPS e visualizador FFT de 64 bandas.

### 2.2. Frameworks, Motores e Bibliotecas Adotadas
- **Electron (`^35.0.0`) & Node.js:** runtime multiplataforma desktop com `contextIsolation: true`.
- **Android SDK / Gradle (`android-node`):** compilação do APK `Ratel Node 2.0` (`versionName "2.0.0"`) com WebView de telemetria otimizada e ponte ADB (`usb-bridge.js`).
- **Motor Local `llama.cpp` (`llama-engine.js`) & Ollama:** suporte simultâneo a `qwen3.5:4b` (uso geral) e `deephat:7b` (Cyber Lab isolado), além de integração com API Gemini para estúdio de conteúdo.
- **Stable Diffusion WebUI Forge (`flux1-dev-bnb-nf4-v2.safetensors`):** inferência em etapas (`--always-low-vram --always-offload-from-vram --vae-in-cpu`) com detecção automática de perfil Flux (`CFG 1.0`, `Distilled 3.5`, `Euler/Simple`).
- **Web Audio API (`AnalyserNode`) & MediaDevices API:** áudio procedural (transições Haki/Caveira), espectro FFT 64 bandas e detecção de presença econômica por webcam.
- **GSAP (`^3.15.0`) & `node:test`:** microinterações e suíte nativa de testes automatizados (28 arquivos de teste).

### 2.3. Banco de Dados / Persistência e Justificativa
A v2.0 amplia o modelo de persistência local particionada por domínio (JSON estruturado + Markdown Obsidian + diretório efêmero do SO):
- **Base herdada da v1:** `ratel-state.json`, `ratel-memories.json`, `.ratel-sync.json`, `ratel-agent-studio.json`, `ratel-tools.json`.
- **Novos repositórios da v2.0:**
  - `cyber-lab-config.json`, `cyber-lab-dataset.json` e `cyber-lab-history.json`: armazenamento **fisicamente isolado** do chat comum e do Obsidian para o Cyber Lab.
  - `context-checkpoints/<Projeto>/*.md` (Obsidian) + `context-config.json`: checkpoints estruturados para continuidade automática após reinício de contexto.
  - `lan-worker.json` e `usb-bridge.json`: registro de nós auxiliares Android (seriais ADB, papéis `ai`/`monitor`, URLs e PINs de sessão).
  - `content-studio.json` + cache de referências do Google Drive (`drive-style-sync.js`).
  - `os.tmpdir()/ratel-anon-media/`: repositório volátil para imagens/vídeos do **Modo Anônimo**, com nomes opacos (`anon-img-*`, `anon-vid-*`) e expurgo garantido no evento `before-quit`.

**Justificativa Técnica:** mantém portabilidade zero-install entre PCs Windows/Linux/macOS, preserva separação física rigorosa entre dados comuns, dados do Cyber Lab e dados anônimos temporários, e permite leitura direta no Obsidian sem camada ORM ou serviço de banco em segundo plano consumindo parte dos 8 GB de RAM.

### 2.4. Ferramentas Auxiliares
- **Git & GitHub:** `https://github.com/Kaique-Sachelli/Ratel.git` (histórico completo de evolução v1 → v2).
- **Android Platform Tools (`adb`):** descoberta de dispositivos USB, instalação automatizada do APK (`adb install -r`) e túneis TCP (`adb forward` / `adb reverse`).
- **Visual Studio Code, Obsidian, Trello / GitHub Projects e `nvidia-smi`.**

---

## 3. Definição de Papéis no Projeto

### 3.1. Estrutura do Time (Framework SCRUM)

| Papel no SCRUM | Integrante(s) | Responsabilidades Principais na v2.0 |
| :--- | :--- | :--- |
| **Product Owner (PO)** | Kaique Sachelli *(ou integrante designado)* | Definir roadmap evolutivo v2.0 (UX, voz, mídia, Cyber Lab, Android e Jarvis), priorizar backlog e validar cada entrega com o parceiro. |
| **Scrum Master (SM)** | `[Preencher Nome]` | Conduzir ritos ágeis, monitorar orçamento de RAM/FPS como critério de pronto (*Definition of Done*) e remover bloqueios. |
| **Dev Core / IA / Multiplataforma** | Kaique Sachelli, `[Preencher Nome]` | Implementar `memory-curator.js`, `context-checkpoint-manager.js`, `cyber-lab.js`, `lan-worker-manager.js`, `usb-bridge.js`, app Android `Ratel Node`, `image-quality-pipeline.js` e `jarvis-hardware.js`. |
| **Dev Frontend / Motion / Sensores** | `[Preencher Nome]` | Implementar Ratel 2.0 (`ratel-2-0-*`), `natural-conversation.js`, `app-builder.js`, `cyber-lab-fx.js`, `cyber-transition.js`, `extra-tools-ui.js` e `jarvis-sensors.js`. |
| **QA / Performance & Segurança** | `[Preencher Nome]` | Criar 17 novas suítes de testes (`86` novos casos automatizados), auditar SHA-256 de modelos (`deephat:7b`), testar VRAM/RAM e validar regressão completa. |

### 3.2. Modelo de Processo Adotado e Justificativa Técnica
Manteve-se o **framework ágil SCRUM** em Sprints iterativas com **Definition of Done (DoD)** reforçada: nenhuma funcionalidade entra em `main` sem passar na suíte `node --test`, respeitar o teto de memória (8 GB RAM / 4 GB VRAM) e preservar o isolamento de privacidade (Modo Anônimo e Cyber Lab).

### 3.3. Matriz de Responsabilidades (RACI)

*Legenda: **R** = Responsável | **A** = Aprovador | **C** = Consultado | **I** = Informado*

| Atividade (Ciclo v2.0) | PO | SM | Dev Core/Mobile | Dev Frontend | QA/Perf | Parceiro |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Priorização do Backlog v2.0 e Escopo Multiplataforma | **A / R** | C | C | C | I | **C** |
| Redesign Ratel 2.0, Otimização 60 FPS e Voz Natural | **A** | I | C | **R** | C | I |
| Curador Obsidian, Checkpoint de Contexto e App Builder | **A** | I | **R** | **R** | C | I |
| Mídia Local (Flux 12B/Vídeo), Drive e Modo Anônimo | **A** | I | **R** | **R** | **C** | I |
| Cyber Lab (`deephat:7b`, RAG isolado, Caveira Binária) | **A** | I | **R** | **R** | **C** | I |
| App Android `Ratel Node 2.0` + Ponte USB/ADB + Jarvis | **A** | I | **R** | C | **C** | I |
| Testes Automatizados (86 casos v2) e Auditoria de Hardware | I | C | C | C | **A / R** | I |
| Review, Retrospectiva e Apresentação Final | **A** | **R** | R | R | R | **C** |

### 3.4. Estratégia de Gestão de Configuração de Software
- Repositório unificado em `https://github.com/Kaique-Sachelli/Ratel.git` contemplando app desktop (`*.js`, `*.css`, `index.html`), projeto Android (`android-node/`), worker Python (`content-studio-worker.py`) e todos os 28 arquivos de testes (`tests/`).
- Commits atômicos por entrega de valor (ex.: `ebb9f71 Refatorando todo o front-end`, `e08461c Adicionando função de checkpoint`, `12233e5 Adicionando modulo para divisão da ram com celulares`, `8f1334b Adicionando animação ao entrar e sair do cyber lab`, `cdfcf86 Otimizando animações`).
- Verificação criptográfica (SHA-256) para modelos locais importados e exclusão de binários pesados/artefatos temporários via `.gitignore`.

### 3.5. Cerimônias e Comunicação do Time
- **Planning (1h30)** no início de cada Sprint com quebra de histórias em tarefas frontend, backend/IPC, Android e testes.
- **Dailies rápidas (15 min)** com acompanhamento de impedimentos de hardware/driver (ADB, CUDA, VRAM).
- **Sprint Review (1h)** com demonstração ao vivo no notebook alvo + smartphones conectados via USB.
- **Retrospectiva (45 min)** focada em otimização de FPS, memória e qualidade de código.

---

## 4. Levantamento dos Requisitos do Sistema de Software – Product Backlog

### 4.1. Metodologia para Levantamento de Requisitos
O Backlog da v2.0 foi derivado de: (1) **feedback direto da apresentação da v1.0**; (2) **análise de gargalos reais de hardware** (8 GB RAM / RTX 2050 4 GB); (3) **referências visuais e estudos de UX** (`catalogo-design-integra-ratel.md`, `plano-refatoracao-ratel-2-0.md`); e (4) **análise comparativa com projetos auxiliares** (Jarvis V1/V2 para comandos de hardware, FSM e sensores).

### 4.2. Descrição Detalhada do Product Backlog (Ratel v2.0)

*Ferramenta de gerenciamento utilizada:* **Trello / GitHub Projects (Kanban)**.

| ID | Cartão de História de Usuário (Requisito v2.0) | Prioridade | Esforço (SP) | Sprint |
| :--- | :--- | :---: | :---: | :---: |
| **US15** | Como usuário, quero uma interface **Ratel 2.0** com cenários animados 60 FPS, HUD técnica, seletor de **Esforço** interativo, comparação de **2 IAs** e perfis de desempenho (`Alto/Equilibrado/Turbo`) com *Auto-Throttle*, para unir estética avançada e fluidez em 8 GB RAM. | Must | 13 | Sprint 1 |
| **US16** | Como usuário, quero **Conversação Natural** por voz neural PT-BR em tempo real (streaming frase-a-frase e *barge-in*), para dialogar com a IA sem usar as mãos. | Must | 8 | Sprint 1 |
| **US17** | Como usuário, quero um **Curador Inteligente de Memórias** que decida o que vale salvar, nomeie cada nota e crie grupos temáticos no Obsidian sob demanda, para evitar poluição no cofre. | Must | 8 | Sprint 1 |
| **US18** | Como usuário do Modo Dark, quero um **App Builder Live** (Desktop/Tablet/Mobile) restrito ao Modo Dark e um **Prospector Google Maps**, para criar aplicações web e prospectar clientes locais. | Must | 8 | Sprint 1 |
| **US19** | Como usuário, quero uma aba **Funções Extras** unificando **Conversor Offline**, **Estúdio de Conteúdo** (com referências visuais do Google Drive), **Imagens IA** e **Vídeos IA** com **Chat Diretor**, para produzir conteúdo em um só fluxo. | Must | 13 | Sprint 1 |
| **US20** | Como usuário, quero um **Gerenciador Inteligente de Contexto** que, ao atingir o limite de tokens em tarefas longas, salve um **Checkpoint** no Obsidian, reinicie o contexto e continue automaticamente, para não perder trabalho. | Must | 8 | Sprint 1 |
| **US21** | Como usuário com privacidade rigorosa, quero um **Modo Anônimo (`Ctrl+Shift+N`)** aplicável ao chat, imagens e vídeos com pasta temporária, nomes opacos e expurgo automático ao fechar, para não deixar rastros. | Must | 5 | Sprint 2 |
| **US22** | Como usuário de cibersegurança defensiva, quero um **Cyber Lab (Sentinel Deck)** com animação da **Caveira Binária** (entrada e saída reversa), modelo dedicado **`deephat:7b`** e **RAG Híbrido** (dataset 1.000 regras) 100% isolado do chat comum e do Obsidian. | Must | 13 | Sprint 2 |
| **US23** | Como usuário com GPU de 4 GB VRAM, quero que o Forge execute **FLUX.1 Dev NF4 (12B)** por etapas/camadas (`--always-low-vram --vae-in-cpu`), com início automático e seletor de checkpoints sincronizado no Ratel. | Must | 8 | Sprint 2 |
| **US24** | Como usuário com celulares Android sobrando, quero o aplicativo nativo **`Ratel Node 2.0` (APK)** e uma **Ponte USB/ADB + LAN** no Ratel para usar um celular como **Nó Auxiliar de IA** e outro como **Monitor Mobile** de RAM/GPU. | Must | 13 | Sprint 2 |
| **US25** | Como usuário, quero um **Núcleo Jarvis** no Ratel com `EventBus`, **FSM validada (7 estados)** e comandos instantâneos em 0 ms sem gastar IA (volume, brilho, Spotify/mídia, apps, modo Dev, hora e telemetria real do PC). | Must | 8 | Sprint 2 |
| **US26** | Como usuário, quero sensores opcionais e leves no pill `JARVIS` (**Wake Word `"Ratel"`**, **Espectro FFT 64 bandas** e **Presença por Webcam em Modo Econômico** que desliga a câmera enquanto uso o PC). | Should | 8 | Sprint 2 |

---

## 5. Modelo de Banco de Dados

O modelo lógico da **v2.0** estende as 10 entidades da v1.0 com **8 novas entidades especializadas**, mantendo separação estrita entre conhecimento principal, laboratório isolado de cibersegurança, nós multiplataforma Android e mídia anônima efêmera.

### 5.1. Diagrama Entidade-Relacionamento (Extensão v2.0)

```mermaid
erDiagram
    PROJETO ||--o{ CHECKPOINT_CONTEXTO : "registra"
    GRUPO_TEMATICO ||--o{ MEMORIA_CURADA : "classifica"
    CYBER_DATASET ||--o{ CYBER_REGRA : "contem"
    CYBER_CONFIG ||--o{ CYBER_MENSAGEM : "parametriza"
    DISPOSITIVO_ANDROID ||--o| TUNEL_USB_LAN : "mantem"
    ESTUDIO_CAMPANHA ||--o{ REFERENCIA_DRIVE : "consulta"
    SESSAO_ANONIMA ||--o{ MIDIA_EFEMERA : "expurga"
    JARVIS_FSM ||--o{ EVENTO_JARVIS : "audita"

    GRUPO_TEMATICO {
        string id_grupo PK
        string nome_pasta
        datetime criado_em
    }
    MEMORIA_CURADA {
        string ratel_memory_id PK
        string id_grupo FK
        string titulo_semantico
        float score_relevancia
        boolean descartada_trivial
    }
    CHECKPOINT_CONTEXTO {
        string id_checkpoint PK
        string id_conversa FK
        string projeto
        int tokens_acumulados
        text resumo_estado
        string caminho_md_obsidian
        datetime criado_em
    }
    CYBER_CONFIG {
        string id_config PK
        string modelo_dedicado
        boolean rag_ativo
        string tema_cena
    }
    CYBER_DATASET {
        string id_dataset PK
        string nome_arquivo
        int total_exemplos
        datetime importado_em
    }
    CYBER_REGRA {
        string id_regra PK
        string id_dataset FK
        text instrucao
        text resposta_segura
        string tokens_busca
    }
    CYBER_MENSAGEM {
        string id_msg PK
        string id_config FK
        string papel
        text conteudo
        datetime criado_em
    }
    DISPOSITIVO_ANDROID {
        string serial_adb PK
        string modelo
        string papel_atribuido
        int bateria_pct
        float ram_total_gb
        boolean apk_instalado
    }
    TUNEL_USB_LAN {
        string id_tunel PK
        string serial_adb FK
        int porta_local
        int porta_remota
        string pin_monitor
        string status
    }
    ESTUDIO_CAMPANHA {
        string id_campanha PK
        string marca
        string formato
        text roteiro_prompt
        datetime atualizado_em
    }
    REFERENCIA_DRIVE {
        string id_ref PK
        string id_campanha FK
        string url_pasta_drive
        string arquivo_local_cache
    }
    SESSAO_ANONIMA {
        string id_sessao PK
        datetime iniciada_em
        boolean ativa
    }
    MIDIA_EFEMERA {
        string id_midia PK
        string id_sessao FK
        string tipo
        string caminho_tmp_opaco
        boolean expurgada
    }
    JARVIS_FSM {
        string id_fsm PK
        string estado_atual
        datetime entrou_em
    }
    EVENTO_JARVIS {
        string id_evento PK
        string id_fsm FK
        string tipo_evento
        string origem
        datetime timestamp
    }
```

### 5.2. Dicionário de Entidades da Extensão v2.0

| Entidade Lógica | PK / FK | Restrições e Regras de Isolamento | Repositório Físico v2.0 |
| :--- | :--- | :--- | :--- |
| **GRUPO_TEMATICO & MEMORIA_CURADA** | PK `id_grupo`, `ratel_memory_id`; FK `id_grupo` | Pastas criadas sob demanda; mensagens triviais bloqueadas pelo `memory-curator.js`. | `ratel-memories.json` + Cofre Obsidian |
| **CHECKPOINT_CONTEXTO** | PK `id_checkpoint`; FK `id_conversa` | Persistido em Markdown no Obsidian para continuidade automática pós-estouro. | `context-checkpoints/*.md` |
| **CYBER_CONFIG / DATASET / REGRA / MENSAGEM** | PKs próprias; FKs internas ao domínio Cyber | **Isolamento físico total:** nunca lê nem escreve em `ratel-state.json` ou Obsidian. | `cyber-lab-*.json` |
| **DISPOSITIVO_ANDROID & TUNEL_USB_LAN** | PK `serial_adb`, `id_tunel`; FK `serial_adb` | Suporta 2 celulares simultâneos (`aiSerial` porta 18080→8080; `monitorSerial` porta 4791). | `usb-bridge.json` + `lan-worker.json` |
| **ESTUDIO_CAMPANHA & REFERENCIA_DRIVE** | PK `id_campanha`, `id_ref`; FK `id_campanha` | Sincroniza referências visuais da marca (ex.: Prifma Core) para geração assistida. | `content-studio.json` + cache local |
| **SESSAO_ANONIMA & MIDIA_EFEMERA** | PK `id_sessao`, `id_midia`; FK `id_sessao` | Zero gravação em disco permanente; expurgo forçado em `before-quit`. | RAM + `os.tmpdir()/ratel-anon-media/` |
| **JARVIS_FSM & EVENTO_JARVIS** | PK `id_fsm`, `id_evento`; FK `id_fsm` | Histórico circular em RAM (30 transições FSM / 80 eventos EventBus). | Memória volátil + `localStorage` prefs |

---

## 6. Planejamento da Sprint 1 – Sprint Backlog

### 6.1. Estratégia de Desenvolvimento da Sprint 1 (v2.0)
A **Sprint 1 da v2.0** focou na **refundação da experiência e produtividade** (`US15`–`US20` — **58 Story Points**): redesign Ratel 2.0 com otimização real de 60 FPS, Conversação Natural por voz neural, Curador Inteligente de Memórias no Obsidian, App Builder Live, Prospector Google Maps, Estúdio de Conteúdo/Funções Extras e Gerenciador de Contexto com Checkpoints automáticos.

### 6.2. Regras de Negócio e Arquitetura Proposta
- **RN09 (Orçamento de GPU/FPS):** cenários de fundo pausam automaticamente quando cobertos por modais/overlays (`isStageCovered()`); durante streaming de IA, o FPS reduz automaticamente (*Auto-Throttle*) para liberar a RTX 2050; no **Modo Turbo**, animações pesadas desligam completamente.
- **RN10 (Curadoria Seletiva):** o `memory-curator.js` descarta cumprimentos/ruído trivial, atribui título semântico e cria pastas temáticas no Obsidian somente quando necessário.
- **RN11 (Continuidade Transparente de Contexto):** ao atingir o limiar de contexto em tarefa extensa, o `context-checkpoint-manager.js` gera resumo estruturado em Markdown, limpa a janela ativa e injeta o checkpoint para prosseguir sem intervenção manual.
- **RN12 (Isolamento do App Builder):** o App Builder Live fica disponível exclusivamente no Modo Dark, com `iframe sandbox` restrito.

```mermaid
flowchart TB
    UI2["Ratel 2.0 UI (60 FPS + Auto-Throttle + Perfis)\nNormal · Modo Dark · Estúdio · Funções Extras"] --> VOICE["Conversação Natural\n(TTS Neural Streaming + Barge-in)"]
    UI2 --> CUR["memory-curator.js\n(Filtro + Grupos Obsidian)"]
    UI2 --> CTX["context-checkpoint-manager.js\n(Reinício + Continuidade)"]
    UI2 --> BLD["app-builder.js\n(Live Preview Desktop/Tablet/Mobile)"]
    UI2 --> MAPS["maps-prospector.js\n+ content-studio.js + drive-style-sync.js"]
```

### 6.3. Solução Técnica Adotada
- Eliminação de realocação de canvas por frame usando `ResizeObserver`, sprites offscreen pré-renderizados (`getGlowSprite`), remoção de `shadowBlur` em CPU e substituição de `blur(42px)` animado por `transform` GPU (`ratel-2-0-fx.js`, `ratel-2-0-scenes.js`).
- Streaming TTS por frase (`extractSpeakableSentences` em `natural-conversation.js`) com vozes neurais `pt-BR-FranciscaNeural`, `AntonioNeural` e `ThalitaMultilingualNeural`.
- Conversor offline em `file-converter.js` e sincronização visual do Google Drive em `drive-style-sync.js`.

### 6.4. Quadro de Tarefas Detalhado – Sprint 1 (v2.0)

*Ferramenta de gerenciamento:* **Trello / GitHub Projects**.

| ID | História | Descrição da Tarefa Técnica | Responsável | Status |
| :---: | :---: | :--- | :--- | :---: |
| **T2.1.1** | US15 | Implementar interface Ratel 2.0 (`ratel-2-0-scenes.js`, `ratel-2-0-fx.js`, `ratel-2-0-widgets3d.js`, `ratel-2-0.css`), seletor de Esforço, 2 IAs e 6 otimizações de FPS + seletor `Alto/Equilibrado/Turbo`. | Dev Frontend | Concluída |
| **T2.1.2** | US16 | Implementar `natural-conversation.js` + `orbital-orb.js` + streaming TTS neural por frase e *barge-in*. | Dev Frontend / Core | Concluída |
| **T2.1.3** | US17 | Implementar `memory-curator.js` (filtro de trivialidades, nomeação semântica e pastas dinâmicas no Obsidian). | Dev Core | Concluída |
| **T2.1.4** | US18 | Implementar `app-builder.js` (restrito ao Modo Dark com preview responsivo) e `maps-prospector.js`. | Dev Frontend / Core | Concluída |
| **T2.1.5** | US19 | Implementar `extra-tools-ui.js`, `file-converter.js`, `video-generator.js`, `media-director-chat.js`, `content-studio.js` e `drive-style-sync.js`. | Dev Core / Frontend | Concluída |
| **T2.1.6** | US20 | Implementar `context-checkpoint-manager.js`, `resource-manager.js` e `context-manager-ui.js`. | Dev Core / Frontend | Concluída |
| **T2.1.7** | US15–20 | Criar e executar testes `ratel-2-0.test.js`, `natural-conversation.test.js`, `app-builder.test.js`, `maps-prospector.test.js`, `file-converter.test.js`, `content-studio.test.js`, `media-director-chat.test.js`, `video-generator.test.js`, `context-resource-manager.test.js`. | QA / Perf | Concluída |

---

### 6.1. Implementação e Testes – Sprint 1 (v2.0)

- **Repositório da Implementação:** `https://github.com/Kaique-Sachelli/Ratel.git`
- **Algoritmos e Estruturas de Dados Implementados:**
  1. **Cache offscreen de partículas + grade `Float32Array` (`ratel-2-0-scenes.js`):** evita criar ~2.520 `createRadialGradient`/s, renderizando sprites pré-calculados via `drawImage` (~15× mais rápido).
  2. **Extrator incremental de sentenças (`natural-conversation.js`):** segmenta o stream de texto em frases pronunciáveis sem cortar abreviações ou blocos de código.
  3. **Classificador de relevância e tópicos (`memory-curator.js`):** filtragem determinística em 2 fases (rejeição de padrões triviais + pontuação de sinais duráveis + classificação por dicionário temático).
  4. **Orquestrador de Checkpoint contínuo (`context-checkpoint-manager.js`):** monitora orçamento de tokens, persiste estado estruturado em `.md` e reidrata a nova janela sem interromper a tarefa.
- **Abordagem BDD e TDD:** cada regra de negócio (curadoria, restrição do App Builder ao Modo Dark, extração de frases e checkpoints) foi validada por testes automatizados antes da integração final.
- **Testes de BDD Documentados (Sprint 1 – v2.0):**

```gherkin
Funcionalidade: US17 – Curadoria Inteligente de Memórias no Obsidian
  Cenário: Ignorar saudação trivial e salvar preferência durável em grupo temático
    Dado que o Curador Inteligente de Memórias está ativo
    Quando o usuário envia "oi tudo bem"
    Então a mensagem é classificada como trivial e não gera nota no Obsidian
    Mas quando o usuário envia "Eu prefiro receitas de massa com molho branco"
    Então o curador cria dinamicamente o grupo "Comida" e salva a nota com título semântico

Funcionalidade: US20 – Continuidade automática por Checkpoint de Contexto
  Cenário: Reiniciar janela de contexto sem interromper tarefa extensa
    Dado que uma tarefa extensa atinge o limite configurado de tokens
    Quando o gerenciador detecta o estouro iminente da janela
    Então um checkpoint Markdown é gravado no diretório de projeto do Obsidian
    E o contexto ativo é reiniciado recebendo o checkpoint para continuar a execução
```

- **Estratégias e Tipos de Testes (Caixa Branca, Caixa Preta, Unitários, Integração, Sistema, Aceitação e Regressão):**
  - **Caixa Branca:** validação da ausência de `shadowBlur`/layout thrashing (`ratel-2-0.test.js`), restrição `data-advanced-only` do App Builder (`app-builder.test.js`), classificação do curador e parser de checkpoints (`context-resource-manager.test.js`).
  - **Caixa Preta & Sistema:** inspeção visual ao vivo no Electron de FPS em repouso/geração, preview do App Builder em Desktop/Tablet/Mobile, conversão real de arquivos offline e conversação por voz.
  - **Evidência automatizada (Sprint 1 v2.0):** 100% dos testes dos módulos da Sprint 1 aprovados via `node --test`.

---

### 6.2. Review da Sprint 1 (v2.0)
- **Resultados Obtidos:** interface Ratel 2.0 fluida e otimizada (ganho drástico de FPS com `ResizeObserver`, offscreen sprites e Modo Turbo), Conversação Natural funcional, Curador Obsidian criando grupos temáticos, App Builder Live no Modo Dark, Prospector Maps, Estúdio de Conteúdo e Checkpoints de Contexto entregues.
- **Objetivo Cumprido?** **Sim.**
- **Feedback do Parceiro:** elogiou o salto visual e de desempenho; solicitou ajuste fino no encaixe da retícula ao alternar para Modo Turbo, além de priorizar para a Sprint 2 o **Cyber Lab isolado** com modelo dedicado, **Modo Anônimo em mídia**, **geração estável com Flux 12B em 4 GB VRAM**, **integração com 2 celulares Android via USB** e **recursos nativos estilo Jarvis**.

### 6.3. Retrospectiva da Sprint 1 (v2.0)
- **Pontos Fortes:** redução agressiva de gargalos de GPU/CPU sem sacrificar a identidade visual; alta modularidade dos testes.
- **Pontos Fracos:** a retícula magnética congelava ao entrar em Modo Turbo (corrigida com `snapReticle()`).
- **Ações para a Sprint 2:** manter o padrão de validação em hardware real (8 GB RAM / RTX 2050) para o Flux 12B, Cyber Lab, Android USB e sensores Jarvis.

---

## 7. Sprint 2

### 7.1. Planejamento da Sprint 2 – Sprint Backlog (v2.0)
- **Ajustes da Sprint Anterior:** correção da retícula em Modo Turbo (`snapReticle`) e restrição definitiva do App Builder ao Modo Dark.
- **Estratégia da Sprint 2 (v2.0):** entregar os diferenciais de **engenharia avançada, segurança e multiplataforma real** (`US21`–`US26` — **50 Story Points**): Modo Anônimo completo para mídia, Cyber Lab (Sentinel Deck + `deephat:7b` + RAG + Caveira Binária), Flux 12B em camadas na RTX 2050, app Android **`Ratel Node 2.0` + Ponte USB/ADB**, e **Núcleo Jarvis** completo (FSM, EventBus, Controle Nativo Windows, Wake Word, FFT 64 bandas e Webcam Econômica).
- **Regras de Negócio e Soluções Técnicas:**
  - **RN13 (Isolamento Absoluto do Cyber Lab):** histórico, modelo `deephat:7b` (verificado por SHA-256) e dataset RAG ficam isolados em `cyber-lab-*.json`, sem qualquer troca de dados com o chat comum ou Obsidian.
  - **RN14 (Modo Anônimo Volátil):** arquivos de imagem/vídeo anônimos usam nomes opacos em `os.tmpdir()/ratel-anon-media/` e são removidos em `before-quit` ou pelo botão de expurgo imediato.
  - **RN15 (Execução em Camadas do Flux 12B em 4 GB VRAM):** configuração de `webui-user.bat` com `--api --always-low-vram --always-offload-from-vram --vae-in-cpu`, `config.json` (`forge_preset: "flux"`, `forge_inference_memory: 2048`), correção Pydantic v2.8 em `models.py` e perfil automático Flux no Ratel (`CFG 1.0`, `Distilled 3.5`, `Euler/Simple`).
  - **RN16 (Multi-dispositivo Android USB/ADB):** `usb-bridge.js` gerencia múltiplos seriais ADB simultâneos (`adb forward tcp:18080 tcp:8080` para Nó de IA; `adb reverse tcp:4791 tcp:4791` para Monitor Mobile) e instala `ratel-node.apk` com 1 clique.
  - **RN17 (Sensores Jarvis Custo Zero em Repouso):** comandos de hardware/mídia (CoreAudio COM, WMI Brilho, Win32 `VK_MEDIA_*`) executam em 0 ms sem IA; Wake Word, FFT e Webcam iniciam desligados por padrão, e a Webcam permanece **100% desligada (LED apagado)** enquanto o usuário utiliza mouse/teclado.

- **Quadro de Tarefas Detalhado – Sprint 2 (v2.0):**

| ID | História | Descrição da Tarefa Técnica | Responsável | Status |
| :---: | :---: | :--- | :--- | :---: |
| **T2.2.1** | US21 | Implementar Modo Anônimo unificado (chat + imagens + vídeos) com `ANON_MEDIA_DIR` e expurgo `anon-media:purge` + `before-quit`. | Dev Core / Frontend | Concluída |
| **T2.2.2** | US22 | Implementar `cyber-lab.js`, `cyber-lab-fx.js`, `cyber-lab-ui.js`, `cyber-transition.js` (Caveira Binária entrada/saída), RAG híbrido e auditoria SHA-256 do `deephat:7b`. | Dev Core / Frontend / QA | Concluída |
| **T2.2.3** | US23 | Configurar Flux NF4 12B por camadas (`--always-low-vram --vae-in-cpu`), corrigir bug Pydantic no Forge, adicionar auto-start e `image-quality-pipeline.js`. | Dev Core | Concluída |
| **T2.2.4** | US24 | Desenvolver e compilar app Android nativo `Ratel Node 2.0` (`android-node/ratel-node.apk`) + `usb-bridge.js` + `lan-worker-manager.js`. | Dev Core/Mobile | Concluída |
| **T2.2.5** | US25 | Implementar `jarvis-core.js` (EventBus + FSM 7 estados + CommandRouter PT-BR) e `jarvis-hardware.js` (CoreAudio, WMI Brilho, Win32 Mídia, Telemetria). | Dev Core | Concluída |
| **T2.2.6** | US26 | Implementar `jarvis-sensors.js` + `jarvis-hud.css` (Pill FSM, FFT 64 bandas Web Audio, Wake Word `"Ratel"` e Presença por Webcam Econômica). | Dev Frontend | Concluída |
| **T2.2.7** | US21–26 | Criar suítes `anonymous-mode.test.js`, `cyber-lab.test.js`, `image-quality-pipeline.test.js`, `lan-worker.test.js`, `usb-bridge.test.js`, `jarvis-integration.test.js` e validar em hardware real. | QA / Perf | Concluída |

---

### 7.2. Implementação e Testes – Sprint 2 (v2.0)

- **Repositório da Implementação:** `https://github.com/Kaique-Sachelli/Ratel.git`
- **Algoritmos e Estruturas de Dados Implementados:**
  1. **Máquina de Estados Finitos Validada (`JarvisStateMachine` em `jarvis-core.js`):** grafo direcionado de 7 estados (`INICIALIZANDO`, `REPOUSO`, `ATIVADO`, `OUVINDO`, `PROCESSANDO`, `FALANDO`, `ERRO`) com matriz de adjacência `VALID_TRANSITIONS` e log circular.
  2. **Roteador Determinístico por Prioridade (`JarvisCommandRouter`):** avaliação em ordem de prioridade com guarda contra perguntas conceituais (`QUESTION_GUARD_RE`) para evitar falsos positivos no chat.
  3. **Recuperação RAG Híbrida Isolada (`cyber-lab.js`):** indexação léxica normalizada sobre os 1.000 exemplos de segurança e seleção top-K injetada apenas no prompt do Cyber Lab.
  4. **Análise Espectral FFT 64 Bandas + Histerese de Presença (`jarvis-sensors.js`):** suavização exponencial de frequência via `AnalyserNode` e confirmação por 3 detecções consecutivas na webcam em ociosidade.

- **Testes de BDD Documentados (Sprint 2 – v2.0):**

```gherkin
Funcionalidade: US22 – Isolamento do Cyber Lab com Dataset Híbrido
  Cenário: Aplicar regras de segurança apenas dentro do Cyber Lab
    Dado que o usuário importou um dataset de 1.000 exemplos no Cyber Lab
    Quando o usuário conversa no chat comum do Ratel
    Então nenhuma regra do dataset do Cyber Lab é injetada no prompt
    Mas quando o usuário entra no Cyber Lab (após a transição da Caveira Binária)
    Então o motor híbrido consulta o dataset local e usa o modelo dedicado "deephat:7b"

Funcionalidade: US25 – Controle instantâneo de hardware pelo Núcleo Jarvis
  Cenário: Ajustar volume sem acionar o modelo de IA
    Dado que o usuário digita ou fala "Ratel, volume para 45%"
    Quando o JarvisCommandRouter processa a entrada
    Então o comando é roteado diretamente para o controlador CoreAudio do Windows
    E o volume é ajustado para 45% em milissegundos sem chamada ao Ollama

Funcionalidade: US21 – Expurgo de mídia no Modo Anônimo
  Cenário: Gerar imagem anônima e limpar rastros ao encerrar
    Dado que o Modo Anônimo (Ctrl+Shift+N) está ativo em Funções Extras
    Quando uma imagem é gerada localmente pelo Forge
    Então o arquivo é salvo em diretório temporário com nome opaco "anon-img-*"
    E ao acionar o expurgo ou encerrar o Ratel todos os arquivos temporários são apagados
```

- **Estratégias e Tipos de Testes Realizados (Sprint 2 – v2.0):**
  - **Caixa Branca:** validação de transições válidas/rejeitadas da FSM (`jarvis-integration.test.js`), allowlist fechada de aplicativos, detecção de checkpoints Flux (`image-quality-pipeline.test.js`), parser de `adb devices -l` (`usb-bridge.test.js`) e isolamento de arquivos do Cyber Lab (`cyber-lab.test.js`).
  - **Caixa Preta & Sistema em Hardware Real:**
    - **Compilação real do APK Android:** `android-node/ratel-node.apk` (`26.944 bytes`, `BUILD SUCCESSFUL`).
    - **Teste real do FLUX.1 Dev NF4 (12B) na RTX 2050 4 GB + 8 GB RAM:** geração `512×512` concluída com sucesso (`1.738 MB` GPU + `4.508 MB` CPU Swap + VAE na CPU, ~5,4s/passo, imagem PNG de `139 KB` verificada visualmente).
    - **Teste real de CoreAudio e Telemetria Windows:** leitura real do volume (`80%`) e hardware (`CPU 17% · RAM 4.7/7.8 GB · RTX 2050 VRAM 0.8/4.0 GB · Bateria 100%`).
    - **Auditoria de integridade do `deephat:7b`:** hash SHA-256 verificado bit a bit + varredura Windows Defender (0 ameaças).
- **Métricas de Qualidade de Software (Consolidado v2.0):**
  - **Suíte automatizada v2.0 (17 novos arquivos `tests/*.test.js`):** **86 testes executados, 86 aprovados, 0 falhas, 0 ignorados (100% de aprovação)**.
  - **Suíte total do repositório (v1 + v2):** **28 arquivos de teste** com mais de **175 casos automatizados**.
  - **Rastreabilidade Requisitos v2.0 × Casos de Teste:**
    - `US15` → `tests/ratel-2-0.test.js`, `tests/design-upgrade.test.js`
    - `US16` → `tests/natural-conversation.test.js`
    - `US17` → `tests/memory.test.js`, `tests/obsidian-sync.test.js`
    - `US18` → `tests/app-builder.test.js`, `tests/maps-prospector.test.js`
    - `US19` → `tests/file-converter.test.js`, `tests/content-studio.test.js`, `tests/media-director-chat.test.js`, `tests/video-generator.test.js`
    - `US20` → `tests/context-resource-manager.test.js`
    - `US21` → `tests/anonymous-mode.test.js`
    - `US22` → `tests/cyber-lab.test.js`
    - `US23` → `tests/image-quality-pipeline.test.js`
    - `US24` → `tests/usb-bridge.test.js`, `tests/lan-worker.test.js`
    - `US25`, `US26` → `tests/jarvis-integration.test.js`

---

### 7.3. Review da Sprint 2 (v2.0)
- **Resultados Obtidos:** todas as 12 histórias da v2.0 (`US15`–`US26`) concluídas e integradas — incluindo o app Android nativo compilado, o Cyber Lab completo, o Flux 12B funcionando em camadas na RTX 2050 de 4 GB e o Núcleo Jarvis com sensores leves.
- **Objetivo Cumprido?** **Sim (100% dos critérios de aceitação e 86/86 testes v2 aprovados).**
- **Feedback do Parceiro:** destacou o caráter verdadeiramente multiplataforma (PC + Android USB/LAN), a engenharia de otimização que viabilizou IA de 12B em hardware de entrada e o cuidado com privacidade (Modo Anônimo + Cyber Lab isolado).

### 7.4. Retrospectiva da Sprint 2 (v2.0)
- **Avaliação do Desempenho:** excelente evolução técnica em integração nativa (Win32, CUDA, ADB e Android Gradle).
- **Pontos Fortes:** testes reais em hardware de restrição (8 GB RAM / 4 GB VRAM), isolamento rigoroso de domínios e solução de bugs de terceiros (Pydantic v2.8 no Forge e crash do VAE na GPU).
- **Pontos Fracos:** modelos de 12B ainda demandam ~1,5–2 min em 16–20 passos quando há paginação em 8 GB RAM; exige Depuração USB ativa nos aparelhos Android para modo ADB.
- **O que Manter e Melhorar:** manter sensores opcionais com custo zero em repouso; como próxima evolução (v3.0), explorar Zettelkasten automático no Obsidian e modelos de imagem destilados ultrarrápidos (Flux Schnell 4 passos / SD 1.5 com refino em tiles).

---

## 8. Registro da Apresentação ao Parceiro

- **Data e Local:** `[Preencher Data – ex.: __/__/2026]` | `[Preencher Local / Sala ou Plataforma Online]`
- **Participantes:**
  - Integrantes do grupo TTI206: Kaique Sachelli, `[Preencher demais integrantes]`
  - Parceiro avaliador / Representante: `[Preencher Nome e Cargo/Instituição]`
  - Professor(a) orientador(a): `[Preencher Nome]`
- **Roteiro Demonstrado (v2.0):**
  1. Comparativo visual e de performance **Ratel v1 → Ratel 2.0** (cenários 60 FPS, seletor de Esforço, 2 IAs e Modo Turbo).
  2. **Conversação Natural** por voz neural + comando instantâneo no **Núcleo Jarvis** (`status do pc`, controle de volume, espectro FFT 64 bandas e webcam econômica).
  3. **Curador Inteligente** criando grupos temáticos no Obsidian + **Checkpoint de Contexto**.
  4. **Modo Dark:** App Builder Live, Prospector Google Maps, Estúdio de Conteúdo e **Funções Extras** (Flux 12B em camadas + Modo Anônimo).
  5. **Cyber Lab (Sentinel Deck):** animação da Caveira Binária, `deephat:7b` e Dataset Híbrido (RAG isolado).
  6. **Multiplataforma Android:** conexão real via USB/ADB com o app **`Ratel Node 2.0`**.
- **Feedback Recebido:** `[Registrar comentários específicos do parceiro durante a banca/apresentação]`
- **Ajustes Sugeridos:** `[Registrar eventuais sugestões finais do parceiro]`

---

## 9. Registro de Telas do Software Final

### Tela 01 – Tela Inicial Ratel 2.0 (Modo Padrão + HUD + Perfis de Desempenho)
- **Descrição:** tela inicial do Ratel 2.0 com cenário animado ao vivo, ilha superior (seletor de cenário, `Alto/Equilibrado/Turbo`, `HUD ON/OFF` e pill `JARVIS`), barra de entrada unificada e dock inferior magnético.
- **Referência visual:** `kit-video-ratel/fotos/02_ratel_home_normal.png`

### Tela 02 – Controle Cognitivo: Seletor de Esforço & Comparação de 2 IAs
- **Descrição:** controle interativo de nível de esforço de raciocínio e visualização lado a lado comparando duas IAs simultaneamente para a mesma pergunta.
- **Referência visual:** `kit-video-ratel/fotos/03_esforco_slider.png`
- **Referência visual:** `kit-video-ratel/fotos/03b_comparar_2_ias.png`

### Tela 03 – Conversação Natural por Voz Neural em Tempo Real
- **Descrição:** modo de diálogo mãos-livres com esfera orbital reativa, streaming frase-a-frase por voz neural PT-BR e suporte a interrupção imediata (*barge-in*).
- **Referência visual:** `kit-video-ratel/fotos/04_conversacao_natural_voz.png`

### Tela 04 – Curador Inteligente de Memórias & Organização Temática no Obsidian
- **Descrição:** visualização das memórias filtradas pelo curador inteligente com títulos semânticos e pastas temáticas sincronizadas no cofre do Obsidian.
- **Referência visual:** `kit-video-ratel/fotos/05b_memorias_curadas_obsidian.png`

### Tela 05 – Seletor de Universos (Normal / Modo Dark / Cyber Lab) e Modo Dark
- **Descrição:** pop-up acionado por duplo clique no mascote permitindo alternar entre os três ambientes, seguido da interface do Modo Dark com acesso ao App Builder Live e à Central do Agente.
- **Referência visual:** `kit-video-ratel/fotos/06_seletor_versao_popup.png`
- **Referência visual:** `kit-video-ratel/fotos/07_modo_dark_home.png`

### Tela 06 – Central do Agente & Prospector Google Maps
- **Descrição:** painel autônomo de missões no Modo Dark com estação visual 3D, checkpoints de retomada e modo de prospecção de empresas no Google Maps.
- **Referência visual:** `kit-video-ratel/fotos/08_central_agente_3d.png`

### Tela 07 – Funções Extras: Imagens IA (Flux 12B + Chat Diretor) & Vídeos IA (Modo Anônimo)
- **Descrição:** estúdio de criação de imagens locais (com seletor de checkpoints, início automático do Forge e chat diretor) e geração de vídeos com suporte ao Modo Anônimo volátil.
- **Referência visual:** `kit-video-ratel/fotos/09_funcoes_extras_imagens_chat.png`
- **Referência visual:** `kit-video-ratel/fotos/09b_funcoes_extras_video_chat.png`

### Tela 08 – Estúdio de Conteúdo Integrado ao Google Drive
- **Descrição:** fluxo de criação de posts e roteiros conectado às referências visuais da marca no Google Drive.
- **Referência visual:** `kit-video-ratel/fotos/10_estudio_conteudo_prifma.png`

### Tela 09 – Cyber Lab (Sentinel Deck) & Motor Híbrido Isolado (RAG)
- **Descrição:** ambiente dedicado de cibersegurança em tema roxo/verde-esmeralda operando com `deephat:7b`, cenários exclusivos e aba de importação do dataset isolado de regras de segurança.
- **Referência visual:** `kit-video-ratel/fotos/11_cyber_lab_chat_isolado.png`
- **Referência visual:** `kit-video-ratel/fotos/11b_cyber_lab_dataset_hibrido.png`

---

## 10. Referências

ANDROID DEVELOPERS. **Android Debug Bridge (`adb`) & WebView Documentation**. Google LLC, 2026. Disponível em: https://developer.android.com/tools/adb. Acesso em: 15 dez. 2026.

ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. **ABNT NBR 6023**: informação e documentação: referências: elaboração. Rio de Janeiro: ABNT, 2018.

BLACK FOREST LABS. **FLUX.1 Technical Overview**. 2024. Disponível em: https://blackforestlabs.ai/. Acesso em: 15 dez. 2026.

ELECTRON. **Electron Documentation: Security, Process Model and IPC**. OpenJS Foundation, 2026. Disponível em: https://www.electronjs.org/docs/latest/. Acesso em: 15 dez. 2026.

GERGANOV, Georgi. **llama.cpp: Inference of Meta's LLaMA model (and others) in pure C/C++**. GitHub, 2026. Disponível em: https://github.com/ggml-org/llama.cpp. Acesso em: 15 dez. 2026.

LLLYASVIEL. **Stable Diffusion WebUI Forge & FLUX NF4 Quantization**. GitHub, 2026. Disponível em: https://github.com/lllyasviel/stable-diffusion-webui-forge. Acesso em: 15 dez. 2026.

MDN WEB DOCS. **Web Audio API (`AnalyserNode`), Canvas API and Media Capture and Streams API**. Mozilla Foundation, 2026. Disponível em: https://developer.mozilla.org/. Acesso em: 15 dez. 2026.

MICROSOFT. **Core Audio APIs (`IAudioEndpointVolume`) & WMI Monitor Brightness Methods**. Microsoft Learn, 2026. Disponível em: https://learn.microsoft.com/. Acesso em: 15 dez. 2026.

NODE.JS. **Node.js Built-in Test Runner (`node:test`)**. OpenJS Foundation, 2026. Disponível em: https://nodejs.org/docs/latest/api/test.html. Acesso em: 15 dez. 2026.

OBSIDIAN. **Obsidian Help: Vaults, Markdown and Graph Organization**. 2026. Disponível em: https://help.obsidian.md/. Acesso em: 15 dez. 2026.

PRESSMAN, Roger S.; MAXIM, Bruce R. **Engenharia de Software: Uma Abordagem Profissional**. 9. ed. Porto Alegre: AMGH, 2021.

SCHWABER, Ken; SUTHERLAND, Jeff. **O Guia do Scrum**. Nov. 2020. Disponível em: https://scrumguides.org/. Acesso em: 15 dez. 2026.

SOMMERVILLE, Ian. **Engenharia de Software**. 10. ed. São Paulo: Pearson Education do Brasil, 2019.

---

## 11. Apêndice I

### A.1. Registro das Reuniões com o Parceiro (Ciclo v2.0)

| Reunião | Data | Participantes | Pauta Principal | Decisões e Encaminhamentos |
| :---: | :---: | :--- | :--- | :--- |
| **01** | `[__/__/2026]` | Equipe TTI206 + Parceiro | Evolução da v1.0 para v2.0: redesign, voz natural, curadoria Obsidian e contexto infinito. | Aprovado roadmap v2.0 com foco em fluidez 60 FPS para 8 GB RAM / RTX 2050. |
| **02** | `[__/__/2026]` | Equipe TTI206 + Parceiro | Review da Sprint 1 v2.0 (Ratel 2.0, App Builder, Prospector Maps, Estúdio e Checkpoints). | Aprovados os módulos; priorizados Cyber Lab isolado, Flux 12B por camadas, Android APK e Núcleo Jarvis na Sprint 2. |
| **03** | `[__/__/2026]` | Equipe TTI206 + Parceiro | Apresentação final da v2.0 (Desktop + Android `Ratel Node 2.0` + Cyber Lab + Jarvis). | Entrega multiplataforma v2.0 validada com 86/86 testes v2 aprovados e demonstração ao vivo. |

### A.2. Materiais de Apoio e Artefatos Técnicos do Repositório
- `ROTEIRO_APRESENTACAO_RATEL_V2.md` / `ROTEIRO_APRESENTACAO_RATEL_V2.docx` — Roteiro oficial de apresentação e demonstração do Ratel v2.0.
- `android-node/ratel-node.apk` — Aplicativo Android nativo compilado (`Ratel Node 2.0`).
- `kit-video-ratel/fotos/` e `kit-video-ratel/videos/` — Acervo completo de capturas de tela e clipes da v2.0.
- `tests/` — 28 suítes automatizadas cobrindo todas as camadas v1.0 e v2.0.
- `https://github.com/Kaique-Sachelli/Ratel.git` — Repositório oficial do código-fonte.
