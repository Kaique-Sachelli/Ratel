'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {ProductivityStore,TOOLS,safePath}=require('../productivity-store');
const {createFileTools}=require('../file-tools');
const {MemoryStore}=require('../memory-store');
const {AgentStudio}=require('../agent-studio');
async function fixture(t){
 const parent=path.resolve(__dirname,'.tmp');await fs.mkdir(parent,{recursive:true});const dir=await fs.mkdtemp(path.join(parent,'productivity-'));t.after(()=>{assert.equal(path.dirname(dir),parent);return fs.rm(dir,{recursive:true,force:true});});
 const root=path.join(dir,'files');await fs.mkdir(root);
 const store=new ProductivityStore(path.join(dir,'data'));await store.authorize(root);
 const trash=async file=>fs.rename(file,path.join(dir,'trash-'+path.basename(file)));
 const tools=await createFileTools({root,backupDir:path.join(dir,'backups'),approve:async()=>true,trash,journal:store,beforeTool:name=>{if(store.policy(root,name)==='deny')throw Error('bloqueada');}});
 return {dir,root,store,tools,trash};
}
test('histórico persistente compara e restaura conteúdo sem sobrescrever edição posterior',async t=>{
 const f=await fixture(t);await fs.writeFile(path.join(f.root,'a.txt'),'antes');
 await f.tools.execute('write_file',{path:'a.txt',content:'depois'});
 const h=f.store.data.history[0];assert.equal(h.status,'applied');assert.equal(h.before,'antes');assert.equal((await f.store.historyDetail(h.id)).current,'depois');
 const restored=new ProductivityStore(path.join(f.dir,'data'));
 await restored.undo(h.id,{approve:async()=>true,trash:f.trash});assert.equal(await fs.readFile(path.join(f.root,'a.txt'),'utf8'),'antes');
 await f.tools.execute('write_file',{path:'a.txt',content:'agente'});await fs.writeFile(path.join(f.root,'a.txt'),'edição humana');
 await assert.rejects(f.store.undo(f.store.data.history.at(-1).id,{approve:async()=>true,trash:f.trash}),/mudou/);assert.equal(await fs.readFile(path.join(f.root,'a.txt'),'utf8'),'edição humana');
});
test('desfaz criação e movimento, e recusa recuperação cancelada',async t=>{
 const f=await fixture(t);
 await f.tools.execute('write_file',{path:'nova.txt',content:'x'});let h=f.store.data.history.at(-1);
 assert.deepEqual(await f.store.undo(h.id,{approve:async()=>false,trash:f.trash}),{ok:false});
 await f.store.undo(h.id,{approve:async()=>true,trash:f.trash});await assert.rejects(fs.stat(path.join(f.root,'nova.txt')),{code:'ENOENT'});
 await f.tools.execute('create_directory',{path:'pasta'});h=f.store.data.history.at(-1);await f.store.undo(h.id,{approve:async()=>true,trash:f.trash});
 await fs.writeFile(path.join(f.root,'a.txt'),'a');await f.tools.execute('move_path',{path:'a.txt',destination:'b.txt'});h=f.store.data.history.at(-1);
 await f.store.undo(h.id,{approve:async()=>true,trash:f.trash});assert.equal(await fs.readFile(path.join(f.root,'a.txt'),'utf8'),'a');
});
test('permissões são persistidas, validadas e aplicadas antes de acessar arquivos',async t=>{
 const f=await fixture(t),policy=Object.fromEntries(TOOLS.map(x=>[x,'deny']));
 f.store.setPolicy(f.root,policy);await assert.rejects(f.tools.execute('write_file',{path:'x.txt',content:'x'}),/bloqueada/);assert.equal(f.store.data.history.length,0);
 assert.throws(()=>f.store.setPolicy(f.root,{...policy,trash_path:'allow'}),/inválida/);
 assert.equal(new ProductivityStore(path.join(f.dir,'data')).policy(f.root,'read_file'),'deny');
 await assert.rejects(safePath(f.root,'../fora.txt'),/fora/);
 f.store.revoke(f.root);assert.equal(f.store.policy(f.root,'read_file'),'deny');
});
test('retomada de arquivos preserva pedido e converte execução em pausa',async t=>{
 const f=await fixture(t),id=f.store.taskStart({root:f.root,prompt:'Organizar notas',model:'qwen'});
 f.store.taskUpdate(id,{step:2,label:'Arquivo salvo'});const restarted=new ProductivityStore(path.join(f.dir,'data'));
 assert.equal(restarted.data.tasks[0].status,'paused');assert.equal(restarted.data.tasks[0].prompt,'Organizar notas');
});
test('busca integra fontes e respeita bloqueio de pasta',async t=>{
 const f=await fixture(t);await fs.writeFile(path.join(f.root,'projeto.txt'),'conteúdo que não deve ser indexado');
 const saved={'ratel-state.json':{chats:[{id:'c',title:'Conversa',msgs:[{t:'projeto especial'}]}]},'ratel-memories.json':{entries:[{chatId:'c',title:'Memória',summary:'projeto resumido'}]},'ratel-agent-studio.json':{mission:{id:'m',config:{objective:'projeto web'},opportunities:[{title:'Vaga projeto',snippet:'descrição'}],timeline:[]}}};
 let r=await f.store.search('projeto',x=>saved[x]);assert.equal(r.results.length,5);
 assert.equal((await f.store.search('indexado',x=>saved[x])).results.length,0);
 f.store.setPolicy(f.root,Object.fromEntries(TOOLS.map(x=>[x,'deny'])));r=await f.store.search('projeto',x=>saved[x]);assert.equal(r.results.some(x=>x.kind==='file'),false);
});
test('memórias corrigidas e fixadas sobrevivem ao sync; conversa privada não gera nem usa memórias',async t=>{
 const f=await fixture(t),store=new MemoryStore(path.join(f.dir,'mem.json'));
 const chats=[{id:'c',title:'Origem',msgs:[{r:'u',t:'Minha cor é azul'},{r:'a',t:'Anotado'}]}];store.sync(chats);
 const id=store.data.entries[0].id;store.update({id,summary:'Minha cor preferida agora é verde',pinned:true});store.sync(chats);
 assert.equal(store.data.entries[0].summary,'Minha cor preferida agora é verde');assert.equal(store.data.entries[0].pinned,true);
 assert.match(store.context('outra coisa','outro').text,/verde/);
 store.setChatPolicy('c',true);store.sync(chats);assert.equal(store.data.entries.length,0);assert.equal(store.context('cor','c').text,'');assert.ok(store.data.deleted.includes(id));
 store.setChatPolicy('c',false);chats[0].msgs.push({r:'u',t:'Nova lembrança'});store.sync(chats);assert.equal(store.data.entries.length,1);
});
test('atalhos podem ser criados, editados e excluídos sem duplicar',async t=>{
 const f=await fixture(t);f.store.saveShortcut({name:'Meu atalho',prompt:'Resuma',target:'chat'});const s=f.store.data.shortcuts.at(-1);
 f.store.saveShortcut({...s,prompt:'Explique'});assert.equal(f.store.data.shortcuts.filter(x=>x.id===s.id).length,1);
 assert.equal(new ProductivityStore(path.join(f.dir,'data')).data.shortcuts.at(-1).prompt,'Explique');f.store.removeShortcut(s.id);assert.equal(f.store.data.shortcuts.some(x=>x.id===s.id),false);
});
test('quadro preserva etapas entre reinícios e plano acompanha a missão',async t=>{
 const f=await fixture(t),file=path.join(f.dir,'studio.json'),studio=new AgentStudio(file);
 studio.create({objective:'Encontrar trabalho de design',skills:'design',model:'qwen3.5:4b'});
 studio.state.mission.opportunities.push({id:'o',title:'Vaga',url:'https://example.com/job',status:'new'});
 studio.mark('o','applied');const restart=new AgentStudio(file);assert.equal(restart.state.mission.opportunities[0].status,'applied');
 assert.equal(restart.snapshot().mission.plan.length,4);assert.equal(restart.snapshot().mission.plan[0].status,'paused');
});
