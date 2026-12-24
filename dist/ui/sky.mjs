import { FIELD,HZ } from '../game/config.mjs';

export const skyTokens={
  free:12,full:100,blastWeight:8,arcWeight:2,fadeInLoadSec:.18,recoverSec:.85,dtCapSec:.05,
  densityFloor:.25,alphaFloor:.35,mistFloor:.40,speedFloor:.75,edgeSoftness:.04,
  layers:[
    {id:'dust',count:32,alpha:.24,heightPerSec:.025,sizePx:.9,tailPx:0},
    {id:'star',count:12,alpha:.30,heightPerSec:.09,sizePx:1.1,tailPx:2},
    {id:'streak',count:4,alpha:.32,heightPerSec:.26,sizePx:1.2,tailPx:10}
  ]
};
const clip=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
export function skyStep(previous,{shots,blasts,arcs,dt,paused=false,reduced=false,off=false},sky=skyTokens){
  const count=x=>Number.isFinite(x)?Math.max(0,Math.floor(x)):0;
  const weight=count(shots)+sky.blastWeight*count(blasts)+sky.arcWeight*count(arcs);
  const u=clip((weight-sky.free)/(sky.full-sky.free)),target=u*u*(3-2*u);
  const last=Number.isFinite(previous)?clip(previous):target;
  const seconds=paused?0:clip(Number.isFinite(dt)?dt:0,0,sky.dtCapSec);
  const tau=target>last?sky.fadeInLoadSec:sky.recoverSec;
  const load=last+(target-last)*(-Math.expm1(-seconds/tau));
  const scale=floor=>1-(1-floor)*load;
  return {weight,target,load,density:off?0:reduced?.25:scale(sky.densityFloor),
    alpha:off?0:reduced?.35:scale(sky.alphaFloor),mist:off?0:reduced?.4:scale(sky.mistFloor),
    speed:off||reduced||paused?0:scale(sky.speedFloor)};
}
export function starGate(rank,total,density,softness=skyTokens.edgeSoftness){
  if(total<=0||rank<0||rank>=total||density<=0)return 0;
  if(density>=1)return 1;
  const half=Math.min(softness,density,1-density,.49/total);
  const t=clip((density-(rank+.5)/total+half)/(2*half));
  return t*t*(3-2*t);
}
const visible=(x,y)=>x>=0&&x<=FIELD.width&&y>=0&&y<=FIELD.height;
// Segment clipping, including arcs with both endpoints outside the viewport.
function arcVisible(a,b){
  let low=0,high=1;
  for(const [start,delta,max] of [[a.x,b.x-a.x,FIELD.width],[a.y,b.y-a.y,FIELD.height]]){
    if(delta===0){if(start<0||start>max)return false;continue;}
    const x=-start/delta,y=(max-start)/delta;
    low=Math.max(low,Math.min(x,y));high=Math.min(high,Math.max(x,y));
    if(low>high)return false;
  }
  return true;
}
export function createPressure(){
  let blasts=[],arcs=[];
  function capture(view){
    const tick=view.tick;
    blasts=blasts.filter(e=>e.until>tick);arcs=arcs.filter(e=>e.until>tick);
    const seen=new Set();
    for(const event of view.events){
      const v=event.visual;
      if(event.type==='explosion'&&v?.center&&visible(v.center.x,v.center.y))
        blasts.push({until:tick+HZ*.18});
      if(event.type==='damage'&&v?.from&&v.target&&event.tags?.some(t=>['lightning','overload','plasma'].includes(t))){
        const key=[event.sourceId,event.targetId,v.from.x,v.from.y].join('/');
        if(!seen.has(key)&&arcVisible(v.from,v.target)){
          seen.add(key);arcs.push({until:tick+20});
        }
      }
    }
  }
  function counts(view){
    const tick=view?.tick??0;
    const p=view?.pilot;
    const support=(p?.rockets?.length??0)+(p?.bolts?.length??0)+(p?.rush?.length??0);
    return {shots:support+(view?.shots??[]).filter(s=>s.alive!==false&&visible(s.x,s.y)).length,
      blasts:blasts.filter(e=>e.until>tick).length,arcs:arcs.filter(e=>e.until>tick).length};
  }
  return {capture,counts,reset(){blasts=[];arcs=[];}};
}
function randomSource(){
  let state=0x5eace123;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function pool(){
  const random=randomSource();
  return skyTokens.layers.flatMap(layer=>{
    const ranks=Array.from({length:layer.count},(_,i)=>i);
    for(let i=ranks.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ranks[i],ranks[j]]=[ranks[j],ranks[i]];}
    return ranks.map(rank=>{
      const x=random(),outer=layer.id==='streak';
      return {layer,rank,x:outer?(x<.5?x*.44:.78+(x-.5)*.44):x,y:random(),
        velocity:.85+.3*random(),drift:outer?(x<.5?-.12:.12):0};
    });
  });
}
export function createSky(){
  let stars=pool(),last=null,load,frame=null,plate=null;
  function reset(){stars=pool();last=null;load=undefined;frame=null;}
  function update(now,counts,{paused=false,reduced=false,off=false}={}){
    const dt=paused||last===null?0:clip((now-last)/1000,0,skyTokens.dtCapSec);
    last=paused?null:now;
    frame=skyStep(load,{...counts,dt,paused,reduced,off});load=frame.load;
    for(const s of stars){
      const distance=s.layer.heightPerSec*s.velocity*frame.speed*dt;
      s.y+=distance;s.x+=distance*s.drift*FIELD.height/FIELD.width;
      if(s.y>1.04){s.y-=1.08;}
      if(s.x<0)s.x+=1;if(s.x>1)s.x-=1;
    }
    return frame;
  }
  function draw(ctx,scale,reduced=false){
    if(!frame||!frame.density)return;
    ctx.save();
    if(!plate&&typeof OffscreenCanvas!=='undefined'){
      plate=new OffscreenCanvas(FIELD.width,FIELD.height);
      const c=plate.getContext('2d'),w=FIELD.width,h=FIELD.height;
      c.save();c.translate(w*.55,h*.72);c.rotate(-.43);c.scale(1,.19);
      const mist=c.createRadialGradient(0,0,0,0,0,w*.8);
      mist.addColorStop(0,'#28345230');mist.addColorStop(.52,'#28345218');mist.addColorStop(1,'#28345200');
      c.fillStyle=mist;c.fillRect(-w,-w,w*2,w*2);c.restore();
      const x=-.07*w,y=.81*h,r=.17*w;
      const planet=c.createRadialGradient(x-r*.3,y+r*.2,r*.35,x,y,r);
      planet.addColorStop(0,'#101625');planet.addColorStop(.82,'#101625');planet.addColorStop(.96,'#283452');planet.addColorStop(1,'#18233b');
      c.globalAlpha=.30;c.fillStyle=planet;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    }
    if(plate){ctx.globalAlpha=frame.mist;ctx.drawImage(plate,0,0);}
    for(const s of stars){
      const layer=s.layer,alpha=layer.alpha*frame.alpha*starGate(s.rank,layer.count,frame.density);
      if(alpha<.002)continue;
      const x=s.x*FIELD.width,y=s.y*FIELD.height,r=layer.sizePx/(2*scale);
      if(!reduced&&layer.tailPx){
        const tail=layer.tailPx/scale;
        // Three progressively brighter sections, with no retained trail across wrapping.
        for(let i=0;i<3;i++){
          ctx.globalAlpha=alpha*(i+1)/4;ctx.strokeStyle='#8391ba';ctx.lineWidth=r;
          ctx.beginPath();ctx.moveTo(x-s.drift*tail*(1-i/3),y-tail*(1-i/3));
          ctx.lineTo(x-s.drift*tail*(1-(i+1)/3),y-tail*(1-(i+1)/3));ctx.stroke();
        }
      }
      ctx.globalAlpha=alpha;ctx.fillStyle='#8391ba';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  return {reset,update,draw,snapshot:()=>({frame:frame&&{...frame},stars:stars.map(({x,y,rank})=>({x,y,rank}))})};
}
