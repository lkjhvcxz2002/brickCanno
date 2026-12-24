import {HZ} from './config.mjs';

export const captain = {
  duration:8*HZ, delays:[0,1.6*HZ,1.2*HZ,.5*HZ], counts:[0,2,4,8],
  speed:750, radius:7, turn:300*Math.PI/180/HZ, lifetime:3*HZ, limit:32,
  direct:.18, splash:.07, area:84
};
export const stars = {
  duration:8*HZ, perfect:10*HZ, extension:3*HZ, extensions:2, maximum:14*HZ,
  opening:12, chance:.35, deflection:12*Math.PI/180, limit:120,
  speed:760, radius:5, damage:.12, cooldown:Math.ceil(.12*HZ), area:64, hits:3
};
export const fleet = {
  duration:10*HZ, counts:[0,0,2,5,5], limit:24, delay:1.5*HZ,
  speed:820, radius:5, damage:[.12,.12,.08,.1], splash:.05, area:60, arc:.06,
  slow:HZ, rush:.6*HZ, rushDamage:.25
};

export function power(run){
  const s=run.stats;
  return s.damage*s.shotDamageMultiplier*s.count;
}

export function targets(run){
  return run.bricks.filter(b=>b.hp>0).sort((a,b)=>b.y+b.h-a.y-a.h||a.id-b.id);
}

export function activate(run,duration){
  const p=run.pilot;
  p.start=run.tick+1;
  p.end=p.start+duration;
  p.lockedHand=p.hand;
  p.bursts++;
}

export function signal(run,notice){
  const p=run.pilot;
  p.serial++;
  p.signalTick=run.tick;
  p.notice=notice;
}
