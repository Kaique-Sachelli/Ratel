(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root&&root.document)root.RatelModeTransition=api.create(root);})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const DURATION=10000;
  const TARGET_FPS=60;
  const FRAME_STEP=1000/TARGET_FPS;

  // Contorno radial de onda de choque do Tambor da Libertação (compatível com enter e leave simétricos)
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

  // Batidas rítmicas estilo "Drums of Liberation" (DOOM - DUT - DA - DA!)
  const DRUM_BEATS=[
    // Ato I — 5 vórtices cromáticos de impacto (0.0s – 5.2s)
    {t:0.00,kind:'doom',color:'#ffd83b',accent:'#ff7a00',core:'#ffffff',bg:'#0b0700',style:'solar'},
    {t:0.54,kind:'dut',color:'#ffd83b',accent:'#ff7a00',core:'#ffffff',bg:'#0b0700',style:'solar'},
    {t:1.05,kind:'doom',color:'#7dff3b',accent:'#1aff6b',core:'#eaffdc',bg:'#020703',style:'emerald'},
    {t:1.58,kind:'da',color:'#7dff3b',accent:'#1aff6b',core:'#eaffdc',bg:'#020703',style:'emerald'},
    {t:2.05,kind:'doom',color:'#14dcff',accent:'#0055ff',core:'#ffffff',bg:'#010612',style:'cyan'},
    {t:2.58,kind:'da',color:'#14dcff',accent:'#0055ff',core:'#ffffff',bg:'#010612',style:'cyan'},
    {t:3.05,kind:'doom',color:'#ff7b1a',accent:'#e0142a',core:'#fff4d1',bg:'#0c0301',style:'ember'},
    {t:3.60,kind:'dut',color:'#ff7b1a',accent:'#e0142a',core:'#fff4d1',bg:'#0c0301',style:'ember'},
    {t:4.10,kind:'doom',color:'#c94bff',accent:'#6a00ff',core:'#ffffff',bg:'#090112',style:'violet'},
    {t:4.65,kind:'da',color:'#c94bff',accent:'#6a00ff',core:'#ffffff',bg:'#090112',style:'violet'},
    // Ato II — Onda sonora flamejante + despertar (5.2s – 8.3s)
    {t:5.20,kind:'doom',color:'#ffdd2a',accent:'#ff3b14',core:'#ffffff',bg:'#060403',style:'wave'},
    {t:5.75,kind:'dut',color:'#ffdd2a',accent:'#ff3b14',core:'#ffffff',bg:'#060403',style:'wave'},
    {t:6.10,kind:'da',color:'#ffdd2a',accent:'#ff3b14',core:'#ffffff',bg:'#060403',style:'wave'},
    {t:6.45,kind:'doom',color:'#ffe247',accent:'#ff2a40',core:'#ffffff',bg:'#060303',style:'kanji'},
    {t:7.00,kind:'dut',color:'#ffe247',accent:'#ff2a40',core:'#ffffff',bg:'#060303',style:'kanji'},
    {t:7.35,kind:'da',color:'#ffe247',accent:'#ff2a40',core:'#ffffff',bg:'#060303',style:'kanji'},
    {t:7.70,kind:'doom',color:'#ffea52',accent:'#ff1e38',core:'#ffffff',bg:'#0a0202',style:'surge'},
    // Ato III — Portal luminoso + revelação final (8.3s – 10.0s)
    {t:8.30,kind:'finale',color:'#ffdf59',accent:'#ff2a48',core:'#ffffff',bg:'#040305',style:'portal'}
  ];

  // Batidas de retorno (Modo Dark → Modo Padrão): tambor desacelerando até o acorde dourado
  const LEAVE_BEATS=[
    {t:0.00,kind:'doom'},
    {t:0.95,kind:'dut'},
    {t:2.20,kind:'doom'},
    {t:3.25,kind:'dut'},
    {t:4.35,kind:'da'},
    {t:5.30,kind:'dut'},
    {t:6.55,kind:'da'},
    {t:7.80,kind:'chime'}
  ];

  // Sintetizador leve de tambor Taiko + acorde dourado via Web Audio API (100% offline, zero arquivos externos)
  function createDrumAudio(win){
    const AudioCtx=win&&(win.AudioContext||win.webkitAudioContext);
    if(!AudioCtx)return {hit(){},chime(){},close(){}};
    let ctx=null;
    try{ctx=new AudioCtx();}catch(_){return {hit(){},chime(){},close(){}};}

    function chime(){
      if(!ctx||ctx.state==='closed')return;
      try{
        if(ctx.state==='suspended')ctx.resume().catch(()=>{});
        const now=ctx.currentTime;
        // Pulso grave suave encerrando o tambor
        const sub=ctx.createOscillator();
        const subG=ctx.createGain();
        sub.type='sine';
        sub.frequency.setValueAtTime(118,now);
        sub.frequency.exponentialRampToValueAtTime(48,now+0.55);
        subG.gain.setValueAtTime(0.001,now);
        subG.gain.linearRampToValueAtTime(0.2,now+0.02);
        subG.gain.exponentialRampToValueAtTime(0.0008,now+0.7);
        sub.connect(subG);subG.connect(ctx.destination);
        sub.start(now);sub.stop(now+0.74);

        // Acorde harmônico dourado (C5 - E5 - G5 - B5) revelando o Modo Padrão
        const notes=[523.25,659.25,783.99,987.77];
        notes.forEach((freq,idx)=>{
          const osc=ctx.createOscillator();
          const gain=ctx.createGain();
          const start=now+idx*0.055;
          osc.type='sine';
          osc.frequency.setValueAtTime(freq,start);
          gain.gain.setValueAtTime(0.0008,start);
          gain.gain.linearRampToValueAtTime(0.075,start+0.08);
          gain.gain.exponentialRampToValueAtTime(0.0006,start+1.75);
          osc.connect(gain);gain.connect(ctx.destination);
          osc.start(start);osc.stop(start+1.82);
        });
      }catch(_){}
    }

    function hit(kind){
      if(kind==='chime'){chime();return;}
      if(!ctx||ctx.state==='closed')return;
      try{
        if(ctx.state==='suspended')ctx.resume().catch(()=>{});
        const now=ctx.currentTime;
        const isBig=kind==='doom'||kind==='finale';
        const isFinale=kind==='finale';

        // Corpo grave do tambor (taiko / surdo)
        const osc=ctx.createOscillator();
        const gain=ctx.createGain();
        osc.type='sine';
        const fStart=isFinale?165:isBig?142:kind==='dut'?178:205;
        const fEnd=isFinale?34:isBig?42:kind==='dut'?64:78;
        const dur=isFinale?1.15:isBig?0.46:0.24;

        osc.frequency.setValueAtTime(fStart,now);
        osc.frequency.exponentialRampToValueAtTime(fEnd,now+dur*0.75);

        gain.gain.setValueAtTime(0.001,now);
        gain.gain.linearRampToValueAtTime(isFinale?0.36:isBig?0.28:0.18,now+0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008,now+dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now+dur+0.02);

        // Harmônico de madeira / pele do tambor
        const body=ctx.createOscillator();
        const bodyGain=ctx.createGain();
        body.type='triangle';
        body.frequency.setValueAtTime(fStart*1.9,now);
        body.frequency.exponentialRampToValueAtTime(fEnd*1.5,now+0.11);
        bodyGain.gain.setValueAtTime(0.001,now);
        bodyGain.gain.linearRampToValueAtTime(isBig?0.12:0.08,now+0.004);
        bodyGain.gain.exponentialRampToValueAtTime(0.0008,now+0.13);
        body.connect(bodyGain);
        bodyGain.connect(ctx.destination);
        body.start(now);
        body.stop(now+0.15);

        // Estalo percussivo curto (baqueta na borda do tambor)
        const bufSize=Math.floor(ctx.sampleRate*0.06);
        const noiseBuf=ctx.createBuffer(1,bufSize,ctx.sampleRate);
        const ch=noiseBuf.getChannelData(0);
        for(let i=0;i<bufSize;i++)ch[i]=(Math.random()*2-1)*Math.exp(-i/(bufSize*0.24));
        const noise=ctx.createBufferSource();
        noise.buffer=noiseBuf;
        const filter=ctx.createBiquadFilter();
        filter.type='bandpass';
        filter.frequency.setValueAtTime(isBig?620:980,now);
        filter.Q.setValueAtTime(1.4,now);
        const nGain=ctx.createGain();
        nGain.gain.setValueAtTime(isBig?0.16:0.11,now);
        nGain.gain.exponentialRampToValueAtTime(0.001,now+0.06);
        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(ctx.destination);
        noise.start(now);
      }catch(_){}
    }

    function close(){
      if(ctx&&ctx.state!=='closed'){
        try{ctx.close().catch(()=>{});}catch(_){}
      }
      ctx=null;
    }
    return {hit,chime,close};
  }

  // Renderizador 60 FPS do Tambor da Libertação (Entrada Dark e Saída para Modo Padrão)
  function startDrumCanvasAnimation({win,canvas,geometry,toDark}){
    const ctx=canvas&&typeof canvas.getContext==='function'?canvas.getContext('2d'):null;
    if(!ctx||typeof win.requestAnimationFrame!=='function')return {stop(){}};

    const audio=createDrumAudio(win);
    const dpr=Math.min(1.5,win.devicePixelRatio||1);
    const W=geometry.width||1140;
    const H=geometry.height||780;
    canvas.width=Math.round(W*dpr);
    canvas.height=Math.round(H*dpr);

    // Partículas de ambiente/faíscas pré-alocadas
    const sparks=Array.from({length:64},(_,i)=>({
      a:(i/64)*Math.PI*2+(i%5)*0.11,
      r:0.14+((i*0.61803)%1)*0.82,
      s:1.4+(i%4)*1.1,
      v:0.25+((i*0.3819)%1)*0.75
    }));

    const startTime=(win.performance?.now?.()||Date.now());
    let rafId=null;
    let lastDraw=0;
    let stopped=false;
    let nextBeatIdx=0;
    let lastBeatTime=0;
    let lastBeatKind='doom';

    function drawVortexStage(sec,stageSec,stageDur,cfg,beatPulse){
      const cx=W*0.5;
      const cy=H*0.5;
      const maxR=Math.hypot(W,H)*0.68;
      const stageP=Math.max(0,Math.min(1,stageSec/stageDur));
      const shake=beatPulse*14;
      const sx=(Math.sin(sec*95)*shake);
      const sy=(Math.cos(sec*112)*shake);

      // Fundo preto profundo com leve vinheta da cor da batida
      ctx.fillStyle=cfg.bg;
      ctx.fillRect(0,0,W,H);

      ctx.save();
      ctx.translate(cx+sx,cy+sy);

      const isCompact=cfg.style==='emerald'||cfg.style==='ember';
      const baseScale=isCompact
        ?(0.26+Math.sin(stageP*Math.PI)*0.22+beatPulse*0.18)
        :(0.48+stageP*0.62+beatPulse*0.24);
      const outerR=maxR*baseScale;

      // Clarão radial de impacto atrás dos anéis
      const bgGrad=ctx.createRadialGradient(0,0,outerR*0.04,0,0,outerR*1.28);
      bgGrad.addColorStop(0,cfg.core);
      bgGrad.addColorStop(0.32,cfg.color);
      bgGrad.addColorStop(0.68,cfg.accent);
      bgGrad.addColorStop(1,'rgba(0,0,0,0)');
      ctx.globalAlpha=isCompact?0.85:0.95;
      ctx.fillStyle=bgGrad;
      ctx.beginPath();
      ctx.arc(0,0,outerR*1.28,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha=1;

      // Partículas de energia ao fundo (efeito estilo anime)
      for(const sp of sparks){
        const ang=sp.a+sec*0.4*sp.v;
        const dist=maxR*(0.18+((sp.r+stageP*0.35)%0.85));
        ctx.fillStyle=sp.s>3?cfg.core:cfg.color;
        ctx.globalAlpha=0.35+beatPulse*0.45;
        ctx.beginPath();
        ctx.arc(Math.cos(ang)*dist,Math.sin(ang)*dist,sp.s*(0.8+beatPulse*0.6),0,Math.PI*2);
        ctx.fill();
      }
      ctx.globalAlpha=1;

      // Raios elétricos radiais (destaque na batida verde neon / roxa)
      if(cfg.style==='emerald'||cfg.style==='violet'||cfg.style==='cyan'){
        const boltCount=cfg.style==='emerald'?5:9;
        for(let b=0;b<boltCount;b++){
          const ang=(b/boltCount)*Math.PI*2+sec*0.85+b*0.7;
          ctx.beginPath();
          let px=Math.cos(ang)*(outerR*0.42);
          let py=Math.sin(ang)*(outerR*0.42);
          ctx.moveTo(px,py);
          for(let k=1;k<=7;k++){
            const frac=k/7;
            const d=outerR*(0.42+frac*(cfg.style==='emerald'?1.15:0.95));
            const jit=Math.sin(sec*28+b*4.3+k*3.1)*(18+frac*26);
            px=Math.cos(ang)*d+Math.cos(ang+Math.PI/2)*jit;
            py=Math.sin(ang)*d+Math.sin(ang+Math.PI/2)*jit;
            ctx.lineTo(px,py);
          }
          ctx.strokeStyle=cfg.color;
          ctx.lineWidth=cfg.style==='emerald'?4.5:3.2;
          ctx.lineCap='round';
          ctx.stroke();
          ctx.strokeStyle=cfg.core;
          ctx.lineWidth=1.4;
          ctx.stroke();
        }
      }

      // Coroa de espigões sonoros / batida de tambor ao redor (destaque na batida laranja/carmesim)
      if(cfg.style==='ember'||cfg.style==='emerald'){
        const spikes=84;
        const ringR=outerR*(cfg.style==='ember'?0.92:0.78);
        ctx.strokeStyle=cfg.style==='ember'?cfg.accent:cfg.color;
        ctx.lineWidth=cfg.style==='ember'?3.2:2.6;
        ctx.beginPath();
        for(let i=0;i<spikes;i++){
          const a=(i/spikes)*Math.PI*2+sec*0.5;
          const wave=Math.abs(Math.sin(i*0.65+sec*14)*Math.cos(i*0.3-sec*9));
          const len=(10+wave*32)*(0.7+beatPulse*0.9);
          const r1=ringR;
          const r2=ringR+len;
          ctx.moveTo(Math.cos(a)*r1,Math.sin(a)*r1);
          ctx.lineTo(Math.cos(a)*r2,Math.sin(a)*r2);
        }
        ctx.stroke();
      }

      // Anéis concêntricos de vórtice espiral (trademark do vídeo!)
      const ringCount=isCompact?11:18;
      const spinDir=cfg.style==='cyan'||cfg.style==='violet'?-1:1;
      for(let r=0;r<ringCount;r++){
        const frac=(r+1)/ringCount;
        const rad=outerR*Math.pow(frac,1.08);
        const segs=4+(r%4);
        const rot=sec*(2.4+frac*2.8)*spinDir+r*0.9;
        ctx.save();
        ctx.rotate(rot);
        if(cfg.style==='ember')ctx.scale(1.14,0.88);
        for(let s=0;s<segs;s++){
          const a0=(s/segs)*Math.PI*2;
          const span=(Math.PI*2/segs)*(0.45+0.34*Math.sin(r*1.7+s+sec*6));
          ctx.beginPath();
          ctx.arc(0,0,rad,a0,a0+span);
          ctx.strokeStyle=r%3===0?cfg.bg:r%2===0?cfg.core:cfg.accent;
          ctx.lineWidth=(isCompact?4.5:7.5)*(0.45+frac*0.85)*(0.85+beatPulse*0.35);
          ctx.lineCap='round';
          ctx.stroke();
        }
        ctx.restore();
      }

      // Núcleo branco incandescente pulsando como pele de tambor
      const coreR=outerR*(isCompact?0.36:0.52)*(0.9+beatPulse*0.22);
      const coreGrad=ctx.createRadialGradient(0,0,0,0,0,coreR);
      coreGrad.addColorStop(0,'#ffffff');
      coreGrad.addColorStop(0.58,cfg.core);
      coreGrad.addColorStop(0.86,cfg.color);
      coreGrad.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=coreGrad;
      ctx.beginPath();
      ctx.arc(0,0,coreR,0,Math.PI*2);
      ctx.fill();

      // Onda de choque fina expandindo na borda de cada batida
      const shockR=outerR*(0.45+(1-beatPulse)*1.15);
      ctx.strokeStyle=cfg.core;
      ctx.globalAlpha=beatPulse*0.75;
      ctx.lineWidth=3+beatPulse*6;
      ctx.beginPath();
      ctx.arc(0,0,shockR,0,Math.PI*2);
      ctx.stroke();

      ctx.restore();
    }

    function drawWaveformStage(sec,stageSec,beatPulse){
      // Fundo escuro com névoa esmeralda/dourada sutil igual 0:05–0:09 do vídeo
      ctx.fillStyle='#050404';
      ctx.fillRect(0,0,W,H);

      const isKanji=sec>=6.35&&sec<7.65;
      const isSurge=sec>=7.65;
      const surgeP=isSurge?Math.min(1,(sec-7.65)/0.65):0;

      // Névoa orgânica de fundo (verde-musgo/âmbar bem escuro igual ao vídeo)
      const mist=ctx.createRadialGradient(W*0.5,H*0.5,40,W*0.5,H*0.5,W*0.55);
      mist.addColorStop(0,isSurge?'rgba(255,90,0,0.42)':'rgba(95,140,35,0.26)');
      mist.addColorStop(0.55,isSurge?'rgba(190,20,0,0.28)':'rgba(40,65,15,0.16)');
      mist.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=mist;
      ctx.fillRect(0,0,W,H);

      const cy=H*0.5;
      const shakeY=Math.sin(sec*90)*beatPulse*9;
      const samples=120;
      const baseAmp=isSurge
        ?H*(0.36+surgeP*0.24)
        :H*(0.18+beatPulse*0.22);

      // Função de onda sismográfica / batida de tambor
      const buildWavePath=(ampScale,phaseShift)=>{
        ctx.beginPath();
        for(let i=0;i<=samples;i++){
          const u=i/samples;
          const x=u*W;
          const env=isSurge?1:(0.35+0.65*Math.sin(u*Math.PI));
          const n1=Math.sin(u*44+sec*22+phaseShift);
          const n2=Math.sin(u*97-sec*31+phaseShift*1.7)*0.65;
          const n3=Math.cos(u*163+sec*47)*0.4;
          const spike=Math.pow(Math.abs(Math.sin(u*14+sec*8)),3)*1.15;
          const y=cy+shakeY+(n1+n2+n3)*baseAmp*ampScale*env*(0.55+spike);
          if(i===0)ctx.moveTo(x,y);
          else ctx.lineTo(x,y);
        }
      };

      // Camada 1: halo flamejante vermelho-laranja
      ctx.save();
      ctx.lineJoin='round';
      ctx.lineCap='round';
      buildWavePath(1.16,0.4);
      ctx.strokeStyle='#d91e00';
      ctx.lineWidth=isSurge?26:18;
      ctx.globalAlpha=0.72;
      ctx.stroke();

      // Camada 2: fogo laranja vivo
      buildWavePath(1.06,0.15);
      ctx.strokeStyle='#ff8800';
      ctx.lineWidth=isSurge?16:11;
      ctx.globalAlpha=0.92;
      ctx.stroke();

      // Camada 3: núcleo elétrico amarelo-branco incandescente
      buildWavePath(0.98,0);
      ctx.strokeStyle='#fff36e';
      ctx.lineWidth=isSurge?8:5.5;
      ctx.globalAlpha=1;
      ctx.stroke();

      // Faíscas/gotas de energia subindo da onda
      for(let i=0;i<36;i++){
        const u=((i*0.61803+sec*0.18)%1);
        const fx=u*W;
        const fy=cy+Math.sin(i*3.7+sec*16)*(baseAmp*0.95);
        ctx.fillStyle=i%2===0?'#ffea66':'#ff5a14';
        ctx.globalAlpha=0.55+beatPulse*0.4;
        ctx.fillRect(fx,fy-8,3.2,16+beatPulse*14);
      }

      // Inscrição flamejante "解放のドラム" + "RATEL · MODO DARK" emergindo na onda (0:07–0:08)
      if(isKanji){
        const kP=Math.min(1,(sec-6.35)/0.38);
        const kScale=0.82+kP*0.22+beatPulse*0.09;
        ctx.save();
        ctx.translate(W*0.5,cy+shakeY);
        ctx.scale(kScale,kScale*(1+beatPulse*0.08));
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.globalAlpha=Math.min(1,kP*1.4);

        // Glow vermelho-dourado estilo caligrafia em chamas
        ctx.font='900 '+Math.round(Math.min(W*0.125,134))+'px "Yu Gothic UI","Meiryo","Segoe UI",sans-serif';
        ctx.lineWidth=14;
        ctx.strokeStyle='#b81400';
        ctx.strokeText('解放のドラム',0,-8);
        ctx.lineWidth=6;
        ctx.strokeStyle='#ff7b00';
        ctx.strokeText('解放のドラム',0,-8);
        ctx.fillStyle='#fff48a';
        ctx.fillText('解放のドラム',0,-8);

        ctx.font='800 '+Math.round(Math.min(W*0.026,24))+'px Consolas,Manrope,sans-serif';
        ctx.letterSpacing='6px';
        ctx.fillStyle='#ffffff';
        ctx.strokeStyle='#ff2442';
        ctx.lineWidth=4;
        ctx.strokeText('RATEL  ·  MODO DARK',0,Math.min(H*0.14,88));
        ctx.fillText('RATEL  ·  MODO DARK',0,Math.min(H*0.14,88));
        ctx.restore();
      }

      // Clímax de onda vertical preenchendo a tela toda (0:09 do vídeo)
      if(isSurge){
        ctx.globalAlpha=0.45+surgeP*0.5;
        const bars=42;
        for(let b=0;b<bars;b++){
          const bx=(b/bars)*W;
          const bw=W/bars+2;
          const bh=H*(0.55+0.45*Math.abs(Math.sin(b*1.9+sec*28)));
          const g=ctx.createLinearGradient(0,cy-bh*0.5,0,cy+bh*0.5);
          g.addColorStop(0,'rgba(220,25,0,0)');
          g.addColorStop(0.2,'#ff6a00');
          g.addColorStop(0.5,'#fff482');
          g.addColorStop(0.8,'#ff6a00');
          g.addColorStop(1,'rgba(220,25,0,0)');
          ctx.fillStyle=g;
          ctx.fillRect(bx,cy-bh*0.5,bw,bh);
        }
      }
      ctx.restore();
    }

    function drawPortalStage(sec,stageSec,stageDur,beatPulse){
      const p=Math.max(0,Math.min(1,stageSec/stageDur));
      // Revelação suave nos últimos 28% do portal para revelar o Modo Dark real por baixo
      const fadeOut=p>0.72?1-((p-0.72)/0.28):1;
      const cx=W*0.5;
      const cy=H*0.5;

      ctx.save();
      ctx.globalAlpha=Math.max(0,fadeOut);
      ctx.fillStyle='#040305';
      ctx.fillRect(0,0,W,H);

      // Silhuetas de profundidade nas laterais do portal (como os monólitos/livros do vídeo 0:10)
      const doorW=Math.min(W*0.18,190)*(1+Math.pow(p,2.4)*4.2);
      const doorH=Math.min(H*0.56,430)*(1+Math.pow(p,2.4)*1.6);

      // Raios dourados em X diagonal saindo do portal (marca registrada de 0:10–0:11!)
      const rayAlpha=Math.max(0,1-p*0.45);
      const diagAngles=[0.52,Math.PI-0.52,-0.52,-Math.PI+0.52];
      for(const ang of diagAngles){
        ctx.save();
        ctx.translate(cx,cy);
        ctx.rotate(ang);
        const rayLen=Math.hypot(W,H)*0.85;
        const rayW=48+beatPulse*42+p*30;
        const rg=ctx.createLinearGradient(0,0,rayLen,0);
        rg.addColorStop(0,'rgba(255,250,210,'+(0.95*rayAlpha)+')');
        rg.addColorStop(0.32,'rgba(255,190,45,'+(0.75*rayAlpha)+')');
        rg.addColorStop(0.7,'rgba(255,64,86,'+(0.28*rayAlpha)+')');
        rg.addColorStop(1,'rgba(255,40,60,0)');
        ctx.fillStyle=rg;
        ctx.beginPath();
        ctx.moveTo(0,-rayW*0.18);
        ctx.lineTo(rayLen,-rayW);
        ctx.lineTo(rayLen,rayW);
        ctx.lineTo(0,rayW*0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Linhas horizontais de luz veloz rasgando o fundo
      ctx.strokeStyle='rgba(255,222,120,0.45)';
      ctx.lineWidth=1.8;
      for(let i=0;i<14;i++){
        const y=H*(0.18+(i/14)*0.64);
        const side=i%2===0?1:-1;
        const x1=cx+side*(doorW*0.58+((i*37)%90));
        const x2=x1+side*(90+((i*53)%180));
        ctx.beginPath();
        ctx.moveTo(x1,y);
        ctx.lineTo(x2,y);
        ctx.stroke();
      }

      // Glow central do portal luminoso
      const portalGlow=ctx.createRadialGradient(cx,cy,doorW*0.2,cx,cy,Math.max(doorW,doorH)*0.95);
      portalGlow.addColorStop(0,'rgba(255,255,240,1)');
      portalGlow.addColorStop(0.45,'rgba(255,205,70,0.65)');
      portalGlow.addColorStop(0.8,'rgba(255,64,86,0.22)');
      portalGlow.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=portalGlow;
      ctx.fillRect(0,0,W,H);

      // Porta retangular incandescente no centro
      ctx.fillStyle='#fffdf0';
      ctx.shadowColor='#ffb72b';
      ctx.shadowBlur=44;
      ctx.fillRect(cx-doorW*0.5,cy-doorH*0.5,doorW,doorH);
      ctx.shadowBlur=0;

      // Placas superior e inferior do portal ("RATEL" / "MODO DARK") antes da abertura total
      if(p<0.68){
        const tagAlpha=1-Math.max(0,(p-0.45)/0.23);
        ctx.save();
        ctx.globalAlpha=tagAlpha*fadeOut;
        ctx.font='700 13px Consolas,Manrope,sans-serif';
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.fillStyle='#ffe8a3';
        ctx.fillText('R A T E L',cx,cy-doorH*0.5-20);
        ctx.fillStyle='#ff7c90';
        ctx.fillText('M O D O   D A R K',cx,cy+doorH*0.5+22);
        ctx.restore();
      }
      ctx.restore();
    }

    // Saída Ato I (0.0s – 2.2s): Portal carmesim fechando e retraindo os 4 fachos em X
    function drawLeavePortalSeal(sec,stageSec,stageDur,beatPulse){
      const p=Math.max(0,Math.min(1,stageSec/stageDur));
      const inv=1-p;
      const cx=W*0.5;
      const cy=H*0.5;

      ctx.save();
      ctx.fillStyle='#080408';
      ctx.fillRect(0,0,W,H);

      const doorW=Math.max(4,Math.min(W*0.72,760)*Math.pow(inv,1.75));
      const doorH=Math.max(22,Math.min(H*0.74,560)*(0.25+0.75*Math.pow(inv,0.85)));

      // 4 fachos diagonais recuando de volta para o centro do portal
      const diagAngles=[0.52,Math.PI-0.52,-0.52,-Math.PI+0.52];
      for(const ang of diagAngles){
        ctx.save();
        ctx.translate(cx,cy);
        ctx.rotate(ang);
        const rayLen=Math.hypot(W,H)*0.78*Math.pow(inv,0.72);
        const rayW=(24+beatPulse*34)*inv;
        const rg=ctx.createLinearGradient(0,0,Math.max(10,rayLen),0);
        rg.addColorStop(0,'rgba(255,244,200,0.92)');
        rg.addColorStop(0.38,'rgba(255,88,96,0.72)');
        rg.addColorStop(0.75,'rgba(232,163,23,0.32)');
        rg.addColorStop(1,'rgba(232,163,23,0)');
        ctx.fillStyle=rg;
        ctx.beginPath();
        ctx.moveTo(0,-rayW*0.2);
        ctx.lineTo(rayLen,-rayW);
        ctx.lineTo(rayLen,rayW);
        ctx.lineTo(0,rayW*0.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Glow central fechando
      const glowR=Math.max(doorW,doorH)*(0.7+beatPulse*0.35);
      const glow=ctx.createRadialGradient(cx,cy,4,cx,cy,Math.max(24,glowR));
      glow.addColorStop(0,'rgba(255,248,225,0.95)');
      glow.addColorStop(0.42,'rgba(255,64,86,0.52)');
      glow.addColorStop(0.78,'rgba(232,163,23,0.22)');
      glow.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=glow;
      ctx.fillRect(0,0,W,H);

      // Porta vertical estreitando até virar fenda dourada
      ctx.fillStyle=p>0.75?'#ffe69c':'#fff5f7';
      ctx.shadowColor=p>0.65?'#E8A317':'#ff3052';
      ctx.shadowBlur=34;
      ctx.fillRect(cx-doorW*0.5,cy-doorH*0.5,doorW,doorH);
      ctx.shadowBlur=0;

      // Placas "RATEL" / "SELANDO MODO DARK"
      ctx.font='700 13px Consolas,Manrope,sans-serif';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.globalAlpha=Math.sin(Math.min(1,p*1.15)*Math.PI);
      ctx.fillStyle='#ff8fa1';
      ctx.fillText('S E L A N D O   M O D O   D A R K',cx,cy-doorH*0.5-22);
      ctx.fillStyle='#ffd97a';
      ctx.fillText('R E T O R N A N D O   A O   P A D R Ã O',cx,cy+doorH*0.5+24);
      ctx.restore();
    }

    // Saída Ato II (2.2s – 5.3s): Onda sonora desacelerando do carmesim ao dourado mel
    function drawLeaveCoolingWave(sec,stageSec,stageDur,beatPulse){
      const p=Math.max(0,Math.min(1,stageSec/stageDur));
      const calm=1-p;
      const cy=H*0.5;

      ctx.save();
      ctx.fillStyle='#090608';
      ctx.fillRect(0,0,W,H);

      // Interpolação suave de cor: Carmesim (#ff2846) → Mel Dourado (#E8A317)
      const rCol=Math.round(255*(1-p)+232*p);
      const gCol=Math.round(40*(1-p)+163*p);
      const bCol=Math.round(70*(1-p)+23*p);
      const mainStroke='rgb('+rCol+','+gCol+','+bCol+')';

      // Brilho ambiente aquecendo para o âmbar calmo
      const mist=ctx.createRadialGradient(W*0.5,cy,30,W*0.5,cy,W*0.52);
      mist.addColorStop(0,'rgba('+rCol+','+gCol+','+bCol+','+(0.28+beatPulse*0.14)+')');
      mist.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=mist;
      ctx.fillRect(0,0,W,H);

      const samples=120;
      const speed=18*(0.35+0.65*calm);
      const baseAmp=H*(0.03+0.26*Math.pow(calm,1.15)+beatPulse*0.14*calm);

      const buildWave=(ampScale,phase)=>{
        ctx.beginPath();
        for(let i=0;i<=samples;i++){
          const u=i/samples;
          const x=u*W;
          const env=0.28+0.72*Math.sin(u*Math.PI);
          const n1=Math.sin(u*32-sec*speed+phase);
          const n2=Math.sin(u*74+sec*speed*1.3+phase)*0.5*calm;
          const n3=Math.cos(u*120-sec*speed*1.7)*0.25*calm;
          const y=cy+(n1+n2+n3)*baseAmp*ampScale*env;
          if(i===0)ctx.moveTo(x,y);
          else ctx.lineTo(x,y);
        }
      };

      ctx.lineJoin='round';
      ctx.lineCap='round';
      buildWave(1.14,0.3);
      ctx.strokeStyle=mainStroke;
      ctx.lineWidth=16*(0.55+0.45*calm);
      ctx.globalAlpha=0.55;
      ctx.stroke();

      buildWave(1.02,0.1);
      ctx.strokeStyle='#ffb938';
      ctx.lineWidth=8*(0.6+0.4*calm);
      ctx.globalAlpha=0.88;
      ctx.stroke();

      buildWave(0.96,0);
      ctx.strokeStyle='#fff7d1';
      ctx.lineWidth=3.6;
      ctx.globalAlpha=1;
      ctx.stroke();

      // Brasas douradas subindo lentamente conforme a onda esfria
      for(let i=0;i<40;i++){
        const u=((i*0.61803)%1);
        const drift=((sec*0.24+i*0.17)%1);
        const ex=u*W+Math.sin(sec*2+i)*18;
        const ey=cy+H*0.28-drift*H*0.68;
        ctx.fillStyle=i%3===0?'#fff3b0':mainStroke;
        ctx.globalAlpha=Math.sin(drift*Math.PI)*(0.4+0.45*p);
        ctx.beginPath();
        ctx.arc(ex,ey,1.6+(i%3)*1.1,0,Math.PI*2);
        ctx.fill();
      }

      // Caligrafia calma "静寂の帰還" + "RATEL · MODO PADRÃO" no meio do resfriamento
      const textAlpha=Math.sin(Math.min(1,Math.max(0,(p-0.12)/0.78))*Math.PI);
      if(textAlpha>0.02){
        ctx.save();
        ctx.translate(W*0.5,cy);
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.globalAlpha=textAlpha*0.95;

        ctx.font='800 '+Math.round(Math.min(W*0.105,112))+'px "Yu Gothic UI","Meiryo","Segoe UI",sans-serif';
        ctx.lineWidth=10;
        ctx.strokeStyle='rgba('+rCol+','+gCol+','+bCol+',0.85)';
        ctx.strokeText('静寂の帰還',0,-10);
        ctx.fillStyle='#fff6d4';
        ctx.fillText('静寂の帰還',0,-10);

        ctx.font='700 '+Math.round(Math.min(W*0.024,22))+'px Consolas,Manrope,sans-serif';
        ctx.fillStyle='#ffd97a';
        ctx.fillText('RATEL  ·  MODO PADRÃO',0,Math.min(H*0.13,78));
        ctx.restore();
      }
      ctx.restore();
    }

    // Saída Ato III-A (5.3s – 7.8s): Vórtice cromático reverso contraindo de volta para o mascote Ratel
    function drawLeaveReverseVortex(sec,stageSec,stageDur,beatPulse){
      const p=Math.max(0,Math.min(1,stageSec/stageDur));
      const inv=1-p;
      const cx=W*0.5+(geometry.x-W*0.5)*Math.pow(p,1.4);
      const cy=H*0.5+(geometry.y-H*0.5)*Math.pow(p,1.4);
      const maxR=Math.hypot(W,H)*0.68;
      const outerR=Math.max(38,maxR*(0.12+0.88*Math.pow(inv,1.25))+beatPulse*36*inv);

      ctx.save();
      ctx.fillStyle='#0a0808';
      ctx.fillRect(0,0,W,H);
      ctx.translate(cx,cy);

      // Partículas sendo puxadas de volta para o selo central
      for(const sp of sparks){
        const ang=sp.a-sec*(1.2+p*2.6)*sp.v;
        const dist=maxR*sp.r*Math.pow(inv,0.9);
        ctx.fillStyle=p>0.55?'#ffd966':'#ff4c6a';
        ctx.globalAlpha=0.35+0.55*inv;
        ctx.beginPath();
        ctx.arc(Math.cos(ang)*dist,Math.sin(ang)*dist,sp.s*(0.6+0.6*inv),0,Math.PI*2);
        ctx.fill();
      }
      ctx.globalAlpha=1;

      // Clarão central condensando energia carmesim → dourada
      const coreGrad=ctx.createRadialGradient(0,0,4,0,0,outerR*1.15);
      coreGrad.addColorStop(0,'#ffffff');
      coreGrad.addColorStop(0.28,'#ffe37a');
      coreGrad.addColorStop(0.62,p>0.48?'rgba(232,163,23,0.75)':'rgba(255,64,86,0.75)');
      coreGrad.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=coreGrad;
      ctx.beginPath();
      ctx.arc(0,0,outerR*1.15,0,Math.PI*2);
      ctx.fill();

      // Anéis espiralados girando no sentido anti-horário (recolhimento)
      const palette=['#c94bff','#ff4056','#ff8c24','#E8A317','#fff3b0'];
      const ringCount=14;
      for(let r=0;r<ringCount;r++){
        const frac=(r+1)/ringCount;
        const rad=outerR*frac;
        const colIdx=Math.min(palette.length-1,Math.floor(p*palette.length*0.7+(1-frac)*2));
        const rot=-sec*(2.6+frac*2.4)-r*0.85;
        ctx.save();
        ctx.rotate(rot);
        const segs=4+(r%3);
        for(let s=0;s<segs;s++){
          const a0=(s/segs)*Math.PI*2;
          const span=(Math.PI*2/segs)*0.58;
          ctx.beginPath();
          ctx.arc(0,0,rad,a0,a0+span);
          ctx.strokeStyle=r%2===0?palette[colIdx]:'#fff7d6';
          ctx.lineWidth=(3+frac*5.5)*(0.5+0.5*inv);
          ctx.lineCap='round';
          ctx.stroke();
        }
        ctx.restore();
      }

      // Núcleo dourado condensado pronto para o amanhecer
      const orbR=24+p*22+beatPulse*14;
      const orbG=ctx.createRadialGradient(0,0,0,0,0,orbR);
      orbG.addColorStop(0,'#ffffff');
      orbG.addColorStop(0.55,'#ffe074');
      orbG.addColorStop(1,'rgba(232,163,23,0)');
      ctx.fillStyle=orbG;
      ctx.beginPath();
      ctx.arc(0,0,orbR,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    }

    // Saída Ato III-B (7.8s – 10.0s): Amanhecer Dourado expandindo do mascote e revelando o Modo Padrão
    function drawLeaveGoldenDawn(sec,stageSec,stageDur,beatPulse){
      const p=Math.max(0,Math.min(1,stageSec/stageDur));
      const eased=1-Math.pow(1-p,2.6);
      const fadeOut=p>0.55?1-((p-0.55)/0.45):1;
      const cx=geometry.x||W*0.5;
      const cy=geometry.y||H*0.32;
      const maxR=Math.hypot(W,H)*1.12;

      ctx.save();
      ctx.globalAlpha=Math.max(0,fadeOut);

      // Fundo escuro clareando suavemente para o brilho dourado antes de revelar a interface
      ctx.fillStyle='rgba(12,10,9,'+(1-p*0.85).toFixed(3)+')';
      ctx.fillRect(0,0,W,H);

      // Halo solar quente expandindo do mascote
      const dawnR=Math.max(40,maxR*eased);
      const dawnG=ctx.createRadialGradient(cx,cy,dawnR*0.08,cx,cy,dawnR);
      dawnG.addColorStop(0,'rgba(255,252,235,'+(0.92*(1-p*0.55))+')');
      dawnG.addColorStop(0.38,'rgba(248,195,68,'+(0.68*(1-p*0.45))+')');
      dawnG.addColorStop(0.74,'rgba(232,163,23,'+(0.28*(1-p*0.3))+')');
      dawnG.addColorStop(1,'rgba(232,163,23,0)');
      ctx.fillStyle=dawnG;
      ctx.beginPath();
      ctx.arc(cx,cy,dawnR,0,Math.PI*2);
      ctx.fill();

      // 3 anéis dourados sedosos irradiando com serenidade
      for(let k=0;k<3;k++){
        const kp=Math.max(0,Math.min(1,p*1.25-k*0.14));
        const kr=Math.max(10,maxR*Math.pow(kp,0.85));
        ctx.strokeStyle=k===0?'#fff7d1':'#E8A317';
        ctx.lineWidth=(5-k*1.2)*(1-kp*0.65);
        ctx.globalAlpha=Math.max(0,(1-kp)*0.85*fadeOut);
        ctx.beginPath();
        ctx.arc(cx,cy,kr,0,Math.PI*2);
        ctx.stroke();
      }

      // Poeira estelar dourada acompanhando a onda de amanhecer
      for(const sp of sparks){
        const ang=sp.a+sec*0.22;
        const dist=dawnR*(0.3+sp.r*0.65);
        ctx.fillStyle=sp.s>3?'#ffffff':'#ffdf78';
        ctx.globalAlpha=Math.max(0,(1-p*0.7)*0.75*fadeOut);
        ctx.beginPath();
        ctx.arc(cx+Math.cos(ang)*dist,cy+Math.sin(ang)*dist,sp.s*(0.7+beatPulse*0.5),0,Math.PI*2);
        ctx.fill();
      }

      ctx.restore();
    }

    function frame(now){
      if(stopped)return;
      rafId=win.requestAnimationFrame(frame);
      if(lastDraw&&now-lastDraw<FRAME_STEP-0.8)return;
      lastDraw=now;

      const sec=Math.max(0,(now-startTime)/1000);
      if(sec>DURATION/1000+0.1){
        stopped=true;
        return;
      }

      // Dispara as batidas sincronizadas (entrada ou saída)
      const beatTrack=toDark?DRUM_BEATS:LEAVE_BEATS;
      while(nextBeatIdx<beatTrack.length&&sec>=beatTrack[nextBeatIdx].t){
        const b=beatTrack[nextBeatIdx++];
        lastBeatTime=b.t;
        lastBeatKind=b.kind;
        audio.hit(b.kind);
      }

      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,W,H);

      const sinceBeat=Math.max(0,sec-lastBeatTime);
      const decay=lastBeatKind==='doom'||lastBeatKind==='finale'||lastBeatKind==='chime'?0.44:0.28;
      const beatPulse=Math.exp(-sinceBeat/decay);

      if(!toDark){
        if(sec<2.20){
          drawLeavePortalSeal(sec,sec,2.20,beatPulse);
        }else if(sec<5.30){
          drawLeaveCoolingWave(sec,sec-2.20,3.10,beatPulse);
        }else if(sec<7.80){
          drawLeaveReverseVortex(sec,sec-5.30,2.50,beatPulse);
        }else{
          drawLeaveGoldenDawn(sec,sec-7.80,2.20,beatPulse);
        }
        return;
      }

      if(sec<1.05){
        drawVortexStage(sec,sec,1.05,DRUM_BEATS[0],beatPulse);
      }else if(sec<2.05){
        drawVortexStage(sec,sec-1.05,1.00,DRUM_BEATS[2],beatPulse);
      }else if(sec<3.05){
        drawVortexStage(sec,sec-2.05,1.00,DRUM_BEATS[4],beatPulse);
      }else if(sec<4.10){
        drawVortexStage(sec,sec-3.05,1.05,DRUM_BEATS[6],beatPulse);
      }else if(sec<5.20){
        drawVortexStage(sec,sec-4.10,1.10,DRUM_BEATS[8],beatPulse);
      }else if(sec<8.30){
        drawWaveformStage(sec,sec-5.20,beatPulse);
      }else{
        drawPortalStage(sec,sec-8.30,1.70,beatPulse);
      }
    }

    rafId=win.requestAnimationFrame(frame);
    return {
      stop(){
        stopped=true;
        if(rafId!=null&&typeof win.cancelAnimationFrame==='function'){
          win.cancelAnimationFrame(rafId);
        }
        audio.close();
      }
    };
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
      let transition=null,overlay=null,edge=null,hakiLayer=null,drumCtrl=null,raf=null,timer=null,committed=false,doneResolve,ended=false;
      const done=new Promise(resolve=>{doneResolve=resolve;});
      function apply(){if(!committed){committed=true;commit();}}
      function finish(){if(ended)return;ended=true;drumCtrl?.stop?.();for(const a of animations){try{a.finish();}catch(_){try{a.cancel();}catch(_){}}}transition?.skipTransition?.();doneResolve();}
      current={skip:finish,toDark};root.dataset.modeCorrupting=toDark?'enter':'leave';
      if(app){app.inert=true;app.setAttribute('aria-busy','true');}
      const announcer=doc.createElement('div');announcer.className='mode-corruption-announcer';announcer.setAttribute('role','status');announcer.textContent=(toDark?'Despertando Modo Dark ao som dos Tambores da Libertação.':'Restaurando modo padrão.')+' Transição de dez segundos. Escape conclui imediatamente.';doc.body.append(announcer);

      hakiLayer=doc.createElement('div');
      hakiLayer.className='haki-explosion-overlay '+(toDark?'haki-enter drum-enter':'haki-leave drum-leave');
      hakiLayer.setAttribute('aria-hidden','true');
      const drumCanvas=doc.createElement('canvas');
      drumCanvas.className='drum-canvas';
      hakiLayer.append?.(drumCanvas);
      doc.body.append(hakiLayer);
      drumCtrl=startDrumCanvasAnimation({win,canvas:drumCanvas,geometry,toDark});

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
        drumCtrl?.stop?.();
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
  return {create,shape,frames,duration:DURATION,beats:DRUM_BEATS,leaveBeats:LEAVE_BEATS};
});
