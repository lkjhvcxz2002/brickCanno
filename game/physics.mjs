import { FIELD, BASE, DT, HZ, MAX_COLLISIONS, clamp } from './config.mjs';
import {barrage,reflectStar} from './pilot-stars.mjs';
import {stars} from './pilot-config.mjs';

import { random } from './rng.mjs';
import { resolveHitEffects, isFrozen, tickShotEffects, applyDamage } from './effects.mjs';

const EPS = 1e-7, TIME_EPS = 1e-10;
const dot = (x,y,nx,ny) => x*nx+y*ny;
const distanceSquared = (x,y,b) => (x-clamp(x,b.x,b.x+b.w))**2+(y-clamp(y,b.y,b.y+b.h))**2;

export function createShot(run, angle, charged=false) {
  const rad = angle * Math.PI / 180, dx = Math.cos(rad), dy = -Math.sin(rad);
  const id = run.nextId++, s = run.stats;
  const heavy=run.ranks.heavy||0, charge=charged?(run.ranks.charge||0):0;
  const launchSpeed=s.speed*(1-.1*heavy);
  return {
    id, rootId:id, kind:'main', x:run.cannon.x+FIELD.muzzle*dx, y:run.cannon.y+FIELD.muzzle*dy,
    vx:launchSpeed*dx, vy:launchSpeed*dy, radius:s.radius*(1+.5*heavy)*(charge?1.5:1),
    damage:s.damage*(s.shotDamageMultiplier??1)*(1+.6*heavy)*(1+charge),panelDamage:s.damage*(s.shotDamageMultiplier??1),
    crit:s.crit, critPower:s.critPower, finisher:s.finisher,
    effects:{blast:run.ranks.blast||0,chain:run.ranks.chain||0,burn:run.ranks.burn||0,
      lightning:run.ranks.lightning||0,overload:run.ranks.overload||0,frost:run.ranks.frost||0,shatter:run.ranks.shatter||0,
      split:run.ranks.split||0,momentum:run.ranks.momentum||0,accelerate:run.ranks.accelerate||0,aim:run.ranks.aim||0,
      heavy,charge:run.ranks.charge||0,nova:run.evolved?.frost==='nova',plasma:run.evolved?.lightning==='plasma',
      fission:run.evolved?.blast==='fission'},
    launchSpeed,brickBounces:0,charged:charge>0,
    pierce:s.pierce, bounce:s.bounce, ttl:Math.round(s.lifetime*HZ),
    contacts:new Set(), hits:0, floorSeen:false, reflected:false, alive:true
  };
}

export function createAuxShot(run,{kind,x,y,angle,speed,damage,rootId,sourceBrick}){
  const id=run.nextId++;
  return {id,rootId:rootId??id,kind,x,y,vx:speed*Math.cos(angle),vy:speed*Math.sin(angle),
    radius:BASE.radius/2,damage,pierce:0,bounce:0,ttl:2*HZ,
    contacts:new Set(sourceBrick===undefined?[]:[sourceBrick]),hits:0,floorSeen:false,reflected:false,alive:true};
}

function splitShot(run,shot,brick,nx,ny,raw,events){
  const rank=shot.effects?.split;
  if(shot.kind!=='main'||shot.hits!==1)return;
  const angle=Math.atan2(shot.vy,shot.vx),speed=Math.hypot(shot.vx,shot.vy);
  const groups=[];
  if(rank)groups.push({count:1+rank,ratio:.35,offset:0,tag:'split'});
  if(shot.effects?.fission&&shot.effects.blast)groups.push({count:4,ratio:.25,offset:Math.PI/4,tag:'fission'});
  for(const {count,ratio,offset,tag} of groups){
    for(let i=0;i<count;i++){
      const child=createAuxShot(run,{kind:'sub',x:shot.x-shot.radius*nx,y:shot.y-shot.radius*ny,
        angle:angle+offset+i*2*Math.PI/count,speed,damage:raw*ratio,rootId:shot.rootId,sourceBrick:brick.id});
      run.shots.push(child);
      events.push(record(run,child,'fire',null,1,[tag]));
    }
  }
}

