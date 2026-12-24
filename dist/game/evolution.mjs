import {fleet as cfg,activate,signal,targets,power} from './pilot-config.mjs';
import {launch,contact,direction,strike,outside} from './pilot-weapons.mjs';
import {applyDamage} from './effects.mjs';

export function ledger(){
  return {mask:0,colors:[],fighters:[],pending:[],bolts:[],rush:[],scrap:[],lastGroup:'',converted:new Set()};
}

function assemble(run,origin){
  const p=run.pilot,i=p.fighters.length;
  const fighter={id:run.nextId++,origin,born:run.tick,ready:run.tick+1,color:p.colors[i%p.colors.length]};
  p.fighters.push(fighter);
}

function formation(p){
  const n=p.fighters.length,cols=Math.min(n,6);
  for(const [i,f] of p.fighters.entries()){
    const offset=i%cols-(cols-1)/2;
    f.x=360+offset*(n===2?176:106);
    f.y=766-Math.floor(i/cols)*113-33*Math.abs(offset);
  }
}

export function countGroup(run){
  const b=run.board,p=run.pilot;
  if(p?.id!=='R25'||p.end||p.lockedHand===p.hand||b.phase!=='clear'||b.timer!==1)return;
  const group=p.hand+':'+b.combo;
  if(p.lastGroup===group)return;
  p.lastGroup=group;
  const color=b.cells[b.cleared[0]];
  if(p.mask&(1<<color))return;
  p.mask|=1<<color;
  p.colors.push(color);
  p.progress=p.colors.length;
  while(p.fighters.length<cfg.counts[p.progress])assemble(run,p.scrap.shift());
  p.fighters.forEach((f,i)=>{f.color=p.colors[i%p.progress]});
  formation(p);
  if(p.progress===4)activate(run,cfg.duration);
  signal(run,['','收集資料','雙機重組','五機編隊','全面接管'][p.progress]);
}

export function collectScrap(run,event){
  const p=run.pilot;
  if(p?.id!=='R25')return;
  const origin=event.visual?.target;
  if(!p.end){
    if(p.scrap.length<5)p.scrap.push(origin);
    return;
  }
  if(p.fighters.length+p.pending.length>=cfg.limit||p.converted.has(event.targetId))return;
  p.converted.add(event.targetId);
  p.pending.push(origin);
}

function fire(run,f,target){
  const angle=direction(f,target);
  for(const offset of f.color===2?[-.04,.04]:[0]){
    const s=launch(run,'fighter',f,angle+offset,cfg.speed,cfg.radius,power(run)*cfg.damage[f.color]);
    s.color=f.color;
    s.target=target.id;
    s.splash=power(run)*cfg.splash;
    s.arc=power(run)*cfg.arc;
    run.pilot.bolts.push(s);
  }
  f.ready=run.tick+cfg.delay;
}

function impact(run,s,b){
  const fire=s.color===0;
  const result=strike(run,s,b,fire?cfg.area:0,s.splash);
  if(result.blocked)return;
  if(s.color===1&&!result.killed)b.status.allySlowUntil=run.tick+cfg.slow;
  if(s.color===3){
    const distance=t=>Math.hypot(t.x+t.w/2-b.x-b.w/2,t.y+t.h/2-b.y-b.h/2);
    const next=run.bricks.filter(t=>t.hp>0&&t!==b).sort((a,b)=>distance(a)-distance(b)||a.id-b.id)[0];
    if(next)applyDamage(run,next,{tick:run.tick,sourceId:s.id,rootId:s.id,shotKind:'fighter',
      depth:0,hits:1,tags:['pilot','R25','lightning'],amount:s.arc,visual:{from:{x:s.x,y:s.y}}},e=>run.events.push(e));
  }
}

function finish(run){
  const p=run.pilot;
  p.end=p.mask=p.progress=0;
  p.colors.length=p.pending.length=p.scrap.length=0;
  p.converted.clear();
  p.notice='';
  for(const f of p.fighters){
    p.rush.push({...f,vy:-f.y*120/cfg.rush,vx:0,radius:19,damage:power(run)*cfg.rushDamage,
      rootId:f.id,shotKind:'rush',tags:['pilot','R25','rush'],until:run.tick+cfg.rush});
  }
  p.fighters.length=0;
}

export function fleetStep(run){
  const p=run.pilot;
  if(p.pending.length){
    for(const origin of p.pending)assemble(run,origin);
    p.pending.length=0;
    formation(p);
  }
  if(p.end&&run.tick>=p.end)finish(run);
  if(p.fighters.length){
    const enemies=targets(run);
    if(enemies.length){
      let i=0;
      for(const f of p.fighters)if(run.tick>=f.ready)fire(run,f,enemies[i++%enemies.length]);
    }
  }
  p.bolts=p.bolts.filter(s=>{
    const b=contact(run,s);
    if(b)impact(run,s,b);
    return !b&&!outside(s);
  });
  p.rush=p.rush.filter(s=>{
    if(run.tick>=s.until)return false;
    const b=contact(run,s);
    if(b)strike(run,s,b);
    return !b&&!outside(s);
  });
}
