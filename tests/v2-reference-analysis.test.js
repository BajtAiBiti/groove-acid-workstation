"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source=fs.readFileSync(path.join(__dirname,"..","v2-reference-analysis.js"),"utf8");

function environment() {
  const forbid=()=>{throw new Error("No network, storage or audio execution in reference measurement tests");};
  const ctx=vm.createContext({
    ArrayBuffer,DataView,fetch:forbid,Audio:forbid,AudioContext:forbid,OfflineAudioContext:forbid,
    webkitAudioContext:forbid,localStorage:{getItem:forbid,setItem:forbid}
  });
  vm.runInContext(source,ctx,{filename:"v2-reference-analysis.js"});
  return ctx.GrooveAcidReferenceV2;
}

// Nonmusical numeric measurement fixture only. Bytes are never saved, exported,
// played, or used to generate a note, pattern, recording, or musical output.
function pcmFixture(seconds, sample, channels=1, rate=8000) {
  const frames=Math.round(seconds*rate), bytes=frames*channels*2;
  const buffer=new ArrayBuffer(44+bytes), v=new DataView(buffer);
  const word=(p,t)=>[...t].forEach((ch,i)=>v.setUint8(p+i,ch.charCodeAt(0)));
  word(0,"RIFF");v.setUint32(4,36+bytes,true);word(8,"WAVE");word(12,"fmt ");
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);
  v.setUint16(32,channels*2,true);v.setUint16(34,16,true);
  word(36,"data");v.setUint32(40,bytes,true);
  for(let i=0;i<frames;i++)for(let ch=0;ch<channels;ch++)v.setInt16(44+(i*channels+ch)*2,sample(i/rate,ch),true);
  return buffer;
}

// Rectangular amplitude excursions are timing calibration events, not musical
// samples. They are never played or exposed as onset times.
const calibration=(interval, width=0.04)=>(t)=>t>=0.25 && ((t-0.25)%interval)<width ? 12000 : 0;
const close=(actual,expected,tolerance=0.02)=>assert.ok(Math.abs(actual-expected)<=tolerance, String(actual));

test("reads exact scalar levels for DC calibration without output buffers",()=>{
  const api=environment(), info=api.analyzeWav(pcmFixture(2,()=>16384));
  assert.equal(info.durationSeconds,2);assert.equal(info.channels,1);assert.equal(info.sampleRate,8000);
  close(info.peakDbfs,-6.0206);close(info.rmsDbfs,-6.0206);
  close(info.levelWindowDbfs.p10,-6.0206);close(info.levelWindowDbfs.p50,-6.0206);close(info.levelWindowDbfs.p90,-6.0206);
  assert.equal(info.energyRisesPerSecond,0);assert.equal(info.pulse.status,"unknown");
  const output=JSON.parse(JSON.stringify(info));
  assert.deepEqual(Object.keys(output).sort(),["channels","durationSeconds","energyRisesPerSecond","levelWindowDbfs","peakDbfs","pulse","rmsDbfs","sampleRate"].sort());
});

test("silence is explicitly silent and pulse unknown rather than fabricated",()=>{
  const api=environment(), info=api.analyzeWav(pcmFixture(10,()=>0));
  assert.equal(info.peakDbfs,null);assert.equal(info.rmsDbfs,null);assert.equal(info.levelWindowDbfs.p50,null);
  assert.equal(info.energyRisesPerSecond,0);assert.equal(info.pulse.status,"unknown");assert.equal(info.pulse.reason,"silence");
  assert.match(api.formatSummary(info),/Pulse rate unknown/);
});

test("channel-energy calculation does not cancel antiphase channels",()=>{
  const api=environment(), info=api.analyzeWav(pcmFixture(1,(t,ch)=>ch===0?16384:-16384,2));
  assert.equal(info.channels,2);close(info.rmsDbfs,-6.0206);close(info.peakDbfs,-6.0206);
});

test("regular nonmusical measurement pulses produce candidate energy rate, not a beat claim",()=>{
  const api=environment(), info=api.analyzeWav(pcmFixture(20,calibration(0.5)));
  assert.equal(info.pulse.status,"candidate");close(info.pulse.pulsesPerMinute,120,2);
  assert.equal(info.pulse.consistency,"strong");assert.ok(info.pulse.intervalConsistencyPercent>=92);
  close(info.energyRisesPerSecond,2,0.2);
  const summary=api.formatSummary(info);
  assert.match(summary,/Candidate energy pulse rate/);assert.match(summary,/Not necessarily beat tempo/);
  assert.match(summary,/not beat count/);assert.match(summary,/not LUFS/);
  assert.equal(Object.keys(info.pulse).includes("onsets"),false);
});

test("nonintegral calibration period remains approximate rather than exact",()=>{
  const api=environment(), info=api.analyzeWav(pcmFixture(22,calibration(2/3)));
  assert.equal(info.pulse.status,"candidate");close(info.pulse.pulsesPerMinute,90,3);
  assert.ok(info.pulse.intervalConsistencyPercent>=85);
});

test("short, irregular, and out-of-range measurement events remain unknown",()=>{
  const api=environment();
  const short=api.analyzeWav(pcmFixture(4,calibration(0.5)));
  assert.equal(short.pulse.status,"unknown");assert.equal(short.pulse.reason,"short-clip");
  const frequent=api.analyzeWav(pcmFixture(12,calibration(0.2)));
  assert.equal(frequent.pulse.status,"unknown");assert.equal(frequent.pulse.reason,"outside-pulse-range");
  const events=[.3,.7,1.8,2.1,2.9,3.5,4.8,5.15,5.8,7.1,7.5,8.7,9.2,10.0,11.4,12.2,12.7,13.8];
  const irregular=api.analyzeWav(pcmFixture(15,t=>events.some(x=>t>=x&&t<x+.04)?14000:0));
  assert.equal(irregular.pulse.status,"unknown");assert.equal(irregular.pulse.reason,"irregular-rises");
});

test("rejects malformed, oversized, unsupported and overlong WAV",()=>{
  const api=environment();
  assert.throws(()=>api.analyzeWav(new ArrayBuffer(16)));
  assert.throws(()=>api.analyzeWav(new ArrayBuffer(8*1024*1024+1)),/8 MiB/);
  const bad=pcmFixture(1,()=>0);new DataView(bad).setUint32(40,0xffffffff,true);
  assert.throws(()=>api.analyzeWav(bad),/chunk length/);
  const format=pcmFixture(1,()=>0);new DataView(format).setUint16(20,3,true);
  assert.throws(()=>api.analyzeWav(format),/PCM/);
  const rate=pcmFixture(1,()=>0);new DataView(rate).setUint32(28,0,true);
  assert.throws(()=>api.analyzeWav(rate),/PCM/);
  const long=pcmFixture(181,()=>0);
  assert.throws(()=>api.analyzeWav(long),/3 minutes/);
});
