'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../portable-project.js');
const copy=x=>JSON.parse(JSON.stringify(x));
function voice(id,global=true,local=false){return {format:'mock-supported-voice',id,global:global?{bpm:122}:null,drumLibrary:{models:local?['local-sample','909']:['909','909']},poly:[{sound:'pluck'}],drumEdit:{},acid:{},mixer:{},chord:{}};}
const validVoice=x=>x&&x.format==='mock-supported-voice'&&typeof x.id==='string'&&(x.global===null||x.global?.bpm===122)&&Object.keys(x).length===9&&['drumLibrary','drumEdit','acid','mixer','chord'].every(k=>x[k]!==null);
function harness({canUse=()=>true,sourceSnapshot=()=>null,sourceActive=()=>false,canSave=()=>false}={}){
 const initial={format:'groove-portable-project-v1',current:voice('current'),scenes:{slots:[voice('A',false,true),voice('B',false),null,null,null,null,null,null],activeIdx:1,chainOn:true,chainLen:32},
  arrangement:{blocks:[{slot:0,bars:2,label:'Intro'},{slot:2,bars:4,label:'Empty'}],loop:true,songMode:true,currentBlock:1},
  setlist:{entries:[{id:'one',name:'Track A',bpm:122,pattern:'A',voiceState:voice('set',true,true)},{id:'old',name:'Legacy',bpm:120,pattern:null,voiceState:null}],activeId:'one',rampSeconds:4},abac:['A','B','A','C','A','B','A','D']};
 let state=copy(initial),stopped=true,clear=0,reset=0,mutations=[],fail=null;
 const valid={
  scenes:p=>p&&Array.isArray(p.slots)&&p.slots.length===8&&p.slots.every(v=>v===null||validVoice(v)&&v.global===null)&&Number.isInteger(p.activeIdx)&&p.activeIdx>=0&&p.activeIdx<8&&typeof p.chainOn==='boolean'&&[16,32].includes(p.chainLen),
  arrangement:p=>p&&p.blocks?.length>0&&p.blocks.every(b=>Number.isInteger(b.slot)&&b.slot>=0&&b.slot<8&&[1,2,4,8].includes(b.bars))&&Number.isInteger(p.currentBlock)&&p.currentBlock>=0&&p.currentBlock<p.blocks.length&&typeof p.loop==='boolean'&&typeof p.songMode==='boolean',
  setlist:p=>p&&Array.isArray(p.entries)&&p.entries.every(e=>e.voiceState===null||validVoice(e.voiceState))&&(p.activeId===null||p.entries.some(e=>e.id===p.activeId)),
  abac:p=>Array.isArray(p)&&p.length===8&&p.every(x=>['A','B','C','D'].includes(x))
 };
 const api={voice:{capture:()=>copy(state.current),validate:validVoice,validatePortable:validVoice,apply:v=>{mutations.push('voice');state.current=copy(v);return true;}}};
 for(const k of Object.keys(valid))api[k]={portableSnapshot:()=>copy(state[k]),validatePortable:valid[k],replacePortable:v=>{mutations.push(k);if(fail===k){fail=null;return false;}state[k]=copy(v);if(k==='arrangement'&&v.songMode&&v.blocks.some(b=>state.scenes.slots[b.slot]===null))state[k].songMode=false;return true;}};
 const manager=core.createManager({voice:()=>api.voice,scenes:()=>api.scenes,arrangement:()=>api.arrangement,setlist:()=>api.setlist,abac:()=>api.abac,canUse:()=>stopped&&canUse(),sourceSnapshot,sourceActive,canSave,resetPosition:()=>{reset++;return true;},clearSampler:()=>clear++});
 return {initial,manager,state:()=>state,mutations,clear:()=>clear,reset:()=>reset,stopped:v=>stopped=v,fail:k=>fail=k};
}
test('portable project round-trip preserves independent current/scene/settings metadata, missing source and empty scene warnings',()=>{
 const h=harness(),p=h.manager.snapshot();assert.equal(p.current.id,'current');assert.equal(p.scenes.slots[1].id,'B');assert.equal(p.scenes.activeIdx,1);assert.ok(Object.isFrozen(p.scenes.slots));
 const v=copy(p);v.current.id='changed';v.scenes.activeIdx=0;v.abac[0]='D';const plan=h.manager.prepare(JSON.stringify(v));
 assert.equal(plan.summary.scenesStored,2);assert.equal(plan.summary.emptySceneReferences,1);assert.equal(plan.summary.legacySetlistEntries,1);assert.deepEqual(plan.summary.missingSourceReferences,{current:0,scenes:1,setlist:1});
 assert.equal(h.mutations.length,0);assert.throws(()=>h.manager.apply(plan),/confirm/);
 const result=h.manager.apply(plan,{confirmed:true});assert.equal(result.ok,true);assert.equal(h.state().current.id,'changed');assert.equal(h.state().scenes.slots[0].id,'A');assert.equal(h.state().scenes.activeIdx,0);assert.equal(h.state().arrangement.songMode,false);assert.equal(h.state().setlist.entries.length,2);assert.equal(h.state().abac[0],'D');assert.equal(h.clear(),1);assert.equal(h.reset(),1);
});
test('all invalid metadata/reference/version/extra field preflights reject before mutation; stopped gate and issued plan required',()=>{
 const h=harness(),bad=[p=>p.format='other',p=>p.path='private.wav',p=>p.scenes.activeIdx=9,p=>p.arrangement.blocks[0].slot=8,p=>p.setlist.activeId='missing',p=>p.current.extra='file name',p=>p.current.drumLibrary=null,p=>p.scenes.slots[0].acid=null,p=>p.setlist.entries[0].voiceState.mixer=null];
 for(const mutate of bad){const p=copy(h.initial);mutate(p);assert.throws(()=>h.manager.prepare(JSON.stringify(p)),/invalid/i);}
 assert.throws(()=>h.manager.prepare('not-json'),/Invalid/);assert.throws(()=>h.manager.prepare(' '.repeat(core.MAX_BYTES+1)),/2 MiB/);assert.equal(h.mutations.length,0);
 const plan=h.manager.prepare(JSON.stringify(h.initial));h.stopped(false);assert.throws(()=>h.manager.apply(plan,{confirmed:true}),/Stop Studio/);assert.equal(h.mutations.length,0);
 h.stopped(true);assert.throws(()=>h.manager.apply({...plan},{confirmed:true}),/Prepare/);assert.equal(h.clear(),0);assert.equal(h.reset(),0);
});
test('runtime metadata rejection attempts supported rollback; no sample pad clearing or autoplay',()=>{
 const h=harness(),p=copy(h.initial);p.current.id='new';p.scenes.activeIdx=0;const plan=h.manager.prepare(JSON.stringify(p));h.fail('setlist');
 const out=h.manager.apply(plan,{confirmed:true});assert.equal(out.ok,false);assert.equal(out.rolledBack,true);assert.equal(h.state().current.id,'current');assert.equal(h.state().scenes.activeIdx,1);assert.equal(h.clear(),0);assert.match(out.warnings[0],/cannot be guaranteed/);
});
test('local project UI preflight then explicit replacement with trusted interaction; no auto apply',async()=>{
 class Node{constructor(t){this.tagName=t;this.children=[];this.events={};this.checked=false;this.value='';this.disabled=false;this.files=[];}appendChild(x){this.children.push(x);return x}replaceChildren(...x){this.children=x}addEventListener(t,fn){this.events[t]=fn}emit(t,trusted=true){return this.events[t]?.({isTrusted:trusted});}remove(){}click(){}}
 const ids='panel status load summary replace-ok save file validate'.split(' '),els=Object.fromEntries(ids.map(i=>[i,new Node(i)])),h=harness();let bank=null,blob;
 const env={document:{body:new Node('body'),createElement:t=>new Node(t),getElementById:id=>els[id.replace('ga-project-','')]},GroovePortableProject:h.manager,GrooveV4:{showBank:b=>bank=b},Blob:class{constructor(p){blob=p.join('')}},URL:{createObjectURL:()=> 'blob:local',revokeObjectURL(){}},setTimeout:f=>f()};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../portable-project-ui.js','utf8'),env);env.GroovePortableProjectUI.open();assert.equal(bank,'resources');assert.equal(els.panel.open,true);
 els.save.emit('click');assert.match(blob,/groove-portable-project-v1/);
 const p=copy(h.initial);p.current.id='new';const content=JSON.stringify(p);els.file.files=[{size:content.length,text:async()=>content}];els.file.emit('change');assert.equal(els.load.disabled,true);
 await els.validate.emit('click',false);assert.equal(els.summary.children.length,0);await els.validate.emit('click');assert.equal(els.load.disabled,true);assert.equal(h.mutations.length,0);
 els['replace-ok'].checked=true;els['replace-ok'].emit('change');assert.equal(els.load.disabled,false);els.load.emit('click',false);assert.equal(h.mutations.length,0);els.load.emit('click');assert.equal(h.state().current.id,'new');assert.equal(h.clear(),1);assert.equal(els.load.disabled,true);
});

