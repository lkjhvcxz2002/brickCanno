import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveGame } from '../tools/serve.mjs';
import { makeMatch } from './orb-play.mjs';

const evidence = fileURLToPath(new URL('../evidence/browser-smoke/', import.meta.url));
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let server;
try{
 if (!process.env.P1_URL) server = await serveGame(0);
 const page=await browser.newPage({viewport:{width:1000,height:900}});
 const errors=[];
 page.on('dialog',dialog=>dialog.accept());
 async function click(locator){const box=await locator.boundingBox();assert.ok(box);await page.mouse.click(box.x+box.width/2,box.y+box.height/2);}
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
   // Drive the application's real requestAnimationFrame loop with controlled timestamps.
   let pending=new Map(),next=1,now=0;
   window.requestAnimationFrame=cb=>{const id=next++;pending.set(id,cb);return id;};
   window.cancelAnimationFrame=id=>pending.delete(id);
   window.testFrames=(count,ms=100)=>{
     for(let i=0;i<count;i++){now+=ms;const active=[...pending.values()];pending.clear();for(const cb of active)cb(now);}
     return pending.size;
   };
   window.testFrameCount=()=>pending.size;
 });
 await page.goto(process.env.P1_URL || server.url);
 await page.getByRole('button',{name:'開始遊戲'}).waitFor({timeout:5000});
 await click(page.getByRole('button',{name:'開始遊戲'}));
 await page.keyboard.down(' ');
 assert.equal(await page.evaluate(()=>testFrames(100)),1);
 const cards=page.locator('.card');
 assert.equal(await cards.count(),0);
 await makeMatch(page,[2,3]);
 if(!await cards.count())await makeMatch(page,[1,7]);
 assert.equal(await cards.count(),5);
 const offerText=await cards.allTextContents();
 assert.deepEqual(await page.locator('[data-card-id]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-card-id'))),['bounce','pierce','count','damage','haste']);
 assert.match(offerText.join('\n'),/反彈/);
 assert.match(offerText.join('\n'),/0 次→1 次 \/ 720→792 \/ 6 秒→7 秒/);
 assert.match(offerText.join('\n'),/1 顆→2 顆 \/ 單發 7 \/ 整輪 7→14/);
 assert.match(offerText.join('\n'),/7 → 10\.5/);
 assert.doesNotMatch(offerText.join('\n'),/高速彈|長效砲彈|暴擊傷害|暴擊率/);
 await page.screenshot({timeout:5000,path:join(evidence,'choosing.png')});
 await click(page.locator('[data-card-id=bounce]'));
 assert.match(await page.locator('#stats').textContent(),/反彈 1/);
 assert.match(await page.locator('#stats').textContent(),/壽命 7 秒/);
 const pause=page.getByRole('button',{name:'暫停',exact:true});
 assert.ok(await pause.isVisible());
 await click(pause);const paused=await page.locator('#status').innerText();
 assert.equal(await page.getByRole('heading',{name:'遊戲暫停'}).count(),1);
 await page.evaluate(()=>testFrames(100));
 assert.equal(await page.locator('#status').innerText(),paused);
 await click(page.getByRole('button',{name:'繼續遊戲'}));
 assert.equal(await page.evaluate(()=>testFrames(1)),1);
 await page.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));
   Object.defineProperty(document,'hidden',{configurable:true,value:false});
   document.dispatchEvent(new Event('visibilitychange'));
 });
 assert.equal(await page.getByRole('heading',{name:'遊戲暫停'}).count(),1);
 await click(page.getByRole('button',{name:'繼續遊戲'}));
 await page.keyboard.down(' ');
 // Select damage only after the initial bounce, so an ordinary real game eventually ends.
 let picks=1,settled=false,loops=0;
 for(;loops<2000;loops++){
   if(await page.getByRole('heading',{name:'遊戲結束'}).count()){settled=true;break;}
   if(await cards.count()){
     const damage=page.locator('[data-card-id=damage]');
     await (await damage.count()?damage:cards.first()).evaluate(b=>b.click());picks++;
   }
   assert.equal(await page.evaluate(()=>testFrames(10)),1);
 }
 assert.ok(settled,'complete game reached natural death');
 const result=await page.locator('.result').innerText();
 assert.match(result,/二次命中率/);
 assert.match(result,/擊破經驗\s*\d+ XP/);
 assert.match(result,/\d+%/);
 await page.screenshot({timeout:5000,path:join(evidence,'over.png')});
 await mkdir('evidence/p3',{recursive:true});
 await page.setViewportSize({width:1366,height:768});
 await page.screenshot({path:'evidence/p3/result-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'evidence/p3/result-mobile.png'});
 await page.setViewportSize({width:1000,height:900});
 await click(page.getByRole('button',{name:'再來一局'}));
 await page.keyboard.down(' ');
 assert.match(await page.locator('#stats').textContent(),/反彈 0/);
 assert.equal(await page.locator('#level').textContent(),'Lv.1');
 assert.equal(await page.locator('#time').textContent(),'00:00');
 await page.evaluate(()=>testFrames(110));
 await makeMatch(page,[2,3]);
 if(!await cards.count())await makeMatch(page,[1,7]);
 assert.equal(await cards.count(),5);
 assert.equal(await page.getByRole('button',{name:/重抽/}).count(),0);
 await click(page.locator('[data-card-id=bounce]'));
 for(let i=0;i<12 && !(await cards.count());i++)await makeMatch(page);
 assert.equal(await cards.count(),5);
 for(const remaining of [3,2,1]){
   await click(page.getByRole('button',{name:'重抽（剩餘 '+remaining+' 次）'}));
   assert.equal(await cards.count(),5);
   await page.evaluate(()=>testFrames(3));
 }
 assert.ok(await page.getByRole('button',{name:'重抽（剩餘 0 次）'}).isDisabled());
 await cards.first().evaluate(b=>b.click());
 for(let i=0;i<10 && await cards.count();i++){
   await page.evaluate(()=>testFrames(3));
   await cards.first().evaluate(b=>b.click());
 }
 for(let i=0;i<10;i++){
   await click(page.getByRole('button',{name:'暫停',exact:true}));
   await click(page.getByRole('button',{name:'重新開始'}));
   await page.keyboard.down(' ');
   assert.equal(await page.evaluate(()=>testFrameCount()),1);
 }
 await page.evaluate(()=>testFrames(5));
 await page.screenshot({timeout:5000,path:join(evidence,'running.png')});
 assert.deepEqual(errors,[]);
 console.log('Browser PASS: start, 5 cards, bounce, pause/resume, visibility, natural game over, restart x10, one RAF; upgrades='+picks+', loops='+loops);
 console.log(result);
 console.log('Chromium',browser.version(),'| screenshots:',evidence);
}finally{await Promise.all([browser.close(),server?.close()]);}
