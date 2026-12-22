# Roteiro de Apresentação – Ratel v2.0 (Completo)

**Duração aproximada:** 7 a 9 minutos *(ou ~5 min se pular demonstrações longas)*  
**Estilo:** Apresentação real, direta e sem tom forçado de propaganda — explicando cada recurso enquanto mostra exatamente a tela correspondente funcionando.

---

## Resumo dos Blocos

| Bloco | Tempo | O que aparece na tela | O que é explicado |
| :--- | :--- | :--- | :--- |
| **01** | `00:00 - 00:40` | Só a logo → flash da v1 → abertura do Ratel 2.0 | Do Ratel v1 para o Ratel v2 e o desafio do hardware (8 GB RAM / RTX 2050) |
| **02** | `00:40 - 01:40` | Home v2, barra superior (cenários, perfis de FPS, HUD), Esforço, Temperatura, 2 IAs e atalhos `/` | Interface 2.0, otimizações reais de desempenho e controles do chat |
| **03** | `01:40 - 02:35` | Modal de Contexto/Checkpoints/RAM + Notificação na bandeja do Windows | Checkpoint automático de contexto, controle de RAM/VRAM e notificações minimizado |
| **04** | `02:35 - 03:35` | Conversação Natural → leitura de voz no chat → Pill `JARVIS` (FFT + Hardware + Webcam) | Voz neural em tempo real e Núcleo Jarvis (comandos 0 ms + sensores leves) |
| **05** | `03:35 - 04:15` | Tela Memórias + pasta do Obsidian com grupos temáticos | Curador Inteligente de Memórias no Obsidian |
| **06** | `04:15 - 05:25` | Pop-up de versões → Modo Dark → App Builder Live + Central do Agente (Missões 3D + Google Maps) | Produtividade e prospecção no Modo Dark |
| **07** | `05:25 - 06:35` | Funções Extras: Conversor Offline, Planilhas IA, Inspetor & Hash, Estúdio IA (Drive + Carrossel/Reels + Mobile) | Kit completo de utilitários offline e Estúdio de Conteúdo |
| **08** | `06:35 - 07:35` | Funções Extras: Imagens IA (Flux 12B em camadas), Vídeo & Modelos + Modo Anônimo (`Ctrl+Shift+N`) | Criação multimídia local com Chat Diretor e privacidade temporária |
| **09** | `07:35 - 08:25` | Animação Caveira Binária → Cyber Lab (3 abas + 3 cenários + `deephat:7b` + RAG) → saída reversa | Ambiente isolado de cibersegurança (Sentinel Deck) |
| **10** | `08:25 - 09:15` | Painel USB/ADB + celular com `Ratel Node 2.0` → fecha só na logo com link do GitHub | Expansão multiplataforma Android (USB/LAN) e encerramento |

---

## Roteiro Cena a Cena

---

### Bloco 01 – Abertura e Contexto Real (`00:00 - 00:40`)

* **O que mostrar na tela:**
  - `00:00 - 00:08`: Fundo escuro limpo com **apenas a logo oficial do Ratel** centralizada (`kit-video-ratel/fotos/01_logo_oficial_ratel.png`).
  - `00:08 - 00:18`: Mostra rapidamente a tela antiga da v1 (`ratel.html`) por alguns segundos para marcar o "antes".
  - `00:18 - 00:40`: Corte para o **Preloader do Ratel 2.0** (`clip_01_preloader_e_dock.mp4`) abrindo a tela inicial nova (`02_ratel_home_normal.png`), com o cenário animado, a barra em ilha no topo e o dock inferior.

> **Narração:**  
> *"Na v1 o Ratel já funcionava como chat local com memória no Obsidian e agente de arquivos. Só que usando ele no dia a dia no meu notebook — que tem 8 gigas de RAM e uma RTX 2050 de 4 gigas — fui encontrando limitações reais e adicionando o que eu precisava de verdade.  
> O resultado foi o Ratel v2: praticamente um ecossistema inteiro rodando local, dividido em três ambientes e integrado até com celulares Android."*

---

