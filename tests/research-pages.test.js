
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{EventEmitter}=require('node:events');
const {AgentStudio,askLocal}=require('../agent-studio');
const {ResearchBrowser,qualifyPage,publicAddress,assertPublicUrl,directoryUrl}=require('../research-pages');
const config={objective:'Encontrar projetos de sites para pequenos negócios',skills:'web design',targetResults:2,maxPages:8,maxRounds:1,maxMinutes:5};
const description='Sobre este projeto: precisamos de um site responsivo para uma loja. Requisitos: HTML e CSS, integração com catálogo e adaptação para celulares. Orçamento R$ 1500. Enviar proposta com prazo estimado. Queremos contratar um profissional para realizar o desenvolvimento e a entrega.';
const listing='https://example.com/',job='https://example.com/job/site-loja';
function fx(t,options={}){const parent=path.resolve(__dirname,'.tmp');fs.mkdirSync(parent,{recursive:true});const root=fs.mkdtempSync(path.join(parent,'ratel-research-test-'));const studio=new AgentStudio(path.join(root,'state.json'),{ask:async(_c,m)=>JSON.stringify({summary:'Veja o anúncio individual e seus requisitos.',evaluations:JSON.parse(m.at(-1).content).results.map(r=>({id:r.id,reason:'Descrição lida.'}))}),...options});t.after(()=>{studio.pause();assert.equal(path.dirname(root),parent);assert.ok(path.basename(root).startsWith('ratel-research-test-'));fs.rmSync(root,{recursive:true,force:true});});return {studio,root};}
const tick=()=>new Promise(r=>setImmediate(r));
test('identifica catálogo, anúncio individual, orçamento e anúncio encerrado',()=>{
 assert.equal(directoryUrl('https://www.freelancer.com/'),true);
 assert.equal(directoryUrl('https://example.com/job/site-loja'),false);
 assert.equal(qualifyPage({url:listing,title:'Freelancers',text:description}).kind,'directory');
 const found=qualifyPage({url:job,title:'Projeto para site de loja',text:description});assert.equal(found.kind,'opportunity');assert.equal(found.budget,'R$ 1500');assert.ok(found.evidence.includes('Requisitos'));
 assert.equal(qualifyPage({url:job,title:'Projeto',text:description+' Este projeto está encerrado.'}).kind,'closed');
 assert.equal(qualifyPage({url:job,title:'Just a moment...',text:'Verify you are human'}).kind,'blocked');
});
test('dados estruturados vencidos não viram oportunidade',()=>{
 const p={url:job,title:'Job',text:description,jobs:[JSON.stringify({'@type':'JobPosting',title:'Dev',validThrough:'2000-01-01'})]};
 assert.equal(qualifyPage(p).kind,'closed');p.jobs=[JSON.stringify({'@type':'JobPosting',title:'Dev',baseSalary:{currency:'BRL',value:{minValue:2000,maxValue:3000}}})];assert.equal(qualifyPage(p).budget,'BRL 2000 – 3000');
});
test('abre o catálogo, segue anúncio interno e não devolve plataformas como oportunidades',async t=>{
 const visited=[];let searches=0;
 const {studio}=fx(t,{search:async()=>{searches++;return [{url:listing,title:'Plataforma'}];},read:async url=>{visited.push(url);return url===listing?{url,title:'Plataforma de trabalhos',text:'Encontre profissionais',links:[{url:job,title:'Projeto de site para loja'}]}:{url,title:'Projeto para site',text:description,links:[]};}});
 studio.create({...config,targetResults:1});studio.resume();await studio.active.promise;
 assert.equal(studio.state.mission.status,'completed');assert.deepEqual(visited,[listing,job]);assert.equal(searches,1);
 assert.equal(studio.state.mission.opportunities.length,1);assert.equal(studio.state.mission.opportunities[0].url,job);assert.equal(studio.state.mission.research.sources[0].kind,'directory');
});
test('refina consultas quando só recebe catálogos e informa insuficiência',async t=>{
 let searches=0;const {studio}=fx(t,{search:async()=>{searches++;return [{url:listing,title:'Plataforma'}];},read:async url=>({url,title:'Plataforma',text:'Catálogo de profissionais',links:[]})});
 studio.create(config);studio.resume();await studio.active.promise;
 assert.ok(searches>3);assert.equal(studio.state.mission.opportunities.length,0);assert.equal(studio.state.mission.research.visited,1);assert.ok(studio.state.mission.timeline.some(e=>/Refinando/.test(e.text)));
});
test('bloqueio é registrado, não é contornado e outras fontes podem ser lidas',async t=>{
 const blocked='https://blocked.example/job/a';const {studio}=fx(t,{search:async()=>[{url:blocked,title:'Projeto A'},{url:job,title:'Projeto B'}],read:async url=>({url,title:url===blocked?'Just a moment...':'Projeto B',text:url===blocked?'Verify you are human':description,links:[]})});
 studio.create({...config,targetResults:1});studio.resume();await studio.active.promise;
 assert.equal(studio.state.mission.browserActionRequired.url,blocked);assert.equal(studio.state.mission.opportunities.length,1);assert.ok(studio.state.mission.research.sources.some(s=>s.kind==='blocked'));
});
test('pausa durante leitura retoma a mesma página sem perder o checkpoint',async t=>{
 let reject;const {studio}=fx(t,{search:async()=>[{url:job,title:'Projeto'}],read:(_url,{signal})=>new Promise((_r,j)=>{reject=j;signal.addEventListener('abort',()=>j(signal.reason),{once:true});})});
 studio.create({...config,targetResults:1});studio.resume();const first=studio.active.promise;await tick();assert.ok(reject);assert.equal(studio.state.mission.activity,'browsing');studio.pause();await first;
 studio.read=async url=>({url,title:'Projeto',text:description,links:[]});studio.resume();await studio.active.promise;
 assert.equal(studio.state.mission.research.visited,1);assert.equal(studio.state.mission.opportunities.length,1);
});
test('comando de busca no chat executa pesquisa e mantém o histórico',async t=>{
 let n=0;const {studio}=fx(t,{search:async()=>{n++;return [];},read:async()=>{throw Error('não usar');}});studio.create(config);const id=studio.state.mission.id;await studio.chat('/buscar oportunidades específicas');await studio.active.promise;assert.ok(n>0);assert.equal(studio.state.mission.id,id);assert.ok(studio.state.mission.timeline.some(e=>e.kind==='user'&&e.text.includes('/buscar')));
});
test('chat publica fragmentos visíveis e ao pausar preserva texto incompleto',async t=>{
 let resolve;const {studio}=fx(t,{ask:(_c,_m,{onChunk,signal})=>{onChunk('Texto parcial');return new Promise((r,j)=>{resolve=r;signal.addEventListener('abort',()=>j(signal.reason),{once:true});});}});
 studio.create(config);const response=studio.chat('Redija uma proposta.');await tick();assert.equal(studio.state.mission.responsePreview.text,'Texto parcial');assert.equal(studio.state.mission.progress.stage,'chatting');studio.pause();await response;assert.equal(studio.state.mission.responsePreview,undefined);assert.ok(studio.state.mission.timeline.some(e=>e.text.includes('Texto parcial')&&e.text.includes('interrompida')));
});
test('streaming do Ollama entrega somente texto e descarta thinking',async()=>{
 const chunks=[];const output=await askLocal({model:'qwen',host:'http://127.0.0.1:11434'},[],{onChunk:x=>chunks.push(x),fetchImpl:async url=>url.endsWith('/show')?new Response('{}'):new Response('{"message":{"thinking":"privado"}}\n{"message":{"content":"Olá "}}\n{"message":{"content":"mundo"},"done":true}\n')});
 assert.equal(output,'Olá mundo');assert.deepEqual(chunks,['Olá ','mundo']);
});
test('navegador isolado só executa scripts fixos de leitura e rolagem',async()=>{
 let options,scripts=[],methodHandler;const wc=Object.assign(new EventEmitter(),{session:Object.assign(new EventEmitter(),{setPermissionRequestHandler:()=>{},setPermissionCheckHandler:()=>{},webRequest:{onBeforeRequest:f=>methodHandler=f}}),setWindowOpenHandler:()=>{},getURL:()=>job,loadURL:async()=>{},stop:()=>{},executeJavaScript:async script=>{scripts.push(script);return script.startsWith('window.scrollBy')?null:{url:job,title:'Projeto',text:description,links:[]};}});
 class W extends EventEmitter{constructor(o){super();options=o;this.webContents=wc;}isDestroyed(){return false;}show(){}focus(){}setTitle(){}}
 const browser=new ResearchBrowser({BrowserWindow:W,validate:async x=>x});const page=await browser.read(job);assert.equal(page.url,job);assert.equal(options.webPreferences.nodeIntegration,false);assert.equal(options.webPreferences.sandbox,true);assert.equal(scripts.length,3);assert.ok(scripts[1].startsWith('window.scrollBy'));
 let post;browser.reading=true;methodHandler({url:job,method:'POST'},r=>{post=r;});assert.equal(post.cancel,true);
});
test('endereços de rede privados e DNS misto são rejeitados',async()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','192.168.1.1','172.16.0.1','::1','fe80::1'])assert.equal(publicAddress(ip),false);
 assert.equal(publicAddress('8.8.8.8'),true);await assert.rejects(assertPublicUrl('https://example.com',async()=>[{address:'8.8.8.8'},{address:'127.0.0.1'}]),/privados/);
});
