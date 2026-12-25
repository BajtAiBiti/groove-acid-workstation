'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const inspect=require('../v2-file-inspection.js'),blocks=require('../drum-blocks.js');
function silence(n=16000){
 const b=new ArrayBuffer(44+n*2),d=new DataView(b);const s=(p,v)=>[...v].forEach((x,i)=>d.setUint8(p+i,x.charCodeAt(0)));
 s(0,'RIFF');d.setUint32(4,b.byteLength-8,true);s(8,'WAVE');s(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,'data');d.setUint32(40,n*2,true);return b;
}
test('genuine authorized silence yields only unknown grid cells; forged reports and edits rejected',async()=>{
 const report=await inspect.inspectWav(silence(),{authorized:true});
 assert.throws(()=>blocks.create(report,{bpm:120}),/authorized/);
 assert.throws(()=>blocks.create({...report},{authorized:true,bpm:120}),/issued/);
 assert.throws(()=>blocks.create(report,{authorized:true,bpm:0}),/BPM/);
 assert.throws(()=>blocks.create(report,{authorized:true,bpm:120,beatOffsetSeconds:1}),/offset/);
 const state=blocks.create(report,{authorized:true,bpm:120,beatOffsetSeconds:0});
 assert.equal(state.grid.stepCount,8);assert.equal(state.events.length,0);assert.equal(state.blocks.length,1);
 assert.ok(state.blocks[0].cells.every(c=>c.status==='unknown'&&c.collisionCount===0&&c.eventIds.length===0));
 assert.ok(Object.isFrozen(state.blocks[0].cells[0]));assert.ok(Object.isFrozen(state.blocks[0].cells[0].eventIds));
 assert.throws(()=>blocks.edit(state,{eventId:'frame-0',action:'move',step:0}),/not found/);
 assert.throws(()=>blocks.edit({...state},{eventId:'frame-0',action:'move',step:0}),/issued/);
 const out=blocks.exportProject(state,{authorized:true});assert.equal(out.evidence.length,0);assert.equal(out.edits.length,0);
 assert.equal(JSON.parse(JSON.stringify(out)).format,'groove-drum-blocks-project-v1');
 assert.throws(()=>blocks.exportProject(state),/authorization/);
 assert.throws(()=>blocks.exportProject({...state},{authorized:true}),/issued/);
 assert.equal(blocks.create(report,{authorized:true,bpm:100}).source.identity,state.source.identity);
});
// Test private pure grid transforms using inert observation metadata. This fixture is not accepted
// by the public API and is not synthesized musical audio or an actual recording.
const sandbox={module:{exports:{}},require:()=>inspect};
vm.runInNewContext(fs.readFileSync(__dirname+'/../drum-blocks.js','utf8').replace(/return Object\.freeze\(\{LIMITS,create,edit,relinkEdits,exportProject[^}]*\}\);/,'return Object.freeze({fromReport,updateState,project,buildState});'),sandbox);
const privateApi=sandbox.module.exports;
function f(start,end,label,status='observed'){return {start,end,status,percussion:{status:'candidate',label,confidence:.6}};}
test('inert observed markers only, collisions retained, unknown cells and unplaced leading/tail events',()=>{
 const report={duration:1,windowSeconds:.05,hopSeconds:.025,chapters:[{index:0,start:0,end:1,firstFrame:0,frameEnd:6}],
  frames:[f(.01,.06,'low transient'),f(.23,.28,'low transient'),f(.24,.29,'mid transient'),f(.50,.55,'high transient','silence'),f(.51,.56,'kick'),f(.99,1,'high transient')]};
 assert.throws(()=>blocks.create(report,{authorized:true,bpm:120}),/issued/);
 const a=privateApi.fromReport(report,120,.10);
 assert.equal(a.events.length,4);assert.deepEqual(Array.from(a.unplacedEventIds),['frame-0']); // .99 nearest .975 in grid
 const cell=a.blocks[0].cells[1];assert.equal(cell.activeCount,2);assert.equal(cell.collisionCount,1);assert.equal(cell.status,'observed');
 assert.equal(a.blocks[0].cells[2].status,'unknown');
 const b=privateApi.updateState(a,{eventId:'frame-2',action:'move',step:2});
 assert.equal(b.events[2].start,.24);assert.equal(b.events[2].end,.29);assert.equal(b.events[2].label,'mid transient');
 assert.equal(b.events[2].originalStep,1);assert.equal(b.events[2].step,2);assert.equal(b.blocks[0].cells[1].collisionCount,0);
 assert.equal(b.blocks[0].cells[2].status,'edited');assert.equal(a.events[2].step,1);
 const c=privateApi.updateState(b,{eventId:'frame-2',action:'mute'});assert.equal(c.blocks[0].cells[2].mutedCount,1);assert.equal(c.blocks[0].cells[2].activeCount,0);
 const d=privateApi.updateState(c,{eventId:'frame-2',action:'exclude'});assert.equal(d.blocks[0].cells[2].excludedCount,1);
 const out=privateApi.project(d);assert.equal(out.evidence[2].originalStep,1);assert.equal(out.edits[0].origin,'user-edit');assert.equal(out.edits[0].status,'excluded');
 const e=privateApi.updateState(d,{eventId:'frame-2',action:'restore'});assert.equal(e.events[2].step,1);assert.equal(e.events[2].status,'included');assert.equal(e.blocks[0].cells[1].collisionCount,1);
 assert.throws(()=>privateApi.updateState(e,{eventId:'frame-2',action:'move',step:99}),/existing grid step/);
 assert.throws(()=>privateApi.updateState(e,{eventId:'frame-2',action:'add',step:0}),/existing source/);
});
test('bounded full 600-second grid, no invented final event or extended chapter',()=>{
 const report={duration:600,windowSeconds:.04,hopSeconds:.02,chapters:Array.from({length:14},(_,i)=>({index:i,start:i*45,end:Math.min(600,(i+1)*45)})),frames:[f(599.98,600,'high transient')]};
 const state=privateApi.fromReport(report,300,0);
 assert.equal(state.grid.stepCount,12000);assert.equal(state.blocks.length,188);assert.equal(state.blocks.at(-1).end,600);
 assert.equal(state.blocks.at(-1).stepEnd,12000);assert.equal(state.events[0].step,null);assert.equal(state.unplacedEventIds[0],'frame-0');
 assert.equal(state.blocks.at(-1).chapterIndices[0],13);
 assert.ok(state.blocks.flatMap(b=>b.cells).every(c=>c.status==='unknown'));
});

