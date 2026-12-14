(function () {
  'use strict';

  const api = typeof window !== 'undefined' ? window.ratelDesktop : null;
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  let isOpen = false;
  let activeTab = 'chat';
  let streaming = false;
  let abortStream = null;
  let lastTriggerOrigin = null;
  let state = {
    preferredModel: '',
    ragEnabled: true,
    topK: 6,
    systemPolicy: '',
    datasetCount: 0,
    datasetMeta: { fileName: '', sourcePath: '', count: 0, importedAt: null, kinds: {} },
    sampleEntries: [],
    history: []
  };

  function notify(message, title = 'Cyber Lab') {
    if (window.RatelNotifications) {
      window.RatelNotifications.show({
        message,
        title,
        sender: 'RATEL · CYBER LAB',
        iconText: '🛡️'
      });
    } else if (typeof window.toast === 'function') {
      window.toast(message);
    }
  }

  function escHtml(s) {
    return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function getCurrentVersion() {
    if (isOpen) return 'cyber';
    if (typeof S !== 'undefined' && S.advancedMode) return 'dark';
    return 'standard';
  }

  /* ------------------------------------------------------------------------
     POP-UP SELETOR DE VERSÃO (Normal / Modo Dark / Cyber Lab)
     ------------------------------------------------------------------------ */
  function openVersionPicker(originEl) {
    lastTriggerOrigin = originEl || el('hl') || el('lg');
    const modal = el('version-picker-modal');
    if (!modal) return;

    const current = getCurrentVersion();
    modal.querySelectorAll('[data-ratel-version]').forEach((card) => {
      const active = card.dataset.ratelVersion === current;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-pressed', String(active));
    });

    const dsCountEl = el('vp-cyber-ds-tag');
    if (dsCountEl) {
      dsCountEl.textContent = state.datasetCount > 0
        ? `${state.datasetCount} exemplos ativos`
        : 'Dataset + .gguf';
    }

    modal.hidden = false;
    modal.querySelector('.ver-option.is-active')?.focus();
  }

  function closeVersionPicker() {
    const modal = el('version-picker-modal');
    if (modal) modal.hidden = true;
  }

  function runExitTransition({ targetVersion = null, silent = false } = {}) {
    const applyExit = () => {
      close({ silent: true });
      if (targetVersion === 'dark' || targetVersion === 'standard') {
        const wantDark = targetVersion === 'dark';
        if (typeof window.RatelSetDarkImmediate === 'function') {
          window.RatelSetDarkImmediate(wantDark);
        } else if (typeof S !== 'undefined' && S.advancedMode !== wantDark && typeof window.RatelToggleDark === 'function') {
          window.RatelToggleDark(lastTriggerOrigin);
        }
      }
    };

    const afterExit = () => {
      if (silent) return;
      if (targetVersion === 'dark') notify('Modo Dark ativo.', 'Ratel');
      else if (targetVersion === 'standard') notify('Ratel Normal ativo.', 'Ratel');
      else notify('Voltando para a interface principal do Ratel.', 'Ratel');
    };

    if (window.RatelCyberTransition && typeof window.RatelCyberTransition.run === 'function') {
      if (window.RatelCyberTransition.active) return;
      window.RatelCyberTransition.run({
        direction: 'exit',
        commit: applyExit,
        onFinish: afterExit
      });
    } else {
      applyExit();
      afterExit();
    }
  }

  function selectVersion(version) {
    closeVersionPicker();
    const cur = getCurrentVersion();
    if (version === cur) return;

    if (version === 'cyber') {
      if (window.RatelCyberTransition && typeof window.RatelCyberTransition.run === 'function') {
        if (window.RatelCyberTransition.active) return;
        window.RatelCyberTransition.run({
          direction: 'enter',
          commit: () => { open(); },
          onFinish: () => { el('cl-chat-input')?.focus(); }
        });
      } else {
        open();
      }
      return;
    }

    // Saindo do Cyber Lab -> executa o inverso da animação da caveira binária
    if (isOpen) {
      runExitTransition({ targetVersion: version });
      return;
    }

    if (version === 'dark') {
      if (typeof S !== 'undefined' && !S.advancedMode) {
        if (typeof window.RatelToggleDark === 'function') {
          window.RatelToggleDark(lastTriggerOrigin);
        }
      } else {
        notify('Modo Dark ativo.', 'Ratel');
      }
      return;
    }

    if (version === 'standard') {
      if (typeof S !== 'undefined' && S.advancedMode) {
        if (typeof window.RatelToggleDark === 'function') {
          window.RatelToggleDark(lastTriggerOrigin);
        }
      } else {
        notify('Ratel Normal ativo.', 'Ratel');
      }
    }
  }

  /* ------------------------------------------------------------------------
     WORKSPACE CYBER LAB (Isolado)
     ------------------------------------------------------------------------ */
  function switchTab(tab) {
    activeTab = ['chat', 'dataset', 'modules'].includes(tab) ? tab : 'chat';
    document.querySelectorAll('[data-cl-tab]').forEach((btn) => {
      const on = btn.dataset.clTab === activeTab;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', String(on));
    });
    const map = {
      chat: el('cl-sec-chat'),
      dataset: el('cl-sec-dataset'),
      modules: el('cl-sec-modules')
    };
    Object.entries(map).forEach(([key, sec]) => {
      if (sec) sec.hidden = key !== activeTab;
    });
  }

  function getAvailableModels() {
    const list = [];
    if (typeof MODELS !== 'undefined' && Array.isArray(MODELS)) {
      for (const m of MODELS) {
        const id = Array.isArray(m) ? m[0] : (m?.name || m);
        if (id && !String(id).startsWith('agent:') && !list.includes(id)) list.push(id);
      }
    }
    if (state.preferredModel && !list.includes(state.preferredModel)) {
      list.unshift(state.preferredModel);
    }
    return list;
  }

  function resolveActiveCyberModel() {
    if (state.preferredModel) return state.preferredModel;
    if (typeof S !== 'undefined' && S.model && !String(S.model).startsWith('agent:')) {
      return S.model;
    }
    const avail = getAvailableModels();
    return avail[0] || 'qwen3.5:4b';
  }

  function populateModelSelectors() {
    const models = getAvailableModels();
    const selectors = [el('cl-model-select'), el('cl-side-model-select')].filter(Boolean);
    for (const sel of selectors) {
      sel.innerHTML = '';
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = `Automático (modelo atual: ${resolveFallbackModelLabel()})`;
      sel.appendChild(defOpt);
      for (const m of models) {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = m;
        sel.appendChild(opt);
      }
      sel.value = state.preferredModel || '';
    }
  }

  function resolveFallbackModelLabel() {
    if (typeof S !== 'undefined' && S.model && !String(S.model).startsWith('agent:')) return S.model;
    return 'qwen3.5:4b';
  }

  function renderStatusAndConfig() {
    populateModelSelectors();

    const activeModel = resolveActiveCyberModel();
    const isDedicated = Boolean(state.preferredModel);
    const dsCount = Number(state.datasetCount || state.datasetMeta?.count || 0);

    if (el('cl-pill-model')) {
      el('cl-pill-model').innerHTML = `<i></i> Modelo: ${escHtml(activeModel)}${isDedicated ? ' (Dedicado)' : ' (Padrão)'}`;
    }
    if (el('cl-pill-dataset')) {
      el('cl-pill-dataset').innerHTML = `<i></i> Dataset: ${dsCount} exemplos · RAG ${state.ragEnabled ? 'ON' : 'OFF'}`;
    }
    if (el('cl-pill-isolation')) {
      el('cl-pill-isolation').innerHTML = `<i></i> Isolado do chat comum`;
    }

    if (el('cl-rag-toggle')) el('cl-rag-toggle').checked = Boolean(state.ragEnabled);
    if (el('cl-side-rag-toggle')) el('cl-side-rag-toggle').checked = Boolean(state.ragEnabled);
    if (el('cl-topk-input')) el('cl-topk-input').value = String(state.topK || 6);
    if (el('cl-policy-input')) el('cl-policy-input').value = state.systemPolicy || '';

    const metaBox = el('cl-dataset-meta');
    if (metaBox) {
      if (dsCount > 0) {
        const dt = state.datasetMeta?.importedAt
          ? new Date(state.datasetMeta.importedAt).toLocaleString('pt-BR')
          : 'agora';
        metaBox.innerHTML =
          `<strong>${escHtml(state.datasetMeta?.fileName || 'dataset.jsonl')}</strong> · ` +
          `<span style="color:#4ade80">${dsCount} exemplos indexados</span> · importado em ${escHtml(dt)}`;
      } else {
        metaBox.innerHTML = 'Nenhum documento importado ainda. Suba seu arquivo com os <strong>1.000 exemplos (.jsonl, .json, .txt)</strong> abaixo.';
      }
    }

    const sideSummary = el('cl-side-ds-summary');
    if (sideSummary) {
      sideSummary.textContent = dsCount > 0
        ? `${dsCount} exemplos prontos (${state.datasetMeta?.fileName || 'dataset'}). Busca ativa: Top ${state.topK || 6} por mensagem.`
        : 'Nenhum dataset carregado ainda. Clique em "Dataset & Híbrido" para importar seus 1.000 exemplos.';
    }

    renderSampleEntries(state.sampleEntries || [], 'Amostra do documento importado');
  }

  function renderSampleEntries(entries, emptyMsg) {
    const box = el('cl-sample-list');
    if (!box) return;
    if (!entries || !entries.length) {
      box.innerHTML = `<div class="cl-sample-item"><p>${escHtml(emptyMsg || 'Sem exemplos para exibir.')}</p></div>`;
      return;
    }
    box.innerHTML = entries.map((e) => {
      const scoreTag = typeof e.score === 'number' ? ` · relevância ${e.score}` : '';
      const head = e.user ? `Caso (${e.kind || 'ex'}${scoreTag}): ${e.user}` : `Regra (${e.kind || 'rule'}${scoreTag})`;
      return `<div class="cl-sample-item"><strong>${escHtml(head)}</strong><p>${escHtml(e.assistant || '')}</p></div>`;
    }).join('');
  }

  let heroTermTimer = null;
  const HERO_TERMINAL_LINES = [
    '> sandbox 127.0.0.1 ativo · zero telemetria externa',
    '> deephat:7b + motor RAG local prontos para auditoria',
    '> dataset isolado do chat comum e do cofre Obsidian',
    '> análise defensiva, logs, hardening e revisão de código'
  ];

  function stopHeroTerminal() {
    if (heroTermTimer) {
      clearInterval(heroTermTimer);
      heroTermTimer = null;
    }
  }

  function startHeroTerminal() {
    stopHeroTerminal();
    const target = el('cl-hero-term-text');
    if (!target) return;
    let lineIdx = 0;
    let charIdx = 0;
    let holdTicks = 0;
    heroTermTimer = setInterval(() => {
      const node = el('cl-hero-term-text');
      if (!node || !isOpen) { stopHeroTerminal(); return; }
      const full = HERO_TERMINAL_LINES[lineIdx];
      if (charIdx < full.length) {
        charIdx++;
        node.textContent = full.slice(0, charIdx);
      } else if (holdTicks < 34) {
        holdTicks++;
      } else {
        holdTicks = 0;
        charIdx = 0;
        lineIdx = (lineIdx + 1) % HERO_TERMINAL_LINES.length;
        node.textContent = '';
      }
    }, 52);
  }

  function formatCyberContentHtml(rawText) {
    const src = String(rawText || '');
    const parts = src.split(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g);
    let html = '';
    for (let i = 0; i < parts.length; i += 3) {
      const prose = parts[i] || '';
      if (prose) {
        const escaped = escHtml(prose).replace(/`([^`\n]+)`/g, '<code class="cl-inline-code">$1</code>');
        html += escaped;
      }
      if (i + 2 < parts.length) {
        const lang = (parts[i + 1] || 'code').trim();
        const code = parts[i + 2] || '';
        html += `<div class="cl-code-wrap"><div class="cl-code-head"><span>${escHtml(lang)}</span><button type="button" class="cl-copy-code">Copiar</button></div><pre><code>${escHtml(code)}</code></pre></div>`;
      }
    }
    return html;
  }

  function renderChatHistory() {
    const feed = el('cl-chat-feed');
    if (!feed) return;
    if (!state.history || !state.history.length) {
      const activeModel = resolveActiveCyberModel();
      feed.innerHTML = `
        <div class="cl-hero-empty">
          <div class="cl-hypercube-wrap" aria-hidden="true">
            <canvas id="cl-hypercube-canvas" width="176" height="176"></canvas>
          </div>
          <span class="cl-hero-eyebrow">SENTINEL DECK · ${escHtml(activeModel.toUpperCase())}</span>
          <h2>Ambiente Isolado de Cibersegurança</h2>
          <p class="cl-hero-terminal"><span id="cl-hero-term-text">&gt; sandbox 127.0.0.1 ativo · zero telemetria externa</span><span class="cl-cursor" aria-hidden="true"></span></p>
          <div class="cl-quick-prompts">
            <button type="button" class="cl-quick-chip" data-cl-prompt="Crie um checklist prático de hardening para um servidor Linux e uma API Node.js em produção.">🛡️ Checklist de Hardening</button>
            <button type="button" class="cl-quick-chip" data-cl-prompt="Explique como auditar cabeçalhos HTTP de segurança (CSP, HSTS, X-Frame-Options) e corrija vulnerabilidades comuns.">🔎 Auditoria HTTP &amp; CSP</button>
            <button type="button" class="cl-quick-chip" data-cl-prompt="Quais são os 5 principais riscos OWASP em aplicações web modernas e como mitigar cada um no código?">🧬 Mitigação OWASP Top 5</button>
          </div>
        </div>`;
      feed.querySelectorAll('[data-cl-prompt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const inp = el('cl-chat-input');
          if (inp) {
            inp.value = btn.dataset.clPrompt || '';
            inp.focus();
          }
          handleSendCyberMessage();
        });
      });
      startHeroTerminal();
      return;
    }

    stopHeroTerminal();
    feed.innerHTML = '';
    for (const msg of state.history) {
      appendChatBubble(msg.role, msg.content, msg.meta || {});
    }
    feed.scrollTop = feed.scrollHeight;
  }

  function appendChatBubble(role, content, meta = {}) {
    const feed = el('cl-chat-feed');
    if (!feed) return null;
    const div = document.createElement('div');
    div.className = `cl-msg ${role === 'user' ? 'user' : 'bot'}`;

    const header = document.createElement('div');
    header.className = 'cl-msg-meta';
    if (role === 'user') {
      header.textContent = 'VOCÊ · CYBER LAB';
    } else {
      header.innerHTML = `🛡️ CYBER LAB · ${escHtml(meta.model || resolveActiveCyberModel())}`;
      if (meta.ragCount > 0) {
        const tag = document.createElement('span');
        tag.className = 'cl-msg-rag-tag';
        tag.textContent = `RAG: ${meta.ragCount} exemplos aplicados`;
        header.appendChild(tag);
      }
    }

    const body = document.createElement('div');
    body.className = 'cl-msg-body';
    if (role === 'user' || !String(content || '').includes('`')) {
      body.textContent = content || '';
    } else {
      body.innerHTML = formatCyberContentHtml(content);
    }

    div.append(header, body);
    feed.appendChild(div);
    feed.scrollTop = feed.scrollHeight;
    return { div, body, header };
  }

  async function refreshStateFromMain() {
    if (!api?.cyberLabLoad) {
      renderStatusAndConfig();
      renderChatHistory();
      return;
    }
    try {
      const loaded = await api.cyberLabLoad();
      if (loaded) state = { ...state, ...loaded };
    } catch (_) {}
    renderStatusAndConfig();
    renderChatHistory();
  }

  async function saveConfigPatch(patch) {
    state = { ...state, ...patch };
    renderStatusAndConfig();
    if (api?.cyberLabSaveConfig) {
      try {
        const updated = await api.cyberLabSaveConfig(patch);
        if (updated) state = { ...state, ...updated };
        renderStatusAndConfig();
      } catch (err) {
        notify(err?.message || 'Erro ao salvar configuração do Cyber Lab.');
      }
    }
  }

  async function handlePickDataset() {
    if (!api?.cyberLabPickDataset) return;
    const res = await api.cyberLabPickDataset();
    if (!res || res.canceled) return;
    if (res.ok && res.state) {
      state = { ...state, ...res.state };
      renderStatusAndConfig();
      notify(`Dataset importado com ${state.datasetCount} exemplos exclusivos do Cyber Lab!`);
    } else {
      notify(res.error || 'Não foi possível importar o documento.');
    }
  }

  async function handleDropDatasetFile(file) {
    if (!file || !file.path || !api?.cyberLabImportDataset) return;
    const res = await api.cyberLabImportDataset(file.path);
    if (res?.ok && res.state) {
      state = { ...state, ...res.state };
      renderStatusAndConfig();
      notify(`Dataset "${file.name}" importado com ${state.datasetCount} exemplos!`);
    } else {
      notify(res?.error || 'Não foi possível importar o arquivo arrastado.');
    }
  }

  async function handleTestRagSearch() {
    const q = el('cl-rag-test-input')?.value?.trim() || '';
    if (!q) return;
    if (!api?.cyberLabBuildContext) return;
    const ctx = await api.cyberLabBuildContext(q);
    if (ctx?.matchedExamples?.length) {
      renderSampleEntries(ctx.matchedExamples, 'Nenhum exemplo relevante encontrado para essa busca.');
    } else {
      renderSampleEntries([], 'Nenhum exemplo correspondente encontrado no dataset para essa consulta.');
    }
  }

  async function handleSendCyberMessage() {
    if (streaming) {
      if (typeof abortStream === 'function') abortStream();
      streaming = false;
      abortStream = null;
      window.RatelCyberFX?.setBusy?.(false);
      if (el('cl-chat-send')) el('cl-chat-send').textContent = 'Enviar ↑';
      return;
    }

    const input = el('cl-chat-input');
    const text = input?.value?.trim() || '';
    if (!text) return;
    if (!window.OllamaClient?.streamChat) {
      notify('Motor de IA local não carregado.');
      return;
    }

    input.value = '';
    const activeModel = resolveActiveCyberModel();

    // 1) Busca o contexto isolado do Cyber Lab (System Policy + Top-K exemplos do documento)
    let cyberCtx = { systemPrompt: state.systemPolicy || '', matchedExamples: [], ragApplied: false };
    if (api?.cyberLabBuildContext) {
      try {
        cyberCtx = await api.cyberLabBuildContext(text);
      } catch (_) {}
    }

    // Remove mensagem de boas-vindas se for a primeira mensagem real
    if (!state.history.length && el('cl-chat-feed')) {
      stopHeroTerminal();
      el('cl-chat-feed').innerHTML = '';
    }

    state.history.push({ role: 'user', content: text });
    appendChatBubble('user', text);

    const ragCount = cyberCtx?.matchedExamples?.length || 0;
    const botBubble = appendChatBubble('assistant', 'Analisando no ambiente Cyber Lab…', {
      model: activeModel,
      ragCount
    });

    const recentMessages = state.history.slice(-14).map((m) => ({
      r: m.role === 'user' ? 'u' : 'a',
      t: String(m.content || '')
    }));

    streaming = true;
    window.RatelCyberFX?.setBusy?.(true);
    const sendBtn = el('cl-chat-send');
    if (sendBtn) sendBtn.textContent = '⏹ Parar';

    let acc = '';
    let firstToken = true;
    const startTs = Date.now();
    const waitTimer = setInterval(() => {
      if (!firstToken || !streaming || !botBubble?.body) { clearInterval(waitTimer); return; }
      const secs = ((Date.now() - startTs) / 1000).toFixed(1).replace('.', ',');
      botBubble.body.textContent = `Carregando ${activeModel} no Cyber Lab… (${secs} s)`;
    }, 300);
    const stopWaitTimer = () => clearInterval(waitTimer);

    const effortCtx = (typeof getActiveEffort === 'function' ? getActiveEffort().numCtx : 8192) || 8192;

    abortStream = window.OllamaClient.streamChat({
      model: activeModel,
      messages: recentMessages,
      systemPrompt: cyberCtx.systemPrompt || '',
      think: false,
      temperature: 0.45,
      numCtx: effortCtx,
      onChunk: (delta, fullText) => {
        const piece = typeof delta === 'string' ? delta : (delta?.content || '');
        const combined = typeof fullText === 'string' && fullText ? fullText : (acc + piece);
        if (!piece && !combined) return;
        if (firstToken) {
          firstToken = false;
          stopWaitTimer();
          acc = '';
        }
        acc = combined;
        if (botBubble?.body) botBubble.body.textContent = acc;
        const feed = el('cl-chat-feed');
        if (feed) feed.scrollTop = feed.scrollHeight;
      },
      onDone: (fullText) => {
        stopWaitTimer();
        streaming = false;
        abortStream = null;
        window.RatelCyberFX?.setBusy?.(false);
        if (sendBtn) sendBtn.textContent = 'Enviar ↑';
        const finalText = (typeof fullText === 'string' && fullText.trim() ? fullText.trim() : acc.trim()) || '(Sem resposta do modelo.)';
        if (botBubble?.body) {
          if (finalText.includes('`')) botBubble.body.innerHTML = formatCyberContentHtml(finalText);
          else botBubble.body.textContent = finalText;
        }
        state.history.push({
          role: 'assistant',
          content: finalText,
          meta: { model: activeModel, ragCount }
        });
        api?.cyberLabSaveHistory?.(state.history);
      },
      onError: (err) => {
        stopWaitTimer();
        streaming = false;
        abortStream = null;
        window.RatelCyberFX?.setBusy?.(false);
        if (sendBtn) sendBtn.textContent = 'Enviar ↑';
        const errMsg = `Erro ao gerar resposta no Cyber Lab: ${err?.message || 'verifique se o modelo local está disponível.'}`;
        if (botBubble?.body) botBubble.body.textContent = errMsg;
      }
    });
  }

  async function open(tab = 'chat') {
    isOpen = true;
    document.documentElement.dataset.cyber = 'true';
    const panel = el('cyber-lab');
    if (panel) panel.hidden = false;
    switchTab(tab);
    await refreshStateFromMain();
    setTimeout(() => el('cl-chat-input')?.focus(), 100);
  }

  function close({ silent = false } = {}) {
    if (streaming && typeof abortStream === 'function') {
      try { abortStream(); } catch (_) {}
      streaming = false;
      abortStream = null;
    }
    stopHeroTerminal();
    window.RatelCyberFX?.setBusy?.(false);
    isOpen = false;
    delete document.documentElement.dataset.cyber;
    const panel = el('cyber-lab');
    if (panel) panel.hidden = true;
    if (!silent) notify('Voltando para a interface principal do Ratel.', 'Ratel');
  }

  function bindEvents() {
    // Pop-up Seletor de Versão
    const modal = el('version-picker-modal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeVersionPicker();
      });
      modal.querySelectorAll('[data-ratel-version]').forEach((btn) => {
        btn.addEventListener('click', () => selectVersion(btn.dataset.ratelVersion));
      });
    }
    el('ver-picker-close')?.addEventListener('click', closeVersionPicker);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.hidden) {
        closeVersionPicker();
      }
    });

    // Duplo-clique no emblema do Cyber Lab também abre o seletor de versão
    el('cl-brand-trigger')?.addEventListener('dblclick', (e) => {
      e.preventDefault();
      openVersionPicker(el('cl-brand-trigger'));
    });

    // Navegação topo do Cyber Lab
    document.querySelectorAll('[data-cl-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.clTab));
    });
    el('cl-switch-version-btn')?.addEventListener('click', () => openVersionPicker(el('cl-switch-version-btn')));
    el('cl-exit-btn')?.addEventListener('click', () => runExitTransition());

    // Chat isolado
    el('cl-chat-feed')?.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('.cl-copy-code');
      if (!copyBtn) return;
      const code = copyBtn.closest('.cl-code-wrap')?.querySelector('pre code')?.textContent || '';
      if (!code) return;
      navigator.clipboard?.writeText?.(code).catch(() => {});
      copyBtn.textContent = 'Copiado!';
      setTimeout(() => { copyBtn.textContent = 'Copiar'; }, 1400);
    });
    el('cl-chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      handleSendCyberMessage();
    });
    el('cl-chat-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendCyberMessage();
      }
    });
    el('cl-clear-chat-btn')?.addEventListener('click', async () => {
      state.history = [];
      if (api?.cyberLabClearHistory) await api.cyberLabClearHistory();
      renderChatHistory();
    });

    // Controles Híbridos (sincronizados entre sidebar e aba Dataset)
    const onModelChange = (val) => saveConfigPatch({ preferredModel: val });
    el('cl-model-select')?.addEventListener('change', (e) => onModelChange(e.target.value));
    el('cl-side-model-select')?.addEventListener('change', (e) => onModelChange(e.target.value));

    const onRagToggle = (checked) => saveConfigPatch({ ragEnabled: checked });
    el('cl-rag-toggle')?.addEventListener('change', (e) => onRagToggle(e.target.checked));
    el('cl-side-rag-toggle')?.addEventListener('change', (e) => onRagToggle(e.target.checked));

    el('cl-topk-input')?.addEventListener('change', (e) => {
      saveConfigPatch({ topK: Number(e.target.value) || 6 });
    });
    el('cl-save-policy-btn')?.addEventListener('click', () => {
      saveConfigPatch({ systemPolicy: el('cl-policy-input')?.value || '' });
      notify('Política de segurança do Cyber Lab salva!');
    });

    // Dataset import / clear / drag-drop / teste RAG
    el('cl-import-dataset-btn')?.addEventListener('click', handlePickDataset);
    el('cl-side-import-btn')?.addEventListener('click', () => {
      switchTab('dataset');
      handlePickDataset();
    });
    el('cl-clear-dataset-btn')?.addEventListener('click', async () => {
      if (!api?.cyberLabClearDataset) return;
      const res = await api.cyberLabClearDataset();
      if (res) {
        state = { ...state, ...res };
        renderStatusAndConfig();
        notify('Dataset do Cyber Lab limpo.');
      }
    });
    el('cl-rag-test-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      handleTestRagSearch();
    });

    const dropzone = el('cl-dataset-dropzone');
    if (dropzone) {
      dropzone.addEventListener('click', handlePickDataset);
      dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('over'); });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('over'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('over');
        const file = e.dataTransfer?.files?.[0];
        if (file) handleDropDatasetFile(file);
      });
    }

    // Abrir pasta models/ e re-escanear modelos (.gguf do Colab)
    el('cl-open-models-dir-btn')?.addEventListener('click', () => api?.cyberLabOpenModelsDir?.());
    el('cl-rescan-models-btn')?.addEventListener('click', async () => {
      if (typeof window.refreshOllama === 'function') {
        await window.refreshOllama(true);
      }
      populateModelSelectors();
      notify('Lista de modelos locais atualizada!');
    });
  }

  window.RatelVersionPicker = {
    open: openVersionPicker,
    close: closeVersionPicker,
    select: selectVersion
  };

  window.RatelCyberLab = {
    open,
    close,
    closeWithTransition: runExitTransition,
    switchTab,
    isOpen: () => isOpen,
    refresh: refreshStateFromMain
  };

  if (typeof document !== 'undefined') {
    bindEvents();
    // Pré-carrega contagem do dataset para exibir no pop-up seletor de versão
    if (api?.cyberLabLoad) {
      api.cyberLabLoad().then((loaded) => {
        if (loaded) state = { ...state, ...loaded };
      }).catch(() => {});
    }
  }
})();
