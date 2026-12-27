/**
 * Ratel V3.1 — Interface do Diretor & Equipe IA (3ª aba da Central do Agente)
 * Conecta a Roda 3D Interativa, Inspector clicável, Chat único com o Diretor,
 * Núcleo da Empresa (Prifma Core + multi-empresa) e Biblioteca de Templates Vencedores.
 */
(function (root) {
  'use strict';

  const api = root.ratelDesktop || null;
  const catalog = root.RatelDirectorCatalog || null;
  const wheelLib = root.RatelDirectorWheel3D || null;
  const el = (id) => document.getElementById(id);

  let snapshot = null;
  let wheel = null;
  let initialized = false;
  let running = false;
  let activeSubtab = 'chat';
  let forcedTarget = null; // { type: 'specialist'|'sector', id, label }
  let liveStreamSteps = [];

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function setLiveStatus(text, isRunning = false) {
    const badge = el('dir-live-badge');
    const lbl = el('dir-live-text');
    if (badge) badge.classList.toggle('running', Boolean(isRunning));
    if (lbl) lbl.textContent = text;
  }

  function renderSectorStrip(activeSectorId = null, selectedSectorId = null) {
    const strip = el('dir-sector-strip');
    if (!strip || !catalog) return;
    const chips = [
      `<button type="button" class="dir-sector-chip${selectedSectorId === 'director' ? ' on' : ''}${activeSectorId === 'director' ? ' acting' : ''}" data-dir-pick="director:director">👑 Diretor</button>`
    ];
    for (const sec of catalog.SECTORS) {
      const cls = [
        'dir-sector-chip',
        selectedSectorId === sec.id ? 'on' : '',
        activeSectorId === sec.id ? 'acting' : ''
      ].filter(Boolean).join(' ');
      chips.push(`<button type="button" class="${cls}" data-dir-pick="sector:${sec.id}">${sec.icon} ${escapeHtml(sec.name)}</button>`);
    }
    strip.innerHTML = chips.join('');
    strip.querySelectorAll('[data-dir-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [type, id] = btn.dataset.dirPick.split(':');
        wheel?.selectNode?.(type, id);
        renderInspector(type, id);
      });
    });
  }

  function renderInspector(type = 'director', id = 'director') {
    const box = el('dir-inspector');
    if (!box || !catalog) return;

    if (type === 'director') {
      const hub = catalog.DIRECTOR_HUB;
      renderSectorStrip(null, 'director');
      box.innerHTML = `
        <div class="dir-inspector-head">
          <div class="dir-inspector-title">${hub.icon} ${escapeHtml(hub.name)} <span class="dir-pill-stat">NÚCLEO · 4 PILARES</span></div>
          <button type="button" class="dir-btn-ghost" id="dir-insp-edit-core">⚙️ Editar Voz / Regras / Oferta</button>
        </div>
        <div class="dir-inspector-grid">
          <div class="dir-info-box">
            <small>O que faz</small>
            <p>${escapeHtml(hub.summary)}</p>
          </div>
          <div class="dir-info-box">
            <small>Como é feito na prática</small>
            <p>${escapeHtml(hub.howItWorks)}</p>
          </div>
        </div>
        <div class="dir-skills-wrap">
          ${hub.pillars.map((p) => `<span class="dir-skill-tag"><strong>${escapeHtml(p.name)}:</strong> ${escapeHtml(p.desc)}</span>`).join('')}
        </div>
      `;
      el('dir-insp-edit-core')?.addEventListener('click', () => switchSubtab('core'));
      return;
    }

    if (type === 'sector') {
      const sec = catalog.SECTORS.find((s) => s.id === id);
      if (!sec) return;
      const sps = catalog.SPECIALISTS.filter((s) => s.sectorId === sec.id);
      const skills = sps.flatMap((s) => s.skills);
      renderSectorStrip(null, sec.id);
      box.innerHTML = `
        <div class="dir-inspector-head">
          <div class="dir-inspector-title">${sec.icon} Setor: ${escapeHtml(sec.name)} <span class="dir-pill-stat">${sps.length} ESPECIALISTA(S) · ${skills.length} HABILIDADES</span></div>
          <button type="button" class="dir-btn-primary" id="dir-insp-trigger">▶ Acionar setor ${escapeHtml(sec.name)}</button>
        </div>
        <div class="dir-inspector-grid">
          <div class="dir-info-box">
            <small>O que este setor faz</small>
            <p>${escapeHtml(sec.summary)}</p>
          </div>
          <div class="dir-info-box">
            <small>Como é feito · Integração Ratel</small>
            <p>${escapeHtml(sec.howItWorks)}<br><strong style="color:#fde68a">${escapeHtml(sec.ratelBridge)}</strong></p>
          </div>
        </div>
        <div class="dir-skills-wrap" style="margin-bottom:8px">
          ${sps.map((sp) => `<button type="button" class="dir-sector-chip" data-open-sp="${sp.id}">${sp.icon} ${escapeHtml(sp.name)} — ${escapeHtml(sp.role)}</button>`).join('')}
        </div>
        <div class="dir-skills-wrap">
          ${skills.map((sk) => `<span class="dir-skill-tag">✦ ${escapeHtml(sk)}</span>`).join('')}
        </div>
      `;
      box.querySelectorAll('[data-open-sp]').forEach((b) => {
        b.addEventListener('click', () => {
          wheel?.selectNode?.('specialist', b.dataset.openSp);
          renderInspector('specialist', b.dataset.openSp);
        });
      });
      el('dir-insp-trigger')?.addEventListener('click', () => {
        setForcedTarget({ type: 'sector', id: sec.id, label: `${sec.icon} Setor ${sec.name}` });
      });
      return;
    }

    if (type === 'specialist') {
      const sp = catalog.SPECIALISTS.find((s) => s.id === id);
      if (!sp) return;
      const sec = catalog.SECTORS.find((s) => s.id === sp.sectorId);
      renderSectorStrip(null, sec?.id || null);
      box.innerHTML = `
        <div class="dir-inspector-head">
          <div class="dir-inspector-title">${sp.icon} ${escapeHtml(sp.name)} <span class="dir-pill-stat">${sec ? `${sec.icon} ${escapeHtml(sec.name).toUpperCase()}` : ''} · ${sp.skills.length} HABILIDADES</span></div>
          <button type="button" class="dir-btn-primary" id="dir-insp-trigger">▶ Acionar ${escapeHtml(sp.name)}</button>
        </div>
        <div class="dir-inspector-grid">
          <div class="dir-info-box">
            <small>O que faz</small>
            <p>${escapeHtml(sp.summary)}</p>
          </div>
          <div class="dir-info-box">
            <small>Como é feito</small>
            <p>${escapeHtml(sp.howItWorks)}</p>
          </div>
        </div>
        <div class="dir-skills-wrap">
          ${sp.skills.map((sk) => `<span class="dir-skill-tag">✦ ${escapeHtml(sk)}</span>`).join('')}
        </div>
      `;
      el('dir-insp-trigger')?.addEventListener('click', () => {
        setForcedTarget({ type: 'specialist', id: sp.id, label: `${sp.icon} ${sp.name}` });
      });
    }
  }

  function setForcedTarget(target) {
    forcedTarget = target;
    const pill = el('dir-forced-pill');
    if (pill) {
      if (target) {
        pill.hidden = false;
        pill.innerHTML = `Foco direto: <strong>${escapeHtml(target.label)}</strong> <button type="button" id="dir-clear-forced" style="background:none;border:0;color:#fde68a;cursor:pointer;margin-left:4px">✕</button>`;
        el('dir-clear-forced')?.addEventListener('click', () => setForcedTarget(null));
      } else {
        pill.hidden = true;
        pill.innerHTML = '';
      }
    }
    switchSubtab('chat');
    el('dir-input')?.focus();
  }

  function switchSubtab(tab) {
    activeSubtab = tab;
    document.querySelectorAll('.dir-subtab').forEach((b) => {
      b.classList.toggle('on', b.dataset.dirSubtab === tab);
    });
    if (el('dir-pane-chat')) el('dir-pane-chat').hidden = tab !== 'chat';
    if (el('dir-pane-core')) el('dir-pane-core').hidden = tab !== 'core';
    if (el('dir-pane-templates')) el('dir-pane-templates').hidden = tab !== 'templates';
  }

  function renderProfiles() {
    if (!snapshot) return;
    const sel = el('dir-profile-select');
    if (sel) {
      sel.innerHTML = (snapshot.profiles || [])
        .map((p) => `<option value="${escapeHtml(p.id)}"${p.id === snapshot.activeProfileId ? ' selected' : ''}>🏢 ${escapeHtml(p.name)}</option>`)
        .join('');
    }
    const p = snapshot.activeProfile || {};
    if (el('dir-core-id')) el('dir-core-id').value = p.id || '';
    if (el('dir-core-name')) el('dir-core-name').value = p.name || '';
    if (el('dir-core-site')) el('dir-core-site').value = p.website || '';
    if (el('dir-core-voz')) el('dir-core-voz').value = p.voz || '';
    if (el('dir-core-regras')) el('dir-core-regras').value = p.regras || '';
    if (el('dir-core-oferta')) el('dir-core-oferta').value = p.oferta || '';
    if (el('dir-core-time')) el('dir-core-time').value = p.time || '';
  }

  function renderTemplates() {
    const box = el('dir-templates-list');
    const countEl = el('dir-tpl-count');
    const list = snapshot?.winningTemplates || [];
    if (countEl) countEl.textContent = String(list.length);
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '<div class="as-empty">Nenhum Template Vencedor salvo ainda. Quando uma copy, campanha ou proposta der resultado, clique em <strong>⭐ Virou Modelo</strong> — ela volta automaticamente para alimentar a Pesquisa!</div>';
      return;
    }
    box.innerHTML = list
      .map(
        (t) => `
        <div class="dir-tpl-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <strong>⭐ [${escapeHtml(t.sectorName)}] ${escapeHtml(t.title)}</strong>
            <button type="button" class="dir-btn-ghost" data-del-tpl="${escapeHtml(t.id)}">✕</button>
          </div>
          <p>${escapeHtml(t.content.slice(0, 420))}${t.content.length > 420 ? '…' : ''}</p>
        </div>`
      )
      .join('');

    box.querySelectorAll('[data-del-tpl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await api?.directorDeleteTemplate?.(btn.dataset.delTpl);
        if (res?.snapshot) {
          snapshot = res.snapshot;
          renderTemplates();
        }
      });
    });
  }

  function renderRuns() {
    const feed = el('dir-runs-feed');
    if (!feed) return;
    const runs = snapshot?.runs || [];
    const blocks = [];

    if (running && liveStreamSteps.length) {
      blocks.push(`
        <div class="dir-run-card" style="border-color:rgba(232,163,23,0.5)">
          <div class="dir-run-head"><span class="dir-run-req">⚡ Execução em andamento…</span><span class="dir-pill-stat">AO VIVO</span></div>
          ${liveStreamSteps
            .map(
              (st) => `
            <div class="dir-step-card">
              <div class="dir-step-head"><span>${st.specialistIcon || '✦'} ${escapeHtml(st.specialistName)} · ${escapeHtml(st.sectorName)}</span></div>
              <div class="dir-step-body">${escapeHtml(st.output)}</div>
            </div>`
            )
            .join('')}
        </div>
      `);
    }

    if (!runs.length && !blocks.length) {
      feed.innerHTML = '<div class="as-empty">Converse com o <strong>👑 Diretor</strong> acima (ou clique em qualquer área da Roda 3D). Ele aciona os especialistas certos e devolve tudo pronto para sua aprovação.</div>';
      return;
    }

    for (const run of runs) {
      const badgeTxt =
        run.approvalStatus === 'approved'
          ? '✅ Aprovado'
          : run.approvalStatus === 'rejected'
            ? '✏️ Ajuste solicitado'
            : '⏳ Aguardando aprovação';

      blocks.push(`
        <div class="dir-run-card">
          <div class="dir-run-head">
            <span class="dir-run-req">👑 ${escapeHtml(run.request)}</span>
            <span class="dir-pill-stat">${badgeTxt}</span>
          </div>
          ${(run.steps || [])
            .map(
              (st, idx) => `
            <div class="dir-step-card">
              <div class="dir-step-head">
                <span>${st.specialistIcon || '✦'} ${escapeHtml(st.specialistName)} (${escapeHtml(st.sectorName)})</span>
                <button type="button" class="dir-btn-ghost" data-copy-step="${escapeHtml(run.id)}:${idx}">📋 Copiar</button>
              </div>
              <div class="dir-step-body">${escapeHtml(st.output)}</div>
              <div class="dir-step-acts">
                <button type="button" class="dir-btn-ghost" data-promote="${escapeHtml(run.id)}:${idx}">⭐ Virou Modelo (Volta p/ Pesquisa)</button>
              </div>
            </div>`
            )
            .join('')}
          <div class="dir-step-acts">
            <button type="button" class="dir-btn-ghost" data-approve="${escapeHtml(run.id)}:approved">✅ Aprovar entrega</button>
            <button type="button" class="dir-btn-ghost" data-approve="${escapeHtml(run.id)}:rejected">✏️ Pedir ajuste</button>
          </div>
        </div>
      `);
    }

    feed.innerHTML = blocks.join('');

    feed.querySelectorAll('[data-copy-step]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [runId, idxStr] = btn.dataset.copyStep.split(':');
        const run = runs.find((r) => r.id === runId);
        const txt = run?.steps?.[Number(idxStr)]?.output || '';
        if (txt && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(txt);
          if (typeof root.toast === 'function') root.toast('📋 Entrega copiada!');
        }
      });
    });

    feed.querySelectorAll('[data-approve]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [runId, status] = btn.dataset.approve.split(':');
        const res = await api?.directorApproveRun?.(runId, status);
        if (res?.snapshot) {
          snapshot = res.snapshot;
          renderRuns();
          if (typeof root.toast === 'function') {
            root.toast(status === 'approved' ? '✅ Entrega aprovada!' : '✏️ Marcada para ajuste.');
          }
        }
      });
    });

    feed.querySelectorAll('[data-promote]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [runId, idxStr] = btn.dataset.promote.split(':');
        const res = await api?.directorPromoteTemplate?.({ runId, stepIndex: Number(idxStr) });
        if (res?.ok && res.snapshot) {
          snapshot = res.snapshot;
          renderTemplates();
          renderRuns();
          wheel?.triggerTemplateLoopPulse?.();
          if (typeof root.toast === 'function') {
            root.toast('⭐ Salvo como Template Vencedor! Agora alimenta a Pesquisa automaticamente (e o Obsidian).');
          }
        }
      });
    });
  }

  async function runDirector() {
    if (running) return;
    const input = el('dir-input');
    const req = String(input?.value || '').trim();
    if (!req) return;

    running = true;
    liveStreamSteps = [];
    if (el('dir-send-btn')) el('dir-send-btn').disabled = true;
    if (el('dir-stop-btn')) el('dir-stop-btn').hidden = false;
    setLiveStatus('👑 Diretor planejando a rodada…', true);
    wheel?.setActiveState?.({ phase: 'planning', activeSectorId: 'director', activeSpecialistId: 'director' });
    renderRuns();

    try {
      const model = (typeof S !== 'undefined' && S.model && !String(S.model).includes(':cloud'))
        ? S.model
        : 'qwen3.5:4b';
      const ollamaHost = typeof S !== 'undefined' ? S.ollamaHost : undefined;
      const res = await api?.directorRun?.({
        request: req,
        model,
        ollamaHost,
        forcedSpecialistId: forcedTarget?.type === 'specialist' ? forcedTarget.id : '',
        forcedSectorId: forcedTarget?.type === 'sector' ? forcedTarget.id : ''
      });
      if (res?.ok && res.snapshot) {
        snapshot = res.snapshot;
        if (input) input.value = '';
        setForcedTarget(null);
        setLiveStatus('✅ Rodada pronta · aguardando aprovação humana', false);
      } else {
        setLiveStatus(res?.error || 'Rodada encerrada', false);
        if (typeof root.toast === 'function' && res?.error) root.toast(res.error);
      }
    } finally {
      running = false;
      liveStreamSteps = [];
      wheel?.setActiveState?.({ phase: 'idle', activeSectorId: null, activeSpecialistId: null });
      if (el('dir-send-btn')) el('dir-send-btn').disabled = false;
      if (el('dir-stop-btn')) el('dir-stop-btn').hidden = true;
      renderSectorStrip(null, null);
      renderRuns();
    }
  }

  async function init() {
    if (initialized) return;
    if (!el('as-view-director') || !catalog || !wheelLib) return;
    initialized = true;

    const canvas = el('dir-wheel-canvas');
    wheel = wheelLib.createDirectorWheel3D({
      canvas,
      catalog,
      onSelect: ({ type, id }) => {
        renderInspector(type, id);
      }
    });

    // Controles de câmera & zoom
    document.querySelectorAll('[data-dir-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-dir-cam]').forEach((b) => b.classList.remove('on'));
        btn.classList.add('on');
        wheel?.setPreset?.(btn.dataset.dirCam);
      });
    });
    el('dir-zoom-in')?.addEventListener('click', () => wheel?.zoomBy?.(0.18));
    el('dir-zoom-out')?.addEventListener('click', () => wheel?.zoomBy?.(-0.18));

    // Sub-abas da coluna direita
    document.querySelectorAll('.dir-subtab').forEach((btn) => {
      btn.addEventListener('click', () => switchSubtab(btn.dataset.dirSubtab));
    });

    // Atalhos rápidos de pedido
    document.querySelectorAll('[data-dir-qprompt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = el('dir-input');
        if (input) {
          input.value = btn.dataset.dirQprompt;
          input.focus();
        }
      });
    });

    el('dir-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runDirector();
    });
    el('dir-stop-btn')?.addEventListener('click', () => api?.directorStop?.());

    // Seletor e edição do Núcleo da Empresa
    el('dir-profile-select')?.addEventListener('change', async (e) => {
      const res = await api?.directorSelectProfile?.(e.target.value);
      if (res?.snapshot) {
        snapshot = res.snapshot;
        renderProfiles();
        renderTemplates();
      }
    });

    el('dir-new-profile-btn')?.addEventListener('click', () => {
      switchSubtab('core');
      if (el('dir-core-id')) el('dir-core-id').value = '';
      if (el('dir-core-name')) { el('dir-core-name').value = ''; el('dir-core-name').focus(); }
      if (el('dir-core-site')) el('dir-core-site').value = '';
      if (el('dir-core-voz')) el('dir-core-voz').value = '';
      if (el('dir-core-regras')) el('dir-core-regras').value = '';
      if (el('dir-core-oferta')) el('dir-core-oferta').value = '';
      if (el('dir-core-time')) el('dir-core-time').value = '';
    });

    el('dir-core-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api?.directorSaveProfile?.({
        id: el('dir-core-id')?.value || '',
        name: el('dir-core-name')?.value || '',
        website: el('dir-core-site')?.value || '',
        voz: el('dir-core-voz')?.value || '',
        regras: el('dir-core-regras')?.value || '',
        oferta: el('dir-core-oferta')?.value || '',
        time: el('dir-core-time')?.value || ''
      });
      if (res?.ok && res.snapshot) {
        snapshot = res.snapshot;
        renderProfiles();
        if (typeof root.toast === 'function') root.toast(`🏢 Núcleo de "${snapshot.activeProfile.name}" salvo!`);
      } else if (res?.error && typeof root.toast === 'function') {
        root.toast(res.error);
      }
    });

    // Progresso em tempo real da roda 3D durante execução
    if (api?.onDirectorProgress) {
      api.onDirectorProgress((ev) => {
        if (!ev) return;
        setLiveStatus(ev.label || 'Atuando…', ev.phase !== 'done' && ev.phase !== 'error' && ev.phase !== 'aborted');
        wheel?.setActiveState?.({
          phase: ev.phase || 'idle',
          activeSectorId: ev.activeSectorId || null,
          activeSpecialistId: ev.activeSpecialistId || null
        });
        renderSectorStrip(ev.activeSectorId || null, null);
        if (ev.phase === 'specialist' && ev.activeSpecialistId) {
          renderInspector('specialist', ev.activeSpecialistId);
        }
        if (ev.phase === 'specialist_done' && ev.step) {
          liveStreamSteps.push(ev.step);
          renderRuns();
        }
      });
    }

    renderInspector('director', 'director');

    // Carrega snapshot salvo (Prifma Core + Templates + Histórico)
    if (api?.directorLoad) {
      try {
        snapshot = await api.directorLoad();
        renderProfiles();
        renderTemplates();
        renderRuns();
      } catch (_) {}
    }
  }

  root.RatelDirectorUI = {
    init,
    open: () => init()
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
