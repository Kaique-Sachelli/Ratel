'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Scenes2 = require('../ratel-2-0-scenes');
const FX2 = require('../ratel-2-0-fx');
const Widgets3D = require('../ratel-2-0-widgets3d');

test('RatelScenes2 disponibiliza os 5 cenários 3D/Shader ao vivo, limite em 60 FPS e alternância cíclica', () => {
  assert.equal(Scenes2.SCENES.length, 5);
  assert.equal(Scenes2.TARGET_FPS, 60);
  assert.ok(Scenes2.getFps() <= 60);
  const ids = Scenes2.SCENES.map((s) => s.id);
  assert.deepEqual(ids, ['neural', 'eclipse', 'prism', 'wireframe', 'orbs']);

  assert.equal(Scenes2.setScene('prism'), 'prism');
  assert.equal(Scenes2.getScene().id, 'prism');
  assert.equal(Scenes2.cycleScene(), 'wireframe');
  assert.equal(Scenes2.cycleScene(), 'orbs');
  assert.equal(Scenes2.cycleScene(), 'neural');
});

test('RatelFX2 expõe frases rotativas do Hero e APIs de efeitos (Cortina, Borda Elétrica e Botão Shader)', () => {
  assert.ok(Array.isArray(FX2.HERO_PHRASES) && FX2.HERO_PHRASES.length >= 4);
  assert.equal(typeof FX2.init, 'function');
  assert.equal(typeof FX2.triggerModeCurtain, 'function');
  assert.equal(typeof FX2.attachElectricBorder, 'function');
  assert.equal(typeof FX2.attachFluidButtonShader, 'function');
});

test('RatelWidgets3D define 5 estações da Fábrica Agêntica 3D e 4 presets de câmera', () => {
  assert.equal(Widgets3D.FACTORY_STATIONS.length, 5);
  assert.deepEqual(Object.keys(Widgets3D.CAMERA_PRESETS), ['geral', 'lateral', 'topo', 'voo']);
  assert.equal(typeof Widgets3D.mountAgenticFactory3D, 'function');
  assert.equal(typeof Widgets3D.mountMapsGlobeAndRadar, 'function');
});

test('Ratel 2.0 está integrado no index.html, ratel-2-0.css e orbital-orb.js preservando a logo oficial', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'ratel-2-0.css'), 'utf8');
  const orbJs = fs.readFileSync(path.join(root, 'orbital-orb.js'), 'utf8');

  assert.ok(html.includes('href="ratel-2-0.css"'));
  assert.ok(html.includes('src="ratel-2-0-scenes.js"'));
  assert.ok(html.includes('src="ratel-2-0-fx.js"'));
  assert.ok(html.includes('src="ratel-2-0-widgets3d.js"'));
  assert.ok(html.includes('data-ratel2="true"'), 'Ratel 2.0 ativo desde o primeiro frame');
  assert.ok(html.includes('id="r2-preloader"'), 'Preloader presente desde o primeiro frame sem flash antigo');
  assert.ok(html.includes('id="hl"') && html.includes('id="lg"'), 'Logo oficial do Ratel preservada');

  assert.ok(css.includes('.app > aside:not(#builder-panel)'), 'Gaveta flutuante não pode capturar o #builder-panel');
  assert.ok(css.includes('.app.with-builder #main'));
  assert.ok(css.includes('#builder-panel'));
  assert.ok(css.includes('.r2-dock'));
  assert.ok(css.includes('.r2-drawer-scrim'));
  assert.ok(css.includes('.r2-hud-frame'));
  assert.ok(css.includes('.r2-preloader'));
  assert.ok(css.includes('.r2-curtain'));
  assert.ok(css.includes('.r2-electric-canvas'));
  assert.ok(css.includes('.r2-holo-card'));
  assert.ok(css.includes('.r2-factory3d-wrap'));
  assert.ok(css.includes('.r2-maps-radar-bar'));

  assert.ok(orbJs.includes('vortexParticles') && orbJs.includes('glassSpec'));
});

test('Otimizações de FPS: perfis de desempenho, Auto-Throttle de IA, sprite cache e zero shadowBlur/layout thrashing', () => {
  assert.deepEqual(FX2.PERF_MODES.map((m) => m.id), ['balanced', 'turbo', 'high']);
  assert.equal(Scenes2.setPerfMode('turbo'), 'turbo');
  assert.equal(Scenes2.getFps(), 0);
  assert.equal(Scenes2.setPerfMode('high'), 'high');
  assert.equal(Scenes2.setPerfMode('balanced'), 'balanced');
  Scenes2.setAiBusy(true);
  Scenes2.setAiBusy(false);

  const root = path.join(__dirname, '..');
  const fxSrc = fs.readFileSync(path.join(root, 'ratel-2-0-fx.js'), 'utf8');
  const scenesSrc = fs.readFileSync(path.join(root, 'ratel-2-0-scenes.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(root, 'ratel-2-0.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

  assert.match(fxSrc, /new ResizeObserver/);
  assert.match(fxSrc, /wakeMicroTask/);
  assert.doesNotMatch(fxSrc, /ctx\.shadowBlur\s*=/, 'Borda elétrica não deve usar shadowBlur em CPU');
  assert.match(scenesSrc, /getGlowSprite/);
  assert.match(scenesSrc, /isStageCovered/);
  assert.match(cssSrc, /data-r2-perf="turbo"/);
  assert.match(cssSrc, /r2-eclipse-rotate/);
  assert.match(appSrc, /RatelScenes2\?\.setAiBusy\?\.\(busy\)/);
});
