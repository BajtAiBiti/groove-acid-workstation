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
function updateState(state,{eventId,action,step}={}){
 if(!['move','mute','unmute','exclude','restore'].includes(action))throw Error('Only retime or exclude/restore existing source observations.');
 const index=state.events.findIndex(e=>e.id===eventId);
 if(index<0)throw Error('Existing source event not found.');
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
 const events=state.events.slice();events[index]=e;return buildState(state.source,state.grid,events);
}
function edit(state,action){if(!issued.has(state))throw Error('Use an original issued drum-block editor state.');const next=updateState(state,action);issued.add(next);return next;}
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
return Object.freeze({LIMITS,create,edit,exportProject,isIssuedState:s=>issued.has(s)});
});