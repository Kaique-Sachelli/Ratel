'use strict';

/**
 * Curador Inteligente de Memórias do Ratel
 * Decide o que realmente vale a pena salvar na memória, estipula um nome claro
 * e representativo para a nota no Obsidian e organiza dinamicamente em grupos
 * temáticos criados apenas quando necessários (ex.: Comida, Programação, Trabalho).
 */

const normalize = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

// Mensagens triviais / efêmeras que NUNCA devem poluir a memória ou o Obsidian
const TRIVIAL_EXACT = new Set([
  'oi', 'ola', 'eae', 'fala', 'salve', 'hey', 'hi', 'hello', 'opa',
  'bom dia', 'boa tarde', 'boa noite', 'tudo bem', 'tudo bom', 'como vai', 'td bem', 'blz', 'beleza',
  'ok', 'okay', 'certo', 'entendi', 'entendido', 'show', 'top', 'legal', 'massa', 'perfeito', 'otimo',
  'obrigado', 'obrigada', 'valeu', 'vlw', 'brigadao', 'thanks', 'tmj',
  'sim', 'nao', 'talvez', 'pode ser', 'tchau', 'ate mais', 'flw', 'falou',
  'teste', 'testes', 'testando', 'test', 'testing', 'ping', 'pong', '123', 'aaa', 'asdf', 'oi teste',
  'haha', 'hahaha', 'kkk', 'kkkk', 'rs', 'lol', 'hm', 'hmm', 'uhum', 'a', 'e'
]);

const TRIVIAL_PATTERNS = [
  /^(?:oi|ola|bom dia|boa tarde|boa noite|e ai|eae|fala|salve|hey|hello)[\s,!?.:;]*$/i,
  /^(?:oi|ola|bom dia|boa tarde|boa noite)[,\s]+(?:tudo bem|td bem|como vai|ratel|ia)[\s,!?.:;]*$/i,
  /^(?:teste|testes|testando|test|testing|ping|hello world|ola mundo)(?:\s+\d+|\s+de\s+\w+)?[\s,!?.:;]*$/i,
  /^(?:ok|okay|blz|beleza|valeu|obrigad[oa]|show|top|perfeito|entendi|sim|nao|tchau|legal|massa)[\s,!?.:;]*$/i,
  /^(?:continue|continua|prossegue|repita|repete|pode repetir|mais detalhes|explique melhor|explica melhor)[\s,!?.:;]*$/i,
  /^(?:liste os arquivos|mostre os arquivos|quais arquivos)[\s,!?.:;]*$/i
];

// Sinais fortes de que uma mensagem contém informação durável e útil para lembrar
const IMPORTANT_PATTERNS = [
  /\b(?:meu|minha|meus|minhas|eu\s+(?:uso|tenho|trabalho|estudo|moro|gosto|prefiro|amo|odeio|preciso|quero\s+fazer|estou\s+criando|estou\s+fazendo|sou))\b/i,
  /\b(?:uso|usamos|decidimos|prefer[eo]|preferida|favorit[oa]|alergi[ac]|intoleran|objetivo|meta|rotina|plano|cronograma)\b/i,
  /\b(?:projeto|reuniao|anotac|nota\b|lembr[ea]|salv[ea]|guard[ea]|anot[ea]|receita|ingrediente|dieta|treino|orcamento|contrato|ideia|arquitetura|configurac)\b/i,
  /\b(?:notebook|pc|computador|ram|vram|gpu|rtx|windows|linux|mac|python|javascript|electron|rust|node|react|sql|obsidian|ollama)\b/i,
  /\b\d+\s*(?:gb|mb|tb|kg|g|ml|l|reais|r\$|usd|horas|minutos|dias|anos|%|fps|tokens?)\b/i
];

