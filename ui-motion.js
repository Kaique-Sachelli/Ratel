(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.RatelMotion = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  function prefersReducedMotion() {
    try {
      return Boolean(
        root.matchMedia &&
        root.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch (_) {
      return false;
    }
  }

  function isCorrupting() {
    try {
      return Boolean(
        root.document &&
        root.document.documentElement &&
        root.document.documentElement.dataset &&
        root.document.documentElement.dataset.modeCorrupting
      );
    } catch (_) {
      return false;
    }
  }

  function getGsap() {
    if (prefersReducedMotion() || isCorrupting()) return null;
    return root.gsap || null;
  }

  /* ==========================================================================
   * 1. Rive-Ready Slot Architecture (Adapter + SVG Fallback)
   * ========================================================================== */
  const riveSlots = new Map();

  function registerSlot(slotName, element, options = {}) {
    if (!slotName || !element) return null;
    const prev = riveSlots.get(slotName);
    const entry = {
      name: slotName,
      element,
      state: options.initialState || element.getAttribute('data-rive-state') || 'idle',
      params: {},
      instance: prev ? prev.instance : null,
      canvas: prev ? prev.canvas : null,
      src: options.src || element.getAttribute('data-rive-src') || '',
      stateMachine: options.stateMachine || element.getAttribute('data-rive-sm') || 'State Machine 1'
    };
    element.setAttribute('data-rive-slot', slotName);
    element.setAttribute('data-rive-state', entry.state);
    riveSlots.set(slotName, entry);

    if (entry.src && root.rive && typeof root.rive.Rive === 'function' && !entry.instance) {
      mountRive(slotName, { src: entry.src, stateMachine: entry.stateMachine });
    }
    return entry;
  }

  function discoverRiveSlots(doc = root.document) {
    if (!doc || !doc.querySelectorAll) return;
    doc.querySelectorAll('[data-rive-slot]').forEach((el) => {
      const slotName = el.getAttribute('data-rive-slot');
      if (slotName) registerSlot(slotName, el);
    });
  }

  function setState(slotName, state, params = {}) {
    const entry = riveSlots.get(slotName);
    if (!entry || !entry.element) return false;
    entry.state = String(state || 'idle');
    entry.params = { ...entry.params, ...params };
    entry.element.setAttribute('data-rive-state', entry.state);

    if (entry.instance && typeof entry.instance.stateMachineInputs === 'function') {
      try {
        const inputs = entry.instance.stateMachineInputs(entry.stateMachine) || [];
        inputs.forEach((input) => {
          if (input.name === entry.state && typeof input.fire === 'function') {
            input.fire();
          } else if (Object.prototype.hasOwnProperty.call(params, input.name)) {
            input.value = params[input.name];
          }
        });
      } catch (_) {}
    }
    return true;
  }

  function mountRive(slotName, config = {}) {
    const entry = riveSlots.get(slotName);
    if (!entry || !entry.element) return null;
    const src = config.src || entry.src;
    if (!src || !root.rive || typeof root.rive.Rive !== 'function') return null;

    let canvas = entry.element.querySelector('canvas.rive-canvas');
    if (!canvas && root.document) {
      canvas = root.document.createElement('canvas');
      canvas.className = 'rive-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      entry.element.appendChild(canvas);
    }
    entry.canvas = canvas;
    entry.src = src;
    if (config.stateMachine) entry.stateMachine = config.stateMachine;

    try {
      entry.instance = new root.rive.Rive({
        src,
        canvas,
        autoplay: !prefersReducedMotion(),
        stateMachines: entry.stateMachine,
        onLoad: () => {
          entry.element.setAttribute('data-rive-active', 'true');
          if (entry.instance && typeof entry.instance.resizeDrawingSurfaceToCanvas === 'function') {
            entry.instance.resizeDrawingSurfaceToCanvas();
          }
        },
        onLoadError: () => {
          entry.element.removeAttribute('data-rive-active');
        }
      });
      return entry.instance;
    } catch (_) {
      entry.element.removeAttribute('data-rive-active');
      return null;
    }
  }

  function getSlot(slotName) {
    return riveSlots.get(slotName) || null;
  }

  /* ==========================================================================
   * 2. GSAP UI Choreography & Microinteractions
   * ========================================================================== */
  let lastFocusedTrigger = null;

  function animateHeroEntrance(doc = root.document) {
    const gsap = getGsap();
    if (!gsap || !doc) return;
    const main = doc.getElementById('main');
    if (!main || !main.classList.contains('hero')) return;

    const comp = main.querySelector('.cw .comp');
    const chips = Array.from(main.querySelectorAll('.chips .chip:not([hidden])'));

    if (comp) {
      gsap.killTweensOf(comp);
      gsap.fromTo(
        comp,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }
    if (chips.length) {
      gsap.killTweensOf(chips);
      gsap.fromTo(
        chips,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.28, stagger: 0.035, delay: 0.08, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }
  }

  function animateOverlayOpen(overlayEl) {
    if (!overlayEl) return;
    const gsap = getGsap();
    if (!gsap) return;
    const dlg = overlayEl.querySelector('.dlg');
    if (dlg) {
      const children = Array.from(dlg.children).slice(0, 8);
      if (children.length) {
        gsap.killTweensOf(children);
        gsap.fromTo(
          children,
          { opacity: 0, y: 6 },
          { opacity: 1, y: 0, duration: 0.22, stagger: 0.025, ease: 'power2.out', clearProps: 'transform,opacity' }
        );
      }
    }
  }

  function animateMenuPop(menuEl) {
    const gsap = getGsap();
    if (!gsap || !menuEl) return;
    const items = Array.from(menuEl.querySelectorAll('.mi')).slice(0, 10);
    if (!items.length) return;
    gsap.killTweensOf(items);
    gsap.fromTo(
      items,
      { opacity: 0, x: -4 },
      { opacity: 1, x: 0, duration: 0.16, stagger: 0.015, ease: 'power2.out', clearProps: 'transform,opacity' }
    );
  }

  function animateStaggeredCards(container, selector) {
    const gsap = getGsap();
    if (!gsap || !container) return;
    const items = Array.from(container.querySelectorAll(selector)).slice(0, 12);
    if (!items.length) return;
    gsap.killTweensOf(items);
    gsap.fromTo(
      items,
      { opacity: 0, y: 8 },
      { opacity: 1, y: 0, duration: 0.24, stagger: 0.03, ease: 'power2.out', clearProps: 'transform,opacity' }
    );
  }

  function syncAgentStationScene(sceneEl) {
    if (!sceneEl) return;
    const activity = sceneEl.getAttribute('data-activity') || 'idle';
    setState('agent-station', activity);

    const gsap = getGsap();
    if (!gsap) return;
    const statusBadge = root.document && root.document.getElementById('as-status');
    if (statusBadge) {
      gsap.killTweensOf(statusBadge);
      gsap.fromTo(
        statusBadge,
        { scale: 0.96 },
        { scale: 1, duration: 0.24, ease: 'back.out(2)', clearProps: 'transform' }
      );
    }
  }

  function bindObservers(doc = root.document) {
    if (!doc || typeof MutationObserver === 'undefined') return;

    // Track last focused button to restore focus cleanly after closing modals
    doc.addEventListener(
      'click',
      (e) => {
        const trigger = e.target && e.target.closest ? e.target.closest('button, [tabindex]') : null;
        if (trigger && !trigger.closest('.ov, .rt-tools')) {
          lastFocusedTrigger = trigger;
        }
      },
      true
    );

    // Observe modal overlays (.ov) for open/close transitions and focus restoration
    doc.querySelectorAll('.ov').forEach((ov) => {
      let wasHidden = ov.hidden;
      const obs = new MutationObserver(() => {
        const isHidden = ov.hidden;
        if (wasHidden && !isHidden) {
          animateOverlayOpen(ov);
        } else if (!wasHidden && isHidden && !isCorrupting() && lastFocusedTrigger && typeof lastFocusedTrigger.focus === 'function') {
          try {
            if (doc.body.contains(lastFocusedTrigger)) lastFocusedTrigger.focus({ preventScroll: true });
          } catch (_) {}
        }
        wasHidden = isHidden;
      });
      obs.observe(ov, { attributes: true, attributeFilter: ['hidden'] });
    });

    // Observe menus (.menu, #slash-menu)
    doc.querySelectorAll('.menu, #slash-menu').forEach((menu) => {
      let wasHidden = menu.hidden;
      const obs = new MutationObserver(() => {
        if (wasHidden && !menu.hidden) {
          animateMenuPop(menu);
        }
        wasHidden = menu.hidden;
      });
      obs.observe(menu, { attributes: true, attributeFilter: ['hidden'] });
    });

    // Observe Central do Agente visibility & scene activity
    const studio = doc.getElementById('agent-studio');
    if (studio) {
      let wasHidden = studio.hidden;
      const studioObs = new MutationObserver(() => {
        if (wasHidden && !studio.hidden) {
          const gsap = getGsap();
          if (gsap) {
            gsap.fromTo(
              studio,
              { opacity: 0 },
              { opacity: 1, duration: 0.22, ease: 'power2.out', clearProps: 'opacity' }
            );
          }
          syncAgentStationScene(doc.getElementById('as-scene'));
        }
        wasHidden = studio.hidden;
      });
      studioObs.observe(studio, { attributes: true, attributeFilter: ['hidden'] });
    }

    const scene = doc.getElementById('as-scene');
    if (scene) {
      const sceneObs = new MutationObserver(() => syncAgentStationScene(scene));
      sceneObs.observe(scene, { attributes: true, attributeFilter: ['data-activity'] });
      syncAgentStationScene(scene);
    }

    // Observe dynamic lists for subtle card stagger
    const resultsBox = doc.getElementById('as-results');
    if (resultsBox) {
      const resObs = new MutationObserver((mutations) => {
        if (mutations.some((m) => m.addedNodes && m.addedNodes.length > 0)) {
          animateStaggeredCards(resultsBox, '.as-result');
        }
      });
      resObs.observe(resultsBox, { childList: true });
    }

    const memoryList = doc.getElementById('memory-list');
    if (memoryList) {
      const memObs = new MutationObserver((mutations) => {
        if (mutations.some((m) => m.addedNodes && m.addedNodes.length > 0)) {
          animateStaggeredCards(memoryList, '.memory-card');
        }
      });
      memObs.observe(memoryList, { childList: true });
    }

    // Microinteraction on mascot hover (#lg, #hl) - animate outer span so inner SVG keeps its CSS float/blink keyframes
    ['lg', 'hl'].forEach((id) => {
      const el = doc.getElementById(id);
      if (!el) return;
      const slot = id === 'lg' ? 'mascot-brand' : 'mascot-hero';
      el.addEventListener('mouseenter', () => {
        setState(slot, 'hover');
        const gsap = getGsap();
        if (gsap) {
          gsap.to(el, { scale: 1.06, rotation: -3, duration: 0.22, ease: 'back.out(2)', overwrite: 'auto' });
        }
      });
      el.addEventListener('mouseleave', () => {
        setState(slot, 'idle');
        const gsap = getGsap();
        if (gsap) {
          gsap.to(el, { scale: 1, rotation: 0, duration: 0.24, ease: 'power2.out', overwrite: 'auto', clearProps: 'transform' });
        }
      });
    });
  }

  function init(doc = root.document) {
    if (!doc) return api;
    discoverRiveSlots(doc);
    bindObservers(doc);
    animateHeroEntrance(doc);
    return api;
  }

  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', () => init(root.document), { once: true });
    } else {
      setTimeout(() => init(root.document), 0);
    }
  }

  const api = {
    init,
    prefersReducedMotion,
    animateHeroEntrance,
    animateOverlayOpen,
    animateMenuPop,
    animateStaggeredCards,
    syncAgentStationScene,
    rive: {
      registerSlot,
      discoverRiveSlots,
      setState,
      mountRive,
      getSlot
    }
  };

  return api;
});
