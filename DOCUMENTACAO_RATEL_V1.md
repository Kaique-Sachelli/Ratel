# Projeto Integrador

**Disciplina:** TTI206 – Desenvolvimento Multiplataformas  
**Nome do Projeto:** Ratel v1.0 – Assistente Desktop Local e Soberano de Inteligência Artificial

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
O **Ratel v1.0** é uma aplicação desktop multiplataforma desenvolvida sobre **Electron** (HTML5, CSS3, JavaScript e Node.js) voltada à execução local e soberana de modelos de Inteligência Artificial (LLMs e difusão de imagens). O sistema reúne, em uma única interface limpa e responsiva, conversas em streaming com modelos locais (`Qwen` via Ollama e motor embarcado `llama.cpp`/CUDA), memória persistente sincronizada bidirecionalmente com o **Obsidian**, um **Agente Local de Arquivos** com confirmação humana e backup automático, uma **Central do Agente** (liberada no **Modo Dark**) para missões de pesquisa e análise de oportunidades, painel centralizado de **Ferramentas do Ratel** (`Ctrl+K`) e **geração local de imagens** integrada ao Stable Diffusion WebUI Forge.

### 1.2. Contexto do Problema a Ser Resolvido
Profissionais de tecnologia, estudantes e empresas que utilizam assistentes de IA no cotidiano enfrentam quatro gargalos recorrentes:
1. **Exposição de dados confidenciais na nuvem:** código proprietário, documentos internos e anotações pessoais acabam enviados a servidores externos sem controle do usuário.
2. **Fragmentação de ferramentas:** para conversar com IA, organizar notas, editar arquivos do disco e gerar imagens localmente, o usuário precisa alternar entre terminais, extensões e interfaces desconectadas.
3. **Amnésia entre sessões:** chats convencionais perdem decisões, preferências e contexto a cada nova conversa.
4. **Risco em automações locais:** agentes que alteram arquivos sem confirmação prévia, sem isolamento de pasta ou sem backup podem corromper projetos reais.

### 1.3. Objetivo do Sistema e Benefícios Esperados
**Objetivo Geral:** construir um assistente desktop 100% local, modular, auditável e multiplataforma que unifique conversação com IA, gestão de memória, manipulação segura de arquivos e geração local de imagens em hardware de consumo (notebooks com 8 GB de RAM e GPU dedicada de entrada, como NVIDIA RTX 2050 4 GB VRAM).

**Benefícios Esperados:**
- **Privacidade e soberania:** conversas, memórias e arquivos permanecem no disco local do usuário (`%APPDATA%\ratel` e cofre Obsidian), sem custo recorrente por tokens.
- **Produtividade unificada:** um único aplicativo centraliza chat, busca geral (`Ctrl+K`), atalhos `/`, lançador de ferramentas externas (Claude Code, Qwen Code, Antigravity), agente de arquivos e geração de imagens.
- **Segurança auditável:** permissões granulares por pasta, bloqueio de *path traversal* e junções/symlinks, confirmação nativa antes de escritas, backup automático e envio exclusivo à Lixeira.
- **Baixo consumo de recursos:** interface construída em HTML/CSS/JS puro, sem frameworks pesados de frontend, garantindo abertura rápida e fluidez em notebooks intermediários.

### 1.4. Público-Alvo e Stakeholders Envolvidos
- **Público-alvo primário:** desenvolvedores de software, estudantes de computação, analistas, criadores independentes e pequenas empresas que necessitam de IA local com privacidade.
- **Stakeholders:**
  - **Usuário final / Parceiro avaliador:** valida usabilidade, privacidade, confiabilidade das permissões e ganho real de produtividade.
  - **Equipe de desenvolvimento (TTI206):** responsável por arquitetura, implementação, testes automatizados e documentação.
  - **Corpo docente (Orientadores da disciplina):** avalia conformidade com engenharia de software, processo ágil, qualidade de código e testes.

### 1.5. Escopo do Projeto (Versão 1.0)

| O que SERÁ implementado (Escopo v1.0) | O que NÃO será implementado na v1.0 (Fora de Escopo) |
| :--- | :--- |
| Interface desktop Electron com tema claro/escuro, projetos e histórico de conversas (`ratel-state.json`). | Aplicativo mobile nativo (Android/iOS) ou sincronização em nuvem própria. |
| Integração com Ollama local (`/api/chat`) e motor local CUDA (`llama-engine.js`) com streaming e modo *Pensar*. | Treinamento ou *fine-tuning* de modelos de linguagem dentro do aplicativo. |
| Sistema de Memória Persistente (`ratel-memories.json`) com sincronização bidirecional para cofres **Obsidian** (`.md`). | Banco de dados vetorial remoto ou busca por *embeddings* em nuvem. |
| Agente Local de Arquivos (`file-agent.js` / `file-tools.js`) com confirmação humana, backups e bloqueio de escape de pasta. | Execução irrestrita de comandos arbitrários de terminal pelo agente de arquivos. |
| Modo Dark (despertado por duplo clique no mascote + animação *Haki*) e **Central do Agente** para missões e oportunidades. | Envio automático de candidaturas, compras, publicações externas ou transações financeiras reais. |
| Painel **Ferramentas do Ratel** (`Ctrl+K`): Tarefas, Alterações/Desfazer, Permissões, Memórias, Busca Geral, Diagnóstico e Atalhos. | Monitoramento contínuo de alterações feitas por programas externos ao Ratel. |
| Geração local de imagens via Stable Diffusion WebUI Forge (`http://127.0.0.1:7860`) com refinamento de prompts. | Geração de vídeo, estúdio de redes sociais, sensores de webcam ou cluster multi-dispositivo (previstos para v2.0+). |

---

## 2. Tecnologias Empregadas

### 2.1. Linguagens de Programação Utilizadas
- **JavaScript (ES2022+):** linguagem principal adotada tanto no processo principal (*Main Process* em Node.js) quanto na interface (*Renderer Process*), unificando a stack e facilitando testes automatizados.
- **HTML5 e CSS3:** estruturação semântica da interface (`index.html`, protótipo original `ratel.html`) e estilização modular responsiva (`styles.css`, `agent-studio.css`, `productivity.css`, `mode-corruption.css`) com variáveis CSS (`:root`) para alternância de tema claro, escuro e Modo Dark.
- **Markdown (`.md`) e YAML Frontmatter:** formato aberto utilizado para notas sincronizadas com o Obsidian e documentação técnica.

### 2.2. Frameworks, Motores e Bibliotecas Adotadas
- **Electron (`^35.0.0`):** framework multiplataforma (Windows, Linux e macOS) que combina Chromium e Node.js com isolamento de contexto (`contextIsolation: true`, `nodeIntegration: false`) e comunicação segura via `preload.js` (`contextBridge` / `ipcMain` / `ipcRenderer`).
- **Node.js Built-in Test Runner (`node:test` e `node:assert/strict`):** suíte nativa de testes automatizados, dispensando dependências externas pesadas.
- **Ollama API Local & `llama.cpp` (`llama-engine.js`):** execução de LLMs locais (`qwen3.5:4b`) via HTTP loopback (`127.0.0.1`) com suporte a streaming NDJSON, raciocínio (*thinking*) e *tool calling*.
- **Stable Diffusion WebUI Forge API (`/sdapi/v1/txt2img`):** motor local de síntese de imagens com gestão automática de VRAM (descarregamento prévio do LLM antes da difusão).
- **GSAP (`^3.15.0`):** biblioteca leve de animações para microinterações e transições de interface.
- **HTML5 Canvas 2D + Web Audio API:** renderização procedural da animação de transição para o Modo Dark (`mode-corruption.js`) sem dependência de vídeos pesados.

