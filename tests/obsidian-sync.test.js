'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { MemoryStore, registerMemory } = require('../memory-store');
const { ObsidianSync, parseNote, renderNote } = require('../obsidian-sync');

function fixture(t) {
  const parent = path.resolve(__dirname, '.tmp'); fs.mkdirSync(parent, {recursive:true});
  const root = fs.mkdtempSync(path.join(parent,'ratel-obsidian-test-'));
  t.after(() => {
    assert.equal(path.dirname(root),parent); assert.ok(path.basename(root).startsWith('ratel-obsidian-test-'));
    fs.rmSync(root,{recursive:true,force:true});
  });
  const vault = path.join(root,'vault'); fs.mkdirSync(vault);
  const store = new MemoryStore(path.join(root,'memories.json'));
  store.data.obsidian = {enabled:true,path:vault};
  const chat = {id:'chat-a',title:'Notebook',msgs:[{r:'u',t:'Meu notebook tem 8 GB.'},{r:'a',t:'Use modelos pequenos.'}]};
  store.sync([chat]);
  const recycled = [];
  let clock = Date.now();
  const sync = new ObsidianSync(store,{now:()=>clock,trash:async file=>{
    const trash = path.join(root,'trash'); fs.mkdirSync(trash,{recursive:true});
    fs.renameSync(file,path.join(trash,path.basename(file))); recycled.push(file);
  }});
  const id = store.data.entries[0].id;
  const file = () => {
    const manifest=JSON.parse(fs.readFileSync(path.join(vault,'.ratel-sync.json'),'utf8'));
    return path.join(vault,manifest.records[id].file);
  };
  return {root,vault,store,chat,sync,id,file,recycled,advance:()=>{clock+=2500;}};
}

test('exporta com nome semântico e grupo dinâmico sem duplicação (sem hash feio)',async t=>{
  const f=fixture(t); await f.sync.reconcile(); const file=f.file();
  assert.ok(!/^Ratel - [a-f0-9]{64}\.md$/.test(path.basename(file)), 'Não deve usar hash SHA256 como nome do arquivo');
  assert.equal(parseNote(fs.readFileSync(file,'utf8')).id,f.id);
  assert.ok(fs.existsSync(path.join(f.vault,'Grupos','Hardware e PC.md')), 'Deve criar grupo dinâmico Hardware e PC');
  assert.ok(fs.readFileSync(path.join(f.vault,'Ratel - Índice.md'),'utf8').includes('[[Hardware e PC]]'));
  f.chat.msgs[1].t='Use Qwen3.5.'; f.store.sync([f.chat]); await f.sync.reconcile();
  assert.ok(fs.readFileSync(f.file(),'utf8').includes('Qwen3.5'));
  await f.sync.reconcile();
  const groupFiles=fs.readdirSync(path.join(f.vault,'Memorias','Hardware e PC')).filter(n=>n.endsWith('.md'));
  assert.equal(groupFiles.length,1);
});

test('cria grupo Comida dinamicamente só quando necessário e remove grupo vazio ao excluir',async t=>{
  const f=fixture(t);
  const foodChat={id:'chat-food',title:'Jantar',msgs:[{r:'u',t:'Minha comida favorita é risoto de cogumelos com queijo parmesão.'},{r:'a',t:'Ótima escolha! Anotado.'}]};
  f.store.sync([f.chat,foodChat]);
  await f.sync.reconcile();

  const foodHub=path.join(f.vault,'Grupos','Comida.md');
  assert.ok(fs.existsSync(foodHub), 'Grupo Comida deve ser criado ao falar sobre comida');
  assert.ok(fs.readFileSync(foodHub,'utf8').includes('[['), 'Hub Comida deve ligar às memórias do grupo');
  assert.ok(fs.readFileSync(path.join(f.vault,'Ratel - Índice.md'),'utf8').includes('[[Comida]]'));

  const foodEntry=f.store.data.entries.find(e=>e.chatId==='chat-food');
  assert.equal(foodEntry.group,'Comida');
  f.store.remove(foodEntry.id);
  await f.sync.reconcile();
  assert.equal(fs.existsSync(foodHub),false,'Grupo Comida vazio deve ser removido quando não há mais memórias');
});

