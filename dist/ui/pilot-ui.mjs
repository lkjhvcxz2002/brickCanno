import {artworkURL} from '../assets/pilots/v2.mjs';
import {pilotData,pilotText} from '../game/pilot-data.mjs';
import {FIELD} from '../game/config.mjs';

const images=typeof PILOT_IMAGES==='undefined'?{}:PILOT_IMAGES;
export function portrait(id,dir){
  const img=document.createElement('img');
  const path='assets/pilots/'+dir+'/'+id+(dir==='icons'?'.svg':'.png');
  const updated=dir==='icons'&&['R01','R06','R25'].includes(id);
  img.src=updated?artworkURL(id.toLowerCase()+'-icon'):images[path]??path;
  img.alt=dir==='icons'?pilotText[id].skill:pilotText[id].portraitAlt;
  return img;
}
function format(p,text,detail=false){
  const values={groups:p.progress,streak:p.streak,charge:p.progress,beams:p.progress,
    stars:Math.floor(p.progress/2)+(p.progress%2?'½':''),
    colors:p.colors?.map(i=>'火水木雷'[i]).join('')||'無',count:p.pods?.length??p.fighters?.length,
    targets:p.targets??0,progress:p.progress,
    rounds:detail&&p.id==='R16'?pilotData.characters.R16.params.rounds[p.progress]:p.rounds};
  return text.replace(/\{(\w+)\}/g,(_,key)=>values[key]);
}
export function pilotDetails(view){
  const p=view.pilot,t=pilotText[p.id];
  let text=t.name+' · '+t.skill+'　'+t.description+' '+format(p,t.detail,true);
  return text;
}
function eventText(p){
  const m=pilotText[p.id].messages;
  if(p.id==='R01'||p.id==='R06')return p.notice;
  if(p.id==='R11')return p.targets?m.fire:p.progress?m.empty:m.miss;
  if(p.id==='R16')return p.rounds===7?m.max:p.rounds?m.release:p.progress===5?m.full:p.progress?m.gain:m.empty;
  return p.notice;
}
let current,key,serial,hand,flashUntil,noticeUntil;
const limits={R01:3,R06:3,R16:5,R25:4};

function setup(hud,p){
  current=p;
  serial=hand=0;
  flashUntil=noticeUntil=0;
  key=null;
  delete hud.dataset.event;
  hud.hidden=false;
  hud.style.setProperty('--accent',pilotData.characters[p.id].accent);
  const photo=portrait(p.id,'hud');
  photo.addEventListener('error',()=>{
    if(current!==p)return;
    photo.hidden=true;
    hud.classList.add('missing');
  },{once:true});
  hud.classList.remove('missing');
  const meter=document.createElement('small');
  meter.setAttribute('aria-hidden','true');
  for(let i=0;i<limits[p.id];i++)meter.append(document.createElement('i'));
  const notice=document.createElement('em');
  hud.replaceChildren(portrait(p.id,'icons'),document.createElement('b'),meter,photo,notice);
  hud.dataset.name=pilotText[p.id].name;
}


export function syncPilot(view,reduced){
  const hud=document.getElementById('pilot-hud');
  if(!hud)return;
  const p=view?.pilot;
  if(!p){
    if(current){
      hud.hidden=true;
      current=null;
      document.querySelectorAll('.beam-cell').forEach(el=>el.classList.remove('beam-cell'));
    }
    return;
  }
  if(current!==p)setup(hud,p);
  const now=performance.now();
  // A committed move may be a miss. Only the engine's serial signals a passive.
  if(p.serial!==serial){
    serial=p.serial;
    hud.dataset.event=String(serial);
    flashUntil=now+350;
    noticeUntil=now+800;
  }
  if(p.hand!==hand){
    hand=p.hand;
    if(p.id!=='R25')noticeUntil=now+800;
  }
  const lit=now<flashUntil,show=now<noticeUntil;
  const danger=view.bricks.some(b=>b.hp>0&&FIELD.deathY-b.y-b.h<=120);
  let label=format(p,pilotText[p.id].hud);
  if(p.id==='R25'){
    const missing=[0,1,2,3].filter(i=>!(p.mask&(1<<i))).map(i=>'火水木雷'[i]).join('');
    label=p.end?'接管 '+p.fighters.length+'/24':missing.length===4?'集四色':'缺'+missing;
  }else if(p.end){
    label=(p.id==='R01'?'轟炸 ':'解放 ')+((p.end-view.tick)/120).toFixed(1)+'s';
  }
  const next=[p.end?view.tick:0,hand,p.progress,serial,lit,show,danger,label,p.notice].join('/');
  if(next===key)return;
  key=next;
  const [,caption,meter,,notice]=hud.children;
  caption.textContent=label;
  for(const [index,pip] of [...meter.children].entries()){
    const on=p.id==='R25'?Boolean(p.mask&(1<<index)):p.id==='R06'?p.progress>=2*index+2:index<p.progress;
    pip.classList.toggle('on',on);
    pip.classList.toggle('half',p.id==='R06'&&p.progress===2*index+1);
    if(p.id==='R25')pip.style.setProperty('--light',['#ff624b','#64cfff','#73fa69','#ffd528'][index]);
  }
  hud.dataset.pilot=p.id;
  notice.textContent=p.end&&p.id==='R25'?'接管 '+((p.end-view.tick)/120).toFixed(1)+'s':show?format(p,eventText(p)):'';
  hud.classList.toggle('lit',lit);
  hud.classList.toggle('danger',danger);
  hud.setAttribute('aria-label',pilotText[p.id].name+' '+pilotText[p.id].skill+' '+caption.textContent);
  for(const [i,cell] of document.querySelectorAll('#orb-grid .socket').entries()){
    cell.classList.toggle('beam-cell',lit&&p.id==='R11'&&p.columns?.includes(i%6));
  }
}
