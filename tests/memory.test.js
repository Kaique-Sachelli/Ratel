'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { EventEmitter } = require('node:events');
const { MemoryStore, registerMemory } = require('../memory-store');

function fixture(t) {
  const parent = path.resolve(__dirname, '.tmp');
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, 'ratel-memory-test-'));
  t.after(() => {
    assert.equal(path.dirname(root), parent);
    assert.ok(path.basename(root).startsWith('ratel-memory-test-'));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const file = path.join(root, 'ratel-memories.json');
  return { root, file, store: new MemoryStore(file) };
}
const chat = (id, question, answer = 'Entendido.') => ({ id, title: `Projeto ${id}`, msgs: [{ r: 'u', t: question }, { r: 'a', t: answer }] });

test('importa chats, reduz textos, atualiza resposta e persiste sem duplicação', t => {
  const f = fixture(t);
  const c = chat('a', 'Meu projeto usa JavaScript.', 'Texto explicativo. '.repeat(200));
  f.store.sync([c]); f.store.sync([c]);
  assert.equal(f.store.list().total, 1);
  assert.ok(f.store.list().entries[0].summary.length < 1000);
  assert.ok(new MemoryStore(f.file).context('JavaScript', 'outro').text.includes('JavaScript'));
  c.msgs[1].t = 'Decidimos usar JavaScript e Electron.';
  f.store.sync([c]);
  assert.equal(f.store.list().total, 1);
  assert.ok(f.store.list().entries[0].summary.includes('Electron'));
});
test('exclusão não volta ao sincronizar nem ao reiniciar', t => {
  const f = fixture(t); const chats = [chat('a', 'Minha cor preferida é lilás.')];
  f.store.sync(chats);
  const id = f.store.list().entries[0].id;
  assert.equal(f.store.remove(id), true);
  const reopened = new MemoryStore(f.file); reopened.sync(chats);
  assert.equal(reopened.list().total, 0);
  assert.equal(reopened.context('lilás', 'b').text, '');
  assert.ok(!fs.readFileSync(f.file, 'utf8').includes('lilás'));
});
test('limpar suprime memórias antigas e permite novas conversas', t => {
  const f = fixture(t); const old = chat('a', 'Projeto antigo.');
  f.store.sync([old]); f.store.clear();
  f.store.sync([old, chat('b', 'Projeto novo sobre fotografia.')]);
  assert.equal(f.store.list().total, 1);
  assert.equal(f.store.list().entries[0].chatId, 'b');
});
test('busca localiza detalhe fora do resumo e recupera trecho da origem', t => {
  const f = fixture(t);
  const long = 'Discutimos o projeto. '.repeat(80) + 'A senha fictícia do teste é JABUTICABA-99. ' + 'Outras anotações. '.repeat(30);
  f.store.sync([chat('a', 'Anotações da reunião.', long)]);
  assert.ok(!f.store.list().entries[0].summary.includes('JABUTICABA'));
  assert.equal(f.store.list('JABUTICABA').matched, 1);
  assert.ok(f.store.context('Qual era JABUTICABA?', 'b').text.includes('JABUTICABA-99'));
  assert.ok(f.store.context('JABUTICABA', 'b', 1400).text.length <= 1400);
});
test('pausar memórias não apaga o acervo e não injeta contexto', t => {
  const f = fixture(t); f.store.sync([chat('a', 'Uso Linux.')]);
  f.store.setEnabled(false);
  assert.equal(f.store.context('Linux', 'b').count, 0);
  assert.equal(f.store.list().total, 1);
  f.store.setEnabled(true);
  assert.ok(f.store.context('Linux', 'b').count > 0);
});
test('erro de resposta não vira lembrança; edição substitui pergunta antiga', t => {
  const f = fixture(t); const c = chat('a', 'Uso Python.', 'Falha temporária');
  c.msgs[1].err = true; f.store.sync([c]);
  assert.ok(!f.store.list().entries[0].summary.includes('Falha temporária'));
  c.msgs[0].t = 'Agora uso Rust.'; f.store.sync([c]);
  assert.equal(f.store.list().total, 1);
  assert.ok(!f.store.context('Python', 'b').text.includes('Python'));
});
test('pagina resultados e preserva arquivo inválido', t => {
  const f = fixture(t);
  f.store.sync(Array.from({length:45}, (_,i) => chat(String(i), `Nota número ${i}.`)));
  assert.equal(f.store.list('', 0).entries.length, 40);
  assert.equal(f.store.list('', 1).entries.length, 5);
  fs.writeFileSync(f.file, 'arquivo inválido');
  assert.throws(() => new MemoryStore(f.file));
  assert.equal(fs.readFileSync(f.file,'utf8'), 'arquivo inválido');
});
test('IPC consulta histórico salvo e exige confirmação para limpar', async t => {
  const f = fixture(t); const handlers = new Map(); let response = 0;
  fs.writeFileSync(path.join(f.root,'ratel-state.json'), JSON.stringify({ chats: [chat('a','Uso Electron.')] }));
  registerMemory({ app: { getPath: () => f.root }, ipcMain: { handle: (name,fn) => handlers.set(name,fn) }, BrowserWindow: {fromWebContents:()=>null}, dialog: {showMessageBox:async()=>({response})} });
  const result = await handlers.get('memory:context')({}, { query:'Electron',chatId:'b' });
  assert.ok(result.text.includes('Electron'));
  assert.equal((await handlers.get('memory:clear')({sender:{}})).ok, false);
  response = 1;
  assert.equal((await handlers.get('memory:clear')({sender:{}})).ok, true);
  assert.equal((await handlers.get('memory:list')({},{})).total, 0);
});
test('envio injeta memórias e cancelamento impede iniciar geração atrasada', async () => {
  const source = fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
  const wrapper = source.slice(source.indexOf('function dispatchModelStream(options)'), source.indexOf('function dispatchModelWithoutMemory('));
  let sent; let resolveMemory;
  const scope = { memoryEpoch:0, cur:()=>({id:'novo'}), window:{ratelDesktop:{memoryContext:async()=>({text:'Prefere JavaScript.'})}}, dispatchModelWithoutMemory: options => { sent=options; return ()=>{}; } };
  vm.createContext(scope); vm.runInContext(wrapper,scope);
  scope.dispatchModelStream({modelName:'qwen3.5:4b',messages:[{r:'u',t:'O que prefiro?'}],systemPrompt:'Instrução do projeto'});
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(sent.systemPrompt.includes('Prefere JavaScript.'));
  assert.ok(sent.systemPrompt.includes('Instrução do projeto'));
  sent=null;
  scope.window.ratelDesktop.memoryContext=()=>new Promise(resolve=>{resolveMemory=resolve;});
  const cancel = scope.dispatchModelStream({modelName:'qwen3.5:4b',messages:[{r:'u',t:'Oi'}]});
  cancel(); resolveMemory({text:'Uma memória'});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent,null);
  let finalMeta;
  scope.window.ratelDesktop.memoryContext=async()=>({text:'Memória atualizada'});
  scope.dispatchModelStream({modelName:'qwen3.5:4b',messages:[{r:'u',t:'Oi'}],onDone:(_text,_thinking,meta)=>{finalMeta=meta;}});
  await new Promise(resolve=>setImmediate(resolve));
  scope.memoryEpoch++;
  sent.onDone('Resposta','',{sessionId:'sessao-antiga'});
  assert.equal(finalMeta.sessionId,null);
});

