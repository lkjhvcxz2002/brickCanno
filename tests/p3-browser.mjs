import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serveGame } from '../tools/serve.mjs';
import { makeMatch } from './orb-play.mjs';

const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const output='evidence/p3';
await mkdir(output,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:2,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    let pending=[],now=0;
    window.requestAnimationFrame=cb=>{pending.push(cb);return pending.length;};
    window.testFrames=count=>{for(let i=0;i<count;i++){now+=100;const next=pending;pending=[];for(const fn of next)fn(now);}};
  });
  await page.goto(server.url);
  await page.getByRole('button',{name:'開始遊戲'}).click();
  await page.keyboard.down(' ');
  await page.evaluate(()=>testFrames(5));
  const initial=await page.locator('#time').textContent();
  const grid=page.locator('#orb-grid');
  const rect=await grid.boundingBox();
  const x=rect.x+rect.width/12,y=rect.y+rect.height/8;
  const original=await grid.getAttribute('data-cells');
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+10,y+7);
  const followed=await page.locator('.gem.following').boundingBox();
  assert.ok(Math.abs(followed.x+followed.width/2-x-10)<2);
  assert.ok(Math.abs(followed.y+followed.height/2-y-7)<2);
  assert.equal(await grid.getAttribute('data-cells'),original);
  await page.mouse.move(x+rect.width/6,y);
  assert.equal(await page.locator('.gem.displaced').count(),1);
  assert.ok(await page.locator('.gem.displaced').evaluate(el=>el.getAnimations().length>0));
  await page.mouse.move(x,y);
  await page.mouse.up();
  assert.equal(await grid.getAttribute('data-cells'),original);
  assert.equal(await page.locator('.gem.following,.gem.displaced').count(),0);
  for(const [width,height] of [[1366,768],[768,1024],[390,844],[320,568],[844,390]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>testFrames(1));
    const geometry=await page.locator('#field').evaluate(c=>{
      const r=c.getBoundingClientRect();
      return {x:r.x,y:r.y,w:r.width,h:r.height,width:c.width,height:c.height,scroll:document.documentElement.scrollWidth};
    });
    assert.ok(geometry.w>0&&geometry.h>0,JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.w/geometry.h-.75)<.001,JSON.stringify(geometry));
    const board=await grid.boundingBox();
    assert.ok(board.width>=264 && Math.abs(board.height-board.width*2/3)<.1,JSON.stringify(board));
    assert.ok(board.y+board.height<=height+.1&&(board.y>=geometry.y+geometry.h||board.x>=geometry.x+geometry.w));
    assert.equal(await page.locator('#orb-grid .gem').count(),24);
    assert.ok(geometry.x>=0&&geometry.y>=0&&geometry.x+geometry.w<=width+1&&geometry.y+geometry.h<=height+1);
    assert.ok(geometry.scroll<=width);
    assert.ok(Math.abs(geometry.width-geometry.w*2)<=1.1);
    assert.equal(await page.locator('#slots .slot').count(),3);
    assert.ok(await page.locator('#time').isHidden());
    assert.ok(await page.locator('#kills').isHidden());
    assert.ok(await page.locator('#xp-label').isHidden());
    await page.screenshot({path:`${output}/battle-${width}x${height}.png`});
    if(width===390){
      await page.locator('#experience').tap();
      assert.ok(await page.locator('#xp-label').isVisible());
      await page.screenshot({path:output+'/xp-tooltip-mobile.png'});
      await page.locator('#field').tap();
      assert.ok(await page.locator('#xp-label').isHidden());
    }
  }
  assert.equal(initial,'00:00');
  await page.setViewportSize({width:1000,height:720});
  const gallery=await page.evaluate(async()=>{
    const {drawBrickSprite,hpLabel,materialIndex,damageStage}=await import('/ui/sprites.mjs');
    const c=document.createElement('canvas');c.id='sprite-gallery';c.width=720;c.height=420;c.style.cssText='position:fixed;inset:40px auto auto 40px;width:720px;height:420px;z-index:100;background:#060C16';
    document.body.append(c);const ctx=c.getContext('2d');ctx.fillStyle='#060C16';ctx.fillRect(0,0,720,420);
    for(let col=0;col<4;col++)for(let row=0;row<3;row++){
      const maxHp=[20,60,200,700][col],hp=Math.ceil(maxHp*[1,.5,.2][row]);
      const b={x:32+col*170,y:35+row*80,w:152,h:72,maxHp,hp,kind:'normal',status:{}};
      drawBrickSprite(ctx,b);ctx.fillStyle='#F1F7FF';ctx.font='bold 23px monospace';ctx.textAlign='center';ctx.fillText(hpLabel(hp),b.x+76,b.y+44);
    }
    const kinds=['enhanced','gold','armor','shield','regen','bomb'];
    for(let i=0;i<kinds.length;i++)drawBrickSprite(ctx,{x:20+i*112,y:310,w:100,h:48,hp:30,maxHp:60,kind:kinds[i],shield:3,status:i===5?{burn:{},frozenUntil:10}:{}});
    return {materials:[20,60,200,700].map(materialIndex),damage:[100,50,20].map(hp=>damageStage(hp,100))};
  });
  assert.deepEqual(gallery,{materials:[0,1,2,3],damage:[0,1,2]});
  await page.screenshot({path:output+'/sprite-gallery.png'});
  await page.locator('#sprite-gallery').evaluate(c=>c.remove());
  await page.getByRole('button',{name:'暫停',exact:true}).click();
  assert.match(await page.locator('.pause-details').innerText(),/生存.*擊破/);
  await page.getByRole('button',{name:'減少特效：關'}).click();
  await page.getByRole('button',{name:'減少特效：開'}).waitFor();
  page.once('dialog',dialog=>dialog.dismiss());
  await page.getByRole('button',{name:'回首頁'}).click();
  await page.getByRole('heading',{name:'遊戲暫停'}).waitFor();
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'回首頁'}).click();
  await page.getByRole('button',{name:'開始遊戲'}).waitFor();
  await page.screenshot({path:output+'/home.png'});
  await page.getByRole('button',{name:'永久科技'}).click();
  assert.ok(await page.getByRole('button',{name:/購買/}).first().isDisabled());
  await page.screenshot({path:output+'/tech.png'});
  await page.getByRole('button',{name:'返回'}).click();
  const demoButton=page.locator('button').filter({hasText:'火力試演'});
  assert.equal(await demoButton.count(),1);
  assert.equal(await demoButton.isVisible(),false);
  await demoButton.evaluate(button=>button.click());
  await page.locator('[name=hp]').fill('0');assert.ok(await page.getByRole('button',{name:'測試開始'}).isDisabled());
  await page.locator('[name=hp]').fill('500');assert.ok(await page.getByRole('button',{name:'測試開始'}).isEnabled());
  await page.screenshot({path:output+'/demo-config.png'});
  await page.getByRole('button',{name:'測試開始'}).click();
  await page.evaluate(()=>testFrames(45));
  assert.match(await page.locator('#mode').textContent(),/不計獎勵/);
  await page.screenshot({path:output+'/high-density-reduced.png'});
  await page.getByRole('button',{name:'暫停',exact:true}).click();
  await page.getByRole('button',{name:'減少特效：開'}).click();
  await page.getByRole('button',{name:'繼續遊戲'}).click();
  await page.evaluate(()=>testFrames(25));
  await page.screenshot({path:output+'/high-density.png'});
  await page.getByRole('button',{name:'暫停',exact:true}).click();
  await page.getByRole('button',{name:'回首頁'}).click();
  await page.getByRole('button',{name:'開始遊戲'}).click();
  await page.keyboard.down(' ');
  const cards=page.locator('.card');
  let sweepLeft=true;
  async function fight(frames){
    if(!await cards.count())await makeMatch(page);
    const hold=sweepLeft?'ArrowLeft':'ArrowRight';
    const release=sweepLeft?'ArrowRight':'ArrowLeft';
    await page.keyboard.up(release);
    await page.keyboard.down(hold);
    if(!await cards.count())await page.evaluate(n=>testFrames(n),frames);
    else await page.evaluate(()=>testFrames(3));
    sweepLeft=!sweepLeft;
  }
  for(let i=0;i<700 && await cards.count()!==7;i++){
    if(await cards.count()){
      const options=await cards.evaluateAll(nodes=>nodes.map(n=>n.dataset.cardId));
      const id=['choice','bounce','damage'].find(id=>options.includes(id))??options[0];
      await page.locator('[data-card-id='+id+']').click();
    }
    await fight(10);
  }
  assert.equal(await cards.count(),7);
  await page.setViewportSize({width:1366,height:768});
  await page.screenshot({path:output+'/seven-desktop.png'});
  await page.keyboard.press('Escape');assert.equal(await cards.count(),7);
  await page.keyboard.press('Tab');
  assert.equal(await cards.first().evaluate(c=>document.activeElement===c),true);
  await page.keyboard.press('Shift+Tab');
  assert.match(await page.evaluate(()=>document.activeElement.textContent),/重抽/);
  await page.keyboard.down('7');await page.evaluate(()=>testFrames(3));
  for(let i=0;i<700&&await cards.count()!==7;i++)await fight(10);
  assert.equal(await cards.count(),7);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ArrowRight');
  const heldTitle=await page.locator('#panel h2').textContent();
  await page.keyboard.down('7');
  await cards.first().click();
  assert.equal(await page.locator('#panel h2').textContent(),heldTitle);
  await page.keyboard.up('7');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:output+'/seven-mobile.png'});
  const oldTitle=await page.locator('#panel h2').textContent();
  await cards.nth(6).tap();
  assert.ok(await cards.count()===0||await page.locator('#panel h2').textContent()!==oldTitle);
  await page.setViewportSize({width:1366,height:768});
  // Use a real engine fixture with six legal occupied slots so the rare
  // evolution decision is repeatable without waiting through random draws.
  await page.evaluate(async()=>{
    const {createRun,dispatch,getView}=await import('/game/engine.mjs');
    const {derive,offer}=await import('/game/upgrades.mjs');
    const {syncUI}=await import('/ui/panels.mjs');
    const run=createRun({seed:42});
    Object.assign(run.ranks,{choice:2,frost:5,blast:3,burn:3});
    run.slots=['frost','blast','burn'];
    run.stats=derive(run);run.phase='choosing';run.offerId=42;run.offers=offer(run);
    const send=action=>{dispatch(run,action);syncUI(getView(run),send);};
    syncUI(getView(run),send);
  });
  assert.equal(await cards.count(),7);
  assert.match(await page.locator('#slot-title').textContent(),/3\/3/);
  await page.locator('[data-card-id=nova]').waitFor();
  await page.screenshot({path:output+'/full-slots-evolution.png'});
  await page.locator('[data-card-id=nova]').click();
  assert.match(await page.locator('#slots').textContent(),/極寒新星/);
  assert.equal(await page.locator('#slots .slot').count(),3);
  // Five-card offers with long numerical changes and upgrade requirements.
  for(const fixture of [
    {id:1,ranks:{},slots:[],ids:['bounce','pierce','count','damage','haste']},
    {id:51,ranks:{heavy:2,charge:2,split:2,count:12,xp:1},slots:['heavy','charge','split'],ids:['heavy','charge','split','count','xp']},
    {id:52,ranks:{frost:5,blast:3,shatter:2,count:12,xp:1},slots:['frost','blast','shatter'],ids:['nova','blast','shatter','count','xp']}
  ]){
    await page.evaluate(async fixture=>{
      const {createRun,getView}=await import('/game/engine.mjs');
      const {derive,offer}=await import('/game/upgrades.mjs');
      const {catalog}=await import('/game/catalog.mjs');
      const {syncUI}=await import('/ui/panels.mjs');
      const run=createRun();
      Object.assign(run.ranks,fixture.ranks);
      run.slots=fixture.slots;
      run.stats=derive(run);run.phase='choosing';run.offerId=fixture.id;
      run.level=fixture.id===1?2:6;
      run.offers=offer(run,Object.fromEntries(fixture.ids.map(id=>[id,catalog[id]])));
      syncUI(getView(run),()=>{});
    },fixture);
    assert.equal(await cards.count(),5);
    for(const [width,height] of [[390,844],[320,568],[844,390]]){
      await page.setViewportSize({width,height});
      const geometry=await page.locator('.cards').evaluate(root=>{
        const box=root.getBoundingClientRect();
        const modal=root.closest('.choice-panel').getBoundingClientRect();
        return {scroll:root.scrollHeight-root.clientHeight,top:box.top,bottom:box.bottom,
          center:modal.top+modal.height/2,
          cards:[...root.querySelectorAll('.card')].map(card=>{
            const rect=card.getBoundingClientRect();
            const style=getComputedStyle(card);
            return {top:rect.top,bottom:rect.bottom,height:rect.height,width:rect.width,
              padding:parseFloat(style.paddingTop),margin:parseFloat(style.marginTop),
              overflow:card.scrollWidth-card.clientWidth};
          })};
      });
      assert.ok(geometry.scroll<=1,JSON.stringify({width,height,geometry}));
      assert.ok(geometry.cards.every(card=>card.top>=geometry.top-1&&card.bottom<=geometry.bottom+1&&card.height>=44&&card.overflow<=1),JSON.stringify(geometry));
      assert.ok(geometry.bottom<=height);
      assert.ok(Math.abs(geometry.center-height/2)<=2,JSON.stringify(geometry));
      assert.ok(geometry.cards.every(card=>card.padding>=6&&card.margin>=1.5));
      if(fixture.id===51)await page.screenshot({path:`${output}/five-${width}x${height}.png`});
      if(fixture.id===1)await page.screenshot({path:`${output}/first-five-${width}x${height}.png`});
    }
  }
  assert.deepEqual(errors,[]);
  console.log('P3 layout PASS: 5 viewports, three slots, DPR 2 and complete arena');
}finally{await browser.close();await server.close();}
