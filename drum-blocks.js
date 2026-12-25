/* Editable markers from genuine source percussion observations only.
   Not a generated drum pattern, drum transcription, or source separation. */
(function(root,factory){
 const inspect=typeof module==='object'&&module.exports?require('./v2-file-inspection.js'):root.GrooveAcidTranscription;
 const api=factory(inspect);if(typeof module==='object'&&module.exports)module.exports=api;else root.GrooveDrumBlocks=api;
})(typeof globalThis==='object'?globalThis:this,function(inspect){
'use strict';
const LIMITS=Object.freeze({minBpm:30,maxBpm:300,maxSeconds:600,maxFrames:14063,maxSteps:12000});
const VALID=new Set(['low transient','mid transient','high transient']);
const issued=new WeakSet(),sourceIds=new WeakMap();let nextSource=0;
function freeze(x){if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;}
function finite(x){return typeof x==='number'&&Number.isFinite(x);}
function sourceFor(report){
 if(!sourceIds.has(report))sourceIds.set(report,'local-inspection-'+(++nextSource));
 return {identity:sourceIds.get(report),duration:report.duration,windowSeconds:report.windowSeconds,hopSeconds:report.hopSeconds,chapters:report.chapters,windowCount:report.frames.length};
}
function gridFor(duration,bpm,beatOffsetSeconds){
 if(!finite(duration)||duration<=0||duration>LIMITS.maxSeconds||!finite(bpm)||bpm<LIMITS.minBpm||bpm>LIMITS.maxBpm||!finite(beatOffsetSeconds)||beatOffsetSeconds<0||beatOffsetSeconds>=duration)throw Error('Choose a BPM of 30–300 and an offset within the actual source duration.');
 const stepSeconds=60/bpm/4;let stepCount=Math.ceil((duration-beatOffsetSeconds)/stepSeconds);
 while(stepCount>0&&beatOffsetSeconds+(stepCount-1)*stepSeconds>=duration)stepCount--;
 if(stepCount<1||stepCount>LIMITS.maxSteps)throw Error('Grid is outside the bounded source duration.');
 return {bpm,beatOffsetSeconds,stepSeconds,stepsPerBar:16,stepsPerBlock:64,stepCount};
}
function nearestStep(start,grid){
 if(start<grid.beatOffsetSeconds)return null;
 const n=Math.round((start-grid.beatOffsetSeconds)/grid.stepSeconds);
 return n>=0&&n<grid.stepCount?n:null;
}
function buildState(source,grid,events){
 const cells=Array.from({length:grid.stepCount},(_,step)=>({step,eventIds:[],activeEventIds:[],collisionCount:0,activeCount:0,mutedCount:0,excludedCount:0,status:'unknown'})),unplacedEventIds=[];
 for(const event of events){
  if(event.step===null){unplacedEventIds.push(event.id);continue;}
  const cell=cells[event.step];
  cell.eventIds.push(event.id);if(event.status==='included'){cell.activeEventIds.push(event.id);cell.activeCount++;}else if(event.status==='muted')cell.mutedCount++;else cell.excludedCount++;
  cell.collisionCount=Math.max(0,cell.activeCount-1);
  if(event.step!==event.originalStep||event.status!=='included')cell.status='edited';else if(cell.status==='unknown')cell.status='observed';
 }
 const blocks=[];
 for(let firstStep=0;firstStep<cells.length;firstStep+=grid.stepsPerBlock){
  const stepEnd=Math.min(cells.length,firstStep+grid.stepsPerBlock),start=grid.beatOffsetSeconds+firstStep*grid.stepSeconds,end=Math.min(source.duration,grid.beatOffsetSeconds+stepEnd*grid.stepSeconds);
  blocks.push({index:blocks.length,firstStep,stepEnd,start,end,cells:cells.slice(firstStep,stepEnd),
   chapterIndices:source.chapters.filter(c=>c.start<end&&c.end>start).map(c=>c.index)});
 }
 return freeze({format:'groove-drum-blocks-v1',source,grid,events,blocks,unplacedEventIds,
  warning:'Editable markers only from original observed low/mid/high transient windows; not specific drum instruments or a drum transcription. Original times are approximate observation windows. Grid BPM and first beat are user input, not detected. Empty cells mean unknown, not confirmed silence. Moves are user retiming, not source evidence. No audio, generated hits, MIDI, or playback.'});
}
function fromReport(report,bpm,beatOffsetSeconds){
 if(!Array.isArray(report.frames)||report.frames.length>LIMITS.maxFrames)throw Error('Source report exceeds observation limits.');
 const source=sourceFor(report),grid=gridFor(source.duration,bpm,beatOffsetSeconds),events=[];
 for(let i=0;i<report.frames.length;i++){
  const f=report.frames[i],p=f.percussion;
  if(f.status!=='observed'||p?.status!=='candidate'||!VALID.has(p.label)||!finite(p.confidence)||p.confidence<0||p.confidence>1||!finite(f.start)||!finite(f.end)||f.start<0||f.end<=f.start||f.end>source.duration)continue;
  const step=nearestStep(f.start,grid);
  events.push({id:'frame-'+i,sourceFrame:i,start:f.start,end:f.end,label:p.label,confidence:p.confidence,originalStep:step,step,status:'included'});
 }
 return buildState(source,grid,events);
}
function create(report,{authorized=false,bpm,beatOffsetSeconds=0}={}){
 if(authorized!==true||!inspect?.isIssuedReport?.(report))throw Error('Use an original issued authorized inspection report.');
 const state=fromReport(report,bpm,beatOffsetSeconds);issued.add(state);return state;
}
const eventIndexes=new WeakMap();
function indexFor(state){
 let index=eventIndexes.get(state);
 if(!index){index=new Map(state.events.map((e,i)=>[e.id,i]));eventIndexes.set(state,index);}
 return index;
}
function insertBySourceOrder(ids,id,index){
 const k=index.get(id);let lo=0,hi=ids.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(index.get(ids[mid])<k)lo=mid+1;else hi=mid;}
 ids.splice(lo,0,id);return ids;
}
function recalcCell(step,ids,events,index){
 const cell={step,eventIds:ids,activeEventIds:[],collisionCount:0,activeCount:0,mutedCount:0,excludedCount:0,status:'unknown'};
 for(const id of ids){const event=events[index.get(id)];
  if(event.status==='included'){cell.activeEventIds.push(id);cell.activeCount++;}else if(event.status==='muted')cell.mutedCount++;else cell.excludedCount++;
  if(event.step!==event.originalStep||event.status!=='included')cell.status='edited';else if(cell.status==='unknown')cell.status='observed';
 }
 cell.collisionCount=Math.max(0,cell.activeCount-1);return cell;
}
function applySharedEdit(state,eventIndex,old,event){
 const events=state.events.slice();events[eventIndex.get(event.id)]=event;
 const changed=old.step!==event.step||old.status!==event.status;
 let blocks=state.blocks,unplacedEventIds=state.unplacedEventIds;
 if(changed){
  const touched=new Set([old.step,event.step]);touched.delete(null);
  if(touched.size){
   blocks=state.blocks.slice();const editedBlocks=new Map();
   for(const step of touched){
    const bi=Math.floor(step/state.grid.stepsPerBlock),originalBlock=state.blocks[bi],ci=step-originalBlock.firstStep,oldCell=originalBlock.cells[ci];
    let ids=oldCell.eventIds.filter(id=>id!==event.id);
    if(step===event.step)insertBySourceOrder(ids,event.id,eventIndex);
    let b=editedBlocks.get(bi);if(!b){b={...originalBlock,cells:originalBlock.cells.slice()};editedBlocks.set(bi,b);blocks[bi]=b;}
    b.cells[ci]=recalcCell(step,ids,events,eventIndex);
   }
  }
  if((old.step===null)!==(event.step===null)){
   unplacedEventIds=state.unplacedEventIds.filter(id=>id!==event.id);
   if(event.step===null)insertBySourceOrder(unplacedEventIds,event.id,eventIndex);
  }
 }
 const next=freeze({...state,events,blocks,unplacedEventIds});eventIndexes.set(next,eventIndex);return next;
}
function updateState(state,{eventId,action,step}={}){
 if(!['move','mute','unmute','exclude','restore'].includes(action))throw Error('Only retime or exclude/restore existing source observations.');
 const eventIndex=indexFor(state),index=eventIndex.get(eventId);
 if(index===undefined)throw Error('Existing source event not found.');
 const e={...state.events[index]};
 if(action==='move'){
  if(!Number.isInteger(step)||step<0||step>=state.grid.stepCount)throw Error('Choose an existing grid step within the source duration.');
  e.step=step;
 }else if(action==='mute'){
  if(e.status==='excluded')throw Error('Restore an excluded event first.');e.status='muted';
 }else if(action==='unmute'){
  if(e.status==='excluded')throw Error('Restore an excluded event first.');e.status='included';
 }else if(action==='exclude')e.status='excluded';
 else {e.step=e.originalStep;e.status='included';}
 return applySharedEdit(state,eventIndex,state.events[index],e);
}
function edit(state,action){if(!issued.has(state))throw Error('Use an original issued drum-block editor state.');const next=updateState(state,action);issued.add(next);return next;}
function relinkEdits(state,edits){
 if(!issued.has(state)||!Array.isArray(edits)||edits.length>LIMITS.maxFrames)throw Error('Use fresh issued source evidence.');
 const byFrame=new Map(state.events.map(e=>[e.sourceFrame,e])),seen=new Set(),updates=new Map();
 for(const x of edits){
  const e=byFrame.get(x.sourceFrame);
  if(!e||seen.has(x.sourceFrame)||e.status!=='included'||e.step!==e.originalStep||x.start!==e.start||x.end!==e.end||x.label!==e.label||x.originalStep!==e.originalStep||!['included','muted','excluded'].includes(x.status)||!(x.step===null&&e.originalStep===null||Number.isInteger(x.step)&&x.step>=0&&x.step<state.grid.stepCount))throw Error('Saved edit does not match fresh original source evidence.');
  seen.add(x.sourceFrame);updates.set(x.sourceFrame,{...e,step:x.step,status:x.status});
 }
 const next=buildState(state.source,state.grid,state.events.map(e=>updates.get(e.sourceFrame)||e));issued.add(next);return next;
}
function project(state){
 return freeze({format:'groove-drum-blocks-project-v1',source:state.source,grid:state.grid,chapters:state.source.chapters,
 evidence:state.events.map(e=>({id:e.id,sourceFrame:e.sourceFrame,start:e.start,end:e.end,label:e.label,confidence:e.confidence,originalStep:e.originalStep,status:'unreviewed'})),
 edits:state.events.filter(e=>e.step!==e.originalStep||e.status!=='included').map(e=>({id:e.id,step:e.step,status:e.status,origin:'user-edit'})),
 blocks:state.blocks,unplacedEventIds:state.unplacedEventIds,warning:state.warning});
}
function exportProject(state,{authorized=false}={}){
 if(authorized!==true||!issued.has(state))throw Error('Confirm authorization for the original issued drum-block editor state.');
 return project(state);
}
return Object.freeze({LIMITS,create,edit,relinkEdits,exportProject,isIssuedState:s=>issued.has(s)});
});