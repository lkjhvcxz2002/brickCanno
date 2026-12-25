import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dispatch, step } from '../dist/game/engine.mjs';
import { catalog } from '../dist/game/catalog.mjs';
import { derive, offer } from '../dist/game/upgrades.mjs';
import { createShot, moveShots } from '../dist/game/physics.mjs';

// Independent expectations at rank 1 and at the cap (or rank 30 for uncapped cards).
const cases = [
  ['damage','damage',10.5,Infinity,112], ['count','count',2,19,20],
  ['pierce','pierce',1,Infinity,30], ['bounce','bounce',1,Infinity,30],
  ['haste','cd',.85,22,.1], ['size','radius',7.2,10,18],
  ['crit','crit',15,Infinity,100],
  ['xp','xpMultiplier',1.2,Infinity,7], ['choice','choiceCount',6,2,7],
  ['finisher','finisher',1.3,Infinity,10]
];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} should equal ${b}`);
const round=n=>Number(n.toFixed(3));
for(const [id,stat,first,cap,last] of cases){
  test(id+' offers match applied values and rank limits',()=>{
    assert.equal(catalog[id].maxRank,cap);
    const ranksToCheck=id==='haste'?[[1,first],[15,.1]]:[[1,first],[Number.isFinite(cap)?cap:30,last]];
    for(const [rank,expected] of ranksToCheck){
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
      const label=stats=>{
        if(id==='bounce')return stats.bounce+' 次 / '+round(stats.speed)+' / '+stats.lifetime+' 秒';
        if(id==='count')return stats.count+' 顆 / 單發 '+round(stats.damage*stats.shotDamageMultiplier)+' / 整輪 '+round(stats.damage*stats.shotDamageMultiplier*stats.count);
        if(id==='crit')return stats.crit+'% / '+round(stats.critPower)+' 倍';
        return Number(stats[stat].toFixed(3))+catalog[id].suffix;
      };
      const next=derive({startStats:run.startStats,ranks:{...run.ranks,[id]:rank}});
      assert.equal(card.before,label(run.stats));
      assert.equal(card.after,label(next));
      assert.ok(dispatch(run,{type:'pick',offerId:2,id}));
      near(run.stats[stat],expected);
      if(id==='bounce'){
        near(run.stats.speed,Math.min(3600,720*(1+.1*rank)));
        assert.equal(run.stats.lifetime,6+rank);
      }
      if(id==='crit')near(run.stats.critPower,1.5+.5*rank);
      if(id==='count'){
        near(run.stats.shotDamageMultiplier,1);
        near(run.stats.damage*run.stats.count,7*expected);
      }
      assert.deepEqual(derive(run),run.stats);
      if(rank===cap || (id==='haste' && rank===15)){
        run.phase='choosing';run.offers=[card];
        assert.equal(dispatch(run,{type:'pick',offerId:2,id}),false);
      }
    }
  });
}

test('bounce keeps raising bounce and lifetime after speed reaches 3600',()=>{
  const run=createRun();
  run.ranks.bounce=40;
  run.stats=derive(run);
  near(run.stats.speed,3600);
  assert.equal(run.stats.bounce,40);
  assert.equal(run.stats.lifetime,46);
  run.ranks.bounce=41;
  run.stats=derive(run);
  near(run.stats.speed,3600);
  assert.equal(run.stats.bounce,41);
  assert.equal(run.stats.lifetime,47);
});

test('crit keeps raising power after chance reaches 100%',()=>{
  const run=createRun();
  run.ranks.crit=10;
  run.stats=derive(run);
  assert.equal(run.stats.crit,100);
  near(run.stats.critPower,6.5);
  run.phase='choosing';
  run.offerId=2;
  run.offers=offer(run,{crit:catalog.crit,damage:catalog.damage,pierce:catalog.pierce,bounce:catalog.bounce,xp:catalog.xp});
  const card=run.offers.find(c=>c.id==='crit');
  assert.equal(card.before,'100% / 6.5 倍');
  assert.equal(card.after,'100% / 7 倍');
  assert.ok(dispatch(run,{type:'pick',offerId:2,id:'crit'}));
  assert.equal(run.stats.crit,100);
  near(run.stats.critPower,7);
});

test('shots retain launch stats and guaranteed crit deals 91 on impact',()=>{
  const run=createRun();
  Object.assign(run.ranks,{damage:2,haste:2,crit:10,size:2,bounce:3});
  run.stats=derive(run);
  run.controls.spawn=false;
  run.controls.fire=true;
  run.controls.angle=90;
  run.bricks=[];
  step(run);
  near(run.stats.damage,14);near(run.stats.cd,.7225);
  near(run.cannon.angle,90);
  const shot=run.shots[0];
  near(shot.radius,8.4);near(-shot.vy,936);
  run.ranks={};
  run.stats=derive(run);
  assert.equal(createShot(run,90).crit,5);
  run.bricks=[{id:200,x:330,y:shot.y-24,w:60,h:10,hp:100}];
  const hits=moveShots(run).filter(e=>e.type==='damage');
  assert.deepEqual(hits.map(e=>e.amount),[91]);
});

test('starting technology precedes local ranks and haste stops when CD reaches its floor',()=>{
  const profile={tech:{damage:2,haste:10,xp:2}};
  const run=createRun({profile});
  Object.assign(run.ranks,{damage:2,xp:2,haste:20});
  run.stats=derive(run);
  near(run.stats.damage,15.4);near(run.stats.xpMultiplier,1.06*1.4);near(run.stats.cd,.1);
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
  assert.deepEqual(fired,[1,88,175,262,348,435]);
});
