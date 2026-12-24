import {activate,signal,stars,captain} from './pilot-config.mjs';
import {deploy,captainStep} from './pilot-captain.mjs';
import {starStep} from './pilot-stars.mjs';
import {pilotData} from './pilot-data.mjs';
import {ledger,fleetStep} from './evolution.mjs';
import {HZ} from './config.mjs';
import {createShot} from './physics.mjs';
import {volleyAngles} from './cannon.mjs';
import {applyDamage} from './effects.mjs';
import {FIELD,clamp} from './config.mjs';

function laser(run,params){
  const p=run.pilot;
  p.columns=[];
  for(let col=0;col<6&&p.columns.length<params.maxBeams;col++){
    if(p.groups.some(g=>[0,6,12,18].every(offset=>g.cells.includes(col+offset))))p.columns.push(col);
  }
  p.progress=p.columns.length;
  p.targets=0;
  if(!p.progress)return;
  p.serial++;
  p.beamTick=run.tick;
  const lanes=new Set(p.columns.flatMap(col=>params.lanes[col]));
  const shot=createShot({...run},90);
  const amount=shot.damage*run.stats.count*params.multiplier;
  const hit=new Set();
  for(const b of run.bricks){
    const col=b.column??clamp(Math.floor((b.x+b.w/2)/FIELD.columnWidth),0,8);
    if(b.hp<=0||!lanes.has(col+1)||hit.has(b.id))continue;
    hit.add(b.id);
    applyDamage(run,b,{amount,tags:['pilot','R11'],sourceId:'R11',rootId:'R11',depth:0,hits:0,shotKind:'laser'},
      event=>run.events.push(event),{direct:true});
  }
  p.targets=hit.size;
}

export function createPilot(id){
  if(!Object.hasOwn(pilotData.characters,id))return null;
  const p={id,hand:0,groups:[],queue:[],due:0,rounds:0,progress:0,notice:'',serial:0};
  if(['R01','R06','R25'].includes(id))Object.assign(p,{start:0,end:0,lockedHand:0,bursts:0});
  if(id==='R01')Object.assign(p,{pods:[],rockets:[]});
  if(id==='R06')Object.assign(p,{streak:0,extensions:0,copies:0,randomState:0});
  if(id==='R25')Object.assign(p,ledger());
  return p;
}
function schedule(run,count,modifiers={}){
  const p=run.pilot;
  if(!count)return;
  const snapshot={stats:{...run.stats},ranks:{...run.ranks},evolved:{...run.evolved}};
  p.queue.push({snapshot,remaining:count,hand:p.hand,...modifiers});
  p.due=Math.max(run.tick+1,p.due);
  p.rounds=count;
  p.serial++;
}
export function commitPilot(run){
  const p=run.pilot,b=run.board;
  if(!p||b.moves<=p.hand)return;
  p.hand=b.moves;
  p.previous=p.progress;
  if(p.id==='R11'||p.id==='R16')p.signalTick=run.tick;
  if(p.end && p.id!=='R06'){
    p.lockedHand=p.hand;
    return;
  }
  const groups=b.phase==='clear'?[b.cleared,...b.pendingGroups.map(g=>g.indices)]:[];
  p.groups=groups.map(indices=>({color:b.cells[indices[0]],cells:[...indices]}));
  p.rounds=0;
  p.notice='';
  const params=pilotData.characters[p.id].params;
  if(p.id==='R11')laser(run,params);
  const reds=p.groups.filter(g=>g.color===0).length;
  if(p.id==='R16'){
    if(reds){
      schedule(run,params.rounds[p.progress]);
      p.progress=0;
    }else if(groups.length)p.progress=Math.min(params.cap,p.progress+1);
  }
  if(p.id==='R01'&&reds){
    p.progress=Math.min(3,p.progress+reds);
    if(p.progress===3)activate(run,captain.duration);
    deploy(run);
    signal(run,p.end?'全面轟炸':'浮游砲就位');
  }
  if(p.id==='R06'){
    const count=groups.length;
    if(p.end){
      if(count===3&&p.extensions<stars.extensions){
        p.extensions++;
        p.end=Math.min(p.start+stars.maximum,p.end+stars.extension);
        signal(run,'彈幕延長');
      }
      return;
    }
    p.streak=count===3?p.streak+1:0;
    const gain=count===3?2:count===2||count===4?1:0;
    if(!gain)return;
    p.progress=Math.min(6,p.progress+gain);
    const stage=Math.floor(p.progress/2);
    if(stage>Math.floor(p.previous/2))schedule(run,stage,{extraBounce:stage===2});
    else p.serial++;
    p.signalTick=run.tick;
    p.notice='星能充填';
    if(stage===3){
      p.perfect=p.streak===3;
      p.extensions=0;
      activate(run,p.perfect?stars.perfect:stars.duration);
      p.notice=p.perfect?'完美三連':'火力解放';
    }
  }
}
export function pilotStep(run){
  const p=run.pilot;
  if(p?.id==='R01')captainStep(run);
  if(p?.id==='R06')starStep(run);
  if(p?.id==='R25')fleetStep(run);
  if(!p||!p.queue.length||run.tick<p.due)return;
  const task=p.queue[0];
  const source={...task.snapshot,cannon:run.cannon,nextId:run.nextId};
  for(const angle of volleyAngles(run.cannon.angle,source.stats.count)){
    const shot=createShot(source,angle);
    shot.pilotId=p.id;
    if(task.extraBounce)shot.bounce++;
    run.shots.push(shot);
    run.events.push({type:'fire',tick:run.tick,sourceId:shot.id,rootId:shot.id,targetId:null,
      amount:1,depth:0,tags:['pilot',p.id],shotKind:'main',hits:0,hand:task.hand});
  }
  run.nextId=source.nextId;
  if(!--task.remaining)p.queue.shift();
  p.due+=pilotData.volleyGapSeconds*HZ;
}
