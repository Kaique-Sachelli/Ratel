'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { EventEmitter } = require('node:events');
const { optimizeImagePrompt, prepareImageRequest, defaultNegative } = require('../image-prompts');
const response = (data, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(data) });
const output = 'A cozy wooden cabin beside a still lake at sunset, warm amber light reflected on the water, the cabin as the clear focal point, layered mountain silhouettes in the background, harmonious natural colors, inviting atmosphere, painterly textures, digital painting.';

test('reescreve com Qwen local e preserva pedido original e parâmetros leves', async () => {
  let payload;
  const result = await optimizeImagePrompt({ prompt:'Uma cabana no lago ao pôr do sol, pintura digital.', fetchImpl:async(url,options)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat'); payload=JSON.parse(options.body);
    return response({message:{content:JSON.stringify({prompt:output,negative_prompt:'artifacts'})}});
  }});
  assert.equal(result.prompt,output); assert.ok(result.originalPrompt.startsWith('Uma cabana'));
  assert.equal(result.optimization.method,'ollama');
  assert.equal(payload.think,false); assert.equal(payload.keep_alive,0); assert.equal(payload.options.num_ctx,4096);
  assert.ok(payload.messages[0].content.includes('Do not impose photorealism'));
  assert.ok(payload.messages[0].content.includes('logos, icons, flat vectors or pixel art'));
});
test('não aceita perda de texto literal, quantidades ou LoRA',async()=>{
  for(const original of ['Uma placa com "Bom dia".','3 gatos num sofá.','Um retrato <lora:detalhes:0.8>.']){
    const result=await optimizeImagePrompt({prompt:original,fetchImpl:async()=>response({message:{content:JSON.stringify({prompt:'13 cats on a couch',negative_prompt:''})}})});
    assert.equal(result.prompt,original); assert.equal(result.optimization.method,'original');
  }
});
test('texto literal em português permanece no prompt inglês',async()=>{
  const prompt='A clean storefront sign with the exact words "Café do Kaique", 2 warm pendant lights, centered composition.';
  const result=await optimizeImagePrompt({prompt:'Placa escrita "Café do Kaique" com 2 luminárias.',fetchImpl:async()=>response({message:{content:JSON.stringify({prompt,negative_prompt:''})}})});
  assert.equal(result.prompt,prompt); assert.equal(result.optimization.method,'ollama');
});
test('não troca texugo por castor nem altera cores e estilo explícitos',async()=>{
  const original='Logotipo vetorial minimalista de um texugo, preto e dourado.';
  for(const prompt of ['Minimalist vector logo of a beaver, black and gold.','Minimalist vector logo of a badger, blue and silver.']){
    const result=await optimizeImagePrompt({prompt:original,fetchImpl:async()=>response({message:{content:JSON.stringify({prompt,negative_prompt:''})}})});
    assert.equal(result.optimization.method,'original');assert.equal(result.prompt,original);
  }
});
test('prompt negativo não combate efeitos ou marca d’água pedidos',()=>{
  assert.ok(!defaultNegative('Foto desfocada de propósito, marca d’água no canto').includes('blur'));
  assert.ok(!defaultNegative('Foto com marca d agua').includes('watermark'));
  assert.ok(defaultNegative('Uma montanha').includes('unintended blur'));
});
test('preserva prompt negativo explícito, inclusive vazio',async()=>{
  for(const negativePrompt of ['text, people','']){
    const result=await optimizeImagePrompt({prompt:'Uma cabana.',negativePrompt,fetchImpl:async()=>response({message:{content:JSON.stringify({prompt:output,negative_prompt:'other'})}})});
    assert.equal(result.negativePrompt,negativePrompt);
  }
});
test('resposta inválida ou modelo ausente usa pedido original',async()=>{
  for(const fetchImpl of [async()=>response({message:{content:'não é JSON'}}),async()=>response({error:'modelo não encontrado'},404)]){
    const result=await optimizeImagePrompt({prompt:'Uma cabana.',fetchImpl});
    assert.equal(result.prompt,'Uma cabana.'); assert.ok(result.optimization.reason.includes('preservado'));
  }
});
test('prazo encerra espera e cancelamento não vira fallback silencioso',async()=>{
  const fetchImpl=(_url,{signal})=>new Promise((_resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  });
  const timed=await optimizeImagePrompt({prompt:'Uma cabana.',timeoutMs:15,fetchImpl});
  assert.equal(timed.optimization.method,'original');
  const ctrl=new AbortController(); const running=optimizeImagePrompt({prompt:'Uma cabana.',signal:ctrl.signal,fetchImpl});
  ctrl.abort(); await assert.rejects(running,{name:'AbortError'});
});
test('libera Forge antes de aprimorar e descarrega Qwen antes de recarregar imagem',async()=>{
  const order=[];
  const result=await prepareImageRequest({prompt:'Uma cabana.',forgeCandidates:['http://127.0.0.1:7860'],
    unloadTextModels:async()=>order.push('unload-text'),fetchImpl:async(url)=>{
      const route=new URL(url).pathname; order.push(route);
      if(route.endsWith('/options'))return response({sd_model_checkpoint:'sd15.safetensors'});
      if(route.endsWith('/chat'))return response({message:{content:JSON.stringify({prompt:output,negative_prompt:''})}});
      return response({});
    }});
  assert.equal(result.optimization.method,'ollama');
  assert.deepEqual(order,['/sdapi/v1/options','/sdapi/v1/unload-checkpoint','/api/chat','unload-text','/sdapi/v1/reload-checkpoint']);
});
test('API sem descarregamento não carrega Qwen junto do Forge',async()=>{
  const routes=[];
  const result=await prepareImageRequest({prompt:'Uma cabana.',forgeCandidates:['http://forge'],fetchImpl:async url=>{
    const route=new URL(url).pathname;routes.push(route);
    return route.endsWith('/options')?response({}):response({},404);
  }});
  assert.equal(result.optimization.method,'original'); assert.ok(!routes.includes('/api/chat'));
});
test('opção desativada e pedido extenso não chamam o reescritor',async()=>{
  for(const options of [{prompt:'Uma cabana.',optimize:false},{prompt:'Detalhe '.repeat(1000)}]){
    const routes=[];
    const result=await prepareImageRequest({...options,forgeCandidates:['http://forge'],fetchImpl:async url=>{routes.push(url);return response({});}});
    assert.equal(result.prompt,options.prompt.trim());assert.equal(routes.length,1);
  }
});
test('cancelar durante reescrita libera o modelo de texto e não recarrega imagem',async()=>{
  const ctrl=new AbortController();const routes=[];let unloaded=false;
  const running=prepareImageRequest({prompt:'Uma cabana.',signal:ctrl.signal,forgeCandidates:['http://forge'],unloadTextModels:async()=>{unloaded=true;},fetchImpl:async(url,{signal})=>{
    const route=new URL(url).pathname;routes.push(route);
    if(route.endsWith('/chat')){ctrl.abort();throw signal.reason;}
    return response({});
  }});
  await assert.rejects(running,{name:'AbortError'});assert.equal(unloaded,true);assert.ok(!routes.some(r=>r.endsWith('/reload-checkpoint')));
});

