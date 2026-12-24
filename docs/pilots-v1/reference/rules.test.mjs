import test from 'node:test'
import assert from 'node:assert/strict'
import { firstWave, milestones, splitCounts, evolution } from './rules.mjs'
import { readFileSync } from 'node:fs'
const red={color:'red',cells:[0,1,2]}, blue={color:'blue',cells:[6,7,8]}, green={color:'green',cells:[12,13,14]}
const tri=[red,blue,green]
const fire=(id,groups,state={},extra={})=>firstWave(id,state,{groups,...extra})
const eq=assert.deepEqual
test('R01 一組六紅仍只加一輪且最低爆裂一級',()=>{
  eq(fire('R01',[{color:'red',cells:[0,1,2,3,4,5]}]),{rounds:1,state:{},blast:1,radiusMultiplier:1})
})
test('R01 拆紅、繼承高級爆裂、雙倍半徑',()=>{
  eq(fire('R01',[red,{color:'red',cells:[12,13,14]}],{},{blast:4}),{rounds:2,state:{},blast:4,radiusMultiplier:2})
})
test('R01 四組封頂，非紅不加射',()=>{
  eq(fire('R01',[0,3,6,9].map(()=>red)).rounds,3)
  eq(fire('R01',[blue]).rounds,0)
})
test('R06 三次累計五輪，第四次重新計數',()=>{
  let state={}
  eq([tri,tri,tri,tri].map(g=>{const o=fire('R06',g,state);state=o.state;return o.rounds}),[1,1,3,1])
  eq(state.streak,1)
})
test('R06 只讀首消，2+1 不算，3+2 算',()=>{
  eq(fire('R06',[red,blue],{streak:2},{cascade:[green]}).rounds,0)
  eq(fire('R06',tri,{streak:2},{cascade:[red,blue]}).rounds,3)
})
test('R06 0C、4C 中斷，取消不斷',()=>{
  for(const g of [[],[...tri,blue]]) eq(fire('R06',g,{streak:2}).state.streak,0)
  eq(fire('R06',[],{streak:2},{committed:false}).state.streak,2)
})
const col=x=>[x-1,x+5,x+11,x+17]
const row=(...cols)=>[{color:'blue',cells:cols.flatMap(col)}]
const enemies=[1,2,2,3,4,5,6,7,8,9].map((lane,i)=>({id:i,lane,alive:true}))
const beam=g=>fire('R11',g,{},{enemies,roundDamage:2*6.125})
test('R11 共用一組的兩直行，重疊敵機只受擊一次，同欄多架都命中',()=>{
  const b=beam(row(1,2));eq(b.columns,[1,2]);eq(b.hits.map(h=>h.enemyId),[0,1,2,3])
  assert.ok(b.hits.every(h=>h.rawDamage===18.375))
})
test('R11 左至右上限三道，最右可達第九敵欄',()=>{
  eq(beam(row(6,2,3,5)).columns,[2,3,5])
  eq(beam(row(6)).hits.map(h=>h.enemyId),[8,9])
})
test('R11 混色、缺格、無存活目標',()=>{
  eq(beam([red,blue,green,{color:'red',cells:[18,19,20]}]).columns,[])
  eq(beam([{color:'blue',cells:[0,6,12]}]).hits,[])
  eq(fire('R11',row(1),{},{enemies:[{id:9,lane:1,alive:false}]}).hits,[])
})
test('R16 每手最多一層，無效首消不蓄力，天降紅不釋放',()=>{
  eq(fire('R16',[blue,green],{charge:2},{cascade:[red]}).state.charge,3)
  eq(fire('R16',[],{charge:3}).state.charge,3)
  eq(fire('R16',[blue],{charge:5}).state.charge,5)
})
test('R16 多組紅只釋放一次，逐層核算',()=>{
  for(const [charge,rounds] of [0,1,2,3,4,7].entries()) eq(fire('R16',[red,red],{charge}),{rounds,state:{charge:0}})
})
test('R25 從 Lv.1 起，第 5 與第 10 次升級結算',()=>{
  eq([0,4,5,9,10,12].map(milestones),[0,0,1,1,2,2])
})
const choose=(counts,st={})=>evolution(counts,id=>st[id]??'ok')
test('R25 四色映射，平手固定順位，不獎勵零顆顏色',()=>{
  for (const [c,k] of Object.entries({red:'blast',blue:'frost',yellow:'lightning',green:'split'})) eq(choose({[c]:4}).skill,k)
  eq(choose({blue:6,red:6}).skill,'blast')
  eq(choose({}),null)
})
test('R25 滿級先取合法進階，否則換色，無合法獎勵回空',()=>{
  eq(choose({yellow:9,blue:7},{lightning:'max'}).skill,'overload')
  eq(choose({green:8,blue:5},{split:'max',fission:'blocked'}).skill,'frost')
  eq(choose({red:4},{blast:'max',chain:'missing'}),null)
})
test('R25 跨期按色分攤，平餘數歸前期',()=>{
  const a=splitCounts({red:5,blue:3,yellow:2},[30,70])
  eq(a.map(s=>[s.red,s.blue,s.yellow]),[[2,1,1],[3,2,1]])
  eq(splitCounts({blue:3},[0])[0].blue,3)
})
test('R25 大量跨期每色守恆',()=>{
  for(let n=0;n<100;n++) for(const w of [[1,1,1],[30,70],[1,2,40,5],[2,0,9]]){
    const s=splitCounts({yellow:n},w)
    eq(s.reduce((acc,o)=>acc+o.yellow,0),n)
    assert.ok(s.every(o=>Number.isInteger(o.yellow)&&o.yellow>=0))
  }
})
test('五組 ID、檔案、文字與技能圖示可配對',()=>{
  const get=p=>readFileSync(new URL('../'+p,import.meta.url))
  const c=JSON.parse(get('data/characters.json')).characters,t=JSON.parse(get('data/zh-TW.json'))
  eq(Object.keys(c),['R01','R06','R11','R16','R25'])
  for(const [id,r] of Object.entries(c)){
    assert.equal(id,r.id)
    assert.equal(get(r.portrait).toString('hex',0,8),'89504e470d0a1a0a')
    assert.ok(get(r.icon).toString().includes(t[id].skill))
    for(const k of ['name','tagline','description','tip','quote','hud','detail','portraitAlt'])assert.ok(t[id][k])
  }
})
