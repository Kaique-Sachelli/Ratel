'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  STAGE_DEFS,
  scoreViralPotential,
  rankViralVideos,
  createContentStudio
} = require('../content-studio');
const { createMobileServer } = require('../content-studio-mobile');
const {
  DEFAULT_DRIVE_FOLDER_URL,
  PRIFMA_CORE_BRAND_KIT,
  extractDriveFolderId
} = require('../drive-style-sync');

test('Etapa 02: scoreViralPotential e rankViralVideos ranqueiam por views, comentários e recência', () => {
  assert.equal(STAGE_DEFS.length, 9);
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const items = [
    { id: 'low', title: 'Fraco', views: 500, comments: 2, likes: 10, duration: 180, uploadDate: '20240101' },
    { id: 'viral', title: 'Super Viral', views: 450000, comments: 4200, likes: 38000, duration: 32, uploadDate: today },
    { id: 'mid', title: 'Médio', views: 25000, comments: 140, likes: 1200, duration: 40, uploadDate: today },
    { id: 'mid2', title: 'Médio 2', views: 18000, comments: 90, likes: 800, duration: 28, uploadDate: today }
  ];

  const topScore = scoreViralPotential(items[1]).score;
  const lowScore = scoreViralPotential(items[0]).score;
  assert.ok(topScore > lowScore);

  const { ranked, topReferences } = rankViralVideos(items, 3);
  assert.equal(ranked[0].id, 'viral');
  assert.equal(topReferences.length, 3);
});

test('Pipeline Completo — Carrossel 4 Páginas (1080x1350) gera 4 PNGs reais e aprova', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-cs-car-'));
  const studio = createContentStudio({ userDataDir: tmpDir });

  const res = await studio.startPipeline({
    outputFormat: 'carousel',
    visualMediaType: 'images',
    visualEngine: 'editorial',
    visualStyle: 'prifma_dark',
    useDriveReferences: false,
    collectorSource: 'instagram_links',
    manualUrls: '',
    niche: 'Produtividade com IA',
    topicHint: 'Agentes locais no PC',
    ollamaHost: 'http://127.0.0.1:19999', // força fallback rápido sem depender de Ollama ativo
    outputDir: tmpDir
  });

  assert.equal(res.ok, true, res.error || 'Carrossel deveria concluir');
  const snap = studio.getSnapshot();
  assert.equal(snap.run.status, 'awaiting_approval');
  assert.equal(snap.run.stages.find((s) => s.id === 5).status, 'skipped');
  assert.equal(snap.run.stages.find((s) => s.id === 8).status, 'skipped');
  assert.equal(snap.run.deliverable.type, 'carousel');
  assert.equal(snap.run.deliverable.slides.length, 4);

  for (const sl of snap.run.deliverable.slides) {
    assert.ok(fs.existsSync(sl.path), `Slide faltando: ${sl.path}`);
    assert.ok(fs.statSync(sl.path).size > 5000, 'Slide PNG deve ter conteúdo real');
  }
  assert.ok(fs.existsSync(path.join(snap.run.projectDir, 'roteiro.md')));

  const approved = studio.approveDeliverable();
  assert.equal(approved.ok, true);
  assert.equal(studio.getSnapshot().run.status, 'approved');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Pipeline Completo — Vídeo Reel (1080x1920 MP4 + edge-tts + legendas ASS + SFX -14 LUFS)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-cs-reel-'));
  const studio = createContentStudio({ userDataDir: tmpDir });

  const res = await studio.startPipeline({
    outputFormat: 'reel',
    visualMediaType: 'images',
    visualEngine: 'editorial',
    visualStyle: 'prifma_dark',
    useDriveReferences: false,
    collectorSource: 'instagram_links',
    manualUrls: '',
    niche: 'Automação com IA',
    topicHint: 'Ratel no computador',
    enableSfx: true,
    ollamaHost: 'http://127.0.0.1:19999',
    outputDir: tmpDir
  });

  assert.equal(res.ok, true, res.error || 'Reel deveria concluir');
  const snap = studio.getSnapshot();
  assert.equal(snap.run.status, 'awaiting_approval');
  assert.equal(snap.run.stages.every((s) => s.status === 'done'), true);
  assert.equal(snap.run.deliverable.type, 'reel');
  assert.equal(snap.run.deliverable.width, 1080);
  assert.equal(snap.run.deliverable.height, 1920);
  assert.equal(snap.run.deliverable.loudnessTarget, '-14 LUFS');
  assert.ok(fs.existsSync(snap.run.deliverable.videoPath));
  assert.ok(fs.statSync(snap.run.deliverable.videoPath).size > 15000);
  assert.ok(fs.existsSync(snap.run.deliverable.assPath));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Fase 3: Servidor de Controle Mobile exige PIN e responde estado JSON e painel HTML', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-cs-mob-'));
  const studio = createContentStudio({ userDataDir: tmpDir });
  const mobile = createMobileServer(studio);

  const started = await mobile.start(4891);
  assert.equal(started.ok, true);
  assert.equal(started.running, true);
  assert.ok(started.pin && started.pin.length === 6);

  try {
    const unauth = await fetch(`http://127.0.0.1:${started.port}/api/state`);
    assert.equal(unauth.status, 401);

    const htmlRes = await fetch(started.localUrl);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('Ratel · Estúdio de Conteúdo'));

    const stateRes = await fetch(`http://127.0.0.1:${started.port}/api/state?pin=${started.pin}`);
    assert.equal(stateRes.status, 200);
    const data = await stateRes.json();
    assert.equal(data.run.stages.length, 9);
  } finally {
    await mobile.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Prifma Core Brand Kit + Google Drive Sync extrai ID, baixa posts e analisa paleta visual', async () => {
  assert.equal(PRIFMA_CORE_BRAND_KIT.companyName, 'Prifma Core');
  assert.equal(PRIFMA_CORE_BRAND_KIT.website, 'prifmacore.com');
  assert.equal(extractDriveFolderId(DEFAULT_DRIVE_FOLDER_URL), '1bCI8EoaN6Z_a-JdLd_ufwBYAhDZ1I-oB');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-cs-drive-'));
  try {
    const studio = createContentStudio({ userDataDir: tmpDir });
    const synced = await studio.syncDriveReferences(DEFAULT_DRIVE_FOLDER_URL);
    assert.equal(synced.ok, true, synced.error || 'Sincronização Drive deveria funcionar');
    assert.ok(synced.driveStyle.references.length >= 4, 'Deve baixar posts de referência do Drive');
    assert.ok(synced.driveStyle.logo && fs.existsSync(synced.driveStyle.logo.path), 'Deve baixar o logo oficial da Prifma Core');
    assert.ok(synced.driveStyle.analysis && synced.driveStyle.analysis.ok, 'Deve analisar a paleta visual dos posts');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
