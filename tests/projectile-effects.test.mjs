import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun,dispatch,step } from '../dist/game/engine.mjs';
import { createShot,moveShots } from '../dist/game/physics.mjs';
import { derive } from '../dist/game/upgrades.mjs';
import { catalog } from '../dist/game/catalog.mjs';

const fixture=()=>{const r=createRun();r.controls.spawn=false;r.controls.fire=false;r.bricks=[];return r;};
const brick=(id,x,y,hp=10000,column=id%9)=>({id,x,y,w:40,h:36,hp,maxHp:hp,column,speed:0,status:{}});
const shot=(r,effects,extra={})=>({...createShot(r,90),x:120,y:244,vx:0,vy:-1440,launchSpeed:1440,
  damage:100,crit:0,finisher:1,effects,...extra});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('split creates two 35% children once, with source contact, root ID and 240-tick lifetime',()=>{
  const r=fixture(), b=brick(1,100,200), upper=brick(2,100,100);
  r.bricks=[b,upper];
  const main=shot(r,{split:1},{pierce:1});r.shots=[main];
  step(r);
  const children=r.shots.filter(s=>s.kind==='sub');
  assert.equal(children.length,2);assert.equal(r.metrics.subShots,2);
  for(const child of children){
    assert.equal(child.damage,35);assert.equal(child.ttl,240);
    assert.equal(child.rootId,main.id);assert.equal(child.pierce,0);assert.equal(child.bounce,0);
    assert.ok(child.contacts.has(b.id));
  }
  near(children[0].vx+children[1].vx,0);near(children[0].vy+children[1].vy,0);
  // Children are born after the collision snapshot and do not advance during that step.
  for(let i=0;i<15;i++)step(r);
  assert.equal(b.hp,9900);
  assert.equal(r.metrics.subShots,2);
  assert.ok(upper.hp<10000);
  r.bricks=[];for(let i=0;i<240;i++)step(r);
  assert.equal(r.shots.filter(s=>s.kind==='sub').length,0);
});

test('split happens on lethal hit; injected child effects cannot create more children',()=>{
  const r=fixture();r.bricks=[brick(1,100,200,1)];
  r.shots=[shot(r,{split:3})];step(r);
  assert.equal(r.metrics.subShots,4);assert.equal(r.metrics.kills,1);
  r.bricks=[brick(2,100,200)];
  const sub=shot(r,{split:3,momentum:5},{kind:'sub',brickBounces:5});
  r.shots=[sub];step(r);
  assert.equal(r.bricks[0].hp,9900);assert.equal(r.metrics.subShots,4);
});

test('momentum applies only after brick bounce, not pierce or boundary',()=>{
  const r=fixture(), b=brick(1,100,200);
  r.bricks=[b];const s=shot(r,{momentum:2},{bounce:1});r.shots=[s];
  const first=moveShots(r);near(first.find(e=>e.type==='damage').amount,100);
  assert.equal(s.brickBounces,1);
  // Reposition to a later direct contact; the old brick is separated.
  s.x=120;s.y=244;s.vx=0;s.vy=-1440;s.contacts.clear();
  near(moveShots(r).find(e=>e.type==='damage').amount,130);
  const p=shot(r,{momentum:5},{pierce:1,bounce:1});r.shots=[p];moveShots(r);
  assert.equal(p.brickBounces,0);
  const wall=shot(r,{momentum:5},{x:120,y:957,vx:0,vy:1440,bounce:1});r.shots=[wall];moveShots(r);
  assert.equal(wall.brickBounces,0);
});

test('acceleration multiplies on brick reflection and caps at triple launch speed',()=>{
  const r=fixture();r.bricks=[brick(1,100,200)];
  const s=shot(r,{accelerate:3},{bounce:10});r.shots=[s];
  for(let i=1;i<=7;i++){
    const speed=Math.hypot(s.vx,s.vy);
    s.x=120;s.y=244;s.vx=0;s.vy=-speed;s.contacts.clear();
    moveShots(r);
    near(Math.hypot(s.vx,s.vy),Math.min(1440*1.3**i,4320));
  }
  assert.equal(s.brickBounces,7);
});

