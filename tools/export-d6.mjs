import {mkdir,writeFile} from 'node:fs/promises';

const out=new URL('../dist/assets/ui/',import.meta.url);
await mkdir(out,{recursive:true});
const ink='#10091e',cream='#fff4da',yellow='#ffdc0b';
const path=(d,fill=cream,w=4,stroke=ink)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round"/>';
const circle=(x,y,r,fill,w=3)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+ink+'" stroke-width="'+w+'"/>';
const rays=(color)=>Array.from({length:17},(_,i)=>'<path d="M60 64L40 -40H57Z" transform="rotate('+i*21+' 64 64)" fill="'+color+'" opacity=".42"/>').join('');
const shell='<defs><pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2" fill="#090512"/></pattern><linearGradient id="metal" x2="0" y2="1"><stop stop-color="#d9b5fa"/><stop offset=".45" stop-color="#735091"/><stop offset="1" stop-color="#382352"/></linearGradient></defs>';
const frame='M14 3H114L125 14V114L114 125H14L3 114V14Z';
const bolt=(x,y)=>circle(x,y,4,'#604278',2)+circle(x-1,y-1,1.5,cream,0);
const star=path('M64 14L73 43L105 43L80 62L90 91L64 73L38 91L48 62L23 43L55 43Z',yellow);
const art={
  panel:path(frame,'url(#metal)',3)+path('M18 10H110L118 18V110L110 118H18L10 110V18Z','#180f27',3)+bolt(12,12)+bolt(116,12)+bolt(12,116)+bolt(116,116),
  card:path(frame,'#28183b',4,'#c183dd')+path('M7 110V17L17 7H91Z','url(#dots)',0)+path('M103 48L119 64L103 80L99 75L110 64L99 53Z','#f4bdff',2),
  tech:path('M34 14H94V114H34ZM11 32H117M11 64H117M11 96H117','none',10,cream)+path('M24 25H104V103H24Z','#8352a3')+path('M41 41H87V87H41Z',yellow)+path('M56 51H78L68 61H80L49 82L58 67H48Z',ink,0),
  parts:Array.from({length:8},(_,i)=>'<path transform="rotate('+45*i+' 64 64)" d="M53 5H75L80 38H48Z" fill="'+yellow+'"/>').join('')+circle(64,64,44,yellow,0)+circle(64,64,26,'#502b70')+path('M64 47L79 55V73L64 81L49 73V55Z',cream,0),
  audio:path('M5 44H28L61 15V113L28 84H5Z',yellow)+path('M76 39Q100 64 76 89M93 20Q135 64 93 108','none',10,cream),
  record:path('M35 65L12 115L36 107L46 124L66 80L85 124L94 107L117 115L93 65Z','#ea5297')+circle(64,51,46,yellow)+circle(64,51,35,'#68357b')+star,
  turret:path('M8 112L18 91H91L104 112ZM21 85Q18 39 63 50L109 12L125 35L79 64L87 85Z',ink,2)+path('M102 21L116 42M30 79L29 70L39 59','none',4,yellow)
};
const burst=path('M7 8L40 35L67 5L71 41L115 22L95 57L126 75L86 85L101 125L63 95L20 121L35 82L0 59L33 53Z',yellow);
const shellRound='<g transform="rotate(32 64 64)">'+path('M46 80V43Q48 16 64 6Q81 17 82 43V80Z','#fcaa16',5)+path('M49 43Q51 20 64 10Q72 16 75 26L57 43Z',cream,0)+path('M46 46H82V72H46Z','#ff552f',4)+path('M51 51H58V67H51Z',yellow,0)+path('M46 80H82L74 93H55Z','url(#metal)')+path('M54 94L63 127L75 94Z',yellow,2)+'</g>';
const plate=path('M5 19H21V101L5 117Z','url(#metal)')+bolt(13,34)+bolt(13,84);
function scene(name,base,ray,subject){
  art['card-'+name]='<rect width="128" height="128" fill="'+base+'"/>'+rays(ray)+'<path d="M0 75L110 0H128V128H0Z" fill="url(#dots)" opacity=".55"/>'+subject;
}
scene('bounce','#072439','#178792',plate+path('M17 108H122V124H5Z','url(#metal)')+path('M24 53L57 93L101 30','none',19,ink)+path('M24 53L57 93L101 30','none',12,'#20e7ff')+path('M24 53L57 93L101 30','none',4,'white')+circle(101,29,18,'#14e4fe')+circle(102,27,11,'white',0)+'<g transform="translate(5 28) scale(.37)">'+burst+'</g><g transform="translate(37 76) scale(.34)">'+burst+'</g>');
scene('pierce','#250c36','#9723bd','<g transform="translate(128 24) rotate(90)">'+plate+'</g><g transform="translate(128 74) rotate(90)">'+plate+'</g>'+path('M42 128L52 39L42 39L68 2L84 40L74 40L60 128Z','#f32cff',4)+path('M50 126L59 37L67 14L68 37Z','white',0));
scene('count','#300d41','#b51daa','<g transform="translate(-8 48) scale(.9)">'+burst+'</g><g transform="translate(28 0) scale(.83)">'+shellRound+'</g><g transform="translate(2 20) scale(.74) rotate(-54 64 64)">'+shellRound+'</g>');
scene('damage','#601432','#ff4b1b',burst+'<g transform="rotate(12 64 64)">'+shellRound+'</g>');
scene('haste','#08252c','#09a88e','<g transform="translate(9 6) scale(.85) rotate(24 64 64)">'+shellRound+'</g>'+path('M7 62Q13 3 82 16L83 4L111 35L69 43L77 30Q36 15 7 62ZM121 66Q115 125 46 112L45 124L17 93L59 85L51 98Q92 113 121 66Z','#68ffc4'));
for(const [name,body] of Object.entries(art)){
  await writeFile(new URL(name+'.svg',out),'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">'+shell+body+'</svg>');
}