### Bloco 02 – Interface 2.0, Otimização de FPS e Controles do Chat (`00:40 - 01:40`)

* **O que mostrar na tela:**
  - `00:40 - 01:00`: Na tela inicial (`02_ratel_home_normal.png`), clica na ilha superior mostrando os **5 cenários animados**, liga/desliga a **HUD técnica** nos cantos (`HUD ON/OFF`) e alterna o perfil de desempenho (`✨ Alto` → `⚡ Equilibrado` → `🚀 Turbo`), apontando para o contador de FPS no canto inferior esquerdo.
  - `01:00 - 01:22`: Na caixa de texto, passa pelos controles: clica no botão **Esforço** arrastando o slider (`03_esforco_slider.png` / `clip_02_slider_esforco.mp4`), alterna o estilo (**Preciso / Equilibrado / Criativo**), digita `/` mostrando o menu de **atalhos rápidos** (`/revisar`, `/resumir`, `/traduzir`, `/explicar`, `/testes`, `/imagem`) e mostra a comparação de **2 IAs lado a lado** (`03b_comparar_2_ias.png`).
  - `01:22 - 01:40`: Mostra o botão de microfone (ditado) e o botão **Voz** para ler as respostas automaticamente.

> **Narração:**  
> *"Começando pela tela principal: ela ganhou cenários animados em canvas, HUD técnica nos cantos e esse dock embaixo. Só que animação rodando junto com IA na mesma GPU derrubava o FPS — então fizemos uma otimização pesada: o fundo pausa sozinho quando você abre qualquer painel por cima, baixa o ritmo enquanto a IA está gerando texto e, com um clique aqui em cima, eu jogo no **Modo Turbo** para zerar as animações de fundo e deixar a máquina inteira para a IA.  
> Aqui perto do campo de texto ficaram os controles que eu uso o tempo todo: seletor de **Esforço**, estilo de resposta (*Preciso, Equilibrado ou Criativo*), menu de atalhos com barra (`/`), leitura em voz alta e o modo **2 IAs** para comparar dois modelos lado a lado na mesma pergunta."*

---

### Bloco 03 – Checkpoints de Contexto, RAM/VRAM e Notificações (`01:40 - 02:35`)

* **O que mostrar na tela:**
  - `01:40 - 02:15`: Clica no indicador **`tok livres`** perto do input para abrir o modal **🧠 Gerenciador de Contexto, Checkpoints & RAM**. Mostra a barra de uso da janela de contexto, a pasta de Checkpoints no Obsidian, o monitor de RAM/VRAM e o botão de **descarregar modelos da GPU/RAM**.
  - `02:15 - 02:35`: Minimiza o Ratel para a **bandeja do sistema (System Tray)** e mostra o **pop-up de notificação desktop** aparecendo no canto do Windows avisando que uma tarefa terminou.

> **Narração:**  
> *"Um problema bem chato em IA local é quando você pede uma tarefa longa e estoura a janela de contexto. Agora o Ratel acompanha os tokens disponíveis e, quando chega no limite, ele mesmo gera um **Checkpoint** em Markdown no Obsidian, reinicia o contexto limpo e continua a tarefa sem eu ter que ficar lembrando ele do que já foi feito.  
> No mesmo painel eu acompanho RAM e VRAM e consigo descarregar o modelo da memória com um clique. E se eu minimizar o aplicativo enquanto ele está gerando uma resposta grande ou uma missão, ele fica na bandeja do Windows e sobe uma notificação na tela assim que termina."*

---

### Bloco 04 – Voz Natural e Núcleo Jarvis (`02:35 - 03:35`)

* **O que mostrar na tela:**
  - `02:35 - 02:55`: Clica em **🗣️ Conversar** (`04_conversacao_natural_voz.png`) mostrando a interface de **Conversação Natural** com a esfera orbital reagindo à voz.
  - `02:55 - 03:20`: Volta ao chat e clica no pill **`JARVIS`** no topo da janela. Mostra o painel aberto com o estado da **Máquina de Estados (7 estados)**, o **espectro FFT de 64 bandas**, os 3 toggles opcionais (*Wake Word `"Ratel"`*, *FFT* e *Presença por Webcam econômica*) e o grid de botões rápidos (volume, brilho, Spotify, status e Modo Dev).
  - `03:20 - 03:35`: Digita `status do pc` no chat (ou clica em **💻 Status** / **🔊 +Vol** no painel Jarvis), mostrando a resposta imediata de CPU, RAM, Disco, RTX 2050 e bateria sem acionar o Qwen.

