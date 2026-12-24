import test from 'node:test';
import assert from 'node:assert/strict';
import { sweepCircleRect, moveShots } from '../dist/game/physics.mjs';

const brick=(id,y,hp=10000)=>({id,column:4,x:322,y,w:76,h:36,hp,maxHp:hp,speed:0,status:{}});
function shot(overrides={}){
  return {id:100,rootId:100,kind:'main',x:360,y:888,vx:0,vy:-1440,radius:6,damage:10,pierce:0,bounce:0,ttl:720,contacts:new Set(),hits:0,floorSeen:false,alive:true,...overrides};
}
const run=(s,bricks)=>({tick:0,shots:[s],bricks,metrics:{collisionLimitHits:0}});
function simulate(r,steps=720){
  const events=[];
  for(let i=0;i<steps&&r.shots.length;i++){r.tick++;events.push(...moveShots(r));}
  return events;
}
for(const [pierce,bounce,expected] of [[0,0,[1]],[0,1,[1,1]],[1,0,[1,2]],[1,1,[1,2,1]]]){
  test('direct hit budget '+pierce+'/'+bounce,()=>{
    const s=shot({pierce,bounce}),r=run(s,[brick(1,200),brick(2,100)]);
    const e=simulate(r);
    assert.deepEqual(e.filter(e=>e.type==='hit').map(e=>e.targetId),expected);
    assert.equal(e.filter(e=>e.type==='expire').length,1);
    if(bounce)assert.equal(s.floorSeen,pierce===0);
    assert.equal(r.metrics.collisionLimitHits,0);
  });
}
test('destroyed brick still reflects and effective damage is capped',()=>{
  const s=shot({bounce:1}),r=run(s,[brick(1,200,2)]);
  const events=simulate(r,60);
  assert.deepEqual(events.map(e=>e.type),['hit','damage','kill','bounce']);
  assert.equal(events[1].amount,2);assert.ok(s.vy>0);assert.equal(r.bricks.length,0);
});
test('high-speed thin brick cannot be tunneled through',()=>{
  const s=shot({x:360,y:260,vy:-7200});const r=run(s,[brick(1,200)]);
  assert.equal(simulate(r,1).filter(e=>e.type==='hit').length,1);
});
test('a slow piercing bullet does not damage while still overlapping',()=>{
  const s=shot({y:250,vy:-120,pierce:1});
  const r=run(s,[brick(1,200)]);
  const events=simulate(r,60);
  assert.equal(events.filter(e=>e.type==='hit').length,1);
  assert.equal(r.bricks[0].hp,9990);
});
test('rounded corners: reject broad-phase-only path and find real circular normal',()=>{
  const b={x:100,y:100,w:50,h:50};
  assert.equal(sweepCircleRect({x:85,y:95,vx:100,vy:0,radius:6},b,.09),null);
  const hit=sweepCircleRect({x:80,y:80,vx:100,vy:100,radius:6},b,.5);
  assert.ok(Math.abs(hit.time-(20-6/Math.sqrt(2))/100)<1e-9);
  assert.ok(Math.abs(hit.nx+Math.SQRT1_2)<1e-9);
  assert.ok(Math.abs(hit.ny+Math.SQRT1_2)<1e-9);
});
test('wall corner reflects both axes without spending budget',()=>{
  const s=shot({x:710,y:950,vx:480,vy:480,bounce:2,pierce:1});
  const r=run(s,[]);
  simulate(r,2);assert.ok(s.vx<0 && s.vy<0);
  assert.equal(s.bounce,2);assert.equal(s.pierce,1);
});
test('first floor reflection raises shallow angles; later floor reflection mirrors',()=>{
  const radians=10*Math.PI/180;
  const s=shot({x:360,y:953,vx:1440*Math.cos(radians),vy:1440*Math.sin(radians),bounce:1});
  const r=run(s,[]);simulate(r,1);
  assert.ok(Math.abs(Math.atan2(-s.vy,Math.abs(s.vx))*180/Math.PI-25)<1e-8);
  assert.ok(Math.abs(Math.hypot(s.vx,s.vy)-1440)<1e-8);
  s.y=953;s.vx=-1440*Math.cos(radians);s.vy=1440*Math.sin(radians);
  simulate(r,1);assert.ok(Math.abs(Math.atan2(-s.vy,Math.abs(s.vx))*180/Math.PI-10)<1e-8);
  assert.equal(s.bounce,1);
});
test('free ceiling and side walls; lifetime ends at step 720',()=>{
  const s=shot({x:8,y:8,vx:-400,vy:-300,bounce:0});const r=run(s,[]);
  assert.equal(simulate(r,1).length,0);
  assert.ok(s.vx>0 && s.vy>0);
  assert.equal(simulate(r,718).length,0);assert.equal(s.ttl,1);
  const e=simulate(r,1);assert.equal(e[0].type,'expire');assert.equal(r.shots.length,0);
});
test('same-time brick contacts are resolved by ascending ID',()=>{
  const s=shot(),r=run(s,[brick(2,200),brick(1,200)]);
  assert.equal(simulate(r).find(e=>e.type==='hit').targetId,1);
});
