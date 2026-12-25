'use strict';
const test=require('node:test'),assert=require('node:assert/strict');const api=require('../v2-file-inspection.js');
// Metadata and zero/inert numeric PCM fixtures only. No actual audio is rendered or played.
function wav({bits=16,format=1,container=format,channels=1,rate=16000,count=4,validBits=bits,mask=0,extra=0,fmtSize=container===65534?40:16,junk=0}={}){
 const n=count*channels*bits/8,fp=12+(junk?8+junk+(junk%2):0),off=fp+8,dp=off+fmtSize+(fmtSize%2),data=dp+8,total=data+n+(n%2)+extra,b=new ArrayBuffer(total),d=new DataView(b);const s=(p,v)=>[...v].forEach((x,i)=>d.setUint8(p+i,x.charCodeAt(0)));
 s(0,'RIFF');d.setUint32(4,total-8,true);s(8,'WAVE');if(junk){s(12,'JUNK');d.setUint32(16,junk,true);}s(fp,'fmt ');d.setUint32(fp+4,fmtSize,true);d.setUint16(off,container,true);d.setUint16(off+2,channels,true);d.setUint32(off+4,rate,true);d.setUint32(off+8,rate*channels*bits/8,true);d.setUint16(off+12,channels*bits/8,true);d.setUint16(off+14,bits,true);
 if(container===65534&&fmtSize>=40){d.setUint16(off+16,fmtSize-18,true);d.setUint16(off+18,validBits,true);d.setUint32(off+20,mask,true);d.setUint32(off+24,format,true);new Uint8Array(b).set([0,0,16,0,128,0,0,170,0,56,155,113],off+28);}
 s(dp,'data');d.setUint32(dp+4,n,true);if(bits===8&&format===1)new Uint8Array(b,data,n).fill(128);return {b,d,off,data,n};
}
function asFile(w){const slices=[];return {slices,file:{name:'header.wav',size:w.b.byteLength,slice(start,end){slices.push([start,end]);return {arrayBuffer:async()=>w.b.slice(start,end)}},arrayBuffer(){assert.fail('preflight must not read full payload');}}};}
test('common PCM integer and float WAV samples decode as original bounded numeric source values',()=>{
 for(const bits of [8,16,24,32]){const w=wav({bits,count:5});const p=api.readWav(w.b);assert.equal(p.bits,bits);assert.equal(p.sample(0,0),0);assert.equal(p.count,5);if(bits===8)w.d.setUint8(w.data,0);else if(bits===16)w.d.setInt16(w.data,-32768,true);else if(bits===24){new Uint8Array(w.b).set([0,0,128],w.data);}else w.d.setInt32(w.data,-2147483648,true);assert.equal(p.sample(0,0),-1);assert.throws(()=>p.sample(5,0),/outside/);}
 const f=wav({bits:32,format:3,fmtSize:18});f.d.setFloat32(f.data,.25,true);assert.equal(api.readWav(f.b).sample(0,0),.25);f.d.setFloat32(f.data,NaN,true);assert.throws(()=>api.readWav(f.b).sample(0,0),/float WAV sample/);
});
test('strict extensible GUID, valid bit padding, channel mask, format size and alignment',()=>{
 const e=wav({container:65534,bits:32,format:1,validBits:24,channels:2,mask:3});e.d.setInt32(e.data,-0x80000000,true);const p=api.readWav(e.b);assert.equal(p.validBits,24);assert.equal(p.sample(0,0),-1);e.d.setInt32(e.data,1,true);assert.throws(()=>p.sample(0,0),/padding/);
 const f=wav({container:65534,bits:32,format:3});f.d.setFloat32(f.data,-.5,true);assert.equal(api.readWav(f.b).sample(0,0),-.5);assert.match(api.readWav(f.b).formatLabel,/extensible/);
 for(const mutate of [w=>w.d.setUint8(w.off+39,0),w=>w.d.setUint32(w.off+24,4,true),w=>w.d.setUint16(w.off+16,21,true),w=>w.d.setUint16(w.off+18,33,true),w=>w.d.setUint32(w.off+20,3,true),w=>w.d.setUint16(w.off+12,1,true),w=>w.d.setUint32(w.off+8,99,true)]){const w=wav({container:65534,bits:32,validBits:24});mutate(w);assert.throws(()=>api.readWav(w.b));}
 assert.throws(()=>api.readWav(wav({format:3,bits:24}).b),/depth/);assert.throws(()=>api.readWav(wav({bits:16,channels:3}).b),/channel count/);assert.throws(()=>api.readWav(wav({rate:96000}).b),/sample rate/);
 const truncated=wav({bits:24});assert.throws(()=>api.readWav(truncated.b.slice(0,-1)),/Truncated/);const bad=wav({bits:24});bad.d.setUint32(bad.data-4,10,true);assert.throws(()=>api.readWav(bad.b),/frame|Truncated/);
});
test('header-only preflight reads bounded chunks and never the selected data payload',async()=>{
 const w=wav({container:65534,bits:32,format:3,junk:4096,count:8000});const {file,slices}=asFile(w);await assert.rejects(api.preflightWavFile(file),/authorization/);assert.equal(slices.length,0);const r=await api.preflightWavFile(file,{authorized:true});assert.equal(r.status,'compatible-header');assert.equal(r.duration,.5);assert.equal(r.rate,16000);assert.equal(r.headerBytesRead,slices.reduce((a,[x,y])=>a+y-x,0));assert.ok(r.headerBytesRead<100);assert.ok(slices.every(([x,y])=>y<=w.data));assert.ok(!slices.some(([x,y])=>x>=20&&y<=4116));assert.match(r.warning,/payload validity/);
 const tooLong=asFile(wav({bits:24,count:48001}));await assert.rejects(api.preflightWavFile(tooLong.file,{authorized:true}),/three-second/);assert.ok(tooLong.slices.every(([x,y])=>y-x<=40));
 const bad=asFile(wav({rate:96000}));await assert.rejects(api.preflightWavFile(bad.file,{authorized:true}),/sample rate/);const ac=new AbortController();ac.abort();await assert.rejects(api.preflightWavFile(file,{authorized:true,signal:ac.signal}),/cancelled/);
});
test('direct original WAV decoding copies extended formats into inert mock AudioBuffer; size and invalid float fail before playback',async()=>{
 let allocations=0,native=0;globalThis.AudioBuffer=class{constructor({numberOfChannels,length,sampleRate}){allocations++;this.numberOfChannels=numberOfChannels;this.length=length;this.sampleRate=sampleRate;this.ch=Array.from({length:numberOfChannels},()=>new Float32Array(length));}getChannelData(c){return this.ch[c];}};globalThis.OfflineAudioContext=class{constructor(){native++;throw Error('Native audio forbidden in QA');}};
 try{const w=wav({bits:24,container:65534,count:8192});new Uint8Array(w.b).set([0,0,64],w.data);await assert.rejects(api.decodeAuthorizedOneShot(w.b,{format:'wav'}),/authorized/);assert.equal(allocations,0);const b=await api.decodeAuthorizedOneShot(w.b,{format:'wav',authorized:true});assert.equal(b.getChannelData(0)[0],.5);assert.equal(native,0);assert.equal(allocations,1);
  const f=wav({bits:32,format:3});f.d.setFloat32(f.data,Infinity,true);await assert.rejects(api.decodeAuthorizedOneShot(f.b,{format:'wav',authorized:true}),/float WAV sample/);await assert.rejects(api.inspectSampleDescriptor(f.b,{format:'wav',authorized:true}),/float WAV sample/);await assert.rejects(api.decodeAuthorizedOneShot(wav({bits:8,count:48001}).b,{format:'wav',authorized:true}),/3 seconds/);await assert.rejects(api.decodeImportedSource(w.b,{format:'wav',authorized:true,instrumental:true,maxDecodedBytes:1}),/memory/);assert.equal(native,0);
 }finally{delete globalThis.AudioBuffer;delete globalThis.OfflineAudioContext;}
});
test('coordinated adjusted dry estimate measures existing WAV scalars, no waveform, bounded lane settings',async()=>{
 const bytes=wav({bits:24,count:16000}).b,current={kind:'drum',audible:true,tune:0,decay:1,velocity:.8,level:100,low:0,high:0},preview={...current,tune:12,decay:.5};
 const r=await api.inspectAdjustedSampleDescriptors(bytes,{format:'wav',authorized:true,current,preview});assert.equal(r.raw.duration,1);assert.equal(r.before.duration,1);assert.equal(r.after.duration,.25);assert.equal(r.after.status,'unknown');assert.match(r.after.reason,/Estimated/);assert.ok(api.isIssuedSampleDescriptor(r.before)&&api.isIssuedSampleDescriptor(r.after));assert.equal(r.before.buffer,undefined);assert.equal(api.isBusy(),false);
 await assert.rejects(api.inspectAdjustedSampleDescriptors(bytes,{format:'wav',authorized:true,current:{...current,kind:'poly',velocity:.5},preview:{...preview,kind:'poly',velocity:.5}}),/bounded/);
 const ac=new AbortController();ac.abort();await assert.rejects(api.inspectAdjustedSampleDescriptors(bytes,{format:'wav',authorized:true,current,preview,signal:ac.signal}),/cancelled/);assert.equal(api.isBusy(),false);
});

