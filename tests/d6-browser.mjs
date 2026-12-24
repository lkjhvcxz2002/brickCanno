import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const dir='evidence/p3-d/d6/';
await mkdir(dir,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  page.setDefaultTimeout(6000);
  const errors=[],matrix=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(!r.ok())errors.push(r.url())});
  const source=await readFile(new URL('../dist/main.mjs',import.meta.url),'utf8');
  // Keep fixture setup out of production. The real offer generator and dispatch validate each action.
  await page.route('**/main.mjs',route=>route.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.testUI={start:id=>begin(createRun({profile,seed:42,pilotId:id})),get run(){return run},profile,refresh};'}));
  await page.addInitScript(()=>{
    let pending=[],now=0;
    window.requestAnimationFrame=fn=>pending.push(fn);
    window.advance=n=>{while(n--){
      now+=100;
      const callbacks=pending;pending=[];
      for(const fn of callbacks)fn(now);
    }};
  });
  const frames=n=>page.evaluate(n=>advance(n),n);
  const button=name=>page.getByRole('button',{name,exact:true});
  const tap=async name=>button(name).tap();
  const cards=page.locator('.card');
  const size=(width,height)=>page.setViewportSize({width,height});
  const shot=async name=>{
    await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
    await page.mouse.move(1,1);
    await page.screenshot({path:dir+name+'.png'});
    assert.ok(await page.locator('#panel').evaluate(p=>p.scrollWidth<=p.clientWidth+1),name+' horizontal overflow');
  };
  const shopState=()=>page.evaluate(()=>localStorage.getItem('brick-cannon.v1'));
  await page.goto(server.url);
  await shot('home');
  await size(320,568);await shot('home-small');
  await size(1366,768);
  // These CSS images only become visible after leaving the mobile breakpoint.
  await page.locator('.cannon-row button').evaluateAll(async buttons=>{
    for(const b of buttons)for(const layer of ['::before','::after']){
      const url=getComputedStyle(b,layer).backgroundImage;
      if(!url.startsWith('url("'))throw Error(url);
      const image=new Image();
      image.src=url.slice(5,-2);
      await image.decode();
    }
  });
  await shot('home-desktop');await size(390,844);
  await tap('選擇駕駛員');
  await page.locator('.roster button').nth(1).tap();
  await page.locator('.roster button').nth(2).focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.roster button:focus').textContent(),'R11');
  await page.locator('.roster button').nth(1).tap();
  await shot('pilot');
  await tap('確認出擊');await frames(8);
  assert.match(await page.locator('#field').getAttribute('aria-label'),/距紅線/);
  const startCells=await page.locator('#orb-grid').getAttribute('data-cells');
  const first=await page.locator('.socket').first().boundingBox();
  await page.mouse.move(first.x+10,first.y+10);await page.mouse.down();
  await page.mouse.move(first.x+first.width+10,first.y+10);
  await page.evaluate(()=>document.querySelector('#pause').click());
  await page.mouse.up();
  assert.equal(await page.locator('.held,.displaced,.following').count(),0);
  assert.equal(await page.locator('#orb-grid').getAttribute('data-cells'),startCells);
  await tap('繼續遊戲');
  await tap('暫停');
  const tick=await page.evaluate(()=>testUI.run.tick);
  await frames(10);assert.equal(await page.evaluate(()=>testUI.run.tick),tick);
  await shot('pause');
  await page.locator('.audio-settings').scrollIntoViewIfNeeded();
  await shot('settings');
  page.once('dialog',d=>d.dismiss());await tap('回首頁');
  assert.ok(await button('繼續遊戲').isVisible());
  page.once('dialog',d=>d.accept());await tap('回首頁');
  await shot('home-pilot');
  await tap('永久科技');
  assert.ok(await page.locator('.tech-row button').first().isDisabled());
  await page.evaluate(()=>{testUI.profile.parts=5;testUI.refresh()});
  await shot('tech');
  await page.locator('.tech-row button').first().tap();
  const saved=JSON.parse(await shopState());
  assert.equal(saved.parts,0);assert.equal(saved.tech.damage,1);
  assert.ok(await page.locator('.tech-row button').first().isDisabled());
  await tap('返回');
  // Production keeps the existing demo entry hidden.
  await page.locator('button').filter({hasText:'火力試演'}).evaluate(b=>b.click());
  await shot('demo');
  await page.locator('[name=hp]').fill('0');assert.ok(await button('測試開始').isDisabled());
  await page.locator('[name=hp]').fill('500');await tap('測試開始');
  await frames(12);await tap('暫停');await shot('demo-pause');
  await tap('回首頁');assert.deepEqual(JSON.parse(await shopState()),saved);
  await page.evaluate(()=>{localStorage.clear()});
  await page.reload();
  const fixture=async(count,full=false)=>{
    const expected=await page.evaluate(async({count,full})=>{
      const {derive,offer}=await import('/game/upgrades.mjs');
      testUI.start('R01');advance(15);
      const r=testUI.run;
      r.phase='choosing';r.level=count===5?2:6;r.offerId=count===5?1:42;
      r.ranks.choice=count-5;
      if(full){
        Object.assign(r.ranks,{frost:5,blast:3,burn:3});
        r.slots=['frost','blast','burn'];
      }
      r.stats=derive(r);r.offers=offer(r);testUI.refresh();
      return r.offers.map(c=>c.id);
    },{count,full});
    assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(n=>n.dataset.cardId)),expected);
    assert.equal(expected.length,count);
  };
  for(const n of [5,6,7]){
    await fixture(n,n===7);
    for(const [w,h] of [[320,568],[390,844],[600,820],[844,390],[1366,768]]){
      await size(w,h);
      const metrics=await page.locator('.cards').evaluate(el=>{
        el.scrollTop=0;
        const list=[...el.children],top=list[0].offsetTop;
        return {width:el.clientWidth,columns:list.filter(c=>Math.abs(c.offsetTop-top)<2).length,
          overflow:el.scrollWidth-el.clientWidth,vertical:el.scrollHeight-el.clientHeight,
          clipped:list.some(c=>c.scrollWidth>c.clientWidth+1||c.scrollHeight>c.clientHeight+1)};
      });
      matrix.push({n,w,h,...metrics});
      const columns=metrics.width<480?1:metrics.width<760?2:metrics.width<1180?3:({5:5,6:3,7:4})[n];
      assert.equal(metrics.columns,columns,JSON.stringify(matrix.at(-1)));
      assert.ok(!metrics.clipped&&metrics.overflow<=1,JSON.stringify(matrix.at(-1)));
      if(n===5)assert.ok(metrics.vertical<=1);
      await shot('offer-'+n+'-'+w);
      await cards.last().scrollIntoViewIfNeeded();
      assert.ok(await cards.last().evaluate(c=>c.getBoundingClientRect().bottom<=c.parentNode.getBoundingClientRect().bottom+1));
    }
  }
  await size(390,844);
  assert.match(await page.locator('.offer-info').innerText(),/3\/3/);
  await page.keyboard.press('Escape');assert.equal(await cards.count(),7);
  const stale=await cards.first().elementHandle();
  await tap('重抽（剩餘 3 次）');
  assert.ok(await page.locator('.choice-intro h2').evaluate(h=>h===document.activeElement));
  await frames(4);await stale.evaluate(b=>b.click());assert.equal(await cards.count(),7);
  await page.keyboard.press('Tab');await page.keyboard.press('Enter');
  assert.equal(await cards.count(),0);
  await tap('暫停');assert.equal(await page.locator('.owned').count(),3);
  await shot('pause-slots');
  await fixture(6);
  await page.evaluate(()=>{testUI.run.xp=testUI.run.nextXp});
  const hit=await cards.first().boundingBox();
  await page.mouse.move(hit.x+10,hit.y+10);await page.mouse.down();
  await page.keyboard.press('1');
  assert.equal(await page.evaluate(()=>testUI.run.offerId),42);
  await page.mouse.up();
  assert.equal(await page.evaluate(()=>testUI.run.offerId),43);
  await cards.first().tap();
  assert.equal(await page.evaluate(()=>testUI.run.phase),'choosing');
  await frames(4);await cards.first().tap();
  assert.equal(await page.evaluate(()=>testUI.run.phase),'running');
  await button('暫停').focus();await page.keyboard.press('Enter');
  assert.ok(await button('繼續遊戲').isVisible());
  page.once('dialog',d=>d.accept());await tap('回首頁');
  await tap('選擇駕駛員');
  await page.locator('.roster button').filter({hasText:'R11'}).tap();
  await tap('確認出擊');await frames(10);
  const grid=await page.locator('#orb-grid').boundingBox();
  for(const i of [4,9,16,15]){
    await page.mouse.move(grid.x+(i%6+.5)*grid.width/6,grid.y+(Math.floor(i/6)+.5)*grid.height/4);
    if(i===4)await page.mouse.down();
  }
  await page.mouse.up();await frames(25);
  assert.equal(await page.evaluate(()=>testUI.run.board.lastXp),8);
  for(let i=0;i<500&&await page.evaluate(()=>testUI.run.phase!=='over');i++){
    if(await cards.count())await cards.first().click();
    await frames(100);
  }
  const result=await page.locator('.result').innerText();
  assert.match(result,/最高 Combo\s*2\s*消珠經驗\s*8 XP/);
  assert.match(result,new RegExp('擊破經驗\\s*'+await page.evaluate(()=>testUI.run.metrics.kills)+' XP'));
  await shot('result');await size(1366,768);await shot('result-desktop');
  await tap('再來一局');assert.equal(await page.evaluate(()=>testUI.run.pilot.id),'R11');
  assert.equal(await page.evaluate(()=>testUI.run.pilot.serial),0);
  const offline=await browser.newPage({viewport:{width:390,height:844}});
  const requests=[];
  offline.on('request',r=>{if(!r.url().startsWith('data:'))requests.push(r.url())});
  await offline.goto(pathToFileURL(resolve('P1-preview.html')).href);
  await offline.locator('.home-brand').waitFor();
  assert.equal(requests.length,1);assert.deepEqual(errors,[]);
  await writeFile(dir+'matrix.json',JSON.stringify({browser:browser.version(),matrix},null,2));
  console.log('D6 PASS',matrix.length,'layouts, pilot, tech, demo isolation, stale offer, keyboard, settlement, offline');
}finally{await browser.close();await server.close()}
