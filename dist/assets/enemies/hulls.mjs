import {shape,dot,ink,gold,cream,ice} from '../comic.mjs';

// Local design box 76 × 36. Hard highlights always face the upper left.
const paints=[
  ['#9361ca','#d8a4ff','#593482','#422960'],
  ['#5968c8','#aebcff','#323c80','#242455'],
  ['#b44eb8','#f59eff','#692873','#40194d'],
  ['#e44364','#ffa39b','#91223c','#55142d'],
  ['#ffcb12','#fff499','#c67b04','#ffa813']
];
export function skin(b){
  switch(b.kind){
    case 'enhanced':case 'gold':return 4;
    case 'bomb':return 3;
    case 'shield':case 'armor':return 1;
    case 'regen':return 2;
    default:return b.maxHp>=500?3:b.maxHp>=100?2:b.maxHp>=30?1:0;
  }
}
export const hullColor=b=>paints[skin(b)][0];
export function eyes(c){
  shape(c,ink,[16,4,60,4,56,12,20,12]);
  shape(c,'#ffda02',[22,5,34,8,36,10,26,10]);
  shape(c,'#ffda02',[54,5,42,8,40,10,50,10]);
}
export function damage(c,stage,shade='#492b70',light='#d8a4ff'){
  for(let i=0;i<stage;i++){
    c.save();
    if(i){c.translate(76,0);c.scale(-1,1);}
    shape(c,ink,[6,21,10,18,12,22,17,19,12,25,11,23,7,28]);
    shape(c,shade,[10,27,16,25,20,32,16,32]);
    shape(c,light,[7,19,9,16,12,21,9,19]);
    c.restore();
  }
}
export function hull(c,index,stage,small){
  const [base,light,shade,plate]=paints[index];
  const elite=index===4,wide=index>=2;
  c.lineJoin='round';
  for(const mirror of [false,true]){
    c.save();
    if(mirror){c.translate(76,0);c.scale(-1,1);}
    shape(c,shade,wide?[1,27,1,10,10,4,17,25,9,30]:[1,25,3,14,12,8,15,26,7,28],ink);
    shape(c,base,[2,24,4,14,10,10,9,20]);
    shape(c,light,[3,18,4,13,10,9,8,13]);
    if(elite)shape(c,gold,[1,10,9,2,14,3,8,11,1,17],ink);
    c.restore();
  }
  shape(c,base,[7,13,16,2,60,2,69,13,69,26,60,35,16,35,7,26],ink,2);
  shape(c,light,[7,14,16,1,60,1,65,8,58,4,18,4,13,12,11,24,7,26]);
  shape(c,shade,[10,27,19,31,57,31,65,14,68,14,68,26,60,34,16,34]);
  shape(c,plate,[11,20,17,11,59,11,65,18,60,30,55,33,19,33,12,28],ink,1.4);
  eyes(c);
  for(const mirror of [false,true]){
    c.save();
    if(mirror){c.translate(76,0);c.scale(-1,1);}
    shape(c,light,[9,14,16,10,19,13,14,14,10,20]);
    shape(c,base,[7,17,11,15,13,23,10,27,7,24],ink,1);
    if(!small){
      dot(c,ink,12,14,1.65);dot(c,light,11.5,13.5,.7);
      dot(c,ink,15,29,1.35);dot(c,gold,15,29,.65);
      for(let j=0;j<3;j++)dot(c,shade,15+j*1.3,24-j*2,.65);
    }
    c.restore();
  }
  damage(c,stage,shade,light);
}
export function badge(c,kind,shield){
  if(kind==='armor'){
    for(const x of [1,61]){
      c.save();c.translate(x,0);
      shape(c,'#93aac9',[0,12,7,8,14,12,11,29,6,32,0,27],ink,2);
      shape(c,cream,[1,14,7,10,12,12,4,16,3,23]);
      shape(c,'#36466c',[5,29,10,14,12,14,10,27]);
      c.restore();
    }
  }else if(kind==='shield'&&shield>0){
    shape(c,null,[5,11,1.5,18,5,28,16,34,60,34,71,28,74,18,71,11],ice,3);
    for(let j=0;j<Math.min(3,shield);j++){
      c.fillStyle=ice;c.fillRect(2,9+j*7,10,4.5);
    }
  }else if(kind==='gold'){
    shape(c,gold,[9,6,12,13,19,14,14,19,16,26,9,22,3,26,5,19,0,14,7,13],ink,2);
  }else if(kind==='enhanced'){
    shape(c,ink,[1,11,8,15,15,11,15,16,8,21,1,16,1,20,8,25,15,20,15,25,8,30,1,25]);
  }else if(kind==='regen'){
    shape(c,'#87ff95',[5,9,12,9,12,15,18,15,18,22,12,22,12,28,5,28,5,22,1,22,1,15,5,15],ink,2);
  }else if(kind==='bomb'){
    dot(c,ink,9,22,8);dot(c,'#ff7655',6,19,2.3);
    shape(c,null,[9,18,6,12,11,8],cream,2.5);
    shape(c,gold,[11,1,13,6,18,8,13,10,11,15,9,10,4,8,9,6]);
  }
}
export function statusFrame(c,status,tick){
  if(!status)return;
  if(status.frozenUntil>=tick){
    for(const mirror of [false,true]){
      c.save();if(mirror){c.translate(76,36);c.scale(-1,-1);}
      shape(c,'#9ffaff',[1,19,1,1,23,1,16,5,10,5,4,11]);
      shape(c,null,[2,19,2,2,22,2],'#fff',1.4);c.restore();
    }
    shape(c,null,[2,19,6,29,16,34,56,34],ice,2);
    shape(c,null,[74,17,70,7,60,2,20,2],ice,2);
  }else if(status.burn){
    shape(c,'#ff5424',[59,31,57,21,64,25,62,8,72,18,74,14,75,26,69,34],ink);
    shape(c,gold,[62,30,66,19,71,27,68,32]);
  }else if(status.frost?.until>tick){
    shape(c,'#8cdcfe',[61,26,66,26,66,18,71,18,71,26,76,26,68,35],ink);
  }
}
