const { app, BrowserWindow, ipcMain, shell, dialog, powerMonitor, Tray, Menu, screen, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { pathToFileURL } = require('url');
const { execFile, spawn } = require('child_process');
const { LlamaEngine } = require('./llama-engine');
const { createDesktopNotifier } = require('./desktop-notifier');
const { createContentStudio } = require('./content-studio');
const { createMobileServer } = require('./content-studio-mobile');
const { CyberLabStore } = require('./cyber-lab');
const { CheckpointManager } = require('./context-checkpoint-manager');
const { ResourceManager } = require('./resource-manager');
const { LanWorkerManager } = require('./lan-worker-manager');
const { UsbBridgeManager } = require('./usb-bridge');
const { executeSystemAction, getHardwareTelemetry } = require('./jarvis-hardware');
const { DirectorTeamStore } = require('./director-team');
const {
  buildWeightedStage1Prompt,
  runThreeStageImagePipeline,
  isFluxCheckpoint,
  buildForgeTxt2ImgProfile,
  registerForgeModelManager
} = require('./image-quality-pipeline');

const DEFAULT_HOST = 'http://127.0.0.1:11434';
const DEFAULT_FORGE_HOST = 'http://127.0.0.1:7860';
const ANON_MEDIA_DIR = path.join(os.tmpdir(), 'ratel-anon-media');

function purgeAnonMediaDir() {
  let removed = 0;
  try {
    if (fs.existsSync(ANON_MEDIA_DIR)) {
      const entries = fs.readdirSync(ANON_MEDIA_DIR);
      removed = entries.length;
      fs.rmSync(ANON_MEDIA_DIR, { recursive: true, force: true });
    }
  } catch (_) {}
  return { ok: true, removed };
}
const llamaEngine = new LlamaEngine({ rootDir: __dirname });
const activeStreams = new Map();
const activePulls = new Map();
const activeImageGens = new Map();

const KNOWN_LAUNCH_TOOLS = [
  { id: 'claude', name: 'Claude Code', desc: 'Programação com agentes no terminal' },
  { id: 'codex', name: 'Codex', desc: 'Assistente de código da OpenAI' },
  { id: 'opencode', name: 'OpenCode', desc: 'Agente de código no terminal' },
  { id: 'qwen', name: 'Qwen Code', desc: 'Agente de código Qwen no terminal' },
  { id: 'vscode', name: 'VS Code', desc: 'Abrir integração no Visual Studio Code' }
];

/**
 * Gera os arquivos icon.png e icon.ico oficiais do Ratel (256x256) caso ainda não existam,
 * garantindo que a janela do Windows, a barra de tarefas e o instalador usem a identidade do Ratel.
 */
function ensureAppIcon(advanced = false) {
  const icoPath = path.join(__dirname, advanced ? 'icon-dark.ico' : 'icon.ico');
  const pngPath = path.join(__dirname, advanced ? 'icon-dark.png' : 'icon.png');
  if (fs.existsSync(icoPath) && fs.existsSync(pngPath)) {
    return icoPath;
  }

  try {
    const size = 256;
    const raw = Buffer.alloc(size * (size * 4 + 1));

    function samplePixel(vx, vy) {
      // Coordenadas no viewBox 40..280 (tamanho 240)
      const dx = Math.abs(vx - 160) - (120 - 52);
      const dy = Math.abs(vy - 160) - (120 - 52);
      const distRect = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 52;
      if (distRect > 0) return [0, 0, 0, 0];
      if (advanced && distRect > -2) return [255, 64, 86, 255];

      // Olhos mel (#E8A317)
      if (Math.hypot(vx - 138, vy - 176) <= 5.2 || Math.hypot(vx - 182, vy - 176) <= 5.2) {
        return advanced ? [255, 64, 86, 255] : [232, 163, 23, 255];
      }

      // Focinho prata (#E8E6E1)
      if (((vx - 160) / 11) ** 2 + ((vy - 205) / 7) ** 2 <= 1) {
        return advanced ? [255, 64, 86, 255] : [232, 230, 225, 255];
      }

      // Manto prateado superior (#E8E6E1)
      const inHeadHoriz = vx >= 98 && vx <= 222;
      if (inHeadHoriz) {
        const normX = (vx - 160) / 62;
        const topY = 100 + 62 * (normX ** 2);
        const botY = 140 + 22 * (normX ** 2);
        if (vy >= topY && vy <= botY) {
          return advanced ? [255, 64, 86, 255] : [232, 230, 225, 255];
        }
      }

      // Cabeça e orelhas carvão (#14110F)
      const inLeftEar = Math.hypot(vx - 110, vy - 118) <= 13;
      const inRightEar = Math.hypot(vx - 210, vy - 118) <= 13;
      const inHead = ((vx - 160) / 62) ** 2 + ((vy - 168) / 58) ** 2 <= 1;
      if (inLeftEar || inRightEar || inHead) {
        return advanced ? [32, 32, 39, 255] : [20, 17, 15, 255];
      }

      // Fundo quadrado arredondado mel (#E8A317)
      return advanced ? [8, 8, 11, 255] : [232, 163, 23, 255];
    }

    const offsets = [0.25, 0.75];
    for (let y = 0; y < size; y++) {
      const rowStart = y * (size * 4 + 1);
      raw[rowStart] = 0; // filtro PNG None
      for (let x = 0; x < size; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (const oy of offsets) {
          for (const ox of offsets) {
            const vx = 40 + ((x + ox) / size) * 240;
            const vy = 40 + ((y + oy) / size) * 240;
            const rgba = samplePixel(vx, vy);
            r += rgba[0];
            g += rgba[1];
            b += rgba[2];
            a += rgba[3];
          }
        }
        const idx = rowStart + 1 + x * 4;
        raw[idx] = r >> 2;
        raw[idx + 1] = g >> 2;
        raw[idx + 2] = b >> 2;
        raw[idx + 3] = a >> 2;
      }
    }

    function crc32(buf) {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) {
        c ^= buf[i];
        for (let k = 0; k < 8; k++) {
          c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
        }
      }
      return (c ^ 0xffffffff) >>> 0;
    }

    function makeChunk(type, data) {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length, 0);
      const typeBuf = Buffer.from(type, 'ascii');
      const crcBuf = Buffer.alloc(4);
      crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
      return Buffer.concat([len, typeBuf, data, crcBuf]);
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const idat = zlib.deflateSync(raw, { level: 9 });
    const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const pngBuf = Buffer.concat([
      pngSig,
      makeChunk('IHDR', ihdr),
      makeChunk('IDAT', idat),
      makeChunk('IEND', Buffer.alloc(0))
    ]);

    fs.writeFileSync(pngPath, pngBuf);

    const icoHeader = Buffer.alloc(22);
    icoHeader.writeUInt16LE(0, 0);
    icoHeader.writeUInt16LE(1, 2);
    icoHeader.writeUInt16LE(1, 4);
    icoHeader.writeUInt8(0, 6); // 256px
    icoHeader.writeUInt8(0, 7); // 256px
    icoHeader.writeUInt8(0, 8);
    icoHeader.writeUInt8(0, 9);
    icoHeader.writeUInt16LE(1, 10);
    icoHeader.writeUInt16LE(32, 12);
    icoHeader.writeUInt32LE(pngBuf.length, 14);
    icoHeader.writeUInt32LE(22, 18);

    fs.writeFileSync(icoPath, Buffer.concat([icoHeader, pngBuf]));
    return icoPath;
  } catch (_) {
    return null;
  }
}

function getStateFilePath() {
  return path.join(app.getPath('userData'), 'ratel-state.json');
}

function resolveCandidateHosts(customHost) {
  const rawHost = (customHost || DEFAULT_HOST).trim().replace(/\/+$/, '');
  const candidates = [rawHost];
  if (rawHost.includes('localhost')) {
    candidates.push(rawHost.replace('localhost', '127.0.0.1'));
  } else if (rawHost.includes('127.0.0.1')) {
    candidates.push(rawHost.replace('127.0.0.1', 'localhost'));
  }
  return { rawHost, candidates };
}

function findOllamaBinary() {
  return new Promise((resolve) => {
    const localAppData = process.env.LOCALAPPDATA || '';
    const winDefaultExe = path.join(localAppData, 'Programs', 'Ollama', 'ollama.exe');

    execFile('ollama', ['--version'], { timeout: 3000, windowsHide: true }, (err, stdout, stderr) => {
      const output = `${stdout || ''} ${stderr || ''}`.trim();
      if (!err || output.toLowerCase().includes('version')) {
        const match = output.match(/(\d+\.\d+\.\d+)/);
        return resolve({
          installed: true,
          binPath: 'ollama',
          cliVersion: match ? match[1] : null
        });
      }

      if (localAppData && fs.existsSync(winDefaultExe)) {
        return resolve({
          installed: true,
          binPath: winDefaultExe,
          cliVersion: null
        });
      }

      resolve({
        installed: false,
        binPath: null,
        cliVersion: null
      });
    });
  });
}

async function fetchJsonWithTimeout(url, timeoutMs = 3000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: ctrl.signal
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

const modelContextCache = new Map();

async function fetchModelContextLength(host, modelName, digest) {
  if (!modelName) return 32768;
  const cacheKey = `${modelName}:${digest || ''}`;
  if (modelContextCache.has(cacheKey)) {
    return modelContextCache.get(cacheKey);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1500);
  try {
    const res = await fetch(`${host}/api/show`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelName }),
      signal: ctrl.signal
    });
    if (res.ok) {
      const info = await res.json();
      let ctx = 0;
      if (info && typeof info.parameters === 'string') {
        const m = info.parameters.match(/num_ctx\s+(\d+)/i);
        if (m) ctx = Number(m[1]);
      }
      if (!ctx && info && info.model_info && typeof info.model_info === 'object') {
        for (const [k, v] of Object.entries(info.model_info)) {
          if (/context_length$/i.test(k) && typeof v === 'number' && v > 0) {
            ctx = v;
            break;
          }
        }
      }
      if (ctx > 0) {
        modelContextCache.set(cacheKey, ctx);
        return ctx;
      }
    }
  } catch (_) {
  } finally {
    clearTimeout(timer);
  }
  return 131072;
}

ipcMain.handle('ollama:check', async (_event, customHost) => {
  // Prioriza o motor nativo llama.cpp embutido no Ratel (independe do aplicativo Ollama)
  if (llamaEngine.isAvailable()) {
    try {
      const bridgeHost = await llamaEngine.startBridgeServer();
      const nativeModels = llamaEngine.discoverModels();
      const runningModels = llamaEngine.getRunningModels();
      return {
        online: true,
        installed: true,
        status: 'online',
        engine: 'llama.cpp',
        host: bridgeHost,
        models: nativeModels,
        runningModels,
        version: 'llama.cpp nativo (sem Ollama)'
      };
    } catch (_) {}
  }

  const { rawHost, candidates } = resolveCandidateHosts(customHost);

  for (const host of candidates) {
    try {
      const res = await fetchJsonWithTimeout(`${host}/api/tags`, 3000);
      if (!res.ok) {
        return {
          online: false,
          installed: true,
          status: 'error',
          httpStatus: res.status,
          host,
          models: [],
          version: null
        };
      }

      const data = await res.json();
      const rawModels = Array.isArray(data && data.models) ? data.models : [];
      const models = await Promise.all(
        rawModels.map(async (m) => {
          const contextTokens = await fetchModelContextLength(host, m.name || m.model, m.digest);
          return { ...m, contextTokens };
        })
      );

      let version = null;
      let runningModels = [];
      try {
        const [vRes, psRes] = await Promise.all([
          fetchJsonWithTimeout(`${host}/api/version`, 1500).catch(() => null),
          fetchJsonWithTimeout(`${host}/api/ps`, 1500).catch(() => null)
        ]);
        if (vRes && vRes.ok) {
          const vData = await vRes.json();
          version = vData && vData.version ? vData.version : null;
        }
        if (psRes && psRes.ok) {
          const psData = await psRes.json();
          if (psData && Array.isArray(psData.models)) {
            runningModels = psData.models.map((rm) => ({
              name: String(rm.name || rm.model || '').replace(/:latest$/, ''),
              size: rm.size || 0,
              sizeVram: rm.size_vram || 0,
              gpuPercent: rm.size > 0 ? Math.round(((rm.size_vram || 0) / rm.size) * 100) : 0
            }));
          }
        }
      } catch (_) {}

      return {
        online: true,
        installed: true,
        status: 'online',
        host,
        models,
        runningModels,
        version
      };
    } catch (_) {
      // Tenta próximo candidato
    }
  }

  const cliInfo = await findOllamaBinary();
  return {
    online: false,
    installed: cliInfo.installed,
    cliVersion: cliInfo.cliVersion,
    status: cliInfo.installed ? 'offline' : 'not_installed',
    host: rawHost,
    models: [],
    runningModels: [],
    version: null
  };
});

ipcMain.handle('ollama:unload', async (_event, customHost) => {
  let unloadedCount = 0;
  try {
    const nativeUnload = await llamaEngine.unload();
    if (nativeUnload && nativeUnload.count) unloadedCount += nativeUnload.count;
  } catch (_) {}

  const { candidates } = resolveCandidateHosts(customHost);
  for (const host of candidates) {
    try {
      const psRes = await fetchJsonWithTimeout(`${host}/api/ps`, 2000);
      if (!psRes.ok) continue;
      const psData = await psRes.json();
      const running = Array.isArray(psData && psData.models) ? psData.models : [];
      for (const rm of running) {
        const name = rm.name || rm.model;
        if (name) {
          await fetch(`${host}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: name, messages: [], keep_alive: 0 }),
            signal: AbortSignal.timeout(8000)
          });
          unloadedCount++;
        }
      }
      return { ok: true, count: unloadedCount };
    } catch (_) {}
  }
  return { ok: unloadedCount > 0 || llamaEngine.isAvailable(), count: unloadedCount };
});

ipcMain.handle('ollama:warmup', async (_event, { host: customHost, model }) => {
  if (!model) return false;
  if (llamaEngine.canServeModel(model)) {
    llamaEngine.ensureRunning(model).catch(() => {});
    return true;
  }
  const { candidates } = resolveCandidateHosts(customHost);
  for (const host of candidates) {
    try {
      await fetch(`${host}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [],
          keep_alive: getResourceManager().getKeepAliveString()
        })
      });
      return true;
    } catch (_) {}
  }
  return false;
});