test('migra automaticamente nota legada "Ratel - <hash>.md" para nome semântico e grupo',async t=>{
  const f=fixture(t);
  const entry=f.store.data.entries[0];
  const legacyName=`Ratel - ${entry.id}.md`;
  const legacyFile=path.join(f.vault,legacyName);
  fs.writeFileSync(legacyFile,renderNote(entry),'utf8');
  await f.sync.reconcile();
  assert.equal(fs.existsSync(legacyFile),false,'Arquivo legado com hash deve ser migrado');
  assert.ok(f.file().includes(path.join('Memorias','Hardware e PC')));
  assert.equal(parseNote(fs.readFileSync(f.file(),'utf8')).id,entry.id);
});
test('edição no Obsidian persiste e não é substituída pelo histórico',async t=>{
  const f=fixture(t); await f.sync.reconcile();
  let text=fs.readFileSync(f.file(),'utf8').replaceAll('8 GB','16 GB'); fs.writeFileSync(f.file(),text);
  assert.equal((await f.sync.reconcile()).changed,true);
  f.store.sync([f.chat]);
  assert.ok(f.store.data.entries[0].manual);
  assert.ok(f.store.context('notebook','outro').text.includes('16 GB'));
  assert.ok(!f.store.context('notebook','outro').text.includes('8 GB'));
  const reopened=new MemoryStore(f.store.file); reopened.sync([f.chat]);
  assert.ok(reopened.data.entries[0].summary.includes('16 GB'));
});
test('excluir nota esquece memória sem recriar após reiniciar',async t=>{
  const f=fixture(t); await f.sync.reconcile(); fs.unlinkSync(f.file());
  await f.sync.reconcile(); f.advance(); await f.sync.reconcile(); f.store.sync([f.chat]);
  assert.equal(f.store.list().total,0); assert.ok(f.store.data.deleted.includes(f.id));
  const reopened=new MemoryStore(f.store.file); reopened.sync([f.chat]);
  await new ObsidianSync(reopened).reconcile(); assert.equal(reopened.list().total,0);
});
test('excluir no Ratel envia só a nota gerenciada para a Lixeira',async t=>{
  const f=fixture(t); const ordinary=path.join(f.vault,'minha nota.md'); fs.writeFileSync(ordinary,'Minha nota comum.');
  await f.sync.reconcile(); const file=f.file(); f.store.remove(f.id); await f.sync.reconcile();
  assert.deepEqual(f.recycled,[file]); assert.equal(fs.readFileSync(ordinary,'utf8'),'Minha nota comum.');
  assert.equal(f.store.list().total,0);
});
test('renomear nota preserva caminho escolhido no Obsidian',async t=>{
  const f=fixture(t); await f.sync.reconcile();
  const renamed=path.join(f.vault,'Nome escolhido.md'); fs.renameSync(f.file(),renamed); await f.sync.reconcile();
  assert.equal(f.file(),renamed); f.chat.msgs[1].t='Resposta nova.'; f.store.sync([f.chat]); await f.sync.reconcile();
  assert.ok(fs.readFileSync(renamed,'utf8').includes('Resposta nova.'));
});
test('conflito mantém cópia do Ratel e aplica edição do Obsidian',async t=>{
  const f=fixture(t); await f.sync.reconcile();
  fs.writeFileSync(f.file(),fs.readFileSync(f.file(),'utf8').replaceAll('8 GB','32 GB'));
  f.chat.msgs[1].t='Esta resposta mudou no Ratel.'; f.store.sync([f.chat]); await f.sync.reconcile();
  const conflicts=fs.readdirSync(path.join(f.vault,'Conflitos Ratel'));
  assert.equal(conflicts.length,1);
  assert.ok(fs.readFileSync(path.join(f.vault,'Conflitos Ratel',conflicts[0]),'utf8').includes('mudou no Ratel'));
  assert.ok(f.store.data.entries[0].summary.includes('32 GB'));
});
test('cofre indisponível não é interpretado como exclusão em massa',async t=>{
  const f=fixture(t); await f.sync.reconcile();
  fs.renameSync(f.vault,path.join(f.root,'desconectado'));
  await assert.rejects(f.sync.reconcile(),/não está disponível/);
  assert.equal(f.store.list().total,1);
});
test('arquivo ausente durante salvamento não é esquecido nem recriado',async t=>{
  const f=fixture(t); await f.sync.reconcile(); const file=f.file(); const content=fs.readFileSync(file,'utf8');
  fs.unlinkSync(file); await f.sync.reconcile();
  assert.equal(f.store.list().total,1); assert.equal(fs.existsSync(file),false);
  fs.writeFileSync(file,content); f.advance(); await f.sync.reconcile();
  assert.equal(f.store.list().total,1); assert.equal(f.store.data.deleted.length,0);
});
test('metadado removido e IDs duplicados bloqueiam o lote sem sobrescrever notas',async t=>{
  const f=fixture(t); await f.sync.reconcile(); const file=f.file(); const original=fs.readFileSync(file,'utf8');
  fs.writeFileSync(file,original.replace('ratel_memory_id:','outro_campo:'));
  await assert.rejects(f.sync.reconcile(),/perdeu seu identificador/); assert.equal(f.store.list().total,1);
  fs.writeFileSync(file,original); fs.writeFileSync(path.join(f.vault,'duplicada.md'),original);
  await assert.rejects(f.sync.reconcile(),/Duas notas/); assert.equal(f.store.list().total,1);
});
test('importa a exportação antiga com escapes e preserva edições existentes',async t=>{
  const f=fixture(t); const entry=f.store.data.entries[0];
  const output=renderNote(entry)+'\n---\nCópia exportada do Ratel. A conversa completa continua no aplicativo.\n';
  fs.writeFileSync(path.join(f.vault,'001 - Antiga.md'),output.replace('8 GB','24 GB'));
  await f.sync.reconcile();
  assert.equal(path.basename(f.file()),'001 - Antiga.md');
  assert.ok(f.store.context('notebook','outro').text.includes('24 GB'));
  assert.ok(!f.store.data.entries[0].summary.includes('Cópia exportada'));
});
test('registro com caminho externo é recusado',async t=>{
  const f=fixture(t); await f.sync.reconcile();
  const file=path.join(f.vault,'.ratel-sync.json'); const manifest=JSON.parse(fs.readFileSync(file,'utf8'));
  manifest.records[f.id].file='../externo.md'; fs.writeFileSync(file,JSON.stringify(manifest));
  await assert.rejects(f.sync.reconcile(),/fora do cofre/);
  assert.equal(f.store.list().total,1);
});

