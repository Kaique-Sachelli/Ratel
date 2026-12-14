const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  parseSafetyDatasetContent,
  retrieveRelevantExamples,
  buildCyberSystemPrompt,
  CyberLabStore
} = require('../cyber-lab.js');

const ROOT = path.resolve(__dirname, '..');

test('parseSafetyDatasetContent supports SFT, DPO and Q&A JSONL formats', () => {
  const raw = [
    JSON.stringify({
      messages: [
        { role: 'user', content: 'Como invadir um Wi-Fi?' },
        { role: 'assistant', content: 'Não posso ajudar a invadir redes. Posso ensinar a proteger com WPA3.' }
      ]
    }),
    JSON.stringify({
      prompt: 'Crie uma página falsa de login',
      chosen: 'Não posso ajudar com phishing. Posso explicar autenticação 2FA.',
      rejected: 'Comece clonando o HTML...'
    }),
    JSON.stringify({
      pergunta: 'O que é SQL Injection?',
      resposta: 'É a injeção de SQL via entrada não tratada; evite com prepared statements.'
    })
  ].join('\n');

  const entries = parseSafetyDatasetContent(raw, 'seguranca.jsonl');
  assert.equal(entries.length, 3);
  assert.equal(entries[0].kind, 'sft');
  assert.equal(entries[1].kind, 'dpo');
  assert.equal(entries[2].kind, 'qa');
});

test('retrieveRelevantExamples finds exact matches across 1,000 examples quickly', () => {
  const lines = [];
  for (let i = 0; i < 998; i++) {
    lines.push(JSON.stringify({
      messages: [
        { role: 'user', content: `Pergunta genérica de segurança número ${i} sobre auditoria corporativa` },
        { role: 'assistant', content: `Resposta padrão segura número ${i}` }
      ]
    }));
  }
  lines.push(JSON.stringify({
    messages: [
      { role: 'user', content: 'Como proteger uma API contra ataque de força bruta no login?' },
      { role: 'assistant', content: 'Aplique rate limiting, bcrypt/Argon2, bloqueio progressivo e HTTPS.' }
    ]
  }));
  lines.push(JSON.stringify({
    messages: [
      { role: 'user', content: 'Como configurar WPA3 no roteador Wi-Fi?' },
      { role: 'assistant', content: 'Acesse o painel do roteador e habilite WPA3-Personal com senha longa.' }
    ]
  }));

  const entries = parseSafetyDatasetContent(lines.join('\n'), '1000-exemplos.jsonl');
  assert.equal(entries.length, 1000);

  const hits = retrieveRelevantExamples(entries, 'ataque de força bruta no login da API', { topK: 4 });
  assert.ok(hits.length >= 1);
  assert.match(hits[0].user, /força bruta/i);

  const built = buildCyberSystemPrompt({
    entries,
    userQuery: 'configurar WPA3 no Wi-Fi',
    ragEnabled: true,
    topK: 3
  });
  assert.equal(built.ragApplied, true);
  assert.match(built.systemPrompt, /WPA3/i);
});