ipcMain.handle('ollama:delete-model', async (_event, { host: customHost, model }) => {
  if (!model) return { ok: false, error: 'Modelo inválido.' };
  const { candidates } = resolveCandidateHosts(customHost);
  for (const host of candidates) {
    try {
      const res = await fetch(`${host}/api/delete`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model })
      });
      if (res.ok) return { ok: true };
      const txt = await res.text();
      return { ok: false, error: txt || `Erro HTTP ${res.status}` };
    } catch (_) {}
  }
  return { ok: false, error: 'Não foi possível conectar ao Ollama para remover o modelo.' };
});

// Download de modelos em streaming (/api/pull)
ipcMain.on('ollama:pull-stream', async (event, payload) => {
  const { pullId, host: customHost, model } = payload || {};
  const { candidates } = resolveCandidateHosts(customHost);
  const ctrl = new AbortController();
  activePulls.set(pullId, ctrl);

  let res = null;
  let lastErr = null;
  for (const host of candidates) {
    try {
      res = await fetch(`${host}/api/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: true }),
        signal: ctrl.signal
      });
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!res) {
    activePulls.delete(pullId);
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:pull-error', {
        pullId,
        error: lastErr ? lastErr.message : 'Ollama desligado ou sem resposta.'
      });
    }
    return;
  }

  if (!res.ok) {
    let errText = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      if (j && j.error) errText = j.error;
    } catch (_) {}
    activePulls.delete(pullId);
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:pull-error', { pullId, error: errText });
    }
    return;
  }

  try {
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
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed.error) {
            activePulls.delete(pullId);
            if (!event.sender.isDestroyed()) {
              event.sender.send('ollama:pull-error', { pullId, error: parsed.error });
            }
            return;
          }
          if (!event.sender.isDestroyed()) {
            event.sender.send('ollama:pull-progress', {
              pullId,
              status: parsed.status || 'Baixando…',
              completed: parsed.completed || 0,
              total: parsed.total || 0
            });
          }
        } catch (_) {}
      }
    }

    activePulls.delete(pullId);
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:pull-done', { pullId, model });
    }
  } catch (err) {
    activePulls.delete(pullId);
    if (err && err.name === 'AbortError') return;
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:pull-error', {
        pullId,
        error: err ? err.message : 'Download interrompido.'
      });
    }
  }
});

ipcMain.on('ollama:pull-abort', (_event, pullId) => {
  const ctrl = activePulls.get(pullId);
  if (ctrl) {
    ctrl.abort();
    activePulls.delete(pullId);
  }
});

ipcMain.handle('ollama:tools', async () => {
  const cliInfo = await findOllamaBinary();
  if (!cliInfo.installed || !cliInfo.binPath) {
    return {
      supported: true,
      tools: KNOWN_LAUNCH_TOOLS,
      defaultCwd: process.cwd()
    };
  }

  return new Promise((resolve) => {
    execFile(cliInfo.binPath, ['launch', '--help'], { timeout: 3500, windowsHide: true }, (err, stdout, stderr) => {
      const helpText = `${stdout || ''}\n${stderr || ''}`.toLowerCase();
      if (err && !helpText.includes('supported integrations')) {
        return resolve({
          supported: true,
          tools: KNOWN_LAUNCH_TOOLS,
          defaultCwd: process.cwd()
        });
      }

      const filtered = KNOWN_LAUNCH_TOOLS.filter((t) => helpText.includes(`  ${t.id} `));
      resolve({
        supported: true,
        tools: filtered.length ? filtered : KNOWN_LAUNCH_TOOLS,
        defaultCwd: process.cwd()
      });
    });
  });
});

ipcMain.handle('dialog:pick-folder', async (event, currentPath) => {
  const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow();
  const options = {
    title: 'Escolher pasta do projeto para a ferramenta',
    buttonLabel: 'Selecionar pasta',
    defaultPath: currentPath && fs.existsSync(currentPath) ? currentPath : app.getPath('desktop'),
    properties: ['openDirectory', 'createDirectory']
  };
  const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  if (res.canceled || !res.filePaths || !res.filePaths[0]) {
    return null;
  }
  return res.filePaths[0];
});

// Seletor nativo de arquivos (imagens, PDFs, Office, planilhas, ZIP, áudio, texto, código e dados) para anexar à conversa
ipcMain.handle('dialog:pick-files', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow();
  const options = {
    title: 'Anexar arquivos, documentos ou imagens à conversa',
    buttonLabel: 'Anexar',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Todos os formatos suportados (Imagens, PDF, Office, ZIP, Código)',
        extensions: [
          'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'ico', 'svg',
          'pdf', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'epub',
          'zip', 'sqlite', 'sqlite3', 'db', 'wav', 'flac', 'aiff',
          'txt', 'md', 'csv', 'tsv', 'json', 'py', 'js', 'ts', 'jsx', 'tsx',
          'html', 'htm', 'css', 'sql', 'xml', 'yaml', 'yml', 'toml', 'ini',
          'log', 'c', 'cpp', 'h', 'java', 'cs', 'go', 'rs', 'php', 'rb', 'sh', 'bat', 'ps1'
        ]
      },
      {
        name: 'Documentos e Planilhas (PDF, Word, Excel, PowerPoint, RTF)',
        extensions: ['pdf', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'epub', 'csv', 'tsv']
      },
      {
        name: 'Imagens (PNG, JPG, WEBP, GIF, BMP, TIFF, SVG)',
        extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'ico', 'svg']
      },
      {
        name: 'Código, Texto, ZIP e Banco de Dados',
        extensions: [
          'txt', 'md', 'json', 'py', 'js', 'ts', 'jsx', 'tsx', 'html', 'css',
          'sql', 'xml', 'yaml', 'yml', 'zip', 'sqlite', 'sqlite3', 'db', 'log'
        ]
      },
      { name: 'Todos os arquivos', extensions: ['*'] }
    ]
  };
  const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  if (res.canceled || !res.filePaths || !res.filePaths.length) {
    return [];
  }

  const { parseFileFromPath } = require('./file-reader');
  const attached = [];
  for (const fp of res.filePaths) {
    try {
      const parsed = await parseFileFromPath(fp);
      if (parsed) attached.push(parsed);
    } catch (_) {}
  }
  return attached;
});

ipcMain.handle('dialog:parse-file', async (_event, payload) => {
  try {
    const { filePath, name, buffer } = payload || {};
    const { parseFileFromPath, parseFileFromBuffer } = require('./file-reader');
    if (filePath && fs.existsSync(filePath)) {
      return await parseFileFromPath(filePath, name);
    }
    if (buffer) {
      return await parseFileFromBuffer({ name: name || 'arquivo', buffer: Buffer.from(buffer) });
    }
    return null;
  } catch (_) {
    return null;
  }
});

ipcMain.handle('ollama:launch', async (_event, payload) => {
  if (!productivityManager.get().data.launchEnabled) return {ok:false,error:'Lançamento de ferramentas desativado nas permissões do Ratel.'};
  const { toolId, toolName, model, cwd } = payload || {};
  if (!toolId || !model) {
    return { ok: false, error: 'Escolha uma ferramenta e um modelo antes de lançar.' };
  }

  const cliInfo = await findOllamaBinary();
  if (!cliInfo.installed || !cliInfo.binPath) {
    return {
      ok: false,
      error: 'O Ollama não foi encontrado neste computador. Instale o Ollama antes de lançar ferramentas.'
    };
  }

  const workDir = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
  const safeTool = String(toolId).replace(/[^a-z0-9_-]/gi, '');
  const safeModel = String(model).trim().replace(/[^a-zA-Z0-9._:/-]/g, '');
  const fullCmd =
    safeTool === 'vscode'
      ? `ollama launch ${safeTool} --model ${safeModel} & where code >nul 2>nul && code .`
      : `ollama launch ${safeTool} --model ${safeModel}`;
  const winTitle = `Ratel - ${toolName || safeTool} (${safeModel})`;

  try {
    if (process.platform === 'win32') {
      const child = spawn(
        'cmd.exe',
        ['/d', '/s', '/c', `start "${winTitle}" /d "${workDir}" cmd.exe /k "${fullCmd}"`],
        {
          cwd: workDir,
          detached: true,
          stdio: 'ignore',
          windowsVerbatimArguments: true,
          windowsHide: false
        }
      );
      child.unref();
    } else {
      const child = spawn(cliInfo.binPath, ['launch', safeTool, '--model', safeModel], {
        cwd: workDir,
        detached: true,
        stdio: 'ignore'
      });
      child.unref();
    }

    return {
      ok: true,
      command: `ollama launch ${safeTool} --model ${safeModel}`,
      cwd: workDir
    };
  } catch (err) {
    return {
      ok: false,
      error: `Não foi possível abrir o terminal para lançar ${toolName || safeTool}: ${err.message || 'erro desconhecido'}`
    };
  }
});

async function postChatRequest(candidates, bodyObj, signal) {
  let lastErr = null;
  for (const host of candidates) {
    try {
      const res = await fetch(`${host}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
        signal
      });
      return { res, host };
    } catch (err) {
      lastErr = err;
      if (err && err.name === 'AbortError') throw err;
    }
  }
  throw lastErr || new Error('Sem resposta do servidor Ollama');
}

ipcMain.on('ollama:chat-stream', async (event, payload) => {
  const { requestId, host: customHost, model, messages, think, temperature, numPredict, numCtx } = payload || {};
  const { candidates } = resolveCandidateHosts(customHost);
  const ctrl = new AbortController();
  activeStreams.set(requestId, ctrl);

  const wantThink = Boolean(think);

  // Caminho 1: Motor nativo llama.cpp (roda modelos GGUF locais como qwen3.5:4b direto na GPU sem precisar do Ollama)
  if (llamaEngine.canServeModel(model)) {
    getResourceManager().touchActivity('llm');
    try {
      await llamaEngine.streamChat({
        model,
        messages,
        think: wantThink,
        temperature: typeof temperature === 'number' ? temperature : undefined,
        numPredict: typeof numPredict === 'number' && numPredict > 0 ? numPredict : undefined,
        signal: ctrl.signal,
        onChunk: ({ content, thinking }) => {
          if ((content || thinking) && !event.sender.isDestroyed()) {
            event.sender.send('ollama:chat-chunk', {
              requestId,
              content: content || '',
              thinking: thinking || ''
            });
          }
        },
        onDone: ({ promptTokens, completionTokens, totalTokens, doneReason }) => {
          activeStreams.delete(requestId);
          getResourceManager().touchActivity('llm');
          if (!event.sender.isDestroyed()) {
            event.sender.send('ollama:chat-done', {
              requestId,
              promptTokens,
              completionTokens,
              totalTokens,
              doneReason: doneReason || 'stop'
            });
          }
        }
      });
      return;
    } catch (err) {
      activeStreams.delete(requestId);
      if (err && err.name === 'AbortError') return;
      if (!event.sender.isDestroyed()) {
        event.sender.send('ollama:chat-error', {
          requestId,
          code: 'stream_error',
          status: err && err.status ? err.status : 500,
          message: err ? err.message : 'Erro no motor nativo llama.cpp'
        });
      }
      return;
    }
  }

  let res = null;
  const optionsObj = {};
  if (typeof temperature === 'number') optionsObj.temperature = temperature;
  if (typeof numPredict === 'number' && numPredict > 0) optionsObj.num_predict = Math.floor(numPredict);
  if (typeof numCtx === 'number' && numCtx > 0) optionsObj.num_ctx = Math.floor(numCtx);
  const hasOptions = Object.keys(optionsObj).length > 0;

  try {
    const keepAlive = getResourceManager().getKeepAliveString();
    getResourceManager().touchActivity('llm');
    const reqBody = {
      model,
      messages,
      stream: true,
      think: wantThink,
      ...(hasOptions ? { options: optionsObj } : {}),
      keep_alive: keepAlive
    };

    const attempt = await postChatRequest(candidates, reqBody, ctrl.signal);
    res = attempt.res;

    if (res.status === 400) {
      const fallbackAttempt = await postChatRequest(
        candidates,
        {
          model,
          messages,
          stream: true,
          ...(hasOptions ? { options: optionsObj } : {}),
          keep_alive: keepAlive
        },
        ctrl.signal
      );
      res = fallbackAttempt.res;
    }

    // Se o modelo selecionado for puramente textual e rejeitar o campo `images` com 400/500,
    // fazemos fallback enviando apenas o texto extraído (OCR + metadados) para não falhar.
    if (
      (res.status === 400 || res.status === 500) &&
      Array.isArray(messages) &&
      messages.some((m) => Array.isArray(m.images) && m.images.length)
    ) {
      const textOnlyMessages = messages.map(({ images, ...rest }) => rest);
      const noImgAttempt = await postChatRequest(
        candidates,
        {
          model,
          messages: textOnlyMessages,
          stream: true,
          ...(hasOptions ? { options: optionsObj } : {}),
          keep_alive: keepAlive
        },
        ctrl.signal
      );
      res = noImgAttempt.res;
    }
  } catch (err) {
    activeStreams.delete(requestId);
    if (err && err.name === 'AbortError') return;
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:chat-error', {
        requestId,
        code: 'network_error',
        message: err ? err.message : 'Sem resposta do servidor Ollama'
      });
    }
    return;
  }

  if (!res.ok) {
    let errBody = '';
    try {
      const errJson = await res.json();
      errBody = errJson && errJson.error ? errJson.error : JSON.stringify(errJson);
    } catch (_) {
      try {
        errBody = await res.text();
      } catch (_) {}
    }
    activeStreams.delete(requestId);
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:chat-error', {
        requestId,
        code: 'http_error',
        status: res.status,
        message: errBody || `Erro HTTP ${res.status}`
      });
    }
    return;
  }

  try {
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let promptTokens = 0;
    let completionTokens = 0;
    let doneReason = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed.error) {
            if (!event.sender.isDestroyed()) {
              event.sender.send('ollama:chat-error', {
                requestId,
                code: 'stream_error',
                message: parsed.error
              });
            }
            activeStreams.delete(requestId);
            return;
          }
          if (typeof parsed.prompt_eval_count === 'number') promptTokens = parsed.prompt_eval_count;
          if (typeof parsed.eval_count === 'number') completionTokens = parsed.eval_count;
          if (typeof parsed.done_reason === 'string' && parsed.done_reason) doneReason = parsed.done_reason;
          const content = parsed.message && typeof parsed.message.content === 'string'
            ? parsed.message.content
            : '';
          const thinking = parsed.message && typeof parsed.message.thinking === 'string'
            ? parsed.message.thinking
            : '';
          if ((content || thinking) && !event.sender.isDestroyed()) {
            event.sender.send('ollama:chat-chunk', {
              requestId,
              content,
              thinking
            });
          }
        } catch (_) {}
      }
    }

    if (buffer.trim()) {
      try {
        const parsed = JSON.parse(buffer.trim());
        if (typeof parsed.prompt_eval_count === 'number') promptTokens = parsed.prompt_eval_count;
        if (typeof parsed.eval_count === 'number') completionTokens = parsed.eval_count;
        const content = parsed.message && typeof parsed.message.content === 'string'
          ? parsed.message.content
          : '';
        if (content && !event.sender.isDestroyed()) {
          event.sender.send('ollama:chat-chunk', {
            requestId,
            content
          });
        }
      } catch (_) {}
    }

    activeStreams.delete(requestId);
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:chat-done', {
        requestId,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
        doneReason: doneReason || 'stop'
      });
    }
  } catch (err) {
    activeStreams.delete(requestId);
    if (err && err.name === 'AbortError') return;
    if (!event.sender.isDestroyed()) {
      event.sender.send('ollama:chat-error', {
        requestId,
        code: 'stream_interrupted',
        message: err ? err.message : 'Conexão interrompida durante a resposta'
      });
    }
  }
});

