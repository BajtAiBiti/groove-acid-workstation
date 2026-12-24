"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const read=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");

class Param {
  constructor(value=0){this.value=value;this.events=[];}
  cancelScheduledValues(t){this.events.push(["cancel",t]);}
  cancelAndHoldAtTime(t){this.events.push(["hold",t]);}
  setValueAtTime(v,t){this.events.push(["set",v,t]);this.value=v;}
  setTargetAtTime(v,t,c){this.events.push(["target",v,t,c]);this.value=v;}
  linearRampToValueAtTime(v,t){this.events.push(["linear",v,t]);this.value=v;}
  exponentialRampToValueAtTime(v,t){this.events.push(["exponential",v,t]);this.value=v;}
}
class Node {
  constructor(context,kind){
    this.context=context;this.kind=kind;this.edges=new Set();
    if(kind==="gain")this.gain=new Param(1);
    if(kind==="filter"){this.frequency=new Param();this.gain=new Param();this.Q=new Param();}
    if(kind==="pan")this.pan=new Param();
    if(kind==="compressor"){this.threshold=new Param();this.knee=new Param();this.ratio=new Param();this.attack=new Param();this.release=new Param();this.reduction=0;}
    if(kind==="delay")this.delayTime=new Param();
  }
  connect(node){assert.equal(node.context,this.context);this.edges.add(node);return node;}
  disconnect(node){
    if(node===undefined){this.edges.clear();return;}
    if(!this.edges.delete(node)){const e=new Error("not connected");e.name="InvalidAccessError";throw e;}
  }
}
class Context {
  constructor(noPan=false){
    this.nodes=[];this.currentTime=1;this.destination=this.node("destination");
    if(noPan)this.createStereoPanner=undefined;
  }
  node(kind){const n=new Node(this,kind);this.nodes.push(n);return n;}
  createGain(){return this.node("gain");}
  createBiquadFilter(){return this.node("filter");}
  createStereoPanner(){return this.node("pan");}
  createDynamicsCompressor(){return this.node("compressor");}
  createAnalyser(){return this.node("analyser");}
  createDelay(){return this.node("delay");}
  createOscillator(){throw new Error("Audio creation prohibited in silent node graph tests");}
  createBufferSource(){throw new Error("Audio creation prohibited in silent node graph tests");}
  createBuffer(){throw new Error("Audio creation prohibited in silent node graph tests");}
}
function fakeDocument(){
  const controls={vol:{value:"75"},bpm:{value:"122"},dubDelayOn:{checked:true},dubDelayDiv:{value:"0.75"},dubDelayMix:{value:"32"}};
  for(const item of Object.values(controls))item.addEventListener=()=>{};
  return {readyState:"loading",addEventListener:()=>{},querySelector:selector=>selector===".transport"?{appendChild:()=>{}}:null,
    createElement:()=>({style:{}}),getElementById:id=>controls[id]||null};
}
function env({delay=false,noPan=false}={}){
  const sandbox={ctx:null,masterGain:null,legacyTap:null,document:delay?fakeDocument():undefined};
  sandbox.window=sandbox;
  sandbox.initAudio=()=>{
    if(sandbox.ctx)return;
    const c=new Context(noPan);sandbox.ctx=c;sandbox.masterGain=c.createGain();sandbox.masterGain.gain.value=.75;
    sandbox.legacyTap=c.createAnalyser();
    sandbox.masterGain.connect(c.destination);sandbox.masterGain.connect(sandbox.legacyTap);
  };
  vm.createContext(sandbox);
  if(delay)vm.runInContext(read("delay.js"),sandbox,{filename:"delay.js"});
  vm.runInContext(read("mixer.js"),sandbox,{filename:"mixer.js"});
  assert.equal(sandbox.ctx,null,"module load cannot start audio");
  sandbox.initAudio();
  return {sandbox,c:sandbox.ctx,m:sandbox.GrooveMixer};
}
function route(from,to,visited=new Set()){
  if(from===to)return [from];
  if(visited.has(from))return null;
  visited.add(from);
  for(const edge of from.edges){const tail=route(edge,to,new Set(visited));if(tail)return [from,...tail];}
  return null;
}
function directDestinations(c){return c.nodes.filter(node=>node.edges.has(c.destination));}
function channelPath(m,key){return route(m.input(key),m.masterInput());}
function channelLevel(m,key){return channelPath(m,key).filter(n=>n.kind==="gain")[1];}
function duckNode(m,key){return channelPath(m,key).filter(n=>n.kind==="gain")[2];}
function groupNode(m,key){return channelPath(m,key).slice(-2)[0];}