> **Narração:**  
> *"Para usar por voz, entrou a **Conversação Natural** com vozes neurais em português — ele já começa a falar a primeira frase enquanto ainda está montando a próxima, e se eu falar por cima ele interrompe na hora.  
> Além disso, eu trouxe para dentro do Ratel o que funcionava melhor nos meus outros testes de assistente: o **Núcleo Jarvis**. Ele tem um EventBus e uma máquina de estados validada e intercepta comandos locais em zero milissegundos sem gastar IA — dá para mudar volume exato do Windows, brilho da tela, controlar play/pause e próxima música no Spotify, abrir programas, ativar um **Modo Dev** que abre VS Code, Terminal e navegador juntos, ou pedir o status real do PC.  
> A Wake Word (`'Ratel'`), o espectro FFT de 64 bandas e a presença pela webcam vêm desligados por padrão para não consumir memória à toa — e mesmo quando eu ligo a webcam de presença, ela fica 100% desligada enquanto estou mexendo no PC e só acorda se eu ficar um tempo longe."*

---

### Bloco 05 – Curador Inteligente de Memórias no Obsidian (`03:35 - 04:15`)

* **O que mostrar na tela:**
  - `03:35 - 04:15`: Abre a tela **Memórias** ao lado do **Obsidian** (`05b_memorias_curadas_obsidian.png`). Mostra uma conversa comum onde um *"oi"* não foi salvo, enquanto informações úteis foram salvas com título próprio dentro de pastas temáticas criadas sob demanda (ex.: *Comida*, *Programação*, *Trabalho*).

> **Narração:**  
> *"Na memória, a principal mudança da v1 para a v2 foi colocar um **Curador Inteligente** no meio do caminho. Antes o Ratel salvava quase tudo como log e o Obsidian virava bagunça. Agora ele analisa se a mensagem realmente tem algo importante para lembrar, ignora saudações e testes triviais, escolhe um nome que represente aquela memória e vai criando grupos temáticos no Obsidian só quando o assunto aparece."*

---

### Bloco 06 – Modo Dark: App Builder Live e Central do Agente (`04:15 - 05:25`)

* **O que mostrar na tela:**
  - `04:15 - 04:32`: Na tela inicial, dá **dois cliques no mascote** → abre o **pop-up de escolha de versão** (`06_seletor_versao_popup.png` / `clip_03_duplo_clique_e_modo_dark.mp4`) → entra no **Modo Dark** (`07_modo_dark_home.png`).
  - `04:32 - 04:55`: Clica no ícone do **App Builder Live** (mostrando que ele só aparece no Modo Dark): chat à esquerda e preview renderizando ao vivo à direita, alternando entre os botões **Desktop**, **Tablet** e **Mobile**.
  - `04:55 - 05:25`: Abre a **Central do Agente** (`08_central_agente_3d.png`) mostrando rapidamente as **Missões Gerais** (com a estação visual 3D, checkpoints e navegador somente leitura) e depois clica na segunda aba: **📍 Prospector Google Maps**, mostrando a busca de empresas locais sem site.

> **Narração:**  
> *"Dando dois cliques no mascote agora abre esse seletor de versão para escolher entre o modo normal, o Modo Dark e o Cyber Lab.  
> No **Modo Dark**, eu deixei concentradas as ferramentas de produção. A primeira é o **App Builder Live**, onde eu peço um site ou aplicativo no chat e já vejo o preview rodando ao lado em formato desktop, tablet e celular, com acesso direto à pasta do projeto.  
> E na **Central do Agente**, além das missões de pesquisa com checkpoint e navegador isolado, entrou o **Prospector do Google Maps**, que busca empresas da região e filtra negócios que ainda não têm site para prospecção."*

