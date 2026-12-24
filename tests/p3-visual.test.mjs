import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun,dispatch,getView,step } from '../dist/game/engine.mjs';
import { createVfx } from '../dist/ui/vfx.mjs';
import { materialIndex,damageStage,hpLabel } from '../dist/ui/sprites.mjs';

test('sprite materials, damage stages and HP abbreviations follow visual thresholds',()=>{
  assert.deepEqual([1,29,30,99,100,499,500].map(materialIndex),[0,0,1,1,2,2,3]);
  assert.deepEqual([100,61,60,26,25,24,1].map(hp=>damageStage(hp,100)),[0,0,1,1,1,2,2]);
  assert.equal(hpLabel(12500),'12.5K');assert.equal(hpLabel(9999),'9999');
  assert.equal(hpLabel(1234,true),'1.3K');assert.equal(hpLabel(1500000),'1.5M');
});

test('visual event saturation obeys 40 numbers and 120 particles; reduced mode clears decorations',()=>{
  const fx=createVfx();
  const events=Array.from({length:400},(_,i)=>({type:'damage',targetId:i%60,amount:10,visual:{target:{x:100,y:100,maxHp:20}}}));
  events.push(...Array.from({length:100},(_,i)=>({type:'kill',targetId:i,visual:{target:{x:100,y:100,maxHp:50}}})));
  fx.capture({tick:1,events},false);
  assert.deepEqual(fx.counts(),{numbers:40,particles:120,signals:100});
  fx.capture({tick:2,events:[]},true);assert.deepEqual(fx.counts(),{numbers:0,particles:0,signals:0});
});

test('visual capture and reduced mode preserve engine state for identical actions',()=>{
  const a=createRun({seed:42,runId:'visual'}),b=createRun({seed:42,runId:'visual'});
  a.autoAim=b.autoAim=true;a.autoFire=b.autoFire=true;
  const high=createVfx(),reduced=createVfx();
  for(let i=0;i<3600;i++){
    if(a.phase==='choosing'){
      const id=a.offers[0].id;
      for(const r of [a,b])dispatch(r,{type:'pick',offerId:r.offerId,id});
    }
    step(a);step(b);high.capture(getView(a),false);reduced.capture(getView(b),true);
  }
  assert.deepEqual(a,b);
  const view=getView(a);assert.throws(()=>view.events.push({}),TypeError);
});
