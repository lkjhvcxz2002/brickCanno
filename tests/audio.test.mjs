import test from 'node:test';
import assert from 'node:assert/strict';
import {cues} from '../dist/audio/events.mjs';
import {defaults,loadAudioSettings,saveAudioSettings,AUDIO_KEY} from '../dist/audio/settings.mjs';
import {names,sample} from '../dist/audio/sounds.mjs';
import {createAudio} from '../dist/audio/mixer.mjs';
import {createMusic} from '../dist/audio/music.mjs';
import {createRun,step,dispatch,getView} from '../dist/game/engine.mjs';
import {createVfx} from '../dist/ui/vfx.mjs';
import {createShot,moveShots} from '../dist/game/physics.mjs';
import {derive} from '../dist/game/upgrades.mjs';
import {matches} from '../dist/game/orbs.mjs';

const event=(type,extra={})=>({type,tick:1,sourceId:1,targetId:2,hits:1,tags:[],shotKind:'main',...extra});
const sound=es=>cues(es).map(e=>e.name);
test('S01–02 settings isolated and invalid input falls back',async()=>{
  const values=new Map(),store={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  assert.deepEqual(loadAudioSettings(store),defaults);
  const audio=createAudio(store,null);
  await audio.unlock();audio.change('musicVolume',140);audio.change('muted',true);audio.change('muted',false);
  assert.equal(audio.settings.musicVolume,100);assert.equal(values.size,1);assert.ok(values.has(AUDIO_KEY));
  assert.equal(audio.status,'此裝置無法播放音訊');
  saveAudioSettings({setItem(){throw Error();}},defaults);
  values.set(AUDIO_KEY,'bad');assert.deepEqual(loadAudioSettings(store),defaults);
});
test('S03–04 impact, lethal, shield, material and volley deduplication',()=>{
  assert.deepEqual(sound([event('hit'),event('damage')]),['hit']);
  assert.deepEqual(sound([event('hit'),event('damage'),event('kill')]),['kill']);
  assert.deepEqual(sound([event('hit',{audio:{shieldBreak:true}})]),['shieldBreak']);
  assert.deepEqual(sound([event('hit'),event('damage',{visual:{target:{kind:'armor'}}})]),['armor']);
  assert.deepEqual(sound([event('fire'),event('fire',{sourceId:3})]),['fire']);
  assert.deepEqual(sound([event('kill',{visual:{target:{kind:'bomb'}}}),event('explosion',{tags:['bomb']})]),['bomb']);
});
test('S05–06 attacks produce cues only from effective events',()=>{
  for(const [e,n] of [[event('damage',{tags:['burn']}),'ember'],[event('damage',{tags:['lightning']}),'lightning'],[event('damage',{tags:['overload']}),'overload'],[event('damage',{tags:['plasma']}),'plasma'],[event('explosion',{tags:['blast'],nova:true}),'nova'],[event('explosion',{tags:['blast'],depth:1}),'chain'],[event('fire',{shotKind:'sub',tags:['split']}),'split'],[event('fire',{shotKind:'sub',tags:['fission']}),'fission'],[event('fire',{audio:{charged:true}}),'charge'],[event('fire',{audio:{heavy:true}}),'heavy'],[event('bounce',{audio:{aim:true}}),'aim']]){
    assert.ok(sound([e]).includes(n),n);
  }
  assert.deepEqual(sound([event('lightning')]),[]);
});
test('S03–06 all material and ability cue mappings, effective and blocked hits',()=>{
  for(const [kind,hit,kill] of [
    ['normal','hit','kill'],['enhanced','strong','strongKill'],['armor','armor','armorKill'],
    ['regen','regen','regenKill'],['gold','hit','gold'],['shield','hit','kill']
  ]){
    const visual={target:{kind}};
    assert.deepEqual(sound([event('hit'),event('damage',{visual})]),[hit]);
    assert.deepEqual(sound([event('hit'),event('damage',{visual}),event('kill',{visual})]),[kill]);
  }
  assert.deepEqual(sound([event('hit')]),['shield']);
  assert.deepEqual(sound([event('hit',{visual:{critical:true,pierce:true},audio:{momentum:true}})]),['shield']);
  for(const [metadata,name] of [[{burn:true},'burn'],[{frost:true},'frost'],[{frost:true,freeze:true},'freeze'],[{momentum:true},'momentum']]){
    assert.ok(sound([event('hit',{audio:metadata}),event('damage')]).includes(name));
  }
  assert.deepEqual(sound([event('hit',{visual:{shatter:true}}),event('damage'),event('kill',{visual:{shatter:true}})]),['shatter']);
  assert.deepEqual(sound([event('bounce',{audio:{accelerate:true}})]),['accelerate']);
  assert.deepEqual(sound([event('fire',{shotKind:'turret',tags:['turret']})]),['turret']);
  assert.deepEqual(sound([event('explosion',{tags:['blast']})]),['blast']);
  assert.deepEqual(sound([event('fire',{shotKind:'sub',rootId:8,tags:['split']}),
    event('fire',{shotKind:'sub',rootId:8,tags:['fission']}),
    event('fire',{shotKind:'sub',rootId:8,tags:['fission']})]),['fission']);
  assert.deepEqual(sound([event('hit'),event('damage'),event('hit',{sourceId:3}),event('damage',{sourceId:3}),event('kill',{sourceId:3})]),['hit','kill']);
  assert.deepEqual(sound([event('damage',{tags:['burn']}),event('kill',{tags:['burn']})]),['ember','kill']);
});
test('S05 actual engine events expose all fourteen special effects and three evolutions',()=>{
  const brick=(id,x,hp=1000)=>({id,x,y:200,w:40,h:36,hp,maxHp:hp,column:id%9,speed:0,status:{},kind:'normal'});
  function fixture(ranks={},evolved={}){
    const r=createRun({runId:'sound-fixture'});
    r.controls.spawn=false;r.controls.fire=false;
    r.ranks={...r.ranks,...ranks};r.evolved=evolved;r.stats=derive(r);
    r.bricks=[brick(1,100),brick(2,180)];return r;
  }
  function hit(r,extra={}){
    r.shots=[{...createShot(r,90),x:120,y:244,vx:0,vy:-1440,launchSpeed:1440,damage:100,crit:0,...extra}];
    return sound(moveShots(r));
  }
  let r=fixture({blast:5,chain:3});r.bricks[1].hp=1;
  let cues=hit(r);assert.ok(cues.includes('blast'));assert.ok(cues.includes('chain'));
  r=fixture({burn:3});
  assert.ok(hit(r).includes('burn'));assert.ok(!hit(r).includes('burn'));
  r=fixture({lightning:5,overload:3});
  assert.ok(hit(r).includes('lightning'));hit(r);assert.ok(hit(r).includes('overload'));
  r=fixture({lightning:5});r.bricks=r.bricks.slice(0,1);
  assert.ok(!hit(r).includes('lightning'));
  r=fixture({frost:5,shatter:3});
  assert.ok(hit(r).includes('frost'));hit(r);assert.ok(hit(r).includes('freeze'));
  assert.ok(hit(r).includes('shatter'));
  r=fixture({split:3});assert.ok(hit(r).includes('split'));
  assert.ok(!hit(r,{hits:1}).includes('split'));
  r=fixture({momentum:5,bounce:1});assert.ok(!hit(r).includes('momentum'));assert.ok(hit(r,{brickBounces:1}).includes('momentum'));
  r=fixture({accelerate:3,bounce:1});assert.ok(hit(r).includes('accelerate'));
  r=fixture({aim:3,bounce:1});assert.ok(hit(r).includes('aim'));
  r.bricks=r.bricks.slice(0,1);assert.ok(!hit(r).includes('aim'));
  r=fixture({heavy:3,charge:3,count:1});r.controls.fire=true;
  step(r);assert.ok(sound(r.events).includes('heavy'));
  r.volleyCount=4;r.cannon.cooldown=0;step(r);assert.ok(sound(r.events).includes('charge'));
  r=fixture({turret:2});r.controls.fire=true;
  for(let i=0;i<120;i++)step(r);
  assert.ok(sound(r.events).includes('turret'));
  r=fixture({frost:5,blast:3},{frost:'nova'});assert.ok(hit(r).includes('nova'));
  r=fixture({lightning:5,bounce:5},{lightning:'plasma'});
  r.shots=[{...createShot(r,90),x:160,y:284,vx:0,vy:0,plasmaTicks:29}];
  assert.ok(sound(moveShots(r)).includes('plasma'));
  r=fixture({blast:5,split:3},{blast:'fission'});cues=hit(r);
  assert.ok(cues.includes('fission'));assert.ok(!cues.includes('split'));
  r=fixture({frost:5,burn:3,blast:5});r.bricks[0].shield=1;cues=hit(r);
  assert.ok(cues.includes('shieldBreak'));
  assert.ok(!cues.some(cue=>['frost','burn','blast'].includes(cue)));
});

// Audio clock and nodes with deterministic time, including stop/onended cleanup.
class FakeAudioContext {
  currentTime=0;
  state='suspended';
  sampleRate=8000;
  destination={};
  nodes=new Set();
  scheduled=[];
  rejectResume=false;
  param(value=0){return {value,setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;},linearRampToValueAtTime(v){this.value=v;},exponentialRampToValueAtTime(v){this.value=v;},cancelScheduledValues(){}};}
  node(){
    const node={connected:false,connect(){this.connected=true;},disconnect(){this.connected=false;}};
    this.nodes.add(node);return node;
  }
  createGain(){return {...this.node(),gain:this.param(1)};}
  createDynamicsCompressor(){return {...this.node(),threshold:this.param(),knee:this.param(),ratio:this.param(),attack:this.param(),release:this.param()};}
  createStereoPanner(){return {...this.node(),pan:this.param()};}
  createBuffer(_channels,n){const data=new Float32Array(n);return {duration:n/this.sampleRate,getChannelData:()=>data};}
  source(kind){
    const context=this;
    const node={...this.node(),kind,frequency:this.param(),playbackRate:this.param(1),startAt:Infinity,stopAt:Infinity,ended:false,
      start(time=context.currentTime){this.startAt=time;if(this.buffer)this.stopAt=time+this.buffer.duration/this.playbackRate.value;context.scheduled.push(this);},
      stop(time=context.currentTime){this.stopAt=Math.min(this.stopAt,time);}};
    return node;
  }
  createBufferSource(){return this.source('sample');}
  createOscillator(){return this.source('note');}
  async resume(){if(this.rejectResume)throw Error('denied');this.state='running';}
  async suspend(){this.state='suspended';}
  advance(seconds){
    this.currentTime+=seconds;
    for(const node of this.scheduled)if(!node.ended&&node.stopAt<=this.currentTime){node.ended=true;node.onended?.();}
  }
}
test('S01 unlock failure can be retried using same context without replay',async()=>{
  class Restricted extends FakeAudioContext {rejectResume=true;}
  const audio=createAudio(null,Restricted);
  await audio.unlock();
  const original=audio.context;
  assert.equal(audio.ready,false);
  audio.play('hit');assert.equal(audio.metrics.played,0);
  original.rejectResume=false;
  await audio.unlock();
  assert.equal(audio.context,original);assert.equal(audio.ready,true);
  assert.equal(audio.metrics.played,0);
});
test('S09–10 limits, reserved UI voices, mute, pause and restart cleanup',async()=>{
  const audio=createAudio(null,FakeAudioContext);
  await audio.unlock();const context=audio.context;
  audio.play('hit');for(let i=0;i<100;i++)audio.play('hit');
  assert.equal(audio.metrics.played,1);assert.equal(audio.metrics.dropped,100);
  context.advance(.02);audio.play('hit');assert.equal(audio.metrics.played,1);
  context.advance(.016);audio.play('hit');assert.equal(audio.metrics.played,2);
  for(const name of names.slice(0,25))audio.play(name);
  assert.ok(audio.metrics.active<=14);
  audio.play('level',{bus:'ui'});audio.play('danger',{bus:'ui'});
  assert.equal(audio.metrics.peak,16);
  assert.ok(context.scheduled.filter(node=>node.startAt<=context.currentTime&&node.stopAt>context.currentTime).length<=16,
    'fading and newly started sources together must fit the 16 voice limit');
  context.advance(.018);
  assert.ok(context.scheduled.filter(node=>node.startAt<=context.currentTime&&node.stopAt>context.currentTime).length<=16,
    'replacements starting at the end of the fade must fit the 16 voice limit');
  audio.clearBattle();context.advance(2);
  assert.equal(audio.metrics.active,0);
  assert.ok(context.scheduled.every(node=>node.ended&&!node.connected));
  const music=createMusic(audio);
  for(let i=0;i<10;i++){
    const run={phase:'running',runId:'run-'+i,bricks:[],level:1};
    music.update(run,false);audio.play('fire');context.advance(.2);
    run.phase='paused';music.update(run,false);context.advance(.3);
    assert.equal(audio.metrics.active,0);
    assert.ok(context.scheduled.every(node=>node.ended&&!node.connected));
    assert.equal(audio.context,context);
  }
  const played=audio.metrics.played;
  audio.change('muted',true);audio.play('hit');assert.equal(audio.metrics.played,played);
  audio.visibility(true);assert.equal(audio.ready,false);
  audio.visibility(false);await audio.unlock();assert.equal(audio.ready,true);
  assert.equal(audio.metrics.played,played);
});
test('S07 music patterns repeat on audio time for 3 complete cycles',async()=>{
  for(const [mode,seconds] of [['home',40],['battle',64]]){
    const audio=createAudio(null,FakeAudioContext);await audio.unlock();
    const context=audio.context,music=createMusic(audio);
    const run=mode==='battle'?{phase:'running',runId:'run',bricks:[],level:1}:null;
    for(let frame=0;frame<=Math.ceil(seconds*3*60);frame++){
      music.update(run,false);context.advance(1/60);
    }
    const cycles=Array.from({length:3},(_,cycle)=>context.scheduled.filter(node=>node.kind==='note'&&node.startAt>=cycle*seconds&&node.startAt<(cycle+1)*seconds).map(node=>{
      return [Math.round((node.startAt-cycle*seconds)*1000),Math.round(node.frequency.value),node.type];
    }));
    assert.deepEqual(cycles[0],cycles[1]);assert.deepEqual(cycles[1],cycles[2]);
    music.stop();context.advance(1);
    assert.ok(context.scheduled.every(node=>node.ended&&!node.connected));
  }
});
test('S07 music tempo and pitch are identical at 1, 1.5, 2 and 3 times simulation speed',async()=>{
  const patterns=[];
  for(const speed of [1,1.5,2,3]){
    const audio=createAudio(null,FakeAudioContext);await audio.unlock();
    const context=audio.context,music=createMusic(audio);
    const run={phase:'running',runId:'same',bricks:[],level:1,tick:0};
    for(let frame=0;frame<1200;frame++){
      run.tick=Math.round(frame*2*speed);
      music.update(run,false);context.advance(1/60);
    }
    patterns.push(context.scheduled.map(node=>[node.startAt,node.frequency.value,node.type]));
  }
  for(const pattern of patterns.slice(1))assert.deepEqual(pattern,patterns[0]);
});
test('S08 turning off music keeps the danger sound active',async()=>{
  const audio=createAudio(null,FakeAudioContext);
  await audio.unlock();
  audio.change('music',false);
  createMusic(audio).update({phase:'running',runId:'quiet',bricks:[{hp:1,y:725,h:36}]},false);
  assert.deepEqual(audio.context.scheduled.map(source=>source.kind),['sample']);
});
test('S08 danger hysteresis, choosing once per level and end once per run',async()=>{
  const audio=createAudio(null,FakeAudioContext);await audio.unlock();
  const context=audio.context,music=createMusic(audio),run={phase:'running',runId:'one',bricks:[],level:1};
  const playCounts=()=>audio.metrics.played;
  music.update(run,false);
  run.bricks=[{hp:1,y:724,h:36}];music.update(run,false);
  const first=playCounts();assert.equal(first,1);
  for(let i=0;i<30;i++){context.advance(.02);music.update(run,false);}
  assert.equal(playCounts(),first);
  run.bricks=[];music.update(run,false);context.advance(.5);
  run.bricks=[{hp:1,y:724,h:36}];music.update(run,false);assert.equal(playCounts(),first);
  run.bricks=[];music.update(run,false);context.advance(1.01);music.update(run,false);
  run.bricks=[{hp:1,y:724,h:36}];music.update(run,false);assert.equal(playCounts(),first+1);
  run.phase='choosing';run.level=2;music.update(run,false);music.update(run,false);
  assert.equal(playCounts(),first+2);
  run.level=3;music.update(run,false);assert.equal(playCounts(),first+3);
  run.phase='over';music.update(run,false);music.update(run,false);assert.equal(playCounts(),first+4);
});
test('every synthesized sample has finite signal and falls silent',()=>{
  const context={sampleRate:22050,createBuffer:(c,n)=>{const data=new Float32Array(n);return {getChannelData:()=>data};}};
  for(const name of names){const data=sample(context,name).getChannelData(0);assert.ok(data.some(x=>Math.abs(x)>.01),name);assert.ok(data.every(Number.isFinite));assert.ok(Math.abs(data.at(-1))<.001);}
});
test('S11 audio on, muted, unavailable and reduced effects preserve every game step across three seeds',async()=>{
  for(const seed of [42,7,20261221]){
    const modes=[
      {audio:createAudio(null,FakeAudioContext),reduced:false},
      {audio:createAudio(null,FakeAudioContext),reduced:false,muted:true},
      {audio:createAudio(null,null),reduced:false},
      {audio:createAudio(null,FakeAudioContext),reduced:true}
    ];
    const runs=modes.map(()=>createRun({seed,runId:'a'}));
    for(const mode of modes){await mode.audio.unlock();if(mode.muted)mode.audio.change('muted',true);mode.vfx=createVfx();}
    for(const r of runs)dispatch(r,{type:'fire',held:true});
    for(let i=0;i<3600;i++){
      for(const r of runs)if(r.phase==='choosing')dispatch(r,{type:'pick',offerId:r.offerId,id:r.offers[0].id});
      if(i%360===0&&runs[0].board.phase==='idle'&&runs[0].phase==='running'){
        const cells=runs[0].board.cells.slice();
        let pair;
        for(let a=0;a<cells.length&&!pair;a++)for(const b of [a+1,a+6]){
          if(b>=cells.length||(a%6===5&&b===a+1))continue;
          [cells[a],cells[b]]=[cells[b],cells[a]];
          if(matches(cells).xp)pair=[a,b];
          [cells[a],cells[b]]=[cells[b],cells[a]];
        }
        assert.ok(pair);
        for(const r of runs){
          dispatch(r,{type:'orbStart',index:pair[0]});
          dispatch(r,{type:'orbMove',index:pair[1]});
          dispatch(r,{type:'orbEnd'});
        }
      }
      for(const [index,r] of runs.entries()){
        const {audio,vfx,reduced}=modes[index];
        step(r);audio.context?.advance(1/120);audio.capture(r.events);vfx.capture(getView(r),reduced);
        if(index)assert.deepEqual(r,runs[0],`seed ${seed}, tick ${r.tick}, mode ${index}`);
      }
      if(runs[0].phase==='over')break;
    }
    assert.ok(modes[0].audio.metrics.played>0);
    assert.ok(runs.every(r=>r.level>1&&r.board.total>0));
    assert.equal(modes[1].audio.metrics.played,0);assert.equal(modes[2].audio.metrics.played,0);
    assert.equal(modes[0].audio.metrics.played,modes[3].audio.metrics.played);
  }
});
