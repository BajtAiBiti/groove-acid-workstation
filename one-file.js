/* One authorized source -> decoded original, issued inspection, editable source slices.
   No synthesis, source separation, missing event creation, or autoplay. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GrooveOneFileCore=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const MAX=256*1024*1024;
function plan(draft,index,report,identity,kind){
 if(!draft||draft.source?.identity!==identity||!Number.isInteger(index)||!draft.blocks[index])throw Error('Choose an original source-backed block.');
 const block=draft.blocks[index],dt=draft.grid.stepSeconds,byStep=new Map();
 for(const e of draft.events){if(e.status!=='included'||!Number.isInteger(e.step)||e.step<block.firstStep||e.step>=block.stepEnd)continue;
  const f=report.frames[e.sourceFrame],p=f?.percussion;
  if(f?.status!=='observed'||p?.status!=='candidate'||p.label!==e.label||f.start!==e.start||f.end!==e.end||e.start<0||e.end>report.duration)continue;
  const previous=byStep.get(e.step);if(!previous||e.confidence>previous.confidence||(e.confidence===previous.confidence&&e.sourceFrame<previous.sourceFrame))byStep.set(e.step,e);
 }
 return [...byStep.values()].sort((a,b)=>a.step-b.step).map(e=>Object.freeze({step:e.step,sourceFrame:e.sourceFrame,when:(e.step-block.firstStep)*dt,offset:e.start,duration:Math.min(e.end-e.start,dt,report.duration-e.start,block.end-block.start-(e.step-block.firstStep)*dt),route:kind==='drums'?'drums':'mix'})).filter(x=>x.duration>0);
}
// Compare measured raw samples of the original interval and the planned edited
// clip lane. No AudioBuffer/output waveform is created; omitted slots contribute
// only to the duration denominator and are reported separately as coverage.
function compareBlock(draft,index,report,identity,kind,buffer){
 const current=plan(draft,index,report,identity,kind),before=plan({...draft,events:draft.events.map(e=>({...e,step:e.originalStep,status:'included'}))},index,report,identity,kind);
 const key=x=>x.map(c=>[c.step,c.sourceFrame,c.offset,c.duration]);if(JSON.stringify(key(current))===JSON.stringify(key(before)))throw Error('Edit an included source clip in this selected block first.');
 const block=draft.blocks[index],rate=buffer.sampleRate,start=Math.round(block.start*rate),total=Math.min(buffer.length-start,Math.floor((block.end-block.start)*rate));if(total<1)throw Error('No complete samples in this interval.');
 let originalEnergy=0,editedEnergy=0,originalPeak=0,editedPeak=0,covered=0;const data=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
 for(const a of data)for(let i=start;i<start+total;i++){const x=a[i];originalEnergy+=x*x;originalPeak=Math.max(originalPeak,Math.abs(x));}
 for(let k=0;k<current.length;k++){const c=current[k],at=Math.round(c.when*rate),from=Math.round(c.offset*rate),next=k+1<current.length?Math.round(current[k+1].when*rate):total,n=Math.max(0,Math.min(Math.floor(c.duration*rate),total-at,buffer.length-from,next-at));covered+=n;
  for(const a of data)for(let i=from;i<from+n;i++){const x=a[i];editedEnergy+=x*x;editedPeak=Math.max(editedPeak,Math.abs(x));}}
 const denom=total*buffer.numberOfChannels;return Object.freeze({originalRms:Math.sqrt(originalEnergy/denom),editedRms:Math.sqrt(editedEnergy/denom),originalPeak,editedPeak,coverage:covered/total,omittedSeconds:(total-covered)/rate,clips:current.length,duration:total/rate,warning:'Raw approximate sample-aligned measurements only; omitted time is not a match. Mixer/FX output and isolation are not measured.'});
}
function createController({bridge,analyze,describeSlice,onReport,onClear=()=>{},getDraft,isIssuedDraft,onChange=()=>{},available=()=>true}){
 let state='idle',pending=false,ac=null,clipAc=null,epoch=0,report=null,identity=null,buffer=null,kind='mix',nodes=[],message='',progress=0;
 const issuedClipRefs=new WeakMap();
 const ownsTransport=()=>state!=='idle';const snapshot=()=>Object.freeze({state,pending,message,progress,kind,duration:report?.duration||0});const emit=()=>onChange(snapshot());
 function stopNodes(){const old=nodes;nodes=[];for(const n of old){n.onended=null;try{n.stop();}catch{}try{n.disconnect();}catch{}}}
 function stop(reason='Stopped. Edit or choose a block, then press main Play.'){if(!['starting','playing'].includes(state))return;++epoch;stopNodes();state='ready';message=reason;bridge.setPlaying(false);emit();}
 function clear(reason='One-file source cleared. Studio unchanged.'){const old=report,wasOwned=ownsTransport();++epoch;ac?.abort();ac=null;clipAc?.abort();clipAc=null;stopNodes();report=null;buffer=null;identity=null;state='idle';progress=0;message=reason;if(wasOwned)bridge.setPlaying(false);if(old)onClear(old);emit();}
 async function load(file,{authorized=false,sourceKind='mix',bpm}={}){
  if(authorized!==true)throw Error('Confirm ownership or permission for the local recording.');
  if(pending||ownsTransport()||!available()||!bridge.canLoad())throw Error('Stop Studio, clear other imports and wait for any pending decode.');
  const format=String(file?.name||'').toLowerCase().match(/\.(wav|mp3)$/)?.[1];if(!format||typeof file.arrayBuffer!=='function'||!Number.isInteger(file.size)||file.size<=0||file.size>(format==='mp3'?32:128)*1024*1024)throw Error('Choose a local WAV or MP3 within the size limits.');
  if(!['mix','drums'].includes(sourceKind)||!Number.isFinite(bpm)||bpm<30||bpm>300)throw Error('Choose a source type and grid BPM.');
  state='loading';pending=true;kind=sourceKind;progress=0;message='Inspecting and preparing original source clips…';const run=++epoch,controller=ac=new AbortController();emit();
  try{const bytes=await file.arrayBuffer();if(run!==epoch||controller.signal.aborted)return false;if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size)throw Error('Source file size changed.');
   const result=await analyze(bytes,{format,authorized:true,signal:controller.signal,onProgress:p=>{if(run===epoch&&!controller.signal.aborted){progress=p;emit();}}});
   if(run!==epoch||controller.signal.aborted)return false;if(!bridge.canLoad())throw Error('Studio transport changed during inspection.');
   const b=result?.buffer,r=result?.report;if(!b||!r||!Number.isInteger(b.length)||b.length<1||![1,2].includes(b.numberOfChannels)||!Number.isFinite(b.sampleRate)||b.sampleRate<16000||b.sampleRate>48000||b.length*b.numberOfChannels*4>MAX||Math.abs(b.length/b.sampleRate-r.duration)>1/b.sampleRate)throw Error('Decoded source does not match inspection.');
   buffer=b;report=r;const draft=onReport(r,bpm,kind);if(!isIssuedDraft(draft)||!draft.source?.identity)throw Error('Could not build source-backed grid.');identity=draft.source.identity;
   if(run!==epoch||controller.signal.aborted)return false;
   state='ready';message='One file ready. Edit source markers, then press main Play to hear the selected block.';progress=1;emit();return true;
  }catch(e){if(run===epoch){clear(String(e?.message||'One-file analysis failed.'));throw e;}return false;}finally{pending=false;if(ac===controller)ac=null;emit();}
 }
 function gridChanged(){clipAc?.abort();if(['starting','playing'].includes(state))stop('Source grid edited. Press Play again to hear the changed block.');}
 async function transport(event){if(!ownsTransport())return false;if(['starting','playing'].includes(state)){stop();return true;}if(event?.isTrusted!==true||state!=='ready')return true;if(clipAc){message='Wait for source descriptor measurement to finish.';emit();return true;}
  if(!bridge.canLoad()){message='Stop Studio playback and other audio first.';emit();return true;}
  const current=getDraft(),draft=current?.draft,index=current?.block;if(!isIssuedDraft(draft)){message='Source grid unavailable.';emit();return true;}
  let clips;try{clips=plan(draft,index,report,identity,kind);}catch(e){message=e.message;emit();return true;}
  if(!clips.length){message='No included source clips in this block; unknown cells remain silent.';emit();return true;}
  state='starting';const run=++epoch;emit();try{const ctx=bridge.context();if(!ctx)throw Error('Audio unavailable.');if(ctx.state!=='running')await ctx.resume();if(run!==epoch||state!=='starting')return true;if(ctx.state!=='running')throw Error('Browser audio unavailable.');if(!bridge.canLoad())throw Error('Transport changed while preparing source clips. Stop other playback and try again.');
   const route=bridge.route(kind==='drums'?'drums':'mix');if(!route)throw Error('Mixer route unavailable.');
   const when=ctx.currentTime+.025;let left=clips.length;
   // One original slice per destination step; no overlapping duplicate candidates.
   for(const c of clips){const node=ctx.createBufferSource();nodes.push(node);node.buffer=buffer;node.connect(route);node.onended=()=>{if(run!==epoch)return;try{node.disconnect();}catch{}if(--left===0){++epoch;nodes=[];state='ready';bridge.setPlaying(false);message='End of selected source clips.';emit();}};}
   for(let i=0;i<clips.length;i++){const c=clips[i];nodes[i].start(when+c.when,c.offset,c.duration);}
   state='playing';bridge.setPlaying(true);message=kind==='drums'?'Playing selected original drum-stem slices.':'Playing selected original mixed-source slices (not isolated drums).';emit();
  }catch(e){if(run===epoch){++epoch;stopNodes();state='ready';bridge.setPlaying(false);message=String(e?.message||'Could not play source clips.');emit();}}return true;
 }

 async function describeEvent(eventId,{authorized=false}={}){
  if(authorized!==true||state!=='ready'||pending||!bridge.canLoad()||!buffer||!report||typeof describeSlice!=='function')throw Error('Stop source playback and confirm authorization first.');
  if(clipAc)throw Error('Wait for the current source descriptor.');
  const current=getDraft(),draft=current?.draft,block=draft?.blocks?.[current?.block],event=draft?.events?.find(e=>e.id===eventId);
  if(!isIssuedDraft(draft)||draft.source?.identity!==identity||!block||!event||!Number.isInteger(event.step)||event.step<block.firstStep||event.step>=block.stepEnd)throw Error('Choose an original source observation in the current block.');
  const f=report.frames[event.sourceFrame],p=f?.percussion;
  if(f?.status!=='observed'||p?.status!=='candidate'||p.label!==event.label||f.start!==event.start||f.end!==event.end)throw Error('Source observation provenance mismatch.');
  const run=epoch,sourceReport=report,sourceKind=kind,c=clipAc=new AbortController();
  try{
   const descriptor=await describeSlice(buffer,sourceReport,f.start,f.end,{authorized:true,signal:c.signal});
   const now=getDraft();if(c.signal.aborted||run!==epoch||state!=='ready'||report!==sourceReport||now?.draft!==draft||now?.block!==current.block)return null;
   const ref=Object.freeze({descriptor,sourceKind:sourceKind==='drums'?'isolated-drum':'mixed'});issuedClipRefs.set(ref,sourceReport);return ref;
  }catch(e){if(c.signal.aborted||run!==epoch)return null;throw e;}finally{if(clipAc===c)clipAc=null;}
 }
 function compare(){if(state!=='ready'||!buffer||!report)throw Error('Stop source playback before comparison.');const current=getDraft();if(!isIssuedDraft(current?.draft))throw Error('Source grid unavailable.');return compareBlock(current.draft,current.block,report,identity,kind,buffer);}
 return Object.freeze({load,clear,stop,gridChanged,transport,compare,ownsTransport,snapshot,describeEvent,ownsDescriptor:ref=>!!report&&issuedClipRefs.get(ref)===report,usesReport:r=>report!==null&&r===report});
}
return Object.freeze({createController,plan,compareBlock});
});
