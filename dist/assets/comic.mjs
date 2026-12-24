export const ink='#0c0819',gold='#fad606',red='#ff435d',ice='#69e5e7',cream='#fff4dc';
export function shape(c,fill,points,line=null,width=1.6){
  c.beginPath();c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}
  if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke();}
}
export function dot(c,color,x,y,r){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
}
export function burst(c,x,y,r,color,tips=8){
  const points=[];
  for(let i=0;i<tips*2;i++){
    const a=i*Math.PI/tips,d=r*(i%2?.4:i%4?.77:1);
    points.push(x+d*Math.cos(a),y+d*Math.sin(a));
  }
  shape(c,color,points);
}