### 2.3. Banco de Dados / Persistência e Justificativa
Na v1.0, o Ratel adota **persistência local orientada a documentos em arquivos JSON estruturados + Markdown sincronizado** no diretório de dados do aplicativo (`app.getPath('userData')`, ex.: `%APPDATA%\ratel`), particionada por domínio:
- `ratel-state.json`: projetos, conversas, mensagens e preferências da UI.
- `ratel-memories.json`: cartões de memória, fixação, edições manuais e registro de exclusões (`tombstones`).
- `.ratel-sync.json` + Cofre Obsidian (`.md`): metadados de reconciliação bidirecional e notas humanas legíveis.
- `ratel-agent-studio.json`: missões da Central do Agente, oportunidades, logs e lançamentos manuais.
- `ratel-tools.json`: políticas de permissão por pasta, histórico de alterações/backups (`file-agent-backups`) e atalhos `/`.

**Justificativa Técnica:**
1. **Zero configuração e portabilidade multiplataforma:** elimina a necessidade de instalar SGBD servidor (MySQL/PostgreSQL) ou compilar drivers nativos C++ por sistema operacional.
2. **Soberania e auditabilidade humana:** o usuário pode abrir, versionar e fazer backup dos próprios arquivos JSON e Markdown diretamente no Obsidian ou Git.
3. **Desempenho adequado ao volume local:** leituras e escritas atômicas sobre coleções pessoais (centenas de conversas e milhares de memórias) ocorrem em poucos milissegundos com baixíssima pegada de RAM.

### 2.4. Ferramentas Auxiliares
- **Git e GitHub:** controle de versão distribuído — repositório oficial em `https://github.com/Kaique-Sachelli/Ratel.git`.
- **Visual Studio Code:** IDE principal de desenvolvimento e depuração.
- **Obsidian:** ferramenta externa de gestão de conhecimento pessoal integrada nativamente para validação da sincronização bidirecional.
- **Trello / GitHub Projects (Kanban):** organização do Product Backlog, Sprint Backlogs e acompanhamento de tarefas.
- **Discord / WhatsApp & Reuniões Síncronas:** comunicação diária e alinhamento com o parceiro.

---

## 3. Definição de Papéis no Projeto

### 3.1. Estrutura do Time (Framework SCRUM)

| Papel no SCRUM | Integrante(s) | Responsabilidades Principais |
| :--- | :--- | :--- |
| **Product Owner (PO)** | Kaique Sachelli *(ou integrante designado)* | Definir visão do produto, priorizar o Product Backlog, especificar critérios de aceitação e intermediar o feedback do parceiro. |
| **Scrum Master (SM)** | `[Preencher Nome]` | Garantir a aplicação das cerimônias SCRUM, remover impedimentos técnicos/organizacionais e acompanhar métricas da Sprint. |
| **Desenvolvedor(es) Backend / Electron** | Kaique Sachelli, `[Preencher Nome]` | Implementar processo principal (`main.js`), IPC (`preload.js`), `file-agent.js`, `memory-store.js`, `obsidian-sync.js`, `agent-studio.js` e `llama-engine.js`. |
| **Desenvolvedor(es) Frontend / UI** | `[Preencher Nome]` | Implementar interface responsiva (`index.html`, `styles.css`, `app.js`, `memory-ui.js`, `productivity-ui.js`, `agent-studio-ui.js`, `mode-corruption.js`). |
| **QA / Engenharia de Testes** | `[Preencher Nome]` | Elaborar cenários BDD, implementar testes automatizados (`tests/*.test.js`), executar regressão e auditar segurança/permissões. |

### 3.2. Modelo de Processo Adotado e Justificativa Técnica
Foi adotado o **modelo Ágil baseado no framework SCRUM**, com iterações curtas (Sprints de 2 semanas) e entregas incrementais funcionais.

**Justificativa Técnica:** softwares envolvendo agentes de IA local, integração com hardware heterogêneo (VRAM/RAM) e sincronização com ferramentas de terceiros (Obsidian, Ollama, Forge) possuem requisitos exploratórios que evoluem conforme testes reais em máquina. O SCRUM permite validar rapidamente cada módulo (chat → memória → agente de arquivos → central do agente → imagem), coletar feedback contínuo do parceiro e mitigar riscos de segurança e desempenho antes da entrega final.

### 3.3. Matriz de Responsabilidades (RACI)

*Legenda: **R** = Responsável (executa) | **A** = Aprovador (responde) | **C** = Consultado | **I** = Informado*

| Atividade do Projeto | Product Owner | Scrum Master | Dev Backend | Dev Frontend | QA / Testes | Parceiro |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Levantamento e priorização de requisitos | **A / R** | C | C | C | I | **C** |
| Arquitetura Electron / IPC / Persistência | C | I | **A / R** | C | C | I |
| Implementação do Chat, Ollama e Memórias | I | I | **R** | **R** | C | I |
| Implementação do Agente de Arquivos e Segurança | **A** | I | **R** | C | **C** | I |
| Modo Dark, Central do Agente e Ferramentas | **A** | I | **R** | **R** | C | I |
| Testes Automatizados (BDD, Caixa Branca/Preta) | I | C | C | C | **A / R** | I |
| Sprint Review e Validação do Incremento | **A** | **R** | C | C | C | **C** |
| Documentação Final e Entrega | **A** | **R** | R | R | R | **I** |

### 3.4. Estratégia de Gestão de Configuração de Software
- **Controle de versão:** Git hospedado no GitHub (`https://github.com/Kaique-Sachelli/Ratel.git`).
- **Política de Branches:**
  - `main`: branch estável contendo apenas incrementos testados e prontos para demonstração.
  - `develop` / branches por funcionalidade (`feat/agente-arquivos`, `feat/obsidian-sync`, `feat/central-agente`, `fix/permissoes`): desenvolvimento isolado com revisão antes do *merge*.
- **Padrão de Commits:** mensagens descritivas em português indicando claramente a ação realizada (ex.: *"Adicionando nova animação"*, *"Corrigindo erros de requisição"*) vinculadas ao módulo e aos testes correspondentes.
- **Versionamento de artefatos:** código-fonte, documentações técnicas (`AGENTE-DE-ARQUIVOS.md`, `MEMORIAS.md`, `CENTRAL-DO-AGENTE.md`, `FERRAMENTAS.md`, `PROMPTS-DE-IMAGEM.md`) e suíte `tests/*.test.js` versionados conjuntamente no mesmo repositório.

### 3.5. Cerimônias e Comunicação do Time
- **Sprint Planning (início de cada Sprint – 1h30):** seleção das histórias prioritárias do Product Backlog, quebra em tarefas técnicas e definição da meta da Sprint.
- **Daily Scrum (3× por semana / diária assíncrona – 15 min):** alinhamento sobre o que foi feito, próximo passo e impedimentos.
- **Sprint Review (final da Sprint – 1h):** demonstração prática do software rodando localmente para o parceiro e coleta de ajustes.
- **Sprint Retrospective (final da Sprint – 45 min):** revisão de processo, pontos fortes, gargalos e ações de melhoria.

