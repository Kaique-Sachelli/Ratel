(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root?.document)root.RatelNotifications=api.create(root);})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const ICONS={
    info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v6M12 7.2v.2"/>',
    success:'<path d="m5 12 4.2 4.2L19 6.5"/><path d="M20 12a8 8 0 1 1-8-8"/>',
    warning:'<path d="m12 3 9 16H3L12 3Z"/><path d="M12 9v4M12 16v.2"/>',
    error:'<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6m0-6-6 6"/>'
  };
  function infer(message){
    if(/\berro\b|\berror\b|\bfalha\b|não foi possível|inválid|indisponível/i.test(message))return 'error';
    if(/aguarde|cancelad|desligad|desconectad|não conectado|não (?:foi )?encontrad|sem resposta|limite|precisa|atenção|ainda sem/i.test(message))return 'warning';
    if(/sucesso|salv[ao]s?\b|restaurad|liberad|conectado|baixado|exportad|fixada|anexad/i.test(message))return 'success';
    return 'info';
  }
  function create(win){
    const doc=win.document,host=doc.getElementById('toast')||doc.body.appendChild(doc.createElement('div')),records=new Map();
    let serial=0;
    host.id='toast';host.className='toast-stack';host.setAttribute('role','region');host.setAttribute('aria-label','Avisos do sistema');host.setAttribute('aria-live','polite');host.setAttribute('aria-relevant','additions');
    const reduced=()=>win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const titles={info:'Atualização do Ratel',success:'Tudo certo',warning:'Só um instante',error:'Não foi possível concluir'};
    function remove(record,immediate=false){
      if(record.closing)return;
      record.closing=true;win.clearTimeout(record.timer);records.delete(record.id);
      record.element.inert=true;record.element.classList.add('notice-leaving');
      if(immediate||reduced()){record.element.remove();return;}
      let finished=false;
      const finish=()=>{if(finished)return;finished=true;win.clearTimeout(record.exitTimer);record.element.remove();};
      record.element.addEventListener('animationend',finish,{once:true});
      record.exitTimer=win.setTimeout(finish,240);
    }
    function pause(record){
      if(record.closing||record.paused)return;
      record.remaining=Math.max(0,record.remaining-(Date.now()-record.started));record.paused=true;
      win.clearTimeout(record.timer);record.element.classList.add('notice-paused');
    }
    function resume(record){
      if(record.closing)return;
      if(record.hovered||record.focused)return;
      record.paused=false;record.started=Date.now();record.element.classList.remove('notice-paused');
      win.clearTimeout(record.timer);record.timer=win.setTimeout(()=>remove(record),record.remaining);
    }
    function dismissGroup(group){for(const record of [...records.values()])if(record.group===group)remove(record);}
    function show(options={}){
      if(typeof options==='string')options={message:options};
      const message=String(options.message||'').trim();if(!message)return null;
      const type=ICONS[options.type]?options.type:infer(message);
      const group=options.group||(options.action==='undo'?'undo':null);
      if(group)dismissGroup(group);
      const repeat=[...records.values()].find(r=>!r.closing&&r.message===message&&r.action===options.action&&!group&&!options.onAction);
      if(repeat){repeat.progress.style.animation='none';void repeat.progress.offsetWidth;repeat.progress.style.animation='';repeat.progress.style.animationDuration=repeat.duration+'ms';repeat.remaining=repeat.duration;repeat.started=Date.now();win.clearTimeout(repeat.timer);if(!repeat.paused)resume(repeat);return repeat.id;}
      while(records.size>=3){const oldest=[...records.values()].find(r=>!r.hasAction)||records.values().next().value;remove(oldest,true);}
      const item=doc.createElement('article');item.className='system-notice';item.dataset.kind=type;
      const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');icon.classList.add('notice-icon');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.6');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');icon.setAttribute('aria-hidden','true');icon.innerHTML=ICONS[type];
      const content=doc.createElement('div');content.className='notice-content';
      const title=doc.createElement('strong');title.className='notice-title';title.textContent=options.title||titles[type];
      const body=doc.createElement('p');body.className='notice-message';body.textContent=message;content.append(title,body);
      const close=doc.createElement('button');close.type='button';close.className='notice-close';close.setAttribute('aria-label','Fechar aviso: '+title.textContent);close.title='Fechar aviso';
      close.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>';
      const duration=Number.isFinite(options.duration)?Math.max(1200,options.duration):options.action?10000:type==='error'?11000:type==='warning'?9000:6500;
      const record={id:++serial,element:item,message,action:options.action,hasAction:!!(options.action||options.onAction),group,duration,remaining:duration,started:Date.now(),paused:false,hovered:false,focused:false,closing:false,timer:null};
      if(options.actionLabel&&(options.onAction||/^[a-z][a-z0-9]*$/i.test(options.action||''))){
        const action=doc.createElement('button');action.type='button';action.className='notice-action';action.textContent=options.actionLabel;
        if(options.action)action.dataset.act=options.action;
        action.addEventListener('click',()=>{remove(record);if(options.onAction)options.onAction();});content.append(action);
      }
      const progress=doc.createElement('span');progress.className='notice-lifetime';progress.setAttribute('aria-hidden','true');progress.style.animationDuration=duration+'ms';
      record.progress=progress;record.previousFocus=doc.activeElement;
      item.append(icon,content,close,progress);host.append(item);records.set(record.id,record);
      close.addEventListener('click',event=>{event.stopPropagation();const hadFocus=item.contains(doc.activeElement);remove(record);if(hadFocus){const previous=record.previousFocus;const target=previous?.isConnected&&!previous.closest('[hidden],.notice-leaving')?previous:doc.getElementById('agent-studio')?.hidden===false?doc.getElementById('as-chat-input'):doc.getElementById('in');target?.focus({preventScroll:true});}});
      item.addEventListener('mouseenter',()=>{record.hovered=true;pause(record);});
      item.addEventListener('mouseleave',()=>{record.hovered=false;resume(record);});
      item.addEventListener('focusin',()=>{record.focused=true;pause(record);});
      item.addEventListener('focusout',event=>{if(!item.contains(event.relatedTarget)){record.focused=false;resume(record);}});
      resume(record);
      const isOutsideApp = doc.hidden || (typeof doc.hasFocus === 'function' && !doc.hasFocus());
      if(options.desktop!==false && (isOutsideApp || options.forceDesktop===true) && win.ratelDesktop && typeof win.ratelDesktop.desktopNotify==='function'){
        try{
          win.ratelDesktop.desktopNotify({
            title:options.title||titles[type],
            sender:options.sender||null,
            message,
            type,
            duration,
            iconText:options.iconText||null,
            chatId:options.chatId||null,
            workspace:options.workspace||null,
            tab:options.tab||null,
            revealPath:options.revealPath||null,
            action:options.action||null
          }).catch(()=>{});
        }catch(_){}
      }
      return record.id;
    }
    function notifyDesktop(options={}){
      if(typeof options==='string')options={message:options};
      const message=String(options.message||'').trim();if(!message)return null;
      const type=ICONS[options.type]?options.type:infer(message);
      const isFocused=typeof doc.hasFocus==='function'?doc.hasFocus():true;
      if(!isFocused || doc.hidden || options.inApp===false){
        if(win.ratelDesktop && typeof win.ratelDesktop.desktopNotify==='function'){
          win.ratelDesktop.desktopNotify({
            title:options.title||titles[type],
            sender:options.sender||null,
            message,
            type,
            duration:options.duration||7500,
            iconText:options.iconText||null,
            chatId:options.chatId||null,
            workspace:options.workspace||null,
            tab:options.tab||null,
            revealPath:options.revealPath||null,
            action:options.action||null
          }).catch(()=>{});
          return 'desktop';
        }
      }
      return show({...options,desktop:true});
    }
    if(win.ratelDesktop && typeof win.ratelDesktop.onDesktopNotificationClicked==='function'){
      win.ratelDesktop.onDesktopNotificationClicked(data=>{
        if(!data)return;
        if(data.revealPath && win.ratelDesktop.converterRevealFile){
          win.ratelDesktop.converterRevealFile(data.revealPath);
        }
        if(data.workspace==='studio'){
          doc.getElementById('studio-nav')?.click();
          return;
        }
        if(data.workspace==='extras'){
          win.RatelExtraTools?.open?.(data.tab||'converter');
          return;
        }
        if(data.action==='new' && typeof win.newChat==='function'){
          win.newChat();
          return;
        }
        if(data.chatId && typeof win.openChat==='function'){
          win.openChat(data.chatId);
          return;
        }
      });
    }
    function clear(){for(const r of [...records.values()])remove(r,true);}
    win.addEventListener('beforeunload',clear);
    return {show,notifyDesktop,dismiss:id=>{const r=records.get(id);if(r)remove(r);},dismissGroup,clear,get count(){return records.size;}};
  }
  return {create,infer};
});
