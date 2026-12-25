'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
// Pure scalar schedule and route mock tests, no audio context or actual sound.
function mockTick(section,{step=0,audible=true,mixerAudible=true,velocity=1,voice,abac=true}={}){
 const calls=[],controls={abacArrange:{checked:abac},bpm:{value:120},swing:{value:75},scDepth:{value:45},scDepthVal:{},scRelease:{value:'.24'}};
 const c={step,ctx:{currentTime:1},laneState:Array.from({length:5},(_,i)=>({steps:Array(16).fill(i===0?1:0)})),POLY_LANES:[],getAbacSection:()=>section,isDrumAudible:()=>audible,getStepVelNorm:()=>velocity,getEffectiveBassNote:()=>0,anyTrackSolo:()=>false,playKick:(...v)=>calls.push(['kick',...v]),playNoise(){},chokeOpenHat(){},renderPlayhead(){},renderAbac(){},$:id=>controls[id],GrooveMixer:{isChannelAudible:id=>{assert.equal(id,'kick');return mixerAudible;},duck:(...v)=>calls.push(['duck',...v])},GrooveDrumLibrary:{getVoice:id=>{assert.equal(id,0);return voice;}},document:{readyState:'complete',getElementById:id=>controls[id]||null,querySelector:()=>({appendChild(){}}),createElement:()=>({style:{}})}};c.window=c;vm.createContext(c);
 const source=read('app.js'),fn=name=>source.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0];vm.runInContext(['isAbacEnabled','getEffectiveDrumStep','tick'].map(fn).join('\n'),c);const original=c.tick;
 vm.runInContext(read('sidechain.js'),c);assert.equal(c.tick,original,'sidechain must not wrap or independently re-derive scheduler state');c.tick();return calls;
}
test('kick sidechain uses snapshotted effective ABAC step and exact swing time once',()=>{
 assert.deepEqual(mockTick('C'),[]);assert.deepEqual(mockTick('D',{step:12}),[]);assert.deepEqual(mockTick('A',{step:1}),[['duck',1.02,.45,.24],['kick',1.02,1]]);assert.deepEqual(mockTick('C',{abac:false}),[['duck',1,.45,.24],['kick',1,1]]);
});
test('sidechain excludes muted/zero velocity or unavailable local kick without changing existing scheduling',()=>{
 assert.deepEqual(mockTick('A',{audible:false}),[]);assert.deepEqual(mockTick('A',{mixerAudible:false}),[['kick',1,1]]);assert.deepEqual(mockTick('A',{velocity:0}),[['kick',1,0]]);assert.deepEqual(mockTick('A',{voice:{modelId:'local-sample',sampleLoaded:false}}),[['kick',1,1]]);assert.deepEqual(mockTick('A',{voice:{modelId:'local-sample',sampleLoaded:true}}),[['duck',1,.45,.24],['kick',1,1]]);
});
test('existing chord destination connects once to actual generic poly/other route, with original fallback',()=>{
 const statement=read('chords.js').match(/g\.connect\(window\.GrooveMixer\?\.input\('poly'\) \|\| masterGain\);/)[0],master={},routed={},calls=[],c={g:{connect:x=>calls.push(x)},masterGain:master,GrooveMixer:{input:id=>{assert.equal(id,'poly');return routed;}}};c.window=c;vm.createContext(c);vm.runInContext(statement,c);assert.equal(calls.length,1);assert.equal(calls[0],routed);c.GrooveMixer=undefined;vm.runInContext(statement,c);assert.equal(calls[1],master);assert.match(read('mixer.js'),/poly:\{label:"Poly \/ other",title:"PolyOther",group:"poly"\}/);
});
test('macro captures and sends input to the existing native dub-delay mix, including presets',()=>{
 const calls=[],controls={macroCrossfader:{},macroMorphVal:{},snapSceneA:{},snapSceneB:{},morphRavePreset:{},dubDelayMix:{value:32,step:1,dispatchEvent:e=>calls.push(e.type)}},c={document:{readyState:'complete',getElementById:id=>controls[id]||null,querySelector:()=>({appendChild(){}}),createElement:()=>({style:{}})},Event:class{constructor(type){this.type=type;}},setTimeout(){}};c.window=c;vm.createContext(c);vm.runInContext(read('morpher.js'),c);controls.macroCrossfader.oninput({target:{value:100}});assert.equal(controls.dubDelayMix.value,55);controls.morphRavePreset.onclick();assert.equal(controls.dubDelayMix.value,15);controls.macroCrossfader.oninput({target:{value:100}});assert.equal(controls.dubDelayMix.value,62);assert.deepEqual(calls,['input','input','input']);assert.match(read('delay.js'),/id="dubDelayMix"/);assert.doesNotMatch(read('morpher.js'),/\bdelayMix\b/);
});
