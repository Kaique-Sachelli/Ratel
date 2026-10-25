'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {shape,frames,create,duration}=require('../mode-corruption');
const geometry={width:1140,height:780,x:140,y:280};
function fixture({reduced=false,fail=false}={}){
 const listeners=new Map(),nodes=[],animations=[],timers=new Map();let commitCount=0,finishCount=0,resolveTransition;
 function element(){return {dataset:{},attrs:{},isConnected:true,inert:false,setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},remove(){this.removed=true;},focus(){this.focused=true;}};}
 const root=element(),app=element(),focus=element(),body={append:n=>nodes.push(n)};
 root.animate=(keyframes,options)=>{let resolve;const finished=new Promise(r=>resolve=r);const animation={finished,keyframes,options,finish:()=>resolve(),cancel:()=>resolve()};animations.push(animation);return animation;};
 const doc={documentElement:root,activeElement:focus,hidden:false,body,getElementById:id=>id==='app'?app:null,createElement:()=>element(),addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
 doc.startViewTransition=fn=>{const updateCallbackDone=Promise.resolve().then(()=>{fn();commitCount++;});const ready=fail?updateCallbackDone.then(()=>{throw Error('hidden');}):updateCallbackDone;return {updateCallbackDone,ready,finished:new Promise(r=>resolveTransition=r),skipTransition:()=>resolveTransition()};};
 const win={document:doc,innerWidth:1140,innerHeight:780,CSS:{supports:()=>true},matchMedia:()=>({matches:reduced}),setTimeout:fn=>{const id=timers.size+1;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id)};
 const controller=create(win);
 return {controller,root,app,nodes,animations,listeners,timers,focus,doc,run:toDark=>controller.run({toDark,commit:()=>{},onFinish:()=>finishCount++}),counts:()=>({commitCount,finishCount})};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('duração é dez segundos e a volta usa o mesmo campo em sentido inverso',()=>{
 assert.equal(duration,10000);const enteringOld=frames(geometry,true,true),enteringNew=frames(geometry,true,false),leavingOld=frames(geometry,false,true),leavingNew=frames(geometry,false,false);
 assert.equal(enteringOld.length,61);
 for(let i=0;i<=60;i++){assert.equal(enteringOld[i].clipPath,leavingNew[60-i].clipPath);assert.equal(enteringNew[i].clipPath,leavingOld[60-i].clipPath);}
});
test('o contorno é estável, irregular e não produz NaN nos extremos',()=>{
 for(const p of [0,.01,.2,.5,.9,1]){const d=shape(1140,780,140,280,p);assert.ok(d.startsWith('M'));assert.ok(!/NaN|Infinity|undefined/.test(d));assert.equal(d,shape(1140,780,140,280,p));}
 assert.equal(shape(1140,780,140,280,-1),shape(1140,780,140,280,0));
});
test('captura uma vez, mantém a interface inerte por toda a animação e restaura foco',async()=>{
 const f=fixture(),pending=f.run(true);await tick();assert.equal(f.controller.active,true);assert.equal(f.app.inert,true);assert.equal(f.root.dataset.modeCorrupting,'enter');assert.equal(f.animations.length,2);
 assert.ok(f.animations.every(a=>a.options.duration===10000));assert.equal(f.counts().finishCount,0);
 for(const a of f.animations)a.finish();await pending;
 assert.equal(f.controller.active,false);assert.equal(f.app.inert,false);assert.equal(f.root.dataset.modeCorrupting,undefined);assert.equal(f.focus.focused,true);assert.equal(f.counts().commitCount,1);assert.equal(f.counts().finishCount,1);assert.equal(f.timers.size,0);
});
test('Escape conclui sem alternar duas vezes e remove todos os controles temporários',async()=>{
 const f=fixture(),pending=f.run(false);await tick();let prevented=false;
 f.listeners.get('keydown')({key:'Escape',preventDefault:()=>prevented=true,stopImmediatePropagation:()=>{}});
 await pending;assert.equal(prevented,true);assert.equal(f.counts().commitCount,1);assert.equal(f.controller.active,false);assert.equal(f.listeners.size,0);assert.ok(f.nodes.every(n=>n.removed));
});
test('cliques repetidos durante a transição não disparam uma segunda troca',async()=>{
 const f=fixture(),pending=f.run(true);await tick();assert.equal(await f.run(false),false);f.controller.skip();await pending;assert.equal(f.counts().commitCount,1);
});
test('perda de visibilidade e falha do compositor não deixam a interface bloqueada',async()=>{
 const f=fixture(),pending=f.run(true);await tick();f.doc.hidden=true;f.listeners.get('visibilitychange')();await pending;assert.equal(f.app.inert,false);assert.equal(f.controller.active,false);
 const broken=fixture({fail:true});await broken.run(true);assert.equal(broken.controller.active,false);assert.equal(broken.counts().commitCount,1);
});
test('preferência de movimento reduzido troca imediatamente sem criar animações',async()=>{
 const f=fixture({reduced:true});await f.run(true);assert.equal(f.animations.length,0);assert.equal(f.controller.active,false);assert.equal(f.counts().finishCount,1);
});
