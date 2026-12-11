const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { LanWorkerManager, normalizeWorkerUrl } = require('../lan-worker-manager.js');
const { CheckpointManager } = require('../context-checkpoint-manager.js');
const { curateWithAI } = require('../memory-curator.js');

test('normalizeWorkerUrl cleans phone IP/port formats safely', () => {
  assert.equal(normalizeWorkerUrl('192.168.1.50:8080/'), 'http://192.168.1.50:8080');
  assert.equal(normalizeWorkerUrl('http://192.168.1.50:11434///'), 'http://192.168.1.50:11434');
  assert.equal(normalizeWorkerUrl(''), '');
});

test('Celular 1 (Termux mock) handles health check, Checkpoint offload and Obsidian Memory curation offload', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-lan-'));
  const fakeVault = path.join(tmpRoot, 'vault');
  fs.mkdirSync(fakeVault, { recursive: true });

  // Mock do Celular 1 rodando llama-server no Termux
  const phoneServer = http.createServer(async (req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (req.url === '/v1/chat/completions') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const sys = body.messages?.[0]?.content || '';
      let replyJson;
      if (sys.includes('curador de memória')) {
        replyJson = {
          shouldSave: true,
          reason: 'Preferência culinária relevante',
          memoryName: 'Receita de Café Gelado',
          group: 'Comida',
          summary: 'Usuário prefere café gelado sem açúcar com canela.'
        };
      } else {
        replyJson = {
          memoria_principal: 'Projeto Ratel com celulares auxiliares.',
          estado_atual: 'Checkpoint resumido no Celular 1 com sucesso.',
          arquitetura: 'PC + Celular 1 (Termux) + Celular 2 (Monitor).',
          tarefas: '- [ ] Testar no Wi-Fi real',
          historico_delta: 'Checkpoint processado pelo Celular 1 (0 MB RAM no PC).',
          pendente_continuacao: 'Seguir para próxima etapa.'
        };
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { role: 'assistant', content: JSON.stringify(replyJson) } }]
      }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => phoneServer.listen(0, '127.0.0.1', r));
  const port = phoneServer.address().port;

  try {
    const worker = new LanWorkerManager({ dataDir: tmpRoot });
    worker.updateConfig({ enabled: true, url: `http://127.0.0.1:${port}`, model: 'qwen2.5-1.5b' });

    const health = await worker.testConnection();
    assert.equal(health.online, true);
    assert.match(health.engine, /llama\.cpp/i);

    // 1) Checkpoint offloaded para o Celular 1
    const cm = new CheckpointManager({
      fallbackDir: path.join(tmpRoot, 'cp'),
      getVaultPath: () => fakeVault,
      getLanWorker: () => worker
    });
    const cp = await cm.createCheckpoint({
      chatId: 'c-lan',
      projectName: 'Homelab',
      useAI: true,
      messages: [
        { r: 'u', t: 'Vamos organizar os dois celulares auxiliares na LAN.' },
        { r: 'a', t: 'Configurado com sucesso!' }
      ]
    });
    assert.equal(cp.ok, true);
    assert.equal(cp.checkpoint.summarizedBy, 'ai');
    assert.equal(worker.getState().stats.checkpointsOffloaded, 1);

    // 2) Curadoria de memória offloaded para o Celular 1
    const curated = await curateWithAI({
      user: 'Eu adoro tomar café gelado sem açúcar com canela de manhã',
      answer: 'Anotado! Café gelado sem açúcar com canela é ótimo para dar foco.',
      chatTitle: 'Café da manhã',
      existingGroups: ['Projetos'],
      lanWorker: worker
    });
    assert.equal(curated.curatedBy, 'ai');
    assert.equal(curated.group, 'Comida');
    assert.equal(worker.getState().stats.memoriesOffloaded, 1);
  } finally {
    await new Promise((r) => phoneServer.close(r));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Celular 2 Companion Dashboard enforces PIN, returns live status and triggers remote unload', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-comp-'));
  let unloadTriggered = 0;
  const worker = new LanWorkerManager({
    dataDir: tmpRoot,
    getResourceStatus: () => ({ ram: { totalGb: 8, usedGb: 5.2, freeGb: 2.8, usedPct: 65 }, runningModels: ['qwen3.5:4b'] }),
    onUnloadRequest: async () => { unloadTriggered++; return { ok: true }; }
  });

  try {
    const info = await worker.startCompanionServer(0);
    // Usa porta real alocada pelo OS
    const actualPort = worker.companionServer.address().port;
    const pin = info.pin;

    // Sem PIN -> 401
    const unauth = await fetch(`http://127.0.0.1:${actualPort}/api/status`);
    assert.equal(unauth.status, 401);

    // Com PIN -> 200 HTML e status JSON
    const htmlRes = await fetch(`http://127.0.0.1:${actualPort}/?pin=${pin}`);
    assert.equal(htmlRes.status, 200);
    assert.match(await htmlRes.text(), /Monitor Mobile/);

    const stRes = await fetch(`http://127.0.0.1:${actualPort}/api/status?pin=${pin}`);
    const stJson = await stRes.json();
    assert.equal(stJson.ok, true);
    assert.equal(stJson.resources.ram.usedPct, 65);

    // Liberação remota de RAM/VRAM
    const unRes = await fetch(`http://127.0.0.1:${actualPort}/api/unload?pin=${pin}`, { method: 'POST' });
    assert.equal(unRes.status, 200);
    assert.equal(unloadTriggered, 1);
  } finally {
    await worker.stopCompanionServer();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