test('offline lane graph stays bounded, uses real lane filters and keeps silence unknown',async()=>{
 const original=globalThis.OfflineAudioContext,graphs=[];
 class Offline {
  constructor(ch,n,rate){this.n=n;this.ch=ch;this.rate=rate;this.destination={};graphs.push(this);this.filters=[];}
  createBuffer(ch,n,rate=this.rate){return {length:n,numberOfChannels:ch,sampleRate:rate,getChannelData:()=>new Float32Array(n)}}
  createBufferSource(){return {connect:x=>x,start(){},stop(){},playbackRate:{}}}
  createGain(){return {connect:x=>x,gain:{setValueAtTime(){},linearRampToValueAtTime(){}}}}
  createBiquadFilter(){const f={connect:x=>x,frequency:{},gain:{}};this.filters.push(f);return f;}
  async startRendering(){return this.createBuffer(this.ch,this.n,this.rate)}
 }
 const bytes=wav({count:16000}).b,current={kind:'drum',audible:true,tune:0,decay:1,velocity:.2,level:100,low:0,high:0};
 try{
  globalThis.OfflineAudioContext=Offline;
  const opts={format:'wav',current,preview:{...current,tune:12,decay:.5,high:3}};
  await assert.rejects(api.inspectAdjustedSampleDescriptors(bytes,opts),/authorized/);assert.equal(graphs.length,0);
  const x=await api.inspectAdjustedSampleDescriptors(bytes,{...opts,authorized:true});
  assert.deepEqual(graphs.map(g=>g.n),[16000,4000]);
  assert.deepEqual(graphs[1].filters.map(f=>[f.type,f.frequency.value,f.gain.value]),[['lowshelf',120,0],['highshelf',4500,3]]);
  assert.equal(x.after.status,'unknown');assert.equal(x.before.buffer,undefined);assert.match(x.warning,/Measured offline/);
 }finally{if(original)globalThis.OfflineAudioContext=original;else delete globalThis.OfflineAudioContext;}
});
