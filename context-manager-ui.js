(function () {
  'use strict';

  const api = typeof window !== 'undefined' ? window.ratelDesktop : null;
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  let pollTimer = null;
  let lastTermuxScript = '';
  let companionRunning = false;

  function bandClass(band) {
    if (band === 'critical') return 'crit';
    if (band === 'rotate' || band === 'checkpoint') return 'warn';
    if (band === 'prepare') return 'prep';
    return '';
  }

  async function refreshPanel() {
    const modal = el('ctx-manager-modal');
    if (!modal || modal.hidden) return;

    // 1) Contexto atual da conversa ativa
    const c = typeof window.RatelGetCurrentChat === 'function' ? window.RatelGetCurrentChat() : null;
    const u = typeof window.RatelGetContextMetrics === 'function'
      ? window.RatelGetContextMetrics()
      : { used: 0, limit: 8192, free: 8192, pct: 0, band: 'normal', label: 'Execução normal', modelLabel: 'IA Local' };

    const bCls = bandClass(u.band);
    if (el('ctx-band-badge')) {
      el('ctx-band-badge').textContent = `${u.pct}% · ${u.label}`;
      el('ctx-band-badge').className = `ctx-badge ${bCls}`;
    }
    if (el('ctx-bar-fill')) {
      el('ctx-bar-fill').style.width = `${Math.min(100, u.pct)}%`;
      el('ctx-bar-fill').className = `ctx-bar-fill ${bCls}`;
    }
    if (el('ctx-meter-sub')) {
      el('ctx-meter-sub').textContent =
        `${u.modelLabel || 'Modelo'} · ${(u.used || 0).toLocaleString('pt-BR')} / ${(u.limit || 8192).toLocaleString('pt-BR')} tokens usados · ${(u.free || 0).toLocaleString('pt-BR')} livres`;
    }

    // 2) Toggles de auto-rotação & continuação sem parar
    if (typeof S !== 'undefined') {
      if (el('ctx-auto-rotate')) el('ctx-auto-rotate').checked = S.ctxAutoRotate !== false;
      if (el('ctx-auto-continue')) el('ctx-auto-continue').checked = S.ctxAutoContinue !== false;
    }

    // 3) RAM & Modelos (ResourceManager)
    if (api?.resourcesGetStatus) {
      try {
        const res = await api.resourcesGetStatus();
        if (res && res.ram) {
          const ramCls = res.ram.pressure === 'critical' ? 'crit' : res.ram.pressure === 'warn' ? 'warn' : '';
          if (el('ctx-ram-badge')) {
            el('ctx-ram-badge').textContent = `${res.ram.usedPct}% RAM`;
            el('ctx-ram-badge').className = `ctx-badge ${ramCls}`;
          }
          if (el('ctx-ram-fill')) {
            el('ctx-ram-fill').style.width = `${res.ram.usedPct}%`;
            el('ctx-ram-fill').className = `ctx-bar-fill ${ramCls}`;
          }
          if (el('ctx-ram-sub')) {
            const loadedTxt = res.runningModels?.length
              ? `Carregado na GPU: ${res.runningModels.join(', ')}`
              : 'Nenhum modelo pesado preso na RAM/VRAM';
            el('ctx-ram-sub').textContent =
              `${res.ram.usedGb} GB / ${res.ram.totalGb} GB usados (${res.ram.freeGb} GB livres) · ${loadedTxt}`;
          }
          if (el('ctx-idle-select') && res.config) {
            el('ctx-idle-select').value = String(res.config.idleUnloadMinutes || 3);
          }
          if (el('ctx-gpu-exclusive') && res.config) {
            el('ctx-gpu-exclusive').checked = res.config.exclusiveGpuSwitch !== false;
          }
        }
      } catch (_) {}
    }

    // 4) Último Checkpoint salvo no Obsidian
    const cp = c?.activeCheckpoint || (c?.id && api?.contextGetLatest ? await api.contextGetLatest(c.id).catch(() => null) : null);
    if (el('ctx-cp-preview')) {
      if (cp) {
        const dt = cp.savedAt ? new Date(cp.savedAt).toLocaleString('pt-BR') : 'recente';
        el('ctx-cp-preview').textContent =
          `Projeto: ${cp.projectName || 'Geral'} · Salvo em ${dt} (${cp.summarizedBy === 'ai' ? 'Resumo IA' : 'Rápido'})\n\n` +
          `Estado Atual:\n${cp.estado_atual || '—'}\n\n` +
          `Tarefas:\n${cp.tarefas || '—'}`;
      } else {
        el('ctx-cp-preview').textContent =
          'Nenhum checkpoint salvo ainda nesta conversa. Ao atingir 70–80% do contexto (ou clicando abaixo), o Ratel atualiza as 5 notas vivas no Obsidian automaticamente.';
      }
    }

    // 5) Celulares Auxiliares na LAN (Celular 1 IA + Celular 2 Monitor)
    if (api?.lanWorkerGetState) {
      try {
        const w = await api.lanWorkerGetState();
        if (w) {
          lastTermuxScript = w.termuxScript || '';
          companionRunning = Boolean(w.companion?.running);
          if (el('ctx-lan-enabled')) el('ctx-lan-enabled').checked = Boolean(w.enabled);
          if (el('ctx-lan-url') && document.activeElement !== el('ctx-lan-url')) el('ctx-lan-url').value = w.url || '';
          if (el('ctx-lan-model') && document.activeElement !== el('ctx-lan-model')) el('ctx-lan-model').value = w.model || 'qwen2.5-1.5b';
          if (el('ctx-lan-use-mem')) el('ctx-lan-use-mem').checked = w.useForMemories !== false;
          if (el('ctx-lan-use-cp')) el('ctx-lan-use-cp').checked = w.useForCheckpoints !== false;
          if (el('ctx-lan-use-dir')) el('ctx-lan-use-dir').checked = w.useForDirector !== false;

          const badge = el('ctx-lan-badge');
          if (badge) {
            if (w.enabled && w.lastHealth?.online) {
              badge.textContent = `Online · ${w.lastHealth.latencyMs}ms`;
              badge.className = 'ctx-badge';
            } else if (w.enabled) {
              badge.textContent = 'Aguardando Celular 1';
              badge.className = 'ctx-badge prep';
            } else {
              badge.textContent = 'Desativado';
              badge.className = 'ctx-badge';
            }
          }

          const compBtn = el('ctx-lan-companion-btn');
          if (compBtn) {
            compBtn.textContent = companionRunning ? '⏹ Desligar Monitor (Celular 2)' : '📺 Ligar Monitor (Celular 2)';
          }

          const stEl = el('ctx-lan-status');
          if (stEl) {
            const parts = [];
            if (w.enabled && w.url) {
              parts.push(
                w.lastHealth?.online
                  ? `Celular 1 online (${w.lastHealth.engine} · ${w.lastHealth.latencyMs}ms) · Processados fora do PC: ${w.stats?.checkpointsOffloaded || 0} checkpoints, ${w.stats?.memoriesOffloaded || 0} memórias, ${w.stats?.directorOffloaded || 0} diretor.`
                  : `Celular 1 (${w.url}): ${w.lastHealth?.error || 'clique em Testar Conexão após subir o Termux.'}`
              );
            }
            if (companionRunning && w.companion?.url) {
              parts.push(`Monitor Celular 2 ativo — abra no navegador do celular: ${w.companion.url}`);
            }
            stEl.textContent = parts.join(' | ') || 'Configure o IP do Celular 1 ou ligue o Monitor Mobile para o Celular 2.';
          }
        }
      } catch (_) {}
    }
  }

  function open() {
    const modal = el('ctx-manager-modal');
    if (!modal) return;
    modal.hidden = false;
    refreshPanel();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(refreshPanel, 3000);
  }

  function close() {
    const modal = el('ctx-manager-modal');
    if (modal) modal.hidden = true;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function bindEvents() {
    const modal = el('ctx-manager-modal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) close();
      });
    }
    el('ctx-modal-close')?.addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.hidden) close();
    });

    el('ctx-auto-rotate')?.addEventListener('change', (e) => {
      if (typeof S !== 'undefined') {
        S.ctxAutoRotate = e.target.checked;
        if (typeof save === 'function') save();
      }
      api?.contextUpdateConfig?.({ autoRotate: e.target.checked });
    });

    el('ctx-auto-continue')?.addEventListener('change', (e) => {
      if (typeof S !== 'undefined') {
        S.ctxAutoContinue = e.target.checked;
        if (typeof save === 'function') save();
      }
      api?.contextUpdateConfig?.({ autoContinue: e.target.checked });
    });

    el('ctx-idle-select')?.addEventListener('change', async (e) => {
      await api?.resourcesUpdateConfig?.({ idleUnloadMinutes: Number(e.target.value) || 3 });
      refreshPanel();
      if (typeof window.toast === 'function') {
        window.toast(`Descarregamento automático por inatividade ajustado para ${e.target.value} min.`);
      }
    });

    el('ctx-gpu-exclusive')?.addEventListener('change', async (e) => {
      await api?.resourcesUpdateConfig?.({ exclusiveGpuSwitch: e.target.checked });
      refreshPanel();
    });

    el('ctx-unload-now-btn')?.addEventListener('click', async () => {
      const btn = el('ctx-unload-now-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Liberando…'; }
      try {
        await api?.resourcesUnloadAll?.({ ollamaHost: typeof S !== 'undefined' ? S.ollamaHost : undefined });
        if (typeof window.toast === 'function') window.toast('🧹 RAM e VRAM liberadas com sucesso!');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '🧹 Liberar RAM/VRAM agora'; }
        refreshPanel();
      }
    });

    el('ctx-save-cp-btn')?.addEventListener('click', async () => {
      if (typeof window.RatelManualCheckpoint !== 'function') return;
      const btn = el('ctx-save-cp-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Salvando…'; }
      try {
        await window.RatelManualCheckpoint({ rotate: false });
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '💾 Salvar Checkpoint no Obsidian'; }
        refreshPanel();
      }
    });

    el('ctx-rotate-now-btn')?.addEventListener('click', async () => {
      if (typeof window.RatelManualCheckpoint !== 'function') return;
      const btn = el('ctx-rotate-now-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Compactando…'; }
      try {
        await window.RatelManualCheckpoint({ rotate: true });
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '🔄 Compactar & Renovar Contexto'; }
        refreshPanel();
      }
    });

    el('ctx-open-obsidian-dir-btn')?.addEventListener('click', () => {
      const proj = typeof window.RatelGetCurrentProjectName === 'function' ? window.RatelGetCurrentProjectName() : 'Geral';
      api?.contextOpenDir?.(proj);
    });

    // Celulares Auxiliares na LAN
    const collectLanPatch = () => ({
      enabled: Boolean(el('ctx-lan-enabled')?.checked),
      url: el('ctx-lan-url')?.value?.trim() || '',
      model: el('ctx-lan-model')?.value?.trim() || 'qwen2.5-1.5b',
      useForMemories: el('ctx-lan-use-mem')?.checked !== false,
      useForCheckpoints: el('ctx-lan-use-cp')?.checked !== false,
      useForDirector: el('ctx-lan-use-dir')?.checked !== false
    });

    ['ctx-lan-enabled', 'ctx-lan-use-mem', 'ctx-lan-use-cp', 'ctx-lan-use-dir'].forEach((id) => {
      el(id)?.addEventListener('change', async () => {
        await api?.lanWorkerUpdateConfig?.(collectLanPatch());
        refreshPanel();
      });
    });

    el('ctx-lan-save-test-btn')?.addEventListener('click', async () => {
      const btn = el('ctx-lan-save-test-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Testando…'; }
      try {
        const patch = collectLanPatch();
        if (patch.url) patch.enabled = true;
        await api?.lanWorkerUpdateConfig?.(patch);
        const h = await api?.lanWorkerTest?.(patch.url);
        if (typeof window.toast === 'function') {
          window.toast(
            h?.online
              ? `📱 Celular 1 conectado (${h.engine} · ${h.latencyMs}ms)!`
              : `Celular 1 offline: ${h?.error || 'verifique o IP e se o Termux está rodando.'}`
          );
        }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '🔌 Salvar & Testar Celular 1'; }
        refreshPanel();
      }
    });

    el('ctx-lan-copy-termux-btn')?.addEventListener('click', async () => {
      if (!lastTermuxScript && api?.lanWorkerGetState) {
        const st = await api.lanWorkerGetState();
        lastTermuxScript = st?.termuxScript || '';
      }
      if (lastTermuxScript && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(lastTermuxScript);
        if (typeof window.toast === 'function') {
          window.toast('📋 Script completo do Termux copiado! Cole no Celular 1 (Android) para subir o servidor auxiliar.');
        }
      }
    });

    el('ctx-lan-companion-btn')?.addEventListener('click', async () => {
      if (companionRunning) {
        await api?.lanWorkerCompanionStop?.();
        if (typeof window.toast === 'function') window.toast('Monitor Mobile (Celular 2) desligado.');
      } else {
        const res = await api?.lanWorkerCompanionStart?.(4791);
        if (res?.running && res.url) {
          if (navigator.clipboard?.writeText) navigator.clipboard.writeText(res.url).catch(() => {});
          if (typeof window.toast === 'function') {
            window.toast(`📺 Monitor Mobile ativo! Link copiado: ${res.url}`);
          }
        }
      }
      refreshPanel();
    });
  }

  window.RatelContextUI = { open, close, refresh: refreshPanel };
  if (typeof document !== 'undefined') bindEvents();
})();
