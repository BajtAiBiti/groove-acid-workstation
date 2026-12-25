'use strict';
const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const code=fs.readFileSync(__dirname+'/../drum-kit.js','utf8');
function harness(){
 const voices=Array.from({length:5},()=>({tune:0,decay:1})),routes=[],audioCalls=[],sources=[],gains=[],events={};
 let decodeCalls=0,decode=async()=>({length:16000,sampleRate:16000,numberOfChannels:1}),meta={duration:1,rate:16000};
 const param=()=>({setValueAtTime(...a){this.value=a[0];},linearRampToValueAtTime(){}});
 const ctx={sampleRate:48000,destination:'fallback',createOscillator(){assert.fail('Do not synthesize in this test');},
  createBufferSource(){const n={playbackRate:param(),connect(g){this.output=g;},disconnect(){this.disconnected=true;},start(...a){this.started=a;},stop(t){this.stopped=t??true;}};sources.push(n);audioCalls.push('mock source');return n;},
  createGain(){const g={gain:param(),connect(r){this.route=r;routes.push(r);},disconnect(){this.disconnected=true;}};gains.push(g);return g;}};
 const scope={ctx,AbortController,ArrayBuffer,masterGain:'master',document:{readyState:'loading',addEventListener:(name,fn)=>events[name]=fn,getElementById:()=>null,querySelectorAll:()=>[]},
  addEventListener:(name,fn)=>events[name]=fn,GrooveMixer:{input:k=>'route:'+k},GrooveImportBridge:{canLoad:()=>true},
  GrooveDrumControls:{getVoice:i=>({...voices[i]}),setVoice:(i,tune,decay)=>{voices[i]={tune,decay};},refresh(){}},
  GrooveAcidTranscription:{readWav:()=>meta,readMp3:()=>meta,decodeImportedSource:async(b,o)=>{decodeCalls++;return decode(b,o);}}};
 scope.window=scope;vm.createContext(scope);vm.runInContext(code,scope);events.DOMContentLoaded();
 return {scope,lib:scope.GrooveDrumLibrary,voices,sources,gains,routes,audioCalls,events,decodeCalls:()=>decodeCalls,decode:f=>{decode=f;},meta:m=>{meta=m;}};
}
const file=(name='drum.wav')=>({name,size:16,arrayBuffer:async()=>new ArrayBuffer(16)});
const auth={authorized:true};
test('8 base independent profiles per lane and 4 extra Rim/Perc variants, approximate 606/727, no audio or step state edits',()=>{
 const h=harness(),l=h.lib;
 for(let i=0;i<5;i++){const rows=l.modelsForVoice(i);assert.equal(rows.length,i===4?12:8);assert.ok(rows.some(x=>x.id==='606'));assert.ok(rows.some(x=>x.id==='727'));assert.ok(Object.isFrozen(rows));}
 h.voices[1]={tune:4,decay:1.5};
 assert.equal(l.setModel(1,'606'),true);assert.equal(l.getVoice(1).modelId,'606');assert.equal(l.getVoice(0).modelId,'909');
 assert.equal(l.getVoice(1).tune,4);assert.equal(l.getVoice(1).decay,1.5);
 assert.equal(l.setModel(1,'unknown'),false);assert.equal(l.setModel(5,'909'),false);
 assert.equal(l.setModel(0,'perc-low-tom'),false);assert.equal(l.setModel(4,'perc-low-tom'),true);assert.equal(l.getVoice(4).modelId,'perc-low-tom');
 assert.equal(h.scope.applyDrumKit('727'),true);assert.ok(l.snapshot().models.every(x=>x==='727'));assert.equal(l.getVoice(1).tune,4);
 assert.equal(h.audioCalls.length,0);
});
test('local one-shot only after explicit permission and duration preflight; exact routed original buffer only in mocked scheduler',async()=>{
 const h=harness(),l=h.lib,buf={length:16000,sampleRate:16000,numberOfChannels:1};
 await assert.rejects(l.loadOneShot(0,file()),/Confirm/);assert.equal(h.decodeCalls(),0);
 h.meta({duration:3.1,rate:16000});await assert.rejects(l.loadOneShot(0,file(),auth),/3 seconds/);assert.equal(h.decodeCalls(),0);
 assert.equal(l.getVoice(0).sampleLoaded,false);assert.equal(l.getVoice(0).modelId,'local-sample');
 h.meta({duration:1,rate:16000});h.decode(async(_b,o)=>{assert.equal(o.authorized,true);assert.equal(o.instrumental,true);assert.equal(o.maxDecodedBytes,2*1024*1024);return buf;});
 assert.equal(await l.loadOneShot(0,file(),auth),true);assert.equal(h.audioCalls.length,0);assert.equal(l.getVoice(0).sampleLoaded,true);
 h.voices[0]={tune:12,decay:.5};h.scope.playKick(2,.8);
 assert.equal(h.sources.length,1);assert.equal(h.sources[0].buffer,buf);assert.equal(h.sources[0].playbackRate.value,2);
 assert.deepEqual(h.sources[0].started,[2,0,.5]);assert.equal(h.sources[0].stopped,2.25);assert.deepEqual(h.routes,['route:kick']);
 assert.equal(l.hasActive(),true);l.stopAll();assert.equal(l.hasActive(),false);assert.equal(l.getVoice(0).sampleLoaded,true);l.clearOneShot(0);assert.equal(h.sources[0].stopped,true);assert.equal(h.sources[0].disconnected,true);assert.equal(h.gains[0].disconnected,true);
 assert.equal(l.getVoice(0).modelId,'local-sample');h.scope.playKick(3,.8);assert.equal(h.sources.length,1);
});
test('pending local decode cancellation, strict actual duration and model-only restore no private material',async()=>{
 const h=harness(),l=h.lib;let resolve;
 h.decode(()=>new Promise(r=>resolve=r));
 const p=l.loadOneShot(2,file('private-hat.mp3'),auth);await new Promise(r=>setImmediate(r));assert.equal(l.getVoice(2).pending,true);
 l.clearOneShot(2);await assert.rejects(l.loadOneShot(2,file(),auth),/settling/);
 resolve({length:16000,sampleRate:16000,numberOfChannels:1});assert.equal(await p,false);assert.equal(l.getVoice(2).sampleLoaded,false);
 h.decode(async()=>({length:48001,sampleRate:16000,numberOfChannels:1}));
 await assert.rejects(l.loadOneShot(2,file(),auth),/3 seconds/);
 h.decode(async()=>({length:16000,sampleRate:16000,numberOfChannels:1}));await l.loadOneShot(2,file('private-hat.mp3'),auth);
 const snap=l.snapshot();assert.equal(snap.models[2],'local-sample');assert.equal(JSON.stringify(snap).includes('private-hat'),false);
 assert.equal(l.restore({...snap,models:['unknown',...snap.models.slice(1)]}),false);assert.equal(l.getVoice(2).sampleLoaded,true);
 assert.equal(l.restore(snap),true);assert.equal(l.getVoice(2).modelId,'local-sample');assert.equal(l.getVoice(2).sampleLoaded,true);
 assert.equal(l.restore(JSON.parse(JSON.stringify(snap))),true);assert.equal(l.getVoice(2).sampleLoaded,false);
 assert.equal(l.restore(snap),true);assert.equal(l.getVoice(2).sampleLoaded,false);
 h.scope.playNoise(3,.045,7000,.2,false);assert.equal(h.sources.length,0);
});

test('native selector and model API retain authorized sample for reselect; revoke removes inactive option without decode or audio',async()=>{
 const h=harness(),l=h.lib;
 let option=null;
 const sel={value:'909',querySelector:()=>option,appendChild(o){option=o;}},head={querySelector:s=>s==='.drum-model-sel'?sel:null};
 h.scope.document.querySelectorAll=()=>[head];
 h.scope.document.createElement=()=>({remove(){option=null;}});
 assert.equal(await l.loadOneShot(0,file(),auth),true);assert.equal(option.value,'local-sample');assert.equal(sel.value,'local-sample');
 assert.equal(l.setModel(0,'606'),true);assert.equal(l.getVoice(0).sampleLoaded,true);assert.equal(option.value,'local-sample');assert.equal(sel.value,'606');
 assert.equal(l.setModel(0,'local-sample'),true);assert.equal(sel.value,'local-sample');assert.equal(h.decodeCalls(),1);assert.equal(h.audioCalls.length,0);
 assert.equal(l.setModel(0,'909'),true);l.clearOneShot(0);assert.equal(option,null);
 assert.equal(l.setModel(0,'local-sample'),false);assert.equal(l.getVoice(0).modelId,'909');assert.equal(h.decodeCalls(),1);
});
