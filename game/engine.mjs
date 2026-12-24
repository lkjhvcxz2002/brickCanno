import { DT, HZ, xpForLevel, XP_PER_KILL, clamp } from './config.mjs';
import { createRng } from './rng.mjs';
import { initBricks, moveBricks, generateBricks, reachedDeathLine, removeCrossedBricks } from './bricks.mjs';
import { createCannon, turnCannon, aimCannon, rotateToward, angleTo, volleyAngles } from './cannon.mjs';
import { createShot, createAuxShot, moveShots } from './physics.mjs';
import { derive, offer, apply, startingStats } from './upgrades.mjs';
import { tickEffects } from './effects.mjs';
import { validatePreset } from './presets.mjs';
import { award, profileSummary } from './profile.mjs';
import { createBoard, orbAction, advanceBoard } from './orbs.mjs';
import {createPilot,commitPilot,pilotStep} from './pilots.mjs';
import {countGroup,collectScrap} from './evolution.mjs';

function newRunId(){
  const uuid=globalThis.crypto?.randomUUID;
  if(typeof uuid==='function')return uuid.call(globalThis.crypto);
  return 'run-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
}
export function createRun({seed=42,mode='normal',profile=null,preset=null,runId=newRunId(),pilotId=null}={}) {
  const run={
    mode:mode==='demo'?'demo':'normal',phase:'running',seed:seed>>>0,tick:0,runId,
    rng:createRng(seed>>>0),level:1,xp:0,nextXp:xpForLevel(1),offerId:0,offers:Object.freeze([]),
    ranks:{choice:0},slots:[],evolved:{},rerolls:3+(mode==='normal'?(profile?.tech?.analysis??0):0),stats:null,bricks:[],shots:[],events:[],profile,preset,
    metrics:{kills:0,killXp:0,damage:0,mainShots:0,subShots:0,turretShots:0,endedHitMainShots:0,endedMultiHitMainShots:0,
      collisionLimitHits:0,droppedMs:0,settlements:0,bounceHits:0},
    cannon:createCannon(),volleyCount:0,turrets:[],nextId:1,spawnElapsed:0,
    autoAim:true,autoFire:true,
    controls:{spawn:true,fire:false,turn:0,aimAngle:null,angle:null},stepping:false,endedAt:null,warning:null,award:null,persisted:false
  };
  run.startStats=startingStats(run.mode,profile);
  run.pilot=run.mode==='normal'?createPilot(pilotId):null;
  run.board=run.mode==='normal'?createBoard(run.seed):null;
  if(run.mode==='demo'){
    if(preset)applyDemo(run,preset);
    else{
      run.preset={id:'custom',name:'自訂試演',level:50,hp:500,interval:1,death:true,cd:null,ranks:{choice:0},evolved:{},slots:[]};
      run.level=50;
    }
  }
  run.stats=derive(run);
  if(run.mode==='demo'&&run.preset?.cd!=null)run.stats=Object.freeze({...run.stats,cd:run.preset.cd});
  initBricks(run);
  return run;
}
function applyDemo(run,preset){
  const checked=validatePreset(preset??{id:'custom',name:'自訂試演',ranks:{},level:50,hp:500,interval:1,death:true,cd:null});
  if(!checked.ok)throw new Error(checked.errors.join('；'));
  const config=checked.config;
  run.preset=config;
  run.level=config.level;
  run.ranks={choice:0,...config.ranks};
  run.slots=[...config.slots];
  run.evolved={...config.evolved};
}

