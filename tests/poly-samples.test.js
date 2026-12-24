'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../poly-samples.js');
test('poly one-shot is authorization gated, scoped to lane, no auto sound; existing source route mocked',async()=>{
 let reads=0,decodes=0,models=[],starts=0,stops=0,disconnects=0,route,allowed=true;
 const buffer={length:16000,numberOfChannels:1,sampleRate:16000};
 const fakeContext={state:'running',currentTime:1,createBufferSource(){return {connect(){},disconnect(){disconnects++},start(t,off,d){assert.equal(t,1.1);assert.equal(off,0);assert.equal(d,1);assert.equal(this.buffer,buffer);starts++},stop(){stops++}}},createGain(){return {gain:{value:0},connect(r){route=r},disconnect(){disconnects++}}}};
 const bank=api.makeBank({decoder:()=>({readWav:()=>({duration:1,rate:16000}),readMp3:()=>({duration:1,rate:16000}),async decodeImportedSource(data,o){decodes++;assert.equal(o.authorized,true);assert.equal(data.byteLength,8);return buffer}}),stopped:()=>allowed,getContext:()=>fakeContext,getRoute:ch=>ch,selectModel:i=>{models.push(i);return true}});
 const file={name:'owned.WAV',size:8,arrayBuffer:async()=>{reads++;return new ArrayBuffer(8)}};
 await assert.rejects(bank.loadOneShot(1,file),/authorization/);assert.equal(reads,0);
 allowed=false;await assert.rejects(bank.loadOneShot(1,file,{authorized:true}),/Stop/);assert.equal(reads,0);allowed=true;
 await bank.loadOneShot(1,file,{authorized:true});assert.equal(reads,1);assert.equal(decodes,1);assert.deepEqual(models,[1]);assert.equal(starts,0);
 assert.equal(bank.getVoice(1).sampleLoaded,true);assert.equal(bank.getVoice(0).sampleLoaded,false);const saved=bank.sessionSnapshot();bank.restoreSession(saved);assert.equal(bank.getVoice(1).sampleLoaded,true);
 assert.equal(bank.playExisting('poly1',1.1),false);assert.equal(bank.playExisting('poly2',1.1),true);assert.equal(route,'poly2');assert.equal(starts,1);
 bank.clearOneShot(1);assert.equal(stops,1);assert.equal(disconnects,2);assert.equal(bank.getVoice(1).sampleLoaded,false);assert.equal(bank.playExisting('poly2',1.1),false);bank.restoreSession(saved);assert.equal(bank.getVoice(1).sampleLoaded,false);
});
test('poly rejects oversized duration and stale in-flight local decode',async()=>{
 let resolves,selected=0,decodes=0,maxDuration=4;
 const bank=api.makeBank({decoder:()=>({readWav:()=>({duration:maxDuration,rate:16000}),async decodeImportedSource(){decodes++;return new Promise(r=>resolves=r)}}),stopped:()=>true,getContext:()=>null,getRoute:()=>null,selectModel:()=>{selected++;return true}});
 const file={name:'a.wav',size:8,arrayBuffer:async()=>new ArrayBuffer(8)};
 await assert.rejects(bank.loadOneShot(0,file,{authorized:true}),/three seconds/);assert.equal(decodes,0);
 maxDuration=1;const p=bank.loadOneShot(0,file,{authorized:true});await new Promise(r=>setImmediate(r));bank.clearOneShot(0);
 await assert.rejects(bank.loadOneShot(2,file,{authorized:true}),/still running/);
 resolves({length:16000,numberOfChannels:1,sampleRate:16000});assert.equal(await p,false);assert.equal(selected,0);assert.equal(bank.getVoice(0).sampleLoaded,false);
});
