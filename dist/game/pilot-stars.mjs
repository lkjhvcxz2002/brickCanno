import {FIELD,clamp} from './config.mjs';
import {stars as cfg,power} from './pilot-config.mjs';
import {applyDamage} from './effects.mjs';

export function barrage(run,shot){
  return run.pilot?.id==='R06'&&run.pilot.end>run.tick&&(shot.kind==='main'||shot.kind==='star');
}

function spawn(run,x,y,angle){
  const p=run.pilot;
  if(p.copies>=cfg.limit)return;
  const id=run.nextId++,r=cfg.radius;
  const shot={id,rootId:id,kind:'star',pilotId:'R06',radius:r,damage:power(run)*cfg.damage,
    x:clamp(x,r,FIELD.width-r),y:clamp(y,r,FIELD.height-r),
    vx:Math.cos(angle)*cfg.speed,vy:Math.sin(angle)*cfg.speed,
    contacts:new Set(),lastHit:new Map(),hits:0,pierce:0,bounce:0,ttl:cfg.maximum,alive:true};
  run.shots.push(shot);
  p.copies++;
  run.events.push({type:'fire',tick:run.tick,sourceId:id,rootId:id,shotKind:'star',
    tags:['pilot','R06','copy'],targetId:null,amount:1,depth:0,hits:0});
}

export function reflectStar(run,s,axes){
  const p=run.pilot;
  if(!axes.some(a=>a.axis==='x'))return;
  s.wallTick=run.tick;
  s.wallX=s.x;
  s.wallY=s.y;
  if(p.copies>=cfg.limit)return;
  p.randomState=(Math.imul(1664525,p.randomState)+1013904223)>>>0;
  if(p.randomState/4294967296>=cfg.chance)return;
  const angle=Math.atan2(s.vy,s.vx);
  const turn=Math.sign(s.vx)*Math.sign(s.vy||1)*cfg.deflection;
  const r=cfg.radius+1e-5;
  const deflected=angle-turn;
  const inward=Math.sign(Math.cos(deflected))===Math.sign(s.vx);
  spawn(run,clamp(s.x,r,FIELD.width-r),s.y,inward?deflected:angle+turn);
}

export function starStep(run){
  const p=run.pilot;
  if(!p.end)return;
  if(run.tick===p.start){
    p.randomState=(run.seed^0xe22f8491^p.bursts)>>>0;
    if(p.perfect){
      for(let i=0;i<cfg.opening;i++){
        const angle=-Math.PI+(i+1)*Math.PI/(cfg.opening+1);
        spawn(run,FIELD.cannonX,FIELD.cannonY-32,angle);
      }
    }
  }
  if(run.tick<p.end)return;
  const hits=new Map();
  const amount=power(run)*cfg.damage;
  for(const s of run.shots){
    if(s.kind!=='star')continue;
    const visual={center:{x:s.x,y:s.y}};
    const event={type:'starburst',tick:run.tick,sourceId:s.id,rootId:s.id,shotKind:'star',
      tags:['pilot','R06','nova'],amount,depth:0,hits:s.hits,radius:cfg.area,visual};
    run.events.push(event);
    for(const b of run.bricks){
      if(b.hp<=0||(hits.get(b.id)??0)>=cfg.hits)continue;
      if(Math.hypot(b.x+b.w/2-s.x,b.y+b.h/2-s.y)>cfg.area)continue;
      hits.set(b.id,(hits.get(b.id)??0)+1);
      applyDamage(run,b,event,e=>run.events.push(e));
    }
  }
  run.shots=run.shots.filter(s=>s.kind!=='star');
  p.copies=p.end=p.progress=p.streak=0;
  p.perfect=false;
  p.notice='';
}
