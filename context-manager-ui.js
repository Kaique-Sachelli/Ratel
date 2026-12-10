(function () {
  'use strict';

  const api = typeof window !== 'undefined' ? window.ratelDesktop : null;
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  let pollTimer = null;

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
  }

  window.RatelContextUI = { open, close, refresh: refreshPanel };
  if (typeof document !== 'undefined') bindEvents();
})();
