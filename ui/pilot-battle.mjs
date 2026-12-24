import {sprite} from '../assets/pilots/v2.mjs';
import {HZ} from '../game/config.mjs';

const fighters=['fire','ice','split','arc'];
const angle=s=>Math.atan2(s.vx,-s.vy);
function projectile(c,s,tail,body,reduced,short){
  const a=angle(s);
  if(!reduced&&!short)sprite(c,tail,s.x,s.y,a,.82);
  sprite(c,body,s.x,s.y,a);
}

export function drawPilotBattle(c,view,reduced){
  const p=view?.pilot;
  if(!p)return;
  const tick=view.tick;
  const danger=view.bricks.some(b=>b.y+b.h>760);
  const opacity=danger?.55:1;
  if(p.id==='R01'){
    for(const pod of p.pods){
      const y=pod.y+(reduced?0:5*Math.sin(tick*.03+pod.x));
      sprite(c,p.end?'r01-armed':'r01-pod',pod.x,y,0,opacity);
      if(!reduced&&tick-pod.fired<10)sprite(c,'r01-impact',pod.x,y-32,0,.85,.35);
    }
    for(const s of p.rockets){
      const a=angle(s);
      if(!reduced)sprite(c,'r01-plume',s.x-16*Math.sin(a),s.y+16*Math.cos(a),a,.9);
      sprite(c,'r01-rocket',s.x,s.y,a);
    }
  }
  if(p.id==='R06'&&!danger){
    for(let i=0;i<3;i++){
      const x=321+i*39;
      const id=p.end?'r06-gold':'r06-star';
      sprite(c,id,x,835,0,.18,.72);
      if(p.progress<=2*i)continue;
      c.save();
      if(p.progress===2*i+1){c.beginPath();c.rect(x-22,813,22,44);c.clip();}
      sprite(c,id,x,835,0,1,.72);
      c.restore();
    }
  }
  if(p.id==='R25'){
    const marked=new Set();
    for(const bolt of p.bolts){
      const target=view.bricks.find(b=>b.id===bolt.target);
      if(target&&!reduced&&!marked.has(target.id)){
        sprite(c,'r25-link',target.x+target.w/2,target.y+target.h/2,0,.65);
        marked.add(target.id);
      }
      sprite(c,'r25-bolt-'+bolt.color,bolt.x,bolt.y,angle(bolt));
    }
    for(const f of [...p.fighters,...p.rush]){
      const age=(tick-f.born)/HZ;
      const origin=f.origin??{x:360,y:850};
      const t=reduced?1:Math.min(1,age/.27);
      const x=origin.x+(f.x-origin.x)*t,y=origin.y+(f.y-origin.y)*t;
      if(!reduced&&age<.27){
        sprite(c,'r25-scrap',x,y,age*6,1-t*.8);
        if(age>=.12)sprite(c,'r25-rebuild',x,y);
      }else{
        if(!reduced)sprite(c,'r25-launch',x,y+16,0,.72);
        sprite(c,'r25-'+fighters[f.color],x,y,0,opacity);
      }
    }
  }
}

export function drawStar(c,s,p,tick,reduced,crowded){
  const body=s.kind==='star'?'r06-copy':p.end?'r06-gold':'r06-star';
  projectile(c,s,'r06-streak',body,reduced,crowded&&s.id%3!==0);
  if(!reduced&&tick-s.wallTick<11)sprite(c,'r06-reflect',s.wallX,s.wallY,0,1-(tick-s.wallTick)/11);
}
