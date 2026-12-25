/* Optional library adapter. Preserve compressed sources, decode only on explicit use. */
(function(root){
'use strict';
const known=new WeakMap(), limit=2*1024*1024;
const tag=(v,i)=>String.fromCharCode(...new Uint8Array(v.buffer,i,4));
async function inspect(file,opts){
 const api=root.GrooveAcidTranscription;
 try{return await api.preflightWavFile(file,opts);}
 catch(original){
  if(!opts.authorized||!opts.oneShot||opts.signal?.aborted||file.size>limit||file.size<64)throw original;
  const h=new DataView(await file.slice(0,Math.min(file.size,4096)).arrayBuffer());
  let start=0,end=file.size;
  if(tag(h,0)==='RIFF'&&tag(h,8)==='WAVE'){
   if(h.getUint32(4,true)+8!==file.size)throw original;
   let vorbis=false;
   for(let p=12;p+8<=h.byteLength;){
    const n=h.getUint32(p+4,true);
    if(p+8+n>file.size)throw original;
    if(tag(h,p)==='fmt '&&n>=16&&p+24<=h.byteLength)vorbis=h.getUint16(p+8,true)===0x674f;
    if(tag(h,p)==='data'&&vorbis){start=p+8;end=start+n;break;}
    p+=8+n+(n%2);
   }
  }
  if(start+58>h.byteLength||tag(h,start)!=='OggS'||h.getUint8(start+4)!==0)throw original;
  const id=start+27+h.getUint8(start+26);
  if(id+30>h.byteLength||h.getUint8(id)!==1||tag(h,id+1)!=='vorb'||h.getUint16(id+5)!==0x6973)throw original;
  const channels=h.getUint8(id+11),rate=h.getUint32(id+12,true);
  if(![1,2].includes(channels)||rate<16000||rate>48000)throw Error('Vorbis requires mono/stereo at 16–48 kHz.');
  // Bound duration before handing any compressed data to the browser.
  const tail=new DataView(await file.slice(Math.max(start,end-65536),end).arrayBuffer());
  let frames=0;
  for(let i=tail.byteLength-27;i>=0;i--){
   if(tail.getUint8(i)!==79||tag(tail,i)!=='OggS'||!(tail.getUint8(i+5)&4))continue;
   if(tail.getUint32(i+14,true)!==h.getUint32(start+14,true))continue;
   frames=Number(tail.getBigUint64(i+6,true));break;
  }
  if(!frames||frames>rate*3||frames*channels*4+44>limit)throw Error('Missing Vorbis end marker or sample exceeds the three-second limit.');
  if(opts.signal?.aborted)throw original;
  const block=h.getUint8(id+28)&15;
  known.set(file,{start,end,channels,rate,frames,halfBlock:block>=6&&block<=13?2**(block-1):0});
  return {status:'compatible-header',format:'Vorbis · browser decode required',channels,rate,duration:frames/rate};
 }
}
async function prepare(file,signal){
 const meta=known.get(file);
 if(!meta)return file;
 const {start,end,channels,rate,frames:declared,halfBlock}=meta;
 const input=await file.slice(start,end).arrayBuffer();
 signal?.throwIfAborted();
 // Reject concatenated streams and truncated pages before native decoding.
 const view=new DataView(input);
 let pos=0,seq=0,done=false;
 while(pos<input.byteLength){
  if(done||pos+27>input.byteLength||tag(view,pos)!=='OggS'||view.getUint32(pos+14,true)!==view.getUint32(14,true)||view.getUint32(pos+18,true)!==seq++)throw Error('Incomplete or chained Vorbis stream.');
  done=!!(view.getUint8(pos+5)&4);
  const n=view.getUint8(pos+26);
  if(pos+27+n>input.byteLength||view.getBigUint64(pos+6,true)>BigInt(declared))throw Error('Invalid Vorbis page duration.');
  let size=27+n;
  for(let k=0;k<n;k++)size+=view.getUint8(pos+27+k);
  pos+=size;
 }
 if(!done||pos!==input.byteLength)throw Error('Incomplete Vorbis data.');
 const decoder=new OfflineAudioContext(channels,1,rate);
 let audio;
 try{audio=await decoder.decodeAudioData(input);}catch{throw Error('Browser could not decode this local Vorbis sample.');}
 signal?.throwIfAborted();
 const frames=audio.length; // Some Chrome decoders omit one half-block. Never pad it.
 if(audio.numberOfChannels!==channels||audio.sampleRate!==rate||audio.length>rate*3||(frames!==declared&&declared-frames!==halfBlock))throw Error('Vorbis frame count or format differs from the declared source.');
 // In-memory float container for the existing validated PCM path. No synthesis or export.
 const data=new ArrayBuffer(44+frames*channels*4),v=new DataView(data);
 for(const [p,s] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let i=0;i<4;i++)v.setUint8(p+i,s.charCodeAt(i));
 for(const [p,n] of [[4,data.byteLength-8],[16,16],[24,rate],[28,rate*channels*4],[40,data.byteLength-44]])v.setUint32(p,n,true);
 for(const [p,n] of [[20,3],[22,channels],[32,channels*4],[34,32]])v.setUint16(p,n,true);
 for(let c=0;c<channels;c++){
  const src=audio.getChannelData(c);
  for(let i=0;i<frames;i++)v.setFloat32(44+4*(i*channels+c),src[i],true);
 }
 return new File([data],'local.wav',{type:'audio/wav'});
}
root.V5Codec=Object.freeze({inspect,prepare});
})(globalThis);