---

### Bloco 07 – Funções Extras: Utilitários Offline & Estúdio de Conteúdo (`05:25 - 06:35`)

* **O que mostrar na tela:**
  - `05:25 - 05:45`: Abre **Funções Extras** pela barra lateral e mostra as **6 abas** no topo. Passa pela aba **🔄 Conversor** (arrastando um arquivo e mostrando os formatos suportados: imagens, XLSX/CSV/JSON/SQL, PDF/DOCX — tudo em lote e sem nuvem).
  - `05:45 - 06:05`: Clica rapidamente na aba **📊 Planilhas IA** (otimizador de planilhas local) e na aba **🔍 Inspetor & Hash** (mostrando cálculo de SHA-256 / MD5 e extração de texto de arquivos).
  - `06:05 - 06:35`: Abre a aba **🎥 Estúdio IA** (`10_estudio_conteudo_prifma.png`) mostrando o fluxo de **Reels e Carrossel 4 páginas** integrado ao **Gemini**, a sincronização com a pasta de referências visuais no **Google Drive** da *Prifma Core* e o botão do **servidor mobile** para pré-visualizar no celular.

> **Narração:**  
> *"Em **Funções Extras** eu juntei seis ferramentas que antes eu precisava abrir site externo para usar.  
> Tem um **Conversor Universal 100% offline** para converter imagem, PDF, Word, Excel, JSON e CSV em lote sem subir arquivo para lugar nenhum; um **Otimizador de Planilhas com IA**; e um **Inspetor de Integridade** que calcula hash SHA-256 e MD5 e extrai texto de documentos.  
> E nessa quarta aba fica o **Estúdio de Conteúdo**, que eu fiz pensando na minha empresa, a Prifma Core: ele acessa a minha pasta do Google Drive para puxar o estilo visual dos posts que eu já fiz, monta roteiros de Reels ou Carrossel em 4 páginas junto com o Gemini e ainda sobe uma prévia local para conferir no celular."*

---

### Bloco 08 – Imagens IA (Flux 12B em Camadas), Vídeos IA e Modo Anônimo (`06:35 - 07:35`)

* **O que mostrar na tela:**
  - `06:35 - 07:05`: Ainda em **Funções Extras**, abre **🎨 Imagens IA** (`09_funcoes_extras_imagens_chat.png`) e **🎬 Vídeo & Modelos** (`09b_funcoes_extras_video_chat.png`). Mostra o **Chat Diretor** ao lado do preview, o seletor de modelos do Forge com o botão **`▶ Ligar Forge`** e uma imagem gerada pelo **FLUX.1 Dev NF4 (12B)** em `512×512`.
  - `07:05 - 07:35`: Clica no botão **🕶️ Anônimo** (ou aperta **`Ctrl+Shift+N`**) — mostra a tela mudar para o tema grafite escuro, com o banner avisando que imagens/vídeos ficam em pasta temporária com nome opaco e o botão de **apagar tudo agora**.

> **Narração:**  
> *"As outras duas abas de Funções Extras são **Imagens IA** e **Vídeo & Modelos**. Eu tirei a geração de imagem da tela principal e deixei tanto imagem quanto vídeo com um chat do lado — assim, se eu quiser mudar só a luz ou um detalhe da cena, eu converso direto ali sem recomeçar do zero.  
> Aqui deu bastante trabalho fazer o **Flux 12B** rodar numa RTX 2050 de 4 gigas: no padrão ele travava tentando jogar tudo na GPU. Configurando o Forge para rodar em etapas — texto primeiro, o modelo principal dividido camada por camada entre GPU e RAM, e o VAE final na CPU — ele gera a imagem certinha em cerca de um minuto.  
> E tanto no chat quanto aqui nas mídias existe o **Modo Anônimo (`Ctrl+Shift+N`)**: nada vai para o histórico nem para o Obsidian, e qualquer imagem ou vídeo anônimo fica numa pasta temporária com nome genérico e é apagado automaticamente ao fechar o Ratel."*

---

