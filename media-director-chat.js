(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RatelMediaDirector = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const IMAGE_DIMENSIONS = {
    '1:1': { width: 512, height: 512, label: '1:1 — Quadrado (512×512)' },
    '9:16': { width: 448, height: 768, label: '9:16 — Vertical (Reels / Stories)' },
    '16:9': { width: 768, height: 448, label: '16:9 — Horizontal (Banner / YouTube)' },
    '4:5': { width: 512, height: 640, label: '4:5 — Retrato (Feed Instagram)' }
  };

  const IMAGE_STYLE_TAGS = {
    cinematic: 'iluminação cinematográfica dramática, profundidade de campo, alta nitidez',
    prifma_dark: 'estética tech dark Prifma Core (#060A14), acentos azul safira (#3E7BFA) e vermelho rubi (#DC2626), visual corporativo moderno',
    realistic: 'fotografia editorial realista, luz natural de estúdio, textura nítida, lente 50mm',
    cyberpunk: 'estilo cyberpunk neon vibrante, reflexos molhados, luzes magenta e ciano à noite',
    anime: 'ilustração estilo anime de alta produção, traço limpo, cores vibrantes, iluminação épica',
    minimal: 'design minimalista limpo, composição equilibrada, sombras suaves, fundo elegante'
  };

  function extractJson(raw) {
    const txt = String(raw || '').trim();
    const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const cand = fenced ? fenced[1].trim() : txt;
    const s = cand.indexOf('{');
    const e = cand.lastIndexOf('}');
    if (s === -1 || e <= s) return null;
    try { return JSON.parse(cand.slice(s, e + 1)); } catch (_) { return null; }
  }

  /**
   * Interpretação determinística instantânea de ajustes em português para Vídeo ou Imagem
   */
  function parseMediaRefinementHeuristic({
    mediaType = 'video',
    instruction = '',
    currentPrompt = '',
    currentConfig = {}
  } = {}) {
    const msg = String(instruction || '').trim();
    const lower = msg.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const patch = {};
    const changes = [];

    // Proporção de tela (comum a vídeo e imagem)
    if (/\b9[:x]16\b|\bvertical\b|\breels?\b|\btiktok\b|\bshorts?\b|\bstories\b/.test(lower)) {
      patch.aspectRatio = '9:16';
      changes.push('formato 9:16 (vertical)');
    } else if (/\b16[:x]9\b|\bhorizontal\b|\byoutube\b|\bwidescreen\b/.test(lower)) {
      patch.aspectRatio = '16:9';
      changes.push('formato 16:9 (horizontal)');
    } else if (mediaType === 'image' && /\b4[:x]5\b|\binstagram\b|\bretrato\b|\bcarrossel\b/.test(lower)) {
      patch.aspectRatio = '4:5';
      changes.push('formato 4:5 (feed Instagram)');
    } else if (/\b1[:x]1\b|\bquadrad[oa]\b/.test(lower)) {
      patch.aspectRatio = '1:1';
      changes.push('formato 1:1 (quadrado)');
    }

    // Estilo visual
    if (/\bcyberpunk\b|\bneon\b/.test(lower)) {
      patch.visualStyle = 'cyberpunk';
      changes.push('estilo Cyberpunk Neon');
    } else if (/\banime\b|\bilustracao\b|\bdesenho\b/.test(lower)) {
      patch.visualStyle = 'anime';
      changes.push('estilo Anime');
    } else if (/\brealista\b|\bfotorealista\b|\bfotografia\b/.test(lower)) {
      patch.visualStyle = 'realistic';
      changes.push('estilo Realista');
    } else if (/\bminimalista\b|\bclean\b/.test(lower)) {
      patch.visualStyle = 'minimal';
      changes.push('estilo Minimalista');
    } else if (mediaType === 'image' && /\bprifma\b/.test(lower)) {
      patch.visualStyle = 'prifma_dark';
      changes.push('estilo Prifma Core Dark');
    } else if (/\bcinematografic[oa]\b|\bcinema\b/.test(lower)) {
      patch.visualStyle = 'cinematic';
      changes.push('estilo Cinematográfico');
    }

    if (mediaType === 'video') {
      // Resolução
      if (/\b1080p?\b|\bfull\s*hd\b/.test(lower)) {
        patch.resolution = '1080p';
        changes.push('resolução 1080p');
      } else if (/\b720p?\b|\bhd\b/.test(lower)) {
        patch.resolution = '720p';
        changes.push('resolução 720p');
      } else if (/\b480p?\b/.test(lower)) {
        patch.resolution = '480p';
        changes.push('resolução 480p');
      }

      // FPS
      if (/\b60\s*fps\b/.test(lower)) {
        patch.fps = 60;
        changes.push('60 FPS');
      } else if (/\b30\s*fps\b/.test(lower)) {
        patch.fps = 30;
        changes.push('30 FPS');
      } else if (/\b24\s*fps\b/.test(lower)) {
        patch.fps = 24;
        changes.push('24 FPS');
      }

      // Duração em segundos
      const durMatch = lower.match(/\b(\d{1,2})\s*(?:s|seg|segundo|segundos)\b/);
      if (durMatch) {
        const secs = Math.max(2, Math.min(20, Number(durMatch[1])));
        patch.durationSeconds = secs;
        changes.push(`duração ${secs}s`);
      } else if (/\bmais\s+longo\b|\baumenta(?:r)?\s+(?:a\s+)?duracao\b/.test(lower)) {
        const secs = Math.min(20, (Number(currentConfig.durationSeconds) || 5) + 3);
        patch.durationSeconds = secs;
        changes.push(`duração ${secs}s`);
      } else if (/\bmais\s+curto\b|\bdiminui(?:r)?\s+(?:a\s+)?duracao\b|\bmais\s+rapido\b/.test(lower)) {
        const secs = Math.max(2, (Number(currentConfig.durationSeconds) || 5) - 2);
        patch.durationSeconds = secs;
        changes.push(`duração ${secs}s`);
      }

      // Movimento de câmera
      if (/\bzoom\s*out\b|\bafast/.test(lower)) {
        patch.cameraMotion = 'kenburns_zoom_out';
        changes.push('câmera Zoom Out');
      } else if (/\bzoom\s*in\b|\baproxim/.test(lower)) {
        patch.cameraMotion = 'kenburns_zoom_in';
        changes.push('câmera Zoom In');
      } else if (/\bpanoramica\s+horizontal\b|\besquerda\b|\bdireita\b/.test(lower)) {
        patch.cameraMotion = 'pan_left_right';
        changes.push('panorâmica horizontal');
      } else if (/\bpanoramica\s+vertical\b|\bsubindo\b|\bcima\b/.test(lower)) {
        patch.cameraMotion = 'pan_bottom_top';
        changes.push('panorâmica vertical');
      } else if (/\bestatic[oa]\b|\bparad[oa]\b|\bsem\s+movimento\b/.test(lower)) {
        patch.cameraMotion = 'static';
        changes.push('câmera estática');
      }

      // Legendas
      if (/\bsem\s+legenda/.test(lower)) {
        patch.showSubtitles = false;
        changes.push('sem legenda');
      } else if (/\bcom\s+legenda|\bcoloca(?:r)?\s+legenda|\badiciona(?:r)?\s+legenda/.test(lower)) {
        patch.showSubtitles = true;
        changes.push('legenda ativada');
      }
    } else {
      // Imagem: qualidade / passos / CFG
      if (/\bpro\b|\b3\s*etapas\b|\balta\s+qualidade\b|\bmelhor(?:ar)?\s+(?:a\s+)?qualidade\b|\bhires\b/.test(lower)) {
        patch.qualityMode = 'pro';
        changes.push('qualidade Pro (3 etapas)');
      } else if (/\bcomum\b|\brapido\b|\b1\s*passada\b/.test(lower)) {
        patch.qualityMode = 'comum';
        changes.push('qualidade Comum (rápida)');
      }

      if (/\bmais\s+detalhe/.test(lower)) {
        patch.steps = Math.min(35, (Number(currentConfig.steps) || 22) + 4);
        changes.push(`${patch.steps} passos`);
      }
      if (/\bmais\s+fiel\b/.test(lower)) {
        patch.cfgScale = Math.min(11, (Number(currentConfig.cfgScale) || 7) + 1);
        changes.push(`CFG ${patch.cfgScale}`);
      }
    }

    // Atualiza o prompt visual preservando o contexto anterior quando for um pedido de alteração
    const cleanCur = String(currentPrompt || '').trim();
    const isFreshRequest = !cleanCur || /^(?:crie|gere|faca|faça|quero\s+um[a]?|novo\s+(?:video|vídeo|imagem))\b/i.test(msg);
    const updatedPrompt = isFreshRequest
      ? msg
      : `${cleanCur}. Modificação: ${msg}`;

    const summaryText = changes.length
      ? `Ajustei ${changes.join(', ')} e atualizei o prompt.`
      : (isFreshRequest ? 'Montei o novo prompt conforme seu pedido.' : 'Incorporei sua alteração ao prompt atual.');

    return {
      updatedPrompt,
      configPatch: patch,
      assistantReply: `${summaryText} Pronto para gerar a nova versão!`,
      shouldRegenerate: true
    };
  }

  /**
   * Refinamento inteligente com Ollama (fallback instantâneo para o parser heurístico)
   */
  async function refineMediaWithRatel({
    mediaType = 'video',
    instruction = '',
    currentPrompt = '',
    currentConfig = {},
    history = [],
    ollamaHost = 'http://127.0.0.1:11434',
    ollamaModel = 'qwen3.5:4b',
    timeoutMs = 14000
  } = {}) {
    const base = parseMediaRefinementHeuristic({ mediaType, instruction, currentPrompt, currentConfig });
    if (!instruction.trim()) return base;

    const host = String(ollamaHost || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    try {
      const recentChat = (history || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Usuário' : 'Ratel'}: ${m.text}`)
        .join('\n');

      const sysPrompt =
        mediaType === 'video'
          ? 'Você é o Diretor de Vídeo IA do Ratel. O usuário quer criar ou modificar um vídeo. ' +
            'Reescreva o prompt de cenas unindo o que já existia com o pedido novo (de forma fluida, em português claro, sem repetir instruções técnicas como "muda para 9:16" dentro do texto visual). ' +
            'Responda APENAS JSON válido: { "assistantReply": "resposta curta e amigável em português confirmando o que mudou", "updatedPrompt": "roteiro/descrição visual completa atualizada", "shouldRegenerate": true }.'
          : 'Você é o Diretor de Arte IA do Ratel. O usuário quer criar ou modificar uma imagem. ' +
            'Reescreva a descrição visual unindo o prompt anterior com a modificação pedida (de forma clara e descritiva em português, removendo comandos de configuração como "muda para 9:16" ou "qualidade pro" do texto visual). ' +
            'Responda APENAS JSON válido: { "assistantReply": "resposta curta e amigável em português confirmando o que mudou", "updatedPrompt": "descrição visual completa atualizada", "shouldRegenerate": true }.';

      const directorMessages = [
        { role: 'system', content: sysPrompt },
        {
          role: 'user',
          content:
            `Prompt atual: ${currentPrompt || '(vazio — primeira criação)'}\n` +
            `Configuração atual: ${JSON.stringify(currentConfig)}\n` +
            (recentChat ? `Histórico recente:\n${recentChat}\n` : '') +
            `Novo pedido do usuário: ${instruction}`
        }
      ];

      let rawJsonText = '';
      if (typeof window !== 'undefined' && window.ratelDesktop?.lanWorkerChat) {
        try {
          const lanOut = await window.ratelDesktop.lanWorkerChat({
            task: 'director',
            messages: directorMessages,
            temperature: 0.45,
            maxTokens: 380,
            timeoutMs: 9000
          });
          if (lanOut && lanOut.content) rawJsonText = lanOut.content;
        } catch (_) {}
      }

      if (!rawJsonText) {
        const res = await fetch(`${host}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            model: ollamaModel || 'qwen3.5:4b',
            stream: false,
            format: 'json',
            think: false,
            options: { temperature: 0.45, num_predict: 380, num_ctx: 4096 },
            messages: directorMessages
          })
        });

        if (!res.ok) return base;
        const data = await res.json();
        rawJsonText = data?.message?.content || '';
      }
      const parsed = extractJson(rawJsonText);
      if (!parsed || typeof parsed.updatedPrompt !== 'string' || !parsed.updatedPrompt.trim()) {
        return base;
      }

      return {
        updatedPrompt: parsed.updatedPrompt.trim(),
        configPatch: base.configPatch,
        assistantReply: String(parsed.assistantReply || base.assistantReply).trim(),
        shouldRegenerate: parsed.shouldRegenerate !== false
      };
    } catch (_) {
      return base;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    IMAGE_DIMENSIONS,
    IMAGE_STYLE_TAGS,
    parseMediaRefinementHeuristic,
    refineMediaWithRatel
  };
});