---

## 4. Levantamento dos Requisitos do Sistema de Software – Product Backlog

### 4.1. Metodologia para Levantamento de Requisitos
O levantamento de requisitos combinou quatro técnicas complementares:
1. **Entrevistas e reuniões de descoberta com o parceiro:** identificação das dores de privacidade, amnésia de contexto e segurança ao automatizar pastas locais.
2. **Prototipação evolutiva:** criação inicial do protótipo enxuto em arquivo único (`ratel.html`) para validar tipografia, fluxo de chat, barra lateral de projetos e alternância de temas.
3. **Análise de sistemas correlatos:** estudo de fluxos do Claude Desktop, Obsidian, Ollama CLI e Cline para definir diferenciais de usabilidade e segurança.
4. **Refinamento contínuo por Histórias de Usuário:** tradução de cada necessidade em cartões com critérios de aceitação testáveis (BDD).

### 4.2. Descrição Detalhada do Product Backlog

*Ferramenta de gerenciamento utilizada:* **Trello / GitHub Projects (Quadro Kanban)** com colunas *Backlog*, *A Fazer*, *Em Progresso*, *Em Testes* e *Concluído*.  
*Priorização:* método **MoSCoW** (`Must`, `Should`, `Could`) combinado com estimativa em **Story Points (Fibonacci: 1, 2, 3, 5, 8, 13)**.

| ID | Cartão de História de Usuário (Requisito) | Prioridade | Esforço (SP) | Sprint |
| :--- | :--- | :---: | :---: | :---: |
| **US01** | Como usuário, quero conversar com IAs locais (Ollama / motor CUDA) em streaming com seleção de modelo e modo *Pensar*, para obter respostas rápidas e privadas offline. | Must | 8 | Sprint 1 |
| **US02** | Como usuário, quero organizar minhas conversas em projetos, buscar no histórico, exportar conversas (`.md`/`.txt`) e alternar tema claro/escuro, para manter meu trabalho organizado. | Must | 5 | Sprint 1 |
| **US03** | Como usuário, quero anexar e ler arquivos locais (PDF, Word, Excel, imagens e código) no chat, para analisar documentos sem enviá-los à nuvem. | Must | 5 | Sprint 1 |
| **US04** | Como usuário, quero que o Ratel salve automaticamente memórias compactas das conversas e injete contexto relevante nas próximas respostas, para não repetir informações. | Must | 8 | Sprint 1 |
| **US05** | Como usuário, quero sincronizar minhas memórias bidirecionalmente com um cofre do **Obsidian** (com detecção de conflitos e índice automático), para auditar e editar meu conhecimento em Markdown. | Must | 8 | Sprint 1 |
| **US06** | Como usuário, quero um **Agente Local de Arquivos** restrito a pastas autorizadas, com confirmação humana, backup automático e envio à Lixeira, para organizar e editar arquivos com segurança. | Must | 13 | Sprint 1 |
| **US07** | Como usuário, quero lançar ferramentas CLI/desktop externas (Claude Code, Qwen Code, Antigravity) diretamente do Ratel, para integrar meu fluxo de programação. | Should | 3 | Sprint 1 |
| **US08** | Como usuário avançado, quero despertar o **Modo Dark** por duplo clique no mascote (com transição visual/sonora *Haki*), para separar recursos avançados da interface padrão. | Should | 5 | Sprint 2 |
| **US09** | Como usuário do Modo Dark, quero uma **Central do Agente** para executar missões de pesquisa web, avaliar oportunidades com IA local, pausar/retomar de checkpoints e registrar receitas/despesas manuais. | Must | 13 | Sprint 2 |
| **US10** | Como usuário, quero um painel **Ferramentas do Ratel (`Ctrl+K`)** com histórico de tarefas, comparação/desfazer alterações de arquivos e controle granular de permissões por pasta. | Must | 8 | Sprint 2 |
| **US11** | Como usuário, quero editar/fixar memórias e marcar privacidade por conversa ("Não criar nem usar memórias nesta conversa"), para ter controle total sobre o que a IA lembra. | Must | 5 | Sprint 2 |
| **US12** | Como usuário, quero uma **Busca Geral (`Ctrl+K`)**, **Atalhos `/` reutilizáveis** e aba de **Diagnóstico** (Ollama, Forge, RAM e GPU/VRAM), para operar e monitorar o sistema em um só lugar. | Should | 5 | Sprint 2 |
| **US13** | Como usuário, quero gerar imagens localmente via **Stable Diffusion WebUI Forge** com aprimoramento automático de prompt pelo Qwen local e liberação automática de VRAM, para criar visuais offline. | Must | 8 | Sprint 2 |
| **US14** | Como usuário, quero receber notificações desktop quando uma resposta longa ou missão concluir com o app minimizado, para não perder o andamento das tarefas. | Could | 3 | Sprint 2 |

---

## 5. Modelo de Banco de Dados

Embora a persistência física da v1.0 utilize arquivos JSON estruturados locais (`%APPDATA%\ratel`) e notas Markdown no Obsidian (conforme justificado na Seção 2.3), o domínio de dados segue um **Modelo Lógico Relacional normalizado**, garantindo integridade referencial por identificadores únicos (PK/FK) entre projetos, conversas, memórias, sincronização Obsidian, permissões, histórico de auditoria e missões do agente.

### 5.1. Diagrama Entidade-Relacionamento (Modelo Lógico)

```mermaid
erDiagram
    PROJETO ||--o{ CONVERSA : "agrupa"
    CONVERSA ||--o{ MENSAGEM : "contem"
    CONVERSA ||--o{ MEMORIA : "origina"
    MEMORIA ||--o| SYNC_OBSIDIAN : "sincroniza"
    PASTA_PERMISSAO ||--o{ OPERACAO_ARQUIVO : "autoriza"
    CONVERSA ||--o{ OPERACAO_ARQUIVO : "dispara"
    MISSAO_AGENTE ||--o{ OPORTUNIDADE : "descobre"
    MISSAO_AGENTE ||--o{ LANCAMENTO_FINANCEIRO : "registra"

    PROJETO {
        string id_projeto PK
        string nome
        datetime criado_em
    }
    CONVERSA {
        string id_conversa PK
        string id_projeto FK
        string titulo
        string modelo_ia
        boolean memoria_desativada
        datetime atualizado_em
    }
    MENSAGEM {
        string id_mensagem PK
        string id_conversa FK
        string papel
        text conteudo
        json anexos
        datetime criado_em
    }
    MEMORIA {
        string ratel_memory_id PK
        string id_conversa FK
        int indice_mensagem
        string resumo
        boolean editada_manualmente
        boolean fixada
        boolean excluida
        datetime atualizado_em
    }
    SYNC_OBSIDIAN {
        string id_sync PK
        string ratel_memory_id FK
        string caminho_arquivo_md
        string hash_conteudo
        int ausencias_consecutivas
        datetime sincronizado_em
    }
    PASTA_PERMISSAO {
        string id_pasta PK
        string caminho_absoluto
        string perm_leitura
        string perm_escrita
        string perm_criacao
        string perm_movimento
        string perm_lixeira
    }
    OPERACAO_ARQUIVO {
        string id_operacao PK
        string id_conversa FK
        string id_pasta FK
        string tipo_acao
        string caminho_origem
        string caminho_destino
        string caminho_backup
        boolean desfeita
        datetime executado_em
    }
    MISSAO_AGENTE {
        string id_missao PK
        string foco
        string objetivo
        string status
        int rodadas_executadas
        float teto_despesas
        json checkpoint
        datetime atualizado_em
    }
    OPORTUNIDADE {
        string id_oportunidade PK
        string id_missao FK
        string url_unica
        string titulo
        string etapa_funil
        string valor_estimado
        text avaliacao_ia
        datetime verificado_em
    }
    LANCAMENTO_FINANCEIRO {
        string id_lancamento PK
        string id_missao FK
        string tipo
        float valor
        string descricao
        boolean estornado
        datetime criado_em
    }
```

