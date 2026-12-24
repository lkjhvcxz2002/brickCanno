import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRun,step,dispatch} from '../dist/game/engine.mjs';
import {commitPilot} from '../dist/game/pilots.mjs';
const start=pilotId=>createRun({pilotId,seed:42});
function hand(r,rows){
  if(rows)r.board.cells=rows.join('').split('').map(Number);
  dispatch(r,{type:'orbStart',index:0});
  assert.ok(dispatch(r,{type:'orbEnd'}));
}
test('C02 cancelled, accepted empty, duplicate and no pilot',()=>{
  const r=start('R01');
  dispatch(r,{type:'orbStart',index:0});dispatch(r,{type:'orbCancel'});
  assert.equal(r.pilot.hand,0);hand(r);commitPilot(r);assert.equal(r.pilot.hand,1);
  assert.equal(r.pilot.groups.length,0);
  const a=start(null);step(a);assert.equal(a.metrics.mainShots,1);assert.equal(a.xp,0);
});
test('R25 eleven completed picks never grant extra cards or repeat stale choices',()=>{
  const r=start('R25');
  r.xp=2000;
  step(r);
  for(let i=0;i<11;i++){
    const pick={type:'pick',offerId:r.offerId,id:r.offers[0].id};
    assert.ok(dispatch(r,pick));assert.equal(dispatch(r,pick),false);
    assert.equal(r.pilot.serial,0);
  }
  assert.equal(r.pilot.progress,0);
  assert.equal(Object.values(r.ranks).reduce((a,b)=>a+b),11);
});
import {createClock} from '../dist/game/clock.mjs';
test('C08 identical seven volleys at all speeds, choice freeze and immutable panel',()=>{
  for(const speed of [1,1.5,2,3]){
    const r=start('R16');r.pilot.progress=5;
    hand(r,['000123','123231','231000','312123']);
    r.stats={...r.stats,count:4};
    r.nextXp=100; // Isolate volley timing from level-up pauses.
    r.phase='choosing';step(r);assert.equal(r.pilot.queue[0].remaining,7);r.phase='running';
    let shots=0;
    const clock=createClock({getSpeed:()=>speed,isRunning:()=>true,step:()=>{
      step(r);shots+=r.events.filter(e=>e.type==='fire'&&e.tags.includes('pilot')).length;
    }});
    for(let i=0;i<=60;i++)clock.frame(i*1000/60/speed);
    assert.equal(r.tick,120);assert.equal(shots,7);
  }
});
test('C08 all pilots preserve cascade XP, late release deduplication and board',()=>{
  const states=[];
  for(const id of [null,'R01','R06','R11','R16','R25']){
    const r=start(id);
    for(const action of [{type:'orbStart',index:7},{type:'orbMove',index:13},{type:'orbTick',elapsedMs:4000}])dispatch(r,action);
    assert.equal(dispatch(r,{type:'orbEnd'}),false);
    while(r.board.timer)step(r);
    assert.equal(r.xp,8);states.push(r.board.cells);
  }
  assert.ok(states.every(s=>String(s)===String(states[0])));
});
import {derive} from '../dist/game/upgrades.mjs';
test('C05 charge 0-5, pause after third and restart',()=>{
  for(let level=0;level<=6;level++){
    const r=start('R16');
    r.board.phase='clear';r.board.cleared=[0,1,2];r.board.cells[0]=1;
    for(let i=0;i<level;i++){r.board.moves++;commitPilot(r);}
    r.board.cells[0]=0;r.board.moves++;commitPilot(r);
    const expected=[0,1,2,3,4,7,7][level];
    assert.equal(r.pilot.rounds,expected);assert.equal(r.pilot.progress,0);
    let n=0;
    for(let i=0;i<110;i++){
      step(r);n+=r.events.filter(e=>e.tags?.includes('pilot')).length;
      if(i===31&&level>=5){
        dispatch(r,{type:'pause'});step(r);assert.equal(r.pilot.queue[0].remaining,4);
        dispatch(r,{type:'resume'});
      }
    }
    assert.equal(n,expected);assert.equal(start('R16').pilot.queue.length,0);
  }
});
test('C04 beam lanes, overlap, multi-shot, dead and empty targets',()=>{
  const lanes=[[0,1],[1,2],[3,4],[4,5],[6,7],[7,8]];
  for(let col=0;col<6;col++){
    const r=start('R11');r.stats={...r.stats,count:2,damage:9.8,shotDamageMultiplier:.625};
    for(const b of r.bricks)b.hp=100;
    r.board.moves++;r.board.phase='clear';r.board.cleared=[col,col+6,col+12,col+18];
    commitPilot(r);
    for(const b of r.bricks)assert.equal(b.hp,lanes[col].includes(b.column)?81.625:100);
  }
  const r=start('R11');r.bricks[0].hp=0;
  hand(r,['000000','000000','000000','000000']);
  assert.deepEqual(r.pilot.columns,[0,1,2]);assert.equal(r.pilot.targets,19);
  assert.equal(r.metrics.kills,19);assert.equal(r.xp,19);
  const empty=start('R11');empty.bricks=[];hand(empty,Array(4).fill('012301'));assert.equal(empty.pilot.targets,0);
});
test('R01 counts separate red groups and merges a six-line',()=>{
  const r=start('R01');hand(r,['000123','123231','231000','312123']);commitPilot(r);
  assert.equal(r.pilot.progress,2);
  const single=start('R01');hand(single,['000000','123123','231231','312312']);
  assert.equal(single.pilot.progress,1);
});
test('R11 kills during a cascade defer choices and preserve both XP sources',()=>{
  const r=start('R11');
  r.ranks.xp=1;
  r.stats=derive(r);
  for(const [type,index] of [['orbStart',4],['orbMove',9],['orbMove',16],['orbMove',15],['orbEnd']]){
    assert.ok(dispatch(r,{type,index}));
  }
  assert.equal(r.metrics.killXp,8);
  assert.equal(r.xp,8);
  while(r.board.timer){
    assert.equal(r.phase,'running');
    step(r);
  }
  assert.equal(r.board.lastXp,8*1.2);
  assert.equal(r.phase,'choosing');
  assert.ok(Math.abs(r.xp-(r.metrics.killXp+0.6))<1e-9);
});
test('C03 exact first groups ignore subsequent combos',()=>{
  const r=start('R06');
  for(const [count,n] of [[3,1],[3,2],[3,3],[3,0],[2,0],[3,0],[4,0]]){
    r.board.phase='clear';r.board.moves++;r.board.cleared=[0,1,2];
    r.board.pendingGroups=Array(count-1).fill({indices:[6,7,8]});commitPilot(r);
    r.board.combo=5;commitPilot(r);assert.equal(r.pilot.rounds,n);
  }
});
