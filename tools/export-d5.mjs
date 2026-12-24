import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {catalog} from '../dist/game/catalog.mjs';

const art=new URL('../dist/assets/',import.meta.url);
for(const dir of ['icons/cards','ui'])await mkdir(new URL(dir,art),{recursive:true});

// Original, unframed ability silhouettes in a 32-unit square.
const paths={
  bounce:'M2 20L10 12L16 18L23 10L19 7L30 3L27 15L25 13L16 24L10 18L5 23Z',
  pierce:'M3 13H19V7L30 16L19 25V19H3ZM10 3H14V11H10ZM10 21H14V29H10Z',
  count:'M2 19L9 6A5 5 0 1 1 16 12ZM12 29L20 16A5 5 0 1 1 27 22Z',
  damage:'M16 2L19 10L28 6L23 14L30 19L21 20L21 29L15 23L7 29L10 20L2 16L11 12L9 5Z',
  haste:'M5 11A13 13 0 1 1 4 21L9 19A8 8 0 1 0 11 12L16 15H3V3ZM14 11H18V16L22 20L19 23L14 18Z',
  choice:'M3 9L8 7V25L3 26ZM11 5H21V27H11ZM24 7L29 9V26L24 25Z',
  xp:'M3 15L16 3L29 15H21V25H11V15ZM11 27H21V30H11Z',
  finisher:'M4 21L18 7L29 3L25 14L11 25ZM4 14L18 28L14 30L2 18Z',
  critPower:'M4 5H21L29 11L21 17H4ZM10 18H17V30H10Z',
  speed:'M2 7L16 16L2 25L7 16ZM15 7L30 16L15 25L20 16Z',
  size:'M2 2H13L10 5L15 10L10 15L5 10L2 13ZM30 30H19L22 27L17 22L22 17L27 22L30 19Z',
  crit:'M20 3L15 20H11L12 3ZM10 22H16V29H10ZM23 9H30L21 20Z',
  lifetime:'M5 3H27V8H24L19 16L24 24H27V29H5V24H8L13 16L8 8H5ZM12 8L16 14L20 8ZM12 24H20L16 19Z',
  blast:'M13 9L9 5L17 2L20 8L23 6L25 9L20 13A10 10 0 1 1 13 9ZM24 3L30 2L28 6Z',
  chain:'M3 16L13 6L18 11L14 15L13 13L9 17L14 22L17 19L21 23L14 30ZM12 9L19 2L30 13L22 21L16 15L20 11L22 14L24 12L19 7L16 10Z',
  burn:'M16 30Q0 28 7 10L12 17L15 2Q21 5 21 14L26 9Q33 27 16 30ZM16 27Q21 26 17 18Q11 25 16 27Z',
  lightning:'M13 3H28L18 13H28L6 30L12 19H3Z',
  overload:'M9 3H17L11 14H16L3 29L7 18H2ZM23 3H30L25 13H30L16 29L21 18H16Z',
  frost:'M14 2H18V12L26 7L29 11L20 16L29 21L26 25L18 20V30H14V20L6 25L3 21L12 16L3 11L6 7L14 12Z',
  shatter:'M3 14L14 2L11 12L15 15L7 21ZM21 4L29 14L18 18L20 12L17 10ZM9 25L16 18L17 25L14 30ZM20 21L29 18L24 28Z',
  split:'M13 30V20L6 12L2 16V3H15L10 8L16 15L22 8L17 3H30V16L26 12L19 20V30Z',
  momentum:'M3 27V20H9V27ZM12 27V13H18V27ZM21 27V5H28V27Z',
  accelerate:'M2 22L12 10L18 16L23 9L19 6L30 3L29 16L26 13L19 23L12 17L6 26ZM9 28L13 23H27V28Z',
  aim:'M16 3A13 13 0 1 0 16 29A13 13 0 1 0 16 3ZM16 7A9 9 0 1 1 16 25A9 9 0 1 1 16 7ZM16 12A4 4 0 1 0 16 20A4 4 0 1 0 16 12Z',
  heavy:'M13 3H19L22 10H25L30 28H2L7 10H10ZM14 7V11H18V7Z',
  charge:'M4 29V21H28V29ZM13 19V10H9L16 2L23 10H19V19ZM2 9L9 15L6 18ZM30 9L23 15L26 18Z',
  turret:'M3 28V23H29V28ZM6 21Q8 8 17 13L24 3L30 8L21 17L23 21Z',
  nova:'M16 2L20 9L28 6L25 14L30 19L22 21L20 30L14 24L6 28L8 20L2 14L10 12L9 5ZM16 10L11 16L16 21L21 16Z',
  plasma:'M16 2A14 14 0 1 0 16 30A14 14 0 1 0 16 2ZM16 6L8 18H15L12 26L24 13H17L21 6Z',
  fission:'M13 3L19 3L16 11L10 13L3 7ZM3 18L10 16L14 21L13 30L4 26ZM20 13L27 9L30 20L24 26L18 20ZM13 16A3 3 0 1 0 19 16A3 3 0 1 0 13 16Z'
};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage();
  for(const id of Object.keys(catalog)){
    if(!paths[id])throw Error(id);
    const data=await page.evaluate(d=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=128;
      const c=canvas.getContext('2d'),path=new Path2D(d);
      c.scale(4,4);c.lineJoin='round';c.lineWidth=2.5;
      c.strokeStyle='#0c0819';c.stroke(path);
      c.fillStyle='#fff3d9';c.fill(path,'evenodd');
      return canvas.toDataURL().split(',')[1];
    },paths[id]);
    await writeFile(new URL('icons/cards/'+id+'.png',art),Buffer.from(data,'base64'));
  }
}finally{await browser.close()}

