/**
 * Ratel — Núcleo Orbital WebGL (Orbe de Plasma Reativo para Conversação Natural)
 *
 * Inspirado no "Núcleo Orbital" (shader WebGL com plasma giratório, anel equatorial
 * luminoso e paralaxe ao cursor), adaptado às identidades visuais do Ratel:
 * - Padrão: Âmbar / Ouro Fluido
 * - Modo Dark: Carmesim / Rubi Plasma
 * - Modo Anônimo: Prata / Névoa Neutra
 *
 * Inclui fallback automático em Canvas 2D caso o contexto WebGL não esteja disponível
 * e pausa 100% do loop de renderização quando fechado (0% uso de GPU em repouso).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelOrbitalOrb = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const VERT_SRC = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision highp float;
    varying vec2 vUv;
    uniform float uTime;
    uniform vec2 uMouse;
    uniform float uEnergy;
    uniform float uSpeed;
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    uniform vec3 uCoreColor;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = rot * p * 2.05;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      // Paralaxe suave acompanhando o cursor
      p -= uMouse * 0.08;

      float r = length(p);
      float angle = atan(p.y, p.x);

      // Núcleo esférico e anel orbital luminoso + partículas em espiral (Vórtice em Esfera de Vidro)
      float t = uTime * uSpeed;
      vec2 swirlUv = vec2(
        cos(angle + r * 3.1 - t * 1.15) * r * 2.4,
        sin(angle + r * 3.1 - t * 1.15) * r * 2.4
      );
      float plasma = fbm(swirlUv + vec2(t * 0.45, -t * 0.35));
      float plasma2 = fbm(swirlUv * 1.8 - vec2(t * 0.65, t * 0.3));

      // Camada de estrelas/partículas cintilantes em espiral dentro da esfera de vidro
      float spiralArms = sin(angle * 4.0 + r * 9.5 - t * 2.4) * 0.5 + 0.5;
      float starNoise = pow(noise(swirlUv * 9.5 + vec2(t * 0.8, -t * 0.5)), 5.0);
      float vortexParticles = starNoise * spiralArms * (1.25 + 0.85 * uEnergy);

      float sphereRadius = 0.66 + sin(t * 2.2) * 0.015 * uEnergy;
      float sphereMask = smoothstep(sphereRadius + 0.04, sphereRadius - 0.07, r);

      // Reflexo especular de vidro curvo no canto superior esquerdo da esfera
      vec2 specPos = p - vec2(-0.24, 0.28);
      float glassSpec = exp(-dot(specPos, specPos) * 18.0) * 0.48 * sphereMask;

      // Anel equatorial inclinado
      vec2 ringP = vec2(p.x * 0.92 + p.y * 0.22, (p.y * 0.92 - p.x * 0.22) * 2.35);
      float ringDist = abs(length(ringP) - (0.74 + plasma * 0.06));
      float ringGlow = exp(-ringDist * 14.0) * (0.6 + 0.45 * uEnergy);

      // Rim glow atmosférico de vidro refrativo
      float rim = exp(-abs(r - sphereRadius) * 10.0) * (0.72 + 0.48 * uEnergy);
      float outerHalo = exp(-max(0.0, r - 0.42) * 4.2) * 0.48 * (0.6 + 0.5 * uEnergy);

      // Cor interna com núcleo profundo + plasma brilhante + partículas galácticas
      float coreShade = smoothstep(0.0, sphereRadius, r);
      vec3 inner = mix(uCoreColor, uColorA, clamp(plasma * 1.15, 0.0, 1.0));
      inner = mix(inner, uColorB, clamp(plasma2 * coreShade * 1.35, 0.0, 1.0));
      inner += mix(uColorB, vec3(1.0), 0.65) * vortexParticles * 1.9;
      inner += vec3(1.0) * glassSpec;
      inner *= (0.75 + 0.45 * uEnergy);

      vec3 col = inner * sphereMask;
      col += mix(uColorA, uColorB, 0.55) * (rim + outerHalo);
      col += mix(uColorB, vec3(1.0), 0.35) * ringGlow;

      float alpha = clamp(sphereMask + rim * 0.85 + ringGlow * 0.9 + outerHalo * 0.6, 0.0, 1.0);
      alpha *= smoothstep(1.0, 0.82, r);
      gl_FragColor = vec4(col, alpha);
    }
  `;

  function getThemeColors() {
    if (typeof document === 'undefined') {
      return {
        a: [0.95, 0.68, 0.14],
        b: [1.0, 0.87, 0.48],
        core: [0.18, 0.11, 0.04]
      };
    }
    const ds = document.documentElement.dataset;
    if (ds.anonymous === 'true') {
      return {
        a: [0.58, 0.61, 0.68],
        b: [0.82, 0.85, 0.9],
        core: [0.14, 0.15, 0.18]
      };
    }
    if (ds.mode === 'advanced') {
      return {
        a: [0.98, 0.22, 0.34],
        b: [1.0, 0.56, 0.66],
        core: [0.18, 0.03, 0.08]
      };
    }
    return {
      a: [0.92, 0.64, 0.1],
      b: [1.0, 0.86, 0.44],
      core: [0.2, 0.12, 0.03]
    };
  }

  function stateMetrics(state) {
    switch (state) {
      case 'speaking':
        return { energy: 1.35, speed: 1.45 };
      case 'thinking':
        return { energy: 0.95, speed: 1.9 };
      case 'listening':
        return { energy: 1.05, speed: 1.05 };
      case 'paused':
        return { energy: 0.35, speed: 0.4 };
      default:
        return { energy: 0.6, speed: 0.7 };
    }
  }

  function createOrbController(canvas) {
    if (!canvas) {
      return { start() {}, stop() {}, setState() {} };
    }

    let running = false;
    let rafId = null;
    let currentState = 'listening';
    let mouseX = 0;
    let mouseY = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let startTime = performance.now();

    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    let program = null;
    let uniforms = null;

    if (gl) {
      try {
        const compile = (type, src) => {
          const sh = gl.createShader(type);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            gl.deleteShader(sh);
            return null;
          }
          return sh;
        };
        const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
        const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
        if (vs && fs) {
          program = gl.createProgram();
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
              gl.STATIC_DRAW
            );
            const loc = gl.getAttribLocation(program, 'aPos');
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

            uniforms = {
              uTime: gl.getUniformLocation(program, 'uTime'),
              uMouse: gl.getUniformLocation(program, 'uMouse'),
              uEnergy: gl.getUniformLocation(program, 'uEnergy'),
              uSpeed: gl.getUniformLocation(program, 'uSpeed'),
              uColorA: gl.getUniformLocation(program, 'uColorA'),
              uColorB: gl.getUniformLocation(program, 'uColorB'),
              uCoreColor: gl.getUniformLocation(program, 'uCoreColor')
            };
          } else {
            program = null;
          }
        }
      } catch (_) {
        program = null;
      }
    }

    const ctx2d = !program ? canvas.getContext('2d') : null;

    const onPointerMove = (e) => {
      if (!running) return;
      targetMouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetMouseY = -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = Math.max(220, Math.round((canvas.clientWidth || 260) * dpr));
      if (canvas.width !== size || canvas.height !== size) {
        canvas.width = size;
        canvas.height = size;
      }
      if (gl && program) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    }

    let lastOrbAt = 0;
    const ORB_STEP = 1000 / 60;

    function drawFrame(now) {
      if (!running) return;
      rafId = requestAnimationFrame(drawFrame);
      if (lastOrbAt && now - lastOrbAt < ORB_STEP - 0.8) return;
      lastOrbAt = now;

      resize();
      mouseX += (targetMouseX - mouseX) * 0.08;
      mouseY += (targetMouseY - mouseY) * 0.08;

      const elapsed = (now - startTime) * 0.001;
      const metrics = stateMetrics(currentState);
      const colors = getThemeColors();

      if (gl && program && uniforms) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform1f(uniforms.uTime, elapsed);
        gl.uniform2f(uniforms.uMouse, mouseX, mouseY);
        gl.uniform1f(uniforms.uEnergy, metrics.energy);
        gl.uniform1f(uniforms.uSpeed, metrics.speed);
        gl.uniform3fv(uniforms.uColorA, colors.a);
        gl.uniform3fv(uniforms.uColorB, colors.b);
        gl.uniform3fv(uniforms.uCoreColor, colors.core);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (ctx2d) {
        const w = canvas.width;
        const h = canvas.height;
        ctx2d.clearRect(0, 0, w, h);
        const cx = w / 2 + mouseX * 8;
        const cy = h / 2 - mouseY * 8;
        const baseR = w * (0.31 + Math.sin(elapsed * 2.5 * metrics.speed) * 0.015 * metrics.energy);
        const grad = ctx2d.createRadialGradient(cx - baseR * 0.25, cy - baseR * 0.25, baseR * 0.1, cx, cy, baseR * 1.3);
        const toRgb = (c, a) => `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${a})`;
        grad.addColorStop(0, toRgb(colors.b, 0.95));
        grad.addColorStop(0.55, toRgb(colors.a, 0.72));
        grad.addColorStop(1, toRgb(colors.a, 0));
        ctx2d.fillStyle = grad;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, baseR * 1.3, 0, Math.PI * 2);
        ctx2d.fill();
      }
    }

    return {
      start(initialState = 'listening') {
        currentState = initialState;
        if (running) return;
        running = true;
        startTime = performance.now();
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        rafId = requestAnimationFrame(drawFrame);
      },
      stop() {
        running = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        window.removeEventListener('pointermove', onPointerMove);
      },
      setState(nextState) {
        currentState = nextState || 'listening';
      }
    };
  }

  return {
    createOrbController,
    getThemeColors,
    stateMetrics
  };
});
