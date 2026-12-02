(function () {
  'use strict';

  const api = typeof window !== 'undefined' ? window.ratelDesktop : null;
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  let state = null;
  let initialized = false;

  function notify(msg, type = 'info') {
    if (window.RatelNotifications) {
      window.RatelNotifications.show({
        message: msg,
        title: 'Estúdio de Conteúdo',
        sender: 'RATEL + GEMINI',
        iconText: '🎬',
        type,
        workspace: 'extras',
        tab: 'content'
      });
    } else if (typeof window.toast === 'function') {
      window.toast(msg);
    }
  }

  function toFileUrl(p) {
    if (!p) return '';
    return 'file:///' + String(p).replace(/\\/g, '/').replace(/^\/+/, '') + '?t=' + Date.now();
  }

  function collectFormConfig() {
    const fmt = document.querySelector('.cs-choice-btn[data-cs-format].active')?.dataset.csFormat || 'reel';
    const media = document.querySelector('.cs-choice-btn[data-cs-media].active')?.dataset.csMedia || 'images';
    return {
      outputFormat: fmt,
      visualMediaType: media,
      visualEngine: el('cs-engine')?.value || 'gemini_api',
      collectorSource: el('cs-collector')?.value || 'auto',
      niche: el('cs-niche')?.value?.trim() || 'Inteligência Artificial e Produtividade',
      topicHint: el('cs-topic')?.value?.trim() || '',
      sampleSize: Number(el('cs-sample-size')?.value) || 30,
      manualUrls: el('cs-manual-urls')?.value || '',
      creatorHandle: el('cs-handle')?.value?.trim() || '@ratel.ia',
      creatorTone: el('cs-tone')?.value?.trim() || '',
      creatorVocabulary: el('cs-vocab')?.value?.trim() || '',
      creatorRules: el('cs-rules')?.value?.trim() || '',
      visualStyle: el('cs-style')?.value || 'cinematic',
      voiceName: el('cs-voice')?.value || 'pt-BR-FranciscaNeural',
      enableSfx: el('cs-sfx')?.checked !== false,
      geminiApiKey: el('cs-gemini-key')?.value?.trim() || '',
      apifyToken: el('cs-apify-token')?.value?.trim() || '',
      customAudioPath: el('cs-custom-audio')?.value?.trim() || '',
      outputDir: el('cs-output-dir')?.value?.trim() || ''
    };
  }

  function applyConfigToForm(cfg) {
    if (!cfg) return;
    document.querySelectorAll('.cs-choice-btn[data-cs-format]').forEach((b) => {
      b.classList.toggle('active', b.dataset.csFormat === (cfg.outputFormat || 'reel'));
    });
    document.querySelectorAll('.cs-choice-btn[data-cs-media]').forEach((b) => {
      b.classList.toggle('active', b.dataset.csMedia === (cfg.visualMediaType || 'images'));
    });
    const setVal = (id, v) => { const node = el(id); if (node && v !== undefined && v !== null) node.value = v; };
    setVal('cs-engine', cfg.visualEngine || 'gemini_api');
    setVal('cs-collector', cfg.collectorSource || 'auto');
    setVal('cs-niche', cfg.niche || '');
    setVal('cs-topic', cfg.topicHint || '');
    setVal('cs-sample-size', cfg.sampleSize || 30);
    setVal('cs-manual-urls', cfg.manualUrls || '');
    setVal('cs-handle', cfg.creatorHandle || '@ratel.ia');
    setVal('cs-tone', cfg.creatorTone || '');
    setVal('cs-vocab', cfg.creatorVocabulary || '');
    setVal('cs-rules', cfg.creatorRules || '');
    setVal('cs-style', cfg.visualStyle || 'cinematic');
    setVal('cs-voice', cfg.voiceName || 'pt-BR-FranciscaNeural');
    setVal('cs-gemini-key', cfg.geminiApiKey || '');
    setVal('cs-apify-token', cfg.apifyToken || '');
    setVal('cs-custom-audio', cfg.customAudioPath || '');
    setVal('cs-output-dir', cfg.outputDir || '');
    const sfx = el('cs-sfx');
    if (sfx) sfx.checked = cfg.enableSfx !== false;
  }

  function renderRunState(snap) {
    if (!snap) return;
    state = snap;
    const run = snap.run || {};
    const statusMap = {
      idle: 'Pronto (Acionamento Manual)',
      running: 'Produzindo…',
      paused: 'Pausado',
      awaiting_approval: 'Pronto para Aprovação',
      approved: 'Aprovado ✓',
      error: 'Erro',
      cancelled: 'Cancelado'
    };

    const stBadge = el('cs-run-status');
    if (stBadge) stBadge.textContent = statusMap[run.status] || run.status || 'Pronto';

    const startBtn = el('cs-start-btn');
    const pauseBtn = el('cs-pause-btn');
    const cancelBtn = el('cs-cancel-btn');
    const isBusy = run.status === 'running' || run.status === 'paused';
    if (startBtn) startBtn.disabled = isBusy;
    if (pauseBtn) {
      pauseBtn.disabled = !isBusy;
      pauseBtn.textContent = run.paused ? '▶ Retomar' : '⏸ Pausar';
    }
    if (cancelBtn) cancelBtn.disabled = !isBusy;

    // 9 etapas
    const stagesBox = el('cs-stages-list');
    if (stagesBox && Array.isArray(run.stages)) {
      const labelMap = { pending: 'aguardando', running: 'em execução', done: 'concluído', skipped: 'pulado', error: 'erro' };
      stagesBox.innerHTML = run.stages.map((s) => `
        <div class="cs-stage-row ${s.status}">
          <div class="cs-stage-left">
            <strong>${s.label} <span style="opacity:.6;font-weight:400">(${s.owner})</span></strong>
            <small>${s.detail || (s.status === 'skipped' ? 'Exclusivo do Modo Vídeo' : 'Aguardando etapa anterior')}</small>
          </div>
          <span class="cs-stage-pill">${labelMap[s.status] || s.status}</span>
        </div>
      `).join('');
    }

    // Logs
    const logBox = el('cs-log-box');
    if (logBox) {
      const logs = run.logs || [];
      logBox.innerHTML = logs.length
        ? logs.map((l) => `<div class="cs-log-line"><b>[${l.at}]</b> ${String(l.message || '').replace(/</g, '&lt;')}</div>`).join('')
        : '<div class="cs-log-line">Defina o formato e clique em <b>▶ Iniciar Produção Sob Demanda</b>.</div>';
      logBox.scrollTop = logBox.scrollHeight;
    }

    // Virais ranqueados (Etapas 01-02)
    const viralsBox = el('cs-virals-list');
    if (viralsBox) {
      const top = (run.virals || []).slice(0, 8);
      viralsBox.innerHTML = top.length
        ? top.map((v, i) => `
            <div class="cs-viral-item">
              <div style="min-width:0;flex:1">
                <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">#${i + 1} · ${String(v.title || '').replace(/</g, '&lt;')}</strong>
                <small style="color:var(--mu)">${(v.views || 0).toLocaleString('pt-BR')} views · ${(v.comments || 0).toLocaleString('pt-BR')} comentários · ${v.platform || ''}</small>
              </div>
              <span class="cs-viral-score">${v.score || 0}/100</span>
            </div>
          `).join('')
        : '<div class="et-empty-small">Os virais ranqueados (Top 30 / Top 3) aparecerão aqui após a Etapa 02.</div>';
    }

    // Roteiro / Esqueleto (Etapas 03-04)
    const scriptBox = el('cs-script-preview');
    if (scriptBox) {
      const sd = run.scriptData;
      if (sd) {
        if (Array.isArray(sd.slides)) {
          scriptBox.innerHTML = sd.slides.map((sl, i) => `
            <div style="padding:8px 10px;border-radius:9px;background:var(--s2);border:1px solid var(--bd);margin-bottom:6px;font-size:12px">
              <strong style="color:var(--mel)">Página ${i + 1} (${sl.pillar}):</strong> ${String(sl.headline || '').replace(/</g, '&lt;')}<br>
              <span style="color:var(--mu)">${String(sl.body || '').replace(/</g, '&lt;')}</span>
            </div>
          `).join('');
        } else {
          scriptBox.innerHTML = `<div style="font-size:12px;line-height:1.5;color:var(--tx)"><strong>${String(sd.title || '').replace(/</g, '&lt;')}</strong><p style="margin:6px 0;color:var(--mu)">${String(sd.narration || '').replace(/</g, '&lt;')}</p></div>`;
        }
      } else {
        scriptBox.innerHTML = '<div class="et-empty-small">O roteiro ou as 4 páginas do carrossel aparecerão aqui na Etapa 04.</div>';
      }
    }

    // Entrega & Aprovação (Etapa 09)
    const delBox = el('cs-deliverable-box');
    if (delBox) {
      const del = run.deliverable;
      if (!del) {
        delBox.innerHTML = '<div class="et-empty-small">O vídeo MP4 (1080×1920) ou o pacote com as 4 páginas do Carrossel aparecerá aqui na Etapa 09.</div>';
      } else if (del.type === 'carousel') {
        delBox.innerHTML = `
          <div style="font-size:12.5px;margin-bottom:6px"><strong>${String(del.title || 'Carrossel 4 Páginas').replace(/</g, '&lt;')}</strong> · 4 artes 1080×1350 prontas</div>
          <div class="cs-deliverable-slides">
            ${(del.slides || []).map((sl) => `
              <div class="cs-slide-thumb" data-cs-open-file="${sl.path}">
                <img src="${toFileUrl(sl.path)}" alt="Página ${sl.page}">
                <span>Página ${sl.page} · ${sl.pillar}</span>
              </div>
            `).join('')}
          </div>
          <div class="cs-actions-bar">
            <button type="button" class="as-primary" id="cs-approve-btn">${run.status === 'approved' ? '✓ Aprovado' : '✓ Aprovar Carrossel'}</button>
            <button type="button" class="ghost" id="cs-open-folder-btn">📂 Abrir Pasta</button>
          </div>
        `;
      } else {
        delBox.innerHTML = `
          <div style="font-size:12.5px"><strong>${String(del.title || 'Vídeo Reel').replace(/</g, '&lt;')}</strong> · ${del.width}×${del.height} · ${del.duration}s · ${del.loudnessTarget || '-14 LUFS'}</div>
          <video class="cs-video-preview" controls src="${toFileUrl(del.videoPath)}"></video>
          <div class="cs-actions-bar">
            <button type="button" class="as-primary" id="cs-approve-btn">${run.status === 'approved' ? '✓ Aprovado' : '✓ Aprovar Vídeo Reel'}</button>
            <button type="button" class="ghost" id="cs-open-video-btn">▶ Abrir MP4</button>
            <button type="button" class="ghost" id="cs-open-folder-btn">📂 Abrir Pasta</button>
          </div>
        `;
      }

      delBox.querySelectorAll('[data-cs-open-file]').forEach((card) => {
        card.addEventListener('click', () => api?.contentStudioOpenFile?.(card.dataset.csOpenFile));
      });
      el('cs-approve-btn')?.addEventListener('click', async () => {
        const res = await api?.contentStudioApprove?.();
        if (res?.ok) notify('Conteúdo aprovado e pronto para publicação!', 'success');
      });
      el('cs-open-folder-btn')?.addEventListener('click', () => api?.contentStudioOpenFolder?.(del.projectDir));
      el('cs-open-video-btn')?.addEventListener('click', () => api?.contentStudioOpenFile?.(del.videoPath));
    }

    // Controle Mobile LAN (Fase 3)
    const mob = snap.mobile || { running: false };
    const mobBtn = el('cs-mobile-toggle-btn');
    const mobBox = el('cs-mobile-status');
    if (mobBtn) mobBtn.textContent = mob.running ? '📱 Parar Controle Mobile' : '📱 Ativar Controle no Celular (Wi-Fi)';
    if (mobBox) {
      if (mob.running && mob.url) {
        mobBox.hidden = false;
        mobBox.innerHTML = `<div><strong>Controle Mobile Ativo na rede Wi-Fi</strong> (PIN: <code>${mob.pin}</code>)</div><span class="cs-mobile-url">${mob.url}</span><small style="color:var(--mu);display:block;margin-top:4px">Abra esse link no navegador do seu celular conectado ao mesmo Wi-Fi para iniciar ou aprovar conteúdos.</small>`;
      } else {
        mobBox.hidden = true;
      }
    }
  }

  async function init() {
    if (initialized || !el('et-sec-content')) return;
    initialized = true;

    document.querySelectorAll('.cs-choice-btn[data-cs-format]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cs-choice-btn[data-cs-format]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.querySelectorAll('.cs-choice-btn[data-cs-media]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cs-choice-btn[data-cs-media]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    el('cs-start-btn')?.addEventListener('click', async () => {
      const cfg = collectFormConfig();
      notify('Iniciando pipeline de 9 etapas sob demanda…');
      await api?.contentStudioStart?.(cfg);
    });

    el('cs-pause-btn')?.addEventListener('click', async () => {
      if (state?.run?.paused) await api?.contentStudioResume?.();
      else await api?.contentStudioPause?.();
    });

    el('cs-cancel-btn')?.addEventListener('click', async () => {
      await api?.contentStudioCancel?.();
    });

    el('cs-save-cfg-btn')?.addEventListener('click', async () => {
      await api?.contentStudioSaveConfig?.(collectFormConfig());
      notify('Perfil editorial e configurações salvos.', 'success');
    });

    el('cs-open-gemini-btn')?.addEventListener('click', async () => {
      const res = await api?.contentStudioOpenGemini?.({ prompt: '' });
      if (res?.ok) notify('Janela do Gemini aberta no computador (sessão salva).');
    });

    el('cs-pick-audio-btn')?.addEventListener('click', async () => {
      const res = await api?.contentStudioPickAudio?.();
      if (res?.ok && res.path && el('cs-custom-audio')) el('cs-custom-audio').value = res.path;
    });

    el('cs-pick-dir-btn')?.addEventListener('click', async () => {
      const res = await api?.contentStudioPickOutputDir?.();
      if (res?.ok && res.path && el('cs-output-dir')) el('cs-output-dir').value = res.path;
    });

    el('cs-mobile-toggle-btn')?.addEventListener('click', async () => {
      if (state?.mobile?.running) {
        await api?.contentStudioMobileStop?.();
        notify('Servidor de controle mobile encerrado.');
      } else {
        const res = await api?.contentStudioMobileStart?.(4789);
        if (res?.ok) notify('Controle mobile ativado! Abra o link no seu celular.', 'success');
        else notify(res?.error || 'Não foi possível iniciar o servidor mobile.', 'error');
      }
    });

    if (api?.onContentStudioChanged) {
      api.onContentStudioChanged((snap) => renderRunState(snap));
    }

    if (api?.contentStudioLoad) {
      const snap = await api.contentStudioLoad();
      if (snap?.ok) {
        applyConfigToForm(snap.config);
        renderRunState(snap);
      }
    }
  }

  window.RatelContentStudioUI = { init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
