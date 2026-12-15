'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const {
  RECOMMENDED_FORGE_MODELS,
  findPythonExe,
  buildWeightedStage1Prompt,
  applySmartDetailFilter,
  runFastVisualInspection,
  runThreeStageImagePipeline,
  registerForgeModelManager
} = require('../image-quality-pipeline');

function createTestImageBase64({ r = 20, g = 20, b = 20, firePatch = false } = {}) {
  const py = findPythonExe();
  const script = `
import base64, io
import numpy as np
from PIL import Image

arr = np.zeros((128, 128, 3), dtype=np.uint8)
arr[:, :] = (${r}, ${g}, ${b})
for y in range(128):
    for x in range(128):
        if (x + y) % 9 == 0:
            arr[y, x] = (min(255, ${r} + 60), min(255, ${g} + 50), min(255, ${b} + 45))
if ${firePatch ? 'True' : 'False'}:
    arr[32:96, 32:96] = (250, 140, 25)
img = Image.fromarray(arr, 'RGB')
buf = io.BytesIO()
img.save(buf, format='PNG')
print(base64.b64encode(buf.getvalue()).decode('ascii'))
`;
  return execFileSync(py, ['-c', script], { encoding: 'utf8' }).trim();
}

test('RECOMMENDED_FORGE_MODELS lista 5 checkpoints (4 SD 1.5 + Flux 12B NF4)', () => {
  assert.ok(Array.isArray(RECOMMENDED_FORGE_MODELS));
  assert.equal(RECOMMENDED_FORGE_MODELS.length, 5);
  const ids = RECOMMENDED_FORGE_MODELS.map((m) => m.id);
  assert.ok(ids.includes('dreamshaper-8'));
  assert.ok(ids.includes('realistic-vision-v6'));
  assert.ok(ids.includes('absolutereality-181'));
  assert.ok(ids.includes('meinamix-v11'));
  assert.ok(ids.includes('flux1-dev-bnb-nf4-v2'));
  for (const m of RECOMMENDED_FORGE_MODELS) {
    assert.ok(m.filename.endsWith('.safetensors'));
    assert.ok(m.url.startsWith('https://'));
  }
});

test('Etapa 1: buildWeightedStage1Prompt aplica pesos explícitos aos sujeitos obrigatórios (ex: carro preto explodindo)', () => {
  const weighted = buildWeightedStage1Prompt(
    'a car on a street, cinematic lighting',
    'Gere um vídeo de um carro preto explodindo'
  );
  assert.ok(weighted.includes('(black car:1.38)'), `Esperava (black car:1.38) em: ${weighted}`);
  assert.ok(
    weighted.includes('(massive fiery explosion, bright orange flames, flying sparks, dark smoke, debris:1.35)'),
    `Esperava peso de explosão em: ${weighted}`
  );
  assert.ok(weighted.includes('sharp focus'));
});

test('Etapa 2: applySmartDetailFilter refina nitidez e micro-contraste via OpenCV CLAHE + Unsharp Mask', async () => {
  const rawB64 = createTestImageBase64({ r: 30, g: 35, b: 40, firePatch: true });
  const refinedB64 = await applySmartDetailFilter(rawB64);
  assert.ok(refinedB64 && refinedB64.length > 100);
  const buf = Buffer.from(refinedB64, 'base64');
  // Verifica assinatura PNG
  assert.equal(buf[0], 0x89);
  assert.equal(buf[1], 0x50);
  assert.equal(buf[2], 0x4e);
  assert.equal(buf[3], 0x47);
});

test('Etapa 3: runFastVisualInspection aprova imagem coerente e detecta quando falta explosão/fogo pedido', async () => {
  const goodB64 = createTestImageBase64({ r: 18, g: 18, b: 22, firePatch: true });
  const passRes = await runFastVisualInspection(goodB64, 'um carro preto explodindo');
  assert.equal(passRes.approved, true);
  assert.ok(passRes.score >= 68);

  // Imagem azul clara sem preto e sem fogo/laranja para um prompt que exige carro preto explodindo
  const wrongB64 = createTestImageBase64({ r: 110, g: 170, b: 230, firePatch: false });
  const failRes = await runFastVisualInspection(wrongB64, 'um carro preto explodindo');
  assert.equal(failRes.approved, false);
  assert.ok(failRes.missingElements.length > 0);
  assert.ok(failRes.correctionPrompt.includes('explosion'));
});

test('runThreeStageImagePipeline executa filtro + verificação visual completa', async () => {
  const baseB64 = createTestImageBase64({ r: 22, g: 22, b: 26, firePatch: true });
  const statuses = [];
  const res = await runThreeStageImagePipeline({
    forgeHost: 'http://127.0.0.1:59999', // offline, não precisará de img2img pois a imagem já passa no Juiz Visual
    baseImageB64: baseB64,
    englishPrompt: '(black car:1.38), (massive fiery explosion:1.35)',
    originalPrompt: 'um carro preto explodindo',
    negativePrompt: 'blurry',
    width: 128,
    height: 128,
    onStatus: (st) => statuses.push(st)
  });

  assert.ok(res.imageBase64 && res.imageBase64.length > 100);
  assert.equal(res.verification.approved, true);
  assert.ok(statuses.length >= 2);
});

