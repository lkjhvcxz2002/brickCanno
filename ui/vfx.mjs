import { hullColor } from '../assets/enemies/hulls.mjs';
import { burst,shape,ice,gold } from '../assets/comic.mjs';
import { HZ } from '../game/config.mjs';
import {createPilotFx} from './pilot-fx.mjs';

const LIMITS={numbers:40,particles:120};
export function createVfx(){
  let numbers=[],particles=[],signals=[];
  const fired=new Map();
  const flash=(kind,tick)=>Math.max(0,1-(tick-(fired.get(kind)??-Infinity))/(HZ*.09));
  const pilotFx=createPilotFx();
  const reset=(keepPilot=false)=>{
    numbers=[];particles=[];signals=[];fired.clear();
    if(!keepPilot)pilotFx.reset();
  };
  function capture(view,reduced){
    const tick=view.tick;
    numbers=numbers.filter(n=>tick-n.tick<26);
    particles=particles.filter(p=>tick-p.tick<29);
    signals=signals.filter(p=>tick-p.tick<p.duration);
    if(reduced){reset(true);return;}
    function scatter(at,count,color,event){
      for(let i=0;i<count&&particles.length<LIMITS.particles;i++){
        const angle=(event.targetId*1.618+i*2.399)%(Math.PI*2),speed=1.2+(i%3)*.5;
        particles.push({x:at.x,y:at.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,tick,color});
      }
    }
    for(const event of view.events){
      if(view.pilot)pilotFx.capture(view,event);
      const visual=event.visual??{},target=visual.target;
      if(event.type==='fire' && event.shotKind==='main')fired.set('main',tick);
      if(event.type==='fire' && event.shotKind==='turret'){
        const shot=view.shots.find(s=>s.id===event.sourceId);
        if(shot){
          const mount=view.turrets.reduce((a,b)=>Math.abs(b.x-shot.x)<Math.abs(a.x-shot.x)?b:a);
          fired.set(mount.x,tick);
        }
      }
      if(event.type==='damage'&&target){
        const n={...target,id:event.targetId,tick,amount:event.amount,critical:visual.critical};
        if(numbers.length<LIMITS.numbers)numbers.push(n);
        else{const match=numbers.find(p=>p.id===n.id);if(match){match.amount+=n.amount;match.tick=tick;}}
        if(event.tags?.includes('lightning')||event.tags?.includes('overload')||event.tags?.includes('plasma')){
          if(visual.from&&signals.length<120)signals.push({kind:'electric',from:visual.from,to:target,tick,duration:20});
        }
        if(visual.shatter)scatter(target,4,'#6DCBFF',event);
      }
      if(event.type==='hit'&&Number.isFinite(visual.x)){
        scatter(visual,3,'#F1F7FF',event);
        if(signals.length<120)signals.push({kind:visual.pierce?'pierce':'hit',id:event.sourceId,x:visual.x,y:visual.y,tick,duration:HZ*.07});
      }
      if(event.type==='bounce'){
        const hit=signals.findLast(s=>s.tick===tick&&s.kind==='hit'&&s.id===event.sourceId);
        if(hit)hit.kind='bounce';
      }
      if(event.type==='kill'&&target){
        scatter(target,6,hullColor(target),event);
        if(signals.length<120)signals.push({kind:'break',...target,tick,duration:HZ*.18});
      }
      if(event.type==='explosion'&&visual.center&&signals.length<120){
        signals.push({kind:'blast',...visual.center,radius:event.radius,wide:event.tags?.includes('wide'),tick,duration:HZ*.18});
        scatter(visual.center,5,'#FF9B54',event);
      }
    }
  }
  function draw(ctx,tick,reduced){
    if(reduced)return;
    for(const s of signals){
      const f=(tick-s.tick)/s.duration;if(f<0||f>=1)continue;
      ctx.globalAlpha=1-f;ctx.lineWidth=2;
      if(s.kind==='blast'||s.kind==='break'){
        if(s.wide){
          ctx.strokeStyle='#ff7157';ctx.beginPath();ctx.arc(s.x,s.y,s.radius,0,Math.PI*2);ctx.stroke();
        }
        const r=(s.wide?50:s.radius??36)*(.32+.68*f);
        burst(ctx,s.x,s.y,r,'#ff482c',12);burst(ctx,s.x,s.y,r*.77,gold,10);burst(ctx,s.x,s.y,r*.45,'#fff');
      }
      else if(s.kind==='electric'){
        ctx.strokeStyle='#B993FF';ctx.beginPath();ctx.moveTo(s.from.x,s.from.y);
        ctx.lineTo((s.from.x+s.to.x)/2+8,(s.from.y+s.to.y)/2-8);ctx.lineTo(s.to.x,s.to.y);ctx.stroke();
      }else if(s.kind==='pierce'){
        shape(ctx,'#fff',[s.x-6,s.y,s.x+10,s.y-24,s.x+4,s.y,s.x-10,s.y+24]);
      }else{
        burst(ctx,s.x,s.y,22,s.kind==='bounce'?ice:gold);burst(ctx,s.x,s.y,13,'white');
      }
    }
    for(const p of particles){
      const age=tick-p.tick;if(age>=29)continue;ctx.globalAlpha=1-age/29;ctx.fillStyle=p.color;
      const x=p.x+p.vx*age,y=p.y+p.vy*age;
      shape(ctx,p.color,[x-5,y,x+2,y-5,x+5,y+2,x,y+4]);
    }
    for(const n of numbers){
      const age=tick-n.tick;if(age>=26)continue;ctx.globalAlpha=1-age/26;ctx.font='bold '+(n.critical?24:18)+'px ui-monospace,monospace';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=n.critical?'#FFD16C':'#F1F7FF';
      ctx.strokeStyle='#081320';ctx.lineWidth=2;
      const label=String(Number(n.amount.toFixed(1))),x=n.x+22,y=n.y-20-age*.8;
      ctx.strokeText?.(label,x,y);ctx.fillText(label,x,y);
    }
    ctx.globalAlpha=1;
  }
  return {reset,capture,draw,flash,pilotFx,counts:()=>({numbers:numbers.length,particles:particles.length,signals:signals.length})};
}
