import { FIELD,clamp } from '../game/config.mjs';
import { drawBrickSprite,drawHp } from './sprites.mjs';
import { ink,ice,red,shape } from '../assets/comic.mjs';
import { deck,port,cannon } from '../assets/cannons/mounts.mjs';
import { round } from '../assets/projectiles/rounds.mjs';
import {drawPilotBattle,drawStar} from './pilot-battle.mjs';

export function cooldownFill(cooldown,cd){
  return cd>0?clamp(1-cooldown/cd,0,1):1;
}
export function nearestThreat(bricks){
  let best=null;
  for(const b of bricks){
    if(b.hp<=0)continue;
    const delta=best?b.y+b.h-best.y-best.h:1;
    if(delta>0 || (delta===0&&b.id<best.id))best=b;
  }
  return best;
}

function warning(c,bricks,best,scale){
  const {width,deathY}=FIELD;
  const gap=b=>deathY-b.y-b.h;
  for(const b of bricks)if(b.hp>0&&gap(b)<=120){
    c.lineWidth=(b===best?2:1)/scale;c.strokeStyle=red;
    c.strokeRect(b.x+2,b.y+1,b.w-4,b.h-2);
  }
  c.beginPath();c.moveTo(0,deathY);c.lineTo(width,deathY);
  c.lineWidth=4/scale;c.strokeStyle=ink;c.stroke();
  c.setLineDash([9/scale,5/scale]);c.lineWidth=2/scale;c.strokeStyle=red;c.stroke();c.setLineDash([]);
  if(!best||gap(best)>120)return;
  const x=best.x+best.w/2,h=6/scale;
  const edge=gap(best)<1.6*h?deathY+h*1.6:deathY-h*1.6;
  shape(c,red,[x-h,edge,x+h,edge,x,deathY],ink,1/scale);
  c.font='bold '+11/scale+'px Arial';c.textAlign='center';
  c.lineWidth=3/scale;c.fillStyle='#ff899a';c.strokeStyle=ink;
  const label='距 '+Math.max(0,Math.ceil(gap(best)));
  const tx=x<width/2?width*2/3:width/3;
  // Keep the distance in the deck margin, off neighbouring hulls.
  c.textBaseline='top';
  c.strokeText(label,tx,deathY+3/scale);c.fillText(label,tx,deathY+3/scale);
}
export function draw(ctx,view,{reduced=false,vfx=null,sky=null,skyReduced=reduced,now=globalThis.performance?.now?.()??0}={}){
  const {width,height,cannonX,cannonY,deathY}=FIELD;
  ctx.clearRect(0,0,width,height);
  ctx.fillStyle='#060812';ctx.fillRect(0,0,width,height);
  if(!ctx.save)return; // Headless controller tests have no raster surface.
  const scale=(ctx.canvas?.getBoundingClientRect?.().width||width)/width;
  const bricks=view?.bricks??[],shots=view?.shots??[],tick=view?.tick??0;
  const nearest=nearestThreat(bricks);
  if(ctx.canvas?.id==='field'){
    const gap=nearest?Math.max(0,Math.ceil(deathY-nearest.y-nearest.h)):null;
    const label='手動瞄準戰場，敵機 '+bricks.length+' 架'+(gap===null?'':'，最近距紅線 '+gap+' 單位');
    if(ctx.canvas.getAttribute('aria-label')!==label)ctx.canvas.setAttribute('aria-label',label);
  }
  ctx.save();
  sky?.draw(ctx,scale,skyReduced);
  for(const b of bricks)drawBrickSprite(ctx,b,scale,tick);
  drawPilotBattle(ctx,view,reduced);
  for(const s of shots){
    if(view?.pilot?.id==='R06'&&(s.pilotId==='R06'||view.pilot.end&&s.kind==='main')){
      drawStar(ctx,s,view.pilot,tick,reduced,shots.length>60);
    }else round(ctx,s,scale,reduced||shots.length>100);
  }
  vfx?.pilotFx?.draw(ctx,view,scale,now,reduced);
  vfx?.draw(ctx,tick,reduced);
  for(const b of bricks)if(b.hp>0)drawHp(ctx,b,scale);
  deck(ctx);
  for(const x of [120,600])if(!view?.turrets.some(t=>t.x===x))port(ctx,x);
  const power=kind=>reduced?0:vfx?.flash(kind,tick)??0;
  for(const t of view?.turrets??[]){
    const angle=nearest?Math.atan2(t.y-nearest.y-nearest.h/2,nearest.x+nearest.w/2-t.x):Math.PI/2;
    cannon(ctx,t.x,t.y,angle,view.profileSummary?.achievements?.turretSkin?'sub-skin':'sub',power(t.x),scale);
  }
  cannon(ctx,cannonX,cannonY,(view?.cannon.angle??90)*Math.PI/180,view?.cannonId==='rapid'?'rapid':'normal',power('main'),scale);
  if(view){
    const fill=cooldownFill(view.cannon.cooldown,view.stats.cd);
    ctx.fillStyle=ink;ctx.fillRect(cannonX-42,cannonY+33,84,7);
    ctx.fillStyle=ice;ctx.fillRect(cannonX-40,cannonY+34,80*fill,4);
  }
  warning(ctx,bricks,nearest,scale);
  ctx.restore();
}
