/**
 * Ratel V3.1 — Engine da Roda 3D Interativa (Diretor & 7 Setores · 12 Especialistas · 50 Habilidades)
 *
 * Canvas 2D com projeção 3D perspectiva real (0 dependências pesadas, ~60 FPS):
 * - Arrastar para orbitar câmera 360° e inclinar (pitch/yaw) com amortecimento suave
 * - Scroll do mouse ou botões para dar Zoom (0.62x a 1.95x) + 4 presets de câmera
 * - Animação em tempo real: setor ativo sobe em 3D + feixes de energia saem do Diretor ao especialista
 * - Hit-testing 3D real: clicar no Diretor, em qualquer Setor ou Especialista abre o explicador detalhado
 * - Economia de GPU: pausa automaticamente quando a aba está oculta, minimizada ou fora de tela
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RatelDirectorWheel3D = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const CAMERA_PRESETS = Object.freeze({
    perspectiva: { label: 'Perspectiva', yaw: -0.58, pitch: 0.68, zoom: 1.05 },
    topo: { label: 'Topo', yaw: -0.25, pitch: 1.44, zoom: 1.0 },
    baixa: { label: 'Cinematográfica', yaw: -0.95, pitch: 0.36, zoom: 1.18 },
    diretor: { label: 'Foco Diretor', yaw: -0.45, pitch: 0.72, zoom: 1.62 }
  });

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#e8a317').replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function createDirectorWheel3D({ canvas, catalog, onSelect = () => {} } = {}) {
    if (!canvas || !catalog) return null;

    const ctx = canvas.getContext('2d');
    const sectors = catalog.SECTORS || [];
    const specialists = catalog.SPECIALISTS || [];
    const hub = catalog.DIRECTOR_HUB || { id: 'director', name: 'Diretor', color: '#d4e157', pillars: [] };

    const SECTOR_COUNT = sectors.length || 7;
    const SLICE_ANGLE = (Math.PI * 2) / SECTOR_COUNT;

    // Estado da câmera (com interpolação suave)
    const cam = {
      yaw: CAMERA_PRESETS.perspectiva.yaw,
      pitch: CAMERA_PRESETS.perspectiva.pitch,
      zoom: CAMERA_PRESETS.perspectiva.zoom,
      targetYaw: CAMERA_PRESETS.perspectiva.yaw,
      targetPitch: CAMERA_PRESETS.perspectiva.pitch,
      targetZoom: CAMERA_PRESETS.perspectiva.zoom,
      autoRotate: true
    };

    // Estado operacional em tempo real
    const state = {
      activeSectorId: null,
      activeSpecialistId: null,
      selectedType: 'director',
      selectedId: 'director',
      hoveredKey: null,
      phase: 'idle',
      templatePulseUntil: 0
    };

    // Pré-calcula coordenadas 3D estáticas de cada especialista e das 50 habilidades no disco
    const specialistNodes = [];
    const skillDots = [];
    sectors.forEach((sec, sIdx) => {
      const a0 = sIdx * SLICE_ANGLE - Math.PI / 2;
      const aMid = a0 + SLICE_ANGLE / 2;
      const spList = specialists.filter((s) => s.sectorId === sec.id);
      spList.forEach((sp, i) => {
        const spread = spList.length === 1 ? 0 : ((i / (spList.length - 1)) - 0.5) * (SLICE_ANGLE * 0.54);
        const angle = aMid + spread;
        const radius = spList.length >= 3 && i === 1 ? 158 : 138;
        specialistNodes.push({
          ...sp,
          sectorColor: sec.color,
          sectorIndex: sIdx,
          angle,
          radius
        });
        (sp.skills || []).forEach((sk, kIdx) => {
          const skSpread = ((kIdx / Math.max(1, sp.skills.length - 1)) - 0.5) * 0.16;
          skillDots.push({
            label: sk,
            specialistId: sp.id,
            sectorId: sec.id,
            color: sec.color,
            angle: angle + skSpread,
            radius: 178 + (kIdx % 2) * 14
          });
        });
      });
    });

    // Controle de tamanho sem layout thrashing
    let width = 760;
    let height = 430;
    let dpr = 1;
    function syncSize() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const nextW = Math.round(rect.width * dpr);
      const nextH = Math.round(rect.height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      width = rect.width;
      height = rect.height;
    }

    let resizeObs = null;
    if (typeof ResizeObserver === 'function') {
      resizeObs = new ResizeObserver(syncSize);
      resizeObs.observe(canvas);
    }
    syncSize();

    // Projeção 3D (x, y altura, z) -> tela (sx, sy, depth, scale)
    function project(x, y, z) {
      const cosY = Math.cos(cam.yaw);
      const sinY = Math.sin(cam.yaw);
      const rx = x * cosY - z * sinY;
      const rz = x * sinY + z * cosY;

      const cosP = Math.cos(cam.pitch);
      const sinP = Math.sin(cam.pitch);
      const ry = y * cosP - rz * sinP;
      const rz2 = y * sinP + rz * cosP;

      const fov = 640 * cam.zoom;
      const dist = 560;
      const scale = fov / Math.max(140, dist + rz2);
      const cx = width * 0.5;
      const cy = height * 0.54;
      return {
        sx: cx + rx * scale,
        sy: cy - ry * scale,
        depth: rz2,
        scale
      };
    }

    // Lista de alvos clicáveis recalculada no frame para hit-testing preciso
    let hitTargets = [];

    function drawDiskRing(rInner, rOuter, y, steps, fill, stroke, lineWidth = 1) {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const p = project(Math.cos(a) * rOuter, y, Math.sin(a) * rOuter);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      if (rInner > 0) {
        for (let i = steps; i >= 0; i--) {
          const a = (i / steps) * Math.PI * 2;
          const p = project(Math.cos(a) * rInner, y, Math.sin(a) * rInner);
          ctx.lineTo(p.sx, p.sy);
        }
      }
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    }

    function drawSectorWedge(sec, sIdx, liftY, isActive, isSelected, isHovered, nowSec) {
      const a0 = sIdx * SLICE_ANGLE - Math.PI / 2 + 0.028;
      const a1 = (sIdx + 1) * SLICE_ANGLE - Math.PI / 2 - 0.028;
      const rIn = 82;
      const rOut = 212;
      const segs = 14;

      // Extrusão lateral sutil para volume 3D quando elevado
      if (liftY > 1) {
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const a = a0 + ((a1 - a0) * i) / segs;
          const pTop = project(Math.cos(a) * rOut, liftY, Math.sin(a) * rOut);
          if (i === 0) ctx.moveTo(pTop.sx, pTop.sy);
          else ctx.lineTo(pTop.sx, pTop.sy);
        }
        for (let i = segs; i >= 0; i--) {
          const a = a0 + ((a1 - a0) * i) / segs;
          const pBot = project(Math.cos(a) * rOut, 0, Math.sin(a) * rOut);
          ctx.lineTo(pBot.sx, pBot.sy);
        }
        ctx.closePath();
        ctx.fillStyle = hexToRgba(sec.color, isActive ? 0.32 : 0.16);
        ctx.fill();
      }

      // Face superior do setor
      ctx.beginPath();
      const topPoly = [];
      for (let i = 0; i <= segs; i++) {
        const a = a0 + ((a1 - a0) * i) / segs;
        const p = project(Math.cos(a) * rOut, liftY, Math.sin(a) * rOut);
        topPoly.push(p);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      for (let i = segs; i >= 0; i--) {
        const a = a0 + ((a1 - a0) * i) / segs;
        const p = project(Math.cos(a) * rIn, liftY, Math.sin(a) * rIn);
        topPoly.push(p);
        ctx.lineTo(p.sx, p.sy);
      }
      ctx.closePath();

      const pulse = isActive ? 0.12 + 0.08 * Math.sin(nowSec * 6) : 0;
      const fillAlpha = isActive ? 0.28 + pulse : isSelected ? 0.2 : isHovered ? 0.14 : 0.065;
      ctx.fillStyle = hexToRgba(sec.color, fillAlpha);
      ctx.fill();

      ctx.strokeStyle = hexToRgba(sec.color, isActive ? 0.98 : isSelected ? 0.78 : isHovered ? 0.55 : 0.24);
      ctx.lineWidth = isActive ? 2.2 : isSelected ? 1.6 : 1;
      ctx.stroke();

      // Rótulo do setor na borda externa
      const aMid = (a0 + a1) * 0.5;
      const pLbl = project(Math.cos(aMid) * 234, liftY + 6, Math.sin(aMid) * 234);
      ctx.font = `${isActive || isSelected ? '700' : '600'} ${Math.max(10, Math.round(11.5 * pLbl.scale))}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isActive ? '#ffffff' : isSelected ? sec.color : 'rgba(243, 237, 228, 0.85)';
      ctx.fillText(`${sec.icon} ${sec.name.toUpperCase()}`, pLbl.sx, pLbl.sy);

      hitTargets.push({
        type: 'sector',
        id: sec.id,
        key: `sector:${sec.id}`,
        priority: 1,
        poly: topPoly,
        center: project(Math.cos(aMid) * 148, liftY, Math.sin(aMid) * 148),
        radius: 42 * pLbl.scale
      });
    }

    function pointInPoly(px, py, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].sx, yi = poly[i].sy;
        const xj = poly[j].sx, yj = poly[j].sy;
        const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-6) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

    function drawFrame(ts) {
      const nowSec = ts * 0.001;

      // Suavização da câmera
      if (cam.autoRotate && !dragging) {
        if (state.activeSectorId && state.activeSectorId !== 'director') {
          const sec = sectors.find((s) => s.id === state.activeSectorId);
          if (sec) {
            const desired = -(sec.index * SLICE_ANGLE - Math.PI / 2 + SLICE_ANGLE / 2) + Math.PI * 0.5;
            const diff = Math.atan2(Math.sin(desired - cam.targetYaw), Math.cos(desired - cam.targetYaw));
            cam.targetYaw += diff * 0.04;
          }
        } else if (state.phase === 'idle') {
          cam.targetYaw += 0.0014;
        }
      }
      cam.yaw += (cam.targetYaw - cam.yaw) * 0.12;
      cam.pitch += (cam.targetPitch - cam.pitch) * 0.12;
      cam.zoom += (cam.targetZoom - cam.zoom) * 0.14;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Brilho ambiente suave no centro da cena
      const bgGrad = ctx.createRadialGradient(width * 0.5, height * 0.52, 16, width * 0.5, height * 0.52, Math.max(width, height) * 0.52);
      bgGrad.addColorStop(0, 'rgba(212, 225, 87, 0.10)');
      bgGrad.addColorStop(0.45, 'rgba(232, 163, 23, 0.04)');
      bgGrad.addColorStop(1, 'rgba(7, 6, 12, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      hitTargets = [];

      // 1. Anel base 3D com escala de graus (estética da roda do vídeo)
      drawDiskRing(216, 222, -6, 64, 'rgba(255,255,255,0.03)', 'rgba(212,225,87,0.16)', 1);
      drawDiskRing(0, 214, -8, 64, 'rgba(12, 11, 18, 0.85)', 'rgba(255,255,255,0.09)', 1.2);
      for (let t = 0; t < 42; t++) {
        const a = (t / 42) * Math.PI * 2;
        const p1 = project(Math.cos(a) * 218, -4, Math.sin(a) * 218);
        const p2 = project(Math.cos(a) * (t % 6 === 0 ? 228 : 223), -4, Math.sin(a) * (t % 6 === 0 ? 228 : 223));
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.strokeStyle = t % 6 === 0 ? 'rgba(212,225,87,0.42)' : 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Onda luminosa de Template Vencedor (volta ao setor Pesquisa)
      if (Date.now() < state.templatePulseUntil) {
        const prog = 1 - (state.templatePulseUntil - Date.now()) / 2400;
        const a = prog * Math.PI * 2 - Math.PI / 2;
        const pWave = project(Math.cos(a) * 218, 10, Math.sin(a) * 218);
        ctx.beginPath();
        ctx.arc(pWave.sx, pWave.sy, 7 * pWave.scale, 0, Math.PI * 2);
        ctx.fillStyle = '#a3e635';
        ctx.fill();
      }

      // 2. Ordena os 7 setores por profundidade para desenho 3D correto (Painter's Algorithm)
      const orderedSectors = sectors
        .map((sec, sIdx) => {
          const aMid = sIdx * SLICE_ANGLE - Math.PI / 2 + SLICE_ANGLE / 2;
          const pMid = project(Math.cos(aMid) * 145, 0, Math.sin(aMid) * 145);
          return { sec, sIdx, depth: pMid.depth };
        })
        .sort((a, b) => b.depth - a.depth);

      for (const item of orderedSectors) {
        const isActive = state.activeSectorId === item.sec.id;
        const isSelected = state.selectedType === 'sector' && state.selectedId === item.sec.id;
        const isHovered = state.hoveredKey === `sector:${item.sec.id}`;
        const liftY = isActive ? 16 + Math.sin(nowSec * 4) * 3 : isSelected ? 9 : isHovered ? 5 : 0;
        drawSectorWedge(item.sec, item.sIdx, liftY, isActive, isSelected, isHovered, nowSec);
      }

      // 3. 50 micro-nós de habilidades no anel intermediário
      for (const sk of skillDots) {
        const secActive = state.activeSectorId === sk.sectorId;
        const spActive = state.activeSpecialistId === sk.specialistId;
        const liftY = secActive ? 18 : 2;
        const p = project(Math.cos(sk.angle) * sk.radius, liftY, Math.sin(sk.angle) * sk.radius);
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, (spActive ? 3.2 : 2.1) * p.scale, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(sk.color, spActive ? 0.95 : secActive ? 0.65 : 0.28);
        ctx.fill();
      }

      // 4. Núcleo central do Diretor + 4 pilares orbitais (Voz, Regras, Oferta, Time)
      const directorActive = state.activeSectorId === 'director' || state.phase === 'planning' || state.phase === 'consolidating';
      const directorSelected = state.selectedType === 'director';
      const directorHovered = state.hoveredKey === 'director:director';
      const hubY = directorActive ? 22 + Math.sin(nowSec * 5) * 3 : 14;

      drawDiskRing(0, 74, 4, 48, 'rgba(10, 10, 16, 0.94)', hexToRgba('#d4e157', directorActive ? 0.92 : 0.38), directorActive ? 2.2 : 1.3);
      drawDiskRing(52, 56, 7, 48, null, hexToRgba('#e8a317', 0.32), 1);

      const pCenter = project(0, hubY, 0);
      if (directorActive) {
        const ringR = (28 + ((nowSec * 28) % 26)) * pCenter.scale;
        ctx.beginPath();
        ctx.arc(pCenter.sx, pCenter.sy, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba('#d4e157', 0.45);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // 4 pilares ao redor do Diretor
      (hub.pillars || []).forEach((pil, idx) => {
        const a = (idx / 4) * Math.PI * 2 + nowSec * 0.25;
        const pp = project(Math.cos(a) * 53, hubY - 3, Math.sin(a) * 53);
        ctx.beginPath();
        ctx.arc(pp.sx, pp.sy, 4.2 * pp.scale, 0, Math.PI * 2);
        ctx.fillStyle = '#e8a317';
        ctx.fill();
        ctx.font = `600 ${Math.max(8, Math.round(9 * pp.scale))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(243, 237, 228, 0.85)';
        ctx.fillText(pil.name.toUpperCase(), pp.sx, pp.sy - 9 * pp.scale);
      });

      // Esfera do Diretor
      const hubRad = (directorActive ? 24 : directorSelected || directorHovered ? 22 : 20) * pCenter.scale;
      const hubGrad = ctx.createRadialGradient(pCenter.sx - 4, pCenter.sy - 4, 2, pCenter.sx, pCenter.sy, hubRad);
      hubGrad.addColorStop(0, '#f7fee7');
      hubGrad.addColorStop(0.45, '#d4e157');
      hubGrad.addColorStop(1, '#65a30d');
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, hubRad, 0, Math.PI * 2);
      ctx.fillStyle = hubGrad;
      ctx.fill();
      ctx.strokeStyle = directorSelected ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = directorSelected ? 2 : 1;
      ctx.stroke();

      ctx.font = `${Math.max(12, Math.round(15 * pCenter.scale))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0d0f08';
      ctx.fillText('👑', pCenter.sx, pCenter.sy - 1);

      ctx.font = `700 ${Math.max(9, Math.round(10 * pCenter.scale))}px ui-monospace, monospace`;
      ctx.fillStyle = '#ecfccb';
      ctx.fillText('DIRETOR', pCenter.sx, pCenter.sy + hubRad + 11);

      hitTargets.push({
        type: 'director',
        id: 'director',
        key: 'director:director',
        priority: 3,
        center: pCenter,
        radius: Math.max(24, hubRad + 8)
      });

      // 5. Os 12 Especialistas elevados em 3D + feixe animado do Diretor até o ativo
      const projectedSpecs = specialistNodes
        .map((sp) => {
          const isSpActive = state.activeSpecialistId === sp.id;
          const isSecActive = state.activeSectorId === sp.sectorId;
          const isSelected = state.selectedType === 'specialist' && state.selectedId === sp.id;
          const isHovered = state.hoveredKey === `specialist:${sp.id}`;
          const lift = isSpActive ? 34 + Math.sin(nowSec * 7) * 4 : isSecActive ? 22 : isSelected ? 18 : 11;
          const x = Math.cos(sp.angle) * sp.radius;
          const z = Math.sin(sp.angle) * sp.radius;
          const pTop = project(x, lift, z);
          const pBase = project(x, isSecActive ? 16 : 0, z);
          return { sp, pTop, pBase, isSpActive, isSecActive, isSelected, isHovered };
        })
        .sort((a, b) => b.pTop.depth - a.pTop.depth);

      for (const item of projectedSpecs) {
        const { sp, pTop, pBase, isSpActive, isSecActive, isSelected, isHovered } = item;

        // Trilha de conexão do Diretor até o especialista ativo
        if (isSpActive) {
          ctx.beginPath();
          ctx.moveTo(pCenter.sx, pCenter.sy);
          const ctrlX = (pCenter.sx + pTop.sx) * 0.5;
          const ctrlY = Math.min(pCenter.sy, pTop.sy) - 34 * pTop.scale;
          ctx.quadraticCurveTo(ctrlX, ctrlY, pTop.sx, pTop.sy);
          ctx.strokeStyle = hexToRgba(sp.sectorColor, 0.9);
          ctx.lineWidth = 2.4;
          ctx.stroke();

          // Pacote luminoso viajando do Diretor para o Especialista
          const t = (nowSec * 1.4) % 1;
          const omt = 1 - t;
          const bx = omt * omt * pCenter.sx + 2 * omt * t * ctrlX + t * t * pTop.sx;
          const by = omt * omt * pCenter.sy + 2 * omt * t * ctrlY + t * t * pTop.sy;
          ctx.beginPath();
          ctx.arc(bx, by, 5 * pTop.scale, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }

        // Haste vertical 3D ligando o disco ao nó do especialista
        ctx.beginPath();
        ctx.moveTo(pBase.sx, pBase.sy);
        ctx.lineTo(pTop.sx, pTop.sy);
        ctx.strokeStyle = hexToRgba(sp.sectorColor, isSpActive ? 0.9 : 0.45);
        ctx.lineWidth = isSpActive ? 2 : 1.1;
        ctx.stroke();

        // Nó circular do especialista
        const nodeR = (isSpActive ? 16 : isSelected || isHovered ? 13.5 : 11.5) * pTop.scale;
        ctx.beginPath();
        ctx.arc(pTop.sx, pTop.sy, nodeR, 0, Math.PI * 2);
        ctx.fillStyle = isSpActive ? sp.sectorColor : 'rgba(17, 15, 26, 0.95)';
        ctx.fill();
        ctx.strokeStyle = isSpActive || isSelected ? '#ffffff' : hexToRgba(sp.sectorColor, isHovered ? 0.95 : 0.7);
        ctx.lineWidth = isSpActive ? 2.2 : isSelected ? 1.8 : 1.2;
        ctx.stroke();

        ctx.font = `${Math.max(10, Math.round(11.5 * pTop.scale))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(sp.icon, pTop.sx, pTop.sy);

        if (isSpActive || isSelected || isHovered || cam.zoom >= 1.12) {
          ctx.font = `600 ${Math.max(9, Math.round(9.8 * pTop.scale))}px Manrope, system-ui, sans-serif`;
          ctx.fillStyle = isSpActive ? '#ffffff' : 'rgba(243, 237, 228, 0.9)';
          ctx.fillText(sp.name, pTop.sx, pTop.sy - nodeR - 8);
        }

        hitTargets.push({
          type: 'specialist',
          id: sp.id,
          key: `specialist:${sp.id}`,
          priority: 2,
          center: pTop,
          radius: Math.max(15, nodeR + 5)
        });
      }

      ctx.restore();
    }

    function pickTarget(mx, my) {
      // Ordena por prioridade (Diretor > Especialista > Setor)
      const sorted = [...hitTargets].sort((a, b) => b.priority - a.priority);
      for (const t of sorted) {
        if (t.type === 'sector' && t.poly) {
          if (pointInPoly(mx, my, t.poly)) return t;
        } else if (t.center) {
          const dx = mx - t.center.sx;
          const dy = my - t.center.sy;
          if (dx * dx + dy * dy <= t.radius * t.radius) return t;
        }
      }
      return null;
    }

    // Interações de mouse/toque (arrastar órbita + zoom + clique)
    let dragging = false;
    let movedPx = 0;
    let lastX = 0;
    let lastY = 0;

    function getCanvasCoords(ev) {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    canvas.addEventListener('pointerdown', (ev) => {
      dragging = true;
      movedPx = 0;
      lastX = ev.clientX;
      lastY = ev.clientY;
      cam.autoRotate = false;
      canvas.setPointerCapture?.(ev.pointerId);
    });

    canvas.addEventListener('pointermove', (ev) => {
      const pt = getCanvasCoords(ev);
      if (dragging) {
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        lastX = ev.clientX;
        lastY = ev.clientY;
        movedPx += Math.abs(dx) + Math.abs(dy);
        cam.targetYaw += dx * 0.0085;
        cam.targetPitch = Math.max(0.22, Math.min(1.48, cam.targetPitch + dy * 0.007));
        canvas.style.cursor = 'grabbing';
        return;
      }
      const hit = pickTarget(pt.x, pt.y);
      state.hoveredKey = hit ? hit.key : null;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
    });

    canvas.addEventListener('pointerup', (ev) => {
      const wasClick = dragging && movedPx < 6;
      dragging = false;
      canvas.releasePointerCapture?.(ev.pointerId);
      canvas.style.cursor = 'grab';
      if (wasClick) {
        const pt = getCanvasCoords(ev);
        const hit = pickTarget(pt.x, pt.y);
        if (hit) {
          state.selectedType = hit.type;
          state.selectedId = hit.id;
          onSelect({ type: hit.type, id: hit.id });
        }
      }
    });

    canvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        const delta = ev.deltaY > 0 ? -0.1 : 0.1;
        cam.targetZoom = Math.max(0.62, Math.min(1.95, cam.targetZoom + delta));
      },
      { passive: false }
    );

    // Loop rAF com economia automática quando oculto
    let rafId = 0;
    let running = false;
    function isVisible() {
      if (document.hidden) return false;
      const view = canvas.closest('#as-view-director');
      const studio = canvas.closest('#agent-studio');
      if (view && view.hidden) return false;
      if (studio && studio.hidden) return false;
      return true;
    }

    function loop(ts) {
      if (!running) return;
      if (isVisible()) {
        syncSize();
        drawFrame(ts);
      }
      rafId = requestAnimationFrame(loop);
    }

    function start() {
      if (running) return;
      running = true;
      rafId = requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function setPreset(name) {
      const p = CAMERA_PRESETS[name] || CAMERA_PRESETS.perspectiva;
      cam.targetYaw = p.yaw;
      cam.targetPitch = p.pitch;
      cam.targetZoom = p.zoom;
      cam.autoRotate = name === 'perspectiva';
    }

    function zoomBy(delta) {
      cam.targetZoom = Math.max(0.62, Math.min(1.95, cam.targetZoom + delta));
    }

    function setActiveState({ phase = 'idle', activeSectorId = null, activeSpecialistId = null } = {}) {
      state.phase = phase;
      state.activeSectorId = activeSectorId;
      state.activeSpecialistId = activeSpecialistId;
      if (activeSectorId) cam.autoRotate = true;
    }

    function selectNode(type, id) {
      state.selectedType = type;
      state.selectedId = id;
    }

    function triggerTemplateLoopPulse() {
      state.templatePulseUntil = Date.now() + 2400;
    }

    function destroy() {
      stop();
      if (resizeObs) resizeObs.disconnect();
    }

    start();

    return {
      CAMERA_PRESETS,
      setPreset,
      zoomBy,
      setActiveState,
      selectNode,
      triggerTemplateLoopPulse,
      start,
      stop,
      destroy,
      getCamera: () => ({ yaw: cam.targetYaw, pitch: cam.targetPitch, zoom: cam.targetZoom })
    };
  }

  return {
    CAMERA_PRESETS,
    createDirectorWheel3D
  };
});
