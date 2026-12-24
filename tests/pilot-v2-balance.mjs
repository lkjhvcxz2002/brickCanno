import {createRun,step,dispatch} from '../dist/game/engine.mjs';
import {matches} from '../dist/game/orbs.mjs';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const next=Array.from({length:24},(_,a)=>Array.from({length:24},(_,i)=>i).filter(b=>
 Math.max(Math.abs(a%6-b%6),Math.abs(Math.floor(a/6)-Math.floor(b/6)))===1));
const cards=['blast','count','chain','damage','lightning','pierce','haste','bounce','heavy','xp','turret'];
function play(seed,role){
  const r=createRun({seed,pilotId:role});
  const p=r.pilot;
  let state=seed*374761393>>>0;
  function rand(n){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return Math.floor((state/4294967296)*n);
  }
  const bursts=[],levels=[],waits=[];
  let nextHand=0,max=0,peak=0,cleared=0,empty=0,ended=0;
  function move(){
    let best=-1,chosen;
    for(let i=0;i<128;i++){
      const cells=r.board.cells.slice(),path=[rand(24)],length=2+rand(11);
      for(let k=0;k<length;k++){
        const a=path.at(-1),options=next[a],dest=options[rand(options.length)];
        [cells[a],cells[dest]]=[cells[dest],cells[a]];
        path.push(dest);
      }
      const m=matches(cells);
      const hues=m.groups.map(g=>cells[g.indices[0]]);
      let objective;
      if(role==='R01')objective=hues.filter(c=>c===0).length;
      else if(role==='R25')objective=new Set(hues.filter(c=>!p.colors.includes(c))).size;
      else objective=m.combos===3?2:[2,4].includes(m.combos)?1:0;
      const score=objective*100+m.xp;
      if(score>best){best=score;chosen=path;}
    }
    for(const [i,index] of chosen.entries())dispatch(r,{type:i?'orbMove':'orbStart',index});
    dispatch(r,{type:'orbEnd'});
  }
  while(r.phase!=='over'&&r.tick<54000){
    if(r.phase==='choosing'){
      const id=cards.find(id=>r.offers.some(o=>o.id===id))??r.offers[0].id;
      dispatch(r,{type:'pick',offerId:r.offerId,id});
      continue;
    }
    if(r.tick>=nextHand&&r.board.phase==='idle'){
      move();
      nextHand=r.tick+480;
    }
    const last=p.end;
    step(r);
    if(p.bursts>bursts.length){
      bursts.push(p.hand);
      if(ended)waits.push((p.start-ended)/120);
    }
    if(last&&!p.end)ended=r.tick;
    const special=p.rockets?.length??p.copies??p.fighters.length;
    max=Math.max(max,special);
    peak=Math.max(peak,r.shots.length+special-(p.copies??0)+(p.bolts?.length??0)+(p.pods?.length??0)+(p.rush?.length??0));
    if(!r.bricks.length){
      if(!empty)cleared++;
      empty++;
    }else empty=0;
    if(r.tick===43200||r.tick===50400)levels.push(r.level);
  }
  assert.equal(r.metrics.kills,r.metrics.killXp);
  return {seed,role,seconds:r.tick/120,level:r.level,levels,bursts,waits,max,peak,cleared};
}
const rows=[];
for(const role of ['R01','R06','R25']){
  for(let seed=1;seed<=10;seed++)rows.push(play(seed,role));
  console.log(role,rows.at(-1));
  await writeFile('evidence/pilots-v2/balance.json',JSON.stringify(rows,null,2));
}
