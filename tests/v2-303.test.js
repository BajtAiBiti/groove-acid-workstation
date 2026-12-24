/* No AudioContext or actual audio: every DSP operation intercepted by inert mocks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const moduleSource=fs.readFileSync('v2-303.js','utf8'),audioSource=fs.readFileSync('audio.js','utf8');
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.events={};this.attrs={};this.value='';}
 append(...nodes){for(const node of nodes)this.appendChild(node);}
 appendChild(node){this.children.push(node);node.parentNode=this;return node;}
 insertBefore(node, anchor){const i=this.children.indexOf(anchor);assert.ok(i>=0);this.children.splice(i,0,node);node.parentNode=this;}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(type,fn){this.events[type]=fn;}
}
const all=n=>[n,...n.children.flatMap(all)];
const body=new Element('body'),tab=new Element('section'),grid=new Element('div');
tab.id='tab-acid';grid.id='bassGrid';body.appendChild(tab);tab.appendChild(grid);
for(const [id,value] of [['waveType','sawtooth'],['cutoff','1100'],['res','8'],['drive','2.2']]){
 const node=new Element('input');node.id=id;node.value=value;body.appendChild(node);
}
const document={readyState:'complete',createElement:t=>new Element(t),getElementById:id=>all(body).find(n=>n.id===id)};
const window={};
const state=vm.createContext({window,document,console});
vm.runInContext(moduleSource,state);
const api=window.Groove303;assert.equal(api.specs.length,9);assert.ok(Object.isFrozen(api.defaults));assert.equal(document.getElementById('v2-303-controls').parentNode,tab);
for(const {key,min,max,step} of api.specs){const input=document.getElementById('v2-303-'+key);assert.equal(input.type,'range');assert.equal(Number(input.min),min);assert.equal(Number(input.max),max);assert.equal(Number(input.step),step);}
const env=document.getElementById('v2-303-envMod');env.value='90';env.events.input();assert.equal(api.getSettings().envMod,90);
assert.equal(document.getElementById('v2-303-envMod-value').textContent,'90%');
api.setSettings({fineCents:999,decayMs:-1,gate:Infinity,envMod:'bad'});assert.equal(api.getSettings().fineCents,50);assert.equal(api.getSettings().decayMs,35);assert.equal(api.getSettings().gate,95);assert.equal(api.getSettings().envMod,40);
document.getElementById('v2-303-reset').events.click();assert.deepEqual({...api.getSettings()},{...api.defaults});
vm.runInContext(moduleSource,state);assert.equal(all(body).filter(e=>e.id==='v2-303-controls').length,1);
class Param {
 constructor(name){this.name=name;this.calls=[];}
 record(method,value,time,constant){assert.ok(Number.isFinite(value)&&Number.isFinite(time),this.name);if(method==='exp')assert.ok(value>0);if(method==='target')assert.ok(Number.isFinite(constant)&&constant>0);this.calls.push([method,value,time,constant]);}
 setValueAtTime(v,t){this.record('set',v,t);}
 exponentialRampToValueAtTime(v,t){this.record('exp',v,t);}
 linearRampToValueAtTime(v,t){this.record('lin',v,t);}
 setTargetAtTime(v,t,c){this.record('target',v,t,c);}
}
class Node {
 constructor(kind){this.kind=kind;this.connections=[];this.frequency=new Param('frequency');this.Q=new Param('Q');this.gain=new Param('gain');}
 connect(dest){this.connections.push(dest);}
 disconnect(){this.disconnected=true;}
 start(t){this.started=t;}
 stop(t){this.stopped=t;assert.ok(t>=this.started);}
}
const nodes=[];const create=kind=>{const n=new Node(kind);nodes.push(n);return n};
const mockCtx={currentTime:1,sampleRate:44100,createOscillator:()=>create('osc'),createBiquadFilter:()=>create('filter'),createWaveShaper:()=>create('shaper'),createGain:()=>create('gain')};
const master=new Node('master'),bus=new Node('bass');
state.mockCtx=mockCtx;state.mockMaster=master;
vm.runInContext(audioSource,state);
vm.runInContext('ctx=mockCtx;masterGain=mockMaster;',state);
function note(midi=69,accent=false,slide=false,step=0.125,t=2){const n=nodes.length;state.args=[t,midi,accent,slide,step];vm.runInContext('play303(...args)',state);return nodes.slice(n)}
let [osc,filter,shaper,gain]=note();
assert.equal(osc.frequency.calls[0][1],440);assert.equal(osc.type,'sawtooth');
assert.ok(filter.frequency.calls[0][1]>filter.frequency.calls[1][1]);assert.equal(filter.frequency.calls[1][0],'target');
assert.equal(shaper.oversample,'2x');assert.equal(gain.connections[0],master);assert.equal(gain.gain.calls[1][1],.19);
assert.deepEqual(gain.gain.calls.map(c=>c[0]),['set','lin','exp','exp']);
for(let i=1;i<gain.gain.calls.length;i++)assert.ok(gain.gain.calls[i][2]>gain.gain.calls[i-1][2]);
const oldCurve=shaper.curve;let next=note();assert.equal(next[2].curve,oldCurve);
api.setSettings({tuneSemitones:12,fineCents:0,envMod:95,decayMs:600,accent:100,slideMs:40,gate:110,attackMs:10,releaseMs:30});
window.GrooveMixer={input(name){assert.equal(name,'bass');return bus}};
[osc,filter,shaper,gain]=note(69,true,true);
assert.equal(osc.frequency.calls[0][1],440);assert.equal(osc.frequency.calls[1][1],880);assert.ok(Math.abs(osc.frequency.calls[1][2]-2.04)<1e-10);
assert.ok(filter.frequency.calls[1][3]>.14);assert.ok(filter.Q.calls[0][1]>8);assert.ok(gain.gain.calls[1][1]>.19);
assert.equal(gain.connections[0],bus);assert.ok(osc.stopped>2.14);osc.onended();assert.ok([osc,filter,shaper,gain].every(n=>n.disconnected));
window.GrooveMixer={input(){throw Error('not initialized')}};api.setSettings({envMod:0,accent:0,tuneSemitones:0,fineCents:0,gate:25});
[osc,filter,shaper,gain]=note(69,true,false);assert.equal(filter.frequency.calls[0][1],1100);assert.equal(filter.frequency.calls[1][1],1100);assert.equal(gain.connections[0],master);assert.ok(osc.stopped<2.05);
api.setSettings({tuneSemitones:12,fineCents:50,envMod:100,accent:100});mockCtx.sampleRate=8000;
[osc,filter]=note(127,true,true);assert.ok(osc.frequency.calls.every(c=>c[1]<=3600));assert.ok(filter.frequency.calls.every(c=>c[1]<=3600));
assert.equal(note(Infinity).length,0);assert.equal(note(128).length,0);assert.equal(note(69,false,false,.125,NaN).length,0);
for(let i=0;i<26;i++){document.getElementById('drive').value=String(1+i*.2);note();}
assert.ok(vm.runInContext('bassDriveCurves.size<=16',state));
delete window.Groove303;delete window.GrooveMixer;[osc,filter,shaper,gain]=note();assert.equal(gain.connections[0],master);assert.equal(osc.frequency.calls[0][1],440);
console.log('PASS 9 controls/defaults/reset/ranges, tune/accent/env/decay/gate/slide/attack-release, bounded frequency, mixer route/fallback, drive cache, no module fallback, no AudioContext or audio output');
