import {skin,hull,badge,statusFrame} from '../assets/enemies/hulls.mjs';
import {ink,cream} from '../assets/comic.mjs';
export const materialIndex=hp=>skin({maxHp:hp});
export const damageStage=(hp,maxHp)=>!(maxHp>0)||hp/maxHp>.6?0:hp/maxHp>=.25?1:2;
const cache=new Map();

export function drawBrickSprite(ctx,b,scale=1,tick=0){
  if(!ctx.save || b.hp<=0)return;
  const index=skin(b),stage=damageStage(b.hp,b.maxHp),small=b.w*scale<32;
  const key=index*6+stage*2+Number(small);
  ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.w/76,b.h/36);
  // Only the 5 × 3 × 2 static hull variants are cached. No HP or status in the key.
  if(typeof OffscreenCanvas!=='undefined'){
    let sprite=cache.get(key);
    if(!sprite){
      sprite=new OffscreenCanvas(304,144);
      const g=sprite.getContext('2d');g.scale(4,4);hull(g,index,stage,small);
      cache.set(key,sprite);
    }
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(sprite,0,0,76,36);
  }else hull(ctx,index,stage,small);
  badge(ctx,b.kind,b.shield);
  statusFrame(ctx,b.status,tick);
  ctx.restore();
}

export function hpLabel(value,compact=false){
  const hp=Math.ceil(value);
  if(hp<10000&&(!compact||hp<1000))return String(hp);
  for(const [size,suffix] of [[1e9,'B'],[1e6,'M'],[1e3,'K']]){
    if(hp>=size)return Math.ceil(hp*10/size)/10+suffix;
  }
  return String(hp);
}
export function drawHp(c,b,scale){
  const elite=skin(b)===4;
  const px=Math.max(11,Math.min(16,27*scale));
  c.font='italic 900 '+px/scale+'px "Arial Black",Arial,sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  const available=b.w*.58;
  let label=String(Math.ceil(b.hp));
  if(label.length>3 && c.measureText(label).width>available)label=hpLabel(b.hp,true);
  const x=b.x+b.w/2,y=b.y+b.h*.67;
  c.strokeStyle=elite?'#ffe67a':ink;c.lineWidth=2.5/scale;
  c.fillStyle=elite?ink:cream;
  c.strokeText(label,x,y,available);c.fillText(label,x,y,available);
}