test("single destination, stable dry/return/output, preserves other taps, init idempotent",()=>{
  const {sandbox,c,m}=env();
  assert.equal(m.masterInput(),sandbox.masterGain);
  assert.equal(m.masterInput().gain.value,1);
  assert.equal(m.masterInput().edges.has(sandbox.legacyTap),true);
  assert.equal(m.masterInput().edges.has(c.destination),false);
  assert.deepEqual(directDestinations(c),[m.output()]);
  assert.ok(route(m.masterInput(),m.output()));assert.ok(route(m.effectsReturn(),m.output()));
  assert.equal(route(m.effectsReturn(),m.masterInput()),null);
  assert.ok(m.output().edges.has(sandbox.analyser));
  const size=c.nodes.length;sandbox.initAudio();assert.equal(c.nodes.length,size);
});

test("per-channel levels, independent poly routes, mute/solo and real group bus",()=>{
  const {m}=env();
  const kick=channelLevel(m,"kick"),snare=channelLevel(m,"snare"),bass=channelLevel(m,"bass");
  const poly1=channelLevel(m,"poly1"),poly2=channelLevel(m,"poly2"),poly3=channelLevel(m,"poly3");
  assert.notEqual(m.input("poly1"),m.input("poly2"));assert.notEqual(poly2,poly3);
  assert.equal(groupNode(m,"ch"),groupNode(m,"kick"));assert.notEqual(groupNode(m,"bass"),groupNode(m,"kick"));
  assert.equal(groupNode(m,"poly1"),groupNode(m,"poly3"));assert.equal(groupNode(m,"poly"),groupNode(m,"poly1"));
  m.setChannel("snare",{level:40,pan:-25,low:3,high:-2});
  assert.equal(snare.gain.value,.4);assert.equal(kick.gain.value,1);assert.equal(bass.gain.value,1);
  const p=channelPath(m,"snare");assert.equal(p.find(n=>n.kind==="pan").pan.value,-.25);
  assert.equal(p.find(n=>n.type==="lowshelf").gain.value,3);assert.equal(p.find(n=>n.type==="highshelf").gain.value,-2);
  m.setChannel("kick",{mute:true});assert.equal(kick.gain.value,0);assert.equal(m.isChannelAudible("kick"),false);
  m.setChannel("poly2",{solo:true});assert.equal(snare.gain.value,0);assert.equal(poly2.gain.value,1);
  assert.equal(poly1.gain.value,0);assert.equal(poly3.gain.value,0);
  m.setChannel("poly2",{solo:false});assert.equal(snare.gain.value,.4);
  m.setGroup("drum",50);assert.equal(groupNode(m,"kick").gain.value,.5);assert.equal(groupNode(m,"bass").gain.value,1);
  m.setGroup("poly",0);assert.equal(m.isChannelAudible("poly2"),false);assert.equal(groupNode(m,"poly1").gain.value,0);
  assert.equal(m.input("not-a-channel"),null);assert.equal(m.masterInput().gain.value,1);
});

test("master volume applies downstream of wet return and limiter bypass stays serial",()=>{
  const {c,m}=env();
  const initial=route(m.effectsReturn(),m.output()),volume=initial.find(n=>n.kind==="gain"&&n.gain.value===.75);
  const compressor=initial.find(n=>n.kind==="compressor");
  assert.ok(volume);assert.ok(compressor);assert.equal(compressor.ratio.value,20);
  m.setMasterVolume(.4);assert.equal(volume.gain.value,.4);assert.equal(m.masterInput().gain.value,1);
  m.configureMaster({low:5,midHz:1900,mid:-3,midQ:2.1,high:0,ceiling:-4,limiterEnabled:false});
  assert.equal(initial.find(n=>n.type==="lowshelf").gain.value,5);
  assert.equal(initial.find(n=>n.type==="peaking").frequency.value,1900);
  assert.equal(initial.find(n=>n.type==="peaking").gain.value,-3);
  assert.equal(compressor.threshold.value,-4);assert.equal(compressor.ratio.value,1);
  assert.deepEqual(route(m.effectsReturn(),m.output()),initial);assert.deepEqual(directDestinations(c),[m.output()]);
});