### 5.2. Dicionário de Tabelas / Entidades Lógicas e Mapeamento Físico

| Entidade Lógica | Chave Primária (PK) | Chaves Estrangeiras (FK) | Campos Principais e Restrições | Armazenamento Físico v1.0 |
| :--- | :--- | :--- | :--- | :--- |
| **PROJETO** | `id_projeto` | — | `nome` (NOT NULL), `criado_em` | `ratel-state.json` |
| **CONVERSA** | `id_conversa` | `id_projeto` → `PROJETO` | `titulo`, `modelo_ia`, `memoria_desativada` (BOOL) | `ratel-state.json` |
| **MENSAGEM** | `id_mensagem` | `id_conversa` → `CONVERSA` | `papel` (`u`/`a`), `conteudo`, `anexos` (metadados), `criado_em` | `ratel-state.json` |
| **MEMORIA** | `ratel_memory_id` | `id_conversa` → `CONVERSA` | `resumo`, `editada_manualmente`, `fixada`, `excluida` (tombstone) | `ratel-memories.json` |
| **SYNC_OBSIDIAN** | `id_sync` | `ratel_memory_id` → `MEMORIA` (UNIQUE) | `caminho_arquivo_md`, `hash_conteudo`, `ausencias_consecutivas` (≥2 confirma exclusão) | `.ratel-sync.json` + Cofre `.md` |
| **PASTA_PERMISSAO** | `id_pasta` | — | `caminho_absoluto` (UNIQUE), políticas (`allow`/`ask`/`deny`) | `ratel-tools.json` |
| **OPERACAO_ARQUIVO** | `id_operacao` | `id_conversa`, `id_pasta` | `tipo_acao`, `caminho_origem`, `caminho_backup`, `desfeita` | `ratel-tools.json` + `file-agent-backups/` |
| **MISSAO_AGENTE** | `id_missao` | — | `foco`, `objetivo`, `status` (`running`/`paused`/`done`), `checkpoint` | `ratel-agent-studio.json` |
| **OPORTUNIDADE** | `id_oportunidade` | `id_missao` → `MISSAO_AGENTE` | `url_unica` (deduplicação), `etapa_funil` (`Analisar`/`Candidatar`/`Candidatado`/`Concluído`/`Descartada`) | `ratel-agent-studio.json` |
| **LANCAMENTO_FINANCEIRO** | `id_lancamento` | `id_missao` → `MISSAO_AGENTE` | `tipo` (`receita`/`despesa`), `valor`, `estornado` (preserva histórico) | `ratel-agent-studio.json` |

---

## 6. Planejamento da Sprint 1 – Sprint Backlog

### 6.1. Estratégia de Desenvolvimento da Sprint 1
O objetivo da **Sprint 1** foi entregar o **núcleo soberano utilizável do Ratel v1.0**: chat desktop multiplataforma conectado à IA local em streaming, leitura de documentos locais, memória persistente sincronizada com Obsidian, Agente Local de Arquivos seguro e lançador de ferramentas externas (`US01` a `US07` — total de **50 Story Points**).

### 6.2. Regras de Negócio e Arquitetura Proposta
**Regras de Negócio Críticas da Sprint 1:**
- **RN01 (Isolamento de Contexto):** a interface (*Renderer*) nunca acessa o sistema de arquivos ou processos diretamente; toda chamada sensível passa por `preload.js` (`contextBridge`) e é validada no processo principal (`main.js`).
- **RN02 (Restrição Local do Agente):** o Agente de Arquivos recusa servidores externos/nuvem, bloqueia caminhos fora da pasta autorizada, bloqueia symlinks/junções e exige confirmação nativa antes de criar, editar, mover ou enviar itens à Lixeira.
- **RN03 (Preservação em Backups):** toda substituição de arquivo de texto grava cópia prévia em `file-agent-backups` (limite de edição de 128 KB UTF-8; sem exclusão permanente).
- **RN04 (Reconciliação Segura com Obsidian):** notas sem `ratel_memory_id` nunca são alteradas; exclusões no Obsidian só esquecem a memória após 2 verificações consecutivas; conflitos simultâneos preservam a edição do usuário em **Conflitos Ratel**.

**Arquitetura em Camadas:**
```mermaid
flowchart LR
    UI["Renderer UI\n(index.html · app.js · memory-ui.js)"] -->|IPC seguro| PRE["preload.js\n(contextBridge)"]
    PRE -->|ipcMain| MAIN["main.js\n(Orquestrador Electron)"]
    MAIN --> LLM["Ollama / llama-engine.js\n(127.0.0.1 · CUDA)"]
    MAIN --> MEM["memory-store.js\n+ obsidian-sync.js"]
    MAIN --> FAG["file-agent.js\n+ file-tools.js"]
    MAIN --> FRD["file-reader.js\n(PDF/DOCX/XLSX/TXT)"]
    MEM <--> VAULT["Cofre Obsidian (.md)\n+ ratel-memories.json"]
    FAG <--> DISK["Pasta Autorizada\n+ file-agent-backups"]
```

### 6.3. Solução Técnica Adotada
- Streaming NDJSON com `AbortController` para cancelamento imediato de gerações em andamento (`ollama.js`, `llama-engine.js`).
- Loop de *tool calling* controlado em `file-agent.js` (1 tarefa por vez, teto de 12 rodadas e 5 minutos, listagem paginada de 80 entradas, leitura em trechos de 6.000 chars).
- Sincronizador periódico de 3 segundos em `obsidian-sync.js` utilizando hash de conteúdo e arquivo técnico `.ratel-sync.json`.

### 6.4. Quadro de Tarefas Detalhado – Sprint 1

*Ferramenta utilizada para gerenciamento:* **Trello / GitHub Projects**.

