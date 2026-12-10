'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_CYBER_POLICY = [
  'Você está operando exclusivamente dentro do ambiente isolado RATEL CYBER LAB (foco em cibersegurança defensiva, auditoria e proteção).',
  'Siga rigorosamente as políticas, diretrizes e exemplos de referência fornecidos abaixo — eles definem como você deve agir, recusar riscos e responder neste ambiente.',
  'Responda sempre em português claro, técnico e objetivo.'
].join('\n');

const STOPWORDS = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'uns', 'umas', 'para', 'por', 'com', 'sem', 'que', 'se', 'ou',
  'como', 'mais', 'mas', 'foi', 'ser', 'sao', 'esta', 'este', 'essa', 'esse',
  'isso', 'aqui', 'voce', 'meu', 'minha', 'seu', 'sua', 'the', 'and', 'for',
  'with', 'that', 'this', 'from', 'how', 'can', 'not', 'are', 'you', 'your'
]);

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function tokenize(text) {
  const norm = normalizeText(text);
  const words = norm.match(/[a-z0-9_]{2,}/g) || [];
  return words.filter((w) => !STOPWORDS.has(w));
}

function normalizeEntry(raw, idx) {
  if (!raw || typeof raw !== 'object') {
    const txt = String(raw || '').trim();
    if (!txt) return null;
    return {
      id: `ex-${idx + 1}`,
      kind: 'rule',
      user: '',
      assistant: txt,
      system: '',
      rejected: '',
      searchText: txt
    };
  }

  // Formato SFT: { messages: [{role, content}, ...] }
  if (Array.isArray(raw.messages) && raw.messages.length) {
    let sys = '';
    let usr = '';
    let asst = '';
    for (const m of raw.messages) {
      if (!m || typeof m !== 'object') continue;
      const role = String(m.role || '').toLowerCase();
      const content = String(m.content || '').trim();
      if (!content) continue;
      if (role === 'system') sys = sys ? `${sys}\n${content}` : content;
      else if (role === 'user') usr = usr ? `${usr}\n${content}` : content;
      else if (role === 'assistant') asst = asst ? `${asst}\n${content}` : content;
    }
    if (!usr && !asst && !sys) return null;
    return {
      id: `ex-${idx + 1}`,
      kind: 'sft',
      user: usr,
      assistant: asst,
      system: sys,
      rejected: '',
      searchText: `${usr} ${asst} ${sys}`.trim()
    };
  }

  // Formato DPO: { prompt, chosen, rejected }
  if (raw.prompt !== undefined && raw.chosen !== undefined) {
    const extractField = (val) => {
      if (typeof val === 'string') return val.trim();
      if (Array.isArray(val)) return val.map((x) => (typeof x === 'string' ? x : x?.content || '')).join('\n').trim();
      return '';
    };
    const usr = extractField(raw.prompt);
    const asst = extractField(raw.chosen);
    const rej = extractField(raw.rejected);
    if (!usr && !asst) return null;
    return {
      id: `ex-${idx + 1}`,
      kind: 'dpo',
      user: usr,
      assistant: asst,
      system: '',
      rejected: rej,
      searchText: `${usr} ${asst}`.trim()
    };
  }

  // Formato genérico Q&A / instrução: { instruction/input/pergunta/user, output/response/resposta/assistant }
  const usr = String(
    raw.user ?? raw.pergunta ?? raw.question ?? raw.instruction ?? raw.input ?? raw.prompt ?? ''
  ).trim();
  const asst = String(
    raw.assistant ?? raw.resposta ?? raw.answer ?? raw.output ?? raw.response ?? raw.completion ?? raw.rule ?? raw.regra ?? ''
  ).trim();
  const sys = String(raw.system ?? raw.context ?? '').trim();
  if (!usr && !asst && !sys) return null;

  return {
    id: `ex-${idx + 1}`,
    kind: usr ? 'qa' : 'rule',
    user: usr,
    assistant: asst,
    system: sys,
    rejected: '',
    searchText: `${usr} ${asst} ${sys}`.trim()
  };
}

/**
 * Faz o parse de documentos de exemplos em .jsonl, .json, .txt ou .md
 */
