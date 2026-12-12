'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn, execFile } = require('child_process');

const LLAMA_SERVER_PORT = 11435;
const BRIDGE_DEFAULT_PORT = 11436;
const OLLAMA_COMPAT_PORT = 11434;

/**
 * Calcula automaticamente o número seguro de camadas na GPU (-ngl) e janela (-c)
 * para evitar CUDA Out of Memory em GPUs de 4 GB VRAM (como a RTX 2050),
 * permitindo rodar modelos 3B–4B 100% na GPU e modelos 7B–8B em modo híbrido GPU+RAM.
 */
function computeSafeLaunchProfile(modelSizeBytes, { withVision = false } = {}) {
  const sizeGb = (Number(modelSizeBytes) || 0) / (1024 ** 3);
  if (sizeGb <= 0 || sizeGb <= 3.15) {
    return {
      sizeGb: Number(sizeGb.toFixed(2)),
      gpuLayers: 99,
      ctxSize: withVision ? 8192 : 12288,
      startupTimeoutMs: 40000,
      mode: 'full-gpu',
      label: '100% GPU (-ngl 99)'
    };
  }
  if (sizeGb <= 4.15) {
    return {
      sizeGb: Number(sizeGb.toFixed(2)),
      gpuLayers: 26,
      ctxSize: 6144,
      startupTimeoutMs: 60000,
      mode: 'hybrid',
      label: 'Híbrido GPU+RAM (-ngl 26 · 7B compacto)'
    };
  }
  if (sizeGb <= 5.65) {
    return {
      sizeGb: Number(sizeGb.toFixed(2)),
      gpuLayers: 20,
      ctxSize: 4096,
      startupTimeoutMs: 70000,
      mode: 'hybrid',
      label: 'Híbrido GPU+RAM (-ngl 20 · seguro p/ 4 GB VRAM)'
    };
  }
  return {
    sizeGb: Number(sizeGb.toFixed(2)),
    gpuLayers: 14,
    ctxSize: 4096,
    startupTimeoutMs: 80000,
    mode: 'hybrid-ram',
    label: 'Híbrido conservador (-ngl 14 · alto uso de RAM)'
  };
}

class LlamaEngine {
  constructor({ rootDir = __dirname } = {}) {
    this.rootDir = rootDir;
    this.serverPort = LLAMA_SERVER_PORT;
    this.serverProc = null;
    this.activeModel = null;
    this.activeModelInfo = null;
    this.activeWithVision = false;
    this.startingPromise = null;
    this.bridgeServer = null;
    this.compatServer = null;
    this.bridgePort = BRIDGE_DEFAULT_PORT;
    this.lastUsedAt = 0;
    this.idleTimer = null;
    this.activeRequests = 0;
  }

  isBusy() {
    return this.activeRequests > 0 || Boolean(this.startingPromise);
  }

  /**
   * Localiza o binário llama-server (Windows .exe ou Linux/macOS nativo) embutido em engine/llama
   * ou instalado no sistema.
   */
  findBinary() {
    const isWin = process.platform === 'win32';
    const binName = isWin ? 'llama-server.exe' : 'llama-server';
    const candidates = isWin
      ? [
          path.join(this.rootDir, 'engine', 'llama', binName),
          path.join(
            process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
            'Programs',
            'Ollama',
            'lib',
            'ollama',
            binName
          )
        ]
      : [
          path.join(this.rootDir, 'engine', 'llama', binName),
          path.join(os.homedir(), '.local', 'bin', binName),
          path.join(os.homedir(), 'llama.cpp', 'build', 'bin', binName),
          '/usr/local/bin/llama-server',
          '/usr/bin/llama-server'
        ];

    for (const binPath of candidates) {
      try {
        if (binPath && fs.existsSync(binPath)) {
          const baseDir = path.dirname(binPath);
          const cudaDir = path.join(baseDir, 'cuda_v12');
          const vulkanDir = path.join(baseDir, 'vulkan');
          // Garante que ggml-cuda.dll e DLLs CUDA estejam no mesmo diretório de ggml.dll para o backend CUDA0 ser carregado
          if (fs.existsSync(cudaDir)) {
            try {
              for (const f of fs.readdirSync(cudaDir)) {
                const src = path.join(cudaDir, f);
                const dst = path.join(baseDir, f);
                if (!fs.existsSync(dst)) {
                  try { fs.linkSync(src, dst); } catch (_) { try { fs.copyFileSync(src, dst); } catch (__) {} }
                }
              }
            } catch (_) {}
          }
          return {
            found: true,
            binPath,
            baseDir,
            cudaDir: fs.existsSync(cudaDir) ? cudaDir : null,
            vulkanDir: fs.existsSync(vulkanDir) ? vulkanDir : null
          };
        }
      } catch (_) {}
    }

    return { found: false, binPath: null, baseDir: null, cudaDir: null, vulkanDir: null };
  }