// Grupos semânticos conhecidos (criados dinamicamente APENAS quando uma memória cair neles)
const TOPIC_RULES = [
  {
    group: 'Comida',
    keywords: [
      'comida', 'receita', 'cozinha', 'cozinhar', 'almoco', 'jantar', 'cafe da manha', 'lanche',
      'restaurante', 'pizza', 'hamburguer', 'sushi', 'churrasco', 'bolo', 'massa', 'macarrao',
      'arroz', 'feijao', 'carne', 'frango', 'peixe', 'salada', 'sobremesa', 'doce', 'chocolate',
      'cafe', 'cha', 'suco', 'vinho', 'cerveja', 'ingrediente', 'tempero', 'forno', 'airfryer',
      'gastronomia', 'culinaria', 'dieta', 'nutricao', 'vegano', 'vegetariano', 'proteina', 'caloria',
      'risoto', 'lasanha', 'strogonoff', 'pao', 'queijo', 'fruta', 'legume', 'prato', 'cardapio', 'comer'
    ]
  },
  {
    group: 'Programação',
    keywords: [
      'codigo', 'programacao', 'javascript', 'typescript', 'python', 'rust', 'java', 'csharp',
      'html', 'css', 'react', 'node', 'electron', 'api', 'backend', 'frontend', 'banco de dados',
      'sql', 'git', 'github', 'bug', 'refatorar', 'algoritmo', 'funcao', 'classe', 'servidor',
      'deploy', 'docker', 'linux', 'terminal', 'script', 'automacao', 'ollama', 'llm', 'agente',
      'prompt', 'modelo de ia', 'software', 'aplicativo', 'app', 'site', 'web', 'json', 'regex'
    ]
  },
  {
    group: 'Hardware e PC',
    keywords: [
      'notebook', 'computador', 'pc', 'ram', 'vram', 'gpu', 'placa de video', 'rtx', 'gtx',
      'processador', 'cpu', 'ssd', 'hd', 'monitor', 'teclado', 'mouse', 'microfone', 'fone',
      'windows', 'driver', 'fps', 'memoria ram', 'bateria', 'setup', 'hardware'
    ]
  },
  {
    group: 'Trabalho e Negócios',
    keywords: [
      'trabalho', 'empresa', 'cliente', 'clientes', 'venda', 'vendas', 'prospeccao', 'reuniao',
      'contrato', 'proposta', 'orcamento', 'freela', 'freelancer', 'negocio', 'startup', 'produto',
      'marketing', 'campanha', 'leads', 'servico', 'carreira', 'curriculo', 'entrevista', 'equipe', 'prazo'
    ]
  },
  {
    group: 'Estudos',
    keywords: [
      'estudo', 'estudos', 'estudar', 'ingles', 'idioma', 'faculdade', 'curso', 'prova', 'vestibular',
      'concurso', 'livro', 'leitura', 'resumo', 'aprender', 'aula', 'professor', 'tcc', 'artigo',
      'pesquisa', 'matematica', 'fisica', 'historia', 'vocabulario', 'rotina de estudos'
    ]
  },
  {
    group: 'Finanças',
    keywords: [
      'dinheiro', 'financas', 'investimento', 'investir', 'acao', 'acoes', 'renda fixa', 'tesouro',
      'banco', 'cartao', 'divida', 'salario', 'custo', 'despesa', 'faturamento', 'lucro', 'imposto',
      'preco', 'economizar', 'reserva', 'cripto', 'bitcoin'
    ]
  },
  {
    group: 'Saúde e Treino',
    keywords: [
      'saude', 'treino', 'academia', 'musculacao', 'corrida', 'exercicio', 'sono', 'dormir',
      'medico', 'exame', 'remedio', 'alergia', 'vitamina', 'hidratacao', 'alongamento', 'peso', 'postura'
    ]
  },
  {
    group: 'Design e Conteúdo',
    keywords: [
      'design', 'interface', 'ui', 'ux', 'figma', 'logo', 'identidade visual', 'cor preferida',
      'paleta', 'video', 'reel', 'reels', 'instagram', 'tiktok', 'youtube', 'carrossel', 'roteiro',
      'fotografia', 'foto', 'imagem', 'animacao', 'edicao', 'thumb', 'conteudo'
    ]
  },
  {
    group: 'Viagens e Lazer',
    keywords: [
      'viagem', 'viajar', 'hotel', 'voo', 'passagem', 'praia', 'roteiro de viagem', 'ferias',
      'filme', 'serie', 'anime', 'manga', 'jogo', 'game', 'musica', 'banda', 'show', 'hobby'
    ]
  },
  {
    group: 'Projetos',
    keywords: [
      'projeto', 'ratel', 'mvp', 'roadmap', 'lancamento', 'prototipo', 'ideias de nome', 'nome para app'
    ]
  },
  {
    group: 'Preferências Pessoais',
    keywords: [
      'preferida', 'preferido', 'favorita', 'favorito', 'gosto de', 'nao gosto', 'meu nome',
      'minha cor', 'aniversario', 'familia', 'pet', 'cachorro', 'gato', 'estilo pessoal'
    ]
  }
];

