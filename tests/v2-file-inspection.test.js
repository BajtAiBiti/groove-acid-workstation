'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../v2-file-inspection.js');
function silentWav(count=8192,rate=16000,channels=1){
  const n=count*channels*2,b=new ArrayBuffer(44+n),d=new DataView(b);
  function s(p,v){[...v].forEach((c,i)=>d.setUint8(p+i,c.charCodeAt(0)));}
  s(0,'RIFF');d.setUint32(4,36+n,true);s(8,'WAVE');s(12,'fmt ');d.setUint32(16,16,true);
  d.setUint16(20,1,true);d.setUint16(22,channels,true);d.setUint32(24,rate,true);
  d.setUint32(28,rate*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);
  s(36,'data');d.setUint32(40,n,true);return b;
}
test('authorization must be explicit, malformed and unsupported input fails closed',async()=>{
  await assert.rejects(api.inspectWav(silentWav()),/Confirm/);
  assert.throws(()=>api.readWav(new ArrayBuffer(44)),/RIFF/);
  const a=silentWav();new DataView(a).setUint16(34,24,true);assert.throws(()=>api.readWav(a),/alignment/);
  const b=silentWav();new DataView(b).setUint32(40,b.byteLength,true);assert.throws(()=>api.readWav(b),/Truncated/);
});
test('silent samples only produce silence and incomplete windows, no candidates',async()=>{
  const result=await api.inspectWav(silentWav(8193),{authorized:true});
  assert.equal(result.frames[0].status,'silence');
  assert.equal(result.frames.at(-1).status,'partial');
  for(const f of result.frames)for(const kind of ['bass','chord','percussion'])assert.equal(f[kind].status,'unknown');
  assert.equal(api.reviewExport(result,[{frame:0,kind:'chord'}],{authorized:true}).observations.length,0);
});
test('cancellation before work or between batches',async()=>{
  const ac=new AbortController();ac.abort();
  await assert.rejects(api.inspectWav(silentWav(),{authorized:true,signal:ac.signal}),{name:'AbortError'});
  const c=new AbortController();await assert.rejects(api.inspectWav(silentWav(20000),{authorized:true,signal:c.signal,onProgress:()=>c.abort()}),{name:'AbortError'});
});
test('numerical ambiguity/silence vectors return unknown',()=>{
  assert.equal(api.chordCandidate(Array(12).fill(1)).status,'unknown');
  assert.equal(api.chordCandidate(Array(12).fill(0)).status,'unknown');
  assert.equal(api.chordCandidate([NaN]).status,'unknown');
  assert.equal(api.bassCandidate([]).status,'unknown');
  assert.equal(api.bassCandidate([{hz:90,power:1},{hz:145,power:1}]).status,'unknown');
});
test('dominant numerical feature vectors return bounded candidates only',()=>{
  const x=Array(12).fill(.001);x[0]=x[4]=x[7]=1;
  const c=api.chordCandidate(x);assert.equal(c.status,'candidate');assert.equal(c.label,'C major');assert.ok(c.confidence<=1);
  const b=api.bassCandidate([{hz:55,power:2},{hz:110,power:.3}]);assert.equal(b.status,'candidate');assert.equal(b.label,'A1');assert.ok(b.confidence<=.7);
});
test('manual review rejects fabricated reports, and inspected reports are immutable',async()=>{
  const fake={format:'groove-inspection-v1',duration:2,frames:[{start:0,end:.5,status:'observed',percussion:{status:'candidate',label:'low transient',confidence:.6}}]};
  assert.throws(()=>api.reviewExport(fake,[{frame:0,kind:'percussion'}],{authorized:true}),/Authorized/);
  const report=await api.inspectWav(silentWav(8193),{authorized:true});
  assert.ok(Object.isFrozen(report)&&Object.isFrozen(report.frames)&&Object.isFrozen(report.frames[0]));
  for(const kind of ['bass','chord','percussion'])assert.ok(Object.isFrozen(report.frames[0][kind]));
  assert.throws(()=>{report.frames[0].status='observed';},TypeError);
  assert.throws(()=>{report.frames[0].percussion.status='candidate';},TypeError);
  assert.throws(()=>{report.frames.push(fake.frames[0]);},TypeError);
  assert.throws(()=>api.reviewExport({...report},[],{authorized:true}),/Authorized/);
  assert.throws(()=>api.reviewExport(report,[]),/Authorized/);
  assert.deepEqual(api.reviewExport(report,[{frame:0,kind:'percussion'},{frame:0,kind:'percussion'}],{authorized:true}).observations,[]);
});
test('cancellation at completion callback never issues a report',async()=>{
  const c=new AbortController();await assert.rejects(api.inspectWav(silentWav(8193),{authorized:true,signal:c.signal,onProgress:p=>{if(p===1)c.abort();}}),{name:'AbortError'});
});

