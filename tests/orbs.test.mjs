import assert from 'node:assert/strict';
import test from 'node:test';
import {createRun, dispatch, getView, step} from '../dist/game/engine.mjs';
import {createBoard, advanceBoard, matches, hasMove, orbAction, CLEAR_TICKS, FALL_TICKS, DRAG_LIMIT_MS, comboMultiplier} from '../dist/game/orbs.mjs';
import {derive} from '../dist/game/upgrades.mjs';

const grid = () => Array.from({length:24}, (_,i) => (i%6 + Math.floor(i/6)) % 4);
function perform(run, from, ...path) {
  assert.equal(dispatch(run,{type:'orbStart',index:from}),true);
  for (const index of path) assert.equal(dispatch(run,{type:'orbMove',index}),true);
  assert.equal(dispatch(run,{type:'orbEnd'}),true);
}

test('all starting boards have four rows, six columns, no free XP and a playable move',()=>{
  for (let seed=0;seed<500;seed++) {
    const board=createBoard(seed);
    assert.equal(board.cells.length,24);
    assert.ok(board.cells.every(color=>[0,1,2,3].includes(color)));
    assert.equal(matches(board.cells).xp,0);
    assert.ok(hasMove(board.cells));
    assert.deepEqual(createBoard(seed),board);
  }
});
test('straight lines award 3/5/8/12 and crossing matches count each orb once',()=>{
  for(const [length, xp] of [[3,3],[4,5],[5,8],[6,12]]) {
    const cells=grid();
    cells.fill(2,0,length);
    assert.equal(matches(cells).xp,xp);
  }
  const cross=grid();
  for(const i of [2,7,8,9,14])cross[i]=0;
  assert.equal(matches(cross).xp,5);
  assert.equal(matches(cross).combos,1);
  assert.deepEqual(matches(cross).indices.sort((a,b)=>a-b),[2,7,8,9,14]);
  const diagonal=grid();
  diagonal[0]=diagonal[7]=diagonal[14]=2;
  assert.equal(matches(diagonal).xp,0);
});
test('separate matches count as separate combos regardless of color or length',()=>{
  const redYellow=[0,0,0,3,3,3, 1,2,1,2,0,1, 2,3,2,3,1,2, 3,1,3,0,2,0];
  const redBlue=[0,0,0,2,3,2, 1,1,1,1,0,3, 2,3,2,3,1,2, 3,2,3,0,2,0];
  const sameColor=redYellow.map((color,index)=>index<6&&color===3?0:color);
  assert.equal(matches(redYellow).combos,2);
  assert.equal(matches(redYellow).xp,6);
  assert.equal(matches(redBlue).combos,2);
  assert.equal(matches(redBlue).xp,8);
  assert.equal(matches(sameColor).combos,1);
  const separateRed=[0,0,0,2,3,2, 1,2,1,2,0,1, 2,3,2,3,1,2, 0,0,0,1,2,3];
  assert.equal(matches(separateRed).combos,2);
  const board=createBoard(42);
  board.cells=redYellow.slice();
  [board.cells[2],board.cells[3]]=[board.cells[3],board.cells[2]];
  assert.equal(matches(board.cells).combos,0);
  orbAction(board,{type:'orbStart',index:2});
  orbAction(board,{type:'orbMove',index:3});
  orbAction(board,{type:'orbEnd'});
  assert.equal(board.combo,1);
  assert.equal(board.waveXp,3);
  assert.deepEqual(board.cleared,[0,1,2]);
  const originalCells=board.cells.slice();
  const seedBefore=board.seed;
  for(let i=0;i<CLEAR_TICKS;i++)assert.equal(advanceBoard(board),0);
  assert.equal(board.phase,'clear');
  assert.equal(board.combo,2);
  assert.equal(board.waveXp,3);
  assert.equal(board.earned,6);
  assert.deepEqual(board.removed,[0,1,2]);
  assert.deepEqual(board.cleared,[3,4,5]);
  assert.deepEqual(board.cells,originalCells);
  assert.equal(board.seed,seedBefore);
  for(let i=0;i<CLEAR_TICKS;i++)advanceBoard(board);
  assert.equal(board.phase,'fall');
  assert.notEqual(board.seed,seedBefore);
});
test('combo bonus begins on the fourth group and compounds per group',()=>{
  for(const combo of [1,2,3])assert.equal(comboMultiplier(combo),1);
  assert.equal(comboMultiplier(4),1.33);
  assert.ok(Math.abs(comboMultiplier(5)-1.7689)<1e-9);
  assert.ok(Math.abs(comboMultiplier(6)-2.352637)<1e-9);
  const board=createBoard(42);
  board.cells=[0,0,0,1,1,1, 2,2,2,3,3,3, 1,1,1,0,0,0, 3,2,3,2,3,2];
  orbAction(board,{type:'orbStart',index:0});
  orbAction(board,{type:'orbEnd'});
  const expected=[3,3,3,3.99,5.3067,7.057911];
  for(const [index,xp] of expected.entries()){
    assert.equal(board.combo,index+1);
    assert.equal(board.waveXp,xp);
    assert.ok(Math.abs(board.earned-expected.slice(0,index+1).reduce((sum,n)=>sum+n,0))<1e-8);
    for(let i=0;i<CLEAR_TICKS;i++)advanceBoard(board);
  }
  assert.equal(board.phase,'fall');
  assert.equal(board.combo,6);
});
test('drag swaps the entire path, rejects teleport and restores original board on cancel',()=>{
  const b=createBoard(42), original=b.cells.slice();
  assert.equal(orbAction(b,{type:'orbStart',index:-1}),false);
  assert.equal(orbAction(b,{type:'orbStart',index:5}),true);
  for(const index of [6,18,24,5,NaN])assert.equal(orbAction(b,{type:'orbMove',index}),false);
  for(const index of [11,16,15,14])assert.equal(orbAction(b,{type:'orbMove',index}),true);
  assert.equal(b.cells[14],original[5]);
  assert.equal(b.cells[5],original[11]);
  assert.equal(orbAction(b,{type:'orbCancel'}),true);
  assert.deepEqual(b.cells,original);
  assert.equal(b.moves,0);
  orbAction(b,{type:'orbStart',index:0});
  orbAction(b,{type:'orbEnd'});
  assert.equal(advanceBoard(b),0);
  assert.equal(b.total,0);
});
test('gravity preserves survivors and the same seed reproduces cascades',()=>{
  const board=createBoard(42);
  for(const action of [{type:'orbStart',index:7},{type:'orbMove',index:13},{type:'orbEnd'}])orbAction(board,action);
  assert.equal(board.phase,'clear');
  assert.equal(board.waveXp,3);
  assert.equal(board.timer,CLEAR_TICKS);
  const copy=structuredClone(board), before=board.cells.slice(), removed=board.cleared;
  while(board.phase==='clear')advanceBoard(board);
  assert.equal(board.phase,'fall');
  assert.equal(board.timer,FALL_TICKS);
  for(let col=0;col<6;col++){
    const survivors=before.filter((_,i)=>i%6===col&&!removed.includes(i));
    const column=board.cells.filter((_,i)=>i%6===col);
    assert.deepEqual(column.slice(4-survivors.length),survivors);
  }
  while(board.phase==='fall')advanceBoard(board);
  assert.equal(board.combo,2);
  assert.equal(board.waveXp,5);
  assert.equal(board.earned,8);
  while(board.timer)advanceBoard(board);
  while(copy.timer)advanceBoard(copy);
  assert.deepEqual(board,copy);
  assert.equal(board.earned,8);
  assert.equal(board.combo,2);
  assert.equal(matches(board.cells).xp,0);
  assert.equal(board.cells.length,24);
  assert.ok(hasMove(board.cells));
});
test('without enemies, completed moves grant XP, queue levels and never share combat RNG',()=>{
  const r=createRun({seed:42});
  r.controls.spawn=false;r.bricks=[];
  const before=structuredClone(r.rng);
  assert.throws(()=>{getView(r).board.cells[0]=3;},TypeError);
  perform(r,7,13);
  assert.equal(r.xp,0);
  assert.equal(dispatch(r,{type:'orbStart',index:1}),false);
  while(r.board.timer)step(r);
  assert.equal(r.phase,'running');assert.equal(r.level,1);assert.equal(r.xp,8);
  perform(r,2,3);
  while(r.board.timer)step(r);
  assert.equal(r.phase,'choosing');assert.equal(r.level,2);
  assert.equal(r.xp,2);assert.equal(r.board.phase,'idle');
  assert.deepEqual(r.rng,before);
  assert.equal(dispatch(r,{type:'orbStart',index:1}),false);
  assert.equal(dispatch(r,{type:'pick',offerId:r.offerId,id:'damage'}),true);
  assert.equal(r.level,2);assert.equal(r.xp,2);assert.equal(r.phase,'running');
  assert.equal(r.stats.damage,8.75);
});
test('XP tech and bonus cards scale matched orbs exactly once',()=>{
  const r=createRun({profile:{tech:{xp:2}}});
  r.ranks.xp=1;r.stats=derive(r);
  perform(r,2,3);
  for(let i=0;i<100&&r.phase==='running';i++)step(r);
  assert.ok(Math.abs(r.xp-3*1.06*1.2)<1e-9);
  assert.equal(r.level,1);
});
test('pause cancels a drag, freezes refill and blocks new moves in demo and after death',()=>{
  const r=createRun(), initial=r.board.cells.slice();
  dispatch(r,{type:'orbStart',index:2});dispatch(r,{type:'orbMove',index:3});
  step(r);assert.equal(r.metrics.mainShots,1);
  dispatch(r,{type:'pause'});assert.deepEqual(r.board.cells,initial);
  assert.equal(dispatch(r,{type:'orbEnd'}),false);
  dispatch(r,{type:'resume'});perform(r,2,3);step(r);dispatch(r,{type:'pause'});
  const snapshot=structuredClone(r.board);
  for(let i=0;i<90;i++)step(r);
  assert.deepEqual(r.board,snapshot);
  dispatch(r,{type:'resume'});r.bricks[0].y=845;step(r);
  assert.equal(r.phase,'over');assert.equal(r.xp,0);
  assert.equal(dispatch(r,{type:'orbStart',index:1}),false);
  const demo=createRun({mode:'demo',preset:'stars'});
  assert.equal(dispatch(demo,{type:'orbStart',index:1}),false);
});
test('drag timeout starts on first swap, never resets on later swaps, and settles only once',()=>{
  const r=createRun({seed:42});
  r.controls.spawn=false;r.bricks=[];
  assert.ok(dispatch(r,{type:'orbStart',index:2}));
  assert.equal(r.board.dragRemaining,null);
  assert.equal(dispatch(r,{type:'orbTick',elapsedMs:20000}),false);
  assert.ok(dispatch(r,{type:'orbMove',index:3}));
  assert.equal(r.board.dragRemaining,DRAG_LIMIT_MS);
  assert.ok(dispatch(r,{type:'orbTick',elapsedMs:1000}));
  assert.ok(dispatch(r,{type:'orbMove',index:2}));
  assert.ok(dispatch(r,{type:'orbMove',index:3}));
  assert.equal(r.board.dragRemaining,3000);
  assert.ok(dispatch(r,{type:'orbTick',elapsedMs:2999}));
  assert.equal(r.board.phase,'drag');assert.equal(r.board.dragRemaining,1);
  assert.ok(dispatch(r,{type:'orbTick',elapsedMs:1}));
  assert.equal(r.board.phase,'clear');assert.equal(r.board.dragRemaining,null);
  assert.equal(r.board.timedOut,true);assert.equal(r.board.moves,1);
  assert.equal(dispatch(r,{type:'orbEnd'}),false);
  assert.equal(dispatch(r,{type:'orbMove',index:2}),false);
  while(r.board.timer)step(r);
  assert.equal(r.xp,3);assert.equal(r.board.moves,1);
  assert.ok(dispatch(r,{type:'orbStart',index:1}));
  dispatch(r,{type:'orbMove',index:7});
  assert.equal(r.board.dragRemaining,DRAG_LIMIT_MS);
  dispatch(r,{type:'orbCancel'});
  assert.equal(r.board.dragRemaining,null);assert.equal(r.board.timedOut,false);
});
