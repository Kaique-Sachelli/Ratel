'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {
  DEFAULT_VIDEO_CONFIG,
  resolveDimensions,
  stripConversationalVideoPrefix,
  buildFallbackEnglishPrompt,
  generateVideo
} = require('../video-generator');

async function createTempDir(t) {
  const base = path.resolve(__dirname, '.tmp');
  await fs.mkdir(base, { recursive: true });
  const dir = await fs.mkdtemp(path.join(base, 'ratel-video-test-'));
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });
  return dir;
}

test('VideoGenerator: resolveDimensions e tradução de prompt limpam prefixos como "Gere um vídeo de"', () => {
  const d169 = resolveDimensions('16:9', '720p');
  assert.equal(d169.width, 1280);
  assert.equal(d169.height, 720);

  const d916 = resolveDimensions('9:16', '720p');
  assert.equal(d916.width, 720);
  assert.equal(d916.height, 1280);

  const d11 = resolveDimensions('1:1', '480p');
  assert.equal(d11.width, 480);
  assert.equal(d11.height, 480);

  assert.equal(DEFAULT_VIDEO_CONFIG.fps, 24);
  assert.equal(DEFAULT_VIDEO_CONFIG.showSubtitles, false);

  const cleaned = stripConversationalVideoPrefix('Gere um vídeo de um carro preto explodindo');
  assert.equal(cleaned, 'um carro preto explodindo');
  const en = buildFallbackEnglishPrompt(cleaned, 'cinematic');
  assert.ok(en.includes('black'));
  assert.ok(en.includes('car'));
  assert.ok(en.includes('exploding'));
});

test('VideoGenerator: interpola quadros-chave com Optical Flow e gera vídeo MP4 real sem legenda forçada', async (t) => {
  const dir = await createTempDir(t);
  const icon1 = path.join(__dirname, '..', 'icon.png');
  const icon2 = path.join(__dirname, '..', 'icon-dark.png');
  const res = await generateVideo({
    prompt: 'Gere um vídeo de um carro preto explodindo',
    imagePaths: [icon1, icon2],
    config: {
      aspectRatio: '16:9',
      resolution: '480p',
      fps: 24,
      durationSeconds: 2,
      outputFormat: 'mp4',
      cameraMotion: 'kenburns_zoom_in',
      visualStyle: 'cinematic',
      showSubtitles: false,
      generateForgeKeyframes: false,
      outputDir: dir
    }
  }, dir);

  assert.equal(res.ok, true);
  assert.ok(res.outputPath.endsWith('.mp4'));
  assert.ok(res.outputSize > 1000);
  assert.equal(res.totalFrames, 48);
  assert.equal(res.keyframesCount, 2);
  assert.ok(res.previewDataUrl.startsWith('data:image/gif;base64,'));
});

test('VideoGenerator: aba de Configuração e Geração de Vídeo está presente em Funções Extras', async () => {
  const html = await fs.readFile(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('data-et-tab="video"'));
  assert.ok(html.includes('id="et-sec-video"'));
  assert.ok(html.includes('id="et-vid-generate-btn"'));
  assert.ok(html.includes('id="et-vid-save-config-btn"'));
});
