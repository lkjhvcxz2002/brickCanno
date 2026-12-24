import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

// Measure real RAF intervals without the deterministic clock used for screenshot tests.
const out='evidence/p3-d/d5/';
await mkdir(out,{recursive:true});
const server=await serveGame(0),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window);
    window.intervals=[];
    window.work=[];
    let previous;
    window.requestAnimationFrame=cb=>raf(time=>{
      if(previous!==undefined&&time>previous)intervals.push(time-previous);
      previous=time;
      const start=performance.now();
      cb(time);
      work.push(performance.now()-start);
    });
  });
  await page.goto(server.url);
  await page.getByRole('button',{name:'選擇駕駛員'}).click();
  await page.locator('.roster button').filter({hasText:'R11'}).click();
  await page.getByRole('button',{name:'確認出擊'}).click();
  await page.waitForTimeout(1000);
  const cdp=await page.context().newCDPSession(page);
  const r=await page.locator('#orb-grid').boundingBox();
  await page.evaluate(()=>{intervals.length=work.length=0});
  for(const i of [4,9,16,15]){
    const x=r.x+(i%6+.5)*r.width/6,y=r.y+(Math.floor(i/6)+.5)*r.height/4;
    await cdp.send('Input.dispatchTouchEvent',{type:i===4?'touchStart':'touchMove',touchPoints:[{x,y}]});
    await page.waitForTimeout(125);
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(7000);
  const sample=await page.evaluate(()=>{
    const p95=a=>a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
    return {frames:intervals.length,fps:1000*intervals.length/intervals.reduce((a,b)=>a+b,0),
      intervalP95:p95(intervals),workP95:p95(work),over100:intervals.filter(v=>v>100).length,
      event:document.querySelector('#pilot-hud').dataset.event,xp:document.querySelector('#xp').value,
      kills:Number(document.querySelector('#kills').textContent.split(' ')[1]),
      level:Number(document.querySelector('#level').textContent.split('.')[1])};
  });
  assert.equal(sample.event,'1');
  // The first straight and cascade give 8 XP. Other kills depend on frame timing.
  assert.equal(sample.level,2);
  assert.equal(sample.xp,8+sample.kills-9);
  console.log(sample);
  await writeFile(out+'performance.json',JSON.stringify({browser:browser.version(),pilot:'R11',seed:42,dpr:2,...sample},null,2));
}finally{await browser.close();await server.close()}
