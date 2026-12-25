'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../sampler.js','utf8');
test('local sampler permission, cancellation, safe label and empty local silence (inert)',async()=>{
 const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 const code=section('    const loads=','    function getActiveBank()')+section('    window.fireSamplePad =','    window.toggleSampleStep =')+section('    function renderSampler()',"    document.getElementById('samplerVol').oninput")+';globalThis.auditLoads=loads;';
 const slot={presetIdx:0,customName:null,buffer:null,pitch:1,reverse:false,mute:false,speechOn:false,steps:Array(16).fill(0)};
 const container={innerHTML:''};let permission=false,reads=0,decodeCalls=0,initCalls=0,resolve,signal,alerts=[];
 const file={name:'<em>sample.wav',size:4,arrayBuffer:async()=>{reads++;return new ArrayBuffer(4)}};
 const env={slots:[slot],PAD_KEYS:['Q'],PAD_COLORS:['alt'],getActiveBank:()=>[{label:'Classic'}],ArrayBuffer,AbortController,document:{getElementById:id=>id==='samplerSlots'?container:null},alert:s=>alerts.push(s),initAudio(){initCalls++;throw Error('Audio initialization forbidden in test');},window:{GrooveImportBridge:{canLoad:()=>true},confirm:()=>permission,addEventListener(){},GrooveAcidTranscription:{decodeAuthorizedOneShot:(_buffer,opts)=>{decodeCalls++;assert.equal(opts.authorized,true);assert.equal(opts.format,'wav');signal=opts.signal;return new Promise(r=>resolve=r);}}}};
 vm.runInNewContext(code,env);
 const input={files:[file],value:'selected'};await env.window.loadSampleFile(0,input);assert.equal(input.value,'');assert.equal(reads,0);assert.equal(decodeCalls,0);assert.equal(initCalls,0);
 permission=true;await env.window.loadSampleFile(0,{files:[{...file,size:2*1024*1024+1}],value:'selected'});assert.equal(reads,0);
 const pending=env.window.loadSampleFile(0,{files:[file]});await new Promise(r=>setImmediate(r));assert.equal(reads,1);assert.equal(decodeCalls,1);assert.equal(initCalls,0);env.window.clearSampleFile(0);assert.equal(signal.aborted,true);assert.equal(slot.buffer,null);assert.equal(env.auditLoads[0].localMode,true);
 await env.window.loadSampleFile(0,{files:[file]});assert.equal(decodeCalls,1);resolve({mock:true});await pending;assert.equal(slot.buffer,null);assert.equal(slot.customName,null);assert.match(container.innerHTML,/Local one-shot empty/);
 await env.window.fireSamplePad(0);assert.equal(initCalls,0);
 const completed=env.window.loadSampleFile(0,{files:[file]});await new Promise(r=>setImmediate(r));resolve({mock:true});await completed;assert.equal(slot.buffer.mock,true);assert.match(container.innerHTML,/&lt;em&gt;sample/);assert.doesNotMatch(container.innerHTML,/<em>sample/);assert.equal(initCalls,0);
 env.window.clearSampleFile(0);await env.window.fireSamplePad(0);assert.equal(initCalls,0);assert.equal(env.auditLoads[0].localMode,true);env.window.useClassicSample(0);assert.equal(env.auditLoads[0].localMode,false);assert.equal(initCalls,0);
});

test('local pad pending starts fail closed on Stop, reservations bounded, mute cancels active owned nodes',async()=>{
 const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 const code=section('    const loads=','    function getActiveBank()')+section('    window.fireSamplePad =','    function renderSampler()')+';globalThis.auditLoads=loads;';
 const slot={buffer:{length:1,numberOfChannels:1,sampleRate:16000},pitch:1,reverse:false,mute:false,steps:Array(16).fill(0)};
 let resumes=[],attempts=0,nodes=[],gainDisconnects=0;
 const mockCtx={state:'suspended',currentTime:0,resume(){return new Promise(r=>resumes.push(r));},createBufferSource(){attempts++;const n={playbackRate:{setValueAtTime(){}},connect(){},disconnect(){this.disconnected=(this.disconnected||0)+1;},start(){this.started=true},stop(){this.stopped=(this.stopped||0)+1;}};nodes.push(n);return n;},createGain(){return {gain:{setValueAtTime(){}},connect(){},disconnect(){gainDisconnects++;}}}};
 const env={slots:[slot],window:{addEventListener(){}},ctx:mockCtx,masterGain:{},document:{getElementById:()=>({value:'100'})},initAudio(){},renderSampler(){},ArrayBuffer,AbortController};
 vm.runInNewContext(code,env);env.auditLoads[0].localMode=true;
 const pending=Array.from({length:9},()=>env.window.fireSamplePad(0));assert.equal(resumes.length,8);assert.equal(env.auditLoads[0].starting,8);assert.equal(env.window.GrooveSamplerLocal.hasActive(),true);
 env.window.GrooveSamplerLocal.stopAll();assert.equal(env.window.GrooveSamplerLocal.hasActive(),true);mockCtx.state='running';resumes.forEach(r=>r());await Promise.all(pending);assert.equal(attempts,0);assert.equal(env.auditLoads[0].starting,0);assert.equal(env.window.GrooveSamplerLocal.hasActive(),false);
 await Promise.all(Array.from({length:9},()=>env.window.fireSamplePad(0)));assert.equal(attempts,8);assert.equal(env.auditLoads[0].active.size,8);env.window.toggleSampleMute(0);assert.equal(env.window.GrooveSamplerLocal.hasActive(),false);assert(nodes.every(n=>n.stopped===1&&n.disconnected===1));assert.equal(gainDisconnects,8);await env.window.fireSamplePad(0);assert.equal(attempts,8);
 env.window.toggleSampleMute(0);mockCtx.state='suspended';resumes=[];const muted=env.window.fireSamplePad(0);env.window.updateSampleParam(0,'mute',true);mockCtx.state='running';resumes.forEach(r=>r());await muted;assert.equal(attempts,8);assert.equal(env.auditLoads[0].starting,0);
 env.window.updateSampleParam(0,'mute',false);mockCtx.state='suspended';resumes=[];const clear=env.window.fireSamplePad(0);env.window.clearSampleFile(0);mockCtx.state='running';resumes.forEach(r=>r());await clear;assert.equal(attempts,8);assert.equal(slot.buffer,null);assert.equal(env.window.GrooveSamplerLocal.hasActive(),false);
});