function fluxFrame(entries=[]){const v=new Float64Array(256);for(const [i,p] of entries)v[i]=p;return v;}
function prime(detector,frame){for(let i=0;i<5;i++)assert.equal(detector.observe(frame,.1,i*.1).status,'unknown');}
test('flux: initial baseline and stable flat/DC-only features stay unknown',()=>{
  const d=api.createFluxDetector(40), flat=new Float64Array(256).fill(1);
  prime(d,flat);assert.equal(d.observe(flat,.1,.5).status,'unknown');
  const dc=fluxFrame([[0,99]]);assert.equal(d.observe(dc,.1,.6).status,'unknown');
  assert.equal(d.observe(flat,.1,.7).status,'unknown');
  assert.equal(d.observe(flat,0,.8).status,'unknown');
});
test('flux: distinct low, mid and high rises are candidates after baseline',()=>{
  for(const [bin,label] of [[2,'low transient'],[12,'mid transient'],[100,'high transient']]){
    const d=api.createFluxDetector(40),base=fluxFrame([[2,1],[12,1],[100,1]]);
    prime(d,base);
    const rise=base.slice();rise[bin]=100;
    const c=d.observe(rise,.1,.5);
    assert.equal(c.label,label);assert.ok(c.confidence<=.7);
  }
});
test('flux: broadband ambiguity, refractory and silence resets',()=>{
  const d=api.createFluxDetector(40),base=fluxFrame([[2,1],[12,1],[100,1]]);
  prime(d,base);
  assert.equal(d.observe(fluxFrame([[2,50],[12,50],[100,50]]),.1,.5).status,'unknown');
  d.reset();prime(d,base);
  assert.equal(d.observe(fluxFrame([[2,100],[12,1],[100,1]]),.1,.5).label,'low transient');
  assert.equal(d.observe(fluxFrame([[2,1],[12,100],[100,1]]),.1,.54).status,'unknown');
  assert.equal(d.observe(base,0,.7).status,'unknown');
  assert.equal(d.observe(fluxFrame([[2,1],[12,100],[100,1]]),.1,.8).status,'unknown');
});
test('flux: bounded adaptive history tolerates established repeated rises',()=>{
  const d=api.createFluxDetector(40),a=fluxFrame([[2,1],[12,1],[100,1]]),b=fluxFrame([[2,1.3],[12,1],[100,1]]);
  prime(d,a);
  // Repeated subtle fluctuations become baseline, not a series of claimed onsets.
  for(let i=0;i<40;i++)assert.equal(d.observe(i%2?a:b,.1,.5+i*.1).status,'unknown');
});

test('flux rejects overflowing finite input vectors and resets baseline',()=>{
  const d=api.createFluxDetector(40),base=fluxFrame([[2,1],[12,1],[100,1]]);
  prime(d,base);
  const bad=fluxFrame([[2,1e308],[12,1e308]]);
  assert.deepEqual(d.observe(bad,.1,.5),{status:'unknown',confidence:0});
  assert.equal(d.observe(base,.1,.6).status,'unknown');
  d.reset();
  const huge=fluxFrame([[2,1e308]]);
  assert.equal(d.observe(huge,.1,0).status,'unknown');
  // Current and prior sums are individually finite, but combined denominator overflows.
  assert.deepEqual(d.observe(huge,.1,.1),{status:'unknown',confidence:0});
  assert.equal(d.observe(base,.1,.2).status,'unknown');
});

test('declared RIFF tail with an incomplete chunk header is rejected',()=>{
  const base=silentWav(),bytes=new Uint8Array(base.byteLength+3);
  bytes.set(new Uint8Array(base));
  new DataView(bytes.buffer).setUint32(4,bytes.byteLength-8,true);
  assert.throws(()=>api.readWav(bytes.buffer),/Truncated WAV chunk header/);
});