function enhanceReflection(run,shot,brick,nx,ny){
  if(shot.kind!=='main')return;
  shot.brickBounces=(shot.brickBounces??0)+1;
  const {accelerate=0,aim=0}=shot.effects??{};
  const speed=Math.hypot(shot.vx,shot.vy);
  shot.launchSpeed??=speed;
  const nextSpeed=Math.min(speed*(1+.1*accelerate),shot.launchSpeed*3);
  let angle=Math.atan2(shot.vy,shot.vx);
  if(aim){
    const distance=b=>Math.hypot(b.x+b.w/2-brick.x-brick.w/2,b.y+b.h/2-brick.y-brick.h/2);
    const target=run.bricks.filter(b=>b.id!==brick.id&&b.hp>0)
      .sort((a,b)=>distance(a)-distance(b)||a.id-b.id)[0];
    if(target){
      const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
      const desired=Math.atan2(target.y+target.h/2-shot.y,target.x+target.w/2-shot.x);
      const limit=aim*Math.PI/12;
      angle+=clamp(delta(desired,angle),-limit,limit);
      const normal=Math.atan2(ny,nx);
      angle=normal+clamp(delta(angle,normal),-Math.PI/2,Math.PI/2);
    }
  }
  if(accelerate||aim){shot.vx=nextSpeed*Math.cos(angle);shot.vy=nextSpeed*Math.sin(angle);}
}

// Exact swept circle vs axis-aligned rectangle: broad phase, straight faces, then quarter-circle corners.
// Time is measured in seconds. The normal points away from the brick.
export function sweepCircleRect(s,b,maxTime) {
  const {x,y,vx,vy,radius:r}=s, left=b.x,right=b.x+b.w,top=b.y,bottom=b.y+b.h;
  const endX=x+vx*maxTime,endY=y+vy*maxTime;
  if(Math.max(x,endX)<left-r-EPS || Math.min(x,endX)>right+r+EPS ||
     Math.max(y,endY)<top-r-EPS || Math.min(y,endY)>bottom+r+EPS) return null;
  const qx=clamp(x,left,right),qy=clamp(y,top,bottom), dx=x-qx,dy=y-qy, len=Math.hypot(dx,dy);
  if(len < r-EPS) {
    if(len>EPS)return {time:0,nx:dx/len,ny:dy/len,depth:r-len};
    const sides=[{d:x-left,nx:-1,ny:0},{d:right-x,nx:1,ny:0},{d:y-top,nx:0,ny:-1},{d:bottom-y,nx:0,ny:1}];
    sides.sort((a,b)=>a.d-b.d);
    return {time:0,nx:sides[0].nx,ny:sides[0].ny,depth:r+sides[0].d};
  }
  let best=null;
  function consider(t,nx,ny,valid) {
    if(!valid || t < -TIME_EPS || t > maxTime+TIME_EPS || dot(vx,vy,nx,ny)>=-EPS)return;
    t=clamp(t,0,maxTime);
    if(!best || t<best.time-TIME_EPS)best={time:t,nx,ny,depth:0};
  }
  if(vx>EPS){const t=(left-r-x)/vx, py=y+t*vy;consider(t,-1,0,py>=top-EPS&&py<=bottom+EPS);}
  if(vx<-EPS){const t=(right+r-x)/vx, py=y+t*vy;consider(t,1,0,py>=top-EPS&&py<=bottom+EPS);}
  if(vy>EPS){const t=(top-r-y)/vy, px=x+t*vx;consider(t,0,-1,px>=left-EPS&&px<=right+EPS);}
  if(vy<-EPS){const t=(bottom+r-y)/vy, px=x+t*vx;consider(t,0,1,px>=left-EPS&&px<=right+EPS);}
  const a=vx*vx+vy*vy;
  if(a>EPS)for(const [cx,cy,sx,sy] of [[left,top,-1,-1],[right,top,1,-1],[left,bottom,-1,1],[right,bottom,1,1]]){
    const ox=x-cx,oy=y-cy, halfB=ox*vx+oy*vy, c=ox*ox+oy*oy-r*r;
    const discriminant=halfB*halfB-a*c;
    if(discriminant<0)continue;
    const t=(-halfB-Math.sqrt(discriminant))/a;
    const nx=(ox+vx*t)/r,ny=(oy+vy*t)/r;
    consider(t,nx,ny,nx*sx>=-EPS&&ny*sy>=-EPS);
  }
  return best;
}

