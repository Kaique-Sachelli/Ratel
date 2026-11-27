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
      optimizer: el('et-sec-optimizer'),
      inspector: el('et-sec-inspector')
    };
    for (const [key, sec] of Object.entries(sections)) {
      if (sec) sec.hidden = key !== activeTab;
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
  }

  const RatelExtraTools = {
    open,
    close,
    syncMode,
    switchTab,
    addFilesToQueue,
    discardOptimizerIngestion,
    discardInspectorIngestion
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
