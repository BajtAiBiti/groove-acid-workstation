'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const api=require('../sample-library.js');
function mock(name,path='Packs/'+name,size=512){return {name,webkitRelativePath:path,size,arrayBuffer(){assert.fail('Inventory must never read file bytes');}};}
test('3554 audio + 426 FL presets metadata only; search, paging and aggregate export never includes names or paths',()=>{
 const c=api.createSession(),files=Array.from({length:3554},(_,i)=>mock('Kick'+i+'.wav','PrivateRoot/Drums/Kicks/Kick'+i+'.wav')).concat(Array.from({length:426},(_,i)=>mock('preset'+i+'.fst')));
 assert.throws(()=>c.index(files),/authorized/i);
 const s=c.index(files,{authorized:true});assert.equal(s.total,3980);assert.equal(s.audio,3554);assert.equal(s.unsupportedFst,426);assert.equal(s.categories.kick,3554);
 const results=c.search({category:'kick',page:1});assert.equal(results.items.length,30);assert.equal(results.total,3554);assert.equal(results.items[0].name,'Kick30.wav');assert.equal(results.items[0].search,undefined);
 assert.equal(c.search({query:'PrivateRoot/Drums'}).total,3554);
 const exported=JSON.stringify(c.exportCounts());assert.match(exported,/"fst":426/);assert.doesNotMatch(exported,/PrivateRoot|Kick30\.wav|preset0\.fst/);
 c.revoke();assert.equal(c.state().audio,0);assert.throws(()=>c.search(),/No authorized/);
});
test('category labels are uncertain, unsupported and vocal metadata cannot assign',async()=>{
 const c=api.createSession({canLoad:()=>true,load:async()=>assert.fail('Invalid file should not be loaded'),clear:()=>{}});
 c.index([mock('one.wav','Kicks/one.wav'),mock('two.wav','Open Hats/two.wav'),mock('three.wav','Snare/Kicks/three.wav'),mock('Vocal01.wav'),mock('big.mp3','Percussion/big.mp3',3*1024*1024),mock('other.txt')],{authorized:true});
 const rows=c.search().items;assert.deepEqual(rows.map(x=>x.category),['kick','open hat','ambiguous','vocal','rim/percussion']);
 assert.equal(rows[3].eligible,false);assert.equal(rows[4].eligible,false);
 await assert.rejects(c.assign(rows[3].id,'drum',0,true),/supported local/);
 await assert.rejects(c.assign(rows[4].id,'drum',0,true),/supported local/);
});
test('explicit assignment passes original selected File to existing loader only; revoke clears only matching lane identity',async()=>{
 const calls=[],clears=[],tokens=new Map(),file=mock('hat.wav','Closed Hats/hat.wav');let stopped=false;
 const c=api.createSession({canLoad:()=>stopped,load:async(kind,i,source,opts)=>{calls.push({kind,i,source,opts});tokens.set(kind+':'+i,1);return true;},clear:(k,i)=>clears.push(k+':'+i),identity:(k,i)=>tokens.get(k+':'+i)});
 c.index([file],{authorized:true});const {id}=c.search().items[0];
 await assert.rejects(c.assign(id,'drum',2),/Confirm/);await assert.rejects(c.assign(id,'drum',2,true),/Stop Studio/);
 stopped=true;await assert.rejects(c.assign(id,'drum',9,true),/lane/);
 await c.assign(id,'drum',2,true);await c.assign(id,'poly',1,true);assert.equal(calls.length,2);assert.equal(calls[0].source,file);assert.deepEqual(calls[0].opts,{authorized:true});
 tokens.set('drum:2',2); // independently replaced, must not be cleared by library revocation
 c.revoke();assert.deepEqual(clears,['poly:1']);assert.equal(c.state().authorized,false);
});
test('pending assignment cancellation blocks another index/load until it settles; late success cleared',async()=>{
 let resolve,clears=0;const c=api.createSession({canLoad:()=>true,load:()=>new Promise(r=>resolve=r),clear:()=>clears++});
 const file=mock('rim.wav');c.index([file],{authorized:true});const id=c.search().items[0].id;
 const p=c.assign(id,'drum',4,true);c.revoke();assert.equal(c.state().pending,true);
 assert.throws(()=>c.index([file],{authorized:true}),/settle/);resolve(true);assert.equal(await p,false);assert.equal(c.state().pending,false);assert.equal(clears,2);
});
test('actual folder/library UI entry with mocked picker and trusted actions; no source bytes or names in export',async()=>{
 class Node{constructor(t){this.tagName=t;this.children=[];this.events={};this.checked=false;this.value='';this.disabled=false;this.hidden=false;this.files=[];}appendChild(n){this.children.push(n);return n}replaceChildren(...nodes){this.children=nodes}addEventListener(t,fn){this.events[t]=fn}emit(t,trusted=true){return this.events[t]?.({isTrusted:trusted});}remove(){}click(){}}
 const ids='panel folder files authorized index clear export query category eligible lane summary status results previous next page reference reference-ok reference-kind reference-origin match-shortlist match match-cancel match-status match-results adjust-panel adjust-target adjust-velocity adjust-tune adjust-decay adjust-level adjust-low adjust-high adjust-run adjust-close adjust-status'.split(' '),els=Object.fromEntries(ids.map(i=>[i,new Node(i)]));els.category.value='all';els.lane.value='drum:0';els['reference-kind'].value='isolated-drum';
 let calls=0,clear=0,token=null,blobText=null,bank=null;
 const root={document:{body:new Node('body'),getElementById:id=>els[id.replace('ga-library-','')],createElement:t=>new Node(t)},GrooveSampleInventory:api,GrooveImportBridge:{canLoad:()=>true},GrooveDrumLibrary:{loadOneShot:async(i,f,o)=>{assert.equal(i,2);assert.equal(f.name,'PrivateHat.wav');assert.equal(o.authorized,true);calls++;token=1;return true;},clearOneShot:()=>{clear++;token=null;},localSourceIdentity:()=>token},GrooveV4:{showBank:b=>bank=b},Blob:class{constructor(parts){blobText=parts.join('');}},URL:{createObjectURL:()=> 'blob:local',revokeObjectURL(){}},setTimeout:f=>f(),addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../sample-library-ui.js','utf8'),root);
 assert.equal(root.GrooveSampleInventoryUI.open('drum',2),true);assert.equal(bank,'resources');assert.equal(els.panel.open,true);assert.equal(els.lane.value,'drum:2');
 els.folder.files=[mock('PrivateHat.wav','PrivateFolder/Closed Hats/PrivateHat.wav'),mock('preset.fst')];els.folder.emit('change');assert.equal(els.index.disabled,true);
 els.authorized.checked=true;els.authorized.emit('change');assert.equal(els.index.disabled,false);els.index.emit('click',false);assert.equal(els.results.children.length,0);
 els.index.emit('click');assert.equal(els.results.children.length,1);assert.match(els.summary.textContent,/1 FL-only FST skipped/);assert.equal(calls,0);
 const b=els.results.children[0].children.at(-1);await b.emit('click',false);assert.equal(calls,0);await b.emit('click');assert.equal(calls,1);
 els.export.emit('click');assert.match(blobText,/"fst": 1/);assert.doesNotMatch(blobText,/PrivateHat|PrivateFolder|preset\.fst/);
 els.folder.value='selected-folder';els.files.value='selected-files';els.query.value='PrivateHat';els.authorized.checked=false;els.authorized.emit('change');assert.equal(clear,1);assert.equal(els.results.children.length,0);assert.equal(els.folder.value,'');assert.equal(els.files.value,'');assert.equal(els.query.value,'');assert.equal(els.index.disabled,true);
 // One-file selected reference uses an already-issued descriptor, no second picker read.
 let sourceActive=true,sourceState='ready',describes=0,sourceClears=0,confirm=false,confirms=0;
 const descriptor={status:'measured',duration:.15,rms:.2,centroidHz:1000},sourceRef={descriptor,sourceKind:'mixed'};
 root.GrooveOneFile={ownsTransport:()=>sourceActive,snapshot:()=>({state:sourceActive?sourceState:'idle'}),ownsDescriptor:x=>sourceActive&&x===sourceRef,clear(){sourceClears++;sourceActive=false;root.GrooveSampleInventoryUI.clearOneFileReference();}};
 root.GrooveAcidTranscription={isIssuedSampleDescriptor:x=>x===descriptor,async inspectSampleDescriptor(){describes++;return descriptor;}};
 root.GrooveSourceSampleMatch={rank(ref,candidates){assert.equal(ref,descriptor);return {warning:'Mixed evidence only',results:candidates.map(x=>({id:x.id,status:'measured',distance:2,bandDifference:.01,temporalDifference:.02,durationRatio:1,rmsDeltaDb:0}))};}};
 root.confirm=()=>{confirms++;return confirm;};
 els.folder.files=[{...mock('PrivateHat.wav'),arrayBuffer:async()=>new ArrayBuffer(512)}];els.folder.emit('change');els.authorized.checked=true;els.authorized.emit('change');els.index.emit('click');
 assert.equal(root.GrooveSampleInventoryUI.useOneFileReference({...sourceRef}),false);
 assert.equal(root.GrooveSampleInventoryUI.useOneFileReference(sourceRef),true);assert.equal(els['reference-ok'].checked,true);assert.equal(els.match.disabled,false);
 root.GrooveMixer={snapshot:()=>({channels:{ch:{level:100,low:0,high:0}}}),isChannelAudible:()=>true};
 root.GrooveDrumControls={getVoice:()=>({tune:0,decay:1})};
 els.drumEditStep=new Node('step-selector');els.drumEditStep.value='3';root.laneState=Array.from({length:5},()=>({steps:Array(16).fill(0)}));root.getStepVelNorm=(i,s,hit)=>{assert.equal(i,2);assert.equal(s,3);assert.equal(hit,true);return .65;};
 let adjustmentCalls=0;root.GrooveAcidTranscription.inspectAdjustedSampleDescriptors=async(_bytes,o)=>{adjustmentCalls++;assert.equal(o.authorized,true);return {raw:descriptor,before:descriptor,after:descriptor,current:o.current,preview:o.preview,warning:'Dry estimate only'};};
 await els.match.emit('click');assert.equal(describes,1);assert.equal(calls,1);
 const adjustButton=els['match-results'].children.find(n=>n.tagName==='article').children.find(n=>n.textContent==='Preview lane adjustments');
 assert(adjustButton);await adjustButton.emit('click',false);assert.equal(adjustmentCalls,0);await adjustButton.emit('click');assert.equal(els['adjust-panel'].hidden,false);
 assert.equal(els['adjust-velocity'].value,'0.65');assert.match(els['adjust-target'].textContent,/step 4 disabled.*hypothetical candidate hit/);root.laneState[2].steps[3]=1;await els['adjust-run'].emit('click');assert.equal(adjustmentCalls,0);assert.match(els['adjust-status'].textContent,/changed/);await adjustButton.emit('click');assert.match(els['adjust-target'].textContent,/step 4 enabled.*hypothetical candidate hit/);els['adjust-velocity'].value='1.5';await els['adjust-run'].emit('click');assert.equal(adjustmentCalls,0);assert.match(els['adjust-status'].textContent,/Check velocity/);els['adjust-velocity'].value='0.87';els['adjust-level'].value='90';await els['adjust-run'].emit('click');assert.equal(adjustmentCalls,1);assert.match(els['adjust-status'].textContent,/Raw 2.00/);assert.match(els['adjust-status'].textContent,/no values have been applied/);assert.equal(calls,1);assert.match(els['adjust-status'].textContent,/Candidate with captured lane parameters/);assert.match(els['adjust-status'].textContent,/level 90%/);els['adjust-level'].value='91';els['adjust-level'].emit('input');assert.equal(els['adjust-status'].textContent,'Preview settings changed; compare again.');
 root.GrooveMixer.snapshot=()=>({channels:{ch:{level:99,low:0,high:0}}});await els['adjust-run'].emit('click');assert.equal(adjustmentCalls,1);assert.match(els['adjust-status'].textContent,/changed/);

 let matchButton=els['match-results'].children.find(n=>n.tagName==='article').children.at(-1);assert.match(matchButton.textContent,/Clear source grid/);
 await matchButton.emit('click');assert.equal(sourceClears,0);assert.equal(calls,1);assert.equal(confirms,1);
 sourceState='playing';confirm=true;await matchButton.emit('click');assert.equal(sourceClears,0);assert.equal(calls,1);assert.equal(confirms,1);
 sourceState='ready';confirm=true;await matchButton.emit('click');await new Promise(r=>setImmediate(r));assert.equal(sourceClears,1);assert.equal(calls,2);assert.equal(els['match-results'].children.length,0);

});

test('on-demand WAV compatibility rejects before selection/payload, no automatic bulk scans; next shortlist skips known incompatible',async()=>{
 let checks=0,loads=0,fullReads=0,describes=0;const good={...mock('ok.wav'),arrayBuffer:async()=>{fullReads++;return new ArrayBuffer(512)}},bad={...mock('bad.wav'),arrayBuffer:async()=>{assert.fail('incompatible WAV payload must not be read')}};
 const c=api.createSession({canLoad:()=>true,canMatch:()=>true,preflightWav:async(f,o)=>{checks++;assert.equal(o.authorized,true);if(f===bad)throw Error('Unsupported WAV channel count: choose mono or stereo.');return {status:'compatible-header',format:'PCM 24-bit',channels:1,rate:44100,duration:.2};},load:async()=>{loads++;return true},clear(){},describe:async()=>{describes++;return {status:'measured'}},rank:(_r,cs)=>({results:cs.map(x=>({id:x.id,status:'measured'}))}),validateDescriptor:()=>true});
 c.index([bad,good],{authorized:true});assert.equal(checks,0);assert.equal(c.state().headersChecked,0);let rows=c.search().items;const b=rows.find(x=>x.name==='bad.wav'),g=rows.find(x=>x.name==='ok.wav');const r=await c.checkHeader(b.id,true);assert.equal(r.status,'incompatible');assert.match(r.reason,/channel count/);assert.equal(checks,1);assert.equal(c.search().items[0].eligible,false);assert.deepEqual(c.search({eligibleOnly:true}).items.map(x=>x.id),[g.id]);await assert.rejects(c.assign(b.id,'drum',0,true),/channel count/);assert.equal(loads,0);await c.assign(g.id,'drum',0,true);assert.equal(loads,1);assert.equal(fullReads,0);assert.equal(c.state().headersIncompatible,1);
 c.revoke();c.index([bad,good],{authorized:true});rows=c.search().items;const out=await c.match(null,rows.map(x=>x.id),{authorized:true,sourceKind:'isolated-drum',referenceDescriptor:{status:'measured'}});assert.equal(out.skipped.length,1);assert.match(out.skipped[0].reason,/channel count/);assert.equal(out.results.length,1);assert.equal(fullReads,1);assert.equal(describes,1);assert.equal(c.search({eligibleOnly:true}).items.length,1);
});
test('revoked pending WAV header cannot publish or clear an unrelated previous lane source',async()=>{
 let finish,clears=0,loads=0,signal;const file=mock('hat.wav');const c=api.createSession({canLoad:()=>true,preflightWav:(_f,o)=>{signal=o.signal;return new Promise(r=>finish=r)},load:async()=>{loads++;return true},clear:()=>clears++});
 c.index([file],{authorized:true});const p=c.assign(c.search().items[0].id,'drum',0,true);assert.equal(c.state().pending,true);c.revoke();assert.equal(signal.aborted,true);finish({status:'compatible-header'});assert.equal(await p,false);assert.equal(loads,0);assert.equal(clears,0);assert.equal(c.state().headersChecked,0);
});

test('dry adjustment reads only authorized selected bytes and discards transport drift',async()=>{
 let stopped=true,reads=0,estimates=0,ranks=0;
 const ref={status:'measured'},file={...mock('kick.mp3'),arrayBuffer:async()=>{reads++;return new ArrayBuffer(512)}};
 const c=api.createSession({canMatch:()=>stopped,validateDescriptor:r=>r===ref,
 adjustDescribe:async(_b,o)=>{estimates++;assert.equal(o.authorized,true);return {raw:ref,before:ref,after:ref,current:o.current,preview:o.preview,warning:'dry'};},
 rank:(_r,cs)=>{ranks++;assert.deepEqual(cs.map(x=>x.id),['raw','before','after']);return {results:cs};}});
 c.index([file],{authorized:true});const id=c.search().items[0].id,opts={authorized:true,sourceKind:'mixed',current:{level:100},preview:{level:80}};
 await assert.rejects(c.adjust(id,ref,{...opts,authorized:false}),/authoriz/i);await assert.rejects(c.adjust(id,{},opts),/issued/);assert.equal(reads,0);
 const res=await c.adjust(id,ref,opts);assert.equal(res.preview.level,80);assert.equal(reads,1);assert.equal(estimates,1);assert.equal(ranks,1);
 file.arrayBuffer=async()=>{reads++;stopped=false;return new ArrayBuffer(512)};
 assert.equal(await c.adjust(id,ref,opts),null);assert.equal(reads,2);assert.equal(estimates,1);assert.equal(ranks,1);
});