test('pipeline real do processo principal envia prompt refinado ao Forge e retorna metadados',async t=>{
  const parent=path.resolve(__dirname,'.tmp');fs.mkdirSync(parent,{recursive:true});
  const root=fs.mkdtempSync(path.join(parent,'ratel-image-test-'));
  t.after(()=>{assert.equal(path.dirname(root),parent);assert.ok(path.basename(root).startsWith('ratel-image-test-'));fs.rmSync(root,{recursive:true,force:true});});
  const events=new Map();const handlers=new Map();const sent=[];let generationPayload;
  const app=Object.assign(new EventEmitter(),{getPath:()=>root,requestSingleInstanceLock:()=>false,quit:()=>{},whenReady:()=>Promise.resolve()});
  const electron={app,ipcMain:{handle:(key,fn)=>handlers.set(key,fn),on:(key,fn)=>events.set(key,fn)},BrowserWindow:{fromWebContents:()=>null},dialog:{},shell:{}};
  const mockFetch=async(url,options={})=>{
    const route=new URL(url).pathname;
    let data={};
    if(route.endsWith('/options'))data={sd_model_checkpoint:'sd15'};
    if(route.endsWith('/ps'))data={models:[]};
    if(route.endsWith('/chat'))data={message:{content:JSON.stringify({prompt:output,negative_prompt:''})}};
    if(route.endsWith('/txt2img')){generationPayload=JSON.parse(options.body);data={images:['iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhH0AAAAASUVORK5CYII='],info:JSON.stringify({seed:123,sd_model_name:'sd15'})};}
    return {...response(data),json:async()=>data};
  };
  const actualRequire=createRequire(path.join(__dirname,'../main.js'));
  const mainRequire=name=>name==='electron'?electron:name==='./image-prompts'?{prepareImageRequest:options=>prepareImageRequest({...options,fetchImpl:mockFetch})}:actualRequire(name);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../main.js'),'utf8'),{require:mainRequire,__dirname:path.resolve(__dirname,'..'),process,console,Map,Set,Buffer,URL,AbortController,AbortSignal,fetch:mockFetch,TextDecoder,setTimeout,clearTimeout,setInterval,clearInterval});
  const original='Uma cabana no lago ao pôr do sol, pintura digital.';
  await events.get('forge:txt2img')({sender:{isDestroyed:()=>false,send:(channel,data)=>sent.push({channel,data})}}, {requestId:'test-image',prompt:original});
  assert.equal(generationPayload.prompt,output);
  const done=sent.find(item=>item.channel==='forge:done')?.data;
  assert.ok(done);assert.equal(done.originalPrompt,original);assert.equal(done.optimization.method,'ollama');
  assert.equal(done.prompt,output);assert.equal(done.params.seed,123);assert.ok(fs.existsSync(done.filePath));
  assert.equal(done.params.qualityMode,'comum');assert.equal(done.params.passes,1);

  sent.length=0;
  await events.get('forge:txt2img')({sender:{isDestroyed:()=>false,send:(channel,data)=>sent.push({channel,data})}}, {requestId:'test-image-pro',prompt:original,qualityMode:'pro'});
  assert.equal(generationPayload.enable_hr,true);
  assert.equal(generationPayload.hr_scale,1.5);
  assert.equal(generationPayload.hr_second_pass_steps,14);
  assert.equal(generationPayload.hr_cfg,7.5);
  assert.deepEqual(generationPayload.hr_additional_modules,['Use same choices']);
  assert.equal(generationPayload.sampler_name,'DPM++ 2M');
  assert.equal(generationPayload.scheduler,'Karras');
  const donePro=sent.find(item=>item.channel==='forge:done')?.data;
  assert.ok(donePro);
  assert.equal(donePro.params.qualityMode,'pro');
  assert.equal(donePro.params.passes,2);
  assert.equal(donePro.params.width,768);
  assert.equal(donePro.params.height,768);
});
