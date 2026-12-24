import { loadAudioSettings,normalize,saveAudioSettings } from './settings.mjs';
import { sample } from './sounds.mjs';
import { cues } from './events.mjs';

export function createAudio(store,Context=globalThis.AudioContext??globalThis.webkitAudioContext){
  let context=null,buses=null,pending=null,hidden=false,duck=null;
  let settings=loadAudioSettings(store);
  const buffers=new Map(),voices=new Set(),last=new Map();
  const metrics={peak:0,dropped:0,played:0};
  const fadeTime=.018;
  let availableAfterClear=0;
  function stopVoice(voice){
    try{
      const now=context.currentTime;
      // A replacement inherits this voice's available time. A source that has
      // yet to start can be cancelled without adding another audible fade.
      const availableAt=voice.startAt>now?voice.startAt:now+fadeTime;
      voice.gain.gain.setTargetAtTime(0,now,.005);
      voice.source.stop(voice.startAt>now?now:availableAt);
      voices.delete(voice);
      return availableAt;
    }catch{}
    voices.delete(voice);
    return context.currentTime;
  }
  function clearBattle(){
    for(const voice of voices)if(voice.bus==='battle')availableAfterClear=Math.max(availableAfterClear,stopVoice(voice));
    last.clear();
  }
  function play(name,{x,sub=false,bus='battle',pitch}={}){
    if(hidden||context?.state!=='running'||settings.muted||!settings.sfx||!settings.sfxVolume)return;
    const now=context.currentTime,group=['kill','strongKill','armorKill','regenKill','gold','shatter'].includes(name)?'kill':name;
    const interval=({hit:.035,kill:.05,blast:.08,chain:.08,bomb:.08,lightning:.06,ember:.25})[group]??.055;
    if(bus==='battle'&&now-(last.get(group)??-Infinity)<interval){metrics.dropped++;return;}
    const limit=bus==='battle'?14:16;
    let startAt=Math.max(now,availableAfterClear);
    if(voices.size>=limit){
      const victim=[...voices].find(v=>v.bus==='battle'&&v.priority<(bus==='ui'?4:['kill','gold','bomb','nova','fission','orb'].includes(name)?3:1));
      if(!victim){metrics.dropped++;return;}
      startAt=Math.max(startAt,stopVoice(victim));
    }
    last.set(group,now);
    const source=context.createBufferSource(),gain=context.createGain();
    if(!buffers.has(name))buffers.set(name,sample(context,name));
    source.buffer=buffers.get(name);source.playbackRate.value=pitch??(1+((metrics.played%3)-1)*.035);
    gain.gain.value=sub ? .12 : bus==='ui' ? .34 : .23;
    source.connect(gain);
    const pan=Number.isFinite(x)&&context.createStereoPanner?context.createStereoPanner():null;
    if(pan){pan.pan.value=Math.max(-.65,Math.min(.65,(x-360)/550));gain.connect(pan);pan.connect(buses[bus]);}else gain.connect(buses[bus]);
    const voice={source,gain,bus,startAt,priority:['hit','fire','rapid','turret'].includes(name)?0:['kill','gold','bomb','nova','fission','orb'].includes(name)?3:2};
    voices.add(voice);metrics.played++;metrics.peak=Math.max(metrics.peak,voices.size);
    source.onended=()=>{voices.delete(voice);source.disconnect();gain.disconnect();pan?.disconnect();};
    source.start(startAt);
    if(bus==='ui'&&['danger','level','evolution','end','unlock'].includes(name)){
      duck.gain.cancelScheduledValues(now);duck.gain.setTargetAtTime(.708,now,.02);
      duck.gain.setTargetAtTime(1,now+Math.min(source.buffer.duration,.6),.1);
    }
  }
  function gains(){
    if(!context||!buses)return;
    for(const [name,bus] of Object.entries(buses)){
      const music=name==='music';
      const value=hidden||settings.muted||!settings[music?'music':'sfx']?0:settings[music?'musicVolume':'sfxVolume']/100;
      bus.gain.setTargetAtTime(value,context.currentTime,.02);
    }
  }
  async function unlock(){
    if(hidden||!Context||context?.state==='running')return;
    if(pending)return pending;
    pending=(async()=>{
      try{
        if(!context){
          context=new Context();
          const output=context.createDynamicsCompressor();output.threshold.value=-8;output.knee.value=0;output.ratio.value=20;output.attack.value=.002;output.release.value=.08;output.connect(context.destination);
          duck=context.createGain();duck.connect(output);
          buses=Object.fromEntries(['music','battle','ui'].map(name=>{
            const bus=context.createGain();bus.gain.value=0;bus.connect(name==='music'?duck:output);return [name,bus];
          }));
          gains();
        }
        await context.resume();
      }catch{}
    })();
    try{await pending;}finally{pending=null;}
  }
  return {
    get settings(){return {...settings};},
    get metrics(){return {...metrics,active:voices.size};},
    play,clearBattle,
    capture(events,rapid){if(context?.state==='running'&&!hidden&&!settings.muted&&settings.sfx)for(const cue of cues(events,rapid))play(cue.name,cue);},
    preview(key){if(key==='sfxVolume')play('hit',{bus:'ui'});},
    get context(){return context;},
    get buses(){return buses;},
    get ready(){return !hidden&&context?.state==='running';},
    get status(){return !Context?'此裝置無法播放音訊':context?.state==='running'?'':'點按或按鍵啟用聲音';},
    unlock,
    change(key,value){settings=normalize({...settings,[key]:value});saveAudioSettings(store,settings);gains();},
    visibility(value){hidden=value;gains();if(value){for(const voice of voices)availableAfterClear=Math.max(availableAfterClear,stopVoice(voice));context?.suspend?.().catch(()=>{});}else if(context)unlock();}
  };
}