function mp3Headers(rates=[9,9,10,9,9,9,9,9],{id3=false,id3v1=false}={}){
  // Header and zero padding metadata only; not a valid encoded recording.
  const table=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0];
  const sizes=rates.map(x=>Math.floor(144000*table[x]/44100));
  const lead=id3?15:0,tail=id3v1?128:0;
  const bytes=new ArrayBuffer(lead+sizes.reduce((a,b)=>a+b,0)+tail),d=new DataView(bytes),v=new Uint8Array(bytes);
  if(id3){v.set([73,68,51,3,0,0,0,0,0,5]);}
  let p=lead;rates.forEach((r,i)=>{d.setUint32(p,(0xfffb0000|(r<<12))>>>0,false);p+=sizes[i];});
  if(id3v1)v.set([84,65,71],p);
  return bytes;
}
test('MP3 preflight accepts complete CBR/VBR frame metadata and bounded ID3 tags',()=>{
  const a=api.readMp3(mp3Headers([9,10,9,8],{id3:true,id3v1:true}));
  assert.equal(a.frames,4);assert.equal(a.rate,44100);assert.equal(a.channels,2);assert.equal(a.count,4608);
  assert.throws(()=>api.readMp3(mp3Headers([9,9]).slice(0,-1)),/Truncated/);
  const x=mp3Headers([9,9]);new DataView(x).setUint32(417,0xfffb9400,false);assert.throws(()=>api.readMp3(x),/changes|Truncated/);
  const id=mp3Headers([9,9],{id3:true});new Uint8Array(id)[6]=128;assert.throws(()=>api.readMp3(id),/ID3/);
  assert.throws(()=>api.readMp3(mp3Headers(Array(24000).fill(9))),/duration/);
  const xing=mp3Headers([9,9]);new Uint8Array(xing).set([88,105,110,103],36);const xdv=new DataView(xing);xdv.setUint32(40,1,false);xdv.setUint32(44,100000000,false);
  assert.throws(()=>api.readMp3(xing),/frame count/);
});
test('MP3 decode only follows authorization and preflight; analysis sees mock decoded silence',async()=>{
  let calls=0;
  globalThis.OfflineAudioContext=class{
    constructor(ch,length,rate){assert.equal(ch,2);assert.equal(length,1);assert.equal(rate,44100);}
    async decodeAudioData(bytes){calls++;assert.equal(new Uint8Array(bytes)[0],255);return {length:9216,sampleRate:44100,numberOfChannels:2,getChannelData(){return new Float32Array(9216);}};}
  };
  try{
    await assert.rejects(api.inspectAudio(mp3Headers(),{format:'mp3'}),/Confirm/);
    await assert.rejects(api.inspectAudio(new ArrayBuffer(32),{authorized:true,format:'mp3'}),/Unsupported/);
    assert.equal(calls,0);
    const bytes=mp3Headers(undefined,{id3:true,id3v1:true}),report=await api.inspectAudio(bytes,{format:'mp3',authorized:true});
    assert.equal(calls,1);assert.equal(report.frames[0].status,'silence');assert.equal(report.frames.at(-1).status,'partial');
    assert.equal(api.reviewExport(report,[],{authorized:true}).observations.length,0);
    assert.ok(bytes.byteLength>0);
  }finally{delete globalThis.OfflineAudioContext;}
});
test('MP3 fails closed on decoder expansion, altered channel count, decode rejection and cancellation',async()=>{
  const bytes=mp3Headers(),ctx={length:9216,sampleRate:44100,numberOfChannels:2,getChannelData(){return new Float32Array(9216);}};
  try{
    globalThis.OfflineAudioContext=class{async decodeAudioData(){return {...ctx,length:50000000};}};
    await assert.rejects(api.inspectAudio(bytes,{authorized:true,format:'mp3'}),/bounds/);
    globalThis.OfflineAudioContext=class{async decodeAudioData(){return {...ctx,numberOfChannels:1};}};
    await assert.rejects(api.inspectAudio(bytes,{authorized:true,format:'mp3'}),/match/);
    globalThis.OfflineAudioContext=class{async decodeAudioData(){throw Error('invalid');}};
    await assert.rejects(api.inspectAudio(bytes,{authorized:true,format:'mp3'}),/could not decode/);
    const c=new AbortController();
    globalThis.OfflineAudioContext=class{async decodeAudioData(){c.abort();return ctx;}};
    await assert.rejects(api.inspectAudio(bytes,{authorized:true,format:'mp3',signal:c.signal}),{name:'AbortError'});
  }finally{delete globalThis.OfflineAudioContext;}
});

