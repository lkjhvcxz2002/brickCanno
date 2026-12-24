import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dispatch, step } from '../dist/game/engine.mjs';
import { derive } from '../dist/game/upgrades.mjs';
import { createShot } from '../dist/game/physics.mjs';
import { resolveHitEffects, tickEffects } from '../dist/game/effects.mjs';

const brick=(id,x,hp=1000)=>({id,x,y:200,w:40,h:36,hp,maxHp:hp,column:id%9,speed:0,status:{}});
const shot=(effects,damage=100)=>({id:100,rootId:100,kind:'main',x:120,y:244,vx:0,vy:-1440,radius:6,
  damage,pierce:0,bounce:0,ttl:720,contacts:new Set(),hits:0,alive:true,effects});
const fixture=()=>{const r=createRun();r.controls.spawn=false;r.controls.fire=false;r.autoFire=false;return r;};

test('blast still fires after lethal direct hit; capped damage, unique kills and chain depth',()=>{
  const r=fixture();
  r.bricks=[brick(1,100,10),brick(2,180,30),brick(3,260,20),brick(4,340,100)];
  r.shots=[shot({blast:1,chain:1,burn:1})];
  step(r);
  assert.deepEqual(r.events.filter(e=>e.type==='kill').map(e=>e.targetId),[1,2,3]);
  assert.equal(r.metrics.kills,3);
  assert.equal(r.xp,3);
  assert.equal(r.metrics.damage,60);
  assert.deepEqual(r.events.filter(e=>e.type==='explosion').map(e=>e.depth),[0,1]);
  assert.equal(r.bricks[0].hp,100);
});

test('blast deals 40 to each neighbor in radius and never hits its own center',()=>{
  const r=fixture();
  r.bricks=[brick(1,100),brick(2,180),brick(3,20),brick(4,190)];
  r.shots=[shot({blast:1})];step(r);
  assert.deepEqual(r.bricks.map(b=>b.hp),[900,960,960,1000]);
});

test('burn refreshes stronger value, ticks four times, and freezes during pause',()=>{
  const r=fixture(), b=brick(1,100);r.bricks=[b];
  resolveHitEffects(r,shot({burn:2}),b,100,[]);
  r.tick=30;resolveHitEffects(r,shot({burn:1}),b,100,[]);
  assert.equal(b.status.burn.amount,20);
  dispatch(r,{type:'pause'});for(let i=0;i<100;i++)step(r);
  assert.equal(r.tick,30);assert.equal(b.hp,1000);
  dispatch(r,{type:'resume'});
  for(let i=0;i<240;i++)step(r);
  assert.equal(b.hp,920);assert.equal(r.metrics.damage,80);
  assert.equal(b.status.burn,undefined);
});

test('burn kills once, cannot chain, and a sub-shot never triggers effects',()=>{
  const r=fixture(), b=brick(1,100,15);r.bricks=[b,brick(2,180)];
  const sub={...shot({blast:5,burn:3}),kind:'sub'};
  resolveHitEffects(r,sub,b,100,[]);assert.equal(b.status.burn,undefined);
  resolveHitEffects(r,shot({burn:3,chain:3}),b,100,[]);
  r.tick=60;const events=tickEffects(r);
  assert.deepEqual(events.map(e=>e.type),['damage','kill']);
  assert.equal(events[0].amount,15);assert.equal(r.bricks[1].hp,1000);
  assert.deepEqual(tickEffects(r),[]);
});

test('special cards snapshot at launch and multishot gives only 25% nominal volley increase',()=>{
  const r=fixture();
  const original=createShot(r,90);
  Object.assign(r.ranks,{blast:1,chain:1,burn:2,count:1});
  r.stats=derive(r);const upgraded=createShot(r,90);
  assert.deepEqual(original.effects,{blast:0,chain:0,burn:0,lightning:0,overload:0,frost:0,shatter:0,
    split:0,momentum:0,accelerate:0,aim:0,heavy:0,charge:0,nova:false,plasma:false,fission:false});
  assert.deepEqual(upgraded.effects,{blast:1,chain:1,burn:2,lightning:0,overload:0,frost:0,shatter:0,
    split:0,momentum:0,accelerate:0,aim:0,heavy:0,charge:0,nova:false,plasma:false,fission:false});
  assert.equal(original.damage,7);assert.equal(-original.vy,720);
  assert.equal(upgraded.damage,4.375);assert.equal(upgraded.damage*r.stats.count,8.75);
});
