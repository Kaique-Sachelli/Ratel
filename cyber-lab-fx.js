/**
 * Ratel · Cyber Lab 2.0 — Motor Visual Exclusivo (60 FPS)
 * Inspirado em componentes inéditos do ArsenalPages:
 *  - Fundo Placa de Circuito + Hexágonos Brilhantes com Spotlight
 *  - Fundo Grade Deformada 3D + Perspectiva Cyber
 *  - Varredura Radar + Chuva de Código Hex/Binária
 *  - Hipercubo de Pontos 4D + Núcleo Orbital Verde (Hero & Sidebar)
 *  - Cards Holofote em Grade + Camada de Pixels no Hover
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RatelCyberFX = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const FRAME_INTERVAL = 1000 / 60;
  const SCENES = [
    { id: 'circuit', name: 'Circuitos Hex', icon: '⬢' },
    { id: 'grid3d', name: 'Grade 3D', icon: '❖' },
    { id: 'radar', name: 'Radar Matrix', icon: '◎' }
  ];

  // Vértices (16) e arestas (32) de um Hipercubo 4D (Tesseract)
  const TESSERACT_VERTS = [];
  for (let i = 0; i < 16; i++) {
    TESSERACT_VERTS.push([
      (i & 1) ? 1 : -1,
      (i & 2) ? 1 : -1,
      (i & 4) ? 1 : -1,
      (i & 8) ? 1 : -1
    ]);
  }
  const TESSERACT_EDGES = [];
  for (let i = 0; i < 16; i++) {
    for (let j = i + 1; j < 16; j++) {
      const diff = i ^ j;
      if (diff && (diff & (diff - 1)) === 0) {
        TESSERACT_EDGES.push([i, j]);
      }
    }
  }

  let currentSceneIdx = 0;
  try {
    const saved = root?.localStorage?.getItem('ratel_cyber_scene');
    const idx = SCENES.findIndex((s) => s.id === saved);
    if (idx >= 0) currentSceneIdx = idx;
  } catch (_) {}

  let running = false;
  let busyMode = false;
  let rafId = 0;
  let lastDraw = 0;
  let fpsCount = 0;
  let fpsLastTs = 0;
  let liveFps = 60;

  let pointer = { x: 0.5, y: 0.45, px: 640, py: 360, active: false };
  let bgCanvas = null;
  let bgCtx = null;
  let bgW = 1280;
  let bgH = 720;

  let traces = [];
  let hexCenters = [];
  let hexCacheCanvas = null;
  let matrixCols = [];
  let radarBlips = [];

  function buildSceneGeometry(w, h) {
    bgW = w;
    bgH = h;

    // 1) Malha de hexágonos (pré-renderizada em offscreen cache para cravar 60 FPS)
    hexCenters = [];
    const r = 36;
    const dx = r * 1.732;
    const dy = r * 1.5;
    for (let row = -1; row <= Math.ceil(h / dy) + 1; row++) {
      for (let col = -1; col <= Math.ceil(w / dx) + 1; col++) {
        hexCenters.push({
          x: col * dx + (row % 2 ? dx * 0.5 : 0),
          y: row * dy,
          r: r - 2,
          phase: (row * 0.5 + col * 0.7) % (Math.PI * 2)
        });
      }
    }

    if (typeof document !== 'undefined') {
      hexCacheCanvas = document.createElement('canvas');
      hexCacheCanvas.width = w;
      hexCacheCanvas.height = h;
      const hctx = hexCacheCanvas.getContext('2d');
      if (hctx) {
        const grad = hctx.createRadialGradient(w * 0.16, h * 0.14, 20, w * 0.2, h * 0.2, w * 0.65);
        grad.addColorStop(0, 'rgba(124, 58, 237, 0.16)');
        grad.addColorStop(0.55, 'rgba(10, 7, 22, 0.96)');
        grad.addColorStop(1, '#05040b');
        hctx.fillStyle = grad;
        hctx.fillRect(0, 0, w, h);

        const greenGlow = hctx.createRadialGradient(w * 0.86, h * 0.84, 20, w * 0.82, h * 0.82, w * 0.52);
        greenGlow.addColorStop(0, 'rgba(34, 197, 94, 0.12)');
        greenGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        hctx.fillStyle = greenGlow;
        hctx.fillRect(0, 0, w, h);

        hctx.beginPath();
        for (let i = 0; i < hexCenters.length; i++) {
          const hex = hexCenters[i];
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k - Math.PI / 6;
            const px = hex.x + Math.cos(a) * hex.r;
            const py = hex.y + Math.sin(a) * hex.r;
            if (k === 0) hctx.moveTo(px, py);
            else hctx.lineTo(px, py);
          }
          hctx.closePath();
        }
        hctx.strokeStyle = 'rgba(168, 85, 247, 0.055)';
        hctx.lineWidth = 1;
        hctx.stroke();
      }
    }

    // 2) Trilhas de Placa de Circuito (ortogonais + 45 graus com pulsos de energia)
    traces = [];
    const traceCount = Math.max(18, Math.min(34, Math.floor((w * h) / 36000)));
    for (let i = 0; i < traceCount; i++) {
      const horiz = i % 2 === 0;
      const sx = horiz ? (i % 4 === 0 ? 0 : w) : Math.random() * w;
      const sy = horiz ? Math.random() * h : (i % 4 === 1 ? 0 : h);
      const pts = [{ x: sx, y: sy }];
      let cx = sx;
      let cy = sy;
      const segs = 3 + (i % 3);
      for (let s = 0; s < segs; s++) {
        const len = 70 + ((i * 37 + s * 53) % 160);
        const dir = horiz
          ? (sx === 0 ? 1 : -1)
          : (sy === 0 ? 1 : -1);
        if (s % 2 === 0) {
          cx += horiz ? dir * len : (s % 4 === 0 ? len * 0.65 : -len * 0.65);
          cy += horiz ? (s % 4 === 0 ? len * 0.45 : -len * 0.45) : dir * len;
        } else {
          cx += horiz ? dir * len * 0.7 : 0;
          cy += horiz ? 0 : dir * len * 0.7;
        }
        pts.push({ x: cx, y: cy });
      }
      traces.push({
        pts,
        purple: i % 3 === 0,
        speed: 0.16 + ((i * 19) % 100) / 320,
        offset: (i * 0.27) % 1
      });
    }

    // 3) Colunas de chuva hex/binária para cenário Radar Matrix
    const colStep = 30;
    const cols = Math.ceil(w / colStep) + 1;
    matrixCols = Array.from({ length: cols }, (_, i) => ({
      x: i * colStep + 14,
      y: Math.random() * h,
      speed: 70 + (i * 29) % 140,
      purple: i % 4 === 0,
      seed: i * 17
    }));

    // 4) Blips do radar
    radarBlips = Array.from({ length: 9 }, (_, i) => {
      const ang = (i / 9) * Math.PI * 2 + 0.3;
      const dist = 0.22 + ((i * 23) % 62) / 100;
      return { ang, dist, purple: i % 3 === 0 };
    });
  }

  function drawHexagon(ctx, x, y, r) {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k - Math.PI / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function renderCircuitScene(ctx, now) {
    const t = now * 0.001;
    const mx = pointer.px;
    const my = pointer.py;

    // Copia malha hexagonal estática + fundo em 1 drawImage (~0.1ms)
    if (hexCacheCanvas) {
      ctx.drawImage(hexCacheCanvas, 0, 0, bgW, bgH);
    } else {
      ctx.fillStyle = '#05040b';
      ctx.fillRect(0, 0, bgW, bgH);
    }

    // Ilumina apenas os ~18 hexágonos dentro do raio do spotlight do cursor
    ctx.lineWidth = 1.1;
    for (let i = 0; i < hexCenters.length; i++) {
      const h = hexCenters[i];
      const dx = h.x - mx;
      const dy = h.y - my;
      if (dx * dx + dy * dy > 57600) continue; // fora de 240px
      const dist = Math.hypot(dx, dy);
      const spot = Math.max(0, 1 - dist / 240);
      drawHexagon(ctx, h.x, h.y, h.r);
      ctx.fillStyle = `rgba(34, 197, 94, ${(spot * spot * 0.13).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(74, 222, 128, ${(0.08 + spot * 0.4).toFixed(3)})`;
      ctx.stroke();
    }

    // Trilhas de circuito PCB com pulsos luminosos viajando pelos caminhos
    const speedBoost = busyMode ? 2.1 : 1;
    for (let i = 0; i < traces.length; i++) {
      const tr = traces[i];
      const pts = tr.pts;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.strokeStyle = tr.purple ? 'rgba(168, 85, 247, 0.13)' : 'rgba(34, 197, 94, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Nó terminal da trilha
      const endPt = pts[pts.length - 1];
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = tr.purple ? 'rgba(192, 132, 252, 0.45)' : 'rgba(74, 222, 128, 0.45)';
      ctx.fill();

      // Pulso de dados percorrendo a trilha
      const progress = (t * tr.speed * speedBoost + tr.offset) % 1;
      const segFloat = progress * (pts.length - 1);
      const segIdx = Math.min(pts.length - 2, Math.floor(segFloat));
      const localT = segFloat - segIdx;
      const p0 = pts[segIdx];
      const p1 = pts[segIdx + 1];
      const px = p0.x + (p1.x - p0.x) * localT;
      const py = p0.y + (p1.y - p0.y) * localT;

      const glow = ctx.createRadialGradient(px, py, 0, px, py, 14);
      if (tr.purple) {
        glow.addColorStop(0, 'rgba(233, 213, 255, 0.95)');
        glow.addColorStop(0.45, 'rgba(168, 85, 247, 0.45)');
        glow.addColorStop(1, 'rgba(168, 85, 247, 0)');
      } else {
        glow.addColorStop(0, 'rgba(220, 252, 231, 0.95)');
        glow.addColorStop(0.45, 'rgba(34, 197, 94, 0.45)');
        glow.addColorStop(1, 'rgba(34, 197, 94, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderGrid3DScene(ctx, now) {
    const t = now * 0.001 * (busyMode ? 1.9 : 1);
    const horizonY = bgH * 0.42 + (pointer.y - 0.5) * 34;
    const vanishX = bgW * 0.5 + (pointer.x - 0.5) * 90;

    // Céu cyber escuro + aurora no horizonte
    const sky = ctx.createLinearGradient(0, 0, 0, bgH);
    sky.addColorStop(0, '#04030a');
    sky.addColorStop(0.42, '#130826');
    sky.addColorStop(0.55, '#071412');
    sky.addColorStop(1, '#04040a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, bgW, bgH);

    // Faixa luminosa no horizonte
    const hGlow = ctx.createLinearGradient(0, horizonY - 48, 0, horizonY + 56);
    hGlow.addColorStop(0, 'rgba(168, 85, 247, 0)');
    hGlow.addColorStop(0.5, 'rgba(168, 85, 247, 0.28)');
    hGlow.addColorStop(0.7, 'rgba(34, 197, 94, 0.16)');
    hGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, horizonY - 48, bgW, 104);

    // Linhas horizontais em perspectiva com deformação ondulada + elevação sob cursor
    const rows = 18;
    const cols = 22;
    ctx.lineWidth = 1;
    for (let r = 1; r <= rows; r++) {
      const z = ((r - ((t * 1.4) % 1)) / rows);
      const persp = z * z;
      const baseY = horizonY + persp * (bgH - horizonY + 40);
      const alpha = Math.min(0.45, 0.06 + persp * 0.42);
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = u * bgW;
        const dx = x - pointer.px;
        const dy = baseY - pointer.py;
        const lift = Math.exp(-(dx * dx + dy * dy) / 28000) * 26 * persp;
        const wave = Math.sin(u * 8 + t * 2 + r * 0.4) * 5 * persp;
        const py = baseY - lift + wave;
        if (c === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.strokeStyle = r % 3 === 0
        ? `rgba(168, 85, 247, ${alpha.toFixed(3)})`
        : `rgba(34, 197, 94, ${alpha.toFixed(3)})`;
      ctx.stroke();
    }

    // Linhas longitudinais convergindo para o ponto de fuga
    for (let i = -10; i <= 10; i++) {
      const bottomX = vanishX + i * (bgW * 0.14);
      ctx.beginPath();
      ctx.moveTo(vanishX, horizonY);
      ctx.lineTo(bottomX, bgH + 20);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(168, 85, 247, 0.16)' : 'rgba(34, 197, 94, 0.14)';
      ctx.stroke();
    }
  }

  function renderRadarScene(ctx, now, dt) {
    const t = now * 0.001;
    ctx.fillStyle = '#05040c';
    ctx.fillRect(0, 0, bgW, bgH);

    // Chuva discreta de código hex/binário ao fundo
    const chars = '01ABCDEF';
    ctx.font = '700 12px Consolas, ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < matrixCols.length; i++) {
      const col = matrixCols[i];
      col.y += col.speed * dt * (busyMode ? 1.8 : 1);
      if (col.y > bgH + 90) col.y = -40;
      for (let k = 0; k < 5; k++) {
        const yy = col.y - k * 18;
        if (yy < -10 || yy > bgH + 10) continue;
        const a = (1 - k / 5) * 0.24;
        ctx.fillStyle = col.purple
          ? `rgba(192, 132, 252, ${a.toFixed(3)})`
          : `rgba(74, 222, 128, ${a.toFixed(3)})`;
        const ch = chars[(Math.floor(t * 6 + col.seed + k) & 7)];
        ctx.fillText(ch, col.x, yy);
      }
    }

    // Varredura circular radar centralizada atrás do console
    const cx = bgW * 0.5;
    const cy = bgH * 0.52;
    const maxR = Math.min(bgW, bgH) * 0.48;
    const sweep = (t * (busyMode ? 1.55 : 0.7)) % (Math.PI * 2);

    ctx.strokeStyle = 'rgba(34, 197, 94, 0.14)';
    ctx.lineWidth = 1;
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR / 4) * ring, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Feixe cônico da varredura
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sweep);
    const beam = ctx.createRadialGradient(0, 0, 8, 0, 0, maxR);
    beam.addColorStop(0, 'rgba(34, 197, 94, 0.22)');
    beam.addColorStop(0.65, 'rgba(168, 85, 247, 0.10)');
    beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, maxR, -0.45, 0);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(maxR, 0);
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // Blips que piscam quando a varredura passa por eles
    for (const blip of radarBlips) {
      let diff = sweep - blip.ang;
      while (diff < 0) diff += Math.PI * 2;
      while (diff >= Math.PI * 2) diff -= Math.PI * 2;
      const glow = Math.max(0.12, 1 - diff / 1.8);
      const bx = cx + Math.cos(blip.ang) * maxR * blip.dist;
      const by = cy + Math.sin(blip.ang) * maxR * blip.dist;
      ctx.beginPath();
      ctx.arc(bx, by, 2.5 + glow * 2.5, 0, Math.PI * 2);
      ctx.fillStyle = blip.purple
        ? `rgba(192, 132, 252, ${glow.toFixed(3)})`
        : `rgba(74, 222, 128, ${glow.toFixed(3)})`;
      ctx.fill();
    }
  }

  /**
   * Renderiza o Hipercubo 4D + Núcleo Orbital Verde em qualquer canvas #cl-hypercube-canvas visível
   */
  function renderHypercubeWidget(now) {
    const canvas = document.getElementById('cl-hypercube-canvas');
    if (!canvas || canvas.offsetParent === null) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(w, h) * 0.34;
    const t = now * 0.001 * (busyMode ? 2.2 : 1.0);

    // 1) Núcleo Orbital Verde (anel de plasma espiral ao redor do tesseract)
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius * 1.45);
    halo.addColorStop(0, busyMode ? 'rgba(168, 85, 247, 0.34)' : 'rgba(34, 197, 94, 0.24)');
    halo.addColorStop(0.5, 'rgba(124, 58, 237, 0.14)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    // Dois anéis orbitais contra-rotativos inclinados
    for (let ring = 0; ring < 2; ring++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((ring === 0 ? 1 : -1) * t * 0.65 + (pointer.x - 0.5) * 0.6);
      ctx.scale(1, ring === 0 ? 0.36 : 0.44);
      ctx.beginPath();
      ctx.arc(0, 0, radius * (ring === 0 ? 1.24 : 1.06), 0, Math.PI * 2);
      ctx.strokeStyle = ring === 0 ? 'rgba(74, 222, 128, 0.55)' : 'rgba(192, 132, 252, 0.48)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash(ring === 0 ? [10, 6] : [5, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2) Projeção 4D -> 3D -> 2D do Hipercubo de Pontos
    const aXY = t * 0.55 + (pointer.x - 0.5) * 1.1;
    const aZW = t * 0.72 + (pointer.y - 0.5) * 0.9;
    const aXZ = t * 0.38;

    const cosXY = Math.cos(aXY), sinXY = Math.sin(aXY);
    const cosZW = Math.cos(aZW), sinZW = Math.sin(aZW);
    const cosXZ = Math.cos(aXZ), sinXZ = Math.sin(aXZ);

    const projected = TESSERACT_VERTS.map(([x0, y0, z0, w0]) => {
      // Rotação no plano ZW (4D!)
      const z1 = z0 * cosZW - w0 * sinZW;
      const w1 = z0 * sinZW + w0 * cosZW;
      // Rotação no plano XY
      const x1 = x0 * cosXY - y0 * sinXY;
      const y1 = x0 * sinXY + y0 * cosXY;
      // Rotação no plano XZ
      const x2 = x1 * cosXZ - z1 * sinXZ;
      const z2 = x1 * sinXZ + z1 * cosXZ;

      const persp4 = 1 / (2.75 - w1 * 0.72);
      const px3 = x2 * persp4;
      const py3 = y1 * persp4;
      const pz3 = z2 * persp4;
      const persp3 = 1 / (2.5 - pz3 * 0.65);

      return {
        x: cx + px3 * persp3 * radius * 2.45,
        y: cy + py3 * persp3 * radius * 2.45,
        depth: w1 + pz3
      };
    });

    // Arestas luminosas
    ctx.lineWidth = 1.25;
    for (let i = 0; i < TESSERACT_EDGES.length; i++) {
      const [a, b] = TESSERACT_EDGES[i];
      const pa = projected[a];
      const pb = projected[b];
      const inner = (a & 8) !== (b & 8);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.strokeStyle = inner
        ? 'rgba(192, 132, 252, 0.52)'
        : 'rgba(74, 222, 128, 0.72)';
      ctx.stroke();
    }

    // Vértices binários brilhantes
    for (let i = 0; i < projected.length; i++) {
      const p = projected[i];
      const isOuter = i < 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isOuter ? 2.6 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = isOuter ? '#86efac' : '#e9d5ff';
      ctx.fill();
    }
  }

  let perfMode = 'balanced';
  let turboStaticDrawn = false;
  try {
    const savedPerf = root?.localStorage?.getItem('ratel2_perf');
    if (savedPerf && ['high', 'balanced', 'turbo'].includes(savedPerf)) perfMode = savedPerf;
  } catch (_) {}

  function getCyberTargetFps() {
    if (perfMode === 'turbo') return 0;
    if (busyMode) return perfMode === 'high' ? 22 : 18; // Auto-Throttle enquanto DeepHat gera na RTX 2050
    return perfMode === 'high' ? 60 : 30;
  }

  function updateHudFps(now) {
    const fpsEl = document.getElementById('cl-hud-fps');
    if (perfMode === 'turbo') {
      if (fpsEl) fpsEl.textContent = 'TURBO';
      return;
    }
    fpsCount++;
    if (!fpsLastTs) fpsLastTs = now;
    if (now - fpsLastTs >= 600) {
      liveFps = Math.min(60, Math.round((fpsCount * 1000) / (now - fpsLastTs)));
      fpsCount = 0;
      fpsLastTs = now;
      if (fpsEl) fpsEl.textContent = `${liveFps} FPS`;
    }
  }

  function renderCurrentOnce(now, dt) {
    if (bgCtx) {
      const scene = SCENES[currentSceneIdx]?.id || 'circuit';
      if (scene === 'grid3d') renderGrid3DScene(bgCtx, now);
      else if (scene === 'radar') renderRadarScene(bgCtx, now, dt);
      else renderCircuitScene(bgCtx, now);
    }
    renderHypercubeWidget(now);
  }

  function tick(now) {
    if (!running) return;
    rafId = requestAnimationFrame(tick);
    if (document.hidden) {
      lastDraw = 0;
      return;
    }

    const targetFps = getCyberTargetFps();
    if (targetFps <= 0) {
      if (!turboStaticDrawn) {
        turboStaticDrawn = true;
        renderCurrentOnce(now, 0.016);
        updateHudFps(now);
      }
      lastDraw = 0;
      return;
    }
    turboStaticDrawn = false;

    const stepMs = 1000 / targetFps;
    if (lastDraw && now - lastDraw < stepMs - 1) return;
    const dt = lastDraw ? Math.min(0.05, (now - lastDraw) / 1000) : 0.016;
    lastDraw = now;

    updateHudFps(now);
    renderCurrentOnce(now, dt);
  }

  function resizeCanvas() {
    if (!bgCanvas) return;
    // DPR = 1.0 no fundo do Cyber Lab corta carga de preenchimento da GPU em 2.25x mantendo nitidez total
    const w = window.innerWidth;
    const h = window.innerHeight;
    bgCanvas.width = w;
    bgCanvas.height = h;
    bgCtx.setTransform(1, 0, 0, 1, 0, 0);
    buildSceneGeometry(w, h);
    turboStaticDrawn = false;
  }

  function setPerfMode(mode) {
    if (!['high', 'balanced', 'turbo'].includes(mode)) return perfMode;
    perfMode = mode;
    turboStaticDrawn = false;
    lastDraw = 0;
    return perfMode;
  }

  function syncSceneLabel() {
    if (typeof document === 'undefined') return;
    const s = SCENES[currentSceneIdx] || SCENES[0];
    const btn = document.getElementById('cl-scene-btn');
    if (btn) {
      btn.innerHTML = `<span aria-hidden="true">${s.icon}</span> ${s.name}`;
      btn.title = `Cenário Cyber ativo: ${s.name} (clique para alternar)`;
    }
    const hudScene = document.getElementById('cl-hud-scene');
    if (hudScene) hudScene.textContent = s.name.toUpperCase();
  }

  function setScene(id) {
    const idx = SCENES.findIndex((s) => s.id === id);
    if (idx < 0) return SCENES[currentSceneIdx];
    currentSceneIdx = idx;
    turboStaticDrawn = false;
    try { root?.localStorage?.setItem('ratel_cyber_scene', id); } catch (_) {}
    syncSceneLabel();
    return SCENES[currentSceneIdx];
  }

  function cycleScene() {
    currentSceneIdx = (currentSceneIdx + 1) % SCENES.length;
    turboStaticDrawn = false;
    const s = SCENES[currentSceneIdx];
    try { root?.localStorage?.setItem('ratel_cyber_scene', s.id); } catch (_) {}
    syncSceneLabel();
    return s;
  }

  function setBusy(isBusy) {
    busyMode = Boolean(isBusy);
    if (typeof document === 'undefined') return;
    const panel = document.getElementById('cyber-lab');
    if (panel) panel.dataset.clBusy = busyMode ? 'true' : 'false';
  }

  function start() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const host = document.getElementById('cyber-lab');
    if (!host) return;

    bgCanvas = document.getElementById('cl-bg-canvas');
    if (bgCanvas && !bgCtx) {
      bgCtx = bgCanvas.getContext('2d', { alpha: false });
    }
    if (bgCanvas && bgCtx) {
      resizeCanvas();
    }
    syncSceneLabel();

    if (reduced) {
      if (bgCtx) renderCircuitScene(bgCtx, performance.now());
      renderHypercubeWidget(performance.now());
      return;
    }

    if (running) return;
    running = true;
    lastDraw = 0;
    fpsCount = 0;
    fpsLastTs = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function bindHostEvents() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const host = document.getElementById('cyber-lab');
    if (!host) return;

    // Spotlight reativo ao cursor nos cards e no palco de fundo
    host.addEventListener('pointermove', (e) => {
      pointer.px = e.clientX;
      pointer.py = e.clientY;
      pointer.x = e.clientX / Math.max(1, window.innerWidth);
      pointer.y = e.clientY / Math.max(1, window.innerHeight);
      pointer.active = true;

      const card = e.target.closest('.cl-card, .cl-module-card, .cl-chat-panel');
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
      }
    }, { passive: true });

    window.addEventListener('resize', () => {
      if (running) resizeCanvas();
    });

    document.getElementById('cl-scene-btn')?.addEventListener('click', () => {
      cycleScene();
    });

    // Inicia/pausa automaticamente conforme #cyber-lab abre ou fecha (0% CPU fora do Cyber Lab)
    const syncVisibility = () => {
      if (host.hidden) stop();
      else start();
    };
    syncVisibility();

    if (typeof MutationObserver === 'function') {
      new MutationObserver(syncVisibility).observe(host, {
        attributes: true,
        attributeFilter: ['hidden']
      });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindHostEvents);
    } else {
      bindHostEvents();
    }
  }

  return {
    SCENES,
    TESSERACT_VERTS,
    TESSERACT_EDGES,
    getScene: () => SCENES[currentSceneIdx],
    setScene,
    cycleScene,
    setPerfMode,
    getPerfMode: () => perfMode,
    setBusy,
    start,
    stop,
    get running() {
      return running;
    }
  };
});
