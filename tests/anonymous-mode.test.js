'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { MemoryStore } = require('../memory-store');

async function createTempFile(t) {
  const base = path.resolve(__dirname, '.tmp');
  await fs.mkdir(base, { recursive: true });
  const dir = await fs.mkdtemp(path.join(base, 'ratel-anon-test-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });
  return path.join(dir, 'memories.json');
}

test('Modo Anônimo: MemoryStore ignora conversas anônimas na criação e na consulta de contexto', async (t) => {
  const file = await createTempFile(t);
  const store = new MemoryStore(file);

  store.sync([
    {
      id: 'chat_normal',
      title: 'Conversa Normal',
      msgs: [
        { r: 'u', t: 'Qual a capital de Portugal?' },
        { r: 'a', t: 'A capital de Portugal é Lisboa.' }
      ]
    },
    {
      id: 'anon_12345',
      anonymous: true,
      title: '🕶️ Segredo Anônimo',
      msgs: [
        { r: 'u', t: 'Minha senha secreta temporária é X99-ALPHA' },
        { r: 'a', t: 'Entendido, informação temporária.' }
      ]
    }
  ]);

  const list = store.list();
  assert.equal(list.total, 1);
  assert.equal(list.entries[0].chatId, 'chat_normal');
  assert.ok(!JSON.stringify(list).includes('X99-ALPHA'));

  // Consulta a partir de uma conversa anônima não deve puxar memórias
  const anonCtx = store.context('Portugal Lisboa', 'anon_12345');
  assert.equal(anonCtx.count, 0);
  assert.equal(anonCtx.text, '');
});

test('Modo Anônimo: interface HTML e tema cinza integral do Modo Anônimo estão presentes sem barra superior extra', async () => {
  const html = await fs.readFile(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="btn-anon-side"'));
  assert.ok(html.includes('id="btn-anon-top"'));
  assert.ok(!html.includes('id="anon-banner"'));
  assert.ok(html.includes('data-act="toggleanon"'));

  const css = await fs.readFile(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(css.includes(':root[data-anonymous="true"]'));

  const appJs = await fs.readFile(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(appJs.includes('function setAnonymousMode'));
  assert.ok(appJs.includes('Resposta concluída no Modo Anônimo (conteúdo oculto por privacidade).'));
});

test('Modo Anônimo de Imagens & Vídeos: armazenamento efêmero, nomes opacos, purge e controles de UI', async () => {
  const root = path.join(__dirname, '..');
  const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  const mainJs = await fs.readFile(path.join(root, 'main.js'), 'utf8');
  const videoJs = await fs.readFile(path.join(root, 'video-generator.js'), 'utf8');
  const preloadJs = await fs.readFile(path.join(root, 'preload.js'), 'utf8');
  const extraUiJs = await fs.readFile(path.join(root, 'extra-tools-ui.js'), 'utf8');
  const forgeJs = await fs.readFile(path.join(root, 'forge.js'), 'utf8');

  assert.ok(html.includes('id="et-anon-toggle"'));
  assert.ok(html.includes('id="et-img-anon-banner"'));
  assert.ok(html.includes('id="et-vid-anon-banner"'));
  assert.ok(html.includes('id="et-img-purge-anon-btn"'));
  assert.ok(html.includes('id="et-vid-purge-anon-btn"'));

  assert.match(mainJs, /ANON_MEDIA_DIR\s*=\s*path\.join\(os\.tmpdir\(\),\s*'ratel-anon-media'\)/);
  assert.match(mainJs, /ipcMain\.handle\('anon-media:purge'/);
  assert.match(mainJs, /app\.on\('before-quit'[\s\S]*?purgeAnonMediaDir\(\)/);
  assert.match(mainJs, /anon-img-/);

  assert.match(videoJs, /ratel-anon-media/);
  assert.match(videoJs, /'anon-vid'/);
  assert.match(videoJs, /ipcMain\.handle\('video:save-copy'/);

  assert.ok(preloadJs.includes('purgeAnonMedia:'));
  assert.ok(preloadJs.includes('videoSaveCopy:'));
  assert.ok(forgeJs.includes('anonymous: Boolean(anonymous)'));
  assert.ok(extraUiJs.includes('function setMediaAnonymousMode'));
  assert.ok(extraUiJs.includes('async function purgeAnonMediaSession'));
});
