(() => {
 'use strict';
 const api=window.ratelDesktop, $p=id=>document.getElementById(id);
 const labels={tasks:'Tarefas',history:'Alterações',permissions:'Permissões',search:'Busca geral',diagnostics:'Diagnóstico',shortcuts:'Atalhos'};
 const names={list_directory:'Listar pastas',read_file:'Ler arquivos',write_file:'Criar e editar texto',create_directory:'Criar pastas',move_path:'Mover e renomear',trash_path:'Enviar à Lixeira'};
 const states={running:'Trabalhando',waiting:'Aguardando você',paused:'Pausado',error:'Precisa de atenção',completed:'Encerrado',applied:'Aplicada',undone:'Desfeita',pending:'Em execução',interrupted:'Interrompida'};
 let data={tasks:[],history:[],roots:[],shortcuts:[]},tab='tasks',searchSeq=0,lastFocus,diagnosticsSeq=0;
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const notice=message=>{const feedback=document.getElementById('rt-feedback');if(feedback){feedback.textContent=message;feedback.hidden=false;}window.RatelNotifications?.show({message});};
 const button=(text,action)=>{const b=node('button',text,'ghost');b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await action();}catch(e){notice(e.message);}finally{b.disabled=false;}});return b;};
 async function call(name,...args){if(!api?.[name])throw Error('Reinicie o Ratel para carregar estas ferramentas.');const r=await api[name](...args);if(r?.error)throw Error(r.error);return r;}
 function receive(value){data=value;drawBadge();if(!$p('rt-tools').hidden&&['tasks','history'].includes(tab))render();}
 const dialog=node('dialog',undefined,'rt-tools');dialog.id='rt-tools';dialog.hidden=true;dialog.setAttribute('aria-labelledby','rt-heading');
 dialog.innerHTML='<header class="rt-header"><div><span class="rt-eyebrow">SEU ESPAÇO DE TRABALHO</span><h2 id="rt-heading">Ferramentas do Ratel</h2></div><button type="button" class="ghost" id="rt-close" aria-label="Fechar ferramentas">×</button></header><nav class="rt-tabs" aria-label="Seções das ferramentas"></nav><p id="rt-feedback" class="rt-feedback" role="status" hidden></p><div id="rt-content" class="rt-content"></div>';
 document.body.append(dialog);
 const nav=dialog.querySelector('nav');
 for(const [id,label] of Object.entries(labels))nav.append(button(label,()=>{tab=id;render();}));
 function close(){dialog.close();dialog.hidden=true;lastFocus?.focus?.();}
 async function open(which='tasks'){
  lastFocus=document.activeElement;tab=which;dialog.hidden=false;if(!dialog.open)dialog.showModal();render();
  try{receive(await call('productivityLoad'));if(!['tasks','history'].includes(tab))render();}catch(e){$p('rt-content').replaceChildren(node('p',e.message));}
 }
 $p('rt-close').onclick=close;
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
 $p('productivity-open').onclick=()=>open();
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open('search');}});
 function title(text,description){const c=$p('rt-content');c.append(node('h3',text));if(description)c.append(node('p',description,'rt-muted'));return c;}
 function card(parent,titleText,body){const c=node('article',undefined,'rt-card');c.append(node('strong',titleText));if(body)c.append(node('p',body));parent.append(c);return c;}
 function time(value){return value?new Date(value).toLocaleString('pt-BR'):'—';}
 function steps(parent,items){const ol=node('ol',undefined,'rt-plan');for(const item of items){const li=node('li',undefined,'rt-step');li.dataset.state=item.status;li.append(node('span',item.status==='done'?'✓':item.status==='active'?'●':'○'),node('span',item.label));ol.append(li);}parent.append(ol);}
 function render(){
  for(const b of nav.children)b.setAttribute('aria-current',String(b.textContent===labels[tab]));
  const c=$p('rt-content');c.replaceChildren();
  ({tasks:renderTasks,history:renderHistory,permissions:renderPermissions,search:renderSearch,diagnostics:renderDiagnostics,shortcuts:renderShortcuts})[tab]();
 }
 const badge=node('button',undefined,'rt-task-badge');badge.type='button';badge.hidden=true;badge.onclick=()=>open('tasks');$p('main').append(badge);
 function drawBadge(){const task=[...data.tasks].reverse().find(t=>['running','waiting'].includes(t.status));badge.hidden=!task;badge.textContent=task?(states[task.status]+' · '+task.label):'';}
 function renderTasks(){
  const c=title('Cada etapa, à vista','Missões de pesquisa retomam do último ponto salvo. Tarefas de arquivos interrompidas reabrem o pedido para você revisar antes de continuar.');
  c.append(
   button('Abrir Central do Agente',()=>{if(!S.advancedMode)throw Error('Ative o Modo Dark para abrir a Central do Agente.');close();$p('studio-nav').click();}),
   button('Abrir Funções Extras & Conversor',()=>{if(!S.advancedMode)throw Error('Ative o Modo Dark para abrir as Funções Extras.');close();$p('extras-nav').click();})
  );
  if(!data.tasks.length)card(c,'Nenhuma tarefa de arquivos ainda','Escolha o agente “Arquivos do PC” e envie um pedido. As etapas e as alterações aparecerão aqui.');
  for(const t of [...data.tasks].reverse()){
   const box=card(c,states[t.status]||t.status,t.prompt);box.append(node('small',t.root+' · '+time(t.updatedAt),'rt-muted'));
   steps(box,['Conferir modelo','Examinar pedido','Executar e verificar operações','Encerrar tarefa'].map((label,i)=>({label,status:t.status==='completed'||i<t.step?'done':i===t.step?(['error','paused'].includes(t.status)?t.status:'active'):'pending'})));
   box.append(node('p',t.label));
   if(t.status==='running'&&Date.now()-Date.parse(t.updatedAt)>90000)box.append(node('p','Sem nova etapa há mais de 90 segundos. A IA pode estar processando; você pode cancelar pelo chat.','rt-muted'));
   const detail=node('details');detail.append(node('summary','Ver atividade'));for(const e of (t.events||[]).slice().reverse())detail.append(node('p',time(e.time)+' · '+e.text));box.append(detail);
   if(['paused','error'].includes(t.status))box.append(button('Preparar continuação',async()=>{
    if(busy)throw Error('Aguarde ou cancele a resposta atual.');
    if(!S.advancedMode)throw Error('Ative o Modo Dark antes de continuar.');
    S.agentRoot=t.root;(S.providerModels||={}).files=t.model;S.model='agent:files';S.compare=false;S.imageMode=false;window.RatelAgentStudio?.close();newChat();if(cur())cur().model='agent:files';save();renderAll();close();
    $p('in').value='Continue este pedido, conferindo primeiro o estado atual dos arquivos e as alterações já realizadas. Não repita ações concluídas.\n\n'+t.prompt;$p('in').dispatchEvent(new Event('input',{bubbles:true}));$p('in').focus();
   }));
  }
 }
 function renderHistory(){
  const c=title('Histórico de alterações','Novas ações do agente de arquivos ficam registradas aqui. A recuperação é bloqueada se o item mudou depois. Itens enviados à Lixeira são restaurados pelo Windows.');
  if(!data.history.length)card(c,'Nenhuma alteração registrada','O histórico começa com as próximas ações do agente. Cópias antigas continuam na pasta de backups.');
  for(const h of [...data.history].reverse()){
   const box=card(c,(names[h.operation]||h.operation)+' · '+(states[h.status]||h.status),h.path+(h.destination?' → '+h.destination:''));
   box.append(node('small',time(h.time),'rt-muted'));
   if(h.undoUnavailable)box.append(node('p',h.undoUnavailable));
   box.append(button('Comparar / recuperar',async()=>{
    const detail=await call('productivityHistory',h.id);box.querySelector('.rt-diff')?.remove();
    const diff=node('section',undefined,'rt-diff');
    for(const [label,value] of [['Antes',detail.before],['Depois da ação',detail.after],['Atual',detail.current]])if(value!==undefined){const col=node('div');col.append(node('h4',label),node('pre',value===null?'Arquivo ausente':value));diff.append(col);}
    if(!diff.children.length)diff.append(node('p','Operação de organização: '+h.path+(h.destination?' → '+h.destination:'')));
    if(h.status==='applied'&&h.operation!=='trash_path'&&!h.undoUnavailable)diff.append(button('Desfazer esta alteração',async()=>{const result=await call('productivityUndo',h.id);if(result.ok){notice('Alteração desfeita.');receive(await call('productivityLoad'));}}));
    box.append(diff);
   }));
  }
 }
 function renderPermissions(){
  const c=title('Pastas e ferramentas','Estas permissões controlam o agente local “Arquivos do PC”. Ferramentas externas, como Cline, possuem suas próprias permissões.');
  c.append(button('Autorizar outra pasta',async()=>{const root=await call('pickAgentFolder',S.agentRoot);if(root){S.agentRoot=root;save();receive(await call('productivityLoad'));render();}}));
  const launch=node('label',undefined,'rt-check'),check=node('input');check.type='checkbox';check.checked=data.launchEnabled!==false;
  launch.append(check,node('span','Permitir lançamento de ferramentas externas'));check.onchange=async()=>{try{receive(await call('productivityLaunch',check.checked));}catch(e){check.checked=!check.checked;notice(e.message);}};c.append(launch);
  for(const root of data.roots){
   const box=card(c,root.path);const values={};
   for(const [tool,label] of Object.entries(names)){
    const row=node('label',undefined,'rt-setting');row.append(node('span',label));const select=node('select');select.setAttribute('aria-label',label+' em '+root.path);
    const choices=['list_directory','read_file'].includes(tool)?[['allow','Permitir'],['deny','Bloquear']]:tool==='trash_path'?[['ask','Pedir confirmação'],['deny','Bloquear']]:[['ask','Pedir confirmação'],['allow','Permitir automaticamente'],['deny','Bloquear']];
    for(const [value,text] of choices){const o=node('option',text);o.value=value;select.append(o);}select.value=root.tools[tool]||'deny';values[tool]=select;row.append(select);box.append(row);
   }
   box.append(button('Salvar permissões',async()=>{receive(await call('productivityPolicy',{root:root.path,tools:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,value.value]))}));notice('Permissões salvas.');}),button('Revogar pasta',async()=>{receive(await call('productivityRevoke',root.path));render();}));
  }
 }
 function renderSearch(){
  const c=title('Encontre o que já está no Ratel','Conversas, memórias, missões, atividade e nomes de arquivos nas pastas autorizadas. A busca de arquivos percorre até 2.000 itens e cinco níveis; não lê seu conteúdo.');
  const input=node('input');input.type='search';input.placeholder='Digite ao menos duas letras…';input.setAttribute('aria-label','Buscar em todo o Ratel');input.maxLength=250;
  const results=node('div');c.append(input,results);let timer;
  input.oninput=()=>{clearTimeout(timer);const seq=++searchSeq;timer=setTimeout(async()=>{if(input.value.trim().length<2){results.replaceChildren();return;}results.replaceChildren(node('p','Buscando…'));try{
   const found=await call('productivitySearch',input.value);if(seq!==searchSeq||tab!=='search')return;results.replaceChildren(node('p',found.results.length+' resultados'+(found.limited?' · limite de busca alcançado; refine o termo.':''),'rt-muted'));
   for(const item of found.results){
    const kinds={chat:'Conversa',memory:'Memória',mission:'Missão',opportunity:'Oportunidade',activity:'Atividade',file:'Arquivo / pasta'};
    const box=card(results,kinds[item.kind]+' · '+item.title,item.excerpt);
    box.append(button('Abrir',async()=>{
     if(item.kind==='file'){await call('productivityReveal',{root:item.root,path:item.path});return;}
     if(item.chatId){if(!S.chats.some(x=>x.id===item.chatId)){close();document.querySelector('[data-memory="open"]').click();return;}close();window.RatelAgentStudio?.close();openChat(item.chatId);return;}
     if(item.missionId){if(!S.advancedMode)throw Error('Ative o Modo Dark para abrir esta missão.');const studio=await call('studioLoad');if(studio.mission?.id!==item.missionId)await call('studioSelect',item.missionId);close();$p('studio-nav').click();}
    }));
   }
  }catch(e){if(seq===searchSeq)results.replaceChildren(node('p',e.message));}},200);};
  input.focus();
 }
 async function renderDiagnostics(){
  const c=title('Saúde do Ratel','Medição sob demanda. “Indisponível” significa que o sistema não forneceu o dado.');
  c.append(button('Atualizar diagnóstico',()=>render()));
  const body=node('div');c.append(body);body.append(node('p','Verificando conexão e recursos…'));const seq=++diagnosticsSeq;
  try{
   const [diag,ollama,forge]=await Promise.all([call('productivityDiagnostics'),call('checkOllama',S.ollamaHost),call('checkForge',{host:S.forgeHost})]);
   if(seq!==diagnosticsSeq||tab!=='diagnostics'||!body.isConnected)return;
   body.replaceChildren();const gb=n=>(n/1024**3).toFixed(1)+' GB';
   card(body,ollama.online?'Ollama conectado':'Ollama desconectado',ollama.diagnosis?.whatHappened||ollama.badgeSub||'Confira se o Ollama está aberto.');
   card(body,'RAM do computador',gb(diag.totalRAM-diag.freeRAM)+' em uso de '+gb(diag.totalRAM)+' · '+gb(diag.freeRAM)+' livres');
   const appRAM=diag.appMemory?.reduce((n,p)=>n+(p.memory?.workingSetSize||0)*1024,0);
   card(body,'RAM do Ratel',appRAM?gb(appRAM):gb(diag.processRAM)+' no processo principal');
   for(const gpu of diag.gpu.devices||[])card(body,gpu.name,gpu.usedMB+' MB de '+gpu.totalMB+' MB de VRAM · GPU '+gpu.utilization+'%');
   if(!diag.gpu.available)card(body,'VRAM indisponível','O nvidia-smi não respondeu. Essa ausência não indica defeito na placa.');
   card(body,'Modelos carregados',(ollama.runningModels||[]).map(m=>m.name||m.model).join(', ')||'Nenhum modelo informado pelo Ollama');
   card(body,forge.online?'Gerador de imagens conectado':'Gerador de imagens desconectado',forge.activeModel||'Abra o Forge quando precisar gerar imagens.');
   card(body,'Dados locais do Ratel',diag.dataPath);
   for(const e of diag.errors)card(body,'Erro recente · '+time(e.time),e.message);
   if(!diag.errors.length)card(body,'Nenhum erro recente registrado','Tarefas de arquivos e missões serão listadas aqui quando precisarem de atenção.');
  }catch(e){if(body.isConnected)body.replaceChildren(node('p',e.message));}
 }
 function renderShortcuts(){
  const c=title('Seus atalhos','Salve instruções que você repete. O atalho prepara o pedido; você revisa e envia. Os atalhos também aparecem no menu “/” do chat.');
  const form=node('form',undefined,'rt-card');
  const id=node('input');id.type='hidden';
  const name=node('input');name.placeholder='Nome do atalho';name.setAttribute('aria-label','Nome do atalho');name.required=true;name.maxLength=80;
  const prompt=node('textarea');prompt.placeholder='Instruções para a IA';prompt.setAttribute('aria-label','Instruções do atalho');prompt.required=true;prompt.maxLength=6000;prompt.rows=4;
  const target=node('select');target.setAttribute('aria-label','Destino do atalho');
  for(const [value,label] of [['chat','Chat atual'],['files','Agente de arquivos'],['studio','Missão de oportunidades']]){const o=node('option',label);o.value=value;target.append(o);}
  const submit=node('button','Salvar atalho','new');submit.type='submit';form.append(id,name,prompt,target,submit);c.append(form);
  form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{receive(await call('productivityShortcutSave',{id:id.value,name:name.value,prompt:prompt.value,target:target.value}));syncSlash();render();notice('Atalho salvo.');}catch(e){notice(e.message);submit.disabled=false;}};
  for(const s of data.shortcuts){
   const box=card(c,s.name,s.prompt);box.append(button('Usar',()=>useShortcut(s)),button('Editar',()=>{id.value=s.id;name.value=s.name;prompt.value=s.prompt;target.value=s.target;name.focus();}),button('Excluir',async()=>{receive(await call('productivityShortcutDelete',s.id));syncSlash();render();}));
  }
 }
 async function useShortcut(s){
  if(busy)throw Error('Aguarde ou cancele a resposta atual.');
  if(s.target!=='chat'&&!S.advancedMode)throw Error('Ative o Modo Dark para usar este atalho.');
  if(s.target==='studio'){close();$p('studio-nav').click();const current=await call('studioLoad');if(['running','waiting','chatting'].includes(current.mission?.status))throw Error('Pause a missão atual antes de preparar outra.');document.querySelector('[data-studio="new"]').click();$p('as-objective').value=s.prompt;$p('as-objective').focus();return;}
  if(s.target==='files'){
   if(!S.agentRoot){const root=await call('pickAgentFolder');if(!root)return;S.agentRoot=root;}
   S.model='agent:files';S.compare=false;S.imageMode=false;window.RatelAgentStudio?.close();newChat();if(cur())cur().model='agent:files';save();renderAll();
  }else window.RatelAgentStudio?.close();
  if(dialog.open)close();$p('in').value=s.prompt;$p('in').dispatchEvent(new Event('input',{bubbles:true}));$p('in').focus();
 }
 function syncSlash(){
  for(let i=SLASH_COMMANDS.length-1;i>=0;i--)if(SLASH_COMMANDS[i].customId)SLASH_COMMANDS.splice(i,1);
  data.shortcuts.forEach((s,i)=>SLASH_COMMANDS.push({cmd:'/atalho-'+(i+1),desc:s.name,text:s.prompt,customId:s.id}));
 }
 window.RatelTools={open,useShortcut:id=>useShortcut(data.shortcuts.find(x=>x.id===id))};
 api?.onProductivityChanged?.(value=>{receive(value);syncSlash();});
 if(api?.productivityLoad)call('productivityLoad').then(value=>{receive(value);syncSlash();}).catch(e=>notice(e.message));
 const clock=setInterval(()=>{if(!dialog.hidden&&tab==='tasks'&&data.tasks.some(t=>t.status==='running'))renderTasksAge();},10000);
 function renderTasksAge(){render();}
 window.addEventListener('beforeunload',()=>clearInterval(clock));
})();
