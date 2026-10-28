(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelVoice = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const listeners = new Set();
  let isListening = false;
  let listeningTargetId = null;
  let browserRecognition = null;
  let stopRequested = false;

  let isSpeaking = false;
  let speakingId = null;
  let speechQueue = [];
  let currentUtterance = null;
  let speakSessionToken = 0;

  function notify() {
    const snapshot = getState();
    listeners.forEach((fn) => {
      try {
        fn(snapshot);
      } catch (_) {}
    });
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getState() {
    return {
      isListening,
      listeningTargetId,
      isSpeaking,
      speakingId
    };
  }

  function cleanTextForSpeech(rawText) {
    if (!rawText) return '';
    return String(rawText)
      .replace(/```[\s\S]*?```/g, ' Trecho de código exibido na tela. ')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/https?:\/\/\S+/g, 'link')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/^[\s>*•-]+/gm, '')
      .replace(/\n{2,}/g, '. ')
      .replace(/\n/g, ', ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function splitIntoSentences(text, maxLen = 240) {
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) return [];
    const rawParts = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleaned];
    const chunks = [];
    let current = '';

    for (const part of rawParts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if ((current + ' ' + trimmed).trim().length <= maxLen) {
        current = (current + ' ' + trimmed).trim();
      } else {
        if (current) chunks.push(current);
        if (trimmed.length <= maxLen) {
          current = trimmed;
        } else {
          let rest = trimmed;
          while (rest.length > maxLen) {
            let cut = rest.lastIndexOf(' ', maxLen);
            if (cut < 60) cut = maxLen;
            chunks.push(rest.slice(0, cut).trim());
            rest = rest.slice(cut).trim();
          }
          current = rest;
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  function pickPortugueseVoice() {
    if (!root.speechSynthesis || typeof root.speechSynthesis.getVoices !== 'function') return null;
    const voices = root.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const ptBr = voices.filter((v) => /^pt[-_]BR/i.test(v.lang));
    const preferred =
      ptBr.find((v) => /Francisca|Antonio|Thalita|Maria|Google|Natural/i.test(v.name)) ||
      ptBr[0] ||
      voices.find((v) => /^pt/i.test(v.lang)) ||
      null;
    return preferred;
  }

  function stopSpeaking() {
    speakSessionToken++;
    speechQueue = [];
    currentUtterance = null;
    const wasSpeaking = isSpeaking;
    isSpeaking = false;
    speakingId = null;

    try {
      if (root.speechSynthesis) {
        root.speechSynthesis.cancel();
      }
    } catch (_) {}

    try {
      if (root.ratelDesktop && typeof root.ratelDesktop.voiceSpeakStop === 'function') {
        root.ratelDesktop.voiceSpeakStop();
      }
    } catch (_) {}

    if (wasSpeaking) notify();
  }

  async function speak(rawText, options = {}) {
    const chunks = splitIntoSentences(rawText);
    if (!chunks.length) return false;

    stopSpeaking();
    const token = ++speakSessionToken;
    isSpeaking = true;
    speakingId = options.id || 'default';
    notify();

    const fullCleaned = chunks.join(' ');
    const synth = root.speechSynthesis;
    const canUseWebSpeech = Boolean(synth && typeof root.SpeechSynthesisUtterance === 'function');

    if (canUseWebSpeech) {
      speechQueue = chunks.slice();
      const voice = pickPortugueseVoice();

      return new Promise((resolve) => {
        const nextChunk = () => {
          if (token !== speakSessionToken) {
            resolve(false);
            return;
          }
          const textPiece = speechQueue.shift();
          if (!textPiece) {
            isSpeaking = false;
            speakingId = null;
            currentUtterance = null;
            notify();
            if (typeof options.onEnd === 'function') options.onEnd();
            resolve(true);
            return;
          }

          try {
            const u = new root.SpeechSynthesisUtterance(textPiece);
            u.lang = (voice && voice.lang) || 'pt-BR';
            if (voice) u.voice = voice;
            u.rate = typeof options.rate === 'number' ? options.rate : 1.05;
            u.pitch = typeof options.pitch === 'number' ? options.pitch : 1.0;

            u.onend = () => {
              if (token !== speakSessionToken) return;
              nextChunk();
            };

            u.onerror = () => {
              if (token !== speakSessionToken) return;
              // Fallback para SAPI nativo do Windows caso o motor WebSpeech falhe
              if (root.ratelDesktop && typeof root.ratelDesktop.voiceSpeak === 'function') {
                root.ratelDesktop.voiceSpeak({ text: fullCleaned }).finally(() => {
                  if (token === speakSessionToken) {
                    isSpeaking = false;
                    speakingId = null;
                    notify();
                  }
                  resolve(true);
                });
              } else {
                isSpeaking = false;
                speakingId = null;
                notify();
                resolve(false);
              }
            };

            currentUtterance = u;
            synth.speak(u);
          } catch (_) {
            isSpeaking = false;
            speakingId = null;
            notify();
            resolve(false);
          }
        };

        nextChunk();
      });
    }

    if (root.ratelDesktop && typeof root.ratelDesktop.voiceSpeak === 'function') {
      try {
        await root.ratelDesktop.voiceSpeak({ text: fullCleaned });
      } catch (_) {}
      if (token === speakSessionToken) {
        isSpeaking = false;
        speakingId = null;
        notify();
      }
      return true;
    }

    isSpeaking = false;
    speakingId = null;
    notify();
    return false;
  }

  function toggleSpeak(rawText, id = 'default', options = {}) {
    if (isSpeaking && speakingId === id) {
      stopSpeaking();
      return false;
    }
    speak(rawText, { ...options, id });
    return true;
  }

  function appendTextToInput(inputEl, recognizedText) {
    if (!inputEl || !recognizedText) return;
    const clean = String(recognizedText).trim();
    if (!clean) return;
    const current = String(inputEl.value || '');
    const separator = current && !/\s$/.test(current) ? ' ' : '';
    inputEl.value = current + separator + clean;
    try {
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.focus();
      if (typeof inputEl.setSelectionRange === 'function') {
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    } catch (_) {}
  }

  async function stopListening() {
    stopRequested = true;
    if (browserRecognition) {
      try {
        browserRecognition.stop();
      } catch (_) {}
      browserRecognition = null;
    }
    if (root.ratelDesktop && typeof root.ratelDesktop.voiceListenStop === 'function') {
      try {
        await root.ratelDesktop.voiceListenStop();
      } catch (_) {}
    }
    if (isListening) {
      isListening = false;
      listeningTargetId = null;
      notify();
    }
  }

  async function startListening(options = {}) {
    if (isListening) {
      await stopListening();
      return { ok: false, stopped: true };
    }

    // Se estiver falando, interrompe a fala para não ouvir a própria voz
    if (isSpeaking) {
      stopSpeaking();
    }

    stopRequested = false;
    isListening = true;
    listeningTargetId = options.targetId || (options.inputEl && options.inputEl.id) || 'in';
    notify();

    if (typeof options.onStart === 'function') {
      try {
        options.onStart();
      } catch (_) {}
    }

    // 1. Prioriza o reconhecedor nativo do Windows 10/11 via IPC no app Electron
    if (root.ratelDesktop && typeof root.ratelDesktop.voiceListenStart === 'function') {
      try {
        const res = await root.ratelDesktop.voiceListenStart({ lang: options.lang || 'pt-BR' });
        isListening = false;
        listeningTargetId = null;
        notify();

        if (res && res.ok) {
          const text = String(res.text || '').trim();
          if (text) {
            if (options.inputEl) appendTextToInput(options.inputEl, text);
            if (typeof options.onResult === 'function') options.onResult(text, res);
            return { ok: true, text };
          }
          if (!stopRequested && typeof options.onEmpty === 'function') options.onEmpty(res);
          return { ok: true, text: '', empty: true };
        }

        if (stopRequested || (res && res.canceled)) {
          return { ok: false, canceled: true };
        }

        if (res && res.error && typeof options.onError === 'function') {
          options.onError(res.error);
        }
        return { ok: false, error: (res && res.error) || 'Não foi possível reconhecer o áudio.' };
      } catch (err) {
        isListening = false;
        listeningTargetId = null;
        notify();
        if (typeof options.onError === 'function') options.onError(err.message);
        return { ok: false, error: err.message };
      }
    }

    // 2. Fallback para Web Speech API (navegadores compatíveis)
    const SpeechRec = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!SpeechRec) {
      isListening = false;
      listeningTargetId = null;
      notify();
      const msg = 'Reconhecimento de voz não disponível neste ambiente.';
      if (typeof options.onError === 'function') options.onError(msg);
      return { ok: false, error: msg };
    }

    return new Promise((resolve) => {
      try {
        const rec = new SpeechRec();
        browserRecognition = rec;
        rec.lang = options.lang || 'pt-BR';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.continuous = false;

        let finalTranscript = '';

        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
            }
          }
        };

        rec.onerror = (event) => {
          browserRecognition = null;
          isListening = false;
          listeningTargetId = null;
          notify();
          if (!stopRequested && typeof options.onError === 'function') {
            options.onError(event.error || 'Erro ao acessar o microfone.');
          }
          resolve({ ok: false, error: event.error });
        };

        rec.onend = () => {
          browserRecognition = null;
          isListening = false;
          listeningTargetId = null;
          notify();
          const text = finalTranscript.trim();
          if (text) {
            if (options.inputEl) appendTextToInput(options.inputEl, text);
            if (typeof options.onResult === 'function') options.onResult(text);
            resolve({ ok: true, text });
          } else {
            if (!stopRequested && typeof options.onEmpty === 'function') options.onEmpty();
            resolve({ ok: true, text: '', empty: true });
          }
        };

        rec.start();
      } catch (err) {
        browserRecognition = null;
        isListening = false;
        listeningTargetId = null;
        notify();
        if (typeof options.onError === 'function') options.onError(err.message);
        resolve({ ok: false, error: err.message });
      }
    });
  }

  function toggleListening(options = {}) {
    if (isListening) {
      return stopListening();
    }
    return startListening(options);
  }

  if (root.speechSynthesis && typeof root.speechSynthesis.addEventListener === 'function') {
    try {
      root.speechSynthesis.addEventListener('voiceschanged', () => {
        pickPortugueseVoice();
      });
    } catch (_) {}
  }

  return {
    getState,
    onChange,
    cleanTextForSpeech,
    splitIntoSentences,
    speak,
    stopSpeaking,
    toggleSpeak,
    startListening,
    stopListening,
    toggleListening
  };
});
