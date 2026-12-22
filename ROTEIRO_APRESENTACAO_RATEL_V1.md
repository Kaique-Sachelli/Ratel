# Roteiro de Apresentação – Ratel v1.0

**Duração aproximada:** 4 a 5 minutos  
**Estilo:** Apresentação real, direta e natural (sem tom de comercial), mostrando o software funcionando na prática e explicando as decisões técnicas.

---

## Resumo dos Blocos

| Bloco | Tempo | O que aparece na tela | Assunto |
| :--- | :--- | :--- | :--- |
| **01** | `00:00 - 00:35` | Só a logo do Ratel → tela inicial vazia | Por que o projeto começou |
| **02** | `00:35 - 01:20` | Chat principal respondendo localmente | Motor local (Ollama / CUDA) e modo Pensar |
| **03** | `01:20 - 02:10` | Tela de Memórias + janela do Obsidian aberta ao lado | Memória local e sincronização com Obsidian |
| **04** | `02:10 - 03:00` | Chat + pasta de teste + pop-up de confirmação | Agente de Arquivos com confirmação e backup |
| **05** | `03:00 - 03:50` | Duplo clique no mascote → Modo Dark → Central do Agente | Modo Dark e missões com checkpoint |
| **06** | `03:50 - 04:25` | Modal Ferramentas (`Ctrl+K`) + geração de imagem local | Permissões, desfazer e imagem via Forge |
| **07** | `04:25 - 04:50` | Tela inicial novamente → fecha só na logo do Ratel | Fechamento simples e gancho da evolução |

---

## Roteiro Cena a Cena

---

### Bloco 01 – Abertura (`00:00 - 00:35`)

* **O que mostrar na tela:**
  - `00:00 - 00:10`: Fundo escuro limpo com **apenas a logo do Ratel** centralizada (`kit-video-ratel/fotos/01_logo_oficial_ratel.png`). Sem texto sobrando, só o nome "Ratel v1.0" discreto embaixo.
  - `00:10 - 00:35`: Corte seco para a **tela inicial limpa da v1** (fundo carvão ou bege claro, mascote no centro com *"Por onde começamos?"*, barra lateral fechada — pode usar a tela do protótipo `ratel.html` ou o chat limpo).
* **Som:** Música bem baixa de fundo (ou sem música, só sua voz limpa se for apresentação para banca).

> **Narração:**  
> *"Opa, pessoal. Esse aqui é o Ratel, na primeira versão dele. A ideia do projeto começou de um incômodo bem simples: eu usava várias IAs diferentes no dia a dia — chat para tirar dúvida, terminal para mexer em código, bloco de notas para guardar coisa importante — e quase tudo dependia de nuvem, limite de uso ou ficar copiando e colando contexto de um lugar para o outro.  
> Então eu decidi juntar isso num app desktop próprio, rodando direto na minha máquina."*

---

### Bloco 02 – Chat Local e Velocidade (`00:35 - 01:20`)

* **O que mostrar na tela:**
  - `00:35 - 00:55`: Mouse clica na caixa de texto, digita uma pergunta prática (ex.: *"Me explica a diferença entre processo principal e renderer no Electron"*). Mostra a resposta chegando palavra por palavra em tempo real.
  - `00:55 - 01:10`: Clica no seletor de modelo embaixo do campo de texto (mostrando o `qwen3.5:4b` rodando localmente na GPU) e liga o botão **Pensar** para mostrar o bloco de raciocínio abrindo antes da resposta final.
  - `01:10 - 01:20`: Abre a barra lateral por 3 segundos mostrando conversas organizadas por projeto, busca e troca de tema claro/escuro.

> **Narração:**  
> *"A base da v1 é esse app em Electron feito em HTML, CSS e JavaScript puro, sem framework pesado, justamente para abrir rápido e não comer memória à toa.  
> Aqui ele conversa direto com o Ollama e com o motor local em CUDA na placa de vídeo — ou seja, responde sem internet e sem custo por token. Dá para trocar de modelo aqui embaixo, ativar o modo Pensar quando a pergunta pede mais raciocínio, organizar conversas por projeto e também anexar PDF, Word, planilha ou imagem para ele ler localmente."*

---

### Bloco 03 – Memória e Sincronização com o Obsidian (`01:20 - 02:10`)

* **O que mostrar na tela:**
  - `01:20 - 01:40`: Clica em **Memórias** na barra lateral. Mostra os cartões salvos com a data e a conversa de origem.
  - `01:40 - 02:10`: Divide a tela (metade Ratel, metade **Obsidian** aberto na pasta do cofre). Mostra que cada memória do Ratel existe de verdade como arquivo `.md` ali dentro, com o botão de sincronizar e a opção de editar ou apagar sem quebrar nada.

> **Narração:**  
> *"Uma coisa que sempre me incomodou em chat de IA é que você abre uma conversa nova e ela esquece tudo. Na v1, eu criei um sistema de memória local que guarda resumos do que a gente conversou em JSON e sincroniza nos dois sentidos com um cofre do Obsidian.  
> Se eu edito uma nota lá no Obsidian, o Ratel puxa a alteração; se eu apago uma memória aqui no Ratel, ele manda a nota para a Lixeira do Windows e registra para não reimportar de novo. E se eu não quiser memória em uma conversa específica, tem a chave para desativar só nela."*

