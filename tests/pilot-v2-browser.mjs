import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {animation} from './animation.mjs';
import {writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='evidence/pilots-v2/';
const paths={
 R01:[[6,7,1,0,1,7,8,1,8,14,7,0],[16,15,16,15,9,4,11],[11,4]],
 R06:[[16,15,16,15,9,4,11],[7,13,14,19,18,13,20],[6,0,7,6,0,6,13,8,9,3,4,10]],
 R25:[[6,7,1,0,1,7,8,1],[19,20,13,6,7,8,14,21,20,19,14,9],[0,6,13,20]]
};
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const results=[];
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const source=await readFile('dist/main.mjs','utf8');
 await page.route('**/main.mjs',r=>r.fulfill({contentType:'text/javascript',body:source+
  '\nwindow.recording={get run(){return run},send,refresh,setSpeed};'}));
 await page.addInitScript(()=>{
   let pending=[],now=0;
   window.requestAnimationFrame=cb=>pending.push(cb);
   window.advance=n=>{
     const r=recording.run;
     for(let i=0;i<n;i++){
       if(r.phase==='choosing'){
         const id=r.offers.find(o=>o.id==='damage')?.id??r.offers[0].id;
         recording.send({type:'pick',id,offerId:r.offerId});
       }
       now+=1000/60;
       const start=performance.now();
       const callbacks=pending;pending=[];
       for(const cb of callbacks)cb(now);
       window.times.push(performance.now()-start);
       if(window.keep&&i%6===0){
         const field=document.querySelector('#field');
         const c=new OffscreenCanvas(field.width,field.height);
         c.getContext('2d',{alpha:false}).drawImage(field,0,0);
         window.frames.push(c);
       }
     }
   };
 });
 const advance=n=>page.evaluate(n=>window.advance(n),n);
 const shot=async label=>page.screenshot({path:out+label+'.png'});
 const drag=async path=>{
   const box=await page.locator('#orb-grid').boundingBox();
   for(const [i,k] of path.entries()){
     await page.mouse.move(box.x+(k%6+.5)*box.width/6,box.y+(Math.floor(k/6)+.5)*box.height/4);
     if(!i)await page.mouse.down();
   }
   await page.mouse.up();
 };
 for(const id of Object.keys(paths)){
  for(const speed of [1,3]){
   const label=id+'-'+speed+'x';
   await page.goto(server.url);
   await page.getByRole('button',{name:'選擇駕駛員'}).click();
   await page.locator('.roster button').filter({hasText:id}).click();
   await page.getByRole('button',{name:'確認出擊'}).click();
   await page.evaluate(speed=>{
     window.times=[];window.frames=[];window.keep=true;
     recording.setSpeed(speed);
     advance(1);
   },speed);
   for(const [i,path] of paths[id].entries()){
     await drag(path);
     await advance(Math.ceil((i===2?1.9:2.3)*60/speed));
     const info=await page.evaluate(()=>{
       const {board,pilot,tick}=recording.run;
       return {hand:board.moves,progress:pilot.progress,combo:board.combo,tick,end:pilot.end};
     });
     console.log(label,info);
     assert.equal(info.hand,i+1);
     assert.equal(info.progress,id==='R06'?(i+1)*2:id==='R25'?i+2:i+1);
     if(speed===1&&i<2)await shot(id+'-stage'+(i+1));
   }
   await advance(Math.ceil(2*60/speed));
   await shot(label+'-burst');
   if(speed===1){
     await page.evaluate(()=>{window.keep=false});
     for(const [width,height] of [[320,568],[390,844],[768,1024],[1366,768]]){
       await page.setViewportSize({width,height});
       await page.evaluate(()=>{
         const r=recording.run;
         const old=r.phase;
         r.phase='paused';
         recording.refresh();
         r.phase=old;
         recording.refresh();
       });
       const fits=await page.evaluate(()=>{
         const bounds=sel=>document.querySelector(sel).getBoundingClientRect();
         const tray=bounds('#orb-grid'),label=bounds('#pilot-hud b'),hud=bounds('#pilot-hud');
         return tray.bottom<=innerHeight+1&&tray.right<=innerWidth+1&&label.left>=hud.left-1&&
           label.right<=hud.right+1&&document.documentElement.scrollWidth<=innerWidth;
       });
       assert.ok(fits,id+' '+width+'×'+height);
       await shot(id+'-'+width);
     }
     await page.setViewportSize({width:390,height:844});
     await page.evaluate(()=>{
       recording.send({type:'toggleReduced'});
       recording.refresh();
     });
     await shot(id+'-reduced');
     await page.evaluate(()=>{
       recording.send({type:'toggleReduced'});
       window.keep=true;
     });
   }
   // Controlled empty field to observe how the real weapons behave between waves.
   await page.evaluate(()=>{
     const r=recording.run;
     r.bricks=[];r.controls.spawn=false;
   });
   await advance(Math.ceil(1.2*60/speed));
   await shot(label+'-empty');
   const end=await page.evaluate(()=>recording.run.pilot.end-recording.run.tick);
   await advance(Math.ceil((end+36)/(speed*2)));
   const data=await page.evaluate(async()=>{
     window.keep=false;
     const times=window.times.sort((a,b)=>a-b);
     const chunks=[];
     for(const c of window.frames){
       const blob=await c.convertToBlob({type:'image/webp',quality:.9});
       const bytes=new Uint8Array(await blob.arrayBuffer());
       chunks.push(btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')));
     }
     return {chunks,median:times[Math.floor(times.length*.5)],p95:times[Math.floor(times.length*.95)],max:times.at(-1)};
   });
   const {chunks,...timing}=data;
   results.push({id,speed,...timing,frames:chunks.length});
   const webp=animation(chunks.map(b=>Buffer.from(b,'base64')),100);
   await writeFile(out+label+'.webp',webp);
   const count=await page.evaluate(async data=>{
     const decoder=new ImageDecoder({type:'image/webp',data:Uint8Array.from(atob(data),x=>x.charCodeAt(0))});
     await decoder.tracks.ready;
     const total=decoder.tracks.selectedTrack.frameCount;
     (await decoder.decode({frameIndex:total-1})).image.close();
     decoder.close();
     return total;
   },webp.toString('base64'));
   assert.equal(count,chunks.length);
   await writeFile(out+'timing.json',JSON.stringify(results,null,2));
  }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS',results);
}finally{await browser.close();await server.close()}