function sanitizeFilename(name, fallback = 'Memória') {
  const cleaned = String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
    .replace(/[\[\]#^]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 72)
    .trim();
  return cleaned || fallback;
}

function titleCasePt(text) {
  const minor = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'para', 'por', 'com', 'a', 'o', 'as', 'os', 'um', 'uma', 'sobre']);
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  return words
    .map((w, i) => {
      if (/^[A-Z0-9]{2,}$/.test(w)) return w; // Preserva siglas: RAM, GPU, API, IA, PC
      const lower = w.toLowerCase();
      if (i > 0 && minor.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function deriveSemanticName(userText, answerText = '', chatTitle = '') {
  let raw = String(userText || '').replace(/```[\s\S]*?```/g, '').replace(/\s+/g, ' ').trim();

  // Remove prefixos conversacionais longos para extrair o núcleo da memória
  raw = raw
    .replace(/^(?:oi|ola|ei|ratel|por favor|me diga|me fale|me ajuda|me ajude|voce pode|pode me|quero saber|quero que voce|preciso que voce|lembre que|lembra que|anote que|salve que|guarde que)[,\s:]+/i, '')
    .replace(/^(?:sobre|como fazer|como funciona|qual e|quais sao|o que e)\s+/i, '')
    .replace(/[.!?;:]+$/g, '')
    .trim();

  const candidate = raw.length >= 6 ? raw : String(chatTitle || '').trim();
  const words = candidate.split(/\s+/).filter(Boolean).slice(0, 7);
  let label = words.join(' ').replace(/[,:;.\-–—]+$/g, '').trim();

  if (label.length > 56) {
    label = label.slice(0, 56).replace(/\s+\S*$/, '').trim();
  }

  label = titleCasePt(label);
  return sanitizeFilename(label, 'Memória do Ratel');
}

function detectTopicGroup(userText, answerText = '', chatTitle = '', existingGroups = []) {
  const haystack = normalize(`${chatTitle} ${userText} ${String(answerText || '').slice(0, 320)}`);

  // Primeiro verifica se já existe algum grupo personalizado no cofre cujo nome aparece no texto
  for (const existing of existingGroups || []) {
    const cleanGrp = sanitizeFilename(existing, '');
    if (!cleanGrp) continue;
    const normGrp = normalize(cleanGrp);
    if (normGrp.length >= 4 && haystack.includes(normGrp)) {
      return cleanGrp;
    }
  }

  let bestGroup = null;
  let bestScore = 0;

  for (const rule of TOPIC_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      if (rx.test(haystack)) {
        // Palavras no texto do usuário ou título pesam mais
        const inUser = rx.test(normalize(`${chatTitle} ${userText}`));
        score += inUser ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestGroup = rule.group;
    }
  }

  if (bestGroup && bestScore >= 2) return bestGroup;
  return 'Geral';
}

/**
 * Avaliação determinística rápida (funciona 100% offline e sem atrasar o chat)
 */
function evaluateMemoryDeterministically({ user = '', answer = '', chatTitle = '', existingGroups = [] } = {}) {
  const rawUser = String(user || '').trim();
  const normUser = normalize(rawUser).replace(/[!?.,;:]+/g, '').replace(/\s+/g, ' ').trim();
  const normTitle = normalize(chatTitle || '').replace(/[!?.,;:]+/g, '').trim();

  if (!normUser) {
    return { shouldSave: false, reason: 'Mensagem vazia.' };
  }

  // Rejeita saudações, testes e mensagens descartáveis
  if (TRIVIAL_EXACT.has(normUser)) {
    return { shouldSave: false, reason: 'Mensagem trivial/saudação sem valor de memória.' };
  }
  for (const rx of TRIVIAL_PATTERNS) {
    if (rx.test(normUser)) {
      return { shouldSave: false, reason: 'Interação efêmera ou teste descartável.' };
    }
  }

  // Se o título da conversa for claramente "Testes" e o texto do usuário for curtíssimo/sem substância
  if (/^(?:teste|testes|bom dia|boa tarde|boa noite|oi|ola)$/.test(normTitle) && normUser.length < 28 && !IMPORTANT_PATTERNS.some((rx) => rx.test(normUser))) {
    return { shouldSave: false, reason: 'Conversa de teste sem informação relevante.' };
  }

  const hasImportantSignal = IMPORTANT_PATTERNS.some((rx) => rx.test(rawUser) || rx.test(normUser));
  const wordCount = normUser.split(/\s+/).filter(Boolean).length;

  // Mensagens muito curtas sem sinal de fato pessoal/preferência/nota são ignoradas
  if (!hasImportantSignal && (normUser.length < 14 || wordCount < 3)) {
    return { shouldSave: false, reason: 'Mensagem muito curta sem fato ou preferência relevante.' };
  }

  const memoryName = deriveSemanticName(rawUser, answer, chatTitle);
  const group = detectTopicGroup(rawUser, answer, chatTitle, existingGroups);

  return {
    shouldSave: true,
    reason: hasImportantSignal ? 'Contém fato, preferência, projeto ou informação útil.' : 'Conversa substancial com contexto útil.',
    memoryName,
    group
  };
}

function extractJson(raw = '') {
  const txt = String(raw || '').trim();
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : txt;
  const s = candidate.indexOf('{');
  const e = candidate.lastIndexOf('}');
  if (s === -1 || e <= s) return null;
  try {
    return JSON.parse(candidate.slice(s, e + 1));
  } catch (_) {
    return null;
  }
}

/**
 * Curadoria inteligente via LLM local (Ollama / Qwen):
 * Decide se a interação merece ir para a memória de longo prazo, escolhe um nome
 * limpo e representativo para o arquivo e reutiliza ou cria um grupo temático.
 */
async function curateWithAI({
  user = '',
  answer = '',
  chatTitle = '',
  existingGroups = [],
  ollamaHost = 'http://127.0.0.1:11434',
  model = 'qwen3.5:4b',
  timeoutMs = 18000,
  lanWorker = null
} = {}) {
  const base = evaluateMemoryDeterministically({ user, answer, chatTitle, existingGroups });
  if (!base.shouldSave) {
    return { ...base, curatedBy: 'filter' };
  }

  const groupsHint = existingGroups.length
    ? `Grupos já existentes no cofre (REUTILIZE um deles se o assunto se encaixar, ou crie um novo grupo curto de 1-2 palavras se for um tema novo como "Comida", "Viagens", "Música"): ${existingGroups.join(', ')}`
    : 'Crie um grupo curto de 1 a 2 palavras que represente o tema principal (ex.: "Comida", "Programação", "Hardware e PC", "Trabalho", "Estudos", "Finanças", "Saúde", "Preferências").';

  const curMessages = [
    {
      role: 'system',
      content:
        'Você é o curador de memória de longo prazo do Ratel para o Obsidian. ' +
        'Analise a troca abaixo e decida se vale salvar na memória permanente. ' +
        'REJEITE (shouldSave: false) saudações, testes, agradecimentos, dúvidas genéricas descartáveis ou conversas sem valor futuro. ' +
        'SALVE (shouldSave: true) preferências do usuário, fatos pessoais, projetos, decisões, receitas/gostos, metas, configurações do PC, aprendizados ou notas importantes. ' +
        'Responda APENAS JSON válido: { "shouldSave": boolean, "reason": "motivo curto", "memoryName": "Título curto e claro de 3 a 6 palavras sem códigos nem emojis", "group": "Nome do Grupo Temático (1-2 palavras)", "summary": "Resumo objetivo em 1 a 3 frases do que importa lembrar" }.'
    },
    {
      role: 'user',
      content: `${groupsHint}\n\nTítulo da conversa: ${chatTitle || 'Sem título'}\nUsuário: ${String(user || '').slice(0, 700)}\nRatel: ${String(answer || '').slice(0, 700)}`
    }
  ];

  let rawContent = '';
  if (lanWorker && typeof lanWorker.runAuxiliaryChat === 'function' && lanWorker.isEnabledFor('memories')) {
    try {
      const lanRes = await lanWorker.runAuxiliaryChat({
        task: 'memories',
        messages: curMessages,
        temperature: 0.2,
        maxTokens: 260,
        timeoutMs
      });
      if (lanRes && lanRes.content) rawContent = lanRes.content;
    } catch (_) {}
  }

  const host = String(ollamaHost || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    if (!rawContent) {
      const res = await fetch(`${host}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: model || 'qwen3.5:4b',
          stream: false,
          format: 'json',
          think: false,
          options: { temperature: 0.2, num_predict: 260, num_ctx: 4096 },
          messages: curMessages
        })
      });

      if (!res.ok) return { ...base, curatedBy: 'heuristic' };
      const data = await res.json();
      rawContent = data?.message?.content || '';
    }
    const parsed = extractJson(rawContent);
    if (!parsed || typeof parsed.shouldSave !== 'boolean') {
      return { ...base, curatedBy: 'heuristic' };
    }

    if (!parsed.shouldSave) {
      return {
        shouldSave: false,
        reason: String(parsed.reason || 'Considerado irrelevante pelo curador IA.'),
        curatedBy: 'ai'
      };
    }

    const memoryName = sanitizeFilename(parsed.memoryName || base.memoryName, base.memoryName);
    const group = sanitizeFilename(titleCasePt(parsed.group || base.group), base.group);
    const summary = typeof parsed.summary === 'string' && parsed.summary.trim().length >= 8
      ? parsed.summary.trim().slice(0, 900)
      : null;

    return {
      shouldSave: true,
      reason: String(parsed.reason || base.reason),
      memoryName,
      group,
      summary,
      curatedBy: 'ai'
    };
  } catch (_) {
    return { ...base, curatedBy: 'heuristic' };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  sanitizeFilename,
  titleCasePt,
  deriveSemanticName,
  detectTopicGroup,
  evaluateMemoryDeterministically,
  curateWithAI
};
