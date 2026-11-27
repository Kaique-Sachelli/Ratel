(function () {
  'use strict';
  const api=window.ratelDesktop;
  const el=id=>document.getElementById(id);
  const activeStatuses=new Set(['running','waiting','chatting']);
  const labels={ready:'Pronto para iniciar',running:'Em atividade',waiting:'Entre rodadas',paused:'Pausado',chatting:'Respondendo',error:'Precisa de atenção',completed:'Missão concluída'};
  const activities={idle:'EM ESPERA',searching:'PESQUISANDO',analyzing:'ANALISANDO',browsing:'NAVEGANDO',waiting:'AGUARDANDO',paused:'PAUSADO',error:'INTERROMPIDO',completed:'CONCLUÍDO'};
  const steps={idle:'Pronto para receber uma missão',searching:'Consultando fontes públicas na web',analyzing:'Preparando uma análise com a IA local',browsing:'Abrindo páginas e verificando anúncios',waiting:'Resultados salvos · aguardando a próxima rodada',paused:'Progresso salvo · você decide quando retomar',error:'Etapa interrompida · consulte a atividade',completed:'Rodadas concluídas · avalie os resultados'};
  const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  let state={version:1,mission:null,archive:[]};
  let loaded=false, loadedId=null, drafting=false, filter='all', feedLimit=150, feedKey='', resultsKey='', noticeTimer, snapshotAt=Date.now();
  let formBusy=false, chatBusy=false;
  function notice(message) {
    if (window.RatelNotifications) return window.RatelNotifications.show({message,title:'Central do Agente'});
    el('as-notice').textContent=message;el('as-notice').hidden=false;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el('as-notice').hidden=true;},8000);
  }
  function receive(value) {
    if(!value || value.error) {if(value?.error)notice(value.error);return;}
    if((value.revision||0)<(state.revision||0))return;
    const prev=state.mission;
    const next=value.mission;
    const wasLoaded=loaded;
    state=value;loaded=true;snapshotAt=Date.now();render();

    if(wasLoaded && next && window.RatelNotifications?.notifyDesktop){
      const prevOpps=prev?.opportunities?.length||0;
      const nextOpps=next.opportunities?.length||0;
      if(nextOpps>prevOpps){
        const latest=next.opportunities.at(-1);
        if(latest){
          window.RatelNotifications.notifyDesktop({
            title:'Nova oportunidade encontrada!',
            sender:'CENTRAL DO AGENTE',
            message:`${latest.title}${latest.verification?.company?' · '+latest.verification.company:''}`,
            type:'success',
            iconText:'◈',
            workspace:'studio'
          });
        }
      } else if(prev && prev.status!==next.status && ['completed','paused','error'].includes(next.status)){
        const statusTitles={completed:'Missão concluída!',paused:'Missão pausada',error:'Missão precisa de atenção'};
        const lastLog=next.timeline?.at(-1)?.text||steps[next.activity]||labels[next.status];
        window.RatelNotifications.notifyDesktop({
          title:statusTitles[next.status]||'Atualização da Missão',
          sender:'CENTRAL DO AGENTE',
          message:lastLog,
          type:next.status==='completed'?'success':next.status==='error'?'error':'warning',
          iconText:'◈',
          workspace:'studio'
        });
      } else if(prev && (next.timeline?.length||0)>(prev.timeline?.length||0)){
        const latestEntry=next.timeline.at(-1);
        if(latestEntry && latestEntry.kind==='assistant'){
          window.RatelNotifications.notifyDesktop({
            title:'Mensagem do Agente',
            sender:'CENTRAL DO AGENTE',
            message:latestEntry.text,
            type:'info',
            iconText:'◈',
            workspace:'studio'
          });
        }
      }
    }
  }
  async function action(method,...args) {
    if(!api?.[method])throw new Error('Reinicie o Ratel para carregar a Central do Agente.');
    const result=await api[method](...args);
    if(result?.error)throw new Error(result.error);
    if(result && 'mission' in result)receive(result);
    return result;
  }
  async function load() {
    try {await action('studioLoad');}catch(err){notice(err.message);}
  }
  function syncMode() {
    const enabled=!!S.advancedMode;
    if(!enabled && S.workspace==='studio'){S.workspace='chat';save();}
    const open=enabled && S.workspace==='studio';
    const extrasOpen=enabled && S.workspace==='extras';
    el('agent-studio').hidden=!open;
    if(el('extra-tools'))el('extra-tools').hidden=!extrasOpen;
    el('main').hidden=open||extrasOpen;
    el('studio-nav').classList.toggle('on',open);
    if(el('extras-nav'))el('extras-nav').classList.toggle('on',extrasOpen);
    if(open && !loaded)load();
  }
  function close() {if(S.workspace==='studio'){S.workspace='chat';save();}syncMode();}
  function updateModels(models) {
    const select=el('as-model'), selected=select.value || state.mission?.config.model || 'qwen3.5:4b';
    const locals=(models||[]).filter(m=>m[1]!=='nuvem' && !/cloud|^agent:/i.test(m[0]));
    const names=[...new Set(locals.map(m=>m[0]))];
    if(!names.includes(selected))names.unshift(selected);
    select.replaceChildren(...names.map(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;return option;}));
    select.value=selected;
  }
  function readConfig() {
    return {objective:el('as-objective').value,category:el('as-category').value,skills:el('as-skills').value,region:el('as-region').value,model:el('as-model').value,host:S.ollamaHost,
      targetResults:el('as-target-results').value,maxPages:el('as-max-pages').value,intervalMinutes:el('as-interval').value,maxRounds:el('as-max-rounds').value,maxMinutes:el('as-max-minutes').value,budgetLimit:el('as-budget').value};
  }
  function fillConfig(config={}) {
    el('as-objective').value=config.objective||'';el('as-category').value=config.category||'freelance';
    el('as-skills').value=config.skills||'';el('as-region').value=config.region||'';
    updateModels(MODELS);
    if(config.model && ![...el('as-model').options].some(o=>o.value===config.model)) {
      const option=document.createElement('option');option.value=config.model;option.textContent=config.model;el('as-model').append(option);
    }
    el('as-model').value=config.model||'qwen3.5:4b';
    el('as-target-results').value=config.targetResults||5;el('as-max-pages').value=config.maxPages||18;
    el('as-interval').value=config.intervalMinutes||30;el('as-max-rounds').value=config.maxRounds||1;
    el('as-max-minutes').value=config.maxMinutes||30;el('as-budget').value=(config.budgetLimit||0)/100;
  }
  function button(label, actionName, id) {
    const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.studio=actionName;if(id)b.dataset.id=id;return b;
  }
  function renderFeed(m) {
    const events=(m?.timeline||[]).filter(e=>filter==='all'||(filter==='chat'?['assistant','user'].includes(e.kind):!['assistant','user'].includes(e.kind)));
    const key=JSON.stringify([m?.id,filter,feedLimit,events.length,events.at(-1)?.id]);
    if(key===feedKey)return;feedKey=key;
    const feed=el('as-feed'),follow=feed.scrollHeight-feed.scrollTop-feed.clientHeight<90;
    feed.replaceChildren();
    if(!events.length) {
      const empty=document.createElement('div');empty.className='as-chat-welcome';
      const symbol=document.createElement('span');symbol.textContent='◈';symbol.setAttribute('aria-hidden','true');
      const title=document.createElement('strong');title.textContent='Vamos construir seu próximo passo.';
      const text=document.createElement('p');text.textContent=m?'Nenhum registro neste filtro.':'Defina uma missão. Aqui você acompanha as consultas, recebe análises e conversa com o agente.';
      empty.append(symbol,title,text);feed.append(empty);return;
    }
    if(events.length>feedLimit){const more=button('Carregar registros anteriores','more');more.className='as-link';feed.append(more);}
    const names={user:'VOCÊ',assistant:'RATEL',log:'ATIVIDADE',system:'SISTEMA',error:'ATENÇÃO'};
    for(const entry of events.slice(-feedLimit)) {
      const item=document.createElement('article');item.className='as-entry';item.dataset.kind=entry.kind;
      const meta=document.createElement('div');meta.className='as-entry-meta';
      const label=document.createElement('span');label.textContent=names[entry.kind]||'REGISTRO';
      const time=document.createElement('time');time.dateTime=entry.time;time.textContent=new Date(entry.time).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});time.title=new Date(entry.time).toLocaleString('pt-BR');
      const body=document.createElement('p');body.textContent=entry.text;
      meta.append(label,time);
      if(entry.kind==='assistant' && entry.text) {
        const vState=window.RatelVoice?window.RatelVoice.getState():null;
        const isSpk=Boolean(vState && vState.isSpeaking && vState.speakingId===`studio-${entry.id}`);
        const spkBtn=button(isSpk?'⏹ Parar':'🔊 Ouvir','speak-entry',entry.id);
        spkBtn.className='as-link voice-studio-btn'+(isSpk?' speaking':'');
        meta.append(spkBtn);
      }
      item.append(meta,body);feed.append(item);
    }
    if(follow || m?.id!==loadedId)feed.scrollTop=feed.scrollHeight;
  }
  function renderResults(m) {
    const selected=el('as-filter').value;
    const candidates=(m?.opportunities||[]).filter(o=>(!m?.research||o.verification?.kind==='opportunity')&&(selected==='all'?o.status!=='dismissed':o.status===selected));
    const key=JSON.stringify([m?.id,selected,candidates]);if(key===resultsKey)return;resultsKey=key;
    const list=el('as-results');list.replaceChildren();list.classList.add('as-board');
    const columns={};const stages={new:'Analisar',saved:'Candidatar',applied:'Candidatado',completed:'Concluído',dismissed:'Descartadas'};
    for(const [id,label] of Object.entries(stages)){if(selected!=='all'&&selected!==id)continue;if(id==='dismissed'&&selected==='all')continue;const col=document.createElement('section');col.className='as-board-column';const heading=document.createElement('h4');heading.textContent=label+' · '+candidates.filter(o=>o.status===id).length;col.append(heading);columns[id]=col;list.append(col);}
    if(!candidates.length){const empty=document.createElement('div');empty.className='as-empty';empty.textContent='Nenhum link neste filtro. Os resultados de busca aparecerão aqui, com fonte e análise.';list.append(empty);return;}
    for(const item of candidates) {
      const card=document.createElement('article');card.className='as-result';card.dataset.status=item.status;
      const title=document.createElement('h4');title.textContent=item.title;
      const source=document.createElement('span');source.className='as-source';
      let domain='';try{domain=new URL(item.url).hostname;}catch(_){}
      source.textContent=domain+' · '+(item.verification?.checkedAt?'página lida em '+new Date(item.verification.checkedAt).toLocaleDateString('pt-BR'):'encontrado em '+new Date(item.discoveredAt).toLocaleDateString('pt-BR'))+' · confira antes de se candidatar';
      const snippet=document.createElement('p');snippet.textContent=item.snippet;
      card.append(title,source,snippet);
      if(item.verification){const facts=document.createElement('p');facts.className='as-result-facts';facts.textContent=[item.verification.company,item.verification.budget?'Valor publicado: '+item.verification.budget:'Valor não informado',item.verification.reason].filter(Boolean).join(' · ');card.append(facts);}
      if(item.verification?.requirements){const req=document.createElement('p');req.textContent='Requisitos publicados: '+item.verification.requirements;card.append(req);}
      if(item.assessment){const analysis=document.createElement('p');analysis.className='as-assessment';analysis.textContent=item.assessment;card.append(analysis);}
      const footer=document.createElement('div');footer.className='as-result-footer';
      footer.append(button('Abrir fonte','source',item.id));
      const select=document.createElement('select');select.setAttribute('aria-label','Etapa: '+item.title);
      for(const [value,label] of Object.entries(stages)){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);}select.value=item.status;
      select.onchange=async()=>{select.disabled=true;try{await action('studioMark',item.id,select.value);}catch(e){notice(e.message);select.value=item.status;}finally{select.disabled=false;}};
      footer.append(select);card.append(footer);(columns[item.status]||list).append(card);
    }
  }
  function renderLedger(m) {
    const entries=m?.ledger||[],valid=entries.filter(e=>!e.voided);
    const income=valid.filter(e=>e.type==='income').reduce((sum,e)=>sum+e.cents,0),expenses=valid.filter(e=>e.type==='expense').reduce((sum,e)=>sum+e.cents,0);
    el('as-income').textContent=money(income);el('as-expenses').textContent=money(expenses);el('as-balance').textContent=money(income-expenses);
    const list=el('as-ledger-list');list.replaceChildren();
    for(const entry of entries.slice(-30).reverse()) {
      const row=document.createElement('div');row.className='as-ledger-row';
      const description=document.createElement('span');description.textContent=`${entry.type==='income'?'+':'−'} ${money(entry.cents)} · ${entry.note}${entry.voided?' · estornado':''}`;
      row.append(description);
      if(!entry.voided){const undo=button('Estornar','void-ledger',entry.id);undo.className='as-link';row.append(undo);}
      list.append(row);
    }
  }

  function renderFeedback() {
    const m=drafting?null:state.mission,working=chatBusy||['running','chatting'].includes(m?.status);
    el('as-live-feedback').hidden=!working;el('as-chat-form').setAttribute('aria-busy',String(working));
    const start=m?.responsePreview?.startedAt||m?.progress?.startedAt;
    const seconds=start?Math.max(0,Math.floor((Date.now()-Date.parse(start))/1000)):0;
    el('as-live-feedback-label').textContent=m?.progress?.label||(chatBusy?'Preparando resposta…':m?.status==='chatting'?'A IA está respondendo…':steps[m?.activity]||'Trabalhando…');
    el('as-live-feedback-time').textContent=seconds+' s nesta etapa'+(m?.progress?.current!=null?' · '+m.progress.current+'/'+m.progress.total:'');
    el('as-stream').hidden=!m?.responsePreview?.text;el('as-stream').textContent=m?.responsePreview?.text||'';
  }
  function renderSources(m) {
    const r=m?.research;el('as-sources-title').textContent='Fontes examinadas e descartes · '+(r?.visited||0)+' páginas · '+(r?.sources?.length||0)+' registros';
    const list=el('as-sources-list');list.replaceChildren();
    for(const source of (r?.sources||[]).slice(-30).reverse()){const row=document.createElement('div'),title=document.createElement('strong'),info=document.createElement('p');title.textContent=source.title||source.url;info.textContent=source.reason+' · '+source.url;row.append(title,info);list.append(row);}
    el('as-browser-summary').textContent=m?.browserActionRequired?m.browserActionRequired.reason:r?r.visited+' páginas examinadas · meta: '+r.target+' oportunidades individuais':'O agente abre páginas e segue links em uma janela própria.';
  }
  function updateTime() {
    renderFeedback();
    const m=drafting?null:state.mission;
    const ms=(m?.activeMs||0)+(['running','chatting'].includes(m?.status)?Date.now()-snapshotAt:0);
    el('as-active-time').textContent=Math.floor(ms/60000)+' min';
    if(m?.status==='waiting' && m.waitUntil)el('as-current-step').textContent='Próxima rodada em '+Math.max(0,Math.ceil((m.waitUntil-Date.now())/60000))+' min · você pode pausar';
  }
  function render() {
    const m=drafting?null:state.mission,active=activeStatuses.has(m?.status),activity=m?.activity||'idle';
    if((m?.id||null)!==loadedId){fillConfig(m?.config);feedLimit=150;feedKey='';resultsKey='';}
    el('as-status').textContent=m?labels[m.status]||m.status:'Aguardando missão';el('as-status').dataset.active=String(active);
    el('as-scene').dataset.activity=activity;el('as-scene').setAttribute('aria-label','Animação do agente: '+(steps[activity]||activity));
    el('as-live-label').textContent=activities[activity]||'EM ESPERA';el('as-current-step').textContent=steps[activity]||'Aguardando missão';
    el('as-checkpoint').textContent=m?.updatedAt?'Salvo às '+new Date(m.updatedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'Progresso salvo localmente';
    el('as-found').textContent=m?.opportunities.filter(o=>!m.research||o.verification?.kind==='opportunity').length||0;el('as-saved').textContent=m?.opportunities.filter(o=>o.status==='saved').length||0;
    el('as-rounds').textContent=(m?.rounds||0)+' / '+(m?.config.maxRounds||1);
    el('studio-nav-dot').classList.toggle('active',activeStatuses.has(state.mission?.status));
    for(const input of el('as-mission-form').querySelectorAll('input,select,textarea'))input.disabled=active||formBusy;
    el('as-start').disabled=active||formBusy;el('as-pause').disabled=!active;el('as-resume').disabled=!m||active||m.status==='completed'||formBusy;
    el('as-top-control').textContent=!m?'Em espera':active?'Pausar':m.status==='completed'?'Concluído':m.status==='ready'?'Iniciar':'Retomar';
    el('as-top-control').dataset.studio=active?'pause':'resume';
    el('as-top-control').disabled=!m||m.status==='completed'||formBusy;
    el('as-deepen').disabled=!m||active||formBusy;
    el('as-export').disabled=!m;el('as-chat-send').disabled=!m||chatBusy||m?.status==='chatting';el('as-ledger-add').disabled=!m;
    el('as-history').disabled=active;
    const all=[state.mission,...state.archive.slice().reverse()].filter(Boolean);
    el('as-history').replaceChildren(...all.map(item=>{const option=document.createElement('option');option.value=item.id;option.textContent=item.config.objective.slice(0,38);return option;}));
    if(!all.length){const option=document.createElement('option');option.textContent='Missões salvas';option.value='';el('as-history').append(option);}
    if(m)el('as-history').value=m.id;
    const plan=el('as-plan');plan.replaceChildren();const ol=document.createElement('ol');ol.className='rt-plan';
    for(const step of m?.plan||[]){const li=document.createElement('li');li.className='rt-step';li.dataset.state=step.status;const dot=document.createElement('span');dot.textContent=step.status==='done'?'✓':step.status==='active'?'●':'○';const label=document.createElement('span');label.textContent=step.label;li.append(dot,label);ol.append(li);}plan.append(ol);
    el('as-plan-status').textContent=m?(m.status==='paused'?'Pausada · Retomar continua da etapa salva.':m.status==='error'?'Etapa interrompida: '+m.lastError:m.progress?.label||labels[m.status]):'Salve uma missão para ver as etapas.';
    renderFeed(m);renderResults(m);renderLedger(m);renderSources(m);updateTime();loadedId=m?.id||null;
  }
  async function sendChat() {
    const question=el('as-chat-input').value.trim();if(!question||chatBusy)return;
    if(!state.mission||drafting){notice('Salve uma missão antes de conversar.');return;}
    if(busy){notice('Aguarde ou cancele a resposta do chat principal antes de usar a IA da central.');return;}
    chatBusy=true;render();
    try {el('as-chat-input').value='';await action('studioChat',question);}
    catch(err){el('as-chat-input').value=question;notice(err.message);}
    finally{chatBusy=false;render();}
  }
  document.addEventListener('click',event=>{
    const filterButton=event.target.closest('[data-studio-filter]');
    if(filterButton){filter=filterButton.dataset.studioFilter;document.querySelectorAll('[data-studio-filter]').forEach(b=>{b.classList.toggle('on',b===filterButton);b.setAttribute('aria-pressed',String(b===filterButton));});renderFeed(drafting?null:state.mission);return;}
    const b=event.target.closest('[data-studio]');if(!b)return;
    (async()=>{
      const name=b.dataset.studio;
      if(name==='open'){if(!S.advancedMode)return;S.workspace='studio';save();syncMode();if(!loaded)await load();return;}
      if(name==='close'){close();return;}
      if(name==='new') {if(activeStatuses.has(state.mission?.status))throw new Error('Pause a missão atual para criar outra.');drafting=true;loadedId='new';fillConfig();render();el('as-objective').focus();return;}
      if(name==='pause')return action('studioPause');
      if(name==='deepen')return action('studioDeepen');
      if(name==='browser')return action('studioBrowser');
      if(name==='resume')return action('studioResume');
      if(name==='export'){const result=await action('studioExport');if(result?.ok)notice('Missão exportada.');return;}
      if(name==='more'){feedLimit+=150;renderFeed(drafting?null:state.mission);return;}
      if(name==='speak-entry'){
        const entry=(state.mission?.timeline||[]).find(e=>String(e.id)===String(b.dataset.id));
        if(entry && entry.text && window.RatelVoice) window.RatelVoice.toggleSpeak(entry.text,`studio-${entry.id}`);
        return;
      }
      if(name==='mic'){
        if(!window.RatelVoice){notice('Módulo de voz não disponível.');return;}
        if(window.RatelVoice.getState().isListening){await window.RatelVoice.stopListening();return;}
        const targetInput=(!state.mission||drafting)?el('as-objective'):el('as-chat-input');
        notice('🎙️ Ouvindo… fale sua mensagem para o agente.');
        await window.RatelVoice.startListening({
          targetId:targetInput.id,
          inputEl:targetInput,
          lang:'pt-BR',
          onResult:()=>notice('Fala transcrita com sucesso.'),
          onEmpty:()=>notice('Nenhuma fala detectada. Tente novamente.'),
          onError:err=>notice('Erro no microfone: '+err)
        });
        return;
      }
      if(name==='proposal'||name==='product') {
        if(!state.mission||drafting)throw new Error('Salve uma missão antes de pedir um rascunho.');
        el('as-chat-input').value=name==='proposal'?'Prepare um rascunho de proposta para uma das oportunidades selecionadas. Use apenas as informações disponíveis e destaque o que preciso confirmar antes de enviar.':'Com base na missão e nas oportunidades encontradas, sugira um produto ou serviço pequeno que eu possa criar. Traga escopo, entregáveis e próximos passos; não invente demanda ou ganhos garantidos.';
        return sendChat();
      }
      if(name==='void-ledger')return action('studioLedger',{voidId:b.dataset.id});
      const item=state.mission?.opportunities.find(o=>o.id===b.dataset.id);if(!item)return;
      if(name==='source') {
        const url=new URL(item.url);if(!['https:','http:'].includes(url.protocol))return;
        const opened=await api.openExternal(item.url);if(!opened)notice('Não foi possível abrir esta fonte: '+item.url);return;
      }
      if(name==='save-result')return action('studioMark',item.id,item.status==='saved'?'new':'saved');
      if(name==='dismiss-result')return action('studioMark',item.id,item.status==='dismissed'?'new':'dismissed');
    })().catch(err=>notice(err.message));
  });
  el('as-mission-form').addEventListener('submit',async event=>{
    event.preventDefault();if(formBusy)return;formBusy=true;
    if(busy){formBusy=false;notice('Aguarde ou cancele a tarefa do chat principal antes de iniciar uma missão.');return;}
    const config=readConfig();render();
    try {drafting=false;await action('studioCreate',config);await action('studioResume');}
    catch(err){notice(err.message);}finally{formBusy=false;render();}
  });
  el('as-chat-form').addEventListener('submit',event=>{event.preventDefault();sendChat();});
  el('as-chat-input').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();sendChat();}});
  el('as-filter').addEventListener('change',()=>renderResults(drafting?null:state.mission));
  el('as-history').addEventListener('change',async()=>{try{drafting=false;loadedId=null;if(el('as-history').value===state.mission?.id)render();else await action('studioSelect',el('as-history').value);}catch(err){notice(err.message);}});
  el('as-ledger-form').addEventListener('submit',async event=>{
    event.preventDefault();try {await action('studioLedger',{type:el('as-ledger-type').value,value:el('as-ledger-value').value,note:el('as-ledger-note').value});el('as-ledger-value').value='';el('as-ledger-note').value='';}catch(err){notice(err.message);}
  });
  window.RatelAgentStudio={syncMode,close,updateModels};
  if(window.RatelVoice && typeof window.RatelVoice.onChange==='function'){
    window.RatelVoice.onChange(vState=>{
      const micBtn=el('as-mic-btn');
      if(micBtn){
        const activeMic=Boolean(vState.isListening && (vState.listeningTargetId==='as-chat-input'||vState.listeningTargetId==='as-objective'));
        micBtn.classList.toggle('listening',activeMic);
      }
      document.querySelectorAll('.voice-studio-btn').forEach(btn=>{
        const isSpk=Boolean(vState.isSpeaking && vState.speakingId===`studio-${btn.dataset.id}`);
        btn.classList.toggle('speaking',isSpk);
        btn.textContent=isSpk?'⏹ Parar':'🔊 Ouvir';
      });
    });
  }
  api?.onStudioChanged?.(receive);
  render();syncMode();
  if(api?.studioLoad)load();
  const clock=setInterval(()=>{if(!el('agent-studio').hidden)updateTime();},1000);
  window.addEventListener('beforeunload',()=>{clearInterval(clock);clearTimeout(noticeTimer);});
})();
