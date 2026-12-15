/**
 * Ratel — Serviço dedicado de comunicação com o Stable Diffusion WebUI Forge
 *
 * Responsabilidades:
 * 1. Verificar conexão com o servidor local do Forge (http://127.0.0.1:7860) e status da flag --api.
 * 2. Iniciar ou reiniciar o gerador de imagens Forge diretamente pelo Ratel.
 * 3. Enviar pedidos POST /sdapi/v1/txt2img (1 imagem por vez, 512×512 padrão) acompanhando os estados:
 *    "Preparando" (liberação automática da VRAM do Ollama), "Gerando", "Concluído" e "Erro".
 * 4. Salvar imagens geradas em arquivos locais (.png) com histórico de caminho, prompt, modelo e parâmetros.
 */
(function (global) {
  const DEFAULT_HOST = 'http://127.0.0.1:7860';
  const DEFAULT_NEGATIVE_PROMPT = 'blurry, low quality, deformed, watermark, bad anatomy, extra limbs';

  let baseUrl = DEFAULT_HOST;
  let customForgeDir = '';
  let seq = 0;

  function setHost(url) {
    if (typeof url === 'string' && url.trim()) {
      baseUrl = url.trim().replace(/\/+$/, '');
    }
  }

  function getHost() {
    return baseUrl;
  }

  function setForgeDir(dir) {
    if (typeof dir === 'string') {
      customForgeDir = dir.trim();
    }
  }

  async function checkConnection() {
    if (global.ratelDesktop && typeof global.ratelDesktop.checkForge === 'function') {
      try {
        const res = await global.ratelDesktop.checkForge({
          host: baseUrl,
          forgeDir: customForgeDir
        });
        return res;
      } catch (_) {}
    }

    return {
      online: false,
      apiEnabled: false,
      installed: false,
      status: 'offline',
      host: baseUrl,
      models: [],
      activeModel: 'v1-5-pruned-emaonly.safetensors',
      forgeDir: customForgeDir || null
    };
  }

  async function startServer(options = {}) {
    if (global.ratelDesktop && typeof global.ratelDesktop.startForge === 'function') {
      return global.ratelDesktop.startForge({
        forgeDir: options.forgeDir || customForgeDir,
        restartIfRunning: Boolean(options.restartIfRunning)
      });
    }
    return { ok: false, error: 'Disponível apenas no aplicativo desktop Ratel.' };
  }

  function formatForgeError(errData) {
    const code = errData && errData.code;
    const msg = (errData && errData.message) || '';

    if (code === 'api_disabled' || (errData && errData.status === 404)) {
      return {
        text:
          'O Stable Diffusion Forge está aberto, mas foi iniciado antes de ativar o modo "--api" no webui-user.bat.\n\nComo resolver: o Ratel já adicionou "--api" automaticamente ao seu webui-user.bat. Clique no botão "Reiniciar gerador de imagens" abaixo para recarregar o Forge com a API ativa.',
        needsRestart: true,
        canStart: true
      };
    }

    if (code === 'network_error') {
      return {
        text:
          'Não foi possível conectar ao Stable Diffusion Forge em http://127.0.0.1:7860.\n\nComo resolver: clique em "Iniciar gerador de imagens" abaixo (ou execute o run.bat do Forge) e aguarde a mensagem "Running on local URL: http://127.0.0.1:7860" no terminal.',
        needsRestart: false,
        canStart: true
      };
    }

    return {
      text: `Não foi possível concluir a geração da imagem (${msg || 'erro de comunicação com o Forge'}).\n\nComo resolver: verifique a janela do terminal do Forge e tente gerar novamente.`,
      needsRestart: false,
      canStart: true
    };
  }

  function generateImage({
    prompt,
    negativePrompt,
    enhancePrompt = true,
    qualityMode = 'comum',
    width = 512,
    height = 512,
    steps = 20,
    cfgScale = 7,
    seed = -1,
    anonymous = false,
    ollamaHost,
    onStatus,
    onDone,
    onError
  }) {
    const requestId = `img_${Date.now()}_${++seq}`;

    if (global.ratelDesktop && typeof global.ratelDesktop.generateImage === 'function') {
      return global.ratelDesktop.generateImage(
        {
          requestId,
          forgeHost: baseUrl,
          ollamaHost,
          prompt,
          negativePrompt,
          enhancePrompt,
          qualityMode,
          width,
          height,
          steps,
          cfgScale,
          seed,
          anonymous: Boolean(anonymous)
        },
        {
          onStatus: (statusObj) => {
            if (onStatus) onStatus(statusObj);
          },
          onDone: (doneObj) => {
            if (onDone) onDone(doneObj);
          },
          onError: (errObj) => {
            if (onError) onError(formatForgeError(errObj));
          }
        }
      );
    }

    if (onError) {
      onError({
        text: 'A geração local de imagens com o Forge exige o aplicativo desktop Ratel.',
        needsRestart: false,
        canStart: false
      });
    }
    return () => {};
  }

  async function saveImage({ sourcePath, prompt }) {
    if (global.ratelDesktop && typeof global.ratelDesktop.saveGeneratedImage === 'function') {
      return global.ratelDesktop.saveGeneratedImage({ sourcePath, prompt });
    }
    return { ok: false, error: 'Disponível apenas no aplicativo desktop.' };
  }

  global.ForgeClient = {
    DEFAULT_HOST,
    DEFAULT_NEGATIVE_PROMPT,
    setHost,
    getHost,
    setForgeDir,
    checkConnection,
    startServer,
    generateImage,
    saveImage
  };
})(window);
