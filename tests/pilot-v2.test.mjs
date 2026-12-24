import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,step,dispatch,getView} from '../dist/game/engine.mjs';
import {commitPilot} from '../dist/game/pilots.mjs';
import {collectScrap,countGroup} from '../dist/game/evolution.mjs';
import {createClock} from '../dist/game/clock.mjs';
import {cues} from '../dist/audio/events.mjs';

function setup(pilotId){
  const r=createRun({pilotId,seed:42});
  r.bricks=[];
  r.controls.spawn=r.autoFire=false;
  r.nextXp=100000;
  return r;
}
function hand(r,colors){
  const b=r.board;
  b.moves++;
  b.phase=colors.length?'clear':'idle';
  b.cleared=[0,1,2];
  b.pendingGroups=colors.slice(1).map((_,i)=>({indices:[3*i+3,3*i+4,3*i+5]}));
  colors.forEach((color,i)=>b.cells.fill(color,3*i,3*i+3));
  commitPilot(r);
  commitPilot(r);
  b.phase='idle';
}
test('D1 timeout commits once, cancellation and demo never charge',()=>{
  const r=setup('R01');
  dispatch(r,{type:'orbStart',index:4});
  dispatch(r,{type:'orbMove',index:11});
  dispatch(r,{type:'orbTick',elapsedMs:4000});
  assert.equal(dispatch(r,{type:'orbEnd'}),false);
  assert.equal(r.pilot.hand,1);
  assert.throws(()=>getView(r).pilot.pods.push({}),TypeError);
  assert.equal(createRun({mode:'demo',pilotId:'R06'}).pilot,null);
  assert.equal(createRun().pilot,null);
  assert.equal(setup('R01').pilot.hand,0);
});
test('A1–2 captain charges, waits, launches exactly 128 and reacquires',()=>{
  const r=setup('R01'),p=r.pilot;
  hand(r,[0]);
  assert.equal(p.pods.length,2);
  hand(r,[1]);
  assert.equal(p.pods.length,2);
  hand(r,[0,0]);
  assert.equal(p.pods.length,8);
  let count=0;
  for(let i=0;i<960;i++){
    step(r);
    count+=r.events.filter(e=>e.shotKind==='rocket'&&e.type==='fire').length;
    assert.ok(p.rockets.length<=32);
  }
  assert.equal(count,128);
  assert.ok(p.rockets.length>0);
  r.bricks=[{id:999,x:10,y:100,w:76,h:36,column:0,hp:100,speed:0}];
  step(r);
  assert.equal(p.pods.length,0);
  assert.equal(p.rockets[0].target,999);
  assert.equal(p.progress,0);
});
test('B1–4 full stars, extension, pause, capped copies and TTL restoration',()=>{
  const r=setup('R06'),p=r.pilot;
  const three=[0,1,2];
  for(let i=1;i<=3;i++){
    hand(r,three);
    assert.equal(p.rounds,i);
  }
  assert.equal(p.end-p.start,1200);
  const rng=structuredClone(r.rng);
  step(r);
  assert.equal(p.copies,12);
  const main=r.shots.find(s=>s.kind==='main'),ttl=main.ttl;
  dispatch(r,{type:'pause'});
  assert.equal(step(r),false);
  dispatch(r,{type:'resume'});
  for(const seconds of [13,14,14]){
    hand(r,three);
    assert.equal(p.end-p.start,seconds*120);
  }
  while(r.tick<p.end-1){
    step(r);
    assert.ok(p.copies<=120);
  }
  assert.equal(p.copies,120);
  assert.deepEqual(r.rng,rng);
  assert.equal(main.ttl,ttl);
  step(r);
  assert.equal(r.events.filter(e=>e.type==='starburst').length,120);
  assert.equal(main.ttl,ttl-1);
  assert.equal(p.progress,0);
});
test('B2–3 half stars retain progress through misses, ordinary opening',()=>{
  const r=setup('R06');
  for(const [n,expected] of [[2,1],[4,2],[1,2],[3,4],[2,5],[4,6]]){
    hand(r,Array(n).fill(0));
    assert.equal(r.pilot.progress,expected);
  }
  for(const seconds of [8,11,14,14]){
    assert.equal(r.pilot.end-r.pilot.start,seconds*120);
    hand(r,[0,1,2]);
  }
});
test('C1–4 AI counts each cleared color once, caps conversions and rushes',()=>{
  const r=setup('R25'),p=r.pilot,b=r.board;
  hand(r,[0,0,0,0]);
  for(const [i,color] of [0,0,0,0,1,2,3].entries()){
    b.phase='clear';b.timer=1;b.combo=i+1;b.cells[0]=color;
    countGroup(r);countGroup(r);
    assert.equal(p.fighters.length,[0,0,0,0,2,5,5][i]);
  }
  b.phase='idle';b.timer=0;
  assert.equal(p.mask,15);
  for(let i=0;i<30;i++){
    collectScrap(r,{targetId:i});
    collectScrap(r,{targetId:i});
  }
  assert.equal(p.pending.length,19);
  step(r);
  assert.equal(p.fighters.length,24);
  while(r.tick<p.end-1)step(r);
  step(r);
  assert.equal(p.rush.length,24);
  assert.equal(p.mask,0);
  for(let i=0;i<72;i++)step(r);
  assert.equal(p.rush.length,0);
});
test('AI uses actual refill groups and never repeats their color after expiration',()=>{
  const r=setup('R25');
  const colors=new Set();
  for(const [type,index] of [['orbStart',7],['orbMove',13],['orbEnd']])dispatch(r,{type,index});
  while(r.board.timer){
    if(r.board.phase==='clear'&&r.board.timer===1)colors.add(r.board.cells[r.board.cleared[0]]);
    step(r);
  }
  assert.deepEqual(r.pilot.colors,[...colors]);
  assert.equal(r.board.combo,2);
  assert.equal(r.xp,8);
});
test('C1 real fourth color from a cascade, extra hands locked until the next cycle',()=>{
  const r=createRun({pilotId:'R25',seed:3});
  for(const [type,index] of [['orbStart',9],['orbMove',15],['orbEnd']])dispatch(r,{type,index});
  assert.equal(r.pilot.groups.length,1);
  while(r.board.timer)step(r);
  assert.equal(r.board.combo,7);
  assert.equal(r.pilot.mask,15);
  assert.equal(r.pilot.bursts,1);
  assert.equal(r.phase,'choosing');
  const tick=r.tick;
  assert.equal(step(r),false);
  assert.equal(r.tick,tick);
  while(r.phase==='choosing')dispatch(r,{type:'pick',offerId:r.offerId,id:r.offers[0].id});
  r.nextXp=100000;
  const end=r.pilot.end;
  while(r.tick<end-2)step(r);
  r.board.cells=[0,0,1,0,1,2,1,2,3,1,2,3,2,3,0,2,3,0,3,0,1,3,0,1];
  dispatch(r,{type:'orbStart',index:2});
  dispatch(r,{type:'orbMove',index:3});
  dispatch(r,{type:'orbEnd'});
  assert.equal(r.board.phase,'clear');
  while(r.tick<=end||r.board.timer)step(r);
  assert.equal(r.pilot.mask,0);
});
test('D2 all speeds agree on projectile counts and damage across pause',()=>{
  for(const id of ['R01','R06','R25']){
    let expected;
    for(const speed of [1,1.5,2,3]){
      const r=createRun({pilotId:id,seed:42});
      r.nextXp=100000;
      if(id==='R01')hand(r,[0,0,0]);
      if(id==='R06')for(let i=0;i<3;i++)hand(r,[0,1,2]);
      if(id==='R25'){
        hand(r,[0,1,2,3]);
        for(let i=0;i<4;i++){
          Object.assign(r.board,{phase:'clear',timer:1,combo:i+1});
          r.board.cells[0]=i;
          countGroup(r);
        }
        Object.assign(r.board,{timer:0,phase:'idle'});
      }
      let fired=0;
      const clock=createClock({getSpeed:()=>speed,isRunning:()=>r.phase==='running',step:()=>{
        step(r);
        fired+=r.events.filter(e=>e.type==='fire').length;
      }});
      for(let i=0;i<=120;i++)clock.frame(i*1000/60/speed);
      dispatch(r,{type:'pause'});
      clock.frame(10000);
      assert.equal(r.tick,240);
      dispatch(r,{type:'resume'});
      for(let i=0;i<=120;i++)clock.frame(11000+i*1000/60/speed);
      const stats=[r.tick,fired,r.metrics.damage,r.metrics.kills,r.pilot.progress,r.pilot.end];
      expected??=stats;
      assert.deepEqual(stats,expected);
    }
  }
});
test('mass volleys and starburst share sound cues per attack',()=>{
  for(const [shotKind,count] of [['rocket',128],['fighter',24],['star',120]]){
    const events=Array.from({length:count},(_,i)=>({tick:1,type:'fire',shotKind,sourceId:i,tags:['pilot']}));
    assert.equal(cues(events).length,1);
    assert.equal(cues(events.map(e=>({...e,type:'starburst'}))).length,1);
  }
});
