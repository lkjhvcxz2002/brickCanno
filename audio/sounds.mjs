// Original short synthesized samples, generated once per audio context.
const recipes={
  orb:[.19,580,1175,.045],
  fire:[.09,155,48,.22],rapid:[.055,210,77,.18],turret:[.055,370,160,.12],
  hit:[.045,470,180,.38],strong:[.07,330,140,.5],armor:[.065,980,450,.18],
  regen:[.06,450,260,.09],shield:[.075,760,410,.06],shieldBreak:[.13,1500,480,.58],
  kill:[.15,740,120,.7],armorKill:[.16,1250,210,.54],strongKill:[.18,370,95,.7],regenKill:[.14,540,160,.46],gold:[.21,660,990,.06],bomb:[.24,100,35,.75],
  critical:[.06,1050,730,.1],pierce:[.05,1250,550,.22],bounce:[.075,320,720,.08],
  blast:[.19,125,42,.65],chain:[.14,190,65,.65],burn:[.12,900,270,.8],
  ember:[.045,950,420,.75],lightning:[.105,1600,600,.27],overload:[.18,270,1250,.45],
  frost:[.13,1100,1750,.02],freeze:[.21,1800,420,.1],shatter:[.17,1800,230,.72],
  split:[.11,500,1100,.05],momentum:[.085,220,90,.38],accelerate:[.09,320,1050,.1],aim:[.08,1050,1500,.03],
  heavy:[.13,100,36,.3],charge:[.19,200,65,.25],nova:[.36,1200,390,.35],
  plasma:[.12,160,310,.16],fission:[.24,170,70,.35],
  click:[.04,650,400,.03],pick:[.13,520,780,.02],reroll:[.14,950,300,.52],
  level:[.35,440,880,.02],evolution:[.48,440,1046,.03],danger:[.32,145,100,.03],
  end:[1.9,330,82,.03],buy:[.18,660,880,.02],unlock:[.5,440,1320,.02]
};
export const names=Object.keys(recipes);
export function sample(context,name){
  const [duration,start,end,noise]=recipes[name]??recipes.hit;
  const rate=context.sampleRate,buffer=context.createBuffer(1,Math.ceil(rate*duration),rate),data=buffer.getChannelData(0);
  let phase=0,seed=12345,filtered=0;
  const notes=['level','evolution','gold','pick','unlock','buy','split','fission','end'].includes(name);
  for(let i=0;i<data.length;i++){
    const t=i/rate,p=t/duration;
    const f=notes?start*Math.pow(end/start,Math.floor(p*4)/3):start*Math.pow(end/start,p);
    phase+=2*Math.PI*f/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    filtered=.72*filtered+.28*(seed/2147483648-1);
    const pulse=['danger','overload','plasma'].includes(name)?(.3+.7*(Math.sin(t*52)>0)):1;
    const envelope=Math.min(1,t/.004)*Math.pow(1-p,1.8)*pulse;
    const tone=Math.sin(phase)+.24*Math.sin(phase*2.01);
    data[i]=.52*envelope*((1-noise)*tone+noise*filtered*2);
  }
  return buffer;
}
