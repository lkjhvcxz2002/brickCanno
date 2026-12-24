// 純判定範例。傳入已由原遊戲認定的首消群組，不另寫配對器。
// cells 為 6×4 珠盤的 0-based row-major 索引，敵機欄位 lane 為 1-based。
import { readFileSync } from 'node:fs'
const data = JSON.parse(readFileSync(new URL('../data/characters.json', import.meta.url)))
const config = id => data.characters[id].params
export function firstWave(id, state, {groups, committed=true, blast=0, roundDamage=0, enemies=[]}) {
  const out = {state:{...state}, rounds:0}
  if (!committed) return out
  const p = config(id)
  const red = groups.filter(g=>g.color==='red').length
  switch (id) {
    case 'R01':
      out.rounds = Math.min(red,p.limit)
      if (red) {
        out.blast = Math.max(blast,p.minBlast)
        out.radiusMultiplier = red >= p.wideAt ? p.radiusMultiplier : 1
      }
      break
    case 'R06': {
      const n = groups.length === p.target ? (state.streak??0)+1 : 0
      out.rounds = n === p.cycle ? p.finisher : Number(n>0)
      out.state.streak = n % p.cycle
      break
    }
    case 'R11': {
      const mask = Array(24)
      for (const g of groups) for (const i of g.cells) mask[i]=g.color
      out.columns = []
      for(let x=0;x<6 && out.columns.length<p.maxBeams;x++) {
        if (mask[x] && [6,12,18].every(d=>mask[x+d]===mask[x])) out.columns.push(x+1)
      }
      const lanes = new Set(out.columns.flatMap(x=>p.lanes[x-1]))
      const ids = new Set(enemies.filter(e=>e.alive && lanes.has(e.lane)).map(e=>e.id))
      out.hits = Array.from(ids, enemyId=>({enemyId,rawDamage:roundDamage*p.multiplier}))
      break
    }
    case 'R16': {
      const n = state.charge??0
      out.rounds = red ? p.rounds[n] : 0
      out.state.charge = red ? 0 : Math.min(p.cap,n+Number(groups.length>0))
      break
    }
    case 'R25': break // 改走 XP 帳本
    default: throw new RangeError('unknown pilot')
  }
  return out
}
export const milestones = upgrades => Math.floor(upgrades/config('R25').interval)
// 只分攤該批的珠數，不改 XP。權重用整數最小經驗單位，最後一段可為未滿五級的新期。
export function splitCounts(counts, weights) {
  const total=weights.reduce((a,b)=>a+b,0)
  if(!weights.length || !weights.every(w=>Number.isSafeInteger(w)&&w>=0) || !Number.isSafeInteger(total)) throw RangeError('weights')
  const slices=weights.map(()=>({}))
  for(const color of config('R25').tieOrder) {
    const n=counts[color]??0
    if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(n*total)) throw RangeError('counts')
    const order = weights.map((w,i)=>{
      slices[i][color] = total ? Math.floor(n*w/total) : i===0?n:0
      return {i,rem:total ? n*w%total : 0}
    }).sort((a,b)=>b.rem-a.rem||a.i-b.i)
    const left=n-slices.reduce((a,s)=>a+s[color],0)
    for(let k=0;k<left;k++) slices[order[k].i][color]++
  }
  return slices
}
// status 回傳 'ok'、'max'、'blocked' 或 'missing'。由本機能力表決定上限與前置。
export function evolution(counts,status) {
  const p=config('R25')
  const ranked=p.tieOrder.filter(c=>counts[c]>0).sort((a,b)=>counts[b]-counts[a]||p.tieOrder.indexOf(a)-p.tieOrder.indexOf(b))
  for(const color of ranked) {
    const [base,advanced]=p.paths[color]
    const s=status(base)
    if(s==='ok') return {color,skill:base}
    if(s==='max' && advanced && status(advanced)==='ok') return {color,skill:advanced}
  }
  return null
}