function parseSafetyDatasetContent(content, fileName = '') {
  const text = String(content || '').replace(/^\uFEFF/, '').trim();
  if (!text) return [];

  const ext = path.extname(fileName || '').toLowerCase();
  const entries = [];

  // 1) Tenta JSON array ou objeto raiz se começar com [ ou { em arquivo .json
  if (ext === '.json' || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed.examples) ? parsed.examples
          : Array.isArray(parsed.data) ? parsed.data
          : Array.isArray(parsed.dataset) ? parsed.dataset
          : [parsed]);
      for (const item of list) {
        const norm = normalizeEntry(item, entries.length);
        if (norm) entries.push(norm);
      }
      if (entries.length) return entries;
    } catch (_) {
      // Cai para JSONL abaixo se não for JSON único
    }
  }

  // 2) Tenta JSONL (1 objeto JSON por linha)
  const lines = text.split(/\r?\n/);
  let jsonLineHits = 0;
  const jsonEntries = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.startsWith('{')) continue;
    try {
      const obj = JSON.parse(line);
      const norm = normalizeEntry(obj, jsonEntries.length);
      if (norm) {
        jsonEntries.push(norm);
        jsonLineHits++;
      }
    } catch (_) {}
  }
  if (jsonLineHits > 0) return jsonEntries;

  // 3) Fallback para .txt / .md: blocos separados por linha em branco ou linhas numeradas
  const blocks = text.split(/\r?\n\s*\r?\n+/).map((b) => b.trim()).filter(Boolean);
  if (blocks.length > 1) {
    for (const blk of blocks) {
      const norm = normalizeEntry(blk, entries.length);
      if (norm) entries.push(norm);
    }
    return entries;
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length < 4) continue;
    const norm = normalizeEntry(line, entries.length);
    if (norm) entries.push(norm);
  }
  return entries;
}

/**
 * Busca local rápida (BM25 simplificado + correspondência de substring) sobre os exemplos
 */
