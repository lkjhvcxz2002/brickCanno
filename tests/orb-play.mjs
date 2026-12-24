import assert from 'node:assert/strict';
import {matches} from '../dist/game/orbs.mjs';

// Choose only from the visible board. Use pointer input to exercise the same
// swap, gravity and upgrade path as a player, including cascades.
export async function makeMatch(page, fixedPair) {
  const grid=page.locator('#orb-grid');
  const cells=(await grid.getAttribute('data-cells')).split('').map(Number);
  const options=[];
  for(let i=0;i<24;i++){
    for(const j of [i+1,i+6]){
      if(j>=24 || (j===i+1 && i%6===5))continue;
      const copy=cells.slice();
      [copy[i],copy[j]]=[copy[j],copy[i]];
      const {xp}=matches(copy);
      if(xp)options.push({pair:[i,j],xp});
    }
  }
  assert.ok(options.length);
  const [a,b]=fixedPair??options.sort((a,b)=>b.xp-a.xp)[0].pair;
  const rect=await grid.boundingBox();
  const point=i=>[rect.x+(i%6+.5)*rect.width/6,rect.y+(Math.floor(i/6)+.5)*rect.height/4];
  await page.mouse.move(...point(a));
  await page.mouse.down();
  await page.mouse.move(...point(b));
  await page.mouse.up();
  for(let i=0;i<30;i++){
    await page.evaluate(()=>testFrames(4));
    if(await grid.getAttribute('data-phase')==='idle')break;
  }
  assert.equal(await grid.getAttribute('data-phase'),'idle');
}
