const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
function setup(){
 const env={GrooveAcidTranscription:{preflightWavFile:async()=>{throw Error('Unsupported header');}},DataView,Uint8Array};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../v5-vorbis.js'),'utf8'),env);
 return env.V5Codec;
}
// Metadata-only fixture, no sample payload and no decoding.
function header(frames=44100){
 const b=Buffer.alloc(80);
 b.write('OggS');b[5]=6;b.writeBigUInt64LE(BigInt(frames),6);b[26]=1;b[27]=52;
 b[28]=1;b.write('vorbis',29);b[39]=2;b.writeUInt32LE(44100,40);b[56]=0xb8;
 return new Blob([b]);
}
const yes={authorized:true,oneShot:true};
test('Vorbis probe refuses unauthorised or oversized input without opening slices',async()=>{
 const api=setup();let reads=0;
 const f={size:67,slice(){reads++;throw Error('unexpected read')}};
 await assert.rejects(api.inspect(f,{authorized:false,oneShot:true}),/Unsupported/);
 await assert.rejects(api.inspect({...f,size:2097153},yes),/Unsupported/);
 assert.equal(reads,0);
});
test('Vorbis header exposes scalar duration and channel count without decoding',async()=>{
 const r=await setup().inspect(header(),yes);
 assert.equal(r.channels,2);assert.equal(r.duration,1);assert.equal(r.rate,44100);
});
test('Vorbis header refuses unknown or excessive duration',async()=>{
 for(const frames of [0,132301])await assert.rejects(setup().inspect(header(frames),yes),/three-second/);
});
test('Cancelled local decoding cannot create a playable source',async()=>{
 const a=setup(),file=header();await a.inspect(file,yes);
 await assert.rejects(a.prepare(file,AbortSignal.abort()),{name:'AbortError'});
});
