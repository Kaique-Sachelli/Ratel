(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root&&root.document)root.RatelModeTransition=api.create(root);})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const DURATION=10000;
  function shape(width,height,x,y,progress,padding=0){
    const p=Math.max(0,Math.min(1,progress)),reach=Math.max(Math.hypot(x,y),Math.hypot(width-x,y),Math.hypot(x,height-y),Math.hypot(width-x,height-y))*1.12;
    const radius=reach*p+padding,amplitude=Math.sin(Math.PI*p)*0.17,points=[];
    for(let i=0;i<80;i++){const a=i/80*Math.PI*2,noise=Math.sin(a*3+.7)*.5+Math.sin(a*7-1.4)*.26+Math.sin(a*17+.5)*.16+Math.sin(a*31)*.08;const r=Math.max(0,radius*(1+amplitude*noise));points.push([(x+Math.cos(a)*r).toFixed(2),(y+Math.sin(a)*r).toFixed(2)]);}
    let d=points.map((point,i)=>(i?'L':'M')+point.join(' ')).join(' ')+' Z';
    // Detached cells appear ahead of the front and join it. The same field is
    // sampled backwards when leaving Dark, so the contamination truly recedes.
    for(let i=0;i<9;i++){
      const cx=width*(.10+((i*.61803+.17)%1)*.8),cy=height*(.12+((i*.41421+.2)%1)*.76);
      const a=Math.atan2(cy-y,cx-x),distance=Math.hypot(cx-x,cy-y),start=distance/reach-.06;
      const noise=Math.sin(a*3+.7)*.5+Math.sin(a*7-1.4)*.26+Math.sin(a*17+.5)*.16+Math.sin(a*31)*.08;
      const pulse=Math.max(0,Math.min(1,(p-start)/.035)),gap=Math.max(0,distance-radius*(1+amplitude*noise)-4);
      const r=Math.min(14+i%3*10,pulse*(14+i%3*10),gap);
      d+=' M'+(cx-r).toFixed(2)+' '+cy.toFixed(2)+' a'+r.toFixed(2)+' '+r.toFixed(2)+' 0 1 0 '+(r*2).toFixed(2)+' 0 a'+r.toFixed(2)+' '+r.toFixed(2)+' 0 1 0 '+(-r*2).toFixed(2)+' 0 Z';
    }
    return d;
  }
  function frames(geometry,toDark,oldLayer){
    const {width,height,x,y}=geometry,outer='M-4 -4 H'+(width+4)+' V'+(height+4)+' H-4 Z ',result=[];
    for(let i=0;i<=60;i++){
      const t=i/60,p=toDark?t:1-t,inside=toDark?!oldLayer:oldLayer;
      const d=shape(width,height,x,y,p,inside?0:5);
      result.push({offset:t,clipPath:inside?'path("'+d+'")':'path(evenodd, "'+outer+d+'")'});
    }
    return result;
  }
  function create(win){
    const doc=win.document,root=doc.documentElement;
    let current=null;
    function skip(){if(current)current.skip();}
    async function run({toDark,origin,commit,onFinish=()=>{}}){
      if(current)return false;
      if(win.matchMedia?.('(prefers-reduced-motion: reduce)').matches){commit();onFinish();return true;}
      const rect=origin?.getBoundingClientRect?.(),width=win.innerWidth||doc.documentElement.clientWidth||1140,height=win.innerHeight||doc.documentElement.clientHeight||780;
      const geometry={width,height,x:rect&&rect.width?rect.left+rect.width/2:Math.min(140,width*.15),y:rect&&rect.height?rect.top+rect.height/2:Math.min(280,height*.35)};
      const app=doc.getElementById('app'),wasInert=!!app?.inert,focus=doc.activeElement,animations=[];
      let transition=null,overlay=null,edge=null,raf=null,timer=null,committed=false,doneResolve,ended=false;
      const done=new Promise(resolve=>{doneResolve=resolve;});
      function apply(){if(!committed){committed=true;commit();}}
      function finish(){if(ended)return;ended=true;for(const a of animations){try{a.finish();}catch(_){try{a.cancel();}catch(_){}}}transition?.skipTransition?.();doneResolve();}
      current={skip:finish,toDark};root.dataset.modeCorrupting=toDark?'enter':'leave';
      if(app){app.inert=true;app.setAttribute('aria-busy','true');}
      const announcer=doc.createElement('div');announcer.className='mode-corruption-announcer';announcer.setAttribute('role','status');announcer.textContent=(toDark?'Ativando Modo Dark.':'Restaurando modo padrão.')+' Transição de dez segundos. Escape conclui imediatamente.';doc.body.append(announcer);
      const keydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();finish();}else if(event.key==='Tab'||event.key==='Enter'||event.ctrlKey||event.metaKey){event.stopImmediatePropagation();if(!['w','r'].includes(event.key.toLowerCase()))event.preventDefault();}};
      const visibility=()=>{if(doc.hidden)finish();};
      doc.addEventListener('keydown',keydown,true);doc.addEventListener('visibilitychange',visibility);
      const native=typeof doc.startViewTransition==='function'&&typeof root.animate==='function'&&win.CSS?.supports?.('clip-path','path(evenodd, "M0 0 H10 V10 H0 Z")');
      try {
        if(native){
          transition=doc.startViewTransition(apply);
          await transition.updateCallbackDone;
          try{
            await transition.ready;
            if(!ended){
              const oldAnimation=root.animate(frames(geometry,toDark,true),{duration:DURATION,easing:'linear',fill:'both',pseudoElement:'::view-transition-old(root)'});
              const newAnimation=root.animate(frames(geometry,toDark,false),{duration:DURATION,easing:'linear',fill:'both',pseudoElement:'::view-transition-new(root)'});
              animations.push(oldAnimation,newAnimation);
              timer=win.setTimeout(finish,DURATION+350);
              await Promise.race([done,Promise.all(animations.map(a=>a.finished.catch(()=>{})))]);
              finish();
            }
            await transition.finished.catch(()=>{});
          }catch(_){finish();}
        }else{
          // Fallback for browsers without View Transitions: preserve the old
          // palette and visible form values in an inert, temporary visual copy.
          if(app){
            const palette=win.getComputedStyle(root),snapshot=app.cloneNode(true);
            overlay=doc.createElement('div');overlay.id='ratel-mode-snapshot';overlay.setAttribute('aria-hidden','true');overlay.inert=true;
            for(const variable of ['--bg','--s1','--s2','--tx','--mu','--bd','--mel','--accent-rgb','--sh','--logo-bg','--logo-edge','--logo-face','--logo-coat','--logo-eyes']){
              const value=palette.getPropertyValue(variable).trim();if(value)overlay.style.setProperty(variable,value);
            }
            // Normal palettes have no explicit logo variables.
            for(const [name,value]of Object.entries({'--logo-bg':'#E8A317','--logo-edge':'#E8A317','--logo-face':'#14110F','--logo-coat':'#E8E6E1','--logo-eyes':'#E8A317'}))if(!overlay.style.getPropertyValue(name))overlay.style.setProperty(name,value);
            overlay.style.background=palette.getPropertyValue('--bg');overlay.style.color=palette.getPropertyValue('--tx');
            const originals=[app,...app.querySelectorAll('*')],copies=[snapshot,...snapshot.querySelectorAll('*')];
            originals.forEach((node,i)=>{const copy=copies[i];if(!copy)return;if('value'in node&&'value'in copy)copy.value=node.value;if('checked'in node&&'checked'in copy)copy.checked=node.checked;copy.removeAttribute('id');copy.removeAttribute('data-advanced-only');copy.removeAttribute('data-standard-only');});
            overlay.append(snapshot);doc.body.append(overlay);
            originals.forEach((node,i)=>{if(copies[i]){copies[i].scrollTop=node.scrollTop;copies[i].scrollLeft=node.scrollLeft;}});
          }
          apply();
          if(!ended){
            edge=doc.createElementNS('http://www.w3.org/2000/svg','svg');edge.classList.add('mode-corruption-edge');edge.setAttribute('viewBox','0 0 '+width+' '+height);edge.setAttribute('aria-hidden','true');
            const line=doc.createElementNS('http://www.w3.org/2000/svg','path');edge.append(line);doc.body.append(edge);
            const outer='M-4 -4 H'+(width+4)+' V'+(height+4)+' H-4 Z ',start=win.performance.now();
            const draw=now=>{
              if(ended)return;
              const t=Math.min(1,(now-start)/DURATION),p=toDark?t:1-t,d=shape(width,height,geometry.x,geometry.y,p);
              if(overlay)overlay.style.clipPath=toDark?'path(evenodd, "'+outer+d+'")':'path("'+d+'")';
              line.setAttribute('d',d);
              if(t<1)raf=win.requestAnimationFrame(draw);else finish();
            };
            raf=win.requestAnimationFrame(draw);timer=win.setTimeout(finish,DURATION+350);await done;
          }
        }
      }catch(_){apply();finish();}
      finally{
        if(timer)win.clearTimeout(timer);if(raf)win.cancelAnimationFrame(raf);
        for(const a of animations){try{a.cancel();}catch(_){}}
        overlay?.remove();edge?.remove();announcer.remove();
        delete root.dataset.modeCorrupting;doc.removeEventListener('keydown',keydown,true);doc.removeEventListener('visibilitychange',visibility);
        if(app){app.inert=wasInert;app.removeAttribute('aria-busy');}
        current=null;
        if(!doc.hidden&&focus?.isConnected)focus.focus({preventScroll:true});
        onFinish();
      }
      return true;
    }
    return {run,skip,get active(){return !!current;},duration:DURATION};
  }
  return {create,shape,frames,duration:DURATION};
});