### Bloco 09 – Cyber Lab (Sentinel Deck) (`07:35 - 08:25`)

* **O que mostrar na tela:**
  - `07:35 - 07:50`: Duplo clique no mascote → seleciona **Cyber Lab** → deixa rodar a **animação da caveira feita de 0s e 1s** (`clip_04_cyber_lab_tour.mp4`).
  - `07:50 - 08:15`: Mostra o **Sentinel Deck** (`11_cyber_lab_chat_isolado.png`): troca rapidamente os **3 cenários exclusivos** (*Circuitos Hex*, *Grade 3D*, *Radar Matrix*), mostra o modelo **`deephat:7b`** ativo, abre a aba **📚 Dataset & Híbrido** (`11b_cyber_lab_dataset_hibrido.png`) e passa rapidamente pela aba **🧩 Funções Cyber**.
  - `08:15 - 08:25`: Clica em **← Sair** mostrando a **animação reversa** da caveira voltando para o Ratel.

> **Narração:**  
> *"O terceiro ambiente é o **Cyber Lab**, com visual próprio em roxo e verde, três cenários exclusivos e essa transição da caveira binária na entrada e na saída.  
> A regra principal dele é isolamento total: o que eu faço aqui não mistura com o chat normal nem com o Obsidian. Ele usa um modelo separado — o **DeepHat 7B**, que eu verifiquei por SHA-256 antes de usar — combinado com um **Dataset Híbrido em RAG**, onde eu consigo carregar um documento com 1.000 exemplos de regras de segurança que só são lidos enquanto eu estiver aqui dentro, além de uma aba dedicada para futuras ferramentas de cibersegurança."*

---

### Bloco 10 – Celulares Android (`Ratel Node 2.0`) e Encerramento (`08:25 - 09:15`)

* **O que mostrar na tela:**
  - `08:25 - 08:50`: Abre o gerenciador de **Celulares USB / LAN** no Ratel mostrando a detecção via ADB, o botão de instalar o APK **`Ratel Node 2.0`**, o script pronto de Termux para Wi-Fi e a divisão de papéis (**Celular 1 = Nó Auxiliar de IA**, **Celular 2 = Monitor Mobile**). Se puder, mostra 5–10 segundos de foto/vídeo real do celular rodando o Monitor de RAM/GPU ao lado do notebook.
  - `08:50 - 09:15`: Fecha com um corte limpo para **fundo escuro só com a logo oficial do Ratel** (`01_logo_oficial_ratel.png`) e o texto discreto `Ratel v2.0 · github.com/Kaique-Sachelli/Ratel`.

> **Narração:**  
> *"Para fechar a parte multiplataforma, eu aproveitei dois celulares Android parados aqui em casa para aliviar os 8 gigas de RAM do notebook. Fiz um app nativo chamado **Ratel Node 2.0** em APK: o Ratel detecta os aparelhos pelo cabo USB via ADB — ou pela rede Wi-Fi —, instala o app e monta o túnel sozinho. Um celular entra como **nó auxiliar de IA** e o outro fica como um **monitor de telemetria ao vivo**, mostrando RAM, GPU e um botão para limpar a memória do PC direto na tela do celular.  
> Esse é o estado atual do Ratel v2: tudo rodando local, testado com quase 180 testes automatizados e adaptado para funcionar na vida real num notebook comum. Valeu por acompanhar — se quiserem ver alguma tela em detalhe, é só falar!"*

---

## Notas Práticas para Gravação / Apresentação
- **Quer uma versão mais curta (~5 min)?** Mostre os blocos **01, 02, 04, 06, 08, 09 e 10** e cite rapidamente o Curador Obsidian e as abas de Conversor/Planilhas/Hash dentro do Bloco 07.
- **Para gravar sem engasgar o FPS:** deixe o Ratel em `⚡ Equilibrado` ou `🚀 Turbo` na ilha superior enquanto grava em 1080p.
- **Abertura e encerramento:** usar só a logo (`01_logo_oficial_ratel.png`) em fundo escuro por 5–8 segundos deixa o início e o final bem limpos.
