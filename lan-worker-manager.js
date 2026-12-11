'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

function getLanIp() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      if (info && info.family === 'IPv4' && !info.internal) return info.address;
    }
  }
  return '127.0.0.1';
}

function normalizeWorkerUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
  try {
    const parsed = new URL(u);
    if (!['http:', 'https:'].includes(parsed.protocol)) return '';
    return `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, '');
  } catch (_) {
    return '';
  }
}

function buildTermuxSetupScript({ port = 8080 } = {}) {
  return [
    '# === RATEL · CELULAR 1 (SERVIDOR AUXILIAR DE IA NO TERMUX) ===',
    '# 1) Instale o Termux pelo F-Droid (não use o da Play Store)',
    '# 2) Cole e execute os comandos abaixo no Termux:',
    '',
    'pkg update -y && pkg upgrade -y',
    'pkg install -y git cmake clang wget curl',
    '',
    '# Baixar e compilar llama.cpp (rápido e leve para Android)',
    'git clone --depth 1 https://github.com/ggml-org/llama.cpp ~/llama.cpp',
    'cmake -B ~/llama.cpp/build -S ~/llama.cpp -DGGML_OPENMP=ON',
    'cmake --build ~/llama.cpp/build --target llama-server -j$(nproc)',
    '',
    '# Baixar modelo auxiliar ultraleve (~980 MB) — ideal para 4–6 GB RAM',
    'mkdir -p ~/models',
    'wget -O ~/models/qwen2.5-1.5b.gguf "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf"',
    '',
    '# Ver o IP do celular na rede Wi-Fi:',
    'ip -4 addr show wlan0 | grep inet',
    '',
    `# Iniciar servidor auxiliar na porta ${port} (acessível pelo Ratel no PC):`,
    `~/llama.cpp/build/bin/llama-server -m ~/models/qwen2.5-1.5b.gguf --host 0.0.0.0 --port ${port} -c 4096 -t 4`,
    '',
    `# Depois, digite no Ratel: http://<IP-DO-CELULAR>:${port}`
  ].join('\n');
}