| ID Tarefa | História | Descrição da Tarefa Técnica | Responsável | Status |
| :--- | :---: | :--- | :--- | :---: |
| **T1.1** | US01 | Estruturar app Electron (`main.js`, `preload.js`) e cliente streaming Ollama/CUDA (`ollama.js`, `llama-engine.js`). | Dev Backend | Concluída |
| **T1.2** | US02 | Evoluir protótipo `ratel.html` para `index.html`/`app.js`/`styles.css` com projetos, busca, exportação e temas. | Dev Frontend | Concluída |
| **T1.3** | US03 | Implementar leitor local de anexos (`file-reader.js`) para texto, código, PDF, Office e imagens. | Dev Backend | Concluída |
| **T1.4** | US04 | Implementar `memory-store.js` com extração compacta, busca no histórico, exclusão sem reimportação e injeção de contexto. | Dev Backend | Concluída |
| **T1.5** | US05 | Implementar `obsidian-sync.js` (exportação/importação `.md`, índice, conflitos e envio à Lixeira) + tela `memory-ui.js`. | Dev Backend / Frontend | Concluída |
| **T1.6** | US06 | Implementar `file-agent.js` e `file-tools.js` com confirmação nativa, anti-traversal, junções e backup automático. | Dev Backend | Concluída |
| **T1.7** | US07 | Criar lançador de ferramentas externas (`providers.js`) para Claude Code, Qwen Code e Antigravity. | Dev Backend | Concluída |
| **T1.8** | US01–07 | Escrever suítes automatizadas `file-agent.test.js`, `file-reader.test.js`, `llama-engine.test.js`, `memory.test.js`, `obsidian-sync.test.js`. | QA / Testes | Concluída |

---

### 6.1. Implementação e Testes – Sprint 1

- **Repositório da Implementação:** `https://github.com/Kaique-Sachelli/Ratel.git`
- **Algoritmos e Estruturas de Dados Implementados:**
  1. **Validação canônica de caminhos (*Path Sandboxing* em `file-tools.js`):** normalização com `path.resolve`, `fs.realpathSync` e verificação de prefixo relativo para impedir ataques de *directory traversal* (`../`) e escape via links simbólicos/junções.
  2. **Busca textual com ranqueamento por relevância (`memory-store.js`):** tokenização normalizada (remoção de acentos/pontuação) e seleção sob orçamento máximo de tokens para injeção no contexto da IA.
  3. **Algoritmo de reconciliação bidirecional (*3-way sync* em `obsidian-sync.js`):** comparação entre estado atual do Ratel, arquivo `.md` no cofre e snapshot `.ratel-sync.json`, com janela de confirmação dupla contra exclusões acidentais por salvamento temporário.
  4. **Parser incremental de streaming NDJSON (`ollama.js` / `llama-engine.js`):** buffer de linhas parciais para entrega imediata de tokens e blocos `<think>` em tempo real.

- **Abordagem de Testes Adotada (BDD e TDD):**
  - **TDD (Test-Driven Development):** aplicado nas regras críticas de segurança (`file-tools.js`) e reconciliação (`obsidian-sync.js`), criando casos de falha (escape de pasta, servidor remoto, conflito simultâneo) antes da estabilização final do código.
  - **BDD (Behavior-Driven Development):** cenários *Dado / Quando / Então* documentados para validar o comportamento sob a ótica do usuário final.

- **Testes de BDD Documentados (Principais Histórias da Sprint 1):**

```gherkin
Funcionalidade: US06 – Edição segura de arquivos pelo Agente Local
  Cenário: Substituir arquivo de texto dentro da pasta autorizada com backup
    Dado que o usuário autorizou a pasta "C:\ProjetoTeste" para o Agente de Arquivos
    E existe o arquivo "notas.txt" com o conteúdo "versão original"
    Quando o agente solicita substituir "notas.txt" por "versão revisada"
    E o usuário confirma a alteração na janela nativa do Ratel
    Então o arquivo "notas.txt" passa a conter "versão revisada"
    E uma cópia de "versão original" é gravada em "file-agent-backups"

  Cenário: Bloquear tentativa de acesso fora da pasta autorizada
    Dado que o usuário autorizou apenas a pasta "C:\ProjetoTeste"
    Quando o agente tenta ler ou modificar "..\segredo.txt"
    Então o sistema bloqueia a operação imediatamente
    E retorna erro de violação de limite da pasta autorizada

Funcionalidade: US05 – Sincronização bidirecional de memórias com Obsidian
  Cenário: Resolver conflito simultâneo preservando a edição do usuário
    Dado que a memória "mem_01" está sincronizada com o cofre Obsidian
    Quando o resumo é alterado no Ratel e a nota ".md" também é editada no Obsidian antes do sync
    Então a versão editada no Obsidian prevalece na nota principal
    E a versão divergente do Ratel é preservada na pasta "Conflitos Ratel"
```

- **Aplicação de Estratégias de Teste de Software:**
  - **Caixa Branca:** inspeção de ramificações internas em `file-tools.js` (escape de caminho, arquivos >128 KB, binários, junções), `obsidian-sync.js` (contador de 2 ausências, hash divergente) e `memory-store.js` (tombstones de exclusão e paginação).
  - **Caixa Preta:** validação ponta a ponta dos fluxos de entrada/saída pelo usuário — envio de perguntas no chat, troca de modelos, criação/exclusão de memórias, recusa na janela de confirmação e abertura de notas no Obsidian.

- **Tipos de Testes Realizados:**
  - **Testes Unitários:** funções puras de caminho, parsing de documentos, extração/busca de memórias e validação de hosts loopback.
  - **Testes de Integração:** comunicação entre `file-agent.js` + `file-tools.js` + mock de API Ollama; `memory-store.js` + `obsidian-sync.js` sobre diretórios temporários reais.
  - **Testes de Sistema:** execução do Electron completo conectado ao Ollama real (`qwen3.5:4b`) lendo arquivo de teste controlado e sincronizando cofre Obsidian real.
  - **Testes de Aceitação:** validação prática dos critérios das histórias US01–US07 com o parceiro avaliador.
  - **Testes de Regressão:** reexecução completa da suíte `node --test` a cada alteração nos módulos compartilhados.

- **Testes Automatizados e Evidências de Execução:**
  - **Ferramenta:** `node:test` (nativo do Node.js).
  - **Arquivos da Sprint 1:** `tests/file-agent.test.js`, `tests/file-reader.test.js`, `tests/llama-engine.test.js`, `tests/memory.test.js`, `tests/obsidian-sync.test.js`.
  - **Comando de execução:** `node --test tests/file-agent.test.js tests/file-reader.test.js tests/llama-engine.test.js tests/memory.test.js tests/obsidian-sync.test.js`.
  - **Evidência registrada:** execução automatizada cobrindo persistência, exclusão sem reimportação, resolução de conflitos Obsidian, escape de caminhos, recusa de servidor externo/nuvem, backup em edição e leitura de anexos (com 1 teste de junção real condicionalmente ignorado quando o sandbox do Windows restringe `mklink /J`).

- **Métricas de Qualidade de Software (Sprint 1):**
  - **Taxa de aprovação nos testes automatizados da Sprint 1:** >98% dos casos executados aprovados em ambiente padrão Windows.
  - **Tempo médio de execução da suíte:** < 3 segundos (feedback imediato em CI/local).
  - **Densidade de defeitos críticos em segurança (escape de pasta / exclusão definitiva):** 0 defeitos abertos na entrega da Sprint.

- **Gestão de Configuração e Rastreabilidade:** todos os casos de teste são versionados em `tests/` no mesmo commit dos requisitos correspondentes:
  - `US01` → `tests/llama-engine.test.js`
  - `US03` → `tests/file-reader.test.js`
  - `US04` → `tests/memory.test.js`
  - `US05` → `tests/obsidian-sync.test.js`
  - `US06` → `tests/file-agent.test.js`