test('fresh issued mock observation reconciliation validates coordinates without adding events',()=>{
 const fixture={duration:1,windowSeconds:.05,hopSeconds:.025,chapters:[{index:0,start:0,end:1}],frames:[{status:'observed',start:.125,end:.175,percussion:{status:'candidate',label:'low transient',confidence:.8}}]};
 const sandbox={module:{exports:{}},require:()=>({isIssuedReport:r=>r===fixture})};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../drum-blocks.js','utf8'),sandbox);
 const api=sandbox.module.exports,state=api.create(fixture,{authorized:true,bpm:120});
 const e=state.events[0],x={sourceFrame:e.sourceFrame,start:e.start,end:e.end,label:e.label,originalStep:e.originalStep,step:3,status:'muted'};
 const result=api.relinkEdits(state,[x]);assert.equal(result.events.length,1);assert.equal(result.events[0].step,3);assert.equal(result.events[0].status,'muted');
 for(const bad of [{...x,end:.19},{...x,label:'mid transient'},{...x,sourceFrame:1},{...x,originalStep:7}])assert.throws(()=>api.relinkEdits(state,[bad]),/fresh/);
 assert.throws(()=>api.relinkEdits(state,[x,x]),/fresh/);assert.throws(()=>api.relinkEdits({...state},[x]),/issued/);
});

test('structural edits exactly match full rebuild and retain untouched identities',()=>{
 const report={duration:20,windowSeconds:.05,hopSeconds:.025,chapters:[{index:0,start:0,end:20}],frames:[f(.01,.06,'low transient'),f(.25,.3,'low transient'),f(.27,.32,'mid transient'),f(8.5,8.55,'high transient'),f(16.2,16.25,'low transient')]};
 let s=privateApi.fromReport(report,120,.1);
 const acts=[['frame-0','move',70],['frame-0','mute'],['frame-0','unmute'],['frame-0','exclude'],['frame-0','restore'],['frame-1','move',100],['frame-2','move',100],['frame-1','mute'],['frame-2','exclude'],['frame-1','restore'],['frame-2','restore']];
 for(const [eventId,action,step] of acts){const before=s,old=before.events.find(e=>e.id===eventId);s=privateApi.updateState(before,{eventId,action,step});const next=s.events.find(e=>e.id===eventId);assert.deepEqual(s,privateApi.buildState(s.source,s.grid,s.events));assert(Object.isFrozen(s)&&Object.isFrozen(next));assert.equal(before.events.find(e=>e.id===eventId),old);const touched=new Set([old.step,next.step].filter(x=>x!==null).map(x=>Math.floor(x/64)));for(let i=0;i<before.blocks.length;i++)if(!touched.has(i))assert.equal(s.blocks[i],before.blocks[i]);assert.equal(s.source,before.source);assert.equal(s.grid,before.grid);}
});
test('maximum metadata-only grid repeated edits preserve untouched blocks',()=>{
 const r={duration:600,windowSeconds:.01,hopSeconds:600/14063,chapters:Array.from({length:14},(_,index)=>({index,start:index*45,end:Math.min(600,(index+1)*45)})),frames:Array.from({length:14063},(_,i)=>f(i*600/14063,i*600/14063+.01,'low transient'))};let s=privateApi.fromReport(r,300,0);assert.equal(s.grid.stepCount,12000);for(let i=0;i<20;i++){const previous=s;s=privateApi.updateState(s,{eventId:'frame-'+(14062-i),action:'mute'});assert.equal(s.blocks[0],previous.blocks[0]);}assert.deepEqual(s,privateApi.buildState(s.source,s.grid,s.events));
});
