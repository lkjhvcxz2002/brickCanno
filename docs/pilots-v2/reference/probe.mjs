// Design probe only. Run from docs/pilots-v2/reference inside the project.
import {createBoard,matches,orbAction,advanceBoard} from '../../../dist/game/orbs.mjs';
const next=Array.from({length:24},(_,a)=>Array.from({length:24},(_,i)=>i).filter(b=>
 Math.max(Math.abs(a%6-b%6),Math.abs(Math.floor(a/6)-Math.floor(b/6)))===1));
function tryRun(seed,role,budget){
  const b=createBoard(seed),colors=new Set();
  let state=seed*374761393>>>0,charge=0,saved=false;
  function rand(n){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return Math.floor((state/4294967296)*n);
  }
  for(let turn=1;turn<=12;turn++){
    let best=-1,chosen;
    for(let i=0;i<budget;i++){
      const cells=b.cells.slice(),path=[rand(24)],length=2+rand(11);
      for(let k=0;k<length;k++){
        const a=path.at(-1),options=next[a],dest=options[rand(options.length)];
        [cells[a],cells[dest]]=[cells[dest],cells[a]];
        path.push(dest);
      }
      const m=matches(cells);
      const hues=m.groups.map(g=>cells[g.indices[0]]);
      let objective;
      if(role==='R01')objective=hues.filter(c=>c===0).length;
      else if(role==='R25')objective=new Set(hues.filter(c=>!colors.has(c))).size;
      else objective=m.combos===3?2:[2,4].includes(m.combos)?1:0;
      const score=objective*100+m.xp;
      if(score>best){best=score;chosen={path,hues};}
    }
    const {path,hues}=chosen;
    for(const [i,index] of path.entries())orbAction(b,{type:i?'orbMove':'orbStart',index});
    orbAction(b,{type:'orbEnd'});
    if(role==='R01')charge+=hues.filter(c=>c===0).length;
    if(role==='R06-energy'){
      if(hues.length===3)charge++;
      else if([2,4].includes(hues.length))charge+=.5;
    }else if(role.startsWith('R06')){
      if(hues.length===3)charge++;
      else if(role==='R06-grace'&&charge&&!saved&&[2,4].includes(hues.length))saved=true;
      else {charge=0;saved=false;}
    }
    while(b.timer){
      if(b.phase==='clear'&&b.timer===1)colors.add(b.cells[b.cleared[0]]);
      advanceBoard(b);
    }
    if(role==='R25'?colors.size===4:charge>=3)return turn;
  }
  return 13;
}
for(const budget of [32,128]){
  for(const role of ['R01','R06','R06-grace','R06-energy','R25']){
    const sample=Array.from({length:100},(_,i)=>tryRun(i+1,role,budget)).sort((a,b)=>a-b);
    console.log({budget,role,p50:sample[49],p90:sample[89],in3:sample.filter(t=>t<=3).length,
      misses:sample.filter(t=>t>12).length});
  }
}
