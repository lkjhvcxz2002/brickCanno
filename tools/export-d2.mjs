// Reproducible transparent art exports. The game bundles the original drawing functions.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {serveGame} from './serve.mjs';
const server=await serveGame(0);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage();
  await page.goto(server.url);
  const art=await page.evaluate(async()=>{
    const {hull,skin,badge,eyes,damage,statusFrame}=await import('/assets/enemies/hulls.mjs');
    const {base,barrel,port,deck}=await import('/assets/cannons/mounts.mjs');
    const {round}=await import('/assets/projectiles/rounds.mjs');
    const {shape,burst,gold,ice}=await import('/assets/comic.mjs');
    const files={};
    function png(name,w,h,draw){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const c=canvas.getContext('2d');draw(c);
      if(!c.getImageData(0,0,w,h).data.some((n,i)=>i%4===3&&n))throw Error(name);
      files[name]=canvas.toDataURL().split(',')[1];
    }
    const enemy=(name,draw)=>png('enemies/'+name,256,160,c=>{
      c.translate(2.6,20.6);c.scale(3.3,3.3);draw(c);
    });
    for(let i=0;i<4;i++)enemy('hull-'+(i+1),c=>hull(c,i,0,false));
    for(const kind of ['gold','enhanced','armor','shield','regen','bomb']){
      enemy(kind,c=>{hull(c,skin({kind}),0,false);badge(c,kind,3);});
    }
    enemy('eyes',eyes);enemy('cracked',c=>damage(c,1));enemy('critical',c=>damage(c,2));
    for(const kind of ['gold','armor','shield','regen','bomb','frozen','burn','slow']){
      png('icons/'+kind,96,96,c=>{
        if(kind==='shield'||kind==='frozen'){
          c.translate(3,27);c.scale(1.18,1.18);
          if(kind==='shield')badge(c,kind,3);else statusFrame(c,{frozenUntil:1},0);
        }else if(kind==='burn'||kind==='slow'){
          c.scale(3,3);c.translate(-50,-6);
          statusFrame(c,kind==='burn'?{burn:true}:{frost:{until:1}},0);
        }else{
          c.translate(15,-9);c.scale(3,3);c.beginPath();c.rect(-2,0,25,36);c.clip();badge(c,kind,3);
        }
      });
    }
    for(const variant of ['normal','rapid','sub','sub-skin']){
      png('cannons/'+variant+'-base',256,256,c=>{c.translate(128,128);c.scale(1.86,1.86);base(c,variant);});
      png('cannons/'+variant+'-barrel',256,256,c=>{c.translate(64,128);c.scale(5,5);barrel(c,variant);});
    }
    png('cannons/port',256,96,c=>{c.translate(128,48);c.scale(3,3);c.translate(0,-952);port(c,0);});
    png('cannons/deck',256,96,c=>{c.translate(0,26);c.scale(4,4);c.translate(0,-950);deck(c);});
    for(const kind of ['main','reflected','sub','heavy','charged','turret','trail']){
      png('projectiles/'+kind,96,96,c=>{
        c.scale(3,3);
        if(kind==='trail')shape(c,'white',[1,16,31,12,31,20]);
        else round(c,{kind,x:19,y:16,vx:1,vy:0,radius:6,reflected:kind==='reflected',
          charged:kind==='charged',effects:{heavy:kind==='heavy'}},1,false);
      });
    }
    for(const kind of ['muzzle','hit','bounce','pierce','debris','blast','arc']){
      const w=['blast','arc'].includes(kind)?384:192;
      png('effects/'+kind,w,w,c=>{
        c.scale(w/48,w/48);
        if(kind==='debris')shape(c,'#9361ca',[4,21,30,6,43,34,22,41]);
        else if(kind==='pierce')shape(c,'white',[18,24,34,0,28,24,14,48]);
        else if(kind==='arc')shape(c,null,[2,4,27,16,20,30,46,44],'#b993ff',2);
        else if(kind==='muzzle'){
          shape(c,'#ff9414',[4,24,16,10,14,19,38,24,14,29,16,38]);
          shape(c,'#fffac1',[5,24,13,18,27,24,13,30]);
        }else{
          if(kind==='blast')burst(c,24,24,24,'#ff482c',12);
          burst(c,24,24,kind==='blast'?18:22,kind==='bounce'?ice:gold);
          burst(c,24,24,13,'white');
        }
      });
    }
    return files;
  });
  for(const [name,data] of Object.entries(art)){
    const output=new URL('../dist/assets/'+name+'.png',import.meta.url);
    await mkdir(new URL('.',output),{recursive:true});
    await writeFile(output,Buffer.from(data,'base64'));
  }
  console.log('D2 transparent PNG files:',Object.keys(art).length);
}finally{await browser.close();await server.close();}
