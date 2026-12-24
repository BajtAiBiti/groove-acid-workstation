'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../reference-match-ui.js','utf8');
test('authorized local compare, prepared JSON, explicit bounded apply/undo and revocation',async()=>{
 class Node{constructor(tag){this.tagName=tag;this.children=[];this.events={};this.checked=false;this.value='';this.disabled=false;this.hidden=false;this.dataset={};}appendChild(n){this.children.push(n);return n}replaceChildren(...ns){this.children=ns}addEventListener(t,fn){this.events[t]=fn}emit(t,trusted=true){return this.events[t]?.({isTrusted:trusted})}dispatchEvent(e){this.emit(e.type,false)}click(){this.clicked=true}remove(){}}
 const ids='panel reuse reference reference-ok comparison comparison-ok same current analyze cancel reset progress status results metrics chapters download suggestion prepare apply undo'.split(' ');
 const el=Object.fromEntries(ids.map(id=>[id,new Node(id)]));const body=new Node('body');let reads=0,compares=0,exports=0,blob=null,delay=false,resolve,updates=0;
 const actual={master:{volume:.60,low:1.5,high:1},channels:{test:{level:100}}};const controls={};
 for(const [id,k,min,max,step,mul] of [['vol','volume',0,100,1,100],['eqLowGain','low',-12,12,.5,1],['eqHighGain','high',-12,12,.5,1]]){const n=new Node(id);Object.assign(n,{min,max,step,value:String(actual.master[k]*mul)});n.events.input=()=>{actual.master[k]=Number(n.value)/mul;updates++};controls[id]=n;}
 const play=new Node('playBtn');play.dataset.playing='false';controls.playBtn=play;
 const issued=new WeakSet();const file=name=>({name,size:10,arrayBuffer:async()=>{reads++;return new ArrayBuffer(10)}});
 const globalEvents={};const env={document:{body,createElement:t=>new Node(t),getElementById:id=>id.startsWith('ga-match-')?el[id.slice(9)]:controls[id]},AbortController,Event:class{constructor(type){this.type=type}},Blob:class{constructor(parts){blob=parts.join('')}},URL:{createObjectURL:()=> 'blob:local',revokeObjectURL(){}},setTimeout:f=>f(),addEventListener(k,f){globalEvents[k]=f;},
 GrooveAcidTranscription:{LIMITS:{bytes:100,mp3Bytes:100},isIssuedReport:r=>issued.has(r),async inspectAudio(data,{authorized,signal,onProgress}){assert.equal(authorized,true);assert.equal(signal.aborted,false);onProgress(.5);if(delay)await new Promise(r=>resolve=r);const r={duration:1};issued.add(r);return r;}},
 GrooveReferenceMatch:{compare(a,b,{authorized,sameMaterial}){assert.ok(issued.has(a)&&issued.has(b)&&authorized);compares++;return {sameMaterial,reference:{duration:1},comparison:{duration:1},coverage:{},alignment:{status:'unknown'},level:{status:'unknown'},bands:{status:'unknown'},labels:{},chapters:[]};},exportProject(r){exports++;return {match:r};},corrections(r,before){assert.equal(r.sameMaterial,true);return {status:'candidate',master:{volume:.60*10**(3/20),low:2,high:1.5},reason:'test'};}},
 GrooveMixer:{snapshot:()=>JSON.parse(JSON.stringify(actual))},GrooveImportBridge:{canLoad:()=>true},GrooveSongImport:{ownsTransport:()=>true,snapshot:()=>({state:'ready'})}};
 vm.runInNewContext(source,env);
 assert.equal(el.analyze.disabled,true);
 el.reference.files=[file('ref.WAV')];el.reference.emit('change');el.comparison.files=[file('cmp.mp3')];el.comparison.emit('change');el.analyze.emit('click');assert.equal(reads,0);
 el['reference-ok'].checked=true;el['reference-ok'].emit('change');el['comparison-ok'].checked=true;el['comparison-ok'].emit('change');
 el.same.checked=true;el.same.emit('change');el.current.checked=true;el.current.emit('change');
 el.analyze.emit('click',false);assert.equal(reads,0);el.analyze.emit('click');await new Promise(r=>setImmediate(r));assert.equal(reads,2);assert.equal(compares,1);assert.equal(exports,1);assert.equal(updates,0);assert.equal(el.download.disabled,false);
 el.download.emit('click');assert.match(blob,/sameMaterial/);play.dataset.playing='true';el.apply.emit('click');assert.equal(updates,0);play.dataset.playing='false';el.apply.emit('click');assert.equal(actual.master.volume,.84);assert.equal(actual.master.low,2);assert.equal(updates,3);
 el.undo.emit('click');assert.equal(actual.master.volume,.60);assert.equal(actual.master.low,1.5);assert.equal(updates,6);
 const reference={duration:1};issued.add(reference);assert.equal(env.GrooveReferenceMatchUI.setInspection({}),false);assert.equal(env.GrooveReferenceMatchUI.setInspection(reference),true);assert.equal(env.GrooveReferenceMatchUI.openWithInspection(),true);assert.equal(el['reference-ok'].checked,false);assert.equal(el.analyze.disabled,true);
 el['reference-ok'].checked=true;el['reference-ok'].emit('change');delay=true;el.analyze.emit('click');await new Promise(r=>setImmediate(r));assert.equal(reads,3);env.GrooveReferenceMatchUI.clearInspection();assert.equal(el.results.hidden,true);assert.equal(el.download.disabled,true);assert.equal(el.analyze.disabled,true);resolve();await new Promise(r=>setImmediate(r));assert.equal(compares,1);assert.equal(exports,1);
 globalEvents.pagehide();assert.equal(el['reference-ok'].checked,false);assert.equal(el['comparison-ok'].checked,false);assert.equal(el.reuse.disabled,true);assert.equal(el.undo.disabled,true);
});
