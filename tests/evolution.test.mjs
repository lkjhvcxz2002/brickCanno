import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun,dispatch,getView,step } from '../dist/game/engine.mjs';
import { catalog } from '../dist/game/catalog.mjs';
import { derive,offer } from '../dist/game/upgrades.mjs';
import { createShot } from '../dist/game/physics.mjs';
import { syncUI } from '../dist/ui/panels.mjs';

const fixture=()=>{const r=createRun();r.controls.spawn=false;r.controls.fire=false;r.bricks=[];return r;};
const brick=(id,x,y,hp=1000,column=id%9)=>({id,x,y,w:40,h:36,hp,maxHp:hp,column,speed:0,status:{}});
const pick=(r,id)=>dispatch(r,{type:'pick',offerId:r.offerId,id});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const hitShot=(r,extra={})=>({...createShot(r,90),x:120,y:244,vx:0,vy:-1440,damage:100,crit:0,...extra});

for(const [id,source,partner,threshold] of [
  ['nova','frost','blast',3],['plasma','lightning','bounce',5],['fission','blast','split',3]
]){
  test(id+' requires both ranks, retains source slot and only appears once',()=>{
    const r=fixture();
    r.slots=[source,...['burn','turret','aim','heavy','charge','blast','split'].filter(k=>k!==source&&k!==partner).slice(0,1),partner==='bounce'?'momentum':partner];
    r.phase='choosing';r.offerId=2;
    r.ranks[source]=4;r.ranks[partner]=threshold;r.stats=derive(r);
    r.offers=[catalog[id]];
    assert.equal(pick(r,id),false);
    r.ranks[source]=5;r.ranks[partner]=threshold-1;r.stats=derive(r);
    r.offers=[catalog[id]];assert.equal(pick(r,id),false);
    r.ranks[partner]=threshold;r.stats=derive(r);
    const old=createShot(r,90);
    r.offers=offer(r);const card=r.offers.find(c=>c.id===id);
    assert.equal(card.slotCost,0);
    assert.ok(pick(r,id));assert.equal(r.slots.length,3);
    assert.equal(r.ranks[source],5);assert.equal(r.ranks[partner],threshold);
    assert.equal(r.evolved[source],id);assert.equal(r.ranks[id],1);
    assert.equal(getView(r).slots[0],source);assert.equal(getView(r).evolved[source],id);
    assert.equal(old.effects[id],false);assert.equal(createShot(r,90).effects[id],true);
    r.phase='choosing';r.offers=offer(r);
    assert.ok(!r.offers.some(c=>c.id===id||c.id===source));
    r.offers=[catalog[id]];assert.equal(pick(r,id),false);
    assert.deepEqual(createRun().evolved,{});
  });
}

test('nova freezes only surviving direct explosion victims, never extends freeze or spreads through chain',()=>{
  const r=fixture();
  Object.assign(r.ranks,{frost:5,blast:3,chain:1});r.evolved.frost='nova';r.stats=derive(r);
  const src=brick(1,100,200,10), neighbor=brick(2,180,200), dying=brick(3,20,200,20),
    chainVictim=brick(4,0,280), frozen=brick(5,150,200);
  frozen.status.frozenUntil=50;
  r.bricks=[src,neighbor,dying,chainVictim,frozen];
  r.shots=[hitShot(r)];step(r);
  near(neighbor.hp,940);
  assert.equal(neighbor.status.frozenUntil,121);
  assert.equal(frozen.status.frozenUntil,50);
  assert.equal(chainVictim.status.frozenUntil,undefined);
  near(chainVictim.hp,964);
  assert.deepEqual(dying.status,{});
  assert.equal(r.metrics.kills,2);
  const y=neighbor.y;neighbor.speed=120;
  for(let i=0;i<120;i++)step(r);
  near(neighbor.y,y);step(r);near(neighbor.y,y+1);
});

test('plasma pulses at 30-tick intervals, picks nearest by ID and uses launch panel damage without overload',()=>{
  const r=fixture();
  r.autoFire=false;
  Object.assign(r.ranks,{lightning:5,bounce:5,overload:3,damage:2,heavy:3,charge:3});
  r.evolved.lightning='plasma';r.stats=derive(r);
  const s={...createShot(r,90,true),x:300,y:300,vx:0,vy:0};r.shots=[s];
  const a=brick(1,200,282,5), b=brick(2,360,282), far=brick(3,500,282);
  a.status.overload=2;b.status.overload=2;r.bricks=[b,a,far];
  r.ranks.damage=30;r.stats=derive(r);
  for(let i=0;i<29;i++)step(r);
  assert.equal(a.hp,5);
  dispatch(r,{type:'pause'});for(let i=0;i<100;i++)step(r);dispatch(r,{type:'resume'});
  step(r);
  near(a.hp,0.8);assert.equal(a.status.overload,2);assert.equal(b.hp,1000);
  step(r);for(let i=0;i<29;i++)step(r);
  assert.equal(r.metrics.kills,1);
  assert.equal(b.hp,1000);assert.equal(far.hp,1000);
  for(let i=0;i<30;i++)step(r);
  near(b.hp,995.8);
  assert.equal(b.status.overload,2);
  assert.ok(r.events.filter(e=>e.type==='damage').every(e=>e.tags.includes('plasma')));
});