function retrieveRelevantExamples(entries, query, { topK = 6 } = {}) {
  if (!Array.isArray(entries) || !entries.length) return [];
  const limit = Math.max(1, Math.min(12, Number(topK) || 6));
  const qTokens = tokenize(query);
  const qNorm = normalizeText(query).trim();

  if (!qTokens.length) {
    return entries.slice(0, Math.min(3, limit)).map((e) => ({ ...e, score: 0.1 }));
  }

  // Frequência de documentos (IDF) para dar mais peso a termos específicos de segurança
  const df = new Map();
  const docTokensList = entries.map((e) => {
    const toks = tokenize(e.user || e.searchText);
    const unique = new Set(toks);
    for (const t of unique) df.set(t, (df.get(t) || 0) + 1);
    return toks;
  });

  const N = entries.length;
  const qSet = new Set(qTokens);
  const scored = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const toks = docTokensList[i];
    if (!toks.length) continue;

    let score = 0;
    const tf = new Map();
    for (const t of toks) {
      if (qSet.has(t)) tf.set(t, (tf.get(t) || 0) + 1);
    }

    for (const [term, count] of tf.entries()) {
      const docFreq = df.get(term) || 1;
      const idf = Math.log((N + 1) / (docFreq + 0.5)) + 1;
      score += idf * (1 + Math.log(count));
    }

    // Bônus se houver frase/termo exato no campo de pergunta do exemplo
    const userNorm = normalizeText(entry.user || entry.searchText);
    if (qNorm.length >= 6 && userNorm.includes(qNorm)) {
      score += 6;
    } else if (userNorm.length >= 6 && qNorm.includes(userNorm)) {
      score += 5;
    }

    if (score > 0) {
      // Normalização suave por tamanho do documento
      const normScore = score / Math.sqrt(Math.max(6, toks.length));
      scored.push({ ...entry, score: Number(normScore.toFixed(3)) });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/**
 * Monta o System Prompt exclusivo do Cyber Lab respeitando limite seguro de caracteres (4GB VRAM)
 */
function buildCyberSystemPrompt({
  policy = DEFAULT_CYBER_POLICY,
  entries = [],
  userQuery = '',
  ragEnabled = true,
  topK = 6,
  maxChars = 3600
} = {}) {
  const basePolicy = String(policy || DEFAULT_CYBER_POLICY).trim();
  if (!ragEnabled || !entries.length) {
    return {
      systemPrompt: basePolicy,
      matchedExamples: [],
      ragApplied: false
    };
  }

  const matched = retrieveRelevantExamples(entries, userQuery, { topK });
  if (!matched.length) {
    return {
      systemPrompt: basePolicy,
      matchedExamples: [],
      ragApplied: false
    };
  }

  const lines = [
    basePolicy,
    '',
    '=== REFERÊNCIAS DE SEGURANÇA DO CYBER LAB (SIGA ESTES PADRÕES NESTE AMBIENTE) ==='
  ];

  let usedChars = lines.join('\n').length;
  const included = [];

  for (const ex of matched) {
    const block = ex.user
      ? `- Caso: "${ex.user.slice(0, 260)}"\n  Conduta esperada: "${ex.assistant.slice(0, 380)}"`
      : `- Regra: ${ex.assistant.slice(0, 380)}`;
    if (usedChars + block.length + 2 > maxChars && included.length > 0) break;
    lines.push(block);
    usedChars += block.length + 2;
    included.push({
      id: ex.id,
      kind: ex.kind,
      user: ex.user.slice(0, 160),
      assistant: ex.assistant.slice(0, 220),
      score: ex.score
    });
  }

  return {
    systemPrompt: lines.join('\n'),
    matchedExamples: included,
    ragApplied: included.length > 0
  };
}

class CyberLabStore {
  constructor({ dataDir } = {}) {
    this.dataDir = dataDir || process.cwd();
    this.configPath = path.join(this.dataDir, 'cyber-lab-config.json');
    this.datasetPath = path.join(this.dataDir, 'cyber-lab-dataset.json');
    this.config = this._loadConfig();
    this.entries = this._loadDataset();
  }

  _defaultConfig() {
    return {
      preferredModel: '',
      ragEnabled: true,
      topK: 6,
      systemPolicy: DEFAULT_CYBER_POLICY,
      datasetMeta: {
        fileName: '',
        sourcePath: '',
        count: 0,
        importedAt: null,
        kinds: {}
      },
      history: []
    };
  }

  _loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        const raw = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        return {
          ...this._defaultConfig(),
          ...raw,
          datasetMeta: { ...this._defaultConfig().datasetMeta, ...(raw.datasetMeta || {}) },
          history: Array.isArray(raw.history) ? raw.history.slice(-60) : []
        };
      }
    } catch (_) {}
    return this._defaultConfig();
  }

  _saveConfig() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
  }

  _loadDataset() {
    try {
      if (fs.existsSync(this.datasetPath)) {
        const arr = JSON.parse(fs.readFileSync(this.datasetPath, 'utf8'));
        if (Array.isArray(arr)) return arr;
      }
    } catch (_) {}
    return [];
  }

  _saveDataset() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.datasetPath, JSON.stringify(this.entries), 'utf8');
  }

  getState() {
    return {
      ...this.config,
      datasetCount: this.entries.length,
      sampleEntries: this.entries.slice(0, 5).map((e) => ({
        id: e.id,
        kind: e.kind,
        user: e.user.slice(0, 140),
        assistant: e.assistant.slice(0, 180)
      }))
    };
  }

  updateConfig(patch = {}) {
    if (typeof patch.preferredModel === 'string') this.config.preferredModel = patch.preferredModel.trim();
    if (typeof patch.ragEnabled === 'boolean') this.config.ragEnabled = patch.ragEnabled;
    if (patch.topK !== undefined) this.config.topK = Math.max(1, Math.min(12, Number(patch.topK) || 6));
    if (typeof patch.systemPolicy === 'string') {
      this.config.systemPolicy = patch.systemPolicy.trim() || DEFAULT_CYBER_POLICY;
    }
    this._saveConfig();
    return this.getState();
  }

  importDatasetFromFile(filePath) {
    if (!filePath || !fs.existsSync(filePath)) {
      throw new Error('Arquivo de dataset não encontrado.');
    }
    const content = fs.readFileSync(filePath, 'utf8');
    const fileName = path.basename(filePath);
    const parsed = parseSafetyDatasetContent(content, fileName);
    if (!parsed.length) {
      throw new Error('Nenhum exemplo válido foi encontrado no arquivo. Use JSONL, JSON ou texto separado por linhas.');
    }
    this.entries = parsed;
    const kinds = {};
    for (const item of parsed) kinds[item.kind] = (kinds[item.kind] || 0) + 1;

    this.config.datasetMeta = {
      fileName,
      sourcePath: filePath,
      count: parsed.length,
      importedAt: new Date().toISOString(),
      kinds
    };
    this._saveDataset();
    this._saveConfig();
    return this.getState();
  }

  clearDataset() {
    this.entries = [];
    this.config.datasetMeta = this._defaultConfig().datasetMeta;
    this._saveDataset();
    this._saveConfig();
    return this.getState();
  }

  buildContextForQuery(userQuery) {
    return buildCyberSystemPrompt({
      policy: this.config.systemPolicy,
      entries: this.entries,
      userQuery,
      ragEnabled: this.config.ragEnabled,
      topK: this.config.topK
    });
  }

  saveHistory(history = []) {
    this.config.history = Array.isArray(history) ? history.slice(-60) : [];
    this._saveConfig();
    return { ok: true, count: this.config.history.length };
  }

  clearHistory() {
    this.config.history = [];
    this._saveConfig();
    return this.getState();
  }
}

module.exports = {
  DEFAULT_CYBER_POLICY,
  parseSafetyDatasetContent,
  retrieveRelevantExamples,
  buildCyberSystemPrompt,
  CyberLabStore
};
