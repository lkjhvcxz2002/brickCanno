import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../dist/game/engine.mjs';
import { createBrick, unlockedSpecialKinds } from '../dist/game/bricks.mjs';
import { resolveHitEffects } from '../dist/game/effects.mjs';
import { createShot } from '../dist/game/physics.mjs';
import { derive } from '../dist/game/upgrades.mjs';

const fixture=()=>{const r=createRun();r.controls.spawn=false;r.controls.fire=false;r.bricks=[];return r;};
const brick=(id,x,hp=1000,extra={})=>({id,x,y:200,w:40,h:36,hp,maxHp:hp,column:id%9,speed:0,status:{},kind:'normal',xpMul:1,...extra});
const hitShot=(r,extra={})=>({...createShot(r,90),x:120,y:244,vx:0,vy:-1440,damage:100,crit:0,finisher:1,...extra});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('initial rows stay normal and special kinds unlock at 30/60/90 seconds',()=>{
  const run=createRun({seed:42});
  assert.ok(run.bricks.every(b=>b.kind==='normal'&&b.hp===10));
  assert.deepEqual(unlockedSpecialKinds(29.9),[]);
  assert.deepEqual(unlockedSpecialKinds(30),['enhanced','gold']);
  assert.deepEqual(unlockedSpecialKinds(60),['enhanced','gold','armor','shield']);
  assert.deepEqual(unlockedSpecialKinds(90),['enhanced','gold','armor','shield','regen','bomb']);
});

test('after 30 seconds new bricks are special about 20 percent of the time and split evenly',()=>{
  const run=createRun({seed:7});
  const counts={normal:0,enhanced:0,gold:0};
  for(let i=0;i<2000;i++){
    const brick=createBrick(run,0,-36,30);
    counts[brick.kind]=(counts[brick.kind]||0)+1;
  }
  const special=counts.enhanced+counts.gold;
  assert.ok(special>300&&special<500,`special=${special}`);
  assert.ok(Math.abs(counts.enhanced-counts.gold)<80);
  const later=createRun({seed:7});
  const kinds=new Set();
  for(let i=0;i<400;i++)kinds.add(createBrick(later,0,-36,90).kind);
  for(const kind of ['enhanced','gold','armor','shield','regen','bomb'])assert.ok(kinds.has(kind),kind);
});

test('enhanced bricks have triple HP and gold kills grant one XP',()=>{
  const run=createRun({seed:3});
  let enhanced, gold;
  for(let i=0;i<200&&(!enhanced||!gold);i++){
    const next=createBrick(run,1,-36,30);
    if(next.kind==='enhanced')enhanced=next;
    if(next.kind==='gold')gold=next;
  }
  assert.equal(enhanced.hp,36);assert.equal(enhanced.maxHp,36);
  const r=fixture();
  gold.hp=1;gold.maxHp=1;gold.y=200;gold.x=100;gold.speed=0;
  r.bricks=[gold];
  r.shots=[hitShot(r)];
  step(r);
  assert.equal(r.metrics.kills,1);
  assert.equal(r.level,1);
  assert.equal(r.xp,1);
});

test('armor reduces each damage instance by 3 and never below 1',()=>{
  const r=fixture();
  const armored=brick(1,100,1000,{kind:'armor'});
  r.bricks=[armored];
  r.shots=[hitShot(r,{damage:7})];step(r);
  near(armored.hp,996);
  r.shots=[hitShot(r,{damage:2})];step(r);
  near(armored.hp,995);
});

test('shield blocks three direct hits without effects, then the fourth hit damages',()=>{
  const r=fixture();
  const shielded=brick(1,100,1000,{kind:'shield',shield:3});
  const neighbor=brick(2,180,1000);
  r.bricks=[shielded,neighbor];
  r.ranks.blast=1;r.ranks.frost=5;r.ranks.split=1;r.stats=derive(r);
  for(let i=0;i<3;i++){
    r.shots=[hitShot(r)];
    step(r);
    assert.equal(shielded.hp,1000);
    assert.equal(neighbor.hp,1000);
    assert.equal(shielded.status.frost,undefined);
    assert.equal(r.metrics.subShots,0);
  }
  r.shots=[hitShot(r)];
  step(r);
  near(shielded.hp,900);
  near(neighbor.hp,960);
  assert.ok(shielded.status.frost);
});

test('intact shield ignores indirect damage, frost, burn and nova freeze',()=>{
  const r=fixture();
  const source=brick(1,100,10);
  const shielded=brick(2,180,1000,{kind:'shield',shield:3});
  r.bricks=[source,shielded];
  r.shots=[hitShot(r)];
  resolveHitEffects(r,{...hitShot(r),effects:{blast:1,frost:5,burn:2,nova:true}},source,100,[]);
  assert.equal(shielded.hp,1000);
  assert.equal(shielded.status.frost,undefined);
  assert.equal(shielded.status.burn,undefined);
  assert.equal(shielded.status.frozenUntil,undefined);
});

test('regen restores 5 percent max HP every second without exceeding the cap',()=>{
  const r=fixture();
  const regen=brick(1,100,100,{kind:'regen',hp:50,maxHp:100});
  r.bricks=[regen];
  for(let i=0;i<119;i++)step(r);
  near(regen.hp,50);
  step(r);
  near(regen.hp,55);
  regen.hp=98;
  r.tick=239;
  step(r);
  near(regen.hp,100);
});

test('bomb detonates once for half max HP and does not trigger chain',()=>{
  const r=fixture();
  const bomb=brick(1,100,10,{kind:'bomb',maxHp:40,hp:10});
  const nearBrick=brick(2,180,1000);
  const farBrick=brick(3,400,1000);
  r.bricks=[bomb,nearBrick,farBrick];
  r.ranks.chain=3;r.stats=derive(r);
  r.shots=[hitShot(r)];
  step(r);
  assert.equal(r.metrics.kills,1);
  near(nearBrick.hp,980);
  near(farBrick.hp,1000);
  assert.equal(r.events.filter(e=>e.type==='explosion'&&e.tags.includes('bomb')).length,1);
  r.bricks=[bomb,nearBrick];
  bomb.hp=0;
  step(r);
  near(nearBrick.hp,980);
});

test('frost rank 1 slows 20 percent and rank 5 stops movement without shatter bonus',()=>{
  const r=fixture();
  const slow=brick(1,100,1000,{speed:120,column:1});
  r.bricks=[slow];
  resolveHitEffects(r,{...hitShot(r),effects:{frost:1}},slow,100,[]);
  step(r);
  near(slow.y,200.8);
  const frozen=brick(2,180,1000,{speed:120,column:2});
  r.bricks=[frozen];
  resolveHitEffects(r,{...hitShot(r),effects:{frost:5}},frozen,100,[]);
  step(r);
  near(frozen.y,200);
  r.shots=[hitShot(r,{x:200,effects:{shatter:3}})];
  step(r);
  near(frozen.hp,900);
});
