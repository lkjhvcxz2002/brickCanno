import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const dir = new URL('../dist/assets/orbs/', import.meta.url);
await mkdir(dir, {recursive:true});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page = await browser.newPage();
  const sprites = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d'), sprites = {};
    const ink='#0c0819', cream='#fff4cf';
    ctx.scale(2.56,2.56);
    ctx.lineJoin='round';
    ctx.lineCap='round';
    function paint(d,fill,stroke,width=4) {
      const path=new Path2D(d);
      if(fill){ ctx.fillStyle=fill; ctx.fill(path); }
      if(stroke){ ctx.lineWidth=width; ctx.strokeStyle=stroke; ctx.stroke(path); }
      return path;
    }
    function save(name) {
      sprites[name]=canvas.toDataURL().split(',')[1];
      ctx.clearRect(0,0,100,100);
    }
    function shape(name,colors,border,shade,shine,detail,finish) {
      const [light,main,dark]=colors;
      ctx.save();
      ctx.clip(paint(border,main));
      paint(shade,dark);
      ctx.fillStyle='#170e305e';
      for(let y=15;y<96;y+=5) for(let x=10+y%10/2;x<97;x+=5){
        if(x+y<89) continue;
        ctx.beginPath();
        ctx.arc(x,y,Math.min(1.65,(x+y-88)/28),0,2*Math.PI);
        ctx.fill();
      }
      paint(shine,light);
      detail();
      ctx.restore();
      paint(border,null,ink,4.3);
      finish?.();
      save(name);
    }
    shape('leaf',['#b6ff88','#72de5c','#258a59'],
      'M18 78Q-4 38 45 23Q72 15 84 10Q98 69 57 80Q39 86 18 78Z',
      'M85 12Q75 73 19 77L12 95H94V10Z',
      'M15 64Q12 34 48 25L79 15Q69 25 46 33Q24 40 15 64',
      ()=>{
        paint('M22 48Q27 36 42 33L33 39Z',cream);
        paint('M20 77Q42 56 72 31Q52 57 20 82Z',ink);
        paint('M37 64L39 42L43 59L63 56L40 66Z',ink);
      },()=>{
        paint('M13 88L31 69',null,ink,6);
        paint('M13 88L30 70',null,'#72de5c',2);
      });
    shape('flame',['#ffb442','#f96230','#c62a2b'],
      'M48 91C11 89 5 59 25 34Q24 46 33 50C28 31 48 25 42 9Q65 16 66 43Q76 39 74 27C102 63 83 91 48 91Z',
      'M75 28Q89 69 57 76L16 62Q22 99 62 94L98 83V24Z',
      'M14 68Q12 45 26 30L33 50C27 31 46 25 42 9Q58 27 44 41Q32 55 36 62Q21 56 22 48Z',
      ()=>{
        paint('M49 90Q24 80 40 62L44 70Q54 62 52 48Q76 77 56 89Z','#ffb442',ink,3.4);
        paint('M49 86Q44 82 55 70Q61 84 49 86',cream);
      });
    shape('bolt',['#fff291','#fccf05','#d68004'],
      'M41 10H84L57 41L87 38L26 91L41 57L12 61Z',
      'M85 9L57 41L46 42L71 9ZM85 38L24 93L33 76L68 47ZM12 61L17 53L49 49L41 57Z',
      'M12 61L41 10H84L75 18H46L23 54ZM48 43L87 38L77 45L46 48Z',
      ()=>paint('M44 16H58L46 20L30 40Z',cream));
    shape('water',['#a9c9ff','#7994ff','#655ab7'],
      'M50 9C57 24 86 41 86 60C86 100 14 101 14 60C14 42 41 24 50 9Z',
      'M73 32C99 82 36 90 15 67L16 94H94V33Z',
      'M15 71Q6 46 51 8Q51 19 34 41Q20 59 27 77Z',
      ()=>{
        paint('M24 60Q23 46 42 32Q30 50 30 59Q26 65 24 60',cream);
        paint('M29 66L34 70',null,cream,4);
      });
    paint('M12 4H88L96 12V88L88 96H12L4 88V12Z',null,cream,3.6);
    save('select');
    paint('M69 5H94V30H69Z',ink,ink,3);
    paint('M75 18H89M82 11V25',null,'#ffdc49',5);
    paint('M75 17H89M82 11V17',null,cream,2);
    save('plus');
    for(let i=0;i<8;i++){
      ctx.save();
      ctx.translate(50,50);
      ctx.rotate(i*Math.PI/4);
      paint('M-4 -35L0 -49L4 -38L0 -28Z',i%2?cream:'#ffce2e',ink,2);
      paint('M5 -24L16 -19',null,cream,3);
      ctx.restore();
    }
    save('pop');
    paint('M19 84L5 78L12 87ZM81 84L95 78L88 87ZM26 90L16 94H35ZM74 90L84 94H65Z',cream,ink,1.6);
    save('land');
    return sprites;
  });
  for(const [name,data] of Object.entries(sprites)){
    await writeFile(new URL(name+'.png',dir),Buffer.from(data,'base64'));
  }
} finally { await browser.close(); }
