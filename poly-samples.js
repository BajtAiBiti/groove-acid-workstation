/* User-selected local one-shots for the existing three polymeter lanes.
   No factory files, generated waveforms, autoplay, or sample persistence. */
(function(root,factory){
 const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.GroovePolySamples=api;
})(typeof globalThis==='object'?globalThis:this,function(root){
'use strict';
const CAP=Object.freeze({bytes:2*1024*1024,seconds:3});
function makeBank({decoder,stopped,getContext,getRoute,selectModel,notify=()=>{}}){
 const slots=Array.from({length:3},()=>({buffer:null,duration:0,epoch:0,token:0,pending:false,controller:null,active:new Set()}));let nextToken=0;const sessionSnapshots=new WeakMap();
 const slot=i=>Number.isInteger(i)&&i>=0&&i<slots.length?slots[i]:null;
 const getVoice=i=>{const s=slot(i);return s?Object.freeze({sampleLoaded:!!s.buffer,sampleDuration:s.duration,pending:s.pending}):null;};
 function stopSlot(s){for(const {source,gain} of s.active){source.onended=null;try{source.stop();}catch{}try{source.disconnect();gain.disconnect();}catch{}}s.active.clear();}
 function stopAll(){for(const s of slots)stopSlot(s);}
 function clearOneShot(i){const s=slot(i);if(!s)return false;s.epoch++;s.controller?.abort();s.buffer=null;s.duration=0;s.token=0;stopSlot(s);notify(i);return true;}
 function clearAll(){for(let i=0;i<slots.length;i++)clearOneShot(i);}
 async function loadOneShot(i,file,{authorized=false}={}){
  const s=slot(i);if(!s||authorized!==true)throw Error('Confirm authorization for the selected instrumental one-shot.');
  if(!stopped())throw Error('Stop Studio and exit any original-song import before loading a sample.');
  if(slots.some(x=>x.pending))throw Error('Another one-shot load is still running.');
  const format=String(file?.name||'').toLowerCase().match(/\.(wav|mp3)$/)?.[1];
  if(!format||!Number.isInteger(file.size)||file.size<=0||file.size>CAP.bytes||typeof file.arrayBuffer!=='function')throw Error('Choose a local WAV or MP3 up to 2 MiB.');
  clearOneShot(i);const run=++s.epoch,controller=new AbortController();s.controller=controller;s.pending=true;notify(i);
  try{
   const data=await file.arrayBuffer();if(run!==s.epoch||controller.signal.aborted)return false;
   if(!(data instanceof ArrayBuffer)||data.byteLength!==file.size)throw Error('The local file changed size.');
   const api=decoder();if(!api)throw Error('Local decoder unavailable.');
   const meta=format==='wav'?api.readWav(data):api.readMp3(data);
   if(!Number.isFinite(meta.duration)||meta.duration>CAP.seconds+(format==='mp3'?11520/meta.rate:0))throw Error('One-shots may contain at most three seconds of decoded material.');
   const buffer=await api.decodeImportedSource(data,{format,authorized:true,instrumental:true,signal:controller.signal,maxDecodedBytes:CAP.bytes});
   if(run!==s.epoch||controller.signal.aborted)return false;
   const duration=buffer?.length/buffer?.sampleRate;
   if(!buffer||!Number.isFinite(duration)||duration<=0||duration>CAP.seconds||![1,2].includes(buffer.numberOfChannels)||buffer.length*buffer.numberOfChannels*4>CAP.bytes)throw Error('Decoded one-shot exceeds supported bounds.');
   if(!stopped())throw Error('Transport changed during load. Sample not installed.');
   s.buffer=buffer;s.duration=duration;s.token=++nextToken;
   if(selectModel(i)!==true){s.buffer=null;s.duration=0;s.token=0;throw Error('Polymeter voice model unavailable.');}
   notify(i);return true;
  }finally{s.pending=false;s.controller=null;notify(i);}
 }
 function sessionSnapshot(){const handle=Object.freeze({});sessionSnapshots.set(handle,slots.map(s=>s.token));return handle;}
 function restoreSession(handle){const tokens=sessionSnapshots.get(handle);for(let i=0;i<slots.length;i++){const s=slots[i];s.epoch++;s.controller?.abort();stopSlot(s);if(!tokens||tokens[i]!==s.token||!s.buffer)clearOneShot(i);}}
 function playExisting(channel,time){
  const m=String(channel).match(/^poly([123])$/),s=m?slot(Number(m[1])-1):null;
  if(!s?.buffer||!Number.isFinite(time))return false;
  const ctx=getContext(),route=getRoute(channel);if(!ctx||ctx.state!=='running'||!route||!Number.isFinite(ctx.currentTime))return false;
  // Bound scheduling; existing user-triggered steps only; never initialize audio.
  const at=Math.max(time,ctx.currentTime);if(at>ctx.currentTime+1||s.active.size>=24)return false;
  const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=s.buffer;gain.gain.value=.5;
  const entry={source,gain};try{source.connect(gain);gain.connect(route);s.active.add(entry);
   source.onended=()=>{s.active.delete(entry);try{source.disconnect();gain.disconnect();}catch{}};
   source.start(at,0,s.duration);return true;
  }catch(_){s.active.delete(entry);try{source.disconnect();gain.disconnect();}catch{}return false;}
 }
 return Object.freeze({getVoice,loadOneShot,clearOneShot,clearAll,localSourceIdentity:i=>slot(i)?.buffer?slot(i).token:null,sessionSnapshot,restoreSession,playExisting,stopAll,hasActive:()=>slots.some(s=>s.active.size>0)});
}
const bank=makeBank({
 decoder:()=>root.GrooveAcidTranscription,
 stopped:()=>root.document?.getElementById('playBtn')?.dataset.playing==='false'&&root.GrooveImportBridge?.canLoad?.()===true&&!root.GrooveSongImport?.ownsTransport?.(),
 getContext:()=>typeof ctx==='undefined'?null:ctx,
 getRoute:channel=>root.GrooveMixer?.input?.(channel),
 selectModel:i=>typeof root.changePolySound==='function'&&root.changePolySound(i,'local-sample')===true,
 notify:i=>{try{root.dispatchEvent?.(new CustomEvent('ga-poly-sample-change',{detail:{index:i}}));}catch{}}
});
root.addEventListener?.('pagehide',bank.clearAll);
return Object.freeze({...bank,CAP,makeBank});
});
