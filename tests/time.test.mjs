import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng, random } from '../dist/game/rng.mjs';
import { createClock } from '../dist/game/clock.mjs';
import { createCannon, turnCannon, aimCannon, volleyAngles } from '../dist/game/cannon.mjs';
import { STEP_MS } from '../dist/game/config.mjs';

test('three deterministic independent RNG streams', () => {
  const a = createRng(42), b = createRng(42);
  assert.deepEqual(a, {bricks:43, combat:40, cards:41});
  for(let i=0;i<10;i++) assert.equal(random(a,'bricks'),random(b,'bricks'));
  assert.equal(random(a,'combat'), (Math.imul(1664525,40)+1013904223 >>> 0)/4294967296);
  assert.equal(a.cards,41);
});
test('fixed clock gives identical steps for 30/60/120 Hz', () => {
  for(const fps of [30,60,120]){
    let count=0;
    const clock=createClock({step:()=>count++,isRunning:()=>true});
    for(let i=0;i<=fps*5;i++)clock.frame(1000*i/fps);
    assert.equal(count,600);
  }
});
test('frame catch-up cap, drop accounting and pause/restart reset', () => {
  let running=true, count=0, dropped=0;
  const clock=createClock({step:()=>count++,isRunning:()=>running,onDrop:ms=>dropped+=ms});
  clock.frame(0); assert.equal(clock.frame(1000),36);
  assert.ok(Math.abs(dropped-700)<1e-8);
  running=false; clock.frame(11000); assert.equal(count,36);
  running=true; clock.reset(); clock.frame(21000); assert.equal(clock.frame(21000+STEP_MS),1);
  assert.equal(count,37);
});
test('clock scales simulation steps by 1x 1.5x 2x and 3x',()=>{
  for(const [speed,steps] of [[1,12],[1.5,18],[2,24],[3,36]]){
    let count=0;
    const clock=createClock({step:()=>count++,isRunning:()=>true,getSpeed:()=>speed});
    clock.frame(0);clock.frame(100);
    assert.equal(count,steps);
  }
});
test('paused clock does not advance even if speed is 3x',()=>{
  let running=true,count=0;
  const clock=createClock({step:()=>count++,isRunning:()=>running,getSpeed:()=>3});
  clock.frame(0);clock.frame(100);assert.equal(count,36);
  running=false;clock.frame(200);assert.equal(count,36);
});
test('stops catch-up immediately on a modal',()=>{
  let count=0;
  const clock=createClock({step:()=>count++,isRunning:()=>count<2});
  clock.frame(0); clock.frame(100);
  assert.equal(count,2);
});
test('manual turn clamps and volley shifts within legal range',()=>{
  const c=createCannon(); c.angle=174.8; turnCannon(c,1);
  assert.equal(c.angle,175);
  aimCannon(c,2); assert.equal(c.angle,5);
  assert.deepEqual(volleyAngles(0,3),[5,11,17]);
  assert.deepEqual(volleyAngles(180,3),[163,169,175]);
  assert.equal(volleyAngles(90,100).at(-1)-volleyAngles(90,100)[0],100);
});