test('aim uses nearest other brick with stable ID and never turns into the original surface',()=>{
  const r=fixture(), source=brick(1,100,200);
  r.bricks=[source,brick(3,200,200),brick(2,0,200)];
  const s=shot(r,{aim:3},{bounce:1});r.shots=[s];moveShots(r);
  assert.ok(s.vx<0&&s.vy>=0);
  near(Math.atan2(s.vy,s.vx),3*Math.PI/4);
  near(Math.hypot(s.vx,s.vy),1440);
});

test('heavy and fifth-volley charge combine; entire volley receives same snapshot',()=>{
  const r=fixture();r.controls.fire=true;
  Object.assign(r.ranks,{heavy:3,charge:2,count:1});r.stats=derive(r);
  for(let i=0;i<481;i++)step(r);
  assert.equal(r.volleyCount,5);assert.equal(r.metrics.mainShots,10);
  const charged=r.shots.filter(s=>s.charged);
  assert.equal(charged.length,2);
  for(const s of charged){
    near(s.radius,22.5);near(Math.hypot(s.vx,s.vy),504);near(s.damage,4.375*2.8*3);
  }
  const normal=r.shots.find(s=>!s.charged);
  near(normal.radius,15);near(normal.damage,4.375*2.8);
  r.ranks.heavy=0;r.ranks.charge=0;r.stats=derive(r);
  assert.equal(charged[0].effects.heavy,3);assert.equal(charged[0].effects.charge,2);
});

test('turrets fire independently each second at lowest brick, pause and reset cleanly',()=>{
  const r=fixture();r.controls.fire=true;
  r.ranks.turret=2;r.ranks.damage=2;r.stats=derive(r);
  r.bricks=[brick(3,300,400),brick(2,400,400),brick(4,120,100)];
  for(let i=0;i<119;i++)step(r);
  assert.equal(r.metrics.turretShots,0);
  dispatch(r,{type:'pause'});for(let i=0;i<500;i++)step(r);
  dispatch(r,{type:'resume'});step(r);
  assert.equal(r.metrics.turretShots,2);
  assert.deepEqual(r.turrets.map(t=>t.x),[120,600]);
  const fire=r.events.filter(e=>e.type==='fire'&&e.shotKind==='turret');
  assert.deepEqual(fire.map(e=>e.targetId),[2,2]);
  for(const s of r.shots.filter(s=>s.kind==='turret')){
    near(s.damage,5.25);assert.equal(s.ttl,239);assert.equal(s.pierce,0);
    assert.equal(s.bounce,0);assert.equal(s.effects,undefined);
  }
  for(let i=0;i<120;i++)step(r);
  assert.equal(r.metrics.turretShots,4);
  assert.equal(createRun().turrets.length,0);
});

test('all seven cards are special, cap at documented ranks and occupy one slot each',()=>{
  const r=fixture();r.phase='choosing';r.offerId=2;
  const caps={split:3,momentum:5,accelerate:3,aim:3,heavy:3,charge:3,turret:2};
  for(const [id,cap] of Object.entries(caps)){
    assert.equal(catalog[id].type,'special');assert.equal(catalog[id].maxRank,cap);
    r.phase='choosing';r.offers=[catalog[id]];
    const applied=dispatch(r,{type:'pick',offerId:2,id});
    assert.equal(applied,['split','momentum','accelerate'].includes(id));
  }
  assert.equal(r.slots.length,3);
  r.ranks.split=2;r.phase='choosing';r.offers=[catalog.split];
  assert.ok(dispatch(r,{type:'pick',offerId:2,id:'split'}));
  r.phase='choosing';r.offers=[catalog.split];
  assert.equal(dispatch(r,{type:'pick',offerId:2,id:'split'}),false);
});
