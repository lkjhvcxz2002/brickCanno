import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun,step,dispatch,getView } from '../dist/game/engine.mjs';
import { derive } from '../dist/game/upgrades.mjs';
import { createClock } from '../dist/game/clock.mjs';
import { xpForLevel } from '../dist/game/config.mjs';

const ids=['bounce','pierce','count','damage','haste'];
function arm(r){r.autoAim=true;r.autoFire=true;return r;}
function toFirstOffer(r){
  while(r.tick<700)step(r);
  assert.equal(r.xp,r.metrics.kills);
  for(const [from,to] of [[2,3],[1,7]]){
    dispatch(r,{type:'orbStart',index:from});
    dispatch(r,{type:'orbMove',index:to});
    dispatch(r,{type:'orbEnd'});
    while(r.board.timer)step(r);
  }
  while(r.phase==='running'&&r.tick<1200)step(r);
  assert.equal(r.phase,'choosing','first upgrade reached by 10s');
  return r.tick;
}
function choose(r,id){return dispatch(r,{type:'pick',offerId:r.offerId,id});}
function play(r,ticks){
  while(r.tick<ticks && r.phase!=='over'){
    if(r.phase==='choosing')choose(r,r.offers[0].id);
    else step(r);
  }
}
test('seed 42 first five-card offer within 10 seconds and real selection',()=>{
  const r=arm(createRun({seed:42}));
  const tick=toFirstOffer(r);
  console.log('seed 42 first offer at',tick/120,'seconds');
  assert.deepEqual(r.offers.map(c=>c.id),ids);assert.equal(r.level,2);assert.ok(r.metrics.kills>=3);
  const existing=r.shots.map(s=>[s.id,s.bounce]);
  assert.equal(choose(r,'bounce'),true);
  assert.equal(r.stats.bounce,1);
  assert.deepEqual(r.shots.map(s=>[s.id,s.bounce]),existing);
  assert.equal(r.phase,'running');step(r);assert.equal(r.tick,tick+1);
});
test('identical seed/actions produce identical complete runs at same tick',()=>{
  for (const seed of [42,7,20261221]){
    const a=arm(createRun({seed})),b=arm(createRun({seed}));
    play(a,3600);play(b,3600);
    const left=structuredClone(a),right=structuredClone(b);
    delete left.runId;delete right.runId;
    assert.notEqual(a.runId,b.runId);
    assert.deepEqual(left,right);
  }
});
test('pause and choice freeze all state; reroll/resume invalid',()=>{
  const r=arm(createRun());step(r);
  assert.equal(dispatch(r,{type:'pause'}),true);
  const saved=structuredClone(r);for(let i=0;i<1200;i++)assert.equal(step(r),false);
  assert.deepEqual(r,saved);
  assert.equal(dispatch(r,{type:'resume'}),true);step(r);assert.equal(r.tick,2);assert.equal(r.metrics.mainShots,1);
  toFirstOffer(r);const choice=structuredClone(r);
  assert.equal(dispatch(r,{type:'resume'}),false);assert.equal(dispatch(r,{type:'reroll'}),false);
  for(let i=0;i<1200;i++)step(r);assert.deepEqual(r,choice);
});
test('early levels stay cheap and later levels need more XP',()=>{
  assert.deepEqual([1,2,3,4,5,6,9].map(xpForLevel),[9,15,21,27,33,75,201]);
  const r=createRun();
  assert.equal(r.nextXp,9);
  r.level=5;r.xp=0;r.nextXp=xpForLevel(5);
  assert.equal(r.nextXp,33);
  r.level=9;r.nextXp=xpForLevel(9);
  assert.equal(r.nextXp,201);
});
test('queued level-ups keep XP remainder and reject stale or invalid offers',()=>{
  const r=createRun();r.controls.fire=false;r.xp=48;
  step(r);const first=r.offerId,t=r.tick;
  assert.equal(r.level,2);assert.equal(r.xp,39);
  assert.equal(choose(r,'unknown'),false);
  assert.equal(choose(r,'count'),true);assert.equal(r.stats.count,2);assert.equal(r.level,3);
  const saved=structuredClone(r);
  assert.equal(dispatch(r,{type:'pick',offerId:first,id:'count'}),false);assert.deepEqual(r,saved);
  assert.equal(choose(r,r.offers[0].id),true);assert.equal(r.level,4);
  assert.equal(choose(r,r.offers[0].id),true);
  assert.equal(r.level,4);assert.equal(r.xp,3);assert.equal(r.nextXp,27);
  assert.equal(r.tick,t);assert.equal(r.phase,'running');assert.equal(r.offers.length,0);
});
test('CD lower bound excludes haste from subsequent offers',()=>{
  const r=createRun();r.offerId=1;r.ranks.haste=22;r.stats=derive(r);r.xp=9;r.controls.fire=false;step(r);
  assert.equal(r.stats.cd,.1);assert.ok(!r.offers.some(c=>c.id==='haste'));
  assert.equal(r.offers.length,5);
});
test('death is checked before fire and only settles once',()=>{
  const r=arm(createRun());const b=r.bricks[0];r.bricks=[b];b.speed=0;b.y=843.99;
  step(r);assert.equal(r.phase,'running');b.y=844;r.cannon.cooldown=0;
  const shots=r.metrics.mainShots;step(r);
  assert.equal(r.phase,'over');assert.equal(r.metrics.mainShots,shots);
  assert.equal(r.metrics.settlements,1);const end=structuredClone(r);
  for(let i=0;i<20;i++)step(r);assert.deepEqual(r,end);
  assert.equal(dispatch(r,{type:'resume'}),false);
  const n=createRun({seed:42});assert.equal(n.tick,0);assert.equal(n.level,1);assert.equal(n.metrics.settlements,0);assert.deepEqual(n.ranks,{choice:0});
});
test('first shot at step one; one second CD and shot snapshot after upgrades',()=>{
  const r=createRun();r.controls.spawn=false;r.controls.fire=true;r.bricks=[];step(r);
  assert.equal(r.metrics.mainShots,1);
  for(let i=0;i<119;i++)step(r);assert.equal(r.metrics.mainShots,1);
  step(r);assert.equal(r.tick,121);assert.equal(r.metrics.mainShots,2);
  r.xp=9;step(r);choose(r,'damage');const old=r.shots.map(s=>s.damage);
  assert.ok(old.every(v=>v===7));r.cannon.cooldown=0;step(r);
  assert.equal(r.shots.at(-1).damage,8.75);
});
test('event metrics count only actual damage and each kill once',()=>{
  const r=createRun();r.controls.spawn=false;r.controls.fire=false;
  const b=r.bricks.find(b=>b.column===4);b.y=200;b.hp=2;b.speed=0;r.bricks=[b];
  const s={id:100,rootId:100,kind:'main',x:360,y:250,vx:0,vy:-1440,radius:6,damage:10,pierce:0,bounce:0,ttl:720,contacts:new Set(),hits:0,alive:true,floorSeen:false};
  r.shots=[s,{...s,id:101,rootId:101,contacts:new Set()}];step(r);
  assert.equal(r.metrics.damage,2);assert.equal(r.metrics.kills,1);assert.equal(r.xp,1);assert.equal(r.metrics.endedHitMainShots,1);
});
test('getView exposes cheap read-only fields',()=>{
  const r=createRun(),v=getView(r);
  assert.throws(()=>{v.bricks[0].hp=99},TypeError);
  assert.throws(()=>v.bricks.push({}),TypeError);
  assert.throws(()=>{v.metrics.kills=9},TypeError);
  assert.ok(v.bricks[0]===getView(r).bricks[0]);
  for(const key of ['choiceCount','rerolls','evolved','profileSummary','preset','warning'])assert.ok(key in v,key);
  assert.equal(v.choiceCount,5);assert.equal(v.rerolls,3);assert.deepEqual(v.evolved,{});
  assert.equal(v.profileSummary,null);assert.equal(v.preset,null);assert.equal(v.warning,null);
  assert.throws(()=>{v.evolved.frost='nova'},TypeError);
  const saved=createRun({profile:{tech:{analysis:1},parts:4,achievements:{bounceHits:0,turretSkin:false,rapid:false},selectedCannon:'normal'}});
  const summary=getView(saved).profileSummary;
  assert.equal(summary.parts,4);assert.equal(getView(saved).rerolls,4);
  assert.throws(()=>{summary.parts=9},TypeError);
  const demo=getView(createRun({mode:'demo',preset:'stars'}));
  assert.equal(demo.preset.id,'stars');assert.equal(demo.warning,null);
});