test('nuclear fission adds four 25% children to normal split once even on lethal direct hit',()=>{
  const r=fixture();
  Object.assign(r.ranks,{blast:5,split:3,bounce:1});r.evolved.blast='fission';r.stats=derive(r);
  r.bricks=[brick(1,100,200,1),brick(2,180,200)];
  const main=hitShot(r);r.shots=[main];step(r);
  const children=r.shots.filter(s=>s.kind==='sub');
  assert.equal(children.length,8);assert.equal(r.metrics.subShots,8);
  assert.equal(children.filter(s=>s.damage===35).length,4);
  assert.equal(children.filter(s=>s.damage===25).length,4);
  assert.equal(new Set(children.map(s=>Math.atan2(s.vy,s.vx).toFixed(6))).size,8);
  assert.ok(children.every(s=>s.rootId===main.id&&s.ttl===240&&s.bounce===0&&s.pierce===0));
  assert.equal(r.metrics.kills,1);near(r.bricks[0].hp,920);
  r.bricks=[brick(3,100,200)];r.shots=[main];main.x=120;main.y=244;main.vx=0;main.vy=-1440;
  step(r);assert.equal(r.metrics.subShots,8);near(r.bricks[0].hp,900);
});

test('evolved shots keep source max-rank effects and offer cards stay slot-free',()=>{
  const r=fixture();
  Object.assign(r.ranks,{frost:5,blast:5,lightning:5,bounce:5,split:3,shatter:3,overload:3,chain:3});
  r.slots=['frost','blast','lightning'];
  r.evolved={frost:'nova',lightning:'plasma',blast:'fission'};
  Object.assign(r.ranks,{nova:1,plasma:1,fission:1});r.stats=derive(r);
  const shot=createShot(r,90);
  assert.equal(shot.effects.frost,5);assert.equal(shot.effects.blast,5);
  assert.equal(shot.effects.lightning,5);assert.equal(shot.effects.split,3);
  assert.equal(shot.effects.shatter,3);assert.equal(shot.effects.overload,3);
  assert.equal(shot.effects.nova,true);assert.equal(shot.effects.plasma,true);assert.equal(shot.effects.fission,true);
  r.phase='choosing';r.offerId=2;
  assert.ok(!offer(r).some(c=>c.type==='evolution'||['frost','lightning','blast'].includes(c.id)));
  r.evolved={};r.ranks.nova=0;r.ranks.plasma=0;r.ranks.fission=0;r.stats=derive(r);
  const cards=offer(r);
  const evo=cards.find(c=>c.type==='evolution');
  assert.ok(evo);assert.equal(evo.slotCost,0);
  assert.match(evo.after,/凍結 1 秒|30% 傷害|額外 4 顆/);
});

test('plasma pulses only from living main shots and leaves source lightning intact',()=>{
  const r=fixture();
  Object.assign(r.ranks,{lightning:5,bounce:5,overload:3});r.evolved.lightning='plasma';r.stats=derive(r);
  r.bricks=[brick(1,100,200),brick(2,180,200)];
  r.shots=[hitShot(r)];step(r);
  assert.ok(r.events.some(e=>e.type==='damage'&&e.tags.includes('lightning')));
  const target=brick(3,280,200,100);
  r.bricks=[target];
  const sub={...createShot(r,90),kind:'sub',x:300,y:300,vx:0,vy:0};
  const turret={...createShot(r,90),kind:'turret',x:300,y:300,vx:0,vy:0};
  r.shots=[sub,turret];
  for(let i=0;i<30;i++)step(r);
  assert.equal(target.hp,100);
  const main={...createShot(r,90),x:300,y:300,vx:0,vy:0};r.shots=[main];
  for(let i=0;i<30;i++)step(r);
  near(target.hp,100-main.panelDamage*.3);
});

test('UI displays the evolution name in the same occupied slot',()=>{
  const r=fixture();
  r.ranks.frost=5;r.ranks.blast=3;r.slots=['frost','blast'];
  r.ranks.nova=1;r.evolved.frost='nova';r.stats=derive(r);
  const elements=new Map();
  globalThis.document={getElementById(id){
    if(!elements.has(id))elements.set(id,{textContent:'',dataset:{},replaceChildren(){}});
    return elements.get(id);
  },createElement(){return {textContent:'',dataset:{},append(){}};}};
  try{
    syncUI(getView(r),()=>{});
    assert.match(elements.get('stats').textContent,/特殊能力 2\/3：極寒新星、爆裂彈/);
    assert.doesNotMatch(elements.get('stats').textContent,/冰霜彈/);
  }finally{delete globalThis.document;}
});
