(function () {
  'use strict';

  const api = typeof window !== 'undefined' ? window.ratelDesktop : null;
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  const FORMAT_NAMES = {
    png: 'PNG (Sem perda)',
    jpg: 'JPG (Compactado)',
    webp: 'WebP (Moderno)',
    bmp: 'BMP (Bitmap)',
    ico: 'ICO (Ícone Windows)',
    gif: 'GIF',
    tiff: 'TIFF',
    pdf: 'PDF (Documento)',
    docx: 'DOCX (Word)',
    xlsx: 'XLSX (Excel)',
    csv: 'CSV (Planilha leve)',
    tsv: 'TSV (Tabulado)',
    json: 'JSON (Estruturado)',
    md: 'MD (Markdown)',
    html: 'HTML (Página Web)',
    xml: 'XML',
    sql: 'SQL (Script Tabela)',
    txt: 'TXT (Texto UTF-8)',
    zip: 'ZIP (Compactado)'
  };

  let activeTab = 'converter';
  let queue = [];
  let history = [];
  let outputDir = '';
  let converting = false;
  let lastInspectedText = '';
  let lastInspectedName = '';
  let lastOptimizedOutputPath = '';
  let optSeq = 0;
  let inspSeq = 0;
  let itemSeq = 0;
  let videoImages = [];
  let videoHistory = [];
  let videoOutputDir = '';
  let videoGenerating = false;
  let videoSeq = 0;
  let activeForgeDownloadId = null;
  let etAnonMode = false;
  let onAnonImageCleanup = null;
  let onAnonImageHistoryRefresh = null;

  async function purgeAnonMediaSession({ silent = false } = {}) {
    try {
      await api?.purgeAnonMedia?.();
    } catch (_) {}
    if (el('et-img-prompt')) el('et-img-prompt').value = '';
    if (el('et-vid-prompt')) el('et-vid-prompt').value = '';
    if (el('et-img-chat-input')) el('et-img-chat-input').value = '';
    if (el('et-vid-chat-input')) el('et-vid-chat-input').value = '';
    if (el('et-img-chat-feed')) {
      el('et-img-chat-feed').innerHTML = '<div class="et-director-msg bot"><strong>Ratel Diretor de Arte</strong><p>🕶️ Sessão anônima limpa. Nenhum prompt ou imagem anterior foi mantido.</p></div>';
    }
    if (el('et-vid-chat-feed')) {
      el('et-vid-chat-feed').innerHTML = '<div class="et-director-msg bot"><strong>Ratel Diretor</strong><p>🕶️ Sessão anônima limpa. Nenhum roteiro ou vídeo anterior foi mantido.</p></div>';
    }
    discardVideoResult(true);
    clearVideoImages(true);
    if (typeof onAnonImageCleanup === 'function') onAnonImageCleanup();
    if (!silent) {
      notify('🧹 Rastros anônimos apagados do disco e da memória.', { title: '🕶️ Sessão Anônima Limpa' });
    }
  }

  function setMediaAnonymousMode(enabled, { silent = false, purgeOnDisable = true } = {}) {
    const next = Boolean(enabled);
    const wasOn = etAnonMode;
    etAnonMode = next;

    const host = el('extra-tools');
    if (host) host.dataset.etAnon = etAnonMode ? 'true' : 'false';

    const topBtn = el('et-anon-toggle');
    if (topBtn) {
      topBtn.classList.toggle('on', etAnonMode);
      topBtn.setAttribute('aria-pressed', String(etAnonMode));
      topBtn.textContent = etAnonMode ? '🕶️ Anônimo ON' : '🕶️ Anônimo';
    }

    document.querySelectorAll('[data-et-anon-trigger]').forEach((btn) => {
      const isVid = Boolean(btn.closest('#et-sec-video'));
      btn.textContent = etAnonMode
        ? (isVid ? '🕶️ Vídeo Anônimo: ON' : '🕶️ Imagem Anônima: ON')
        : (isVid ? '🕶️ Vídeo Anônimo' : '🕶️ Imagem Anônima');
    });

    if (el('et-vid-anon-banner')) el('et-vid-anon-banner').hidden = !etAnonMode;
    if (el('et-img-anon-banner')) el('et-img-anon-banner').hidden = !etAnonMode;

    renderVideoHistory();
    if (typeof onAnonImageHistoryRefresh === 'function') onAnonImageHistoryRefresh();

    if (wasOn && !etAnonMode && purgeOnDisable) {
      purgeAnonMediaSession({ silent: true });
      if (!silent) notify('Modo Anônimo desativado e arquivos temporários apagados.', { title: '🕶️ Modo Anônimo' });
    } else if (!wasOn && etAnonMode && !silent) {
      notify('🕶️ Geração Anônima ativada: zero histórico salvo e arquivos apagados ao sair.', { title: '🕶️ Modo Anônimo Ativo' });
    }
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function notify(message, extra = {}) {
    if (typeof window !== 'undefined' && window.RatelNotifications) {
      window.RatelNotifications.show({
        message,
        title: extra.title || 'Funções Extras',
        sender: 'RATEL · FUNÇÕES EXTRAS',
        iconText: '⚡',
        workspace: 'extras',
        tab: activeTab,
        ...extra
      });
    } else if (typeof window !== 'undefined' && typeof window.toast === 'function') {
      window.toast(message);
    }
  }

  function syncMode() {
    if (typeof S === 'undefined') return;
    const enabled = Boolean(S.advancedMode);
    if (!enabled && S.workspace === 'extras') {
      S.workspace = 'chat';
      if (typeof save === 'function') save();
    }
    const isOpen = enabled && S.workspace === 'extras';
    const panel = el('extra-tools');
    const navBtn = el('extras-nav');
    const dot = el('extras-nav-dot');
    const studioPanel = el('agent-studio');
    const mainPanel = el('main');

    if (panel) panel.hidden = !isOpen;
    if (navBtn) navBtn.classList.toggle('on', isOpen);
    if (dot) dot.classList.toggle('active', isOpen || converting);

    if (isOpen) {
      if (studioPanel) studioPanel.hidden = true;
      if (mainPanel) mainPanel.hidden = true;
      const studioNav = el('studio-nav');
      if (studioNav) studioNav.classList.remove('on');
    } else if (!enabled || S.workspace !== 'studio') {
      if (mainPanel) mainPanel.hidden = false;
    }
  }

  function open(tabName) {
    if (typeof S === 'undefined') return;
    if (!S.advancedMode) {
      notify('Ative o Modo Dark (duplo clique no mascote Ratel) para acessar as Funções Extras.');
      return;
    }
    if (tabName) switchTab(tabName);
    S.workspace = 'extras';
    if (typeof save === 'function') save();
    syncMode();
  }

  function close() {
    if (typeof S === 'undefined') return;
    if (etAnonMode) {
      purgeAnonMediaSession({ silent: true });
    }
    if (S.workspace === 'extras') {
      S.workspace = 'chat';
      if (typeof save === 'function') save();
    }
    syncMode();
  }

  function switchTab(tabName) {
    activeTab = tabName || 'converter';
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-et-tab]').forEach((btn) => {
      const isMatch = btn.dataset.etTab === activeTab;
      btn.classList.toggle('on', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
    const sections = {
      converter: el('et-sec-converter'),
      image: el('et-sec-image'),
      content: el('et-sec-content'),
      video: el('et-sec-video'),
      optimizer: el('et-sec-optimizer'),
      inspector: el('et-sec-inspector')
    };
    for (const [key, sec] of Object.entries(sections)) {
      if (sec) sec.hidden = key !== activeTab;
    }
    if (activeTab === 'video') {
      loadForgeModelsCatalog();
    }
  }

  function addFilesToQueue(files = []) {
    if (!Array.isArray(files) || !files.length) return;
    let added = 0;
    for (const f of files) {
      if (!f || !f.path) continue;
      const targets = Array.isArray(f.targets) && f.targets.length ? f.targets : ['zip', 'txt'];
      queue.push({
        id: `et_item_${++itemSeq}_${Date.now()}`,
        path: f.path,
        name: f.name || f.path.split(/[\\/]/).pop(),
        size: f.size || 0,
        ext: f.ext || '',
        category: f.category || 'other',
        label: f.label || 'Arquivo',
        targets,
        targetFormat: f.defaultTarget || targets[0],
        status: 'pending', // 'pending' | 'running' | 'done' | 'error'
        statusText: 'Pronto para converter',
        outputPath: null,
        outputName: null,
        outputSize: null
      });
      added++;
    }
    if (added > 0) {
      renderQueue();
    }
  }

  function renderQueue() {
    const listEl = el('et-queue-list');
    const countEl = el('et-queue-count');
    const subEl = el('et-queue-subtitle');
    const clearBtn = el('et-clear-queue-btn');
    const convertAllBtn = el('et-convert-all-btn');

    if (countEl) countEl.textContent = String(queue.length);
    if (clearBtn) clearBtn.disabled = queue.length === 0 || converting;
    if (convertAllBtn) {
      convertAllBtn.disabled = queue.length === 0 || converting;
      convertAllBtn.textContent = converting ? '⏳ Convertendo…' : '⚡ Converter Todos';
    }
    if (subEl) {
      subEl.textContent = queue.length
        ? `${queue.length} arquivo(s) na fila · Escolha o formato de saída e clique em Converter.`
        : 'Adicione arquivos acima para escolher o formato de saída.';
    }

    if (!listEl) return;
    listEl.replaceChildren();

    if (!queue.length) {
      const empty = document.createElement('div');
      empty.className = 'et-empty-state';
      empty.innerHTML = '<span>📂</span><p>Nenhum arquivo na fila. Selecione ou arraste imagens, planilhas ou documentos.</p>';
      listEl.append(empty);
      return;
    }

    for (const item of queue) {
      const row = document.createElement('article');
      row.className = 'et-item';
      row.dataset.status = item.status;

      const info = document.createElement('div');
      info.className = 'et-item-info';

      const title = document.createElement('div');
      title.className = 'et-item-title';
      const extTag = document.createElement('span');
      extTag.className = 'et-ext-tag';
      extTag.textContent = (item.ext || '').replace(/^\./, '') || 'ARQ';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.name;
      nameSpan.title = item.path;
      title.append(extTag, nameSpan);

      const meta = document.createElement('div');
      meta.className = 'et-item-meta';
      const sizeSpan = document.createElement('span');
      sizeSpan.textContent = `${item.label} · ${formatBytes(item.size)}`;
      const statusSpan = document.createElement('span');
      statusSpan.className = 'et-item-status';
      statusSpan.textContent = item.statusText;
      meta.append(sizeSpan, document.createTextNode('·'), statusSpan);

      info.append(title, meta);

      const targetWrap = document.createElement('div');
      targetWrap.className = 'et-item-target';
      const arrow = document.createElement('span');
      arrow.className = 'et-arrow';
      arrow.textContent = '→';

      const select = document.createElement('select');
      select.className = 'et-select';
      select.disabled = converting;
      select.setAttribute('aria-label', `Formato de saída para ${item.name}`);
      for (const fmt of item.targets) {
        const opt = document.createElement('option');
        opt.value = fmt;
        opt.textContent = `.${fmt.toUpperCase()} — ${FORMAT_NAMES[fmt] || fmt.toUpperCase()}`;
        select.append(opt);
      }
      select.value = item.targetFormat;
      select.onchange = () => {
        item.targetFormat = select.value;
        if (item.status === 'done') {
          item.status = 'pending';
          item.statusText = 'Formato alterado · pronto para converter';
          renderQueue();
        }
      };
      targetWrap.append(arrow, select);

      const actions = document.createElement('div');
      actions.className = 'et-item-actions';

      if (item.status === 'done' && item.outputPath) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'ghost';
        openBtn.textContent = 'Abrir';
        openBtn.onclick = () => api?.converterOpenFile?.(item.outputPath);

        const revealBtn = document.createElement('button');
        revealBtn.type = 'button';
        revealBtn.className = 'ghost';
        revealBtn.textContent = 'Pasta';
        revealBtn.title = 'Mostrar no Windows Explorer';
        revealBtn.onclick = () => api?.converterRevealFile?.(item.outputPath);

        actions.append(openBtn, revealBtn);
      }

      const convBtn = document.createElement('button');
      convBtn.type = 'button';
      convBtn.className = item.status === 'done' ? 'ghost' : 'as-primary';
      convBtn.disabled = converting;
      convBtn.textContent = item.status === 'running' ? '…' : item.status === 'done' ? 'Reconverter' : 'Converter';
      convBtn.onclick = () => convertSingleItem(item);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ghost';
      removeBtn.disabled = converting;
      removeBtn.textContent = '×';
      removeBtn.title = 'Remover da fila';
      removeBtn.onclick = () => {
        queue = queue.filter((x) => x.id !== item.id);
        renderQueue();
      };

      actions.append(convBtn, removeBtn);
      row.append(info, targetWrap, actions);
      listEl.append(row);
    }
  }

  function renderHistory() {
    const listEl = el('et-history-list');
    if (!listEl) return;
    listEl.replaceChildren();

    if (!history.length) {
      const empty = document.createElement('div');
      empty.className = 'et-empty-small';
      empty.textContent = 'Os arquivos convertidos aparecerão aqui com atalho para abrir na pasta.';
      listEl.append(empty);
      return;
    }

    for (const h of history.slice(0, 25)) {
      const card = document.createElement('div');
      card.className = 'et-history-item';

      const strong = document.createElement('strong');
      strong.textContent = h.outputName;
      strong.title = h.outputPath;

      const small = document.createElement('small');
      small.textContent = `${h.sourceName} → .${h.targetFormat.toUpperCase()} (${formatBytes(h.outputSize)}) · ${h.durationMs} ms`;

      const btns = document.createElement('div');
      btns.className = 'et-history-btns';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'ghost';
      openBtn.textContent = 'Abrir arquivo';
      openBtn.onclick = () => api?.converterOpenFile?.(h.outputPath);

      const folderBtn = document.createElement('button');
      folderBtn.type = 'button';
      folderBtn.className = 'ghost';
      folderBtn.textContent = 'Mostrar na pasta';
      folderBtn.onclick = () => api?.converterRevealFile?.(h.outputPath);

      btns.append(openBtn, folderBtn);
      card.append(strong, small, btns);
      listEl.append(card);
    }
  }

  function readOptions() {
    const quality = Number(el('et-quality-input')?.value || 92);
    const maxWidth = Number(el('et-max-width')?.value || 0);
    const roundDecimalsVal = Number(el('et-round-decimals')?.value ?? -1);
    return {
      quality,
      maxWidth,
      roundDecimals: roundDecimalsVal >= 0 ? roundDecimalsVal : null
    };
  }

  async function convertSingleItem(item) {
    if (!api?.converterConvertFile || converting) return;
    converting = true;
    item.status = 'running';
    item.statusText = `Convertendo para .${item.targetFormat.toUpperCase()}…`;
    renderQueue();

    try {
      const res = await api.converterConvertFile({
        sourcePath: item.path,
        targetFormat: item.targetFormat,
        outputDir: outputDir || undefined,
        options: readOptions()
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || 'Falha ao converter arquivo.');
      }
      item.status = 'done';
      item.outputPath = res.outputPath;
      item.outputName = res.outputName;
      item.outputSize = res.outputSize;
      item.statusText = `Concluído: ${res.outputName} (${formatBytes(res.outputSize)})`;
      history.unshift(res);
      renderHistory();
      notify(`Arquivo convertido com sucesso: ${res.outputName}`);
    } catch (err) {
      item.status = 'error';
      item.statusText = `Erro: ${err.message}`;
      notify(`Falha ao converter ${item.name}: ${err.message}`);
    } finally {
      converting = false;
      renderQueue();
    }
  }

  async function convertAll() {
    if (!api?.converterConvertFile || converting || !queue.length) return;
    converting = true;
    renderQueue();

    let okCount = 0;
    const opts = readOptions();

    for (const item of queue) {
      item.status = 'running';
      item.statusText = `Convertendo para .${item.targetFormat.toUpperCase()}…`;
      renderQueue();

      try {
        const res = await api.converterConvertFile({
          sourcePath: item.path,
          targetFormat: item.targetFormat,
          outputDir: outputDir || undefined,
          options: opts
        });
        if (!res || !res.ok) throw new Error(res?.error || 'Erro na conversão');
        item.status = 'done';
        item.outputPath = res.outputPath;
        item.outputName = res.outputName;
        item.outputSize = res.outputSize;
        item.statusText = `Concluído: ${res.outputName} (${formatBytes(res.outputSize)})`;
        history.unshift(res);
        okCount++;
      } catch (err) {
        item.status = 'error';
        item.statusText = `Erro: ${err.message}`;
      }
      renderQueue();
    }

    converting = false;
    renderQueue();
    renderHistory();
    notify(`Conversão em lote finalizada: ${okCount} de ${queue.length} arquivo(s) convertidos.`);
  }

  async function handlePickFiles() {
    if (!api?.converterPickFiles) {
      notify('Reinicie o Ratel para habilitar o seletor do conversor.');
      return;
    }
    const res = await api.converterPickFiles();
    if (res && Array.isArray(res.files) && res.files.length) {
      addFilesToQueue(res.files);
    }
  }

  function discardOptimizerIngestion(silent = false) {
    optSeq++;
    if (lastOptimizedOutputPath) {
      history = history.filter((h) => h.outputPath !== lastOptimizedOutputPath);
      lastOptimizedOutputPath = '';
      renderHistory();
    }
    const discardBtn = el('et-opt-discard-btn');
    if (discardBtn) discardBtn.hidden = true;
    const resultBox = el('et-opt-result');
    if (resultBox) {
      resultBox.innerHTML = '<p class="et-muted">Selecione uma planilha acima para gerar instantaneamente uma versão otimizada para análise no chat do Ratel.</p>';
    }
    if (!silent) {
      notify('Ingestão da planilha descartada.');
    }
  }

  function discardInspectorIngestion(silent = false) {
    inspSeq++;
    lastInspectedText = '';
    lastInspectedName = '';
    const copyBtn = el('et-insp-copy-text-btn');
    const chatBtn = el('et-insp-send-chat-btn');
    const discardBtn = el('et-insp-discard-btn');
    if (copyBtn) copyBtn.hidden = true;
    if (chatBtn) chatBtn.hidden = true;
    if (discardBtn) discardBtn.hidden = true;
    const resultBox = el('et-insp-result');
    if (resultBox) {
      resultBox.innerHTML = '<p class="et-muted">Nenhum arquivo selecionado. Clique no botão acima para analisar hashes SHA-256, MD5, tamanho exato e conteúdo textual.</p>';
    }
    if (!silent) {
      notify('Ingestão do arquivo descartada.');
    }
  }

  async function handleOptimizerPick() {
    if (!api?.converterPickFiles) return;
    const res = await api.converterPickFiles();
    if (!res?.files?.length) return;
    const file = res.files[0];
    const currentSeq = ++optSeq;
    const decimals = Number(el('et-opt-decimals')?.value ?? 2);
    const targetFormat = el('et-opt-format')?.value || 'csv';
    const resultBox = el('et-opt-result');
    const discardBtn = el('et-opt-discard-btn');
    if (discardBtn) discardBtn.hidden = false;
    if (resultBox) {
      resultBox.innerHTML = `<p>⏳ Otimizando planilha <strong>${file.name}</strong> com arredondamento de ${decimals} casa(s) decimal(is)…</p>`;
    }

    const conv = await api.converterConvertFile({
      sourcePath: file.path,
      targetFormat,
      options: { roundDecimals: decimals }
    });

    if (currentSeq !== optSeq) return;

    if (!conv || !conv.ok) {
      if (resultBox) {
        resultBox.innerHTML = `<p style="color:#ff6b7d">Erro ao otimizar planilha: ${conv?.error || 'Formato incompatível'}</p>`;
      }
      return;
    }

    lastOptimizedOutputPath = conv.outputPath || '';
    history.unshift(conv);
    renderHistory();

    const savingPct = conv.sourceSize > 0
      ? Math.max(0, Math.round((1 - conv.outputSize / conv.sourceSize) * 100))
      : 0;

    if (resultBox) {
      resultBox.innerHTML = '';
      const grid = document.createElement('div');
      grid.className = 'et-meta-grid';
      grid.innerHTML = `
        <div class="et-meta-box"><span>Arquivo Original</span><strong>${conv.sourceName} (${formatBytes(conv.sourceSize)})</strong></div>
        <div class="et-meta-box"><span>Arquivo Otimizado</span><strong>${conv.outputName} (${formatBytes(conv.outputSize)})</strong></div>
        <div class="et-meta-box"><span>Linhas × Colunas</span><strong>${conv.rowCount ?? '—'} linhas × ${conv.colCount ?? '—'} colunas</strong></div>
        <div class="et-meta-box"><span>Redução de Tamanho</span><strong>${savingPct > 0 ? savingPct + '% mais leve' : 'Concluído'} · ${conv.durationMs} ms</strong></div>
      `;
      const actions = document.createElement('div');
      actions.className = 'et-history-btns';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'as-primary';
      openBtn.textContent = 'Abrir Planilha Otimizada';
      openBtn.onclick = () => api.converterOpenFile(conv.outputPath);

      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'ghost';
      revealBtn.textContent = 'Mostrar na Pasta';
      revealBtn.onclick = () => api.converterRevealFile(conv.outputPath);

      const inlineDiscardBtn = document.createElement('button');
      inlineDiscardBtn.type = 'button';
      inlineDiscardBtn.className = 'ghost et-discard-btn';
      inlineDiscardBtn.textContent = '✕ Descartar ingestão';
      inlineDiscardBtn.onclick = () => discardOptimizerIngestion();

      actions.append(openBtn, revealBtn, inlineDiscardBtn);
      resultBox.append(grid, actions);
    }
    notify(`Planilha otimizada salva como ${conv.outputName}!`);
  }

  async function handleInspectorPick() {
    if (!api?.converterPickFiles || !api?.converterInspectFile) return;
    const picked = await api.converterPickFiles();
    if (!picked?.files?.length) return;
    const file = picked.files[0];
    const currentSeq = ++inspSeq;
    const resultBox = el('et-insp-result');
    const copyBtn = el('et-insp-copy-text-btn');
    const chatBtn = el('et-insp-send-chat-btn');
    const discardBtn = el('et-insp-discard-btn');

    if (discardBtn) discardBtn.hidden = false;
    if (resultBox) resultBox.innerHTML = `<p>🔍 Calculando hashes criptográficos e extraindo texto de <strong>${file.name}</strong>…</p>`;
    const info = await api.converterInspectFile(file.path);

    if (currentSeq !== inspSeq) return;

    if (!info || !info.ok) {
      if (resultBox) resultBox.innerHTML = `<p style="color:#ff6b7d">Erro ao inspecionar: ${info?.error || 'Falha desconhecida'}</p>`;
      return;
    }

    lastInspectedText = info.extractedPreview || '';
    lastInspectedName = info.name;

    if (copyBtn) copyBtn.hidden = !lastInspectedText;
    if (chatBtn) chatBtn.hidden = !lastInspectedText;
    if (discardBtn) discardBtn.hidden = false;

    if (resultBox) {
      resultBox.innerHTML = '';
      const grid = document.createElement('div');
      grid.className = 'et-meta-grid';
      grid.innerHTML = `
        <div class="et-meta-box"><span>Arquivo &amp; Tipo</span><strong>${info.name} (${info.label})</strong></div>
        <div class="et-meta-box"><span>Tamanho Exato</span><strong>${formatBytes(info.size)} (${info.size.toLocaleString('pt-BR')} bytes)</strong></div>
        <div class="et-meta-box"><span>SHA-256</span><code>${info.sha256}</code></div>
        <div class="et-meta-box"><span>MD5</span><code>${info.md5}</code></div>
      `;
      resultBox.append(grid);

      if (lastInspectedText) {
        const pre = document.createElement('pre');
        pre.className = 'et-preview-pre';
        pre.textContent = lastInspectedText;
        resultBox.append(pre);
      }

      const actions = document.createElement('div');
      actions.className = 'et-history-btns';
      actions.style.marginTop = '12px';

      const inlineDiscardBtn = document.createElement('button');
      inlineDiscardBtn.type = 'button';
      inlineDiscardBtn.className = 'ghost et-discard-btn';
      inlineDiscardBtn.textContent = '✕ Descartar ingestão';
      inlineDiscardBtn.onclick = () => discardInspectorIngestion();

      actions.append(inlineDiscardBtn);
      resultBox.append(actions);
    }
  }

  function readVideoConfigFromDom() {
    const engine = el('et-vid-engine')?.value || 'forge';
    return {
      aspectRatio: el('et-vid-aspect')?.value || '16:9',
      resolution: el('et-vid-resolution')?.value || '720p',
      fps: Number(el('et-vid-fps')?.value || 24),
      durationSeconds: Number(el('et-vid-duration')?.value || 5),
      outputFormat: el('et-vid-format')?.value || 'mp4',
      cameraMotion: el('et-vid-motion')?.value || 'kenburns_zoom_in',
      visualStyle: el('et-vid-style')?.value || 'cinematic',
      engine,
      generateForgeKeyframes: engine !== 'native',
      forgeHost: el('et-vid-host')?.value?.trim() || 'http://127.0.0.1:7860',
      outputDir: videoOutputDir || '',
      showSubtitles: el('et-vid-subtitles') ? Boolean(el('et-vid-subtitles').checked) : false
    };
  }

  function applyVideoConfigToDom(cfg = {}) {
    if (el('et-vid-aspect') && cfg.aspectRatio) el('et-vid-aspect').value = cfg.aspectRatio;
    if (el('et-vid-resolution') && cfg.resolution) el('et-vid-resolution').value = cfg.resolution;
    if (el('et-vid-fps') && cfg.fps) el('et-vid-fps').value = String(cfg.fps);
    if (el('et-vid-duration') && cfg.durationSeconds) {
      el('et-vid-duration').value = String(cfg.durationSeconds);
      if (el('et-vid-duration-lbl')) el('et-vid-duration-lbl').textContent = `${cfg.durationSeconds} s`;
    }
    if (el('et-vid-format') && cfg.outputFormat) el('et-vid-format').value = cfg.outputFormat;
    if (el('et-vid-motion') && cfg.cameraMotion) el('et-vid-motion').value = cfg.cameraMotion;
    if (el('et-vid-style') && cfg.visualStyle) el('et-vid-style').value = cfg.visualStyle;
    if (el('et-vid-engine') && cfg.engine) el('et-vid-engine').value = cfg.engine;
    if (el('et-vid-host') && cfg.forgeHost) el('et-vid-host').value = cfg.forgeHost;
    if (el('et-vid-subtitles') && typeof cfg.showSubtitles === 'boolean') {
      el('et-vid-subtitles').checked = cfg.showSubtitles;
    }
    if (typeof cfg.outputDir === 'string') {
      videoOutputDir = cfg.outputDir;
      if (el('et-vid-output-dir')) el('et-vid-output-dir').value = videoOutputDir;
      if (el('et-vid-reset-dir-btn')) el('et-vid-reset-dir-btn').hidden = !videoOutputDir;
    }
    updateVideoSpecSummary();
  }

  function updateVideoSpecSummary() {
    const cfg = readVideoConfigFromDom();
    const pill = el('et-vid-spec-summary');
    if (pill) {
      pill.textContent = `${cfg.aspectRatio} · ${cfg.resolution} · ${cfg.fps} FPS · ${cfg.durationSeconds}s · ${cfg.outputFormat.toUpperCase()}`;
    }
    const durLbl = el('et-vid-duration-lbl');
    if (durLbl) durLbl.textContent = `${cfg.durationSeconds} s`;
  }

  async function loadVideoConfig() {
    if (!api?.videoGetConfig) return;
    try {
      const res = await api.videoGetConfig();
      if (res?.ok && res.config) {
        applyVideoConfigToDom(res.config);
      }
    } catch (_) {}
  }

  async function saveVideoConfig() {
    const cfg = readVideoConfigFromDom();
    if (api?.videoSaveConfig) {
      await api.videoSaveConfig(cfg);
    }
    notify('Configuração de criação de vídeo salva com sucesso!', {
      title: 'Configuração de Vídeo Salva',
      tab: 'video'
    });
  }

  async function handlePickVideoImages() {
    if (!api?.videoPickImages) return;
    const res = await api.videoPickImages();
    if (res?.files?.length) {
      videoImages = res.files;
      const sumEl = el('et-vid-imgs-summary');
      const clearBtn = el('et-vid-clear-imgs-btn');
      if (sumEl) {
        sumEl.textContent = `${videoImages.length} imagem(ns) selecionada(s): ${videoImages.map((f) => f.name).join(', ')}`;
      }
      if (clearBtn) clearBtn.hidden = false;
    }
  }

  function clearVideoImages(silent = false) {
    videoImages = [];
    const sumEl = el('et-vid-imgs-summary');
    const clearBtn = el('et-vid-clear-imgs-btn');
    if (sumEl) {
      sumEl.textContent = 'Nenhuma imagem anexada (usará geração visual automática / Forge IA).';
    }
    if (clearBtn) clearBtn.hidden = true;
    if (!silent) notify('Imagens base do vídeo descartadas.', { tab: 'video' });
  }

  function discardVideoResult(silent = false) {
    videoSeq++;
    videoGenerating = false;
    const genBtn = el('et-vid-generate-btn');
    if (genBtn) {
      genBtn.disabled = false;
      genBtn.textContent = '🎬 Gerar Vídeo Agora';
    }
    const discardBtn = el('et-vid-discard-result-btn');
    if (discardBtn) discardBtn.hidden = true;
    const stage = el('et-vid-stage');
    if (stage) {
      stage.innerHTML = `
        <div class="et-empty-state">
          <span>🎞️</span>
          <p>Configure os parâmetros ao lado, escreva o prompt acima e clique em <strong>Gerar Vídeo Agora</strong>.</p>
        </div>
      `;
    }
    if (!silent) notify('Vídeo descartado do palco.', { tab: 'video' });
  }

  function renderVideoHistory() {
    const listEl = el('et-vid-history-list');
    if (!listEl) return;
    listEl.replaceChildren();

    if (etAnonMode) {
      const empty = document.createElement('div');
      empty.className = 'et-empty-small';
      empty.textContent = '🕶️ Modo Anônimo ativo — nenhum vídeo fica registrado no histórico.';
      listEl.append(empty);
      return;
    }

    if (!videoHistory.length) {
      const empty = document.createElement('div');
      empty.className = 'et-empty-small';
      empty.textContent = 'Os vídeos criados nesta sessão aparecerão aqui.';
      listEl.append(empty);
      return;
    }

    for (const v of videoHistory.slice(0, 20)) {
      const card = document.createElement('div');
      card.className = 'et-history-item';

      const strong = document.createElement('strong');
      strong.textContent = v.outputName;
      strong.title = v.outputPath;

      const small = document.createElement('small');
      small.textContent = `${v.aspectRatio} · ${v.width}×${v.height} · ${v.fps} FPS · ${v.durationSeconds}s (${formatBytes(v.outputSize)})`;

      const btns = document.createElement('div');
      btns.className = 'et-history-btns';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'ghost';
      openBtn.textContent = 'Abrir vídeo';
      openBtn.onclick = () => api?.converterOpenFile?.(v.outputPath);

      const folderBtn = document.createElement('button');
      folderBtn.type = 'button';
      folderBtn.className = 'ghost';
      folderBtn.textContent = 'Mostrar na pasta';
      folderBtn.onclick = () => api?.converterRevealFile?.(v.outputPath);

      btns.append(openBtn, folderBtn);
      card.append(strong, small, btns);
      listEl.append(card);
    }
  }

  async function handleGenerateVideo() {
    if (!api?.videoGenerate || videoGenerating) return;
    const promptText = el('et-vid-prompt')?.value?.trim() || '';
    if (!promptText && !videoImages.length) {
      notify('Escreva um prompt/roteiro ou selecione imagens de referência para gerar o vídeo.', { tab: 'video' });
      el('et-vid-prompt')?.focus();
      return;
    }

    const cfg = readVideoConfigFromDom();
    const currentSeq = ++videoSeq;
    videoGenerating = true;

    const genBtn = el('et-vid-generate-btn');
    const discardBtn = el('et-vid-discard-result-btn');
    const stage = el('et-vid-stage');

    if (genBtn) {
      genBtn.disabled = true;
      genBtn.textContent = '⏳ Renderizando Vídeo…';
    }
    if (discardBtn) discardBtn.hidden = false;
    if (stage) {
      stage.innerHTML = `<div class="et-empty-state"><span>🎬</span><p id="et-vid-live-progress">Preparando motor de IA visual na GPU para gerar <strong>${cfg.aspectRatio} (${cfg.resolution} · ${cfg.fps} FPS · ${cfg.durationSeconds}s)</strong>…</p></div>`;
    }

    let unsubscribeStatus = null;
    if (api?.onVideoStatus) {
      unsubscribeStatus = api.onVideoStatus((st) => {
        if (currentSeq !== videoSeq) return;
        const progEl = el('et-vid-live-progress');
        if (progEl && st?.detail) {
          progEl.innerHTML = `<strong>Etapa ${st.step || 1}/4:</strong> ${st.detail}`;
        }
      });
    }

    try {
      const res = await api.videoGenerate({
        prompt: promptText,
        imagePaths: videoImages.map((f) => f.path),
        anonymous: etAnonMode,
        config: { ...cfg, anonymous: etAnonMode }
      });

      if (currentSeq !== videoSeq) return;

      if (!res || !res.ok) {
        throw new Error(res?.error || 'Falha ao gerar o vídeo.');
      }

      const isAnonResult = Boolean(etAnonMode || res.anonymous);
      if (!isAnonResult) {
        videoHistory.unshift(res);
      }
      renderVideoHistory();

      if (stage) {
        stage.innerHTML = '';

        if (isAnonResult) {
          const anonTag = document.createElement('div');
          anonTag.className = 'et-anon-media-tag';
          anonTag.textContent = '🕶️ Vídeo Anônimo Temporário (apagado ao sair ou limpar)';
          stage.append(anonTag);
        }

        const playerBox = document.createElement('div');
        playerBox.className = 'et-vid-player-box';

        if (res.previewDataUrl) {
          const previewImg = document.createElement('img');
          previewImg.className = 'et-vid-player-media';
          previewImg.src = res.previewDataUrl;
          previewImg.alt = `Pré-visualização do vídeo ${res.outputName}`;
          playerBox.append(previewImg);
        }

        const grid = document.createElement('div');
        grid.className = 'et-meta-grid';
        grid.style.width = '100%';
        grid.innerHTML = `
          <div class="et-meta-box"><span>Arquivo Gerado</span><strong>${isAnonResult ? 'Temporário (Anônimo)' : res.outputName} (${formatBytes(res.outputSize)})</strong></div>
          <div class="et-meta-box"><span>Resolução &amp; Proporção</span><strong>${res.width}×${res.height} (${res.aspectRatio} · ${res.resolution})</strong></div>
          <div class="et-meta-box"><span>Quadros &amp; Duração</span><strong>${res.totalFrames} quadros · ${res.fps} FPS · ${res.durationSeconds}s</strong></div>
          <div class="et-meta-box"><span>Tempo de Renderização</span><strong>${(res.durationMs / 1000).toFixed(1)} s · Motor ${res.engineUsed.toUpperCase()}</strong></div>
        `;

        const actions = document.createElement('div');
        actions.className = 'et-history-btns';

        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'as-primary';
        openBtn.textContent = `▶ Abrir Vídeo (.${res.outputFormat.toUpperCase()})`;
        openBtn.onclick = () => api.converterOpenFile(res.outputPath);

        if (isAnonResult) {
          const saveCopyBtn = document.createElement('button');
          saveCopyBtn.type = 'button';
          saveCopyBtn.className = 'ghost';
          saveCopyBtn.textContent = '💾 Salvar Cópia…';
          saveCopyBtn.onclick = async () => {
            const saved = await api?.videoSaveCopy?.({ sourcePath: res.outputPath, format: res.outputFormat });
            if (saved?.ok) notify('Cópia do vídeo salva no local escolhido!', { tab: 'video' });
          };
          const shredBtn = document.createElement('button');
          shredBtn.type = 'button';
          shredBtn.className = 'ghost et-anon-purge-btn';
          shredBtn.textContent = '🧹 Apagar agora';
          shredBtn.onclick = () => purgeAnonMediaSession();
          actions.append(openBtn, saveCopyBtn, shredBtn);
        } else {
          const revealBtn = document.createElement('button');
          revealBtn.type = 'button';
          revealBtn.className = 'ghost';
          revealBtn.textContent = 'Mostrar na Pasta';
          revealBtn.onclick = () => api.converterRevealFile(res.outputPath);
          actions.append(openBtn, revealBtn);
        }

        const inlineDiscard = document.createElement('button');
        inlineDiscard.type = 'button';
        inlineDiscard.className = 'ghost et-discard-btn';
        inlineDiscard.textContent = '✕ Descartar vídeo';
        inlineDiscard.onclick = () => (isAnonResult ? purgeAnonMediaSession() : discardVideoResult());

        actions.append(inlineDiscard);
        stage.append(playerBox, grid, actions);
      }

      notify(
        isAnonResult
          ? `🕶️ Vídeo anônimo pronto (${res.width}×${res.height}) — temporário, apagado ao sair.`
          : `Vídeo gerado com sucesso: ${res.outputName} (${res.width}×${res.height})`,
        {
          title: isAnonResult ? '🕶️ Vídeo Anônimo Concluído' : '🎬 Vídeo Concluído!',
          tab: 'video',
          revealPath: isAnonResult ? undefined : res.outputPath
        }
      );
    } catch (err) {
      if (currentSeq !== videoSeq) return;
      if (stage) {
        stage.innerHTML = `<p style="color:#ff6b7d">Erro ao gerar vídeo: ${err.message}</p>`;
      }
      notify(`Falha na geração de vídeo: ${err.message}`, {
        title: 'Erro ao Gerar Vídeo',
        tab: 'video'
      });
    } finally {
      if (typeof unsubscribeStatus === 'function') unsubscribeStatus();
      if (currentSeq === videoSeq) {
        videoGenerating = false;
        if (genBtn) {
          genBtn.disabled = false;
          genBtn.textContent = '🎬 Gerar Vídeo Agora';
        }
      }
    }
  }

  // ============================================================================
  // Gerenciador de Modelos Profissionais Forge (4GB VRAM) & Pipeline 3 Etapas
  // ============================================================================
  function syncImageFluxHint(filename) {
    const isFlux = /flux|bnb-nf4|nf4-v2/i.test(String(filename || ''));
    const hint = el('et-img-flux-hint');
    if (hint) hint.style.display = isFlux ? 'block' : 'none';
    const cfgInput = el('et-img-cfg');
    const cfgLbl = el('et-img-cfg-lbl');
    if (isFlux && cfgInput) {
      cfgInput.value = '1';
      if (cfgLbl) cfgLbl.textContent = '1.0';
    } else if (!isFlux && cfgInput && Number(cfgInput.value) <= 1.5) {
      cfgInput.value = '7';
      if (cfgLbl) cfgLbl.textContent = '7.0';
    }
  }

  async function loadForgeModelsCatalog() {
    if (!api?.forgeModelsList) return;
    const grid = el('et-forge-catalog-grid');
    const selects = [el('et-forge-active-select'), el('et-img-model-select')].filter(Boolean);
    const host = el('et-vid-host')?.value?.trim() || el('et-img-host')?.value?.trim() || 'http://127.0.0.1:7860';

    try {
      const res = await api.forgeModelsList({ host });
      if (!res?.ok) return;

      if (selects.length && Array.isArray(res.installed)) {
        const list = res.installed.length
          ? res.installed
          : [{ filename: 'v1-5-pruned-emaonly.safetensors', sizeBytes: 0 }];
        for (const select of selects) {
          select.innerHTML = '';
          for (const m of list) {
            const opt = document.createElement('option');
            opt.value = m.filename;
            const sizeTag = m.sizeBytes > 0 ? ` (${(m.sizeBytes / (1024 * 1024 * 1024)).toFixed(2)} GB)` : '';
            const fluxTag = /flux|bnb-nf4|nf4-v2/i.test(m.filename) ? ' ⚡Flux' : '';
            opt.textContent = `${m.filename}${sizeTag}${fluxTag}`;
            if (res.activeCheckpoint && String(res.activeCheckpoint).includes(m.filename.replace(/\.[^.]+$/, ''))) {
              opt.selected = true;
            }
            select.append(opt);
          }
        }
        syncImageFluxHint(el('et-img-model-select')?.value || res.activeCheckpoint);
      }

      if (grid && Array.isArray(res.recommended)) {
        grid.replaceChildren();
        for (const rec of res.recommended) {
          const card = document.createElement('div');
          card.className = `et-forge-model-item${rec.installed ? ' is-installed' : ''}`;

          const topWrap = document.createElement('div');
          const top = document.createElement('div');
          top.className = 'et-forge-model-top';

          const title = document.createElement('strong');
          title.textContent = rec.name;

          const badge = document.createElement('span');
          badge.className = `et-forge-badge${rec.installed ? ' installed' : ''}`;
          badge.textContent = rec.installed ? '✓ Instalado' : rec.badge || '4GB VRAM';

          top.append(title, badge);

          const desc = document.createElement('p');
          desc.textContent = rec.description;

          topWrap.append(top, desc);

          const foot = document.createElement('div');
          foot.className = 'et-forge-model-foot';

          const sizeInfo = document.createElement('span');
          sizeInfo.textContent = `${rec.sizeLabel} · ${rec.vramRequired}`;

          const actionBtn = document.createElement('button');
          actionBtn.type = 'button';

          if (rec.installed) {
            actionBtn.className = 'ghost';
            actionBtn.textContent = 'Usar este modelo';
            actionBtn.onclick = () => {
              for (const s of selects) s.value = rec.filename;
              handleApplyForgeModel(rec.filename, 'video');
            };
          } else {
            actionBtn.className = 'as-primary';
            actionBtn.style.padding = '5px 11px';
            actionBtn.style.fontSize = '11.5px';
            actionBtn.textContent = '⬇ Baixar e Instalar';
            actionBtn.onclick = () => handleDownloadForgeModel(rec);
          }

          foot.append(sizeInfo, actionBtn);
          card.append(topWrap, foot);
          grid.append(card);
        }
      }
    } catch (_) {}
  }

  async function handleApplyForgeModel(filenameOverride, sourceTab = 'video') {
    if (!api?.forgeModelsSetActive) return;
    const vidSelect = el('et-forge-active-select');
    const imgSelect = el('et-img-model-select');
    const btn = sourceTab === 'image' ? el('et-img-apply-model-btn') : el('et-forge-apply-model-btn');
    const filename = filenameOverride || (sourceTab === 'image' ? imgSelect?.value : vidSelect?.value) || vidSelect?.value || imgSelect?.value;
    if (!filename) return;
    if (vidSelect) vidSelect.value = filename;
    if (imgSelect) imgSelect.value = filename;
    syncImageFluxHint(filename);
    const host = el('et-img-host')?.value?.trim() || el('et-vid-host')?.value?.trim() || 'http://127.0.0.1:7860';

    const origLabel = btn?.textContent || 'Ativar Modelo Selecionado';
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Trocando modelo na GPU…';
    }
    try {
      const res = await api.forgeModelsSetActive({ filename, host });
      if (res?.ok) {
        const isFlux = /flux|bnb-nf4|nf4-v2/i.test(filename);
        notify(
          isFlux
            ? `FLUX ativado (${filename})! O Ratel já ajustou CFG 1.0 e Euler/Simple automaticamente.`
            : `Modelo ativo alterado para ${filename}! Todas as imagens e vídeos usarão este checkpoint.`,
          {
            title: isFlux ? '⚡ FLUX 12B Ativado no Forge' : '🎨 Modelo Forge Ativado',
            tab: sourceTab
          }
        );
      } else {
        notify(
          res?.error ||
            `Modelo ${filename} selecionado! Ele será carregado automaticamente assim que o Forge iniciar.`,
          {
            title: 'Modelo Forge Selecionado',
            tab: sourceTab
          }
        );
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origLabel;
      }
    }
  }

  async function handleDownloadForgeModel(rec) {
    if (!api?.forgeModelsDownload) return;
    if (activeForgeDownloadId) {
      notify('Já existe um download de modelo em andamento. Aguarde ou cancele o atual.', { tab: 'video' });
      return;
    }

    activeForgeDownloadId = rec.id;
    const dlBox = el('et-forge-dl-box');
    const titleEl = el('et-forge-dl-title');
    const statsEl = el('et-forge-dl-stats');
    const fillEl = el('et-forge-dl-fill');
    const pathEl = el('et-forge-dl-path');

    if (dlBox) dlBox.hidden = false;
    if (titleEl) titleEl.textContent = `Baixando ${rec.name} (${rec.filename})…`;
    if (statsEl) statsEl.textContent = 'Conectando ao servidor…';
    if (fillEl) fillEl.style.width = '3%';
    if (pathEl) pathEl.textContent = 'Salvando diretamente na pasta models/Stable-diffusion do Forge…';

    try {
      const res = await api.forgeModelsDownload({ modelId: rec.id });
      activeForgeDownloadId = null;
      if (dlBox) dlBox.hidden = true;

      if (res?.ok) {
        await loadForgeModelsCatalog();
        notify(`Modelo ${rec.name} baixado e instalado com sucesso! Clique em "Usar este modelo" para ativá-lo.`, {
          title: '✅ Novo Modelo de IA Instalado!',
          tab: 'video',
          revealPath: res.filePath
        });
      } else {
        notify(`Download interrompido: ${res?.error || 'Cancelado'}`, {
          title: 'Download de Modelo',
          tab: 'video'
        });
      }
    } catch (err) {
      activeForgeDownloadId = null;
      if (dlBox) dlBox.hidden = true;
      notify(`Erro ao baixar modelo: ${err.message}`, { tab: 'video' });
    }
  }

  async function handleCancelForgeDownload() {
    if (!activeForgeDownloadId || !api?.forgeModelsCancelDownload) return;
    const id = activeForgeDownloadId;
    activeForgeDownloadId = null;
    await api.forgeModelsCancelDownload(id);
    const dlBox = el('et-forge-dl-box');
    if (dlBox) dlBox.hidden = true;
    notify('Download do modelo cancelado.', { tab: 'video' });
  }

  function bindEvents() {
    if (typeof document === 'undefined') return;

    document.addEventListener('click', (e) => {
      const openTrig = e.target.closest('[data-extras="open"]');
      if (openTrig) {
        open();
        return;
      }
      const closeTrig = e.target.closest('[data-extras="close"]');
      if (closeTrig) {
        close();
        return;
      }
      const tabBtn = e.target.closest('[data-et-tab]');
      if (tabBtn) {
        switchTab(tabBtn.dataset.etTab);
      }
    });

    el('et-pick-files-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      handlePickFiles();
    });

    const dropzone = el('et-dropzone');
    if (dropzone) {
      dropzone.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        handlePickFiles();
      });
      dropzone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handlePickFiles();
        }
      });
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
      });
      dropzone.addEventListener('drop', async (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        const droppedFiles = Array.from(e.dataTransfer?.files || []);
        const paths = droppedFiles.map((f) => f.path).filter(Boolean);
        if (paths.length && api?.converterInspectPaths) {
          const res = await api.converterInspectPaths(paths);
          if (res?.files?.length) addFilesToQueue(res.files);
        }
      });
    }

    el('et-batch-format')?.addEventListener('change', (e) => {
      const targetFmt = e.target.value;
      if (!targetFmt) return;
      let changed = 0;
      for (const item of queue) {
        if (item.targets.includes(targetFmt)) {
          item.targetFormat = targetFmt;
          changed++;
        }
      }
      e.target.value = '';
      if (changed > 0) {
        renderQueue();
        notify(`Formato .${targetFmt.toUpperCase()} aplicado a ${changed} arquivo(s).`);
      } else {
        notify(`Nenhum arquivo na fila suporta conversão direta para .${targetFmt.toUpperCase()}.`);
      }
    });

    el('et-clear-queue-btn')?.addEventListener('click', () => {
      if (converting) return;
      queue = [];
      renderQueue();
    });

    el('et-convert-all-btn')?.addEventListener('click', () => {
      convertAll();
    });

    el('et-pick-dir-btn')?.addEventListener('click', async () => {
      if (!api?.converterPickOutputDir) return;
      const picked = await api.converterPickOutputDir(outputDir);
      if (picked) {
        outputDir = picked;
        const dirInput = el('et-output-dir');
        const resetBtn = el('et-reset-dir-btn');
        if (dirInput) dirInput.value = picked;
        if (resetBtn) resetBtn.hidden = false;
      }
    });

    el('et-reset-dir-btn')?.addEventListener('click', () => {
      outputDir = '';
      const dirInput = el('et-output-dir');
      const resetBtn = el('et-reset-dir-btn');
      if (dirInput) dirInput.value = '';
      if (resetBtn) resetBtn.hidden = true;
    });

    el('et-quality-input')?.addEventListener('input', (e) => {
      const valEl = el('et-quality-val');
      if (valEl) valEl.textContent = `${e.target.value}%`;
    });

    el('et-clear-history-btn')?.addEventListener('click', () => {
      history = [];
      renderHistory();
    });

    el('et-opt-pick-btn')?.addEventListener('click', () => handleOptimizerPick());
    el('et-opt-discard-btn')?.addEventListener('click', () => discardOptimizerIngestion());
    el('et-insp-pick-btn')?.addEventListener('click', () => handleInspectorPick());
    el('et-insp-discard-btn')?.addEventListener('click', () => discardInspectorIngestion());

    el('et-insp-copy-text-btn')?.addEventListener('click', async () => {
      if (!lastInspectedText) return;
      try {
        await navigator.clipboard.writeText(lastInspectedText);
        notify('Texto extraído copiado para a área de transferência!');
      } catch (_) {}
    });

    el('et-insp-send-chat-btn')?.addEventListener('click', () => {
      if (!lastInspectedText) return;
      close();
      const input = el('in');
      if (input) {
        input.value = `Analise o conteúdo extraído do arquivo "${lastInspectedName}":\n\n${lastInspectedText.slice(0, 8000)}`;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      }
    });

    // Eventos da Aba de Configuração e Geração de Vídeo
    ['et-vid-aspect', 'et-vid-resolution', 'et-vid-fps', 'et-vid-duration', 'et-vid-format'].forEach((id) => {
      el(id)?.addEventListener('input', () => updateVideoSpecSummary());
      el(id)?.addEventListener('change', () => updateVideoSpecSummary());
    });

    el('et-vid-pick-imgs-btn')?.addEventListener('click', () => handlePickVideoImages());
    el('et-vid-clear-imgs-btn')?.addEventListener('click', () => clearVideoImages());
    el('et-vid-generate-btn')?.addEventListener('click', () => handleGenerateVideo());
    el('et-vid-discard-result-btn')?.addEventListener('click', () => discardVideoResult());
    el('et-vid-save-config-btn')?.addEventListener('click', () => saveVideoConfig());
    el('et-vid-clear-history-btn')?.addEventListener('click', () => {
      videoHistory = [];
      renderVideoHistory();
    });

    el('et-vid-pick-dir-btn')?.addEventListener('click', async () => {
      if (!api?.converterPickOutputDir) return;
      const picked = await api.converterPickOutputDir(videoOutputDir);
      if (picked) {
        videoOutputDir = picked;
        if (el('et-vid-output-dir')) el('et-vid-output-dir').value = picked;
        if (el('et-vid-reset-dir-btn')) el('et-vid-reset-dir-btn').hidden = false;
      }
    });

    el('et-vid-reset-dir-btn')?.addEventListener('click', () => {
      videoOutputDir = '';
      if (el('et-vid-output-dir')) el('et-vid-output-dir').value = '';
      if (el('et-vid-reset-dir-btn')) el('et-vid-reset-dir-btn').hidden = true;
    });

    el('et-forge-refresh-models-btn')?.addEventListener('click', () => loadForgeModelsCatalog());
    el('et-forge-apply-model-btn')?.addEventListener('click', () => handleApplyForgeModel(null, 'video'));
    el('et-forge-dl-cancel-btn')?.addEventListener('click', () => handleCancelForgeDownload());
    el('et-img-refresh-models-btn')?.addEventListener('click', () => loadForgeModelsCatalog());
    el('et-img-apply-model-btn')?.addEventListener('click', () => handleApplyForgeModel(null, 'image'));
    el('et-img-start-forge-btn')?.addEventListener('click', async () => {
      const btn = el('et-img-start-forge-btn');
      if (!window.ForgeClient?.startServer) return;
      if (btn) { btn.disabled = true; btn.textContent = '⏳ Ligando…'; }
      try {
        const res = await window.ForgeClient.startServer();
        notify(res?.ok ? 'Stable Diffusion Forge iniciado! Aguarde o terminal abrir em http://127.0.0.1:7860.' : (res?.error || 'Não foi possível iniciar o Forge.'), { tab: 'image' });
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '▶ Ligar Forge'; }
      }
    });
    el('et-img-model-select')?.addEventListener('change', (e) => {
      syncImageFluxHint(e.target.value);
      if (el('et-forge-active-select')) el('et-forge-active-select').value = e.target.value;
    });
    el('et-forge-active-select')?.addEventListener('change', (e) => {
      syncImageFluxHint(e.target.value);
      if (el('et-img-model-select')) el('et-img-model-select').value = e.target.value;
    });

    // ========================================================================
    // Chat Diretor de Vídeo + Estúdio de Imagens IA com Chat do Ratel
    // ========================================================================
    const videoChatHistory = [];
    const imageChatHistory = [];
    let imageHistory = [];
    let imageGenerating = false;
    let abortImageGen = null;

    function appendDirectorMsg(feedId, role, text) {
      const feed = el(feedId);
      if (!feed) return;
      const div = document.createElement('div');
      div.className = `et-director-msg ${role}`;
      const who = document.createElement('strong');
      who.textContent = role === 'user' ? 'Você' : (feedId.includes('img') ? 'Ratel Diretor de Arte' : 'Ratel Diretor');
      const p = document.createElement('p');
      p.textContent = String(text || '');
      div.append(who, p);
      feed.append(div);
      feed.scrollTop = feed.scrollHeight;
    }

    function applyVideoPatchToUI(patch = {}) {
      if (patch.aspectRatio && el('et-vid-aspect')) el('et-vid-aspect').value = patch.aspectRatio;
      if (patch.resolution && el('et-vid-resolution')) el('et-vid-resolution').value = patch.resolution;
      if (patch.fps && el('et-vid-fps')) el('et-vid-fps').value = String(patch.fps);
      if (patch.durationSeconds && el('et-vid-duration')) el('et-vid-duration').value = String(patch.durationSeconds);
      if (patch.cameraMotion && el('et-vid-motion')) el('et-vid-motion').value = patch.cameraMotion;
      if (patch.visualStyle && el('et-vid-style')) el('et-vid-style').value = patch.visualStyle;
      if (typeof patch.showSubtitles === 'boolean' && el('et-vid-subtitles')) el('et-vid-subtitles').checked = patch.showSubtitles;
      updateVideoSpecSummary();
    }

    async function handleVideoDirectorMessage(rawText) {
      const instruction = String(rawText || '').trim();
      if (!instruction) return;
      const sendBtn = el('et-vid-chat-send');
      const inputEl = el('et-vid-chat-input');
      if (inputEl) inputEl.value = '';
      appendDirectorMsg('et-vid-chat-feed', 'user', instruction);
      videoChatHistory.push({ role: 'user', text: instruction });

      if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Pensando…'; }
      try {
        const director = window.RatelMediaDirector;
        const currentPrompt = el('et-vid-prompt')?.value?.trim() || '';
        const currentConfig = readVideoConfigFromUI();
        const ollamaHost = (typeof S !== 'undefined' && S.ollamaHost) || 'http://127.0.0.1:11434';
        const ollamaModel = (typeof S !== 'undefined' && S.model && !String(S.model).startsWith('agent:')) ? S.model : 'qwen3.5:4b';

        const res = director
          ? await director.refineMediaWithRatel({
              mediaType: 'video',
              instruction,
              currentPrompt,
              currentConfig,
              history: videoChatHistory,
              ollamaHost,
              ollamaModel
            })
          : { updatedPrompt: currentPrompt ? `${currentPrompt}. ${instruction}` : instruction, configPatch: {}, assistantReply: 'Prompt atualizado!', shouldRegenerate: true };

        if (el('et-vid-prompt')) el('et-vid-prompt').value = res.updatedPrompt;
        applyVideoPatchToUI(res.configPatch || {});
        appendDirectorMsg('et-vid-chat-feed', 'bot', res.assistantReply);
        videoChatHistory.push({ role: 'bot', text: res.assistantReply });

        if (res.shouldRegenerate && el('et-vid-chat-autogen')?.checked && !videoGenerating) {
          handleGenerateVideo();
        }
      } finally {
        if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Enviar ajuste ↑'; }
      }
    }

    el('et-vid-chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      handleVideoDirectorMessage(el('et-vid-chat-input')?.value || '');
    });
    document.querySelectorAll('[data-et-vid-quick]').forEach((btn) => {
      btn.addEventListener('click', () => handleVideoDirectorMessage(btn.dataset.etVidQuick));
    });

    // --- Estúdio de Criação de Imagens IA ---
    function readImageConfigFromUI() {
      const aspect = el('et-img-aspect')?.value || '1:1';
      const dims = window.RatelMediaDirector?.IMAGE_DIMENSIONS?.[aspect] || { width: 512, height: 512 };
      const steps = Number(el('et-img-steps')?.value) || 22;
      const cfgScale = Number(el('et-img-cfg')?.value) || 7;
      return {
        aspectRatio: aspect,
        width: dims.width,
        height: dims.height,
        qualityMode: el('et-img-quality')?.value || 'comum',
        visualStyle: el('et-img-style')?.value || 'cinematic',
        steps,
        cfgScale,
        negativePrompt: el('et-img-negative')?.value?.trim() || '',
        forgeHost: el('et-img-host')?.value?.trim() || 'http://127.0.0.1:7860',
        enhancePrompt: el('et-img-enhance')?.checked !== false
      };
    }

    function updateImageSpecSummary() {
      const cfg = readImageConfigFromUI();
      if (el('et-img-steps-lbl')) el('et-img-steps-lbl').textContent = String(cfg.steps);
      if (el('et-img-cfg-lbl')) el('et-img-cfg-lbl').textContent = cfg.cfgScale.toFixed(1);
      const pill = el('et-img-spec-summary');
      if (pill) {
        const qLabel = cfg.qualityMode === 'pro' ? 'Pro (3 Etapas)' : 'Comum';
        pill.textContent = `${cfg.aspectRatio} (${cfg.width}×${cfg.height}) · ${qLabel} · ${cfg.steps} passos · CFG ${cfg.cfgScale.toFixed(1)}`;
      }
    }

    function renderImageHistory() {
      const list = el('et-img-history-list');
      if (!list) return;
      if (etAnonMode) {
        list.innerHTML = '<div class="et-empty-small">🕶️ Modo Anônimo ativo — nenhuma imagem fica registrada no histórico.</div>';
        return;
      }
      if (!imageHistory.length) {
        list.innerHTML = '<div class="et-empty-small">As imagens criadas nesta sessão aparecerão aqui.</div>';
        return;
      }
      list.replaceChildren();
      for (const item of imageHistory) {
        const row = document.createElement('div');
        row.className = 'et-history-item';
        const title = document.createElement('strong');
        title.textContent = item.prompt.slice(0, 60);
        const sub = document.createElement('small');
        sub.textContent = `${item.width}×${item.height} · ${item.qualityMode === 'pro' ? 'Pro' : 'Comum'} · ${item.at}`;
        const btns = document.createElement('div');
        btns.className = 'et-history-btns';
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'ghost';
        viewBtn.textContent = 'Ver';
        viewBtn.onclick = () => showImageResult(item);
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'ghost';
        openBtn.textContent = 'Abrir';
        openBtn.onclick = () => item.filePath && api?.converterOpenFile?.(item.filePath);
        btns.append(viewBtn, openBtn);
        row.append(title, sub, btns);
        list.append(row);
      }
    }

    function showImageResult(item) {
      const stage = el('et-img-stage');
      const discardBtn = el('et-img-discard-btn');
      if (discardBtn) discardBtn.hidden = false;
      if (!stage) return;
      stage.innerHTML = '';

      if (item.anonymous) {
        const anonTag = document.createElement('div');
        anonTag.className = 'et-anon-media-tag';
        anonTag.textContent = '🕶️ Imagem Anônima Temporária (apagada ao sair ou limpar)';
        stage.append(anonTag);
      }

      const box = document.createElement('div');
      box.className = 'et-vid-player-box';
      const img = document.createElement('img');
      img.className = 'et-img-preview-media';
      img.src = item.dataUrl || (item.filePath ? 'file:///' + item.filePath.replace(/\\/g, '/') : '');
      img.alt = item.prompt;
      box.append(img);

      const grid = document.createElement('div');
      grid.className = 'et-meta-grid';
      grid.style.width = '100%';
      grid.innerHTML = `
        <div class="et-meta-box"><span>Resolução</span><strong>${item.width}×${item.height} (${item.aspectRatio})</strong></div>
        <div class="et-meta-box"><span>Qualidade</span><strong>${item.qualityMode === 'pro' ? 'Pro · Pipeline 3 Etapas' : 'Comum (Rápido)'}</strong></div>
        <div class="et-meta-box"><span>Passos &amp; CFG</span><strong>${item.steps} passos · CFG ${item.cfgScale}</strong></div>
      `;

      const actions = document.createElement('div');
      actions.className = 'et-history-btns';
      if (item.filePath) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'as-primary';
        openBtn.textContent = '▶ Abrir Imagem (PNG)';
        openBtn.onclick = () => api?.converterOpenFile?.(item.filePath);

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'ghost';
        saveBtn.textContent = '💾 Salvar Cópia…';
        saveBtn.onclick = async () => {
          const saved = await window.ForgeClient?.saveImage?.({ sourcePath: item.filePath, prompt: item.prompt });
          if (saved?.ok) notify('Cópia da imagem salva com sucesso!', { tab: 'image' });
        };

        const revealBtn = document.createElement('button');
        revealBtn.type = 'button';
        revealBtn.className = 'ghost';
        revealBtn.textContent = 'Mostrar na Pasta';
        revealBtn.onclick = () => api?.converterRevealFile?.(item.filePath);

        if (item.anonymous) {
          const shredBtn = document.createElement('button');
          shredBtn.type = 'button';
          shredBtn.className = 'ghost et-anon-purge-btn';
          shredBtn.textContent = '🧹 Apagar agora';
          shredBtn.onclick = () => purgeAnonMediaSession();
          actions.append(openBtn, saveBtn, shredBtn);
        } else {
          actions.append(openBtn, saveBtn, revealBtn);
        }
      }

      stage.append(box, grid, actions);
    }

    onAnonImageCleanup = () => {
      imageChatHistory.length = 0;
      discardImageResult();
    };
    onAnonImageHistoryRefresh = () => renderImageHistory();

    function discardImageResult() {
      if (typeof abortImageGen === 'function') {
        try { abortImageGen(); } catch (_) {}
        abortImageGen = null;
      }
      imageGenerating = false;
      const genBtn = el('et-img-generate-btn');
      if (genBtn) { genBtn.disabled = false; genBtn.textContent = '🎨 Gerar Imagem Agora'; }
      if (el('et-img-discard-btn')) el('et-img-discard-btn').hidden = true;
      if (el('et-img-stage')) {
        el('et-img-stage').innerHTML = '<div class="et-empty-state"><span>🖼️</span><p>Configure os parâmetros ao lado, escreva o prompt acima e clique em <strong>Gerar Imagem Agora</strong>.</p></div>';
      }
    }

    async function ensureForgeRunningForImage(hostUrl, stageEl) {
      if (!window.ForgeClient?.checkConnection) return true;
      window.ForgeClient.setHost(hostUrl);
      const st = await window.ForgeClient.checkConnection();
      if (st?.online && st?.apiEnabled) return true;
      if (!st?.installed || !window.ForgeClient?.startServer) return false;

      if (stageEl) {
        stageEl.innerHTML = `<div class="et-empty-state"><span>🚀</span><p id="et-img-live-progress">Iniciando Stable Diffusion Forge em <strong>${hostUrl}</strong>… aguarde o carregamento da GPU (pode levar 20–60 s na primeira vez).</p></div>`;
      }
      const started = await window.ForgeClient.startServer({ restartIfRunning: Boolean(st?.online && !st?.apiEnabled) });
      if (!started?.ok) return false;

      const deadline = Date.now() + 90000;
      let dots = 0;
      while (Date.now() < deadline && imageGenerating) {
        await new Promise((r) => setTimeout(r, 2000));
        const check = await window.ForgeClient.checkConnection();
        if (check?.online && check?.apiEnabled) {
          loadForgeModelsCatalog();
          return true;
        }
        dots = (dots + 1) % 4;
        const pEl = el('et-img-live-progress');
        if (pEl) pEl.textContent = `Aguardando Stable Diffusion Forge ficar pronto em ${hostUrl}${'.'.repeat(dots + 1)}`;
      }
      return false;
    }

    async function handleGenerateImage() {
      if (imageGenerating) return;
      const rawPrompt = el('et-img-prompt')?.value?.trim() || '';
      if (!rawPrompt) {
        notify('Escreva o prompt da imagem ou peça no chat com o Ratel.', { tab: 'image' });
        el('et-img-prompt')?.focus();
        return;
      }
      if (!window.ForgeClient?.generateImage) {
        notify('Módulo Stable Diffusion Forge não disponível.', { tab: 'image' });
        return;
      }

      const cfg = readImageConfigFromUI();
      const styleHint = window.RatelMediaDirector?.IMAGE_STYLE_TAGS?.[cfg.visualStyle] || '';
      const fullPrompt = styleHint ? `${rawPrompt}, ${styleHint}` : rawPrompt;
      window.ForgeClient.setHost(cfg.forgeHost);
      api?.resourcesAcquireGpu?.('forge', { ollamaHost: (typeof S !== 'undefined' && S.ollamaHost) || 'http://127.0.0.1:11434' }).catch?.(() => {});

      imageGenerating = true;
      const genBtn = el('et-img-generate-btn');
      const stage = el('et-img-stage');
      if (genBtn) { genBtn.disabled = true; genBtn.textContent = '⏳ Preparando Forge…'; }
      if (el('et-img-discard-btn')) el('et-img-discard-btn').hidden = false;

      const forgeReady = await ensureForgeRunningForImage(cfg.forgeHost, stage);
      if (!imageGenerating) return; // usuário cancelou enquanto subia
      if (genBtn) genBtn.textContent = '⏳ Gerando Imagem…';
      if (stage && forgeReady) {
        stage.innerHTML = `<div class="et-empty-state"><span>🎨</span><p id="et-img-live-progress">Gerando no Stable Diffusion Forge (${cfg.width}×${cfg.height} · ${cfg.qualityMode === 'pro' ? 'Pro 3 Etapas' : 'Comum'})…</p></div>`;
      }

      const ollamaHost = (typeof S !== 'undefined' && S.ollamaHost) || 'http://127.0.0.1:11434';
      const isAnonReq = Boolean(etAnonMode);
      abortImageGen = window.ForgeClient.generateImage({
        prompt: fullPrompt,
        negativePrompt: cfg.negativePrompt,
        enhancePrompt: cfg.enhancePrompt,
        qualityMode: cfg.qualityMode,
        width: cfg.width,
        height: cfg.height,
        steps: cfg.steps,
        cfgScale: cfg.cfgScale,
        anonymous: isAnonReq,
        ollamaHost,
        onStatus: (st) => {
          const pEl = el('et-img-live-progress');
          if (pEl && st?.message) pEl.textContent = st.message;
        },
        onDone: (done) => {
          imageGenerating = false;
          abortImageGen = null;
          if (genBtn) { genBtn.disabled = false; genBtn.textContent = '🎨 Gerar Imagem Agora'; }
          const isAnonDone = Boolean(isAnonReq || done?.anonymous);
          const item = {
            anonymous: isAnonDone,
            prompt: rawPrompt,
            dataUrl: done?.dataUrl || (done?.base64 ? `data:image/png;base64,${done.base64}` : ''),
            filePath: done?.filePath || '',
            width: done?.width || cfg.width,
            height: done?.height || cfg.height,
            aspectRatio: cfg.aspectRatio,
            qualityMode: cfg.qualityMode,
            steps: cfg.steps,
            cfgScale: cfg.cfgScale,
            at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
          };
          if (!isAnonDone) {
            imageHistory.unshift(item);
          }
          renderImageHistory();
          showImageResult(item);
          notify(
            isAnonDone
              ? `🕶️ Imagem anônima pronta (${item.width}×${item.height}) — temporária, apagada ao sair.`
              : `Imagem gerada (${item.width}×${item.height})!`,
            {
              title: isAnonDone ? '🕶️ Imagem Anônima Concluída' : '🎨 Imagem Concluída!',
              tab: 'image',
              revealPath: isAnonDone ? undefined : item.filePath
            }
          );
        },
        onError: (err) => {
          imageGenerating = false;
          abortImageGen = null;
          if (genBtn) { genBtn.disabled = false; genBtn.textContent = '🎨 Gerar Imagem Agora'; }
          const msg = err?.text || err?.message || 'Erro ao gerar imagem no Forge.';
          if (stage) {
            stage.innerHTML = '';
            const p = document.createElement('p');
            p.style.cssText = 'color:#ff6b7d;white-space:pre-line;margin:0 0 12px';
            p.textContent = msg;
            stage.append(p);
            if (err?.canStart && window.ForgeClient?.startServer) {
              const startBtn = document.createElement('button');
              startBtn.type = 'button';
              startBtn.className = 'as-primary';
              startBtn.textContent = err?.needsRestart ? '🔄 Reiniciar Stable Diffusion Forge' : '▶ Iniciar Stable Diffusion Forge';
              startBtn.onclick = async () => {
                startBtn.disabled = true;
                startBtn.textContent = '⏳ Iniciando Forge…';
                const r = await window.ForgeClient.startServer({ restartIfRunning: Boolean(err?.needsRestart) });
                notify(r?.ok ? 'Forge iniciado! Aguarde ~20–40 s o terminal mostrar http://127.0.0.1:7860 e tente gerar novamente.' : (r?.error || 'Não foi possível iniciar o Forge.'), { tab: 'image' });
                startBtn.disabled = false;
                startBtn.textContent = '▶ Iniciar Stable Diffusion Forge';
              };
              stage.append(startBtn);
            }
          }
          notify(msg, { title: 'Erro ao Gerar Imagem', tab: 'image' });
        }
      });
    }

    function applyImagePatchToUI(patch = {}) {
      if (patch.aspectRatio && el('et-img-aspect')) el('et-img-aspect').value = patch.aspectRatio;
      if (patch.qualityMode && el('et-img-quality')) el('et-img-quality').value = patch.qualityMode;
      if (patch.visualStyle && el('et-img-style')) el('et-img-style').value = patch.visualStyle;
      if (patch.steps && el('et-img-steps')) el('et-img-steps').value = String(patch.steps);
      if (patch.cfgScale && el('et-img-cfg')) el('et-img-cfg').value = String(patch.cfgScale);
      updateImageSpecSummary();
    }

    async function handleImageDirectorMessage(rawText) {
      const instruction = String(rawText || '').trim();
      if (!instruction) return;
      const sendBtn = el('et-img-chat-send');
      const inputEl = el('et-img-chat-input');
      if (inputEl) inputEl.value = '';
      appendDirectorMsg('et-img-chat-feed', 'user', instruction);
      imageChatHistory.push({ role: 'user', text: instruction });

      if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Pensando…'; }
      try {
        const director = window.RatelMediaDirector;
        const currentPrompt = el('et-img-prompt')?.value?.trim() || '';
        const currentConfig = readImageConfigFromUI();
        const ollamaHost = (typeof S !== 'undefined' && S.ollamaHost) || 'http://127.0.0.1:11434';
        const ollamaModel = (typeof S !== 'undefined' && S.model && !String(S.model).startsWith('agent:')) ? S.model : 'qwen3.5:4b';

        const res = director
          ? await director.refineMediaWithRatel({
              mediaType: 'image',
              instruction,
              currentPrompt,
              currentConfig,
              history: imageChatHistory,
              ollamaHost,
              ollamaModel
            })
          : { updatedPrompt: currentPrompt ? `${currentPrompt}. ${instruction}` : instruction, configPatch: {}, assistantReply: 'Prompt atualizado!', shouldRegenerate: true };

        if (el('et-img-prompt')) el('et-img-prompt').value = res.updatedPrompt;
        applyImagePatchToUI(res.configPatch || {});
        appendDirectorMsg('et-img-chat-feed', 'bot', res.assistantReply);
        imageChatHistory.push({ role: 'bot', text: res.assistantReply });

        if (res.shouldRegenerate && el('et-img-chat-autogen')?.checked && !imageGenerating) {
          handleGenerateImage();
        }
      } finally {
        if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Enviar ajuste ↑'; }
      }
    }

    ['et-img-aspect', 'et-img-quality', 'et-img-style', 'et-img-steps', 'et-img-cfg'].forEach((id) => {
      el(id)?.addEventListener('input', () => updateImageSpecSummary());
      el(id)?.addEventListener('change', () => updateImageSpecSummary());
    });
    el('et-img-generate-btn')?.addEventListener('click', () => handleGenerateImage());
    el('et-img-discard-btn')?.addEventListener('click', () => discardImageResult());
    el('et-img-clear-history-btn')?.addEventListener('click', () => { imageHistory = []; renderImageHistory(); });
    el('et-img-chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      handleImageDirectorMessage(el('et-img-chat-input')?.value || '');
    });
    document.querySelectorAll('[data-et-img-quick]').forEach((btn) => {
      btn.addEventListener('click', () => handleImageDirectorMessage(btn.dataset.etImgQuick));
    });
    updateImageSpecSummary();

    if (api?.onForgeModelsDownloadProgress) {
      api.onForgeModelsDownloadProgress((prog) => {
        if (!prog || !activeForgeDownloadId) return;
        const dlBox = el('et-forge-dl-box');
        const statsEl = el('et-forge-dl-stats');
        const fillEl = el('et-forge-dl-fill');
        const pathEl = el('et-forge-dl-path');
        if (dlBox) dlBox.hidden = false;
        const dlGb = ((prog.downloadedBytes || 0) / (1024 * 1024 * 1024)).toFixed(2);
        const totGb = ((prog.totalBytes || 0) / (1024 * 1024 * 1024)).toFixed(2);
        const speedMb = ((prog.speedBps || 0) / (1024 * 1024)).toFixed(1);
        const pct = Math.max(2, Math.min(100, Number(prog.percent) || 0));
        if (statsEl) statsEl.textContent = `${pct}% · ${dlGb} / ${totGb} GB (${speedMb} MB/s)`;
        if (fillEl) fillEl.style.width = `${pct}%`;
        if (pathEl && prog.targetPath) pathEl.textContent = `Destino: ${prog.targetPath}`;
      });
    }

    el('et-anon-toggle')?.addEventListener('click', () => {
      setMediaAnonymousMode(!etAnonMode);
    });
    document.querySelectorAll('[data-et-anon-trigger]').forEach((btn) => {
      btn.addEventListener('click', () => setMediaAnonymousMode(!etAnonMode));
    });
    el('et-vid-purge-anon-btn')?.addEventListener('click', () => purgeAnonMediaSession());
    el('et-img-purge-anon-btn')?.addEventListener('click', () => purgeAnonMediaSession());

    // Sincroniza automaticamente se o Modo Anônimo global do Ratel (Ctrl+Shift+N) for ativado/desativado
    if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
      new MutationObserver(() => {
        const globalAnon = document.documentElement.dataset.anonymous === 'true';
        if (globalAnon !== etAnonMode) {
          setMediaAnonymousMode(globalAnon, { silent: true, purgeOnDisable: true });
        }
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-anonymous'] });
    }

    loadVideoConfig();
    loadForgeModelsCatalog();
  }

  const RatelExtraTools = {
    open,
    close,
    syncMode,
    switchTab,
    addFilesToQueue,
    discardOptimizerIngestion,
    discardInspectorIngestion,
    discardVideoResult,
    clearVideoImages,
    setAnonymousMode: setMediaAnonymousMode,
    isAnonymousMode: () => etAnonMode,
    purgeAnonMediaSession
  };

  if (typeof window !== 'undefined') {
    window.RatelExtraTools = RatelExtraTools;
    bindEvents();
    syncMode();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { RatelExtraTools };
  }
})();
