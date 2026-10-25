/**
 * Ratel — AI Provider Manager (Camada unificada de adaptadores de IA)
 *
 * Implementa:
 * - OllamaProvider (API local HTTP — gerenciado via OllamaClient)
 * - ClaudeProvider (CLI não interativa autenticada `claude -p --model <subModel>`)
 * - CodexProvider (CLI oficial autenticada `codex exec -m <subModel>`)
 * - QwenProvider (CLI não interativa `qwen -p -m <subModel>`)
 * - AntigravityProvider (Automação via Antigravity Python SDK / CLI `agy --model <subModel>`)
 * - Catálogo de sub-modelos de cada App e janela de tokens disponíveis por modelo.
 */
(function (global) {
  let seq = 0;

  // Catálogo de modelos disponíveis dentro de cada aplicativo/agente e seus limites de tokens
  const APP_MODELS = {
    files: [
      { id: 'qwen3.5:4b', label: 'Qwen3.5 4B (Ollama local)', contextTokens: 4096, desc: 'Leitura e organização de arquivos com confirmação' }
    ],
    claude: [
      { id: 'sonnet', label: 'Claude Sonnet (mais recente)', contextTokens: 200000, desc: 'Rápido e equilibrado para código' },
      { id: 'opus', label: 'Claude Opus (mais recente)', contextTokens: 200000, desc: 'Máxima capacidade de raciocínio' },
      { id: 'haiku', label: 'Claude Haiku (mais recente)', contextTokens: 200000, desc: 'Ultra rápido e econômico em cota' }
    ],
    codex: [
      { id: 'gpt-5-codex', label: 'GPT-5 Codex', contextTokens: 400000, desc: 'Modelo principal de engenharia de software' },
      { id: 'o4-mini', label: 'o4-mini', contextTokens: 200000, desc: 'Raciocínio rápido e leve' },
      { id: 'gpt-4.1', label: 'GPT-4.1', contextTokens: 1000000, desc: 'Janela longa de 1 milhão de tokens' }
    ],
    qwen: [
      { id: 'qwen3-coder-plus', label: 'Qwen3 Coder Plus', contextTokens: 1000000, desc: 'Agente especialista em código (1M tokens)' },
      { id: 'qwen2.5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B', contextTokens: 131072, desc: 'Alta precisão técnica (128K tokens)' },
      { id: 'qwen-max', label: 'Qwen Max', contextTokens: 131072, desc: 'Modelo geral avançado (128K tokens)' }
    ],
    antigravity: [
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', contextTokens: 1048576, desc: 'Raciocínio profundo (1M tokens)' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', contextTokens: 1048576, desc: 'Respostas rápidas (1M tokens)' },
      { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', contextTokens: 200000, desc: 'Agente de código (200K tokens)' }
    ]
  };

  const DEFAULT_APP_MODELS = {
    files: 'qwen3.5:4b',
    claude: 'sonnet',
    codex: 'gpt-5-codex',
    qwen: 'qwen3-coder-plus',
    antigravity: 'gemini-2.5-pro'
  };

  const AGENT_DEFS = [
    {
      modelId: 'agent:files', providerId: 'files', label: 'Agente de arquivos (Ollama)',
      tag: 'local', shortName: 'Agente de arquivos'
    },
    {
      modelId: 'agent:claude',
      providerId: 'claude',
      label: 'Claude Code (CLI)',
      tag: 'agente local',
      shortName: 'Claude Code'
    },
    {
      modelId: 'agent:codex',
      providerId: 'codex',
      label: 'OpenAI Codex (CLI)',
      tag: 'agente local',
      shortName: 'OpenAI Codex'
    },
    {
      modelId: 'agent:qwen',
      providerId: 'qwen',
      label: 'Qwen Code (CLI)',
      tag: 'agente local',
      shortName: 'Qwen Code'
    },
    {
      modelId: 'agent:antigravity',
      providerId: 'antigravity',
      label: 'Google Antigravity',
      tag: 'agente local',
      shortName: 'Antigravity'
    }
  ];

  function isAgentModel(modelName) {
    return typeof modelName === 'string' && modelName.startsWith('agent:');
  }

  function getProviderId(modelName) {
    if (!isAgentModel(modelName)) return 'ollama';
    return modelName.replace(/^agent:/, '');
  }

  function getAgentLabel(modelName) {
    const found = AGENT_DEFS.find((d) => d.modelId === modelName);
    return found ? found.shortName : modelName;
  }

  function getAppModels(providerId) {
    return APP_MODELS[providerId] || [];
  }

  function getAppModelInfo(providerId, subModelId) {
    const list = getAppModels(providerId);
    const chosenId = subModelId || DEFAULT_APP_MODELS[providerId];
    return (
      list.find((m) => m.id === chosenId) ||
      list[0] || { id: chosenId || 'default', label: chosenId || 'Padrão', contextTokens: 131072 }
    );
  }

  function formatTokensShort(n) {
    if (!n || typeof n !== 'number' || n <= 0) return '128K tok';
    if (n >= 1000000) {
      const m = (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1).replace('.', ',');
      return `${m}M tok`;
    }
    const k = Math.round(n / 1024);
    return `${k}K tok`;
  }

  async function checkProviders() {
    if (global.ratelDesktop && typeof global.ratelDesktop.checkProviders === 'function') {
      try {
        const res = await global.ratelDesktop.checkProviders();
        if (res && res.providers) return res;
      } catch (_) {}
    }
    return {
      providers: {},
      list: []
    };
  }

  async function runProviderAction(providerId, actionType, cwd) {
    if (global.ratelDesktop && typeof global.ratelDesktop.providerAction === 'function') {
      return global.ratelDesktop.providerAction({ providerId, actionType, cwd });
    }
    return { ok: false, error: 'Disponível apenas no aplicativo desktop Ratel.' };
  }

  function streamAgentChat({
    model,
    subModel,
    messages,
    systemPrompt,
    sessionId,
    cwd,
    host,
    onChunk,
    onDone,
    onError
  }) {
    const providerId = getProviderId(model);
    const requestId = `prov_${Date.now()}_${++seq}`;
    let fullText = '';
    let fullThinking = '';

    if (global.ratelDesktop && typeof global.ratelDesktop.streamProviderChat === 'function') {
      return global.ratelDesktop.streamProviderChat(
        {
          requestId,
          providerId,
          subModel: subModel || DEFAULT_APP_MODELS[providerId],
          messages,
          systemPrompt,
          sessionId,
          cwd,
          host
        },
        {
          onChunk: (delta, thinkingDelta) => {
            if (delta) fullText += delta;
            if (thinkingDelta) fullThinking += thinkingDelta;
            if (onChunk) onChunk(delta, fullText, thinkingDelta, fullThinking);
          },
          onDone: (doneMeta) => {
            if (onDone) onDone(fullText, fullThinking, doneMeta || {});
          },
          onError: (errData) => {
            if (onError) onError(errData || { message: 'Erro ao executar o provedor.' });
          }
        }
      );
    }

    if (onError) {
      onError({
        code: 'desktop_required',
        providerId,
        message: 'A integração com CLIs locais exige o aplicativo desktop Ratel.'
      });
    }
    return () => {};
  }

  global.ProviderManager = {
    AGENT_DEFS,
    APP_MODELS,
    DEFAULT_APP_MODELS,
    isAgentModel,
    getProviderId,
    getAgentLabel,
    getAppModels,
    getAppModelInfo,
    formatTokensShort,
    checkProviders,
    runProviderAction,
    streamAgentChat
  };
})(window);
