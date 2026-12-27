/**
 * Ratel V3.1 — Diretor & Equipe IA (7 Setores · 12 Especialistas · 50 Habilidades)
 *
 * Arquitetura circular de marketing, conteúdo e vendas com aprovação humana:
 * - Núcleo central: Diretor (Voz, Regras, Oferta, Time)
 * - 7 setores em ciclo contínuo: Pesquisa → Conteúdo → Divulgação → Interessados → Propostas → Clientes → Números → (volta para Pesquisa!)
 * - Retroalimentação: qualquer entrega marcada como "Virou Modelo" alimenta automaticamente as próximas pesquisas e criações.
 * - UMD: roda no Electron Main (com persistência + LLM) e no Renderer/Testes (catálogo e utilitários).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./director-playbooks'));
  } else {
    root.RatelDirectorCatalog = factory(root.RatelDirectorPlaybooks || null);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (PlaybooksLib) {
  'use strict';

  const PLAYBOOKS_BASE = PlaybooksLib?.PLAYBOOKS || [];
  const getAllPlaybooks = PlaybooksLib?.getAllPlaybooks || (() => []);
  const getPlaybooksBySpecialist = PlaybooksLib?.getPlaybooksBySpecialist || (() => []);
  const formatPlaybookForPrompt = PlaybooksLib?.formatPlaybookForPrompt || (() => '');

  const DIRECTOR_HUB = Object.freeze({
    id: 'director',
    name: 'Diretor Central',
    icon: '👑',
    color: '#d4e157',
    accent: '#e8a317',
    pillars: [
      { id: 'voz', name: 'Voz', desc: 'Tom de comunicação, vocabulário e posicionamento oficial da marca.' },
      { id: 'regras', name: 'Regras', desc: 'Limites éticos, promessas proibidas e critérios de aprovação humana.' },
      { id: 'oferta', name: 'Oferta', desc: 'Serviços, diferenciais, ticket, entregáveis e proposta de valor.' },
      { id: 'time', name: 'Time', desc: 'Como o Diretor distribui tarefas entre os 12 especialistas e 50 habilidades.' }
    ],
    summary: 'Orquestrador único da sua operação. Você conversa só com o Diretor: ele lê a Voz, Regras, Oferta e Templates Vencedores da empresa, escolhe os especialistas certos e devolve tudo pronto para sua aprovação final.',
    howItWorks: '1) Recebe seu objetivo no chat central; 2) Consulta o perfil da empresa e os modelos vencedores salvos; 3) Aciona 1 a 3 especialistas na ordem ideal iluminando a roda 3D em tempo real; 4) Consolida as entregas e aguarda sua aprovação humana antes de qualquer ação externa.'
  });

  const SECTORS = Object.freeze([
    {
      id: 'pesquisa',
      index: 0,
      name: 'Pesquisa',
      icon: '🧭',
      color: '#a3e635',
      summary: 'Mapeia mercado, concorrentes, dores do público e tendências — e absorve tudo que vendeu nos ciclos anteriores.',
      howItWorks: 'Cruza tendências do nicho, posicionamento de concorrentes e seus Templates Vencedores anteriores para definir ângulos de alto potencial antes de produzir qualquer peça.',
      ratelBridge: 'Integra com Missão Geral (Central do Agente) e Biblioteca de Templates no Obsidian.'
    },
    {
      id: 'conteudo',
      index: 1,
      name: 'Conteúdo',
      icon: '🎬',
      color: '#e8a317',
      summary: 'Transforma estratégia em copy persuasiva, carrosséis, roteiros de Reels/Motion e direção visual alinhada à marca.',
      howItWorks: 'Recebe a pauta da Pesquisa e aplica o tom de Voz da empresa para escrever ganchos, roteiros cena a cena, carrosséis de 4 páginas e briefings visuais prontos para o Estúdio IA.',
      ratelBridge: 'Integra com Estúdio IA (Drive/Gemini), Imagens IA (Flux 12B) e Vídeos IA.'
    },
    {
      id: 'divulgacao',
      index: 2,
      name: 'Divulgação',
      icon: '📡',
      color: '#38bdf8',
      summary: 'Distribui conteúdo e campanhas no Instagram, Meta Ads, Google e páginas de captura com rastreamento técnico.',
      howItWorks: 'Organiza calendário editorial, estrutura campanhas pagas (públicos, criativos e verba) e prepara landing pages/tracking técnico para transformar atenção em cliques qualificados.',
      ratelBridge: 'Integra com App Builder Live (Landing Pages) e Estúdio IA.'
    },
    {
      id: 'interessados',
      index: 3,
      name: 'Interessados',
      icon: '💬',
      color: '#f472b6',
      summary: 'Recebe leads do Google Maps, WhatsApp, Instagram e Gmail, tira dúvidas e qualifica quem está pronto para proposta.',
      howItWorks: 'Prepara abordagens personalizadas (sem spam genérico), scripts de triagem rápida e respostas para dúvidas frequentes para conduzir o interessado até o diagnóstico ou orçamento.',
      ratelBridge: 'Integra com Prospector Google Maps (Central do Agente).'
    },
    {
      id: 'propostas',
      index: 4,
      name: 'Propostas',
      icon: '📄',
      color: '#fb923c',
      summary: 'Monta propostas comerciais sob medida, quebra objeções de preço/prazo e organiza follow-ups até o fechamento.',
      howItWorks: 'Combina a Oferta da empresa com o diagnóstico do lead para estruturar escopo, entregáveis, investimento, cronograma e mensagens de follow-up elegantes.',
      ratelBridge: 'Exporta rascunhos prontos em Markdown e salva modelos vencedores no Obsidian.'
    },
    {
      id: 'clientes',
      index: 5,
      name: 'Clientes',
      icon: '🤝',
      color: '#34d399',
      summary: 'Cuida da experiência pós-venda: boas-vindas, onboarding claro, coleta de depoimentos e geração de indicações.',
      howItWorks: 'Cria checklists de início de projeto, mensagens de acompanhamento de entrega e roteiros leves para pedir feedback, cases e indicações que trazem novos clientes.',
      ratelBridge: 'Salva checklists e registros de clientes no cofre do Obsidian.'
    },
    {
      id: 'numeros',
      index: 6,
      name: 'Números',
      icon: '📊',
      color: '#a78bfa',
      summary: 'Analisa resultados de campanhas, conversão e retorno — fechando o círculo ao alimentar a Pesquisa com o que funcionou.',
      howItWorks: 'Interpreta taxas de clique, custo por lead, conversão de propostas e gargalos da roda, apontando exatamente qual setor destravar primeiro e quais peças promover a Template Vencedor.',
      ratelBridge: 'Integra com Planilhas IA e Diagnóstico de Funções Extras.'
    }
  ]);

  // 12 Especialistas · 50 Habilidades exatas (4+4 + 5+4+5 + 4+4+4 + 4 + 4 + 4 + 4 = 50)
  const SPECIALISTS = Object.freeze([
    {
      id: 'estrategista',
      sectorId: 'pesquisa',
      name: 'Estrategista',
      icon: '♟️',
      role: 'Posicionamento, ICP e mapa de temas',
      summary: 'Define quem é o cliente ideal, qual problema atacar e qual ângulo diferencia a empresa no mercado.',
      howItWorks: 'Combina a Oferta do núcleo com tendências e aprendizados anteriores para gerar planos semanais e pilares editoriais objetivos.',
      keywords: ['estrategia', 'plano', 'campanha', 'publico', 'icp', 'posicionamento', 'tema', 'pauta', 'tendencia', 'nicho', 'oferta'],
      skills: [
        'Mapeamento de ICP e dores reais',
        'Radar de tendências do nicho',
        'Arquitetura de pilares editoriais',
        'Definição de ângulo de oferta'
      ]
    },
    {
      id: 'espiao',
      sectorId: 'pesquisa',
      name: 'Espião',
      icon: '🕵️',
      role: 'Análise de concorrentes e benchmarks',
      summary: 'Estuda o que os concorrentes anunciam, onde falham e quais brechas sua marca pode explorar.',
      howItWorks: 'Organiza matriz competitiva, desconstrói anúncios e páginas rivais e transforma brechas de mercado em argumentos de venda.',
      keywords: ['concorrente', 'espiao', 'mercado', 'benchmark', 'anuncio rival', 'comparar', 'brecha', 'diferencial'],
      skills: [
        'Auditoria de anúncios concorrentes',
        'Análise de promessas e preços rivais',
        'Mapeamento de brechas de mercado',
        'Engenharia reversa de conteúdos virais'
      ]
    },
    {
      id: 'copywriter',
      sectorId: 'conteudo',
      name: 'Copywriter',
      icon: '✍️',
      role: 'Ganchos, anúncios, legendas e páginas',
      summary: 'Escreve textos que prendem atenção nos primeiros 3 segundos e levam à ação sem soar forçado.',
      howItWorks: 'Usa a Voz e Regras do núcleo + Templates Vencedores para redigir variações de ganchos, copies de anúncio, legendas e headlines.',
      keywords: ['copy', 'texto', 'anuncio', 'gancho', 'headline', 'legenda', 'escrever', 'persuasao', 'chamada', 'cta'],
      skills: [
        'Ganchos de 3 segundos (Hooks)',
        'Copy para anúncios Meta e Google',
        'Legendas de alta retenção',
        'Headlines e seções de landing page',
        'Reescrita no tom de voz da marca'
      ]
    },
    {
      id: 'carrossel',
      sectorId: 'conteudo',
      name: 'Carrossel',
      icon: '🗂️',
      role: 'Estrutura visual slide a slide',
      summary: 'Quebra ideias técnicas em carrosséis claros (4 a 8 slides) com ritmo visual e CTA natural no final.',
      howItWorks: 'Monta capa de impacto, desenvolvimento escaneável por slide e fechamento pronto para enviar ao Estúdio IA.',
      keywords: ['carrossel', 'slides', 'post', 'instagram', 'conteudo', 'educativo', 'capa'],
      skills: [
        'Carrossel 4 páginas (padrão Estúdio IA)',
        'Capa de alto contraste e curiosidade',
        'Storytelling visual slide a slide',
        'Briefing de layout e tipografia'
      ]
    },
    {
      id: 'motion_editor',
      sectorId: 'conteudo',
      name: 'Motion & Editor',
      icon: '🎞️',
      role: 'Roteiros de Reels, cortes, ritmo e arte',
      summary: 'Dirige vídeos curtos (Reels/Shorts), define o que aparece na tela segundo a segundo e sugere prompts visuais.',
      howItWorks: 'Entrega tabela tempo × tela × fala natural + direção de arte/cartaz compatível com Imagens IA e Vídeos IA do Ratel.',
      keywords: ['video', 'reel', 'reels', 'roteiro', 'motion', 'edicao', 'arte', 'cartaz', 'imagem', 'thumbnail', 'cena'],
      skills: [
        'Roteiro cena a cena para Reels/Shorts',
        'Direção de arte e cartaz visual',
        'Guia de cortes, B-roll e legendas dinâmicas',
        'Prompts visuais para Imagens/Vídeos IA',
        'Conceito de thumbnail de alto clique'
      ]
    },
    {
      id: 'social_media',
      sectorId: 'divulgacao',
      name: 'Social Media',
      icon: '📱',
      role: 'Calendário, distribuição e comunidade',
      summary: 'Transforma o estoque de conteúdo em rotina sustentável de publicação em Instagram, LinkedIn e YouTube.',
      howItWorks: 'Define frequência realista, reaproveitamento multiformato (1 ideia → 4 peças) e rotina de interação nos comentários e DMs.',
      keywords: ['social', 'calendario', 'postar', 'publicar', 'rotina', 'stories', 'engajamento', 'distribuicao', 'divulgacao'],
      skills: [
        'Calendário semanal enxuto',
        'Sequência estratégica de Stories',
        'Multiplicação de conteúdo multicanal',
        'Roteiro de engajamento em DMs/comentários'
      ]
    },
    {
      id: 'trafego',
      sectorId: 'divulgacao',
      name: 'Tráfego Pago',
      icon: '🚀',
      role: 'Campanhas Meta Ads & Google Ads',
      summary: 'Desenha estrutura de campanhas enxutas, segmentação de públicos e testes A/B de criativos com verba controlada.',
      howItWorks: 'Define objetivo de campanha, conjuntos de anúncios, palavras-chave negativas e critérios claros para escalar ou pausar.',
      keywords: ['trafego', 'ads', 'meta', 'google ads', 'impulsionar', 'campanha paga', 'verba', 'cpc', 'cpl', 'anunciar'],
      skills: [
        'Estrutura de campanha Meta Ads',
        'Pesquisa de palavras-chave Google Ads',
        'Plano de testes A/B de criativos',
        'Alocação de verba e regras de pausa'
      ]
    },
    {
      id: 'cara_ti',
      sectorId: 'divulgacao',
      name: 'Cara do TI',
      icon: '🛠️',
      role: 'Landing pages, tracking, automação e integrações',
      summary: 'Resolve a parte técnica: página de vendas rápida, pixel/UTM, formulários e automação entre canais.',
      howItWorks: 'Especifica a arquitetura técnica da página (pronta para o App Builder Live), tags de conversão e fluxos sem atrito.',
      keywords: ['site', 'pagina', 'landing', 'pixel', 'utm', 'tracking', 'automacao', 'webhook', 'ti', 'tecnico', 'integracao'],
      skills: [
        'Especificação de Landing Page (App Builder)',
        'Plano de UTMs, Pixel e eventos de conversão',
        'Automação de captura de leads',
        'Checklist técnico de velocidade e SEO'
      ]
    },
    {
      id: 'qualificador',
      sectorId: 'interessados',
      name: 'Qualificador',
      icon: '🎯',
      role: 'Abordagem, dúvidas e triagem de leads',
      summary: 'Converte curiosos e contatos do Google Maps/WhatsApp/Gmail em reuniões ou pedidos de proposta qualificados.',
      howItWorks: 'Cria primeiras mensagens curtas e humanas, roteiro de 3 perguntas de diagnóstico e respostas prontas para dúvidas iniciais.',
      keywords: ['lead', 'leads', 'interessado', 'whatsapp', 'gmail', 'abordagem', 'prospeccao', 'maps', 'duvida', 'triagem', 'qualificar'],
      skills: [
        'Abordagem consultiva para leads do Maps',
        'Triagem rápida em 3 perguntas (WhatsApp)',
        'FAQ e respostas imediatas para DMs/E-mail',
        'Convite natural para diagnóstico/reunião'
      ]
    },
    {
      id: 'comercial',
      sectorId: 'propostas',
      name: 'Comercial',
      icon: '💼',
      role: 'Propostas, objeções e fechamento',
      summary: 'Monta propostas claras e profissionais, prepara respostas para objeções e conduz o follow-up sem parecer insistente.',
      howItWorks: 'Usa a Oferta do núcleo + contexto do cliente para estruturar proposta completa em etapas e cadência de acompanhamento.',
      keywords: ['proposta', 'orcamento', 'venda', 'vender', 'fechar', 'preco', 'objecao', 'follow', 'comercial', 'negociacao'],
      skills: [
        'Montagem de proposta comercial completa',
        'Contorno ético de objeções de preço/prazo',
        'Cadência de follow-up (D+1, D+3, D+7)',
        'Roteiro de apresentação de proposta'
      ]
    },
    {
      id: 'sucesso_cliente',
      sectorId: 'clientes',
      name: 'Sucesso do Cliente',
      icon: '🌟',
      role: 'Onboarding, entrega, retenção e indicação',
      summary: 'Garante que o cliente novo tenha uma ótima primeira impressão, gere depoimento e indique novos negócios.',
      howItWorks: 'Gera kit de boas-vindas, marcos de alinhamento da entrega e mensagens no momento certo para pedir review ou indicação.',
      keywords: ['cliente', 'clientes', 'onboarding', 'pos-venda', 'entrega', 'depoimento', 'indicacao', 'retencao', 'upsell', 'boas-vindas'],
      skills: [
        'Mensagem e checklist de boas-vindas',
        'Acompanhamento de marcos da entrega',
        'Pedido natural de depoimento e case',
        'Programa simples de indicação e upsell'
      ]
    },
    {
      id: 'analista_numeros',
      sectorId: 'numeros',
      name: 'Analista de Números',
      icon: '📈',
      role: 'Métricas, gargalos e ciclo de retroalimentação',
      summary: 'Lê os números da operação, identifica onde a roda trava e transforma vitórias em Templates Vencedores.',
      howItWorks: 'Analisa funil/roda (alcance → interessados → propostas → fechamentos), calcula ROI e recomenda o próximo experimento para Pesquisa.',
      keywords: ['numero', 'numeros', 'metrica', 'metricas', 'relatorio', 'roi', 'conversao', 'gargalo', 'analise', 'kpi', 'resultado', 'faturamento'],
      skills: [
        'Diagnóstico do gargalo na roda de 7 setores',
        'Leitura de conversão, CAC e ROI',
        'Relatório executivo semanal enxuto',
        'Extração de aprendizados para Templates'
      ]
    }
  ]);

  function getTotalSkillsCount(customPlaybooks = []) {
    if (PLAYBOOKS_BASE.length) return getAllPlaybooks(customPlaybooks).length;
    return SPECIALISTS.reduce((sum, s) => sum + (Array.isArray(s.skills) ? s.skills.length : 0), 0);
  }

  function selectPlaybooksForSpecialist(specialist, requestText, { customPlaybooks = [], forcedPlaybookId = '', limit = 2 } = {}) {
    const list = getPlaybooksBySpecialist(specialist.id, customPlaybooks);
    if (!list.length) return [];
    if (forcedPlaybookId) {
      const exact = list.find((p) => p.id === forcedPlaybookId);
      if (exact) return [exact];
    }
    const norm = stripAccents(requestText);
    const scored = list.map((pb, idx) => {
      let score = 0;
      const bag = stripAccents(`${pb.name} ${pb.framework} ${pb.objective}`);
      const tokens = bag.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
      for (const w of new Set(tokens)) {
        if (norm.includes(w)) score += 2;
      }
      return { pb, score, idx };
    });
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return scored.slice(0, Math.max(1, limit)).map((x) => x.pb);
  }

  function createDefaultProfiles() {
    return [
      {
        id: 'prifma-core',
        name: 'Prifma Core',
        website: 'https://www.prifmacore.com/',
        driveFolder: 'https://drive.google.com/drive/folders/1bCI8EoaN6Z_a-JdLd_ufwBYAhDZ1I-oB?usp=sharing',
        voz: 'Direta, moderna, confiante e técnica sem complicar. Fala com donos de negócio mostrando resultado prático com sites, sistemas e IA aplicada.',
        regras: 'Nunca prometer resultado garantido ou milagroso; evitar clichês de marketing agressivo; manter estética limpa alinhada ao portfólio do Drive; toda publicação e proposta exige aprovação humana.',
        oferta: 'Desenvolvimento de sites profissionais, sistemas sob medida, automações operacionais e soluções com IA para empresas que querem modernizar presença digital e aumentar vendas.',
        time: 'Operação enxuta liderada por Kaique + Diretor IA coordenando os 12 especialistas no Ratel.'
      }
    ];
  }

  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  /**
   * Seleciona de 1 a 3 especialistas na ordem circular da roda para uma demanda do usuário.
   * Se `forcedSpecialistId` ou `forcedSectorId` for passado, prioriza exatamente o clicado na roda 3D.
   */
  function routeSpecialistsForRequest(requestText, { forcedSpecialistId = '', forcedSectorId = '', maxSpecialists = 3 } = {}) {
    if (forcedSpecialistId) {
      const exact = SPECIALISTS.find((s) => s.id === forcedSpecialistId);
      if (exact) return [exact];
    }
    if (forcedSectorId) {
      const bySector = SPECIALISTS.filter((s) => s.sectorId === forcedSectorId);
      if (bySector.length) return bySector.slice(0, Math.min(2, maxSpecialists));
    }

    const norm = stripAccents(requestText);
    const scored = SPECIALISTS.map((sp) => {
      let score = 0;
      const sector = SECTORS.find((sec) => sec.id === sp.sectorId);
      if (norm.includes(stripAccents(sp.name))) score += 8;
      if (sector && norm.includes(stripAccents(sector.name))) score += 5;
      for (const kw of sp.keywords || []) {
        if (norm.includes(stripAccents(kw))) score += 3;
      }
      for (const sk of sp.skills || []) {
        const words = stripAccents(sk).split(/\s+/).filter((w) => w.length >= 5);
        for (const w of words) {
          if (norm.includes(w)) score += 1;
        }
      }
      return { sp, score, order: sector ? sector.index : 99 };
    }).filter((x) => x.score > 0);

    if (!scored.length) {
      // Fluxo circular padrão para pedidos amplos: Estrategista -> Copywriter -> Comercial
      return [
        SPECIALISTS.find((s) => s.id === 'estrategista'),
        SPECIALISTS.find((s) => s.id === 'copywriter'),
        SPECIALISTS.find((s) => s.id === 'comercial')
      ].filter(Boolean).slice(0, maxSpecialists);
    }

    scored.sort((a, b) => b.score - a.score || a.order - b.order);
    const chosen = scored.slice(0, Math.max(1, Math.min(3, maxSpecialists)));
    // Ordena pela sequência natural da roda (Pesquisa -> Conteúdo -> ... -> Números)
    chosen.sort((a, b) => a.order - b.order);
    return chosen.map((c) => c.sp);
  }

  function buildCompanyContextBlock(profile, winningTemplates = []) {
    const p = profile || createDefaultProfiles()[0];
    const topTemplates = (Array.isArray(winningTemplates) ? winningTemplates : []).slice(0, 5);
    const tplText = topTemplates.length
      ? '\n\nTEMPLATES VENCEDORES (o que já deu resultado e voltou para a roda):\n' +
        topTemplates
          .map((t, idx) => `${idx + 1}. [${t.sectorName || t.sectorId}] ${t.title}: ${String(t.content || '').slice(0, 320)}`)
          .join('\n')
      : '';

    return [
      `EMPRESA ATIVA: ${p.name}${p.website ? ` (${p.website})` : ''}`,
      `- VOZ: ${p.voz || 'Clara e profissional'}`,
      `- REGRAS: ${p.regras || 'Aprovação humana obrigatória'}`,
      `- OFERTA: ${p.oferta || 'Serviços digitais'}`,
      `- TIME: ${p.time || 'Operação enxuta com Diretor IA'}`
    ].join('\n') + tplText;
  }

  function buildSpecialistSystemPrompt(specialist, sector, profile, winningTemplates = [], activePlaybooks = []) {
    const pbBlock = (Array.isArray(activePlaybooks) && activePlaybooks.length)
      ? '\n\nPLAYBOOKS METODOLÓGICOS ATIVOS (SIGA RIGOROSAMENTE):\n' +
        activePlaybooks.map((pb) => formatPlaybookForPrompt(pb)).join('\n\n')
      : '';

    return [
      `Você é o especialista "${specialist.name}" do setor "${sector?.name || specialist.sectorId}" na Equipe IA do Ratel.`,
      `Papel: ${specialist.role}.`,
      `Habilidades sob sua responsabilidade: ${specialist.skills.join('; ')}.`,
      '',
      buildCompanyContextBlock(profile, winningTemplates),
      pbBlock,
      '',
      'REGRAS DE RESPOSTA:',
      '- Responda em português brasileiro natural, objetivo e pronto para uso real (sem enrolação).',
      '- Aplique o Framework, o Passo a Passo, o Formato de Saída e o Checklist do Playbook ativo respeitando estritamente a VOZ e as REGRAS da empresa.',
      '- Lembre-se que a última palavra e aprovação final são sempre do humano.'
    ].filter(Boolean).join('\n');
  }

  // =========================================================================
  // STORE PERSISTENTE (Apenas em ambiente Node / Electron Main)
  // =========================================================================
  let DirectorTeamStore = null;
  if (typeof require === 'function' && typeof process !== 'undefined' && process.versions?.node) {
    const fs = require('node:fs');
    const path = require('node:path');
    const crypto = require('node:crypto');

    DirectorTeamStore = class DirectorTeamStore {
      constructor({ dataDir, exportTemplateToObsidian = null } = {}) {
        this.dataDir = dataDir || process.cwd();
        this.filePath = path.join(this.dataDir, 'director-team.json');
        this.exportTemplateToObsidian = typeof exportTemplateToObsidian === 'function' ? exportTemplateToObsidian : null;
        this.state = this._load();
      }

      _defaultState() {
        const profiles = createDefaultProfiles();
        return {
          version: 2,
          activeProfileId: profiles[0].id,
          profiles,
          customPlaybooks: [],
          winningTemplates: [],
          runs: []
        };
      }

      _load() {
        try {
          if (fs.existsSync(this.filePath)) {
            const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
            if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length) {
              return {
                version: 2,
                activeProfileId: parsed.activeProfileId || parsed.profiles[0].id,
                profiles: parsed.profiles,
                customPlaybooks: Array.isArray(parsed.customPlaybooks) ? parsed.customPlaybooks : [],
                winningTemplates: Array.isArray(parsed.winningTemplates) ? parsed.winningTemplates : [],
                runs: Array.isArray(parsed.runs) ? parsed.runs : []
              };
            }
          }
        } catch (_) {}
        return this._defaultState();
      }

      _save() {
        fs.mkdirSync(this.dataDir, { recursive: true });
        const tmp = `${this.filePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
        fs.renameSync(tmp, this.filePath);
      }

      getActiveProfile() {
        return (
          this.state.profiles.find((p) => p.id === this.state.activeProfileId) ||
          this.state.profiles[0]
        );
      }

      getAllPlaybooks() {
        return getAllPlaybooks(this.state.customPlaybooks);
      }

      getSnapshot() {
        const playbooks = this.getAllPlaybooks();
        return {
          hub: DIRECTOR_HUB,
          sectors: SECTORS,
          specialists: SPECIALISTS,
          playbooks,
          totalSkills: playbooks.length || getTotalSkillsCount(),
          activeProfileId: this.state.activeProfileId,
          activeProfile: this.getActiveProfile(),
          profiles: this.state.profiles,
          winningTemplates: this.state.winningTemplates,
          runs: this.state.runs.slice(0, 25)
        };
      }

      savePlaybook(input = {}) {
        const name = String(input.name || '').trim();
        const specialistId = String(input.specialistId || '').trim();
        if (!name) throw new Error('Informe o nome da habilidade/playbook.');
        const sp = SPECIALISTS.find((s) => s.id === specialistId);
        if (!sp) throw new Error('Especialista inválido para o playbook.');

        const id = String(input.id || '').trim() || `sk_custom_${crypto.randomBytes(3).toString('hex')}`;
        const steps = Array.isArray(input.steps)
          ? input.steps.map((s) => String(s || '').trim()).filter(Boolean)
          : String(input.steps || '').split(/\r?\n/).map((s) => s.replace(/^\d+[.)]\s*/, '').trim()).filter(Boolean);
        const checklist = Array.isArray(input.checklist)
          ? input.checklist.map((s) => String(s || '').trim()).filter(Boolean)
          : String(input.checklist || '').split(/\r?\n|;/).map((s) => s.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);

        const pb = {
          id,
          specialistId: sp.id,
          sectorId: sp.sectorId,
          name,
          framework: String(input.framework || 'Playbook Personalizado').trim(),
          objective: String(input.objective || '').trim(),
          steps: steps.length ? steps : ['Executar etapa principal com foco no objetivo da empresa.'],
          outputFormat: String(input.outputFormat || 'Entrega prática e estruturada em Markdown.').trim(),
          checklist: checklist.length ? checklist : ['Alinhado à Voz e Regras do núcleo'],
          isCustom: true
        };

        const idx = this.state.customPlaybooks.findIndex((p) => p.id === id);
        if (idx >= 0) this.state.customPlaybooks[idx] = pb;
        else this.state.customPlaybooks.push(pb);
        this._save();
        return { playbook: pb, snapshot: this.getSnapshot() };
      }

      resetPlaybook(playbookId) {
        this.state.customPlaybooks = this.state.customPlaybooks.filter((p) => p.id !== playbookId);
        this._save();
        return this.getSnapshot();
      }

      saveProfile(input = {}) {
        const name = String(input.name || '').trim();
        if (!name) throw new Error('Informe o nome da empresa.');
        const id = String(input.id || '').trim() ||
          `${stripAccents(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'empresa'}-${Date.now().toString(36)}`;

        const existingIdx = this.state.profiles.findIndex((p) => p.id === id);
        const profile = {
          id,
          name,
          website: String(input.website || '').trim(),
          driveFolder: String(input.driveFolder || '').trim(),
          voz: String(input.voz || '').trim(),
          regras: String(input.regras || '').trim(),
          oferta: String(input.oferta || '').trim(),
          time: String(input.time || '').trim()
        };

        if (existingIdx >= 0) {
          this.state.profiles[existingIdx] = profile;
        } else {
          this.state.profiles.push(profile);
        }
        this.state.activeProfileId = profile.id;
        this._save();
        return this.getSnapshot();
      }

      selectProfile(profileId) {
        if (this.state.profiles.some((p) => p.id === profileId)) {
          this.state.activeProfileId = profileId;
          this._save();
        }
        return this.getSnapshot();
      }

      approveRun(runId, status = 'approved') {
        const run = this.state.runs.find((r) => r.id === runId);
        if (!run) throw new Error('Execução não encontrada.');
        run.approvalStatus = status === 'rejected' ? 'rejected' : 'approved';
        run.approvedAt = new Date().toISOString();
        this._save();
        return this.getSnapshot();
      }

      promoteToTemplate({ runId = '', stepIndex = -1, title = '', sectorId = 'pesquisa', content = '' } = {}) {
        let finalContent = String(content || '').trim();
        let finalTitle = String(title || '').trim();
        let finalSectorId = sectorId || 'pesquisa';

        if (runId) {
          const run = this.state.runs.find((r) => r.id === runId);
          if (run) {
            const step = stepIndex >= 0 && run.steps?.[stepIndex] ? run.steps[stepIndex] : null;
            if (!finalContent) finalContent = step ? step.output : run.summary || '';
            if (!finalTitle) finalTitle = step ? `${step.specialistName} · ${run.request.slice(0, 46)}` : run.request.slice(0, 56);
            if (step && step.sectorId) finalSectorId = step.sectorId;
            run.promotedToTemplate = true;
          }
        }

        if (!finalContent) throw new Error('Conteúdo vazio para salvar como Template Vencedor.');
        const sector = SECTORS.find((s) => s.id === finalSectorId) || SECTORS[0];
        const tpl = {
          id: `tpl_${crypto.randomBytes(4).toString('hex')}`,
          profileId: this.state.activeProfileId,
          sectorId: sector.id,
          sectorName: sector.name,
          title: finalTitle || `Modelo ${sector.name}`,
          content: finalContent.slice(0, 3000),
          createdAt: new Date().toISOString()
        };

        this.state.winningTemplates.unshift(tpl);
        if (this.state.winningTemplates.length > 40) {
          this.state.winningTemplates = this.state.winningTemplates.slice(0, 40);
        }
        this._save();

        if (this.exportTemplateToObsidian) {
          try {
            this.exportTemplateToObsidian(tpl, this.getActiveProfile());
          } catch (_) {}
        }

        return { template: tpl, snapshot: this.getSnapshot() };
      }

      deleteTemplate(templateId) {
        this.state.winningTemplates = this.state.winningTemplates.filter((t) => t.id !== templateId);
        this._save();
        return this.getSnapshot();
      }

      async runRequest({
        request,
        forcedSpecialistId = '',
        forcedSectorId = '',
        forcedPlaybookId = '',
        llmCall,
        onProgress = () => {}
      }) {
        const cleanReq = String(request || '').trim();
        if (!cleanReq) throw new Error('Descreva o objetivo para o Diretor.');
        if (typeof llmCall !== 'function') throw new Error('Motor de IA indisponível.');

        const profile = this.getActiveProfile();
        const profileTemplates = this.state.winningTemplates.filter(
          (t) => !t.profileId || t.profileId === profile.id
        );
        const runId = `dir_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

        let effectiveForcedSp = forcedSpecialistId;
        if (!effectiveForcedSp && forcedPlaybookId) {
          const allPbs = getAllPlaybooks(this.state.customPlaybooks);
          const foundPb = allPbs.find((p) => p.id === forcedPlaybookId);
          if (foundPb) effectiveForcedSp = foundPb.specialistId;
        }

        const selected = routeSpecialistsForRequest(cleanReq, {
          forcedSpecialistId: effectiveForcedSp,
          forcedSectorId,
          maxSpecialists: 3
        });

        onProgress({
          runId,
          phase: 'planning',
          activeSectorId: 'director',
          activeSpecialistId: 'director',
          label: `👑 Diretor analisando demanda (${profile.name}) e escalando ${selected.length} especialista(s)…`,
          plannedSpecialists: selected.map((s) => ({ id: s.id, name: s.name, sectorId: s.sectorId }))
        });

        const steps = [];
        let priorContext = '';

        for (let i = 0; i < selected.length; i++) {
          const sp = selected[i];
          const sector = SECTORS.find((sec) => sec.id === sp.sectorId) || SECTORS[0];
          const activePlaybooks = selectPlaybooksForSpecialist(sp, cleanReq, {
            customPlaybooks: this.state.customPlaybooks,
            forcedPlaybookId: i === 0 ? forcedPlaybookId : '',
            limit: forcedPlaybookId ? 1 : 2
          });

          onProgress({
            runId,
            phase: 'specialist',
            stepIndex: i,
            totalSteps: selected.length,
            activeSectorId: sector.id,
            activeSpecialistId: sp.id,
            specialistName: sp.name,
            sectorName: sector.name,
            playbooks: activePlaybooks.map((p) => p.name),
            label: `${sp.icon} ${sp.name} (${sector.name}) aplicando ${activePlaybooks[0]?.framework || 'playbook'}… [${i + 1}/${selected.length}]`
          });

          const sysPrompt = buildSpecialistSystemPrompt(sp, sector, profile, profileTemplates, activePlaybooks);
          const userMsg = [
            `OBJETIVO DO USUÁRIO: ${cleanReq}`,
            priorContext ? `\nENTREGAS ANTERIORES DA EQUIPE NESTA RODADA:\n${priorContext}` : '',
            `\nExecute sua parte como ${sp.name} (${sector.name}) seguindo rigorosamente o Playbook ativo (${activePlaybooks.map((p) => `${p.name} [${p.framework}]`).join(' + ') || sp.skills.join(', ')}).`
          ].filter(Boolean).join('\n');

          const output = String(await llmCall({
            systemPrompt: sysPrompt,
            userPrompt: userMsg,
            specialist: sp,
            sector,
            playbooks: activePlaybooks
          }) || '').trim();

          steps.push({
            specialistId: sp.id,
            specialistName: sp.name,
            specialistIcon: sp.icon,
            sectorId: sector.id,
            sectorName: sector.name,
            skillsUsed: activePlaybooks.length ? activePlaybooks.map((p) => `${p.name} (${p.framework})`) : sp.skills,
            output
          });

          priorContext += `\n### ${sp.name} (${sector.name}):\n${output.slice(0, 1200)}\n`;

          onProgress({
            runId,
            phase: 'specialist_done',
            stepIndex: i,
            totalSteps: selected.length,
            activeSectorId: sector.id,
            activeSpecialistId: sp.id,
            step: steps[steps.length - 1],
            label: `✅ ${sp.name} concluiu a entrega.`
          });
        }

        onProgress({
          runId,
          phase: 'consolidating',
          activeSectorId: 'director',
          activeSpecialistId: 'director',
          label: '👑 Diretor revisando entregas e preparando decisão final…'
        });

        const summary =
          steps.length === 1
            ? `Entrega direta de **${steps[0].specialistName}** (${steps[0].sectorName}) pronta para sua aprovação.`
            : `Rodada concluída com **${steps.map((s) => s.specialistName).join(' → ')}** cobrindo ${new Set(steps.map((s) => s.sectorName)).size} setor(es). Revise abaixo, aprove ou promova qualquer entrega para **Template Vencedor** (volta para a Pesquisa).`;

        const runRecord = {
          id: runId,
          profileId: profile.id,
          profileName: profile.name,
          request: cleanReq,
          createdAt: new Date().toISOString(),
          approvalStatus: 'pending',
          promotedToTemplate: false,
          summary,
          steps
        };

        this.state.runs.unshift(runRecord);
        if (this.state.runs.length > 30) this.state.runs = this.state.runs.slice(0, 30);
        this._save();

        onProgress({
          runId,
          phase: 'done',
          activeSectorId: null,
          activeSpecialistId: null,
          run: runRecord,
          label: '👑 Rodada concluída — aguardando sua aprovação.'
        });

        return { ok: true, run: runRecord, snapshot: this.getSnapshot() };
      }
    };
  }

  return {
    DIRECTOR_HUB,
    SECTORS,
    SPECIALISTS,
    PLAYBOOKS: PLAYBOOKS_BASE,
    getAllPlaybooks,
    getPlaybooksBySpecialist,
    formatPlaybookForPrompt,
    selectPlaybooksForSpecialist,
    getTotalSkillsCount,
    createDefaultProfiles,
    routeSpecialistsForRequest,
    buildCompanyContextBlock,
    buildSpecialistSystemPrompt,
    DirectorTeamStore
  };
});
