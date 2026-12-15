/**
 * Ratel — Sensores Ultraleves + HUD Jarvis (Etapa 1 & 2)
 *
 * Integra:
 * - EventBus + FSM validada (7 estados) + Roteador instantâneo de comandos (jarvis-core.js)
 * - Espectro FFT real (64 bandas) via Web Audio API (AnalyserNode) — 0% CPU quando desligado/Turbo
 * - Wake Word contínua ("Ratel") opcional com pausa automática durante fala/geração
 * - Detecção de presença pela webcam em Modo Econômico: câmera 100% DESLIGADA enquanto
 *   o usuário está ativo no PC; só liga 160x120 (1 frame a cada 2.5s) em ociosidade/repouso
 * - Pill discreto na barra superior + Popover com controles rápidos de hardware e log da FSM
 */
(function (root) {
  'use strict';

  const core = root.RatelJarvisCore;
  if (!core) return;

  const {
    JarvisEventBus,
    JarvisState,
    JarvisStateMachine,
    JarvisCommandRouter
  } = core;

  const PREFS_KEY = 'ratel_jarvis_prefs_v1';
  const WAKE_WORD_RE = /\b(?:ratel|rat[eé]l|ratell|jarvis)\b/i;
  const FFT_BINS = 64;
  const IDLE_MS_FOR_WEBCAM = 45000; // 45s sem mexer no mouse/teclado para ativar vigília
  const WEBCAM_INTERVAL_MS = 2500;
  const PRESENCE_CONFIRM_COUNT = 3;
  const GREETING_COOLDOWN_MS = 5 * 60 * 1000;

  const bus = new JarvisEventBus(80);
  const fsm = new JarvisStateMachine(bus, JarvisState.INICIALIZANDO);
  const router = new JarvisCommandRouter();

  const prefs = loadPrefs();
  const logEntries = [];

  let popoverOpen = false;
  let chatDispatchHandler = null;
  let pillEl = null;
  let popoverEl = null;
  let feedbackTimer = null;

  function loadPrefs() {
    const defaults = {
      wakeWord: false,
      fftVisual: false,
      webcamPresence: false,
      speakInstantReplies: true
    };
    try {
      const saved = JSON.parse(root.localStorage?.getItem(PREFS_KEY) || '{}');
      return { ...defaults, ...saved };
    } catch (_) {
      return defaults;
    }
  }

  function savePrefs() {
    try {
      root.localStorage?.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function addLog(tag, message) {
    const time = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    logEntries.unshift({ time, tag, message });
    if (logEntries.length > 24) logEntries.pop();
    bus.emit('system_log', { time, tag, message }, 'hud');
    renderLog();
  }

  function isTurboMode() {
    return document.body?.dataset?.r2Perf === 'turbo';
  }

  function playSoftChime(freq = 660, durationMs = 110) {
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
      setTimeout(() => ctx.close().catch(() => {}), durationMs + 100);
    } catch (_) {}
  }

  // =========================================================================
  // 1. EXECUTOR DE COMANDOS INSTANTÂNEOS (SEM GASTAR IA)
  // =========================================================================
  async function handleInstantCommand(rawText, { speak = false, source = 'chat' } = {}) {
    const match = router.match(rawText);
    if (!match.matched) return { handled: false };

    fsm.transition(JarvisState.PROCESSANDO, `cmd:${match.id}`, { force: true });
    addLog('CMD', `${match.label || match.id} (${source})`);

    let reply = '';
    let spoken = '';
    let ok = true;

    try {
      if (match.action === 'clock_time' || match.action === 'clock_date') {
        reply = match.localText();
        spoken = match.spokenText();
      } else if (root.ratelDesktop && typeof root.ratelDesktop.jarvisExecute === 'function') {
        const res = await root.ratelDesktop.jarvisExecute(match.action, match.params);
        ok = Boolean(res && res.ok);
        reply = (res && res.message) || 'Comando executado.';
        spoken = (res && res.spoken) || reply.replace(/\*\*/g, '');
      } else {
        ok = false;
        reply = 'Comandos nativos de hardware exigem o aplicativo desktop Ratel.';
        spoken = reply;
      }

      bus.emit('command_executed', { id: match.id, ok, reply, source }, 'router');
      showPopoverFeedback(reply.replace(/\*\*/g, ''));

      if (speak && spoken && root.RatelVoice && typeof root.RatelVoice.speak === 'function') {
        fsm.transition(JarvisState.FALANDO, 'tts_instant', { force: true });
        await root.RatelVoice.speak(spoken, { id: `jarvis-${Date.now()}` }).catch(() => {});
      }

      fsm.transition(
        prefs.wakeWord ? JarvisState.ATIVADO : JarvisState.REPOUSO,
        'cmd_done',
        { force: true }
      );
      return { handled: true, ok, id: match.id, reply, spoken };
    } catch (err) {
      fsm.transition(JarvisState.ERRO, err.message || 'cmd_error', { force: true });
      addLog('ERRO', err.message || 'Falha no comando');
      setTimeout(() => fsm.transition(JarvisState.REPOUSO, 'recover', { force: true }), 1500);
      return {
        handled: true,
        ok: false,
        id: match.id,
        reply: `Não foi possível executar o comando: ${err.message || 'erro desconhecido'}`
      };
    }
  }

  // =========================================================================
  // 2. ESPECTRO FFT REAL (64 BANDAS VIA WEB AUDIO API)
  // =========================================================================
  const fftEngine = {
    active: false,
    stream: null,
    audioCtx: null,
    analyser: null,
    freqBins: new Uint8Array(FFT_BINS),
    smoothed: new Float32Array(FFT_BINS),
    rafId: 0,
    lastFrameTs: 0,

    async start() {
      if (this.active) return true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        addLog('FFT', 'API de microfone indisponível');
        return false;
      }
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          },
          video: false
        });
        const AC = root.AudioContext || root.webkitAudioContext;
        this.audioCtx = new AC();
        const source = this.audioCtx.createMediaStreamSource(this.stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256; // 128 bins -> usamos 64 bandas úteis de voz
        this.analyser.smoothingTimeConstant = 0.78;
        source.connect(this.analyser);
        this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);
        this.active = true;
        addLog('FFT', 'Espectro 64 bandas ativo (Web Audio)');
        this._scheduleFrame();
        updatePillVisual();
        return true;
      } catch (err) {
        addLog('FFT', `Sem acesso ao microfone: ${err.message || 'negado'}`);
        this.stop();
        return false;
      }
    },

    stop() {
      this.active = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => {
          try { t.stop(); } catch (_) {}
        });
        this.stream = null;
      }
      if (this.audioCtx) {
        try { this.audioCtx.close(); } catch (_) {}
        this.audioCtx = null;
      }
      this.analyser = null;
      this.smoothed.fill(0);
      this._drawIdle();
      updatePillVisual();
    },

    _scheduleFrame() {
      if (!this.active) return;
      this.rafId = requestAnimationFrame((ts) => {
        if (!this.active) return;
        // Limita a ~28 FPS e pausa em Turbo ou aba oculta
        if (!document.hidden && !isTurboMode() && ts - this.lastFrameTs >= 35) {
          this.lastFrameTs = ts;
          this._tick();
        }
        this._scheduleFrame();
      });
    },

    _tick() {
      if (!this.analyser) return;
      this.analyser.getByteFrequencyData(this.freqBins);

      // Atualiza mini-barras no pill (4 bandas resumidas)
      if (pillEl) {
        const bars = pillEl.querySelectorAll('.r2-jarvis-mini-bars i');
        if (bars.length === 4) {
          const idxs = [2, 8, 18, 34];
          for (let i = 0; i < 4; i++) {
            const val = this.freqBins[idxs[i]] || 0;
            const h = Math.max(3, Math.min(12, Math.round((val / 255) * 12) + 2));
            bars[i].style.height = `${h}px`;
          }
        }
      }

      if (!popoverOpen || !popoverEl) return;
      const canvas = popoverEl.querySelector('#r2-jp-fft-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const midY = h * 0.56;
      ctx.clearRect(0, 0, w, h);

      const barW = w / FFT_BINS;
      const center = FFT_BINS / 2;

      for (let i = 0; i < FFT_BINS; i++) {
        const raw = this.freqBins[i] || 0;
        this.smoothed[i] = this.smoothed[i] * 0.65 + raw * 0.35;
        const dist = Math.abs(i - center) / center;
        const envelope = Math.max(0.25, 1 - Math.pow(dist, 1.5) * 0.65);
        const amp = (this.smoothed[i] / 255) * (h * 0.48) * envelope;
        const barH = Math.max(2, amp);
        const x = i * barW + 1;

        ctx.fillStyle = amp > 18 ? '#22d3ee' : '#0284c7';
        ctx.fillRect(x, midY - barH, Math.max(1.5, barW - 1.5), barH);

        // Reflexo inferior sutil estilo HUD Jarvis
        ctx.fillStyle = 'rgba(6, 182, 212, 0.24)';
        ctx.fillRect(x, midY + 1, Math.max(1.5, barW - 1.5), barH * 0.35);
      }
    },

    _drawIdle() {
      if (pillEl) {
        pillEl.querySelectorAll('.r2-jarvis-mini-bars i').forEach((b) => {
          b.style.height = '3px';
        });
      }
      if (!popoverEl) return;
      const canvas = popoverEl.querySelector('#r2-jp-fft-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
      const barW = w / FFT_BINS;
      for (let i = 0; i < FFT_BINS; i++) {
        ctx.fillRect(i * barW + 1, h * 0.55, Math.max(1.5, barW - 1.5), 2);
      }
    }
  };

  // =========================================================================
  // 3. WAKE WORD CONTÍNUA ("RATEL") COM AUTO-PAUSA
  // =========================================================================
  const wakeWordEngine = {
    enabled: false,
    loopToken: 0,
    activatedUntil: 0,
    browserRec: null,

    async start() {
      if (this.enabled) return;
      this.enabled = true;
      const token = ++this.loopToken;
      fsm.transition(JarvisState.REPOUSO, 'wakeword_on', { force: true });
      addLog('VOZ', 'Wake Word "Ratel" ligada (aguardando em repouso)');
      updatePillVisual();

      if (prefs.fftVisual) {
        fftEngine.start();
      }
      this._loop(token);
    },

    async stop() {
      if (!this.enabled) return;
      this.enabled = false;
      this.loopToken++;
      this.activatedUntil = 0;
      if (this.browserRec) {
        try { this.browserRec.stop(); } catch (_) {}
        this.browserRec = null;
      }
      if (root.ratelDesktop && typeof root.ratelDesktop.voiceListenStop === 'function') {
        root.ratelDesktop.voiceListenStop().catch(() => {});
      }
      if (!prefs.fftVisual) fftEngine.stop();
      fsm.transition(JarvisState.REPOUSO, 'wakeword_off', { force: true });
      addLog('VOZ', 'Wake Word desligada');
      updatePillVisual();
    },

    _shouldPause() {
      if (root.RatelVoice?.getState?.().isSpeaking) return true;
      if (root.RatelVoice?.getState?.().isListening) return true;
      if (root.RatelNaturalConversation?.isActive?.()) return true;
      if (root.__ratelAiBusy) return true;
      return false;
    },

    async _captureOnce() {
      if (root.ratelDesktop && typeof root.ratelDesktop.voiceListenStart === 'function') {
        const res = await root.ratelDesktop.voiceListenStart({
          lang: 'pt-BR',
          fastSilence: true
        });
        if (res && res.ok) return String(res.text || '').trim();
        return '';
      }

      const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
      if (!SR) return '';
      return new Promise((resolve) => {
        try {
          const rec = new SR();
          this.browserRec = rec;
          rec.lang = 'pt-BR';
          rec.interimResults = false;
          rec.continuous = false;
          let resolved = false;
          const done = (val) => {
            if (resolved) return;
            resolved = true;
            this.browserRec = null;
            resolve(val || '');
          };
          rec.onresult = (ev) => {
            const text = ev.results?.[0]?.[0]?.transcript || '';
            done(text.trim());
          };
          rec.onerror = () => done('');
          rec.onend = () => done('');
          rec.start();
        } catch (_) {
          resolve('');
        }
      });
    },

    async _loop(token) {
      while (this.enabled && token === this.loopToken) {
        if (this._shouldPause()) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }

        const isAwakeWindow = Date.now() < this.activatedUntil;
        if (isAwakeWindow) {
          fsm.transition(JarvisState.OUVINDO, 'awake_window', { force: true });
        } else if (fsm.state !== JarvisState.REPOUSO) {
          fsm.transition(JarvisState.REPOUSO, 'standby_listen', { force: true });
        }

        let heard = '';
        try {
          heard = await this._captureOnce();
        } catch (_) {
          heard = '';
        }

        if (!this.enabled || token !== this.loopToken) break;
        if (!heard) {
          if (isAwakeWindow && Date.now() >= this.activatedUntil) {
            fsm.transition(JarvisState.REPOUSO, 'silence_timeout', { force: true });
          }
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }

        const hasWake = WAKE_WORD_RE.test(heard);
        if (!isAwakeWindow && !hasWake) {
          continue;
        }

        const remainder = heard.replace(WAKE_WORD_RE, '').replace(/^[,:\s-]+/, '').trim();
        bus.emit('wake_word', { heard, remainder }, 'voice');

        if (!remainder) {
          // Só chamou "Ratel" -> acorda e espera o comando por 12s
          this.activatedUntil = Date.now() + 12000;
          fsm.transition(JarvisState.ATIVADO, 'wake_word_detected', { force: true });
          addLog('WAKE', `Ativado por "${heard}"`);
          playSoftChime(740, 120);
          if (prefs.speakInstantReplies && root.RatelVoice?.speak) {
            fsm.transition(JarvisState.FALANDO, 'wake_ack', { force: true });
            await root.RatelVoice.speak('Sim?', { id: `wake-${Date.now()}` }).catch(() => {});
          }
          continue;
        }

        // Veio comando junto ("Ratel aumentar volume" ou pergunta)
        this.activatedUntil = Date.now() + 10000;
        addLog('WAKE', `Comando ouvido: "${remainder}"`);
        playSoftChime(820, 90);

        const localRes = await handleInstantCommand(remainder, {
          speak: prefs.speakInstantReplies,
          source: 'wake-word'
        });

        if (!localRes.handled && typeof chatDispatchHandler === 'function') {
          fsm.transition(JarvisState.PROCESSANDO, 'dispatch_ai', { force: true });
          try {
            chatDispatchHandler(remainder, { fromWakeWord: true });
          } catch (_) {}
          // Aguarda um pouco para o chat entrar em modo busy
          await new Promise((r) => setTimeout(r, 1200));
        }
      }
    }
  };

  // =========================================================================
  // 4. WEBCAM DE PRESENÇA INTELIGENTE (CÂMERA DESLIGADA ENQUANTO ATIVO)
  // =========================================================================
  const webcamPresence = {
    enabled: false,
    watching: false,
    present: true,
    statusText: 'Desligada (0% CPU)',
    lastActivityTs: Date.now(),
    lastGreetingTs: 0,
    confirmHits: 0,
    prevLuma: null,
    idleTimer: null,
    scanTimer: null,
    stream: null,
    videoEl: null,
    canvasEl: null,
    faceDetector: null,

    _onUserActivity: null,

    enable() {
      if (this.enabled) return;
      this.enabled = true;
      this.present = true;
      this.lastActivityTs = Date.now();
      this._setStatus('Ativo no PC · câmera desligada (0% CPU)');
      addLog('VISÃO', 'Presença inteligente ativada (câmera só liga em ociosidade)');

      let lastBump = 0;
      this._onUserActivity = () => {
        const now = Date.now();
        if (now - lastBump < 2000) return;
        lastBump = now;
        this.lastActivityTs = now;
        if (this.watching) {
          // Usuário mexeu no mouse/teclado -> desliga a webcam imediatamente!
          this._stopCamera('Atividade detectada · câmera desligada');
          this.present = true;
        }
      };

      window.addEventListener('pointermove', this._onUserActivity, { passive: true });
      window.addEventListener('keydown', this._onUserActivity, { passive: true });
      window.addEventListener('mousedown', this._onUserActivity, { passive: true });

      this.idleTimer = setInterval(() => {
        if (!this.enabled || this.watching) return;
        if (Date.now() - this.lastActivityTs >= IDLE_MS_FOR_WEBCAM) {
          this.enterStandbyWatch('inatividade');
        }
      }, 5000);

      updatePillVisual();
    },

    disable() {
      this.enabled = false;
      if (this.idleTimer) {
        clearInterval(this.idleTimer);
        this.idleTimer = null;
      }
      if (this._onUserActivity) {
        window.removeEventListener('pointermove', this._onUserActivity);
        window.removeEventListener('keydown', this._onUserActivity);
        window.removeEventListener('mousedown', this._onUserActivity);
        this._onUserActivity = null;
      }
      this._stopCamera('Desligada (0% CPU)');
      addLog('VISÃO', 'Presença por webcam desligada');
      updatePillVisual();
    },

    async enterStandbyWatch(reason = 'manual') {
      if (!this.enabled || this.watching) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this._setStatus('Webcam indisponível neste ambiente');
        return;
      }
      this.present = false;
      this.confirmHits = 0;
      this.prevLuma = null;
      fsm.transition(JarvisState.REPOUSO, `webcam_watch:${reason}`, { force: true });

      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 160 }, height: { ideal: 120 }, frameRate: { ideal: 5, max: 10 } },
          audio: false
        });
        this.videoEl = document.createElement('video');
        this.videoEl.muted = true;
        this.videoEl.playsInline = true;
        this.videoEl.srcObject = this.stream;
        await this.videoEl.play().catch(() => {});

        this.canvasEl = document.createElement('canvas');
        this.canvasEl.width = 80;
        this.canvasEl.height = 60;

        if (typeof root.FaceDetector === 'function' && !this.faceDetector) {
          try {
            this.faceDetector = new root.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
          } catch (_) {
            this.faceDetector = null;
          }
        }

        this.watching = true;
        this._setStatus('Em repouso · vigiando presença (1 frame / 2.5s)');
        addLog('VISÃO', `Modo repouso (${reason}) — monitorando retorno`);

        this.scanTimer = setInterval(() => this._scanFrame(), WEBCAM_INTERVAL_MS);
        updatePillVisual();
      } catch (err) {
        this._stopCamera(`Permissão negada ou câmera ocupada (${err.name || 'erro'})`);
        addLog('VISÃO', `Não foi possível abrir webcam: ${err.message || err.name}`);
      }
    },

    _stopCamera(nextStatus = 'Desligada (0% CPU)') {
      this.watching = false;
      if (this.scanTimer) {
        clearInterval(this.scanTimer);
        this.scanTimer = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => {
          try { t.stop(); } catch (_) {}
        });
        this.stream = null;
      }
      if (this.videoEl) {
        try { this.videoEl.srcObject = null; } catch (_) {}
        this.videoEl = null;
      }
      this.prevLuma = null;
      this._setStatus(nextStatus);
      updatePillVisual();
    },

    async _scanFrame() {
      if (!this.watching || !this.videoEl || !this.canvasEl) return;
      if (this.videoEl.readyState < 2) return;

      const ctx = this.canvasEl.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(this.videoEl, 0, 0, 80, 60);

      let detected = false;
      if (this.faceDetector) {
        try {
          const faces = await this.faceDetector.detect(this.canvasEl);
          detected = Array.isArray(faces) && faces.length > 0;
        } catch (_) {
          this.faceDetector = null;
        }
      }

      if (!detected && !this.faceDetector) {
        // Fallback ultraleve em JS: verifica região central (rosto) por tom de pele + movimento
        const img = ctx.getImageData(18, 8, 44, 44).data;
        let skinPixels = 0;
        let totalLuma = 0;
        const pixels = img.length / 4;
        for (let i = 0; i < img.length; i += 4) {
          const r = img[i];
          const g = img[i + 1];
          const b = img[i + 2];
          totalLuma += 0.299 * r + 0.587 * g + 0.114 * b;
          if (r > 70 && g > 35 && b > 20 && r > g && r > b && Math.abs(r - g) > 12) {
            skinPixels++;
          }
        }
        const avgLuma = totalLuma / pixels;
        const skinRatio = skinPixels / pixels;
        const delta = this.prevLuma === null ? 0 : Math.abs(avgLuma - this.prevLuma);
        this.prevLuma = avgLuma;
        detected = skinRatio > 0.14 && (delta > 1.2 || this.confirmHits > 0);
      }

      if (detected) {
        this.confirmHits++;
        if (this.confirmHits >= PRESENCE_CONFIRM_COUNT && !this.present) {
          this.present = true;
          this.lastActivityTs = Date.now();
          this._stopCamera('Presença confirmada · câmera desligada');
          fsm.transition(JarvisState.ATIVADO, 'presence_detected', { force: true });
          bus.emit('presence_detected', { timestamp: Date.now() }, 'vision');
          addLog('VISÃO', 'Presença detectada — Bem-vindo de volta!');
          showPopoverFeedback('👁️ Presença detectada — Bem-vindo de volta!');

          if (
            prefs.speakInstantReplies &&
            Date.now() - this.lastGreetingTs > GREETING_COOLDOWN_MS &&
            root.RatelVoice?.speak
          ) {
            this.lastGreetingTs = Date.now();
            fsm.transition(JarvisState.FALANDO, 'presence_greet', { force: true });
            root.RatelVoice.speak('Bem-vindo de volta!', { id: `greet-${Date.now()}` })
              .catch(() => {})
              .finally(() => {
                fsm.transition(JarvisState.ATIVADO, 'greet_done', { force: true });
              });
          }
        }
      } else {
        this.confirmHits = Math.max(0, this.confirmHits - 1);
      }
    },

    _setStatus(text) {
      this.statusText = text;
      if (popoverEl) {
        const el = popoverEl.querySelector('#r2-jp-webcam-status');
        if (el) el.textContent = text;
      }
    }
  };

  // =========================================================================
  // 5. HUD PILL + POPOVER DE CONTROLE JARVIS
  // =========================================================================
  function showPopoverFeedback(text) {
    if (!popoverEl) return;
    const box = popoverEl.querySelector('#r2-jp-feedback');
    if (!box) return;
    box.textContent = text;
    box.hidden = false;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      box.hidden = true;
    }, 6500);
  }

  function renderLog() {
    if (!popoverEl) return;
    const box = popoverEl.querySelector('#r2-jp-log');
    if (!box) return;
    if (!logEntries.length) {
      box.innerHTML = '<div class="r2-jp-log-item">Nenhum evento ainda.</div>';
      return;
    }
    box.innerHTML = logEntries
      .slice(0, 12)
      .map(
        (e) =>
          `<div class="r2-jp-log-item">${e.time} <b>[${e.tag}]</b> ${escapeHtml(e.message)}</div>`
      )
      .join('');
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function updatePillVisual() {
    const meta = fsm.getMeta();
    const anySensor = Boolean(wakeWordEngine.enabled || fftEngine.active || webcamPresence.enabled);

    if (pillEl) {
      pillEl.dataset.fsm = fsm.state;
      pillEl.classList.toggle('active-sensor', anySensor);
      const dot = pillEl.querySelector('.r2-jarvis-dot');
      if (dot) dot.style.background = meta.color;
      const lbl = pillEl.querySelector('.r2-jarvis-lbl');
      if (lbl) {
        lbl.textContent = wakeWordEngine.enabled
          ? `JARVIS · ${meta.short}`
          : anySensor
            ? `JARVIS · ON`
            : 'JARVIS';
      }
    }

    if (popoverEl) {
      const badge = popoverEl.querySelector('#r2-jp-fsm-badge');
      if (badge) {
        badge.innerHTML = `<span class="r2-jarvis-dot" style="background:${meta.color}"></span>${meta.label.toUpperCase()}`;
      }
      const cap = popoverEl.querySelector('#r2-jp-fft-caption');
      if (cap) {
        cap.textContent = fftEngine.active
          ? isTurboMode()
            ? 'FFT PAUSADO (MODO TURBO)'
            : 'FFT 64 BANDAS · AO VIVO'
          : 'FFT 64 BANDAS · EM REPOUSO (0% CPU)';
      }
    }
  }

  function buildPopover() {
    if (popoverEl) return;
    const pop = document.createElement('section');
    pop.id = 'r2-jarvis-popover';
    pop.className = 'r2-jarvis-popover';
    pop.hidden = true;
    pop.setAttribute('aria-label', 'Painel Jarvis: FSM, Sensores e Hardware');
    pop.innerHTML = `
      <div class="r2-jp-head">
        <div class="r2-jp-title">⚡ Núcleo Jarvis</div>
        <span class="r2-jp-fsm-badge" id="r2-jp-fsm-badge">REPOUSO</span>
        <button type="button" class="r2-jp-close" id="r2-jp-close" aria-label="Fechar painel Jarvis">✕</button>
      </div>

      <div class="r2-jp-fft-box">
        <canvas class="r2-jp-fft-canvas" id="r2-jp-fft-canvas" width="336" height="82"></canvas>
        <span class="r2-jp-fft-caption" id="r2-jp-fft-caption">FFT 64 BANDAS · EM REPOUSO (0% CPU)</span>
      </div>

      <div class="r2-jp-section">
        <div class="r2-jp-eyebrow">Sensores Opcionais (Modo Leve)</div>

        <label class="r2-jp-toggle-row">
          <div class="r2-jp-toggle-meta">
            <strong>🎙️ Wake Word ("Ratel")</strong>
            <span>Escuta em repouso · pausa ao falar/gerar IA</span>
          </div>
          <input type="checkbox" class="r2-jp-switch" id="r2-jp-wake-toggle" ${prefs.wakeWord ? 'checked' : ''}>
        </label>

        <label class="r2-jp-toggle-row">
          <div class="r2-jp-toggle-meta">
            <strong>📊 Espectro FFT 64 Bandas</strong>
            <span>Web Audio nativo · pausa no Modo Turbo</span>
          </div>
          <input type="checkbox" class="r2-jp-switch" id="r2-jp-fft-toggle" ${prefs.fftVisual ? 'checked' : ''}>
        </label>

        <div class="r2-jp-toggle-row" style="flex-direction:column;align-items:stretch;">
          <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;">
            <div class="r2-jp-toggle-meta">
              <strong>📷 Presença por Webcam</strong>
              <span>Câmera 100% desligada enquanto você usa o PC</span>
            </div>
            <input type="checkbox" class="r2-jp-switch" id="r2-jp-webcam-toggle" ${prefs.webcamPresence ? 'checked' : ''}>
          </label>
          <div class="r2-jp-webcam-foot">
            <span id="r2-jp-webcam-status">${webcamPresence.statusText}</span>
            <button type="button" class="r2-jp-mini-btn" id="r2-jp-webcam-sleep">Entrar em repouso</button>
          </div>
        </div>
      </div>

      <div class="r2-jp-section">
        <div class="r2-jp-eyebrow">Controles Instantâneos (0ms · Sem IA)</div>
        <div class="r2-jp-actions">
          <button type="button" class="r2-jp-act" data-jcmd="diminuir volume">🔉 -Vol</button>
          <button type="button" class="r2-jp-act" data-jcmd="aumentar volume">🔊 +Vol</button>
          <button type="button" class="r2-jp-act" data-jcmd="mutar">🔇 Mudo</button>
          <button type="button" class="r2-jp-act" data-jcmd="status do pc">💻 Status</button>
          <button type="button" class="r2-jp-act" data-jcmd="musica anterior">⏮️ Ant</button>
          <button type="button" class="r2-jp-act" data-jcmd="tocar musica">⏯️ Play</button>
          <button type="button" class="r2-jp-act" data-jcmd="proxima musica">⏭️ Próx</button>
          <button type="button" class="r2-jp-act" data-jcmd="modo dev">⚡ Dev</button>
          <button type="button" class="r2-jp-act" data-jcmd="diminuir brilho">🔅 -Brilho</button>
          <button type="button" class="r2-jp-act" data-jcmd="aumentar brilho">🔆 +Brilho</button>
          <button type="button" class="r2-jp-act" data-jcmd="abrir spotify">🎵 Spotify</button>
          <button type="button" class="r2-jp-act" data-jcmd="que horas sao">🕒 Hora</button>
        </div>
        <div class="r2-jp-feedback" id="r2-jp-feedback" hidden></div>
      </div>

      <div class="r2-jp-section" style="margin-bottom:0">
        <div class="r2-jp-eyebrow">Log EventBus / FSM</div>
        <div class="r2-jp-log" id="r2-jp-log"></div>
      </div>
    `;

    document.body.appendChild(pop);
    popoverEl = pop;

    pop.querySelector('#r2-jp-close').addEventListener('click', () => togglePopover(false));

    pop.querySelector('#r2-jp-wake-toggle').addEventListener('change', (ev) => {
      prefs.wakeWord = Boolean(ev.target.checked);
      savePrefs();
      if (prefs.wakeWord) wakeWordEngine.start();
      else wakeWordEngine.stop();
    });

    pop.querySelector('#r2-jp-fft-toggle').addEventListener('change', (ev) => {
      prefs.fftVisual = Boolean(ev.target.checked);
      savePrefs();
      if (prefs.fftVisual) fftEngine.start();
      else fftEngine.stop();
    });

    pop.querySelector('#r2-jp-webcam-toggle').addEventListener('change', (ev) => {
      prefs.webcamPresence = Boolean(ev.target.checked);
      savePrefs();
      if (prefs.webcamPresence) webcamPresence.enable();
      else webcamPresence.disable();
    });

    pop.querySelector('#r2-jp-webcam-sleep').addEventListener('click', () => {
      if (!webcamPresence.enabled) {
        prefs.webcamPresence = true;
        savePrefs();
        const chk = pop.querySelector('#r2-jp-webcam-toggle');
        if (chk) chk.checked = true;
        webcamPresence.enable();
      }
      webcamPresence.enterStandbyWatch('manual');
    });

    pop.querySelectorAll('.r2-jp-act[data-jcmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handleInstantCommand(btn.dataset.jcmd, { speak: false, source: 'hud' });
      });
    });

    document.addEventListener('click', (ev) => {
      if (!popoverOpen) return;
      if (pop.contains(ev.target) || (pillEl && pillEl.contains(ev.target))) return;
      togglePopover(false);
    });

    fftEngine._drawIdle();
    renderLog();
    updatePillVisual();
  }

  function togglePopover(force) {
    buildPopover();
    popoverOpen = typeof force === 'boolean' ? force : !popoverOpen;
    popoverEl.hidden = !popoverOpen;
    if (popoverOpen) {
      updatePillVisual();
      renderLog();
      if (!fftEngine.active) fftEngine._drawIdle();
    }
  }

  function mountPill() {
    if (document.getElementById('r2-jarvis-pill')) {
      pillEl = document.getElementById('r2-jarvis-pill');
      return;
    }
    const topHeader = document.querySelector('header.top');
    if (!topHeader) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'r2-jarvis-pill';
    btn.className = 'r2-jarvis-pill';
    btn.title = 'Núcleo Jarvis — Comandos instantâneos, FSM, Wake Word, FFT e Presença';
    btn.innerHTML = `
      <span class="r2-jarvis-dot" aria-hidden="true"></span>
      <span class="r2-jarvis-lbl">JARVIS</span>
      <span class="r2-jarvis-mini-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    `;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      togglePopover();
    });

    const anchor = document.getElementById('btn-anon-top') || document.getElementById('btn-export');
    if (anchor && anchor.parentNode === topHeader) {
      topHeader.insertBefore(btn, anchor);
    } else {
      topHeader.appendChild(btn);
    }
    pillEl = btn;
    updatePillVisual();
  }

  // Sincronização com mudanças de estado da FSM e eventos do Ratel
  bus.on('state_changed', (ev) => {
    addLog('FSM', `${ev.from || 'BOOT'} → ${ev.to}${ev.reason ? ` (${ev.reason})` : ''}`);
    updatePillVisual();
  });

  function init() {
    mountPill();
    buildPopover();
    fsm.transition(JarvisState.REPOUSO, 'ready', { force: true });

    // Caso o Ratel 2.0 injete pills depois, garante que o pill Jarvis siga montado
    setTimeout(mountPill, 900);

    // Restaura sensores salvos apenas se o usuário tiver ativado explicitamente antes
    if (prefs.fftVisual) fftEngine.start();
    if (prefs.wakeWord) wakeWordEngine.start();
    if (prefs.webcamPresence) webcamPresence.enable();

    // Limpa microfone/câmera ao fechar janela
    window.addEventListener('beforeunload', () => {
      wakeWordEngine.stop();
      fftEngine.stop();
      webcamPresence.disable();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  // API pública para integração com app.js e diagnósticos
  root.RatelJarvis = {
    bus,
    fsm,
    router,
    handleInstantCommand,
    setChatDispatcher(fn) {
      chatDispatchHandler = typeof fn === 'function' ? fn : null;
    },
    notifyAiBusy(isBusy) {
      root.__ratelAiBusy = Boolean(isBusy);
      if (isBusy) {
        fsm.transition(JarvisState.PROCESSANDO, 'ai_stream', { force: true });
      } else if (fsm.state === JarvisState.PROCESSANDO) {
        fsm.transition(
          wakeWordEngine.enabled ? JarvisState.ATIVADO : JarvisState.REPOUSO,
          'ai_done',
          { force: true }
        );
      }
    },
    notifyVoiceState(vState) {
      if (!vState) return;
      if (vState.isSpeaking) {
        fsm.transition(JarvisState.FALANDO, 'voice_tts', { force: true });
      } else if (vState.isListening) {
        fsm.transition(JarvisState.OUVINDO, 'voice_stt', { force: true });
      } else if (fsm.state === JarvisState.FALANDO || fsm.state === JarvisState.OUVINDO) {
        fsm.transition(
          wakeWordEngine.enabled ? JarvisState.ATIVADO : JarvisState.REPOUSO,
          'voice_idle',
          { force: true }
        );
      }
    },
    togglePopover,
    getState() {
      return {
        fsm: fsm.state,
        wakeWord: wakeWordEngine.enabled,
        fftActive: fftEngine.active,
        webcamEnabled: webcamPresence.enabled,
        webcamWatching: webcamPresence.watching
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
