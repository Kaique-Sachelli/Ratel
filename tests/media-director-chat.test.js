const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const director = require('../media-director-chat.js');

const ROOT = path.resolve(__dirname, '..');

test('Video heuristic parses aspect ratio, duration, camera, style, FPS, subtitles and merges prompt', () => {
  const res = director.parseMediaRefinementHeuristic({
    mediaType: 'video',
    instruction: 'Muda para 9:16, 8 segundos, 30 FPS, estilo cyberpunk, zoom out e com legenda com chuva neon',
    currentPrompt: 'Um carro esportivo atravessando uma ponte à noite',
    currentConfig: { durationSeconds: 5 }
  });

  assert.equal(res.configPatch.aspectRatio, '9:16');
  assert.equal(res.configPatch.durationSeconds, 8);
  assert.equal(res.configPatch.fps, 30);
  assert.equal(res.configPatch.visualStyle, 'cyberpunk');
  assert.equal(res.configPatch.cameraMotion, 'kenburns_zoom_out');
  assert.equal(res.configPatch.showSubtitles, true);
  assert.match(res.updatedPrompt, /carro esportivo/i);
  assert.match(res.updatedPrompt, /chuva neon/i);
  assert.equal(res.shouldRegenerate, true);
});

test('Video heuristic replaces prompt cleanly on fresh creation request', () => {
  const res = director.parseMediaRefinementHeuristic({
    mediaType: 'video',
    instruction: 'Crie um vídeo de um astronauta andando em Marte ao pôr do sol',
    currentPrompt: 'Cena antiga qualquer',
    currentConfig: { durationSeconds: 5 }
  });

  assert.equal(res.updatedPrompt, 'Crie um vídeo de um astronauta andando em Marte ao pôr do sol');
});

test('Image heuristic parses 4:5, Prifma style, Pro quality, steps and CFG', () => {
  const res = director.parseMediaRefinementHeuristic({
    mediaType: 'image',
    instruction: 'Coloca no formato 4:5 para Instagram, estilo Prifma, qualidade Pro 3 etapas, mais detalhes e mais fiel',
    currentPrompt: 'Dashboard futurista de automação comercial',
    currentConfig: { steps: 22, cfgScale: 7 }
  });

  assert.equal(res.configPatch.aspectRatio, '4:5');
  assert.equal(res.configPatch.visualStyle, 'prifma_dark');
  assert.equal(res.configPatch.qualityMode, 'pro');
  assert.equal(res.configPatch.steps, 26);
  assert.equal(res.configPatch.cfgScale, 8);
  assert.match(res.updatedPrompt, /Dashboard futurista/i);
});

test('Image dimensions and style tags cover all UI options', () => {
  assert.deepEqual(Object.keys(director.IMAGE_DIMENSIONS).sort(), ['16:9', '1:1', '4:5', '9:16']);
  assert.ok(director.IMAGE_STYLE_TAGS.prifma_dark.includes('#060A14'));
  assert.ok(director.IMAGE_STYLE_TAGS.cinematic.length > 10);
});

test('UI integration: Imagens IA moved to Funções Extras and Director Chat present in Video & Image', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const ratelCss = fs.readFileSync(path.join(ROOT, 'ratel-2-0.css'), 'utf8');
  const extraJs = fs.readFileSync(path.join(ROOT, 'extra-tools-ui.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

  // Imagens IA tab & section in Funções Extras
  assert.match(html, /data-et-tab="image"/);
  assert.match(html, /id="et-sec-image"/);
  assert.match(html, /media-director-chat\.js/);

  // Director Chat forms in BOTH Video and Image tabs
  assert.match(html, /id="et-vid-chat-form"/);
  assert.match(html, /id="et-vid-chat-feed"/);
  assert.match(html, /id="et-img-chat-form"/);
  assert.match(html, /id="et-img-chat-feed"/);

  // Main chat image buttons hidden in Ratel 2.0 CSS
  assert.match(ratelCss, /#img-btn[\s\S]{0,120}#img-quality-btn[\s\S]{0,120}#enhance-image-control[\s\S]{0,600}display:\s*none\s*!important/);

  // App.js redirects legacy image triggers to Funções Extras -> Imagens IA
  assert.match(appJs, /function openImageStudioInExtras\(\)/);
  assert.match(appJs, /window\.RatelExtraTools\.open\('image'\)/);

  // Extra Tools wires both video & image director chats + ForgeClient
  assert.match(extraJs, /handleVideoDirectorMessage/);
  assert.match(extraJs, /handleImageDirectorMessage/);
  assert.match(extraJs, /window\.ForgeClient\.generateImage/);
});
