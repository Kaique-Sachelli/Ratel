'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {EventEmitter} = require('node:events');
const {AgentStudio,registerAgentStudio,parseSearchHtml,searchWeb,askLocal,configOf,publicUrl} = require('../agent-studio');
const config={objective:'Encontrar projetos de criação de sites para pequenos negócios',model:'qwen3.5:4b',maxRounds:1,maxMinutes:5};
const result={title:'Projeto exemplo',url:'https://example.com/projeto',snippet:'Uma descrição pública de teste.'};
const analysis=(_config,messages)=>{
  const data=JSON.parse(messages.at(-1).content);
  return Promise.resolve(JSON.stringify({summary:'Confira os requisitos na fonte antes de preparar a proposta.',evaluations:(data.results||[]).map(r=>({id:r.id,reason:'Comparar com suas habilidades.'}))}));
};
function fixture(t, options={}) {
  const parent=path.resolve(__dirname,'.tmp');fs.mkdirSync(parent,{recursive:true});
  const root=fs.mkdtempSync(path.join(parent,'ratel-studio-test-'));
  const file=path.join(root,'studio.json');
  const studio=new AgentStudio(file,{search:async()=>[result],ask:analysis,...options});
  t.after(()=>{studio.pause();assert.equal(path.dirname(root),parent);assert.ok(path.basename(root).startsWith('ratel-studio-test-'));fs.rmSync(root,{recursive:true,force:true});});
  return {studio,file,root};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('parser preserva fontes, decodifica entidades e bloqueia URLs locais e scripts',()=>{
  const feed='<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa%3Fa%3D1%26b%3D2&amp;rut=123">Design &amp; Web</a><a class="result__snippet"><b>Descrição</b> real</a><a href="http://127.0.0.1/a" class="result__a">Interno</a><a class="result__a" href="javascript:alert(1)">Script</a>';
  const parsed=parseSearchHtml(feed);assert.equal(parsed.length,1);assert.equal(parsed[0].title,'Design & Web');assert.equal(parsed[0].snippet,'Descrição real');assert.ok(parsed[0].url.includes('&b=2'));
  for(const url of ['file:///C:/a','http://localhost/a','http://192.168.0.1','http://foo.local','https://user:pass@example.com'])assert.equal(publicUrl(url),null);
  assert.throws(()=>parseSearchHtml('<html>bloqueio</html>'));
  assert.throws(()=>parseSearchHtml('<form id="challenge-form">captcha</form>'));
  assert.deepEqual(parseSearchHtml('<div class="no-results">No results</div>'),[]);
});
test('busca usa endpoint fixo, prazo e não segue redirecionamentos',async()=>{
  let sent;
  const values=await searchWeb('sites freelance',{fetchImpl:async(url,options)=>{sent={url,options};return new Response('<a href="https://example.com" class="result__a">Fonte</a>');}});
  assert.equal(new URL(sent.url).origin,'https://html.duckduckgo.com');assert.equal(new URL(sent.url).searchParams.get('q'),'sites freelance');
  assert.equal(sent.options.redirect,'error');assert.ok(sent.options.signal);assert.equal(values.length,1);
});
test('conclui rodadas, elimina links duplicados e salva análise e exportação',async t=>{
  const {studio,file}=fixture(t);studio.create(config);studio.resume();const running=studio.active.promise;await running;
  const m=studio.state.mission;assert.equal(m.status,'completed');assert.equal(m.rounds,1);assert.equal(m.opportunities.length,1);
  assert.ok(m.opportunities[0].assessment.includes('habilidades'));assert.ok(m.timeline.some(e=>e.kind==='assistant'&&e.text.includes('requisitos')));
  studio.mark(m.opportunities[0].id,'saved');assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).mission.opportunities[0].status,'saved');
  assert.ok(studio.exportMarkdown().includes(result.url));
});
test('pausa interrompe a requisição; resposta atrasada não altera checkpoint',async t=>{
  let resolveSearch,signal;
  const {studio}=fixture(t,{search:(_query,options)=>{signal=options.signal;return new Promise(resolve=>{resolveSearch=resolve;});}});
  studio.create(config);studio.resume();const running=studio.active.promise;
  studio.pause();assert.equal(signal.aborted,true);resolveSearch([result]);await running;
  assert.equal(studio.state.mission.status,'paused');assert.equal(studio.state.mission.nextQuery,0);assert.equal(studio.state.mission.opportunities.length,0);
});
test('retoma da próxima consulta salva depois de reiniciar sem pesquisar sozinha',async t=>{
  let calls=0;
  const {studio,file}=fixture(t,{search:async(_query,{signal})=>{
    if(++calls===2)return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    return [result];
  }});
  studio.create(config);studio.resume();const first=studio.active.promise;await tick();assert.equal(studio.state.mission.nextQuery,1);
  studio.pause();await first;
  let resumedCalls=0;const reopened=new AgentStudio(file,{search:async()=>{resumedCalls++;return [result];},ask:analysis});
  assert.equal(reopened.state.mission.status,'paused');assert.equal(resumedCalls,0);assert.equal(reopened.state.mission.opportunities.length,1);
  reopened.resume();await reopened.active.promise;assert.equal(resumedCalls,reopened.state.mission.queries.length-1);assert.equal(reopened.state.mission.status,'completed');
});
test('queda abrupta recupera estado running como pausado e mantém mensagens',t=>{
  const {studio,file}=fixture(t);studio.create(config);studio.state.mission.status='running';studio.log('Mensagem preservada','user');studio.persist();
  const reopened=new AgentStudio(file);assert.equal(reopened.active,null);assert.equal(reopened.state.mission.status,'paused');assert.ok(reopened.state.mission.timeline.some(e=>e.text==='Mensagem preservada'));
});
test('pausa durante análise preserva fontes e retoma análise sem repetir buscas',async t=>{
  let rejectAnalysis;
  const {studio,file}=fixture(t,{ask:(_config,_messages,{signal})=>new Promise((_resolve,reject)=>{rejectAnalysis=reject;signal.addEventListener('abort',()=>reject(signal.reason),{once:true});})});
  studio.create(config);studio.resume();const running=studio.active.promise;await tick();assert.ok(rejectAnalysis);assert.equal(studio.state.mission.phase,'analyze');studio.pause();await running;
  let searches=0;const reopened=new AgentStudio(file,{search:async()=>{searches++;return [];},ask:analysis});reopened.resume();await reopened.active.promise;
  assert.equal(searches,0);assert.equal(reopened.state.mission.status,'completed');
});
test('espera entre rodadas pode ser pausada e não recomeça ao abrir o Ratel',async t=>{
  let clock=1000000;const {studio,file}=fixture(t,{now:()=>clock});studio.create({...config,maxRounds:2,intervalMinutes:5});studio.resume();await studio.active.promise;
  assert.equal(studio.state.mission.status,'waiting');assert.ok(studio.timer);studio.pause();assert.equal(studio.timer,null);
  const reopened=new AgentStudio(file,{now:()=>clock,search:async()=>[result],ask:analysis});assert.equal(reopened.state.mission.status,'paused');assert.equal(reopened.timer,null);
  clock+=6*60000;reopened.resume();await reopened.active.promise;assert.equal(reopened.state.mission.rounds,2);assert.equal(reopened.state.mission.status,'completed');
});
test('conversar pausa pesquisa, registra mensagem e não retoma a busca automaticamente',async t=>{
  const {studio}=fixture(t,{search:(_query,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true})),ask:async()=> 'Um rascunho para você revisar.'});
  studio.create(config);studio.resume();const first=studio.active.promise;await studio.chat('Prepare uma proposta.');await first;
  assert.equal(studio.state.mission.status,'paused');assert.equal(studio.state.mission.nextQuery,0);assert.ok(studio.state.mission.timeline.some(e=>e.text==='Prepare uma proposta.'));assert.ok(studio.state.mission.timeline.some(e=>e.text.includes('rascunho')));
});
test('limite ativo pausa e registro de despesa respeita teto sem transações',async t=>{
  let clock=0;
  const {studio}=fixture(t,{now:()=>clock,search:(_query,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))});
  studio.create({...config,budgetLimit:10});studio.resume();const first=studio.active.promise;clock=6000;
  studio.ledger({type:'expense',value:10,note:'Serviço pago por mim'});await first;
  assert.equal(studio.state.mission.status,'paused');assert.equal(studio.state.mission.activeMs,6000);assert.throws(()=>studio.resume(),/Teto de despesas/);
  studio.ledger({type:'income',value:20,note:'Venda realizada por mim'});assert.throws(()=>studio.resume(),/Teto de despesas/,'receita não aumenta limite autorizado');
  studio.ledger({voidId:studio.state.mission.ledger[0].id});assert.equal(studio.budgetReached(),false);assert.equal(studio.state.mission.ledger[0].voided,true);
  studio.state.mission.activeMs=5*60000;assert.throws(()=>studio.resume(),/limite de tempo/);
});
test('arquiva missões e permite reabrir histórico sem perder conversa',t=>{
  const {studio}=fixture(t);studio.create(config);studio.log('Primeira conversa','user');const original=studio.state.mission.id;studio.create({...config,objective:'Encontrar projetos de edição de vídeo'});
  assert.equal(studio.state.archive.length,1);studio.select(original);assert.ok(studio.state.mission.timeline.some(e=>e.text==='Primeira conversa'));assert.equal(studio.state.archive.length,1);
});
test('Ollama local rejeita modelos remotos e limita contexto de análise',async()=>{
  assert.throws(()=>configOf({...config,model:'modelo:cloud'}));assert.throws(()=>configOf({...config,host:'https://remote.example.com'}));
  let calls=0;
  await assert.rejects(askLocal(configOf(config),[],{fetchImpl:async()=>{calls++;return new Response(JSON.stringify({remote_model:'remoto'}));}}),/nuvem/);assert.equal(calls,1);
  let payload;
  const answer=await askLocal(configOf(config),[{role:'user',content:'Teste'}],{fetchImpl:async(url,options)=>{
    if(url.endsWith('/show'))return new Response('{}');payload=JSON.parse(options.body);return new Response(JSON.stringify({message:{content:'Resposta local'}}));
  }});
  assert.equal(answer,'Resposta local');assert.equal(payload.think,false);assert.equal(payload.options.num_ctx,4096);assert.equal(payload.options.num_predict,700);
});
test('IPC bloqueia execução fora do Dark e pausa ao suspender ou fechar',async t=>{
  const f=fixture(t),handlers=new Map();const app=Object.assign(new EventEmitter(),{getPath:()=>f.root,whenReady:()=>Promise.resolve()});const powerMonitor=new EventEmitter();
  let advanced=false;
  registerAgentStudio({app,powerMonitor,ipcMain:{handle:(key,fn)=>handlers.set(key,fn)},BrowserWindow:{fromWebContents:()=>({ratelAdvancedMode:advanced}),getAllWindows:()=>[]},dialog:{}});
  const event={sender:{}};assert.ok((await handlers.get('studio:create')(event,config)).error.includes('Modo Dark'));
  advanced=true;const saved=await handlers.get('studio:create')(event,config);assert.ok(saved.mission);
  assert.equal((await handlers.get('studio:load')(event)).mission.status,'ready');await tick();powerMonitor.emit('suspend');app.emit('before-quit');
});
test('arquivo inválido é preservado',t=>{
  const {file}=fixture(t);fs.writeFileSync(file,'inválido');assert.throws(()=>new AgentStudio(file));assert.equal(fs.readFileSync(file,'utf8'),'inválido');
});
