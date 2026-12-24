import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';

const output='evidence/p3.6';
await mkdir(output,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.goto(server.url);
  const loops=await page.evaluate(async()=>{
    const {createMusic}=await import('/audio/music.mjs');
    const results=[];
    for(const [name,seconds] of [['home',40],['battle',64]]){
      const sampleRate=22050;
      const offline=new OfflineAudioContext(1,sampleRate*(seconds*3+2),sampleRate);
      const bus=offline.createGain();bus.gain.value=.3;bus.connect(offline.destination);
      let now=0;
      const audio={
        context:{get currentTime(){return now;},createOscillator:()=>offline.createOscillator(),createGain:()=>offline.createGain()},
        buses:{music:bus},ready:true,settings:{music:true,muted:false},play(){},clearBattle(){}
      };
      const music=createMusic(audio);
      const run=name==='battle'?{phase:'running',runId:'record',bricks:[],level:1}:null;
      for(let frame=0;frame<=(seconds*3+1)*60;frame++){now=frame/60;music.update(run,false);}
      const rendered=await offline.startRendering(),samples=rendered.getChannelData(0);
      let peak=0,cycleDifference=0,boundaryJump=0,biggestJump=0,nonFinite=0;
      const cycleLength=seconds*sampleRate;
      for(let i=1;i<cycleLength;i++){
        for(let cycle=0;cycle<3;cycle++){
          const index=i+cycle*cycleLength,v=samples[index];
          if(!Number.isFinite(v))nonFinite++;
          peak=Math.max(peak,Math.abs(v));
          biggestJump=Math.max(biggestJump,Math.abs(v-samples[index-1]));
          // Exclude the first second of the initial cycle; subsequent cycles have preceding tails.
          if(cycle&&i>=sampleRate)cycleDifference=Math.max(cycleDifference,Math.abs(v-samples[i]));
        }
      }
      for(let cycle=1;cycle<=3;cycle++){
        const position=cycle*cycleLength;
        boundaryJump=Math.max(boundaryJump,Math.abs(samples[position]-samples[position-1]));
      }
      const start=cycleLength-4*sampleRate,end=cycleLength+4*sampleRate;
      const wav=new ArrayBuffer(44+(end-start)*2),view=new DataView(wav);
      const str=(o,s)=>{for(let i=0;i<s.length;i++)view.setUint8(o+i,s.charCodeAt(i));};
      str(0,'RIFF');view.setUint32(4,wav.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');view.setUint32(16,16,true);
      view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*2,true);
      view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,(end-start)*2,true);
      for(let i=start;i<end;i++)view.setInt16(44+(i-start)*2,Math.round(samples[i]*32767),true);
      const data=new Uint8Array(wav);let binary='';
      for(let i=0;i<data.length;i+=16384)binary+=String.fromCharCode(...data.subarray(i,i+16384));
      results.push({name,seconds,peak,cycleDifference,boundaryJump,biggestJump,nonFinite,wav:btoa(binary)});
    }
    return results;
  });
  for(const {wav,...result} of loops){
    await writeFile(output+'/'+result.name+'-loop-join.wav',Buffer.from(wav,'base64'));
    assert.equal(result.nonFinite,0);
    assert.ok(result.peak>0&&result.peak<.9,JSON.stringify(result));
    assert.ok(result.cycleDifference<.005,JSON.stringify(result));
    assert.ok(result.boundaryJump<.005,JSON.stringify(result));
  }
  await writeFile(output+'/music-loops.json',JSON.stringify(loops.map(({wav,...result})=>result),null,2));
  // Leave a blinded set for device listening, with its key in a separate file.
  const blind=await page.evaluate(async()=>{
    const {sample}=await import('/audio/sounds.mjs');
    const choices=['blast','burn','lightning','frost','split'];
    const order=[...choices,...choices];
    for(let i=order.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [order[i],order[j]]=[order[j],order[i]];
    }
    const ctx=new OfflineAudioContext(1,22050*20,22050);
    order.forEach((name,i)=>{
      const src=ctx.createBufferSource();
      src.buffer=sample(ctx,name);
      src.connect(ctx.destination);src.start(i*2+.35);
    });
    const samples=(await ctx.startRendering()).getChannelData(0);
    const data=new Uint8Array(samples.length*2);
    const view=new DataView(data.buffer);
    for(let i=0;i<samples.length;i++)view.setInt16(i*2,Math.round(samples[i]*32767),true);
    let binary='';
    for(let i=0;i<data.length;i+=16384)binary+=String.fromCharCode(...data.subarray(i,i+16384));
    return {order,pcm:btoa(binary)};
  });
  const pcm=Buffer.from(blind.pcm,'base64');
  const header=Buffer.from(loops[0].wav,'base64').subarray(0,44);
  header.writeUInt32LE(pcm.length+36,4);header.writeUInt32LE(pcm.length,40);
  await writeFile(output+'/blind.wav',Buffer.concat([header,pcm]));
  await writeFile(output+'/blind-key.json',JSON.stringify(blind.order));
  await page.close();

  // A new Chromium context loaded directly from the portable file while offline.
  const isolated=await browser.newContext({offline:true,viewport:{width:390,height:844},hasTouch:true});
  const portable=await isolated.newPage(),errors=[],network=[];
  portable.on('pageerror',error=>errors.push(error.message));
  portable.on('request',request=>{if(/^https?:/.test(request.url()))network.push(request.url());});
  await portable.addInitScript(()=>{
    const Original=window.AudioContext;
    window.offlineContexts=[];
    window.offlineSampleCount=0;
    window.orbSounds=[];
    window.liveSources=new Set();
    window.pendingFrames=new Set();
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=callback=>{
      const id=raf(time=>{pendingFrames.delete(id);callback(time);});
      pendingFrames.add(id);
      return id;
    };
    const original=document.addEventListener.bind(document);
    window.listeners={};
    document.addEventListener=(type,...args)=>{
      if(['visibilitychange','keydown','keyup','pointerdown'].includes(type))listeners[type]=(listeners[type]||0)+1;
      return original(type,...args);
    };
    function monitor(source){
      liveSources.add(source);
      source.addEventListener('ended',()=>liveSources.delete(source),{once:true});
      return source;
    }
    window.AudioContext=class extends Original{
      constructor(...args){super(...args);offlineContexts.push(this);}
      createOscillator(){return monitor(super.createOscillator());}
      createDynamicsCompressor(){
        window.master=super.createDynamicsCompressor();
        return master;
      }
      createBufferSource(){
        const source=super.createBufferSource(),start=source.start.bind(source);
        source.start=(...args)=>{
          offlineSampleCount++;
          if(Math.abs(source.buffer?.duration-.19)<.001)orbSounds.push(source.playbackRate.value);
          return start(...args);
        };
        return monitor(source);
      }
    };
  });
  const file=pathToFileURL(fileURLToPath(new URL('../P1-preview.html',import.meta.url))).href;
  await portable.goto(file);
  await portable.getByRole('button',{name:'音效音量降低'}).click();
  await portable.waitForFunction(()=>offlineContexts.length===1&&offlineContexts[0].state==='running');
  await portable.getByRole('button',{name:'開始遊戲'}).click();
  const listeners=await portable.evaluate(()=>window.listeners);
  await portable.evaluate(()=>{
    const dest=offlineContexts[0].createMediaStreamDestination();
    master.connect(dest);
    window.capture=new MediaRecorder(dest.stream,{mimeType:'audio/webm;codecs=opus'});
    window.chunks=[];
    capture.ondataavailable=e=>chunks.push(e.data);
    capture.start();
  });
  await portable.keyboard.down(' ');
  await portable.waitForFunction(()=>offlineSampleCount>4);
  await portable.keyboard.up(' ');
  const cdp=await isolated.newCDPSession(portable);
  const grid=portable.locator('#orb-grid');
  const rect=await grid.boundingBox();
  const touch=(type,i,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[
    {x:rect.x+(i%6+.5)*rect.width/6+dx,y:rect.y+(Math.floor(i/6)+.5)*rect.height/4+dy}
  ]});
  const initial=await grid.getAttribute('data-cells');
  await touch('touchStart',0);
  const held=await portable.locator('.gem.held').elementHandle();
  assert.ok(held);
  await touch('touchMove',0,12,9);
  const point=await held.boundingBox();
  assert.ok(Math.abs(point.x+point.width/2-(rect.x+rect.width/12+12))<2);
  assert.ok(Math.abs(point.y+point.height/2-(rect.y+rect.height/8+9))<2);
  assert.equal(await grid.getAttribute('data-cells'),initial);
  await touch('touchMove',5);
  await portable.waitForFunction(()=>document.querySelector('#orb-grid').dataset.cells.startsWith('110300'));
  assert.equal(await portable.locator('.gem.displaced').count(),5);
  assert.ok(await held.evaluate(node=>node.classList.contains('held')));
  assert.equal(await portable.locator('.gem.displaced').first().evaluate(node=>getComputedStyle(node).filter.includes('grayscale(1)')),true);
  await touch('touchCancel');
  assert.equal(await portable.locator('.gem.displaced,.gem.held').count(),0);
  assert.equal(await portable.locator('.gem.following').count(),0);
  assert.equal(await grid.getAttribute('data-cells'),initial);
  await touch('touchStart',7);await touch('touchMove',13);
  await portable.locator('.gem.matched').first().waitFor();
  await portable.screenshot({path:output+'/touch-drag.png'});
  await portable.evaluate(()=>{
    const grid=document.querySelector('#orb-grid');
    window.orbPhases=[];
    const observer=new MutationObserver(()=>{
      const phase=grid.dataset.phase;
      if(!['clear','fall'].includes(phase))return;
      const combo=document.querySelector('#combo-count').textContent;
      const previous=orbPhases.at(-1);
      if(previous?.phase===phase&&previous.combo===combo)return;
      orbPhases.push({phase,combo,gain:document.querySelector('#combo-gain').textContent,
        total:document.querySelector('#combo-total').textContent,
        burst:grid.querySelectorAll('.socket.burst').length,
        removed:grid.querySelectorAll('.gem.removed').length,
        drops:[...grid.querySelectorAll('.gem.dropping')].map(node=>node.style.getPropertyValue('--offset'))});
    });
    observer.observe(grid,{attributes:true,attributeFilter:['data-phase']});
  });
  await touch('touchEnd');
  assert.equal(await portable.locator('.gem.displaced,.gem.held').count(),0);
  await portable.waitForFunction(()=>document.querySelector('#combo-count').textContent==='2');
  await portable.screenshot({path:output+'/orb-combo.png'});
  await portable.waitForFunction(()=>document.querySelector('#orb-grid').dataset.phase==='idle');
  const phases=await portable.evaluate(()=>orbPhases);
  assert.deepEqual(phases.map(({phase,combo,gain,total})=>[phase,combo,gain,total]),[
    ['clear','1','+3 XP','累計 +3 XP'],
    ['fall','1','+3 XP','累計 +3 XP'],
    ['clear','2','+5 XP','累計 +8 XP'],
    ['fall','2','+5 XP','累計 +8 XP']
  ]);
  assert.ok(phases.filter(p=>p.phase==='clear').every(p=>p.burst>=3));
  assert.ok(phases.filter(p=>p.phase==='fall').every(p=>p.drops.length>0&&p.drops.every(offset=>offset.startsWith('-'))));
  assert.ok(await portable.locator('#orb-combo').isHidden());
  assert.match(await portable.locator('#orb-feedback').textContent(),/2 COMBO.*8 XP/);
  assert.equal(await portable.locator('#level').textContent(),'Lv.1');
  assert.equal(await portable.locator('#xp-label').textContent(),'8 / 9 XP');
  await touch('touchStart',2);await touch('touchMove',3);await touch('touchEnd');
  await portable.getByRole('heading',{name:/升至 Lv.2/}).waitFor();
  const panel=await portable.locator('#panel').boundingBox();
  assert.ok(Math.abs(panel.y+panel.height/2-844/2)<=2);
  await portable.locator('[data-card-id=damage]').tap();
  await portable.locator('#pause').waitFor();
  assert.equal(await portable.locator('#xp-label').textContent(),'2 / 15 XP');
  await portable.waitForTimeout(1000);
  const recording=await portable.evaluate(async()=>{
    await new Promise(done=>{capture.onstop=done;capture.stop();});
    const data=new Uint8Array(await new Blob(chunks).arrayBuffer());
    let binary='';
    for(let i=0;i<data.length;i+=16384)binary+=String.fromCharCode(...data.subarray(i,i+16384));
    return btoa(binary);
  });
  assert.ok(recording.length>10000);
  await writeFile(output+'/normal-battle.webm',Buffer.from(recording,'base64'));
  // Use the visibility event because OS window focus is not reliably exposed in headless Chromium.
  await portable.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await portable.waitForFunction(()=>offlineContexts[0].state==='suspended');
  const hidden=await portable.evaluate(()=>({played:offlineSampleCount,time:document.querySelector('#time').textContent}));
  await portable.waitForTimeout(10000);
  assert.deepEqual(await portable.evaluate(()=>({played:offlineSampleCount,time:document.querySelector('#time').textContent})),hidden);
  await portable.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:false});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await portable.waitForFunction(()=>offlineContexts[0].state==='running');
  assert.ok(await portable.getByRole('heading',{name:'遊戲暫停'}).isVisible());
  assert.equal(await portable.evaluate(()=>offlineSampleCount),hidden.played);
  const state=await portable.evaluate(()=>({contexts:offlineContexts.length,played:offlineSampleCount,network:navigator.onLine}));
  assert.equal(state.contexts,1);assert.ok(state.played>0);assert.equal(state.network,false);
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  await portable.screenshot({path:output+'/offline-audio.png'});
  const restarts=[];
  portable.on('dialog',dialog=>dialog.accept());
  for(let i=0;i<10;i++){
    await portable.getByRole('button',{name:'重新開始'}).click();
    await portable.keyboard.down(' ');
    await portable.waitForTimeout(120);
    await portable.keyboard.up(' ');
    await portable.getByRole('button',{name:'暫停',exact:true}).click();
    await portable.waitForFunction(()=>liveSources.size===0,undefined,{timeout:2000});
    const snapshot=await portable.evaluate(()=>({contexts:offlineContexts.length,frames:pendingFrames.size,live:liveSources.size,listeners}));
    assert.deepEqual(snapshot,{contexts:1,frames:1,live:0,listeners});
    restarts.push(snapshot);
  }
  // The input timer uses four actual seconds even at 3x battle speed.
  await portable.getByRole('button',{name:'重新開始'}).click();
  for(const speed of ['1.5×','2×','3×']){
    await portable.locator('#cycle-speed').click();
    assert.equal(await portable.locator('#cycle-speed').textContent(),speed);
  }
  await touch('touchStart',2);
  await portable.waitForTimeout(200);
  assert.ok(await portable.locator('#orb-timer').isHidden());
  await touch('touchMove',3);
  const dragStarted=await portable.evaluate(()=>performance.now());
  assert.ok(await portable.locator('#orb-timer').isVisible());
  await portable.waitForFunction(()=>document.querySelector('#orb-timer').dataset.warning==='true');
  await portable.screenshot({path:output+'/orb-timer.png'});
  await portable.waitForFunction(()=>document.querySelector('#orb-grid').dataset.phase!=='drag');
  const dragElapsed=await portable.evaluate(start=>performance.now()-start,dragStarted);
  assert.ok(dragElapsed>=3800&&dragElapsed<5500,dragElapsed);
  await touch('touchEnd');
  await portable.waitForFunction(()=>document.querySelector('#orb-grid').dataset.phase==='idle');
  assert.ok(await portable.locator('#orb-timer').isHidden());
  assert.equal(await portable.locator('#xp-label').textContent(),'3 / 9 XP');
  assert.match(await portable.locator('#orb-feedback').textContent(),/時間到/);
  await portable.getByRole('button',{name:'暫停',exact:true}).click();
  // A real drag gives four groups in the initial wave and two after gravity.
  await portable.getByRole('button',{name:'重新開始'}).click();
  await portable.locator('#cycle-speed').click();
  assert.equal(await portable.locator('#cycle-speed').textContent(),'1×');
  await portable.evaluate(()=>{orbPhases=[];orbSounds=[];});
  await touch('touchStart',11);
  for(const index of [16,15,8,3,9])await touch('touchMove',index);
  await touch('touchEnd');
  await portable.waitForFunction(()=>document.querySelector('#combo-count').textContent==='4');
  assert.equal(await portable.locator('#combo-bonus').textContent(),'COMBO 加成 ×1.33');
  await portable.screenshot({path:output+'/four-combo-bonus.png'});
  await portable.getByRole('heading',{name:/升至 Lv.2/}).waitFor();
  const comboResult=await portable.evaluate(()=>({phases:orbPhases,sounds:orbSounds}));
  const clears=comboResult.phases.filter(p=>p.phase==='clear');
  assert.deepEqual(clears.map(p=>p.combo),['1','2','3','4','5','6']);
  assert.deepEqual(clears.map(p=>p.gain),['+3 XP','+3 XP','+3 XP','+3.99 XP','+5.31 XP','+7.06 XP']);
  assert.deepEqual(clears.map(p=>p.removed),[0,3,6,9,0,3]);
  assert.deepEqual(comboResult.phases.filter(p=>p.phase==='fall').map(p=>p.combo),['4','6']);
  assert.equal(comboResult.sounds.length,6);
  assert.ok(comboResult.sounds.every((rate,index)=>index===0||rate>comboResult.sounds[index-1]));
  await writeFile(output+'/combo-sequence.json',JSON.stringify(comboResult,null,2));
  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
  await writeFile(output+'/offline-audio.json',JSON.stringify({...state,backgroundSeconds:10,backgroundPaused:true,touchCombo:2,restarts,networkRequests:network,errors},null,2));
  await isolated.close();
  console.log('PASS: three repeats of both music tracks, sample-level loop checks, offline portable audio',state);
}finally{await browser.close();await server.close();}
