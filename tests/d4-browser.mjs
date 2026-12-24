import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

const out='evidence/p3-d/d4/';
await mkdir(out,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(!r.ok()) errors.push(r.url())});
  await page.addInitScript(()=>{
    let pending=[],now=0;
    window.requestAnimationFrame=cb=>pending.push(cb);
    window.advance=n=>{while(n--){
      now+=25;
      const next=pending;pending=[];
      for(const cb of next)cb(now);
    }};
  });
  const frames=n=>page.evaluate(n=>advance(n),n);
  const shot=name=>page.screenshot({path:out+name+'.png'});
  await page.goto(server.url);
  await page.getByRole('button',{name:'開始遊戲'}).click();
  await frames(64);
  const grid=page.locator('#orb-grid');
  const cells=()=>grid.getAttribute('data-cells');
  const original=await cells();
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const box=await grid.boundingBox();
  const at=i=>({x:box.x+(i%6+.5)*box.width/6,y:box.y+(Math.floor(i/6)+.5)*box.height/4,id:1});
  await page.evaluate(async()=>{
    for(const name of ['leaf','flame','bolt','water','pop','land','plus','select']){
      const img=new Image();
      img.src='assets/orbs/'+name+'.png';
      await img.decode();
      if(img.width!==256||img.height!==256)throw Error(name);
    }
  });
  await shot('board');
  await touch('touchStart',{x:box.x+2,y:box.y+2,id:1});
  await touch('touchMove',at(4));
  assert.equal(await page.locator('.displaced').count(),4);
  const pause=await page.locator('#pause').boundingBox();
  const second={x:pause.x+10,y:pause.y+10,id:2};
  await touch('touchStart',at(4),second);
  await touch('touchEnd',second);
  assert.equal(await grid.getAttribute('data-phase'),'drag');
  await touch('touchCancel');
  const restored=async()=>{
    assert.equal(await cells(),original);
    assert.equal(await page.locator('.held,.displaced,.following,.origin').count(),0);
    assert.equal(await grid.getAttribute('data-phase'),'idle');
  };
  await restored();
  for(const action of ['blur','rotate']){
    await touch('touchStart',at(11));
    await touch('touchMove',at(16));
    if(action==='blur') await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    else {
      await page.setViewportSize({width:844,height:390});
      await page.waitForFunction(()=>!document.querySelector('.held'),null,{polling:30,timeout:2000});
      await page.setViewportSize({width:390,height:844});
      await frames(2);
    }
    await touch('touchEnd');
    await restored();
  }
  await touch('touchStart',at(11));
  for(const i of [16,15,8,3,9])await touch('touchMove',at(i));
  await frames(24);
  assert.equal(await page.locator('.socket:nth-child(12).origin').count(),1);
  await shot('drag');
  await touch('touchEnd');
  // Freeze only CSS playback to capture the middle of short transitions.
  const sample=async(name,time)=>{
    await grid.evaluate((el,t)=>{
      for(const a of el.getAnimations({subtree:true})){a.pause();a.currentTime=t;}
    },time);
    await shot(name);
  };
  const groups=[];
  let fall=false;
  for(let i=0;i<160;i++){
    const phase=await grid.getAttribute('data-phase');
    if(phase==='idle')break;
    const count=Number(await page.locator('#combo-count').textContent());
    if(phase==='clear'&&groups.at(-1)!==count){
      groups.push(count);
      if(count===1||count===4)await sample('clear-'+count,55);
    }
    if(phase==='fall'&&!fall){await sample('fall',94);fall=true;}
    await frames(1);
  }
  assert.deepEqual(groups,[1,2,3,4,5,6]);
  assert.ok(fall);
  const result=await page.locator('#orb-feedback').textContent();
  console.log(result,await cells());
  assert.match(result,/6 COMBO.*25\.35 XP/);
  assert.equal(await cells(),'012213201322320233013231');
  assert.deepEqual(errors,[]);
  console.log('PASS D4 sprites, transparent edge, skipped cells, multitouch, cancellation, six groups');
}finally{await browser.close();await server.close();}
