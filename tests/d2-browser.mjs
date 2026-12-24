import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';

const out='evidence/p3-d/d2';
await mkdir(out,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    let cb;
    window.requestAnimationFrame=f=>{cb=f;return 1;};
    window.advance=()=>{for(let i=0;i<36;i++)cb(i*50);};
  });
  await page.goto(server.url);
  await page.getByRole('button',{name:'開始遊戲'}).click();
  const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
  await shot('initial');
  await page.evaluate(()=>advance());
  await shot('normal');
  // Isolated fixture uses production simulation, HUD and renderer. Never attach state to the live game.
  const report=await page.evaluate(async()=>{
    const {createRun,getView,step}=await import('/game/engine.mjs');
    const {derive}=await import('/game/upgrades.mjs');
    const {draw}=await import('/ui/render.mjs');
    const {syncUI}=await import('/ui/panels.mjs');
    const {createVfx}=await import('/ui/vfx.mjs');
    const ctx=document.querySelector('#field').getContext('2d');
    function setup(){
      const run=createRun({seed:42,runId:'d2'});
      Object.assign(run.ranks,{turret:2,count:5,haste:6,bounce:3,blast:2,lightning:2});
      run.slots=['turret','blast','lightning'];run.stats=derive(run);
      run.bricks.forEach((b,i)=>{
        const row=Math.floor(i/9);
        b.maxHp=b.hp=[73,219,540,64][row];
        b.y=55+row*83+Math.sin(i)*7;
        if(row===1)b.kind=['gold','normal','armor','enhanced','shield','normal','regen','bomb','normal'][i%9];
        if(b.kind==='shield')b.shield=3;
        if(row===2)b.hp=[99,185,440,268,322,54,451,321,87][i%9];
      });
      run.bricks[1].status.frozenUntil=500;
      run.bricks[5].status.frost={rank:1,stacks:1,until:500};
      run.bricks[29].y=391;
      run.bricks[33].y=426;
      return run;
    }
    const run=setup(),control=setup(),fx=createVfx();
    function paint(reduced=false){
      const v=getView(run);
      draw(ctx,v,{vfx:fx,reduced});
      syncUI(v,()=>{});
    }
    function simulate(n){
      for(let i=0;i<n;i++){
        step(run);step(control);
        if(run.events.length)fx.capture(getView(run),false);
        if(i%6===0)paint();
      }
      paint();
      if(JSON.stringify(run)!==JSON.stringify(control))throw Error('Rendering changed state');
    }
    simulate(122);
    window.fixture=(name)=>{
      if(name==='impact'){
        for(let i=0;i<160;i++){
          simulate(1);
          if(run.events.some(e=>e.type==='explosion'))break;
        }
      }
      if(name==='reduced')paint(true);
      if(name==='threat'){
        run.bricks[0].y=843.9;run.bricks[1].y=774;
        run.bricks[3].hp=12345;run.bricks[3].maxHp=18000;
        run.bricks[7].status.burn={remaining:2,nextTick:run.tick+120};
        paint();
      }
      if(name==='over'){
        run.bricks[0].y=844;
        step(run);paint();
      }
      return {tick:run.tick,phase:run.phase,events:run.events.map(e=>e.type),xp:run.xp,kills:run.metrics.kills,shots:run.shots.length};
    };
    return {turrets:run.turrets.length,tick:run.tick,shots:run.shots.length,aux:run.shots.filter(s=>s.kind==='turret').length};
  });
  assert.equal(report.turrets,2);assert.equal(report.aux,2);
  await shot('three');
  for(const name of ['impact','reduced','threat','over']){
    const data=await page.evaluate(name=>fixture(name),name);
    if(name==='impact')assert.ok(data.events.includes('explosion'));
    assert.equal(data.phase,name==='over'?'over':'running');
    assert.equal(data.xp,data.kills);
    report[name]=data;
    await shot(name);
  }
  assert.deepEqual(errors,[]);
  await writeFile(out+'/report.json',JSON.stringify({...report,browser:browser.version(),errors},null,2));
  console.log('PASS D2',report.tick,report.shots,report.impact.tick,report.over.phase);
}finally{await browser.close();await server.close();}
