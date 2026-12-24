import { FIELD } from '../game/config.mjs';

const motif=[62,69,72,65],bass=[38,34,41,36];
const frequency=n=>440*2**((n-69)/12);
export function createMusic(audio){
  let scene='',runId=null,next=0,beat=0,level=0,danger=false,safeAt=null,phase='';
  const sources=new Set();
  function stop(){
    for(const s of sources){try{s.stop();}catch{}}
    sources.clear();next=0;
  }
  function note(context,time,length,midi,volume,type='triangle'){
    const oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type=type;oscillator.frequency.value=frequency(midi);
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(volume,time+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,time+length);
    oscillator.connect(gain);gain.connect(audio.buses.music);
    sources.add(oscillator);oscillator.onended=()=>{sources.delete(oscillator);oscillator.disconnect();gain.disconnect();};
    oscillator.start(time);oscillator.stop(time+length+.01);
  }
  function update(run,hidden){
    const context=audio.context;
    const current=run?.phase??'home',id=run?.runId??null,track=run?'battle':'home';
    if(id!==runId){stop();beat=0;level=0;danger=false;safeAt=null;runId=id;}
    if(scene!==track){stop();beat=0;scene=track;}
    if(current!==phase){
      if(current==='paused'||current==='over')audio.clearBattle();
      if(current==='over')audio.play('end',{bus:'ui'});
      if(current==='paused'||current==='over'||current==='choosing'||phase==='choosing')stop();
      phase=current;
    }
    if(current==='choosing'&&run.level!==level){level=run.level;audio.play('level',{bus:'ui'});}
    if(!audio.ready||hidden||!context||current==='paused'||current==='over'||audio.settings.muted){stop();return;}
    const now=context.currentTime;
    if(current==='running'){
      const near=run.bricks.some(b=>b.hp>0&&b.y+b.h>=FIELD.deathY-120);
      if(near){safeAt=null;if(!danger){danger=true;audio.play('danger',{bus:'ui'});}}
      else if(danger){safeAt??=now;if(now-safeAt>=1){danger=false;safeAt=null;}}
    }
    if(!audio.settings.music){stop();return;}
    const period=60/(scene==='home'?96:120),length=scene==='home'?64:128;
    if(next<now)next=now+.025;
    while(next<now+.12){
      const bar=Math.floor(beat/4),position=beat%4,section=Math.floor(bar/8);
      const quiet=current==='choosing' ? .5 : 1;
      if(position===0||position===2)note(context,next,period*.85,bass[Math.floor(bar/2)%4],.065*quiet);
      if(bar%4!==3&&position!==3){
        const offset=scene==='battle'&&section===2?7:0;
        note(context,next,period*.48,motif[(position+bar)%4]+offset,.036*quiet,'square');
      }
      if(current!=='choosing'&&scene==='battle'&&(section>0||position===0)){
        note(context,next,.10,position%2?45:30,.045,'triangle');
        if(danger)note(context,next+period*.5,.065,33,.065,'triangle');
      }
      next+=period;beat=(beat+1)%length;
    }
  }
  return {update,stop};
}
