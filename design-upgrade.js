/**
 * Ratel — Motor Interativo do Design System Upgrade
 *
 * Responsável por:
 * 1. Spotlight Grid no fundo da tela inicial (rastreamento leve via rAF)
 * 2. Holofote em tempo real nos Cards em Grade e Botões CTA + Atração Magnética sutil
 * 3. Abas Deslizantes (Sliding Pill Indicator) em Funções Extras e Central do Agente
 * 4. Ilha Dinâmica flutuante (monitora chat, geração de imagem, vídeo, Prospector Maps e Voz)
 * 5. Overlay global animado de Upload por Arrastar
 * 6. Feedback tátil no botão de copiar código
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelDesignUpgrade = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const SPOTLIGHT_CARD_SELECTOR =
    '.mp-lead-card, .et-forge-model-item, .as-result, .et-meta-box, .as-stats > div, .rt-card';
  const SPOTLIGHT_BTN_SELECTOR = '.new, .as-primary, .chip, .studio-nav';

  let islandEl = null;
  let islandTitleEl = null;
  let islandSubEl = null;
  let islandActBtn = null;
  let currentIslandAction = null;
  let manualIslandState = null;
  let dragDepth = 0;

  function showDynamicIsland({ title, sub = '', actionLabel = '', onAction = null, persist = false } = {}) {
    if (!islandEl) return;
    if (!title) {
      manualIslandState = null;
      islandEl.classList.remove('visible');
      return;
    }
    if (persist) {
      manualIslandState = { title, sub, actionLabel, onAction };
    }
    if (islandTitleEl) islandTitleEl.textContent = title;
    if (islandSubEl) {
      islandSubEl.textContent = sub;
      islandSubEl.hidden = !sub;
    }
    currentIslandAction = typeof onAction === 'function' ? onAction : null;
    if (islandActBtn) {
      islandActBtn.textContent = actionLabel || 'Ver';
      islandActBtn.hidden = !currentIslandAction;
    }
    islandEl.classList.add('visible');
  }

  function hideDynamicIsland() {
    manualIslandState = null;
    if (islandEl) islandEl.classList.remove('visible');
  }

  function ensureAmbientBackground() {
    const main = document.getElementById('main');
    if (!main || main.querySelector('.ratel-ambient-bg')) return;
    const bg = document.createElement('div');
    bg.className = 'ratel-ambient-bg';
    bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML =
      '<div class="ratel-spotlight-grid"></div>' +
      '<div class="ratel-aurora-orb ratel-aurora-orb-1"></div>' +
      '<div class="ratel-aurora-orb ratel-aurora-orb-2"></div>';
    main.prepend(bg);
  }

  function ensureDynamicIslandDom() {
    if (document.getElementById('ratel-dynamic-island')) {
      islandEl = document.getElementById('ratel-dynamic-island');
      islandTitleEl = islandEl.querySelector('.ratel-island-title');
      islandSubEl = islandEl.querySelector('.ratel-island-sub');
      islandActBtn = islandEl.querySelector('.ratel-island-act');
      return;
    }
    const el = document.createElement('div');
    el.id = 'ratel-dynamic-island';
    el.className = 'ratel-island';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      '<span class="ratel-island-dot" aria-hidden="true"></span>' +
      '<div class="ratel-island-body">' +
      '<span class="ratel-island-title"></span>' +
      '<span class="ratel-island-sub" hidden></span>' +
      '</div>' +
      '<button type="button" class="ratel-island-act" hidden>Ver</button>';
    document.body.appendChild(el);

    islandEl = el;
    islandTitleEl = el.querySelector('.ratel-island-title');
    islandSubEl = el.querySelector('.ratel-island-sub');
    islandActBtn = el.querySelector('.ratel-island-act');
    islandActBtn.addEventListener('click', () => {
      if (typeof currentIslandAction === 'function') {
        try {
          currentIslandAction();
        } catch (_) {}
      }
    });
  }

  function ensureDropOverlayDom() {
    if (document.getElementById('ratel-drop-overlay')) return;
    const ov = document.createElement('div');
    ov.id = 'ratel-drop-overlay';
    ov.className = 'ratel-drop-overlay';
    ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML =
      '<div class="ratel-drop-icon">📂</div>' +
      '<strong>Solte seus arquivos para anexar ao Ratel</strong>' +
      '<span>Imagens, PDFs, Planilhas, Word, Código ou ZIP</span>';
    document.body.appendChild(ov);

    document.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      dragDepth++;
      ov.classList.add('on');
    });

    document.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) ov.classList.remove('on');
    });

    document.addEventListener('drop', () => {
      dragDepth = 0;
      ov.classList.remove('on');
    });
  }

  /**
   * Abas Deslizantes (Sliding Pill) para `.et-top-tabs` e `.as-mode-tabs`
   */
  function syncSlidingTabs() {
    document.querySelectorAll('.et-top-tabs, .as-mode-tabs').forEach((container) => {
      if (!container || container.offsetParent === null) return;
      const activeBtn = container.querySelector('button.on');
      if (!activeBtn) return;

      let slider = container.querySelector('.ratel-tab-slider');
      if (!slider) {
        slider = document.createElement('span');
        slider.className = 'ratel-tab-slider';
        slider.setAttribute('aria-hidden', 'true');
        container.prepend(slider);
        container.dataset.sliderReady = 'true';
      }

      const cRect = container.getBoundingClientRect();
      const bRect = activeBtn.getBoundingClientRect();
      const left = bRect.left - cRect.left + container.scrollLeft;
      slider.style.width = `${Math.round(bRect.width)}px`;
      slider.style.transform = `translateX(${Math.round(left)}px)`;
      slider.style.opacity = '1';
    });
  }

  /**
   * Rastreamento leve de mouse (Spotlight Grid + Cards Holofote + Botões Magnéticos)
   */
  function bindPointerEffects() {
    let rafId = null;
    let lastEvent = null;

    const processPointer = () => {
      rafId = null;
      const e = lastEvent;
      if (!e) return;

      // 1. Spotlight Grid no Hero
      const main = document.getElementById('main');
      if (main && main.classList.contains('hero')) {
        const rect = main.getBoundingClientRect();
        main.style.setProperty('--spot-x', `${Math.round(e.clientX - rect.left)}px`);
        main.style.setProperty('--spot-y', `${Math.round(e.clientY - rect.top)}px`);
      }

      // 2. Card Holofote sob o cursor
      const card = e.target && e.target.closest ? e.target.closest(SPOTLIGHT_CARD_SELECTOR) : null;
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--card-mx', `${Math.round(e.clientX - rect.left)}px`);
        card.style.setProperty('--card-my', `${Math.round(e.clientY - rect.top)}px`);
      }

      // 3. Botão Holofote + Atração Magnética Sutil
      const btn = e.target && e.target.closest ? e.target.closest(SPOTLIGHT_BTN_SELECTOR) : null;
      if (btn) {
        const rect = btn.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const relY = e.clientY - rect.top;
        btn.style.setProperty('--btn-mx', `${Math.round(relX)}px`);
        btn.style.setProperty('--btn-my', `${Math.round(relY)}px`);
        if (btn.classList.contains('chip') || btn.classList.contains('new')) {
          const dx = Math.max(-3.5, Math.min(3.5, ((relX / Math.max(1, rect.width)) - 0.5) * 6));
          const dy = Math.max(-2.5, Math.min(2.5, ((relY / Math.max(1, rect.height)) - 0.5) * 5));
          btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        }
      }
    };

    document.addEventListener(
      'pointermove',
      (e) => {
        lastEvent = e;
        if (!rafId) rafId = requestAnimationFrame(processPointer);
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerout',
      (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('.chip, .new') : null;
        if (btn && (!e.relatedTarget || !btn.contains(e.relatedTarget))) {
          btn.style.transform = '';
        }
      },
      { passive: true }
    );

    // Feedback animado ao clicar no botão Copiar de blocos de código
    document.addEventListener('click', (e) => {
      const cp = e.target && e.target.closest ? e.target.closest('.cp') : null;
      if (cp) {
        cp.classList.add('copied');
        setTimeout(() => cp.classList.remove('copied'), 1500);
      }
      if (e.target && e.target.closest && e.target.closest('[data-et-tab], [data-studio-mode], [data-extras="open"], [data-studio="open"]')) {
        setTimeout(syncSlidingTabs, 30);
      }
    });

    window.addEventListener('resize', () => {
      requestAnimationFrame(syncSlidingTabs);
    });
  }

  /**
   * Monitora automaticamente o estado vivo do app para atualizar a Borda com Feixe
   * do composer e a Ilha Dinâmica no topo.
   */
  function startActivityMonitor() {
    setInterval(() => {
      // Sincroniza estado ocupado do composer para acelerar a Borda com Feixe
      const comp = document.querySelector('.comp');
      const sendBtn = document.getElementById('send');
      const isChatBusy = Boolean(sendBtn && sendBtn.classList.contains('stop'));
      if (comp) {
        comp.dataset.busy = String(isChatBusy);
      }

      if (manualIslandState) return;

      // 1. Conversação Natural ativa (não exibe ilha redundante sobre o overlay full-screen)
      if (root.RatelNaturalConversation?.isActive?.()) {
        islandEl?.classList.remove('visible');
        return;
      }

      // 2. Geração de imagem em andamento
      const genStateLbl = document.getElementById('gen-state-lbl');
      const genDetail = document.getElementById('gen-detail');
      if (genStateLbl && document.getElementById('typ')) {
        showDynamicIsland({
          title: `🎨 ${genStateLbl.textContent || 'Gerando imagem…'}`,
          sub: (genDetail && genDetail.textContent) || '',
          actionLabel: 'Cancelar',
          onAction: () => document.querySelector('[data-act="cancel"]')?.click()
        });
        return;
      }

      // 3. Prospector Google Maps rodando
      const mpBanner = document.getElementById('mp-progress-banner');
      if (mpBanner && mpBanner.dataset.running === 'true') {
        const txt = document.getElementById('mp-progress-text')?.textContent || 'Buscando clientes…';
        showDynamicIsland({
          title: '📍 Prospector Maps',
          sub: txt,
          actionLabel: 'Abrir',
          onAction: () => root.RatelAgentStudio?.openMode?.('maps')
        });
        return;
      }

      // 4. Download de modelo Forge em andamento
      const forgeDl = document.getElementById('et-forge-dl-box');
      if (forgeDl && !forgeDl.hidden) {
        const stats = document.getElementById('et-forge-dl-stats')?.textContent || '';
        showDynamicIsland({
          title: '⬇ Baixando Modelo Forge',
          sub: stats,
          actionLabel: 'Ver',
          onAction: () => root.RatelExtraTools?.open?.('video')
        });
        return;
      }

      // 5. Chat respondendo (quando usuário está em outra aba ou rolou para cima)
      const typStatus = document.getElementById('typ-status');
      if (isChatBusy && typStatus) {
        const mainHidden = document.getElementById('main')?.hidden;
        if (mainHidden) {
          showDynamicIsland({
            title: '💭 Ratel respondendo',
            sub: typStatus.textContent || '',
            actionLabel: 'Ir ao chat',
            onAction: () => {
              root.RatelAgentStudio?.close?.();
              root.RatelExtraTools?.close?.();
            }
          });
          return;
        }
      }

      islandEl?.classList.remove('visible');
    }, 450);
  }

  function init() {
    if (typeof document === 'undefined') return;
    ensureAmbientBackground();
    ensureDynamicIslandDom();
    ensureDropOverlayDom();
    bindPointerEffects();
    startActivityMonitor();
    setTimeout(syncSlidingTabs, 120);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      init();
    }
  }

  return {
    init,
    syncSlidingTabs,
    showDynamicIsland,
    hideDynamicIsland
  };
});
