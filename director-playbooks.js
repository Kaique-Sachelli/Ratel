/**
 * Ratel V3.2 — Biblioteca de 50 Playbooks Técnicos (7 Setores · 12 Especialistas)
 *
 * Cada habilidade é um playbook metodológico fundamentado em frameworks reais de mercado
 * (JTBD, PAS, Hook-Retain-Reward, Meta Andromeda 3-2-2, Core Web Vitals LCP/INP/CLS,
 * GA4+CAPI, BANT+, SPIN, SPICED, Value-Based Pricing, MAP, TTFV e Unit Economics).
 *
 * UMD: carregado tanto no Electron Main (injeção de prompt) quanto no Renderer (visualização/edição).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RatelDirectorPlaybooks = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const PLAYBOOKS = Object.freeze([
    // ==================== 1. ESTRATEGISTA (PESQUISA · 4) ====================
    {
      id: 'sk_01',
      specialistId: 'estrategista',
      sectorId: 'pesquisa',
      name: 'Mapeamento de ICP e 4 Forças (JTBD)',
      framework: 'Jobs-to-be-Done (4 Forças de Progresso)',
      objective: 'Identificar o cliente ideal real e os gatilhos de troca (Switch Triggers) que fazem um decisor contratar.',
      steps: [
        'Definir o segmento prioritário (porte, ticket, decisor e urgência) em vez de demografia genérica.',
        'Mapear as 4 forças JTBD: Push (dor atual), Pull (resultado desejado), Hábito (status quo) e Ansiedade (medo de mudar).',
        'Listar 3 gatilhos reais de troca (Switch Triggers) que disparam busca ativa por solução.',
        'Cruzar a dor principal com a Oferta ativa do núcleo da empresa.'
      ],
      outputFormat: 'Tabela ICP + Matriz das 4 Forças JTBD + 3 mensagens-chave por perfil de decisor.',
      checklist: ['Dores específicas e mensuráveis', 'Ansiedades/objeções mapeadas', 'Alinhado à Oferta e Regras do núcleo']
    },
    {
      id: 'sk_02',
      specialistId: 'estrategista',
      sectorId: 'pesquisa',
      name: 'Radar de Tendências e Demanda do Nicho',
      framework: 'Demand Capture × Demand Creation',
      objective: 'Separar temas com busca imediata de pautas de geração de consciência para a semana.',
      steps: [
        'Listar dores emergentes, mudanças tecnológicas/regulatórias e dúvidas recorrentes do público.',
        'Classificar cada tema em Captura de Demanda (quem já quer comprar) ou Criação de Demanda (quem ainda não percebeu a perda).',
        'Priorizar por impacto comercial × facilidade de execução no ciclo semanal.'
      ],
      outputFormat: 'Lista priorizada com 6 temas (3 captura + 3 criação), ângulo central e formato recomendado.',
      checklist: ['Cada tema liga diretamente à Oferta', 'Sem modismos desconectados do cliente ideal', 'Pronto para pautar Conteúdo']
    },
    {
      id: 'sk_03',
      specialistId: 'estrategista',
      sectorId: 'pesquisa',
      name: 'Arquitetura de Pilares Editoriais',
      framework: 'Regra 40/30/20/10 (Autoridade, Dor, Prova, Oferta)',
      objective: 'Estruturar pilares editoriais equilibrados para construir autoridade sem virar panfleto nem entretenimento vazio.',
      steps: [
        'Definir 4 pilares fixos conectados à oferta (Autoridade técnica, Dor/Diagnóstico, Bastidores/Prova, Oferta direta).',
        'Distribuir a proporção semanal garantindo consistência de posicionamento.',
        'Vincular cada pilar a um CTA coerente (salvar, comentar, DM ou diagnóstico).'
      ],
      outputFormat: 'Mapa de 4 Pilares Editoriais com proporção, 3 ideias por pilar e CTA correspondente.',
      checklist: ['Equilíbrio entre educação e venda', 'Tom fiel à Voz do núcleo', 'Reaproveita Templates Vencedores se existirem']
    },
    {
      id: 'sk_04',
      specialistId: 'estrategista',
      sectorId: 'pesquisa',
      name: 'Definição de Ângulo e Proposta de Valor',
      framework: 'Value Proposition Canvas + Diferenciação',
      objective: 'Criar uma proposta de valor clara em uma frase que diferencie a empresa dos concorrentes comuns.',
      steps: [
        'Identificar o mecanismo único da entrega (o "como" que gera confiança sem promessas milagrosas).',
        'Redigir a tese central: [Para quem] + [Problema caro] + [Mecanismo único] + [Resultado concreto].',
        'Gerar 3 ângulos distintos para teste: Econômico (ROI), Velocidade (tempo) e Segurança (risco).'
      ],
      outputFormat: 'Declaração de Proposta de Valor + 3 ângulos de ataque prontos para Copy e Tráfego.',
      checklist: ['Zero promessas milagrosas/proibidas', 'Diferencial verificável na prática', 'Fácil de repetir em 10 segundos']
    },

    // ==================== 2. ESPIÃO (PESQUISA · 4) ====================
    {
      id: 'sk_05',
      specialistId: 'espiao',
      sectorId: 'pesquisa',
      name: 'Auditoria de Anúncios Concorrentes',
      framework: 'Ad Library Teardown (Hook · Oferta · CTA)',
      objective: 'Desconstruir criativos ativos do mercado para identificar padrões vencedores e saturação.',
      steps: [
        'Separar os padrões de anúncios típicos do nicho por formato (estático, carrossel, vídeo/UGC).',
        'Avaliar Hook inicial, promessa principal, prova social usada e destino (WhatsApp, formulário ou LP).',
        'Apontar o que está saturado (clichês que todos repetem) vs. o que abre brecha para diferenciação.'
      ],
      outputFormat: 'Tabela comparativa de 4 padrões concorrentes + 3 contra-ângulos originais para testar.',
      checklist: ['Foco em diferenciação (nunca plágio)', 'Clichês do nicho explicitados', 'Gera insumos práticos para o Copywriter']
    },
    {
      id: 'sk_06',
      specialistId: 'espiao',
      sectorId: 'pesquisa',
      name: 'Análise de Promessas e Preços Rivais',
      framework: 'Benchmark Competitivo de Oferta & Ancoragem',
      objective: 'Mapear modelos de cobrança, entregáveis e garantias praticados no mercado para posicionar a oferta.',
      steps: [
        'Classificar concorrentes em 3 faixas: Commodity (barato/genérico), Intermediário e Premium/Consultivo.',
        'Mapear o que entregam, onde deixam o cliente na mão e como estruturam o preço.',
        'Definir argumentos objetivos para justificar o posicionamento da empresa sem entrar em guerra de preço.'
      ],
      outputFormat: 'Matriz 3 faixas de mercado + 5 diferenciais competitivos objetivos para o Comercial.',
      checklist: ['Sem falar mal de marcas específicas', 'Argumentos ancorados em valor real', 'Útil para quebra de objeção de preço']
    },
    {
      id: 'sk_07',
      specialistId: 'espiao',
      sectorId: 'pesquisa',
      name: 'Mapeamento de Brechas de Mercado',
      framework: 'Voice-of-Customer Mining (Reclamações → Oportunidades)',
      objective: 'Transformar frustrações comuns dos clientes com fornecedores atuais em pontos fortes da sua oferta.',
      steps: [
        'Listar as 5 reclamações mais comuns de clientes desse nicho (prazo, suporte sumido, entrega genérica, sem retorno).',
        'Converter cada reclamação em um compromisso concreto de entrega da sua empresa.',
        'Criar 1 argumento de venda e 1 ideia de conteúdo para cada brecha.'
      ],
      outputFormat: 'Tabela: Dor com concorrente → Nosso padrão → Gancho de conteúdo/venda.',
      checklist: ['Compromissos realistas que o Time consegue cumprir', 'Linguagem real do cliente', 'Conecta Pesquisa com Conteúdo']
    },
    {
      id: 'sk_08',
      specialistId: 'espiao',
      sectorId: 'pesquisa',
      name: 'Engenharia Reversa de Conteúdos Virais',
      framework: 'Anatomia de Retenção (Estrutura > Tema)',
      objective: 'Extrair a estrutura narrativa de posts/vídeos de alto engajamento para adaptar ao seu nicho.',
      steps: [
        'Quebrar a estrutura em 4 blocos: Quebra de padrão (0–3s), Tensão/Contexto, Virada prática e Fechamento.',
        'Identificar por que o público salva ou compartilha aquele formato (utilidade, identificação ou prova).',
        'Criar um molde reutilizável adaptado à Voz e Oferta da empresa.'
      ],
      outputFormat: 'Molde estrutural passo a passo + 2 exemplos aplicados ao nicho da empresa.',
      checklist: ['Adapta estrutura e não copia texto', 'Foco em salvamentos/compartilhamentos qualificados', 'Pronto para virar Template']
    },

    // ==================== 3. COPYWRITER (CONTEÚDO · 5) ====================
    {
      id: 'sk_09',
      specialistId: 'copywriter',
      sectorId: 'conteudo',
      name: 'Ganchos de 3 Segundos (Hooks)',
      framework: 'Regra dos 4Us + Quebra de Padrão (40–125 chars)',
      objective: 'Criar aberturas impossíveis de ignorar nos primeiros 125 caracteres antes do corte "Ver mais".',
      steps: [
        'Escolher 1 dor aguda ou crença contraintuitiva do cliente ideal.',
        'Escrever 6 variações de gancho usando ângulos: Contrariano, Número concreto, Erro caro, Bastidor real, Pergunta direta e Antes/Depois.',
        'Cortar adjetivos vazios garantindo impacto total em até 125 caracteres.'
      ],
      outputFormat: 'Lista numerada com 6 ganchos rotulados por ângulo + recomendação dos 2 mais fortes.',
      checklist: ['Cabe antes do "Ver mais" (≤125 chars)', 'Zero clichê publicitário forçado', 'Fiel à Voz do núcleo']
    },
    {
      id: 'sk_10',
      specialistId: 'copywriter',
      sectorId: 'conteudo',
      name: 'Copy para Anúncios Meta e Google',
      framework: 'Hook–Retain–Reward + PAS (Creative-as-Targeting)',
      objective: 'Redigir anúncios que filtram o público certo já no texto, sem depender de micro-segmentação.',
      steps: [
        'Abrir com Hook que chame exatamente o decisor certo (qualificação na primeira linha).',
        'Agitar o custo oculto do problema (Retain / PAS) com exemplo concreto.',
        'Apresentar a solução/mecanismo (Reward) e fechar com CTA de baixo atrito compatível com o ticket.'
      ],
      outputFormat: '3 variações de anúncio (Ângulo Dor Financeira, Velocidade e Segurança) com Texto Principal, Headline e CTA.',
      checklist: ['Texto principal forte nas 2 primeiras linhas', 'Headline curta (≤40 chars)', 'Sem promessas proibidas pelas políticas de Ads']
    },
    {
      id: 'sk_11',
      specialistId: 'copywriter',
      sectorId: 'conteudo',
      name: 'Legendas de Alta Retenção',
      framework: 'PAS Conversacional + Escaneabilidade Mobile',
      objective: 'Escrever legendas naturais que aprofundam o post e estimulam comentário, salvamento ou clique na bio/DM.',
      steps: [
        'Criar primeira linha complementar (não repetitiva) à capa do post.',
        'Desenvolver em parágrafos curtos (1–2 frases) com ritmo humano e exemplo prático.',
        'Encerrar com 1 único CTA claro (evitar pedir 3 ações diferentes ao mesmo tempo).'
      ],
      outputFormat: '2 opções de legenda (Curta direta + Média aprofundada) com CTA único.',
      checklist: ['Parágrafos curtos para celular', 'Apenas 1 CTA claro', 'Tom humano sem parecer texto de robô']
    },
    {
      id: 'sk_12',
      specialistId: 'copywriter',
      sectorId: 'conteudo',
      name: 'Headlines e Seções de Landing Page',
      framework: 'StoryBrand + Acima da Dobra (Above-the-Fold Clarity)',
      objective: 'Escrever a copy completa de uma página de conversão clara em menos de 5 segundos de leitura.',
      steps: [
        'Estruturar Dobra 1 (Hero): Promessa clara + Subheadline explicando como funciona + CTA principal + micro-prova.',
        'Estruturar Problema → Mecanismo em 3 passos → Benefícios concretos → Prova/Portfólio → FAQ de objeções → CTA final.',
        'Revisar cada bloco eliminando jargões que o cliente final não entende.'
      ],
      outputFormat: 'Wireframe textual seção por seção pronto para o Cara do TI / App Builder Live.',
      checklist: ['Visitante entende a oferta em 5s', 'Objeções respondidas no FAQ', 'CTA consistente em toda a página']
    },
    {
      id: 'sk_13',
      specialistId: 'copywriter',
      sectorId: 'conteudo',
      name: 'Reescrita no Tom de Voz da Marca',
      framework: 'Brand Voice Calibration & Anti-AI Polish',
      objective: 'Lapidar rascunhos técnicos ou genéricos para soar exatamente como a marca fala na vida real.',
      steps: [
        'Remover clichês artificiais ("no mundo dinâmico de hoje", "revolucione", "ecossistema inovador").',
        'Aplicar ritmo, vocabulário e regras definidas no Núcleo da empresa.',
        'Reduzir palavras em ~20–30% aumentando clareza e especificidade.'
      ],
      outputFormat: 'Texto lapidado final + lista breve dos ajustes aplicados.',
      checklist: ['Zero clichês genéricos de IA', 'Respeita 100% as Regras do núcleo', 'Leitura natural em voz alta']
    },

    // ==================== 4. CARROSSEL (CONTEÚDO · 4) ====================
    {
      id: 'sk_14',
      specialistId: 'carrossel',
      sectorId: 'conteudo',
      name: 'Carrossel 4 Páginas (Padrão Estúdio IA)',
      framework: 'Arco Enxuto: Gancho → Problema → Virada → Ação',
      objective: 'Criar carrosséis ultraclaros de 4 páginas prontos para o Estúdio IA do Ratel.',
      steps: [
        'Página 1 (Capa): título forte em até 7 palavras + subtítulo curto de tensão.',
        'Página 2 (Diagnóstico): mostrar o erro ou gargalo real com 2–3 pontos objetivos.',
        'Página 3 (Solução/Método): apresentar o caminho prático e visual.',
        'Página 4 (Fechamento/CTA): resumo de valor + chamada limpa para ação.'
      ],
      outputFormat: '4 cards estruturados com: Título, Texto curto, Elemento visual sugerido e Legenda.',
      checklist: ['Máximo 25–35 palavras por slide', 'Fluxo lógico entre páginas', 'Pronto para colar no Estúdio IA']
    },
    {
      id: 'sk_15',
      specialistId: 'carrossel',
      sectorId: 'conteudo',
      name: 'Capa de Alto Contraste e Curiosidade',
      framework: 'Open Loop + Hierarquia Tipográfica (3 níveis)',
      objective: 'Criar capas que geram o primeiro arraste (swipe) sem clickbait enganoso.',
      steps: [
        'Definir 1 ideia visual central limpa (sem poluir com 5 elementos).',
        'Escrever 4 opções de título de capa com 1 palavra-chave em destaque de cor.',
        'Garantir um "open loop" honesto que motive passar para o slide 2.'
      ],
      outputFormat: '4 opções de capa com Título, Palavra destaque, Subtítulo e Direção visual.',
      checklist: ['Legível em tela pequena de celular', 'Promessa cumprida nos slides internos', 'Identidade visual consistente']
    },
    {
      id: 'sk_16',
      specialistId: 'carrossel',
      sectorId: 'conteudo',
      name: 'Storytelling Visual Slide a Slide (6–8 Slides)',
      framework: 'Micro-Cliffhangers (Ponte entre Slides)',
      objective: 'Manter taxa de conclusão alta em carrosséis aprofundados usando ganchos de transição.',
      steps: [
        'Mapear 1 única ideia por slide para nunca sobrecarregar a leitura.',
        'Inserir micro-ganchos no rodapé/final de cada slide puxando o próximo.',
        'Incluir 1 slide de exemplo real/comparativo ("Jeito comum × Jeito certo").'
      ],
      outputFormat: 'Roteiro numerado de 6 a 8 slides com texto + sugestão visual + legenda.',
      checklist: ['1 ideia central por slide', 'Inclui comparativo visual ou exemplo real', 'CTA alinhado ao objetivo']
    },
    {
      id: 'sk_17',
      specialistId: 'carrossel',
      sectorId: 'conteudo',
      name: 'Briefing de Layout, Grid e Tipografia',
      framework: 'Design System Editorial (Contraste + Respiro)',
      objective: 'Padronizar margens, fontes, cores e composição para manter consistência com o portfólio do Drive.',
      steps: [
        'Definir paleta principal (fundo, texto, cor de destaque) e proporção 4:5 (1080×1350).',
        'Especificar hierarquia de fontes (título, corpo, selo mono) e áreas seguras.',
        'Indicar referências visuais e o que evitar para não quebrar a identidade da marca.'
      ],
      outputFormat: 'Guia de briefing visual pronto para designer, Canva/Figma ou geração IA.',
      checklist: ['Proporção 1080×1350 (4:5)', 'Respiro visual garantido', 'Alinhado ao estilo do Drive da empresa']
    },

    // ==================== 5. MOTION & EDITOR (CONTEÚDO · 5) ====================
    {
      id: 'sk_18',
      specialistId: 'motion_editor',
      sectorId: 'conteudo',
      name: 'Roteiro Cena a Cena para Reels/Shorts',
      framework: 'Retention Scripting (0–3s Hook · Pacing · Payoff)',
      objective: 'Criar roteiros curtos (30–60s) com ritmo dinâmico e fala natural de quem domina o assunto.',
      steps: [
        '0–3s: gancho visual + fala direta sem "oi pessoal, tudo bem".',
        '3–45s: blocos de 6–10s alternando tela/ação/câmera para segurar retenção.',
        '45–60s: entrega de valor claro + fechamento natural sem tom de comercial.'
      ],
      outputFormat: 'Tabela Tempo | O que aparece na tela | Texto na tela | Fala natural.',
      checklist: ['Sem introdução lenta', 'Mudança visual a cada 4–8s', 'Fala natural para ler sem travar']
    },
    {
      id: 'sk_19',
      specialistId: 'motion_editor',
      sectorId: 'conteudo',
      name: 'Direção de Arte e Cartaz Visual',
      framework: 'Ponto Focal Único + Regra dos Terços',
      objective: 'Dirigir peças estáticas de alto impacto (anúncios, banners, cartazes) com leitura em 2 segundos.',
      steps: [
        'Definir 1 único ponto focal dominante e fundo limpo com contraste alto.',
        'Alinhar texto máximo de 3 blocos: Headline, Subtítulo curto e Selo/CTA.',
        'Especificar iluminação, enquadramento e atmosfera visual coerente com a marca.'
      ],
      outputFormat: 'Spec de direção de arte (Composição, Paleta, Iluminação, Textos e Hierarquia).',
      checklist: ['Leitura completa em ≤2 segundos', 'Contraste alto no celular', 'Coerente com a marca']
    },
    {
      id: 'sk_20',
      specialistId: 'motion_editor',
      sectorId: 'conteudo',
      name: 'Guia de Cortes, B-Roll e Legendas Dinâmicas',
      framework: 'Pattern Interrupt Editing (Ritmo & Clareza)',
      objective: 'Transformar gravações simples em vídeos profissionais com cortes secos, B-roll útil e legendas limpas.',
      steps: [
        'Marcar cortes de respiração/silêncios mortos e pontos de zoom suave (105–112%).',
        'Indicar exatamente onde entram telas gravadas, prints ou B-rolls de apoio.',
        'Definir estilo de legenda (posição segura longe dos botões do Reels, palavras destacadas).'
      ],
      outputFormat: 'Decupagem de edição com marcações de corte, B-roll, SFX sutis e legenda.',
      checklist: ['Respeita zona segura do Reels/Shorts', 'SFX discretos sem exagerar', 'Ritmo fluido']
    },
    {
      id: 'sk_21',
      specialistId: 'motion_editor',
      sectorId: 'conteudo',
      name: 'Prompts Visuais para Imagens & Vídeos IA',
      framework: 'Prompt Cinematográfico (Sujeito · Luz · Lente · Estilo)',
      objective: 'Gerar prompts prontos em inglês otimizados para Flux 12B / Stable Diffusion Forge e geração de vídeo.',
      steps: [
        'Definir sujeito principal e ação no início do prompt (maior peso no Flux).',
        'Especificar composição, iluminação (rim light, softbox, volumetric), materiais e paleta exata.',
        'Indicar resolução recomendada (ex.: 512×512 ou 512×768 no Forge) e evitar keyword spam.'
      ],
      outputFormat: '3 prompts em inglês prontos para copiar na aba Imagens IA / Vídeos IA + parâmetros ideais.',
      checklist: ['Compatível com Flux (sem prompt negativo pesado)', 'Paleta fiel à marca', 'Pronto para colar no Ratel']
    },
    {
      id: 'sk_22',
      specialistId: 'motion_editor',
      sectorId: 'conteudo',
      name: 'Conceito de Thumbnail de Alto Clique',
      framework: 'Teste do Polegar (Curiosidade + Contraste + 3 Palavras)',
      objective: 'Desenhar thumbnails que se destacam no feed mantendo credibilidade técnica.',
      steps: [
        'Complementar o título do vídeo em vez de repetir a mesma frase.',
        'Limitar o texto da thumb a 2–4 palavras grandes com 1 palavra em cor de destaque.',
        'Definir composição de 2 elementos principais (ex.: tela/resultado + rosto/logo) com fundo limpo.'
      ],
      outputFormat: '3 conceitos de thumbnail com Texto, Composição, Fonte sugerida e Paleta.',
      checklist: ['Legível em miniatura de celular', 'Máximo 4 palavras', 'Complementa o título sem clickbait falso']
    },

    // ==================== 6. SOCIAL MEDIA (DIVULGAÇÃO · 4) ====================
    {
      id: 'sk_23',
      specialistId: 'social_media',
      sectorId: 'divulgacao',
      name: 'Calendário Semanal Enxuto e Sustentável',
      framework: 'Cadência Realista para Operação Enxuta',
      objective: 'Organizar uma semana inteira de postagens que 1 pessoa consiga executar sem quebrar a consistência.',
      steps: [
        'Distribuir 3 a 5 peças semanais alternando formatos (Reels, Carrossel, Estático/Bastidor).',
        'Vincular cada dia a um pilar editorial e a um objetivo (alcance, autoridade ou conversão).',
        'Definir tempo estimado de produção e ordem lógica de gravação em lote.'
      ],
      outputFormat: 'Tabela Semanal (Dia | Formato | Pilar | Tema | CTA | Objetivo).',
      checklist: ['Executável por operação solo/enxuta', 'Combina atração e oferta', 'Pronto para produzir em lote']
    },
    {
      id: 'sk_24',
      specialistId: 'social_media',
      sectorId: 'divulgacao',
      name: 'Sequência Estratégica de Stories',
      framework: 'Arco Diário (Bastidor → Contexto → Prova → Enquete/DM)',
      objective: 'Usar Stories para gerar conversas reais no Direct com interessados quentes.',
      steps: [
        'Story 1: bastidor real do trabalho ou pergunta de identificação rápida.',
        'Story 2–3: mini-explicação prática ou antes/depois de um projeto.',
        'Story 4: enquete simples ou caixa de resposta que abre conversa direta na DM.'
      ],
      outputFormat: 'Roteiro de 4 a 5 Stories com Visual, Texto curto e Interação (enquete/link/DM).',
      checklist: ['Parece humano e espontâneo', 'Incentiva resposta direta na DM', 'Zero parede de texto']
    },
    {
      id: 'sk_25',
      specialistId: 'social_media',
      sectorId: 'divulgacao',
      name: 'Multiplicação de Conteúdo Multicanal',
      framework: 'Content Atomization (1 Peça Pilar → 4 Canais)',
      objective: 'Extrair máximo alcance de uma única ideia distribuindo em Instagram, LinkedIn, YouTube Shorts e WhatsApp.',
      steps: [
        'Partir de 1 tema central forte (ex.: case real ou solução técnica).',
        'Adaptar a linguagem para: Reels/Shorts (dinâmico), Carrossel IG (visual), Post LinkedIn (editorial B2B) e Nota de Status/Lista.',
        'Manter a mesma tese central variando o gancho por plataforma.'
      ],
      outputFormat: 'Pacote multicanal com 4 adaptações prontas a partir de 1 ideia.',
      checklist: ['Cada canal respeita sua linguagem nativa', 'Economiza tempo de produção', 'CTA coerente']
    },
    {
      id: 'sk_26',
      specialistId: 'social_media',
      sectorId: 'divulgacao',
      name: 'Roteiro de Engajamento em DMs e Comentários',
      framework: 'Social Selling Conversacional (Sem Robô)',
      objective: 'Transformar comentários e interações em conversas naturais que levam ao setor de Interessados.',
      steps: [
        'Responder comentários relevantes com valor + pergunta aberta curta.',
        'Criar 3 modelos de abertura de DM para quem interagiu em enquetes/posts de oferta.',
        'Definir o momento exato de passar o contato para triagem/proposta sem forçar venda.'
      ],
      outputFormat: 'Kit de respostas para comentários + 3 scripts curtos de DM.',
      checklist: ['Mensagens curtas (≤3 linhas)', 'Tom humano e consultivo', 'Zero spam frio']
    },

    // ==================== 7. TRÁFEGO PAGO (DIVULGAÇÃO · 4) ====================
    {
      id: 'sk_27',
      specialistId: 'trafego',
      sectorId: 'divulgacao',
      name: 'Estrutura de Campanha Meta Ads Moderna',
      framework: 'Meta Andromeda / Consolidação CBO + Creative Diversity',
      objective: 'Montar campanhas enxutas sem fragmentar verba nem travar em "Aprendizado Limitado".',
      steps: [
        'Definir objetivo real (Leads/WhatsApp ou Conversão em LP) com estrutura consolidada (1 campanha teste + 1 escala).',
        'Usar público amplo/Advantage+ deixando o criativo qualificar o decisor.',
        'Aplicar nomenclatura padronizada de campanha/conjunto/anúncio + UTMs limpas.'
      ],
      outputFormat: 'Blueprint de campanha Meta Ads (Objetivo, Estrutura, Públicos, Nomenclatura e Orçamento).',
      checklist: ['Sem fragmentação excessiva de conjuntos', 'Criativos com ângulos distintos', 'UTMs e eventos mapeados']
    },
    {
      id: 'sk_28',
      specialistId: 'trafego',
      sectorId: 'divulgacao',
      name: 'Pesquisa de Palavras-Chave Google Ads',
      framework: 'Intenção Comercial Alta (STAG) + Lista de Negativas',
      objective: 'Capturar quem já está procurando o serviço no Google evitando cliques curiosos que queimam verba.',
      steps: [
        'Agrupar palavras-chave por intenção de compra (ex.: "criação de site profissional", "sistema sob medida") em grupos temáticos (STAG).',
        'Definir correspondência (Frase/Exata) adequada para verba enxuta.',
        'Criar lista obrigatória de palavras-chave negativas ("grátis", "curso", "vaga", "template grátis", "PDF").'
      ],
      outputFormat: 'Tabela de Grupos de Anúncios + Palavras-chave + Lista de 20+ Negativas + 3 anúncios RSA.',
      checklist: ['Foco em intenção de contratação', 'Lista robusta de negativas incluída', 'Alinhado à Landing Page']
    },
    {
      id: 'sk_29',
      specialistId: 'trafego',
      sectorId: 'divulgacao',
      name: 'Plano de Testes A/B de Criativos',
      framework: 'Método 3-2-2 (Ângulo · Gancho · Formato)',
      objective: 'Testar variáveis estruturais de alto impacto (não cor de botão) para encontrar criativos vencedores.',
      steps: [
        'Separar 15–20% da verba mensal para sandbox de testes estruturados.',
        'Combinar 3 ângulos JTBD distintos × 2 ganchos fortes × 2 formatos (estático vs. vídeo/carrossel).',
        'Definir hipótese clara e métrica primária de vitória (Thumbstop/CTR + CPQL).'
      ],
      outputFormat: 'Matriz de Teste 3-2-2 pronta para subir com nomenclatura rastreável.',
      checklist: ['Testa ângulos realmente diferentes', 'Hipótese documentada', 'Pronto para alimentar Templates Vencedores']
    },
    {
      id: 'sk_30',
      specialistId: 'trafego',
      sectorId: 'divulgacao',
      name: 'Alocação de Verba e Regras de Pausa/Escala',
      framework: 'Guardrails Estatísticos (Regra 3× CPA Alvo)',
      objective: 'Evitar desligar anúncios cedo demais por ansiedade ou deixar perdedores queimarem orçamento.',
      steps: [
        'Calcular CPA/CPL máximo aceitável com base no ticket médio e taxa de fechamento.',
        'Estabelecer regra objetiva de pausa (ex.: gastou 2–3× CPL alvo sem lead qualificado).',
        'Estabelecer regra de escala gradual (+20% a cada 3–4 dias estáveis ou duplicação para campanha de escala).'
      ],
      outputFormat: 'Tabela de Guardrails (Métrica | Meta | Ação de Pausa | Ação de Escala).',
      checklist: ['Decisões baseadas em dados e não achismo', 'Protege verba enxuta', 'Inclui critério de qualidade do lead (CPQL)']
    },

    // ==================== 8. CARA DO TI (DIVULGAÇÃO · 4) ====================
    {
      id: 'sk_31',
      specialistId: 'cara_ti',
      sectorId: 'divulgacao',
      name: 'Especificação de Landing Page (App Builder)',
      framework: 'CRO Architecture + Mobile-First Spec',
      objective: 'Traduzir a copy em uma especificação técnica limpa pronta para construir no App Builder Live do Ratel.',
      steps: [
        'Definir estrutura semântica de seções, componentes interativos e formulário com mínimo atrito.',
        'Garantir layout responsivo mobile-first (botão CTA sempre acessível, tipografia legível).',
        'Especificar estados de envio (loading, sucesso, redirecionamento WhatsApp/obrigado).'
      ],
      outputFormat: 'Spec técnica + prompt estruturado pronto para colar no App Builder Live.',
      checklist: ['Mobile-first', 'Formulário enxuto (3–4 campos)', 'Pronto para prototipar no App Builder']
    },
    {
      id: 'sk_32',
      specialistId: 'cara_ti',
      sectorId: 'divulgacao',
      name: 'Plano de UTMs, GA4, Pixel e Meta CAPI',
      framework: 'Server-Side Attribution + Taxonomia UTM Lowercase',
      objective: 'Garantir rastreamento confiável de cada lead sem perder atribuição por bloqueadores ou URLs bagunçadas.',
      steps: [
        'Padronizar UTMs 100% lowercase com hífen (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`).',
        'Mapear eventos de macro-conversão (`generate_lead`, `contact_whatsapp`) disparados apenas na confirmação real.',
        'Incluir checklist de deduplicação Pixel + CAPI via `event_id` e Consent Mode v2.'
      ],
      outputFormat: 'Tabela de Taxonomia UTM + Mapa de Eventos GA4/Meta CAPI.',
      checklist: ['100% lowercase sem acentos', 'Conversão só dispara em sucesso real', 'Preserva GCLID/FBCLID em redirecionamentos']
    },
    {
      id: 'sk_33',
      specialistId: 'cara_ti',
      sectorId: 'divulgacao',
      name: 'Automação de Captura e Roteamento de Leads',
      framework: 'Speed-to-Lead (< 5 min) + Webhook Pipeline',
      objective: 'Desenhar fluxo técnico simples para nenhum lead ficar sem resposta quando preencher um formulário.',
      steps: [
        'Mapear origem (LP, formulário Meta, WhatsApp) → destino único (planilha/CRM/notificação).',
        'Definir payload mínimo (nome, contato, empresa, UTMs, dor principal) e alerta instantâneo.',
        'Criar resposta automática educada confirmando recebimento enquanto o humano assume.'
      ],
      outputFormat: 'Diagrama textual do fluxo + lista de campos do webhook + mensagem automática inicial.',
      checklist: ['Zero perda de leads', 'UTMs gravadas junto ao contato', 'Simples de manter sem ferramentas caras']
    },
    {
      id: 'sk_34',
      specialistId: 'cara_ti',
      sectorId: 'divulgacao',
      name: 'Checklist Técnico de Velocidade e SEO',
      framework: 'Core Web Vitals (LCP < 2.5s · INP < 200ms · CLS < 0.1)',
      objective: 'Auditar performance e SEO técnico para páginas carregarem rápido no 4G e rankearem bem no Google.',
      steps: [
        'Validar LCP (preload da imagem hero, WebP/AVIF, cache), INP (JS enxuto <50ms/task) e CLS (width/height fixos).',
        'Conferir SEO on-page: title/meta description, H1 único, OpenGraph para WhatsApp/Instagram e Schema JSON-LD.',
        'Priorizar correções por impacto direto na conversão.'
      ],
      outputFormat: 'Checklist técnico categorizado (Performance CWV, SEO On-Page, Compartilhamento Social).',
      checklist: ['Metas reais: LCP <2.5s, INP <200ms, CLS <0.1', 'OpenGraph bonito ao colar no WhatsApp', 'Sem scripts pesados bloqueando render']
    },

    // ==================== 9. QUALIFICADOR (INTERESSADOS · 4) ====================
    {
      id: 'sk_35',
      specialistId: 'qualificador',
      sectorId: 'interessados',
      name: 'Abordagem Consultiva para Leads do Maps',
      framework: 'Observação Real + Micro-Diagnóstico (Anti-Spam)',
      objective: 'Abrir conversa com empresas encontradas no Prospector Google Maps de forma respeitosa e com alta taxa de resposta.',
      steps: [
        'Usar um fato específico real do negócio (ex.: ótima nota no Maps, mas sem site ou link quebrado).',
        'Entregar uma observação útil de 2 linhas sem despejar pitch de venda na 1ª mensagem.',
        'Fechar com pergunta leve de baixo atrito ("Faz sentido eu te mandar um rascunho rápido de como ficaria?").'
      ],
      outputFormat: '3 variações de abordagem (Sem site / Só Instagram / Site desatualizado) prontas para WhatsApp/E-mail.',
      checklist: ['Curta (máx. 4 linhas)', 'Personalizada por sinal real do Maps', 'Zero cara de disparo em massa']
    },
    {
      id: 'sk_36',
      specialistId: 'qualificador',
      sectorId: 'interessados',
      name: 'Triagem Rápida em 3 Perguntas (WhatsApp)',
      framework: 'BANT+ & SPICED Enxuto (Dor · Impacto · Prazo)',
      objective: 'Qualificar interessados rapidamente sem parecer formulário chato nem perder tempo com curiosos.',
      steps: [
        'Pergunta 1 (Situação/Dor): entender o cenário atual e o que está travando hoje.',
        'Pergunta 2 (Impacto/Evento Crítico): entender o objetivo e se há prazo ou meta importante.',
        'Pergunta 3 (Decisão/Faixa): alinhar quem decide e direcionar para diagnóstico ou proposta.'
      ],
      outputFormat: 'Roteiro conversacional de 3 perguntas + critérios simples de Lead Quente / Morno / Frio.',
      checklist: ['Tom de conversa humana no WhatsApp', 'Descobre dor e urgência rápido', 'Prepara insumos exatos para o Comercial']
    },
    {
      id: 'sk_37',
      specialistId: 'qualificador',
      sectorId: 'interessados',
      name: 'FAQ e Respostas Imediatas para DMs/E-mail',
      framework: 'Resposta Direta + Ponte para Próximo Passo',
      objective: 'Responder dúvidas comuns ("quanto custa?", "quanto tempo leva?", "como funciona?") mantendo controle da conversa.',
      steps: [
        'Responder de forma transparente (ex.: faixa estimada ou o que influencia o valor) sem enrolar.',
        'Conectar a resposta a 1 pergunta de contexto para continuar a qualificação.',
        'Organizar respostas prontas em blocos fáceis de copiar.'
      ],
      outputFormat: 'Banco de 6 respostas prontas para as dúvidas mais frequentes da empresa.',
      checklist: ['Transparente sem dar preço solto sem contexto', 'Termina sempre conduzindo o próximo passo', 'Fiel às Regras da empresa']
    },
    {
      id: 'sk_38',
      specialistId: 'qualificador',
      sectorId: 'interessados',
      name: 'Convite Natural para Diagnóstico/Reunião',
      framework: 'Micro-Compromisso + Agenda Clara (2 Opções)',
      objective: 'Converter leads qualificados em reuniões curtas (15–20 min) com baixa taxa de no-show.',
      steps: [
        'Deixar claro o benefício da conversa rápida (o que o cliente sai sabendo mesmo se não fechar).',
        'Oferecer 2 janelas concretas de horário para reduzir vai-e-vem.',
        'Incluir mensagem curta de confirmação no dia da reunião.'
      ],
      outputFormat: 'Mensagem de convite + lembrete de confirmação 2h antes.',
      checklist: ['Reunião curta e objetiva (15–20 min)', '2 opções claras de horário', 'Zero pressão desconfortável']
    },

    // ==================== 10. COMERCIAL (PROPOSTAS · 4) ====================
    {
      id: 'sk_39',
      specialistId: 'comercial',
      sectorId: 'propostas',
      name: 'Montagem de Proposta Comercial Completa',
      framework: 'Value-Based Pricing (3 Opções) + Mutual Action Plan',
      objective: 'Estruturar propostas claras que vendem resultado e reduzem indecisão com opções bem ancoradas.',
      steps: [
        'Abrir resumindo o diagnóstico e o objetivo declarado pelo cliente (espelho SPIN/SPICED).',
        'Apresentar escopo por entregáveis claros + 2 ou 3 opções de investimento (Essencial, Recomendado, Completo).',
        'Fechar com cronograma (Mutual Action Plan), condições, o que está/não está incluso e próximo passo simples.'
      ],
      outputFormat: 'Proposta completa em Markdown pronta para enviar ou exportar em PDF.',
      checklist: ['Começa pela dor do cliente, não falando só da agência', 'Escopo blindado contra retrabalho infinito', 'Ancoragem clara de valor']
    },
    {
      id: 'sk_40',
      specialistId: 'comercial',
      sectorId: 'propostas',
      name: 'Contorno Ético de Objeções (Preço/Prazo/Confiança)',
      framework: 'Validar → Isolar → Reenquadrar por Valor',
      objective: 'Responder objeções reais sem dar desconto impulsivo nem pressionar o cliente.',
      steps: [
        'Validar a preocupação sem ficar na defensiva ("Faz total sentido avaliar isso").',
        'Isolar a objeção real (é orçamento, prioridade, risco ou alinhamento com sócio?).',
        'Reenquadrar comparando com o custo de continuar parado ou oferecer ajuste de escopo por fases (em vez de baixar preço à toa).'
      ],
      outputFormat: 'Playbook de 5 objeções clássicas ("Está caro", "Vou pensar", "Depois", "Já tenho alguém", "Preciso falar com sócio").',
      checklist: ['Nunca desvaloriza o próprio serviço', 'Usa escopo faseado em vez de desconto vazio', 'Respeitoso e firme']
    },
    {
      id: 'sk_41',
      specialistId: 'comercial',
      sectorId: 'propostas',
      name: 'Cadência de Follow-up Sem Fricção (D+1, D+3, D+7)',
      framework: 'Follow-up de Valor + Break-up Elegante',
      objective: 'Recuperar propostas paradas sem mandar o genérico "e aí, conseguiu ver?".',
      steps: [
        'D+1: confirmação leve se o documento abriu bem e se surgiu alguma dúvida técnica.',
        'D+3: envio de 1 micro-valor novo (ex.: ideia extra, referência visual ou ajuste sugerido).',
        'D+7: mensagem elegante de encerramento aberto (tira a pressão e costuma destravar resposta sincera).'
      ],
      outputFormat: 'Sequência completa de 4 mensagens (D+1, D+3, D+7, D+14) prontas para WhatsApp/E-mail.',
      checklist: ['Nunca usa "só passando para cobrar"', 'Cada toque agrega clareza ou valor', 'Mantém porta aberta']
    },
    {
      id: 'sk_42',
      specialistId: 'comercial',
      sectorId: 'propostas',
      name: 'Roteiro de Apresentação e Fechamento',
      framework: 'SPIN Discovery → Apresentação Guiada → Decisão',
      objective: 'Conduzir calls de apresentação de proposta de 20 minutos com segurança e fechamento claro.',
      steps: [
        'Minutos 0–5: confirmar dores, meta e o que mudou desde a última conversa.',
        'Minutos 5–15: apresentar solução conectando cada entregável à dor falada pelo cliente.',
        'Minutos 15–20: apresentar investimento, silenciar após o preço, tirar dúvidas e combinar a data de decisão.'
      ],
      outputFormat: 'Roteiro cronometrado de 20 min com frases-guia e perguntas de fechamento.',
      checklist: ['Mais escuta do que monólogo', 'Próximo passo datado no fim da call', 'Sem truques manipulativos']
    },

    // ==================== 11. SUCESSO DO CLIENTE (CLIENTES · 4) ====================
    {
      id: 'sk_43',
      specialistId: 'sucesso_cliente',
      sectorId: 'clientes',
      name: 'Onboarding & First-Value (Boas-Vindas)',
      framework: 'TTFV (Time-to-First-Value) + Handoff Limpo',
      objective: 'Eliminar a ansiedade pós-compra nas primeiras 24h e entregar a primeira vitória rápida.',
      steps: [
        'Enviar mensagem calorosa de boas-vindas com resumo do combinado (sem fazer o cliente repetir tudo).',
        'Enviar checklist curto do que o cliente precisa fornecer (logo, acessos, referências) em 1 único lugar.',
        'Marcar o primeiro marco visível em poucos dias para gerar confiança imediata (TTFV).'
      ],
      outputFormat: 'Mensagem de boas-vindas + Checklist de Onboarding + Cronograma de 1ª entrega.',
      checklist: ['Enviável em até 24h após o aceite', 'Lista de pendências simples e direta', 'Expectativas de comunicação claras']
    },
    {
      id: 'sk_44',
      specialistId: 'sucesso_cliente',
      sectorId: 'clientes',
      name: 'Acompanhamento de Marcos da Entrega',
      framework: 'Comunicação Proativa Semanal (Status Sem Surpresa)',
      objective: 'Manter o cliente tranquilo e engajado durante o projeto evitando cobranças e ruídos.',
      steps: [
        'Estruturar update semanal em 3 blocos: Feito nesta semana · Próximo passo · Precisamos de você.',
        'Incluir link/print de prévia real sempre que possível.',
        'Documentar aprovações parciais para proteger o cronograma.'
      ],
      outputFormat: 'Template de atualização semanal + mensagem de aprovação de marco.',
      checklist: ['Leitura em 30 segundos', 'Antecipa dúvidas antes do cliente cobrar', 'Registra aprovação de etapa']
    },
    {
      id: 'sk_45',
      specialistId: 'sucesso_cliente',
      sectorId: 'clientes',
      name: 'Coleta de Depoimento, NPS e Case Real',
      framework: 'Peak-Value Trigger (Pedir no Pico de Satisfação)',
      objective: 'Capturar provas sociais autênticas no momento exato em que o cliente celebra a entrega.',
      steps: [
        'Acionar imediatamente após um marco positivo (ex.: site no ar ou automação rodando).',
        'Fazer 3 perguntas simples (Como era antes? O que mudou? Recomendaria?) para facilitar a resposta.',
        'Transformar a resposta autorizada em mini-case para o setor de Conteúdo e Propostas.'
      ],
      outputFormat: 'Mensagem de pedido de feedback + estrutura de Mini-Case (Antes / Ação / Resultado).',
      checklist: ['Pede permissão explícita para divulgar', 'Fácil de responder em 1 minuto', 'Alimenta Conteúdo e Vendas']
    },
    {
      id: 'sk_46',
      specialistId: 'sucesso_cliente',
      sectorId: 'clientes',
      name: 'Programa Simples de Indicação e Upsell',
      framework: 'Expansion & Referral Loop (NRR Positivo)',
      objective: 'Gerar novos clientes a custo quase zero e oferecer evoluções naturais (manutenção, IA, tráfego).',
      steps: [
        'Identificar o próximo passo lógico após a entrega inicial (ex.: site pronto → automação / tráfego / acompanhamento).',
        'Criar oferta de continuidade enxuta sem parecer venda forçada.',
        'Escrever convite natural de indicação para clientes satisfeitos (com benefício ou agradecimento claro).'
      ],
      outputFormat: 'Mensagem de proposta de evolução (upsell) + roteiro leve de pedido de indicação.',
      checklist: ['Baseado em necessidade real pós-entrega', 'Aumenta LTV sem custo de aquisição', 'Mantém relacionamento de longo prazo']
    },

    // ==================== 12. ANALISTA DE NÚMEROS (NÚMEROS · 4) ====================
    {
      id: 'sk_47',
      specialistId: 'analista_numeros',
      sectorId: 'numeros',
      name: 'Diagnóstico de Gargalo na Roda de 7 Setores',
      framework: 'Theory of Constraints (Restrição Principal da Roda)',
      objective: 'Descobrir exatamente qual dos 7 setores está travando o crescimento hoje para não desperdiçar esforço.',
      steps: [
        'Avaliar os 4 pontos de passagem: Atenção → Interessados → Propostas → Fechamento/Retenção.',
        'Identificar o único gargalo principal (menor taxa de conversão relativa).',
        'Definir 3 ações focadas naquele setor para a próxima semana.'
      ],
      outputFormat: 'Diagnóstico da Roda (Tabela por setor + Gargalo #1 + Plano de destrave de 7 dias).',
      checklist: ['Aponta 1 prioridade clara (não 15 tarefas)', 'Conecta causa raiz ao especialista certo', 'Acionável imediatamente']
    },
    {
      id: 'sk_48',
      specialistId: 'analista_numeros',
      sectorId: 'numeros',
      name: 'Leitura de Conversão, CAC, LTV e ROI',
      framework: 'Unit Economics (CAC · LTV · Payback · Win Rate)',
      objective: 'Traduzir números brutos de anúncios e vendas em decisões financeiras claras, ignorando métricas de vaidade.',
      steps: [
        'Calcular ou estimar CTR, CPQL (custo por lead qualificado), taxa de fechamento (Win Rate), CAC e margem.',
        'Avaliar relação LTV:CAC e tempo de retorno (CAC Payback).',
        'Sinalizar o que escalar, o que ajustar e o que cortar.'
      ],
      outputFormat: 'Scorecard de Unit Economics com leitura em semáforo (Verde/Amarelo/Vermelho) e recomendações.',
      checklist: ['Descarta métricas de vaidade isoladas', 'Fórmulas transparentes', 'Decisão clara de orçamento']
    },
    {
      id: 'sk_49',
      specialistId: 'analista_numeros',
      sectorId: 'numeros',
      name: 'Relatório Executivo Semanal Enxuto',
      framework: 'WBR (Weekly Business Review — 1 Página)',
      objective: 'Consolidar a semana em 1 página rápida para o Diretor e fundador decidirem os próximos passos em 5 minutos.',
      steps: [
        'Resumir: 3 vitórias da semana, 3 números-chave, 2 travas atuais e 3 prioridades da semana seguinte.',
        'Comparar planejado × realizado sem burocracia.',
        'Deixar espaço pronto para revisão humana e registro no Obsidian.'
      ],
      outputFormat: 'Relatório WBR de 1 página em Markdown.',
      checklist: ['Leitura completa em ≤3 minutos', 'Conecta números a ações', 'Pronto para salvar no Obsidian']
    },
    {
      id: 'sk_50',
      specialistId: 'analista_numeros',
      sectorId: 'numeros',
      name: 'Extração de Aprendizados para Templates',
      framework: 'Closed-Loop Feedback (O que Vendeu Volta p/ Pesquisa)',
      objective: 'Fechar o círculo da roda extraindo exatamente o padrão vencedor de campanhas/propostas que funcionaram.',
      steps: [
        'Analisar o que gerou resposta, reunião ou venda (qual gancho, qual oferta, qual objeção vencida).',
        'Destilar o padrão replicável em um Template Vencedor limpo e reutilizável.',
        'Indicar como a Pesquisa (Estrategista/Espião) e o Copywriter devem reusar esse padrão no próximo ciclo.'
      ],
      outputFormat: 'Ficha de Template Vencedor (Padrão, Por que funcionou, Quando reusar, Modelo pronto).',
      checklist: ['Fecha explicitamente o ciclo de volta para Pesquisa', 'Reutilizável sem depender de sorte', 'Pronto para clicar em ⭐ Virou Modelo']
    }
  ]);

  function getPlaybooksBySpecialist(specialistId, customPlaybooks = []) {
    const customMap = new Map();
    const extras = [];
    for (const c of Array.isArray(customPlaybooks) ? customPlaybooks : []) {
      if (!c || !c.id) continue;
      if (PLAYBOOKS.some((p) => p.id === c.id)) customMap.set(c.id, c);
      else if (c.specialistId === specialistId) extras.push(c);
    }
    return [
      ...PLAYBOOKS.filter((p) => p.specialistId === specialistId).map((p) => ({
        ...p,
        ...(customMap.get(p.id) || {}),
        isCustom: customMap.has(p.id)
      })),
      ...extras.map((e) => ({ ...e, isCustom: true }))
    ];
  }

  function getAllPlaybooks(customPlaybooks = []) {
    const customMap = new Map();
    const extras = [];
    for (const c of Array.isArray(customPlaybooks) ? customPlaybooks : []) {
      if (!c || !c.id) continue;
      if (PLAYBOOKS.some((p) => p.id === c.id)) customMap.set(c.id, c);
      else extras.push(c);
    }
    return [
      ...PLAYBOOKS.map((p) => ({ ...p, ...(customMap.get(p.id) || {}), isCustom: customMap.has(p.id) })),
      ...extras.map((e) => ({ ...e, isCustom: true }))
    ];
  }

  function formatPlaybookForPrompt(pb) {
    if (!pb) return '';
    const stepsTxt = (Array.isArray(pb.steps) ? pb.steps : []).map((s, i) => `  ${i + 1}. ${s}`).join('\n');
    const checkTxt = (Array.isArray(pb.checklist) ? pb.checklist : []).join(' | ');
    return [
      `PLAYBOOK ATIVO: ${pb.name}`,
      `- Framework: ${pb.framework || 'Prático'}`,
      `- Objetivo: ${pb.objective || ''}`,
      stepsTxt ? `- Passo a passo:\n${stepsTxt}` : '',
      pb.outputFormat ? `- Formato obrigatório de saída: ${pb.outputFormat}` : '',
      checkTxt ? `- Checklist de qualidade: ${checkTxt}` : ''
    ].filter(Boolean).join('\n');
  }

  return {
    PLAYBOOKS,
    getPlaybooksBySpecialist,
    getAllPlaybooks,
    formatPlaybookForPrompt
  };
});
