// Wrap Chromium's opaque VP8 frames without re-encoding the gameplay capture.
export function animation(frames,delay=50){
  const le=(n,size)=>{const data=Buffer.alloc(size);data.writeUIntLE(n,0,size);return data};
  const chunk=(tag,data)=>Buffer.concat([Buffer.from(tag),le(data.length,4),data,Buffer.alloc(data.length%2)]);
  const images=frames.map(frame=>{
    for(let i=12;i<frame.length;){
      const len=frame.readUInt32LE(i+4),end=i+8+len+len%2;
      if(frame.toString('ascii',i,i+4)==='VP8 ')return frame.subarray(i,end);
      i=end;
    }
    throw Error('Missing VP8 frame');
  });
  const size=Buffer.concat([le(images[0].readUInt16LE(14)-1,3),le(images[0].readUInt16LE(16)-1,3)]);
  return chunk('RIFF',Buffer.concat([Buffer.from('WEBP'),chunk('VP8X',Buffer.concat([le(2,4),size])),
    chunk('ANIM',Buffer.alloc(6)),...images.map((f,i)=>chunk('ANMF',Buffer.concat([
      Buffer.alloc(6),size,le(i===frames.length-1?450:delay,3),le(2,1),f])))]));
}
