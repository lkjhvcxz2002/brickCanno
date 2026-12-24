import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dispatch, step } from '../dist/game/engine.mjs';
import { offer, apply, derive } from '../dist/game/upgrades.mjs';
import { catalog } from '../dist/game/catalog.mjs';

const pick=(run,id)=>dispatch(run,{type:'pick',offerId:run.offerId,id});
const ids=run=>run.offers.map(card=>card.id);

test('queued expansions give 5, 6, 7, 7 at one tick even with three occupied slots',()=>{
  const run=createRun({seed:10});
  run.slots=['a','b','c'];
  const initial=run.rng.cards;
  run.xp=105;
  step(run);
  assert.equal(run.rng.cards,initial);
  assert.ok(pick(run,'bounce'));
  for(const count of [5,6]){
    assert.equal(run.offers.length,count);
    assert.ok(pick(run,'choice'));
  }
  for(let i=0;i<2;i++){
    assert.equal(new Set(ids(run)).size,7);
    assert.ok(!ids(run).includes('choice'));
    assert.ok(pick(run,ids(run)[0]));
  }
  assert.equal(run.phase,'running');
  assert.equal(run.tick,1);
  assert.deepEqual(run.slots,['a','b','c']);
  assert.equal(createRun().stats.choiceCount,5);
});

test('reroll spends once, preserves count and rejects stale actions without mutation',()=>{
  const run=createRun({profile:{tech:{analysis:1}}});
  run.xp=24;
  step(run);
  const reroll=offerId=>dispatch(run,{type:'reroll',offerId});
  assert.equal(reroll(run.offerId),false);
  assert.ok(pick(run,'bounce'));
  const old=run.offerId, cards=run.rng.cards;
  assert.ok(reroll(old));
  assert.equal(run.offerId,old+1);
  assert.notEqual(run.rng.cards,cards);
  assert.equal(run.offers.length,5);
  assert.equal(run.rerolls,3);
  const saved=structuredClone(run);
  assert.equal(dispatch(run,{type:'pick',id:ids(run)[0],offerId:old}),false);
  assert.equal(reroll(old),false);
  assert.deepEqual(run,saved);
  for(let i=0;i<3;i++)assert.ok(reroll(run.offerId));
  assert.equal(run.rerolls,0);
  assert.equal(reroll(run.offerId),false);
  assert.equal(createRun().rerolls,3);
});

test('reserve evolution and owned special, enforce prerequisites, cap and evolved source',()=>{
  const run=createRun();
  const pool={...catalog};
  for(const id of ['a','b','c','d','e','f','g']){
    pool[id]={id,type:'special',maxRank:3,requires:{}};
  }
  pool.nova={id:'nova',type:'evolution',maxRank:1,requires:{a:1},source:'a'};
  pool.locked={...pool.nova,id:'locked',requires:{a:3}};
  run.phase='choosing';
  run.offerId=2;
  run.slots=['a','b'];
  Object.assign(run.ranks,{a:1,b:1,c:3,d:3,e:3});
  run.offers=[pool.f];
  assert.ok(apply(run,'f',pool));
  run.ranks.f=3;
  run.offers=offer(run,pool);
  assert.ok(ids(run).includes('nova') && ids(run).includes('b'));
  assert.ok(['a','c','d','e','f','g','locked'].every(id=>!ids(run).includes(id)));
  run.offers=[...run.offers,pool.g];
  assert.equal(apply(run,'g',pool),false);
  assert.ok(apply(run,'nova',pool));
  assert.equal(run.evolved.a,'nova');
  assert.deepEqual(run.slots,['a','b','f']);
  const next=offer(run,pool).map(card=>card.id);
  assert.ok(!next.includes('nova')&&!next.includes('a')&&next.includes('b'));
});

test('seven distinct legal cards remain for 1000 seeds after all finite bases cap',()=>{
  for(let seed=0;seed<1000;seed++){
    const run=createRun({seed});
    Object.assign(run.ranks,{choice:2,count:19,haste:22,speed:20,size:10,crit:10,blast:5,chain:3,burn:3,
      lightning:5,overload:3,frost:5,shatter:3,split:3,momentum:5,accelerate:3,aim:3,heavy:3,charge:3,turret:2,
      nova:1,plasma:1,fission:1});
    Object.assign(run.ranks,{bounce:5});
    run.slots=['frost','blast','lightning'];
    run.evolved={frost:'nova',lightning:'plasma',blast:'fission'};
    run.stats=derive(run);
    run.offerId=2;
    const cards=offer(run);
    assert.equal(cards.length,7);
    assert.equal(new Set(cards.map(c=>c.id)).size,7);
    assert.ok(cards.every(c=>catalog[c.id].maxRank===Infinity));
  }
});
