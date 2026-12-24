import { catalog } from '../game/catalog.mjs';
import {pilotData,pilotText} from '../game/pilot-data.mjs';
import {pilotDetails,syncPilot,portrait} from './pilot-ui.mjs';
import { listPresets,validatePreset } from '../game/presets.mjs';
import { TECH, CANNONS, techCost, rerollsFor } from '../game/profile.mjs';
import { startingStats } from '../game/upgrades.mjs';
import { SLOT_LIMIT, xpForLevel, XP_PER_KILL } from '../game/config.mjs';
import { paintIcon } from './icons.mjs';

const $=id=>document.getElementById(id);
const text=(id,value)=>{const el=$(id);const s=String(value);if(el&&el.textContent!==s)el.textContent=s;};
const formatNumber=n=>Number(n.toFixed(2)).toLocaleString('zh-TW');
const timeFmt=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
function cardChange(before,after){
  if(before==='未取得')return after;
  const oldValues=before.split(' / '),newValues=after.split(' / ');
  if(oldValues.length!==newValues.length||oldValues.length===1)return before+' → '+after;
  return oldValues.map((oldValue,index)=>{
    const newValue=newValues[index];
    if(oldValue===newValue)return oldValue;
    const oldSpace=oldValue.lastIndexOf(' '),newSpace=newValue.lastIndexOf(' ');
    const oldLabel=oldValue.slice(0,oldSpace),newLabel=newValue.slice(0,newSpace);
    if(oldSpace>0&&newSpace>0&&oldLabel===newLabel&&/\p{L}/u.test(oldLabel)){
      return oldLabel+' '+oldValue.slice(oldSpace+1)+'→'+newValue.slice(newSpace+1);
    }
    return oldValue+'→'+newValue;
  }).join(' / ');
}
let renderedKey=null;
let buildKey=null;
function battleHUD(view){
  text('mode',view?.mode==='demo'?'試演・不計獎勵':'生存模式');
  const s=view?.stats;
  const entries=s?[['傷害',formatNumber(s.damage*s.shotDamageMultiplier)],['顆數',s.count],['貫穿',s.pierce],['反彈',s.bounce],['CD',formatNumber(s.cd)+' 秒'],['速度',formatNumber(s.speed)],['壽命',s.lifetime+' 秒']]:[];
  const grid=$('stat-grid');
  if(grid){
    const key=JSON.stringify(entries);
    if(grid.dataset.key!==key){
      grid.dataset.key=key;grid.replaceChildren(...entries.flatMap(([name,value])=>[el('span',name),el('strong',value)]));
    }
  }
  const slots=view?.slots??[];
  text('slot-title','特殊能力 '+slots.length+'/'+SLOT_LIMIT);
  const slotRoot=$('slots');
  const key=JSON.stringify(slots.map(id=>[id,view.evolved[id],view.ranks[id]]));
  if(slotRoot&&buildKey!==key){
    buildKey=key;
    slotRoot.replaceChildren(...Array.from({length:SLOT_LIMIT},(_,i)=>{
      const source=slots[i];
      if(!source)return el('div','＋','slot empty');
      const id=view.evolved[source]??source,card=catalog[id]??{name:id,type:'special',maxRank:'?'};
      const cell=el('div',undefined,'slot');
      const icon=el('span',undefined,'slot-icon pixel-icon');paintIcon(icon,id);
      const level=card.type==='evolution'?'✦':('Lv.'+view.ranks[source]+'/'+card.maxRank);
      const body=el('div',undefined,'slot-body');body.append(el('strong',card.name),el('small',level));
      cell.append(icon,body,el('small',card.type==='evolution'?'✦':String(view.ranks[source]),'slot-level'));cell.title=card.name+' '+level;return cell;
    }));
  }
}
function el(tag,content,cls){
  const node=document.createElement(tag);
  if(content!==undefined)node.textContent=String(content);
  if(cls)node.className=cls;
  return node;
}
function button(label,action,send,cls){
  const b=el('button',label,cls);b.type='button';b.addEventListener('click',()=>send(action));return b;
}
function audioControls(audio,send){
  const box=el('div',undefined,'audio-settings');
  box.append(el('h2','聲音設定'));
  const status=el('p',audio.status,'muted');status.dataset.audioStatus='true';box.append(status);
  for(const [key,label] of [['muted','全部靜音'],['music','背景音樂'],['sfx','音效']]){
    const toggle=el('button');toggle.type='button';
    const update=()=>{const on=audio.settings[key];toggle.textContent=label+' '+(on?'開':'關');toggle.setAttribute?.('aria-pressed',String(on));};
    toggle.addEventListener('click',()=>{send({type:'audio',key,value:!audio.settings[key]});update();});update();box.append(toggle);
  }
  for(const [key,label] of [['musicVolume','音樂音量'],['sfxVolume','音效音量']]){
    const row=el('div',undefined,'audio-volume'),name=el('label',label),range=el('input'),value=el('span');
    range.type='range';range.min='0';range.max='100';range.step='5';range.setAttribute?.('aria-label',label);
    const update=()=>{range.value=String(audio.settings[key]);value.textContent=range.value+'%';};
    const change=n=>{send({type:'audio',key,value:n});update();};
    range.addEventListener('input',()=>change(Number(range.value)));
    range.addEventListener('change',()=>audio.preview?.(key));
    const minus=el('button','−'),plus=el('button','＋');
    for(const [b,d] of [[minus,-5],[plus,5]]){b.type='button';b.setAttribute?.('aria-label',label+(d<0?'降低':'提高'));b.addEventListener('click',()=>{change(audio.settings[key]+d);audio.preview?.(key);});}
    update();row.append(name,minus,range,plus,value);box.append(row);
  }
  return box;
}
function resultRows(v,record){
  const m=v.metrics;
  const ratio=m.endedHitMainShots?formatNumber(m.endedMultiHitMainShots/m.endedHitMainShots*100)+'%':'尚無資料';
  const r=el('div',undefined,'result');
  for(const [k,value] of [['生存時間',timeFmt(v.timeSec)],['等級',v.level],['擊破磚塊',m.kills],['有效傷害',formatNumber(m.damage)],['主彈發射數',m.mainShots],['子彈發射數',m.subShots],['副彈發射數',m.turretShots],['二次命中率',ratio]]){
    r.append(el('span',k),el('strong',value));
  }
  if(v.board&&record){
    r.append(el('span','最高 Combo'),el('strong',record.best),el('span','消珠經驗'),el('strong',formatNumber(record.xp)+' XP'));
    r.append(el('span','擊破經驗'),el('strong',m.killXp+' XP'));
  }
  if(v.mode!=='demo'&&v.profileSummary?.award?.awarded){
    r.append(el('span','本局零件'),el('strong',String(v.profileSummary.award.parts)));
    const unlocks=v.profileSummary.award.unlocks??[];
    if(unlocks.length)r.append(el('span','新解鎖'),el('strong',unlocks.join('、')));
  }
  return r;
}
function techLine(profile,id){
  const item=TECH[id];
  const rank=profile.tech[id]??0;
  const nextProfile={...profile,tech:{...profile.tech,[id]:Math.min(item.max,rank+1)},achievements:profile.achievements};
  const now=startingStats('normal',profile);
  const next=startingStats('normal',nextProfile);
  if(id==='damage')return '起始傷害 '+formatNumber(now.damage)+(rank<item.max?' → '+formatNumber(next.damage):'');
  if(id==='haste')return '起始 CD '+formatNumber(now.cd)+(rank<item.max?' → '+formatNumber(next.cd):'')+' 秒';
  if(id==='xp')return '消珠經驗倍率 '+formatNumber(now.xpMultiplier)+(rank<item.max?' → '+formatNumber(next.xpMultiplier):'');
  return '每局重抽 '+rerollsFor(profile)+(rank<item.max?' → '+rerollsFor(nextProfile):'');
}
function shopPanel(profile,send,notice){
  const box=el('div',undefined,'shop-page');
  box.append(el('h2','永久科技'),el('p','零件 '+profile.parts,'parts-count'));
  if(notice)box.append(el('p',notice,'warning'));
  for(const item of Object.values(TECH)){
    const rank=profile.tech[item.id]??0;
    const row=el('div',undefined,'tech-row');
    row.append(el('strong',item.name+' Lv.'+rank+'/'+item.max),el('span',techLine(profile,item.id)));
    const buy=button(rank>=item.max?'已滿級':'購買（'+techCost(rank)+' 零件）',{type:'buy',id:item.id},send,'primary');
    buy.disabled=rank>=item.max||profile.parts<techCost(rank);
    if(rank<item.max&&profile.parts<techCost(rank))row.append(el('span','零件不足','warning'));
    row.append(buy);
    box.append(row);
  }
  box.append(el('p',profile.achievements.rapid?'速射砲已解鎖':'速射砲：一般局存活 10 分鐘解鎖'),
    el('p',profile.achievements.turretSkin?'副砲新外觀已解鎖':'副砲新外觀：累積 50 次反彈命中'));
  box.append(button('返回',{type:'closeShop'},send,'primary'));
  return box;
}
function homePanel(profile,send,notice,pilotId){
  const box=el('div',undefined,'home-grid'),left=el('div',undefined,'home-actions'),right=el('div',undefined,'home-details');
  const demoButton=button('火力試演',{type:'openDemo'},send);
  demoButton.hidden=true;
  const flight=el('section',undefined,'flight');
  const art=el('div',undefined,'crew');
  for(const id of pilotId?[pilotId]:['R11','R06','R01']){
    const image=portrait(id,'portraits');
    image.alt='';
    art.append(image);
  }
  flight.append(art,el('h2',pilotId?pilotText[pilotId].name:'守住紅線'),
    el('p',pilotId?pilotText[pilotId].tagline:'轉珠升級砲台。\n砲台自動射擊，\n攔截來襲敵機。'));
  left.append(el('div','BRICK CANNON','home-brand'),flight,
    button('開始遊戲',{type:'start'},send,'primary'),demoButton,
    button(pilotText.common.title+(pilotId?' · '+pilotText[pilotId].name:''),{type:'pilot',id:pilotId||'R01'},send,'pilot-open'),
    button('永久科技',{type:'openShop'},send,'tech-open'));
  right.append(el('h2','起始砲台'),el('p','零件 '+profile.parts,'parts-count'),
    el('p','最佳 '+(profile.normalBest?timeFmt(profile.normalBest.timeSec)+'　Lv.'+profile.normalBest.level:'尚無紀錄'),'best-record'));
  if(notice)right.append(el('p',notice,'warning'));
  const cannons=el('div',undefined,'cannon-row');
  for(const cannon of Object.values(CANNONS)){
    const locked=cannon.id==='rapid'&&!profile.achievements.rapid;
    const pick=button(cannon.name+(profile.selectedCannon===cannon.id?'（使用中）':''),{type:'selectCannon',id:cannon.id},send);
    pick.dataset.cannon=cannon.id;
    pick.setAttribute?.('aria-pressed',String(profile.selectedCannon===cannon.id));
    pick.disabled=locked;if(locked)pick.textContent+='（生存 10 分鐘解鎖）';
    cannons.append(pick);
  }
  const help=el('details',undefined,'controls-help');
  help.append(el('summary','操作說明'),el('p','移動後有 4 秒可連續換位。橫排或直排同色 3／4／5／6 連可得 3／5／8／12 XP，補珠後還能連鎖。'),
    el('p','每擊破 1 架敵機獲得 '+XP_PER_KILL+' XP。經驗研究與經驗加成只提高消珠經驗。'),
    el('p','拖曳戰場或按左右鍵，可暫時手動瞄準。WASD 移動，Enter 拿放，Esc 取消。手把按 X 切換轉珠，方向鍵移動，A 拿放，B 取消。'));
  right.append(cannons,help);
  box.append(left,right);
  return box;
}
function pilotPage(id,send,cannon){
  const t=pilotText[id],box=el('div',undefined,'pilot-page');
  const roster=el('div',undefined,'roster');
  for(const entry of Object.values(pilotData.characters)){
    const pick=button('',{type:'pilot',id:entry.id},send);
    pick.setAttribute('aria-label',entry.id+' '+pilotText[entry.id].name);
    pick.setAttribute('aria-pressed',String(entry.id===id));
    pick.append(portrait(entry.id,'hud'),el('span',entry.id));
    roster.append(pick);
  }
  box.style.setProperty('--accent',pilotData.characters[id].accent);
  const card=el('section',undefined,'pilot-card'),copy=el('div');
  copy.append(el('small',id+'  ·  '+CANNONS[cannon].name),el('h2',t.name),el('strong',t.skill),el('p',t.tagline));
  card.append(portrait(id,'portraits'),copy);
  box.append(el('h2',pilotText.common.title),roster,card,el('p',t.description),el('p',t.tip,'muted'),
    el('p','「'+t.quote+'」','pilot-quote'),button(pilotText.common.start,{type:'start'},send,'primary'),
    button('返回',{type:'pilotBack'},send));
  return box;
}
function pauseDetails(view,ui,send){
  const s=view.stats,box=el('div',undefined,'pause-details');
  box.append(el('p','生存 '+timeFmt(view.timeSec)+'　擊破 '+view.metrics.kills+'　Lv.'+view.level));
  if(view.pilot)box.append(el('p',pilotDetails(view),'paused-skill'));
  box.append(el('p','特殊能力 '+view.slots.length+'/'+SLOT_LIMIT,'slot-summary'));
  for(const source of view.slots){
    const card=catalog[view.evolved[source]??source];
    box.append(el('p',card.name+' · '+(card.type==='evolution'?'進化':'Lv.'+view.ranks[source]+'/'+card.maxRank),'owned'));
  }
  const rows=el('div',undefined,'stat-grid');
  const attrs=[['單發傷害',s.damage*s.shotDamageMultiplier],['每輪顆數',s.count],['貫穿',s.pierce],['反彈',s.bounce],
    ['冷卻（秒）',s.cd],['彈速',s.speed],['半徑',s.radius],['壽命（秒）',s.lifetime],
    ['暴擊率（%）',s.crit],['暴擊倍率',s.critPower],['尾擊倍率',s.finisher],['經驗倍率',s.xpMultiplier],['選卡張數',s.choiceCount]];
  for(const [name,value] of attrs)rows.append(el('span',name),el('strong',formatNumber(value)));
  box.append(rows,button('減少特效：'+(ui.reduced?'開':'關'),{type:'toggleReduced'},send));
  box.append(button('動態星海：'+(ui.skyOff?'關':'開'),{type:'toggleSky'},send));
  const details=el('details');
  details.append(el('summary','敵機生命與狀態'));
  for(const b of view.bricks.filter(b=>b.hp>0&&b.y+b.h>0).sort((a,b)=>b.y-a.y)){
    const states=[b.shield>0?'護盾 '+b.shield:'',b.kind==='armor'?'裝甲':'',
      b.status?.frozenUntil>=view.tick?'冰凍':b.status?.frost?.until>view.tick?'緩速':'',
      b.status?.burn?'燃燒':''].filter(Boolean);
    details.append(el('div','第 '+(b.column+1)+' 欄 · '+Math.ceil(b.hp)+' HP　'+states.join('、')));
  }
  box.append(details);
  return box;
}
function input(name,value,attrs={}){
  const node=el('input');
  node.name=name;node.value=String(value??'');
  Object.assign(node,attrs);
  return node;
}
function field(label,name,value,attrs){
  const row=el('label',label);
  row.append(input(name,value,attrs));
  return row;
}
function demoConfig(view,send,start=false){
  const preset=view.preset;
  const form=el('form',undefined,'demo-form');
  form.noValidate=true;
  form.append(
    field('等級標籤','level',preset.level,{type:'number',min:'1',step:'1'}),
    field('磚塊 HP','hp',preset.hp,{type:'number',min:'1',max:'100000',step:'1'}),
    field('生成間隔（秒）','interval',preset.interval,{type:'number',min:'0.25',max:'5',step:'0.05'}),
    field('CD 覆寫（秒，空白表示依等級）','cd',preset.cd??'',{type:'number',min:'0.1',max:'5',step:'0.01'})
  );
  const death=input('death',preset.death?'on':'',{type:'checkbox'});
  death.checked=preset.death!==false;
  const deathLabel=el('label','觸線即結束');deathLabel.append(death);form.append(deathLabel);
  const ranks=el('div',undefined,'demo-ranks');
  for(const card of Object.values(catalog)){
    const row=el('label',card.name);
    const rank=card.type==='evolution'&&preset.evolved?.[card.source]===card.id?1:preset.ranks[card.id]??0;
    row.append(input('rank-'+card.id,rank,{type:'number',min:'0',max:Number.isFinite(card.maxRank)?String(card.maxRank):'',step:'1'}));
    ranks.append(row);
  }
  form.append(ranks);
  const summary=el('p',undefined,'demo-summary'), warning=el('p',view.warning??'','warning');
  const apply=el('button',start?'測試開始':'套用並重開','primary');apply.type='submit';
  form.append(summary,warning,apply);
  function config(){
    const data=new FormData(form);
    const nextRanks={};
    for(const id of Object.keys(catalog))nextRanks[id]=Number(data.get('rank-'+id)||0);
    const evolved={};
    for(const card of Object.values(catalog))if(card.type==='evolution'&&nextRanks[card.id])evolved[card.source]=card.id;
    const cd=data.get('cd');
    return {
      id:'custom',name:preset.name,level:Number(data.get('level')),hp:Number(data.get('hp')),
      interval:Number(data.get('interval')),death:death.checked,cd:cd===''||cd==null?null:Number(cd),
      ranks:nextRanks,evolved};
  }
  function validate(){
    const candidate=config(),checked=validatePreset(candidate);
    const used=Object.values(catalog).filter(c=>c.type==='special'&&candidate.ranks[c.id]>0).length;
    summary.textContent='特殊能力 '+used+'/'+SLOT_LIMIT+'　｜　試演・不計獎勵';
    warning.textContent=checked.errors.join('；');apply.disabled=!checked.ok;
    return checked;
  }
  form.addEventListener('input',validate);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const checked=validate();
    if(checked.ok)send({type:start?'startDemo':'applyPreset',preset:checked.config});
  });
  // The form must be connected for FormData in all browsers; initial counts are already validated by the preset API.
  summary.textContent='特殊能力 '+Object.values(catalog).filter(c=>c.type==='special'&&(preset.ranks[c.id]??0)>0).length+'/'+SLOT_LIMIT+'　｜　試演・不計獎勵';
  return form;
}
function demoPage(id,send){
  const box=el('div',undefined,'demo-page');
  const presets=listPresets(),preset=presets.find(p=>p.id===id)??presets[0];
  box.append(el('h2','火力試演'),el('p','試演・不計獎勵','muted'));
  const choices=el('div',undefined,'preset-choices');
  for(const p of presets){
    const b=button(p.name,{type:'openDemo',preset:p.id},send);
    b.className='preset-'+p.id+(p.id===preset.id?' selected':'');choices.append(b);
  }
  box.append(choices,demoConfig({preset},send,true),button('返回',{type:'home'},send));
  return box;
}
export function syncUI(view,send,ui={}){
  const profile=ui.profile??{parts:0,tech:{damage:0,haste:0,xp:0,analysis:0},achievements:{bounceHits:0,turretSkin:false,rapid:false},selectedCannon:'normal',normalBest:null,warning:null};
  const notice=ui.notice??profile.warning;
  const running=view?.phase==='running';
  battleHUD(view);
  syncPilot(view,ui.reduced);
  $('pause').hidden=!running;
  text('level','Lv.'+(view?.level??1));text('time',timeFmt(view?.timeSec??0));text('kills','擊破 '+(view?.metrics.kills??0));
  const meter=$('xp'),max=view?.nextXp??xpForLevel(1),xp=view?.xp??0;
  if(meter.max!==(max>0?max:1))meter.max=max>0?max:1;
  if(meter.value!==(max>0?Math.min(xp,max):0))meter.value=max>0?Math.min(xp,max):0;
  text('xp-label',max>0?formatNumber(xp)+' / '+max+' XP':'—');
  if(view){
    const s=view.stats;
    const slots=view.slots.map(id=>catalog[view.evolved[id]??id]?.name??id);
    text('stats','砲彈 '+s.count+'　｜　單發傷害 '+formatNumber(s.damage*s.shotDamageMultiplier)+'　｜　反彈 '+s.bounce+'　｜　貫穿 '+s.pierce+'　｜　CD '+formatNumber(s.cd)+' 秒　｜　暴擊 '+s.crit+'%　｜　壽命 '+s.lifetime+' 秒　｜　特殊能力 '+slots.length+'/'+SLOT_LIMIT+(slots.length?'：'+slots.join('、'):''));
  }
  $('overlay').hidden=!!running;
  const speedOpen=!!running;
  const chrome=document.querySelector?.('.chrome');if(chrome)chrome.inert=!speedOpen;
  for(const selector of ['.status','.battle']){
    const node=document.querySelector?.(selector);if(node)node.inert=!running;
  }
  const key=view?(view.phase+':'+view.offerId+':'+(view.warning??'')+':'+(view.profileSummary?.award?.parts??'')+':'+ui.reduced+':'+ui.skyOff)
    :(ui.screen??'home')+':'+profile.parts+':'+profile.selectedCannon+':'+JSON.stringify(profile.tech)+':'+(notice??'')+':'+ui.demoPreset+':'+ui.pilotId;
  if(key===renderedKey){
    const status=$('panel')?.querySelector?.('[data-audio-status]');
    if(status&&ui.audio&&status.textContent!==ui.audio.status)status.textContent=ui.audio.status;
    return;
  }
  const previousKey=renderedKey;renderedKey=key;
  const panel=$('panel');
  const focusIndex=panel.contains?.(document.activeElement)
    ? [...panel.querySelectorAll('button')].indexOf(document.activeElement) : -1;
  panel.replaceChildren();
  panel.removeAttribute?.('aria-label');
  panel.removeAttribute?.('role');panel.removeAttribute?.('aria-modal');
  panel.className='panel '+(!view?'page-panel':view.phase==='choosing'?'choice-panel':view.phase==='over'?'result-panel':'pause-panel');
  if(panel.dataset)panel.dataset.screen=view?.phase??ui.screen??'home';
  if(!view&&ui.screen==='pilots'){
    panel.append(pilotPage(ui.pilotId,send,profile.selectedCannon));
  }else if(!view){
    panel.append(ui.screen==='shop'?shopPanel(profile,send,notice):ui.screen==='demo'?demoPage(ui.demoPreset,send):homePanel(profile,send,notice,ui.pilotId));
  }else if(view.phase==='paused'&&view.mode!=='demo'){
    panel.append(el('h2','遊戲暫停'),button('繼續遊戲',{type:'resume'},send,'primary'),button('重新開始',{type:'start'},send),button('回首頁',{type:'home'},send),pauseDetails(view,ui,send));
  }else if(view.phase==='paused'){
    panel.append(el('h2','試演暫停'),el('p','試演・不計獎勵','muted'),button('繼續遊戲',{type:'resume'},send,'primary'),
      button('重新開始',{type:'startDemo',preset:view.preset},send),button('回首頁',{type:'home'},send),pauseDetails(view,ui,send),demoConfig(view,send));
  }else if(view.phase==='choosing'){
    const title=el('h2','砲塔升級 Lv.'+view.level);
    const heading='升至 Lv.'+view.level+' · 從 '+view.offers.length+' 項選 1 項';
    title.setAttribute?.('aria-label',heading);
    title.tabIndex=-1;
    const intro=el('div',undefined,'choice-intro');
    const info=el('div',undefined,'offer-info');
    info.append(el('span','從 '+view.offers.length+' 項選 1 項'),
      el('span','特殊能力 '+view.slots.length+'/'+SLOT_LIMIT+(view.slots.length===SLOT_LIMIT?' 已滿':'')),
      el('span',(view.offerId===1?'下次可重抽 ':'重抽 ')+view.rerolls+' 次'));
    intro.append(title,info);
    panel.append(intro);
    const cards=el('div',undefined,'cards');
    cards.dataset.count=String(view.offers.length);
    for(const [index,c] of view.offers.entries()){
      const b=button('',{type:'pick',offerId:view.offerId,id:c.id},send,'card');
      b.dataset.cardId=c.id;
      b.dataset.kind=c.type;
      const type=c.type==='evolution'?'✦ 進化':c.type==='base'?'基礎':c.slotCost?'新・占1欄':'強化';
      const summary=el('div',undefined,'card-summary');
      const icon=el('span',undefined,'ability-icon pixel-icon');paintIcon(icon,c.id);summary.append(icon);
      const head=el('span',undefined,'card-head');
      const meta=el('span',undefined,'card-meta');
      meta.append(el('small',(index+1)+' '+type,'card-type'),
        el('small',c.type==='evolution'?'沿用原欄':'Lv.'+c.rank+'→'+c.nextRank,'card-rank'));
      head.append(el('span',c.name),meta);
      summary.append(head,el('b',cardChange(c.before,c.after)));
      const details=el('div',undefined,'card-details');
      details.append(el('small',c.description,'card-description'));
      if(c.requirement)details.append(el('small',c.requirement,'card-requirement'));
      b.append(summary,details);
      cards.append(b);
    }
    panel.append(cards);
    panel.append(el('p','向下看其餘選項','scroll-hint muted'));
    if(view.offerId>1){
      const reroll=button('重抽（剩餘 '+view.rerolls+' 次）',{type:'reroll',offerId:view.offerId},send,'primary');
      reroll.disabled=view.rerolls===0;panel.append(reroll);
    }
    panel.setAttribute?.('role','dialog');panel.setAttribute?.('aria-modal','true');
    panel.setAttribute?.('aria-label',title.textContent);
    text('announce',heading);
    title.focus?.();
  }else if(view.phase==='over'&&view.mode==='demo'){
    panel.append(el('h2','試演結束'),el('p','試演・不計獎勵。敵機已碰到紅線。'),resultRows(view,ui.record),
      button('再試一次',{type:'startDemo',preset:view.preset},send,'primary'),button('回首頁',{type:'home'},send));
  }else if(view.phase==='over'){
    panel.append(el('h2','遊戲結束'),el('p',timeFmt(view.timeSec),'result-time'));
    if(view.profileSummary?.award?.awarded&&(ui.previousBest==null||view.timeSec>ui.previousBest))panel.append(el('p','✦ 新紀錄','record-badge'));
    panel.append(resultRows(view,ui.record),button('再來一局',{type:'start'},send,'primary'),button('回首頁',{type:'home'},send));
  }
  if(ui.audio&&((!view&&ui.screen==='home')||view?.phase==='paused'))panel.append(audioControls(ui.audio,send));
  if(view?.phase==='paused'||view?.phase==='over'){
    panel.setAttribute?.('role','dialog');
    panel.setAttribute?.('aria-modal','true');
    panel.setAttribute?.('aria-label',panel.querySelector?.('h2')?.textContent??'遊戲操作');
  }
  if(!view||view.phase==='paused'||view.phase==='over'){
    const first=panel.querySelector?.('h2');
    if(first && previousKey?.split(':')[0]!==panel.dataset.screen){
      panel.scrollTop=0;
      first.tabIndex=-1;
      first.focus?.({preventScroll:true});
    }else if(focusIndex>=0){
      const buttons=[...panel.querySelectorAll('button')];
      const target=buttons[focusIndex];
      (target?.disabled?buttons.find(b=>!b.disabled&&!b.hidden):target)?.focus();
    }
  }
  if(view?.phase==='over')text('announce','遊戲結束，生存 '+timeFmt(view.timeSec)+'，等級 '+view.level);
  if(view?.phase==='running'&&previousKey?.startsWith('choosing:')){$('pause').focus?.();text('announce','升級完成，繼續生存');}
}

