(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root&&root.document)root.RatelModeTransition=api.create(root);})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const DURATION=10000;

  // Contorno de onda de choque do Haki do Conquistador (pontas elétricas + fragmentos de energia)
  function shape(width,height,x,y,progress,padding=0){
    const p=Math.max(0,Math.min(1,progress)),reach=Math.max(Math.hypot(x,y),Math.hypot(width-x,y),Math.hypot(x,height-y),Math.hypot(width-x,height-y))*1.14;
    const radius=reach*p+padding,amplitude=Math.sin(Math.PI*p)*0.22,points=[];
    for(let i=0;i<96;i++){
      const a=i/96*Math.PI*2;
      const spike=Math.sin(a*12+.4)*.48+Math.cos(a*24-1.1)*.30+Math.sin(a*36+.9)*.15+Math.cos(a*48)*.07;
      const r=Math.max(0,radius*(1+amplitude*spike));
      points.push([(x+Math.cos(a)*r).toFixed(2),(y+Math.sin(a)*r).toFixed(2)]);
    }
    let d=points.map((point,i)=>(i?'L':'M')+point.join(' ')).join(' ')+' Z';
    // Fendas de Haki que surgem à frente da onda de choque (e recuam simetricamente ao sair do Modo Dark)
    for(let i=0;i<12;i++){
      const cx=width*(.08+((i*.61803+.13)%1)*.84),cy=height*(.10+((i*.41421+.19)%1)*.80);
      const a=Math.atan2(cy-y,cx-x),distance=Math.hypot(cx-x,cy-y),start=distance/reach-.07;
      const spike=Math.sin(a*12+.4)*.48+Math.cos(a*24-1.1)*.30+Math.sin(a*36+.9)*.15+Math.cos(a*48)*.07;
      const pulse=Math.max(0,Math.min(1,(p-start)/.04)),gap=Math.max(0,distance-radius*(1+amplitude*spike)-4);
      const r=Math.min(16+i%3*11,pulse*(16+i%3*11),gap);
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

  // Gera os raios negros e vermelhos ramificados do Haki do Conquistador partindo de (x, y)
  function buildHakiOverlayMarkup(geometry,toDark){
    const {width,height,x,y}=geometry;
    const reach=Math.max(Math.hypot(x,y),Math.hypot(width-x,y),Math.hypot(x,height-y),Math.hypot(width-x,height-y))*1.18;
    let mainBolts='',branchBolts='',speedLines='',runes='';

    // 14 relâmpagos principais + ramificações secundárias em zigue-zague
    const boltCount=14;
    for(let b=0;b<boltCount;b++){
      const baseAngle=(b/boltCount)*Math.PI*2+0.18;
      const steps=14;
      let px=x,py=y;
      let pathStr='M'+px.toFixed(1)+' '+py.toFixed(1);
      for(let s=1;s<=steps;s++){
        const frac=s/steps;
        const dist=reach*Math.pow(frac,0.92);
        const jitter=((Math.sin(b*7.3+s*2.9)+Math.cos(b*3.7-s*4.1))*0.5)*(22+frac*46);
        const perp=baseAngle+Math.PI/2;
        const nx=x+Math.cos(baseAngle)*dist+Math.cos(perp)*jitter;
        const ny=y+Math.sin(baseAngle)*dist+Math.sin(perp)*jitter;
        pathStr+=' L'+nx.toFixed(1)+' '+ny.toFixed(1);

        // Galhos laterais de Haki
        if(s===4||s===7||s===10){
          const side=(s+b)%2===0?1:-1;
          const branchAngle=baseAngle+side*(0.32+(s%3)*0.09);
          let bx=nx,by=ny;
          let bPath='M'+bx.toFixed(1)+' '+by.toFixed(1);
          for(let k=1;k<=4;k++){
            const bDist=(reach*0.09)*k;
            const bJit=Math.sin(b*5.1+s*1.7+k*3.3)*18;
            bx+=Math.cos(branchAngle)*(bDist*0.32)+Math.cos(branchAngle+Math.PI/2)*bJit;
            by+=Math.sin(branchAngle)*(bDist*0.32)+Math.sin(branchAngle+Math.PI/2)*bJit;
            bPath+=' L'+bx.toFixed(1)+' '+by.toFixed(1);
          }
          branchBolts+=bPath+' ';
        }
        px=nx;py=ny;
      }
      mainBolts+=pathStr+' ';
    }

    // Linhas radiais de impacto (Speed-lines estilo anime no clímax)
    for(let i=0;i<44;i++){
      const ang=(i/44)*Math.PI*2;
      const r1=150+(i%5)*38;
      const r2=reach*1.05;
      const x1=(x+Math.cos(ang)*r1).toFixed(1),y1=(y+Math.sin(ang)*r1).toFixed(1);
      const x2=(x+Math.cos(ang)*r2).toFixed(1),y2=(y+Math.sin(ang)*r2).toFixed(1);
      speedLines+='M'+x1+' '+y1+' L'+x2+' '+y2+' ';
    }

    // Marcações rúnicas ao redor do selo central
    for(let i=0;i<24;i++){
      const ang=(i/24)*Math.PI*2;
      const rInner=88,rOuter=108;
      const x1=(x+Math.cos(ang)*rInner).toFixed(1),y1=(y+Math.sin(ang)*rInner).toFixed(1);
      const x2=(x+Math.cos(ang)*rOuter).toFixed(1),y2=(y+Math.sin(ang)*rOuter).toFixed(1);
      const xm=(x+Math.cos(ang+0.06)*(rInner+10)).toFixed(1),ym=(y+Math.sin(ang+0.06)*(rInner+10)).toFixed(1);
      runes+='M'+x1+' '+y1+' L'+x2+' '+y2+' M'+x1+' '+y1+' L'+xm+' '+ym+' ';
    }

    return (
      '<svg class="haki-svg" viewBox="0 0 '+width+' '+height+'" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
          '<radialGradient id="haki-core-grad" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>' +
            '<stop offset="28%" stop-color="#ff2a4f" stop-opacity="0.92"/>' +
            '<stop offset="68%" stop-color="#7a061c" stop-opacity="0.45"/>' +
            '<stop offset="100%" stop-color="#050507" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<radialGradient id="haki-iris-grad" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#ff6b84"/>' +
            '<stop offset="55%" stop-color="#e6092e"/>' +
            '<stop offset="88%" stop-color="#6b0013"/>' +
            '<stop offset="100%" stop-color="#1a0005"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<g class="haki-speedlines"><path d="'+speedLines+'"/></g>' +
        '<g class="haki-seal" style="transform-origin:'+x.toFixed(1)+'px '+y.toFixed(1)+'px">' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="114" class="haki-seal-ring"/>' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="84" class="haki-seal-ring haki-seal-inner"/>' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="142" class="haki-seal-ring haki-seal-outer"/>' +
          '<path d="'+runes+'" class="haki-seal-runes"/>' +
        '</g>' +
        '<g class="haki-shockwaves">' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="24" class="haki-wave haki-wave-1" style="transform-origin:'+x.toFixed(1)+'px '+y.toFixed(1)+'px"/>' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="24" class="haki-wave haki-wave-2" style="transform-origin:'+x.toFixed(1)+'px '+y.toFixed(1)+'px"/>' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="24" class="haki-wave haki-wave-3" style="transform-origin:'+x.toFixed(1)+'px '+y.toFixed(1)+'px"/>' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="24" class="haki-wave haki-wave-4" style="transform-origin:'+x.toFixed(1)+'px '+y.toFixed(1)+'px"/>' +
        '</g>' +
        '<g class="haki-lightning">' +
          '<path class="haki-bolts-aura" d="'+mainBolts+branchBolts+'"/>' +
          '<path class="haki-bolts-core" d="'+mainBolts+branchBolts+'"/>' +
          '<path class="haki-bolts-spark" d="'+mainBolts+'"/>' +
        '</g>' +
        '<g class="haki-eye-group" style="transform-origin:'+x.toFixed(1)+'px '+y.toFixed(1)+'px">' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="96" fill="url(#haki-core-grad)" class="haki-core-flare"/>' +
          '<path d="M'+(x-54).toFixed(1)+' '+y.toFixed(1)+' Q'+x.toFixed(1)+' '+(y-42).toFixed(1)+' '+(x+54).toFixed(1)+' '+y.toFixed(1)+' Q'+x.toFixed(1)+' '+(y+42).toFixed(1)+' '+(x-54).toFixed(1)+' '+y.toFixed(1)+' Z" class="haki-eye-sclera"/>' +
          '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="22" fill="url(#haki-iris-grad)" class="haki-eye-iris"/>' +
          '<ellipse cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" rx="3.4" ry="17" class="haki-eye-pupil"/>' +
          '<circle cx="'+(x-7).toFixed(1)+'" cy="'+(y-7).toFixed(1)+'" r="3.2" class="haki-eye-glint"/>' +
        '</g>' +
      '</svg>'
    );
  }

  function create(win){
    const doc=win.document,root=doc.documentElement;
    let current=null;
    function skip(){if(current)current.skip();}
    async function run({toDark,origin,commit,onFinish=()=>{}}){
      if(current)return false;
      if(win.matchMedia?.('(prefers-reduced-motion: reduce)').matches){commit();onFinish();return true;}
      const rect=origin?.getBoundingClientRect?.(),width=win.innerWidth||doc.documentElement?.clientWidth||1140,height=win.innerHeight||doc.documentElement?.clientHeight||780;
      const geometry={width,height,x:rect&&rect.width?rect.left+rect.width/2:width/2,y:rect&&rect.height?rect.top+rect.height/2:height*0.28};
      const app=doc.getElementById('app'),wasInert=!!app?.inert,focus=doc.activeElement,animations=[];
      let transition=null,overlay=null,edge=null,hakiLayer=null,raf=null,timer=null,committed=false,doneResolve,ended=false;
      const done=new Promise(resolve=>{doneResolve=resolve;});
      function apply(){if(!committed){committed=true;commit();}}
      function finish(){if(ended)return;ended=true;for(const a of animations){try{a.finish();}catch(_){try{a.cancel();}catch(_){}}}transition?.skipTransition?.();doneResolve();}
      current={skip:finish,toDark};root.dataset.modeCorrupting=toDark?'enter':'leave';
      if(app){app.inert=true;app.setAttribute('aria-busy','true');}
      const announcer=doc.createElement('div');announcer.className='mode-corruption-announcer';announcer.setAttribute('role','status');announcer.textContent=(toDark?'Despertando Modo Dark com explosão de Haki.':'Restaurando modo padrão.')+' Transição de dez segundos. Escape conclui imediatamente.';doc.body.append(announcer);
      hakiLayer=doc.createElement('div');
      hakiLayer.className='haki-explosion-overlay '+(toDark?'haki-enter':'haki-leave');
      hakiLayer.setAttribute('aria-hidden','true');
      hakiLayer.innerHTML=buildHakiOverlayMarkup(geometry,toDark);
      doc.body.append(hakiLayer);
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
        overlay?.remove();edge?.remove();hakiLayer?.remove();announcer.remove();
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
