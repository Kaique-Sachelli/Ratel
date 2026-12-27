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

  // ============================================================================
  // VARIAÇÃO 2 DO AGENTE: Prospector Google Maps (Possíveis Clientes + Verificador de Sites)
  // ============================================================================
  let studioMode = 'mission'; // 'mission' | 'maps'
  let mpState = {
    status: 'idle',
    progressLabel: 'Pronto para buscar possíveis clientes no Google Maps',
    lastSearch: {
      niche: 'Clínicas Odontológicas',
      region: 'São Paulo, SP',
      targetCount: 15,
      verifyHttp: true
    },
    leads: [],
    stats: { total: 0, noWebsite: 0, socialOnly: 0, hasWebsite: 0, selected: 0 }
  };
  let mpFilter = 'all';
  let mpLoaded = false;

  const LEAD_STAGES = {
    new: 'Novo na lista',
    to_contact: '⭐ Para Contatar',
    contacted: '💬 Contatado',
    negotiating: '🤝 Em Negociação',
    won: '✅ Cliente Fechado',
    dismissed: '✕ Descartado'
  };

  function switchStudioMode(mode = 'mission') {
    studioMode = mode === 'maps' ? 'maps' : mode === 'director' ? 'director' : 'mission';
    const viewMission = el('as-view-mission');
    const viewMaps = el('as-view-maps');
    const viewDirector = el('as-view-director');
    const tabMission = el('as-tab-mission');
    const tabMaps = el('as-tab-maps');
    const tabDirector = el('as-tab-director');
    const layout = document.querySelector('#agent-studio .as-layout');

    if (viewMission) viewMission.hidden = studioMode !== 'mission';
    if (viewMaps) viewMaps.hidden = studioMode !== 'maps';
    if (viewDirector) viewDirector.hidden = studioMode !== 'director';
    if (layout) layout.classList.toggle('director-full', studioMode === 'director');

    if (tabMission) {
      tabMission.classList.toggle('on', studioMode === 'mission');
      tabMission.setAttribute('aria-selected', String(studioMode === 'mission'));
    }
    if (tabMaps) {
      tabMaps.classList.toggle('on', studioMode === 'maps');
      tabMaps.setAttribute('aria-selected', String(studioMode === 'maps'));
    }
    if (tabDirector) {
      tabDirector.classList.toggle('on', studioMode === 'director');
      tabDirector.setAttribute('aria-selected', String(studioMode === 'director'));
    }

    if (studioMode === 'maps' && !mpLoaded) {
      loadMapsProspector();
    }
    if (studioMode === 'director' && window.RatelDirectorUI?.open) {
      window.RatelDirectorUI.open();
    }
  }

  function openMode(mode = 'mission') {
    if (typeof S !== 'undefined') {
      if (!S.advancedMode) S.advancedMode = true;
      S.workspace = 'studio';
      if (typeof save === 'function') save();
    }
    syncMode();
    switchStudioMode(mode);
  }

  async function loadMapsProspector() {
    if (!api?.mapsProspectorLoad) return;
    try {
      const snap = await api.mapsProspectorLoad();
      if (snap && !snap.error) {
        mpLoaded = true;
        receiveMapsState(snap, true);
      }
    } catch (err) {
      notice(err.message);
    }
  }

  function receiveMapsState(next, initial = false) {
    if (!next || next.error) {
      if (next?.error) notice(next.error);
      return;
    }
    const prevCount = mpState.leads?.length || 0;
    const prevStatus = mpState.status;
    mpState = next;

    if (initial && next.lastSearch) {
      if (el('mp-niche') && next.lastSearch.niche) el('mp-niche').value = next.lastSearch.niche;
      if (el('mp-region') && next.lastSearch.region) el('mp-region').value = next.lastSearch.region;
      if (el('mp-target-count') && next.lastSearch.targetCount) {
        el('mp-target-count').value = String(next.lastSearch.targetCount);
      }
      if (el('mp-verify-http') && typeof next.lastSearch.verifyHttp === 'boolean') {
        el('mp-verify-http').checked = next.lastSearch.verifyHttp;
      }
    }

    renderMapsProspector();

    if (!initial && prevStatus === 'running' && next.status === 'completed' && window.RatelNotifications?.notifyDesktop) {
      const st = next.stats || {};
      window.RatelNotifications.notifyDesktop({
        title: '📍 Prospecção Google Maps concluída!',
        sender: 'AGENTE PROSPECTOR RATEL',
        message: `${st.total || 0} clientes na lista (${st.noWebsite || 0} sem site · ${st.socialOnly || 0} só rede social · ${st.hasWebsite || 0} com site ativo).`,
        type: 'success',
        iconText: '📍',
        workspace: 'studio'
      });
    } else if (!initial && (next.leads?.length || 0) > prevCount) {
      el('studio-nav-dot')?.classList.toggle('active', next.status === 'running');
    }
  }

  function renderMapsProspector() {
    if (!el('as-view-maps')) return;
    const isRunning = mpState.status === 'running';
    const st = mpState.stats || { total: 0, noWebsite: 0, socialOnly: 0, hasWebsite: 0, selected: 0 };

    if (el('mp-stat-total')) el('mp-stat-total').textContent = String(st.total || 0);
    if (el('mp-stat-nosite')) el('mp-stat-nosite').textContent = String(st.noWebsite || 0);
    if (el('mp-stat-social')) el('mp-stat-social').textContent = String(st.socialOnly || 0);
    if (el('mp-stat-hassite')) el('mp-stat-hassite').textContent = String(st.hasWebsite || 0);
    if (el('mp-stat-selected')) el('mp-stat-selected').textContent = String(st.selected || 0);

    const statusBadge = el('mp-status-badge');
    if (statusBadge) {
      const statusMap = {
        idle: 'Pronto para prospectar',
        running: 'Buscando & verificando sites…',
        paused: 'Busca pausada',
        completed: 'Lista verificada',
        error: 'Atenção na busca'
      };
      statusBadge.textContent = statusMap[mpState.status] || mpState.status;
      statusBadge.dataset.active = String(isRunning);
    }

    const banner = el('mp-progress-banner');
    if (banner) banner.dataset.running = String(isRunning);
    if (el('mp-progress-text')) {
      el('mp-progress-text').textContent = mpState.progressLabel || 'Pronto para buscar possíveis clientes no Google Maps';
    }

    if (el('mp-start-btn')) {
      el('mp-start-btn').disabled = isRunning;
      el('mp-start-btn').textContent = isRunning
        ? '⏳ Buscando no Google Maps e Verificando Sites…'
        : '📍 Buscar no Google Maps & Verificar Sites';
    }
    if (el('mp-pause-btn')) el('mp-pause-btn').disabled = !isRunning;

    renderMapsLeadsList();
  }

  function renderMapsLeadsList() {
    const listEl = el('mp-leads-list');
    if (!listEl) return;
    const query = (el('mp-query-input')?.value || '').trim().toLowerCase();

    const filtered = (mpState.leads || []).filter((lead) => {
      if (mpFilter === 'no_website' && lead.websiteStatus !== 'no_website') return false;
      if (mpFilter === 'social_only' && lead.websiteStatus !== 'social_only') return false;
      if (mpFilter === 'has_website' && lead.websiteStatus !== 'has_website') return false;
      if (mpFilter === 'selected' && !['to_contact', 'contacted', 'negotiating', 'won'].includes(lead.stage)) {
        return false;
      }
      if (mpFilter === 'all' && lead.stage === 'dismissed') return false;
      if (query) {
        const hay = `${lead.name} ${lead.category} ${lead.address} ${lead.phone} ${lead.websiteUrl} ${lead.websiteStatusLabel}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    listEl.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'as-empty';
      empty.innerHTML = (mpState.leads || []).length
        ? 'Nenhum cliente corresponde ao filtro selecionado.'
        : 'Escolha o nicho e a cidade acima e clique em <strong>📍 Buscar no Google Maps &amp; Verificar Sites</strong> para montar sua lista de possíveis clientes.';
      listEl.append(empty);
      return;
    }

    for (const lead of filtered) {
      const card = document.createElement('article');
      card.className = 'mp-lead-card';
      card.dataset.siteStatus = lead.websiteStatus || 'no_website';

      // Cabeçalho do Card: Nome, Nicho, Avaliação e Badge do Site
      const top = document.createElement('div');
      top.className = 'mp-lead-top';

      const titleGroup = document.createElement('div');
      titleGroup.className = 'mp-lead-title-group';

      const h4 = document.createElement('h4');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = lead.name;
      h4.append(nameSpan);

      if (lead.category) {
        const nicheBadge = document.createElement('span');
        nicheBadge.className = 'mp-lead-niche';
        nicheBadge.textContent = lead.category;
        h4.append(nicheBadge);
      }

      if (lead.rating) {
        const ratingSpan = document.createElement('span');
        ratingSpan.className = 'mp-lead-rating';
        ratingSpan.textContent = `⭐ ${lead.rating}${lead.reviewsCount ? ` (${lead.reviewsCount} avaliações)` : ''}`;
        h4.append(ratingSpan);
      }

      titleGroup.append(h4);

      const siteBadge = document.createElement('span');
      siteBadge.className = `mp-site-badge ${lead.websiteStatus || 'no_website'}`;
      const icon =
        lead.websiteStatus === 'no_website'
          ? '🔴'
          : lead.websiteStatus === 'social_only'
            ? '🟡'
            : '🟢';
      siteBadge.textContent = `${icon} ${lead.websiteStatusLabel || 'Sem site próprio'}`;

      top.append(titleGroup, siteBadge);
      card.append(top);

      // Grade de dados do cliente (Telefone/WhatsApp, Site/Link, Endereço)
      const details = document.createElement('div');
      details.className = 'mp-lead-details';

      // Coluna 1: Telefone / WhatsApp
      const phoneBox = document.createElement('div');
      phoneBox.className = 'mp-lead-detail-item';
      const phoneLbl = document.createElement('span');
      phoneLbl.textContent = '📞 Telefone / WhatsApp';
      const phoneVal = document.createElement('strong');
      phoneVal.textContent = lead.phone || 'Não informado na ficha';
      phoneBox.append(phoneLbl, phoneVal);

      // Coluna 2: Site / Rede Social Verificada
      const siteBox = document.createElement('div');
      siteBox.className = 'mp-lead-detail-item';
      const siteLbl = document.createElement('span');
      siteLbl.textContent = '🌐 Verificação de Site';
      if (lead.websiteUrl) {
        const siteLink = document.createElement('a');
        siteLink.href = lead.websiteUrl;
        siteLink.textContent = lead.domain || lead.websiteUrl;
        siteLink.title = lead.siteTitle ? `${lead.siteTitle} (${lead.websiteUrl})` : lead.websiteUrl;
        siteLink.onclick = (e) => {
          e.preventDefault();
          api?.openExternal?.(lead.websiteUrl);
        };
        siteBox.append(siteLbl, siteLink);
      } else {
        const noSiteStrong = document.createElement('strong');
        noSiteStrong.style.color = '#ff8c9b';
        noSiteStrong.textContent = 'Nenhum site cadastrado (Oportunidade)';
        siteBox.append(siteLbl, noSiteStrong);
      }

      // Coluna 3: Endereço & Cidade
      const addrBox = document.createElement('div');
      addrBox.className = 'mp-lead-detail-item';
      const addrLbl = document.createElement('span');
      addrLbl.textContent = '📍 Endereço / Localização';
      const addrVal = document.createElement('strong');
      addrVal.textContent = lead.address || lead.region || '—';
      addrBox.append(addrLbl, addrVal);

      details.append(phoneBox, siteBox, addrBox);
      card.append(details);

      // Se houver mensagem de abordagem / observação gerada pela IA
      if (lead.notes) {
        const pitchBox = document.createElement('div');
        pitchBox.className = 'mp-lead-pitch';
        pitchBox.textContent = `💬 Abordagem sugerida:\n${lead.notes}`;
        card.append(pitchBox);
      }

      // Rodapé de ações do cliente
      const footer = document.createElement('div');
      footer.className = 'mp-lead-footer';

      const actions = document.createElement('div');
      actions.className = 'mp-lead-actions';

      const mapsBtn = document.createElement('button');
      mapsBtn.type = 'button';
      mapsBtn.className = 'ghost';
      mapsBtn.textContent = '🗺️ Ver no Maps';
      mapsBtn.onclick = () => api?.openExternal?.(lead.mapsUrl);
      actions.append(mapsBtn);

      if (lead.whatsappUrl) {
        const waBtn = document.createElement('button');
        waBtn.type = 'button';
        waBtn.className = 'ghost';
        waBtn.textContent = '💬 Abrir WhatsApp';
        waBtn.onclick = () => {
          const url = lead.notes
            ? `${lead.whatsappUrl}?text=${encodeURIComponent(lead.notes)}`
            : lead.whatsappUrl;
          api?.openExternal?.(url);
        };
        actions.append(waBtn);
      }

      if (lead.phone) {
        const copyPhoneBtn = document.createElement('button');
        copyPhoneBtn.type = 'button';
        copyPhoneBtn.className = 'ghost';
        copyPhoneBtn.textContent = '📋 Copiar Telefone';
        copyPhoneBtn.onclick = async () => {
          await navigator.clipboard?.writeText(lead.phone);
          notice(`Telefone de ${lead.name} copiado!`);
        };
        actions.append(copyPhoneBtn);
      }

      const pitchBtn = document.createElement('button');
      pitchBtn.type = 'button';
      pitchBtn.className = 'ghost';
      pitchBtn.textContent = lead.notes ? '✨ Recriar Abordagem IA' : '✨ Gerar Abordagem IA';
      pitchBtn.onclick = async () => {
        pitchBtn.disabled = true;
        pitchBtn.textContent = '⏳ Gerando abordagem…';
        try {
          const serviceOffer = el('mp-service-offer')?.value || 'Criação de sites profissionais';
          const res = await api.mapsProspectorPitch({ id: lead.id, serviceOffer });
          if (res?.snapshot) receiveMapsState(res.snapshot);
          if (res?.pitch) {
            await navigator.clipboard?.writeText(res.pitch).catch(() => {});
            notice(`Mensagem de abordagem gerada e copiada para ${lead.name}!`);
          }
        } catch (err) {
          notice(err.message);
        } finally {
          pitchBtn.disabled = false;
        }
      };
      actions.append(pitchBtn);

      if (lead.notes) {
        const copyPitchBtn = document.createElement('button');
        copyPitchBtn.type = 'button';
        copyPitchBtn.className = 'ghost';
        copyPitchBtn.textContent = '📋 Copiar Abordagem';
        copyPitchBtn.onclick = async () => {
          await navigator.clipboard?.writeText(lead.notes);
          notice('Mensagem de abordagem copiada para a área de transferência!');
        };
        actions.append(copyPitchBtn);
      }

      const verifyBtn = document.createElement('button');
      verifyBtn.type = 'button';
      verifyBtn.className = 'ghost';
      verifyBtn.textContent = '🔄 Reverificar Site';
      verifyBtn.onclick = async () => {
        verifyBtn.disabled = true;
        verifyBtn.textContent = '⏳ Verificando…';
        try {
          const snap = await api.mapsProspectorVerifySite(lead.id);
          receiveMapsState(snap);
          notice(`Site de ${lead.name} verificado!`);
        } finally {
          verifyBtn.disabled = false;
        }
      };
      actions.append(verifyBtn);

      // Seletor de Etapa + Excluir
      const rightControls = document.createElement('div');
      rightControls.className = 'mp-lead-actions';

      const stageSelect = document.createElement('select');
      stageSelect.setAttribute('aria-label', `Etapa de ${lead.name}`);
      for (const [val, lbl] of Object.entries(LEAD_STAGES)) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = lbl;
        stageSelect.append(opt);
      }
      stageSelect.value = lead.stage || 'new';
      stageSelect.onchange = async () => {
        const snap = await api.mapsProspectorUpdateLead({ id: lead.id, stage: stageSelect.value });
        receiveMapsState(snap);
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ghost et-discard-btn';
      delBtn.textContent = '✕';
      delBtn.title = 'Remover cliente da lista';
      delBtn.onclick = async () => {
        const snap = await api.mapsProspectorDeleteLead(lead.id);
        receiveMapsState(snap);
      };

      rightControls.append(stageSelect, delBtn);
      footer.append(actions, rightControls);
      card.append(footer);
      listEl.append(card);
    }
  }

  document.addEventListener('click', (e) => {
    const modeTab = e.target.closest('[data-studio-mode]');
    if (modeTab) {
      switchStudioMode(modeTab.dataset.studioMode);
      return;
    }
    const filterPill = e.target.closest('[data-mp-filter]');
    if (filterPill) {
      mpFilter = filterPill.dataset.mpFilter || 'all';
      document.querySelectorAll('[data-mp-filter]').forEach((btn) => {
        btn.classList.toggle('on', btn === filterPill);
      });
      renderMapsLeadsList();
    }
  });

  el('mp-search-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!api?.mapsProspectorStart) return;
    const payload = {
      niche: el('mp-niche')?.value || '',
      region: el('mp-region')?.value || '',
      targetCount: Number(el('mp-target-count')?.value || 15),
      verifyHttp: Boolean(el('mp-verify-http')?.checked),
      model: el('as-model')?.value || 'qwen3.5:4b'
    };
    const res = await api.mapsProspectorStart(payload);
    receiveMapsState(res);
  });

  el('mp-pause-btn')?.addEventListener('click', async () => {
    if (!api?.mapsProspectorPause) return;
    const res = await api.mapsProspectorPause();
    receiveMapsState(res);
  });

  el('mp-open-maps-btn')?.addEventListener('click', () => {
    api?.mapsProspectorOpenMaps?.({
      niche: el('mp-niche')?.value || 'Empresas',
      region: el('mp-region')?.value || 'Brasil'
    });
  });

  el('mp-toggle-manual-btn')?.addEventListener('click', () => {
    const form = el('mp-manual-form');
    if (form) {
      form.hidden = !form.hidden;
      if (!form.hidden) el('mp-man-name')?.focus();
    }
  });

  el('mp-man-cancel-btn')?.addEventListener('click', () => {
    const form = el('mp-manual-form');
    if (form) form.hidden = true;
  });

  el('mp-manual-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!api?.mapsProspectorAddManual) return;
    const res = await api.mapsProspectorAddManual({
      name: el('mp-man-name')?.value || '',
      category: el('mp-man-category')?.value || el('mp-niche')?.value || '',
      phone: el('mp-man-phone')?.value || '',
      websiteUrl: el('mp-man-website')?.value || '',
      address: el('mp-man-address')?.value || el('mp-region')?.value || '',
      region: el('mp-region')?.value || ''
    });
    if (res && !res.error) {
      receiveMapsState(res);
      if (el('mp-man-name')) el('mp-man-name').value = '';
      if (el('mp-man-phone')) el('mp-man-phone').value = '';
      if (el('mp-man-website')) el('mp-man-website').value = '';
      if (el('mp-man-address')) el('mp-man-address').value = '';
      if (el('mp-manual-form')) el('mp-manual-form').hidden = true;
      notice('Cliente adicionado à lista e site classificado!');
    } else if (res?.error) {
      notice(res.error);
    }
  });

  el('mp-query-input')?.addEventListener('input', () => renderMapsLeadsList());

  async function handleMapsExport(format) {
    if (!api?.mapsProspectorExport) return;
    const res = await api.mapsProspectorExport({ format, filter: mpFilter });
    if (res?.ok && res.filePath) {
      notice(`Lista de clientes exportada com sucesso para ${res.filePath}!`);
    } else if (res?.error) {
      notice(res.error);
    }
  }

  el('mp-export-xlsx-btn')?.addEventListener('click', () => handleMapsExport('xlsx'));
  el('mp-export-csv-btn')?.addEventListener('click', () => handleMapsExport('csv'));
  el('mp-export-md-btn')?.addEventListener('click', () => handleMapsExport('md'));

  el('mp-clear-list-btn')?.addEventListener('click', async () => {
    if (!api?.mapsProspectorClear) return;
    const res = await api.mapsProspectorClear();
    receiveMapsState(res);
    notice('Lista de possíveis clientes limpa.');
  });

  api?.onMapsProspectorChanged?.((snap) => receiveMapsState(snap));

  window.RatelAgentStudio={syncMode,close,updateModels,openMode,switchStudioMode};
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