  /**
   * Descobre modelos .gguf disponíveis:
   * 1. Na pasta local `models/` do Ratel (ex.: `models/qwen3.5-4b/manifest.json` ou `.gguf` soltos)
   * 2. Nos manifests/blobs já baixados em `~/.ollama/models` (sem precisar do Ollama instalado/rodando)
   */
  discoverModels() {
    const discovered = new Map();

    // 1. Pasta `models/` própria do Ratel
    const ratelModelsDir = path.join(this.rootDir, 'models');
    try {
      if (fs.existsSync(ratelModelsDir)) {
        const entries = fs.readdirSync(ratelModelsDir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(ratelModelsDir, entry.name);
          if (entry.isDirectory()) {
            const manifestPath = path.join(fullPath, 'manifest.json');
            const defaultModelPath = path.join(fullPath, 'model.gguf');
            const defaultMmprojPath = path.join(fullPath, 'mmproj.gguf');
            let meta = {};
            if (fs.existsSync(manifestPath)) {
              try {
                meta = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) || {};
              } catch (_) {}
            }
            const modelFile = meta.model ? path.join(fullPath, meta.model) : defaultModelPath;
            const mmprojFile = meta.mmproj ? path.join(fullPath, meta.mmproj) : defaultMmprojPath;
            if (fs.existsSync(modelFile)) {
              const modelStat = fs.statSync(modelFile);
              const mmprojExists = fs.existsSync(mmprojFile);
              const mmprojStat = mmprojExists ? fs.statSync(mmprojFile) : { size: 0 };
              const name = String(meta.name || entry.name.replace(/-(\d+b)$/i, ':$1')).trim();
              discovered.set(name, {
                name,
                model: name,
                size: modelStat.size + mmprojStat.size,
                modelSize: modelStat.size,
                mmprojSize: mmprojStat.size,
                modelPath: modelFile,
                mmprojPath: mmprojExists ? mmprojFile : null,
                contextTokens: Number(meta.contextTokens) || 32768,
                capabilities: Array.isArray(meta.capabilities)
                  ? meta.capabilities
                  : ['completion', 'tools', ...(mmprojExists ? ['vision'] : [])],
                digest: `ratel-local-${entry.name}`,
                modified_at: modelStat.mtime.toISOString()
              });
            }
          } else if (entry.isFile() && /\.gguf$/i.test(entry.name) && !/mmproj/i.test(entry.name)) {
            const stat = fs.statSync(fullPath);
            const name = entry.name.replace(/\.gguf$/i, '');
            if (!discovered.has(name)) {
              discovered.set(name, {
                name,
                model: name,
                size: stat.size,
                modelSize: stat.size,
                mmprojSize: 0,
                modelPath: fullPath,
                mmprojPath: null,
                contextTokens: 32768,
                capabilities: ['completion', 'tools'],
                digest: `ratel-gguf-${name}`,
                modified_at: stat.mtime.toISOString()
              });
            }
          }
        }
      }
    } catch (_) {}

    // 2. Blobs existentes em ~/.ollama/models (caso o usuário tenha baixado outros modelos antes)
    const ollamaModelsRoot = path.join(os.homedir(), '.ollama', 'models');
    const manifestsRoot = path.join(ollamaModelsRoot, 'manifests');
    const blobsRoot = path.join(ollamaModelsRoot, 'blobs');

