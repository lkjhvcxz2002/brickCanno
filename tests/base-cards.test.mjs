import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dispatch, step } from '../dist/game/engine.mjs';
import { catalog } from '../dist/game/catalog.mjs';
import { derive, offer } from '../dist/game/upgrades.mjs';
import { createShot, moveShots } from '../dist/game/physics.mjs';

// Independent expectations at rank 1 and at the cap (or rank 30 for uncapped cards).
const cases = [
  ['damage','damage',8.75,Infinity,59.5], ['count','count',2,19,20],
  ['pierce','pierce',1,Infinity,30], ['bounce','bounce',1,Infinity,30],
  ['haste','cd',.9,22,.1], ['speed','speed',864,20,3600],
  ['size','radius',7.2,10,18], ['crit','crit',15,10,100],
  ['critPower','critPower',2,Infinity,16.5],
  ['xp','xpMultiplier',1.2,Infinity,7], ['choice','choiceCount',6,2,7],
  ['lifetime','lifetime',7,Infinity,36], ['finisher','finisher',1.3,Infinity,10]
];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} should equal ${b}`);
for(const [id,stat,first,cap,last] of cases){
  test(id+' offers match applied values and rank limits',()=>{
    assert.equal(catalog[id].maxRank,cap);
    for(const [rank,expected] of [[1,first],[Number.isFinite(cap)?cap:30,last]]){
      const run=createRun();
      run.ranks[id]=rank-1;
      run.stats=derive(run);
      run.phase='choosing';
      run.offerId=2;
      // Keep exactly enough legal cards for the fixture so the target is guaranteed.
      const others=Object.values(catalog).filter(c=>c.id!==id && c.maxRank===Infinity);
      const cards=[catalog[id],...others.slice(0,run.stats.choiceCount-1)];
      run.offers=offer(run,Object.fromEntries(cards.map(c=>[c.id,c])));
      const card=run.offers.find(c=>c.id===id);
      const label=n=>id==='count'?n+' 顆 / 單發 '+Number((7*((1+.25*(n-1))/n)).toFixed(3)):Number(n.toFixed(3))+catalog[id].suffix;
      assert.equal(card.before,label(run.stats[stat]));
      assert.equal(card.after,label(expected));
      assert.ok(dispatch(run,{type:'pick',offerId:2,id}));
      near(run.stats[stat],expected);
      assert.deepEqual(derive(run),run.stats);
      if(rank===cap){
        run.phase='choosing';run.offers=[card];
        assert.equal(dispatch(run,{type:'pick',offerId:2,id}),false);
      }
    }
  });
}

test('shots retain launch stats and guaranteed crit deals 15.75 on impact',()=>{
  const run=createRun();
  Object.assign(run.ranks,{damage:2,haste:2,crit:10,size:2,speed:3});
  run.stats=derive(run);
  run.controls.spawn=false;
  run.controls.fire=true;
  run.controls.angle=90;
  run.bricks=[];
  step(run);
  near(run.stats.damage,10.5);near(run.stats.cd,.81);
  near(run.cannon.angle,90);
  const shot=run.shots[0];
  near(shot.radius,8.4);near(-shot.vy,1152);
  run.ranks={};
  run.stats=derive(run);
  assert.equal(createShot(run,90).crit,5);
  run.bricks=[{id:200,x:330,y:shot.y-24,w:60,h:10,hp:100}];
  const hits=moveShots(run).filter(e=>e.type==='damage');
  assert.deepEqual(hits.map(e=>e.amount),[15.75]);
});

test('starting technology precedes local ranks and haste stops when CD reaches its floor',()=>{
  const profile={tech:{damage:2,haste:10,xp:2}};
  const run=createRun({profile});
  Object.assign(run.ranks,{damage:2,xp:2,haste:20});
  run.stats=derive(run);
  near(run.stats.damage,11.55);near(run.stats.xpMultiplier,1.06*1.4);near(run.stats.cd,.1);
  run.phase='choosing';run.offerId=2;run.offers=[catalog.haste];
  assert.equal(dispatch(run,{type:'pick',offerId:2,id:'haste'}),false);
  assert.deepEqual(createRun({mode:'demo',profile}).stats,createRun().stats);
});

test('fractional cooldown retains the unused fraction of each step',()=>{
  const run=createRun();
  run.ranks.haste=2;run.stats=derive(run);
  run.controls.spawn=false;run.controls.fire=true;run.bricks=[];
  const fired=[];
  for(let i=0;i<500;i++){
    step(run);
    if(run.events.some(e=>e.type==='fire'))fired.push(run.tick);
  }
  assert.deepEqual(fired,[1,99,196,293,390,487]);
});
