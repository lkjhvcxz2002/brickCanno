import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skyStep as reference,starGate as gate} from '../docs/P3-D/reference.mjs';
import {skyTokens,skyStep,starGate,createSky,createPressure} from '../dist/ui/sky.mjs';
import {createRun,step,getView} from '../dist/game/engine.mjs';
const tokens=JSON.parse(readFileSync(new URL('../docs/P3-D/tokens.json',import.meta.url))).sky;
test('D3 production formula matches reference tokens, gates and smoothing at 30/60/120Hz',()=>{
  assert.deepEqual(skyTokens,tokens);
  const loads=[];
  for(const hz of [30,60,120]){
    let load=0;
    for(let i=0;i<3*hz;i++){
      const input={shots:i<hz?8:i<2*hz?4:8,blasts:i>=hz&&i<2*hz?12:0,arcs:0,dt:1/hz};
      const a=skyStep(load,input),b=reference(load,input,tokens);assert.deepEqual(a,b);load=a.load;
    }
    loads.push(load);
  }
  assert.ok(Math.max(...loads)-Math.min(...loads)<.02);
  for(let i=0;i<=100;i++)for(let rank=0;rank<32;rank++)
    assert.equal(starGate(rank,32,i/100),gate(rank,32,i/100,tokens.edgeSoftness));
});
test('D3 counts actual visible effects before quality caps, expiration and duplicate overload',()=>{
  const pressure=createPressure();
  const explosions=Array.from({length:150},(_,i)=>({type:'explosion',visual:{center:{x:i,y:100}}}));
  const arc={type:'damage',sourceId:1,targetId:2,tags:['lightning'],visual:{from:{x:-10,y:300},target:{x:800,y:300}}};
  pressure.capture({tick:10,events:[...explosions,arc,{...arc,tags:['overload']},{type:'explosion',visual:{center:{x:10,y:-1}}}]});
  let view={tick:10,shots:[{x:0,y:0},{x:-1,y:0},{x:1,y:1,alive:false}]};
  assert.deepEqual(pressure.counts(view),{shots:1,blasts:150,arcs:1});
  assert.deepEqual(pressure.counts({...view,tick:32}),{shots:1,blasts:0,arcs:0});
  pressure.reset();assert.equal(pressure.counts(view).blasts,0);
});
test('D3 pause, reduced motion, off, restart and independent RNG',()=>{
  const sky=createSky(),counts={shots:8,blasts:0,arcs:0};
  sky.update(0,counts);const start=sky.snapshot();
  sky.update(50,counts);const moving=sky.snapshot();assert.notDeepEqual(moving.stars,start.stars);
  sky.update(100,{...counts,shots:200},{paused:true});
  sky.update(5000,counts,{paused:true});sky.update(5050,counts);
  assert.deepEqual(sky.snapshot().stars,moving.stars);
  const reduced=sky.update(5100,counts,{reduced:true});assert.equal(reduced.density,.25);assert.equal(reduced.speed,0);
  assert.equal(sky.update(5150,counts,{off:true}).density,0);
  sky.reset();sky.update(0,counts);assert.deepEqual(sky.snapshot(),start);
  const a=createRun({seed:42,runId:'sky'}),b=createRun({seed:42,runId:'sky'}),p=createPressure();
  for(let i=0;i<1400;i++){step(a);step(b);if(a.events.length)p.capture(getView(a));sky.update(i*8,p.counts(getView(a)),{off:i%2===0});}
  assert.deepEqual(a,b);
});
