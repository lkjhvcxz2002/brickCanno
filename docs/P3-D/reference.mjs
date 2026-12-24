// D-space reference math only. Pass tokens from tokens.json. No DOM, RAF, simulation or global state.
const clip = (x,lo=0,hi=1) => Math.max(lo,Math.min(hi,x));
const count = x => Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0;
export function skyStep(previous, input, sky) {
  const {shots, blasts, arcs, dt, paused=false, reduced=false, off=false}=input;
  const weight = count(shots)+sky.blastWeight*count(blasts)+sky.arcWeight*count(arcs);
  const t=clip((weight-sky.free)/(sky.full-sky.free));
  const target=t*t*(3-2*t);
  const last=Number.isFinite(previous)?clip(previous):target;
  const seconds=paused?0:clip(Number.isFinite(dt)?dt:0,0,sky.dtCapSec);
  const tau=target>last?sky.fadeInLoadSec:sky.recoverSec;
  const load=last+(target-last)*(-Math.expm1(-seconds/tau));
  const scale=floor=>1-(1-floor)*load;
  const fixed=off||reduced;
  return {weight,target,load, density:off?0:reduced?0.25:scale(sky.densityFloor),
    alpha:off?0:reduced?0.35:scale(sky.alphaFloor),
    mist:off?0:reduced?0.4:scale(sky.mistFloor),
    speed:fixed||paused?0:scale(sky.speedFloor)};
}
// rank is a permanent shuffled index within one layer. Keep the same position across fades.
export function starGate(rank,total,density,softness) {
  if(total<=0 || rank<0 || rank>=total || density<=0) return 0;
  if(density>=1) return 1;
  const half=Math.min(softness,density,1-density,0.49/total);
  const t=clip((density-(rank+.5)/total+half)/(2*half));
  return t*t*(3-2*t);
}
// Portrait composition only. Dimensions in CSS px AFTER safe areas. Preserve world ratio.
export function portrait(width,height,aspect,L) {
  if(![width,height,aspect].every(n=>Number.isFinite(n)&&n>0))throw Error('positive sizes and world width / height required');
  const w=Math.min(width,L.gameMax);
  const hud=clip(w*L.hudRatio,L.hudMin,L.hudMax);
  const band=clip(w*L.bandRatio,L.bandMin,L.bandMax);
  const free=height-hud-band;
  const trayW=Math.min(w,Math.max(L.cellMin*6, (free-Math.min(w,288)/aspect)/L.trayRatio));
  const tray=trayW*L.trayRatio;
  const arena=Math.min(free-tray,w/aspect+0.12*w);
  const worldW=Math.min(w,arena*aspect);
  if(trayW<6*L.cellMin || worldW<252) {
    const h=44,b=44,tw=6*L.cellMin,th=tw*L.trayRatio;
    const ah=height-h-b-th,ww=Math.min(w,ah*aspect);
    if(w<tw||ww<207)return {compact:true,mode:'alternate'};
    return {compact:true,mode:'narrow',w,hud:h,band:b,tray:th,trayW:tw,cell:L.cellMin,
      arena:ah,worldW:ww,worldH:ww/aspect,worldLeft:(w-ww)/2,worldTop:h+ah-ww/aspect,insetY:0};
  }
  return {compact:false,w,hud,band,tray,trayW,cell:trayW/6,arena,worldW,worldH:worldW/aspect,
    worldLeft:(w-worldW)/2,worldTop:hud+arena-worldW/aspect,
    insetY:(free-tray-arena)/2};
}
