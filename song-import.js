/* Play only user-selected authorized original instrumental audio/stems; no synthesis. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 else root.GrooveImportCore=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const CAP=Object.freeze({encoded:128*1024*1024,decoded:256*1024*1024,seconds:600,chapter:45});
const KINDS=['drums','bass','harmony'],supported=f=>String(f?.name||'').toLowerCase().match(/\.(wav|mp3)$/)?.[1];
function createController({bridge,decode,onChange=()=>{}}){
 let state='idle',tracks=[],sources=[],controller=null,epoch=0,offset=0,duration=0,message='',pending=false;
 const snapshot=()=>({state,offset,duration,message,pending,tracks:tracks.map(t=>({kind:t.kind,duration:t.duration})),
 chapters:Array.from({length:Math.ceil(duration/CAP.chapter)},(_,i)=>({index:i,start:i*CAP.chapter,end:Math.min(duration,(i+1)*CAP.chapter)}))});
 function emit(){onChange(snapshot());}
 function stopSources(){
  const old=sources;sources=[];
  for(const node of old){node.onended=null;try{node.stop();}catch{}try{node.disconnect();}catch{}}
 }
 function clear(reason='Import cleared. Studio project unchanged.'){
  const wasOwned=state!=='idle';++epoch;controller?.abort();controller=null;stopSources();tracks=[];offset=duration=0;
  state='idle';message=reason;if(wasOwned&&bridge.canLoad())bridge.setPlaying(false);emit();
 }
 const ownsTransport=()=>state!=='idle';
 async function load(files,{authorized=false,instrumental=false}={}){
  if(pending)throw Error('Wait for the previous local decode to finish cancelling.');
  if(ownsTransport())throw Error('Clear the current import before loading another.');
  if(authorized!==true||instrumental!==true)throw Error('Confirm permission and instrumental/no-vocals files.');
  if(!bridge.canLoad())throw Error('Stop Studio playback/recording/export first. If Looper or Granular capture has been initialized, reload before importing.');
  if(!Array.isArray(files)||files.length<1||files.length>3)throw Error('Choose an instrumental mix or up to three aligned stems.');
  const kinds=files.map(x=>x.kind);
  if(new Set(kinds).size!==kinds.length||!(kinds.length===1&&kinds[0]==='mix')&&!kinds.every(x=>KINDS.includes(x)))throw Error('Choose a mix OR separate stems.');
  let encoded=0;
  for(const {file} of files){const format=supported(file);if(!format||!Number.isFinite(file.size)||file.size<=0||file.size>(format==='mp3'?32:128)*1024*1024||typeof file.arrayBuffer!=='function')throw Error('Choose supported local WAV or MP3 files within the size limits.');encoded+=file.size;}
  if(encoded>CAP.encoded)throw Error('Combined source file size exceeds 128 MiB.');
  pending=true;state='loading';message='Decoding local instrumental files…';const run=++epoch,ac=controller=new AbortController();emit();
  let decoded=0;
  try{
   for(const {kind,file} of files){
    const bytes=await file.arrayBuffer();if(run!==epoch||ac.signal.aborted)return false;
    if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size)throw Error('Selected file size changed.');
    const buffer=await decode(bytes,{format:supported(file),authorized:true,instrumental:true,signal:ac.signal,maxDecodedBytes:CAP.decoded-decoded});
    if(run!==epoch||ac.signal.aborted)return false;
    if(!buffer||!Number.isInteger(buffer.length)||buffer.length<1||![1,2].includes(buffer.numberOfChannels)||!Number.isFinite(buffer.sampleRate)||buffer.sampleRate<16000||buffer.sampleRate>48000)throw Error('Invalid decoded source.');
    const seconds=buffer.length/buffer.sampleRate;
    decoded+=buffer.length*buffer.numberOfChannels*4;
    if(seconds>CAP.seconds||decoded>CAP.decoded)throw Error('Combined decoded source exceeds memory or duration limit.');
    tracks.push({kind,buffer,duration:seconds});
   }
   if(!bridge.canLoad())throw Error('Studio transport became active. Import cancelled.');
   controller=null;duration=Math.max(...tracks.map(t=>t.duration));state='ready';offset=0;
   message='Loaded original instrumental audio. Press the main Play button to hear it.';emit();return true;
  }catch(e){if(run===epoch){clear(String(e?.message||'Import failed.'));throw e;}return false;}finally{pending=false;emit();}
 }
 function stop(reason='Stopped. Press Play to restart from the selected chapter.'){
  if(state!=='playing'&&state!=='starting')return;
  ++epoch;stopSources();state='ready';message=reason;bridge.setPlaying(false);emit();
 }
 function seek(index){
  if(!['ready','playing','starting'].includes(state)||!Number.isInteger(index)||index<0||index>=Math.ceil(duration/CAP.chapter))return false;
  stop();offset=index*CAP.chapter;message='Chapter '+(index+1)+' selected. Press Play to start here.';emit();return true;
 }
 async function transport(event){
  if(!ownsTransport())return false;
  if(state==='playing'||state==='starting'){stop();return true;}
  if(event?.isTrusted!==true)return true; // Programmatic stop is safe; never accept synthetic starts.
  if(state!=='ready')return true;
  if(!bridge.canLoad()){message='Stop Studio playback first.';emit();return true;}
  state='starting';const run=++epoch;message='Preparing imported transport…';emit();
  try{
   const ctx=bridge.context();if(!ctx)throw Error('Audio unavailable.');
   if(ctx.state!=='running')await ctx.resume();
   if(run!==epoch||state!=='starting')return true;
   if(ctx.state!=='running')throw Error('Browser audio unavailable.');
   const eligible=tracks.filter(t=>t.duration>offset);
   if(!eligible.length)throw Error('Selected chapter contains no source material.');
   // Prepare every source before starting any, then begin at the same time and offset.
   for(const t of eligible){
    const route=bridge.route(t.kind);if(!route)throw Error('Mixer routing unavailable.');
    const node=ctx.createBufferSource();sources.push(node);node.buffer=t.buffer;node.connect(route);
   }
   let left=sources.length;const when=ctx.currentTime+.025;
   for(const node of sources){
    node.onended=()=>{if(run!==epoch)return;try{node.disconnect();}catch{}if(--left===0){++epoch;sources=[];state='ready';message='End of original recording. Press Play to start again.';bridge.setPlaying(false);emit();}};
    node.start(when,offset);
   }
   state='playing';message='Playing original imported source material.';bridge.setPlaying(true);emit();
  }catch(e){if(run===epoch){++epoch;stopSources();state='ready';message=String(e?.message||'Could not start imported playback.');bridge.setPlaying(false);emit();}}
  return true;
 }
 return Object.freeze({load,clear,seek,transport,ownsTransport,snapshot});
}
return Object.freeze({CAP,createController});
});