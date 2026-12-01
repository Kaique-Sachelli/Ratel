'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const OrbitalOrb = require('../orbital-orb');
const DesignUpgrade = require('../design-upgrade');

test('RatelOrbitalOrb fornece métricas de energia/velocidade distintas por estado de voz', () => {
  const speaking = OrbitalOrb.stateMetrics('speaking');
  const thinking = OrbitalOrb.stateMetrics('thinking');
  const listening = OrbitalOrb.stateMetrics('listening');
  const paused = OrbitalOrb.stateMetrics('paused');

  assert.ok(speaking.energy > listening.energy);
  assert.ok(thinking.speed > listening.speed);
  assert.ok(paused.energy < listening.energy);
});

test('RatelOrbitalOrb retorna paleta padrão segura fora do navegador e cria controlador tolerante a canvas nulo', () => {
  const colors = OrbitalOrb.getThemeColors();
  assert.equal(colors.a.length, 3);
  assert.equal(colors.b.length, 3);
  assert.equal(colors.core.length, 3);

  const noop = OrbitalOrb.createOrbController(null);
  assert.equal(typeof noop.start, 'function');
  assert.equal(typeof noop.stop, 'function');
  assert.equal(typeof noop.setState, 'function');
  noop.start('listening');
  noop.setState('speaking');
  noop.stop();
});

test('RatelDesignUpgrade expõe API pública para Ilha Dinâmica e Abas Deslizantes', () => {
  assert.equal(typeof DesignUpgrade.init, 'function');
  assert.equal(typeof DesignUpgrade.syncSlidingTabs, 'function');
  assert.equal(typeof DesignUpgrade.showDynamicIsland, 'function');
  assert.equal(typeof DesignUpgrade.hideDynamicIsland, 'function');
});

test('CSS e HTML integram todos os componentes do upgrade visual (Spotlight, Feixe, Orbe WebGL, Ilha Dinâmica, Abas e Drag Overlay)', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'design-upgrade.css'), 'utf8');
  const ncJs = fs.readFileSync(path.join(root, 'natural-conversation.js'), 'utf8');

  assert.ok(html.includes('href="design-upgrade.css"'));
  assert.ok(html.includes('src="orbital-orb.js"'));
  assert.ok(html.includes('src="design-upgrade.js"'));
  assert.ok(html.includes('id="nc-orb-canvas"'));
  assert.ok(html.includes('class="nc-sound-wave"'));

  assert.ok(css.includes('.ratel-spotlight-grid'));
  assert.ok(css.includes('.ratel-aurora-orb'));
  assert.ok(css.includes('@property --beam-angle'));
  assert.ok(css.includes('.ratel-tab-slider'));
  assert.ok(css.includes('.ratel-island'));
  assert.ok(css.includes('.ratel-drop-overlay'));
  assert.ok(css.includes('.nc-orb-canvas'));

  assert.ok(ncJs.includes('RatelOrbitalOrb'));
  assert.ok(ncJs.includes('orbController'));
});