function wallContact(s,remaining) {
  const r=s.radius;
  let time=Infinity, axes=[];
  function add(t,axis,face){
    if(t < -TIME_EPS || t > remaining+TIME_EPS)return;
    t=clamp(t,0,remaining);
    if(t<time-TIME_EPS){time=t;axes=[{axis,face}];}
    else if(Math.abs(t-time)<=TIME_EPS)axes.push({axis,face});
  }
  if(s.vx>EPS)add((FIELD.width-r-s.x)/s.vx,'x','right');
  if(s.vx<-EPS)add((r-s.x)/s.vx,'x','left');
  if(s.vy>EPS)add((FIELD.height-r-s.y)/s.vy,'y','floor');
  if(s.vy<-EPS)add((r-s.y)/s.vy,'y','ceiling');
  return axes.length?{time,axes}:null;
}
function releaseSeparated(s,bricksById) {
  for(const id of s.contacts){
    const b=bricksById.get(id);
    if(!b || b.hp<=0 || distanceSquared(s.x,s.y,b)>(s.radius+EPS)**2)s.contacts.delete(id);
  }
}
function record(run,s,type,targetId=null,amount=0,tags=[]){
  if(s.kind==='star'&&!tags.length)tags=['pilot','R06','copy'];
  return {type,tick:run.tick,sourceId:s.id,targetId,rootId:s.rootId,amount,depth:0,tags,shotKind:s.kind,hits:s.hits};
}
function expire(run,s,events,reason){
  if(s.alive===false)return;
  s.alive=false; events.push(record(run,s,'expire',null,0,[reason]));
}
function reflect(s,nx,ny){
  const projection=dot(s.vx,s.vy,nx,ny);
  if(projection<0){s.vx-=2*projection*nx; s.vy-=2*projection*ny;}
}
function reflectWall(s,axes){
  for(const {axis,face} of axes){
    if(axis==='x'){s.vx=-s.vx;s.x=face==='left'?s.radius:FIELD.width-s.radius;}
    else{s.vy=-s.vy;s.y=face==='ceiling'?s.radius:FIELD.height-s.radius;}
  }
  if(axes.some(a=>a.face==='floor')&&!s.floorSeen){
    s.floorSeen=true;
    const speed=Math.hypot(s.vx,s.vy), minAngle=25*Math.PI/180;
    if(Math.atan2(Math.abs(s.vy),Math.abs(s.vx))<minAngle){
      s.vx=(Math.sign(s.vx)||1)*speed*Math.cos(minAngle);
      s.vy=-speed*Math.sin(minAngle);
    }
  }
}
function move(s,t){s.x+=s.vx*t;s.y+=s.vy*t;}
export function moveShots(run) {
  const events=[], ordered=run.bricks.slice().sort((a,b)=>a.id-b.id), byId=new Map(ordered.map(b=>[b.id,b]));
  for(const s of run.shots.slice().sort((a,b)=>a.id-b.id)){
    if(s.alive===false)continue;
    const unlimited=barrage(run,s);
    s.contacts??=new Set();
    if(s.ttl<=0){expire(run,s,events,'lifetime');continue;}
    // Moving bricks are already at this step's positions. Keep a new shot within the legal wall limits.
    s.x=clamp(s.x,s.radius,FIELD.width-s.radius);
    s.y=clamp(s.y,s.radius,FIELD.height-s.radius);
    let remaining=DT, collisions=0;
    while(remaining>TIME_EPS && s.alive!==false){
      releaseSeparated(s,byId);
      const wall=wallContact(s,remaining);
      let hit=null;
      for(const b of ordered){
        if(b.hp<=0 || s.contacts.has(b.id))continue;
        const c=sweepCircleRect(s,b,remaining);
        if(c && (!hit || c.time<hit.time-TIME_EPS))hit={...c,b};
      }
      if(!wall&&!hit){move(s,remaining);remaining=0;break;}
      if(collisions>=MAX_COLLISIONS){run.metrics.collisionLimitHits++;break;}
      collisions++;
      // Stable tie: a wall is resolved first when a brick and a wall coincide.
      const onWall=wall&&(!hit||wall.time<=hit.time+TIME_EPS);
      const t=onWall?wall.time:hit.time;
      move(s,t); remaining=Math.max(0,remaining-t);
      if(onWall){
        reflectWall(s,wall.axes);
        if(unlimited)reflectStar(run,s,wall.axes);
      }else{
        const {b,nx,ny,depth}=hit;
        s.contacts.add(b.id);
        if(s.kind==='star'){
          const previous=s.lastHit.get(b.id)??-Infinity;
          if(run.tick-previous<stars.cooldown){
            reflect(s,nx,ny);
            if(depth>0){s.x+=nx*(depth+EPS);s.y+=ny*(depth+EPS);}
            continue;
          }
          s.lastHit.set(b.id,run.tick);
          if(s.lastHit.size>32){
            for(const [id,tick] of s.lastHit)if(run.tick-tick>=stars.cooldown)s.lastHit.delete(id);
          }
        }
        s.hits++;
        const critical=s.kind==='main' && s.critPower && random(run.rng,'combat')<(s.crit??5)/100;
        const shatter=s.kind==='main'&&isFrozen(b,run.tick)?1+.5*(s.effects?.shatter??0):1;
        const momentum=s.kind==='main'?1+.15*(s.effects?.momentum??0)*(s.brickBounces??0):1;
        const finisher=s.kind==='main'&&!s.pierce&&!s.bounce?(s.finisher??1):1;
        const raw=s.damage*(critical?s.critPower:1)*finisher*shatter*momentum;
        const visual={x:s.x,y:s.y,critical:Boolean(critical),shatter:shatter>1,pierce:s.pierce>0};
        const audio={shieldBreak:b.shield===1,momentum:momentum>1};
        const wasBurning=Boolean(b.status?.burn),wasFrozen=isFrozen(b,run.tick),oldFrost=b.status?.frost;
        events.push({...record(run,s,'hit',b.id,raw),visual,audio});
        const result=applyDamage(run,b,{...record(run,s,'damage',b.id,raw),amount:raw,visual},event=>events.push(event),{direct:true});
        if(s.kind==='main'&&(s.brickBounces??0)>0&&!result.blocked)run.metrics.bounceHits=(run.metrics.bounceHits??0)+1;
        if(!result.blocked){
          resolveHitEffects(run,s,b,raw,events);
          audio.burn=!wasBurning&&Boolean(b.status?.burn);
          audio.frost=Boolean(b.status?.frost)&&b.status.frost!==oldFrost;
          audio.freeze=!wasFrozen&&isFrozen(b,run.tick);
          splitShot(run,s,b,nx,ny,raw,events);
        }
        if(s.pierce>0)s.pierce--;
        else if(s.bounce>0||unlimited){
          if(!unlimited)s.bounce--;
          s.reflected=true;reflect(s,nx,ny);
          const oldVx=s.vx,oldVy=s.vy;
          enhanceReflection(run,s,b,nx,ny);
          // Push out an initial overlap caused by brick movement; normal impact needs no correction.
          if(depth>0){s.x+=nx*(depth+EPS);s.y+=ny*(depth+EPS);}
          events.push({...record(run,s,'bounce',b.id,1),audio:{
            accelerate:Math.hypot(s.vx,s.vy)>Math.hypot(oldVx,oldVy)+EPS,
            aim:Math.abs(oldVx*s.vy-oldVy*s.vx)>EPS
          }});
        }else expire(run,s,events,'impact');
      }
      // Nudge along the actual outgoing motion but charge the elapsed time.
      if(s.alive!==false && remaining>0){
        const nudge=Math.min(remaining,EPS*4/Math.max(1,Math.hypot(s.vx,s.vy)));
        move(s,nudge); remaining-=nudge;
        s.x=clamp(s.x,s.radius,FIELD.width-s.radius);
        s.y=clamp(s.y,s.radius,FIELD.height-s.radius);
      }
    }
    releaseSeparated(s,byId);
    tickShotEffects(run,s,events);
    if(!unlimited)s.ttl--;
    if(s.ttl<=0)expire(run,s,events,'lifetime');
  }
  run.bricks=run.bricks.filter(b=>b.hp>0);
  run.shots=run.shots.filter(s=>s.alive!==false);
  return events;
}
