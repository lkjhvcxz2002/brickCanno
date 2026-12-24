import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='evidence/p3-d/d3';
await mkdir(out,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    let cb,now=0;
    window.requestAnimationFrame=f=>{cb=f;return 1;};
    window.advance=n=>{for(let i=0;i<n;i++)cb(now+=1000/60);};
  });
  await page.goto(server.url);
  await page.getByRole('button',{name:'開始遊戲'}).click();
  await page.evaluate(()=>advance(90));
  await page.screenshot({path:out+'/live.png'});
  await page.getByRole('button',{name:'暫停',exact:true}).click();
  await page.getByRole('button',{name:'動態星海：開'}).click();
  await page.getByRole('button',{name:'繼續遊戲'}).click();
  await page.screenshot({path:out+'/off.png'});
  await page.getByRole('button',{name:'暫停',exact:true}).click();
  await page.getByRole('button',{name:'動態星海：關'}).click();
  await page.getByRole('button',{name:'繼續遊戲'}).click();
  await page.evaluate(async()=>{
    const {createSky}=await import('/ui/sky.mjs');
    const {draw}=await import('/ui/render.mjs');
    const {createRun,getView}=await import('/game/engine.mjs');
    const sky=createSky(),run=createRun({seed:42});
    const canvas=document.querySelector('#field'),c=canvas.getContext('2d');
    const scale=canvas.getBoundingClientRect().width/720;
    let now=0;
    window.fixture=(counts,frames,background=false,options={})=>{
      for(let n=0;n<frames;n++)sky.update(now+=1000/60,counts,options);
      if(background){
        c.fillStyle='#060812';c.fillRect(0,0,720,960);sky.draw(c,scale,options.reduced);
      }else draw(c,getView(run),{sky,skyReduced:options.reduced});
      return sky.snapshot();
    };
  });
  const records=[];
  const sequence=[
    ['low',{shots:8,blasts:0,arcs:0},60],
    ['mid',{shots:32,blasts:2,arcs:4},240],
    ['high',{shots:4,blasts:12,arcs:0},120],
    ['recover-085',{shots:8,blasts:0,arcs:0},51],
    ['recover-255',{shots:8,blasts:0,arcs:0},102],
    ['recovered',{shots:8,blasts:0,arcs:0},240]
  ];
  for(const [name,counts,frames] of sequence){
    const snapshot=await page.evaluate(({counts,frames})=>fixture(counts,frames),{counts,frames});
    records.push({name,...snapshot.frame});
    await page.screenshot({path:out+'/'+name+'.png'});
    await page.evaluate(counts=>fixture(counts,1,true,{paused:true}),counts);
    await page.locator('#field').screenshot({path:out+'/'+name+'-sky.png'});
  }
  assert.ok(records[0].load===0&&Math.abs(records[1].load-.5)<.01&&records[2].load>.999);
  assert.ok(Math.abs(records[3].load-.37)<.02&&records[4].load<.06&&records[5].load<.001);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/sequence.json',JSON.stringify({browser:browser.version(),records,errors},null,2));
  console.log('D3 browser PASS',records);
}finally{await browser.close();await server.close();}
