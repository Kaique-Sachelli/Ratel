'use strict';
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {randomUUID,createHash} = require('node:crypto');
const {execFile} = require('node:child_process');
const TOOLS = ['list_directory','read_file','write_file','create_directory','move_path','trash_path'];
const DEFAULT_SHORTCUTS = [
 {id:'organizar',name:'Organizar arquivos',prompt:'Analise a pasta autorizada e proponha uma organização por tipo e assunto. Mostre o plano antes de alterar arquivos.',target:'files'},
 {id:'projeto',name:'Resumir meu projeto',prompt:'Leia os arquivos principais da pasta autorizada e resuma objetivo, estrutura, como executar e próximos passos. Não altere arquivos.',target:'files'},
 {id:'oportunidades',name:'Encontrar oportunidades',prompt:'Buscar oportunidades específicas compatíveis com minhas habilidades. Verificar a fonte, requisitos e remuneração quando publicada.',target:'studio'}
];
function atomic(file,data) {
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const temp=file+'.'+randomUUID()+'.tmp';
 try {fs.writeFileSync(temp,JSON.stringify(data,null,2),{flag:'wx'});fs.renameSync(temp,file);}
 finally {if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
const norm = x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
async function safePath(root,input,allowRoot=false) {
 if((await fsp.lstat(root)).isSymbolicLink())throw Error('Links e junções não são permitidos.');
 const base=await fsp.realpath(root), target=path.resolve(base,input);
 const rel=path.relative(base,target);
 if ((!rel&&!allowRoot)||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||rel.includes(':')) throw Error('Caminho fora da pasta autorizada.');
 let part=base;
 for(const segment of rel.split(path.sep).filter(Boolean)){
  part=path.join(part,segment);
  try {if((await fsp.lstat(part)).isSymbolicLink())throw Error('Links e junções não são permitidos.');}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 return target;
}
async function fingerprint(target) {
 const hash=createHash('sha256');let count=0;
 async function walk(file,relative){
  if(++count>3000)throw Error('Pasta grande demais para recuperação automática (limite de 3.000 itens).');
  const st=await fsp.lstat(file);
  if(st.isSymbolicLink())throw Error('Links e junções impedem recuperação automática.');
  hash.update(relative+'\0'+(st.isDirectory()?'d':'f')+'\0'+st.size+'\0'+st.mtimeMs);
  if(st.isDirectory())for(const name of (await fsp.readdir(file)).sort())await walk(path.join(file,name),path.join(relative,name));
  else {if(st.size>10*1024*1024)throw Error('Arquivo grande demais para comparação automática.');hash.update(await fsp.readFile(file));}
 }
 await walk(target,'');return hash.digest('hex');
}
class ProductivityStore {
 constructor(dir){
  this.dir=dir;this.file=path.join(dir,'ratel-tools.json');this.listeners=new Set();this.undoBusy=false;
  this.data=fs.existsSync(this.file)?JSON.parse(fs.readFileSync(this.file,'utf8')):{version:1,roots:[],history:[],tasks:[],shortcuts:DEFAULT_SHORTCUTS,launchEnabled:true};
  if(this.data.version!==1||!Array.isArray(this.data.history)||!Array.isArray(this.data.roots))throw Error('Dados das ferramentas inválidos; arquivo preservado.');
  for(const t of this.data.tasks)if(['running','waiting'].includes(t.status)){t.status='paused';t.label='Interrompida ao fechar. Revise as alterações antes de continuar.';}
  for(const h of this.data.history)if(h.status==='pending')h.status='interrupted';
 }
 persist(){atomic(this.file,this.data);for(const fn of this.listeners)fn(this.snapshot());}
 snapshot(){return JSON.parse(JSON.stringify(this.data));}
 async authorize(root){
  root=await fsp.realpath(root);
  if(!this.data.roots.some(r=>r.path===root)){this.data.roots.push({path:root,tools:Object.fromEntries(TOOLS.map(t=>[t,['list_directory','read_file'].includes(t)?'allow':'ask']))});this.persist();}
  return root;
 }
 policy(root,tool){return this.data.roots.find(r=>r.path===root)?.tools?.[tool]||'deny';}
 setPolicy(root,values){
  const item=this.data.roots.find(r=>r.path===root);if(!item)throw Error('Escolha a pasta pelo seletor do Ratel primeiro.');
  for(const t of TOOLS){const mode=values[t];if(!['allow','ask','deny'].includes(mode)||(['list_directory','read_file'].includes(t)&&mode==='ask')||(t==='trash_path'&&mode==='allow'))throw Error('Permissão inválida.');}
  item.tools=Object.fromEntries(TOOLS.map(t=>[t,values[t]]));this.persist();return this.snapshot();
 }
 revoke(root){this.data.roots=this.data.roots.filter(r=>r.path!==root);this.persist();return this.snapshot();}
 begin(change){
  const h={id:randomUUID(),time:new Date().toISOString(),status:'pending',taskId:this.data.tasks.find(t=>t.root===change.root&&['running','waiting'].includes(t.status))?.id,...change};
  this.data.history.push(h);this.persist();return h.id;
 }
 async complete(id,result){
  const h=this.data.history.find(x=>x.id===id);if(!h)return;
  h.status='applied';h.backup=result.backup||null;
  try{if(h.operation!=='trash_path')h.fingerprint=await fingerprint(h.destination||h.path);}
  catch(e){h.undoUnavailable=e.message;}
  h.finishedAt=new Date().toISOString();this.persist();
 }
 taskStart({root,prompt,model}){
  const task={id:randomUUID(),root,prompt:String(prompt||'').slice(0,6000),model,status:'running',step:0,label:'Verificando o modelo local',startedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),events:[]};
  this.data.tasks.push(task);if(this.data.tasks.length>150)this.data.tasks.splice(0,this.data.tasks.length-150);
  this.persist();return task.id;
 }
 taskUpdate(id,change){
  const t=this.data.tasks.find(x=>x.id===id);if(!t)return;
  Object.assign(t,change,{updatedAt:new Date().toISOString()});
  if(['error','paused','completed'].includes(change.status))for(const h of this.data.history)if(h.taskId===id&&h.status==='pending')h.status='interrupted';
  if(change.label){t.events.push({time:t.updatedAt,text:change.label});t.events=t.events.slice(-80);}
  this.persist();
 }
 saveShortcut(input){
  if(!input||typeof input.name!=='string'||!input.name.trim()||typeof input.prompt!=='string'||!input.prompt.trim()||!['chat','files','studio'].includes(input.target))throw Error('Informe nome, instruções e destino do atalho.');
  let entry=this.data.shortcuts.find(x=>x.id===input.id);
  if(!entry){if(this.data.shortcuts.length>=50)throw Error('Limite de 50 atalhos.');entry={id:randomUUID()};this.data.shortcuts.push(entry);}
  Object.assign(entry,{name:input.name.trim().slice(0,80),prompt:input.prompt.trim().slice(0,6000),target:input.target});this.persist();return this.snapshot();
 }
 removeShortcut(id){this.data.shortcuts=this.data.shortcuts.filter(s=>s.id!==id);this.persist();return this.snapshot();}
 async historyDetail(id){
  const h=this.data.history.find(x=>x.id===id);if(!h)throw Error('Alteração não encontrada.');
  if(this.policy(h.root,'read_file')==='deny')return {...h,current:undefined};
  const file=await safePath(h.root,h.destination||h.path);
  let current=null;
  try{const st=await fsp.stat(file);if(h.operation==='write_file'&&st.isFile()&&st.size<=128*1024)current=await fsp.readFile(file,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}
  return {...h,current};
 }
 async undo(id,{approve,trash}){
  if(this.undoBusy)throw Error('Aguarde a recuperação em andamento.');
  if(this.data.tasks.some(t=>['running','waiting'].includes(t.status)))throw Error('Cancele a tarefa de arquivos antes de recuperar uma versão.');
  this.undoBusy=true;
  try{
   const h=this.data.history.find(x=>x.id===id);
   if(!h||h.status!=='applied')throw Error('Esta alteração não está disponível para desfazer.');
   if(h.operation==='trash_path')throw Error('Restaure este item pela Lixeira do Windows.');
   if(h.undoUnavailable||!h.fingerprint)throw Error(h.undoUnavailable||'Comparação indisponível; revise o arquivo manualmente.');
   const target=await safePath(h.root,h.destination||h.path);
   const original=await safePath(h.root,h.path);
   const unchanged=async()=>{if(await fingerprint(target)!==h.fingerprint)throw Error('O item mudou depois da ação do agente. Recuperação bloqueada para preservar suas edições.');};
   await unchanged();
   if(!await approve({operation:'Recuperar estado anterior do item',path:target,before:h.after??null,after:h.before??null}))return {ok:false};
   await safePath(h.root,h.destination||h.path);await safePath(h.root,h.path);await unchanged();
   if(h.operation==='write_file'){
    if(h.before===null)await trash(target);
    else {
     const {createFileTools}=require('./file-tools');
     const tools=await createFileTools({root:h.root,backupDir:path.join(this.dir,'file-agent-backups'),approve:async()=>true});
     await tools.execute('write_file',{path:h.path,content:h.before});
    }
   } else if(h.operation==='move_path'){
    if(fs.existsSync(original))throw Error('O caminho original está ocupado; nenhum item foi sobrescrito.');
    await fsp.rename(target,original);
   } else if(h.operation==='create_directory'){await fsp.rmdir(target);}
   else throw Error('Operação sem recuperação automática.');
   h.status='undone';h.undoneAt=new Date().toISOString();this.persist();return {ok:true};
  }finally{this.undoBusy=false;}
 }
 async search(query,readSaved){
  const q=norm(query).trim();if(q.length<2)return {results:[],limited:false};
  const results=[];const add=(kind,title,body,extra={})=>{if(results.length<150&&norm(title+' '+body).includes(q))results.push({kind,title,excerpt:String(body||'').slice(0,280),...extra});};
  const state=readSaved('ratel-state.json')||{},mem=readSaved('ratel-memories.json')||{},studio=readSaved('ratel-agent-studio.json')||{};
  for(const c of state.chats||[]){const matched=(c.msgs||[]).find(m=>norm(m.t).includes(q));add('chat',c.title,matched?.t||'',{chatId:c.id});}
  for(const m of mem.entries||[])add('memory',m.title,m.summary,{chatId:m.chatId});
  for(const m of [studio.mission,...studio.archive||[]].filter(Boolean)){
   add('mission',m.config.objective,m.lastError||'',{missionId:m.id});
   for(const o of m.opportunities||[])add('opportunity',o.title,[o.snippet,o.assessment,o.verification?.budget].filter(Boolean).join(' '),{missionId:m.id,url:o.url});
   for(const e of (m.timeline||[]).slice(-100))add('activity',m.config.objective,e.text,{missionId:m.id});
  }
  let inspected=0,limited=false;
  for(const root of this.data.roots){
   if(this.policy(root.path,'list_directory')==='deny')continue;
   const queue=[{relative:'.',depth:0}];
   while(queue.length&&inspected<2000&&results.length<150){
    const {relative,depth}=queue.shift();
    try{
     const dir=await safePath(root.path,relative,true);
     for(const item of await fsp.readdir(dir,{withFileTypes:true})){
      if(++inspected>2000){limited=true;break;}
      if(item.isSymbolicLink()||['node_modules','.git','.cache'].includes(item.name))continue;
      const rel=path.join(relative,item.name);add('file',item.name,rel,{root:root.path,path:rel});
      if(item.isDirectory()&&depth<4)queue.push({relative:rel,depth:depth+1});
      else if(item.isDirectory())limited=true;
     }
    }catch(_){}
   }
   if(queue.length)limited=true;
  }
  return {results,limited:limited||results.length===150};
 }
}
function registerProductivity({app,ipcMain,BrowserWindow,dialog,shell}){
 let store;const get=()=>store||(store=new ProductivityStore(app.getPath('userData')));
 const confirm=async(event,change)=>{
  const preview=x=>String(x??'(não existia)').slice(0,5000);
  const response=await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender),{type:'question',title:'Ratel · Revisar alteração',message:change.operation,detail:[change.path,change.destination?'Destino: '+change.destination:'',change.before!==undefined?'ANTES:\n'+preview(change.before):'',change.after!==undefined?'DEPOIS:\n'+preview(change.after):''].filter(Boolean).join('\n\n'),buttons:['Cancelar','Confirmar'],defaultId:0,cancelId:0});
  return response.response===1;
 };
 const handle=(channel,fn)=>ipcMain.handle(channel,async(event,payload)=>{try{return await fn(event,payload);}catch(e){return {error:e.message};}});
 handle('productivity:load',()=>get().snapshot());
 handle('productivity:policy',(_e,p)=>get().setPolicy(p.root,p.tools));
 handle('productivity:revoke',(_e,p)=>get().revoke(p));
 handle('productivity:launch',(_e,p)=>{get().data.launchEnabled=!!p;get().persist();return get().snapshot();});
 handle('productivity:shortcut-save',(_e,p)=>get().saveShortcut(p));
 handle('productivity:shortcut-delete',(_e,p)=>get().removeShortcut(p));
 handle('productivity:history',(_e,p)=>get().historyDetail(p));
 handle('productivity:undo',(e,p)=>get().undo(p,{approve:c=>confirm(e,c),trash:f=>shell.trashItem(f)}));
 const readSaved=name=>{const file=path.join(app.getPath('userData'),name);return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;};
 handle('productivity:search',(_e,p)=>get().search(String(p||'').slice(0,250),readSaved));
 handle('productivity:reveal',async(_e,p)=>{const root=get().data.roots.find(r=>r.path===p?.root);if(!root||get().policy(root.path,'list_directory')==='deny')throw Error('Pasta não autorizada.');const file=await safePath(root.path,p.path,true);await fsp.stat(file);shell.showItemInFolder(file);return {ok:true};});
 handle('productivity:diagnostics',async()=>{
  const gpu=await new Promise(resolve=>execFile('nvidia-smi',['--query-gpu=name,memory.used,memory.total,utilization.gpu','--format=csv,noheader,nounits'],{windowsHide:true,timeout:4000},(err,out)=>resolve(err?{available:false}: {available:true,devices:out.trim().split(/\r?\n/).map(line=>{const [name,used,total,util]=line.split(',').map(x=>x.trim());return {name,usedMB:Number(used),totalMB:Number(total),utilization:Number(util)};})})));
  const recent=get().data.tasks.filter(t=>t.status==='error').slice(-5).map(t=>({time:t.updatedAt,message:t.label}));
  const mission=readSaved('ratel-agent-studio.json')?.mission;if(mission?.lastError)recent.push({time:mission.updatedAt,message:mission.lastError});
  return {totalRAM:os.totalmem(),freeRAM:os.freemem(),processRAM:process.memoryUsage().rss,appMemory:await app.getAppMetrics?.(),gpu,errors:recent,dataPath:app.getPath('userData'),measuredAt:new Date().toISOString()};
 });
 let wired=false;const wire=()=>{if(wired)return;wired=true;get().listeners.add(data=>{for(const win of BrowserWindow.getAllWindows())if(!win.isDestroyed())win.webContents.send('productivity:changed',data);});};
 app.whenReady().then(wire);
 return {get,confirm};
}
module.exports={ProductivityStore,registerProductivity,safePath,fingerprint,TOOLS};
