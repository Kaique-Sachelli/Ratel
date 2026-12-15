'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const core = require('../jarvis-core');
const hw = require('../jarvis-hardware');

const ROOT = path.resolve(__dirname, '..');

test('JarvisEventBus suporta on, once, wildcard, unsubscribe e isola erros', () => {
  const bus = new core.JarvisEventBus(5);
  const seen = [];
  const off = bus.on('ping', (p) => seen.push(`on:${p.v}`));
  bus.once('ping', (p) => seen.push(`once:${p.v}`));
  bus.on('*', (_p, entry) => seen.push(`*:${entry.event}`));
  bus.on('ping', () => { throw new Error('boom'); });

  bus.emit('ping', { v: 1 }, 'test');
  bus.emit('ping', { v: 2 }, 'test');
  off();
  bus.emit('ping', { v: 3 }, 'test');

  assert.deepEqual(seen, ['on:1', 'once:1', '*:ping', 'on:2', '*:ping', '*:ping']);
  assert.equal(bus.getHistory(10).length, 3);
});

test('JarvisStateMachine valida transições nos 7 estados e emite eventos', () => {
  const bus = new core.JarvisEventBus();
  const transitions = [];
  const rejected = [];
  bus.on('state_changed', (e) => transitions.push(`${e.from}->${e.to}`));
  bus.on('fsm_rejected', (e) => rejected.push(`${e.from}->${e.to}`));

  const fsm = new core.JarvisStateMachine(bus);
  assert.equal(fsm.state, core.JarvisState.INICIALIZANDO);

  // Transição inválida deve ser bloqueada
  const bad = fsm.transition(core.JarvisState.FALANDO, 'invalid');
  assert.equal(bad.ok, false);
  assert.equal(fsm.state, core.JarvisState.INICIALIZANDO);
  assert.deepEqual(rejected, ['INICIALIZANDO->FALANDO']);

  // Sequência válida completa
  assert.equal(fsm.transition(core.JarvisState.REPOUSO, 'boot').ok, true);
  assert.equal(fsm.transition(core.JarvisState.OUVINDO, 'wake').ok, true);
  assert.equal(fsm.transition(core.JarvisState.PROCESSANDO, 'cmd').ok, true);
  assert.equal(fsm.transition(core.JarvisState.FALANDO, 'tts').ok, true);
  assert.equal(fsm.transition(core.JarvisState.ATIVADO, 'done').ok, true);
  assert.equal(fsm.transition(core.JarvisState.ERRO, 'fault').ok, true);
  assert.equal(fsm.transition(core.JarvisState.REPOUSO, 'recover').ok, true);

  assert.equal(transitions.length, 7);
});

test('JarvisCommandRouter reconhece comandos PT-BR instantâneos e ignora perguntas normais', () => {
  const router = new core.JarvisCommandRouter();

  const cases = [
    ['que horas são?', 'clock_time'],
    ['Ratel, qual a data de hoje', 'clock_date'],
    ['aumentar volume', 'volume'],
    ['ratel volume para 45%', 'volume'],
    ['mutar som', 'volume'],
    ['diminuir brilho da tela', 'brightness'],
    ['brilho em 80%', 'brightness'],
    ['próxima música', 'media'],
    ['pausar música', 'media'],
    ['status do pc', 'hardware_status'],
    ['quanto de ram livre?', 'hardware_status'],
    ['abrir vscode', 'open_app'],
    ['ratel modo dev', 'open_mode'],
    ['pesquisar ollama flux', 'web_search']
  ];

  for (const [input, expectedAction] of cases) {
    const res = router.match(input);
    assert.equal(res.matched, true, `Esperava match para "${input}"`);
    assert.equal(res.action, expectedAction, `Ação incorreta para "${input}"`);
  }

  // Perguntas conceituais ou textos longos NÃO podem ser interceptados
  const nonCommands = [
    'o que é volume em física?',
    'como funciona o brilho das estrelas?',
    'me explique o que é modo dev no react',
    'escreva um script para abrir o spotify em python',
    'olá, tudo bem com você hoje?'
  ];
  for (const prompt of nonCommands) {
    const res = router.match(prompt);
    assert.equal(res.matched, false, `Não deveria interceptar "${prompt}"`);
  }
});

test('jarvis-hardware valida allowlist e executa mocks de volume/brilho/mídia/modos', async () => {
  const fakeExec = (_cmd, _args, _opts, cb) => cb(null, '65|0', '');
  const vol = await hw.controlVolume('set', 65, { execFileImpl: fakeExec });
  assert.equal(vol.ok, true);
  assert.equal(vol.volume, 65);

  const fakeBright = (_cmd, _args, _opts, cb) => cb(null, '80', '');
  const bright = await hw.controlBrightness('set', 80, { execFileImpl: fakeBright });
  assert.equal(bright.ok, true);
  assert.equal(bright.brightness, 80);

  const fakeMedia = (_cmd, _args, _opts, cb) => cb(null, 'OK', '');
  const media = await hw.controlMedia('next', { execFileImpl: fakeMedia });
  assert.equal(media.ok, true);

  const blocked = await hw.openAllowedApp('rm -rf /');
  assert.equal(blocked.ok, false);

  const openedUrls = [];
  const spawned = [];
  const modeRes = await hw.openEnvironmentMode('dev', {
    openExternal: async (u) => openedUrls.push(u),
    spawnImpl: (cmd) => {
      spawned.push(cmd);
      return { unref() {}, on() {} };
    }
  });
  assert.equal(modeRes.ok, true);
  assert.equal(modeRes.opened.length, 3);
  assert.equal(openedUrls.length, 1);
  assert.equal(spawned.length, 2);
});

test('index.html, preload.js, main.js e app.js incluem toda a integração Jarvis', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const preload = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

  assert.match(html, /jarvis-hud\.css/);
  assert.match(html, /jarvis-core\.js/);
  assert.match(html, /jarvis-sensors\.js/);
  assert.match(preload, /jarvisExecute/);
  assert.match(preload, /jarvisHardwareStatus/);
  assert.match(mainJs, /ipcMain\.handle\('jarvis:execute'/);
  assert.match(appJs, /RatelJarvis\.handleInstantCommand/);
  assert.match(appJs, /RatelJarvis\?\.notifyAiBusy/);
  assert.match(appJs, /RatelJarvis\?\.notifyVoiceState/);
});