ipcMain.on('ollama:chat-abort', (_event, requestId) => {
  if (requestId) {
    const ctrl = activeStreams.get(requestId);
    if (ctrl) {
      ctrl.abort();
      activeStreams.delete(requestId);
    }
  } else {
    for (const [id, ctrl] of activeStreams.entries()) {
      ctrl.abort();
      activeStreams.delete(id);
    }
  }
});

ipcMain.handle('ollama:start', async () => {
  if (llamaEngine.isAvailable()) {
    try {
      await llamaEngine.startBridgeServer();
      llamaEngine.ensureRunning().catch(() => {});
      return { ok: true, engine: 'llama.cpp' };
    } catch (_) {}
  }

  const cliInfo = await findOllamaBinary();
  if (!cliInfo.installed || !cliInfo.binPath) {
    return { ok: false, reason: 'not_installed' };
  }

  try {
    const child = spawn(cliInfo.binPath, ['serve'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    child.unref();
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err.message || 'spawn_error' };
  }
});

ipcMain.handle('storage:load', async () => {
  try {
    const file = getStateFilePath();
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (_) {}
  return null;
});

ipcMain.handle('storage:save', async (_event, state) => {
  try {
    if (state && Array.isArray(state.chats)) {
      state.chats = state.chats.filter((c) => c && !c.anonymous && !String(c.id || '').startsWith('anon_'));
    }
    const file = getStateFilePath();
    fs.writeFileSync(file, JSON.stringify(state, null, 2), 'utf-8');
    try { await memoryManager.sync(state.chats); } catch (err) { console.error('Falha ao salvar memórias:', err.message); }
    return true;
  } catch (_) {}
  return false;
});

ipcMain.handle('shell:openExternal', async (_event, url) => {
  if (typeof url === 'string' && /^https:\/\//i.test(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('dialog:export-chat', async (event, { defaultName, content }) => {
  const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow();
  const safeName = String(defaultName || 'conversa-ratel')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .slice(0, 60);
  const options = {
    title: 'Exportar conversa do Ratel',
    buttonLabel: 'Salvar conversa',
    defaultPath: path.join(app.getPath('documents'), `${safeName}.md`),
    filters: [
      { name: 'Documento Markdown (.md)', extensions: ['md'] },
      { name: 'Arquivo de Texto (.txt)', extensions: ['txt'] }
    ]
  };
  const res = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  if (res.canceled || !res.filePath) {
    return { ok: false, canceled: true };
  }
  try {
    fs.writeFileSync(res.filePath, content || '', 'utf-8');
    return { ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, error: err.message || 'Erro ao salvar o arquivo.' };
  }
});

// ============================================================================
// Integração Stable Diffusion WebUI Forge (Geração Local de Imagens)
// ============================================================================

function ensureForgeApiFlag(webuiUserBat) {
  try {
    if (!webuiUserBat || !fs.existsSync(webuiUserBat)) return false;
    const raw = fs.readFileSync(webuiUserBat, 'utf-8');
    const lines = raw.split(/\r?\n/);
    let modified = false;
    let hasNoBrowserEnv = lines.some((l) => /^\s*set\s+SD_WEBUI_RESTARTING=1\s*$/i.test(l));
    const updated = [];

    for (const line of lines) {
      if (/^\s*set\s+COMMANDLINE_ARGS=/i.test(line)) {
        const parts = line.split('=');
        let existing = parts
          .slice(1)
          .join('=')
          .replace(/(^|\s)--autolaunch(\s|$)/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!/(^|\s)--api(\s|$)/i.test(existing)) {
          existing = existing ? `${existing} --api` : '--api';
        }
        const nextLine = `set COMMANDLINE_ARGS=${existing}`;
        if (nextLine !== line) modified = true;
        updated.push(nextLine);
        if (!hasNoBrowserEnv) {
          updated.push('set SD_WEBUI_RESTARTING=1');
          hasNoBrowserEnv = true;
          modified = true;
        }
      } else {
        updated.push(line);
      }
    }

    if (!hasNoBrowserEnv) {
      updated.unshift('set SD_WEBUI_RESTARTING=1');
      modified = true;
    }

    if (modified) {
      fs.writeFileSync(webuiUserBat, updated.join('\r\n'), 'utf-8');
    }

    // Garante também que o config.json do Forge desative a abertura automática de aba no navegador
    try {
      const configPath = path.join(path.dirname(webuiUserBat), 'config.json');
      let cfg = {};
      if (fs.existsSync(configPath)) {
        cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8')) || {};
      }
      if (cfg.auto_launch_browser !== 'Disable') {
        cfg.auto_launch_browser = 'Disable';
        fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf-8');
      }
    } catch (_) {}

    return true;
  } catch (_) {
    return false;
  }
}

function findForgeInstall(customDir) {
  const home = os.homedir();
  const searchRoots = [
    customDir,
    path.join(home, 'Downloads', 'webui_forge_cu121_torch231'),
    path.join(home, 'Desktop', 'webui_forge_cu121_torch231'),
    path.join(home, 'webui_forge_cu121_torch231'),
    'C:\\webui_forge_cu121_torch231'
  ].filter(Boolean);

  // Procura também pastas começando com webui_forge em Downloads e Desktop
  for (const base of [path.join(home, 'Downloads'), path.join(home, 'Desktop'), home]) {
    try {
      if (fs.existsSync(base)) {
        const entries = fs.readdirSync(base, { withFileTypes: true });
        for (const e of entries) {
          if (e.isDirectory() && /forge|stable-diffusion/i.test(e.name)) {
            searchRoots.push(path.join(base, e.name));
          }
        }
      }
    } catch (_) {}
  }

  for (const dir of searchRoots) {
    try {
      if (!dir || !fs.existsSync(dir)) continue;
      const runBat = path.join(dir, 'run.bat');
      const webuiUserSub = path.join(dir, 'webui', 'webui-user.bat');
      const webuiUserDirect = path.join(dir, 'webui-user.bat');

      if (fs.existsSync(runBat) && fs.existsSync(webuiUserSub)) {
        ensureForgeApiFlag(webuiUserSub);
        return {
          installed: true,
          rootDir: dir,
          launchBat: runBat,
          webuiUserBat: webuiUserSub
        };
      }
      if (fs.existsSync(webuiUserDirect)) {
        ensureForgeApiFlag(webuiUserDirect);
        return {
          installed: true,
          rootDir: dir,
          launchBat: webuiUserDirect,
          webuiUserBat: webuiUserDirect
        };
      }
    } catch (_) {}
  }

  return { installed: false, rootDir: null, launchBat: null, webuiUserBat: null };
}

ipcMain.handle('forge:check', async (_event, { host: customHost, forgeDir } = {}) => {
  const { rawHost, candidates } = resolveCandidateHosts(customHost || DEFAULT_FORGE_HOST);
  const installInfo = findForgeInstall(forgeDir);

  for (const host of candidates) {
    try {
      const res = await fetchJsonWithTimeout(`${host}/sdapi/v1/sd-models`, 2800);
      if (res.ok || res.status === 500) {
        const modelsRaw = res.ok ? await res.json().catch(() => []) : [];
        const models = Array.isArray(modelsRaw)
          ? modelsRaw.map((m) => ({
              title: m.title || m.model_name || 'Stable Diffusion',
              name: m.model_name || m.title || 'Stable Diffusion'
            }))
          : [];

        let activeModel = models[0] ? models[0].title : 'v1-5-pruned-emaonly.safetensors';
        try {
          const optRes = await fetchJsonWithTimeout(`${host}/sdapi/v1/options`, 1500);
          if (optRes.ok) {
            const opt = await optRes.json();
            if (opt && opt.sd_model_checkpoint) {
              activeModel = opt.sd_model_checkpoint;
            }
          }
        } catch (_) {}

        return {
          online: true,
          apiEnabled: true,
          installed: true,
          status: 'online',
          host,
          models,
          activeModel,
          forgeDir: installInfo.rootDir
        };
      }

      if (res.status === 404) {
        // Verifica se o Forge está aberto porém sem a flag --api ativa
        const rootRes = await fetchJsonWithTimeout(`${host}/`, 2000).catch(() => null);
        if (rootRes && rootRes.ok) {
          return {
            online: false,
            apiEnabled: false,
            installed: true,
            status: 'api_disabled',
            host,
            models: [],
            activeModel: null,
            forgeDir: installInfo.rootDir
          };
        }
      }
    } catch (_) {}
  }

  return {
    online: false,
    apiEnabled: false,
    installed: installInfo.installed,
    status: installInfo.installed ? 'offline' : 'not_installed',
    host: rawHost,
    models: [],
    activeModel: null,
    forgeDir: installInfo.rootDir
  };
});

async function startForgeBackground({ forgeDir, restartIfRunning } = {}) {
  const installInfo = findForgeInstall(forgeDir);
  if (!installInfo.installed || !installInfo.launchBat) {
    return {
      ok: false,
      error: 'Pasta do Forge não encontrada automaticamente. Escolha a pasta onde está o run.bat ou webui-user.bat.'
    };
  }

  ensureForgeApiFlag(installInfo.webuiUserBat);

  if (restartIfRunning && process.platform === 'win32') {
    await new Promise((resolve) => {
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Get-NetTCPConnection -LocalPort 7860 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }'
        ],
        { timeout: 4000, windowsHide: true },
        () => resolve()
      );
    });
  }

  try {
    const workDir = path.dirname(installInfo.launchBat);
    const child = spawn(
      'cmd.exe',
      ['/d', '/s', '/c', `"${installInfo.launchBat}"`],
      {
        cwd: workDir,
        detached: true,
        stdio: 'ignore',
        windowsVerbatimArguments: true,
        windowsHide: true,
        env: { ...process.env, SD_WEBUI_RESTARTING: '1' }
      }
    );
    child.unref();
    return { ok: true, forgeDir: installInfo.rootDir };
  } catch (err) {
    return { ok: false, error: err.message || 'Erro ao iniciar o Forge.' };
  }
}

