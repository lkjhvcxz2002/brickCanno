import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const root=new URL('../docs/pilots-v1/',import.meta.url);
const data=JSON.parse(await readFile(new URL('data/characters.json',root)));
const text=JSON.parse(await readFile(new URL('data/zh-TW.json',root)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage();
  await page.goto(new URL('preview.html',root).href);
  for(const dir of ['icons','portraits','hud'])await mkdir('dist/assets/pilots/'+dir,{recursive:true});
  for(const entry of Object.values(data.characters)){
    const id=entry.id;
    await copyFile(new URL(entry.icon,root),'dist/assets/pilots/icons/'+id+'.svg');
    for(const size of [192,512]){
      const png=await page.evaluate(async({src,size})=>{
        const img=new Image();img.src=src;await img.decode();
        const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
        const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,size,size);
        return canvas.toDataURL().split(',')[1];
      },{src:'data:image/png;base64,'+(await readFile(new URL(entry.portrait,root))).toString('base64'),size});
      await writeFile('dist/assets/pilots/'+(size===192?'hud':'portraits')+'/'+id+'.png',Buffer.from(png,'base64'));
    }
  }
  // The v1 archive is the source for portraits only. Live skill data is maintained in dist/game.
  if(process.argv.includes('--export-v1')){
    await writeFile('docs/pilots-v1/data/pilot-data.mjs','export const pilotData = '+JSON.stringify(data,null,2)+';\nexport const pilotText = '+JSON.stringify(text,null,2)+';\n');
  }
}finally{await browser.close();}