function buildCompanionDashboardHtml(pin) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>Ratel · Monitor Mobile (Celular 2)</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #09080d; color: #f3efe9; padding: 16px; }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  .head h1 { margin: 0; font-size: 18px; color: #fbbf24; }
  .badge { font-size: 11px; padding: 4px 10px; border-radius: 999px; background: rgba(34,197,94,0.16); color: #86efac; border: 1px solid rgba(34,197,94,0.4); }
  .card { background: #14121d; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 15px; margin-bottom: 12px; }
  .card h2 { margin: 0 0 8px; font-size: 14px; color: #fff; }
  .bar { height: 10px; background: rgba(255,255,255,0.08); border-radius: 999px; overflow: hidden; margin: 8px 0; }
  .fill { height: 100%; background: linear-gradient(90deg, #22c55e, #e8a317); transition: width 300ms ease; }
  .sub { font-size: 12.5px; color: #afa7ba; line-height: 1.45; }
  .btn { width: 100%; margin-top: 10px; padding: 12px; border-radius: 12px; border: 0; font-weight: 700; font-size: 14px; background: #e8a317; color: #14110f; cursor: pointer; }
  .btn:active { transform: scale(0.98); }
  .stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 8px; }
  .stat { background: rgba(255,255,255,0.04); padding: 10px; border-radius: 10px; text-align: center; }
  .stat strong { display: block; font-size: 18px; color: #fbbf24; }
  .stat span { font-size: 11px; color: #aaa; }
</style>
</head>
<body>
  <div class="head">
    <h1>🦡 Ratel · Monitor Mobile</h1>
    <span class="badge" id="live">AO VIVO</span>
  </div>

  <div class="card">
    <h2>💾 Memória RAM &amp; GPU do PC</h2>
    <div class="bar"><div class="fill" id="ram-fill" style="width:0%"></div></div>
    <div class="sub" id="ram-info">Conectando ao Ratel…</div>
    <button class="btn" id="btn-unload">🧹 Liberar RAM / VRAM do PC Agora</button>
  </div>

  <div class="card">
    <h2>📱 Celular 1 (IA Auxiliar na LAN)</h2>
    <div class="sub" id="worker-info">Verificando…</div>
    <div class="stats">
      <div class="stat"><strong id="st-cp">0</strong><span>Checkpoints no Celular</span></div>
      <div class="stat"><strong id="st-mem">0</strong><span>Memórias no Celular</span></div>
    </div>
  </div>

  <script>
    const PIN = ${JSON.stringify(pin)};
    async function api(path, opts) {
      const sep = path.includes('?') ? '&' : '?';
      const r = await fetch(path + sep + 'pin=' + encodeURIComponent(PIN), opts);
      return r.json();
    }
    async function refresh() {
      try {
        const d = await api('/api/status');
        if (d.resources && d.resources.ram) {
          const r = d.resources.ram;
          document.getElementById('ram-fill').style.width = r.usedPct + '%';
          const mods = (d.resources.runningModels || []).join(', ') || 'Nenhum modelo preso na VRAM';
          document.getElementById('ram-info').textContent =
            r.usedGb + ' GB / ' + r.totalGb + ' GB (' + r.usedPct + '%) · ' + r.freeGb + ' GB livres · GPU: ' + mods;
        }
        if (d.worker) {
          const w = d.worker;
          document.getElementById('worker-info').textContent = w.enabled && w.url
            ? (w.lastHealth?.online ? '🟢 Online (' + w.lastHealth.latencyMs + ' ms) · ' + w.url : '🔴 Offline ou aguardando · ' + w.url)
            : 'Desativado nas configurações do Ratel.';
          document.getElementById('st-cp').textContent = String(w.stats?.checkpointsOffloaded || 0);
          document.getElementById('st-mem').textContent = String(w.stats?.memoriesOffloaded || 0);
        }
      } catch (e) {}
    }
    document.getElementById('btn-unload').onclick = async () => {
      const b = document.getElementById('btn-unload');
      b.textContent = 'Liberando…';
      await api('/api/unload', { method: 'POST' });
      b.textContent = '✅ RAM / VRAM liberadas!';
      setTimeout(() => { b.textContent = '🧹 Liberar RAM / VRAM do PC Agora'; refresh(); }, 1500);
    };
    refresh();
    setInterval(refresh, 3000);
  </script>
</body>
</html>`;
}

/**
 * Gerenciador de Celulares Auxiliares na LAN (Opção 2):
 * - Celular 1: Servidor de IA leve (Termux llama-server ou Ollama) para Checkpoints, Curadoria Obsidian e Chat Diretor
 * - Celular 2: Dashboard Mobile LAN (monitora RAM/VRAM do PC + botão de liberação remota)
 */
class LanWorkerManager {
  constructor({ dataDir, getResourceStatus = null, onUnloadRequest = null } = {}) {
    this.dataDir = dataDir || process.cwd();
    this.configPath = path.join(this.dataDir, 'lan-workers.json');
    this.getResourceStatus = typeof getResourceStatus === 'function' ? getResourceStatus : () => null;
    this.onUnloadRequest = typeof onUnloadRequest === 'function' ? onUnloadRequest : async () => ({ ok: true });
    this.config = this._loadConfig();
    this.lastHealth = { online: false, engine: '', latencyMs: null, checkedAt: null, error: '' };
    this.stats = { checkpointsOffloaded: 0, memoriesOffloaded: 0, directorOffloaded: 0 };

    // Servidor do Celular 2 (Dashboard Mobile)
    this.companionServer = null;
    this.companionPort = 4791;
    this.companionPin = crypto.randomInt(100000, 999999).toString();
  }

  _defaultConfig() {
    return {
      enabled: false,
      url: '',
      model: 'qwen2.5-1.5b',
      useForMemories: true,
      useForCheckpoints: true,
      useForDirector: true
    };
  }

  _loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        return { ...this._defaultConfig(), ...JSON.parse(fs.readFileSync(this.configPath, 'utf8')) };
      }
    } catch (_) {}
    return this._defaultConfig();
  }

  _saveConfig() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
  }

  updateConfig(patch = {}) {
    if (typeof patch.enabled === 'boolean') this.config.enabled = patch.enabled;
    if (typeof patch.url === 'string') this.config.url = normalizeWorkerUrl(patch.url);
    if (typeof patch.model === 'string') this.config.model = patch.model.trim() || 'qwen2.5-1.5b';
    if (typeof patch.useForMemories === 'boolean') this.config.useForMemories = patch.useForMemories;
    if (typeof patch.useForCheckpoints === 'boolean') this.config.useForCheckpoints = patch.useForCheckpoints;
    if (typeof patch.useForDirector === 'boolean') this.config.useForDirector = patch.useForDirector;
    this._saveConfig();
    return this.getState();
  }

  isEnabledFor(task) {
    if (!this.config.enabled || !this.config.url) return false;
    if (task === 'memories') return this.config.useForMemories !== false;
    if (task === 'checkpoints') return this.config.useForCheckpoints !== false;
    if (task === 'director') return this.config.useForDirector !== false;
    return true;
  }

  async testConnection(customUrl) {
    const targetUrl = normalizeWorkerUrl(customUrl || this.config.url);
    if (!targetUrl) {
      this.lastHealth = { online: false, engine: '', latencyMs: null, checkedAt: new Date().toISOString(), error: 'Informe o IP e porta do celular (ex.: http://192.168.1.50:8080).' };
      return this.lastHealth;
    }

    const t0 = Date.now();
    // 1) Tenta llama-server (/health)
    try {
      const r = await fetch(`${targetUrl}/health`, { signal: AbortSignal.timeout(2500) });
      if (r.ok) {
        this.lastHealth = {
          online: true,
          engine: 'llama.cpp (Termux)',
          latencyMs: Date.now() - t0,
          checkedAt: new Date().toISOString(),
          error: ''
        };
        return this.lastHealth;
      }
    } catch (_) {}

    // 2) Tenta Ollama (/api/tags)
    try {
      const r = await fetch(`${targetUrl}/api/tags`, { signal: AbortSignal.timeout(2500) });
      if (r.ok) {
        this.lastHealth = {
          online: true,
          engine: 'Ollama (LAN)',
          latencyMs: Date.now() - t0,
          checkedAt: new Date().toISOString(),
          error: ''
        };
        return this.lastHealth;
      }
    } catch (err) {
      this.lastHealth = {
        online: false,
        engine: '',
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        error: err?.message || 'Celular inacessível na rede local.'
      };
      return this.lastHealth;
    }

    this.lastHealth = {
      online: false,
      engine: '',
      latencyMs: null,
      checkedAt: new Date().toISOString(),
      error: 'Servidor não respondeu em /health nem em /api/tags.'
    };
    return this.lastHealth;
  }

  /**
   * Envia uma chamada de chat JSON leve para o Celular 1 (compatível com llama-server /v1/chat/completions e Ollama /api/chat).
   * Retorna null em caso de falha para permitir fallback silencioso no PC.
   */
  async runAuxiliaryChat({ task = 'checkpoints', messages = [], temperature = 0.2, maxTokens = 380, timeoutMs = 10000 } = {}) {
    if (!this.isEnabledFor(task)) return null;
    const base = this.config.url;
    const model = this.config.model || 'qwen2.5-1.5b';

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const t0 = Date.now();

    try {
      // Caminho 1: OpenAI-compatible (llama-server no Termux)
      const resOpenAI = await fetch(`${base}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          temperature,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' }
        })
      }).catch(() => null);

      if (resOpenAI && resOpenAI.ok) {
        const data = await resOpenAI.json();
        const content = data?.choices?.[0]?.message?.content || '';
        if (content) {
          this._recordSuccess(task, 'llama.cpp (Termux)', Date.now() - t0);
          return { content, engine: 'lan-llama', latencyMs: Date.now() - t0 };
        }
      }

      // Caminho 2: Ollama /api/chat
      const resOllama = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          format: 'json',
          think: false,
          options: { temperature, num_predict: maxTokens, num_ctx: 4096 }
        })
      }).catch(() => null);

      if (resOllama && resOllama.ok) {
        const data = await resOllama.json();
        const content = data?.message?.content || '';
        if (content) {
          this._recordSuccess(task, 'Ollama (LAN)', Date.now() - t0);
          return { content, engine: 'lan-ollama', latencyMs: Date.now() - t0 };
        }
      }

      this.lastHealth = { ...this.lastHealth, online: false, checkedAt: new Date().toISOString() };
      return null;
    } catch (_) {
      this.lastHealth = { ...this.lastHealth, online: false, checkedAt: new Date().toISOString() };
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  _recordSuccess(task, engine, latencyMs) {
    this.lastHealth = { online: true, engine, latencyMs, checkedAt: new Date().toISOString(), error: '' };
    if (task === 'checkpoints') this.stats.checkpointsOffloaded++;
    else if (task === 'memories') this.stats.memoriesOffloaded++;
    else if (task === 'director') this.stats.directorOffloaded++;
  }

  getCompanionStatus() {
    const running = Boolean(this.companionServer && this.companionServer.listening);
    const ip = getLanIp();
    return {
      running,
      port: this.companionPort,
      pin: this.companionPin,
      url: running ? `http://${ip}:${this.companionPort}/?pin=${this.companionPin}` : '',
      localUrl: running ? `http://127.0.0.1:${this.companionPort}/?pin=${this.companionPin}` : ''
    };
  }

  startCompanionServer(port = 4791) {
    if (this.companionServer && this.companionServer.listening) {
      return Promise.resolve(this.getCompanionStatus());
    }
    this.companionPort = Number(port) || 4791;
    this.companionPin = crypto.randomInt(100000, 999999).toString();

    return new Promise((resolve, reject) => {
      const server = http.createServer(async (req, res) => {
        try {
          const u = new URL(req.url || '/', `http://127.0.0.1:${this.companionPort}`);
          const reqPin = u.searchParams.get('pin') || '';
          if (reqPin !== this.companionPin) {
            res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: 'PIN inválido.' }));
            return;
          }

          if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(buildCompanionDashboardHtml(this.companionPin));
            return;
          }

          if (req.method === 'GET' && u.pathname === '/api/status') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
              ok: true,
              resources: this.getResourceStatus(),
              worker: this.getState()
            }));
            return;
          }

          if (req.method === 'POST' && u.pathname === '/api/unload') {
            const out = await this.onUnloadRequest();
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: true, out }));
            return;
          }

          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Rota não encontrada' }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Erro interno' }));
        }
      });

      server.on('error', reject);
      server.listen(this.companionPort, '0.0.0.0', () => {
        this.companionServer = server;
        resolve(this.getCompanionStatus());
      });
    });
  }

  stopCompanionServer() {
    if (!this.companionServer) return Promise.resolve(this.getCompanionStatus());
    return new Promise((resolve) => {
      const s = this.companionServer;
      this.companionServer = null;
      s.close(() => resolve(this.getCompanionStatus()));
    });
  }

  getState() {
    return {
      ...this.config,
      lastHealth: this.lastHealth,
      stats: { ...this.stats },
      companion: this.getCompanionStatus(),
      termuxScript: buildTermuxSetupScript({ port: 8080 })
    };
  }
}

module.exports = {
  normalizeWorkerUrl,
  buildTermuxSetupScript,
  LanWorkerManager
};
