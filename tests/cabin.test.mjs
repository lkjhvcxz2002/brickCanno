import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {portrait} from '../docs/P3-D/reference.mjs';
import {cabinSize} from '../dist/ui/cabin.mjs';
import {FIELD} from '../dist/game/config.mjs';
const {layout}=JSON.parse(readFileSync(new URL('../docs/P3-D/tokens.json',import.meta.url)));
test('D1 portrait matches reference using real FIELD proportions',()=>{
  for(const [w,h] of [[320,568],[360,640],[390,693],[390,844],[412,915],[768,1024],[440,1200]]){
    const ref=portrait(w,h,FIELD.width/FIELD.height,layout);
    const actual=cabinSize(w,h);
    for(const k of ['w','hud','band','tray','trayW','arena','worldW','worldH'])assert.equal(actual[k],ref[k]);
    assert.ok(Math.abs(actual.inset-ref.insetY)<1e-6);
  }
});
test('D1 landscape and compact sizes preserve operable cells, world and HUD',()=>{
  for(let w=250;w<=1500;w+=17)for(let h=300;h<=1100;h+=19){
    const s=cabinSize(w,h);
    if(s.mode==='blocked')continue;
    assert.ok(s.w<=w+.01&&s.worldW>=207&&s.worldH<=s.arena+.01);
    assert.ok(s.trayW>=264&&s.tray>=176&&s.hud>=44&&s.band>=44);
    assert.ok(s.hud+(s.mode==='split'?Math.max(s.arena,s.band+s.tray):s.arena+s.band+s.tray)<=h+.01);
  }
  assert.equal(cabinSize(320,400).mode,'blocked');
});
