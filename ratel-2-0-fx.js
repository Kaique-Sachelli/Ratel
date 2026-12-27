/**
 * Ratel 2.0 — Shell Interativo, Dock Magnético, Preloader, HUD, Borda Elétrica,
 * Botões Shader Fluido, Cards Holográficos 3D & Cursor Campo de Caracteres.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelFX2 = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const HERO_PHRASES = [
    'Converse por voz natural em tempo real…',
    'Gere imagens em 3 etapas na sua GPU…',
    'Prospecte clientes no Google Maps…',
    'Construa sites e apps com Live Preview…',
    'Converta arquivos 100% offline…'
  ];

  const HOLO_CARD_SELECTOR = '.mp-lead-card, .et-forge-model-item, .as-result, .et-meta-box, .gen-card';
  const RETICLE_TARGET_SELECTOR = '.chip, .r2-scene-pill, .r2-hud-toggle, .r2-jarvis-pill, .studio-nav';

  let hudEnabled = true;
  try {
    if (root.localStorage && root.localStorage.getItem('ratel2_hud') === 'off') {
      hudEnabled = false;
    }
  } catch (_) {}

  function getAccentColor() {
    if (typeof document === 'undefined') return '#E8A317';
    const ds = document.documentElement.dataset;
    if (ds.anonymous === 'true') return '#a6adb8';
    if (ds.mode === 'advanced') return '#ff4056';
    return '#E8A317';
  }

  /**
   * 1. Preloader Cinematográfico Poeira Estelar com a Logo Oficial do Ratel
   */
  function runStardustPreloader() {
    if (typeof document === 'undefined') return;
    let pre = document.getElementById('r2-preloader');

    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (pre) pre.remove();
      return;
    }

    let pCanvas = pre?.querySelector('.r2-preloader-canvas');
    let logoBox = pre?.querySelector('.r2-preloader-logo');
    let titleEl = pre?.querySelector('.r2-preloader-title');
    let bar = pre?.querySelector('.r2-preloader-bar');
    let subEl = pre?.querySelector('.r2-preloader-sub');

    if (!pre) {
      pre = document.createElement('div');
      pre.id = 'r2-preloader';
      pre.className = 'r2-preloader';

      pCanvas = document.createElement('canvas');
      pCanvas.className = 'r2-preloader-canvas';

      logoBox = document.createElement('div');
      logoBox.className = 'r2-preloader-logo';
      const existingLogo = document.getElementById('hl') || document.getElementById('lg');
      if (existingLogo && existingLogo.innerHTML.trim()) {
        logoBox.innerHTML = existingLogo.innerHTML;
      } else {
        logoBox.textContent = '🦡';
        logoBox.style.fontSize = '38px';
      }

      titleEl = document.createElement('div');
      titleEl.className = 'r2-preloader-title';

      bar = document.createElement('div');
      bar.className = 'r2-preloader-bar';
      bar.innerHTML = '<i></i>';

      subEl = document.createElement('div');
      subEl.className = 'r2-preloader-sub';
      subEl.textContent = 'Inicializando motor local…';

      pre.append(pCanvas, logoBox, titleEl, bar, subEl);
      document.body.appendChild(pre);
    }

    const barFill = bar?.querySelector('i');
    const versionTag = document.body?.dataset?.version || 'V3.0';
    const finalLabel = `RATEL ${versionTag} · NEURAL ENGINE`;
    const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789◈⚡';
    const phases = [
      'Inicializando motor local…',
      'Carregando palco 3D e shaders…',
      'Sincronizando ferramentas do Ratel…',
      'Pronto'
    ];
    if (titleEl) titleEl.textContent = finalLabel;

    // Poeira estelar convergindo suavemente para a logo (duração perceptível ~2.4s)
    const DURATION_MS = 2350;
    const ctx = pCanvas?.getContext('2d');
    const w = (pCanvas.width = window.innerWidth || 1280);
    const h = (pCanvas.height = window.innerHeight || 720);
    const stars = Array.from({ length: 130 }, () => {
      const a = Math.random() * Math.PI * 2;
      const dist = 140 + Math.random() * Math.max(w, h) * 0.6;
      return {
        x: w / 2 + Math.cos(a) * dist,
        y: h / 2 + Math.sin(a) * dist,
        s: 1 + Math.random() * 2.4,
        speed: 0.018 + Math.random() * 0.022
      };
    });

    let alive = true;
    let start = 0;

    const tick = (now) => {
      if (!alive || !ctx) return;
      if (!start) start = now;
      const prog = Math.min(1, (now - start) / DURATION_MS);
      const eased = 1 - Math.pow(1 - prog, 2.4);

      ctx.clearRect(0, 0, w, h);
      const col = getAccentColor();

      // Halo suave pulsando atrás da logo
      const pulseR = 64 + Math.sin(prog * Math.PI) * 78;
      const grad = ctx.createRadialGradient(w / 2, h / 2 - 26, 8, w / 2, h / 2 - 26, pulseR);
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.globalAlpha = 0.22 * Math.sin(Math.min(1, prog * 1.15) * Math.PI);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2 - 26, pulseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (const st of stars) {
        st.x += (w / 2 - st.x) * st.speed;
        st.y += (h / 2 - 26 - st.y) * st.speed;
        ctx.fillStyle = col;
        ctx.globalAlpha = (1 - prog * 0.45) * 0.78;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Text scramble suave nos primeiros 72% e mantém legível no final
      if (titleEl) {
        const scrambleProg = Math.min(1, prog / 0.72);
        const revealed = Math.floor(scrambleProg * finalLabel.length);
        let scrambled = '';
        for (let i = 0; i < finalLabel.length; i++) {
          if (i < revealed || finalLabel[i] === ' ') scrambled += finalLabel[i];
          else scrambled += glyphs[(i + Math.floor(now / 55)) % glyphs.length];
        }
        titleEl.textContent = scrambled;
      }

      if (barFill) {
        barFill.style.transform = `translateX(${(-100 + eased * 100).toFixed(2)}%)`;
      }

      if (subEl) {
        const phaseIdx = Math.min(phases.length - 1, Math.floor(prog * phases.length));
        subEl.textContent = phases[phaseIdx];
      }

      if (prog < 1) {
        requestAnimationFrame(tick);
      } else {
        alive = false;
        setTimeout(() => {
          pre.classList.add('leaving');
          setTimeout(() => pre.remove(), 680);
        }, 180);
      }
    };

    // Inicia somente após o primeiro frame pintado para o usuário ver 100% da animação
    requestAnimationFrame(() => requestAnimationFrame(tick));
  }

  /**
   * 2. Transição Dupla de Cortina ao alternar Modo Padrão ↔ Modo Dark
   */
  function triggerModeCurtain() {
    if (typeof document === 'undefined') return;
    let curtain = document.getElementById('r2-curtain');
    if (!curtain) {
      curtain = document.createElement('div');
      curtain.id = 'r2-curtain';
      curtain.className = 'r2-curtain';
      curtain.innerHTML =
        '<div class="r2-curtain-half r2-curtain-left"></div>' +
        '<div class="r2-curtain-half r2-curtain-right"></div>';
      document.body.appendChild(curtain);
    }
    curtain.classList.add('closing');
    setTimeout(() => curtain.classList.remove('closing'), 320);
  }

  /**
   * 3. Dock Magnético estilo macOS na base da janela
   */
  function buildMagneticDock() {
    if (typeof document === 'undefined' || document.getElementById('r2-dock')) return;

    const wrap = document.createElement('div');
    wrap.className = 'r2-dock-wrap';
    wrap.innerHTML = `
      <nav class="r2-dock" id="r2-dock" aria-label="Dock de navegação Ratel 2.0">
        <button type="button" class="r2-dock-item" data-r2-dock="drawer" aria-label="Conversas e Projetos">
          <span>💬</span><span class="r2-dock-tip">Conversas (Ctrl+B)</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="new" aria-label="Nova conversa">
          <span>✨</span><span class="r2-dock-tip">Nova conversa</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="voice" aria-label="Conversação Natural">
          <span>🗣️</span><span class="r2-dock-tip">Conversação Natural</span>
        </button>
        <span class="r2-dock-sep" data-advanced-only aria-hidden="true"></span>
        <button type="button" class="r2-dock-item" data-r2-dock="builder" data-advanced-only aria-label="App Builder">
          <span>🎨</span><span class="r2-dock-tip">App Builder Live</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="studio" data-advanced-only aria-label="Central do Agente 3D">
          <span>◈</span><span class="r2-dock-tip">Central do Agente 3D</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="maps" data-advanced-only aria-label="Prospector Google Maps">
          <span>📍</span><span class="r2-dock-tip">Prospector Maps</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="extras" data-advanced-only aria-label="Funções Extras">
          <span>⚡</span><span class="r2-dock-tip">Funções Extras & Vídeo</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="content" data-advanced-only aria-label="Estúdio de Conteúdo IA">
          <span>🎥</span><span class="r2-dock-tip">Estúdio de Conteúdo (Ratel + Gemini)</span>
        </button>
        <span class="r2-dock-sep" aria-hidden="true"></span>
        <button type="button" class="r2-dock-item" data-r2-dock="memory" aria-label="Memórias">
          <span>🧠</span><span class="r2-dock-tip">Memórias</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="anon" data-act="toggleanon" aria-label="Modo Anônimo">
          <span>🕶️</span><span class="r2-dock-tip">Modo Anônimo (Ctrl+Shift+N)</span>
        </button>
        <button type="button" class="r2-dock-item" data-r2-dock="tools" aria-label="Paleta Ctrl+K">
          <span>⌘</span><span class="r2-dock-tip">Ferramentas (Ctrl+K)</span>
        </button>
      </nav>
    `;
    document.body.appendChild(wrap);

    const dock = document.getElementById('r2-dock');
    const items = Array.from(dock.querySelectorAll('.r2-dock-item'));
    const syncDockModeVisibility = () => {
      const isAdv = document.documentElement.dataset.mode === 'advanced';
      dock.querySelectorAll('[data-advanced-only]').forEach((el) => {
        el.hidden = !isAdv;
        if (!isAdv) el.style.transform = '';
      });
    };
    syncDockModeVisibility();
    if (typeof MutationObserver === 'function') {
      new MutationObserver(syncDockModeVisibility).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-mode']
      });
    }

    // Ampliação magnética Gaussiana estilo macOS
    dock.addEventListener('pointermove', (e) => {
      for (const item of items) {
        if (item.hidden || item.offsetParent === null) continue;
        const rect = item.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const dist = Math.abs(e.clientX - centerX);
        const influence = Math.exp(-(dist * dist) / 4800);
        const scale = 1 + influence * 0.42;
        const lift = influence * 10;
        item.style.transform = `translateY(${-lift.toFixed(1)}px) scale(${scale.toFixed(3)})`;
      }
    });

    dock.addEventListener('pointerleave', () => {
      for (const item of items) item.style.transform = '';
    });

    dock.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-r2-dock]');
      if (!btn) return;
      const action = btn.dataset.r2Dock;
      if (action === 'drawer') {
        document.querySelector('[data-act="side"]')?.click();
      } else if (action === 'new') {
        root.RatelAgentStudio?.close?.();
        root.RatelExtraTools?.close?.();
        document.querySelector('[data-act="new"]')?.click();
      } else if (action === 'voice') {
        document.getElementById('nc-open-btn')?.click();
      } else if (action === 'builder') {
        if (document.documentElement.dataset.mode !== 'advanced') return;
        root.RatelAgentStudio?.close?.();
        root.RatelExtraTools?.close?.();
        document.querySelector('[data-act="startbuilder"]')?.click();
      } else if (action === 'studio') {
        if (root.RatelAgentStudio?.openMode) root.RatelAgentStudio.openMode('mission');
        else document.querySelector('[data-studio="open"]')?.click();
      } else if (action === 'maps') {
        document.querySelector('[data-act="openmapsprospector"]')?.click();
      } else if (action === 'extras') {
        if (document.documentElement.dataset.mode !== 'advanced' && typeof root.RatelToggleDark === 'function') {
          root.RatelToggleDark();
        }
        setTimeout(() => root.RatelExtraTools?.open?.('converter'), 40);
      } else if (action === 'content') {
        if (document.documentElement.dataset.mode !== 'advanced' && typeof root.RatelToggleDark === 'function') {
          root.RatelToggleDark();
        }
        setTimeout(() => root.RatelExtraTools?.open?.('content'), 40);
      } else if (action === 'memory') {
        document.querySelector('[data-memory="open"]')?.click();
      } else if (action === 'tools') {
        document.getElementById('productivity-open')?.click();
      }
    });

    // Scrim clicável para fechar a gaveta flutuante de conversas
    const appEl = document.getElementById('app');
    if (appEl && !appEl.querySelector('.r2-drawer-scrim')) {
      const scrim = document.createElement('div');
      scrim.className = 'r2-drawer-scrim';
      scrim.addEventListener('click', () => {
        if (!appEl.classList.contains('closed')) {
          document.querySelector('[data-act="side"]')?.click();
        }
      });
      appEl.prepend(scrim);
    }

    // Faixa superior invisível para arrastar a janela no Electron
    if (!document.querySelector('.r2-window-drag-strip')) {
      const dragStrip = document.createElement('div');
      dragStrip.className = 'r2-window-drag-strip';
      document.body.prepend(dragStrip);
    }
  }

  const PERF_MODES = [
    { id: 'balanced', label: 'Equilibrado', icon: '⚡', tip: 'Modo Equilibrado: visual suave com baixo uso de GPU/RAM' },
    { id: 'turbo', label: 'Turbo', icon: '🚀', tip: 'Modo Turbo: pausa animações pesadas para máxima velocidade da IA' },
    { id: 'high', label: 'Alto', icon: '✨', tip: 'Modo Alto: 60 FPS completos com redução automática durante geração de IA' }
  ];

  function getCurrentPerfMode() {
    return root.RatelScenes2?.getPerfMode?.() || document.documentElement?.dataset?.r2Perf || 'balanced';
  }

  function applyPerfMode(modeId) {
    const valid = PERF_MODES.find((m) => m.id === modeId) || PERF_MODES[0];
    root.RatelScenes2?.setPerfMode?.(valid.id);
    root.RatelCyberFX?.setPerfMode?.(valid.id);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.r2Perf = valid.id;
      const btn = document.getElementById('r2-perf-toggle');
      if (btn) {
        btn.textContent = `${valid.icon} ${valid.label}`;
        btn.title = `${valid.tip} (clique para alternar)`;
        btn.dataset.perf = valid.id;
      }
    }
    return valid.id;
  }

  function cyclePerfMode() {
    const cur = getCurrentPerfMode();
    const idx = PERF_MODES.findIndex((m) => m.id === cur);
    const next = PERF_MODES[(idx + 1) % PERF_MODES.length];
    return applyPerfMode(next.id);
  }

  function snapReticle(target) {
    if (typeof document === 'undefined') return;
    const reticle = document.getElementById('r2-reticle');
    if (!reticle) return;
    if (!target || !hudEnabled || document.documentElement.dataset.cyber === 'true') {
      reticle.classList.remove('on');
      return;
    }
    const r = target.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      reticle.classList.remove('on');
      return;
    }
    reticle.style.width = `${Math.round(r.width + 6)}px`;
    reticle.style.height = `${Math.round(r.height + 6)}px`;
    reticle.style.transform = `translate3d(${Math.round(r.left - 3)}px, ${Math.round(r.top - 3)}px, 0)`;
    reticle.classList.add('on');
  }

  /**
   * 4. Controles de Cenário 3D + Desempenho + HUD na Barra Cápsula Superior
   */
  function enhanceTopCapsule() {
    const topHeader = document.querySelector('#main > header.top');
    if (!topHeader || document.getElementById('r2-scene-pill')) return;

    const scenePill = document.createElement('button');
    scenePill.type = 'button';
    scenePill.id = 'r2-scene-pill';
    scenePill.className = 'r2-scene-pill';
    scenePill.title = 'Trocar cenário 3D/Shader de fundo (5 mundos ao vivo)';
    const curScene = root.RatelScenes2?.getScene?.() || { icon: '🌌', label: 'Vórtice Neural' };
    scenePill.textContent = `${curScene.icon} ${curScene.label}`;
    scenePill.addEventListener('click', () => {
      root.RatelScenes2?.cycleScene?.();
      requestAnimationFrame(() => snapReticle(scenePill));
    });

    const curPerf = PERF_MODES.find((m) => m.id === getCurrentPerfMode()) || PERF_MODES[0];
    const perfBtn = document.createElement('button');
    perfBtn.type = 'button';
    perfBtn.id = 'r2-perf-toggle';
    perfBtn.className = 'r2-hud-toggle r2-perf-toggle';
    perfBtn.dataset.perf = curPerf.id;
    perfBtn.textContent = `${curPerf.icon} ${curPerf.label}`;
    perfBtn.title = `${curPerf.tip} (clique para alternar)`;
    perfBtn.addEventListener('click', () => {
      cyclePerfMode();
      requestAnimationFrame(() => snapReticle(perfBtn));
    });

    const hudBtn = document.createElement('button');
    hudBtn.type = 'button';
    hudBtn.id = 'r2-hud-toggle';
    hudBtn.className = `r2-hud-toggle${hudEnabled ? ' on' : ''}`;
    hudBtn.textContent = hudEnabled ? 'HUD ON' : 'HUD OFF';
    hudBtn.title = 'Ligar/desligar moldura de telemetria HUD técnica';
    hudBtn.addEventListener('click', () => {
      hudEnabled = !hudEnabled;
      document.body.dataset.r2Hud = hudEnabled ? 'on' : 'off';
      hudBtn.classList.toggle('on', hudEnabled);
      hudBtn.textContent = hudEnabled ? 'HUD ON' : 'HUD OFF';
      requestAnimationFrame(() => snapReticle(hudEnabled ? hudBtn : null));
      try {
        if (root.localStorage) root.localStorage.setItem('ratel2_hud', hudEnabled ? 'on' : 'off');
      } catch (_) {}
    });

    const anonBtn = document.getElementById('btn-anon-top');
    if (anonBtn) {
      topHeader.insertBefore(scenePill, anonBtn);
      topHeader.insertBefore(perfBtn, anonBtn);
      topHeader.insertBefore(hudBtn, anonBtn);
    } else {
      topHeader.append(scenePill, perfBtn, hudBtn);
    }
  }

  /**
   * 5. Telemetria HUD Técnica nos 4 Cantos com Odômetro
   */
  function buildHudFrame() {
    if (document.getElementById('r2-hud-frame')) return;
    const hud = document.createElement('div');
    hud.id = 'r2-hud-frame';
    hud.className = 'r2-hud-frame';
    hud.setAttribute('aria-hidden', 'true');
    hud.innerHTML = `
      <span class="r2-hud-corner r2-hud-tl"></span>
      <span class="r2-hud-corner r2-hud-tr"></span>
      <span class="r2-hud-corner r2-hud-bl"></span>
      <span class="r2-hud-corner r2-hud-br"></span>
      <div class="r2-hud-meta r2-hud-meta-bl">
        <span class="r2-hud-rec"><i></i>LIVE</span>
        <span>FPS <span class="r2-odometer" id="r2-hud-fps">60</span></span>
        <span id="r2-hud-scene">VÓRTICE NEURAL</span>
      </div>
      <div class="r2-hud-meta r2-hud-meta-br">
        <span id="r2-hud-model">QWEN3.5:4B</span>
        <span>·</span>
        <span class="r2-odometer" id="r2-hud-tokens">256K TOK</span>
      </div>
    `;
    document.body.appendChild(hud);
    document.body.dataset.r2Hud = hudEnabled ? 'on' : 'off';

    setInterval(() => {
      if (!hudEnabled || document.hidden) return;
      const fpsEl = document.getElementById('r2-hud-fps');
      const scEl = document.getElementById('r2-hud-scene');
      const modEl = document.getElementById('r2-hud-model');
      const tokEl = document.getElementById('r2-hud-tokens');

      if (fpsEl && root.RatelScenes2?.getFps) {
        const f = root.RatelScenes2.getFps();
        fpsEl.textContent = getCurrentPerfMode() === 'turbo' ? 'TURBO' : String(f);
      }
      if (scEl && root.RatelScenes2?.getScene) scEl.textContent = root.RatelScenes2.getScene().label.toUpperCase();
      const mname = document.getElementById('mname')?.textContent?.trim();
      if (modEl && mname) modEl.textContent = mname.toUpperCase().slice(0, 22);
      const tlbl = document.getElementById('tok-lbl')?.textContent?.trim();
      if (tokEl && tlbl) tokEl.textContent = tlbl.toUpperCase();

      // Atualiza indicador ativo do Dock + estado hero/chat
      const mainEl = document.getElementById('main');
      const inChat = Boolean(mainEl && !mainEl.classList.contains('hero'));
      document.body.dataset.inChat = String(inChat);

      const studioOpen = !document.getElementById('agent-studio')?.hidden;
      const mapsOpen = studioOpen && !document.getElementById('as-view-maps')?.hidden;
      const extrasOpen = !document.getElementById('extra-tools')?.hidden;
      const drawerOpen = !document.getElementById('app')?.classList.contains('closed');
      const anonOn = document.documentElement.dataset.anonymous === 'true';

      document.querySelectorAll('#r2-dock .r2-dock-item').forEach((item) => {
        const k = item.dataset.r2Dock;
        const isOn =
          (k === 'drawer' && drawerOpen) ||
          (k === 'studio' && studioOpen && !mapsOpen) ||
          (k === 'maps' && mapsOpen) ||
          (k === 'extras' && extrasOpen) ||
          (k === 'anon' && anonOn);
        item.classList.toggle('active', Boolean(isOn));
      });
    }, 650);
  }

  // Loop único sob demanda para micro-efeitos (Borda Elétrica, Botões Shader, Campo de Caracteres)
  // Fica 100% PARADO (0% CPU) quando nenhum efeito está ativo!
  const microTasks = new Set();
  let microRafId = 0;

  function runMicroLoop(now) {
    microRafId = 0;
    if (document.hidden || microTasks.size === 0) return;
    let keepGoing = false;
    for (const fn of Array.from(microTasks)) {
      try {
        if (fn(now) === true) keepGoing = true;
        else microTasks.delete(fn);
      } catch (_) {
        microTasks.delete(fn);
      }
    }
    if (keepGoing && microTasks.size > 0) {
      microRafId = requestAnimationFrame(runMicroLoop);
    }
  }

  function wakeMicroTask(fn) {
    microTasks.add(fn);
    if (!microRafId && !document.hidden) {
      microRafId = requestAnimationFrame(runMicroLoop);
    }
  }

  /**
   * 6. Borda Elétrica Real em Canvas — Zero Layout Thrashing + Zero shadowBlur em CPU + Sob Demanda
   */
  function attachElectricBorder(hostEl) {
    if (!hostEl || hostEl.querySelector(':scope > .r2-electric-canvas')) return;
    const c = document.createElement('canvas');
    c.className = 'r2-electric-canvas';
    c.setAttribute('aria-hidden', 'true');
    hostEl.prepend(c);

    const ctx = c.getContext('2d');
    let cachedW = 0;
    let cachedH = 0;
    let phase = 0;
    let lastBoltAt = 0;

    const syncSize = () => {
      const nw = hostEl.offsetWidth + 24;
      const nh = hostEl.offsetHeight + 24;
      if (nw > 28 && nh > 28 && (nw !== cachedW || nh !== cachedH)) {
        cachedW = c.width = nw;
        cachedH = c.height = nh;
      }
    };

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(syncSize).observe(hostEl);
    }

    const isHostBusy = () =>
      hostEl.dataset.busy === 'true' ||
      hostEl.dataset.running === 'true' ||
      hostEl.classList.contains('r2-electric-active');

    const stepBolt = (now) => {
      if (getCurrentPerfMode() === 'turbo' || document.documentElement.dataset.cyber === 'true') {
        if (cachedW && cachedH) ctx.clearRect(0, 0, cachedW, cachedH);
        return false;
      }
      if (!isHostBusy()) {
        if (cachedW && cachedH) ctx.clearRect(0, 0, cachedW, cachedH);
        return false;
      }
      const stepMs = getCurrentPerfMode() === 'high' ? 1000 / 45 : 1000 / 30;
      if (lastBoltAt && now - lastBoltAt < stepMs) return true;
      lastBoltAt = now;

      if (!cachedW || !cachedH) syncSize();
      const w = cachedW;
      const h = cachedH;
      if (w < 30 || h < 30) return true;

      ctx.clearRect(0, 0, w, h);
      phase += 0.24;

      const pad = 12;
      const segsH = 22;
      const segsV = 8;

      ctx.beginPath();
      for (let i = 0; i <= segsH; i++) {
        const x = pad + ((w - pad * 2) * i) / segsH;
        const jitter = (Math.sin(i * 2.1 + phase * 3.1) + Math.cos(i * 4.7 - phase * 2.3)) * 2.1;
        if (i === 0) ctx.moveTo(x, pad + jitter);
        else ctx.lineTo(x, pad + jitter);
      }
      for (let i = 1; i <= segsV; i++) {
        const y = pad + ((h - pad * 2) * i) / segsV;
        ctx.lineTo(w - pad + Math.sin(i * 3.3 + phase * 3.8) * 2.1, y);
      }
      for (let i = segsH - 1; i >= 0; i--) {
        const x = pad + ((w - pad * 2) * i) / segsH;
        ctx.lineTo(x, h - pad + Math.cos(i * 2.5 + phase * 2.9) * 2.1);
      }
      for (let i = segsV - 1; i >= 0; i--) {
        const y = pad + ((h - pad * 2) * i) / segsV;
        ctx.lineTo(pad + Math.sin(i * 3.1 - phase * 3.4) * 2.1, y);
      }
      ctx.closePath();

      // Dois traços em camadas substituem shadowBlur (10x mais rápido na CPU!)
      const col = getAccentColor();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 5.2;
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      return true;
    };

    if (typeof MutationObserver === 'function') {
      new MutationObserver(() => {
        if (isHostBusy()) {
          syncSize();
          wakeMicroTask(stepBolt);
        }
      }).observe(hostEl, { attributes: true, attributeFilter: ['data-busy', 'data-running', 'class'] });
    }
    if (isHostBusy()) {
      syncSize();
      wakeMicroTask(stepBolt);
    }
  }

  /**
   * 7. Botão com Shader Fluido — Zero realocação de canvas + Anima somente no Hover (0% CPU parado)
   */
  function attachFluidButtonShader(btn) {
    if (!btn || btn.classList.contains('r2-shader-btn')) return;
    btn.classList.add('r2-shader-btn');
    const c = document.createElement('canvas');
    c.className = 'r2-btn-shader-canvas';
    c.setAttribute('aria-hidden', 'true');
    btn.prepend(c);

    const ctx = c.getContext('2d');
    const offset = Math.random() * 20;
    let cachedW = 96;
    let cachedH = 34;
    let hovered = false;
    let lastBtnAt = 0;

    const syncBtnSize = () => {
      const nw = Math.max(80, Math.round((btn.offsetWidth || 160) * 0.5));
      const nh = Math.max(28, Math.round((btn.offsetHeight || 40) * 0.5));
      if (nw !== cachedW || nh !== cachedH) {
        cachedW = c.width = nw;
        cachedH = c.height = nh;
      }
    };

    const paintOnce = (now) => {
      if (c.width !== cachedW || c.height !== cachedH) {
        c.width = cachedW;
        c.height = cachedH;
      }
      const w = cachedW;
      const h = cachedH;
      const t = now * 0.0024 + offset;
      ctx.clearRect(0, 0, w, h);
      const isAdv = document.documentElement.dataset.mode === 'advanced';
      const c1 = isAdv ? 'rgba(255, 64, 86, 0.85)' : 'rgba(245, 165, 20, 0.85)';
      const c2 = isAdv ? 'rgba(255, 140, 120, 0.7)' : 'rgba(255, 224, 115, 0.75)';
      for (let b = 0; b < 3; b++) {
        const bx = w * (0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t + b * 2.1)));
        const by = h * (0.2 + 0.6 * (0.5 + 0.5 * Math.cos(t * 1.3 + b * 1.7)));
        const r = Math.max(w, h) * (0.45 + b * 0.12);
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
        g.addColorStop(0, b % 2 === 0 ? c2 : c1);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    };

    const stepBtn = (now) => {
      if (!hovered || getCurrentPerfMode() === 'turbo' || btn.offsetParent === null) return false;
      if (lastBtnAt && now - lastBtnAt < 1000 / 35) return true;
      lastBtnAt = now;
      paintOnce(now);
      return true;
    };

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => {
        syncBtnSize();
        paintOnce(performance.now());
      }).observe(btn);
    }

    syncBtnSize();
    paintOnce(performance.now());

    btn.addEventListener('pointerenter', () => {
      hovered = true;
      syncBtnSize();
      if (getCurrentPerfMode() !== 'turbo') wakeMicroTask(stepBtn);
    });
    btn.addEventListener('pointerleave', () => {
      hovered = false;
    });
  }

  /**
   * 8. Cards Holográficos 3D + Cursor com Campo de Caracteres (Sob Demanda) + Mira Seguidora
   */
  function initInteractiveEffects() {
    // Retícula Mira Seguidora
    let reticle = document.getElementById('r2-reticle');
    if (!reticle) {
      reticle = document.createElement('div');
      reticle.id = 'r2-reticle';
      reticle.className = 'r2-reticle';
      reticle.setAttribute('aria-hidden', 'true');
      document.body.appendChild(reticle);
    }

    // Cursor com Campo de Caracteres (Canvas sob demanda — 0% CPU quando parado)
    let charCanvas = document.getElementById('r2-char-canvas');
    if (!charCanvas) {
      charCanvas = document.createElement('canvas');
      charCanvas.id = 'r2-char-canvas';
      charCanvas.className = 'r2-char-canvas';
      charCanvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(charCanvas);
    }
    const cCtx = charCanvas.getContext('2d');
    const sparks = [];
    const symbols = ['·', '+', '◈', '×', '0', '1', '◇'];
    let lastSpawn = 0;
    let lastCharAt = 0;

    const syncCharSize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (charCanvas.width !== w || charCanvas.height !== h) {
        charCanvas.width = w;
        charCanvas.height = h;
      }
    };
    window.addEventListener('resize', syncCharSize, { passive: true });

    const stepChars = (now) => {
      if (!sparks.length || getCurrentPerfMode() === 'turbo' || document.documentElement.dataset.cyber === 'true') {
        if (charCanvas.width && charCanvas.height) cCtx.clearRect(0, 0, charCanvas.width, charCanvas.height);
        sparks.length = 0;
        return false;
      }
      if (lastCharAt && now - lastCharAt < 1000 / 45) return true;
      lastCharAt = now;
      syncCharSize();
      cCtx.clearRect(0, 0, charCanvas.width, charCanvas.height);
      const col = getAccentColor();
      cCtx.font = '600 10px Consolas, monospace';
      cCtx.fillStyle = col;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= 0.04;
        sp.y -= 0.45;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        cCtx.globalAlpha = sp.life * 0.42;
        cCtx.fillText(sp.ch, sp.x, sp.y);
      }
      cCtx.globalAlpha = 1;
      return sparks.length > 0;
    };

    document.addEventListener(
      'pointermove',
      (e) => {
        if (document.documentElement.dataset.cyber === 'true') {
          snapReticle(null);
          return;
        }
        const isTurbo = getCurrentPerfMode() === 'turbo';

        if (!isTurbo) {
          // Campo de caracteres apenas na tela inicial limpa
          const mainEl = document.getElementById('main');
          const onHeroStage = mainEl && mainEl.classList.contains('hero') && !mainEl.hidden;
          if (onHeroStage && Date.now() - lastSpawn > 65 && !e.target.closest('button, input, textarea, aside')) {
            lastSpawn = Date.now();
            sparks.push({
              x: e.clientX + (Math.random() - 0.5) * 28,
              y: e.clientY + (Math.random() - 0.5) * 28,
              ch: symbols[Math.floor(Math.random() * symbols.length)],
              life: 1
            });
            if (sparks.length > 20) sparks.shift();
            wakeMicroTask(stepChars);
          }

          // Inclinação 3D Holográfica nos Cards
          const card = e.target && e.target.closest ? e.target.closest(HOLO_CARD_SELECTOR) : null;
          if (card) {
            card.classList.add('r2-holo-card');
            const r = card.getBoundingClientRect();
            const nx = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
            const ny = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
            card.style.transform = `perspective(900px) rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 5).toFixed(2)}deg) translateY(-2px)`;
            card.style.setProperty('--holo-angle', `${Math.round(115 + nx * 70)}deg`);
          }
        }

        // Mira Seguidora sempre conclui o encaixe suavemente (inclusive no modo Turbo)
        const target = e.target && e.target.closest ? e.target.closest(RETICLE_TARGET_SELECTOR) : null;
        snapReticle(target);
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerout',
      (e) => {
        const card = e.target && e.target.closest ? e.target.closest(HOLO_CARD_SELECTOR) : null;
        if (card && (!e.relatedTarget || !card.contains(e.relatedTarget))) {
          card.style.transform = '';
        }
      },
      { passive: true }
    );
  }

  /**
   * 9. Subtítulo Rotativo Cinematográfico no Hero
   */
  function initHeroPhraseRotator() {
    const hh = document.querySelector('#main .hh');
    if (!hh || document.getElementById('r2-hero-rotator')) return;
    const pill = document.createElement('div');
    pill.id = 'r2-hero-rotator';
    pill.className = 'r2-hero-rotator';
    pill.innerHTML = '<span>⚡</span><strong id="r2-hero-phrase"></strong>';
    hh.appendChild(pill);

    const phraseEl = document.getElementById('r2-hero-phrase');
    let idx = 0;
    phraseEl.textContent = HERO_PHRASES[0];
    setInterval(() => {
      if (document.hidden) return;
      phraseEl.classList.add('fading');
      setTimeout(() => {
        idx = (idx + 1) % HERO_PHRASES.length;
        phraseEl.textContent = HERO_PHRASES[idx];
        phraseEl.classList.remove('fading');
      }, 240);
    }, 3400);
  }

  /**
   * 10. Divisória Arrastável (Split-Pane Resizer) entre o Chat e o App Builder Live Preview
   */
  function initBuilderResizer() {
    const appEl = document.getElementById('app');
    const builderPanel = document.getElementById('builder-panel');
    if (!appEl || !builderPanel || document.getElementById('r2-builder-resizer')) return;

    const handle = document.createElement('div');
    handle.id = 'r2-builder-resizer';
    handle.className = 'r2-builder-resizer';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', 'Arraste para ajustar o tamanho do Chat e do Live Preview');
    handle.title = 'Arraste para redimensionar · Duplo clique para dividir 50% / 50%';
    appEl.insertBefore(handle, builderPanel);

    const applySplit = (pct) => {
      const clamped = Math.max(26, Math.min(74, Number(pct) || 46));
      appEl.style.setProperty('--r2-split-left', `${clamped.toFixed(1)}%`);
      try {
        if (root.localStorage) root.localStorage.setItem('ratel2_split_left', clamped.toFixed(1));
      } catch (_) {}
    };

    try {
      const saved = root.localStorage && Number(root.localStorage.getItem('ratel2_split_left'));
      if (saved && saved >= 26 && saved <= 74) {
        appEl.style.setProperty('--r2-split-left', `${saved.toFixed(1)}%`);
      }
    } catch (_) {}

    let dragging = false;

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      handle.classList.add('dragging');
      document.body.classList.add('r2-resizing-builder');
      handle.setPointerCapture?.(e.pointerId);
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = appEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      applySplit(pct);
    });

    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      handle.classList.remove('dragging');
      document.body.classList.remove('r2-resizing-builder');
    };
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);

    handle.addEventListener('dblclick', () => {
      applySplit(50);
    });
  }

  function init() {
    if (typeof document === 'undefined') return;
    document.body.dataset.ratel2 = 'true';

    // Inicia com a gaveta flutuante recolhida para revelar o palco espacial 3D limpo
    const appEl = document.getElementById('app');
    if (appEl && !appEl.classList.contains('closed')) {
      appEl.classList.add('closed');
    }

    root.RatelScenes2?.init?.();
    runStardustPreloader();
    buildMagneticDock();
    enhanceTopCapsule();
    buildHudFrame();
    initHeroPhraseRotator();
    initInteractiveEffects();
    initBuilderResizer();

    // Borda Elétrica no Composer e no Prospector Google Maps
    const comp = document.querySelector('.comp');
    if (comp) attachElectricBorder(comp);
    const mpBanner = document.getElementById('mp-progress-banner');
    if (mpBanner) attachElectricBorder(mpBanner);

    // Botões com Shader Fluido nos CTAs principais
    document.querySelectorAll('.new, #mp-start-btn, #et-vid-generate-btn, #as-start').forEach((btn) => {
      attachFluidButtonShader(btn);
    });

    // Conecta cortina cinematográfica apenas quando não houver RatelModeTransition (Tambores) ativo
    const origToggleDark = root.RatelToggleDark;
    if (typeof origToggleDark === 'function' && !origToggleDark._r2Wrapped) {
      const wrapped = function (...args) {
        if (!root.RatelModeTransition) triggerModeCurtain();
        return origToggleDark.apply(this, args);
      };
      wrapped._r2Wrapped = true;
      root.RatelToggleDark = wrapped;
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      init();
    }
  }

  return {
    HERO_PHRASES,
    PERF_MODES,
    init,
    applyPerfMode,
    cyclePerfMode,
    getCurrentPerfMode,
    triggerModeCurtain,
    attachElectricBorder,
    attachFluidButtonShader
  };
});
