export const artwork={
  'r01-pod':[68,68,0.5],
  'r01-armed':[74,74,0.5],
  'r01-rocket':[46,46,0.5],
  'r01-plume':[64,96,0.03],
  'r01-impact':[112,112,0.5],
  'r06-star':[47,47,0.5],
  'r06-gold':[55,55,0.5],
  'r06-copy':[33,33,0.5],
  'r06-streak':[52,108,0.02],
  'r06-reflect':[62,62,0.5],
  'r06-nova':[105,105,0.5],
  'r25-fire':[60,60,0.5],
  'r25-bolt-0':[21,34,0.5],
  'r25-ice':[60,60,0.5],
  'r25-bolt-1':[21,34,0.5],
  'r25-split':[60,60,0.5],
  'r25-bolt-2':[21,34,0.5],
  'r25-arc':[60,60,0.5],
  'r25-bolt-3':[21,34,0.5],
  'r25-rebuild':[66,66,0.5],
  'r25-scrap':[91,91,0.5],
  'r25-launch':[42,80,0.04],
  'r25-link':[78,78,0.5],
  'r01-icon':[54,54,0.5],
  'r06-icon':[54,54,0.5],
  'r25-icon':[54,54,0.5]
};
const images=typeof PILOT_IMAGES==='undefined'?{}:PILOT_IMAGES;
export function artworkURL(id){
  const path='assets/pilots/v2/'+id+'.png';
  return images[path]??path;
}
const sprites=new Map();
if(typeof Image!=='undefined'){
  for(const id of Object.keys(artwork)){
    const img=new Image();
    img.src=artworkURL(id);
    sprites.set(id,img);
  }
}
export function sprite(c,id,x,y,angle=0,opacity=1,scale=1){
  const img=sprites.get(id);
  const [w,h,anchor]=artwork[id];
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.globalAlpha*=opacity;
  if(img?.naturalWidth){
    c.drawImage(img,-w*scale/2,-anchor*h*scale,w*scale,h*scale);
  }else{
    c.fillStyle=id.startsWith('r01')?'#ff7149':id.startsWith('r06')?'#ffdb33':'#43f6bb';
    c.beginPath();
    c.moveTo(0,-h*.45);
    c.lineTo(-w*.36,h*.36);
    c.lineTo(0,h*.18);
    c.lineTo(w*.36,h*.36);
    c.closePath();
    c.fill();
  }
  c.restore();
}