---

### 6.2. Review da Sprint 1
- **Resultados Obtidos:** entrega do aplicativo Electron funcional com chat local em streaming, modo Pensar, leitura de documentos, memória persistente, sincronização bidirecional com Obsidian e Agente Local de Arquivos com confirmação e backup.
- **Objetivo Cumprido?** **Sim.** Todas as 7 histórias planejadas (`US01`–`US07`) foram concluídas e verificadas com testes automatizados e execução real com `qwen3.5:4b`.
- **Feedback do Parceiro:** aprovou a fluidez da interface minimalista e a transparência do sincronismo com o Obsidian; solicitou, porém, uma forma mais fácil de **desfazer alterações** feitas pelo agente pela própria interface, **controle fino de permissões por pasta**, uma **busca geral (`Ctrl+K`)**, um **modo avançado separado** para pesquisas de oportunidades e **geração local de imagens**.
- **Planejamento para a Sprint 2:** incorporar o feedback do parceiro nas histórias `US08` a `US14` (Modo Dark + Central do Agente, Ferramentas do Ratel `Ctrl+K`, privacidade por conversa e geração de imagens via Forge).

### 6.3. Retrospectiva da Sprint 1
- **Avaliação do Desempenho do Time:** boa velocidade de entrega devido à arquitetura modular sem frameworks pesados e testes rápidos com `node:test`.
- **Pontos Fortes:** isolamento rigoroso de segurança no Agente de Arquivos, sincronização resiliente com Obsidian e baixa latência no chat local.
- **Pontos Fracos:** a recuperação de backups do agente ainda exigia acessar manualmente a pasta `file-agent-backups`, e a interface ainda não exibia diagnóstico de RAM/GPU.
- **O que Manter:** escrita de testes antes/junto das regras de segurança e documentação técnica por módulo (`.md`).
- **O que Melhorar na Sprint 2:** adicionar desfazer visual (*diff* antes/depois), gestão centralizada de permissões e telemetria de recursos sob demanda.

---

## 7. Sprint 2

### 7.1. Planejamento da Sprint 2 – Sprint Backlog
- **Ajustes Realizados com Base no Feedback da Sprint 1:**
  1. Inclusão de interface visual **Comparar / Recuperar** para desfazer alterações do Agente de Arquivos (verificando se o arquivo não foi alterado depois pelo usuário).
  2. Inclusão de política granular de permissões por pasta e privacidade de memória por conversa.
  3. Separação clara entre o modo de uso diário e o **Modo Dark** avançado (Central do Agente).
- **Estratégia de Desenvolvimento da Sprint 2:** consolidar a v1.0 completa entregando o Modo Dark com animação *Haki*, a Central do Agente com pesquisa aprofundada e checkpoints, o hub **Ferramentas do Ratel (`Ctrl+K`)**, geração local de imagens com Forge + otimização de prompts e notificações desktop (`US08`–`US14` — total de **45 Story Points**).
- **Regras de Negócio e Solução Técnica Adotada:**
  - **RN05 (Pausa e Retomada Segura da Central):** fechar o app, suspender o PC ou sair do Modo Dark pausa automaticamente a missão salvando checkpoint em `ratel-agent-studio.json`; o agente nunca retoma sozinho sem ação humana.
  - **RN06 (Navegação Somente Leitura):** na pesquisa aprofundada, requisições de escrita, downloads, câmera/microfone e popups são bloqueados; login e CAPTCHA exigem intervenção explícita do usuário ("Assumir navegador").
  - **RN07 (Coexistência de VRAM):** antes de gerar imagem no Forge (`forge.js` / `image-prompts.js`), o Qwen local detalha o prompt (preservando âncoras visuais e textos entre aspas) e descarrega automaticamente os modelos de texto da VRAM para evitar OOM em GPUs de 4 GB.
  - **RN08 (Desfazer Seguro):** o histórico de alterações recusa sobrescrever arquivos editados manualmente após a ação do agente; pastas só são removidas se estiverem vazias.

- **Quadro de Tarefas Detalhado – Sprint 2** *(Gerenciamento: Trello / GitHub Projects)*:

| ID Tarefa | História | Descrição da Tarefa Técnica | Responsável | Status |
| :--- | :---: | :--- | :--- | :---: |
| **T2.1** | US08 | Implementar ativação por duplo clique no mascote + efeito Canvas/WebAudio *Haki* (`mode-corruption.js` / `.css`). | Dev Frontend | Concluída |
| **T2.2** | US09 | Implementar `agent-studio.js`, `research-pages.js` e `agent-studio-ui.js` (missões, radar, checkpoints, navegador seguro, lançamentos). | Dev Backend / Frontend | Concluída |
| **T2.3** | US10 | Implementar `productivity-store.js` e `productivity-ui.js` (Tarefas, Alterações com *diff*/desfazer e Permissões por pasta). | Dev Backend / Frontend | Concluída |
| **T2.4** | US11 | Adicionar edição/fixação de memórias e política "Não criar nem usar memórias nesta conversa" com remoção das notas gerenciadas. | Dev Backend / Frontend | Concluída |
| **T2.5** | US12 | Implementar Busca Geral (`Ctrl+K`), Atalhos `/` editáveis e aba Diagnóstico (Ollama, Forge, RAM e `nvidia-smi`). | Dev Backend / Frontend | Concluída |
| **T2.6** | US13 | Integrar `forge.js` e `image-prompts.js` (otimização de prompt com validação de âncoras, liberação de VRAM e início automático). | Dev Backend | Concluída |
| **T2.7** | US14 | Implementar `desktop-notifier.js` e `system-notifications.js` para alertas com app minimizado. | Dev Backend / Frontend | Concluída |
| **T2.8** | US08–14 | Criar suítes `advanced-mode.test.js`, `mode-corruption.test.js`, `agent-studio.test.js`, `research-pages.test.js`, `productivity.test.js`, `image-prompts.test.js`. | QA / Testes | Concluída |

---

### 7.2. Implementação e Testes – Sprint 2

- **Repositório da Implementação:** `https://github.com/Kaique-Sachelli/Ratel.git`
- **Algoritmos e Estruturas de Dados Implementados:**
  1. **Validador de Fidelidade de Prompt (`image-prompts.js`):** tabela de âncoras visuais PT-BR → EN (`VISUAL_ANCHORS`), extração de literais entre aspas, quantidades numéricas e tags técnicas (`<lora:...>`), rejeitando reescritas que distorçam o pedido do usuário e aplicando *fallback* seguro.
  2. **Máquina de Estados e Deduplicação de Missões (`agent-studio.js`):** fila persistente com deduplicação por URL canônica, controle de orçamento/rodadas e recuperação pós-queda em estado `paused`.
  3. **Motor de Reversão Auditável (`productivity-store.js`):** comparação de hash/conteúdo antes da restauração para impedir perda de edições posteriores feitas pelo usuário.
  4. **Animação Procedural 2D (`mode-corruption.js`):** geração matemática de arcos elétricos ramificados e ondas concêntricas em Canvas 60 FPS com síntese sonora procedural em Web Audio API.

- **Testes de BDD Documentados (Principais Histórias da Sprint 2):**