test('registerForgeModelManager registra canais IPC de listagem e gerenciamento de checkpoints', async () => {
  const handlers = new Map();
  const fakeIpcMain = {
    handle: (channel, fn) => handlers.set(channel, fn)
  };
  registerForgeModelManager({
    ipcMain: fakeIpcMain,
    findForgeInstall: () => ({ installed: false, dir: null }),
    getDefaultForgeHost: () => 'http://127.0.0.1:59999'
  });

  assert.ok(handlers.has('forge-models:list'));
  assert.ok(handlers.has('forge-models:set-active'));
  assert.ok(handlers.has('forge-models:download'));
  assert.ok(handlers.has('forge-models:cancel-download'));

  const listRes = await handlers.get('forge-models:list')({}, {});
  assert.equal(listRes.ok, true);
  assert.equal(listRes.recommended.length, 5);
  assert.equal(listRes.catalog.length, 5);
});

test('Etapa 2 e 3: suportam imagens grandes (>300 KB Base64 / 768x768) sem erro spawn ENAMETOOLONG no Windows', async () => {
  const py = findPythonExe();
  const largeB64 = execFileSync(
    py,
    [
      '-c',
      `
import base64, io
import numpy as np
from PIL import Image
rng = np.random.default_rng(42)
arr = rng.integers(10, 245, size=(768, 768, 3), dtype=np.uint8)
arr[100:350, 100:350] = (250, 135, 20)
arr[400:700, 100:550] = (15, 15, 18)
buf = io.BytesIO()
Image.fromarray(arr, 'RGB').save(buf, format='PNG', compress_level=1)
print(base64.b64encode(buf.getvalue()).decode('ascii'))
`
    ],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }
  ).trim();

  // Garante que o payload excede em muito o limite de 32.767 caracteres da linha de comando do Windows
  assert.ok(largeB64.length > 200000, `Esperava base64 > 200KB, obteve ${largeB64.length}`);

  const check = await runFastVisualInspection(largeB64, 'um carro preto explodindo');
  assert.equal(check.approved, true);

  const filtered = await applySmartDetailFilter(largeB64);
  assert.ok(filtered && filtered.length > 100000);
});

test('UI e preload expõem o Gerenciador de Modelos Profissionais Forge e o Pipeline de 3 Etapas', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="et-forge-active-select"'));
  assert.ok(html.includes('id="et-forge-catalog-grid"'));
  assert.ok(html.includes('id="et-forge-apply-model-btn"'));

  const preload = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  assert.ok(preload.includes('forgeModelsList'));
  assert.ok(preload.includes('forgeModelsSetActive'));
  assert.ok(preload.includes('forgeModelsDownload'));
});

test('Flux 12B NF4 auto-detection configures CFG 1.0, Distilled 3.5, Euler/Simple and Imagens IA selector', () => {
  const { isFluxCheckpoint, buildForgeTxt2ImgProfile, RECOMMENDED_FORGE_MODELS } = require('../image-quality-pipeline.js');
  assert.equal(isFluxCheckpoint('flux1-dev-bnb-nf4-v2.safetensors'), true);
  assert.equal(isFluxCheckpoint('DreamShaper_8_pruned.safetensors'), false);
  assert.ok(RECOMMENDED_FORGE_MODELS.some((m) => m.filename === 'flux1-dev-bnb-nf4-v2.safetensors'));

  const fluxProfile = buildForgeTxt2ImgProfile({
    checkpoint: 'flux1-dev-bnb-nf4-v2.safetensors',
    prompt: 'futuristic dark obsidian office',
    weightedPrompt: '(office:1.38)',
    negativePrompt: 'blurry, ugly',
    width: 512,
    height: 512,
    steps: 20,
    cfgScale: 7,
    isPro: true
  });
  assert.equal(fluxProfile.isFlux, true);
  assert.equal(fluxProfile.reqBody.cfg_scale, 1);
  assert.equal(fluxProfile.reqBody.distilled_cfg_scale, 3.5);
  assert.equal(fluxProfile.reqBody.sampler_name, 'Euler');
  assert.equal(fluxProfile.reqBody.scheduler, 'Simple');
  assert.equal(fluxProfile.reqBody.enable_hr, false);
  assert.equal(fluxProfile.reqBody.negative_prompt, '');
  assert.equal(fluxProfile.reqBody.prompt, 'futuristic dark obsidian office');

  const sdProfile = buildForgeTxt2ImgProfile({
    checkpoint: 'DreamShaper_8_pruned.safetensors',
    prompt: 'office',
    weightedPrompt: '(office:1.38)',
    negativePrompt: 'blurry',
    isPro: true
  });
  assert.equal(sdProfile.isFlux, false);
  assert.equal(sdProfile.reqBody.cfg_scale, 7.5);
  assert.equal(sdProfile.reqBody.enable_hr, true);

  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="et-img-model-select"'));
  assert.ok(html.includes('id="et-img-flux-hint"'));
});