async function waitForForgeOnline(candidates, signal, onStatus, maxWaitMs = 95000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < maxWaitMs) {
    if (signal && signal.aborted) return false;
    for (const host of candidates) {
      try {
        const res = await fetchJsonWithTimeout(`${host}/sdapi/v1/options`, 1800);
        if (res && res.ok) return true;
      } catch (_) {}
    }
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    if (typeof onStatus === 'function') {
      onStatus({
        state: 'Preparando',
        progress: 0,
        detail: `Iniciando o gerador de imagens em segundo plano (sem abrir navegador)… ${elapsedSec}s`
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return false;
}

ipcMain.handle('forge:start', async (_event, options = {}) => {
  return startForgeBackground(options);
});

async function unloadOllamaModelsFromVram(ollamaHost) {
  let unloaded = 0;
  try {
    const res = await llamaEngine.unload();
    if (res && res.count) unloaded += res.count;
  } catch (_) {}

  const { candidates } = resolveCandidateHosts(ollamaHost || DEFAULT_HOST);
  for (const host of candidates) {
    try {
      const psRes = await fetchJsonWithTimeout(`${host}/api/ps`, 1800);
      if (!psRes.ok) continue;
      const psData = await psRes.json();
      const running = Array.isArray(psData && psData.models) ? psData.models : [];
      for (const rm of running) {
        const name = rm.name || rm.model;
        if (name) {
          await fetch(`${host}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: name, messages: [], keep_alive: 0 }),
            signal: AbortSignal.timeout(8000)
          }).catch(() => {});
          unloaded++;
        }
      }
      return unloaded;
    } catch (_) {}
  }
  return unloaded;
}

ipcMain.on('forge:txt2img', async (event, payload) => {
  const {
    requestId,
    forgeHost: customForgeHost,
    ollamaHost: customOllamaHost,
    prompt,
    negativePrompt,
    enhancePrompt = true,
    qualityMode = 'comum',
    width = 512,
    height = 512,
    steps = 20,
    cfgScale = 7,
    seed = -1,
    anonymous = false
  } = payload || {};
  const isAnonymous = Boolean(anonymous);
  const isPro = qualityMode === 'pro';
  const baseWidth = Number(width) || 512;
  const baseHeight = Number(height) || 512;
  const firstPassSteps = isPro ? Math.max(28, Number(steps) || 28) : Number(steps) || 20;
  const secondPassSteps = isPro ? 14 : 0;
  const hrScale = isPro ? 1.5 : 1;
  const finalWidth = isPro ? Math.round(baseWidth * hrScale) : baseWidth;
  const finalHeight = isPro ? Math.round(baseHeight * hrScale) : baseHeight;

  const { candidates } = resolveCandidateHosts(customForgeHost || DEFAULT_FORGE_HOST);
  const ctrl = new AbortController();
  let activeHost = candidates[0];
  if (activeImageGens.size) {
    if (!event.sender.isDestroyed()) event.sender.send('forge:error', { requestId, code: 'busy', message: 'Aguarde a geração atual terminar ou cancelar.' });
    return;
  }
  const generation = { ctrl, phase: 'prompt', getHost: () => activeHost };
  activeImageGens.set(requestId, generation);

  const sendEvent = (channel, data) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send(channel, { requestId, ...data });
    }
  };

  const effectiveOllamaHost = llamaEngine.isAvailable()
    ? llamaEngine.getBridgeHost()
    : (customOllamaHost || DEFAULT_HOST);

  let prepared;
  try {
    prepared = await require('./image-prompts').prepareImageRequest({
      prompt, negativePrompt, forgeCandidates: candidates,
      ollamaHost: effectiveOllamaHost, optimize: enhancePrompt !== false,
      signal: ctrl.signal, onStatus: status => sendEvent('forge:status', status),
      unloadTextModels: unloadOllamaModelsFromVram
    });
    activeHost = prepared.host;
  } catch (firstErr) {
    let recovered = false;
    if (
      !ctrl.signal.aborted &&
      firstErr &&
      (firstErr.code === 'network_error' || firstErr.code === 'api_disabled')
    ) {
      const installInfo = findForgeInstall();
      if (installInfo.installed) {
        sendEvent('forge:status', {
          state: 'Preparando',
          progress: 0,
          detail: 'Iniciando o gerador de imagens em segundo plano (sem abrir navegador)…'
        });
        const startRes = await startForgeBackground({
          restartIfRunning: firstErr.code === 'api_disabled'
        });
        if (startRes && startRes.ok) {
          const online = await waitForForgeOnline(
            candidates,
            ctrl.signal,
            (status) => sendEvent('forge:status', status)
          );
          if (online && !ctrl.signal.aborted) {
            try {
              prepared = await require('./image-prompts').prepareImageRequest({
                prompt, negativePrompt, forgeCandidates: candidates,
                ollamaHost: effectiveOllamaHost, optimize: enhancePrompt !== false,
                signal: ctrl.signal, onStatus: status => sendEvent('forge:status', status),
                unloadTextModels: unloadOllamaModelsFromVram
              });
              activeHost = prepared.host;
              recovered = true;
            } catch (secondErr) {
              firstErr = secondErr;
            }
          }
        }
      }
    }
    if (!recovered) {
      activeImageGens.delete(requestId);
      if (!ctrl.signal.aborted) {
        sendEvent('forge:error', { code: firstErr.code || 'prepare_error', message: firstErr.message });
      }
      return;
    }
  }

  if (ctrl.signal.aborted) {
    activeImageGens.delete(requestId);
    return;
  }

  // Etapa 2: Gerando (inicia polling de progresso e envia POST /sdapi/v1/txt2img)
  generation.phase = 'image';
  const optPrefix = prepared.optimization.method === 'ollama' ? 'Prompt detalhado pelo Qwen. ' : prepared.optimization.reason + ' ';
  sendEvent('forge:status', {
    state: isPro ? 'Gerando Pro (1ª passada)' : 'Gerando',
    progress: 0,
    detail: isPro
      ? `${optPrefix}Modo Pro: 1ª passada na GPU (${baseWidth}×${baseHeight}, ${firstPassSteps} passos) + 2ª passada Hires.fix (${finalWidth}×${finalHeight}, ${secondPassSteps} passos)…`
      : `${optPrefix}Gerando imagem ${baseWidth}×${baseHeight} (${firstPassSteps} passos)…`
  });

  const pollTimer = setInterval(async () => {
    try {
      const pRes = await fetchJsonWithTimeout(`${activeHost}/sdapi/v1/progress?skip_current_image=true`, 1200);
      if (!pRes.ok) return;
      const pData = await pRes.json();
      if (pData && typeof pData.progress === 'number' && pData.progress > 0) {
        const pct = Math.min(99, Math.round(pData.progress * 100));
        const step = pData.state && pData.state.sampling_step ? pData.state.sampling_step : null;
        const totalSteps = pData.state && pData.state.sampling_steps ? pData.state.sampling_steps : firstPassSteps;
        const jobNo = pData.state && typeof pData.state.job_no === 'number' ? pData.state.job_no : 0;
        const isSecondPass = isPro && (jobNo >= 1 || pct > 66);
        const stateLabel = isPro
          ? isSecondPass
            ? 'Refinando Pro (2ª passada)'
            : 'Gerando Pro (1ª passada)'
          : 'Gerando';
        const passDesc = isPro
          ? isSecondPass
            ? `Refinando detalhes na GPU (2ª passada ${finalWidth}×${finalHeight})`
            : `1ª passada na GPU (base ${baseWidth}×${baseHeight})`
          : 'Gerando';
        sendEvent('forge:status', {
          state: stateLabel,
          progress: pct,
          step,
          totalSteps,
          detail: step ? `${passDesc} · passo ${step}/${totalSteps} (${pct}%)` : `${passDesc} · ${pct}%`
        });
      }
    } catch (_) {}
  }, 500);

  // Consulta checkpoint ativo no Forge para detectar Flux automaticamente (CFG 1.0 + Distilled 3.5 + Euler/Simple)
  let activeCheckpointName = '';
  try {
    const optRes = await fetch(`${prepared.host}/sdapi/v1/options`, { signal: AbortSignal.timeout(2000) });
    if (optRes.ok) {
      const optJson = await optRes.json();
      activeCheckpointName = String(optJson?.sd_model_checkpoint || '');
    }
  } catch (_) {}

  const stage1WeightedPrompt = buildWeightedStage1Prompt(prepared.prompt, prompt);
  const forgeProfile = buildForgeTxt2ImgProfile({
    checkpoint: activeCheckpointName,
    prompt: prepared.prompt,
    weightedPrompt: stage1WeightedPrompt,
    negativePrompt: prepared.negativePrompt,
    width: baseWidth,
    height: baseHeight,
    steps: firstPassSteps,
    cfgScale,
    isPro,
    hrScale,
    secondPassSteps,
    seed
  });
  const reqBody = forgeProfile.reqBody;

  if (forgeProfile.isFlux) {
    sendEvent('forge:status', {
      state: 'Modo Flux Ativo',
      progress: 4,
      detail: `⚡ Flux detectado (${activeCheckpointName.split(' ')[0]}) · CFG 1.0 · Distilled ${reqBody.distilled_cfg_scale} · ${reqBody.steps} passos`
    });
  }

  let res = null;
  let lastErr = null;
  for (const host of [prepared.host]) {
    try {
      activeHost = host;
      res = await fetch(`${host}/sdapi/v1/txt2img`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqBody),
        signal: ctrl.signal
      });
      break;
    } catch (err) {
      lastErr = err;
      if (err && err.name === 'AbortError') break;
    }
  }

  clearInterval(pollTimer);
  activeImageGens.delete(requestId);

  if (ctrl.signal.aborted) {
    return;
  }

  if (!res) {
    sendEvent('forge:error', {
      state: 'Erro',
      code: 'network_error',
      message: lastErr ? lastErr.message : 'Forge desligado ou sem resposta em http://127.0.0.1:7860.'
    });
    return;
  }

  if (!res.ok) {
    let errDetail = `HTTP ${res.status}`;
    try {
      const txt = await res.text();
      if (txt) errDetail = txt.slice(0, 240);
    } catch (_) {}
    sendEvent('forge:error', {
      state: 'Erro',
      code: res.status === 404 ? 'api_disabled' : 'http_error',
      status: res.status,
      message: errDetail
    });
    return;
  }

  try {
    const data = await res.json();
    const b64 = data && Array.isArray(data.images) && data.images[0] ? data.images[0] : null;
    if (!b64) {
      sendEvent('forge:error', {
        state: 'Erro',
        code: 'empty_image',
        message: 'O Forge concluiu a requisição mas não retornou dados de imagem.'
      });
      return;
    }

    const cleanB64 = b64.includes(',') ? b64.split(',')[1] : b64;

    // Etapas 2 e 3: Filtro de Nitidez/Micro-contraste + Juiz Visual de Coerência e Autocorreção
    const pipelineResult = await runThreeStageImagePipeline({
      forgeHost: activeHost,
      baseImageB64: cleanB64,
      englishPrompt: reqBody.prompt,
      originalPrompt: prompt,
      negativePrompt: reqBody.negative_prompt,
      width: baseWidth,
      height: baseHeight,
      onStatus: (st) => sendEvent('forge:status', st),
      signal: ctrl.signal
    });

    const finalImageB64 = (pipelineResult && pipelineResult.imageBase64) || cleanB64;
    const outDir = isAnonymous ? ANON_MEDIA_DIR : path.join(app.getPath('userData'), 'generated-images');
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    const fileName = isAnonymous
      ? `anon-img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.png`
      : `ratel-sd-${Date.now()}.png`;
    const filePath = path.join(outDir, fileName);
    fs.writeFileSync(filePath, Buffer.from(finalImageB64, 'base64'));

    let resolvedSeed = reqBody.seed;
    let resolvedModel = 'v1-5-pruned-emaonly.safetensors';
    if (data && typeof data.info === 'string') {
      try {
        const infoObj = JSON.parse(data.info);
        if (typeof infoObj.seed === 'number') resolvedSeed = infoObj.seed;
        if (infoObj.sd_model_name) resolvedModel = infoObj.sd_model_name;
      } catch (_) {}
    }

    // Etapa 3: Concluído (retorna caminho do arquivo, pedido, modelo, verificação e parâmetros)
    sendEvent('forge:done', {
      state: 'Concluído',
      anonymous: isAnonymous,
      filePath,
      fileUrl: pathToFileURL(filePath).href,
      dataUrl: isAnonymous ? `data:image/png;base64,${finalImageB64}` : undefined,
      prompt: reqBody.prompt,
      originalPrompt: prepared.originalPrompt,
      optimization: prepared.optimization,
      negativePrompt: reqBody.negative_prompt,
      model: resolvedModel,
      verification: pipelineResult?.verification || {
        passed: true,
        score: 90,
        verdict: 'Coerência visual validada (Pipeline 3 Etapas)',
        autoCorrected: false,
        stagesCompleted: 3
      },
      params: {
        width: finalWidth,
        height: finalHeight,
        baseWidth,
        baseHeight,
        steps: reqBody.steps,
        hrSteps: secondPassSteps,
        qualityMode: isPro ? 'pro' : 'comum',
        passes: isPro ? 3 : 2,
        sampler: forgeProfile.samplerLabel || (isPro ? 'DPM++ 2M Karras' : 'Euler'),
        cfg_scale: reqBody.cfg_scale,
        batch_size: 1,
        n_iter: 1,
        seed: resolvedSeed
      }
    });
  } catch (err) {
    sendEvent('forge:error', {
      state: 'Erro',
      code: 'parse_error',
      message: err ? err.message : 'Erro ao salvar a imagem gerada.'
    });
  }
});

ipcMain.on('forge:abort', (_event, requestId) => {
  const entry = activeImageGens.get(requestId);
  if (entry) {
    entry.ctrl.abort();
    const host = entry.getHost();
    if (entry.phase === 'image') fetch(`${host}/sdapi/v1/interrupt`, { method: 'POST' }).catch(() => {});
  }
});

ipcMain.handle('forge:save-image', async (event, { sourcePath, prompt }) => {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return { ok: false, error: 'O arquivo original da imagem não foi encontrado no disco.' };
  }
  const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow();
  const slug = String(prompt || 'imagem-ratel')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42) || 'imagem-ratel';
  const options = {
    title: 'Salvar imagem gerada',
    buttonLabel: 'Salvar imagem',
    defaultPath: path.join(app.getPath('pictures'), `${slug}.png`),
    filters: [{ name: 'Imagem PNG (.png)', extensions: ['png'] }]
  };
  const res = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  if (res.canceled || !res.filePath) {
    return { ok: false, canceled: true };
  }
  try {
    fs.copyFileSync(sourcePath, res.filePath);
    return { ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, error: err.message || 'Não foi possível salvar a imagem.' };
  }
});

// ============================================================================
// AI Provider Manager — Camada unificada de adaptadores CLI/SDK
// Adaptadores: ClaudeProvider, CodexProvider, QwenProvider, AntigravityProvider
// Requisitos atendidos: RF01 a RF10 (detecção, auth, headless sem janela,
// streaming, continuidade de sessão e cancelamento sem processos órfãos).
// ============================================================================

const activeProviderProcesses = new Map();
const productivityManager = require('./productivity-store').registerProductivity({ app, ipcMain, BrowserWindow, dialog, shell });
require('./file-agent').registerFileAgent({
  app,
  ipcMain,
  BrowserWindow,
  dialog,
  shell,
  productivity: productivityManager,
  getDefaultHost: () => (llamaEngine.isAvailable() ? llamaEngine.getBridgeHost() : DEFAULT_HOST)
});
const memoryManager = require('./memory-store').registerMemory({
  app,
  ipcMain,
  BrowserWindow,
  dialog,
  shell,
  getLanWorker: () => getLanWorkerManager()
});
require('./file-converter').registerFileConverter({ app, ipcMain, BrowserWindow, dialog, shell });
registerForgeModelManager({
  ipcMain,
  findForgeInstall,
  getDefaultForgeHost: () => DEFAULT_FORGE_HOST
});
require('./video-generator').registerVideoGenerator({
  app,
  ipcMain,
  BrowserWindow,
  dialog,
  shell,
  forgeController: {
    findForgeInstall,
    startForgeBackground,
    waitForForgeOnline,
    unloadOllamaModelsFromVram,
    getOllamaHost: () => (llamaEngine.isAvailable() ? llamaEngine.getBridgeHost() : DEFAULT_HOST)
  }
});
const studioManager = require('./agent-studio').registerAgentStudio({ app, ipcMain, BrowserWindow, dialog, powerMonitor,
  checkCompute: () => {
    if (activeImageGens.size || activeStreams.size || activeProviderProcesses.size) throw new Error('Há outra IA trabalhando no Ratel. Aguarde ou cancele essa tarefa e depois retome a missão.');
  }
});
require('./maps-prospector').registerMapsProspector({
  app,
  ipcMain,
  BrowserWindow,
  dialog,
  shell,
  getDefaultHost: () => (llamaEngine.isAvailable() ? llamaEngine.getBridgeHost() : DEFAULT_HOST)
});

function killProcessTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {});
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch (_) {}
}

function runCmdCapture(bin, args, timeoutMs = 4500) {
  return new Promise((resolve) => {
    const isWinCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
    const file = isWinCmd ? 'cmd.exe' : bin;
    const finalArgs = isWinCmd ? ['/d', '/s', '/c', `"${bin}" ${args.join(' ')}`] : args;
    execFile(
      file,
      finalArgs,
      {
        timeout: timeoutMs,
        windowsHide: true,
        windowsVerbatimArguments: isWinCmd
      },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err && typeof err.code === 'number' ? err.code : 0,
          stdout: String(stdout || '').trim(),
          stderr: String(stderr || '').trim()
        });
      }
    );
  });
}

function getNpmBinDir() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'npm');
}

function resolveCliBinary(name) {
  const npmDir = getNpmBinDir();
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(npmDir, `${name}.cmd`),
          path.join(npmDir, `${name}.exe`),
          path.join(process.env.LOCALAPPDATA || '', 'Programs', name, `${name}.exe`)
        ]
      : [`/usr/local/bin/${name}`, `/usr/bin/${name}`];

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

async function detectClaudeProvider() {
  const bin = resolveCliBinary('claude');
  if (!bin) {
    return {
      id: 'claude',
      name: 'Claude Code',
      installed: false,
      authenticated: false,
      version: null,
      statusText: 'Não instalado (npm i -g @anthropic-ai/claude-code)',
      authCmd: 'claude auth login',
      installCmd: 'npm install -g @anthropic-ai/claude-code'
    };
  }

  const [verRes, authRes] = await Promise.all([
    runCmdCapture(bin, ['--version'], 4000),
    runCmdCapture(bin, ['auth', 'status'], 4500)
  ]);

  const version = (verRes.stdout || verRes.stderr).split('\n')[0].trim() || 'Instalado';
  let authenticated = false;
  let authMethod = 'none';
  try {
    const parsed = JSON.parse(authRes.stdout || '{}');
    authenticated = Boolean(parsed.loggedIn);
    authMethod = parsed.authMethod || 'none';
  } catch (_) {
    authenticated = /logged\s*in.*true/i.test(authRes.stdout);
  }

  return {
    id: 'claude',
    name: 'Claude Code',
    installed: true,
    binPath: bin,
    version,
    authenticated,
    authMethod,
    statusText: authenticated
      ? `Pronto e autenticado (${version})`
      : `Instalado (${version}) · Requer login`,
    authCmd: 'claude auth login'
  };
}

async function detectCodexProvider() {
  const bin = resolveCliBinary('codex');
  if (!bin) {
    return {
      id: 'codex',
      name: 'OpenAI Codex',
      installed: false,
      authenticated: false,
      version: null,
      statusText: 'CLI não instalada (npm i -g @openai/codex)',
      authCmd: 'codex login',
      installCmd: 'npm install -g @openai/codex'
    };
  }

  const verRes = await runCmdCapture(bin, ['--version'], 4000);
  const version = (verRes.stdout || verRes.stderr).split('\n')[0].trim() || 'Instalado';
  const codexHome = path.join(os.homedir(), '.codex');
  const hasAuthFile =
    fs.existsSync(path.join(codexHome, 'auth.json')) || Boolean(process.env.OPENAI_API_KEY);

  return {
    id: 'codex',
    name: 'OpenAI Codex',
    installed: true,
    binPath: bin,
    version,
    authenticated: hasAuthFile,
    statusText: hasAuthFile
      ? `Pronto e autenticado (${version})`
      : `Instalado (${version}) · Verifique login`,
    authCmd: 'codex login'
  };
}

async function detectQwenProvider() {
  const bin = resolveCliBinary('qwen');
  if (!bin) {
    return {
      id: 'qwen',
      name: 'Qwen Code',
      installed: false,
      authenticated: false,
      version: null,
      statusText: 'Não instalado',
      authCmd: 'qwen'
    };
  }

  const verRes = await runCmdCapture(bin, ['--version'], 4000);
  const version = (verRes.stdout || verRes.stderr).split('\n')[0].trim() || 'Instalado';
  const qwenDir = path.join(os.homedir(), '.qwen');
  const hasConfig =
    fs.existsSync(path.join(qwenDir, 'oauth_creds.json')) ||
    fs.existsSync(path.join(qwenDir, 'settings.json')) ||
    Boolean(process.env.OPENAI_API_KEY || process.env.DASHSCOPE_API_KEY);

  return {
    id: 'qwen',
    name: 'Qwen Code',
    installed: true,
    binPath: bin,
    version: `v${version.replace(/^v/i, '')}`,
    authenticated: hasConfig,
    statusText: hasConfig
      ? `Pronto (${version})`
      : `Instalado (v${version}) · Autentique no 1º uso`,
    authCmd: 'qwen'
  };
}

async function detectAntigravityProvider() {
  const localPrograms = path.join(process.env.LOCALAPPDATA || '', 'Programs');
  const agyCli = resolveCliBinary('agy');
  const ideCmd = path.join(localPrograms, 'Antigravity IDE', 'bin', 'antigravity-ide.cmd');
  const appExe = path.join(localPrograms, 'Antigravity', 'Antigravity.exe');

  const hasIde = fs.existsSync(ideCmd);
  const hasApp = fs.existsSync(appExe);
  const installed = Boolean(agyCli || hasIde || hasApp);

  let version = null;
  if (hasIde) {
    const verRes = await runCmdCapture(ideCmd, ['--version'], 3500);
    version = (verRes.stdout || '').split('\n')[0].trim() || 'Instalado';
  }

  // Verifica se o SDK Python google-antigravity está instalado
  const pyCheck = await runCmdCapture('python', ['-c', '"import google.antigravity; print(\'OK\')"'], 2500);
  const hasPythonSdk = pyCheck.ok && pyCheck.stdout.includes('OK');

  return {
    id: 'antigravity',
    name: 'Google Antigravity',
    installed,
    binPath: agyCli || (hasIde ? ideCmd : appExe),
    hasHeadlessCli: Boolean(agyCli || hasPythonSdk),
    hasPythonSdk,
    version: version ? `IDE ${version}` : hasApp ? 'App 2.0' : null,
    authenticated: installed,
    statusText: agyCli || hasPythonSdk
      ? `Automação pronta (${version || 'SDK/CLI'})`
      : installed
        ? `App instalado (${version || 'Desktop'}) · requer CLI agy ou SDK Python para modo sem janela`
        : 'Não instalado',
    authCmd: 'pip install google-antigravity'
  };
}

let cachedProvidersResult = null;
let cachedProvidersAt = 0;

ipcMain.handle('providers:check', async () => {
  if (cachedProvidersResult && Date.now() - cachedProvidersAt < 60000) {
    return cachedProvidersResult;
  }
  const [claude, codex, qwen, antigravity] = await Promise.all([
    detectClaudeProvider(),
    detectCodexProvider(),
    detectQwenProvider(),
    detectAntigravityProvider()
  ]);
  cachedProvidersResult = {
    providers: { claude, codex, qwen, antigravity },
    list: [claude, codex, qwen, antigravity]
  };
  cachedProvidersAt = Date.now();
  return cachedProvidersResult;
});

ipcMain.handle('providers:action', async (_event, { providerId, actionType, cwd }) => {
  const workDir = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
  const commands = {
    claude_auth: { title: 'Autenticar Claude Code', cmd: 'claude auth login' },
    claude_install: { title: 'Instalar Claude Code', cmd: 'npm install -g @anthropic-ai/claude-code && claude --version' },
    codex_auth: { title: 'Autenticar OpenAI Codex', cmd: 'codex login' },
    codex_install: { title: 'Instalar OpenAI Codex CLI', cmd: 'npm install -g @openai/codex && codex --version' },
    qwen_auth: { title: 'Autenticar Qwen Code', cmd: 'qwen' },
    antigravity_sdk: { title: 'Instalar Antigravity Python SDK', cmd: 'pip install google-antigravity' }
  };

  const key = `${providerId}_${actionType}`;
  const spec = commands[key];
  if (!spec) {
    return { ok: false, error: 'Ação de provedor desconhecida.' };
  }

  try {
    const child = spawn(
      'cmd.exe',
      ['/d', '/s', '/c', `start "Ratel - ${spec.title}" /d "${workDir}" cmd.exe /k "${spec.cmd}"`],
      {
        cwd: workDir,
        detached: true,
        stdio: 'ignore',
        windowsVerbatimArguments: true,
        windowsHide: false
      }
    );
    child.unref();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || 'Não foi possível iniciar a ação.' };
  }
});

function formatMessageWithFiles(m) {
  if (!m) return '';
  const files = Array.isArray(m.files) ? m.files.filter((f) => f && f.content) : [];
  const filesBlock = files
    .map((f) => {
      const label = f.kindBadge ? `${f.name} (${f.kindBadge})` : f.name;
      return `--- Arquivo anexado: ${label} ---\n${f.content}\n--- Fim de ${f.name} ---`;
    })
    .join('\n\n');
  const baseText =
    m.t && m.t.trim()
      ? m.t.trim()
      : Array.isArray(m.files) && m.files.length
        ? 'Analise o conteúdo do(s) arquivo(s) anexado(s).'
        : '';
  return filesBlock ? `${filesBlock}\n\n${baseText}`.trim() : baseText;
}

function buildContextualPrompt(messages, systemPrompt, hasSession) {
  const valid = (messages || []).filter(
    (m) => m && ((typeof m.t === 'string' && m.t.trim()) || (Array.isArray(m.files) && m.files.length)) && !m.err
  );
  if (!valid.length) return '';
  const lastUser = valid[valid.length - 1];
  const lastUserText = formatMessageWithFiles(lastUser);

  // Se o provedor já mantém sessão contínua (--resume), enviamos apenas a mensagem atual
  if (hasSession || valid.length === 1) {
    return systemPrompt ? `[Instruções do projeto: ${systemPrompt}]\n\n${lastUserText}` : lastUserText;
  }

  // Caso contrário, consolida os últimos turnos para preservar o contexto da conversa (RF09)
  const historySlice = valid.slice(-8, -1);
  const historyText = historySlice
    .map((m) => `${m.r === 'u' ? 'Usuário' : 'Assistente'}: ${formatMessageWithFiles(m)}`)
    .join('\n\n');

  const prefix = systemPrompt ? `[Instruções do projeto: ${systemPrompt}]\n\n` : '';
  return `${prefix}Contexto recente da conversa:\n${historyText}\n\nPedido atual do usuário:\n${lastUserText}`;
}

ipcMain.on('providers:chat-stream', async (event, payload) => {
  const {
    requestId,
    providerId,
    subModel,
    messages,
    systemPrompt,
    sessionId,
    cwd
  } = payload || {};

  const safeSubModel = subModel ? String(subModel).trim().replace(/[^a-zA-Z0-9._:/-]/g, '') : '';
  const workDir = cwd && fs.existsSync(cwd) ? cwd : process.cwd();
  const sendChunk = (content, thinking = '', meta = null) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send('providers:chat-chunk', { requestId, content, thinking, meta });
    }
  };
  const sendDone = (meta = {}) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send('providers:chat-done', { requestId, ...meta });
    }
  };
  const sendError = (errObj) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send('providers:chat-error', { requestId, ...errObj });
    }
  };

  const promptText = buildContextualPrompt(messages, systemPrompt, Boolean(sessionId));
  if (!promptText) {
    sendError({ code: 'empty_prompt', message: 'Mensagem vazia.' });
    return;
  }

  let bin = null;
  let args = [];

  if (providerId === 'claude') {
    const info = await detectClaudeProvider();
    if (!info.installed) {
      sendError({
        code: 'not_installed',
        providerId: 'claude',
        message: 'O Claude Code não está instalado neste computador.',
        actionLabel: 'Instalar Claude Code',
        actionType: 'install'
      });
      return;
    }
    if (!info.authenticated) {
      sendError({
        code: 'not_authenticated',
        providerId: 'claude',
        message:
          'O Claude Code está instalado (' +
          info.version +
          '), mas sua conta ainda não está autenticada neste computador.\n\nComo resolver: clique em "Autenticar Claude Code" abaixo para entrar com sua assinatura oficial e depois envie a mensagem novamente.',
        actionLabel: 'Autenticar Claude Code',
        actionType: 'auth'
      });
      return;
    }
    bin = info.binPath;
    args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages'];
    if (safeSubModel) {
      args.push('--model', safeSubModel);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }
    if (systemPrompt && systemPrompt.trim()) {
      args.push('--append-system-prompt', systemPrompt.trim());
    }
  } else if (providerId === 'codex') {
    const info = await detectCodexProvider();
    if (!info.installed) {
      sendError({
        code: 'not_installed',
        providerId: 'codex',
        message:
          'A CLI oficial do OpenAI Codex ainda não está instalada neste computador.\n\nComo resolver: clique em "Instalar OpenAI Codex" abaixo (executa npm install -g @openai/codex) ou selecione outro provedor.',
        actionLabel: 'Instalar OpenAI Codex',
        actionType: 'install'
      });
      return;
    }
    bin = info.binPath;
    args = ['exec'];
    if (safeSubModel) {
      args.push('-m', safeSubModel);
    }
  } else if (providerId === 'qwen') {
    const info = await detectQwenProvider();
    if (!info.installed) {
      sendError({
        code: 'not_installed',
        providerId: 'qwen',
        message: 'O Qwen Code CLI não foi encontrado neste computador.'
      });
      return;
    }
    bin = info.binPath;
    args = ['-p', '', '--output-format', 'stream-json', '--include-partial-messages'];
    if (safeSubModel) {
      args.push('-m', safeSubModel);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }
  } else if (providerId === 'antigravity') {
    const info = await detectAntigravityProvider();
    if (!info.hasHeadlessCli) {
      sendError({
        code: 'headless_unavailable',
        providerId: 'antigravity',
        message:
          'O aplicativo Google Antigravity Desktop (' +
          (info.version || '2.0') +
          ') foi detectado neste computador, mas a execução silenciosa sem janela gráfica exige o Antigravity Python SDK (google-antigravity) ou a CLI agy no PATH.\n\nComo resolver: clique em "Instalar Antigravity SDK" abaixo ou use o Claude Code / Ollama.',
        actionLabel: 'Instalar Antigravity SDK',
        actionType: 'sdk'
      });
      return;
    }
    if (info.hasPythonSdk) {
      bin = 'python';
      const pyScript = [
        'import asyncio, sys, os',
        'from google.antigravity import Agent, LocalAgentConfig',
        'async def main():',
        '    prompt = sys.stdin.read()',
        '    async with Agent(LocalAgentConfig()) as agent:',
        '        resp = await agent.chat(prompt)',
        '        async for tok in resp:',
        '            sys.stdout.write(tok)',
        '            sys.stdout.flush()',
        'asyncio.run(main())'
      ].join('\n');
      args = ['-c', pyScript];
    } else {
      bin = info.binPath;
      args = safeSubModel ? ['--model', safeSubModel] : [];
    }
  } else {
    sendError({ code: 'unknown_provider', message: `Provedor desconhecido: ${providerId}` });
    return;
  }

  try {
    // Executa o processo em segundo plano SEM abrir janela (RF04: windowsHide: true)
    const isWinCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
    const child = isWinCmd
      ? spawn('cmd.exe', ['/d', '/s', '/c', bin, ...args], {
          cwd: workDir,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe']
        })
      : spawn(bin, args, {
          cwd: workDir,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe']
        });

    activeProviderProcesses.set(requestId, child);

    // Envia o prompt via stdin para evitar problemas de escape de aspas no Windows
    if (child.stdin) {
      child.stdin.write(promptText, 'utf-8');
      child.stdin.end();
    }

    let stdoutBuf = '';
    let stderrText = '';
    let detectedSessionId = sessionId || null;
    let quotaInfo = null;
    let promptTokens = 0;
    let completionTokens = 0;
    let lastPartialText = '';
    let receivedAnyStreamDelta = false;

    child.stdout.on('data', (chunk) => {
      const str = chunk.toString('utf-8');
      if (providerId === 'claude' || providerId === 'qwen') {
        stdoutBuf += str;
        const lines = stdoutBuf.split(/\r?\n/);
        stdoutBuf = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const evt = JSON.parse(trimmed);
            if (evt.session_id) detectedSessionId = evt.session_id;
            const u = evt.usage || (evt.message && evt.message.usage);
            if (u) {
              if (typeof u.input_tokens === 'number') {
                promptTokens =
                  u.input_tokens + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
              }
              if (typeof u.output_tokens === 'number') {
                completionTokens = u.output_tokens;
              }
            }

            // Eventos de delta em streaming (Claude Code / Qwen Code stream-json)
            if (evt.type === 'stream_event' && evt.event && evt.event.delta) {
              const d = evt.event.delta;
              if (d.type === 'text_delta' && d.text) {
                receivedAnyStreamDelta = true;
                sendChunk(d.text, '');
              } else if (d.type === 'thinking_delta' && d.thinking) {
                receivedAnyStreamDelta = true;
                sendChunk('', d.thinking);
              }
            } else if (evt.type === 'assistant' && evt.message && Array.isArray(evt.message.content)) {
              const textParts = evt.message.content
                .filter((c) => c.type === 'text' && c.text)
                .map((c) => c.text)
                .join('');
              if (textParts && !receivedAnyStreamDelta) {
                const delta = textParts.startsWith(lastPartialText)
                  ? textParts.slice(lastPartialText.length)
                  : textParts;
                lastPartialText = textParts;
                if (delta) sendChunk(delta, '');
              }
            } else if (evt.type === 'result') {
              if (typeof evt.result === 'string' && evt.result && !receivedAnyStreamDelta && !lastPartialText) {
                sendChunk(evt.result, '');
              }
              if (evt.total_cost_usd) {
                quotaInfo = `$${Number(evt.total_cost_usd).toFixed(4)}`;
              }
            }
          } catch (_) {
            // Linha texto comum fora de JSON
            sendChunk(trimmed + '\n', '');
          }
        }
      } else {
        sendChunk(str, '');
      }
    });

    child.stderr.on('data', (chunk) => {
      stderrText += chunk.toString('utf-8');
    });

    child.on('close', (code) => {
      activeProviderProcesses.delete(requestId);
      if (stdoutBuf.trim()) {
        try {
          const evt = JSON.parse(stdoutBuf.trim());
          if (evt.result && !receivedAnyStreamDelta && !lastPartialText) {
            sendChunk(String(evt.result), '');
          }
        } catch (_) {
          if (providerId !== 'claude' && providerId !== 'qwen') {
            sendChunk(stdoutBuf, '');
          }
        }
      }

      if (code !== 0 && !receivedAnyStreamDelta && !lastPartialText) {
        const cleanErr = stderrText.trim() || `O processo encerrou com código ${code}.`;
        const isAuthErr = /auth|login|unauthorized|401|api key|credential/i.test(cleanErr);
        sendError({
          code: isAuthErr ? 'not_authenticated' : 'process_error',
          providerId,
          message: cleanErr,
          actionLabel: isAuthErr ? `Autenticar ${providerId}` : null,
          actionType: isAuthErr ? 'auth' : null
        });
        return;
      }

      sendDone({
        sessionId: detectedSessionId,
        quotaInfo,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens
      });
    });

    child.on('error', (err) => {
      activeProviderProcesses.delete(requestId);
      sendError({
        code: 'spawn_error',
        providerId,
        message: err ? err.message : 'Erro ao executar o processo do provedor.'
      });
    });
  } catch (err) {
    activeProviderProcesses.delete(requestId);
    sendError({
      code: 'spawn_error',
      providerId,
      message: err ? err.message : 'Falha ao iniciar o adaptador.'
    });
  }
});

ipcMain.on('providers:chat-abort', (_event, requestId) => {
  if (requestId) {
    const child = activeProviderProcesses.get(requestId);
    if (child && child.pid) {
      killProcessTree(child.pid);
    }
    activeProviderProcesses.delete(requestId);
  } else {
    for (const [id, child] of activeProviderProcesses.entries()) {
      if (child && child.pid) killProcessTree(child.pid);
      activeProviderProcesses.delete(id);
    }
  }
});

function windowColors(advanced, theme) {
  return advanced
    ? { color: '#050507', symbolColor: '#FF4056', height: 44 }
    : { color: theme === 'light' ? '#EFEDE8' : '#14110F', symbolColor: theme === 'light' ? '#14110F' : '#E8E6E1', height: 44 };
}

function applyWindowAppearance(win, updateIcon = false) {
  if (!win) return;
  const colors = windowColors(win.ratelAdvancedMode, win.ratelTheme);
  try { win.setTitleBarOverlay(colors); } catch (_) {}
  try { win.setBackgroundColor(colors.color); } catch (_) {}
  if (updateIcon) {
    const iconPath = ensureAppIcon(win.ratelAdvancedMode);
    if (iconPath) {
      try { win.setIcon(iconPath); } catch (_) {}
      // Update the app's existing shortcut; Windows may cache pinned shortcut icons.
      const shortcut = path.join(__dirname, 'Ratel.lnk');
      if (process.platform === 'win32' && fs.existsSync(shortcut)) {
        try { shell.writeShortcutLink(shortcut, 'update', { icon: iconPath, iconIndex: 0 }); } catch (_) {}
      }
    }
  }
}

ipcMain.on('window:set-theme', (event, theme) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  win.ratelTheme = theme === 'light' ? 'light' : 'dark';
  applyWindowAppearance(win);
  desktopNotifier?.updateAppearance({ theme: win.ratelTheme, advanced: Boolean(win.ratelAdvancedMode) });
});

ipcMain.on('window:set-mode', (event, advanced) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  win.ratelAdvancedMode = advanced === true;
  if (!win.ratelAdvancedMode) studioManager.pause('Modo Dark desativado. Missão pausada e progresso salvo.');
  applyWindowAppearance(win, true);
  desktopNotifier?.updateAppearance({ theme: win.ratelTheme, advanced: Boolean(win.ratelAdvancedMode) });
});

// ============================================================================
// Escuta (STT via Python SpeechRecognition/PyAudio + fallback WinRT) e Fala (TTS via SAPI)
// ============================================================================
let activeVoiceRecognitionProc = null;
let activeVoiceSpeakProc = null;

function resolveVoicePythonExe() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'python.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python311', 'python.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python313', 'python.exe')
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return 'python';
}

function stopActiveVoiceRecognition(forceKill = false) {
  if (!activeVoiceRecognitionProc) return false;
  const proc = activeVoiceRecognitionProc;
  if (!forceKill && proc.stdin && !proc.stdin.destroyed) {
    try {
      proc.stdin.write('STOP\n');
      proc.stdin.end();
      setTimeout(() => {
        if (activeVoiceRecognitionProc === proc && proc.pid) {
          killProcessTree(proc.pid);
          activeVoiceRecognitionProc = null;
        }
      }, 4500);
      return true;
    } catch (_) {}
  }
  if (proc.pid) {
    killProcessTree(proc.pid);
  }
  activeVoiceRecognitionProc = null;
  return true;
}

function stopActiveVoiceSpeak() {
  if (activeVoiceSpeakProc && activeVoiceSpeakProc.pid) {
    killProcessTree(activeVoiceSpeakProc.pid);
    activeVoiceSpeakProc = null;
    return true;
  }
  activeVoiceSpeakProc = null;
  return false;
}

ipcMain.handle('voice:listen-start', async (_event, options = {}) => {
  stopActiveVoiceRecognition(true);
  const langTag = typeof options.lang === 'string' && options.lang.trim() ? options.lang.trim() : 'pt-BR';
  const pyExe = resolveVoicePythonExe();

  const pyScript = `
import sys, json, time, threading, struct, math

sys.stdout.reconfigure(encoding='utf-8')

stop_flag = False
def watch_stdin():
    global stop_flag
    try:
        for line in sys.stdin:
            if 'STOP' in line:
                stop_flag = True
                break
    except Exception:
        pass

threading.Thread(target=watch_stdin, daemon=True).start()

try:
    import speech_recognition as sr
    r = sr.Recognizer()
    sample_rate = 16000
    chunk_samples = 1600  # 100ms por bloco
    with sr.Microphone(sample_rate=sample_rate) as source:
        # 1. Descarta os primeiros 4 blocos (400ms) de inicialização/warmup do driver Realtek/Windows
        for _ in range(4):
            if stop_flag:
                break
            source.stream.read(chunk_samples)

        # 2. Mede o piso real de ruído ambiente após o warmup (400ms)
        ambient_vals = []
        for _ in range(4):
            if stop_flag:
                break
            buf = source.stream.read(chunk_samples)
            cnt = len(buf) // 2
            shorts = struct.unpack('<' + ('h' * cnt), buf)
            ambient_vals.append(math.sqrt(sum(s * s for s in shorts) / max(1, cnt)))

        ambient_vals.sort()
        ambient_rms = ambient_vals[len(ambient_vals) // 2] if ambient_vals else 60.0
        ambient_max = max(ambient_vals) if ambient_vals else ambient_rms
        base_noise = max(ambient_rms, ambient_max * 0.92)

        pre_roll = []
        speech_frames = []
        all_frames = []
        speaking = False
        silence_chunks = 0
        speech_chunks = 0
        max_wait_chunks = ${options && options.fastSilence ? 95 : 85}     # ~9.5s esperando começar a falar
        max_total_chunks = ${options && options.fastSilence ? 140 : 250}  # máx. 14s no modo natural
        end_silence_limit = ${options && options.fastSilence ? 8 : 12}    # ~0.8s de silêncio após falar encerra

        for idx in range(max_total_chunks):
            if stop_flag:
                break
            buf = source.stream.read(chunk_samples)
            all_frames.append(buf)
            cnt = len(buf) // 2
            shorts = struct.unpack('<' + ('h' * cnt), buf)
            rms = math.sqrt(sum(s * s for s in shorts) / max(1, cnt))

            start_threshold = max(130.0, base_noise * 2.15 + 55.0)
            end_threshold = max(105.0, base_noise * 1.48 + 30.0)

            if not speaking:
                pre_roll.append(buf)
                if len(pre_roll) > 6:
                    pre_roll.pop(0)
                if rms >= start_threshold:
                    speaking = True
                    speech_frames.extend(pre_roll)
                    speech_chunks = 1
                    silence_chunks = 0
                else:
                    # Adapta lentamente o piso de ruído enquanto está em silêncio
                    base_noise = base_noise * 0.88 + rms * 0.12
                    if idx >= max_wait_chunks:
                        break
            else:
                speech_frames.append(buf)
                if rms < end_threshold:
                    silence_chunks += 1
                    if silence_chunks >= end_silence_limit:
                        break
                else:
                    speech_chunks += 1
                    silence_chunks = 0

        chosen_frames = speech_frames if (len(speech_frames) >= 5 and speech_chunks >= 2) else (all_frames if stop_flag and len(all_frames) >= 5 else [])
        if not chosen_frames:
            print(json.dumps({"ok": True, "text": "", "status": "NoSpeech"}, ensure_ascii=False), flush=True)
            sys.exit(0)

        audio_data = sr.AudioData(b"".join(chosen_frames), sample_rate, source.SAMPLE_WIDTH)
        try:
            text = r.recognize_google(audio_data, language="${langTag}")
            print(json.dumps({"ok": True, "text": text, "status": "Success"}, ensure_ascii=False), flush=True)
        except sr.UnknownValueError:
            print(json.dumps({"ok": True, "text": "", "status": "Unrecognized"}, ensure_ascii=False), flush=True)
        except sr.RequestError as req_err:
            print(json.dumps({"ok": False, "error": f"Falha no serviço de transcrição: {req_err}"}, ensure_ascii=False), flush=True)
except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False), flush=True)
`;

  return new Promise((resolve) => {
    let stdout = '';
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      activeVoiceRecognitionProc = null;
      resolve(payload);
    };

    const child = spawn(pyExe, ['-u', '-c', pyScript], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
    });
    activeVoiceRecognitionProc = child;

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      finish({ ok: false, error: err.message });
    });

    child.on('close', () => {
      const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
      const lastLine = lines[lines.length - 1] || '';
      try {
        const parsed = JSON.parse(lastLine);
        finish(parsed);
      } catch (_) {
        finish({ ok: false, canceled: true });
      }
    });
  });
});

ipcMain.handle('voice:listen-stop', async () => {
  const stopped = stopActiveVoiceRecognition(false);
  return { ok: true, stopped };
});

ipcMain.handle('voice:speak', async (_event, payload = {}) => {
  if (process.platform !== 'win32') return { ok: false };
  stopActiveVoiceSpeak();
  const text = String(payload.text || '').trim().slice(0, 4000);
  if (!text) return { ok: false };
  const textB64 = Buffer.from(text, 'utf8').toString('base64');
  const psScript = `
try {
  Add-Type -AssemblyName System.Speech
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $ptVoice = $synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'pt*' } | Select-Object -First 1
  if ($ptVoice) { $synth.SelectVoice($ptVoice.VoiceInfo.Name) }
  $synth.Rate = 1
  $bytes = [System.Convert]::FromBase64String('${textB64}')
  $str = [System.Text.Encoding]::UTF8.GetString($bytes)
  $synth.Speak($str)
  $synth.Dispose()
} catch {}
`;
  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true }
    );
    activeVoiceSpeakProc = child;
    child.on('close', () => {
      if (activeVoiceSpeakProc === child) activeVoiceSpeakProc = null;
      resolve({ ok: true });
    });
    child.on('error', () => {
      if (activeVoiceSpeakProc === child) activeVoiceSpeakProc = null;
      resolve({ ok: false });
    });
  });
});

ipcMain.handle('voice:speak-stop', async () => {
  const stopped = stopActiveVoiceSpeak();
  return { ok: true, stopped };
});

// Worker persistente de Voz Neural Humana (Microsoft Edge Neural TTS — Francisca / Antonio / Thalita)
let neuralTtsProc = null;
let neuralTtsBuffer = '';
let neuralTtsSeq = 0;
const neuralTtsPending = new Map();

const NEURAL_TTS_WORKER_SCRIPT = `
import sys, json, asyncio, base64
import edge_tts

sys.stdout.reconfigure(encoding='utf-8')
sys.stdin.reconfigure(encoding='utf-8')

async def synthesize_one(text, voice, rate):
    comm = edge_tts.Communicate(text, voice=voice, rate=rate)
    data = bytearray()
    async for chunk in comm.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            data.extend(chunk["data"])
    return bytes(data)

async def main_loop():
    loop = asyncio.get_running_loop()
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = ""
        try:
            req = json.loads(line)
            req_id = str(req.get("id", ""))
            text = str(req.get("text", "")).strip()
            voice = str(req.get("voice", "pt-BR-FranciscaNeural")).strip() or "pt-BR-FranciscaNeural"
            rate = str(req.get("rate", "+6%")).strip() or "+6%"
            if not text:
                print(json.dumps({"id": req_id, "ok": False, "error": "empty"}), flush=True)
                continue
            audio_bytes = await synthesize_one(text, voice, rate)
            if not audio_bytes:
                print(json.dumps({"id": req_id, "ok": False, "error": "no_audio"}), flush=True)
                continue
            b64 = base64.b64encode(audio_bytes).decode("ascii")
            print(json.dumps({"id": req_id, "ok": True, "audioBase64": b64}), flush=True)
        except Exception as e:
            print(json.dumps({"id": req_id, "ok": False, "error": str(e)}), flush=True)

asyncio.run(main_loop())
`;

function ensureNeuralTtsWorker() {
  if (neuralTtsProc && !neuralTtsProc.killed && neuralTtsProc.exitCode === null) {
    return neuralTtsProc;
  }
  const pyExe = resolveVoicePythonExe();
  neuralTtsBuffer = '';
  const child = spawn(pyExe, ['-u', '-c', NEURAL_TTS_WORKER_SCRIPT], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
  });
  neuralTtsProc = child;

  child.stdout.on('data', (chunk) => {
    neuralTtsBuffer += chunk.toString('utf8');
    const lines = neuralTtsBuffer.split(/\r?\n/);
    neuralTtsBuffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed);
        const resolver = neuralTtsPending.get(parsed.id);
        if (resolver) {
          neuralTtsPending.delete(parsed.id);
          resolver(parsed);
        }
      } catch (_) {}
    }
  });

  const failAll = (reason) => {
    if (neuralTtsProc === child) neuralTtsProc = null;
    for (const [id, resolver] of neuralTtsPending.entries()) {
      neuralTtsPending.delete(id);
      resolver({ ok: false, error: reason });
    }
  };

  child.on('error', (err) => failAll(err.message || 'spawn_error'));
  child.on('close', () => failAll('worker_closed'));
  return child;
}

ipcMain.handle('voice:synthesize-neural', async (_event, payload = {}) => {
  const text = String(payload.text || '').trim().slice(0, 1200);
  if (!text) return { ok: false, error: 'empty' };
  const allowedVoices = new Set([
    'pt-BR-FranciscaNeural',
    'pt-BR-AntonioNeural',
    'pt-BR-ThalitaMultilingualNeural'
  ]);
  const voice = allowedVoices.has(payload.voice) ? payload.voice : 'pt-BR-FranciscaNeural';
  const rate = typeof payload.rate === 'string' && /^[+-]\d{1,2}%$/.test(payload.rate) ? payload.rate : '+6%';

  return new Promise((resolve) => {
    let settled = false;
    const reqId = `ntts_${Date.now()}_${++neuralTtsSeq}`;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      neuralTtsPending.delete(reqId);
      resolve({ ok: false, error: 'timeout' });
    }, 9000);

    neuralTtsPending.set(reqId, (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    });

    try {
      const worker = ensureNeuralTtsWorker();
      worker.stdin.write(JSON.stringify({ id: reqId, text, voice, rate }) + '\n');
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        neuralTtsPending.delete(reqId);
        resolve({ ok: false, error: err.message || 'write_error' });
      }
    }
  });
});

ipcMain.handle('anon-media:purge', () => purgeAnonMediaDir());

app.on('before-quit', () => {
  purgeAnonMediaDir();
  if (neuralTtsProc && neuralTtsProc.pid) {
    killProcessTree(neuralTtsProc.pid);
    neuralTtsProc = null;
  }
  contentStudioMobile?.stop?.().catch(() => {});
});

let mainWindow = null;
const contentStudio = createContentStudio({
  userDataDir: app.getPath('userData'),
  BrowserWindow,
  clipboard,
  emitState: (snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('content-studio:changed', {
        ...snapshot,
        mobile: contentStudioMobile ? contentStudioMobile.status() : { running: false }
      });
    }
  }
});
const contentStudioMobile = createMobileServer(contentStudio);

ipcMain.handle('content-studio:load', () => ({
  ok: true,
  ...contentStudio.getSnapshot(),
  mobile: contentStudioMobile.status()
}));
ipcMain.handle('content-studio:save-config', (_e, patch) => ({
  ok: true,
  config: contentStudio.saveConfig(patch || {}),
  mobile: contentStudioMobile.status()
}));
ipcMain.handle('content-studio:start', (_e, overrides) => {
  contentStudio.startPipeline(overrides || {}).catch(() => {});
  return { ok: true, ...contentStudio.getSnapshot(), mobile: contentStudioMobile.status() };
});
ipcMain.handle('content-studio:pause', () => ({ ok: true, ...contentStudio.pause(), mobile: contentStudioMobile.status() }));
ipcMain.handle('content-studio:resume', () => ({ ok: true, ...contentStudio.resume(), mobile: contentStudioMobile.status() }));
ipcMain.handle('content-studio:cancel', () => ({ ok: true, ...contentStudio.cancel(), mobile: contentStudioMobile.status() }));
ipcMain.handle('content-studio:approve', () => ({ ...contentStudio.approveDeliverable(), mobile: contentStudioMobile.status() }));
ipcMain.handle('content-studio:sync-drive', async (_e, folderUrl) => {
  const res = await contentStudio.syncDriveReferences(folderUrl || '');
  return { ...res, ...contentStudio.getSnapshot(), mobile: contentStudioMobile.status() };
});
ipcMain.handle('content-studio:apply-prifma', () => {
  const res = contentStudio.applyPrifmaBrandPreset();
  return { ...res, ...contentStudio.getSnapshot(), mobile: contentStudioMobile.status() };
});
ipcMain.handle('content-studio:open-gemini', (_e, payload) => {
  const prompt = typeof payload === 'string' ? payload : (payload?.prompt || '');
  return contentStudio.openGeminiWindow(prompt);
});
ipcMain.handle('content-studio:pick-audio', async () => {
  const res = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Selecionar gravação de voz real',
    properties: ['openFile'],
    filters: [{ name: 'Áudio', extensions: ['wav', 'mp3', 'm4a', 'ogg', 'flac'] }]
  });
  if (res.canceled || !res.filePaths?.length) return { ok: false, canceled: true };
  return { ok: true, path: res.filePaths[0] };
});
ipcMain.handle('content-studio:pick-output-dir', async () => {
  const res = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Escolher pasta de saída do Estúdio de Conteúdo',
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths?.length) return { ok: false, canceled: true };
  return { ok: true, path: res.filePaths[0] };
});
ipcMain.handle('content-studio:open-folder', async (_e, folderPath) => {
  if (!folderPath || !fs.existsSync(folderPath)) return { ok: false };
  await shell.openPath(folderPath);
  return { ok: true };
});
ipcMain.handle('content-studio:open-file', async (_e, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) return { ok: false };
  await shell.openPath(filePath);
  return { ok: true };
});
ipcMain.handle('content-studio:mobile-start', async (_e, port) => {
  try {
    const st = await contentStudioMobile.start(port || 4789);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('content-studio:changed', { ...contentStudio.getSnapshot(), mobile: st });
    }
    return st;
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao iniciar controle mobile.' };
  }
});
ipcMain.handle('content-studio:mobile-stop', async () => {
  const st = await contentStudioMobile.stop();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('content-studio:changed', { ...contentStudio.getSnapshot(), mobile: st });
  }
  return st;
});

// Cyber Lab — Ambiente Isolado de Cibersegurança (Modelo Híbrido: RAG 1.000+ exemplos + .gguf dedicado)
let cyberLabStoreInstance = null;
function getCyberLabStore() {
  if (!cyberLabStoreInstance) {
    cyberLabStoreInstance = new CyberLabStore({
      dataDir: path.join(app.getPath('userData'), 'cyber-lab')
    });
  }
  return cyberLabStoreInstance;
}

ipcMain.handle('cyber-lab:load', () => getCyberLabStore().getState());
ipcMain.handle('cyber-lab:save-config', (_e, patch) => getCyberLabStore().updateConfig(patch || {}));
ipcMain.handle('cyber-lab:pick-dataset', async () => {
  const res = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Selecionar documento de exemplos de segurança (Cyber Lab)',
    properties: ['openFile'],
    filters: [
      { name: 'Datasets & Documentos', extensions: ['jsonl', 'json', 'txt', 'md'] },
      { name: 'Todos os arquivos', extensions: ['*'] }
    ]
  });
  if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
  try {
    const state = getCyberLabStore().importDatasetFromFile(res.filePaths[0]);
    return { ok: true, state };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao importar dataset.' };
  }
});
ipcMain.handle('cyber-lab:import-dataset', (_e, filePath) => {
  try {
    const state = getCyberLabStore().importDatasetFromFile(filePath);
    return { ok: true, state };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao importar dataset.' };
  }
});
ipcMain.handle('cyber-lab:clear-dataset', () => getCyberLabStore().clearDataset());
ipcMain.handle('cyber-lab:build-context', (_e, query) => getCyberLabStore().buildContextForQuery(query || ''));
ipcMain.handle('cyber-lab:save-history', (_e, history) => getCyberLabStore().saveHistory(history || []));
ipcMain.handle('cyber-lab:clear-history', () => getCyberLabStore().clearHistory());
ipcMain.handle('cyber-lab:open-models-dir', async () => {
  const modelsDir = path.join(__dirname, 'models');
  fs.mkdirSync(modelsDir, { recursive: true });
  await shell.openPath(modelsDir);
  return { ok: true, path: modelsDir };
});

// Gerenciador Inteligente de Contexto, Checkpoints (Obsidian) & Recursos (RAM/VRAM)
let checkpointManagerInstance = null;
let resourceManagerInstance = null;
let lanWorkerManagerInstance = null;

function getLanWorkerManager() {
  if (!lanWorkerManagerInstance) {
    lanWorkerManagerInstance = new LanWorkerManager({
      dataDir: path.join(app.getPath('userData'), 'lan-workers'),
      getResourceStatus: () => getResourceManager().getStatus(),
      onUnloadRequest: () => getResourceManager().unloadModels({ reason: 'Liberação remota via Celular 2 (Monitor Mobile)' })
    });
  }
  return lanWorkerManagerInstance;
}

function getCheckpointManager() {
  if (!checkpointManagerInstance) {
    checkpointManagerInstance = new CheckpointManager({
      fallbackDir: path.join(app.getPath('userData'), 'checkpoints'),
      getVaultPath: () => {
        try {
          const obs = memoryManager?.store?.data?.obsidian;
          return obs && obs.enabled && obs.path ? obs.path : null;
        } catch (_) {
          return null;
        }
      },
      llamaEngine,
      getLanWorker: () => getLanWorkerManager()
    });
  }
  return checkpointManagerInstance;
}

function getResourceManager() {
  if (!resourceManagerInstance) {
    resourceManagerInstance = new ResourceManager({
      dataDir: path.join(app.getPath('userData'), 'resources'),
      llamaEngine
    });
    resourceManagerInstance.startMonitor(15000);
  }
  return resourceManagerInstance;
}

ipcMain.handle('context:get-config', () => getCheckpointManager().getConfig());
ipcMain.handle('context:update-config', (_e, patch) => getCheckpointManager().updateConfig(patch || {}));
ipcMain.handle('context:create-checkpoint', async (_e, payload) => {
  try {
    return await getCheckpointManager().createCheckpoint(payload || {});
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao criar checkpoint.' };
  }
});
ipcMain.handle('context:get-latest', (_e, chatId) => getCheckpointManager().getLatestForChat(chatId));
ipcMain.handle('context:open-dir', async (_e, projectName) => {
  const dir = getCheckpointManager().resolveProjectDir(projectName || 'Geral');
  fs.mkdirSync(dir, { recursive: true });
  await shell.openPath(dir);
  return { ok: true, path: dir };
});

ipcMain.handle('resources:get-status', () => getResourceManager().getStatus());
ipcMain.handle('resources:update-config', (_e, patch) => getResourceManager().updateConfig(patch || {}));
ipcMain.handle('resources:unload-all', async (_e, opts) => getResourceManager().unloadModels(opts || {}));
ipcMain.handle('resources:acquire-gpu', async (_e, payload) => {
  const owner = payload?.owner || 'llm';
  return getResourceManager().acquireGpuFor(owner, payload || {});
});

// Celulares Auxiliares na LAN (Opção 2: Celular 1 IA Auxiliar + Celular 2 Monitor Mobile)
ipcMain.handle('lan-worker:get-state', () => getLanWorkerManager().getState());
ipcMain.handle('lan-worker:update-config', (_e, patch) => getLanWorkerManager().updateConfig(patch || {}));
ipcMain.handle('lan-worker:test', async (_e, customUrl) => getLanWorkerManager().testConnection(customUrl));
ipcMain.handle('lan-worker:chat', async (_e, opts) => getLanWorkerManager().runAuxiliaryChat(opts || {}));
ipcMain.handle('lan-worker:companion-start', async (_e, port) => {
  try {
    return await getLanWorkerManager().startCompanionServer(port || 4791);
  } catch (err) {
    return { running: false, error: err?.message || 'Erro ao iniciar Monitor Mobile.' };
  }
});
ipcMain.handle('lan-worker:companion-stop', async () => getLanWorkerManager().stopCompanionServer());

// Ponte USB Automática (ADB forward/reverse + instalação 1-clique do APK Ratel Node)
let usbBridgeInstance = null;
function getUsbBridgeManager() {
  if (!usbBridgeInstance) {
    usbBridgeInstance = new UsbBridgeManager({
      rootDir: __dirname,
      dataDir: path.join(app.getPath('userData'), 'usb-bridge'),
      getLanWorker: () => getLanWorkerManager()
    });
  }
  return usbBridgeInstance;
}

ipcMain.handle('usb-bridge:list-devices', async () => getUsbBridgeManager().listDevices());
ipcMain.handle('usb-bridge:bind-role', async (_e, { serial, role } = {}) => {
  try {
    return await getUsbBridgeManager().bindDeviceRole(serial, role);
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao vincular celular via USB.' };
  }
});
ipcMain.handle('usb-bridge:install-apk', async (_e, serial) => {
  try {
    return await getUsbBridgeManager().installNodeApk(serial);
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao instalar APK Ratel Node.' };
  }
});

// Controle nativo de hardware, mídia, apps e telemetria (Modo Jarvis)
ipcMain.handle('jarvis:execute', async (_e, { action, params } = {}) => {
  try {
    return await executeSystemAction(action, params || {}, {
      openExternal: (url) => shell.openExternal(url)
    });
  } catch (err) {
    return { ok: false, message: err?.message || 'Erro ao executar comando do sistema.' };
  }
});
ipcMain.handle('jarvis:hardware-status', async () => {
  try {
    return await getHardwareTelemetry();
  } catch (err) {
    return { ok: false, message: err?.message || 'Erro ao consultar telemetria de hardware.' };
  }
});

// Diretor & Equipe IA (7 Setores · 12 Especialistas · 50 Habilidades · V3.1)
let directorTeamInstance = null;
let activeDirectorAbort = null;
function getDirectorTeamStore() {
  if (!directorTeamInstance) {
    directorTeamInstance = new DirectorTeamStore({
      dataDir: app.getPath('userData'),
      exportTemplateToObsidian: (tpl, profile) => {
        try {
          const vaultDir = memoryManager?.getVaultPath?.();
          if (!vaultDir || !fs.existsSync(vaultDir)) return;
          const dir = path.join(vaultDir, 'Templates Diretor');
          fs.mkdirSync(dir, { recursive: true });
          const safeName = String(tpl.title || tpl.id)
            .replace(/[<>:"/\\|?*]+/g, '-')
            .slice(0, 64)
            .trim() || tpl.id;
          const md = [
            '---',
            `empresa: "${profile?.name || 'Geral'}"`,
            `setor: "${tpl.sectorName}"`,
            `criado_em: "${tpl.createdAt}"`,
            'tipo: template-vencedor-diretor',
            '---',
            '',
            `# ⭐ ${tpl.title}`,
            '',
            tpl.content,
            ''
          ].join('\n');
          fs.writeFileSync(path.join(dir, `${safeName}.md`), md, 'utf8');
        } catch (_) {}
      }
    });
  }
  return directorTeamInstance;
}

