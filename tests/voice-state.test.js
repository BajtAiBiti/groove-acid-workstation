'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../voice-state.js','utf8');
test('common snapshot A-B-A voice and pattern recall, rejects malformed before mutation',()=>{
 const make=(v='')=>({value:String(v),checked:false,classList:{toggle(){}}});
 const elements=Object.fromEntries(Object.entries({bpm:122,swing:54,waveType:'sawtooth',cutoff:1100,res:8,drive:2.2,hatGhostVel:40,kickAccVel:95,hatChoke:'',abacArrange:'',vol:75,chordProg:'dubMinor',chordVoice:'dubStab',chordCut:1100,chordDec:.34,chordVol:80}).map(([k,v])=>[k,make(v)]));
 let vel=Array.from({length:5},()=>Array(16).fill(null)),voices=Array.from({length:5},()=>({tune:0,decay:1})),models=Array(5).fill('909');
 const acid={tuneSemitones:0,fineCents:0,envMod:40,decayMs:160,accent:65,slideMs:90,gate:95,attackMs:3,releaseMs:24};
 const ch=Object.fromEntries(['kick','snare','ch','oh','perc','bass','poly1','poly2','poly3','poly'].map(k=>[k,{level:100,pan:0,low:0,high:0,mute:false,solo:false}]));const groups={drum:100,bass:100,poly:100},master={volume:.75,low:1.5,midHz:1100,mid:0,midQ:1.4,high:1,ceiling:-1,limiterEnabled:true};
 const copy=o=>JSON.parse(JSON.stringify(o));let restarts=0,rendered=0,cleared=0,privateDrumLoaded=true;
 const env={document:{getElementById:id=>elements[id]||null},laneState:Array.from({length:5},()=>({steps:Array(16).fill(0),mute:false,solo:false})),bassSteps:Array(16).fill(0),bassAcc:Array(16).fill(0),bassSld:Array(16).fill(0),bassMute:false,bassSolo:false,POLY_LANES:Array.from({length:3},()=>({len:3,sound:'pluck',steps:Array(3).fill(0),scale:[60],mute:false,solo:false})),
 GrooveDrumControls:{snapshot:()=>copy(vel),restore:v=>{vel=copy(v)},getVoice:i=>({...voices[i]}),setVoice:(i,tune,decay)=>{voices[i]={tune,decay};return true;},refresh(){}},
 GrooveDrumLibrary:{snapshot:()=>({models:[...models],voices:copy(voices)}),modelsForVoice:i=>['909','808','local-sample',...(i===4?['perc-rim-click']:[])].map(id=>({id})),restore:s=>{models=[...s.models];voices=copy(s.voices);privateDrumLoaded=false;return true;}},
 GroovePolySamples:{clearAll:()=>{cleared++}},
 Groove303:{getSettings:()=>({...acid}),setSettings:s=>Object.assign(acid,s)},GrooveMixer:{snapshot:()=>copy({channels:ch,groups,master}),setChannel:(k,p)=>Object.assign(ch[k],p),setGroup:(k,v)=>{groups[k]=v},configureMaster:p=>Object.assign(master,p),setMasterVolume:v=>{master.volume=v}},restartLoop(){restarts++},renderDrums(){rendered++},renderBass(){},renderPolyLanes(){},renderMeters(){}};
 vm.runInNewContext(source,env);const api=env.GrooveVoiceState;
 voices[0]={tune:7,decay:1.5};models[0]='808';vel[0][0]=.4;acid.envMod=70;ch.kick.level=80;env.laneState[0].steps[0]=1;env.POLY_LANES[0].sound='local-sample';
 const A=api.capture({global:false});assert.equal(A.global,null);assert.equal(api.validatePortable(A),true);
 for(const field of ['drumLibrary','drumEdit','acid','mixer','chord']){const partial=copy(A);partial[field]=null;assert.equal(api.validate(partial),true);assert.equal(api.validatePortable(partial),false);}assert.equal(privateDrumLoaded,true);
 voices[0]={tune:-5,decay:.5};models[0]='909';vel[0][0]=.9;acid.envMod=30;ch.kick.level=110;env.laneState[0].steps[0]=0;env.POLY_LANES[0].sound='fm';
 const B=api.capture({global:false});assert.equal(api.apply(A),true);assert.equal(privateDrumLoaded,false);assert.equal(voices[0].tune,7);assert.equal(models[0],'808');assert.equal(vel[0][0],.4);assert.equal(acid.envMod,70);assert.equal(ch.kick.level,80);assert.equal(env.laneState[0].steps[0],1);assert.equal(env.POLY_LANES[0].sound,'local-sample');assert.equal(cleared,1);
 assert.equal(api.apply(B),true);assert.equal(voices[0].tune,-5);assert.equal(api.apply(A),true);assert.equal(voices[0].tune,7);assert.equal(restarts,0);
 const bad=copy(A);bad.mixer.channels.kick.level=999;const before=rendered;assert.equal(api.apply(bad),false);assert.equal(rendered,before);assert.equal(ch.kick.level,80);assert.equal(cleared,3);
 const wrong=copy(A);wrong.drumLibrary.models[0]='perc-rim-click';assert.equal(api.apply(wrong),false);assert.equal(cleared,3);
 const stored=api.capture();elements.bpm.value='140';assert.equal(api.apply(stored,{skipTempo:true}),true);assert.equal(elements.bpm.value,'140');assert.equal(restarts,0);
});
