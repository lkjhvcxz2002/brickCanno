import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const out='evidence/p3-d/';
await mkdir(out,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype;
    // Read the actual canvas draw calls without changing the world or its RNG.
    for(const name of ['clearRect','fillText','fillRect','lineTo']){
      const original=proto[name];
      proto[name]=function(...args){
        if(this.canvas.id==='field'){
          if(name==='clearRect')window.projection={hp:[]};
          if(name==='fillText' && /^\d+$/.test(args[0]))projection.hp.push(args.slice(1));
          if(name==='lineTo' && args[0]===720 && args[1]===880)projection.red=true;
          if(name==='fillRect' && args.join(',')==='30,-8,2,16'){
            const p=this.getTransform().transformPoint({x:32,y:0});
            projection.muzzle=[720*p.x/this.canvas.width,960*p.y/this.canvas.height];
          }
        }
        return original.apply(this,args);
      };
    }
    let pending=[],now=0;
    window.requestAnimationFrame=cb=>pending.push(cb);
    window.framesFor=n=>{while(n--){
      now+=50;
      const next=pending;pending=[];
      for(const cb of next)cb(now);
      if(pending.length!==1)throw Error('Unexpected RAF count '+pending.length);
    }};
  });
  const frames=n=>page.evaluate(n=>framesFor(n),n);
  const shot=name=>page.screenshot({path:out+name+'.png'});
  const start=async()=>{
    await page.goto(server.url);
    await page.getByRole('button',{name:'開始遊戲'}).click();
    await frames(32);
  };
  const grid=page.locator('#orb-grid');
  const drag=async path=>{
    const r=await grid.boundingBox();
    for(const [i,k] of path.entries()){
      await page.mouse.move(r.x+(k%6+.5)*r.width/6,r.y+(Math.floor(k/6)+.5)*r.height/4);
      if(!i)await page.mouse.down();
    }
    await page.mouse.up();
  };
  await start();
  const baseline=process.argv.includes('--baseline');
  await shot(baseline?'before':'after');
  const trace=[];
  for(const path of [[7,13]]){
    await drag(path);
    await frames(36);
    trace.push(await page.evaluate(()=>({
      cells:document.querySelector('#orb-grid').dataset.cells,
      hud:['level','time','xp-label','kills','orb-feedback'].map(id=>document.getElementById(id).textContent),
      offers:[...document.querySelectorAll('.card')].map(el=>el.innerText.replace(/\s+/g,''))
    })));
  }
  console.log(trace);
  assert.equal(trace[0].offers.length,5);
  if(baseline)await writeFile(out+'baseline.json',JSON.stringify(trace,null,2));
  else {
    const [first,upgrade]=JSON.parse(await readFile(out+'baseline.json'));
    // The first kill and 8 orb XP now unlock the same offer one move earlier.
    first.hud[0]='Lv.2';
    first.hud[1]='00:02';
    first.hud[2]='0 / 15 XP';
    first.offers=upgrade.offers;
    assert.deepEqual(trace,[first]);
  }
  if(!baseline){
    await shot('upgrade');
    await start();
    await drag([2,3]);await frames(36);
    const cells=await grid.getAttribute('data-cells');
    const matrix=[];
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
    for(const [width,height] of [[320,568],[360,640],[390,693],[390,844],[412,915],[768,1024],[844,390],[1366,768]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>document.querySelector('#viewport').clientWidth===innerWidth,null,{polling:20});
      await frames(1);
      const data=await page.evaluate(()=>{
        const rect=s=>{
          const {x,y,width:w,height:h}=document.querySelector(s).getBoundingClientRect();
          return {x,y,w,h};
        };
        return {mode:document.querySelector('.app').dataset.cabin,
          field:rect('#field'),tray:rect('#orb-grid'),band:rect('.orb-banner'),
          first:rect('.socket'),last:rect('.socket:last-child'),pause:rect('#pause'),speed:rect('#cycle-speed'),
          scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight]};
      });
      console.log(width,height,data.mode,data.field,data.tray);
      assert.deepEqual(data.scroll,[width,height]);
      for(const r of [data.field,data.tray,data.band,data.first,data.last,data.pause,data.speed]){
        assert.ok(r.x>=-.1&&r.y>=-.1&&r.x+r.w<=width+.1&&r.y+r.h<=height+.1,JSON.stringify(r));
      }
      for(const r of [data.first,data.last,data.speed,data.pause])assert.ok(r.w>=43.98&&r.h>=43.98);
      const f=data.field;
      const draw=await page.evaluate(()=>projection);
      assert.ok(draw.red && draw.hp.length>=9);
      for(const [x,y] of draw.hp.slice(0,9))assert.ok(x>=38&&x<=682&&y>=18&&y<880);
      const [mx,my]=draw.muzzle;
      assert.ok(Math.abs(Math.hypot(mx-360,my-920)-32)*f.w/720<=1.36);
      if(width===1366){
        const stats=await page.locator('.attributes').boundingBox();
        assert.ok(stats && stats.y+stats.height<=data.band.y+.1);
      }
      assert.ok(Math.abs(f.w/f.h-.75)<.001 && f.w>=207);
      assert.ok(f.y>=44 && (f.y+f.h<=data.band.y+.1||f.x+f.w<=data.band.x));
      assert.ok(Math.abs(data.band.y+data.band.h-data.tray.y)<.1);
      assert.equal(await grid.getAttribute('data-cells'),cells);
      await shot(width+'x'+height);
      const {x,y,w,h}=data.tray;
      for(const index of [0,5,18,23]){
        await touch('touchStart',x+(index%6+.5)*w/6,y+(Math.floor(index/6)+.5)*h/4);
        assert.equal(await page.locator('.socket:has(.held)').evaluate(el=>[...el.parentNode.children].indexOf(el)),index);
        await touch('touchCancel');
      }
      assert.equal(await grid.getAttribute('data-cells'),cells);
      matrix.push({width,height,...data,deathY:f.y+880*f.h/960,pivotY:f.y+920*f.h/960});
    }
    await writeFile(out+'matrix.json',JSON.stringify(matrix,null,2));
    await page.setViewportSize({width:320,height:400});
    await page.locator('#size-warning').waitFor();
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('heading',{name:'遊戲暫停'}).waitFor();
    await shot('pause');
    await page.getByRole('button',{name:'繼續遊戲'}).click();
    assert.equal(await grid.getAttribute('data-cells'),cells);
    await page.addStyleTag({content:':root{--safe:36px 6px 24px 6px}'});
    await page.setViewportSize({width:390,height:780});
    await frames(1);
    const safe=await grid.boundingBox();
    assert.ok(safe.x>=6&&safe.y+safe.height<=756.1);
    assert.ok((await page.locator('#field').boundingBox()).y>=80);
    await shot('safe');
    assert.equal(await grid.getAttribute('data-cells'),cells);
    console.log('PASS',browser.version(),'8 layouts, four touch corners, safe insets, pause, fixed trace');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close();}
