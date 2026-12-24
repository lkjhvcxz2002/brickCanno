import {captain as cfg,power,targets} from './pilot-config.mjs';
import {FIELD,DT,clamp} from './config.mjs';
import {launch,contact,direction,strike} from './pilot-weapons.mjs';

export function deploy(run){
  const p=run.pilot;
  for(let i=p.pods.length;i<cfg.counts[p.progress];i++){
    const wing=Math.floor(i/2);
    p.pods.push({x:360+(i%2?1:-1)*(78+74*wing),y:809-47*wing,ready:run.tick+1});
  }
  if(p.end)for(const pod of p.pods)pod.ready=p.start;
}

function steer(s,enemy){
  const angle=Math.atan2(s.vy,s.vx);
  let desired;
  if(enemy)desired=direction(s,enemy);
  else{
    const dx=s.x-360,dy=s.y-420;
    const orbit=Math.atan2(dy,dx);
    desired=orbit+Math.PI/2+Math.atan((Math.hypot(dx,dy)-246)/100);
  }
  const delta=desired-angle;
  const turn=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-cfg.turn,cfg.turn);
  s.vx=cfg.speed*Math.cos(angle+turn);
  s.vy=cfg.speed*Math.sin(angle+turn);
}

function launchRocket(run,pod,enemy){
  const p=run.pilot;
  if(p.rockets.length>=cfg.limit){
    const oldest=p.rockets.findIndex(s=>s.target==null);
    p.rockets.splice(Math.max(0,oldest),1);
  }
  const w=power(run);
  const s=launch(run,'rocket',pod,enemy?direction(pod,enemy):-Math.PI/2,cfg.speed,cfg.radius,w*cfg.direct);
  s.target=enemy?.id;
  s.area=Math.max(cfg.area,72+12*(run.ranks.blast||0));
  s.splash=w*cfg.splash;
  p.rockets.push(s);
  pod.ready=run.tick+cfg.delays[p.progress];
  pod.fired=run.tick;
}

export function captainStep(run){
  const p=run.pilot;
  if(p.end&&run.tick>=p.end){
    p.end=p.progress=0;
    p.pods.length=0;
    p.notice='';
  }
  if(!p.pods.length&&!p.rockets.length)return;
  const enemies=targets(run);
  let index=0;
  for(const pod of p.pods){
    if(run.tick>=pod.ready&&(enemies.length||p.end)){
      launchRocket(run,pod,enemies[index++%enemies.length]);
    }
  }
  p.rockets=p.rockets.filter(s=>{
    if(run.tick-s.tick>=cfg.lifetime)return false;
    const target=enemies.find(b=>b.hp>0&&b.id===s.target)??enemies.find(b=>b.hp>0);
    s.target=target?.id;
    steer(s,target);
    const hit=contact(run,s);
    if(hit){
      strike(run,s,hit,s.area,s.splash);
      return false;
    }
    if(s.x<cfg.radius||s.x>FIELD.width-cfg.radius)s.vx*=-1;
    if(s.y<cfg.radius||s.y>FIELD.height-cfg.radius)s.vy*=-1;
    s.x=clamp(s.x,cfg.radius,FIELD.width-cfg.radius);
    s.y=clamp(s.y,cfg.radius,FIELD.height-cfg.radius);
    return true;
  });
}
