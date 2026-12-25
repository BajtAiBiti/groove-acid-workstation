'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const inspect=require('../v2-file-inspection.js'),ranker=require('../source-sample-match.js'),library=require('../sample-library.js');
function silence(n=1600,rate=16000){const b=new ArrayBuffer(44+n*2),d=new DataView(b);const s=(p,v)=>[...v].forEach((x,i)=>d.setUint8(p+i,x.charCodeAt(0)));s(0,'RIFF');d.setUint32(4,b.byteLength-8,true);s(8,'WAVE');s(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,'data');d.setUint32(40,n*2,true);return b;}
test('genuine descriptor of actual zero PCM is unknown, no waveform or fingerprint returned, authorization and bounds enforced',async()=>{
 const b=silence();await assert.rejects(inspect.inspectSampleDescriptor(b,{format:'wav'}),/authorized/);
 await assert.rejects(inspect.inspectSampleDescriptor(silence(48001),{format:'wav',authorized:true}),/three seconds/);
 const d=await inspect.inspectSampleDescriptor(b,{format:'wav',authorized:true});
 assert.equal(d.status,'unknown');assert.equal(d.duration,.1);assert.equal(d.rms,0);assert.equal(d.peak,0);assert.equal(d.bandShares,null);assert.equal(d.quarterEnergy,null);assert.equal(d.buffer,undefined);assert.ok(Object.isFrozen(d));
 assert.equal(inspect.isIssuedSampleDescriptor(d),true);assert.equal(inspect.isIssuedSampleDescriptor({...d}),false);
 const r=ranker.rank(d,[{id:'one',descriptor:d}],{authorized:true,sourceKind:'mixed'});assert.equal(r.results[0].status,'unknown');assert.match(r.warning,/Mixed recording/);
 assert.throws(()=>ranker.rank({...d},[{id:'one',descriptor:d}],{authorized:true,sourceKind:'mixed'}),/original issued/);
 assert.throws(()=>ranker.rank(d,[{id:'one',descriptor:d}],{sourceKind:'mixed'}),/authorization|authorized/);
});
test('inert descriptor vectors give transparent distance, not probability; public ranking requires genuine descriptors',()=>{
 const sandbox={module:{exports:{}},require:()=>inspect};vm.runInNewContext(fs.readFileSync(__dirname+'/../source-sample-match.js','utf8').replace('return Object.freeze({CAP,rank});','return Object.freeze({distance});'),sandbox);
 const dist=sandbox.module.exports.distance;
 const a={status:'measured',duration:.2,rms:.3,bandShares:[.2,.6,.2],quarterEnergy:[.5,.3,.1,.1]},same=dist(a,a),other=dist(a,{...a,duration:.4,rms:.15,bandShares:[.7,.1,.2],quarterEnergy:[.1,.1,.3,.5]});
 assert.equal(same.distance,0);assert.ok(other.distance>0&&other.distance<=100);assert.equal(other.durationRatio,2);assert.ok(other.rmsDeltaDb<0);assert.equal(other.bandDifference,.5);
 assert.equal(dist(a,{status:'unknown'}).status,'unknown');
});
function mockFile(name,b,reads){return {name,webkitRelativePath:'PrivatePack/'+name,size:b.byteLength,arrayBuffer:async()=>{reads.push(name);return b;}};}
test('library match uses only explicitly selected at-most-eight original files, skips failures, no auto assignment',async()=>{
 const reads=[],b=silence(),files=Array.from({length:10},(_,i)=>mockFile('Kick'+i+'.wav',b,reads)),ref=mockFile('reference.wav',b,reads);let loads=0,stopped=true;
 const session=library.createSession({canLoad:()=>stopped,load:async()=>{loads++;return true;},clear:()=>{},describe:inspect.inspectSampleDescriptor,rank:ranker.rank});
 session.index(files,{authorized:true});const ids=session.search().items.map(x=>x.id);
 await assert.rejects(session.match(ref,ids,{authorized:true,sourceKind:'isolated-drum'}),/eight/);
 await assert.rejects(session.match(ref,ids.slice(0,8),{sourceKind:'mixed'}),/authorization/);assert.equal(reads.length,0);
 stopped=false;await assert.rejects(session.match(ref,ids.slice(0,8),{authorized:true,sourceKind:'mixed'}),/Stop Studio/);stopped=true;
 const m=await session.match(ref,ids.slice(0,2),{authorized:true,sourceKind:'isolated-bass'});assert.deepEqual(reads,['reference.wav','Kick0.wav','Kick1.wav']);assert.equal(m.results.length,2);assert.ok(m.results.every(x=>x.status==='unknown'));assert.equal(loads,0);
 assert.match(m.ranking.warning,/bass clip/);assert.doesNotMatch(JSON.stringify(session.exportCounts()),/PrivatePack|reference\.wav|Kick0\.wav/);
 session.revoke();
});
test('cancellation and revocation suppress late descriptor results and prevent concurrent operation',async()=>{
 const reads=[],b=silence(),ref=mockFile('r.wav',b,reads),f=mockFile('Kick.wav',b,reads);let finish;
 const session=library.createSession({canLoad:()=>true,load:async()=>true,clear:()=>assert.fail('Compare must not clear instrument'),describe:()=>new Promise(r=>finish=r),rank:()=>assert.fail('Cancelled match must not rank')});
 session.index([f],{authorized:true});const id=session.search().items[0].id,p=session.match(ref,[id],{authorized:true,sourceKind:'mixed'});await new Promise(r=>setImmediate(r));
 assert.equal(session.state().matching,true);assert.equal(session.cancelMatch(),true);await assert.rejects(session.assign(id,'drum',0,true),/previous/);finish({status:'unknown'});
 assert.equal(await p,null);assert.equal(session.state().matching,false);assert.deepEqual(reads,['r.wav']);
});