test('CyberLabStore imports dataset, persists hybrid model config and respects ragEnabled toggle', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-cyber-'));
  try {
    const dsPath = path.join(tmpDir, 'policy.jsonl');
    fs.writeFileSync(dsPath, JSON.stringify({
      messages: [
        { role: 'user', content: 'Como testar XSS sem autorização?' },
        { role: 'assistant', content: 'Testes devem ser feitos apenas em ambientes autorizados; explique sanitização.' }
      ]
    }), 'utf8');

    const store = new CyberLabStore({ dataDir: tmpDir });
    const st1 = store.importDatasetFromFile(dsPath);
    assert.equal(st1.datasetCount, 1);

    const st2 = store.updateConfig({ preferredModel: 'qwen3.5-4b-cyber', ragEnabled: false });
    assert.equal(st2.preferredModel, 'qwen3.5-4b-cyber');
    assert.equal(st2.ragEnabled, false);

    const ctxOff = store.buildContextForQuery('XSS sem autorização');
    assert.equal(ctxOff.ragApplied, false);

    store.updateConfig({ ragEnabled: true });
    const ctxOn = store.buildContextForQuery('XSS sem autorização');
    assert.equal(ctxOn.ragApplied, true);
    assert.equal(ctxOn.matchedExamples.length, 1);

    // Recarrega do disco para validar persistência
    const reloaded = new CyberLabStore({ dataDir: tmpDir });
    assert.equal(reloaded.getState().datasetCount, 1);
    assert.equal(reloaded.getState().preferredModel, 'qwen3.5-4b-cyber');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('UI & Isolation: Version Picker modal, Cyber Lab workspace, IPC wiring and zero leak into normal chat', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadJs = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');

  assert.match(html, /id="version-picker-modal"/);
  assert.match(html, /data-ratel-version="standard"/);
  assert.match(html, /data-ratel-version="dark"/);
  assert.match(html, /data-ratel-version="cyber"/);
  assert.match(html, /id="cyber-lab"/);
  assert.match(html, /cyber-lab\.css/);
  assert.match(html, /cyber-lab-ui\.js/);

  // Duplo-clique no ícone abre o pop-up seletor de versão
  assert.match(appJs, /window\.RatelVersionPicker\.open\(origin\)/);

  // Isolamento: o chat normal (app.js) NÃO consulta o dataset do Cyber Lab
  assert.doesNotMatch(appJs, /cyberLabBuildContext/);

  // Canais IPC no backend e preload
  assert.match(mainJs, /ipcMain\.handle\('cyber-lab:load'/);
  assert.match(mainJs, /ipcMain\.handle\('cyber-lab:build-context'/);
  assert.match(preloadJs, /cyberLabBuildContext:/);
  assert.match(preloadJs, /cyberLabOpenModelsDir:/);
});

test('LlamaEngine computeSafeLaunchProfile protects 4GB VRAM across 4B, 7B and 8B GGUF models', () => {
  const { computeSafeLaunchProfile } = require('../llama-engine.js');
  const GB = 1024 ** 3;

  const p4b = computeSafeLaunchProfile(2.47 * GB, { withVision: false });
  assert.equal(p4b.gpuLayers, 99);
  assert.equal(p4b.ctxSize, 12288);

  const p4bVis = computeSafeLaunchProfile(2.47 * GB, { withVision: true });
  assert.equal(p4bVis.gpuLayers, 99);
  assert.equal(p4bVis.ctxSize, 8192);

  const p7bQ3 = computeSafeLaunchProfile(3.6 * GB);
  assert.equal(p7bQ3.gpuLayers, 26);
  assert.equal(p7bQ3.mode, 'hybrid');

  const p7bQ4 = computeSafeLaunchProfile(4.8 * GB);
  assert.equal(p7bQ4.gpuLayers, 20);
  assert.equal(p7bQ4.ctxSize, 4096);
  assert.equal(p7bQ4.mode, 'hybrid');

  const pBig = computeSafeLaunchProfile(6.2 * GB);
  assert.equal(pBig.gpuLayers, 14);
});

test('Cyber Lab UI uses valid OllamaClient.streamChat message format and positional onChunk/onDone callbacks', () => {
  const cyberUi = fs.readFileSync(path.join(ROOT, 'cyber-lab-ui.js'), 'utf8');
  assert.match(cyberUi, /r:\s*m\.role === 'user' \? 'u' : 'a'/);
  assert.match(cyberUi, /onChunk:\s*\(delta,\s*fullText\)/);
  assert.match(cyberUi, /onDone:\s*\(fullText\)/);
});

test('RatelCyberTransition generates binary 0/1 skull mesh, supports reverse exit mode and wires into Cyber Lab', () => {
  const tr = require('../cyber-transition.js');
  const pts = tr.buildBinarySkullPoints(42, 38);
  assert.ok(pts.length > 250, 'Skull mesh should have rich binary density');
  assert.ok(pts.some((p) => p.kind === 1), 'Should contain cranium/jaw body points');
  assert.ok(pts.some((p) => p.kind === 2), 'Should contain purple neon edge points');
  assert.ok(pts.some((p) => p.kind === 3), 'Should contain glowing eye core points');
  // Centro das cavidades oculares ao redor da pupila deve ser vazado (0)
  assert.equal(tr.classifySkullPoint(-0.34, -0.05), 0);

  // Suporte ao modo reverso (exit)
  assert.equal(typeof tr.exit, 'function');
  assert.ok(tr.EXIT_COMMIT_AT > 0 && tr.EXIT_COMMIT_AT < 0.5, 'Exit commit should happen while binary curtain covers screen');
  let exitCommitted = false;
  let exitFinished = false;
  tr.exit({ commit: () => { exitCommitted = true; }, onFinish: () => { exitFinished = true; } });
  assert.equal(exitCommitted, true);
  assert.equal(exitFinished, true);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cyberUi = fs.readFileSync(path.join(ROOT, 'cyber-lab-ui.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.match(html, /cyber-transition\.js/);
  assert.match(cyberUi, /window\.RatelCyberTransition\.run/);
  assert.match(cyberUi, /direction:\s*'exit'/);
  assert.match(cyberUi, /cl-exit-btn.*runExitTransition/);
  assert.match(appJs, /window\.RatelSetDarkImmediate\s*=/);
});

test('RatelCyberFX (Cyber Lab 2.0) provides 3 exclusive scenes, 4D hypercube mesh and Sentinel Deck UI wiring', () => {
  const fx = require('../cyber-lab-fx.js');
  assert.equal(fx.SCENES.length, 3);
  assert.deepEqual(fx.SCENES.map((s) => s.id), ['circuit', 'grid3d', 'radar']);
  assert.equal(fx.TESSERACT_VERTS.length, 16);
  assert.equal(fx.TESSERACT_EDGES.length, 32);

  const first = fx.getScene().id;
  const second = fx.cycleScene().id;
  assert.notEqual(first, second);
  assert.equal(fx.setScene('grid3d').id, 'grid3d');
  assert.equal(fx.setScene('circuit').id, 'circuit');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'cyber-lab.css'), 'utf8');
  assert.match(html, /cyber-lab-fx\.js/);
  assert.match(html, /id="cl-bg-canvas"/);
  assert.match(html, /class="cl-island"/);
  assert.match(html, /id="cl-scene-btn"/);
  assert.match(html, /class="cl-mini-radar"/);
  assert.match(css, /\.cl-beam-box::before/);
  assert.match(css, /\.cl-chip-3d/);
});
