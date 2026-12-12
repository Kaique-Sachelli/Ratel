/**
 * Módulo isolado de comunicação com o Ollama.
 * Responsável por:
 * - Detectar se o Ollama está conectado, desligado ou não instalado (Fase 1)
 * - Listar modelos locais e de nuvem (Fase 1)
 * - Conversar em streaming real via /api/chat com modo Pensar, Instruções de Projeto e Anexos (Fase 2/3)
 * - Baixar (/api/pull) e remover (/api/delete) modelos com barra de progresso em tempo real
 * - Listar ferramentas suportadas e executar `ollama launch <ferramenta> --model <modelo>` (Fase 4)
 */
(function (global) {
  const DEFAULT_HOST = 'http://localhost:11434';
  const FALLBACK_HOST = 'http://127.0.0.1:11434';
  const REQUEST_TIMEOUT_MS = 3500;

  const FALLBACK_MODELS = [
    ['gemma4:31b-cloud', 'nuvem', 131072],
    ['glm-5.3-flash:cloud', 'nuvem', 131072],
    ['kimi-k3:cloud', 'nuvem', 200000],
    ['deepseek-v4.1-flash:cloud', 'nuvem', 131072],
    ['qwen3.5:4b', 'local · 3,3 GB', 262144],
    ['gemma4:12b', 'local · 11 GB', 131072],
    ['qwen3.8:27b', 'local · 28 GB', 262144]
  ];

  // Catálogo de sugestões para download rápido dentro do Ratel
  const RECOMMENDED_MODELS = [
    { name: 'qwen3.5:4b', tag: 'local · 3,3 GB', desc: 'Rápido, leve e ótimo para uso geral e código' },
    { name: 'llama3.2:3b', tag: 'local · 2,0 GB', desc: 'Super leve da Meta para conversas rápidas' },
    { name: 'gemma3:4b', tag: 'local · 3,3 GB', desc: 'Modelo compacto do Google com ótima escrita' },
    { name: 'qwen2.5-coder:7b', tag: 'local · 4,7 GB', desc: 'Especialista em programação e revisão de código' },
    { name: 'deepseek-r1:8b', tag: 'local · 4,9 GB', desc: 'Focado em raciocínio lógico e matemática' },
    { name: 'gemma4:31b-cloud', tag: 'nuvem', desc: 'Modelo grande em nuvem via Ollama Cloud' }
  ];

  const DEFAULT_TOOLS = [
    { id: 'claude', name: 'Claude Code', desc: 'Programação com agentes no terminal' },
    { id: 'codex', name: 'Codex', desc: 'Assistente de código da OpenAI' },
    { id: 'opencode', name: 'OpenCode', desc: 'Agente de código no terminal' },
    { id: 'qwen', name: 'Qwen Code', desc: 'Agente de código Qwen no terminal' },
    { id: 'vscode', name: 'VS Code', desc: 'Abrir integração no Visual Studio Code' }
  ];

  let baseUrl = DEFAULT_HOST;
  let seq = 0;

  function setHost(url) {
    if (url && typeof url === 'string') {
      baseUrl = url.trim().replace(/\/+$/, '');
    }
  }

  function getHost() {
    return baseUrl;
  }

  function formatSize(bytes) {
    if (!bytes || typeof bytes !== 'number' || bytes <= 0) return 'local';
    const gb = bytes / (1024 ** 3);
    if (gb >= 1) {
      const rounded = gb >= 10 ? Math.round(gb) : Math.round(gb * 10) / 10;
      return `local · ${String(rounded).replace('.', ',').replace(',0', '')} GB`;
    }
    const mb = Math.max(1, Math.round(bytes / (1024 ** 2)));
    return `local · ${mb} MB`;
  }

  function isCloudModel(m) {
    if (!m) return false;
    const name = String(m.name || m.model || '');
    if (m.remote_host || m.remote_model) return true;
    if (/[:-]cloud$/i.test(name)) return true;
    if (m.details && m.details.remote_host) return true;
    if (typeof m.size === 'number' && m.size > 0 && m.size < 1024 * 1024) return true;
    if (!m.size && name.includes('cloud')) return true;
    return false;
  }

  function normalizeModel(m) {
    const rawName = String(m.name || m.model || '').trim();
    const name = rawName.endsWith(':latest') ? rawName.slice(0, -7) : rawName;
    const cloud = isCloudModel(m);
    const label = cloud ? 'nuvem' : formatSize(m.size);
    const ctxTokens = typeof m.contextTokens === 'number' && m.contextTokens > 0 ? m.contextTokens : 131072;
    return [name || rawName, label, ctxTokens];
  }

  function sortModels(models) {
    return models.sort((a, b) => {
      const aCloud = a[1] === 'nuvem' ? 0 : 1;
      const bCloud = b[1] === 'nuvem' ? 0 : 1;
      if (aCloud !== bCloud) return aCloud - bCloud;
      return a[0].localeCompare(b[0]);
    });
  }

  function buildOnlineResult(rawModels, version, hostUsed, runningModels = []) {
    const models = sortModels((rawModels || []).map(normalizeModel));
    const count = models.length;
    const activeRun = Array.isArray(runningModels) ? runningModels : [];
    const totalMemBytes = activeRun.reduce((acc, m) => acc + (m.size || 0), 0);
    const memLabel = totalMemBytes > 0 ? formatSize(totalMemBytes).replace('local · ', '') : '';

    const countLabel = count === 0
      ? 'Conectado · Sem modelos baixados'
      : memLabel
        ? `${memLabel} na memória · ${activeRun[0].gpuPercent}% GPU`
        : count === 1
          ? 'Conectado · 1 modelo disponível'
          : `Conectado · ${count} modelos disponíveis`;

    const steps = [];
    if (count === 0) {
      steps.push({
        title: 'Nenhum modelo encontrado ainda',
        desc: 'Use o botão "+ Baixar ou gerenciar modelos" no seletor de modelos para baixar seu primeiro modelo sem precisar do terminal.'
      });
    } else {
      steps.push({
        title: `${count} ${count === 1 ? 'modelo instalado' : 'modelos instalados'} no Ollama`,
        desc: 'Use o seletor dentro do campo de mensagem para alternar entre os modelos ou baixar novos.'
      });
    }

    if (activeRun.length > 0) {
      activeRun.forEach((rm) => {
        const sz = formatSize(rm.size).replace('local · ', '');
        const cpuPct = Math.max(0, 100 - (rm.gpuPercent || 0));
        steps.push({
          title: `Em uso na memória: ${rm.name} (${sz})`,
          desc: `Processamento dividido em ${rm.gpuPercent || 0}% GPU e ${cpuPct}% CPU. Clique em "Liberar memória" abaixo se quiser descarregar da RAM/GPU.`
        });
      });
    }

    const isNativeEngine = version && /llama\.cpp/i.test(String(version));
    return {
      status: 'online',
      online: true,
      installed: true,
      models,
      runningModels: activeRun,
      version,
      badgeText: isNativeEngine ? 'Qwen Nativo conectado' : 'Ollama conectado',
      badgeSub: countLabel,
      diagnosis: {
        title: isNativeEngine ? 'Motor nativo llama.cpp ativo (sem Ollama)' : 'Ollama conectado e funcionando',
        whatHappened: isNativeEngine
          ? `Ratel executando modelos GGUF diretamente na GPU via ${version} em ${hostUsed}, sem depender do Ollama.`
          : version
            ? `Conectado ao Ollama (versão ${version}) em ${hostUsed}.`
            : `Conectado ao servidor local do Ollama em ${hostUsed}.`,
        steps
      }
    };
  }

  async function checkViaDesktop() {
    const res = await global.ratelDesktop.checkOllama(baseUrl);

    if (res.online) {
      return buildOnlineResult(res.models, res.version, res.host || baseUrl, res.runningModels || []);
    }

    if (res.status === 'not_installed') {
      return {
        status: 'not_installed',
        online: false,
        installed: false,
        models: [],
        version: null,
        badgeText: 'Ollama não instalado',
        badgeSub: 'Clique para ver como instalar',
        diagnosis: {
          title: 'O Ollama não foi encontrado neste computador',
          whatHappened: 'O Ratel precisa do Ollama instalado no Windows para executar modelos locais e de nuvem.',
          steps: [
            {
              title: '1. Baixe o instalador oficial para Windows',
              desc: 'Clique em "Baixar Ollama" abaixo para abrir a página oficial (ollama.com/download) e execute o instalador.'
            },
            {
              title: '2. Volte ao Ratel e verifique a conexão',
              desc: 'Assim que a instalação terminar, clique em "Verificar conexão" — o Ratel vai detectar o Ollama automaticamente.'
            }
          ]
        }
      };
    }

    if (res.status === 'error') {
      return {
        status: 'error',
        online: false,
        installed: true,
        models: [],
        version: null,
        badgeText: 'Ollama com erro',
        badgeSub: `Resposta HTTP ${res.httpStatus || ''}`.trim(),
        diagnosis: {
          title: 'O Ollama respondeu com um erro',
          whatHappened: `O servidor local em ${res.host || baseUrl} retornou o código ${res.httpStatus}.`,
          steps: [
            {
              title: 'Reinicie o aplicativo do Ollama',
              desc: 'Feche o ícone do Ollama perto do relógio do Windows e inicie novamente.'
            }
          ]
        }
      };
    }

    const verLabel = res.cliVersion ? ` (versão ${res.cliVersion} instalada)` : '';
    return {
      status: 'offline',
      online: false,
      installed: true,
      models: [],
      version: res.cliVersion || null,
      badgeText: 'Ollama desligado',
      badgeSub: 'Clique para iniciar ou resolver',
      diagnosis: {
        title: 'O Ollama está instalado, mas desligado',
        whatHappened: `O Ratel encontrou o Ollama no seu Windows${verLabel}, mas o servidor local em ${baseUrl} não está em execução no momento.`,
        steps: [
          {
            title: '1. Inicie pelo próprio Ratel ou pelo menu Iniciar',
            desc: 'Clique no botão "Iniciar Ollama" abaixo ou abra o aplicativo "Ollama" pelo menu Iniciar do Windows.'
          },
          {
            title: '2. Caso o Ollama apresente falha ao iniciar no Windows',
            desc: 'Feche processos antigos do Ollama no Gerenciador de Tarefas e abra o aplicativo Ollama novamente.'
          }
        ]
      }
    };
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function checkConnection() {
    if (global.ratelDesktop && typeof global.ratelDesktop.checkOllama === 'function') {
      return checkViaDesktop();
    }

    try {
      let res;
      try {
        res = await fetchWithTimeout(`${baseUrl}/api/tags`, { method: 'GET' });
      } catch (err) {
        if (baseUrl === DEFAULT_HOST) {
          res = await fetchWithTimeout(`${FALLBACK_HOST}/api/tags`, { method: 'GET' });
          baseUrl = FALLBACK_HOST;
        } else {
          throw err;
        }
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return buildOnlineResult(data.models || [], null, baseUrl);
    } catch (_) {
      return {
        status: 'offline',
        online: false,
        installed: false,
        models: [],
        version: null,
        badgeText: 'Ollama desligado',
        badgeSub: 'Clique para ver como resolver',
        diagnosis: {
          title: 'Não foi possível conectar ao Ollama',
          whatHappened: `O Ratel tentou acessar o Ollama em ${baseUrl}, mas não houve resposta.`,
          steps: [
            {
              title: 'Inicie o aplicativo do Ollama',
              desc: 'Abra o Ollama pelo menu Iniciar do Windows e clique em "Verificar conexão".'
            }
          ]
        }
      };
    }
  }

  function warmupModel(model) {
    if (!model || /[:-]cloud$/i.test(model)) return;
    if (global.ratelDesktop && typeof global.ratelDesktop.warmupModel === 'function') {
      global.ratelDesktop.warmupModel(baseUrl, model).catch(() => {});
    }
  }

  async function unloadModels() {
    if (global.ratelDesktop && typeof global.ratelDesktop.unloadModels === 'function') {
      return global.ratelDesktop.unloadModels(baseUrl);
    }
    return { ok: false, error: 'Disponível apenas no aplicativo desktop.' };
  }

  async function deleteModel(model) {
    if (global.ratelDesktop && typeof global.ratelDesktop.deleteModel === 'function') {
      return global.ratelDesktop.deleteModel(baseUrl, model);
    }
    return { ok: false, error: 'Disponível apenas no aplicativo desktop.' };
  }

  function pullModel({ model, onProgress, onDone, onError }) {
    const pullId = `pull_${Date.now()}_${++seq}`;
    if (global.ratelDesktop && typeof global.ratelDesktop.pullModel === 'function') {
      return global.ratelDesktop.pullModel(
        { pullId, host: baseUrl, model },
        {
          onProgress: (p) => {
            const percent = p.total > 0 ? Math.min(100, Math.round((p.completed / p.total) * 100)) : null;
            if (onProgress) onProgress({ ...p, percent });
          },
          onDone: (d) => {
            if (onDone) onDone(d);
          },
          onError: (e) => {
            if (onError) onError((e && e.error) || 'Não foi possível baixar o modelo.');
          }
        }
      );
    }
    if (onError) onError('O download direto exige o aplicativo desktop Ratel.');
    return () => {};
  }

  async function getLaunchTools() {
    if (global.ratelDesktop && typeof global.ratelDesktop.getLaunchTools === 'function') {
      try {
        const res = await global.ratelDesktop.getLaunchTools();
        if (res && Array.isArray(res.tools) && res.tools.length) {
          return res;
        }
      } catch (_) {}
    }
    return { supported: true, tools: DEFAULT_TOOLS, defaultCwd: '' };
  }

  async function pickFolder(currentPath) {
    if (global.ratelDesktop && typeof global.ratelDesktop.pickFolder === 'function') {
      return global.ratelDesktop.pickFolder(currentPath);
    }
    return null;
  }

  async function pickFiles() {
    if (global.ratelDesktop && typeof global.ratelDesktop.pickFiles === 'function') {
      return global.ratelDesktop.pickFiles();
    }
    return [];
  }

  async function parseFile(payload) {
    if (global.ratelDesktop && typeof global.ratelDesktop.parseFile === 'function') {
      return global.ratelDesktop.parseFile(payload);
    }
    return null;
  }

  async function exportChat(payload) {
    if (global.ratelDesktop && typeof global.ratelDesktop.exportChat === 'function') {
      return global.ratelDesktop.exportChat(payload);
    }
    return { ok: false, error: 'Disponível apenas no aplicativo desktop.' };
  }

  function setWindowTheme(theme) {
    if (global.ratelDesktop && typeof global.ratelDesktop.setWindowTheme === 'function') {
      global.ratelDesktop.setWindowTheme(theme);
    }
  }

  async function launchTool(payload) {
    if (global.ratelDesktop && typeof global.ratelDesktop.launchTool === 'function') {
      return global.ratelDesktop.launchTool(payload);
    }
    return {
      ok: false,
      error: 'O lançamento de ferramentas exige o aplicativo desktop Ratel em execução.'
    };
  }

  function formatChatError(model, errData) {
    const rawMsg = String((errData && errData.message) || errData || '').toLowerCase();
    const status = errData && errData.status;

    if (errData && errData.code === 'network_error') {
      return `Não foi possível enviar a mensagem porque o Ollama está desligado ou sem resposta.\n\nComo resolver: clique no cartão "Ollama" no canto inferior esquerdo e inicie o Ollama.`;
    }

    if (status === 404 || rawMsg.includes('not found')) {
      return `O modelo "${model}" ainda não está instalado no seu Ollama.\n\nComo resolver: escolha um modelo já instalado no seletor abaixo ou clique em "+ Baixar ou gerenciar modelos" para instalá-lo.`;
    }

    if (status === 401 || rawMsg.includes('unauthorized') || rawMsg.includes('signin') || rawMsg.includes('sign in')) {
      return `O modelo de nuvem "${model}" exige que sua conta do Ollama esteja conectada.\n\nComo resolver: abra o aplicativo do Ollama (ou rode "ollama signin" no terminal) para entrar na sua conta, ou escolha um modelo local no seletor.`;
    }

    return `Não foi possível concluir a resposta do modelo "${model}" (${(errData && errData.message) || 'erro de comunicação'}).\n\nComo resolver: verifique se o Ollama continua aberto e tente enviar novamente.`;
  }

  function buildMessageContent(m) {
    if (m.r === 'u' && Array.isArray(m.files) && m.files.length) {
      const filesWithText = m.files.filter((f) => f && f.content);
      const filesBlock = filesWithText
        .map((f) => {
          const label = f.kindBadge ? `${f.name} (${f.kindBadge})` : f.name;
          return `--- Arquivo anexado: ${label} ---\n${f.content}\n--- Fim de ${f.name} ---`;
        })
        .join('\n\n');
      const defaultPrompt = m.files.every((f) => f.isImage)
        ? 'Descreva e analise detalhadamente a(s) imagem(ns) anexada(s).'
        : 'Analise o conteúdo do(s) arquivo(s) anexado(s) e explique os pontos principais.';
      const baseText = m.t && m.t.trim() ? m.t.trim() : defaultPrompt;
      return filesBlock ? `${filesBlock}\n\n${baseText}`.trim() : baseText;
    }
    return m.t;
  }

  function streamChat({ model, messages, systemPrompt, think, temperature, numPredict, numCtx, maxHistory = 16, onChunk, onDone, onError }) {
    const apiMessages = [];
    if (systemPrompt && typeof systemPrompt === 'string' && systemPrompt.trim()) {
      apiMessages.push({
        role: 'system',
        content: systemPrompt.trim()
      });
    }

    const historyLimit = typeof maxHistory === 'number' && maxHistory > 0 ? maxHistory : 16;
    const history = (messages || [])
      .filter((m) => {
        if (!m || m.r === 'checkpoint' || m.err) return false;
        const txt = typeof m.t === 'string' ? m.t : (typeof m.content === 'string' ? m.content : '');
        return Boolean(txt.trim() || (m.files && m.files.length));
      })
      .slice(-historyLimit)
      .map((m) => {
        const isUser = m.r === 'u' || m.role === 'user';
        const normalized = typeof m.t === 'string' ? m : { ...m, r: isUser ? 'u' : 'a', t: String(m.content || '') };
        const msgObj = {
          role: isUser ? 'user' : 'assistant',
          content: buildMessageContent(normalized)
        };
        if (isUser && Array.isArray(m.files)) {
          const imgs = m.files.filter((f) => f.isImage && f.base64).map((f) => f.base64);
          if (imgs.length) msgObj.images = imgs;
        }
        return msgObj;
      });

    apiMessages.push(...history);

    let fullText = '';
    let fullThinking = '';
    const requestId = `chat_${Date.now()}_${++seq}`;

    if (global.ratelDesktop && typeof global.ratelDesktop.streamChat === 'function') {
      return global.ratelDesktop.streamChat(
        {
          requestId,
          host: baseUrl,
          model,
          messages: apiMessages,
          think: Boolean(think),
          temperature,
          numPredict,
          numCtx
        },
        {
          onChunk: (delta, thinkingDelta) => {
            if (delta) fullText += delta;
            if (thinkingDelta) fullThinking += thinkingDelta;
            if (onChunk) onChunk(delta, fullText, thinkingDelta, fullThinking);
          },
          onDone: (doneData) => {
            if (onDone) onDone(fullText, fullThinking, doneData || {});
          },
          onError: (errData) => {
            if (onError) onError(formatChatError(model, errData));
          }
        }
      );
    }

    const ctrl = new AbortController();
    (async () => {
      try {
        const payload = { model, messages: apiMessages, stream: true, think: Boolean(think) };
        const opts = {};
        if (typeof temperature === 'number') opts.temperature = temperature;
        if (typeof numPredict === 'number' && numPredict > 0) opts.num_predict = Math.floor(numPredict);
        if (typeof numCtx === 'number' && numCtx > 0) opts.num_ctx = Math.floor(numCtx);
        if (Object.keys(opts).length) payload.options = opts;
        const res = await fetch(`${baseUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: ctrl.signal
        });

        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const j = await res.json();
            if (j && j.error) msg = j.error;
          } catch (_) {}
          if (onError) onError(formatChatError(model, { code: 'http_error', status: res.status, message: msg }));
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim()) continue;
            const parsed = JSON.parse(line);
            const delta = parsed.message && parsed.message.content ? parsed.message.content : '';
            const thinkingDelta = parsed.message && parsed.message.thinking ? parsed.message.thinking : '';
            if (delta) fullText += delta;
            if (thinkingDelta) fullThinking += thinkingDelta;
            if ((delta || thinkingDelta) && onChunk) onChunk(delta, fullText, thinkingDelta, fullThinking);
          }
        }
        if (onDone) onDone(fullText, fullThinking);
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (onError) onError(formatChatError(model, { code: 'network_error', message: err ? err.message : '' }));
      }
    })();

    return () => ctrl.abort();
  }

  async function startServer() {
    if (global.ratelDesktop && typeof global.ratelDesktop.startOllama === 'function') {
      return global.ratelDesktop.startOllama();
    }
    return { ok: false, reason: 'browser_mode' };
  }

  function openDownloadPage() {
    const url = 'https://ollama.com/download';
    if (global.ratelDesktop && typeof global.ratelDesktop.openExternal === 'function') {
      global.ratelDesktop.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener');
    }
  }

  global.OllamaClient = {
    DEFAULT_HOST,
    FALLBACK_MODELS,
    RECOMMENDED_MODELS,
    DEFAULT_TOOLS,
    setHost,
    getHost,
    checkConnection,
    warmupModel,
    unloadModels,
    deleteModel,
    pullModel,
    getLaunchTools,
    pickFolder,
    pickFiles,
    parseFile,
    exportChat,
    setWindowTheme,
    launchTool,
    streamChat,
    startServer,
    openDownloadPage,
    formatSize,
    isCloudModel,
    normalizeModel
  };
})(window);