test('ten-minute silence is divided into exact time chapters, no fabricated candidates or lost windows',{timeout:20000},async()=>{
  const seconds=600,rate=16000,seen=[];
  const data=silentWav(seconds*rate,rate);
  const a=await api.inspectWav(data,{authorized:true,onProgress:v=>{if(seen.length)assert.ok(v>=seen.at(-1));seen.push(v);}});
  assert.equal(a.duration,600);assert.equal(a.chapters.length,14);
  assert.equal(a.chapters[0].start,0);assert.equal(a.chapters[0].end,45);
  assert.equal(a.chapters.at(-1).start,585);assert.equal(a.chapters.at(-1).end,600);
  assert.equal(a.frames.length,Math.ceil(seconds*rate/api.LIMITS.hop));
  let prev=0,lastEnd=0;
  for(const c of a.chapters){
    assert.ok(Object.isFrozen(c));assert.equal(c.firstFrame,prev);assert.equal(c.start,lastEnd);
    for(const f of a.frames.slice(c.firstFrame,c.frameEnd)){assert.ok(f.start>=c.start&&f.start<c.end);assert.ok(f.end<=a.duration);assert.ok(['silence','partial'].includes(f.status));assert.equal(f.bass.status,'unknown');assert.equal(f.chord.status,'unknown');assert.equal(f.percussion.status,'unknown');}
    prev=c.frameEnd;lastEnd=c.end;
  }
  assert.equal(prev,a.frames.length);assert.equal(seen.at(-1),1);assert.ok(Object.isFrozen(a.chapters));
  assert.throws(()=>api.readWav(silentWav(seconds*rate+1,rate)),/duration/);
});
test('MP3 ten-minute frame preflight allows bounded encoder padding but actual decoder output still capped',async()=>{
  const frames=Math.ceil(600*44100/1152),bytes=mp3Headers(Array(frames+1).fill(9));
  const meta=api.readMp3(bytes);assert.ok(meta.duration>600&&meta.duration<600.3);
  assert.throws(()=>api.readMp3(mp3Headers(Array(frames+15).fill(9))),/duration/);
  globalThis.OfflineAudioContext=class{async decodeAudioData(){return {length:600*44100+1,sampleRate:44100,numberOfChannels:2,getChannelData(){assert.fail('Must reject before accessing decoded samples');}};}};
  try{await assert.rejects(api.inspectAudio(bytes,{format:'mp3',authorized:true}),/bounds/);}finally{delete globalThis.OfflineAudioContext;}
});

test('import native decode requires permission and no-vocals attestation, checks budget and exact existing WAV shape',async()=>{
 const bytes=silentWav(8192),out={length:8192,sampleRate:16000,numberOfChannels:1,getChannelData(){return new Float32Array(8192);}};let n=0;
 globalThis.OfflineAudioContext=class{async decodeAudioData(){n++;return out;}};
 try{
  await assert.rejects(api.decodeImportedSource(bytes,{authorized:true,format:'wav'}),/Confirm/);
  await assert.rejects(api.decodeImportedSource(bytes,{authorized:true,instrumental:true,format:'wav',maxDecodedBytes:10}),/memory/);assert.equal(n,0);
  assert.equal(await api.decodeImportedSource(bytes,{authorized:true,instrumental:true,format:'wav'}),out);assert.equal(n,1);
  globalThis.OfflineAudioContext=class{async decodeAudioData(){return {...out,getChannelData(){return new Float32Array(1);}};}};
  await assert.rejects(api.decodeImportedSource(bytes,{authorized:true,instrumental:true,format:'wav'}),/channel/);
 }finally{delete globalThis.OfflineAudioContext;}
});
test('tutorial report identity is issued-only; cloned or fabricated reports do not qualify',async()=>{
 const actual=await api.inspectWav(silentWav(16000,16000),{authorized:true});
 assert.equal(api.isIssuedReport(actual),true);
 assert.equal(api.isIssuedReport({...actual}),false);
 assert.equal(api.isIssuedReport(null),false);
});
test('bounded authorized sampler one-shot path permits existing local clips without auto audio',async()=>{
 const b=silentWav(16000,16000);let calls=0;
 const data=new Float32Array(16000),out={length:16000,numberOfChannels:1,sampleRate:16000,getChannelData:()=>data};
 const old=globalThis.OfflineAudioContext;globalThis.OfflineAudioContext=class{async decodeAudioData(){calls++;return out;}};
 try{await assert.rejects(api.decodeAuthorizedOneShot(b,{format:'wav'}),/Confirm/);assert.equal(calls,0);
 assert.equal(await api.decodeAuthorizedOneShot(b,{format:'wav',authorized:true}),out);assert.equal(calls,1);
 await assert.rejects(api.decodeAuthorizedOneShot(silentWav(64000,16000),{format:'wav',authorized:true}),/3 seconds/);assert.equal(calls,1);}
 finally{if(old)globalThis.OfflineAudioContext=old;else delete globalThis.OfflineAudioContext;}
});

test('one-file MP3 uses exactly one mocked native decode and same original buffer for issued inspection',async()=>{
 let calls=0;const buffer={length:9216,sampleRate:44100,numberOfChannels:2,getChannelData(){return new Float32Array(9216)}};
 globalThis.OfflineAudioContext=class{async decodeAudioData(){calls++;return buffer;}};
 try{await assert.rejects(api.inspectAndDecode(mp3Headers(),{format:'mp3'}),/Confirm/);assert.equal(calls,0);const out=await api.inspectAndDecode(mp3Headers(),{format:'mp3',authorized:true});assert.equal(calls,1);assert.equal(out.buffer,buffer);assert.equal(api.isIssuedReport(out.report),true);assert.equal(out.report.frames[0].status,'silence');assert.equal(out.report.frames.at(-1).status,'partial');}finally{delete globalThis.OfflineAudioContext;}
});