---

### Bloco 04 – Agente Local de Arquivos (`02:10 - 03:00`)

* **O que mostrar na tela:**
  - `02:10 - 02:25`: Clica em **Pasta do agente** e seleciona uma pasta de teste com 3 ou 4 arquivos simples.
  - `02:25 - 02:45`: Pede no chat: *"Cria uma pasta Textos e move o arquivo notas.txt para dentro dela"*. Mostra o **pop-up nativo de confirmação** aparecendo na tela antes de o arquivo ser movido.
  - `02:45 - 03:00`: Clica em **Confirmar** e mostra a pasta no Windows Explorer atualizada.

> **Narração:**  
> *"Depois do chat e da memória, eu queria que ele realmente ajudasse a mexer em arquivo no PC — mas sem sair apagando ou alterando coisa sozinho.  
> No modo Agente de Arquivos, você escolhe exatamente qual pasta ele pode enxergar. Ele não consegue sair dessa pasta, bloqueia atalho e junção, e antes de criar, editar, mover ou mandar qualquer coisa para a Lixeira, aparece essa confirmação na tela. Quando ele edita um texto, ainda guarda uma cópia do arquivo original em backup antes de mexer."*

---

### Bloco 05 – Modo Dark e Central do Agente (`03:00 - 03:50`)

* **O que mostrar na tela:**
  - `03:00 - 03:18`: Volta para a tela inicial e foca no mascote no centro. Dá **dois cliques rápidos no mascote** → deixa rodar a animação vermelha/preta de transição para o **Modo Dark**.
  - `03:18 - 03:50`: Abre a **Central do Agente** pela barra lateral. Mostra uma missão configurada, a aba de resultados/oportunidades com os status (*Analisar*, *Candidatar*, *Concluído*) e o botão **Pausar / Retomar**.

> **Narração:**  
> *"Para não poluir a tela normal de uso diário, as funções mais pesadas ficaram escondidas atrás do Modo Dark — é só dar dois cliques no mascote que dispara essa transição e muda a interface.  
> Dentro do Modo Dark libera a Central do Agente, que serve para rodar missões de pesquisa em etapas, salvar o que encontrou sem duplicar link e avaliar as oportunidades usando a IA local. Se eu pausar ou fechar o aplicativo, ele salva um checkpoint e depois eu consigo retomar do ponto onde parou."*

---

### Bloco 06 – Ferramentas (`Ctrl+K`) e Imagem Local (`03:50 - 04:25`)

* **O que mostrar na tela:**
  - `03:50 - 04:08`: Aperta **`Ctrl+K`** abrindo **Ferramentas do Ratel**. Passa rapidamente pelas abas: **Alterações** (onde dá para comparar e desfazer), **Permissões** por pasta, **Busca geral** e **Diagnóstico** (mostrando Ollama, Forge, RAM e GPU).
  - `04:08 - 04:25`: Mostra o modo **Imagem** gerando uma imagem simples via **Stable Diffusion Forge** local (ou mostra o resultado pronto salvo em disco para não travar o ritmo do vídeo).

> **Narração:**  
> *"Apertando Ctrl+K abre o painel de Ferramentas, onde eu centralizei o controle de permissões por pasta, o histórico para desfazer alterações do agente, busca geral nas conversas e um diagnóstico rápido de RAM, GPU e conexão com o Ollama e o Forge.  
> E aqui na v1 já entrou também a primeira integração com o Stable Diffusion Forge para gerar imagens localmente, com o Qwen ajudando a melhorar o prompt antes de mandar para a placa de vídeo."*

---

### Bloco 07 – Encerramento (`04:25 - 04:50`)

* **O que mostrar na tela:**
  - `04:25 - 04:40`: Tela limpa do Ratel v1 fechando suavemente para **fundo escuro só com a logo do Ratel** no centro.
  - `04:40 - 04:50`: Texto discreto abaixo da logo: `github.com/Kaique-Sachelli/Ratel`.

> **Narração:**  
> *"Essa foi a primeira versão do Ratel: uma base enxuta, toda local, testada com mais de 80 testes automatizados e já bem útil no dia a dia.  
> Só que usando ela de verdade no meu notebook — que tem 8 gigas de RAM e uma RTX 2050 de 4 gigas — começaram a aparecer vários gargalos e ideias novas. E foi exatamente daí que saiu o Ratel v2."*

---

## Notas Práticas para Gravar ou Apresentar
- **Se for vídeo curto:** faça o corte da geração de imagem já pronta (mostre o pedido → corte rápido para a imagem final) para não deixar 30 segundos de barra carregando.
- **Se for apresentação ao vivo para banca:** deixe o Ollama e o Obsidian já abertos antes de começar, e tenha uma pasta `C:\TesteRatel` preparada com 2 arquivos de texto de exemplo para demonstrar o Agente de Arquivos sem risco.
