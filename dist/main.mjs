import { createRun,step,dispatch,getView } from './game/engine.mjs';
import { validatePreset } from './game/presets.mjs';
import { loadProfile, saveProfile, purchase, selectCannon, profileSummary } from './game/profile.mjs';
import { createClock } from './game/clock.mjs';
import { FIELD, GAME_SPEEDS } from './game/config.mjs';
import { firstPad, readPad } from './game/gamepad.mjs';
import { draw } from './ui/render.mjs';
import { syncUI } from './ui/panels.mjs';
import { createVfx } from './ui/vfx.mjs';
import { createPressure,createSky } from './ui/sky.mjs';
import { createAudio } from './audio/mixer.mjs';
import { createMusic } from './audio/music.mjs';
import { bindOrbs } from './ui/orbs.mjs';
import { bindCabin } from './ui/cabin.mjs';

function storage(){
  try{return globalThis.localStorage??null;}
  catch{return null;}
}
const store=storage();
const audio=createAudio(store);
const music=createMusic(audio);
const profile=loadProfile(store);
let run=null;
let pilotId=null;
let previousPilot=null;
let screen='home';
let reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
let previousBest=null;
let demoPreset='stars';
let uiNow=0,lockedUntil=0;
const heldKeys=new Set();
const heldPointers=new Set();
const combatKeys=new Set();
const COMBAT_KEYS=['ArrowLeft','ArrowRight','ArrowUp',' ','Spacebar'];
const canvas=document.getElementById('field');
const ctx=canvas.getContext('2d');
const vfx=createVfx();
const pressure=createPressure(),sky=createSky();
let skyOff=false;
let pointerAim=false;
let padState=readPad(null),padPrev=padState,padNavDir=0,padNavAt=0;
let speed=1;
let record;
// Presentation-only totals. Count the actual credited amount once per completed move.
function trackResult(board){
  if(!board)return;
  record.best=Math.max(record.best,board.combo);
  if(board.phase==='idle' && board.moves!==record.move){
    record.move=board.moves;
    if(board.combo)record.xp+=board.lastXp;
  }
}
let padBoard=false;
let lastDragTime=null;
const dragNow=()=>globalThis.performance?.now?.()??uiNow;
function sendOrb(action){
  if(!run)return false;
  const from=run.events.length;
  if(!dispatch(run,action))return false;
  if(run.events.length>from){
    const events=run.events.slice(from);
    audio.capture(events,profile.selectedCannon==='rapid');
    const visual={tick:run.tick,events,pilot:run.pilot};
    pressure.capture(visual);
    if(!reduced)vfx.capture(visual,false);
  }
  return true;
}
const orbs=bindOrbs(document.getElementById('orbs'),action=>{
  const now=dragNow();
  updateOrbTimer(now);
  if(!sendOrb(action))return false;
  if(run.board?.dragRemaining!==null && run.board?.phase==='drag')lastDragTime??=now;
  else lastDragTime=null;
  orbs.update(run,reduced,speed,audio);
  return true;
});
// The player's four seconds use real elapsed time, independent of simulated
// battle speed and the number of physics steps processed by a frame.
function updateOrbTimer(now){
  if(run?.phase!=='running'||run.board?.phase!=='drag'||run.board.dragRemaining===null){
    lastDragTime=null;
    return;
  }
  if(lastDragTime===null){lastDragTime=now;return;}
  const elapsedMs=Math.max(0,now-lastDragTime);
  lastDragTime=now;
  sendOrb({type:'orbTick',elapsedMs});
  if(run.board.phase!=='drag'){
    lastDragTime=null;
    orbs.update(run,reduced,speed,audio);
  }
}
const speedRoot=document.getElementById('speed');
const cycleSpeed=document.getElementById('cycle-speed');
const syncCabin=bindCabin(()=>{
  if(run?.phase==='running')send({type:'pause'});
});
function resizeCanvas(){
  if(!canvas.getBoundingClientRect)return;
  const bounds=canvas.getBoundingClientRect();
  const dpr=Math.min(globalThis.devicePixelRatio??1,2);
  const width=Math.max(1,Math.round(bounds.width*dpr)),height=Math.max(1,Math.round(bounds.height*dpr));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  ctx.setTransform(width/FIELD.width,0,0,height/FIELD.height,0,0);
  ctx.imageSmoothingEnabled=false;
}
const clock=createClock({
  step:()=>{
    step(run);
    trackResult(run.board);
    if(run.events.length){
      audio.capture(run.events,profile.selectedCannon==='rapid');
      const view=getView(run);
      pressure.capture(view);
      if(!reduced)vfx.capture(view,false);
    }
  },isRunning:()=>run?.phase==='running',
  onDrop:ms=>{if(run)run.metrics.droppedMs+=ms;},
  getSpeed:()=>speed
});
function syncSpeed(){
  if(!speedRoot)return;
  speedRoot.hidden=!run||run.phase==='over';
  if(cycleSpeed && cycleSpeed.textContent!==speed+'×'){
    cycleSpeed.textContent=speed+'×';
    cycleSpeed.setAttribute('aria-label','切換遊戲速率，目前 '+speed+' 倍');
  }
  for(const button of speedRoot.querySelectorAll('[data-speed]')){
    const on=Number(button.dataset.speed)===speed;
    button.setAttribute('aria-pressed',String(on));
  }
}
function setSpeed(next){
  if(!GAME_SPEEDS.includes(next))return;
  speed=next;
  syncSpeed();
}
function persist(){
  const saved=saveProfile(profile,store);
  if(!saved.ok&&saved.error)profile.warning=saved.error;
}
function refresh(){
  syncCabin(run);
  music.update(run,document.hidden);
  orbs.update(run,reduced,speed,audio);
  if(run?.phase==='over'&&run.mode==='normal'&&!run.persisted){
    run.persisted=true;
    persist();
  }
  const view=run?getView(run):null;
  resizeCanvas();
  const skyReduced=reduced||(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false);
  sky.update(uiNow,pressure.counts(view),{paused:run?.phase!=='running'||document.hidden,reduced:skyReduced,off:skyOff});
  draw(ctx,view,{reduced,vfx,sky,skyReduced,now:uiNow});
  syncSpeed();
  syncUI(view,send,{record,screen,pilotId,profile:profileSummary(profile),notice:profile.warning,reduced,skyOff,previousBest,demoPreset,audio});
}
function begin(next){
  padBoard=false;
  lastDragTime=null;
  audio.clearBattle();
  previousBest=profile.normalBest?.timeSec??null;
  run=next;
  record={move:0,best:0,xp:0};
  lockedUntil=0;
  pointerAim=false;
  heldKeys.clear();
  combatKeys.clear();
  vfx.reset();
  pressure.reset();sky.reset();
  screen='home';
  if(document.hidden)dispatch(run,{type:'pause'});
  clock.reset();refresh();
}
function send(action){
  if(action.type==='pilot'&&!run){
    if(screen!=='pilots')previousPilot=pilotId;
    screen='pilots';pilotId=action.id;refresh();return;
  }
  if(action.type==='pilotBack'&&!run){pilotId=previousPilot;screen='home';refresh();return;}
  if(action.type==='audio'){audio.change(action.key,action.value);return;}
  if((action.type==='pick'||action.type==='reroll')&&(uiNow<lockedUntil||heldKeys.size||heldPointers.size))return;
  const abandon=()=>!run||run.mode==='demo'||run.phase==='over'||(globalThis.confirm?.('放棄本局？尚未結算的進度不會取得零件。')??true);
  if(action.type==='start'){
    if(!abandon())return;
    begin(createRun({seed:42,profile,pilotId}));
    return;
  }
  if(action.type==='startDemo'||action.type==='applyPreset'){
    if(action.type==='applyPreset'&&(run?.mode!=='demo'||run.phase!=='paused'))return;
    const checked=validatePreset(action.preset);
    if(!checked.ok){
      if(run){run.warning=checked.errors.join('；');refresh();}
      return;
    }
    begin(createRun({seed:42,mode:'demo',preset:checked.config,profile}));
    return;
  }
  if(action.type==='toggleReduced'){reduced=!reduced;if(reduced)vfx.reset(true);refresh();return;}
  if(action.type==='toggleSky'){skyOff=!skyOff;refresh();return;}
  if(action.type==='openShop'){screen='shop';refresh();return;}
  if(action.type==='openDemo'){screen='demo';demoPreset=action.preset??demoPreset;refresh();return;}
  if(action.type==='closeShop'){screen='home';refresh();return;}
  if(action.type==='home'){
    if(!abandon())return;
    audio.clearBattle();run=null;vfx.reset();pressure.reset();sky.reset();screen='home';clock.reset();refresh();return;
  }
  if(action.type==='buy'){
    const result=purchase(profile,action.id);
    if(!result.ok)profile.warning=result.error;
    else{profile.warning=profile.persistent?null:profile.warning;persist();audio.play('buy',{bus:'ui'});}
    refresh();return;
  }
  if(action.type==='selectCannon'){
    const result=selectCannon(profile,action.id);
    if(!result.ok)profile.warning=result.error;
    else persist();
    refresh();return;
  }
  if(run&&dispatch(run,action)){
    if(action.type==='pick')audio.play(['nova','plasma','fission'].includes(action.id)?'evolution':'pick',{bus:'ui'});
    else if(action.type==='reroll')audio.play('reroll',{bus:'ui'});
    else if(action.type==='pause'||action.type==='resume')audio.play('click',{bus:'ui'});
    if((action.type==='pick'||action.type==='reroll')&&run.phase==='choosing')lockedUntil=uiNow+250;
    if(action.type!=='aim'&&action.type!=='fire')clock.reset();
    applyCombat();
    refresh();
  }
}
function fieldPoint(event){
  const bounds=canvas.getBoundingClientRect?.();
  if(!bounds||!bounds.width||!bounds.height)return null;
  return {
    x:(event.clientX-bounds.left)*FIELD.width/bounds.width,
    y:(event.clientY-bounds.top)*FIELD.height/bounds.height
  };
}
function applyCombat(){
  if(run?.phase!=='running')return;
  if(!pointerAim){
    if(!padBoard&&padState.angle!=null)dispatch(run,{type:'aim',angle:padState.angle});
    else{
      const left=combatKeys.has('ArrowLeft')||(!padBoard&&padState.turn<0);
      const right=combatKeys.has('ArrowRight')||(!padBoard&&padState.turn>0);
      dispatch(run,{type:'aim',turn:left===right?0:left?-1:1,angle:null});
    }
  }
  const firing=combatKeys.has(' ')||combatKeys.has('Spacebar')||combatKeys.has('ArrowUp')||pointerAim||(!padBoard&&padState.fire);
  dispatch(run,{type:'fire',held:firing});
}
function padEdge(name){return padState[name]&&!padPrev[name];}
function panelButtons(){
  return [...(document.getElementById('panel')?.querySelectorAll?.('button:not(:disabled):not([hidden])')??[])];
}
function movePadFocus(delta){
  const items=panelButtons();
  if(!items.length)return;
  const index=items.indexOf(document.activeElement);
  items[(index<0?0:index+delta+items.length)%items.length].focus?.();
}
function confirmPad(){
  if(uiNow<lockedUntil||heldKeys.size)return;
  const active=document.activeElement;
  if(active?.tagName==='BUTTON'&&!active.disabled){active.click();return;}
  const first=panelButtons()[0];
  first?.click();
}
function pollPad(){
  padPrev=padState;
  padState=readPad(firstPad(globalThis.navigator?.getGamepads?.()??[]));
}
function handlePadUi(){
  if(!padState.connected){
    if(padBoard)orbs.control('Escape');
    padBoard=false;padNavDir=0;return;
  }
  if(run?.phase==='running'){
    if(padEdge('start')){send({type:'pause'});return;}
    if(run.board&&padEdge('x')){
      padBoard=!padBoard;
      if(!padBoard)orbs.control('Escape');
      orbs.focus(padBoard);
    }
    if(padBoard){
      if(padEdge('a'))orbs.control('Enter');
      if(padEdge('b'))orbs.control('Escape');
      for(const [key,dir] of [['w','up'],['s','down'],['a','left'],['d','right']]){
        if(padEdge(dir))orbs.control(key);
      }
    }
    return;
  }
  if(run?.phase==='paused'&&(padEdge('start')||padEdge('b'))){send({type:'resume'});return;}
  if(!run&&screen==='shop'&&padEdge('b')){send({type:'closeShop'});return;}
  if(!run&&screen==='demo'&&padEdge('b')){send({type:'home'});return;}
  if(run?.phase==='over'&&padEdge('b')){send({type:'home'});return;}
  if(run?.phase==='choosing'&&padEdge('x')&&run.offerId>1)send({type:'reroll',offerId:run.offerId});
  if(padEdge('a'))confirmPad();
  const dir=padState.left||padState.up?-1:padState.right||padState.down?1:0;
  if(!dir){padNavDir=0;return;}
  if(dir!==padNavDir){padNavDir=dir;padNavAt=uiNow+350;movePadFocus(dir);return;}
  if(uiNow>=padNavAt){padNavAt=uiNow+140;movePadFocus(dir);}
}
function aimFromPointer(event){
  if(run?.phase!=='running')return;
  const point=fieldPoint(event);
  if(!point)return;
  const angle=Math.atan2(FIELD.cannonY-point.y,point.x-FIELD.cannonX)*180/Math.PI;
  dispatch(run,{type:'aim',angle});
}
function stopPointer(){
  if(!pointerAim)return;
  pointerAim=false;
  if(run?.phase==='running'){
    dispatch(run,{type:'aim',clear:true});
    applyCombat();
  }
}
document.getElementById('pause').addEventListener('click',()=>send({type:'pause'}));
const experience=document.getElementById('experience');
experience?.addEventListener('click',()=>experience.classList.toggle('revealed'));
document.addEventListener('pointerdown',event=>{
  if(run?.phase==='choosing')heldPointers.add(event.pointerId);
  if(experience&&!experience.contains(event.target))experience.classList.remove('revealed');
});
for(const type of ['pointerup','pointercancel']){
  document.addEventListener(type,event=>heldPointers.delete(event.pointerId),true);
}
speedRoot?.addEventListener('click',event=>{
  if(event.target===cycleSpeed){
    setSpeed(GAME_SPEEDS[(GAME_SPEEDS.indexOf(speed)+1)%GAME_SPEEDS.length]);
    return;
  }
  const button=event.target.closest?.('[data-speed]');
  if(button)setSpeed(Number(button.dataset.speed));
});
document.addEventListener('visibilitychange',()=>{
  audio.visibility(document.hidden);
  if(document.hidden)music.stop();
  if(document.hidden){heldPointers.clear();heldKeys.clear();combatKeys.clear();pointerAim=false;}
  if(document.hidden&&run?.phase==='running')send({type:'pause'});
  clock.reset();
});
document.addEventListener('pointerdown',()=>audio.unlock());
document.addEventListener('keydown',()=>audio.unlock());
document.addEventListener('keydown',event=>{
  if(event.repeat&&heldKeys.has(event.key)){event.preventDefault();return;}
  if(event.target?.type==='range')return;
  if(experience && event.target===experience && (event.key===' '||event.key==='Enter'))return;
  if(run?.board&&run.phase==='running'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
    const key=event.key.length===1?event.key.toLowerCase():event.key;
    if(['w','a','s','d','Enter','Escape'].includes(key) && !(key==='Enter'&&event.target?.tagName==='BUTTON')){
      event.preventDefault();
      if(!event.repeat||key.length===1)orbs.control(key);
      return;
    }
  }
  if(COMBAT_KEYS.includes(event.key)){
    if(run&&run.phase!=='over')event.preventDefault();
    combatKeys.add(event.key);
    if(run?.phase==='running'){applyCombat();return;}
  }
  if(run?.phase==='running')return;
  if(run?.phase!=='choosing')return;
  const panel=document.getElementById('panel');
  if(event.key==='Escape'){event.preventDefault();return;}
  if(event.key==='Tab'){
    const items=[...panel.querySelectorAll('button:not(:disabled)')];
    if(!items.length)return;
    const index=items.indexOf(document.activeElement);
    if(index===-1||(event.shiftKey?index===0:index===items.length-1)){
      event.preventDefault();items[event.shiftKey?items.length-1:0].focus();
    }
    return;
  }
  const number=/^[1-7]$/.test(event.key)?Number(event.key):0;
  if(!number&&event.key!=='Enter')return;
  event.preventDefault();
  if(event.repeat||heldKeys.size)return;
  if(number){const card=run.offers[number-1];if(card)send({type:'pick',offerId:run.offerId,id:card.id});}
  else if(panel.contains(document.activeElement)&&document.activeElement?.tagName==='BUTTON')document.activeElement.click();
  heldKeys.add(event.key);
});
globalThis.addEventListener?.('blur',()=>{heldPointers.clear();heldKeys.clear();combatKeys.clear();});
document.addEventListener('keyup',event=>{
  heldKeys.delete(event.key);
  combatKeys.delete(event.key);
  applyCombat();
});
canvas.addEventListener('pointerdown',event=>{
  if(run?.phase!=='running')return;
  event.preventDefault();
  canvas.setPointerCapture?.(event.pointerId);
  pointerAim=true;
  aimFromPointer(event);
  dispatch(run,{type:'fire',held:true});
});
canvas.addEventListener('pointermove',event=>{
  if(!pointerAim)return;
  event.preventDefault();
  aimFromPointer(event);
});
canvas.addEventListener('pointerup',stopPointer);
canvas.addEventListener('pointercancel',stopPointer);
function frame(now){
  uiNow=now;
  updateOrbTimer(dragNow());
  pollPad();
  handlePadUi();
  if(run?.phase==='running')applyCombat();
  clock.frame(now);refresh();
  requestAnimationFrame(frame);
}
refresh();
requestAnimationFrame(frame);
