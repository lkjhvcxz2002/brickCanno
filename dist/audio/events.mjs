const key=e=>[e.tick,e.sourceId,e.targetId,e.hits].join(':');
export function cues(events,rapid=false){
  const result=[],seen=new Set(),damage=new Map(),kills=new Set(),fissions=new Set();
  for(const e of events){
    if(e.type==='damage'&&(!e.tags?.length||e.tags[0]==='pilot'))damage.set(key(e),e);
    if(e.type==='kill'&&(!e.tags?.length||e.tags[0]==='pilot'))kills.add(key(e));
    if(e.tags?.includes('fission'))fissions.add(e.rootId);
  }
  function add(name,e,group=name){
    if(seen.has(group))return;seen.add(group);
    result.push({name,x:e.visual?.target?.x??e.visual?.center?.x??e.visual?.x,sub:e.shotKind==='sub'});
  }
  for(const e of events){
    const a=e.audio??{},tag=e.tags?.[0],v=e.visual??{};
    if(e.type==='fire'){
      if(e.shotKind==='main')add(a.charged?'charge':a.heavy?'heavy':rapid?'rapid':'fire',e,'volley');
      else if(e.shotKind==='turret')add('turret',e,'turret:'+e.sourceId);
      else if(tag==='pilot')add('turret',e,'pilot-volley');
      else if(tag==='fission'||tag==='split'&&!fissions.has(e.rootId))add(tag,e,tag+e.rootId);
    }
    if(e.type==='hit'){
      const d=damage.get(key(e));
      const group=tag==='pilot'?'pilot-hit':key(e);
      if(!d)add(a.shieldBreak?'shieldBreak':'shield',e,group);
      else if(!kills.has(key(e)))add(v.shatter?'shatter':({armor:'armor',enhanced:'strong',regen:'regen'}[d.visual?.target?.kind]??'hit'),e,group);
      if(d&&v.critical)add('critical',e);
      if(d&&v.pierce)add('pierce',e);
      if(a.burn)add('burn',e);
      if(a.frost)add(a.freeze?'freeze':'frost',e);
      if(d&&a.momentum)add('momentum',e);
    }
    if(e.type==='kill'&&v.target?.kind!=='bomb'){
      const material=v.target?.kind;
      add(v.shatter?'shatter':material==='gold'?'gold':material==='armor'?'armorKill':material==='enhanced'?'strongKill':material==='regen'?'regenKill':'kill',e,tag==='pilot'?'pilot-kill':'kill:'+e.targetId);
    }
    if(e.type==='bounce')add(a.aim?'aim':a.accelerate?'accelerate':'bounce',e);
    if(e.type==='starburst')add('nova',e);
    if(e.type==='explosion')add(tag==='bomb'?'bomb':e.depth?'chain':e.nova?'nova':'blast',e,'explosion:'+e.depth+':'+tag);
    if(e.type==='damage'&&['lightning','overload','plasma','burn'].includes(tag))add(tag==='burn'?'ember':tag,e);
  }
  return result;
}
