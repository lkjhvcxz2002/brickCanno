import {shape,dot,ice,gold,cream,ink} from '../comic.mjs';

export function round(c,s,scale,short){
  const aux=s.kind==='turret',split=s.kind==='sub';
  const r=Math.max(s.radius,(aux||split?1.6:2.3)/scale);
  const color=s.reflected||split?ice:'#fff';
  if(!short || s.reflected){
    const speed=Math.hypot(s.vx,s.vy)||1,dx=s.vx/speed,dy=s.vy/speed;
    const length=(short?5:aux||split?8:15)/scale;
    for(const offset of s.reflected?[-.55,.55]:[0]){
      const x=s.x-offset*r*dy,y=s.y+offset*r*dx;
      const w=r*(s.reflected?.22:.56);
      shape(c,color,[x-w*dy,y+w*dx,x+dy*w,y-dx*w,x-length*dx,y-length*dy]);
    }
  }
  if(split)shape(c,color,[s.x,s.y-r*1.4,s.x+r,s.y,s.x,s.y+r*1.4,s.x-r,s.y]);
  else if(aux){
    c.strokeStyle=cream;c.lineWidth=1.2/scale;c.beginPath();c.arc(s.x,s.y,r,0,Math.PI*2);c.stroke();
  }else{
    if(s.charged||s.effects?.heavy)dot(c,s.charged?gold:'#bd94f8',s.x,s.y,r+1.3/scale);
    dot(c,color,s.x,s.y,r);
  }
}
