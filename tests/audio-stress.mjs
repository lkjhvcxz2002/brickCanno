import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serveGame } from '../tools/serve.mjs';

const output = process.env.AUDIO_STRESS_OUTPUT ?? 'evidence/p3.6/stress';
const duration = Number(process.env.AUDIO_STRESS_SECONDS ?? 60);
const filter = process.env.AUDIO_STRESS_CASE;
assert.ok(Number.isFinite(duration) && duration >= 1);
await mkdir(output, { recursive: true });
const source = await readFile(new URL('../dist/main.mjs', import.meta.url), 'utf8');
const server = await serveGame(0);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding']
});
const rows = [];
const presets = ['stars', 'nuke', 'tesla', 'ricochet', 'icefire'];
try {
  for (const preset of presets) {
    for (const speed of [1, 3]) {
      for (const muted of [true, false]) {
        const label = preset + '-' + speed + 'x-' + (muted ? 'muted' : 'audio');
        if (filter && label !== filter) continue;
        const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        try {
          // The test bridge exists only in the intercepted test response.
          await page.route('**/main.mjs', route => route.fulfill({
            contentType: 'text/javascript',
            body: source + '\nwindow.stressBridge={audio,music,send,setSpeed,get run(){return run}};'
          }));
          await page.addInitScript(() => {
            const original = window.requestAnimationFrame.bind(window);
            const frames = window.testFrames = { intervals: [], work: [], collect: false, previous: null };
            window.requestAnimationFrame = callback => original(now => {
              const begin = performance.now();
              if (frames.collect) {
                if (frames.previous !== null) frames.intervals.push(now - frames.previous);
                frames.previous = now;
              }
              callback(now);
              if (frames.collect) frames.work.push(performance.now() - begin);
            });
            const Context = window.AudioContext;
            const schedule = window.testVoiceSchedule = [];
            window.AudioContext = class extends Context {
              createDynamicsCompressor() {
                const compressor = super.createDynamicsCompressor();
                window.testOutput = compressor;
                return compressor;
              }
              createBufferSource() {
                const source=super.createBufferSource(),start=source.start.bind(source),stop=source.stop.bind(source);
                let interval=null;
                source.start=(time=this.currentTime,...args)=>{
                  const startAt=Math.max(time,this.currentTime);
                  interval={start:startAt,end:startAt+source.buffer.duration/source.playbackRate.value};
                  schedule.push(interval);return start(time,...args);
                };
                source.stop=(time=this.currentTime)=>{
                  if(interval)interval.end=Math.min(interval.end,Math.max(time,this.currentTime));
                  return stop(time);
                };
                return source;
              }
            };
          });
          await page.goto(server.url);
          // A trusted click unlocks the actual application's context, even in the muted baseline.
          await page.getByRole('button', { name: '全部靜音 關' }).click();
          await page.waitForFunction(() => stressBridge.audio.ready);
          await page.evaluate(async ({ preset, speed, muted }) => {
            const { audio, send, setSpeed } = stressBridge;
            audio.change('muted', muted);
            const context = audio.context;
            const workletCode = `
              class PeakMeter extends AudioWorkletProcessor {
                constructor(){super();this.peak=0;this.samples=0;this.clipped=0;this.quantums=0;}
                process(inputs){
                  for(const channel of inputs[0]??[])for(const value of channel){
                    this.peak=Math.max(this.peak,Math.abs(value));this.samples++;if(Math.abs(value)>=1)this.clipped++;
                  }
                  if(++this.quantums%64===0)this.port.postMessage({peak:this.peak,samples:this.samples,clipped:this.clipped});
                  return true;
                }
              }
              registerProcessor('peak-meter',PeakMeter);`;
            const url = URL.createObjectURL(new Blob([workletCode], { type: 'text/javascript' }));
            try { await context.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
            const meter = new AudioWorkletNode(context, 'peak-meter');
            const sink = context.createGain(); sink.gain.value = 0;
            testOutput.connect(meter); meter.connect(sink); sink.connect(context.destination);
            window.mixMeter = { peak: 0, samples: 0, clipped: 0 };
            meter.port.onmessage = event => { window.mixMeter = event.data; };
            let recorder = null, chunks = [];
            if (!muted) {
              const destination = context.createMediaStreamDestination();
              testOutput.connect(destination);
              recorder = new MediaRecorder(destination.stream, { mimeType: 'audio/webm;codecs=opus' });
              recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
              recorder.start(1000);
            }
            window.testRecorder = { recorder, chunks };
            // Disable only the demo's documented death condition to guarantee 60 seconds of live combat.
            const { listPresets } = await import('/game/presets.mjs');
            const config = listPresets().find(item => item.id === preset);
            send({ type: 'startDemo', preset: { ...config, death: false } });
            setSpeed(speed);
            window.testFrames.collect = true;
            window.testStarted = performance.now();
          }, { preset, speed, muted });
          console.log('START', label, new Date().toISOString());
          await page.waitForTimeout(duration * 1000);
          const { row, recording } = await page.evaluate(async () => {
            const { audio, run, send } = stressBridge;
            testFrames.collect = false;
            const elapsedMs = performance.now() - testStarted;
            const stat = values => {
              const sorted = [...values].sort((a,b) => a-b);
              return { count: sorted.length, p95: sorted[Math.ceil(sorted.length*.95)-1] ?? null,
                max: sorted.at(-1) ?? null, over100: values.filter(n=>n>100).length };
            };
            const row = {
              elapsedMs, phase: run.phase, tick: run.tick, simSeconds: run.tick/120,
              dropsMs: run.metrics.droppedMs, kills: run.metrics.kills, damage: run.metrics.damage,
              mainShots: run.metrics.mainShots, subShots: run.metrics.subShots, turretShots: run.metrics.turretShots,
              fps: testFrames.intervals.length*1000/elapsedMs, frame: stat(testFrames.intervals), work: stat(testFrames.work),
              voices: audio.metrics, meter: mixMeter, audioState: audio.context.state, sampleRate: audio.context.sampleRate
            };
            send({type:'pause'});
            const {recorder,chunks} = testRecorder;
            let recording = null;
            if (recorder) {
              await new Promise(resolve=>{recorder.onstop=resolve;recorder.stop();});
              const data = new Uint8Array(await new Blob(chunks,{type:recorder.mimeType}).arrayBuffer());
              let binary=''; for(let i=0;i<data.length;i+=16384) binary+=String.fromCharCode(...data.subarray(i,i+16384));
              recording=btoa(binary);
            }
            await new Promise(resolve=>setTimeout(resolve,350));
            row.afterPause=audio.metrics;
            const points=testVoiceSchedule.filter(i=>i.end>i.start).flatMap(i=>[[i.start,1],[i.end,-1]]);
            points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
            let active=0, peak=0;
            for(const [,change] of points){active+=change;peak=Math.max(peak,active);}
            row.scheduledVoicePeak=peak;
            return {row,recording};
          });
          row.label = label; row.preset = preset; row.speed = speed; row.muted = muted; row.errors = errors;
          row.peakDbfs = row.meter.peak > 0 ? 20*Math.log10(row.meter.peak) : null;
          row.passed = row.phase==='running' && row.elapsedMs>=duration*1000 && row.elapsedMs<duration*1000+2000 && row.tick>0 &&
            row.audioState==='running' && row.meter.samples>0 && row.meter.clipped===0 &&
            row.voices.peak<=16 && row.scheduledVoicePeak<=16 && row.afterPause.active===0 && errors.length===0 &&
            (muted ? row.voices.played===0 && row.meter.peak<.001 : row.voices.played>0 && row.meter.peak>0 && row.peakDbfs<=-1);
          if(recording) await writeFile(output+'/'+label+'.webm',Buffer.from(recording,'base64'));
          rows.push(row);
          await writeFile(output+'/results.json', JSON.stringify({duration, browser:browser.version(),rows},null,2));
          console.log('END',label,JSON.stringify({passed:row.passed,fps:row.fps,p95:row.work.p95,peak:row.peakDbfs,voices:row.voices.peak,dropped:row.voices.dropped}));
        } finally { await page.close(); }
      }
    }
  }
  assert.equal(rows.length,filter?1:20);
  assert.ok(rows.every(row=>row.passed),'One or more stress measurements failed; see results.json');
} finally { await browser.close(); await server.close(); }
