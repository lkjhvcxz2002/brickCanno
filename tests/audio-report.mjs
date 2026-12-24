import assert from 'node:assert/strict';
import {readFile,writeFile,stat} from 'node:fs/promises';

const base = new URL('../evidence/p3.6/stress/',import.meta.url);
const load = async path => JSON.parse(await readFile(new URL(path, base), 'utf8'));
const suite = await load('results.json');
const names = {stars:'滿天星',nuke:'核彈',tesla:'電磁機關砲',ricochet:'永動彈射',icefire:'冰火爆破'};
assert.equal(suite.duration,60);
assert.equal(suite.rows.length,20);
for (const folder of process.argv.slice(2)) {
  const retry = await load(folder+'/results.json');
  assert.equal(retry.duration,60);
  assert.equal(retry.browser,suite.browser);
  for(const row of retry.rows) {
    const index = suite.rows.findIndex(item=>item.label===row.label);
    assert.ok(index>=0);
    suite.rows[index]={...row,folder};
  }
}
const table = [
  '# 五套試演混音壓測',
  '',
  'Chromium '+suite.browser+'，各組 60 秒。幀間隔和主執行緒每幀工作時間採第 95 百分位，單位為毫秒。音源峰值由實際起訖排程計算，捨棄數為限流或超出混音預算的音效請求。點選「開」可播放該組錄音。',
  '',
  '| 試演 | 倍速 | 聲音 | 秒數 | FPS | 幀間隔 p95 | 工作 p95 | >100ms 幀 | droppedMs | 音源峰值 | 播放 | 捨棄 | dBFS |',
  '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'
];
for(const [id,name] of Object.entries(names)){
  for(const speed of [1,3])for(const muted of [true,false]){
    const r=suite.rows.find(item=>item.preset===id && item.speed===speed && item.muted===muted);
    assert.ok(r?.passed && r.elapsedMs>=60000 && r.elapsedMs<62000 && r.meter.clipped===0 && r.afterPause.active===0);
    assert.ok(r.scheduledVoicePeak<=16 && r.voices.peak<=16 && r.meter.samples>0 && r.errors.length===0);
    const clip=(r.folder?r.folder+'/':'')+r.label+'.webm';
    if(!muted)assert.ok((await stat(new URL(clip,base))).size>10000);
    const row=[name,speed+'×',muted?'關':'[開]('+clip+')',(r.elapsedMs/1000).toFixed(3),r.fps.toFixed(2),
      r.frame.p95.toFixed(1),r.work.p95.toFixed(1),r.frame.over100,r.dropsMs.toFixed(1),r.scheduledVoicePeak,
      r.voices.played,r.voices.dropped,r.peakDbfs?.toFixed(2)??'靜音'];
    table.push('| '+row.join(' | ')+' |');
  }
}
await writeFile(new URL('verified.json',base),JSON.stringify(suite,null,2));
await writeFile(new URL('README.md',base),table.join('\n')+'\n');
console.log('Validated',suite.rows.length,'cases and ten recordings');
