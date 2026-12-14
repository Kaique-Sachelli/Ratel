/**
 * Ratel 2.0 — Engine de 5 Cenários 3D & Shaders ao Vivo
 *
 * Cenários selecionáveis em 1 clique:
 * 1. 'neural'    — 🌌 Vórtice Neural (filamentos luminosos sinápticos reativos ao mouse)
 * 2. 'eclipse'   — 🌑 Eclipse Iridescente (corona cósmica + anel de partículas atrás da logo)
 * 3. 'prism'     — 💎 Prisma de Vidro 3D (feixe de luz branca refratado em espectro arco-íris)
 * 4. 'wireframe' — 🎛️ Visor Wireframe 3D (anéis 3D concêntricos em profundidade Z + régua técnica)
 * 5. 'orbs'      — 🫧 Grade Deformada 3D & Orbes de Vidro (superfície 3D ondulante no cursor)
 *
 * Otimização GPU: pausa automaticamente quando a janela está oculta/minimizada ou quando
 * a Conversação Natural está em tela cheia.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelScenes2 = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const SCENES = [
    { id: 'neural', icon: '🌌', label: 'Vórtice Neural' },
    { id: 'eclipse', icon: '🌑', label: 'Eclipse' },
    { id: 'prism', icon: '💎', label: 'Prisma 3D' },
    { id: 'wireframe', icon: '🎛️', label: 'Visor 3D' },
    { id: 'orbs', icon: '🫧', label: 'Grade & Orbes' }
  ];

  let currentScene = 'neural';
  try {
    const saved = root.localStorage && root.localStorage.getItem('ratel2_scene');
    if (saved && SCENES.some((s) => s.id === saved)) currentScene = saved;
  } catch (_) {}

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let mx = 0.5;
  let my = 0.42;
  let targetMx = 0.5;
  let targetMy = 0.42;
  let t0 = Date.now();
  let lastFrameAt = 0;
  let fpsEstimate = 60;
  let aiBusy = false;
  let perfMode = 'balanced'; // 'high' | 'balanced' | 'turbo'
  let turboStaticDrawn = false;
  const spriteCache = new Map();

  try {
    const savedPerf = root.localStorage && root.localStorage.getItem('ratel2_perf');
    if (savedPerf && ['high', 'balanced', 'turbo'].includes(savedPerf)) perfMode = savedPerf;
  } catch (_) {}

  // Pré-renderiza sprite de brilho radial 1 única vez por cor (elimina 2.520 createRadialGradient/seg)
  function getGlowSprite(rgb, alpha) {
    if (typeof document === 'undefined') return null;
    const key = `${rgb[0]},${rgb[1]},${rgb[2]},${alpha}`;
    let sp = spriteCache.get(key);
    if (sp) return sp;
    const sz = 32;
    sp = document.createElement('canvas');
    sp.width = sz;
    sp.height = sz;
    const sctx = sp.getContext('2d');
    const g = sctx.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2);
    g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`);
    g.addColorStop(0.45, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(alpha * 0.42).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, sz, sz);
    if (spriteCache.size > 24) spriteCache.clear();
    spriteCache.set(key, sp);
    return sp;
  }

  // Partículas pré-alocadas (zero GC durante renderização)
  const PARTICLES = Array.from({ length: 110 }, (_, i) => ({
    angle: (i / 110) * Math.PI * 2,
    radius: 0.16 + ((i * 37) % 100) * 0.0045,
    speed: (0.14 + ((i * 19) % 30) * 0.012) * (i % 2 === 0 ? 1 : -1),
    size: 1.1 + (i % 4) * 0.55,
    phase: i * 0.71
  }));

  const GLASS_ORBS = Array.from({ length: 7 }, (_, i) => ({
    x: 0.15 + ((i * 0.14) % 0.75),
    y: 0.18 + ((i * 0.23) % 0.64),
    r: 36 + (i % 4) * 20,
    vx: 0.018 + (i % 3) * 0.008,
    vy: 0.015 + ((i + 1) % 3) * 0.007,
    phase: i * 1.3
  }));

  function getPalette() {
    if (typeof document === 'undefined') {
      return { primary: [232, 163, 23], secondary: [120, 175, 255], light: false };
    }
    const ds = document.documentElement.dataset;
    const isLight = ds.theme === 'light' && ds.mode !== 'advanced';
    if (ds.anonymous === 'true') {
      return { primary: [165, 172, 184], secondary: [110, 116, 128], light: false };
    }
    if (ds.mode === 'advanced') {
      return { primary: [255, 64, 86], secondary: [138, 66, 255], light: false };
    }
    return { primary: [232, 163, 23], secondary: [68, 138, 255], light: isLight };
  }

  function rgba(rgb, a) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
  }

  function drawNeuralVortex(w, h, t, pal) {
    const cx = w * (0.5 + (mx - 0.5) * 0.16);
    const cy = h * (0.42 + (my - 0.5) * 0.14);
    const maxR = Math.min(w, h) * 0.58;

    // Filamentos sinápticos em espiral ondulante
    ctx.save();
    ctx.globalCompositeOperation = pal.light ? 'source-over' : 'lighter';
    for (let strand = 0; strand < 14; strand++) {
      const baseAngle = (strand / 14) * Math.PI * 2 + t * 0.14;
      const isPrimary = strand % 2 === 0;
      ctx.beginPath();
      for (let step = 0; step <= 48; step++) {
        const u = step / 48;
        const spiralR = u * maxR * (0.82 + 0.18 * Math.sin(t * 0.7 + strand));
        const wave = Math.sin(u * 7.0 - t * 1.4 + strand * 0.8) * (18 + u * 28);
        const ang = baseAngle + u * 2.15 + Math.sin(t * 0.4 + u * 3) * 0.25;
        const px = cx + Math.cos(ang) * spiralR + Math.cos(ang + 1.57) * wave;
        const py = cy + Math.sin(ang) * spiralR + Math.sin(ang + 1.57) * wave;
        if (step === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = rgba(isPrimary ? pal.primary : pal.secondary, pal.light ? 0.14 : 0.22);
      ctx.lineWidth = isPrimary ? 1.8 : 1.3;
      ctx.stroke();
    }

    // Nós pulsantes ao longo do vórtice (usando sprite offscreen em vez de 42 createRadialGradient/frame)
    const alphaNode = pal.light ? 0.35 : 0.75;
    const spPrimary = getGlowSprite(pal.primary, alphaNode);
    const spSecondary = getGlowSprite(pal.secondary, alphaNode);
    for (let i = 0; i < 42; i++) {
      const p = PARTICLES[i];
      const ang = p.angle + t * p.speed * 0.9;
      const rr = p.radius * Math.min(w, h) * (0.85 + 0.15 * Math.sin(t + p.phase));
      const x = cx + Math.cos(ang) * rr;
      const y = cy + Math.sin(ang) * rr;
      const rad = p.size * 5;
      const sp = i % 2 === 0 ? spPrimary : spSecondary;
      if (sp) {
        ctx.drawImage(sp, x - rad, y - rad, rad * 2, rad * 2);
      }
    }
    ctx.restore();
  }

  function drawEclipseScene(w, h, t, pal) {
    const cx = w * 0.5 + (mx - 0.5) * 28;
    const cy = h * 0.36 + (my - 0.5) * 22;
    const ringR = Math.min(w, h) * 0.24;

    ctx.save();
    ctx.globalCompositeOperation = pal.light ? 'source-over' : 'lighter';
    // Anéis sutis orbitais
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy,
        ringR * (1.1 + k * 0.24),
        ringR * (0.52 + k * 0.16),
        t * (0.12 - k * 0.04) + k * 0.6,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = rgba(k === 0 ? pal.primary : pal.secondary, pal.light ? 0.14 : 0.2);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Poeira de partículas em órbita ao redor do eclipse
    for (const p of PARTICLES) {
      const ang = p.angle + t * p.speed * 0.65;
      const r = ringR * (0.88 + p.radius * 2.1);
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r * 0.68;
      ctx.fillStyle = rgba(p.phase % 2 > 1 ? pal.primary : pal.secondary, pal.light ? 0.25 : 0.45);
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPrismScene(w, h, t, pal) {
    const cx = w * 0.5;
    const cy = h * 0.38;
    const size = Math.min(w, h) * 0.22;

    // Vértices do prisma equilátero 3D com leve inclinação pelo cursor
    const tilt = (mx - 0.5) * 0.16;
    const pts = [0, 1, 2].map((i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3 + tilt;
      return { x: cx + Math.cos(a) * size, y: cy + Math.sin(a) * size };
    });

    ctx.save();
    ctx.globalCompositeOperation = pal.light ? 'source-over' : 'lighter';

    // Raio de luz branca incidente da direita apontando para o prisma
    const srcX = w * 0.98;
    const srcY = h * (0.24 + (my - 0.5) * 0.36);
    const hitX = cx + size * 0.36;
    const hitY = cy - size * 0.05;

    const beamGrad = ctx.createLinearGradient(srcX, srcY, hitX, hitY);
    beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
    beamGrad.addColorStop(0.6, pal.light ? 'rgba(180,150,90,0.45)' : 'rgba(255,255,255,0.75)');
    beamGrad.addColorStop(1, '#ffffff');
    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(srcX, srcY);
    ctx.lineTo(hitX, hitY);
    ctx.stroke();

    // Leque de dispersão arco-íris saindo pela face esquerda do prisma
    const spectrum = [
      [255, 64, 86],
      [255, 148, 38],
      [250, 218, 56],
      [64, 224, 148],
      [56, 189, 248],
      [139, 92, 246]
    ];
    const exitX = cx - size * 0.38;
    const exitY = cy + size * 0.05;
    const baseOutAngle = Math.PI + (0.5 - my) * 0.35 + Math.sin(t * 0.8) * 0.03;

    spectrum.forEach((rgb, idx) => {
      const spread = (idx - 2.5) * 0.065;
      const a1 = baseOutAngle + spread - 0.04;
      const a2 = baseOutAngle + spread + 0.04;
      const len = Math.max(w, h) * 0.72;
      const grad = ctx.createLinearGradient(exitX, exitY, exitX + Math.cos(baseOutAngle + spread) * len, exitY + Math.sin(baseOutAngle + spread) * len);
      grad.addColorStop(0, rgba(rgb, pal.light ? 0.32 : 0.42));
      grad.addColorStop(0.5, rgba(rgb, pal.light ? 0.14 : 0.18));
      grad.addColorStop(1, rgba(rgb, 0));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(hitX, hitY);
      ctx.lineTo(exitX + Math.cos(a1) * len, exitY + Math.sin(a1) * len);
      ctx.lineTo(exitX + Math.cos(a2) * len, exitY + Math.sin(a2) * len);
      ctx.closePath();
      ctx.fill();
    });

    // Corpo translúcido do Prisma de Vidro
    ctx.globalCompositeOperation = 'source-over';
    const glassGrad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[2].x, pts[2].y);
    glassGrad.addColorStop(0, pal.light ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.12)');
    glassGrad.addColorStop(1, pal.light ? 'rgba(200,210,225,0.2)' : 'rgba(255,255,255,0.03)');
    ctx.fillStyle = glassGrad;
    ctx.strokeStyle = pal.light ? 'rgba(30,25,20,0.28)' : 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Aresta interna 3D refrativa
    ctx.strokeStyle = pal.light ? 'rgba(30,25,20,0.14)' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(cx, cy + size * 0.12);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.moveTo(cx, cy + size * 0.12);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.stroke();
    ctx.restore();
  }

  function drawWireframeVisorScene(w, h, t, pal) {
    const cx = w * 0.5;
    const cy = h * 0.42;
    const tiltX = (mx - 0.5) * 85;
    const tiltY = (my - 0.5) * 65;

    ctx.save();
    // Anéis wireframe 3D concêntricos em profundidade Z (Hero Visor Wireframe)
    for (let i = 0; i < 9; i++) {
      const depth = (i - 4) / 4;
      const r = Math.min(w, h) * (0.14 + i * 0.042);
      const ox = cx + tiltX * depth;
      const oy = cy + tiltY * depth;
      const squash = 0.66 + Math.sin(t * 0.55 + i * 0.35) * 0.08;

      ctx.beginPath();
      ctx.ellipse(ox, oy, r, r * squash, t * 0.12 * (i % 2 === 0 ? 1 : -1), 0, Math.PI * 2);
      ctx.strokeStyle = rgba(i % 3 === 0 ? pal.primary : pal.secondary, pal.light ? 0.16 : 0.22);
      ctx.lineWidth = i === 4 ? 1.8 : 1.0;
      if (i % 2 === 1) ctx.setLineDash([5, 8]);
      else ctx.setLineDash([]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Régua focal horizontal discreta na parte inferior (1 único stroke em lote)
    const rulerY = h - 76;
    ctx.strokeStyle = rgba(pal.primary, pal.light ? 0.2 : 0.24);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = w * 0.18; x <= w * 0.82; x += 18) {
      const major = Math.round(x) % 90 === 0;
      ctx.moveTo(x, rulerY);
      ctx.lineTo(x, rulerY - (major ? 10 : 5));
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawDeformedGridAndOrbs(w, h, t, pal) {
    const cols = 20;
    const rows = 12;
    const cellW = w / (cols - 1);
    const cellH = h / (rows - 1);
    const mousePxX = mx * w;
    const mousePxY = my * h;

    ctx.save();
    // Calcula cada ponto da malha 1 única vez (50% menos matemática) e desenha em 1 único stroke
    const gridX = new Float32Array(cols * rows);
    const gridY = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const by = r * cellH;
      const cosR = Math.cos(r * 0.45 + t * 0.9);
      for (let c = 0; c < cols; c++) {
        const bx = c * cellW;
        const dx = bx - mousePxX;
        const dy = by - mousePxY;
        const d2 = dx * dx + dy * dy;
        const lift = d2 < 240000 ? Math.exp(-d2 / 48000) * 26 : 0;
        const wave = Math.sin(c * 0.45 + t * 1.1) * cosR * 6;
        const idx = r * cols + c;
        gridX[idx] = bx + (lift > 0.1 ? (dx / (Math.sqrt(d2) + 40)) * lift * 0.35 : 0);
        gridY[idx] = by - lift + wave;
      }
    }

    ctx.strokeStyle = rgba(pal.primary, pal.light ? 0.11 : 0.14);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      const rowOff = r * cols;
      ctx.moveTo(gridX[rowOff], gridY[rowOff]);
      for (let c = 1; c < cols; c++) ctx.lineTo(gridX[rowOff + c], gridY[rowOff + c]);
    }
    for (let c = 0; c < cols; c++) {
      ctx.moveTo(gridX[c], gridY[c]);
      for (let r = 1; r < rows; r++) ctx.lineTo(gridX[r * cols + c], gridY[r * cols + c]);
    }
    ctx.stroke();

    // Orbes de Vidro flutuantes (usando sprite cacheado em vez de createRadialGradient por frame)
    const orbSprite = getGlowSprite(pal.primary, pal.light ? 0.28 : 0.24);
    for (const orb of GLASS_ORBS) {
      const ox = (orb.x + Math.sin(t * orb.vx * 12 + orb.phase) * 0.05) * w;
      const oy = (orb.y + Math.cos(t * orb.vy * 12 + orb.phase) * 0.05) * h;
      if (orbSprite) ctx.drawImage(orbSprite, ox - orb.r, oy - orb.r, orb.r * 2, orb.r * 2);
      ctx.beginPath();
      ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
      ctx.strokeStyle = pal.light ? 'rgba(20,17,15,0.12)' : 'rgba(255,255,255,0.16)';
      ctx.stroke();
    }
    ctx.restore();
  }

  const TARGET_FPS = 60;
  const FRAME_TOLERANCE = 0.8;

  function isStageCovered() {
    if (typeof document === 'undefined') return false;
    if (document.hidden) return true;
    const ds = document.documentElement.dataset;
    if (ds.cyber === 'true') return true;
    if (root.RatelNaturalConversation?.isActive?.()) return true;
    if (root.RatelCyberTransition?.active || root.RatelModeTransition?.active) return true;
    const studio = document.getElementById('agent-studio');
    if (studio && !studio.hidden) return true;
    const extras = document.getElementById('extra-tools');
    if (extras && !extras.hidden) return true;
    return false;
  }

  function getEffectiveTargetFps() {
    if (perfMode === 'turbo') return 0;
    const isBusy = aiBusy || (typeof document !== 'undefined' && document.documentElement.dataset.aiBusy === 'true');
    if (isBusy) return 22; // Auto-Throttle: libera a RTX 2050 para gerar tokens mais rápido
    const inChat = typeof document !== 'undefined' && document.body.dataset.inChat === 'true';
    if (perfMode === 'balanced') return inChat ? 24 : 36;
    return inChat ? 36 : TARGET_FPS;
  }

  function renderFrame(now) {
    rafId = requestAnimationFrame(renderFrame);
    if (isStageCovered()) {
      lastFrameAt = 0;
      return;
    }

    const effFps = getEffectiveTargetFps();
    if (effFps <= 0) {
      if (!turboStaticDrawn && canvas && ctx) {
        turboStaticDrawn = true;
        const w = window.innerWidth;
        const h = window.innerHeight;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const pal = getPalette();
        if (currentScene === 'neural') drawNeuralVortex(w, h, 0, pal);
        else if (currentScene === 'eclipse') drawEclipseScene(w, h, 0, pal);
        else if (currentScene === 'prism') drawPrismScene(w, h, 0, pal);
        else if (currentScene === 'wireframe') drawWireframeVisorScene(w, h, 0, pal);
        else drawDeformedGridAndOrbs(w, h, 0, pal);
      }
      lastFrameAt = 0;
      return;
    }
    turboStaticDrawn = false;

    const frameInterval = 1000 / effFps;
    if (lastFrameAt > 0) {
      const elapsed = now - lastFrameAt;
      if (elapsed < frameInterval - FRAME_TOLERANCE) return;
      const instantFps = Math.min(TARGET_FPS, 1000 / Math.max(1000 / TARGET_FPS, elapsed));
      fpsEstimate = fpsEstimate * 0.85 + instantFps * 0.15;
      lastFrameAt = elapsed > frameInterval * 3 ? now : lastFrameAt + frameInterval;
    } else {
      lastFrameAt = now;
    }

    if (!canvas || !ctx) return;
    // DPR = 1.0 no palco ambiente corta fill-rate da GPU em 2.25x sem perda visual
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    mx += (targetMx - mx) * 0.07;
    my += (targetMy - my) * 0.07;
    const t = (Date.now() - t0) * 0.001;
    const pal = getPalette();

    if (currentScene === 'neural') drawNeuralVortex(w, h, t, pal);
    else if (currentScene === 'eclipse') drawEclipseScene(w, h, t, pal);
    else if (currentScene === 'prism') drawPrismScene(w, h, t, pal);
    else if (currentScene === 'wireframe') drawWireframeVisorScene(w, h, t, pal);
    else drawDeformedGridAndOrbs(w, h, t, pal);
  }

  function setPerfMode(mode) {
    if (!['high', 'balanced', 'turbo'].includes(mode)) return perfMode;
    perfMode = mode;
    turboStaticDrawn = false;
    lastFrameAt = 0;
    try {
      if (root.localStorage) root.localStorage.setItem('ratel2_perf', perfMode);
    } catch (_) {}
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.r2Perf = perfMode;
    }
    return perfMode;
  }

  function setAiBusy(busy) {
    aiBusy = Boolean(busy);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.aiBusy = aiBusy ? 'true' : 'false';
    }
  }

  function setScene(sceneId) {
    const found = SCENES.find((s) => s.id === sceneId);
    if (!found) return currentScene;
    currentScene = found.id;
    turboStaticDrawn = false;
    try {
      if (root.localStorage) root.localStorage.setItem('ratel2_scene', currentScene);
    } catch (_) {}
    if (typeof document !== 'undefined') {
      document.body.dataset.r2Scene = currentScene;
      const pill = document.getElementById('r2-scene-pill');
      if (pill) pill.textContent = `${found.icon} ${found.label}`;
    }
    return currentScene;
  }

  function cycleScene() {
    const idx = SCENES.findIndex((s) => s.id === currentScene);
    const next = SCENES[(idx + 1) % SCENES.length];
    return setScene(next.id);
  }

  function init() {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.r2Perf = perfMode;
    if (!document.getElementById('r2-stage-canvas')) {
      canvas = document.createElement('canvas');
      canvas.id = 'r2-stage-canvas';
      canvas.className = 'r2-stage-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.prepend(canvas);
    } else {
      canvas = document.getElementById('r2-stage-canvas');
    }
    ctx = canvas.getContext('2d');
    setScene(currentScene);

    window.addEventListener(
      'pointermove',
      (e) => {
        targetMx = e.clientX / Math.max(1, window.innerWidth);
        targetMy = e.clientY / Math.max(1, window.innerHeight);
      },
      { passive: true }
    );

    window.addEventListener(
      'resize',
      () => {
        turboStaticDrawn = false;
      },
      { passive: true }
    );

    if (!rafId) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  return {
    SCENES,
    TARGET_FPS,
    init,
    setScene,
    cycleScene,
    setPerfMode,
    getPerfMode: () => perfMode,
    setAiBusy,
    isStageCovered,
    getScene: () => SCENES.find((s) => s.id === currentScene) || SCENES[0],
    getFps: () => (perfMode === 'turbo' ? 0 : Math.min(TARGET_FPS, Math.max(15, Math.round(fpsEstimate))))
  };
});
