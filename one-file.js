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
/* Source-fidelity plan: retain original source at its original sample coordinates.
   Only an explicit edit removes or moves an existing observation (at most one
   grid step). Mute/exclude wins overlapping ownership. One moved candidate per
   destination step; collision losers and clipped move tails stay at source.
   A successful move may layer over preserved destination audio; raw comparison
   sums that same overlap. No uncovered source is synthesized. */
function mergeIntervals(list){const out=[];for(const x of list.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])){if(x[1]<=x[0])continue;const last=out.at(-1);if(last&&x[0]<=last[1])last[1]=Math.max(last[1],x[1]);else out.push(x.slice());}return out;}
function subtractIntervals(start,end,removed){if(end<=start)return [];const out=[];let cursor=start,lo=0,hi=removed.length;while(lo<hi){const mid=(lo+hi)>>1;if(removed[mid][1]<=start)lo=mid+1;else hi=mid;}for(let i=lo;i<removed.length;i++){const [a,b]=removed[i];if(b<=cursor)continue;if(a>=end)break;if(a>cursor)out.push([cursor,Math.min(a,end)]);cursor=Math.max(cursor,b);if(cursor>=end)break;}if(cursor<end)out.push([cursor,end]);return out;}
function sumIntervals(intervals){return intervals.reduce((n,[a,b])=>n+b-a,0);}
function planFidelity(draft,index,report,identity,kind,buffer){
 if(!draft||draft.source?.identity!==identity||!Number.isInteger(index)||!draft.blocks[index])throw Error('Choose an original source-backed block.');
 const rate=buffer?.sampleRate,count=buffer?.length,grid=draft.grid,block=draft.blocks[index];
 if(!Number.isInteger(count)||count<=0||!Number.isFinite(rate)||rate<16000||rate>48000||!Number.isFinite(grid.stepSeconds)||grid.stepSeconds<=0||!Number.isFinite(grid.beatOffsetSeconds)||!Number.isInteger(grid.stepCount)||grid.stepCount<1||!Number.isFinite(block.start)||!Number.isFinite(block.end)||block.start<0||block.end<=block.start||block.end>report.duration+1/rate||Math.abs(count/rate-report.duration)>1/rate)throw Error('Source sample bounds do not match inspection.');
 const frame=t=>Math.max(0,Math.min(count,Math.round(t*rate))),start=frame(block.start),end=frame(block.end),total=end-start;
 if(total<1)throw Error('No complete samples in this interval.');
 const maxSlice=Math.max(1,Math.floor(grid.stepSeconds*rate)),muted=[],moves=new Map();let collisions=0,unplaced=0;
 for(const e of draft.events){if(e.status==='included'&&e.step===e.originalStep)continue;const f=report.frames[e.sourceFrame],p=f?.percussion;
  if(f?.status!=='observed'||p?.status!=='candidate'||p.label!==e.label||f.start!==e.start||f.end!==e.end||e.start<0||e.end>report.duration)continue;
  const a=frame(e.start),b=Math.min(frame(e.end),a+maxSlice);if(b<=a)continue;
  if(e.status==='muted'||e.status==='excluded'){muted.push([a,b]);continue;}
  if(e.status!=='included'||!Number.isInteger(e.step)||e.step<0||e.step>=grid.stepCount)continue;
  const previous=moves.get(e.step),candidate={a,b,event:e};if(previous){collisions++;if(e.confidence<previous.event.confidence||(e.confidence===previous.event.confidence&&e.sourceFrame>previous.event.sourceFrame))continue;}
  moves.set(e.step,candidate);
 }
 const muteUnion=mergeIntervals(muted),moved=[],removed=muteUnion.map(x=>x.slice());let claimedEnd=0;
 const ordered=[...moves.values()].sort((a,b)=>a.a-b.a||b.event.confidence-a.event.confidence||a.event.sourceFrame-b.event.sourceFrame);
 for(const {a,b,event:e} of ordered){const d=frame(grid.beatOffsetSeconds+e.step*grid.stepSeconds),limit=frame(grid.beatOffsetSeconds+(e.step+1)*grid.stepSeconds);let placed=0;
  // Earlier accepted move owns overlapping original samples; muted portions
  // never move. Destination tail that does not fit remains at source.
  for(const [u,v] of subtractIntervals(Math.max(a,claimedEnd),b,muteUnion)){
   const at=d+u-a,n=Math.max(0,Math.min(v-u,limit-at,count-at));if(!n)continue;
   moved.push({from:u,at,end:at+n,sourceFrame:e.sourceFrame});removed.push([u,u+n]);claimedEnd=Math.max(claimedEnd,u+n);placed+=n;
  }if(placed<b-a)unplaced++;
 }
 const clips=[],route=kind==='drums'?'drums':'mix',allRemoved=mergeIntervals(removed);
 function add(from,at,len,sourceFrame){if(len<=0)return;clips.push(Object.freeze({sourceFrame,when:(at-start)/rate,offset:from/rate,duration:len/rate,route,fromFrame:from,destFrame:at-start,lengthFrames:len}));}
 const baseline=subtractIntervals(start,end,allRemoved);for(const [a,b] of baseline)add(a,a,b-a,null);
 for(const m of moved){const a=Math.max(start,m.at),b=Math.min(end,m.end);if(b>a)add(m.from+a-m.at,a,b-a,m.sourceFrame);}
 clips.sort((a,b)=>a.destFrame-b.destFrame||(a.sourceFrame===null?-1:b.sourceFrame===null?1:a.sourceFrame-b.sourceFrame));
 const coverage=sumIntervals(mergeIntervals(clips.map(c=>[c.destFrame,c.destFrame+c.lengthFrames]))),scheduled=clips.reduce((n,c)=>n+c.lengthFrames,0),preserved=sumIntervals(baseline);
 return Object.freeze({clips:Object.freeze(clips),start,total,rate,coverageFrames:coverage,preservedFrames:preserved,overlapFrames:scheduled-coverage,collisions,unplaced,changed:coverage!==total||scheduled!==coverage||clips.some(c=>c.fromFrame!==start+c.destFrame)});
}
function compareFidelity(draft,index,report,identity,kind,buffer){
 const p=planFidelity(draft,index,report,identity,kind,buffer);if(!p.changed)throw Error('Edit an observed source window that changes this selected block first.');
 const data=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));let originalEnergy=0,editedEnergy=0,originalPeak=0,editedPeak=0,next=0,active=[];
 for(let t=0;t<p.total;t++){
  while(next<p.clips.length&&p.clips[next].destFrame<=t)active.push(p.clips[next++]);for(let j=active.length-1;j>=0;j--)if(t>=active[j].destFrame+active[j].lengthFrames)active.splice(j,1);
  for(const a of data){const original=a[p.start+t];let edited=0;for(const c of active)edited+=a[c.fromFrame+t-c.destFrame];if(!Number.isFinite(original)||!Number.isFinite(edited))throw Error('Invalid original source sample.');originalEnergy+=original*original;editedEnergy+=edited*edited;originalPeak=Math.max(originalPeak,Math.abs(original));editedPeak=Math.max(editedPeak,Math.abs(edited));}
 }
 const denom=p.total*buffer.numberOfChannels;return Object.freeze({originalRms:Math.sqrt(originalEnergy/denom),editedRms:Math.sqrt(editedEnergy/denom),originalPeak,editedPeak,coverage:p.coverageFrames/p.total,preserved:p.preservedFrames/p.total,omittedSeconds:(p.total-p.coverageFrames)/p.rate,overlapSeconds:p.overlapFrames/p.rate,collisions:p.collisions,unplaced:p.unplaced,clips:p.clips.length,duration:p.total/p.rate,warning:'Raw sample-aligned source coverage, not marker certainty or instrument accuracy. Overlapping copies are summed; mixer/FX output and isolation are not measured.'});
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
const SOURCE_FORMAT='groove-original-source-relink-v1';
const fields=(o,k)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
function validateSourceSlot(s){
 if(!fields(s,['format','sha256','bytes','codec','kind','mode','bpm','offset','block','duration','edits'])||s.format!==SOURCE_FORMAT||typeof s.sha256!=='string'||!(/^[0-9a-f]{64}$/).test(s.sha256)||!['wav','mp3'].includes(s.codec)||!Number.isInteger(s.bytes)||s.bytes<1||s.bytes>(s.codec==='mp3'?32:128)*1024*1024||!['mix','drums'].includes(s.kind)||!['markers','fidelity'].includes(s.mode)||!Number.isFinite(s.duration)||s.duration<=0||s.duration>600||!Number.isFinite(s.bpm)||s.bpm<30||s.bpm>300||!Number.isFinite(s.offset)||s.offset<0||s.offset>=s.duration||!Number.isInteger(s.block)||s.block<0||s.block>=188||!Array.isArray(s.edits)||s.edits.length>14063)return false;
 const seen=new Set(),stepSeconds=60/s.bpm/4;let steps=Math.ceil((s.duration-s.offset)/stepSeconds);while(steps>0&&s.offset+(steps-1)*stepSeconds>=s.duration)steps--;
 if(steps<1||steps>12000||s.block>=Math.ceil(steps/64))return false;
 for(const e of s.edits){if(!fields(e,['sourceFrame','start','end','label','originalStep','step','status'])||!Number.isInteger(e.sourceFrame)||e.sourceFrame<0||e.sourceFrame>=14063||seen.has(e.sourceFrame)||!Number.isFinite(e.start)||!Number.isFinite(e.end)||e.start<0||e.end<=e.start||e.end>s.duration||!['low transient','mid transient','high transient'].includes(e.label)||![e.originalStep,e.step].every(x=>x===null||Number.isInteger(x)&&x>=0&&x<steps)||!['included','muted','excluded'].includes(e.status)||(e.step===null&&e.originalStep!==null)||(e.status==='included'&&e.step===e.originalStep))return false;seen.add(e.sourceFrame);}
 return true;
}
async function digestBytes(bytes){if(!globalThis.crypto?.subtle?.digest)return null;const hash=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes));return [...hash].map(x=>x.toString(16).padStart(2,'0')).join('');}
function createController({bridge,analyze,describeSlice,onReport,onClear=()=>{},getDraft,isIssuedDraft,onChange=()=>{},available=()=>true,digest=digestBytes}){
 let state='idle',pending=false,ac=null,clipAc=null,epoch=0,report=null,identity=null,buffer=null,kind='mix',mode='markers',nodes=[],message='',progress=0,fingerprint=null,sourceBytes=0,codec=null;
 const issuedClipRefs=new WeakMap();
 const ownsTransport=()=>state!=='idle';const snapshot=()=>Object.freeze({state,pending,message,progress,kind,mode,duration:report?.duration||0});const emit=()=>onChange(snapshot());
 function stopNodes(){const old=nodes;nodes=[];for(const n of old){n.onended=null;try{n.stop();}catch{}try{n.disconnect();}catch{}}}
 function stop(reason='Stopped. Edit or choose a block, then press main Play.'){if(!['starting','playing'].includes(state))return;++epoch;stopNodes();state='ready';message=reason;bridge.setPlaying(false);emit();}
 function clear(reason='One-file source cleared. Studio unchanged.'){const old=report,wasOwned=ownsTransport();++epoch;ac?.abort();ac=null;clipAc?.abort();clipAc=null;stopNodes();report=null;buffer=null;identity=null;fingerprint=null;sourceBytes=0;codec=null;state='idle';progress=0;message=reason;if(wasOwned)bridge.setPlaying(false);if(old)onClear(old);emit();}
 async function load(file,{authorized=false,sourceKind='mix',bpm,playMode='markers',relink=null}={}){
  if(relink!==null&&(!validateSourceSlot(relink)||relink.kind!==sourceKind||relink.mode!==playMode||relink.bpm!==bpm))throw Error('Invalid original-source relink metadata.');
  if(authorized!==true)throw Error('Confirm ownership or permission for the local recording.');
  if(pending||ownsTransport()||!available()||!bridge.canLoad())throw Error('Stop Studio, clear other imports and wait for any pending decode.');
  const format=String(file?.name||'').toLowerCase().match(/\.(wav|mp3)$/)?.[1];if(!format||typeof file.arrayBuffer!=='function'||!Number.isInteger(file.size)||file.size<=0||file.size>(format==='mp3'?32:128)*1024*1024)throw Error('Choose a local WAV or MP3 within the size limits.');
  if(!['markers','fidelity'].includes(playMode)||!['mix','drums'].includes(sourceKind)||!Number.isFinite(bpm)||bpm<30||bpm>300)throw Error('Choose a source type and grid BPM.');
  if(relink&&(format!==relink.codec||file.size!==relink.bytes))throw Error('Selected file size or format does not match the saved original.');
  state='loading';pending=true;kind=sourceKind;mode=playMode;progress=0;message='Inspecting and preparing original source clips…';const run=++epoch,controller=ac=new AbortController();emit();
  try{const bytes=await file.arrayBuffer();if(run!==epoch||controller.signal.aborted)return false;if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==file.size)throw Error('Source file size changed.');
   let hash=null;try{hash=await digest(bytes);}catch(e){if(relink)throw e;}if(run!==epoch||controller.signal.aborted)return false;
   if(hash!==null&&(typeof hash!=='string'||!(/^[0-9a-f]{64}$/).test(hash)))hash=null;
   if(relink&&hash!==relink.sha256)throw Error('Original file SHA-256 does not match. No decode or edits applied.');
   if(!bridge.canLoad())throw Error('Studio transport changed before inspection.');
   const result=await analyze(bytes,{format,authorized:true,signal:controller.signal,onProgress:p=>{if(run===epoch&&!controller.signal.aborted){progress=p;emit();}}});
   if(run!==epoch||controller.signal.aborted)return false;if(!bridge.canLoad())throw Error('Studio transport changed during inspection.');
   const b=result?.buffer,r=result?.report;if(!b||!r||!Number.isInteger(b.length)||b.length<1||![1,2].includes(b.numberOfChannels)||!Number.isFinite(b.sampleRate)||b.sampleRate<16000||b.sampleRate>48000||b.length*b.numberOfChannels*4>MAX||Math.abs(b.length/b.sampleRate-r.duration)>1/b.sampleRate)throw Error('Decoded source does not match inspection.');
   if(relink&&r.duration!==relink.duration)throw Error('Fresh source duration differs from saved analysis. No edits applied.');
   buffer=b;report=r;const draft=onReport(r,bpm,kind,relink);if(!isIssuedDraft(draft)||!draft.source?.identity)throw Error('Could not build source-backed grid.');identity=draft.source.identity;fingerprint=hash;sourceBytes=file.size;codec=format;
   if(run!==epoch||controller.signal.aborted)return false;
   state='ready';message=mode==='fidelity'?'Original block ready. Unknown markers do not mute source audio. Edit real observations or press main Play.':'One file ready. Edit source markers, then press main Play to hear the selected block.';progress=1;emit();return true;
  }catch(e){if(run===epoch){clear(String(e?.message||'One-file analysis failed.'));throw e;}return false;}finally{pending=false;if(ac===controller)ac=null;emit();}
 }
 function portableSource({authorized=false}={}){
  if(authorized!==true||state!=='ready'||pending||clipAc||!fingerprint||!bridge.canLoad())return null;
  const current=getDraft(),draft=current?.draft;if(!isIssuedDraft(draft)||draft.source?.identity!==identity)return null;
  const slot={format:SOURCE_FORMAT,sha256:fingerprint,bytes:sourceBytes,codec,kind,mode,bpm:draft.grid.bpm,offset:draft.grid.beatOffsetSeconds,block:current.block,duration:report.duration,edits:draft.events.filter(e=>e.step!==e.originalStep||e.status!=='included').map(({sourceFrame,start,end,label,originalStep,step,status})=>Object.freeze({sourceFrame,start,end,label,originalStep,step,status}))};
  return validateSourceSlot(slot)?Object.freeze({...slot,edits:Object.freeze(slot.edits)}):null;
 }
 function gridChanged(){clipAc?.abort();if(['starting','playing'].includes(state))stop('Source grid edited. Press Play again to hear the changed block.');}
 async function transport(event){if(!ownsTransport())return false;if(['starting','playing'].includes(state)){stop();return true;}if(event?.isTrusted!==true||state!=='ready')return true;if(clipAc){message='Wait for source descriptor measurement to finish.';emit();return true;}
  if(!bridge.canLoad()){message='Stop Studio playback and other audio first.';emit();return true;}
  const current=getDraft(),draft=current?.draft,index=current?.block;if(!isIssuedDraft(draft)){message='Source grid unavailable.';emit();return true;}
  let clips;try{clips=mode==='fidelity'?planFidelity(draft,index,report,identity,kind,buffer).clips:plan(draft,index,report,identity,kind);}catch(e){message=e.message;emit();return true;}
  if(!clips.length){message=mode==='fidelity'?'No source remains scheduled in this block after edits.':'No included source clips in marker-only mode; unclassified intervals are omitted.';emit();return true;}
  state='starting';const run=++epoch;emit();try{const ctx=bridge.context();if(!ctx)throw Error('Audio unavailable.');if(ctx.state!=='running')await ctx.resume();if(run!==epoch||state!=='starting')return true;if(ctx.state!=='running')throw Error('Browser audio unavailable.');if(!bridge.canLoad())throw Error('Transport changed while preparing source clips. Stop other playback and try again.');
   const route=bridge.route(kind==='drums'?'drums':'mix');if(!route)throw Error('Mixer route unavailable.');
   const when=ctx.currentTime+.025;let left=clips.length;
   // One original slice per destination step; no overlapping duplicate candidates.
   for(const c of clips){const node=ctx.createBufferSource();nodes.push(node);node.buffer=buffer;node.connect(route);node.onended=()=>{if(run!==epoch)return;try{node.disconnect();}catch{}if(--left===0){++epoch;nodes=[];state='ready';bridge.setPlaying(false);message='End of selected source clips.';emit();}};}
   for(let i=0;i<clips.length;i++){const c=clips[i];nodes[i].start(when+c.when,c.offset,c.duration);}
   state='playing';bridge.setPlaying(true);message=mode==='fidelity'?'Playing the original source block with only explicit source edits. Unknown markers do not mute original audio.':kind==='drums'?'Playing selected original drum-stem slices.':'Playing selected original mixed-source slices (not isolated drums).';emit();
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
 function compare(){if(state!=='ready'||!buffer||!report)throw Error('Stop source playback before comparison.');const current=getDraft();if(!isIssuedDraft(current?.draft))throw Error('Source grid unavailable.');return mode==='fidelity'?compareFidelity(current.draft,current.block,report,identity,kind,buffer):compareBlock(current.draft,current.block,report,identity,kind,buffer);}
 function setMode(next){if(!['fidelity','markers'].includes(next)||state==='loading')return false;if(next!==mode){gridChanged();mode=next;message=mode==='fidelity'?'Source fidelity: original intervals retained unless explicitly edited.':'Marker-only: only selected candidate clips; other source intervals omitted.';emit();}return true;}
 return Object.freeze({load,portableSource,clear,stop,gridChanged,transport,compare,setMode,ownsTransport,snapshot,describeEvent,ownsDescriptor:ref=>!!report&&issuedClipRefs.get(ref)===report,usesReport:r=>report!==null&&r===report});
}
return Object.freeze({createController,validateSourceSlot,plan,compareBlock,planFidelity,compareFidelity});
});
