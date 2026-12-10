const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  LIVING_NOTE_FILES,
  evaluateContextOccupancy,
  detectIncompleteResponse,
  CheckpointManager
} = require('../context-checkpoint-manager.js');
const { ResourceManager } = require('../resource-manager.js');

const ROOT = path.resolve(__dirname, '..');

test('ContextManager evaluates all 5 occupancy bands accurately', () => {
  assert.equal(evaluateContextOccupancy({ usedTokens: 2000, limitTokens: 8000 }).band, 'normal');
  assert.equal(evaluateContextOccupancy({ usedTokens: 5100, limitTokens: 8000 }).band, 'prepare');
  assert.equal(evaluateContextOccupancy({ usedTokens: 5900, limitTokens: 8000 }).band, 'checkpoint');
  assert.equal(evaluateContextOccupancy({ usedTokens: 6560, limitTokens: 8000 }).band, 'rotate');
  assert.equal(evaluateContextOccupancy({ usedTokens: 7000, limitTokens: 8000 }).band, 'critical');
});

test('detectIncompleteResponse triggers seamless auto-continuation on truncation or unclosed code', () => {
  assert.equal(detectIncompleteResponse({ text: 'Parte 1 concluída...', doneReason: 'length', pct: 82 }).incomplete, true);
  assert.equal(detectIncompleteResponse({ text: '```js\nfunction run() {', doneReason: 'stop', pct: 60 }).incomplete, true);
  assert.equal(detectIncompleteResponse({ text: 'Etapa 2 pronta [CONTINUAR]', doneReason: 'stop', pct: 75 }).incomplete, true);
  assert.equal(detectIncompleteResponse({ text: 'Tudo finalizado com sucesso.', doneReason: 'stop', pct: 50 }).incomplete, false);
});

test('CheckpointManager updates 5 Obsidian living notes in-place atomically with backups and continuation prompt', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-ctx-'));
  const fakeVault = path.join(tmpRoot, 'ObsidianVault');
  const fallbackDir = path.join(tmpRoot, 'fallback');
  fs.mkdirSync(fakeVault, { recursive: true });

  try {
    const cm = new CheckpointManager({
      fallbackDir,
      getVaultPath: () => fakeVault
    });

    const first = await cm.createCheckpoint({
      chatId: 'chat-long',
      chatTitle: 'Refatoração API',
      projectName: 'Prifma Core',
      model: 'qwen3.5:4b',
      taskObjective: 'Escrever todos os endpoints da API e os testes unitários',
      isContinuation: true,
      useAI: false,
      messages: [
        { r: 'u', t: 'Escreva todos os endpoints da API e os testes unitários.' },
        { r: 'a', t: 'Endpoints de autenticação e usuários concluídos. Faltam os testes.' }
      ]
    });

    assert.equal(first.ok, true);
    assert.equal(first.usingObsidian, true);
    assert.match(first.recoveryPrompt, /INSTRUÇÃO DE CONTINUAÇÃO AUTOMÁTICA/);

    const projDir = path.join(fakeVault, 'Projetos', 'Prifma Core');
    for (const file of LIVING_NOTE_FILES) {
      assert.ok(fs.existsSync(path.join(projDir, file)), `Esperado arquivo vivo: ${file}`);
    }

    // Segundo checkpoint atualiza os MESMOS 5 arquivos (sem duplicar) e cria backups
    const second = await cm.createCheckpoint({
      chatId: 'chat-long',
      chatTitle: 'Refatoração API',
      projectName: 'Prifma Core',
      model: 'qwen3.5:4b',
      taskObjective: 'Finalizar testes unitários',
      isContinuation: false,
      useAI: false,
      messages: [
        { r: 'u', t: 'Continue com os testes.' },
        { r: 'a', t: 'Testes unitários de login e refresh token finalizados.' }
      ]
    });

    assert.equal(second.ok, true);
    const mdFiles = fs.readdirSync(projDir).filter((f) => f.endsWith('.md')).sort();
    assert.deepEqual(mdFiles, [...LIVING_NOTE_FILES].sort());
    assert.ok(fs.existsSync(path.join(projDir, '.backups', 'Estado_Atual.md.bak')));

    const histText = fs.readFileSync(path.join(projDir, 'Historico.md'), 'utf8');
    const histLines = histText.split(/\r?\n/).filter((l) => l.trim().startsWith('- **'));
    assert.equal(histLines.length, 2);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('ResourceManager monitors RAM, syncs idle timeout and unloads LLM on exclusive GPU switch to Forge', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-res-'));
  let unloadedCalls = 0;
  const fakeLlama = {
    idleTimeoutMs: 0,
    getRunningModels: () => [{ name: 'qwen3.5:4b' }],
    unload: async () => { unloadedCalls++; return true; }
  };

  try {
    const rm = new ResourceManager({ dataDir: tmpDir, llamaEngine: fakeLlama });
    const status = rm.getStatus();
    assert.ok(status.ram.totalGb > 0);
    assert.equal(fakeLlama.idleTimeoutMs, 3 * 60 * 1000);
    assert.equal(rm.getKeepAliveString(), '3m');

    rm.updateConfig({ idleUnloadMinutes: 5 });
    assert.equal(fakeLlama.idleTimeoutMs, 5 * 60 * 1000);
    assert.equal(rm.getKeepAliveString(), '5m');

    const gpuSwitch = await rm.acquireGpuFor('forge');
    assert.equal(gpuSwitch.ok, true);
    assert.equal(gpuSwitch.unloaded, true);
    assert.equal(unloadedCalls, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Integration: seamless auto-continuation, checkpoint banner, modal and IPC wired cleanly', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadJs = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const llamaJs = fs.readFileSync(path.join(ROOT, 'llama-engine.js'), 'utf8');

  assert.match(appJs, /async function performChatCheckpoint/);
  assert.match(appJs, /detectTaskIncompleteForContinuation/);
  assert.match(appJs, /streamAssistantReply\(c, \{[\s\S]{0,180}isContinuation: true/);
  assert.match(appJs, /m\.r === 'checkpoint'/);

  assert.match(mainJs, /ipcMain\.handle\('context:create-checkpoint'/);
  assert.match(mainJs, /ipcMain\.handle\('resources:unload-all'/);
  assert.match(preloadJs, /contextCreateCheckpoint:/);
  assert.match(preloadJs, /resourcesGetStatus:/);

  assert.match(html, /id="ctx-manager-modal"/);
  assert.match(html, /context-manager\.css/);
  assert.match(html, /context-manager-ui\.js/);
  assert.match(llamaJs, /doneReason: finishReason \|\| 'stop'/);
});
