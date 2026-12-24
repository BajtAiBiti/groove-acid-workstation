'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../song-import.js');
const file=(name='local.wav')=>({name,size:4,arrayBuffer:async()=>new ArrayBuffer(4)});
const pcm=(duration=50)=>({length:duration*16000,sampleRate:16000,numberOfChannels:1});
function harness({decode=async()=>pcm(),running=true}={}){
 let busy=false,starts=[],nodes=[],states=[],resume,contextCalls=0;
 const ctx={state:running?'running':'suspended',currentTime:3,createBufferSource(){const n={connect(route){this.route=route;},start(when,offset){starts.push({when,offset,route:this.route});},stop(){this.stopped=true;},disconnect(){this.disconnected=true;}};nodes.push(n);return n;},resume(){return new Promise(r=>{resume=()=>{ctx.state='running';r();};});}};
 const bridge={canLoad:()=>!busy,context(){contextCalls++;return ctx;},route:k=>k,setPlaying:v=>states.push(v)};
 const ctl=core.createController({bridge,decode});
 return {ctl,ctx,starts,nodes,states,busy:v=>{busy=v;},resume:()=>resume(),contextCalls:()=>contextCalls};
}
const rights={authorized:true,instrumental:true},mix=[{kind:'mix',file:file()}];
test('no original source is loaded without both permissions, and no legacy conflict or mixed modes',async()=>{
 const h=harness();await assert.rejects(h.ctl.load(mix),/Confirm/);h.busy(true);
 await assert.rejects(h.ctl.load(mix,rights),/Stop Studio/);h.busy(false);
 await assert.rejects(h.ctl.load([...mix,{kind:'bass',file:file()}],rights),/mix OR/);
 h.ctl.clear();assert.deepEqual(h.states,[]);assert.equal(h.contextCalls(),0);
});
test('load is silent, synthetic starts ignored, explicit mock Play routes aligned existing sources and seek omits shorter stem',async()=>{
 const h=harness({decode:async(_b,o)=>o.format==='mp3'?pcm(30):pcm(100)});
 await h.ctl.load([{kind:'drums',file:file('drums.mp3')},{kind:'bass',file:file('bass.wav')}],rights);
 assert.equal(h.ctl.snapshot().state,'ready');assert.equal(h.ctl.snapshot().chapters.length,3);assert.equal(h.contextCalls(),0);
 await h.ctl.transport({isTrusted:false});assert.equal(h.contextCalls(),0);
 await h.ctl.transport({isTrusted:true});assert.equal(h.starts.length,2);assert.equal(h.starts[0].when,h.starts[1].when);
 assert.deepEqual(h.starts.map(x=>x.route),['drums','bass']);assert.equal(h.ctl.snapshot().state,'playing');
 await h.ctl.transport({isTrusted:false});assert.ok(h.nodes.every(n=>n.stopped&&n.disconnected));assert.equal(h.ctl.snapshot().state,'ready');
 assert.equal(h.ctl.seek(1),true);await h.ctl.transport({isTrusted:true});
 assert.equal(h.starts.length,3);assert.deepEqual(h.starts[2],{when:3.025,offset:45,route:'bass'});
 h.nodes.at(-1).onended();assert.equal(h.ctl.snapshot().state,'ready');h.ctl.clear();
 assert.equal(h.ctl.ownsTransport(),false);assert.equal(h.ctl.snapshot().tracks.length,0);
});
test('clearing during nonabortable native decode blocks reload until settled and stale output discarded',async()=>{
 let resolve,seenSignal;const h=harness({decode:(_b,o)=>{seenSignal=o.signal;return new Promise(r=>resolve=r);}});
 const pending=h.ctl.load(mix,rights);await new Promise(r=>setImmediate(r));assert.equal(h.ctl.ownsTransport(),true);
 h.ctl.clear();assert.equal(seenSignal.aborted,true);assert.equal(h.ctl.snapshot().pending,true);
 await assert.rejects(h.ctl.load(mix,rights),/previous local decode/);resolve(pcm());assert.equal(await pending,false);
 assert.equal(h.ctl.snapshot().pending,false);assert.equal(h.ctl.snapshot().tracks.length,0);assert.equal(h.contextCalls(),0);
});
test('clear while context resume pending prevents stale source start',async()=>{
 const h=harness({running:false});await h.ctl.load(mix,rights);
 const starting=h.ctl.transport({isTrusted:true});assert.equal(h.ctl.snapshot().state,'starting');
 h.ctl.clear();h.resume();await starting;assert.equal(h.starts.length,0);assert.equal(h.ctl.ownsTransport(),false);
});
test('decoder memory bounds and conflict during load fail closed without sources',async()=>{
 const h=harness({decode:async()=>{h.busy(true);return pcm();}});
 await assert.rejects(h.ctl.load(mix,rights),/became active/);assert.equal(h.ctl.ownsTransport(),false);assert.equal(h.starts.length,0);
 const huge=harness({decode:async()=>({length:30000000,sampleRate:48000,numberOfChannels:2})});
 await assert.rejects(huge.ctl.load(mix,rights),/duration/);assert.equal(huge.ctl.ownsTransport(),false);
});
test('actual Import Song UI entry, confirmation, load and revoke: inert DOM and mocks only',async()=>{
 class Node{constructor(t){this.tagName=t;this.children=[];this.events={};this.checked=false;this.value='';this.disabled=false;this.hidden=false;}appendChild(n){this.children.push(n);return n}replaceChildren(...nodes){this.children=nodes}addEventListener(t,fn){this.events[t]=fn}emit(t){return this.events[t]?.();}}
 const ids='panel entry mix drums bass harmony authorized instrumental load exit current chapter status mode'.split(' '),els=Object.fromEntries(ids.map(i=>[i,new Node(i)]));
 const arr=new Node('div'),play=new Node('button');let starts=0,decodeCalls=0;
 class NativeEvent{constructor(){this.isTrusted=true;this.currentTarget=play;}}
 const bridge={canLoad:()=>true,context:()=>({state:'running',currentTime:0,createBufferSource:()=>({connect(){},start(){starts++;},stop(){},disconnect(){}})}),route:()=>({}),setPlaying(){}};
 const env={document:{getElementById:id=>id==='songImportedChapters'?arr:id==='playBtn'?play:els[id.replace('ga-import-','')],createElement:t=>new Node(t)},GrooveImportCore:core,GrooveAcidTranscription:{decodeImportedSource:async()=>{decodeCalls++;return pcm();}},GrooveImportBridge:bridge,Event:NativeEvent,addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../song-import-ui.js','utf8'),env);
 assert.equal(els.load.disabled,true);els.entry.emit('click');assert.equal(els.panel.open,true);
 els.mix.files=[file()];els.mix.emit('change');els.authorized.checked=true;els.authorized.emit('change');assert.equal(els.load.disabled,true);
 els.instrumental.checked=true;els.instrumental.emit('change');assert.equal(els.load.disabled,false);
 await els.load.emit('click');assert.equal(decodeCalls,1);assert.equal(arr.hidden,false);assert.equal(starts,0);
 assert.equal(await env.GrooveSongImport.transport({isTrusted:true,currentTarget:play}),false);assert.equal(starts,0);
 await env.GrooveSongImport.transport(new NativeEvent());assert.equal(starts,1);
 els.authorized.checked=false;els.authorized.emit('change');assert.equal(env.GrooveSongImport.ownsTransport(),false);assert.equal(arr.hidden,true);
});

test('combined encoded and decoded budgets reject excess before playback or retained import',async()=>{
 const big=()=>({name:'large.wav',size:80*1024*1024,arrayBuffer(){assert.fail('Budget must reject before reading');}});
 const h=harness();await assert.rejects(h.ctl.load([{kind:'drums',file:big()},{kind:'bass',file:big()}],rights),/Combined source/);
 const caps=[],large={length:600*48000,sampleRate:48000,numberOfChannels:2};
 const g=harness({decode:async(_,opts)=>{caps.push(opts.maxDecodedBytes);return large;}});
 await assert.rejects(g.ctl.load([{kind:'drums',file:file()},{kind:'bass',file:file()}],rights),/memory/);
 assert.equal(caps[0],core.CAP.decoded);assert.equal(caps[1],core.CAP.decoded-large.length*2*4);
 assert.equal(g.ctl.ownsTransport(),false);assert.equal(g.ctl.snapshot().tracks.length,0);assert.equal(g.contextCalls(),0);
});