function settle(run){
  if(run.phase==='over')return;
  run.phase='over';run.endedAt=run.tick;run.metrics.settlements++;
  if(run.pilot){
    run.pilot.queue=[];
    if(run.pilot.end)run.pilot.end=0;
    if(run.pilot.id==='R06'){
      run.shots=run.shots.filter(s=>s.kind!=='star');
      run.pilot.copies=0;
    }
    for(const key of ['pods','rockets','fighters','pending','bolts','rush']){
      if(run.pilot[key])run.pilot[key].length=0;
    }
  }
  if(run.mode==='normal'&&run.profile)run.award=award(run.profile,run);
}
function checkLevel(run){
  if(run.xp<run.nextXp){run.phase='running';return;}
  run.xp-=run.nextXp;
  run.level++;
  run.nextXp=xpForLevel(run.level);
  run.offerId++;
  run.phase='choosing';
  run.offers=offer(run);
}
function fire(run){
  const angle=run.controls.angle??run.cannon.angle;
  const charged=++run.volleyCount%5===0;
  for(const a of volleyAngles(clamp(angle,0,180),run.stats.count)){
    const s=createShot(run,a,charged);
    run.shots.push(s);
    run.events.push({type:'fire',tick:run.tick,sourceId:s.id,targetId:null,rootId:s.rootId,
      amount:1,depth:0,tags:[],shotKind:s.kind,hits:0,audio:{charged:s.charged,heavy:s.effects.heavy}});
  }
}
function threatBrick(run){
  return run.bricks.filter(b=>b.hp>0).sort((a,b)=>b.y+b.h-a.y-a.h||a.id-b.id)[0]??null;
}
function steerCannon(run,orbAssist){
  if(run.controls.angle!=null){aimCannon(run.cannon,run.controls.angle);return;}
  if((run.autoAim || orbAssist) && run.controls.aimAngle==null && !run.controls.turn){
    const target=threatBrick(run);
    if(target)rotateToward(run.cannon,angleTo(run.cannon,target.x+target.w/2,target.y+target.h/2));
    return;
  }
  if(run.controls.aimAngle!=null)aimCannon(run.cannon,run.controls.aimAngle);
  else turnCannon(run.cannon,run.controls.turn);
}
function fireTurrets(run){
  const rank=run.ranks.turret??0;
  while(run.turrets.length<rank){
    run.turrets.push({x:run.turrets.length===0?120:600,y:920,nextFireTick:run.tick+HZ-1});
  }
  for(const turret of run.turrets){
    if(run.tick<turret.nextFireTick)continue;
    turret.nextFireTick+=HZ;
    const target=threatBrick(run);
    if(!target)continue;
    const angle=Math.atan2(target.y+target.h/2-turret.y,target.x+target.w/2-turret.x);
    const s=createAuxShot(run,{kind:'turret',x:turret.x,y:turret.y,angle,
      speed:run.stats.speed,damage:run.stats.damage*.5});
    run.shots.push(s);
    run.events.push({type:'fire',tick:run.tick,sourceId:s.id,targetId:target.id,rootId:s.rootId,
      amount:1,depth:0,tags:['turret'],shotKind:s.kind,hits:0});
  }
}
function processEvents(run,from=0) {
  // FIFO, one settlement path. Effect hooks append events without re-entering the step.
  for(let i=from;i<run.events.length;i++){
    const e=run.events[i];
    switch(e.type){
      case 'fire':
        if(e.shotKind==='main')run.metrics.mainShots++;
        else if(e.shotKind==='sub')run.metrics.subShots++;
        else if(e.shotKind==='turret')run.metrics.turretShots++;
        break;
      case 'damage':run.metrics.damage+=e.amount;break;
      case 'kill':
        run.metrics.kills++;
        collectScrap(run,e);
        if(run.mode==='normal'){
          run.metrics.killXp+=XP_PER_KILL;
          run.xp=Number((run.xp+XP_PER_KILL).toFixed(9));
        }
        break;
      case 'expire':
        if(e.shotKind==='main'&&e.hits>0){
          run.metrics.endedHitMainShots++;
          if(e.hits>=2)run.metrics.endedMultiHitMainShots++;
        }
        break;
    }
  }
}
export function step(run){
  if(run.phase!=='running'||run.stepping)return false;
  run.stepping=true;
  try{
    run.tick++;
    run.events=[];
    moveBricks(run.bricks,run.tick);
    generateBricks(run);
    if(reachedDeathLine(run.bricks)){
      if(run.mode==='demo'&&run.preset?.death===false)run.bricks=removeCrossedBricks(run.bricks);
      else{settle(run);return true;}
    }
    const orbAssist=run.board && run.board.phase!=='idle';
    steerCannon(run,orbAssist);
    // Cooldown recovers every step, including while the trigger is released.
    if(run.tick!==1)run.cannon.cooldown-=DT;
    if(run.autoFire||run.controls.fire||orbAssist){
      // First tick fires at once. Preserve fractional CD remainder for non-integral step intervals.
      while(run.cannon.cooldown<=1e-9){
        fire(run);
        run.cannon.cooldown+=run.stats.cd;
      }
      fireTurrets(run);
    }else if(run.cannon.cooldown<0)run.cannon.cooldown=0;
    pilotStep(run);
    run.events.push(...tickEffects(run),...moveShots(run));
    processEvents(run);
    if (run.board?.timer) {
      countGroup(run);
      const earned = advanceBoard(run.board);
      if (earned) {
        run.board.lastXp = earned * run.stats.xpMultiplier;
        run.xp = Number((run.xp + run.board.lastXp).toFixed(9));
      }
    }
    // Finish the current drag and all cascades before opening the choice panel.
    if(run.board?.phase==='idle'&&run.xp>=run.nextXp)checkLevel(run);
    return true;
  }finally{run.stepping=false;}
}
export function dispatch(run,action){
  if(!action||run.stepping)return false;
  switch(action.type){
    case 'orbStart':
    case 'orbMove':
    case 'orbTick':
    case 'orbCancel':
    case 'orbEnd':
      if(run.phase!=='running'||!run.board||!orbAction(run.board,action))return false;
      const from=run.events.length;
      commitPilot(run);
      if(run.events.length>from){
        processEvents(run,from);
        run.bricks=run.bricks.filter(b=>b.hp>0);
      }
      return true;
    case 'pause':
      if(run.phase!=='running')return false;
      if(run.board?.phase==='drag')orbAction(run.board,{type:'orbCancel'});
      run.phase='paused';return true;
    case 'resume':
      if(run.phase!=='paused')return false;
      run.phase='running';return true;
    case 'pick':
      if(run.phase!=='choosing'||action.offerId!==run.offerId || !apply(run,action.id))return false;
      run.offers=Object.freeze([]);
      checkLevel(run);return true;
    case 'reroll':
      if(run.phase!=='choosing'||action.offerId!==run.offerId||run.offerId===1||run.rerolls<=0)return false;
      run.offers=offer(run);
      run.rerolls--;
      run.offerId++;
      return true;
    case 'aim':
      if(run.phase!=='running')return false;
      if(action.turn!==undefined)run.controls.turn=clamp(Number(action.turn)||0,-1,1);
      if(action.angle!==undefined)run.controls.aimAngle=action.angle==null?null:Number(action.angle);
      if(action.clear){run.controls.turn=0;run.controls.aimAngle=null;}
      return true;
    case 'fire':
      if(run.phase!=='running')return false;
      run.controls.fire=!!action.held;
      return true;
    default:return false;
  }
}
// Cheap live read-only facade: collections and rows are guarded lazily, not cloned per frame.
// A cache preserves proxy identity across views without retaining discarded objects.
const views=new WeakMap();
function readonly(object){
  if(object===null||typeof object!=='object'||Object.isFrozen(object))return object;
  if(views.has(object))return views.get(object);
  const proxy=new Proxy(object,{
    get(target,key,receiver){
      if(target instanceof Set){
        if(key==='add'||key==='delete'||key==='clear')return ()=>{throw new TypeError('Read-only view');};
        const v=Reflect.get(target,key,target);
        return typeof v==='function'?v.bind(target):v;
      }
      return readonly(Reflect.get(target,key,receiver));
    },
    set(){throw new TypeError('Read-only view');},
    deleteProperty(){throw new TypeError('Read-only view');},
    defineProperty(){throw new TypeError('Read-only view');},
    setPrototypeOf(){throw new TypeError('Read-only view');}
  });
  views.set(object,proxy);return proxy;
}
export function getView(run){
  return Object.freeze({
    board:readonly(run.board),
    pilot:readonly(run.pilot),
    phase:run.phase,mode:run.mode,timeSec:run.tick*DT,level:run.level,xp:run.xp,nextXp:run.nextXp,
    offerId:run.offerId,offers:readonly(run.offers),choiceCount:run.stats.choiceCount,rerolls:run.rerolls,evolved:readonly(run.evolved),slots:readonly(run.slots),stats:readonly(run.stats),preset:run.preset?readonly(run.preset):null,warning:run.warning,profileSummary:run.profile?readonly(profileSummary(run.profile,run.award)):null,cannonId:run.mode==='demo'?'normal':(run.profile?.selectedCannon==='rapid'&&run.profile?.achievements?.rapid?'rapid':'normal'),
    tick:run.tick,events:readonly(run.events),ranks:readonly(run.ranks),metrics:readonly(run.metrics),cannon:readonly(run.cannon),turrets:readonly(run.turrets),bricks:readonly(run.bricks),shots:readonly(run.shots)
  });
}
