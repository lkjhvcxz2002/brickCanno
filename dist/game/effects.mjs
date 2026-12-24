import { HZ } from './config.mjs';

const interval=HZ/2;
const distance=(a,b)=>Math.hypot(a.x+a.w/2-b.x-b.w/2,a.y+a.h/2-b.y-b.h/2);
const shielded=brick=>(brick.shield??0)>0;
const centerOf=b=>({x:b.x+b.w/2,y:b.y+b.h/2,maxHp:b.maxHp,kind:b.kind});

export function applyDamage(run,brick,event,emit,{direct=false}={}){
  if(!brick||brick.hp<=0)return {killed:false,blocked:false,dealt:0};
  if(shielded(brick)){
    if(direct)brick.shield--;
    return {killed:false,blocked:true,dealt:0};
  }
  let incoming=event.amount;
  if(brick.kind==='armor')incoming=Math.max(1,incoming-3);
  const dealt=Math.min(brick.hp,incoming);
  brick.hp=Math.max(0,brick.hp-dealt);
  const visual={...event.visual,target:centerOf(brick)};
  emit({...event,tick:run.tick,type:'damage',targetId:brick.id,amount:dealt,visual});
  if(brick.hp>0)return {killed:false,blocked:false,dealt};
  brick.status={};
  emit({...event,tick:run.tick,type:'kill',targetId:brick.id,amount:0,visual});
  detonateBomb(run,brick,event,emit);
  return {killed:true,blocked:false,dealt};
}

function damage(run,brick,event,emit){
  return applyDamage(run,brick,event,emit).killed;
}

function detonateBomb(run,brick,event,emit){
  if(brick.kind!=='bomb'||brick.bombExploded)return;
  brick.bombExploded=true;
  const blast={...event,tick:run.tick,type:'explosion',sourceId:brick.id,targetId:brick.id,
    tags:['bomb'],radius:110,amount:(brick.maxHp??0)*0.5,chain:0,depth:0,nova:false,visual:{center:centerOf(brick)}};
  emit(blast);
  onEvent(run,blast,emit);
}

// Resolve queued explosions in FIFO order, with stable brick IDs within each blast.
export function onEvent(run,event,emit){
  if(event.type==='lightning'){
    const center=run.bricks.find(b=>b.id===event.targetId);
    if(!center)return;
    const target=run.bricks.filter(b=>b.hp>0&&!event.visited.includes(b.id)&&distance(b,center)<=180)
      .sort((a,b)=>distance(a,center)-distance(b,center)||a.id-b.id)[0];
    if(!target)return;
    const strike={...event,targetId:target.id,visual:{from:centerOf(center)}};
    const result=applyDamage(run,target,strike,emit);
    if(!result.killed&&!result.blocked&&event.overload){
      target.status??={};
      target.status.overload=(target.status.overload||0)+1;
      if(target.status.overload===3){
        delete target.status.overload;
        damage(run,target,{...strike,tags:['overload'],amount:event.directDamage*event.overload},emit);
      }
    }
    if(event.remaining>1)emit({...strike,remaining:event.remaining-1,visited:[...event.visited,target.id]});
    return;
  }
  if(event.type!=='explosion')return;
  const center=run.bricks.find(b=>b.id===event.targetId);
  if(!center)return;
  const targets=run.bricks.filter(b=>b.id!==center.id && b.hp>0 && distance(b,center)<=event.radius)
    .sort((a,b)=>a.id-b.id);
  for(const brick of targets){
    const result=applyDamage(run,brick,event,emit);
    if(result.killed && event.depth<event.chain){
      emit({...event,targetId:brick.id,depth:event.depth+1,radius:90,amount:event.amount*.6,visual:{center:centerOf(brick)}});
    }
    if(!result.killed&&!result.blocked&&event.nova&&event.depth===0)freezeBrick(brick,run.tick);
  }
}

