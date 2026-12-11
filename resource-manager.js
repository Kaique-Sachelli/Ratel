'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/**
 * MemoryManager + ModelManager (ResourceManager)
 * Monitora RAM real do sistema e coordena carregamento/descarregamento
 * entre llama.cpp nativo, Stable Diffusion Forge e Ollama.
 */
class ResourceManager {
  constructor({ dataDir, llamaEngine = null, onStatusChanged = null } = {}) {
    this.dataDir = dataDir || process.cwd();
    this.configPath = path.join(this.dataDir, 'resource-manager.json');
    this.llamaEngine = llamaEngine;
    this.onStatusChanged = typeof onStatusChanged === 'function' ? onStatusChanged : null;
    this.gpuOwner = 'idle'; // 'idle' | 'llm' | 'forge' | 'video'
    this.lastActivityAt = Date.now();
    this.lastUnloadAt = null;
    this.lastUnloadReason = '';
    this.monitorTimer = null;
    this.config = this._loadConfig();
    this._syncLlamaIdleTimeout();
  }

  _defaultConfig() {
    return {
      idleUnloadMinutes: 3,
      minFreeRamMb: 900,
      autoUnloadOnLowRam: true,
      exclusiveGpuSwitch: true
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

  _syncLlamaIdleTimeout() {
    if (this.llamaEngine) {
      const mins = Math.max(1, Math.min(30, Number(this.config.idleUnloadMinutes) || 3));
      this.llamaEngine.idleTimeoutMs = mins * 60 * 1000;
    }
  }

  getKeepAliveString() {
    const mins = Math.max(1, Math.min(30, Number(this.config.idleUnloadMinutes) || 3));
    return `${mins}m`;
  }

  updateConfig(patch = {}) {
    if (patch.idleUnloadMinutes !== undefined) {
      this.config.idleUnloadMinutes = Math.max(1, Math.min(30, Number(patch.idleUnloadMinutes) || 3));
    }
    if (patch.minFreeRamMb !== undefined) {
      this.config.minFreeRamMb = Math.max(512, Math.min(4096, Number(patch.minFreeRamMb) || 1400));
    }
    if (typeof patch.autoUnloadOnLowRam === 'boolean') {
      this.config.autoUnloadOnLowRam = patch.autoUnloadOnLowRam;
    }
    if (typeof patch.exclusiveGpuSwitch === 'boolean') {
      this.config.exclusiveGpuSwitch = patch.exclusiveGpuSwitch;
    }
    this._saveConfig();
    this._syncLlamaIdleTimeout();
    return this.getStatus();
  }

  getRamMetrics() {
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = Math.max(0, totalBytes - freeBytes);
    const totalGb = Number((totalBytes / (1024 ** 3)).toFixed(2));
    const freeGb = Number((freeBytes / (1024 ** 3)).toFixed(2));
    const usedGb = Number((usedBytes / (1024 ** 3)).toFixed(2));
    const freeMb = Math.round(freeBytes / (1024 ** 2));
    const usedPct = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0;

    let pressure = 'ok';
    if (freeMb <= this.config.minFreeRamMb || usedPct >= 88) pressure = 'critical';
    else if (freeMb <= this.config.minFreeRamMb + 700 || usedPct >= 78) pressure = 'warn';

    return { totalGb, usedGb, freeGb, freeMb, usedPct, pressure };
  }

  touchActivity(owner = 'llm') {
    this.gpuOwner = owner;
    this.lastActivityAt = Date.now();
  }

  /**
   * Troca exclusiva de GPU (4 GB VRAM): descarrega o LLM antes de Forge/Vídeo
   */
  async acquireGpuFor(owner, { ollamaHost = 'http://127.0.0.1:11434' } = {}) {
    const prev = this.gpuOwner;
    this.gpuOwner = owner;
    this.lastActivityAt = Date.now();

    if (!this.config.exclusiveGpuSwitch) {
      return { ok: true, unloaded: false, owner };
    }

    if ((owner === 'forge' || owner === 'video') && prev !== owner) {
      const unloaded = await this.unloadModels({
        reason: `Troca exclusiva de GPU para ${owner === 'forge' ? 'Stable Diffusion Forge' : 'Geração de Vídeo'}`,
        ollamaHost
      });
      return { ok: true, unloaded: unloaded.unloadedAny, owner };
    }

    return { ok: true, unloaded: false, owner };
  }

  async unloadModels({ reason = 'Liberação manual', ollamaHost = 'http://127.0.0.1:11434' } = {}) {
    let unloadedAny = false;
    if (this.llamaEngine && typeof this.llamaEngine.unload === 'function') {
      try {
        const res = await this.llamaEngine.unload();
        if (res) unloadedAny = true;
      } catch (_) {}
    }

    // Também libera modelos carregados no Ollama externo (keep_alive: 0) se estiver online
    const host = String(ollamaHost || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    try {
      const psCtrl = new AbortController();
      const psTimer = setTimeout(() => psCtrl.abort(), 1500);
      const psRes = await fetch(`${host}/api/ps`, { signal: psCtrl.signal });
      clearTimeout(psTimer);
      if (psRes.ok) {
        const psData = await psRes.json();
        const models = Array.isArray(psData?.models) ? psData.models : [];
        for (const m of models) {
          const name = m?.name || m?.model;
          if (!name) continue;
          try {
            await fetch(`${host}/api/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ model: name, messages: [], keep_alive: 0 })
            });
            unloadedAny = true;
          } catch (_) {}
        }
      }
    } catch (_) {}

    if (unloadedAny) {
      this.lastUnloadAt = new Date().toISOString();
      this.lastUnloadReason = reason;
      if (this.gpuOwner === 'llm') this.gpuOwner = 'idle';
      this.onStatusChanged?.(this.getStatus());
    }

    return { ok: true, unloadedAny, status: this.getStatus() };
  }

  startMonitor(intervalMs = 15000) {
    if (this.monitorTimer) return;
    this.monitorTimer = setInterval(async () => {
      try {
        // NUNCA descarregar enquanto o motor estiver gerando ou inicializando uma resposta!
        if (this.llamaEngine?.isBusy?.()) {
          this.lastActivityAt = Date.now();
          return;
        }
        const ram = this.getRamMetrics();
        const running = this.llamaEngine?.getRunningModels?.() || [];
        const latestActivity = Math.max(this.lastActivityAt, Number(this.llamaEngine?.lastUsedAt) || 0);
        const idleMs = Date.now() - latestActivity;
        const maxIdleMs = Math.max(60000, (Number(this.config.idleUnloadMinutes) || 3) * 60 * 1000);

        if (running.length > 0 && idleMs >= maxIdleMs) {
          await this.unloadModels({ reason: `Inatividade (${this.config.idleUnloadMinutes} min)` });
        } else if (
          this.config.autoUnloadOnLowRam &&
          running.length > 0 &&
          ram.pressure === 'critical' &&
          idleMs >= 120000
        ) {
          await this.unloadModels({ reason: `RAM baixa (${ram.freeGb} GB livres)` });
        }
      } catch (_) {}
    }, intervalMs);
    if (this.monitorTimer.unref) this.monitorTimer.unref();
  }

  stopMonitor() {
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
  }

  getStatus() {
    const running = this.llamaEngine?.getRunningModels?.() || [];
    const idleSeconds = Math.max(0, Math.round((Date.now() - this.lastActivityAt) / 1000));
    return {
      ram: this.getRamMetrics(),
      gpuOwner: running.length > 0 ? 'llm' : this.gpuOwner,
      runningModels: running.map((m) => m.name || m.model || 'modelo'),
      idleSeconds,
      lastUnloadAt: this.lastUnloadAt,
      lastUnloadReason: this.lastUnloadReason,
      config: { ...this.config },
      keepAlive: this.getKeepAliveString()
    };
  }
}

module.exports = { ResourceManager };
