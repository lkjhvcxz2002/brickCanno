import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skyStep,starGate,portrait} from './reference.mjs';
const {sky:s,layout:L}=JSON.parse(readFileSync(new URL('./tokens.json',import.meta.url),'utf8'));
const n=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const step=(x,i)=>skyStep(x,i,s);
test('steady states, pressure limits, invalid inputs',()=>{
 for(const [shots,blasts,arcs,load] of [[12,0,0,0],[32,2,4,.5],[60,5,0,1],[999,888,777,1],[-1,NaN,Infinity,0]]){
  const a=step(null,{shots,blasts,arcs}); n(a.load,load);n(a.density,1-.75*load);n(a.alpha,1-.65*load);
 }
});
test('frame-independent smoothing, reverse and cap',()=>{
 for(const fps of [30,60,120]){
  let x=0;
  for(let i=0;i<fps;i++)x=step(x,{dt:1/fps,shots:100}).load;
  n(x,1-Math.exp(-1/.18));
  let y=1;
  for(let i=0;i<fps;i++)y=step(y,{dt:1/fps,shots:0}).load;
  n(y,Math.exp(-1/.85));
 }
 n(step(0,{dt:30,shots:120}).load,step(0,{dt:.05,shots:120}).load);
});
test('pause, accessibility, off',()=>{
 const a=step(.5,{dt:1,paused:true,shots:150}); n(a.load,.5);n(a.speed,0);
 const b=step(.5,{reduced:true});n(b.speed,0);n(b.alpha,.35);n(b.density,.25);
 const c=step(.5,{off:true,reduced:true});for(const k of ['density','alpha','mist','speed'])n(c[k],0);
});
test('stable per-layer visibility',()=>{
 for(const {count:c} of s.layers){
  for(const d of [0,.25,1])n(Array.from({length:c},(_,i)=>starGate(i,c,d,s.edgeSoftness)).reduce((a,b)=>a+b,0),c*d);
  for(let i=0;i<c;i++){let old=0;for(let j=0;j<=100;j++){const x=starGate(i,c,j/100,s.edgeSoftness);assert.ok(x>=old && x<=1);old=x}}
 }
});
test('portrait spaces, min cells and inverse mapping',()=>{
 for(let [w,h] of [[320,568],[360,640],[390,693],[390,780],[412,915],[768,1024]]){
  for(let aspect of [.75,941/757]){
   const a=portrait(w,h,aspect,L);if(a.compact){assert.ok(w===320&&aspect===.75);assert.equal(a.mode,'narrow')}
   n(a.hud+a.arena+a.band+a.tray+a.insetY*2,h);n(a.worldW/a.worldH,aspect);
   assert.ok(a.cell>=44&&a.worldW<=w&&a.worldTop>=a.hud-1e-5);n(a.worldTop+a.worldH,a.hud+a.arena);
   for(let j=0;j<9;j++){let x=a.worldLeft+(j+.5)*a.worldW/9;assert.equal(Math.floor((x-a.worldLeft)/a.worldW*9),j)}
  }
 }
 assert.equal(portrait(844,390,.75,L).mode,'alternate');
});
test('three different heavy scenes converge to same 12 effective stars',()=>{
 for(const scenario of [{shots:4,blasts:12},{shots:200},{shots:60,blasts:5}]){
  let a=step(null,{shots:8});
  for(let i=0;i<120;i++)a=step(a.load,{...scenario,dt:1/60});
  assert.ok(a.load>.999); const stars=s.layers.reduce((sum,l)=>sum+Array.from({length:l.count},(_,i)=>starGate(i,l.count,a.density,s.edgeSoftness)).reduce((x,y)=>x+y,0),0);n(stars,12);
  for(let i=0;i<180;i++)a=step(a.load,{shots:8,dt:1/60});
  assert.ok(a.load>0 && a.load<.03);
 }
});
test('middle scene and token alpha',()=>{
 const a=step(null,{shots:32,blasts:2,arcs:4});n(a.load,.5);n(a.alpha*s.layers[1].alpha,.2025);
 let stars=0;for(const l of s.layers)for(let i=0;i<l.count;i++)stars+=starGate(i,l.count,a.density,s.edgeSoftness);
 n(stars,30);
});