export function isFrozen(brick,tick){
  return (brick.status?.frozenUntil??-1)>=tick;
}

function freezeBrick(brick,tick){
  if(isFrozen(brick,tick)||shielded(brick))return;
  brick.status??={};
  if(brick.status.frost)brick.status.frost.stacks=0;
  brick.status.frozenUntil=tick+HZ;
}

function applyFrost(run,brick,rank){
  if(shielded(brick))return;
  brick.status??={};
  const previous=brick.status.frost;
  const active=previous&&previous.until>=run.tick?previous:null;
  const frozen=isFrozen(brick,run.tick);
  const stacks=frozen?0:(active?.stacks??0)+1;
  brick.status.frost={rank:Math.max(rank,active?.rank??0),stacks:stacks===3?0:stacks,until:run.tick+2*HZ};
  if(stacks===3)freezeBrick(brick,run.tick);
}

export function resolveHitEffects(run,shot,brick,raw,events){
  if(shot.kind!=='main'||!shot.effects)return;
  const {blast,chain,burn,lightning,overload,frost,nova}=shot.effects;
  const origin={tick:run.tick,sourceId:shot.id,rootId:shot.rootId,shotKind:shot.kind,hits:shot.hits,depth:0};
  if(burn && brick.hp>0 && !shielded(brick)){
    brick.status??={};
    const old=brick.status.burn;
    const amount=raw*.1*burn;
    brick.status.burn={...(old && old.amount>amount?old:origin),
      amount:Math.max(old?.amount??0,amount),nextTick:run.tick+interval,remaining:4};
  }
  if(frost&&brick.hp>0)applyFrost(run,brick,frost);
  const queue=[];
  if(blast)queue.push({...origin,type:'explosion',targetId:brick.id,tags:shot.blastScale>1?['blast','wide']:['blast'],
    radius:(72+12*blast)*(shot.blastScale??1),amount:raw*(.3+.1*blast),chain,nova,visual:{center:centerOf(brick)}});
  if(lightning)queue.push({...origin,type:'lightning',targetId:brick.id,tags:['lightning'],
    amount:raw*.45,directDamage:raw,remaining:1+lightning,overload,visited:[brick.id]});
  for(let i=0;i<queue.length;i++)onEvent(run,queue[i],event=>queue.push(event));
  events.push(...queue);
}

export function tickShotEffects(run,shot,events){
  if(shot.kind!=='main'||!shot.effects?.plasma||shot.alive===false)return;
  shot.plasmaTicks=(shot.plasmaTicks??0)+1;
  if(shot.plasmaTicks%(HZ/4)!==0)return;
  const distance=b=>Math.hypot(b.x+b.w/2-shot.x,b.y+b.h/2-shot.y);
  const target=run.bricks.filter(b=>b.hp>0&&distance(b)<=120)
    .sort((a,b)=>distance(a)-distance(b)||a.id-b.id)[0];
  if(!target)return;
  applyDamage(run,target,{tick:run.tick,sourceId:shot.id,rootId:shot.rootId,shotKind:shot.kind,
    hits:shot.hits,depth:0,tags:['plasma'],amount:shot.panelDamage*.3,visual:{from:{x:shot.x,y:shot.y}}},event=>events.push(event));
}

export function tickEffects(run){
  const events=[];
  for(const brick of run.bricks.slice().sort((a,b)=>a.id-b.id)){
    if(brick.kind==='regen'&&brick.hp>0&&run.tick%HZ===0){
      brick.hp=Math.min(brick.maxHp??brick.hp, brick.hp+(brick.maxHp??brick.hp)*0.05);
    }
    const burn=brick.status?.burn;
    if(!burn||brick.hp<=0||run.tick<burn.nextTick)continue;
    applyDamage(run,brick,{...burn,tags:['burn']},event=>events.push(event));
    burn.remaining--;
    burn.nextTick+=interval;
    if(!burn.remaining)delete brick.status.burn;
  }
  return events;
}