test('processo principal salva o histórico e integra memórias nos canais reais', async t => {
  const f = fixture(t); const handlers = new Map();
  const app = Object.assign(new EventEmitter(), { getPath:()=>f.root, requestSingleInstanceLock:()=>false, quit:()=>{}, whenReady:()=>Promise.resolve() });
  const electron = { app, ipcMain: {handle:(key,fn)=>handlers.set(key,fn),on:()=>{}}, BrowserWindow:{fromWebContents:()=>null}, dialog:{}, shell:{} };
  const actualRequire = createRequire(path.join(__dirname,'../main.js'));
  const mainRequire = name => name === 'electron' ? electron : actualRequire(name);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../main.js'),'utf8'), {require:mainRequire,__dirname:path.resolve(__dirname,'..'),process,console,Map,Set,Buffer,URL,AbortController,fetch,TextDecoder,setTimeout,clearTimeout});
  const state = {chats:[chat('origem','Meu notebook tem 8 GB de RAM.')]};
  assert.equal(await handlers.get('storage:save')({},state), true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.root,'ratel-state.json'),'utf8')).chats.length,1);
  const result=await handlers.get('memory:context')({}, {query:'RAM do notebook',chatId:'novo'});
  assert.ok(result.text.includes('8 GB'));
});

test('curador decide o que é importante salvar e ignora saudações/testes descartáveis', t => {
  const f = fixture(t);
  f.store.sync([
    chat('trivial-1', 'Bom dia', 'Bom dia! Como posso ajudar?'),
    chat('trivial-2', 'Testes', 'Tudo funcionando.'),
    chat('trivial-3', 'Ok, obrigado!', 'Por nada!'),
    chat('food-1', 'Gosto muito de comida japonesa, principalmente salmão e sushi.', 'Anotado!'),
    chat('dev-1', 'Meu projeto Ratel roda em Electron e JavaScript.', 'Perfeito.')
  ]);

  const entries = f.store.list().entries;
  assert.equal(entries.length, 2, 'Deve salvar apenas as 2 memórias relevantes e ignorar as 3 triviais');
  const food = entries.find(e => e.chatId === 'food-1');
  const dev = entries.find(e => e.chatId === 'dev-1');
  assert.equal(food.group, 'Comida');
  assert.equal(dev.group, 'Programação');
  assert.ok(!food.title.includes(food.id), 'Título deve ser representativo e sem hash');
});