```gherkin
Funcionalidade: US10 – Desfazer seguro de alteração de arquivo
  Cenário: Impedir sobrescrita quando o arquivo foi editado manualmente depois do agente
    Dado que o agente editou "relatorio.txt" gravando backup prévio
    E o usuário modificou "relatorio.txt" manualmente após a ação do agente
    Quando o usuário aciona "Comparar / recuperar" para desfazer a operação
    Então o Ratel detecta a modificação posterior
    E recusa a substituição para preservar as edições manuais do usuário

Funcionalidade: US09 – Retomada de missão da Central do Agente
  Cenário: Recuperar missão em estado pausado após fechamento inesperado
    Dado que existe uma missão em andamento com 3 oportunidades salvas no checkpoint
    Quando o aplicativo é encerrado abruptamente e reaberto no Modo Dark
    Então a missão aparece em estado "Pausada" com as 3 oportunidades preservadas
    E não retoma a navegação automaticamente até o usuário clicar em "Retomar"

Funcionalidade: US13 – Aprimoramento fiel de prompt de imagem
  Cenário: Preservar texto literal e quantidades numéricas no refinamento
    Dado que o usuário pediu uma imagem com o texto "RATEL" e "2 texugos dourados"
    Quando o Qwen local otimiza o prompt para o Stable Diffusion Forge
    Então o validador confirma a presença exata de "RATEL", do número "2" e das âncoras "badgers" e "gold"
```

- **Estratégias e Tipos de Testes Realizados (Sprint 2):**
  - **Caixa Branca:** validação de todos os ramos de `validateResult` (`image-prompts.js`), máquina de estados/deduplicação (`agent-studio.js`), regras de política `allow`/`ask`/`deny` (`productivity-store.js`) e isolamento de Modo Dark (`advanced-mode.test.js`).
  - **Caixa Preta:** testes end-to-end da UI com o controlador real e serviços simulados nas 6 abas de *Ferramentas do Ratel*, privacidade por conversa, mudança de etapa das oportunidades e animação de transição.
  - **Testes Unitários, Integração, Sistema, Aceitação e Regressão:** executados continuamente via `node --test`, validando a suíte completa de **85+ testes automatizados da v1.0** (`FERRAMENTAS.md`: *85 testes aprovados, 1 teste de junção ignorado pelo ambiente*; na verificação atual dos 11 arquivos de teste da base v1.0 executados em `4,8s`, foram registrados **92 testes executados**).
- **Métricas de Qualidade (Sprint 2):**
  - **Suíte consolidada v1.0:** 85–90+ casos automatizados aprovados em < 5 segundos.
  - **Rastreabilidade Requisitos × Testes:**
    - `US08` → `tests/advanced-mode.test.js`, `tests/mode-corruption.test.js`
    - `US09` → `tests/agent-studio.test.js`, `tests/research-pages.test.js`
    - `US10`, `US11`, `US12` → `tests/productivity.test.js`, `tests/memory.test.js`
    - `US13` → `tests/image-prompts.test.js`
    - `US14` → `tests/desktop-notifier.test.js`

---

### 7.3. Review da Sprint 2
- **Resultados Obtidos:** fechamento completo do escopo da **Ratel v1.0**, integrando Modo Dark + animação *Haki*, Central do Agente com checkpoints e navegador somente leitura, painel unificado *Ferramentas do Ratel* (`Ctrl+K`), privacidade de memória por conversa, diagnósticos de hardware e geração de imagens local via Forge.
- **Objetivo Cumprido?** **Sim.** Todas as histórias `US08`–`US14` foram entregues, documentadas (`CENTRAL-DO-AGENTE.md`, `FERRAMENTAS.md`, `PROMPTS-DE-IMAGEM.md`) e validadas em demonstração prática.
- **Feedback do Parceiro:** destacou positivamente o equilíbrio entre simplicidade na interface padrão e poder no Modo Dark, a transparência do painel de permissões/desfazer e a qualidade dos prompts gerados para o Forge. Sugeriu como evolução futura (v2.0) conversação por voz em tempo real, curadoria inteligente de grupos no Obsidian e melhorias estéticas com cenários animados.

### 7.4. Retrospectiva da Sprint 2
- **Avaliação do Desempenho do Time:** evolução notável na integração entre backend e frontend, com forte disciplina de testes de regressão.
- **Pontos Fortes:** arquitetura desacoplada por domínio, zero perda de dados em testes de interrupção/queda e documentação técnica clara dos limites reais do software.
- **Pontos Fracos:** a geração de imagens com modelos muito grandes em GPUs de 4 GB exigiu ajustes finos de liberação de VRAM e gestão de memória.
- **O que Manter:** validação de limites de hardware reais (8 GB RAM / 4 GB VRAM), testes automatizados por história e confirmação explícita em ações destrutivas.
- **O que Melhorar (próximas versões):** criar telemetria contínua de contexto/RAM e evoluir o visual e os módulos de voz/mídia na futura v2.0.

---

## 8. Registro da Apresentação ao Parceiro

- **Data e Local:** `[Preencher Data – ex.: __/__/2026]` | `[Preencher Local / Sala ou Plataforma Online]`
- **Participantes:**
  - Integrantes do grupo TTI206: Kaique Sachelli, `[Preencher demais integrantes]`
  - Parceiro avaliador / Representante: `[Preencher Nome e Cargo/Instituição]`
  - Professor(a) orientador(a): `[Preencher Nome]`
- **Roteiro Demonstrado:**
  1. Abertura do Ratel v1.0 e chat local em streaming com `qwen3.5:4b` e modo *Pensar*.
  2. Criação, busca, edição e sincronização em tempo real de memórias com o cofre Obsidian.
  3. Execução do Agente Local de Arquivos com confirmação humana, backup e reversão segura via *Ferramentas do Ratel (`Ctrl+K`)*.
  4. Duplo clique no mascote → animação *Haki* → entrada no Modo Dark e demonstração da Central do Agente (pausa/retomada por checkpoint).
  5. Geração local de imagem integrada ao Stable Diffusion Forge com detalhamento de prompt.
- **Feedback Recebido:**
  - Reconhecimento da proposta diferenciada de privacidade 100% local e da segurança auditável nas operações de arquivo.
  - Aprovação da clareza na separação entre Modo Padrão e Modo Dark.
  - `[Registrar comentários específicos adicionais do parceiro na data da apresentação]`
- **Ajustes Sugeridos (Backlog Pós-v1.0 / v2.0):**
  - Curadoria automática para filtrar mensagens triviais antes de salvar no Obsidian.
  - Modo de conversação por voz em tempo real e expansão de ferramentas multimídia.
  - `[Registrar outros ajustes pontuais levantados pelo parceiro]`

---

## 9. Registro de Telas do Software Final

> **Nota para impressão/entrega:** insira abaixo as capturas de tela correspondentes (os arquivos de referência do projeto encontram-se em `kit-video-ratel/fotos/` e o protótipo v1 pode ser aberto diretamente via `ratel.html`).