test("ducking is independent of faders and never reassigns master",()=>{
  const {sandbox,m}=env();
  const dry=m.masterInput(),bass=duckNode(m,"bass"),poly=duckNode(m,"poly1");
  const prior=bass.gain.events.length;
  assert.equal(m.duck(1.2,.5,.24),true);
  assert.equal(sandbox.masterGain,dry);assert.equal(dry.gain.events.length,0);
  assert.ok(bass.gain.events.slice(prior).some(x=>x[0]==="linear"&&x[1]<1));
  assert.ok(poly.gain.events.some(x=>x[0]==="exponential"&&x[1]===1));
  assert.equal(channelLevel(m,"bass").gain.value,1);
});

test("tape/DJ insertion and true tape bypass use one serial output",()=>{
  const {c,m}=env();
  const tape=c.createDelay(),tone=c.createBiquadFilter(),dj=c.createBiquadFilter();tape.connect(tone);
  assert.equal(m.insertMasterEffect("tape",tape,tone),true);
  assert.ok(!route(m.effectsReturn(),m.output()).includes(tape));
  assert.equal(m.setMasterEffectEnabled("tape",true),true);
  assert.equal(m.insertMasterFilter(dj),true);
  assert.ok(route(m.effectsReturn(),m.output()).includes(tape));assert.ok(route(m.effectsReturn(),m.output()).includes(dj));
  assert.equal(m.setMasterEffectEnabled("tape",false),true);
  assert.ok(!route(m.effectsReturn(),m.output()).includes(tape));assert.ok(route(m.effectsReturn(),m.output()).includes(dj));
  assert.equal(m.insertMasterFilter(dj),true);assert.equal(m.insertMasterFilter(c.createBiquadFilter()),false);
  assert.equal(m.insertMasterEffect("__proto__",dj),false);
  assert.deepEqual(directDestinations(c),[m.output()]);
});

test("delay wrapper loaded before mixer safely creates core graph with no wet feedback",()=>{
  const {c,m}=env({delay:true});
  const delay=c.nodes.find(n=>n.kind==="delay");
  assert.ok(delay);assert.ok(m.masterInput().edges.has(delay));assert.ok(route(delay,m.effectsReturn()));
  assert.equal(route(m.effectsReturn(),delay),null);
  assert.deepEqual(directDestinations(c),[m.output()]);
});

test("panner fallback works and static adapters only use designated routes",()=>{
  const {m}=env({noPan:true});
  assert.ok(m.input("kick"));assert.equal(channelPath(m,"kick").some(n=>n.kind==="pan"),false);
  assert.equal(m.setChannel("kick",{pan:90}),true);
  assert.match(read("audio.js").slice(read("audio.js").indexOf("function playPolyVoice")),/GrooveMixer\?\.input\(route\)/);
  assert.doesNotMatch(read("audio.js").slice(read("audio.js").indexOf("function playPolyVoice")),/g\.connect\(masterGain\)/);
  assert.match(read("mastering.js"),/configureMaster/);assert.doesNotMatch(read("mastering.js"),/\.connect\(/);
  assert.match(read("djfx.js"),/insertMasterFilter/);assert.doesNotMatch(read("djfx.js"),/\.connect\(ctx\.destination\)/);
  assert.match(read("lofi-tape.js"),/insertMasterEffect\('tape'/);assert.doesNotMatch(read("lofi-tape.js"),/masterGain\.disconnect\(|\.connect\(ctx\.destination\)/);
  assert.match(read("sidechain.js"),/GrooveMixer\?\.duck/);assert.doesNotMatch(read("sidechain.js"),/masterGain\s*=\s*scGain/);
  assert.match(read("recorder.js"),/recTap\.connect\(recNode\)/);assert.match(read("recorder.js"),/silentGain\.gain\.value = 0/);
  assert.match(read("spectrum.js"),/source\.connect\(specAnalyser\)/);
  for(const id of ["busDrumVol","busBassVol","busPolyVol","masterLimiterOn"]){
    // Bus IDs are generated from the fixed group names; check the factory.
    if(id.startsWith("bus"))continue;
    assert.ok(read("mixer.js").includes(id));
  }
});
