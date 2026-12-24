import {shape,dot,ink,gold,cream,ice} from '../comic.mjs';
import {FIELD} from '../../game/config.mjs';

export function deck(c){
  const y=FIELD.height-10;
  c.fillStyle='#4a3069';c.fillRect(0,y,FIELD.width,10);
  c.fillStyle='#ac7adb';c.fillRect(0,y,FIELD.width,2);
  for(let x=12;x<FIELD.width;x+=60){
    shape(c,ink,[x,y,x+4,y,x-2,y+10,x-6,y+10]);
    dot(c,ink,x+12,y+5,3);dot(c,'#b08eda',x+11,y+4,1.3);
  }
}
export function port(c,x){
  c.save();c.translate(x,FIELD.cannonY);
  shape(c,'#523775',[-40,38,-32,26,32,26,40,38],ink,3);
  shape(c,'#9d70d2',[-32,28,30,28,23,31,-34,31]);
  for(let i=-14;i<=12;i+=8)shape(c,ink,[i,30,i+5,30,i+2,36,i-3,36]);
  c.restore();
}
// Right-facing parts, pivot (0,0). Auxiliary rounds originate at the pivot.
export function barrel(c,variant){
  const rapid=variant==='rapid',len=FIELD.muzzle;
  shape(c,'#a8a1be',[-3,-10,9,-10,12,-7,len,-7,len,7,12,7,9,10,-3,10],ink,3);
  shape(c,cream,[8,-6,30,-6,30,-2,8,-2]);
  shape(c,'#554868',[10,3,31,3,31,6,10,6]);
  shape(c,'#423655',[3,-10,11,-10,11,10,3,10],ink,2);
  shape(c,rapid?ice:'#b0a3cb',[24,-8,31,-8,31,8,24,8],ink,2);
  c.fillStyle=cream;c.fillRect(26,-6,4,4);
  if(rapid){c.fillStyle=ink;c.fillRect(11,-1.5,21,3);}
  c.fillStyle=ink;c.fillRect(len-2,-8,2,16);
}
export function base(c,variant){
  const rapid=variant==='rapid',alt=variant==='sub-skin';
  shape(c,'#674892',[-65,38,-57,16,-39,16,-34,6,34,6,39,16,57,16,65,38],ink,3);
  shape(c,'#b188df',[-62,34,-55,18,54,18,52,22,-53,22]);
  for(const x of [-49,49]){dot(c,ink,x,27,4);dot(c,'#c0a1fb',x-1,26,1.7);}
  shape(c,alt?'#b989ff':gold,[-39,25,-29,-1,-18,-8,18,-8,29,-1,39,25],ink,3);
  shape(c,alt?'#66349c':'#e58c04',[11,-6,26,0,36,24,-33,24,-31,16,18,14]);
  shape(c,'#fff698',[-35,19,-27,0,-17,-6,11,-6,-18,0,-26,3]);
  shape(c,'#504169',[-17,3,-11,-10,11,-10,17,3,12,10,-12,10],ink,2.5);
  shape(c,rapid?ice:'#b5abcc',[-10,-7,10,-7,12,-3,-12,-3]);
  for(let i=0;i<3;i++)dot(c,ink,23+i*2,4+i*4,1.4);
  shape(c,ink,[-39,35,-32,15,32,15,39,35],ink,3);
  for(let x=-32;x<=16;x+=16)shape(c,rapid?ice:gold,[x,31,x+9,19,x+18,19,x+9,31]);
}
export function cannon(c,x,y,angle,variant,flash,scale){
  const sub=variant.startsWith('sub');
  c.save();c.translate(x,y);
  if(sub){c.translate(0,10);c.scale(.72,.72);}
  base(c,variant);
  if(sub)c.translate(0,-10/.72);
  c.rotate(-angle);
  c.translate(-flash*1.35/scale,0);
  barrel(c,variant);
  if(flash>0){
    c.globalAlpha=flash;
    shape(c,'#ff9414',[30,0,42,-14,40,-5,64,0,40,5,42,14]);
    shape(c,'#fffac1',[31,0,39,-6,53,0,39,6]);
  }
  c.restore();
}
