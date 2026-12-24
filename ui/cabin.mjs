import {FIELD,clamp} from '../game/config.mjs';

// D-space tokens.layout. Measurements are CSS pixels inside the safe area.
const layout={hudMin:48,hudMax:72,hudRatio:.134,bandMin:52,bandMax:92,bandRatio:.19,
  cellMin:44,gameMax:520,trayRatio:4/6};
export function cabinSize(width,height){
  const L=layout,a=FIELD.width/FIELD.height,minTray=L.cellMin*6;
  let w=Math.min(width,L.gameMax);
  let hud=clamp(w*L.hudRatio,L.hudMin,L.hudMax),band=clamp(w*L.bandRatio,L.bandMin,L.bandMax);
  const free=height-hud-band;
  let trayW=Math.min(w,Math.max(minTray,(free-Math.min(w,288)/a)/L.trayRatio));
  let arena=Math.min(free-trayW*L.trayRatio,w/a+.12*w);
  let left=w,mode='portrait';
  if(Math.min(w,arena*a)<252){
    hud=band=L.cellMin;
    trayW=minTray;
    arena=height-hud-band-trayW*L.trayRatio;
    mode='narrow';
  }
  if(width>height || w<minTray || arena*a<207){
    hud=48;
    arena=height-hud;
    trayW=Math.min(L.gameMax,Math.max(minTray,width*.46),1.5*(arena-60),width-8-207);
    if(trayW<minTray || arena*a<207)return {mode:'blocked'};
    left=Math.min(width-trayW-8,arena*a+64);
    w=left+8+trayW;
    band=Math.min(L.bandMax,arena-trayW*L.trayRatio);
    mode='split';
  }
  const tray=trayW*L.trayRatio;
  const worldW=Math.min(left,arena*a);
  return {mode,w,hud,band,trayW,tray,arena,left,worldW,worldH:worldW/a,
    inset:(height-hud-arena-(mode==='split'?0:band+tray))/2};
}

export function bindCabin(onBlocked){
  const app=document.querySelector?.('.app');
  if(!app || !globalThis.ResizeObserver)return ()=>{};
  const viewport=document.getElementById('viewport');
  const warning=document.getElementById('size-warning');
  let active=false,blocked=false,last='',lastWidth,lastHeight;
  function measure(){
    const width=viewport.clientWidth,height=viewport.clientHeight;
    const key=active+'/'+width+'/'+height;
    if(key===last)return;
    last=key;
    const size=active?cabinSize(width,height):{};
    blocked=size.mode==='blocked';
    warning.hidden=!blocked;
    if(!active){delete app.dataset.cabin;return;}
    app.dataset.cabin=size.mode;
    for(const [name,value] of Object.entries(size)){
      if(name!=='mode')app.style.setProperty('--d-'+name,value+'px');
    }
    if(blocked)onBlocked();
  }
  new ResizeObserver(measure).observe(viewport);
  window.addEventListener('resize',measure);
  return run=>{
    const next=!!run?.board;
    // Backing store and hit tests must agree even before ResizeObserver runs.
    if(active!==next || (active && (window.innerWidth!==lastWidth || window.innerHeight!==lastHeight))){
      active=next;
      lastWidth=window.innerWidth;
      lastHeight=window.innerHeight;
      measure();
    }
    if(blocked && run.phase==='running')onBlocked();
  };
}
