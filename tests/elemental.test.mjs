import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun,dispatch,step } from '../dist/game/engine.mjs';
import { resolveHitEffects } from '../dist/game/effects.mjs';
import { createShot } from '../dist/game/physics.mjs';
import { catalog } from '../dist/game/catalog.mjs';
import { derive } from '../dist/game/upgrades.mjs';

const fixture=()=>{const r=createRun();r.controls.spawn=false;r.controls.fire=false;return r;};
const brick=(id,x,y=200,hp=1000,column=id%9,speed=0)=>({id,x,y,column,w:40,h:36,hp,maxHp:hp,speed,status:{}});
const shot=(effects,damage=100)=>({id:100,rootId:100,kind:'main',x:120,y:244,vx:0,vy:-1440,radius:6,
  damage,pierce:0,bounce:0,ttl:720,contacts:new Set(),hits:0,alive:true,effects});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

test('lightning jumps nearest, uses ID to break ties, never revisits, and continues after a kill',()=>{
  const r=fixture();
  r.bricks=[brick(1,100),brick(3,180),brick(2,20,200,25),brick(4,0),brick(5,500)];
  const events=[];
  resolveHitEffects(r,shot({lightning:1}),r.bricks[0],100,events);
  assert.deepEqual(events.filter(e=>e.type==='damage').map(e=>[e.targetId,e.amount]),[[2,25],[4,45]]);
  assert.deepEqual(events.filter(e=>e.type==='kill').map(e=>e.targetId),[2]);
  assert.equal(r.bricks[0].hp,1000);
  assert.equal(r.bricks[1].hp,1000);
  assert.equal(r.bricks[4].hp,1000);
});

test('overload counts independently and uses the third hit direct damage, then resets',()=>{
  const r=fixture(), source=brick(1,100), target=brick(2,180);r.bricks=[source,target];
  for(const [raw,rank] of [[20,1],[40,1],[100,2]]){
    const events=[];
    resolveHitEffects(r,shot({lightning:1,overload:rank}),source,raw,events);
    if(raw===100)assert.deepEqual(events.filter(e=>e.type==='damage').map(e=>[e.tags[0],e.amount]),
      [['lightning',45],['overload',200]]);
  }
  near(target.hp,728);
  assert.equal(target.status.overload,undefined);
  resolveHitEffects(r,shot({lightning:1,overload:1}),source,100,[]);
  assert.equal(target.status.overload,1);
});

test('lethal direct hit still starts lightning; indirect damage scores once without chaining blast or frost',()=>{
  const r=fixture();
  r.bricks=[brick(1,100,200,1),brick(2,180,200,40),brick(3,260,200,100)];
  r.shots=[shot({lightning:1,frost:5,overload:2})];
  step(r);
  assert.deepEqual(r.events.filter(e=>e.type==='kill').map(e=>e.targetId),[1,2]);
  assert.equal(r.metrics.kills,2);
  near(r.metrics.damage,86);
  assert.equal(r.bricks[0].status.frost,undefined);
});

test('frost slows for 240 ticks, third hit freezes for 120, and queues following bricks',()=>{
  const r=fixture(), front=brick(1,100,200,1000,1,120), back=brick(2,100,160,1000,1,240);
  const other=brick(3,180,160,1000,2,120);
  r.bricks=[front,back,other];
  const ice=shot({frost:5});
  resolveHitEffects(r,ice,front,100,[]);
  step(r);
  near(front.y,200);
  for(let i=0;i<2;i++)resolveHitEffects(r,ice,front,100,[]);
  assert.equal(front.status.frost.stacks,0);
  assert.equal(front.status.frozenUntil,121);
  const frozenY=front.y;
  for(let i=0;i<60;i++)step(r);
  dispatch(r,{type:'pause'});
  for(let i=0;i<120;i++)step(r);
  assert.equal(r.tick,61);
  dispatch(r,{type:'resume'});
  for(let i=0;i<3;i++)resolveHitEffects(r,ice,front,100,[]);
  assert.equal(front.status.frozenUntil,121);
  for(let i=0;i<60;i++)step(r);
  near(front.y,frozenY);near(back.y,frozenY-40);near(other.y,281);
  step(r);near(front.y,frozenY);
  while(r.tick<301)step(r);
  assert.ok(front.status.frost);
  step(r);assert.equal(front.status.frost,undefined);
});

test('shatter uses the old frozen state, boosts derived damage, and never triggers on sub-shot',()=>{
  const r=fixture(), front=brick(1,100), neighbor=brick(2,180);
  r.bricks=[front,neighbor];
  resolveHitEffects(r,shot({frost:1}),front,100,[]);
  resolveHitEffects(r,shot({frost:1}),front,100,[]);
  r.shots=[shot({frost:1,shatter:2})];step(r);
  assert.equal(front.hp,900);
  r.shots=[shot({shatter:2,lightning:1})];step(r);
  assert.equal(front.hp,700);assert.equal(neighbor.hp,910);
  r.shots=[{...shot({shatter:2,frost:5,lightning:1}),kind:'sub'}];step(r);
  assert.equal(front.hp,600);assert.equal(neighbor.hp,910);
});

test('special cards enforce prerequisites and shot ranks snapshot before later upgrades',()=>{
  const r=fixture();r.phase='choosing';r.offerId=2;
  for(const id of ['overload','shatter']){
    r.offers=[catalog[id]];
    assert.equal(dispatch(r,{type:'pick',offerId:2,id}),false);
  }
  for(const id of ['lightning','frost','shatter']){
    r.phase='choosing';r.offers=[catalog[id]];
    assert.ok(dispatch(r,{type:'pick',offerId:2,id}));
  }
  const old=createShot(r,90);
  Object.assign(r.ranks,{lightning:5,frost:5,shatter:3});
  r.stats=derive(r);const next=createShot(r,90);
  for(const id of ['lightning','frost','shatter']){
    assert.equal(old.effects[id],1);
    assert.equal(next.effects[id],catalog[id].maxRank);
  }
  assert.deepEqual(r.slots,['lightning','frost','shatter']);
});
