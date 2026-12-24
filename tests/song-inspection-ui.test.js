'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../song-inspection-ui.js','utf8');
test('permission, progress, review, export, cancel and reset: inert DOM only',async()=>{
 class Node{constructor(tag){this.tagName=tag;this.children=[];this.events={};this.checked=false;this.value='';this.disabled=false;this.hidden=false;}appendChild(n){this.children.push(n);return n}append(...ns){this.children.push(...ns)}replaceChildren(...ns){this.children=ns}addEventListener(t,fn){this.events[t]=fn}emit(t){return this.events[t]?.()}click(){this.clicked=true}remove(){}}
 const ids='recording authorized analyze cancel reset progress status results warning counts chapter filter prev next pageInfo observations selectedCount clearSelection export'.split(' ');
 const el=Object.fromEntries(ids.map(id=>[id,new Node(id)]));el.filter.value='all';el.results.hidden=true;
 const host=new Node('details'),entry=new Node('a'),arranger=new Node('div');host.open=false;
 const body=new Node('body');let inspected=0,reviewed=0,blobData=null,delay=false,resolve,reads=0;const formats=[];
 const unknown={status:'unknown',confidence:0};
 const mockReport={duration:1,chapters:[{index:0,start:0,end:.2,firstFrame:0,frameEnd:2},{index:1,start:.2,end:1,firstFrame:2,frameEnd:4}],windowSeconds:.5,hopSeconds:.1,warning:'Mixed-file heuristic candidates',frames:[
 {start:0,end:.5,status:'observed',percussion:{status:'candidate',label:'low transient',confidence:.5},bass:unknown,chord:unknown},
 {start:.1,end:.6,status:'silence',percussion:unknown,bass:unknown,chord:unknown},
 {start:.2,end:.7,status:'observed',percussion:unknown,bass:{status:'candidate',label:'mock pitch',confidence:.4},chord:unknown},
 {start:.8,end:1,status:'partial',percussion:unknown,bass:unknown,chord:unknown}
 ]};
 const context={document:{body,createElement:t=>new Node(t),getElementById:id=>id==='song-inspection'?host:id==='song-inspection-entry'?entry:id==='songReferenceChapters'?arranger:el[id.replace(/^ga-inspect-/,'')]},AbortController,
 GrooveAcidTranscription:{LIMITS:{bytes:100},async inspectAudio(data,{format,authorized,signal,onProgress}){assert.equal(authorized,true);assert.equal(signal.aborted,false);inspected++;formats.push(format);onProgress(.5);if(delay)await new Promise(r=>resolve=r);onProgress(1);return mockReport;},reviewExport(r,accepted,{authorized}){assert.equal(r,mockReport);assert.equal(authorized,true);assert.equal(accepted.length,reviewed===0?1:2);assert.equal(accepted[0].frame,0);assert.equal(accepted[0].kind,'percussion');if(reviewed===1){assert.equal(accepted[1].frame,2);assert.equal(accepted[1].kind,'bass');}reviewed++;return {observations:Array.from(accepted,x=>({kind:x.kind}))};}},
 Blob:class{constructor(parts){blobData=parts.join('')}},URL:{createObjectURL:()=> 'blob:local',revokeObjectURL(){}},setTimeout:f=>f(),addEventListener(){}};
 vm.runInNewContext(source,context);assert.equal(host.open,false);assert.equal(el.analyze.disabled,true);entry.emit('click');assert.equal(host.open,true);assert.equal(inspected,0);
 el.recording.files=[{name:'fixture.WAV',size:10,type:'audio/mpeg',arrayBuffer:async()=>{reads++;return new ArrayBuffer(10)}}];el.recording.emit('change');await el.analyze.emit('click');assert.equal(inspected,0);assert.equal(reads,0);el.authorized.checked=true;el.authorized.emit('change');assert.equal(el.analyze.disabled,false);
 await el.analyze.emit('click');assert.equal(inspected,1);assert.equal(formats[0],'wav');assert.equal(el.progress.value,1);assert.equal(el.results.hidden,false);assert.equal(el.export.disabled,true);assert.match(el.counts.textContent,/2 candidate · 0 unknown · 1 silence · 1 partial/);
 const check=el.observations.children[0].children[1].children[0];assert.equal(check.checked,false);check.checked=true;check.emit('change');assert.equal(el.export.disabled,false);el.export.emit('click');assert.equal(reviewed,1);assert.match(blobData,/percussion/);
 assert.equal(el.chapter.children.length,2);assert.equal(arranger.hidden,false);assert.equal(arranger.children.length,3);
 arranger.children[2].emit('click');assert.equal(el.chapter.value,'1');assert.equal(el.observations.children.length,2);assert.equal(el.export.disabled,false);assert.match(el.observations.children[0].children[0].textContent,/0.200/);
 const second=el.observations.children[0].children[2].children[0];second.checked=true;second.emit('change');el.export.emit('click');assert.equal(reviewed,2);assert.match(blobData,/bass/);
 arranger.children[1].emit('click');assert.equal(el.chapter.value,'0');assert.equal(el.observations.children[0].children[1].children[0].checked,true);
 el.filter.value='silence';el.filter.emit('change');assert.equal(el.observations.children.length,1);assert.equal(el.observations.children[0].children[1].tagName,'p');
 el.clearSelection.emit('click');assert.equal(el.export.disabled,true);
 el.recording.files=[{name:'fixture.mp3',type:'audio/wav',size:10,arrayBuffer:async()=>{reads++;return new ArrayBuffer(10)}}];el.recording.emit('change');assert.equal(arranger.hidden,true);assert.equal(arranger.children.length,0);assert.equal(el.authorized.checked,false);await el.analyze.emit('click');assert.equal(inspected,1);assert.equal(reads,1);
 el.authorized.checked=true;el.authorized.emit('change');await el.analyze.emit('click');assert.equal(inspected,2);assert.equal(formats[1],'mp3');assert.equal(reads,2);
 el.recording.files=[{name:'fixture.ogg',type:'audio/mpeg',size:10,arrayBuffer:async()=>{reads++;return new ArrayBuffer(10)}}];el.recording.emit('change');el.authorized.checked=true;el.authorized.emit('change');assert.equal(el.analyze.disabled,true);await el.analyze.emit('click');assert.equal(reads,2);
 el.recording.files=[{name:'fixture.mp3',size:10,arrayBuffer:async()=>new ArrayBuffer(10)}];el.recording.emit('change');el.authorized.checked=true;el.authorized.emit('change');
 delay=true;const pending=el.analyze.emit('click');await new Promise(r=>setImmediate(r));assert.equal(el.cancel.disabled,false);assert.equal(typeof resolve,'function');el.cancel.emit('click');resolve();await pending;assert.equal(el.results.hidden,true);assert.equal(el.progress.value,0);assert.match(el.status.textContent,/cancelled/);
 el.reset.emit('click');assert.equal(arranger.hidden,true);assert.equal(el.authorized.checked,false);assert.equal(el.export.disabled,true);
});