const ui={
  level:'<path d="M9 7H97L91 89H3Z" fill="#1b102e" stroke="#8662a4" stroke-width="2" vector-effect="non-scaling-stroke"/>',
  xp:'<path d="M0 0V96" stroke="#0c0819" stroke-width="13"/>',
  slot:'<path d="M14 4H82L92 14V82L82 92H14L4 82V14Z" fill="#251a38" stroke="#c281fb" stroke-width="6"/><path d="M9 76V17L17 9H74" fill="none" stroke="#100a1f" stroke-width="5"/>',
  speed:'<path d="M16 5H80L92 18V80L80 91H16L4 80V18Z" fill="#ffda08" stroke="#fff28a" stroke-width="4"/><path d="M16 86H79L90 76L83 90H14Z" fill="#b77503"/>',
  pause:'<path d="M15 5H81L91 15V81L81 91H15L5 81V15Z" fill="#241932" stroke="#865ead" stroke-width="6"/><path d="M30 24H43L39 72H26ZM57 24H70L66 72H53Z" fill="#fff4d5"/>',
  combo:'<path d="M2 110L9 23H75L79 38H132V112Z" fill="#090714" stroke="#ffda08" stroke-width="3"/><path d="M1 114L9 22H75L65 104Z" fill="#ffda08"/><path d="M3 102L9 34L13 34Z" fill="#f5a51e"/>',
  passive:'<path d="M6 112L39 16H122L90 112Z" fill="#ffda08" stroke="#fff29d" stroke-width="6"/>',
  timer:'<path d="M0 0H128L110 128H0Z" fill="#241833" stroke="#b698cb" stroke-width="8"/>',
  socket:'<path d="M16 4H112L124 16V112L112 124H16L4 112V16Z" fill="#302145" stroke="#9170ad" stroke-width="6"/>',
  'empty-seat':'<path d="M6 125L35 95H92L122 125ZM27 67L21 36L42 12H85L107 36L99 71L81 91H46Z" fill="#342648" stroke="#9d85bb" stroke-width="5"/><path d="M30 42L96 35L86 61L43 67Z" fill="#0c0819"/><path d="M38 45L62 43L48 51H40Z" fill="#d4bae9"/>'
};
for(const [name,body] of Object.entries(ui)){
  const n=['level','xp','slot','speed','pause'].includes(name)?96:128;
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+n+'" height="'+n+'" viewBox="0 0 '+n+' '+n+'" preserveAspectRatio="none">'+body+'</svg>';
  await writeFile(new URL('ui/'+name+'.svg',art),svg);
}
