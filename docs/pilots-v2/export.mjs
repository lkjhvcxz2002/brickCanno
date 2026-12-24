// Run with the host project's Playwright installation. All output stays here.
import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const here=new URL('./',import.meta.url);
const {items,sizePx}=JSON.parse(await readFile(new URL('assets.json',here),'utf8'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:1260,height:1000}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const {svg,png} of items){
    const data=await readFile(new URL(svg,here),'base64');
    const result=await page.evaluate(async({data,sizePx})=>{
      const img=new Image();
      img.src='data:image/svg+xml;base64,'+data;
      await img.decode();
      const c=document.createElement('canvas');
      c.width=c.height=sizePx;
      const ctx=c.getContext('2d');
      ctx.drawImage(img,0,0);
      const pixels=ctx.getImageData(0,0,sizePx,sizePx).data;
      let opaque=0,edge=0;
      for(let i=3;i<pixels.length;i+=4){
        if(!pixels[i])continue;
        opaque++;
        const x=(i-3)/4%sizePx,y=Math.floor(i/(sizePx*4));
        if(!x||!y||x===sizePx-1||y===sizePx-1)edge++;
      }
      return {opaque,edge,png:c.toDataURL().split(',')[1]};
    },{data,sizePx});
    assert.ok(result.opaque>500&&result.opaque<60000&&result.edge===0,svg+' '+result.edge);
    await writeFile(new URL(png,here),Buffer.from(result.png,'base64'));
  }
  console.log('Verified PNG alpha and edges',items.length);
  if(!process.argv.includes('--assets')){
    await page.goto(new URL('preview.html',here).href);
    await page.waitForFunction(()=>window.ready);
    if(await page.locator('#motion').textContent()==='暫停')await page.locator('#motion').click();
    for(const stage of [1,2,3,4]){
      await page.locator('[data-stage="'+stage+'"]').click();
      await page.locator('main').screenshot({path:fileURLToPath(new URL('reference/stage-'+stage+'.png',here))});
    }
    for(const width of [320,390,768,1366]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 4 scenes, 3 pilots, 4 viewports');
  }
}finally{await browser.close()}