    function walkManifests(dir, relParts = []) {
      let items = [];
      try {
        items = fs.readdirSync(dir, { withFileTypes: true });
      } catch (_) {
        return;
      }
      for (const it of items) {
        const full = path.join(dir, it.name);
        if (it.isDirectory()) {
          walkManifests(full, [...relParts, it.name]);
        } else if (it.isFile()) {
          try {
            const raw = JSON.parse(fs.readFileSync(full, 'utf-8'));
            const layers = Array.isArray(raw && raw.layers) ? raw.layers : [];
            const modelLayer = layers.find((l) => l && l.mediaType === 'application/vnd.ollama.image.model');
            const projLayer = layers.find((l) => l && l.mediaType === 'application/vnd.ollama.image.projector');
            if (!modelLayer || !modelLayer.digest) continue;

            const modelBlob = path.join(blobsRoot, modelLayer.digest.replace(':', '-'));
            if (!fs.existsSync(modelBlob)) continue;

            const projBlob =
              projLayer && projLayer.digest
                ? path.join(blobsRoot, projLayer.digest.replace(':', '-'))
                : null;
            const hasProj = Boolean(projBlob && fs.existsSync(projBlob));

            // Ex.: registry.ollama.ai/library/qwen3.5/4b -> qwen3.5:4b
            const tag = it.name;
            const modelFamily = relParts[relParts.length - 1] || 'model';
            const canonicalName = tag === 'latest' ? modelFamily : `${modelFamily}:${tag}`;

            if (!discovered.has(canonicalName)) {
              const stat = fs.statSync(modelBlob);
              const projSize = hasProj ? fs.statSync(projBlob).size : 0;
              discovered.set(canonicalName, {
                name: canonicalName,
                model: canonicalName,
                size: stat.size + projSize,
                modelSize: stat.size,
                mmprojSize: projSize,
                modelPath: modelBlob,
                mmprojPath: hasProj ? projBlob : null,
                contextTokens: 32768,
                capabilities: ['completion', 'tools', ...(hasProj ? ['vision'] : [])],
                digest: modelLayer.digest,
                modified_at: stat.mtime.toISOString()
              });
            }
          } catch (_) {}
        }
      }
    }

    if (fs.existsSync(manifestsRoot) && fs.existsSync(blobsRoot)) {
      walkManifests(manifestsRoot);
    }

