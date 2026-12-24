import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {names,sample} from '../dist/audio/sounds.mjs';
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const output='evidence/p3.6';
await mkdir(output,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const Original=window.AudioContext;
    window.contexts=[];
    window.AudioContext=class extends Original{constructor(...args){super(...args);window.contexts.push(this);}};
  });
  await page.goto(server.url);
  await page.getByRole('button',{name:'全部靜音 關'}).click();
  await page.waitForFunction(()=>contexts.length===1&&contexts[0].state==='running');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('brick-cannon.audio.v1')).muted),true);
  await page.getByRole('button',{name:'全部靜音 開'}).click();
  await page.getByRole('button',{name:'音效音量降低'}).click();
  await page.getByRole('button',{name:'開始遊戲'}).click();
  await page.getByRole('button',{name:'暫停',exact:true}).click();
  assert.equal(await page.getByRole('slider',{name:'音效音量'}).inputValue(),'65');
  await page.screenshot({path:output+'/pause-settings.png'});
  await page.reload();
  assert.equal(await page.getByRole('slider',{name:'音效音量'}).inputValue(),'65');
  await page.getByRole('button',{name:'音效音量提高'}).click();
  const mix=await page.evaluate(async()=>{
    const {createAudio}=await import('/audio/mixer.mjs');
    const audio=createAudio(null);await audio.unlock();
    for(let i=0;i<100;i++)audio.play('hit');
    const crowded=audio.metrics;
    audio.clearBattle();
    const stopped=audio.metrics;
    await audio.context.close();
    return {crowded,stopped};
  });
  assert.equal(mix.crowded.played,1);assert.equal(mix.crowded.dropped,99);
  assert.equal(mix.stopped.active,0);
  const result=await page.evaluate(async()=>{
    const {sample}=await import('/audio/sounds.mjs'),context=new OfflineAudioContext(1,22050*17,22050);
    const sequence=['hit','hit','kill','armor','armor','kill','shield','shield','shieldBreak','hit','blast','burn','lightning','frost','split','nova','plasma','fission'];
    for(let i=0;i<sequence.length;i++){
      const source=context.createBufferSource();source.buffer=sample(context,sequence[i]);source.connect(context.destination);source.start(i*.85);
    }
    const buffer=await context.startRendering(),samples=buffer.getChannelData(0);
    let peak=0;for(const s of samples)peak=Math.max(peak,Math.abs(s));
    const wav=new ArrayBuffer(44+samples.length*2),v=new DataView(wav);
    const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
    str(0,'RIFF');v.setUint32(4,wav.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);
    v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,22050,true);v.setUint32(28,44100,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples.length*2,true);
    for(let i=0;i<samples.length;i++)v.setInt16(44+2*i,Math.round(samples[i]*32767),true);
    return {peak,wav:Array.from(new Uint8Array(wav)),sequence};
  });
  assert.ok(result.peak>0&&result.peak<.9);
  await writeFile(output+'/dry-cues.wav',Buffer.from(result.wav));
  await mkdir(output+'/cues',{recursive:true});
  // Use the same 22.05 kHz mono PCM format as the offline sequence.
  const context={sampleRate:22050,createBuffer(_channels,length){
    const samples=new Float32Array(length);
    return {getChannelData:()=>samples};
  }};
  for(const name of names){
    const samples=sample(context,name).getChannelData(0);
    const clip=Buffer.alloc(44+2*samples.length);
    Buffer.from(result.wav.slice(0,44)).copy(clip);
    clip.writeUInt32LE(clip.length-8,4);
    clip.writeUInt32LE(clip.length-44,40);
    samples.forEach((value,index)=>clip.writeInt16LE(Math.round(value*32767),44+index*2));
    await writeFile(output+'/cues/'+name+'.wav',clip);
  }
  await writeFile(output+'/dry-cues.json',JSON.stringify({peak:result.peak,sequence:result.sequence},null,2));
  await writeFile(output+'/mix-check.json',JSON.stringify(mix,null,2));
  assert.deepEqual(errors,[]);
  console.log('Audio browser PASS: unlock, settings, reload, offline rendering; peak',result.peak);
}finally{await browser.close();await server.close();}