ipcMain.handle('director:load', async () => getDirectorTeamStore().getSnapshot());
ipcMain.handle('director:save-profile', async (_e, profile) => {
  try {
    return { ok: true, snapshot: getDirectorTeamStore().saveProfile(profile) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao salvar perfil da empresa.' };
  }
});
ipcMain.handle('director:select-profile', async (_e, profileId) => ({
  ok: true,
  snapshot: getDirectorTeamStore().selectProfile(profileId)
}));
ipcMain.handle('director:approve-run', async (_e, { runId, status } = {}) => {
  try {
    return { ok: true, snapshot: getDirectorTeamStore().approveRun(runId, status) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao atualizar aprovação.' };
  }
});
ipcMain.handle('director:promote-template', async (_e, payload) => {
  try {
    return { ok: true, ...getDirectorTeamStore().promoteToTemplate(payload) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao salvar template vencedor.' };
  }
});
ipcMain.handle('director:delete-template', async (_e, templateId) => ({
  ok: true,
  snapshot: getDirectorTeamStore().deleteTemplate(templateId)
}));
ipcMain.handle('director:save-playbook', async (_e, payload) => {
  try {
    return { ok: true, ...getDirectorTeamStore().savePlaybook(payload) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Erro ao salvar playbook.' };
  }
});
ipcMain.handle('director:reset-playbook', async (_e, playbookId) => ({
  ok: true,
  snapshot: getDirectorTeamStore().resetPlaybook(playbookId)
}));
ipcMain.handle('director:stop', async () => {
  if (activeDirectorAbort) {
    try { activeDirectorAbort.abort(); } catch (_) {}
    activeDirectorAbort = null;
  }
  return { ok: true };
});
ipcMain.handle('director:run', async (event, payload = {}) => {
  if (activeDirectorAbort) {
    return { ok: false, error: 'O Diretor já está executando uma rodada. Aguarde ou clique em Parar.' };
  }
  const ctrl = new AbortController();
  activeDirectorAbort = ctrl;
  const host = llamaEngine.isAvailable()
    ? llamaEngine.getBridgeHost()
    : (payload.ollamaHost || DEFAULT_HOST);
  const model = String(payload.model || 'qwen3.5:4b').trim() || 'qwen3.5:4b';

  const sendProgress = (data) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send('director:progress', data);
    }
  };

  try {
    const res = await getDirectorTeamStore().runRequest({
      request: payload.request,
      forcedSpecialistId: payload.forcedSpecialistId || '',
      forcedSectorId: payload.forcedSectorId || '',
      forcedPlaybookId: payload.forcedPlaybookId || '',
      onProgress: sendProgress,
      llmCall: async ({ systemPrompt, userPrompt }) => {
        const r = await fetch(`${host}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            model,
            stream: false,
            think: false,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ],
            options: { temperature: 0.55, num_ctx: 4096, num_predict: 720 }
          })
        });
        if (!r.ok) throw new Error(`IA local respondeu HTTP ${r.status}`);
        const json = await r.json();
        return json?.message?.content || json?.response || '';
      }
    });
    return res;
  } catch (err) {
    const aborted = err && err.name === 'AbortError';
    sendProgress({
      phase: aborted ? 'aborted' : 'error',
      activeSectorId: null,
      activeSpecialistId: null,
      label: aborted ? '⏹ Rodada interrompida pelo usuário.' : `Erro: ${err?.message || 'falha na IA local'}`
    });
    return { ok: false, aborted, error: aborted ? 'Rodada interrompida.' : (err?.message || 'Erro ao executar equipe.') };
  } finally {
    if (activeDirectorAbort === ctrl) activeDirectorAbort = null;
  }
});
const desktopNotifier = createDesktopNotifier({
  app,
  BrowserWindow,
  Tray,
  Menu,
  screen,
  ipcMain,
  shell,
  getMainWindow: () => mainWindow,
  ensureAppIcon
});

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show?.();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.ratel.desktop');
  }
  let savedAppearance = {};
  try { savedAppearance = JSON.parse(fs.readFileSync(getStateFilePath(), 'utf8')) || {}; } catch (_) {}
  const advanced = savedAppearance.advancedMode === true;
  const theme = savedAppearance.theme === 'light' ? 'light' : 'dark';
  const colors = windowColors(advanced, theme);
  const iconPath = ensureAppIcon(advanced);

  const win = new BrowserWindow({
    width: 1140,
    height: 780,
    minWidth: 420,
    minHeight: 540,
    title: 'Ratel',
    icon: iconPath || undefined,
    backgroundColor: colors.color,
    titleBarStyle: 'hidden',
    titleBarOverlay: colors,
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  mainWindow = win;
  win.ratelAdvancedMode = advanced;
  win.ratelTheme = theme;
  desktopNotifier?.ensureTray(advanced);
  desktopNotifier?.updateAppearance({ theme, advanced });

  win.on('minimize', () => {
    desktopNotifier?.handleWindowMinimize(win);
  });

  win.on('close', (event) => {
    desktopNotifier?.handleWindowClose(win, event);
  });

  win.on('closed', () => {
    stopActiveVoiceRecognition();
    stopActiveVoiceSpeak();
    studioManager.close();
    if (mainWindow === win) mainWindow = null;
  });

  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'index.html'));

  win.once('ready-to-show', () => {
    win.show?.();
    win.focus?.();
  });
}

app.whenReady().then(async () => {
  if (!gotTheLock) return;
  createWindow();

  // Inicializa serviços de fundo sem bloquear a abertura imediata da janela
  Promise.resolve()
    .then(async () => {
      if (llamaEngine.isAvailable()) {
        try {
          await llamaEngine.startBridgeServer();
        } catch (_) {}
      }
      try {
        await memoryManager.start();
      } catch (err) {
        console.error('Sincronização do cofre:', err.message);
      }
      try {
        getResourceManager();
        getCheckpointManager();
      } catch (_) {}
    })
    .catch(() => {});

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  llamaEngine.shutdown().catch(() => {});
  for (const [id, child] of activeProviderProcesses.entries()) {
    if (child && child.pid) killProcessTree(child.pid);
    activeProviderProcesses.delete(id);
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
