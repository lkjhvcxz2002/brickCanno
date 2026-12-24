import test from 'node:test';
import assert from 'node:assert/strict';
import {skin} from '../dist/assets/enemies/hulls.mjs';
import {hpLabel,damageStage} from '../dist/ui/sprites.mjs';
import {createVfx} from '../dist/ui/vfx.mjs';
import {nearestThreat} from '../dist/ui/render.mjs';
import {createRun,step,getView} from '../dist/game/engine.mjs';
import {createShot} from '../dist/game/physics.mjs';
import {cannon} from '../dist/assets/cannons/mounts.mjs';

test('D2 materials use spawn HP, broken corners use current ratio and unknown HP stays intact',()=>{
  const b={hp:1,maxHp:219};
  assert.equal(skin(b),skin({...b,hp:219}));
  assert.equal(skin({...b,kind:'gold'}),4);
  assert.equal(damageStage(5,undefined),0);
  assert.equal(damageStage(5,0),0);
  assert.equal(damageStage(25,100),1);
  assert.equal(hpLabel(.02), '1');
  assert.equal(hpLabel(10001),'10.1K');
});
test('D2 danger projection ignores dead hulls and breaks ties by stable id',()=>{
  const b=[{id:2,y:842,h:36,hp:2},{id:1,y:842,h:36,hp:1},{id:3,y:844,h:36,hp:0}];
  assert.equal(nearestThreat(b),b[1]);
  assert.equal(nearestThreat([]),null);
  assert.deepEqual(b.map(x=>x.id),[2,1,3]);
});
test('D2 rendered muzzle matches simulation at legal angles, even at peak recoil',()=>{
  const run=createRun();
  for(const angle of [5,30,90,135,175])for(const scale of [.316,.477,.75])for(const flash of [0,1]){
    let x=0,y=0,a=0,muzzle;
    const ctx=new Proxy({
      translate(u,v){x+=u*Math.cos(a)-v*Math.sin(a);y+=u*Math.sin(a)+v*Math.cos(a);},
      rotate(r){a+=r;},
      fillRect(u,v,w,h){if(u===30&&v===-8&&h===16)muzzle=[x+(u+w)*Math.cos(a),y+(u+w)*Math.sin(a)];}
    },{get:(o,k)=>o[k]??(()=>{})});
    cannon(ctx,360,920,angle*Math.PI/180,'normal',flash,scale);
    const shot=createShot(run,angle);
    assert.ok(Math.hypot(muzzle[0]-shot.x,muzzle[1]-shot.y)*scale<=(flash?1.351:.001));
  }
});
test('D2 fire feedback only tracks real fire, expires in 90ms and resets on restart',()=>{
  const run=createRun(),fx=createVfx();
  step(run);fx.capture(getView(run),false);
  assert.equal(fx.flash('main',1),1);assert.equal(fx.flash('turret',1),0);
  assert.equal(fx.flash('main',12),0);
  fx.reset();assert.equal(fx.flash('main',1),0);
});