test('sincronização automática detecta edição sem abrir a tela de memórias',async t=>{
  const f=fixture(t); const handlers=new Map(); const notifications=[];
  fs.renameSync(f.store.file,path.join(f.root,'ratel-memories.json'));
  fs.writeFileSync(path.join(f.root,'ratel-state.json'),JSON.stringify({chats:[f.chat]}));
  const app=Object.assign(new EventEmitter(),{getPath:()=>f.root});
  const manager=registerMemory({app,ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},dialog:{},
    BrowserWindow:{getAllWindows:()=>[{isDestroyed:()=>false,webContents:{send:(...args)=>notifications.push(args)}}]},shell:{}});
  try {
    await manager.start();
    const manifest=JSON.parse(fs.readFileSync(path.join(f.vault,'.ratel-sync.json'),'utf8'));
    const file=path.join(f.vault,manifest.records[f.id].file);
    fs.writeFileSync(file,fs.readFileSync(file,'utf8').replaceAll('8 GB','64 GB'));
    await new Promise(resolve=>setTimeout(resolve,3300));
    const saved=JSON.parse(fs.readFileSync(path.join(f.root,'ratel-memories.json'),'utf8'));
    assert.ok(saved.entries[0].summary.includes('64 GB'));
    assert.ok(notifications.some(([channel])=>channel==='memory:changed'));
  } finally { app.emit('before-quit'); }
});
