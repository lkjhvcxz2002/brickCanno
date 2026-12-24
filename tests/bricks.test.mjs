import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../dist/game/rng.mjs';
import { initBricks, moveBricks, generateBricks, difficulty, reachedDeathLine } from '../dist/game/bricks.mjs';
const makeRun=()=>({nextId:1,tick:0,rng:createRng(42),bricks:[],controls:{},spawnElapsed:0});
test('initial four rows, 9 columns, stable IDs and independent speed',()=>{
  const r=makeRun(); initBricks(r);
  assert.equal(r.bricks.length,36); assert.deepEqual([...new Set(r.bricks.map(b=>b.y))],[80,120,160,200]);
  r.bricks.forEach((b,i)=>{assert.equal(b.id,i+1);assert.equal(b.hp,10);assert.ok(b.speed>=6.8 && b.speed<=9.2);assert.equal(b.x,b.column*80+2)});
  assert.ok(new Set(r.bricks.map(b=>b.speed)).size>1);
  assert.deepEqual(difficulty(30),{wave:1,hp:12,speed:8.8,interval:3.5*.94});
});
test('same-column queue preserves gaps and releases on next step',()=>{
  const front={id:1,column:0,y:100,h:36,hp:10,speed:2};
  const rear={id:2,column:0,y:50,h:36,hp:10,speed:20};
  const other={id:3,column:1,y:50,h:36,hp:10,speed:20};
  for(let i=0;i<600;i++){moveBricks([rear,front,other]);assert.ok(front.y-rear.y>=40-1e-9);}
  assert.ok(Math.abs(other.y-150)<1e-8);
  const old=rear.y; moveBricks([rear,other]); assert.ok(Math.abs(rear.y-old-20/120)<1e-9);
});
test('spawn at interval, skip occupied entrances without debt',()=>{
  const r=makeRun(); r.bricks=[{id:1,column:0,y:0,hp:10}]; r.nextId=2;
  for(let i=0;i<419;i++)generateBricks(r);
  assert.equal(r.bricks.length,1); generateBricks(r);
  assert.equal(r.bricks.length,9);
  assert.ok(r.bricks.slice(1).every(b=>b.y===-36 && b.column!==0));
  r.bricks=[]; generateBricks(r); assert.equal(r.bricks.length,0);
});
test('death boundary exact and ignores destroyed bricks',()=>{
  const b={y:843.99,h:36,hp:10};
  assert.equal(reachedDeathLine([b]),false); b.y=844;
  assert.equal(reachedDeathLine([b]),true); b.hp=0;
  assert.equal(reachedDeathLine([b]),false);
});
