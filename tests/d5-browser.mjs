import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {catalog} from '../dist/game/catalog.mjs';

const out='evidence/p3-d/d5/';
await mkdir(out,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const source=await readFile(new URL('../dist/main.mjs',import.meta.url),'utf8');
  // Only the intercepted test response can start a different seed or inspect the run.
  await page.route('**/main.mjs',route=>route.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.fixture={start:(seed,pilotId)=>begin(createRun({seed,pilotId,profile})),get run(){return run},refresh};'}));
  await page.addInitScript(()=>{
    let pending=[],now=0;
    window.requestAnimationFrame=cb=>pending.push(cb);
    window.advance=n=>{while(n--){
      now+=50;const next=pending;pending=[];
      for(const cb of next)cb(now);
    }};
  });
  await page.goto(server.url);
  const frames=n=>page.evaluate(n=>advance(n),n);
  const shot=async name=>{
    await page.evaluate(()=>Promise.all([...document.images].filter(i=>!i.hidden).map(i=>i.decode())));
    await page.screenshot({path:out+name+'.png'});
  };
  const start=async(seed,pilot)=>page.evaluate(([seed,pilot])=>{
    fixture.start(seed,pilot);advance(32);
  },[seed,pilot]);
  const grid=page.locator('#orb-grid'),hud=page.locator('#pilot-hud');
  const drag=async(path,release=true)=>{
    const r=await grid.boundingBox();
    for(const [i,k] of path.entries()){
      await page.mouse.move(r.x+(k%6+.5)*r.width/6,r.y+(Math.floor(k/6)+.5)*r.height/4);
      if(!i)await page.mouse.down();
    }
    if(release)await page.mouse.up();
  };
  const snapshot=()=>page.evaluate(()=>{
    const {board:b,phase,level,xp,nextXp,pilot:p}=fixture.run;
    return {phase,level,xp,nextXp,serial:p?.serial,combo:b.combo,earned:b.earned,
      title:document.querySelector('#orb-title b').textContent,amount:document.querySelector('#orb-feedback').dataset.amount,
      meter:document.querySelector('#xp').value,lit:document.querySelector('#pilot-hud').classList.contains('lit')};
  });
  await page.getByRole('button',{name:'開始遊戲'}).click();
  await frames(80);
  assert.equal((await snapshot()).title,'0');
  assert.equal((await snapshot()).xp,await page.evaluate(()=>fixture.run.metrics.kills));
  assert.ok(await page.evaluate(()=>fixture.run.metrics.kills>0));
  assert.ok(await hud.isHidden());
  await shot('empty');
  for(const speed of ['1.5×','2×','3×','1×']){
    await page.locator('#cycle-speed').tap();
    assert.equal(await page.locator('#cycle-speed').textContent(),speed);
  }
  await start(42,'R16');
  await drag([7,13]);
  await frames(42);
  const two=await snapshot();
  assert.equal(two.title,'2');
  assert.equal(two.amount,'+8 XP');
  assert.equal(two.level,2);
  assert.equal(two.meter,0);
  assert.equal(await page.evaluate(()=>fixture.run.metrics.killXp),1);
  await frames(6);
  await page.locator('.card').first().click();
  await shot('combo-2');
  await drag([2,3],false);
  assert.ok(await page.locator('#orb-timer').isVisible());
  assert.ok(await page.locator('#orb-title').isVisible());
  assert.equal(await page.locator('#orb-feedback').evaluate(el=>getComputedStyle(el).fontSize),'0px');
  assert.equal((await snapshot()).amount,two.amount);
  await shot('timer');
  await page.mouse.up();
  await start(42,'R11');
  await drag([1,2]);
  assert.equal((await snapshot()).lit,false);
  await start(42,'R11');
  await drag([4,9,16,15]);
  await frames(1);
  assert.equal((await snapshot()).serial,1);
  assert.ok((await snapshot()).lit);
  await shot('laser');
  await page.waitForTimeout(400);
  await frames(1);
  assert.ok(!(await snapshot()).lit);
  await page.evaluate(()=>{fixture.refresh();fixture.refresh()});
  assert.ok(!(await snapshot()).lit);
  await page.locator('#pause').click();
  await page.getByRole('button',{name:'繼續遊戲'}).click();
  assert.equal((await snapshot()).serial,1);
  assert.ok(!(await snapshot()).lit);
  await start(32,'R25');
  await drag([14,15]);
  const trace=[];
  for(let i=0;i<320;i++){
    const s=await snapshot();
    if(s.phase==='choosing')break;
    if(s.combo!==trace.at(-1)?.combo){
      assert.equal(s.title,String(s.combo));
      assert.equal(s.amount,'+'+Number(s.earned.toFixed(2))+' XP');
      trace.push(s);
      if([4,5,7,12,15].includes(s.combo)){
        await shot('combo-'+s.combo);
        const gain=await page.locator('.combo-gain').boundingBox();
        const factor=await page.locator('.combo-bonus').boundingBox();
        const meter=await hud.locator('small').boundingBox();
        const tail=factor??gain;
        assert.ok(tail.x+tail.width<=meter.x+1,'XP crosses the progress meter');
      }
    }
    await frames(1);
  }
  assert.equal(trace.length,15);
  let choices=0;
  while((await snapshot()).phase==='choosing'&&choices<16){
    await frames(10);
    if(!choices)await shot('upgrade');
    await page.locator('.card').first().click();
    choices++;
  }
  const end=await snapshot();
  assert.ok(choices>=5);
  assert.equal(choices,end.level-1);
  assert.equal(end.meter,end.xp);
  assert.equal(end.title,'15');
  assert.equal(end.amount,trace.at(-1).amount);
  assert.equal(end.serial,4);
  assert.equal(await hud.locator('small .on').count(),4);
  assert.ok(!(await page.locator('#orbs').evaluate(e=>e.classList.contains('settled'))));
  await frames(1);
  await shot('multi-level');
  await page.setViewportSize({width:320,height:568});await frames(1);
  await shot('small');
  await page.setViewportSize({width:1366,height:768});await frames(1);
  await shot('desktop');
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{
    // Isolated HUD fixtures for a missing portrait, near-line enemy and consecutive notifications.
    fixture.start(42,'R06');advance(3);
    const p=fixture.run.pilot;
    p.progress=2;p.rounds=1;p.serial++;p.hand++;fixture.refresh();
    p.progress=4;p.serial++;p.hand++;fixture.refresh();
    fixture.run.bricks[0].y=760;
    fixture.refresh();
  });
  assert.equal(await hud.getAttribute('data-event'),'2');
  assert.ok(await hud.evaluate(h=>h.matches('.lit.danger')));
  assert.equal(await hud.locator('small .on').count(),2);
  await shot('danger-fixture');
  await page.route('**/hud/R01.png',route=>route.abort());
  await start(42,'R01');
  await page.locator('#pilot-hud.missing').waitFor({timeout:2500});
  await shot('fallback');
  await page.evaluate(async ids=>{
    for(const id of ids){
      const i=new Image();
      i.src='assets/icons/cards/'+id+'.png';
      await i.decode();
      if(i.width!==128||i.height!==128)throw Error(id);
    }
  },Object.keys(catalog));
  assert.deepEqual(errors,[]);
  await writeFile(out+'trace.json',JSON.stringify({browser:browser.version(),two,trace,choices,end},null,2));
  console.log('PASS D5',choices,'upgrades',end);
}finally{await browser.close();await server.close()}
