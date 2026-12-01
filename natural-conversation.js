/**
 * Ratel — Conversação Natural (Voz em Tempo Real estilo Humano)
 *
 * Projetado para conversas fluidas e leves:
 * - Respostas curtas, resumidas e faladas em português natural (sem Markdown ou textões)
 * - Streaming TTS por frase: começa a falar assim que a primeira frase é gerada
 * - Loop contínuo mãos-livres (Ouvir -> Pensar -> Falar -> Ouvir) com interrupção instantânea (Barge-in)
 * - Processamento otimizado na GPU/CPU (`think: false`, `numPredict` reduzido, histórico enxuto)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelNaturalConversation = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const CONCISENESS_PROFILES = {
    curta: {
      id: 'curta',
      label: 'Ultra-curta (1–2 frases)',
      numPredict: 95,
      maxHistory: 8,
      temperature: 0.65,
      prompt:
        'Você é o Ratel em uma conversa de voz ao vivo com um humano. ' +
        'Responda em português brasileiro falado, de forma natural, amigável, bem curta e resumida: no máximo 1 ou 2 frases curtas (até 30 palavras). ' +
        'Nunca use Markdown, asteriscos, listas, códigos ou emojis. Vá direto ao ponto como um amigo conversando pessoalmente.'
    },
    conversacional: {
      id: 'conversacional',
      label: 'Natural (2–3 frases)',
      numPredict: 165,
      maxHistory: 10,
      temperature: 0.72,
      prompt:
        'Você é o Ratel em uma conversa de voz ao vivo com um humano. ' +
        'Fale em português brasileiro coloquial e natural, de forma clara e resumida: no máximo 2 ou 3 frases curtas (até 55 palavras). ' +
        'Nunca use Markdown, asteriscos, listas numeradas, títulos ou emojis. Mantenha o ritmo fluido de um bate-papo humano e, quando fizer sentido, devolva uma pergunta curta para continuar a conversa.'
    }
  };

  const GOODBYE_REGEX =
    /^(?:tchau|adeus|at[eé]\s+logo|at[eé]\s+mais|encerrar\s+conversa|parar\s+conversa|pode\s+encerrar|sair\s+da\s+conversa)(?:\s+ratel)?[.!?\s]*$/i;

  function buildNaturalSystemPrompt(profileId = 'curta', baseSystemPrompt = '') {
    const profile = CONCISENESS_PROFILES[profileId] || CONCISENESS_PROFILES.curta;
    const base = String(baseSystemPrompt || '').trim();
    if (!base) return profile.prompt;
    return `${profile.prompt}\n\nContexto adicional do projeto (mantenha as respostas curtas e faladas): ${base.slice(0, 500)}`;
  }

  function getProfile(profileId = 'curta') {
    return CONCISENESS_PROFILES[profileId] || CONCISENESS_PROFILES.curta;
  }

  /**
   * Limpa qualquer resto de formatação Markdown para exibir e falar de modo 100% natural.
   */
  function sanitizeSpokenReply(raw = '') {
    return String(raw || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^[\s>*•-]+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Extrai frases completas de um texto em streaming para falar a primeira frase
   * imediatamente sem esperar o final da geração do modelo.
   */
  function extractSpeakableSentences(fullText, alreadySpokenLength = 0) {
    const remaining = String(fullText || '').slice(alreadySpokenLength);
    if (!remaining) return { sentences: [], nextIndex: alreadySpokenLength };

    const sentences = [];
    let consumed = 0;
    const regex = /([^.!?\n]+[.!?\n]+)/g;
    let match;

    while ((match = regex.exec(remaining)) !== null) {
      const piece = sanitizeSpokenReply(match[1]);
      if (piece.length >= 6) {
        sentences.push(piece);
        consumed = match.index + match[0].length;
      }
    }

    return {
      sentences,
      nextIndex: alreadySpokenLength + consumed
    };
  }

  function isGoodbyeCommand(text = '') {
    return GOODBYE_REGEX.test(String(text || '').trim());
  }

  // Estado da sessão ativa no navegador / Electron renderer
  let active = false;
  let state = 'idle'; // 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused'
  let handsFree = true;
  let profileId = 'curta';
  let muted = false;
  let sessionToken = 0;
  let abortStream = null;
  let listenRetryTimer = null;
  let emptyStreak = 0;
  let lastUserLine = '';
  let lastBotLine = '';
  let hostCallbacks = null;
  let transcriptHistory = [];
  let orbController = null;

  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  function ensureOrbController() {
    if (orbController) return orbController;
    const canvas = el('nc-orb-canvas');
    if (canvas && root.RatelOrbitalOrb && typeof root.RatelOrbitalOrb.createOrbController === 'function') {
      orbController = root.RatelOrbitalOrb.createOrbController(canvas);
    }
    return orbController;
  }

  function setStatus(nextState, statusLabel = '') {
    state = nextState;
    const overlay = el('nc-overlay');
    if (overlay) overlay.dataset.state = nextState;
    if (orbController) orbController.setState(nextState);

    const statusEl = el('nc-status-label');
    if (statusEl) {
      const defaults = {
        idle: 'Pronto para conversar',
        listening: 'Ouvindo você… pode falar naturalmente',
        thinking: 'Pensando rapidinho…',
        speaking: 'Ratel falando… (aperte Espaço para interromper)',
        paused: 'Microfone pausado · clique no orbe para falar'
      };
      statusEl.textContent = statusLabel || defaults[nextState] || '';
    }

    const orbBtn = el('nc-orb-btn');
    if (orbBtn) {
      const ariaMap = {
        listening: 'Parar escuta',
        thinking: 'Interromper pensamento e falar',
        speaking: 'Interromper fala do Ratel e falar',
        paused: 'Retomar escuta de voz',
        idle: 'Começar a falar'
      };
      orbBtn.setAttribute('aria-label', ariaMap[nextState] || 'Conversar');
    }

    const talkBtn = el('nc-talk-btn');
    if (talkBtn) {
      if (nextState === 'listening') {
        talkBtn.textContent = '📤 Já falei · Enviar agora';
      } else if (nextState === 'speaking' || nextState === 'thinking') {
        talkBtn.textContent = '✋ Interromper e falar';
      } else {
        talkBtn.textContent = '🎙️ Falar agora';
      }
    }

    const muteBtn = el('nc-mute-btn');
    if (muteBtn) {
      muteBtn.classList.toggle('on', muted);
      muteBtn.textContent = muted ? '🔇 Voz silenciada' : '🔊 Voz ligada';
    }

    const handsBtn = el('nc-handsfree-btn');
    if (handsBtn) {
      handsBtn.classList.toggle('on', handsFree);
      handsBtn.textContent = handsFree ? '🔄 Contínuo: ON' : '🔄 Contínuo: OFF';
    }

    const mainBtn = el('nc-open-btn');
    if (mainBtn) {
      mainBtn.classList.toggle('on', active);
    }
  }

  function renderCaptions() {
    const userEl = el('nc-caption-user');
    const botEl = el('nc-caption-bot');
    if (userEl) {
      userEl.textContent = lastUserLine ? `Você: “${lastUserLine}”` : 'Fale como se estivesse conversando com um amigo.';
    }
    if (botEl) {
      botEl.textContent = lastBotLine || 'Respostas curtas, diretas e em voz natural.';
    }

    const logEl = el('nc-mini-log');
    if (logEl) {
      logEl.replaceChildren();
      for (const item of transcriptHistory.slice(-4)) {
        const row = document.createElement('div');
        row.className = `nc-log-row ${item.role}`;
        const who = document.createElement('strong');
        who.textContent = item.role === 'u' ? 'Você' : 'Ratel';
        const txt = document.createElement('span');
        txt.textContent = item.text;
        row.append(who, txt);
        logEl.append(row);
      }
      logEl.scrollTop = logEl.scrollHeight;
    }
  }

  function clearTimersAndStreams() {
    if (listenRetryTimer) {
      clearTimeout(listenRetryTimer);
      listenRetryTimer = null;
    }
    if (typeof abortStream === 'function') {
      try {
        abortStream();
      } catch (_) {}
      abortStream = null;
    }
  }

  function scheduleNextListen(token, delayMs = 360) {
    if (!active || token !== sessionToken || !handsFree) {
      if (active && token === sessionToken) setStatus('paused');
      return;
    }
    if (listenRetryTimer) clearTimeout(listenRetryTimer);
    listenRetryTimer = setTimeout(() => {
      listenRetryTimer = null;
      if (active && token === sessionToken) {
        listenTurn(token);
      }
    }, delayMs);
  }

  async function speakText(text, token) {
    const cleaned = sanitizeSpokenReply(text);
    if (!cleaned || muted || !root.RatelVoice) return;
    if (!active || token !== sessionToken) return;
    setStatus('speaking');
    try {
      await root.RatelVoice.speak(cleaned, {
        id: `nc-${token}-${Date.now()}`,
        rate: 1.08
      });
    } catch (_) {}
  }

  async function sendTurnToModel(userText, token) {
    const cleanedUser = String(userText || '').trim();
    if (!cleanedUser || !active || token !== sessionToken) return;

    emptyStreak = 0;
    lastUserLine = cleanedUser;
    lastBotLine = '…';
    transcriptHistory.push({ role: 'u', text: cleanedUser });
    renderCaptions();

    // Se o usuário se despedir por voz, responde brevemente e encerra o modo natural
    if (isGoodbyeCommand(cleanedUser)) {
      const bye = 'Combinado! Qualquer coisa é só chamar. Até mais!';
      lastBotLine = bye;
      transcriptHistory.push({ role: 'a', text: bye });
      renderCaptions();
      hostCallbacks?.onTurnComplete?.(cleanedUser, bye);
      await speakText(bye, token);
      if (active && token === sessionToken) close();
      return;
    }

    setStatus('thinking');

    const profile = getProfile(profileId);
    const context = hostCallbacks?.getContext?.() || {};
    const modelName = context.model || 'qwen3.5:4b';
    const historyMsgs = Array.isArray(context.messages) ? context.messages.slice(-profile.maxHistory) : [];
    const messagesWithCurrent = [...historyMsgs, { r: 'u', t: cleanedUser }];
    const systemPrompt = buildNaturalSystemPrompt(profileId, context.systemPrompt || '');

    // Fila incremental de fala por frase durante o streaming
    let spokenOffset = 0;
    const pendingSentences = [];
    let speakingLoopActive = false;
    let streamFinished = false;
    let speakDrainResolver = null;

    async function drainSpeechQueue() {
      if (speakingLoopActive) return;
      speakingLoopActive = true;
      try {
        while (active && token === sessionToken) {
          const nextSentence = pendingSentences.shift();
          if (!nextSentence) {
            if (streamFinished) break;
            await new Promise((r) => setTimeout(r, 80));
            continue;
          }
          if (!muted && root.RatelVoice) {
            setStatus('speaking');
            await root.RatelVoice.speak(nextSentence, {
              id: `nc-stream-${token}`,
              rate: 1.08
            });
          }
        }
      } finally {
        speakingLoopActive = false;
        if (speakDrainResolver) {
          const fn = speakDrainResolver;
          speakDrainResolver = null;
          fn();
        }
      }
    }

    const waitSpeechDrain = () =>
      !speakingLoopActive && pendingSentences.length === 0
        ? Promise.resolve()
        : new Promise((resolve) => {
            speakDrainResolver = resolve;
            drainSpeechQueue();
          });

    if (!root.OllamaClient || typeof root.OllamaClient.streamChat !== 'function') {
      const errMsg = 'O motor de IA local não está conectado no momento.';
      lastBotLine = errMsg;
      renderCaptions();
      setStatus('paused', errMsg);
      return;
    }

    await new Promise((resolve) => {
      abortStream = root.OllamaClient.streamChat({
        model: modelName,
        messages: messagesWithCurrent,
        systemPrompt,
        think: false,
        temperature: profile.temperature,
        numPredict: profile.numPredict,
        maxHistory: profile.maxHistory,
        onChunk: (_delta, fullText) => {
          if (!active || token !== sessionToken) return;
          const cleanLive = sanitizeSpokenReply(fullText);
          if (cleanLive) {
            lastBotLine = cleanLive;
            renderCaptions();
          }

          // Assim que fecha uma frase completa, já começa a falar em tempo real!
          if (!muted && root.RatelVoice) {
            const { sentences, nextIndex } = extractSpeakableSentences(fullText, spokenOffset);
            if (sentences.length) {
              spokenOffset = nextIndex;
              pendingSentences.push(...sentences);
              drainSpeechQueue();
            }
          }
        },
        onDone: async (fullText) => {
          abortStream = null;
          streamFinished = true;
          if (!active || token !== sessionToken) {
            resolve();
            return;
          }

          const finalClean = sanitizeSpokenReply(fullText) || 'Entendi! Pode continuar.';
          lastBotLine = finalClean;
          transcriptHistory.push({ role: 'a', text: finalClean });
          renderCaptions();

          // Sincroniza o turno no chat principal (respeitando Modo Anônimo)
          try {
            hostCallbacks?.onTurnComplete?.(cleanedUser, finalClean);
          } catch (_) {}

          // Fala qualquer resto da última frase que não terminou com pontuação durante o streaming
          const tail = sanitizeSpokenReply(String(fullText || '').slice(spokenOffset));
          if (!muted && root.RatelVoice && tail) {
            pendingSentences.push(tail);
          }

          await waitSpeechDrain();
          resolve();
        },
        onError: async (errObj) => {
          abortStream = null;
          streamFinished = true;
          if (!active || token !== sessionToken) {
            resolve();
            return;
          }
          const msg = (errObj && errObj.message) || 'Não consegui responder agora. Verifique se a IA local está ligada.';
          lastBotLine = msg;
          renderCaptions();
          setStatus('paused', msg);
          resolve();
        }
      });
    });

    if (active && token === sessionToken && state !== 'paused') {
      scheduleNextListen(token, 380);
    }
  }

  async function listenTurn(token) {
    if (!active || token !== sessionToken) return;
    if (!root.RatelVoice) {
      setStatus('paused', 'Módulo de voz indisponível. Você pode digitar abaixo.');
      return;
    }

    setStatus('listening');

    const res = await root.RatelVoice.startListening({
      targetId: 'nc-natural-mic',
      lang: 'pt-BR',
      fastSilence: true
    });

    if (!active || token !== sessionToken) return;

    if (res && res.ok && res.text) {
      await sendTurnToModel(res.text, token);
      return;
    }

    if (res && res.empty) {
      emptyStreak++;
      if (handsFree && emptyStreak < 2) {
        setStatus('listening', 'Não ouvi ainda… pode falar quando quiser.');
        scheduleNextListen(token, 260);
      } else {
        emptyStreak = 0;
        setStatus('paused', 'Aguardando você · clique no orbe ou aperte Espaço para falar.');
      }
      return;
    }

    if (res && res.error) {
      setStatus('paused', `Microfone: ${res.error}`);
    } else {
      setStatus('paused');
    }
  }

  async function interruptAndListen() {
    if (!active) return;
    const token = ++sessionToken;
    clearTimersAndStreams();
    emptyStreak = 0;
    try {
      root.RatelVoice?.stopSpeaking();
      await root.RatelVoice?.stopListening();
    } catch (_) {}
    if (!active || token !== sessionToken) return;
    listenTurn(token);
  }

  async function togglePrimaryAction() {
    if (!active) return;
    if (state === 'listening') {
      // Envia sinal de parada suave para transcrever imediatamente o que já foi falado!
      setStatus('thinking', 'Transcrevendo sua fala…');
      try {
        await root.ratelDesktop?.voiceListenStop?.();
      } catch (_) {
        await root.RatelVoice?.stopListening();
      }
      return;
    }
    await interruptAndListen();
  }

  async function open(callbacks = {}) {
    hostCallbacks = callbacks || hostCallbacks || {};
    const overlay = el('nc-overlay');
    if (!overlay) return;

    active = true;
    sessionToken++;
    const token = sessionToken;
    emptyStreak = 0;
    lastUserLine = '';
    lastBotLine = 'Oi! Pode falar comigo naturalmente — respondo rapidinho e direto ao ponto.';
    transcriptHistory = [];

    const ctx = hostCallbacks?.getContext?.() || {};
    const modelTag = el('nc-model-pill');
    if (modelTag) {
      modelTag.textContent = `${ctx.model || 'qwen3.5:4b'} · Resposta resumida`;
    }
    const profileSel = el('nc-profile-select');
    if (profileSel) profileSel.value = profileId;
    const voiceSel = el('nc-voice-select');
    if (voiceSel && root.RatelVoice?.getNeuralVoice) {
      voiceSel.value = root.RatelVoice.getNeuralVoice();
    }

    overlay.hidden = false;
    const orb = ensureOrbController();
    if (orb) orb.start('listening');
    renderCaptions();
    setStatus('listening', 'Preparando microfone… pode começar a falar');

    // Inicia a escuta imediatamente para o usuário já falar como em uma chamada
    setTimeout(() => {
      if (active && token === sessionToken) {
        listenTurn(token);
      }
    }, 220);
  }

  async function close() {
    if (!active) return;
    active = false;
    sessionToken++;
    clearTimersAndStreams();
    try {
      root.RatelVoice?.stopSpeaking();
      await root.RatelVoice?.stopListening();
    } catch (_) {}
    if (orbController) orbController.stop();
    const overlay = el('nc-overlay');
    if (overlay) overlay.hidden = true;
    setStatus('idle');
    hostCallbacks?.onClose?.();
  }

  async function sendTypedPrompt(text) {
    const clean = String(text || '').trim();
    if (!clean || !active) return;
    const token = ++sessionToken;
    clearTimersAndStreams();
    try {
      root.RatelVoice?.stopSpeaking();
      await root.RatelVoice?.stopListening();
    } catch (_) {}
    if (!active || token !== sessionToken) return;
    await sendTurnToModel(clean, token);
  }

  function bindUiEvents() {
    if (typeof document === 'undefined') return;

    el('nc-close-btn')?.addEventListener('click', () => close());
    el('nc-orb-btn')?.addEventListener('click', () => togglePrimaryAction());
    el('nc-talk-btn')?.addEventListener('click', () => togglePrimaryAction());

    el('nc-mute-btn')?.addEventListener('click', () => {
      muted = !muted;
      if (muted) root.RatelVoice?.stopSpeaking();
      setStatus(state);
    });

    el('nc-handsfree-btn')?.addEventListener('click', () => {
      handsFree = !handsFree;
      setStatus(state);
    });

    el('nc-profile-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (CONCISENESS_PROFILES[val]) {
        profileId = val;
      }
    });

    el('nc-voice-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val && root.RatelVoice?.setNeuralVoice) {
        root.RatelVoice.setNeuralVoice(val);
      }
    });

    el('nc-text-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = el('nc-text-input');
      if (!input) return;
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      sendTypedPrompt(val);
    });

    document.addEventListener('keydown', (e) => {
      if (!active) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.code === 'Space' && document.activeElement?.id !== 'nc-text-input') {
        e.preventDefault();
        togglePrimaryAction();
      }
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindUiEvents, { once: true });
    } else {
      bindUiEvents();
    }
  }

  return {
    CONCISENESS_PROFILES,
    buildNaturalSystemPrompt,
    getProfile,
    sanitizeSpokenReply,
    extractSpeakableSentences,
    isGoodbyeCommand,
    open,
    close,
    isActive: () => active,
    getState: () => ({ active, state, handsFree, muted, profileId })
  };
});
