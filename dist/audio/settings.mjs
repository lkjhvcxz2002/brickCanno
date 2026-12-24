export const AUDIO_KEY='brick-cannon.audio.v1';
export const defaults=Object.freeze({muted:false,music:true,sfx:true,musicVolume:30,sfxVolume:70});
export function loadAudioSettings(store){
  try{return normalize(JSON.parse(store?.getItem(AUDIO_KEY)??'null'));}
  catch{return {...defaults};}
}
export function normalize(value){
  const result={...defaults};
  for(const key of Object.keys(result)){
    const v=value?.[key];
    if(typeof result[key]==='boolean'&&typeof v==='boolean')result[key]=v;
    if(typeof result[key]==='number'&&Number.isFinite(v))result[key]=Math.round(Math.max(0,Math.min(100,v)));
  }
  return result;
}
export function saveAudioSettings(store,settings){
  try{store?.setItem(AUDIO_KEY,JSON.stringify(settings));}catch{}
}
