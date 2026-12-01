/**
 * Ratel 2.0 — Widgets 3D Interativos:
 * 1. Estação 3D Agêntica (inspirada na Fábrica Agêntica 3D) para a Central do Agente
 *    - 5 estações isométricas procedurais conectadas por dutos luminosos
 *    - 4 presets de câmera (Geral, Lateral, Topo, Voo) + rotação por arraste
 * 2. Globo de Pontos 3D + Radar Cônico Animado para o Prospector Google Maps
 *    - Globo de pontos Fibonacci 3D com arcos luminosos + blips pulsantes em tempo real
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelWidgets3D = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const FACTORY_STATIONS = [
    { id: 'search', label: 'BUSCA', x: -2.0, z: -0.7, h: 0.72, accent: '#ff6a00' },
    { id: 'browse', label: 'LEITURA', x: -1.0, z: 0.7, h: 0.92, accent: '#ff4056' },
    { id: 'ai', label: 'IA LOCAL', x: 0.0, z: -0.35, h: 1.25, accent: '#ff4056' },
    { id: 'filter', label: 'FILTRO', x: 1.05, z: 0.65, h: 0.88, accent: '#ff8a3d' },
    { id: 'output', label: 'ENTREGA', x: 2.05, z: -0.55, h: 0.78, accent: '#4ade80' }
  ];

  const CAMERA_PRESETS = {
    geral: { yaw: 0.22, pitch: 0.44, zoom: 1.0 },
    lateral: { yaw: 0.62, pitch: 0.26, zoom: 1.02 },
    topo: { yaw: 0.08, pitch: 1.04, zoom: 0.94 },
    voo: { yaw: 0.22, pitch: 0.42, zoom: 1.0, orbit: true }
  };

  /**
   * 1. Fábrica Agêntica 3D (Isométrica Procedural em Canvas 3D projetado)
   */
  function mountAgenticFactory3D() {
    if (typeof document === 'undefined') return;
    const sceneRoom = document.querySelector('#as-scene .as-room');
    if (!sceneRoom || sceneRoom.querySelector('.r2-factory3d-wrap')) return;

    const wrap = document.createElement('div');
    wrap.className = 'r2-factory3d-wrap';
    wrap.innerHTML = `
      <canvas class="r2-factory3d-canvas" id="r2-factory3d-canvas"></canvas>
      <div class="r2-factory3d-cams" role="group" aria-label="Câmeras da Estação 3D">
        <button type="button" class="r2-factory3d-cam on" data-r2-cam="geral">Geral</button>
        <button type="button" class="r2-factory3d-cam" data-r2-cam="lateral">Lateral</button>
        <button type="button" class="r2-factory3d-cam" data-r2-cam="topo">Topo</button>
        <button type="button" class="r2-factory3d-cam" data-r2-cam="voo">Voo 360°</button>
      </div>
    `;
    sceneRoom.replaceChildren(wrap);

    const canvas = document.getElementById('r2-factory3d-canvas');
    const ctx = canvas.getContext('2d');
    let camMode = 'geral';
    let yaw = CAMERA_PRESETS.geral.yaw;
    let pitch = CAMERA_PRESETS.geral.pitch;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-r2-cam]');
      if (!btn) return;
      camMode = btn.dataset.r2Cam;
      const preset = CAMERA_PRESETS[camMode] || CAMERA_PRESETS.geral;
      targetYaw = preset.yaw;
      targetPitch = preset.pitch;
      wrap.querySelectorAll('[data-r2-cam]').forEach((b) => b.classList.toggle('on', b === btn));
    });

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      targetYaw += (e.clientX - lastX) * 0.008;
      targetPitch = Math.max(0.22, Math.min(1.3, targetPitch + (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => {
      dragging = false;
    });

    function project(x, y, z, w, h, scale) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const rx = x * cy - z * sy;
      const rz = x * sy + z * cy;
      const ry = y * cp - rz * sp;
      const depth = y * sp + rz * cp + 9.4;
      const persp = (scale * 5.2) / Math.max(2.0, depth);
      return { x: w * 0.5 + rx * persp, y: h * 0.49 - ry * persp, depth };
    }

    function drawBox(cx, cy, cz, sx, sy, sz, w, h, scale, topCol, sideCol, edgeCol) {
      const hx = sx / 2, hz = sz / 2;
      const v = [
        project(cx - hx, cy, cz - hz, w, h, scale),
        project(cx + hx, cy, cz - hz, w, h, scale),
        project(cx + hx, cy, cz + hz, w, h, scale),
        project(cx - hx, cy, cz + hz, w, h, scale),
        project(cx - hx, cy + sy, cz - hz, w, h, scale),
        project(cx + hx, cy + sy, cz - hz, w, h, scale),
        project(cx + hx, cy + sy, cz + hz, w, h, scale),
        project(cx - hx, cy + sy, cz + hz, w, h, scale)
      ];

      const faces = [
        { pts: [v[0], v[1], v[5], v[4]], fill: sideCol },
        { pts: [v[1], v[2], v[6], v[5]], fill: sideCol },
        { pts: [v[2], v[3], v[7], v[6]], fill: sideCol },
        { pts: [v[3], v[0], v[4], v[7]], fill: sideCol },
        { pts: [v[4], v[5], v[6], v[7]], fill: topCol }
      ];

      faces.sort(
        (a, b) =>
          b.pts.reduce((s, p) => s + p.depth, 0) / 4 - a.pts.reduce((s, p) => s + p.depth, 0) / 4
      );

      for (const f of faces) {
        ctx.beginPath();
        f.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = f.fill;
        ctx.fill();
        ctx.strokeStyle = edgeCol;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      return v[4];
    }

    let lastFactoryAt = 0;
    const FRAME_STEP = 1000 / 60;

    function tick(now) {
      requestAnimationFrame(tick);
      if (document.hidden || canvas.offsetParent === null) return;
      if (lastFactoryAt && now - lastFactoryAt < FRAME_STEP - 0.8) return;
      lastFactoryAt = now;

      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 640;
      const h = canvas.clientHeight || 280;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = now * 0.001;
      const isActive = ['searching', 'analyzing', 'browsing'].includes(
        document.getElementById('as-scene')?.dataset?.activity || 'idle'
      );

      if (camMode === 'voo' && !dragging) targetYaw += 0.006;
      yaw += (targetYaw - yaw) * 0.08;
      pitch += (targetPitch - pitch) * 0.08;

      const scale = Math.min(w * 0.2, h * 0.33);

      // Deck metálico base
      drawBox(0, -0.2, 0, 5.4, 0.2, 2.7, w, h, scale, '#1c1724', '#120e18', 'rgba(255,64,86,0.28)');

      // Dutos luminosos conectando as 5 estações + pulsos de pacotes
      for (let i = 0; i < FACTORY_STATIONS.length - 1; i++) {
        const a = FACTORY_STATIONS[i];
        const b = FACTORY_STATIONS[i + 1];
        const pa = project(a.x, 0.25, a.z, w, h, scale);
        const pb = project(b.x, 0.25, b.z, w, h, scale);
        ctx.strokeStyle = isActive ? 'rgba(255, 110, 80, 0.72)' : 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = isActive ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();

        // Pacote de luz viajando pelo duto
        const u = (t * (isActive ? 1.4 : 0.45) + i * 0.25) % 1;
        const px = pa.x + (pb.x - pa.x) * u;
        const py = pa.y + (pb.y - pa.y) * u;
        ctx.fillStyle = '#fff';
        ctx.shadowColor = '#ff4056';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(px, py, isActive ? 3.5 : 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Ordena estações por profundidade e desenha os módulos 3D
      const sorted = FACTORY_STATIONS.map((st, idx) => ({
        ...st,
        idx,
        p: project(st.x, 0, st.z, w, h, scale)
      })).sort((a, b) => b.p.depth - a.p.depth);

      for (const st of sorted) {
        const pulse = Math.sin(t * (isActive ? 4.2 : 1.4) + st.idx) * (isActive ? 0.09 : 0.03);
        const hBox = st.h + pulse;
        drawBox(st.x, 0, st.z, 0.68, hBox, 0.68, w, h, scale, '#261f30', '#16111e', 'rgba(255,255,255,0.16)');
        // Barra LED brilhante no topo da estação
        drawBox(st.x, hBox, st.z, 0.42, 0.08, 0.42, w, h, scale, st.accent, st.accent, '#ffffff44');

        const lbl = project(st.x, hBox + 0.34, st.z, w, h, scale);
        ctx.fillStyle = '#e7dbe9';
        ctx.font = '600 9.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(st.label, lbl.x, lbl.y);
      }
    }
    requestAnimationFrame(tick);
  }

  /**
   * 2. Globo de Pontos 3D + Radar Cônico Animado no Prospector Google Maps
   */
  function mountMapsGlobeAndRadar() {
    if (typeof document === 'undefined') return;
    const mapsView = document.getElementById('as-view-maps');
    if (!mapsView || mapsView.querySelector('.r2-maps-radar-bar')) return;

    const overview = mapsView.querySelector('.as-overview');
    const bar = document.createElement('div');
    bar.className = 'r2-maps-radar-bar';
    bar.innerHTML = `
      <canvas class="r2-globe-canvas" id="r2-globe-canvas"></canvas>
      <div class="r2-radar-info">
        <h4>🛰️ Radar Geográfico 3D &amp; Varredura Google Maps</h4>
        <p>Globo de pontos 3D e radar de varredura ao vivo. Quando você inicia uma busca, o radar acelera para mapear estabelecimentos, extrair telefones/WhatsApp e auditar sites em paralelo.</p>
        <div class="r2-radar-badges">
          <span class="r2-radar-badge">GLOBO 3D LIVE</span>
          <span class="r2-radar-badge">RPC MAPS &lt; 1s</span>
          <span class="r2-radar-badge">AUDITORIA HTTP PARALELA</span>
        </div>
      </div>
    `;
    if (overview) overview.insertAdjacentElement('afterend', bar);
    else mapsView.prepend(bar);

    const canvas = document.getElementById('r2-globe-canvas');
    const ctx = canvas.getContext('2d');

    // 140 pontos Fibonacci na esfera unitária
    const N = 140;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const globePts = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i / (N - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      return { x: Math.cos(theta) * radius, y, z: Math.sin(theta) * radius, pin: i % 19 === 0 };
    });

    let lastGlobeAt = 0;
    const GLOBE_STEP = 1000 / 60;

    function tickGlobe(now) {
      requestAnimationFrame(tickGlobe);
      if (document.hidden || canvas.offsetParent === null) return;
      if (lastGlobeAt && now - lastGlobeAt < GLOBE_STEP - 0.8) return;
      lastGlobeAt = now;

      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = 170;
      const h = 136;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const running = document.getElementById('mp-progress-banner')?.dataset?.running === 'true';
      const t = now * (running ? 0.0022 : 0.00075);
      const cx = w / 2;
      const cy = h / 2;
      const R = 52;

      // Varredura cônica de Radar atrás do globo
      ctx.save();
      const sweepAngle = t * 2.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R + 10, sweepAngle, sweepAngle + 0.65);
      ctx.closePath();
      ctx.fillStyle = running ? 'rgba(255, 64, 86, 0.24)' : 'rgba(255, 64, 86, 0.1)';
      ctx.fill();

      // Anel externo do radar
      ctx.strokeStyle = 'rgba(255, 64, 86, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 9, 0, Math.PI * 2);
      ctx.stroke();

      // Projeta pontos do Globo 3D girando
      const cosT = Math.cos(t), sinT = Math.sin(t);
      for (const p of globePts) {
        const rx = p.x * cosT - p.z * sinT;
        const rz = p.x * sinT + p.z * cosT;
        if (rz < -0.15) continue;
        const px = cx + rx * R;
        const py = cy + p.y * R;
        const alpha = 0.22 + ((rz + 1) * 0.38);

        if (p.pin) {
          const pulse = 2.4 + Math.sin(now * 0.008 + rx * 5) * 1.1;
          ctx.fillStyle = running ? '#4ade80' : '#ff5c70';
          ctx.beginPath();
          ctx.arc(px, py, pulse, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(240, 218, 232, ${alpha.toFixed(2)})`;
          ctx.fillRect(px - 0.8, py - 0.8, 1.8, 1.8);
        }
      }
      ctx.restore();
    }
    requestAnimationFrame(tickGlobe);
  }

  function init() {
    if (typeof document === 'undefined') return;
    mountAgenticFactory3D();
    mountMapsGlobeAndRadar();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      init();
    }
  }

  return {
    FACTORY_STATIONS,
    CAMERA_PRESETS,
    init,
    mountAgenticFactory3D,
    mountMapsGlobeAndRadar
  };
});
