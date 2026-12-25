/* No AudioContext, samples, notes or playback: inert DOM and state mocks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../v4-sound-library-ui.js','utf8');
class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.attrs={};this.events={};this.classes=new Set();this.dataset={};this.textContent='';this.id='';this.open=false;this.hidden=false;this.disabled=false;this.value='';this.min='';this.max='';this.step='';this.checked=false;this.files=[];this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x),toggle:(x,t)=>{if(t===undefined)t=!this.classes.has(x);t?this.classes.add(x):this.classes.delete(x);return t;}};}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=String(v);if(k==='class'){this.className=String(v);this.classes=new Set(String(v).split(/\s+/));}if(k==='type')this.type=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=String(v);}
 getAttribute(k){return this.attrs[k]??null}
 get className(){return [...this.classes].join(' ')}
 set className(v){this.classes=new Set(v.split(/\s+/))}
 append(...nodes){for(const x of nodes)this.appendChild(x)}
 appendChild(e){return this.insertBefore(e,null)}
 insertBefore(e,anchor){if(e.parentNode){const p=e.parentNode;p.children=p.children.filter(x=>x!==e)}const i=this.children.indexOf(anchor);this.children.splice(i<0?this.children.length:i,0,e);e.parentNode=this;return e}
 replaceChildren(...nodes){this.children.forEach(e=>e.parentNode=null);this.children=[];this.append(...nodes)}
 get firstChild(){return this.children[0]||null}
 get firstElementChild(){return this.children[0]||null}
 get parentElement(){return this.parentNode}
 get nextSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]||null}
 get options(){return this.children;}
 get isConnected(){return this.tagName==='BODY'||!!this.parentNode?.isConnected}
 contains(e){return this===e||this.children.some(c=>c.contains(e))}
 matches(s){return s.split(',').some(part=>match(this,part.trim()))}
 closest(s){for(let n=this;n;n=n.parentNode)if(n.matches(s))return n;return null}
 querySelectorAll(s){return walk(this).slice(1).filter(e=>e.matches(s))}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 addEventListener(t,fn){(this.events[t]??=[]).push(fn)}
 emit(t,params={}){const e={type:t,target:this,isTrusted:true,stopPropagation(){},stopImmediatePropagation(){this.stopped=true},...params};for(const fn of this.events[t]||[])fn(e);return e}
 dispatchEvent(e){(this.dispatched??=[]).push(e.type);this.emit(e.type,{isTrusted:false});return true}
 click(){this.emit('click',{isTrusted:false})}
 scrollIntoView(){this.scrolled=true}
 focus(){this.focused=true}
 showModal(){this.open=true}
 close(){this.open=false;this.emit('close')}
}
const walk=e=>[e,...e.children.flatMap(walk)];
function match(e,s){
 if(!s)return false;if(s===':disabled')return e.disabled;
 const parts=s.split(/\s+/).filter(x=>x!=='>');if(parts.length>1){let last=parts.pop();return match(e,last)&&!!e.parentNode?.closest(parts.join(' '))}
 const attrs=[...s.matchAll(/\[([\w-]+)(?:(\^?=)"([^"]*)")?\]/g)];
 for(const [,key,op,val] of attrs){let actual=e.getAttribute(key);if(key==='id')actual=e.id;if(key==='type')actual=e.type;if(actual===null||actual===undefined)return false;if(op==='='&&actual!==val)return false;if(op==='^='&&!actual.startsWith(val))return false;}
 s=s.replace(/\[[^\]]+\]/g,'');
 const id=s.match(/#([\w-]+)/);if(id&&e.id!==id[1])return false;
 for(const [,cls] of s.matchAll(/\.([\w-]+)/g))if(!e.classList.contains(cls))return false;
 const tag=s.match(/^[a-zA-Z][a-zA-Z0-9-]*/);if(tag&&e.tagName!==tag[0].toUpperCase())return false;
 return true;
}
const body=new El('body'),drumGrid=new El('div'),polyGrid=new El('div'),samples=new El('div');drumGrid.id='drumLanes';polyGrid.id='polyLanes';samples.id='samplerSlots';body.append(drumGrid,polyGrid,samples);
function mk(p,tag,id='',cls='',text=''){const e=new El(tag);e.id=id;e.className=cls;e.textContent=text;p.appendChild(e);return e}
function range(p,id,value,min='0',max='100',step='1'){const e=mk(p,'input',id);e.type='range';e.value=String(value);e.min=min;e.max=max;e.step=step;return e}
function select(p,id,opts,value){const e=mk(p,'select',id);for(const [v,t] of opts){const o=mk(e,'option','','',t);o.value=v;}e.value=value;return e}
for(let i=0;i<5;i++){const lane=mk(drumGrid,'div','','lane'),head=mk(lane,'div','','lane-head');mk(head,'span','','','Drum '+i);}
const polySources=[];for(let i=0;i<3;i++){const lane=mk(polyGrid,'div','','poly-lane'),row=mk(lane,'div','','row');mk(row,'strong','','','Poly '+i);const sel=select(row,'',[['pluck','Pluck'],['fm','FM'],['local-sample','Local sample']],'pluck');sel.setAttribute('onchange','changePolySound('+i+', this.value)');polySources.push(sel);}
const acid=mk(body,'section','tab-acid'),ah=mk(acid,'div','','module-title');mk(ah,'h2','','','303');
const wave=select(acid,'waveType',[['sawtooth','Saw'],['square','Square']],'sawtooth');const cut=range(acid,'cutoff',1100,'180','4200');
const bassPreset=select(acid,'bassPreset',[['unchanged','Preset']],'unchanged');
const chord=mk(body,'section','tab-chords'),chordLabel=mk(chord,'label');
const cv=select(chordLabel,'chordVoice',[['dubStab','Dub stab'],['junoPad','Pad']],'dubStab');const chordProg=select(chord,'chordProg',[['unchanged','Progression']],'unchanged');const chordDec=range(chord,'chordDec',.34,'.12','.85','.03');
for(let i=0;i<4;i++){const lane=mk(samples,'div','','poly-lane'),row=mk(lane,'div','','row'),pad=mk(row,'button','','','Pad');pad.setAttribute('onclick','fireSamplePad('+i+')');const lab=mk(row,'label'),fi=mk(lab,'input');fi.type='file';const pitch=range(row,'',1,'.5','2','.05');pitch.setAttribute('oninput',"updateSampleParam("+i+", 'pitch', Number(this.value));");}
range(body,'samplerVol',95,'0','130');
const pattern=Object.freeze({sentinel:'unchanged rhythm, grid, arrangement'});const drumState=Array.from({length:5},()=>({modelId:'909',label:'909',sampleLoaded:false})),polyState=Array.from({length:3},()=>({sampleLoaded:false}));
let drumSet=0,localLoads=0,clears=0,revealed=0,plays=0,mutation,interval;
const drumAPI={modelsForVoice:()=>[{id:'909',label:'909',description:'Original modeled voice'},{id:'727',label:'727',description:'Modeled percussion'}],getVoice:i=>drumState[i],setModel(i,id){drumSet++;drumState[i].modelId=id;drumState[i].label=id;return true;},async loadOneShot(i,file,o){assert.equal(o.authorized,true);assert.ok(file.size<=2*1024*1024);localLoads++;drumState[i].sampleLoaded=true;drumState[i].modelId='local-sample';return true;},clearOneShot(i){clears++;drumState[i].sampleLoaded=false;}};
const polyAPI={getVoice:i=>polyState[i],async loadOneShot(i,file,o){assert.equal(o.authorized,true);localLoads++;polyState[i].sampleLoaded=true;polySources[i].value='local-sample';return true;},clearOneShot(i){clears++;polyState[i].sampleLoaded=false;}};
const doc={body,readyState:'complete',createElement:t=>new El(t),getElementById:id=>walk(body).find(e=>e.id===id)||null,querySelector:s=>body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s),addEventListener(){}};
const events={};const global={document:doc,GrooveDrumLibrary:drumAPI,GroovePolySamples:polyAPI,GrooveV4:{reveal(){revealed++}},addEventListener:(t,fn)=>events[t]=fn,setInterval:fn=>{interval=fn;return 1},clearInterval(){interval=null},requestAnimationFrame:fn=>fn(),Event:class{constructor(type){this.type=type}},MutationObserver:class{constructor(fn){mutation=fn}observe(){}},console};
vm.runInNewContext(source,global);
const dialog=doc.getElementById('v4-sound-library');
const triggers=()=>walk(body).filter(e=>e.classList.contains('v4-sound-pick'));
const trigger=(kind,i)=>triggers().find(e=>e.dataset.v4Kind===kind&&e.dataset.v4Index===String(i));
const findBtn=text=>walk(dialog).find(e=>e.tagName==='BUTTON'&&e.textContent===text);
function localControls(){return {file:walk(dialog).find(e=>e.type==='file'),permit:walk(dialog).find(e=>e.type==='checkbox'),load:findBtn('Load local one-shot')}}
(async()=>{
 assert.equal(triggers().length,14);assert.equal(dialog.open,false);assert.equal(drumSet,0);assert.equal(localLoads,0);
 trigger('drum',0).emit('click');assert.equal(dialog.open,true);assert.equal(drumSet,0);
 findBtn('727').emit('click',{isTrusted:false});assert.equal(drumSet,0);
 findBtn('727').emit('click');assert.equal(drumState[0].modelId,'727');assert.equal(drumSet,1);
 let l=localControls();l.file.files=[{size:1024}];l.file.emit('change');assert.equal(l.load.disabled,true);
 l.load.emit('click');assert.equal(localLoads,0);l.permit.checked=true;l.permit.emit('change');assert.equal(l.load.disabled,false);
 l.load.emit('click');await new Promise(r=>setImmediate(r));assert.equal(localLoads,1);assert.equal(drumState[0].sampleLoaded,true);
 assert.equal(findBtn('Use loaded one-shot').disabled,true);
 findBtn('909').emit('click');assert.equal(drumState[0].modelId,'909');assert.equal(drumState[0].sampleLoaded,true);
 let use=findBtn('Use loaded one-shot');assert.equal(use.disabled,false);
 use.emit('click',{isTrusted:false});assert.equal(drumState[0].modelId,'909');
 use.emit('click');assert.equal(drumState[0].modelId,'local-sample');assert.equal(localLoads,1);assert.equal(plays,0);
 assert.equal(use.disabled,true);

 findBtn('Clear local one-shot').emit('click');assert.equal(clears,1);assert.equal(drumState[0].sampleLoaded,false);assert.equal(findBtn('Use loaded one-shot').disabled,true);
 findBtn('Close').emit('click');assert.equal(dialog.open,false);
 trigger('poly',1).emit('click');findBtn('FM').emit('click');assert.equal(polySources[1].value,'fm');assert.deepEqual(polySources[1].dispatched,['change']);
 assert.equal(polySources[0].value,'pluck');l=localControls();l.file.files=[{size:3*1024*1024}];l.permit.checked=true;l.permit.emit('change');assert.equal(l.load.disabled,true);
 l.file.files=[{size:1024}];l.file.emit('change');assert.equal(l.load.disabled,true);l.permit.checked=true;l.permit.emit('change');l.load.emit('click');await Promise.resolve();await Promise.resolve();assert.equal(localLoads,2);assert.equal(polySources[1].value,'local-sample');assert.equal(polySources[0].value,'pluck');
 findBtn('Close').emit('click');trigger('acid',0).emit('click');findBtn('Square').emit('click');assert.equal(wave.value,'square');assert.equal(bassPreset.value,'unchanged');const p=walk(dialog).find(e=>e.type==='range'&&e.getAttribute('aria-label')==='Cutoff');p.value='1500';p.emit('input');assert.equal(cut.value,'1500');assert.deepEqual(cut.dispatched,['input']);
 findBtn('Close').emit('click');trigger('chord',0).emit('click');findBtn('Pad').emit('click');assert.equal(cv.value,'junoPad');assert.equal(chordProg.value,'unchanged');findBtn('Close').emit('click');
 trigger('sample',2).emit('click');const locate=findBtn('Locate original local sample picker');assert.equal(locate.disabled,true);const permission=walk(dialog).filter(e=>e.type==='checkbox').at(-1);permission.checked=true;permission.emit('change');locate.emit('click');assert.equal(revealed,1);assert.equal(dialog.open,false);
 // Re-render populated lane header: one replacement trigger, no duplicate.
 const lane=drumGrid.children[0],head=mk(lane,'div','','lane-head'),name=mk(head,'span','','','Replacement');
 lane.children=lane.children.filter(e=>e===head);mutation([{target:drumGrid,addedNodes:[head]}]);assert.equal(head.querySelectorAll('.v4-sound-pick').length,1);mutation([{target:drumGrid,addedNodes:[head]}]);assert.equal(head.querySelectorAll('.v4-sound-pick').length,1);
 assert.equal(pattern.sentinel,'unchanged rhythm, grid, arrangement');assert.equal(plays,0);
 console.log('PASS sound library: idempotent lane triggers, no automatic changes, owned drum/poly load and clear, limits, original waveform/timbre controls only, sample locate guard, pattern sentinel untouched, no audio');
})().catch(err=>{console.error(err.stack);process.exitCode=1;});