test('v2 source slot requires exact bounded metadata; apply stages only, source absent or invalid remains unloaded',()=>{
 const h=harness(),p=copy(h.initial);p.format='groove-portable-project-v2';p.source={format:'groove-original-source-relink-v1',sha256:'a'.repeat(64),bytes:4,codec:'mp3',kind:'mix',mode:'fidelity',bpm:120,offset:0,block:0,duration:2,edits:[]};
 for(const mutate of [s=>s.sha256='bad',s=>s.filename='recording.wav',s=>s.mode='other',s=>s.bytes=0,s=>s.edits=[{sourceFrame:0,start:0,end:3,label:'high transient',originalStep:0,step:1,status:'included'}]]){const a=copy(p);mutate(a.source);assert.throws(()=>h.manager.prepare(JSON.stringify(a)),/invalid/i);}
 assert.equal(h.mutations.length,0);const plan=h.manager.prepare(JSON.stringify(p));assert.equal(h.manager.pendingSource(),null);assert.equal(h.manager.apply(plan,{confirmed:true}).ok,true);assert.deepEqual(h.manager.pendingSource(),p.source);assert.deepEqual(h.manager.snapshot().source,p.source);assert.equal(h.manager.clearPendingSource({...p.source}),false);assert.equal(h.manager.clearPendingSource(h.manager.pendingSource()),true);assert.equal(h.manager.snapshot().format,'groove-portable-project-v1');
});
test('integrated relink picker with trusted confirmation, exact-byte digest cancellation and fresh mock issued observation edits',async()=>{
 const realCore=require('../one-file.js'),crypto=require('node:crypto'),issued=new WeakSet(),bytes=new Uint8Array([0,1,2,3]).buffer,wrong=new Uint8Array([4,1,2,3]).buffer,hash=x=>crypto.createHash('sha256').update(new Uint8Array(x)).digest('hex');
 class El{constructor(t){this.tagName=t;this.children=[];this.events={};this.checked=false;this.value='';this.disabled=false;this.hidden=false;this.files=[];this.dataset={};this.classList={add(){},remove(){}};}appendChild(x){this.children.push(x);return x}append(...xs){xs.forEach(x=>this.appendChild(x))}replaceChildren(...x){this.children=x}addEventListener(t,fn){this.events[t]=fn}emit(t,trusted=true){return this.events[t]?.({isTrusted:trusted,stopPropagation(){}})}remove(){}click(){}setAttribute(){}querySelectorAll(){return []}}
 const els={},get=id=>els[id]??=new El(id);get('bpm').value='120';get('ga-one-source-kind').value='mix';let reads=0,analyses=0,digestGate=null,hold=false,contexts=0,fresh=null;
 const api={isIssuedReport:r=>issued.has(r),async inspectAndDecode(){analyses++;fresh={duration:20,windowSeconds:.05,hopSeconds:.025,chapters:[{index:0,start:0,end:20}],frames:[{status:'observed',start:.125,end:.175,percussion:{status:'candidate',label:'low transient',confidence:.8}},{status:'observed',start:9,end:9.05,percussion:{status:'candidate',label:'mid transient',confidence:.7}}]};issued.add(fresh);return {report:fresh,buffer:{length:320000,sampleRate:16000,numberOfChannels:1}};}};
 const env={document:{body:new El('body'),getElementById:get,createElement:t=>new El(t)},GrooveAcidTranscription:api,GrooveOneFileCore:{...realCore,createController:o=>realCore.createController({...o,digest:async b=>{if(hold)await new Promise(r=>digestGate=r);return hash(b);}})},GrooveImportBridge:{canLoad:()=>true,setPlaying(){},context(){contexts++;assert.fail('No audio context');}},GrooveV4:{showSong(){},showBank(){}},addEventListener(){},GrooveInspectionUI:{adoptOneFile(r){return issued.has(r)&&env.GrooveDrumBlocksUI.setInspection(r);},clearOneFile(){env.GrooveDrumBlocksUI.clearInspection();}}};
 const box={module:{exports:{}},require:()=>api};vm.runInNewContext(fs.readFileSync(__dirname+'/../drum-blocks.js','utf8'),box);env.GrooveDrumBlocks=box.module.exports;
 for(const n of ['drum-blocks-ui.js','one-file-ui.js'])vm.runInNewContext(fs.readFileSync(__dirname+'/../'+n,'utf8'),env);
 const h=harness({canUse:()=>!env.GrooveOneFile.ownsTransport()&&!env.GrooveOneFile.snapshot().pending,canSave:()=>env.GrooveOneFile.snapshot().state==='ready',sourceActive:()=>env.GrooveOneFile.ownsTransport(),sourceSnapshot:()=>env.GrooveOneFile.portableSource()});env.GroovePortableProject=h.manager;
 vm.runInNewContext(fs.readFileSync(__dirname+'/../portable-project-ui.js','utf8'),env);
 const project=copy(h.initial);project.format='groove-portable-project-v2';project.source={format:'groove-original-source-relink-v1',sha256:hash(bytes),bytes:4,codec:'mp3',kind:'mix',mode:'fidelity',bpm:120,offset:0,block:1,duration:20,edits:[{sourceFrame:1,start:9,end:9.05,label:'mid transient',originalStep:72,step:75,status:'muted'}]};
 const j=JSON.stringify(project),p=id=>get('ga-project-'+id),file=b=>({name:'renamed.mp3',size:b.byteLength,arrayBuffer:async()=>{reads++;return b;}});
 p('file').files=[{size:j.length,text:async()=>j}];p('file').emit('change');await p('validate').emit('click');p('replace-ok').checked=true;p('replace-ok').emit('change');p('load').emit('click');
 assert.equal(reads,0);assert.equal(analyses,0);assert.equal(p('relink-panel').hidden,false);assert.deepEqual(h.manager.pendingSource(),project.source);
 p('relink-file').files=[file(wrong)];p('relink-file').emit('change');await p('relink').emit('click');assert.equal(reads,0);
 p('relink-ok').checked=true;p('relink-ok').emit('change');await p('relink').emit('click',false);assert.equal(reads,0);await p('relink').emit('click');assert.equal(reads,1);assert.equal(analyses,0);assert.match(p('relink-status').textContent,/SHA-256/);assert(h.manager.pendingSource());assert.equal(env.GrooveOneFile.snapshot().state,'idle');
 p('relink-file').files=[file(bytes)];p('relink-file').emit('change');p('relink-ok').checked=true;hold=true;const pending=p('relink').emit('click');while(!digestGate)await new Promise(r=>setImmediate(r));p('relink-cancel').emit('click');digestGate();await pending;hold=false;assert.equal(analyses,0);assert(h.manager.pendingSource());assert.equal(env.GrooveOneFile.snapshot().state,'idle');assert.equal(p('relink-ok').checked,false);
 p('relink-ok').checked=true;await p('relink').emit('click');assert.equal(reads,3);assert.equal(analyses,1);assert.equal(contexts,0);assert.equal(h.manager.pendingSource(),null,p('relink-status').textContent);assert.equal(p('relink-panel').hidden,true);assert.equal(env.GrooveOneFile.snapshot().state,'ready');
 const out=env.GrooveDrumBlocksUI.getDraft();assert.equal(out.block,1);assert.equal(out.draft.events[1].step,75);assert.equal(out.draft.events[1].status,'muted');assert.equal(out.draft.events.length,2);assert.equal(env.GrooveDrumBlocks.isIssuedState(out.draft),true);assert.deepEqual(JSON.parse(JSON.stringify(h.manager.snapshot().source)),project.source);
 env.GrooveOneFile.clear();assert.equal(env.GrooveOneFile.snapshot().state,'idle');
});
