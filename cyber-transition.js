(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RatelCyberTransition = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const TOTAL_DURATION_MS = 3350;
  const COMMIT_AT = 0.72; // 72% na entrada: tela inteira tomada por 0s e 1s -> revela Cyber Lab por baixo
  const EXIT_COMMIT_AT = 0.27; // 27% na saída: cortina binária cobriu 100% do Cyber Lab -> troca para Ratel por baixo
  const FRAME_INTERVAL = 1000 / 60;

  /**
   * Testa se uma coordenada normalizada (nx, ny) em [-1..1] pertence à silhueta da caveira cyber.
   * Retorna: 0 (fora), 1 (crânio/osso), 2 (borda luminosa), 3 (brilho ocular interno)
   */
  function classifySkullPoint(nx, ny) {
    // 1) Crânio superior (elipse arredondada)
    const craniumDist = (nx * nx) / (0.64 * 0.64) + ((ny + 0.18) * (ny + 0.18)) / (0.58 * 0.58);
    const inCranium = craniumDist <= 1.0 && ny <= 0.24;

    // 2) Maçãs do rosto (zigomáticos angulares estilo cyber)
    const cheekLeft = Math.hypot((nx + 0.42) / 0.24, (ny - 0.12) / 0.2);
    const cheekRight = Math.hypot((nx - 0.42) / 0.24, (ny - 0.12) / 0.2);
    const inCheeks = cheekLeft <= 1.0 || cheekRight <= 1.0;

    // 3) Maxilar / mandíbula inferior
    const inUpperJaw = Math.abs(nx) <= 0.37 && ny >= 0.14 && ny <= 0.48;
    const jawTaper = 0.34 - Math.max(0, (ny - 0.46) * 0.38);
    const inLowerJaw = Math.abs(nx) <= jawTaper && ny >= 0.46 && ny <= 0.74;

    const insideBody = inCranium || inCheeks || inUpperJaw || inLowerJaw;
    if (!insideBody) return 0;

    // 4) Órbitas oculares vazadas (com núcleo luminoso no centro!)
    const leftEyeDist = ((nx + 0.24) * (nx + 0.24)) / (0.165 * 0.165) + ((ny + 0.05) * (ny + 0.05)) / (0.145 * 0.145);
    const rightEyeDist = ((nx - 0.24) * (nx - 0.24)) / (0.165 * 0.165) + ((ny + 0.05) * (ny + 0.05)) / (0.145 * 0.145);
    if (leftEyeDist <= 0.13 || rightEyeDist <= 0.13) return 3; // Pupila/núcleo cyber
    if (leftEyeDist <= 1.0 || rightEyeDist <= 1.0) return 0; // Cavidade ocular escura

    // 5) Cavidade nasal em triângulo invertido
    if (ny >= 0.08 && ny <= 0.30) {
      const noseHalfW = 0.02 + ((ny - 0.08) / 0.22) * 0.095;
      if (Math.abs(nx) <= noseHalfW) return 0;
    }

    // 6) Fendas dos dentes (linhas verticais vazadas na mandíbula)
    if (ny >= 0.44 && ny <= 0.65 && Math.abs(nx) <= 0.29) {
      // Linha horizontal sutil entre arcada superior e inferior
      if (Math.abs(ny - 0.545) <= 0.018) return 0;
      const toothSpacing = 0.095;
      const mod = Math.abs(((nx + 0.30) % toothSpacing) - toothSpacing / 2);
      if (mod < 0.014) return 0;
    }

    // 7) Detecção de borda para realce roxo neon
    const isEdge =
      (inCranium && craniumDist > 0.84) ||
      (inLowerJaw && (Math.abs(nx) > jawTaper - 0.055 || ny > 0.68)) ||
      (leftEyeDist > 1.0 && leftEyeDist < 1.24) ||
      (rightEyeDist > 1.0 && rightEyeDist < 1.24);

    return isEdge ? 2 : 1;
  }

  /**
   * Gera a malha de pontos binários (0 e 1) da caveira para renderização ultra-rápida em 60 FPS
   */
  function buildBinarySkullPoints(cols = 42, rows = 38) {
    const points = [];
    for (let r = 0; r < rows; r++) {
      const ny = (r / (rows - 1)) * 1.68 - 0.84;
      for (let c = 0; c < cols; c++) {
        const nx = (c / (cols - 1)) * 1.62 - 0.81;
        const kind = classifySkullPoint(nx, ny);
        if (kind === 0) continue;
        // Posição inicial dispersa fora/ao redor da tela para convergência magnética
        const angle = Math.atan2(ny, nx) + (Math.sin(r * 13.7 + c * 7.3) * 0.7);
        const spread = 1.6 + ((r * 31 + c * 17) % 100) / 45;
        points.push({
          nx,
          ny,
          kind,
          sx: Math.cos(angle) * spread,
          sy: Math.sin(angle) * spread - 0.35,
          bit: ((r + c) & 1) ? '1' : '0',
          phase: (r * 0.37 + c * 0.29) % (Math.PI * 2),
          flipSpeed: 4 + ((r * 7 + c * 11) % 9)
        });
      }
    }
    return points;
  }

  /**
   * Sintetizador procedural Web Audio (entrada: riser + unlock | saída: acorde descendente + implosão + dispersão)
   */
  function playCyberSkullAudio(direction = 'enter') {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    let ctx;
    try {
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (_) {
      return null;
    }

    const now = ctx.currentTime;
    const isExit = direction === 'exit';
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.exponentialRampToValueAtTime(0.24, now + 0.08);
    master.gain.setValueAtTime(0.24, now + 2.55);
    master.gain.exponentialRampToValueAtTime(0.001, now + 3.3);
    master.connect(ctx.destination);

    if (isExit) {
      // 1) Acorde descendente de desconexão enquanto a cortina binária sobe sobre o Cyber Lab
      [783.99, 659.25, 523.25].forEach((freq, i) => {
        const ch = ctx.createOscillator();
        const chG = ctx.createGain();
        ch.type = 'triangle';
        ch.frequency.setValueAtTime(freq, now + 0.12 + i * 0.06);
        chG.gain.setValueAtTime(0.09, now + 0.12 + i * 0.06);
        chG.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        ch.connect(chG);
        chG.connect(master);
        ch.start(now + 0.12 + i * 0.06);
        ch.stop(now + 0.9);
      });

      // 2) Impacto reverso / implosão quando a parede de 0s e 1s colapsa na caveira (~0.85s)
      const implode = ctx.createOscillator();
      const impGain = ctx.createGain();
      implode.type = 'sine';
      implode.frequency.setValueAtTime(38, now + 0.45);
      implode.frequency.exponentialRampToValueAtTime(145, now + 0.92);
      implode.frequency.exponentialRampToValueAtTime(48, now + 1.35);
      impGain.gain.setValueAtTime(0.01, now + 0.45);
      impGain.gain.linearRampToValueAtTime(0.68, now + 0.92);
      impGain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      implode.connect(impGain);
      impGain.connect(master);
      implode.start(now + 0.45);
      implode.stop(now + 1.5);

      // 3) Drone descendente com filtro lowpass fechando (power-down cyber)
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(142, now + 0.1);
      sub.frequency.exponentialRampToValueAtTime(72, now + 1.65);
      sub.frequency.exponentialRampToValueAtTime(44, now + 3.2);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1350, now + 0.1);
      lp.frequency.exponentialRampToValueAtTime(420, now + 1.75);
      lp.frequency.exponentialRampToValueAtTime(180, now + 3.25);

      subGain.gain.setValueAtTime(0.36, now + 0.1);
      subGain.gain.linearRampToValueAtTime(0.24, now + 1.9);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 3.25);

      sub.connect(lp);
      lp.connect(subGain);
      subGain.connect(master);
      sub.start(now + 0.1);
      sub.stop(now + 3.3);

      // 4) Pulsos digitais descendentes enquanto a caveira se desfaz em 0s e 1s
      const scatterTimes = [1.55, 1.72, 1.88, 2.04, 2.20, 2.36, 2.52, 2.68, 2.84, 2.98];
      scatterTimes.forEach((t, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'square';
        osc.frequency.setValueAtTime(980 - idx * 62, now + t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(180, 740 - idx * 65), now + t + 0.055);
        g.gain.setValueAtTime(0.085, now + t);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.06);
        osc.connect(g);
        g.connect(master);
        osc.start(now + t);
        osc.stop(now + t + 0.07);
      });
    } else {
      // 1) Drone grave cyber + riser na expansão da caveira
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(52, now);
      sub.frequency.exponentialRampToValueAtTime(64, now + 1.65);
      sub.frequency.exponentialRampToValueAtTime(148, now + 2.42);
      sub.frequency.exponentialRampToValueAtTime(42, now + 2.75);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, now);
      lp.frequency.exponentialRampToValueAtTime(1400, now + 2.42);
      lp.frequency.exponentialRampToValueAtTime(320, now + 3.2);

      subGain.gain.setValueAtTime(0.28, now);
      subGain.gain.linearRampToValueAtTime(0.45, now + 2.42);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 3.25);

      sub.connect(lp);
      lp.connect(subGain);
      subGain.connect(master);
      sub.start(now);
      sub.stop(now + 3.3);

      // 2) Pulsos digitais (0s e 1s formando a caveira)
      const blipTimes = [0.06, 0.16, 0.28, 0.42, 0.58, 0.78, 0.96, 1.16, 1.38, 1.62];
      blipTimes.forEach((t, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(420 + idx * 65, now + t);
        osc.frequency.exponentialRampToValueAtTime(220 + idx * 40, now + t + 0.055);
        g.gain.setValueAtTime(0.09, now + t);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.06);
        osc.connect(g);
        g.connect(master);
        osc.start(now + t);
        osc.stop(now + t + 0.07);
      });

      // 3) Impacto de tomada total da tela (~2.40s) + acorde cyber de desbloqueio
      const impact = ctx.createOscillator();
      const impGain = ctx.createGain();
      impact.type = 'sine';
      impact.frequency.setValueAtTime(145, now + 2.38);
      impact.frequency.exponentialRampToValueAtTime(34, now + 2.95);
      impGain.gain.setValueAtTime(0.75, now + 2.38);
      impGain.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
      impact.connect(impGain);
      impGain.connect(master);
      impact.start(now + 2.38);
      impact.stop(now + 3.05);

      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const ch = ctx.createOscillator();
        const chG = ctx.createGain();
        ch.type = 'triangle';
        ch.frequency.setValueAtTime(freq, now + 2.45 + i * 0.05);
        chG.gain.setValueAtTime(0.08, now + 2.45 + i * 0.05);
        chG.gain.exponentialRampToValueAtTime(0.001, now + 3.15);
        ch.connect(chG);
        chG.connect(master);
        ch.start(now + 2.45 + i * 0.05);
        ch.stop(now + 3.2);
      });
    }

    return () => {
      try { ctx.close(); } catch (_) {}
    };
  }

  let active = false;

  function easeOutCubic(t) {
    const inv = 1 - Math.max(0, Math.min(1, t));
    return 1 - inv * inv * inv;
  }

  function easeInExpo(t) {
    const x = Math.max(0, Math.min(1, t));
    return x === 0 ? 0 : Math.pow(2, 10 * x - 10);
  }

  function run({ direction = 'enter', commit, onFinish } = {}) {
    const isExit = direction === 'exit';

    if (typeof document === 'undefined' || typeof window === 'undefined') {
      if (typeof commit === 'function') commit();
      if (typeof onFinish === 'function') onFinish();
      return;
    }

    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      if (typeof commit === 'function') commit();
      if (typeof onFinish === 'function') onFinish();
      return;
    }

    if (active) return;
    active = true;

    const canvas = document.createElement('canvas');
    canvas.id = 'cyber-skull-transition';
    canvas.dataset.direction = isExit ? 'exit' : 'enter';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;z-index:9999;pointer-events:all;cursor:pointer;display:block;';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d', { alpha: true });
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let W = window.innerWidth;
    let H = window.innerHeight;

    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const skullPoints = buildBinarySkullPoints(42, 38);

    // Colunas de chuva binária de fundo + grade cheia para a invasão/implosão total da tela
    const colStep = 22;
    const numCols = Math.ceil(W / colStep) + 1;
    const rainDrops = Array.from({ length: numCols }, (_, i) => ({
      x: i * colStep,
      y: isExit ? (Math.random() * (H + 220)) : (-Math.random() * H),
      speed: 260 + Math.random() * 440,
      len: 10 + Math.floor(Math.random() * 14),
      purple: i % 3 === 0
    }));

    const fullGridCols = Math.ceil(W / 24);
    const fullGridRows = Math.ceil(H / 24);
    const commitAt = isExit ? EXIT_COMMIT_AT : COMMIT_AT;

    const stopAudio = playCyberSkullAudio(isExit ? 'exit' : 'enter');
    let committed = false;
    let finished = false;
    let rafId = 0;
    const startTime = performance.now();
    let lastDrawTime = 0;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      if (typeof stopAudio === 'function') stopAudio();
      canvas.remove();
      if (!committed && typeof commit === 'function') {
        committed = true;
        commit();
      }
      if (typeof onFinish === 'function') onFinish();
    };

    const onKey = (e) => {
      if (e.key === 'Escape') cleanup();
    };
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKey);
    canvas.addEventListener('dblclick', cleanup);

    const drawFrame = (now) => {
      if (finished) return;
      rafId = requestAnimationFrame(drawFrame);

      if (lastDrawTime && now - lastDrawTime < FRAME_INTERVAL - 1) return;
      const dt = lastDrawTime ? Math.min(0.05, (now - lastDrawTime) / 1000) : 0.016;
      lastDrawTime = now;

      const elapsed = now - startTime;
      const p = Math.min(1, elapsed / TOTAL_DURATION_MS);
      const tp = isExit ? (1 - p) : p;

      if (!committed && p >= commitAt) {
        committed = true;
        if (typeof commit === 'function') commit();
      }

      if (p >= 1) {
        cleanup();
        return;
      }

      ctx.clearRect(0, 0, W, H);

      // Opacidade geral: entrada surge rápido e dissolve no final; saída cobre o Cyber Lab e dissolve revelando o Ratel
      const dissolveP = !isExit
        ? (p > 0.76 ? (p - 0.76) / 0.24 : 0)
        : (p < 0.24 ? (1 - p / 0.24) : 0);

      let masterAlpha;
      if (!isExit) {
        masterAlpha = p < 0.08 ? p / 0.08 : (p > 0.76 ? Math.max(0, 1 - easeOutCubic(dissolveP)) : 1);
      } else {
        masterAlpha = p < 0.22
          ? easeOutCubic(p / 0.22)
          : (p > 0.88 ? Math.max(0, 1 - easeOutCubic((p - 0.88) / 0.12)) : 1);
      }

      ctx.save();
      ctx.globalAlpha = masterAlpha;

      // Fundo violeta-obsidiana + vinheta radial
      const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      bgGrad.addColorStop(0, 'rgba(22, 11, 42, 0.97)');
      bgGrad.addColorStop(0.58, 'rgba(9, 6, 19, 0.98)');
      bgGrad.addColorStop(1, 'rgba(4, 3, 9, 0.99)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Grade técnica sutil
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.075)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 44) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 44) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      }

      // Chuva de zeros e uns em segundo plano (cai na entrada, sobe em antigravidade na saída)
      ctx.font = '700 13px Consolas, ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const rainIntensity = !isExit
        ? (p < 0.76 ? Math.min(1, p / 0.2) : 1 - dissolveP)
        : (p < 0.24 ? (p / 0.24) : (p > 0.80 ? Math.max(0, 1 - (p - 0.80) / 0.20) : 1));

      for (const drop of rainDrops) {
        const speedMul = tp > 0.52 ? 1.85 : 1;
        if (isExit) {
          drop.y -= drop.speed * dt * speedMul;
          if (drop.y + drop.len * 18 < 0) {
            drop.y = H + Math.random() * 140;
          }
        } else {
          drop.y += drop.speed * dt * speedMul;
          if (drop.y - drop.len * 18 > H) {
            drop.y = -Math.random() * 140;
          }
        }
        for (let k = 0; k < drop.len; k++) {
          const yy = isExit ? (drop.y + k * 18) : (drop.y - k * 18);
          if (yy < -16 || yy > H + 16) continue;
          const tailFade = (1 - k / drop.len) * 0.52 * rainIntensity;
          ctx.fillStyle = k === 0
            ? (drop.purple ? 'rgba(216, 180, 254, 0.92)' : 'rgba(134, 239, 172, 0.92)')
            : (drop.purple ? `rgba(168, 85, 247, ${tailFade.toFixed(3)})` : `rgba(34, 197, 94, ${tailFade.toFixed(3)})`);
          const bit = ((Math.floor(elapsed / 95 + k + drop.x) & 1) === 0) ? '0' : '1';
          ctx.fillText(bit, drop.x, yy);
        }
      }

      // Entrada: 0s/1s convergem -> caveira -> expande tomando a tela
      // Saída (inverso): tela tomada -> implosão para a caveira -> caveira se desfaz em 0s/1s voando para fora
      const formP = easeOutCubic((tp - 0.10) / 0.30);
      const takeoverP = tp > 0.50 ? Math.min(1, (tp - 0.50) / 0.25) : 0;
      const scaleBoost = 1 + easeInExpo(takeoverP) * 5.2;

      const baseRadius = Math.min(W, H) * 0.34;
      const cx = W * 0.5;
      const cy = H * 0.47;

      // Glitch horizontal leve enquanto a caveira está estável ou acelerando/implodindo
      const glitchActive = (tp > 0.36 && tp < 0.74) && (Math.sin(elapsed * 0.045) > 0.82);
      const glitchOffset = glitchActive ? (Math.sin(elapsed * 0.21) * 10) : 0;

      // Halo atrás da caveira
      const auraR = baseRadius * (1.1 + takeoverP * 2.2);
      const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, auraR);
      aura.addColorStop(0, `rgba(124, 58, 237, ${(0.24 + takeoverP * 0.36).toFixed(3)})`);
      aura.addColorStop(0.55, `rgba(34, 197, 94, ${(0.12 + takeoverP * 0.22).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, W, H);

      // Renderiza cada dígito 0/1 da caveira
      const fontSize = Math.round(Math.max(10, Math.min(54, (baseRadius / 20) * (0.85 + scaleBoost * 0.35))));
      ctx.font = `800 ${fontSize}px Consolas, ui-monospace, monospace`;

      for (let i = 0; i < skullPoints.length; i++) {
        const pt = skullPoints[i];
        const pxNorm = pt.sx + (pt.nx - pt.sx) * formP;
        const pyNorm = pt.sy + (pt.ny - pt.sy) * formP;

        const x = cx + pxNorm * baseRadius * scaleBoost + (pt.ny > -0.15 && pt.ny < 0.15 ? glitchOffset : 0);
        const y = cy + pyNorm * baseRadius * scaleBoost;
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;

        const bit = (Math.floor(elapsed / (130 - pt.flipSpeed * 8) + pt.phase * 10) & 1) === 0 ? '0' : '1';

        if (pt.kind === 3) {
          // Brilho intenso das pupilas cyber
          const pulse = 0.72 + 0.28 * Math.sin(elapsed * 0.02 + pt.phase);
          ctx.shadowColor = '#a855f7';
          ctx.shadowBlur = 18;
          ctx.fillStyle = `rgba(233, 213, 255, ${pulse.toFixed(3)})`;
          ctx.fillText(bit, x, y);
          ctx.shadowBlur = 0;
        } else if (pt.kind === 2) {
          // Contorno roxo neon
          ctx.fillStyle = takeoverP > 0.35 ? '#c084fc' : '#a855f7';
          ctx.fillText(bit, x, y);
        } else {
          // Corpo principal em verde cyber brilhante
          const shimmer = 0.76 + 0.24 * Math.sin(elapsed * 0.012 + pt.phase);
          ctx.fillStyle = `rgba(74, 222, 128, ${shimmer.toFixed(3)})`;
          ctx.fillText(bit, x, y);
        }
      }

      // Scanline laser varrendo a caveira (topo->base na entrada, base->topo na saída)
      if (tp > 0.28 && tp < 0.66) {
        const scanT = ((tp - 0.28) / 0.38);
        const scanY = cy - baseRadius + scanT * baseRadius * 2;
        const scanGrad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 18);
        scanGrad.addColorStop(0, 'rgba(34, 197, 94, 0)');
        scanGrad.addColorStop(0.5, 'rgba(74, 222, 128, 0.55)');
        scanGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = scanGrad;
        ctx.fillRect(cx - baseRadius * 1.15, scanY - 18, baseRadius * 2.3, 36);
      }

      // Parede densa de 0s e 1s: invade na entrada; sobe em cortina e implode radialmente na saída
      if (tp > 0.55) {
        const floodIn = Math.min(1, (tp - 0.55) / 0.17);
        const floodRadius = easeOutCubic(floodIn) * Math.hypot(W, H) * 0.72;
        const sweepCutoffY = !isExit
          ? (dissolveP > 0 ? easeOutCubic(dissolveP) * H : -20)
          : (p < 0.24 ? (1 - easeOutCubic(p / 0.24)) * H : -20);

        ctx.font = '800 16px Consolas, ui-monospace, monospace';
        for (let row = 0; row < fullGridRows; row++) {
          const gy = row * 24 + 12;
          if (gy < sweepCutoffY) continue;
          for (let col = 0; col < fullGridCols; col++) {
            const gx = col * 24 + 12;
            const dist = Math.hypot(gx - cx, gy - cy);
            if (dist > floodRadius) continue;

            const edgeWave = Math.abs(dist - floodRadius) < 42;
            const bit = ((Math.floor(elapsed / 70 + row * 3 + col * 5) & 1) === 0) ? '0' : '1';
            if (edgeWave) {
              ctx.fillStyle = '#e9d5ff';
            } else if ((row + col) % 4 === 0) {
              ctx.fillStyle = `rgba(168, 85, 247, ${(0.72 * floodIn).toFixed(3)})`;
            } else {
              ctx.fillStyle = `rgba(34, 197, 94, ${(0.82 * floodIn).toFixed(3)})`;
            }
            ctx.fillText(bit, gx, gy);
          }
        }

        // Onda de choque anelar roxo/verde (expandindo na entrada, contraindo na saída)
        if (floodIn > 0.02 && floodIn < 0.98) {
          ctx.beginPath();
          ctx.arc(cx, cy, floodRadius, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(168, 85, 247, 0.85)';
          ctx.lineWidth = 4;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(0, floodRadius - 12), 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.75)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Texto de terminal abaixo da caveira
      if (!isExit && p > 0.22 && p < 0.70) {
        const fullLabel = '> ACCESSING RATEL // CYBER LAB [ISOLATED]';
        const chars = Math.min(fullLabel.length, Math.floor(((p - 0.22) / 0.26) * fullLabel.length));
        const shown = fullLabel.slice(0, chars) + (Math.floor(elapsed / 220) % 2 === 0 ? '_' : ' ');
        ctx.font = '700 13.5px Consolas, ui-monospace, monospace';
        ctx.fillStyle = '#86efac';
        ctx.fillText(shown, cx, Math.min(H - 42, cy + baseRadius + 46));
      } else if (isExit && p > 0.30 && p < 0.78) {
        const fullLabel = '> DISCONNECTING // CYBER LAB [SEALED]';
        let chars;
        if (p < 0.48) {
          chars = Math.min(fullLabel.length, Math.floor(((p - 0.30) / 0.18) * fullLabel.length));
        } else if (p < 0.65) {
          chars = fullLabel.length;
        } else {
          chars = Math.max(0, Math.floor((1 - (p - 0.65) / 0.13) * fullLabel.length));
        }
        const shown = fullLabel.slice(0, chars) + (Math.floor(elapsed / 220) % 2 === 0 ? '_' : ' ');
        ctx.font = '700 13.5px Consolas, ui-monospace, monospace';
        ctx.fillStyle = '#d8b4fe';
        ctx.fillText(shown, cx, Math.min(H - 42, cy + baseRadius + 46));
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(drawFrame);
  }

  function exit(opts = {}) {
    return run({ ...opts, direction: 'exit' });
  }

  return {
    get active() {
      return active;
    },
    TOTAL_DURATION_MS,
    COMMIT_AT,
    EXIT_COMMIT_AT,
    classifySkullPoint,
    buildBinarySkullPoints,
    run,
    exit
  };
});
