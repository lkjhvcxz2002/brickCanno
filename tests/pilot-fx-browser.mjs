import {animation} from './animation.mjs';
import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const out='evidence/pilots-v2/',before=process.argv.includes('--baseline');
await mkdir(out,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const source=await readFile(new URL('../dist/main.mjs',import.meta.url),'utf8');
  await page.route('**/main.mjs',route=>route.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.fxTest={start:(id,speed,finish)=>{setSpeed(speed);const r=createRun({seed:42,pilotId:id,profile});if(id==="R11")r.nextXp=100;if(finish){r.pilot.progress=4;r.pilot.streak=2};begin(r)},get run(){return run},send};'}));
  await page.addInitScript(()=>{
    let pending=[],now=0;
    window.requestAnimationFrame=cb=>pending.push(cb);
    window.advance=n=>{while(n--){
      now+=25;
      const next=pending;pending=[];
      for(const cb of next)cb(now);
    }};
  });
  const errors=[],trace=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(server.url);
  const frames=n=>page.evaluate(n=>advance(n),n);
  const send=type=>page.evaluate(type=>fxTest.send({type}),type);
  // Sample only the open battlefield, excluding the HUD, fleet and skill labels.
  const pixels=id=>page.locator('#field').evaluate((c,id)=>{
    const beam=id==='R11',w=c.width,h=c.height;
    const data=c.getContext('2d').getImageData(w*(beam ? .67 : .45),h*.35,w*(beam ? .21 : .2),h*.45).data;
    let count=0;
    for(let i=0;i<data.length;i+=4){
      const r=data[i],g=data[i+1],b=data[i+2];
      if(beam?b>155&&b>r+35:id==='R01'?r>200&&b<100:
        id==='R06'?g>185&&b>150&&r<120:r>200&&g>160&&b<110)count++;
    }
    return count;
  },id);
  const shot=name=>page.screenshot({path:out+(before?'before-':'')+name+'.png'});
  const start=async(id,speed,finish=false)=>page.evaluate(args=>{fxTest.start(...args);advance(1+60/args[1])},[id,speed,finish]);
  const drag=async path=>{
    const r=await page.locator('#orb-grid').boundingBox();
    for(const [i,k] of path.entries()){
      await page.mouse.move(r.x+(k%6+.5)*r.width/6,r.y+(Math.floor(k/6)+.5)*r.height/4);
      if(!i)await page.mouse.down();
    }
    await page.mouse.up();
  };
  const capture=async()=>trace.push(await page.evaluate(()=>{
    const {tick,phase,pilot,bricks,board,xp,metrics,shots,offers}=fxTest.run;
    return {tick,phase,pilot,board,xp,metrics,shots:shots.map(s=>[s.id,s.pilotId,s.x,s.y,s.radius,s.damage]),
      hp:bricks.map(b=>[b.id,b.hp]),cards:offers.map(c=>c.id)};
  }));
  const moves=[['R01',[4,11]],['R06',[4,11,16,9]],['R11',[4,9,16,15]]];
  for(const [id,path] of moves){
    for(const speed of [1,3]){
      await start(id,speed);
      await drag(path);
      await frames(12);
      assert.equal(await page.evaluate(()=>fxTest.run.pilot.serial),1);
      await capture();
      await shot(id+'-'+speed+'x');
      if(!before&&speed===1&&id!=='R11')assert.ok(await pixels(id)>20,id+' distinct projectile');
      await frames(16);
      await capture();
      if(id==='R11')await shot(id+'-'+speed+'x-tail');
      if(!before&&id==='R11')assert.ok(await pixels(id)>1200,'beam still visible at 700ms');
      await frames(10);
      if(id!=='R11'&&speed===1)await shot(id+'-hit');
      await frames(14);
      await capture();
      if(!before&&id==='R11')assert.ok(await pixels(id)<100,'beam fades out');
    }
  }
  await start('R06',1,true);
  await drag([4,11,16,9]);await frames(18);
  await capture();await shot('R06-finisher');
  assert.equal(trace.at(-1).pilot.rounds,3);
  if(!before)assert.ok(await pixels('gold')>60,'finisher is gold');
  if(process.argv.includes('--replay')){
    for(const [index,[id,path]] of moves.entries()){
      const speed=id==='R11'?3:1;
      await start(id,speed,id==='R06');
      await drag(path);
      await page.evaluate(({index,id,speed})=>{
        const field=document.querySelector('#field'),{width:w,height:h}=field;
        window.replay??=[];
        for(let i=0;i<30;i++){
          advance(i?2:1);
          const frame=replay[i]??=new OffscreenCanvas((w+8)*3,h+36);
          const ctx=frame.getContext('2d',{alpha:false}),x=index*(w+8);
          ctx.fillStyle='#100c21';ctx.fillRect(x,0,w+8,h+36);
          ctx.font='bold 16px system-ui';ctx.fillStyle='#fff4dc';
          ctx.textAlign='center';ctx.fillText(id+'   /   '+speed+'×',x+w/2+4,24);
          ctx.drawImage(field,x+4,32);
        }
      },{index,id,speed});
    }
    const frames=await page.evaluate(async()=>{
      const chunks=[];
      for(const canvas of replay){
        const blob=await canvas.convertToBlob({type:'image/webp',quality:.94});
        const bytes=new Uint8Array(await blob.arrayBuffer());
        chunks.push(btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')));
      }
      return chunks;
    });
    const replay=animation(frames.map(f=>Buffer.from(f,'base64')));
    await writeFile(out+'replay.webp',replay);
    const count=await page.evaluate(async str=>{
      const data=Uint8Array.from(atob(str),ch=>ch.charCodeAt(0));
      const decoder=new ImageDecoder({type:'image/webp',data});
      await decoder.tracks.ready;
      const n=decoder.tracks.selectedTrack.frameCount;
      for(let i=0;i<n;i++)(await decoder.decode({frameIndex:i})).image.close();
      decoder.close();
      return n;
    },replay.toString('base64'));
    assert.equal(count,30);
  }
  if(before)await writeFile(out+'baseline.json',JSON.stringify(trace));
  else {
    const expected=JSON.parse(await readFile('evidence/pilots/fx/baseline.json','utf8'));
    for(const state of expected){
      state.metrics.killXp=state.metrics.kills;
      state.xp+=state.metrics.killXp;
    }
    const unchanged=rows=>rows.filter(s=>s.pilot.id==='R11');
    assert.deepEqual(JSON.parse(JSON.stringify(unchanged(trace))),unchanged(expected));
    assert.equal(trace[0].pilot.pods.length,2);
    assert.equal(trace[6].pilot.progress,2);
    assert.equal(trace.at(-1).pilot.perfect,true);
    await start('R11',3);
    assert.ok(await pixels('R11')<100,'new game clears effects');
    await drag([4,9,16,15]);await frames(12);
    await send('pause');await frames(60);
    assert.ok(await pixels('R11')>1200,'animation frozen on pause');
    await send('resume');await frames(36);
    assert.ok(await pixels('R11')<100,'resume lets beam finish');
    await send('toggleReduced');
    assert.ok(await pixels('R11')<100,'no replay after changing effects');
    await start('R11',1);await drag([4,9,16,15]);await frames(12);
    assert.ok(await pixels('R11')>600,'reduced mode shows target lane');
    await shot('R11-reduced');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',trace.length,'snapshots',browser.version());
}finally{await browser.close();await server.close()}
