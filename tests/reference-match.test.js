'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const inspect=require('../v2-file-inspection.js'),match=require('../reference-match.js');
function silence(n=16000,rate=16000){
 const b=new ArrayBuffer(44+n*2),d=new DataView(b);const s=(p,v)=>[...v].forEach((x,i)=>d.setUint8(p+i,x.charCodeAt(0)));
 s(0,'RIFF');d.setUint32(4,b.byteLength-8,true);s(8,'WAVE');s(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,'data');d.setUint32(40,n*2,true);return b;
}
test('genuine immutable silence measurements and coverage, unequal lengths, no inferred candidate or correction',async()=>{
 const r=await inspect.inspectWav(silence(32000),{authorized:true});
 const c=await inspect.inspectWav(silence(16000),{authorized:true});
 assert.equal(r.frames[0].measurement.rms,0);assert.equal(r.frames[0].measurement.peak,0);assert.equal(r.frames[0].measurement.bands,null);assert.ok(Object.isFrozen(r.frames[0].measurement));
 assert.equal(r.frames.at(-1).measurement,null);assert.equal(inspect.isIssuedReport({...r}),false);
 assert.throws(()=>match.compare(r,c),/authorization/i);
 assert.throws(()=>match.compare({...r},c,{authorized:true}),/original issued/);
 const m=match.compare(r,c,{authorized:true,sameMaterial:true});
 assert.equal(m.coverage.overlapSeconds,1);assert.equal(m.coverage.referenceUncoveredSeconds,1);assert.equal(m.coverage.comparisonUncoveredSeconds,0);
 assert.equal(m.alignment.status,'unknown');assert.equal(m.level.status,'unknown');assert.equal(m.bands.status,'unknown');
 assert.equal(m.labels.bass.paired,0);assert.ok(m.coverage.unpaired>0);assert.ok(Object.isFrozen(m.coverage));
 assert.equal(match.corrections(m,{master:{volume:.75,low:0,mid:0,high:0}}).status,'unknown');
 assert.throws(()=>match.corrections({...m},{}),/original issued/);
 const p=match.exportProject(m);assert.equal(p.reference.observations.length,0);assert.equal(p.reference.coverage.length,r.frames.length);assert.equal(p.reference.coverage.at(-1).status,'partial');assert.ok(Object.isFrozen(p.reference.coverage));
 assert.equal(JSON.parse(JSON.stringify(p)).format,'groove-reference-project-v1');
 assert.throws(()=>match.buildAnalysisProject(r),/authorization/i);assert.throws(()=>match.exportProject({...m}),/original issued/);
});
test('single analyzer reservation prevents overlap and releases after cancellation',async()=>{
 const c=new AbortController(),p=inspect.inspectWav(silence(16000),{authorized:true,signal:c.signal,onProgress:()=>c.abort()});
 await assert.rejects(inspect.inspectWav(silence(),{authorized:true}),/another local/i);
 await assert.rejects(inspect.decodeImportedSource(silence(),{format:'wav',authorized:true,instrumental:true}),/another local/i);
 await assert.rejects(p,{name:'AbortError'});
 const r=await inspect.inspectWav(silence(),{authorized:true});assert.ok(inspect.isIssuedReport(r));
});
// Private pure numerical routines are tested through an isolated source fixture only.
// No musical sample or candidate report is fabricated for the public entry point.
const sandbox={module:{exports:{}},require:()=>inspect};
vm.runInNewContext(fs.readFileSync(__dirname+'/../reference-match.js','utf8').replace('return Object.freeze({compare,corrections,exportProject,buildAnalysisProject});','return Object.freeze({estimateOffset,pairMetrics,correctionPlan});'),sandbox);
const privateApi=sandbox.module.exports;
function numericEnvelope(offset=0){
 const dt=.2,count=200,frames=[];
 let v=19;
 for(let i=0;i<count;i++){v=(v*73+41)%997;frames.push({start:i*dt,end:(i+1)*dt,status:'observed',measurement:{rms:.01+.001*v,peak:.5,bands:[.2,.6,.2]}});}
 if(offset){const old=frames.map(x=>x.measurement);for(let i=0;i<count;i++)frames[i].measurement=i>=offset?old[i-offset]:{rms:.03,peak:.5,bands:[.2,.6,.2]};}
 return {duration:40,hopSeconds:dt,frames};
}
test('offset candidate uses distinctive inert envelope changes only; flat and unconfirmed are unknown',()=>{
 const r=numericEnvelope(),c=numericEnvelope(3),x=privateApi.estimateOffset(r,c,true);
 assert.equal(x.status,'candidate');assert.ok(Math.abs(x.offsetSeconds-.6)<1e-8);
 assert.equal(privateApi.estimateOffset(r,c,false).status,'unknown');
 for(const f of r.frames)f.measurement={rms:.1,peak:.2,bands:[.2,.6,.2]};
 assert.equal(privateApi.estimateOffset(r,r,true).status,'unknown');
});
test('measurement direction and correction bounds using inert numeric metadata, never public fabricated match',()=>{
 const r=numericEnvelope(),c=numericEnvelope();for(const f of c.frames)f.measurement={...f.measurement,rms:f.measurement.rms/2,bands:[.1,.7,.2],peak:.4};
 const m=privateApi.pairMetrics(r,c,0);assert.equal(m.level.status,'measured');assert.ok(Math.abs(m.level.deltaDb-6.0206)<.001);assert.ok(m.bands.lowDb>0);
 const result={sameMaterial:true,alignment:{status:'candidate'},coverage:{...m.coverage,overlapSeconds:40},reference:{duration:40},comparison:{duration:40},level:m.level,bands:m.bands};
 const snap={master:{volume:.5,low:0,mid:0,high:0}},before=JSON.stringify(snap),p=privateApi.correctionPlan(result,snap);
 assert.equal(p.status,'candidate');assert.ok(p.master.volume<=.5*10**(3/20));assert.ok(p.master.low<=2);assert.ok(Math.abs(p.master.high)<=2);assert.equal(JSON.stringify(snap),before);
 assert.equal(privateApi.correctionPlan({...result,sameMaterial:false},snap).status,'unknown');
 assert.equal(privateApi.correctionPlan({...result,level:{...m.level,comparisonPeak:4}},{master:{volume:1,low:12,mid:12,high:12}}).status,'unknown');
});

test('partial tail stays unknown but whole-source peak includes its existing samples',async()=>{
 const b=silence(8193),v=new DataView(b);v.setInt16(b.byteLength-2,30000,true);
 const r=await inspect.inspectWav(b,{authorized:true});
 assert.equal(r.sourcePeak,30000/32768);assert.equal(r.frames.at(-1).status,'partial');assert.equal(r.frames.at(-1).measurement,null);assert.equal(r.frames.at(-1).bass.status,'unknown');
});