test('already issued descriptor reference needs no second file read and assignment ownership remains separate',async()=>{
 const reads=[],bytes=silence(),ref=await inspect.inspectSampleDescriptor(bytes,{authorized:true,format:'wav'});
 const session=library.createSession({canLoad:()=>false,canMatch:()=>true,load:async()=>assert.fail('no auto assignment'),clear(){},describe:inspect.inspectSampleDescriptor,rank:ranker.rank,validateDescriptor:inspect.isIssuedSampleDescriptor});
 session.index([mockFile('Kick.wav',bytes,reads)],{authorized:true});const id=session.search().items[0].id;
 await assert.rejects(session.match(null,[id],{authorized:true,sourceKind:'mixed',referenceDescriptor:{...ref}}),/original issued/);assert.equal(reads.length,0);
 const m=await session.match(null,[id],{authorized:true,sourceKind:'mixed',referenceDescriptor:ref});assert.equal(m.reference,ref);assert.deepEqual(reads,['Kick.wav']);
 await assert.rejects(session.assign(id,'drum',0,true),/Stop Studio/);
});
test('private issued source-slice entry rejects unrelated buffers or unobserved silence interval',async()=>{
 const b=silence(8192),out={length:8192,sampleRate:16000,numberOfChannels:1,getChannelData(){return new Float32Array(8192);}};
 globalThis.OfflineAudioContext=class{async decodeAudioData(){return out;}};
 try{const x=await inspect.inspectAndDecode(b,{format:'wav',authorized:true});assert.equal(x.buffer,out);
 await assert.rejects(inspect.inspectIssuedSourceSlice({...out},x.report,0,.512,{authorized:true}),/issued source/);
 await assert.rejects(inspect.inspectIssuedSourceSlice(out,x.report,0,.512,{authorized:true}),/observed source/);
 }finally{delete globalThis.OfflineAudioContext;}
});

test('transport drift after reference or candidate descriptor cancels without further reads or ranking',async()=>{
 for(const driftAt of [1,2]){
  let allowed=true,describes=0;const b=silence(),reads=[],ref=mockFile('reference.wav',b,reads),files=[mockFile('kick.wav',b,reads),mockFile('rim.wav',b,reads)];
  const c=library.createSession({canLoad:()=>true,canMatch:()=>allowed,load:async()=>assert.fail('No auto assignment'),clear(){},describe:async()=>{if(++describes===driftAt)allowed=false;return {status:'unknown'};},rank:()=>assert.fail('Transport changed, no ranking')});
  c.index(files,{authorized:true});const ids=c.search().items.map(x=>x.id);
  assert.equal(await c.match(ref,ids,{authorized:true,sourceKind:'mixed'}),null);
  assert.deepEqual(reads,driftAt===1?['reference.wav']:['reference.wav','kick.wav']);
  assert.equal(c.state().pending,false);
 }
});
