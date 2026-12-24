import {DT,FIELD} from './config.mjs';
import {sweepCircleRect} from './physics.mjs';
import {applyDamage,onEvent} from './effects.mjs';

export function launch(run,kind,origin,angle,speed,radius,damage){
  const id=run.nextId++;
  const shot={id,x:origin.x,y:origin.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle),radius,damage,
    tick:run.tick,rootId:id,sourceId:id,shotKind:kind,tags:['pilot',run.pilot.id,kind],depth:0,hits:0};
  run.events.push({...shot,type:'fire',targetId:null,amount:1});
  return shot;
}

export function direction(from,target){
  return Math.atan2(target.y+target.h/2-from.y,target.x+target.w/2-from.x);
}

export function contact(run,shot){
  let first;
  for(const b of run.bricks){
    if(b.hp<=0)continue;
    const hit=sweepCircleRect(shot,b,DT);
    if(hit&&(!first||hit.time<first.time||hit.time===first.time&&b.id<first.brick.id)){
      first={time:hit.time,brick:b};
    }
  }
  const dt=first?.time??DT;
  shot.x+=shot.vx*dt;
  shot.y+=shot.vy*dt;
  return first?.brick;
}

export function outside(s){
  return s.x<0||s.y<0||s.x>FIELD.width||s.y>FIELD.height;
}

export function strike(run,s,b,area=0,splash=0){
  const emit=event=>run.events.push(event);
  const visual={x:s.x,y:s.y};
  const hit={tick:run.tick,sourceId:s.id,rootId:s.rootId,shotKind:s.shotKind,tags:s.tags,
    depth:0,hits:1,amount:s.damage,targetId:b.id,visual};
  emit({...hit,type:'hit'});
  const result=applyDamage(run,b,hit,emit,{direct:true});
  if(!result.blocked&&area){
    const blast={...hit,type:'explosion',radius:area,amount:splash,chain:0,
      visual:{center:{x:b.x+b.w/2,y:b.y+b.h/2}}};
    emit(blast);
    onEvent(run,blast,emit);
  }
  return result;
}
