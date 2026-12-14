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
<title>Ratel · Monitor Mobile</title>
<style>
  :root {
    --bg: #07060c;
    --card: #110f1a;
    --card-2: #161324;
    --tile: #0d0b15;
    --bd: #252037;
    --gold: #f59e0b;
    --gold-2: #d97706;
    --green: #22c55e;
    --green-soft: #86efac;
    --purple: #a78bfa;
    --coral: #f43f5e;
    --tx: #f5f2fa;
    --muted: #9e95b5;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body {
    margin: 0;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    background: var(--bg);
    color: var(--tx);
    padding: 14px;
  }
  .wrap { max-width: 520px; margin: 0 auto; }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }
  .brand { display: flex; flex-direction: column; gap: 2px; }
  .brand strong { font-size: 15px; letter-spacing: .04em; color: var(--tx); }
  .brand span { font: 600 10.5px/1 ui-monospace, monospace; letter-spacing: .08em; color: var(--muted); }
  .live-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font: 700 10.5px/1 ui-monospace, monospace;
    padding: 6px 10px;
    border-radius: 999px;
    background: #0f241a;
    color: var(--green-soft);
    border: 1px solid #22c55e;
  }
  .live-pill i {
    width: 7px; height: 7px; border-radius: 50%;
    background: var(--green);
    display: inline-block;
  }
  .card {
    background: linear-gradient(155deg, var(--card-2), var(--card));
    border: 1px solid var(--bd);
    border-radius: 18px;
    padding: 15px;
    margin-bottom: 12px;
  }
  .eyebrow {
    font: 700 10px/1 ui-monospace, monospace;
    letter-spacing: .12em;
    text-transform: uppercase;
    color: var(--gold);
    margin: 0 0 10px;
  }
  .eyebrow.purple { color: var(--purple); }
  .ram-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .ram-pct {
    font-size: 32px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: -.02em;
    color: var(--tx);
  }
  .ram-meta {
    font: 600 11.5px/1.3 ui-monospace, monospace;
    color: var(--muted);
    text-align: right;
  }
  .bar {
    height: 10px;
    background: #1d192b;
    border: 1px solid #2b2440;
    border-radius: 999px;
    overflow: hidden;
    margin: 10px 0 12px;
  }
  .fill {
    height: 100%;
    width: 0%;
    border-radius: 999px;
    background: linear-gradient(90deg, #22c55e, #f59e0b);
    transition: width 260ms ease;
  }
  .fill.warn { background: linear-gradient(90deg, #f59e0b, #fb923c); }
  .fill.hot { background: linear-gradient(90deg, #fb7185, #f43f5e); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .chip {
    font: 600 11px/1.2 ui-monospace, monospace;
    padding: 5px 9px;
    border-radius: 8px;
    background: var(--tile);
    border: 1px solid #241f35;
    color: #d7d0e8;
  }
  .chip.gpu { border-color: #3f3164; color: #ddd6fe; }
  .btn {
    width: 100%;
    padding: 13px 14px;
    border-radius: 13px;
    border: 0;
    font-weight: 800;
    font-size: 13.5px;
    background: linear-gradient(135deg, var(--gold), var(--gold-2));
    color: #14100b;
    cursor: pointer;
  }
  .btn:active { opacity: .88; transform: scale(0.99); }
  .worker-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .worker-status {
    font-size: 13px;
    font-weight: 700;
    color: var(--tx);
  }
  .worker-ping {
    font: 700 10.5px/1 ui-monospace, monospace;
    padding: 4px 8px;
    border-radius: 999px;
    background: #1d182b;
    color: var(--muted);
    border: 1px solid #2e2644;
  }
  .worker-ping.on {
    background: #0f241a;
    color: var(--green-soft);
    border-color: #22c55e;
  }
  .sub { font-size: 12px; color: var(--muted); line-height: 1.45; }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-top: 12px;
  }
  .stat {
    background: var(--tile);
    border: 1px solid #221d33;
    padding: 11px 6px;
    border-radius: 13px;
    text-align: center;
  }
  .stat strong {
    display: block;
    font-size: 20px;
    font-weight: 800;
    color: var(--gold);
    margin-bottom: 2px;
  }
  .stat.green strong { color: var(--green-soft); }
  .stat.purple strong { color: var(--purple); }
  .stat span { font-size: 10.5px; color: var(--muted); display: block; }
  .foot {
    text-align: center;
    font: 600 10.5px/1.3 ui-monospace, monospace;
    color: #6b6380;
    margin-top: 6px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div class="brand">
      <strong>MONITOR DO PC</strong>
      <span>TELEMETRIA AO VIVO · MODO LEVE</span>
    </div>
    <span class="live-pill" id="live"><i></i>AO VIVO</span>
  </div>

  <div class="card">
    <div class="eyebrow">MEMÓRIA RAM &amp; GPU DO NOTEBOOK</div>
    <div class="ram-row">
      <span class="ram-pct" id="ram-pct">--%</span>
      <span class="ram-meta" id="ram-meta">Conectando ao Ratel…</span>
    </div>
    <div class="bar"><div class="fill" id="ram-fill"></div></div>
    <div class="chips">
      <span class="chip" id="ram-free">Livres: -- GB</span>
      <span class="chip gpu" id="gpu-models">GPU: livre</span>
    </div>
    <button class="btn" id="btn-unload">🧹 Liberar RAM / VRAM do PC Agora</button>
  </div>

  <div class="card">
    <div class="eyebrow purple">CELULAR 1 · PROCESSAMENTO FORA DO PC</div>
    <div class="worker-head">
      <span class="worker-status" id="worker-info">Verificando nó auxiliar…</span>
      <span class="worker-ping" id="worker-ping">STANDBY</span>
    </div>
    <div class="sub" id="worker-url">Aguardando status do túnel USB/LAN.</div>
    <div class="stats">
      <div class="stat"><strong id="st-cp">0</strong><span>Checkpoints</span></div>
      <div class="stat green"><strong id="st-mem">0</strong><span>Memórias</span></div>
      <div class="stat purple"><strong id="st-dir">0</strong><span>Diretor IA</span></div>
    </div>
  </div>

  <div class="foot" id="last-sync">Sincronização econômica a cada 3,5 s</div>
</div>

<script>
  const PIN = ${JSON.stringify(pin)};
  async function api(path, opts) {
    const sep = path.includes('?') ? '&' : '?';
    const r = await fetch(path + sep + 'pin=' + encodeURIComponent(PIN), opts);
    return r.json();
  }
  async function refresh() {
    if (document.hidden) return;
    try {
      const d = await api('/api/status');
      if (d.resources && d.resources.ram) {
        const r = d.resources.ram;
        const pct = Math.max(0, Math.min(100, Number(r.usedPct) || 0));
        document.getElementById('ram-pct').textContent = pct + '%';
        document.getElementById('ram-meta').textContent = r.usedGb + ' / ' + r.totalGb + ' GB usados';
        document.getElementById('ram-free').textContent = 'Livres: ' + r.freeGb + ' GB';
        const fill = document.getElementById('ram-fill');
        fill.style.width = pct + '%';
        fill.className = 'fill' + (pct >= 85 ? ' hot' : (pct >= 70 ? ' warn' : ''));
        const mods = (d.resources.runningModels || []).join(', ') || 'livre';
        document.getElementById('gpu-models').textContent = 'GPU: ' + mods;
      }
      if (d.worker) {
        const w = d.worker;
        const ping = document.getElementById('worker-ping');
        if (w.enabled && w.url && w.lastHealth?.online) {
          document.getElementById('worker-info').textContent = '🟢 Celular 1 Online';
          ping.textContent = (w.lastHealth.latencyMs || 1) + ' ms';
          ping.className = 'worker-ping on';
          document.getElementById('worker-url').textContent = 'Endpoint ativo: ' + w.url;
        } else if (w.enabled && w.url) {
          document.getElementById('worker-info').textContent = '🟡 Aguardando Celular 1';
          ping.textContent = 'OFFLINE';
          ping.className = 'worker-ping';
          document.getElementById('worker-url').textContent = 'Destino: ' + w.url;
        } else {
          document.getElementById('worker-info').textContent = 'Desativado no Ratel PC';
          ping.textContent = 'OFF';
          ping.className = 'worker-ping';
          document.getElementById('worker-url').textContent = 'Ative no Gerenciador de Contexto do PC.';
        }
        document.getElementById('st-cp').textContent = String(w.stats?.checkpointsOffloaded || 0);
        document.getElementById('st-mem').textContent = String(w.stats?.memoriesOffloaded || 0);
        document.getElementById('st-dir').textContent = String(w.stats?.directorOffloaded || 0);
      }
      const now = new Date();
      document.getElementById('last-sync').textContent = 'Atualizado às ' + now.toLocaleTimeString('pt-BR');
    } catch (e) {}
  }
  document.getElementById('btn-unload').onclick = async () => {
    const b = document.getElementById('btn-unload');
    b.textContent = 'Liberando memória…';
    await api('/api/unload', { method: 'POST' });
    b.textContent = '✅ RAM / VRAM liberadas!';
    setTimeout(() => { b.textContent = '🧹 Liberar RAM / VRAM do PC Agora'; refresh(); }, 1500);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();
  setInterval(refresh, 3500);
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
