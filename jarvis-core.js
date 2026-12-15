/**
 * Ratel — Núcleo Jarvis (EventBus + Máquina de Estados Validada + Roteador de Comandos Instantâneos)
 *
 * Custo zero em repouso: JS puro, UMD (funciona no Electron Renderer e em Node/testes).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RatelJarvisCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  // =========================================================================
  // 1. EVENT BUS (Pub/Sub desacoplado com histórico circular)
  // =========================================================================
  class JarvisEventBus {
    constructor(maxHistory = 60) {
      this._listeners = new Map();
      this._history = [];
      this._maxHistory = Math.max(10, Number(maxHistory) || 60);
    }

    on(eventName, handler) {
      if (!eventName || typeof handler !== 'function') return () => {};
      if (!this._listeners.has(eventName)) {
        this._listeners.set(eventName, new Set());
      }
      const bucket = this._listeners.get(eventName);
      bucket.add(handler);
      return () => {
        bucket.delete(handler);
        if (bucket.size === 0) this._listeners.delete(eventName);
      };
    }

    once(eventName, handler) {
      if (typeof handler !== 'function') return () => {};
      const off = this.on(eventName, (payload, meta) => {
        off();
        handler(payload, meta);
      });
      return off;
    }

    emit(eventName, payload = {}, source = 'system') {
      if (!eventName) return null;
      const entry = {
        event: eventName,
        payload,
        source,
        timestamp: Date.now()
      };
      this._history.push(entry);
      if (this._history.length > this._maxHistory) {
        this._history.shift();
      }

      const targets = [];
      const exact = this._listeners.get(eventName);
      if (exact) exact.forEach((fn) => targets.push(fn));
      const wildcard = this._listeners.get('*');
      if (wildcard) wildcard.forEach((fn) => targets.push(fn));

      for (const fn of targets) {
        try {
          fn(payload, entry);
        } catch (err) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn(`[JarvisEventBus] Erro no listener de "${eventName}":`, err);
          }
        }
      }
      return entry;
    }

    getHistory(limit = 20) {
      const n = Math.max(1, Number(limit) || 20);
      return this._history.slice(-n);
    }

    clear() {
      this._listeners.clear();
      this._history = [];
    }
  }

  // =========================================================================
  // 2. MÁQUINA DE ESTADOS FORMAL (FSM com 7 estados e transições validadas)
  // =========================================================================
  const JarvisState = Object.freeze({
    INICIALIZANDO: 'INICIALIZANDO',
    REPOUSO: 'REPOUSO',
    ATIVADO: 'ATIVADO',
    OUVINDO: 'OUVINDO',
    PROCESSANDO: 'PROCESSANDO',
    FALANDO: 'FALANDO',
    ERRO: 'ERRO'
  });

  const STATE_META = Object.freeze({
    INICIALIZANDO: { label: 'Inicializando', color: '#f59e0b', short: 'INIT' },
    REPOUSO: { label: 'Repouso', color: '#64748b', short: 'STANDBY' },
    ATIVADO: { label: 'Ativado', color: '#22c55e', short: 'ATIVO' },
    OUVINDO: { label: 'Ouvindo…', color: '#06b6d4', short: 'OUVINDO' },
    PROCESSANDO: { label: 'Processando…', color: '#a855f7', short: 'PENSANDO' },
    FALANDO: { label: 'Falando…', color: '#3b82f6', short: 'FALANDO' },
    ERRO: { label: 'Erro', color: '#ef4444', short: 'ERRO' }
  });

  const VALID_TRANSITIONS = Object.freeze({
    INICIALIZANDO: [JarvisState.REPOUSO, JarvisState.ATIVADO, JarvisState.ERRO],
    REPOUSO: [JarvisState.ATIVADO, JarvisState.OUVINDO, JarvisState.PROCESSANDO, JarvisState.FALANDO, JarvisState.ERRO],
    ATIVADO: [JarvisState.REPOUSO, JarvisState.OUVINDO, JarvisState.PROCESSANDO, JarvisState.FALANDO, JarvisState.ERRO],
    OUVINDO: [JarvisState.PROCESSANDO, JarvisState.ATIVADO, JarvisState.REPOUSO, JarvisState.FALANDO, JarvisState.ERRO],
    PROCESSANDO: [JarvisState.FALANDO, JarvisState.ATIVADO, JarvisState.REPOUSO, JarvisState.ERRO],
    FALANDO: [JarvisState.ATIVADO, JarvisState.OUVINDO, JarvisState.REPOUSO, JarvisState.ERRO],
    ERRO: [JarvisState.REPOUSO, JarvisState.ATIVADO, JarvisState.INICIALIZANDO]
  });

  class JarvisStateMachine {
    constructor(bus = null, initialState = JarvisState.INICIALIZANDO) {
      this.bus = bus || new JarvisEventBus();
      this._state = JarvisState[initialState] ? initialState : JarvisState.INICIALIZANDO;
      this._enteredAt = Date.now();
      this._history = [
        { from: null, to: this._state, reason: 'boot', timestamp: this._enteredAt }
      ];
    }

    get state() {
      return this._state;
    }

    getMeta(state = this._state) {
      return STATE_META[state] || STATE_META.REPOUSO;
    }

    timeInStateMs() {
      return Math.max(0, Date.now() - this._enteredAt);
    }

    canTransitionTo(nextState) {
      if (!JarvisState[nextState]) return false;
      if (nextState === this._state) return true;
      const allowed = VALID_TRANSITIONS[this._state] || [];
      return allowed.includes(nextState);
    }

    transition(nextState, reason = '', { force = false } = {}) {
      if (!JarvisState[nextState]) {
        return { ok: false, error: `Estado inválido: ${nextState}`, state: this._state };
      }
      if (nextState === this._state) {
        return { ok: true, unchanged: true, state: this._state };
      }
      if (!force && !this.canTransitionTo(nextState)) {
        this.bus.emit(
          'fsm_rejected',
          { from: this._state, to: nextState, reason },
          'fsm'
        );
        return {
          ok: false,
          error: `Transição bloqueada: ${this._state} → ${nextState}`,
          state: this._state
        };
      }

      const previous = this._state;
      this._state = nextState;
      this._enteredAt = Date.now();
      const record = {
        from: previous,
        to: nextState,
        reason: String(reason || ''),
        forced: Boolean(force),
        timestamp: this._enteredAt
      };
      this._history.push(record);
      if (this._history.length > 30) this._history.shift();

      this.bus.emit(
        'state_changed',
        { ...record, meta: this.getMeta(nextState) },
        'fsm'
      );
      return { ok: true, from: previous, to: nextState, state: nextState };
    }

    getHistory(limit = 15) {
      const n = Math.max(1, Number(limit) || 15);
      return this._history.slice(-n);
    }
  }

  // =========================================================================
  // 3. ROTEADOR DE COMANDOS INSTANTÂNEOS (Regex + Prioridade, 0ms sem IA)
  // =========================================================================
  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function normalizeCommandInput(raw) {
    let text = String(raw || '').trim();
    if (!text) return '';
    // Remove prefixo opcional de wake word ("ratel ...", "ei ratel, ...", "jarvis ...")
    text = text.replace(/^(?:(?:ei|oi|ol[aá]|hey|ok)\s+)?(?:ratel|rat[eé]l|jarvis)[,:\s-]+/i, '').trim();
    return text;
  }

  const APP_ALIASES = Object.freeze([
    { key: 'vscode', label: 'VS Code', re: /\b(?:vs\s*code|vscode|visual\s+studio\s+code)\b/i },
    { key: 'terminal', label: 'Terminal', re: /\b(?:terminal|windows\s+terminal|powershell|prompt|cmd)\b/i },
    { key: 'explorer', label: 'Explorador de Arquivos', re: /\b(?:explorador(?:\s+de\s+arquivos)?|arquivos|explorer|pastas)\b/i },
    { key: 'calc', label: 'Calculadora', re: /\b(?:calculadora|calc)\b/i },
    { key: 'notepad', label: 'Bloco de Notas', re: /\b(?:bloco\s+de\s+notas|notepad)\b/i },
    { key: 'spotify', label: 'Spotify', re: /\b(?:spotify)\b/i },
    { key: 'youtube', label: 'YouTube', re: /\b(?:youtube)\b/i },
    { key: 'gmail', label: 'Gmail', re: /\b(?:gmail|e-?mail)\b/i },
    { key: 'github', label: 'GitHub', re: /\b(?:github|git\s*hub)\b/i },
    { key: 'chrome', label: 'Chrome', re: /\b(?:chrome|google\s+chrome)\b/i },
    { key: 'edge', label: 'Edge', re: /\b(?:edge|microsoft\s+edge)\b/i },
    { key: 'browser', label: 'Navegador', re: /\b(?:navegador|browser|google)\b/i }
  ]);

  const ENV_MODES = Object.freeze({
    dev: { label: 'Modo Dev', apps: ['vscode', 'terminal', 'browser'] },
    foco: { label: 'Modo Foco', apps: ['vscode'] },
    gamer: { label: 'Modo Gamer', apps: ['spotify'] }
  });

  // Perguntas conceituais/explicativas NUNCA devem ser interceptadas como comandos de hardware
  const QUESTION_GUARD_RE = /^(?:o\s+que\s+(?:e|eh|sao)|como\s+(?:funciona|fazer|criar|posso|configurar)|por\s*que|me\s+expli(?:que|ca)|expli(?:que|ca)|escreva|crie|gere|fa[cç]a\s+um|traduza|resuma|analise)\b/i;

  function formatLocalTime(now = new Date()) {
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `Agora são **${hh}:${mm}**.`;
  }

  function formatLocalDate(now = new Date()) {
    try {
      const formatted = now.toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      });
      return `Hoje é **${formatted}**.`;
    } catch (_) {
      return `Hoje é **${now.toISOString().slice(0, 10)}**.`;
    }
  }

  class JarvisCommandRouter {
    constructor() {
      this._rules = [];
      this._registerDefaultRules();
    }

    register(rule) {
      this._rules.push(rule);
      this._rules.sort((a, b) => (a.priority || 100) - (b.priority || 100));
    }

    _registerDefaultRules() {
      // 10 — Hora / Data (local puro, 0ms)
      this.register({
        id: 'time_now',
        category: 'clock',
        priority: 10,
        test: (norm) =>
          /^(?:que\s+horas?(?:\s+sao)?|qual\s+(?:e\s+)?a\s+hora|me\s+diz(?:e)?\s+as\s+horas|horas?)[?!.\s]*$/i.test(norm),
        build: () => ({
          action: 'clock_time',
          params: {},
          localText: () => formatLocalTime(new Date()),
          spokenText: () => {
            const d = new Date();
            return `Agora são ${d.getHours()} horas e ${d.getMinutes()} minutos.`;
          }
        })
      });

      this.register({
        id: 'date_today',
        category: 'clock',
        priority: 11,
        test: (norm) =>
          /^(?:que\s+dia\s+(?:e\s+hoje|estamos)|qual\s+(?:e\s+)?a\s+data(?:\s+de\s+hoje)?|data\s+de\s+hoje)[?!.\s]*$/i.test(norm),
        build: () => ({
          action: 'clock_date',
          params: {},
          localText: () => formatLocalDate(new Date()),
          spokenText: () => formatLocalDate(new Date()).replace(/\*\*/g, '')
        })
      });

      // 20 — Mídia / Spotify (Win32 media keys)
      this.register({
        id: 'media_next',
        category: 'media',
        priority: 20,
        test: (norm) =>
          /^(?:proxima\s+musica|pular\s+(?:a\s+)?musica|passar\s+(?:a\s+)?musica|avancar\s+musica|next\s+track|spotify\s+proxima)[!.\s]*$/i.test(norm),
        build: () => ({ action: 'media', params: { command: 'next' }, label: 'Próxima música' })
      });

      this.register({
        id: 'media_previous',
        category: 'media',
        priority: 21,
        test: (norm) =>
          /^(?:musica\s+anterior|voltar\s+(?:a\s+)?musica|anterior\s+musica|previous\s+track|spotify\s+anterior)[!.\s]*$/i.test(norm),
        build: () => ({ action: 'media', params: { command: 'previous' }, label: 'Música anterior' })
      });

      this.register({
        id: 'media_play_pause',
        category: 'media',
        priority: 22,
        test: (norm) =>
          /^(?:(?:tocar|dar\s+play(?:\s+na)?|continuar|retomar|pausar|parar)(?:\s+a)?\s+musica|play\s+spotify|pausar\s+spotify|play\s*\/\s*pause|pausar\s+midia|retomar\s+midia)[!.\s]*$/i.test(norm),
        build: (norm) => ({
          action: 'media',
          params: { command: /pausar|parar/i.test(norm) ? 'pause' : 'play_pause' },
          label: /pausar|parar/i.test(norm) ? 'Pausar mídia' : 'Reproduzir / Pausar mídia'
        })
      });

      // 30 — Volume do Windows
      this.register({
        id: 'volume_set',
        category: 'hardware',
        priority: 30,
        test: (norm) =>
          /^(?:(?:colocar|coloque|definir|defina|ajustar|ajuste|mudar|mude|deixar|deixe|por|ponha)\s+(?:o\s+)?)?volume\s+(?:para|em|no|a)?\s*(\d{1,3})\s*%?[!.\s]*$/i.test(norm),
        build: (norm) => {
          const m = norm.match(/(\d{1,3})/);
          const level = Math.max(0, Math.min(100, Number(m ? m[1] : 50)));
          return { action: 'volume', params: { command: 'set', value: level }, label: `Volume ${level}%` };
        }
      });

      this.register({
        id: 'volume_mute',
        category: 'hardware',
        priority: 31,
        test: (norm) =>
          /^(?:(?:mutar|mute|silenciar|tirar\s+o\s+som|sem\s+som)(?:\s+(?:o\s+)?(?:som|audio|volume|pc))?|(?:desmutar|ativar\s+(?:o\s+)?som|voltar\s+(?:o\s+)?som|tirar\s+do\s+mudo))[!.\s]*$/i.test(norm),
        build: (norm) => {
          const unmute = /desmutar|ativar|voltar|tirar\s+do\s+mudo/i.test(norm);
          return {
            action: 'volume',
            params: { command: unmute ? 'unmute' : 'mute' },
            label: unmute ? 'Desmutar áudio' : 'Mutar áudio'
          };
        }
      });

      this.register({
        id: 'volume_step',
        category: 'hardware',
        priority: 32,
        test: (norm) =>
          /^(?:(?:aumentar|aumenta|aumente|subir|sobe|mais)\s+(?:o\s+)?volume|(?:diminuir|diminui|diminua|abaixar|abaixa|abaixe|baixar|baixa|menos)\s+(?:o\s+)?volume|volume\s+(?:maximo|minimo|mais|menos))[!.\s]*$/i.test(norm),
        build: (norm) => {
          if (/maximo/i.test(norm)) return { action: 'volume', params: { command: 'set', value: 100 }, label: 'Volume 100%' };
          if (/minimo/i.test(norm)) return { action: 'volume', params: { command: 'set', value: 10 }, label: 'Volume 10%' };
          const up = /aument|subir|sobe|mais/i.test(norm);
          return {
            action: 'volume',
            params: { command: up ? 'up' : 'down' },
            label: up ? 'Aumentar volume' : 'Diminuir volume'
          };
        }
      });

      // 35 — Brilho da Tela
      this.register({
        id: 'brightness_set',
        category: 'hardware',
        priority: 35,
        test: (norm) =>
          /^(?:(?:colocar|coloque|definir|defina|ajustar|ajuste|mudar|mude|deixar|deixe)\s+(?:o\s+)?)?brilho(?:\s+da\s+tela)?\s+(?:para|em|no|a)?\s*(\d{1,3})\s*%?[!.\s]*$/i.test(norm),
        build: (norm) => {
          const m = norm.match(/(\d{1,3})/);
          const level = Math.max(0, Math.min(100, Number(m ? m[1] : 60)));
          return { action: 'brightness', params: { command: 'set', value: level }, label: `Brilho ${level}%` };
        }
      });

      this.register({
        id: 'brightness_step',
        category: 'hardware',
        priority: 36,
        test: (norm) =>
          /^(?:(?:aumentar|aumenta|aumente|subir|sobe|mais)\s+(?:o\s+)?brilho(?:\s+da\s+tela)?|(?:diminuir|diminui|diminua|abaixar|abaixa|abaixe|baixar|baixa|menos)\s+(?:o\s+)?brilho(?:\s+da\s+tela)?|brilho(?:\s+da\s+tela)?\s+(?:maximo|minimo|mais|menos))[!.\s]*$/i.test(norm),
        build: (norm) => {
          if (/maximo/i.test(norm)) return { action: 'brightness', params: { command: 'set', value: 100 }, label: 'Brilho 100%' };
          if (/minimo/i.test(norm)) return { action: 'brightness', params: { command: 'set', value: 10 }, label: 'Brilho 10%' };
          const up = /aument|subir|sobe|mais/i.test(norm);
          return {
            action: 'brightness',
            params: { command: up ? 'up' : 'down' },
            label: up ? 'Aumentar brilho' : 'Diminuir brilho'
          };
        }
      });

      // 40 — Status instantâneo de Hardware (CPU / RAM / Disco / GPU / Bateria)
      this.register({
        id: 'hardware_status',
        category: 'hardware',
        priority: 40,
        test: (norm) =>
          /^(?:status(?:\s+do\s+(?:pc|sistema|hardware|notebook))?|diagnostico(?:\s+rapido)?|como\s+esta\s+(?:a\s+)?(?:ram|cpu|gpu|bateria|o\s+pc|o\s+sistema)|quanto\s+(?:de\s+)?(?:ram|memoria|cpu|gpu|vram|bateria)(?:\s+(?:livre|sobrando|tenho|esta\s+usando))?|uso\s+de\s+(?:cpu|ram|gpu|memoria))[?!.\s]*$/i.test(norm),
        build: () => ({ action: 'hardware_status', params: {}, label: 'Status do PC' })
      });

      // 45 — Perfis / Modos de ambiente (Jarvis V2)
      this.register({
        id: 'env_mode',
        category: 'apps',
        priority: 45,
        test: (norm) =>
          /^(?:ativar\s+|iniciar\s+|abrir\s+)?modo\s+(dev|foco|gamer)[!.\s]*$/i.test(norm),
        build: (norm) => {
          const m = norm.match(/modo\s+(dev|foco|gamer)/i);
          const mode = (m ? m[1] : 'dev').toLowerCase();
          return {
            action: 'open_mode',
            params: { mode, apps: ENV_MODES[mode]?.apps || [] },
            label: ENV_MODES[mode]?.label || `Modo ${mode}`
          };
        }
      });

      // 50 — Abrir aplicativos ou sites conhecidos
      this.register({
        id: 'open_app',
        category: 'apps',
        priority: 50,
        test: (norm) => {
          if (!/^(?:abrir|abre|abra|iniciar|inicia|executar)\s+(?:o\s+|a\s+)?/i.test(norm)) return false;
          return APP_ALIASES.some((a) => a.re.test(norm));
        },
        build: (norm) => {
          const found = APP_ALIASES.find((a) => a.re.test(norm));
          return {
            action: 'open_app',
            params: { app: found.key, label: found.label },
            label: `Abrir ${found.label}`
          };
        }
      });

      // 55 — Pesquisa rápida no Google pelo navegador
      this.register({
        id: 'web_search',
        category: 'web',
        priority: 55,
        test: (norm) =>
          /^(?:pesquisar|pesquise|pesquisa|buscar\s+no\s+google|pesquisar\s+no\s+google)\s+\S+/i.test(norm),
        build: (_norm, originalClean) => {
          const query = originalClean
            .replace(/^(?:pesquisar|pesquise|pesquisa|buscar)\s+(?:no\s+google\s+)?/i, '')
            .trim();
          return {
            action: 'web_search',
            params: { query },
            label: `Pesquisar "${query}"`
          };
        }
      });
    }

    match(rawText) {
      const cleaned = normalizeCommandInput(rawText);
      if (!cleaned || cleaned.length > 140 || cleaned.includes('\n')) {
        return { matched: false };
      }
      const norm = stripAccents(cleaned).toLowerCase().trim();
      if (!norm || QUESTION_GUARD_RE.test(norm)) {
        return { matched: false };
      }

      for (const rule of this._rules) {
        if (rule.test(norm, cleaned)) {
          const built = rule.build(norm, cleaned);
          return {
            matched: true,
            id: rule.id,
            category: rule.category,
            priority: rule.priority,
            cleanedText: cleaned,
            ...built
          };
        }
      }
      return { matched: false };
    }
  }

  return {
    JarvisEventBus,
    JarvisState,
    STATE_META,
    VALID_TRANSITIONS,
    JarvisStateMachine,
    JarvisCommandRouter,
    APP_ALIASES,
    ENV_MODES,
    stripAccents,
    normalizeCommandInput,
    formatLocalTime,
    formatLocalDate
  };
});