    return [...discovered.values()];
  }

  isAvailable() {
    const bin = this.findBinary();
    if (!bin.found) return false;
    const models = this.discoverModels();
    return models.length > 0;
  }

  resolveModel(requestedName) {
    const models = this.discoverModels();
    if (!models.length) return null;
    if (!requestedName) return models[0];
    const clean = String(requestedName).trim().replace(/:latest$/i, '');
    const exact = models.find((m) => m.name.toLowerCase() === clean.toLowerCase());
    if (exact) return exact;
    const prefix = models.find((m) => m.name.toLowerCase().startsWith(clean.split(':')[0].toLowerCase()));
    return prefix || models[0];
  }

  canServeModel(requestedName) {
    if (!requestedName || /[:-]cloud$/i.test(String(requestedName))) return false;
    if (!this.isAvailable()) return false;
    return Boolean(this.resolveModel(requestedName));
  }

  async isServerHealthy() {
    if (!this.serverProc || this.serverProc.killed || this.serverProc.exitCode !== null) {
      return false;
    }
    try {
      const res = await fetch(`http://127.0.0.1:${this.serverPort}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(1200)
      });
      if (!res.ok) return false;
      const data = await res.json();
      return data && data.status === 'ok';
    } catch (_) {
      return false;
    }
  }

  getRunningModels() {
    if (!this.serverProc || this.serverProc.killed || this.serverProc.exitCode !== null || !this.activeModelInfo) {
      return [];
    }
    const activeSize = this.activeWithVision
      ? this.activeModelInfo.size
      : (this.activeModelInfo.modelSize || this.activeModelInfo.size);
    return [
      {
        name: this.activeModelInfo.name,
        model: this.activeModelInfo.name,
        size: activeSize,
        size_vram: activeSize,
        sizeVram: activeSize,
        gpuPercent: 100
      }
    ];
  }

  /**
   * Inicia o llama-server.exe em segundo plano carregando o arquivo .gguf diretamente na GPU.
   * Só carrega o projetor de visão (mmproj.gguf, +644 MB) quando a mensagem tiver imagens,
   * deixando o modelo de texto (2,47 GB) 100% dentro dos 4 GB de VRAM da RTX 2050.
   */
  async ensureRunning(requestedModel, { withVision = false } = {}) {
    const modelInfo = this.resolveModel(requestedModel);
    if (!modelInfo) {
      throw new Error('Nenhum modelo GGUF local encontrado para o motor nativo.');
    }

    const needsVision = Boolean(withVision && modelInfo.mmprojPath);
    if (
      this.activeModel === modelInfo.name &&
      (!needsVision || this.activeWithVision) &&
      (await this.isServerHealthy())
    ) {
      this.touchIdleTimer();
      return modelInfo;
    }

    if (this.startingPromise) {
      return this.startingPromise;
    }

    this.startingPromise = (async () => {
      try {
        await this.unload();
        return await this._spawnServer(modelInfo, { withVision: needsVision });
      } finally {
        this.startingPromise = null;
      }
    })();

    return this.startingPromise;
  }

  async _spawnServer(modelInfo, { withVision = true, overrideGpuLayers = null, overrideCtxSize = null } = {}) {
    const bin = this.findBinary();
    if (!bin.found) {
      throw new Error('Executável llama-server não encontrado em engine/llama (nem no PATH do sistema).');
    }

    // Se o Ollama externo estiver aberto na porta 11434 segurando VRAM da placa de vídeo,
    // pede para ele descarregar qualquer modelo da memória antes de subir o motor nativo.
    try {
      const psRes = await fetch('http://127.0.0.1:11434/api/ps', {
        signal: AbortSignal.timeout(800)
      });
      if (psRes.ok) {
        const psData = await psRes.json();
        const running = Array.isArray(psData && psData.models) ? psData.models : [];
        for (const rm of running) {
          const name = rm.name || rm.model;
          if (name && rm.digest !== modelInfo.digest) {
            await fetch('http://127.0.0.1:11434/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ model: name, messages: [], keep_alive: 0 }),
              signal: AbortSignal.timeout(3000)
            }).catch(() => {});
          }
        }
      }
    } catch (_) {}

    const useMmproj = Boolean(withVision && modelInfo.mmprojPath && fs.existsSync(modelInfo.mmprojPath));
    const profile = computeSafeLaunchProfile(modelInfo.modelSize || modelInfo.size, { withVision: useMmproj });
    const gpuLayers = typeof overrideGpuLayers === 'number' ? overrideGpuLayers : profile.gpuLayers;
    const ctxSize = typeof overrideCtxSize === 'number' ? overrideCtxSize : profile.ctxSize;

    const args = [
      '-m',
      modelInfo.modelPath,
      '--host',
      '127.0.0.1',
      '--port',
      String(this.serverPort),
      '-c',
      String(ctxSize),
      '-ngl',
      String(gpuLayers),
      '-fa',
      'on',
      '-ctk',
      'q8_0',
      '-ctv',
      'q8_0',
      '--no-warmup',
      '--jinja'
    ];

    if (useMmproj) {
      args.push('--mmproj', modelInfo.mmprojPath, '--no-mmproj-offload');
    }

    const pathDirs = [bin.cudaDir, bin.vulkanDir, bin.baseDir, process.env.PATH || ''].filter(Boolean);
    const child = spawn(bin.binPath, args, {
      cwd: bin.baseDir,
      env: {
        ...process.env,
        PATH: pathDirs.join(path.delimiter)
      },
      stdio: 'ignore',
      windowsHide: true
    });

    this.serverProc = child;
    this.activeModel = modelInfo.name;
    this.activeModelInfo = modelInfo;
    this.activeWithVision = useMmproj;
    this.activeProfile = { ...profile, gpuLayers, ctxSize };

    child.on('exit', () => {
      if (this.serverProc === child) {
        this.serverProc = null;
        this.activeModel = null;
        this.activeModelInfo = null;
        this.activeWithVision = false;
        this.activeProfile = null;
      }
    });

    const startMs = Date.now();
    const maxWaitMs = profile.startupTimeoutMs || 45000;
    while (Date.now() - startMs < maxWaitMs) {
      if (child.exitCode !== null) {
        // 1) Se falhou ao subir com --mmproj por falta de VRAM, tenta novamente sem --mmproj
        if (withVision && modelInfo.mmprojPath) {
          return this._spawnServer(modelInfo, { withVision: false, overrideGpuLayers: gpuLayers, overrideCtxSize: ctxSize });
        }
        // 2) Fallback automático contra CUDA OOM: reduz camadas na GPU e contexto
        if (gpuLayers > 10) {
          const saferNgl = gpuLayers >= 90 ? 22 : Math.max(8, Math.floor(gpuLayers * 0.6));
          return this._spawnServer(modelInfo, {
            withVision: false,
            overrideGpuLayers: saferNgl,
            overrideCtxSize: Math.min(4096, ctxSize)
          });
        }
        throw new Error(`llama-server encerrou inesperadamente (código ${child.exitCode}).`);
      }
      if (await this.isServerHealthy()) {
        this.touchIdleTimer();
        return modelInfo;
      }
      await new Promise((r) => setTimeout(r, 400));
    }

    throw new Error('Tempo limite excedido ao carregar o modelo GGUF no llama-server.');
  }

  touchIdleTimer() {
    this.lastUsedAt = Date.now();
    if (this.idleTimer) clearTimeout(this.idleTimer);
    const timeoutMs = Math.max(60 * 1000, Number(this.idleTimeoutMs) || (3 * 60 * 1000));
    this.idleTimer = setTimeout(() => {
      if (this.isBusy()) {
        this.touchIdleTimer();
        return;
      }
      this.unload().catch(() => {});
    }, timeoutMs);
    if (typeof this.idleTimer.unref === 'function') {
      this.idleTimer.unref();
    }
  }

  async unload() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    const proc = this.serverProc;
    this.serverProc = null;
    this.activeModel = null;
    this.activeModelInfo = null;

    if (proc && !proc.killed && proc.exitCode === null) {
      try {
        proc.kill();
      } catch (_) {}
      if (process.platform === 'win32' && proc.pid) {
        await new Promise((resolve) => {
          execFile(
            'taskkill',
            ['/PID', String(proc.pid), '/T', '/F'],
            { timeout: 3000, windowsHide: true },
            () => resolve()
          );
        });
      }
    }
    return { ok: true, count: proc ? 1 : 0 };
  }

  /**
   * Converte mensagens no formato Ollama (/api/chat) para o formato OpenAI (/v1/chat/completions)
   * suportado pelo llama-server.exe, incluindo imagens base64 e chamadas de ferramentas (tools).
   */
  convertMessagesToOpenAI(messages = []) {
    const out = [];
    let pendingToolIds = [];

    for (const msg of messages) {
      if (!msg || typeof msg !== 'object') continue;
      const role = msg.role || 'user';

      if (role === 'assistant' && Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
        pendingToolIds = [];
        const formattedCalls = msg.tool_calls.map((tc, idx) => {
          const callId = tc.id || `call_${Date.now()}_${idx}`;
          pendingToolIds.push(callId);
          const fn = tc.function || {};
          const rawArgs = fn.arguments;
          const argStr =
            typeof rawArgs === 'string' ? rawArgs : JSON.stringify(rawArgs || {});
          return {
            id: callId,
            type: 'function',
            function: {
              name: fn.name || 'unknown',
              arguments: argStr
            }
          };
        });
        out.push({
          role: 'assistant',
          content: msg.content || '',
          tool_calls: formattedCalls
        });
        continue;
      }

      if (role === 'tool') {
        const toolCallId = msg.tool_call_id || pendingToolIds.shift() || `call_tool_${out.length}`;
        out.push({
          role: 'tool',
          tool_call_id: toolCallId,
          name: msg.tool_name || msg.name || undefined,
          content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content || {})
        });
        continue;
      }

      if (Array.isArray(msg.images) && msg.images.length) {
        const parts = [];
        for (const img of msg.images) {
          if (!img || typeof img !== 'string') continue;
          const url = img.startsWith('data:') ? img : `data:image/png;base64,${img}`;
          parts.push({ type: 'image_url', image_url: { url } });
        }
        parts.push({ type: 'text', text: String(msg.content || '') });
        out.push({ role, content: parts });
        continue;
      }

      out.push({
        role,
        content: String(msg.content || '')
      });
    }

    return out;
  }

  /**
   * Executa chat em streaming diretamente no llama-server.exe
   */
  async streamChat({ model, messages, think = false, temperature, numPredict, signal, onChunk, onDone }) {
    this.activeRequests++;
    try {
      const hasImages = Array.isArray(messages) && messages.some((m) => Array.isArray(m.images) && m.images.length);
      await this.ensureRunning(model, { withVision: hasImages });
      this.touchIdleTimer();

      const openAiMessages = this.convertMessagesToOpenAI(messages);
      const body = {
        model: model || this.activeModel || 'qwen3.5:4b',
        messages: openAiMessages,
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: typeof numPredict === 'number' && numPredict > 0 ? Math.floor(numPredict) : -1,
        chat_template_kwargs: {
          enable_thinking: Boolean(think)
        }
      };

      if (typeof temperature === 'number') {
        body.temperature = temperature;
      }

      const postToLlama = async (payload) =>
        fetch(`http://127.0.0.1:${this.serverPort}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal
        });

      let res;
      try {
        res = await postToLlama(body);
      } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        // Recuperação automática se o socket fechou ou o servidor reiniciou
        await this.unload();
        await this.ensureRunning(model, { withVision: hasImages });
        this.touchIdleTimer();
        try {
          res = await postToLlama(body);
        } catch (retryErr) {
          if (!hasImages || (retryErr && retryErr.name === 'AbortError')) throw retryErr;
          const textOnly = messages.map(({ images, ...rest }) => rest);
          await this.unload();
          await this.ensureRunning(model, { withVision: false });
          res = await postToLlama({ ...body, messages: this.convertMessagesToOpenAI(textOnly) });
        }
      }

      // Se falhar com imagem caso o servidor tenha subido sem mmproj, envia apenas o texto (OCR + metadados)
      if (!res.ok && hasImages) {
        const textOnly = messages.map(({ images, ...rest }) => rest);
        res = await postToLlama({
          ...body,
          messages: this.convertMessagesToOpenAI(textOnly)
        });
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const error = new Error(errText || `HTTP ${res.status}`);
        error.status = res.status;
        throw error;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let promptTokens = 0;
      let completionTokens = 0;
      let finishReason = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const payloadStr = trimmed.slice(5).trim();
          if (payloadStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payloadStr);
            if (parsed.usage) {
              if (typeof parsed.usage.prompt_tokens === 'number') promptTokens = parsed.usage.prompt_tokens;
              if (typeof parsed.usage.completion_tokens === 'number') completionTokens = parsed.usage.completion_tokens;
            }
            const choice = Array.isArray(parsed.choices) ? parsed.choices[0] : null;
            if (choice && typeof choice.finish_reason === 'string' && choice.finish_reason) {
              finishReason = choice.finish_reason;
            }
            const delta = (choice && choice.delta) || {};
            const content = typeof delta.content === 'string' ? delta.content : '';
            const thinking = typeof delta.reasoning_content === 'string' ? delta.reasoning_content : '';
            if ((content || thinking) && typeof onChunk === 'function') {
              onChunk({ content, thinking });
            }
          } catch (_) {}
        }
      }

      if (typeof onDone === 'function') {
        onDone({
          promptTokens,
          completionTokens,
          totalTokens: promptTokens + completionTokens,
          doneReason: finishReason || 'stop'
        });
      }
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1);
      this.touchIdleTimer();
    }
  }

  /**
   * Executa chat completo ou em stream compatível com a rota `/api/chat` (usado pelo Agente de Arquivos e clientes HTTP).
   */
  async handleOllamaCompatibleChat(reqBody, res) {
    const {
      model,
      messages = [],
      tools,
      format,
      stream = true,
      think = false,
      keep_alive,
      options = {}
    } = reqBody || {};
    const shouldUnloadAfter = keep_alive === 0 || keep_alive === '0';

    // Se keep_alive === 0 e messages vazio, descarrega o modelo da VRAM
    if (shouldUnloadAfter && (!messages || messages.length === 0)) {
      await this.unload();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ model: model || 'qwen3.5:4b', done: true, done_reason: 'unload' }));
      return;
    }

    // Warmup com messages vazio
    if (!messages || messages.length === 0) {
      await this.ensureRunning(model);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ model: model || 'qwen3.5:4b', done: true, done_reason: 'load' }));
      return;
    }

    const hasImages = Array.isArray(messages) && messages.some((m) => Array.isArray(m.images) && m.images.length);
    await this.ensureRunning(model, { withVision: hasImages });
    this.touchIdleTimer();

    if (stream) {
      res.writeHead(200, {
        'Content-Type': 'application/x-ndjson',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive'
      });

      await this.streamChat({
        model,
        messages,
        think,
        temperature: options.temperature,
        onChunk: ({ content, thinking }) => {
          res.write(
            JSON.stringify({
              model: model || this.activeModel || 'qwen3.5:4b',
              created_at: new Date().toISOString(),
              message: {
                role: 'assistant',
                content: content || '',
                ...(thinking ? { thinking } : {})
              },
              done: false
            }) + '\n'
          );
        },
        onDone: ({ promptTokens, completionTokens }) => {
          res.write(
            JSON.stringify({
              model: model || this.activeModel || 'qwen3.5:4b',
              created_at: new Date().toISOString(),
              message: { role: 'assistant', content: '' },
              done: true,
              prompt_eval_count: promptTokens,
              eval_count: completionTokens
            }) + '\n'
          );
          res.end();
        }
      });
      return;
    }

    // Modo não-streaming (ex.: Agente de Arquivos com `tools`)
    this.activeRequests++;
    let upstream;
    try {
      const openAiBody = {
        model: model || this.activeModel || 'qwen3.5:4b',
        messages: this.convertMessagesToOpenAI(messages),
        stream: false,
        chat_template_kwargs: {
          enable_thinking: Boolean(think)
        }
      };

      if (Array.isArray(tools) && tools.length) {
        openAiBody.tools = tools;
      }
      if (format === 'json') {
        openAiBody.response_format = { type: 'json_object' };
      } else if (format && typeof format === 'object') {
        openAiBody.response_format = {
          type: 'json_schema',
          json_schema: { name: 'output', strict: true, schema: format }
        };
      }
      if (typeof options.temperature === 'number') {
        openAiBody.temperature = options.temperature;
      }
      if (typeof options.num_predict === 'number') {
        openAiBody.max_tokens = options.num_predict <= 0 ? -1 : options.num_predict;
      } else {
        openAiBody.max_tokens = -1;
      }

      const sendReq = async (payload) =>
        fetch(`http://127.0.0.1:${this.serverPort}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

      try {
        upstream = await sendReq(openAiBody);
      } catch (err) {
        // Recuperação automática caso o llama-server tenha sido reiniciado ou perdido o socket
        await this.unload();
        await this.ensureRunning(model, { withVision: hasImages });
        this.touchIdleTimer();
        try {
          upstream = await sendReq(openAiBody);
        } catch (retryErr) {
          if (!hasImages) throw retryErr;
          const textOnly = messages.map(({ images, ...rest }) => rest);
          await this.unload();
          await this.ensureRunning(model, { withVision: false });
          upstream = await sendReq({ ...openAiBody, messages: this.convertMessagesToOpenAI(textOnly) });
        }
      }

      if (!upstream.ok && hasImages) {
        const textOnly = messages.map(({ images, ...rest }) => rest);
        upstream = await sendReq({ ...openAiBody, messages: this.convertMessagesToOpenAI(textOnly) });
      }
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1);
      this.touchIdleTimer();
    }

    if (!upstream.ok) {
      const errTxt = await upstream.text().catch(() => '');
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: errTxt || `HTTP ${upstream.status}` }));
      return;
    }

    const data = await upstream.json();
    const choice = Array.isArray(data.choices) ? data.choices[0] : null;
    const msg = (choice && choice.message) || { role: 'assistant', content: '' };
    const usage = data.usage || {};

    const formattedMessage = {
      role: 'assistant',
      content: msg.content || ''
    };
    if (msg.reasoning_content) {
      formattedMessage.thinking = msg.reasoning_content;
    }
    if (Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
      formattedMessage.tool_calls = msg.tool_calls.map((tc) => {
        let parsedArgs = tc.function && tc.function.arguments;
        if (typeof parsedArgs === 'string') {
          try {
            parsedArgs = JSON.parse(parsedArgs);
          } catch (_) {}
        }
        return {
          id: tc.id,
          type: 'function',
          function: {
            name: tc.function && tc.function.name,
            arguments: parsedArgs
          }
        };
      });
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        model: model || this.activeModel || 'qwen3.5:4b',
        created_at: new Date().toISOString(),
        message: formattedMessage,
        done: true,
        prompt_eval_count: usage.prompt_tokens || 0,
        eval_count: usage.completion_tokens || 0
      })
    );
    if (shouldUnloadAfter) {
      await this.unload().catch(() => {});
    }
  }

  /**
   * Inicia ponte HTTP local compatível com a API do Ollama (para o Agente de Arquivos e chamadas REST locais)
   * sem depender do aplicativo Ollama.
   */
  async startBridgeServer() {
    if (this.bridgeServer) {
      return this.getBridgeHost();
    }

    const handler = async (req, res) => {
      try {
        const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
        const route = urlObj.pathname;

        if (req.method === 'GET' && (route === '/' || route === '/api/version')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ version: 'llama.cpp-0.7.0 (Motor Nativo Ratel)' }));
          return;
        }

        if (req.method === 'GET' && route === '/api/tags') {
          const models = this.discoverModels();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ models }));
          return;
        }

        if (req.method === 'GET' && route === '/api/ps') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ models: this.getRunningModels() }));
          return;
        }

        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const rawBody = Buffer.concat(chunks).toString('utf-8');
        const body = rawBody ? JSON.parse(rawBody) : {};

        if (req.method === 'POST' && route === '/api/show') {
          const info = this.resolveModel(body.model || body.name) || {
            contextTokens: 32768,
            capabilities: ['completion', 'tools', 'vision']
          };
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              parameters: `num_ctx ${info.contextTokens || 32768}`,
              capabilities: info.capabilities || ['completion', 'tools', 'vision'],
              details: { family: 'qwen3.5', format: 'gguf' },
              model_info: { 'qwen35.context_length': info.contextTokens || 32768 }
            })
          );
          return;
        }

        if (req.method === 'POST' && route === '/api/chat') {
          await this.handleOllamaCompatibleChat(body, res);
          return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Rota não encontrada: ${route}` }));
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
        }
        res.end(JSON.stringify({ error: err ? err.message : 'Erro interno no motor nativo' }));
      }
    };

    this.bridgeServer = http.createServer(handler);
    await new Promise((resolve) => {
      this.bridgeServer.listen(this.bridgePort, '127.0.0.1', () => resolve());
      this.bridgeServer.on('error', () => {
        this.bridgeServer.listen(0, '127.0.0.1', () => {
          const addr = this.bridgeServer.address();
          if (addr && addr.port) this.bridgePort = addr.port;
          resolve();
        });
      });
    });

    // Tenta também escutar na porta 11434 caso o Ollama não esteja rodando
    this.tryListenCompatPort(handler);

    return this.getBridgeHost();
  }

  tryListenCompatPort(handler) {
    if (this.compatServer) return;
    const srv = http.createServer(handler);
    srv.on('error', () => {
      // Porta 11434 já ocupada (ex.: Ollama aberto); usa a porta dedicada bridgePort normalmente
    });
    srv.listen(OLLAMA_COMPAT_PORT, '127.0.0.1', () => {
      this.compatServer = srv;
    });
  }

  getBridgeHost() {
    return `http://127.0.0.1:${this.bridgePort}`;
  }

  async shutdown() {
    await this.unload();
    if (this.compatServer) {
      try {
        this.compatServer.close();
      } catch (_) {}
      this.compatServer = null;
    }
    if (this.bridgeServer) {
      try {
        this.bridgeServer.close();
      } catch (_) {}
      this.bridgeServer = null;
    }
  }
}

module.exports = { LlamaEngine, computeSafeLaunchProfile };
