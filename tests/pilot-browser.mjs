import {chromium} from 'playwright';
import {serveGame} from '../tools/serve.mjs';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const out='evidence/pilots';
await mkdir(out,{recursive:true});
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const click=name=>page.getByRole('button',{name,exact:true}).click({timeout:3500});
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:width===320?568:844});
    for(const id of ['R01','R06','R11','R16','R25']){
      await page.goto(width===430?pathToFileURL(resolve('P1-preview.html')).href:server.url);
      await click('選擇駕駛員');
      await page.locator('.roster button').filter({hasText:id}).click();
      await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      if(width===390&&id==='R01')await page.screenshot({path:out+'/selection.png'});
      await click('確認出擊');
      await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      const hud=page.locator('#pilot-hud');
      assert.ok(await hud.isVisible());
      assert.ok((await hud.innerText()).indexOf('{')<0);
      const r=await hud.boundingBox(),g=await page.locator('#orb-grid').boundingBox(),f=await page.locator('#field').boundingBox();
      assert.ok(r.y>=f.y+f.height-.1&&r.y+r.height<=g.y+.1&&r.x+r.width<=width+.1);
      await page.screenshot({path:out+'/'+id+'-'+width+'.png'});
      if(width===390){
        for(const key of ['d','d','Enter','d','Enter'])await page.keyboard.press(key);
        await page.waitForFunction(()=>document.querySelector('#orb-grid').dataset.phase==='idle'&&
          document.querySelector('#orb-feedback').dataset.combo==='true',null,{timeout:4000});
        assert.ok(await page.locator('#xp').evaluate(el=>el.value>=3||el.max>9));
        await click('暫停');
        assert.ok(!(await page.locator('.pause-details').innerText()).includes('{'));
        page.once('dialog',dialog=>dialog.accept());
        await click('重新開始');
        assert.equal(await page.locator('#xp-label').textContent(),'0 / 9 XP');
        if(id==='R11'){
          const touch=await page.context().newCDPSession(page);
          for(const index of [4,9,16,15]){
            const x=g.x+(index%6+.5)*g.width/6,y=g.y+(Math.floor(index/6)+.5)*g.height/4;
            await touch.send('Input.dispatchTouchEvent',{type:index===4?'touchStart':'touchMove',touchPoints:[{x,y}]});
          }
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await page.locator('.beam-cell').first().waitFor({timeout:2000});
          await page.screenshot({path:out+'/laser.png'});
        }
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 15 pilot viewport checks, offline build, touch layout, 5 first moves, pause and restart');
}finally{await browser.close();await server.close();}
