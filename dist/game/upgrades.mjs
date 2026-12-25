import { catalog } from './catalog.mjs';
import { random } from './rng.mjs';
import { BASE, SLOT_LIMIT } from './config.mjs';
import { cannonFor } from './profile.mjs';

export function startingStats(mode,profile) {
  const tech=mode==='normal'?profile?.tech:null;
  const cannon=cannonFor(profile,mode);
  return Object.freeze({...BASE,
    damage:cannon.damage*(1+.05*(tech?.damage??0)),
    cd:cannon.cd*(1-.02*(tech?.haste??0)),
    xpMultiplier:1+.03*(tech?.xp??0)
  });
}

export function derive(run) {
  const r=run.ranks;
  const start=run.startStats??BASE;
  return Object.freeze({
    ...start, choiceCount:5+(r.choice||0), xpMultiplier:(start.xpMultiplier??1)*(1+.2*(r.xp||0)),
    speed:Math.min(3600,BASE.speed*(1+.1*(r.bounce||0))), radius:BASE.radius*(1+.2*(r.size||0)),
    crit:Math.min(100,5+10*(r.crit||0)),
    critPower:1.5+.5*(r.crit||0), finisher:1+.3*(r.finisher||0), count:BASE.count+(r.count||0), pierce:BASE.pierce+(r.pierce||0),
    bounce:BASE.bounce+(r.bounce||0), damage:start.damage*(1+.5*(r.damage||0)),
    shotDamageMultiplier:1,
    cd:Math.max(.1, start.cd*.85**(r.haste||0)), lifetime:BASE.lifetime+(r.bounce||0)
  });
}

const round=n=>Number(n.toFixed(3));

const first=['bounce','pierce','count','damage','haste'];
export function eligible(run,card,gift=false) {
  if(!card || (run.ranks[card.id]||0)>=card.maxRank || run.evolved[card.id])return false;
  if(card.id==='haste' && run.stats.cd<=.1)return false;
  if(!Object.entries(card.requires).every(([id,rank])=>(run.ranks[id]||0)>=rank))return false;
  if(card.type==='evolution')return run.slots.includes(card.source) && !run.evolved[card.source];
  return gift || card.type!=='special' || run.slots.includes(card.id) || run.slots.length<SLOT_LIMIT;
}
function sample(run,pool) {
  const draw=list=>list.splice(Math.floor(random(run.rng,'cards')*list.length),1)[0];
  const legal=Object.keys(pool).sort().map(id=>pool[id]).filter(card=>eligible(run,card));
  const evolutions=legal.filter(card=>card.type==='evolution');
  const evolution=evolutions.length?draw(evolutions):null;
  const selected=evolution?[evolution]:[];
  const remaining=legal.filter(card=>card.type!=='evolution' && card.id!==evolution?.source);
  const owned=remaining.filter(card=>card.type==='special' && run.slots.includes(card.id));
  if(owned.length){
    const reserved=draw(owned);
    selected.push(reserved);
    remaining.splice(remaining.indexOf(reserved),1);
  }
  const count=run.stats.choiceCount;
  while(selected.length<count && remaining.length)selected.push(draw(remaining));
  if(!selected.length){
    const message='選卡池缺少合法選項：'+count;
    if(typeof location==='undefined'||['localhost','127.0.0.1'].includes(location.hostname))throw new Error(message);
    console.error(message);
  }
  for(let i=selected.length-1;i>0;i--){
    const j=Math.floor(random(run.rng,'cards')*(i+1));
    [selected[i],selected[j]]=[selected[j],selected[i]];
  }
  return selected;
}
function requirementText(card) {
  const entries=Object.entries(card.requires??{});
  if(!entries.length)return '';
  return '需'+entries.map(([id,rank])=>(catalog[id]?.name??id)+' Lv.'+rank).join('、');
}
export function offer(run,pool=catalog) {
  const selected=run.offerId===1?first.map(id=>pool[id]):sample(run,pool);
  return Object.freeze(selected.map(card=>{
    const {id,name,type,description,stat,suffix=''}=card;
    const rank=run.ranks[id]||0;
    const next=derive({startStats:run.startStats,ranks:{...run.ranks,[id]:rank+1}});
    const label=(stats,level)=>{
      if(id==='bounce')return stats.bounce+' 次 / '+round(stats.speed)+' / '+stats.lifetime+' 秒';
      if(id==='count')return stats.count+' 顆 / 單發 '+round(stats.damage*stats.shotDamageMultiplier)+' / 整輪 '+round(stats.damage*stats.shotDamageMultiplier*stats.count);
      if(id==='crit')return stats.crit+'% / '+round(stats.critPower)+' 倍';
      if(id==='blast')return level?round(30+10*level)+'% / 半徑 '+(72+12*level):'未取得';
      if(id==='chain')return level?level+' 層 / 60% 傷害':'未取得';
      if(id==='burn')return level?10*level+'% 傷害 × 4':'未取得';
      if(id==='lightning')return level?(1+level)+' 跳 / 45% 傷害':'未取得';
      if(id==='overload')return level?'每 3 擊追加 '+100*level+'% 傷害':'未取得';
      if(id==='frost')return level?'減速 '+20*level+'% / 2 秒':'未取得';
      if(id==='shatter')return level?'凍結目標傷害 × '+(1+.5*level):'未取得';
      if(id==='split')return level?(1+level)+' 顆 / 35% 傷害':'未取得';
      if(id==='momentum')return level?'每次反彈 +'+15*level+'% 直擊傷害':'未取得';
      if(id==='accelerate')return level?'每次反彈速度 +'+10*level+'%':'未取得';
      if(id==='aim')return level?'偏轉最多 '+15*level+'°':'未取得';
      if(id==='heavy')return level?'半徑 +'+50*level+'% / 速度 −'+10*level+'% / 傷害 +'+60*level+'%':'未取得';
      if(id==='charge')return level?'第 5 輪傷害 × '+(1+level)+' / 半徑 × 1.5':'未取得';
      if(id==='turret')return level?level+' 座 / 每座 1 發/秒':'未取得';
      if(id==='nova')return level?'直接爆炸凍結 1 秒':'冰霜彈 Lv.5';
      if(id==='plasma')return level?'120 單位 / 30% 傷害 / 0.25 秒':'閃電彈 Lv.5';
      if(id==='fission')return level?'額外 4 顆 / 25% 傷害':'爆裂彈 Lv.5';
      return stat?round(stats[stat])+suffix:String(level);
    };
    return Object.freeze({id,name,type,rank,nextRank:rank+1,description,
      slotCost:Number(type==='special'&&!run.slots.includes(id)),
      requirement:requirementText(card),
      before:label(run.stats,rank),
      after:label(next,rank+1)});
  }));
}
export function apply(run,id,pool=catalog) {
  if(run.phase!=='choosing'||!run.offers.some(c=>c.id===id)||!eligible(run,pool[id]))return false;
  const card=pool[id];
  if(card.type==='special'&&!run.slots.includes(id))run.slots.push(id);
  if(card.type==='evolution')run.evolved[card.source]=id;
  run.ranks[id]=(run.ranks[id]||0)+1;
  run.stats=derive(run);
  return true;
}
