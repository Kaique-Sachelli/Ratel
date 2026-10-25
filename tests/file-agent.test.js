'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createFileTools } = require('../file-tools');
const { runFileAgent } = require('../file-agent');

async function fixture(t, overrides = {}) {
  const parent = path.resolve(__dirname, '.tmp');
  await fs.mkdir(parent, { recursive: true });
  const temp = await fs.mkdtemp(path.join(parent, 'ratel-agent-test-'));
  t.after(async () => {
    assert.equal(path.dirname(temp), parent);
    assert.ok(path.basename(temp).startsWith('ratel-agent-test-'));
    await fs.rm(temp, { recursive: true, force: true });
  });
  const root = path.join(temp, 'root');
  await fs.mkdir(root);
  const backupDir = path.join(temp, 'backups');
  const approvals = [];
  const tools = await createFileTools({ root, backupDir, approve: async change => { approvals.push(change); return true; }, ...overrides });
  return { temp, root, backupDir, approvals, tools };
}

test('lê, edita com confirmação e guarda o original', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.root, 'nota.txt'), 'original');
  assert.equal((await f.tools.execute('read_file', { path: 'nota.txt' })).content, 'original');
  const result = await f.tools.execute('write_file', { path: 'nota.txt', content: 'revisado' });
  assert.equal(await fs.readFile(result.backup, 'utf8'), 'original');
  assert.equal(await fs.readFile(path.join(f.root, 'nota.txt'), 'utf8'), 'revisado');
  assert.equal(f.approvals.length, 1);
  assert.equal(f.approvals[0].before, 'original');
});
test('recusar e cancelar impede escrita', async t => {
  const f = await fixture(t, { approve: async () => false });
  await assert.rejects(f.tools.execute('write_file', { path: 'negado.txt', content: 'x' }), /recusada/);
  await assert.rejects(fs.stat(path.join(f.root, 'negado.txt')), { code: 'ENOENT' });
  const ctrl = new AbortController();
  const tools = await createFileTools({ root: f.root, backupDir: f.backupDir, signal: ctrl.signal, approve: async () => { ctrl.abort(); return true; } });
  await assert.rejects(tools.execute('write_file', { path: 'cancelado.txt', content: 'x' }), { name: 'AbortError' });
  await assert.rejects(fs.stat(path.join(f.root, 'cancelado.txt')), { code: 'ENOENT' });
});
test('bloqueia escape, raiz, streams NTFS e junções', async t => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.temp, 'outside'));
  await fs.writeFile(path.join(f.temp, 'outside', 'privado.txt'), 'privado');
  await assert.rejects(f.tools.execute('read_file', { path: '../outside/privado.txt' }), /fora da pasta/);
  await assert.rejects(f.tools.execute('trash_path', { path: '.' }), /raiz/);
  await assert.rejects(f.tools.execute('write_file', { path: 'teste.txt:stream', content: 'x' }), /não permitido/);
  await t.test('bloqueia junção real quando o ambiente permite criá-la', async sub => {
    try { await fs.symlink(path.join(f.temp, 'outside'), path.join(f.root, 'link'), process.platform === 'win32' ? 'junction' : 'dir'); }
    catch (err) { if (err.code === 'EPERM') { sub.skip('O sandbox impede criar junções.'); return; } throw err; }
    await assert.rejects(f.tools.execute('read_file', { path: 'link/privado.txt' }), /Links e junções/);
  });
});
test('não sobrescreve ao mover e envia exclusão à Lixeira', async t => {
  const trashed = [];
  const f = await fixture(t, { trash: async item => trashed.push(item) });
  await fs.writeFile(path.join(f.root, 'a.txt'), 'a');
  await fs.writeFile(path.join(f.root, 'b.txt'), 'b');
  await assert.rejects(f.tools.execute('move_path', { path: 'a.txt', destination: 'b.txt' }), /já existe/);
  await f.tools.execute('create_directory', { path: 'pasta' });
  await f.tools.execute('move_path', { path: 'a.txt', destination: 'pasta/a.txt' });
  await f.tools.execute('trash_path', { path: 'pasta/a.txt' });
  assert.deepEqual(trashed, [path.join(f.root, 'pasta', 'a.txt')]);
  assert.equal(await fs.readFile(path.join(f.root, 'b.txt'), 'utf8'), 'b');
});
test('arquivo modificado durante a confirmação não é sobrescrito', async t => {
  const f = await fixture(t);
  const target = path.join(f.root, 'nota.txt');
  await fs.writeFile(target, 'original');
  const tools = await createFileTools({ root: f.root, backupDir: f.backupDir, approve: async () => { await fs.writeFile(target, 'edição externa'); return true; } });
  await assert.rejects(tools.execute('write_file', { path: 'nota.txt', content: 'agente' }), /mudou durante/);
  assert.equal(await fs.readFile(target, 'utf8'), 'edição externa');
});
test('recusa binários e limita leitura por trechos', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.root, 'bin'), Buffer.from([0, 10, 20]));
  await assert.rejects(f.tools.execute('read_file', { path: 'bin' }), /binário/);
  await fs.writeFile(path.join(f.root, 'documento.pdf'), '%PDF texto ASCII');
  await assert.rejects(f.tools.execute('read_file', { path: 'documento.pdf' }), /não é editado como texto/);
  await assert.rejects(f.tools.execute('write_file', { path: 'novo.docx', content: 'texto' }), /editor específico/);
  await fs.writeFile(path.join(f.root, 'longo.txt'), 'a'.repeat(8000));
  const result = await f.tools.execute('read_file', { path: 'longo.txt' });
  assert.equal(result.content.length, 6000);
  assert.equal(result.nextOffset, 6000);
});
test('executa tool calling e devolve resultado ao modelo', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.root, 'nota.txt'), 'conteúdo confirmado');
  let call = 0;
  let secondBody;
  const chunks = [];
  const fetchImpl = async (url, options) => {
    let value;
    if (url.endsWith('/show')) value = { capabilities: ['tools'] };
    else if (++call === 1) value = { message: { role: 'assistant', content: '', tool_calls: [{ function: { name: 'read_file', arguments: { path: 'nota.txt' } } }] } };
    else { secondBody = JSON.parse(options.body); value = { message: { role: 'assistant', content: 'Li o conteúdo confirmado.' }, eval_count: 5 }; }
    return { ok: true, json: async () => value };
  };
  const result = await runFileAgent({ root: f.root, backupDir: f.backupDir, messages: [{ r: 'u', t: 'Leia nota.txt' }], approve: async () => true, onChunk: text => chunks.push(text), fetchImpl });
  assert.equal(result.operations, 1);
  assert.ok(secondBody.messages.some(m => m.role === 'tool' && m.content.includes('conteúdo confirmado')));
  assert.ok(chunks.join('').includes('Li o conteúdo confirmado.'));
  assert.equal(secondBody.options.num_ctx, 4096);
});
test('recusa nuvem e endpoints externos antes de enviar conteúdo', async t => {
  const f = await fixture(t);
  const common = { root: f.root, backupDir: f.backupDir, messages: [{ r: 'u', t: 'ler' }], fetchImpl: async () => { throw new Error('não deveria acessar a rede'); } };
  await assert.rejects(runFileAgent({ ...common, host: 'https://example.com' }), /Ollama local/);
  await assert.rejects(runFileAgent({ ...common, model: 'modelo:cloud' }), /modelo local/);
});
