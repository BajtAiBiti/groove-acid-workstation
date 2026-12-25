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
 const ids='panel folder files authorized index clear export query category eligible lane summary status results previous next page reference reference-ok reference-kind reference-origin match-shortlist match match-cancel match-status match-results'.split(' '),els=Object.fromEntries(ids.map(i=>[i,new Node(i)]));els.category.value='all';els.lane.value='drum:0';els['reference-kind'].value='isolated-drum';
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
 await els.match.emit('click');assert.equal(describes,1);assert.equal(calls,1);
 let matchButton=els['match-results'].children.find(n=>n.tagName==='article').children.at(-1);assert.match(matchButton.textContent,/Clear source grid/);
 await matchButton.emit('click');assert.equal(sourceClears,0);assert.equal(calls,1);assert.equal(confirms,1);
 sourceState='playing';confirm=true;await matchButton.emit('click');assert.equal(sourceClears,0);assert.equal(calls,1);assert.equal(confirms,1);
 sourceState='ready';confirm=true;await matchButton.emit('click');await new Promise(r=>setImmediate(r));assert.equal(sourceClears,1);assert.equal(calls,2);assert.equal(els['match-results'].children.length,0);

});