### Tela 01 – Tela Inicial (Hero) e Chat Local em Streaming (Modo Padrão)
- **Descrição:** exibe a identidade minimalista do Ratel v1 (fundo carvão `#14110F` ou claro `#EFEDE8`, acento amarelo mel `#E8A317`, tipografia *Newsreader* + *Manrope*), mascote animado ao centro, barra lateral retrátil com projetos e busca, campo de entrada com anexos, seletor de modelos locais e botão *Pensar*.
- **Referência visual:** `[Inserir print da Tela Inicial / Chat v1 — ex.: kit-video-ratel/fotos/02_ratel_home_normal.png ou captura de ratel.html]`

### Tela 02 – Painel de Memórias e Sincronização com Obsidian
- **Descrição:** lista cartões de lembranças com origem da conversa, data, edição manual preservada, fixação no contexto, política de privacidade por conversa e controles de conexão/sincronização com o cofre Obsidian (`.md`).
- **Referência visual:** `[Inserir print da tela Memórias + Obsidian — ex.: kit-video-ratel/fotos/05b_memorias_curadas_obsidian.png]`

### Tela 03 – Agente Local de Arquivos e Confirmação Humana
- **Descrição:** demonstra a seleção de pasta autorizada, solicitação de organização/edição pelo chat e a janela nativa de confirmação exibindo exatamente a operação antes da execução com backup automático.
- **Referência visual:** `[Inserir print da janela de confirmação do Agente de Arquivos]`

### Tela 04 – Transição *Haki* e Modo Dark
- **Descrição:** captura da animação procedural disparada pelo duplo clique no mascote (olho rubro, ondas de choque e relâmpagos) e a interface transformada no Modo Dark, liberando os acessos avançados.
- **Referência visual:** `[Inserir print do Modo Dark — ex.: kit-video-ratel/fotos/07_modo_dark_home.png]`

### Tela 05 – Central do Agente (Missões e Radar de Oportunidades)
- **Descrição:** interface dividida com estação animada de status, configuração de foco/limites, cartões de oportunidades classificados por etapa (*Analisar*, *Candidatar*, *Candidatado*, *Concluído*), canal de logs/conversa e controle de pausa/retomada por checkpoint.
- **Referência visual:** `[Inserir print da Central do Agente — ex.: kit-video-ratel/fotos/08_central_agente_3d.png]`

### Tela 06 – Ferramentas do Ratel (`Ctrl+K`)
- **Descrição:** painel unificado com 6 abas operacionais: Tarefas/Retomada, Alterações (Comparar/Recuperar), Permissões granulares por pasta, Busca Geral, Diagnóstico (Ollama, Forge, RAM e VRAM) e Atalhos `/`.
- **Referência visual:** `[Inserir print do modal Ferramentas do Ratel (Ctrl+K)]`

### Tela 07 – Geração Local de Imagens com Stable Diffusion Forge
- **Descrição:** fluxo de criação visual offline com aprimoramento de prompt via Qwen local, indicador de progresso passo a passo na GPU e pré-visualização da imagem salva localmente.
- **Referência visual:** `[Inserir print da Geração de Imagens — ex.: kit-video-ratel/fotos/09_funcoes_extras_imagens_chat.png]`

---

## 10. Referências

ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. **ABNT NBR 6023**: informação e documentação: referências: elaboração. Rio de Janeiro: ABNT, 2018.

BECK, Kent. **Test Driven Development: By Example**. Boston: Addison-Wesley Professional, 2002.

ELECTRON. **Electron Documentation: Security, IPC and Context Isolation**. OpenJS Foundation, 2026. Disponível em: https://www.electronjs.org/docs/latest/. Acesso em: 15 dez. 2026.

LLLYASVIEL. **Stable Diffusion WebUI Forge**. GitHub, 2026. Disponível em: https://github.com/lllyasviel/stable-diffusion-webui-forge. Acesso em: 15 dez. 2026.

MDN WEB DOCS. **HTML, CSS, JavaScript, Canvas API e Web Audio API**. Mozilla Foundation, 2026. Disponível em: https://developer.mozilla.org/. Acesso em: 15 dez. 2026.

NODE.JS. **Node.js Documentation: Test Runner (`node:test`) and File System (`node:fs`)**. OpenJS Foundation, 2026. Disponível em: https://nodejs.org/docs/latest/api/. Acesso em: 15 dez. 2026.

NORTH, Dan. **Introducing BDD**. 2006. Disponível em: https://dannorth.net/introducing-bdd/. Acesso em: 15 dez. 2026.

OBSIDIAN. **Obsidian Help: Markdown Syntax and Vault Structure**. 2026. Disponível em: https://help.obsidian.md/. Acesso em: 15 dez. 2026.

OLLAMA. **Ollama API Documentation: Chat and Tool Calling**. 2026. Disponível em: https://github.com/ollama/ollama/blob/main/docs/api.md. Acesso em: 15 dez. 2026.

PRESSMAN, Roger S.; MAXIM, Bruce R. **Engenharia de Software: Uma Abordagem Profissional**. 9. ed. Porto Alegre: AMGH, 2021.

SCHWABER, Ken; SUTHERLAND, Jeff. **O Guia do Scrum: O Guia Definitivo para o Scrum: As Regras do Jogo**. Nov. 2020. Disponível em: https://scrumguides.org/. Acesso em: 15 dez. 2026.

SOMMERVILLE, Ian. **Engenharia de Software**. 10. ed. São Paulo: Pearson Education do Brasil, 2019.

---

## 11. Apêndice I

### A.1. Registro das Reuniões com o Parceiro

| Reunião | Data | Participantes | Pauta Principal | Decisões e Encaminhamentos |
| :---: | :---: | :--- | :--- | :--- |
| **01** | `[__/__/2026]` | Equipe TTI206 + Parceiro | Levantamento inicial de dores, requisitos de privacidade local e definição do MVP v1.0. | Aprovado desenvolvimento em Electron + IA local (Ollama/CUDA) + memória Obsidian. |
| **02** | `[__/__/2026]` | Equipe TTI206 + Parceiro | Review da Sprint 1 (Chat, Memórias/Obsidian e Agente de Arquivos). | Aprovado núcleo da Sprint 1; priorizado painel de permissões/desfazer, Modo Dark e Forge para a Sprint 2. |
| **03** | `[__/__/2026]` | Equipe TTI206 + Parceiro | Apresentação final da v1.0 (Central do Agente, Ferramentas `Ctrl+K` e Imagens IA). | Entrega da v1.0 validada; registradas sugestões evolutivas para a v2.0. |

### A.2. Documentos Técnicos de Apoio Produzidos no Repositório
- `AGENTE-DE-ARQUIVOS.md` — Especificação de capacidades, limites de segurança e arquitetura do Agente Local de Arquivos.
- `MEMORIAS.md` — Especificação do modelo de memória compartilhada e regras de reconciliação bidirecional com o Obsidian.
- `CENTRAL-DO-AGENTE.md` — Especificação de missões, limites de autonomia, checkpoints e pesquisa aprofundada somente leitura.
- `FERRAMENTAS.md` — Especificação do hub *Ferramentas do Ratel* (`Ctrl+K`), permissões, reversão de alterações, busca geral e validação de testes.
- `PROMPTS-DE-IMAGEM.md` — Regras de refinamento e validação de fidelidade de prompts para o Stable Diffusion Forge.
- `ratel.html` — Protótipo inicial minimalista do Ratel v1.
- `https://github.com/Kaique-Sachelli/Ratel.git` — Código-fonte completo e suíte de testes automatizados (`tests/`).
