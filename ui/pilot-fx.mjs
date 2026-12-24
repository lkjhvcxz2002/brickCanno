import {sprite} from '../assets/pilots/v2.mjs';
import {FIELD} from '../game/config.mjs';
import {pilotData,pilotText} from '../game/pilot-data.mjs';
import {shape,burst,ink,gold,cream} from '../assets/comic.mjs';

const {deathY,width,columnWidth,cannonX,cannonY}=FIELD;
const colors={R01:'#ff6742',R06:'#46ffe1',R11:'#86dfff',R25:'#54ffaf'};
const duration=1050;

function arc(c,x,y,r,color,w){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=w;c.stroke();
}

// The core spans the full lane immediately. Fork positions are deterministic and
// travel smoothly instead of re-rolling each frame or using simulation RNG.
function strike(c,lane,t,reduced){
  const x=(lane[0]-1)*columnWidth,w=lane.length*columnWidth;
  const center=x+w/2;
  c.save();
  c.beginPath();c.rect(x,0,w,deathY);c.clip();
  c.globalAlpha*=1-Math.max(0,(t-.52)/.48);
  c.fillStyle='#4459ff42';c.fillRect(x,0,w,deathY);
  c.strokeStyle='#7addff';c.lineWidth=3;c.strokeRect(x,0,w,deathY);
  const power=reduced ? .5 : 1-.7*t;
  const glow=c.createLinearGradient(x,0,x+w,0);
  for(const [stop,color] of [[0,'#653aff00'],[.34,'#5639ff99'],[.5,'#26deff'],[.66,'#5639ff99'],[1,'#653aff00']]){
    glow.addColorStop(stop,color);
  }
  c.fillStyle=glow;c.fillRect(x,0,w,deathY);
  for(const [size,color] of [[44,'#358bffad'],[24,'#39eaff'],[12,'#fff']]){
    c.fillStyle=color;c.fillRect(center-size*power/2,0,size*power,deathY);
  }
  if(!reduced){
    c.lineJoin='bevel';
    for(const side of [-1,1]){
      c.beginPath();c.moveTo(center,0);
      for(let i=1;i<24;i++){
        const y=(i+.36*Math.sin(i*2+side))*deathY/24;
        const offset=32+22*Math.sin(i*4.1+side+t*7)+12*Math.cos(i*2.65-t*9);
        c.lineTo(center+side*offset,y);
        if(i%4===1){
          c.lineTo(center+side*72,y+45);
          c.moveTo(center+side*offset,y);
        }
      }
      c.lineTo(center,deathY);
      for(const [color,size] of [['#3268ff88',16],['#70dfff',7],['white',3]]){
        c.strokeStyle=color;c.lineWidth=size*power;c.stroke();
      }
    }
    const y=(deathY-28)*Math.min(1,t*3.8);
    burst(c,center,y,74*power,'#78eaff',12);
    burst(c,center,y,51*power,'white',8);
    for(let i=0;i<3;i++){
      const v=(t*1.2+i/3)%1;
      c.beginPath();c.ellipse(center,v*deathY,65*power,12,0,0,Math.PI*2);
      c.strokeStyle='#dffaff';c.lineWidth=4;c.stroke();
    }
  }
  c.restore();
}

function impact(c,event){
  const {x,y,r,color,age}=event;
  const t=age/440;
  const radius=r*(1-(1-t)**3);
  c.save();c.globalAlpha=1-t;
  arc(c,x,y,radius,color,5);
  arc(c,x,y,radius*.83,'white',2);
  burst(c,x,y,radius*.83,color,10);
  burst(c,x,y,radius*.55,cream,8);
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5+t*.5;
    const dx=Math.cos(a),dy=Math.sin(a);
    shape(c,i%2?color:cream,[x+dx*radius*.8,y+dy*radius*.8,
      x+dx*radius-dy*5,y+dy*radius+dx*5,x+dx*radius*1.18,y+dy*radius*1.18]);
  }
  c.restore();
}

