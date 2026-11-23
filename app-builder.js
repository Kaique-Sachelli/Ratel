// ============================================================================
// Ratel App Builder & Live Sandbox Preview
// ============================================================================
'use strict';

const RatelAppBuilder = (() => {
  let active = false;
  let currentProjectRoot = null;
  let currentProjectName = 'Minha Aplicação';
  let currentChatId = null;
  let currentDevice = 'desktop'; // 'desktop' | 'tablet' | 'mobile'
  let cachedFiles = {};
  let updateDebounceTimer = null;

  function init() {
    bindEvents();
    if (typeof window !== 'undefined' && window.ratelDesktop?.onBuilderFileChanged) {
      window.ratelDesktop.onBuilderFileChanged((data) => {
        onFileChanged(data);
      });
    }
  }

  function bindEvents() {
    const btnDesktop = document.getElementById('builder-device-desktop');
    const btnTablet = document.getElementById('builder-device-tablet');
    const btnMobile = document.getElementById('builder-device-mobile');
    const btnRefresh = document.getElementById('builder-refresh-btn');
    const btnFolder = document.getElementById('builder-folder-btn');
    const btnClose = document.getElementById('builder-close-btn');
    const btnCreate = document.getElementById('builder-empty-create-btn');

    btnDesktop?.addEventListener('click', () => setDevice('desktop'));
    btnTablet?.addEventListener('click', () => setDevice('tablet'));
    btnMobile?.addEventListener('click', () => setDevice('mobile'));
    btnRefresh?.addEventListener('click', () => refresh());
    btnFolder?.addEventListener('click', () => openFolder());
    btnClose?.addEventListener('click', () => close());
    btnCreate?.addEventListener('click', () => createNewWorkspace());
  }

  function isActive() {
    return active;
  }

  function getRoot() {
    return currentProjectRoot;
  }

  async function syncWithChat(chat) {
    if (!active) return;
    currentChatId = chat?.id || null;

    const chatRoot = chat?.builderRoot || (chat?.model === 'agent:files' ? chat?.agentRoot : null);
    if (chatRoot) {
      currentProjectRoot = chatRoot;
      currentProjectName = chat?.title || 'Minha Aplicação';
      updateHeaderTitle();
      await refresh();
    } else {
      currentProjectRoot = null;
      cachedFiles = {};
      updateHeaderTitle('Nenhum aplicativo');
      showEmpty(true);
    }
  }

  async function open(projectPath, appName) {
    active = true;
    const appEl = document.getElementById('app');
    const panelEl = document.getElementById('builder-panel');
    const toggleBtn = document.getElementById('btn-builder');

    if (appEl) appEl.classList.add('with-builder');
    if (panelEl) panelEl.hidden = false;
    if (toggleBtn) toggleBtn.classList.add('active');

    const c = (typeof window !== 'undefined' && typeof window.cur === 'function') ? window.cur() : null;
    currentChatId = c?.id || null;

    if (projectPath) {
      currentProjectRoot = projectPath;
      if (appName) currentProjectName = appName;
    } else if (c?.builderRoot) {
      currentProjectRoot = c.builderRoot;
      currentProjectName = c.title || 'Minha Aplicação';
    } else if (c?.agentRoot) {
      currentProjectRoot = c.agentRoot;
      currentProjectName = c.title || 'Minha Aplicação';
    } else {
      currentProjectRoot = null;
    }

    if (!currentProjectRoot) {
      cachedFiles = {};
      updateHeaderTitle('Nenhum aplicativo');
      showEmpty(true);
      return;
    }

    updateHeaderTitle();
    await refresh();
  }

  function close() {
    active = false;
    const appEl = document.getElementById('app');
    const panelEl = document.getElementById('builder-panel');
    const toggleBtn = document.getElementById('btn-builder');

    if (appEl) appEl.classList.remove('with-builder');
    if (panelEl) panelEl.hidden = true;
    if (toggleBtn) toggleBtn.classList.remove('active');
  }

  function toggle(projectPath, appName) {
    if (active) {
      close();
    } else {
      open(projectPath, appName);
    }
  }

  async function createNewWorkspace(suggestedName) {
    setBuilding(true, 'Criando espaço de trabalho...');
    try {
      const c = (typeof window !== 'undefined' && typeof window.cur === 'function') ? window.cur() : null;
      const appName = suggestedName || c?.title || 'meu-site';
      if (typeof window !== 'undefined' && window.ratelDesktop?.builderCreateWorkspace) {
        const ws = await window.ratelDesktop.builderCreateWorkspace(appName);
        if (ws && ws.path) {
          currentProjectRoot = ws.path;
          currentProjectName = ws.name || 'Minha Aplicação';
          if (c) {
            c.builderRoot = ws.path;
            c.model = 'agent:files';
          }
          if (typeof window !== 'undefined' && window.S) {
            window.S.agentRoot = ws.path;
            window.S.model = 'agent:files';
            window.save?.();
            window.renderAll?.();
          }
          updateHeaderTitle();
          await refresh();
          if (typeof window !== 'undefined' && window.toast) {
            window.toast('✨ Espaço criado! Pré-visualização pronta para receber seu código.');
          }
        }
      }
    } catch (e) {
      console.error('Falha ao criar workspace do builder:', e);
    } finally {
      setBuilding(false);
    }
  }

  function setDevice(device) {
    currentDevice = device;
    const container = document.getElementById('builder-frame-container');
    const btnDesktop = document.getElementById('builder-device-desktop');
    const btnTablet = document.getElementById('builder-device-tablet');
    const btnMobile = document.getElementById('builder-device-mobile');

    btnDesktop?.classList.toggle('active', device === 'desktop');
    btnTablet?.classList.toggle('active', device === 'tablet');
    btnMobile?.classList.toggle('active', device === 'mobile');

    if (container) {
      container.classList.remove('device-mobile', 'device-tablet');
      if (device === 'mobile') container.classList.add('device-mobile');
      if (device === 'tablet') container.classList.add('device-tablet');
    }
  }

  function setBuilding(building, customText) {
    const dot = document.getElementById('builder-status-dot');
    if (dot) {
      dot.classList.toggle('building', building);
      dot.title = building ? (customText || 'Gerando arquivos...') : 'Live Sandbox (Ao vivo)';
    }
  }

  function updateHeaderTitle(override) {
    const titleEl = document.getElementById('builder-title');
    if (titleEl) {
      if (override) {
        titleEl.textContent = override;
        titleEl.title = '';
        return;
      }
      const folderName = currentProjectRoot ? currentProjectRoot.split(/[\\/]/).pop() : currentProjectName;
      titleEl.textContent = folderName || 'Live Preview';
      titleEl.title = currentProjectRoot || '';
    }
  }

  async function refresh() {
    if (!currentProjectRoot) {
      showEmpty(true);
      return;
    }

    setBuilding(true, 'Lendo arquivos do projeto...');
    try {
      if (typeof window !== 'undefined' && window.ratelDesktop?.builderReadProject) {
        const res = await window.ratelDesktop.builderReadProject(currentProjectRoot);
        if (res && res.files && Object.keys(res.files).length) {
          cachedFiles = res.files;
          renderProject(cachedFiles);
        } else {
          cachedFiles = {};
          showEmpty(true);
        }
      }
    } catch (e) {
      console.error('Erro ao ler arquivos do projeto:', e);
      showEmpty(true);
    } finally {
      setBuilding(false);
    }
  }

  function renderProject(files) {
    if (files && Object.keys(files).length) {
      cachedFiles = files;
    }
    const iframe = document.getElementById('builder-iframe');
    if (!iframe) return;

    if (!files || !Object.keys(files).length) {
      showEmpty(true);
      return;
    }

    // Busca index.html com preferência exata, depois qualquer arquivo .html
    const keys = Object.keys(files);
    let htmlKey = keys.find(k => k.toLowerCase() === 'index.html');
    if (!htmlKey) {
      htmlKey = keys.find(k => k.toLowerCase().endsWith('/index.html') || k.toLowerCase().endsWith('.html'));
    }

    if (!htmlKey || !files[htmlKey]) {
      showEmpty(true);
      return;
    }

    showEmpty(false);

    let htmlContent = files[htmlKey];
    const baseDir = htmlKey.includes('/') ? htmlKey.slice(0, htmlKey.lastIndexOf('/') + 1) : '';

    // Injeta CSS inline substituindo tags <link rel="stylesheet">
    htmlContent = htmlContent.replace(/<link\s+[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi, (match, href) => {
      const cleanHref = href.replace(/^\.\//, '');
      const candidates = [baseDir + cleanHref, cleanHref, 'styles.css', baseDir + 'styles.css'];
      for (const cand of candidates) {
        if (files[cand]) {
          return `<style data-inlined="${cleanHref}">\n${files[cand]}\n</style>`;
        }
      }
      return `<!-- estilo não encontrado: ${cleanHref} -->`;
    });

    // Se styles.css existe mas não foi linkado, injeta no head
    const styleKey = files[baseDir + 'styles.css'] ? baseDir + 'styles.css' : files['styles.css'] ? 'styles.css' : null;
    if (styleKey && !htmlContent.includes(files[styleKey])) {
      if (htmlContent.includes('</head>')) {
        htmlContent = htmlContent.replace('</head>', `<style data-inlined="${styleKey}">\n${files[styleKey]}\n</style>\n</head>`);
      } else {
        htmlContent = `<style data-inlined="${styleKey}">\n${files[styleKey]}\n</style>\n` + htmlContent;
      }
    }

    // Injeta JS inline substituindo tags <script src="..."></script>
    htmlContent = htmlContent.replace(/<script\s+[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (match, src) => {
      const cleanSrc = src.replace(/^\.\//, '');
      const candidates = [baseDir + cleanSrc, cleanSrc, 'script.js', baseDir + 'script.js'];
      for (const cand of candidates) {
        if (files[cand]) {
          return `<script data-inlined="${cleanSrc}">\n${files[cand]}\n<\/script>`;
        }
      }
      return `<!-- script não encontrado: ${cleanSrc} -->`;
    });

    // Injeta script.js se existir e ainda não estiver linkado
    const jsCandidate = files[baseDir + 'script.js'] ? baseDir + 'script.js' : files['script.js'] ? 'script.js' : null;
    if (jsCandidate && !htmlContent.includes(files[jsCandidate])) {
      if (htmlContent.includes('</body>')) {
        htmlContent = htmlContent.replace('</body>', `<script data-inlined="${jsCandidate}">\n${files[jsCandidate]}\n<\/script>\n</body>`);
      } else {
        htmlContent += `\n<script data-inlined="${jsCandidate}">\n${files[jsCandidate]}\n<\/script>`;
      }
    }

    // Substitui referências a imagens locais por data URLs quando disponíveis
    htmlContent = htmlContent.replace(/(src|href)=["']([^"']+\.(png|jpe?g|webp|gif|svg|ico))["']/gi, (match, attr, srcPath) => {
      const cleanPath = srcPath.replace(/^\.\//, '');
      const candidates = [baseDir + cleanPath, cleanPath];
      for (const cand of candidates) {
        if (files[cand]) {
          return `${attr}="${files[cand]}"`;
        }
      }
      return match;
    });

    // Captura amigável de erros da página no console da sandbox
    const errorCatcher = `<script>
window.onerror = function(msg, url, line) {
  console.warn('[Ratel Preview]', msg, 'linha:', line);
};
<\/script>`;
    if (htmlContent.includes('<head>')) {
      htmlContent = htmlContent.replace('<head>', '<head>\n' + errorCatcher);
    } else {
      htmlContent = errorCatcher + '\n' + htmlContent;
    }

    iframe.srcdoc = htmlContent;
  }

  function showEmpty(show) {
    const emptyState = document.getElementById('builder-empty');
    const container = document.getElementById('builder-frame-container');
    const iframe = document.getElementById('builder-iframe');
    if (emptyState) emptyState.hidden = !show;
    if (container) container.hidden = show;
    if (show && iframe) {
      iframe.srcdoc = '';
    }
  }

  function onFileChanged(change) {
    if (!active && change?.root) {
      open(change.root);
    }
    setBuilding(true, `Atualizando ${change?.path || 'arquivo'}...`);

    if (updateDebounceTimer) clearTimeout(updateDebounceTimer);
    updateDebounceTimer = setTimeout(async () => {
      await refresh();
      setBuilding(false);
    }, 200);
  }

  async function openFolder() {
    const root = currentProjectRoot;
    if (!root) {
      if (typeof window !== 'undefined' && window.toast) window.toast('Nenhuma pasta associada ao App Builder ainda.');
      return;
    }
    if (typeof window !== 'undefined' && window.ratelDesktop?.builderOpenFolder) {
      await window.ratelDesktop.builderOpenFolder(root);
    } else if (typeof window !== 'undefined' && window.ratelDesktop?.openExternal) {
      await window.ratelDesktop.openExternal('file://' + root);
    }
  }

  return {
    init,
    open,
    close,
    toggle,
    refresh,
    isActive,
    getRoot,
    setDevice,
    renderProject,
    onFileChanged,
    syncWithChat,
    createNewWorkspace
  };
})();

if (typeof window !== 'undefined') {
  window.RatelAppBuilder = RatelAppBuilder;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => RatelAppBuilder.init());
  } else {
    RatelAppBuilder.init();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RatelAppBuilder };
}