function callout(c,signal,scale,t,reduced){
  const {color,id,label,right}=signal;
  const size=Math.min(1/scale,width/275);
  c.save();
  c.translate(right?width-132*size:6*size,deathY-42*size);
  c.scale(size,size);
  if(!reduced)c.translate(-8*Math.max(0,1-t*9),0);
  c.globalAlpha*=Math.min(1,(1-t)*5);
  c.lineJoin='round';
  shape(c,ink,[6,0,126,0,117,29,0,29],color,1.6);
  shape(c,color,[6,0,14,0,6,29,0,29]);
  c.font='italic 900 14px "Microsoft JhengHei",system-ui,sans-serif';
  c.textBaseline='middle';c.textAlign='center';c.fillStyle=cream;
  c.fillText(label,65,14,100);
  if(id==='R06'){
    for(let i=0;i<3;i++){
      const x=45+i*20;
      burst(c,x,29,9,ink,5);
      burst(c,x,29,7,i<signal.streak?gold:'#576c88',5);
    }
  }
  c.restore();
}

export function createPilotFx(){
  let serial=0,lastTime,signal;
  const impacts=[],bursts=new Map();
  function reset(){
    serial=0;signal=null;lastTime=undefined;bursts.clear();impacts.length=0;
  }
  function capture(view,event){
    const key=event.sourceId;
    if(event.type==='starburst'){
      const {x,y}=event.visual.center;
      const cell=Math.floor(x/96)+8*Math.floor(y/96);
      bursts.set(cell,{x,y,age:0});
      return;
    }
    if(impacts.length>=12)return;
    if(key==='R11'&&event.type==='damage'&&event.visual?.target){
      const {x,y}=event.visual.target;
      impacts.push({x,y,r:46,color:colors.R11,age:0});
      return;
    }
    if(event.shotKind==='rocket'&&event.type==='explosion'&&event.tags.includes('rocket')){
      impacts.push({...event.visual.center,age:0,rocket:true});
    }
  }
  function draw(c,view,scale,now,reduced){
    const p=view?.pilot;
    if(!p||!colors[p.id])return;
    // Only the presentation clock advances the effect, independent of battle speed.
    const dt=view.phase==='running'&&lastTime!=null?Math.max(0,now-lastTime):0;
    lastTime=now;
    if(signal)signal.age+=dt;
    if(p.serial!==serial){
      serial=p.serial;
      const id=p.id,finish=id==='R06'&&p.rounds===3;
      const lanes=id==='R11'?p.columns.map(col=>pilotData.characters.R11.params.lanes[col]):[];
      const title=p.notice||pilotText[id].skill;
      signal={id,lanes,age:0,color:finish?gold:colors[id],streak:Math.floor(p.progress/2),
        label:lanes.length?title+' ×'+lanes.length:title,right:lanes.length>0&&lanes[0][0]<=3};
    }
    if(signal?.age>=duration)signal=null;
    if(signal){
      const t=signal.age/duration;
      for(const lane of signal.lanes)strike(c,lane,t,reduced);
      if(!reduced&&!signal.lanes.length&&t<.42){
        c.save();c.globalAlpha=1-t/.42;
        arc(c,cannonX,cannonY,44+t*220,signal.color,6);
        burst(c,cannonX,cannonY-33,52*(1-t),signal.color,10);
        c.restore();
      }
      // Yield to approaching enemies and keep the warning line clear.
      if(!view.bricks.some(b=>b.hp>0&&b.y+b.h>deathY-132))callout(c,signal,scale,t,reduced);
    }
    for(const [cell,b] of bursts){
      b.age+=dt;
      if(b.age>=260||reduced)bursts.delete(cell);
      else sprite(c,'r06-nova',b.x,b.y,0,1-b.age/260,.6+b.age/260);
    }
    for(let i=impacts.length-1;i>=0;i--){
      const e=impacts[i];e.age+=dt;
      if(e.age>=440||reduced)impacts.splice(i,1);
      else if(e.rocket)sprite(c,'r01-impact',e.x,e.y,0,1-e.age/440,.6+e.age/440);
      else impact(c,e);
    }
  }
  return {capture,draw,reset};
}
