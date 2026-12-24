const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/../mobile-live.js','utf8');
class El {
 constructor(tag){ this.tagName=tag.toUpperCase(); this.children=[]; this.events={}; this.attrs={};this.style={};this.dataset={}; this.textContent=''; this.value='';this.disabled=false;this.open=false; }
 setAttribute(k,v){this.attrs[k]=String(v); this[k]=String(v);}
 append(...els){this.children.push(...els);}
 appendChild(e){this.append(e);return e}
 replaceChildren(...els){this.children=els;}
 get lastElementChild(){return this.children.at(-1);}
 get options(){return this.children;}
 addEventListener(type, cb){(this.events[type]??=[]).push(cb);}
 emit(type,trusted=true){const ev={type,isTrusted:trusted,target:this};(this.events[type]||[]).forEach(fn=>fn(ev));}
 click(){if(!this.disabled){this.clicks=(this.clicks||0)+1;this.emit('click',false);}}
 dispatchEvent(e){this.dispatched=(this.dispatched||0)+1;this.emit(e.type,false);}
 querySelectorAll(t){return all(this).filter(e=>e.tagName===t.toUpperCase());}
 showModal(){this.open=true;}
 close(){this.open=false;this.emit('close',true);}
 focus(){this.focused=true;}
}
function all(node){return [node,...node.children.flatMap(all)]}
const body=new El('body'),top=new El('div');body.append(top);
const byId=id=>all(body).find(e=>e.id===id);
const add=(id,tag='button',text='')=>{const el=new El(tag);el.id=id;el.textContent=text;body.append(el);return el};
const play=add('playBtn','button','Play');play.addEventListener('click',()=>play.textContent=(play.textContent==='Play'?'Stop':'Play'));
for(const [id,value,min,max] of [['bpm','122','105','155'],['vol','75','0','100'],['djFilterKnob','0','-100','100']]){Object.assign(add(id,'input'),{value,min,max,step:'1'});}
add('djFilterVal','span','BYPASS');const reset=add('djFilterReset');
const midi=add('midiConnectBtn');add('midiStatusText','span','Disconnected');
const inport=add('midiInSel','select'),outport=add('midiOutSel','select');
const opt=new El('option');opt.value='fake';opt.textContent='Mock controller';inport.append(opt);
inport.value='fake';
const grid=add('patGrid','div');
for(let i=0;i<8;i++){const btn=new El('button');const status=new El('span');status.textContent=i<2?'READY':'EMPTY';btn.append(status);if(i===0)btn.style.backgroundColor='rgb(255, 106, 43)';grid.append(btn);}
const events={};let nextTimer=0,timers=new Map;
const win={addEventListener:(type,fn)=>events[type]=fn,setInterval:fn=>{timers.set(++nextTimer,fn);return nextTimer},clearInterval:id=>timers.delete(id)};
const doc={readyState:'complete',body,createElement:t=>new El(t),getElementById:byId,querySelector:s=>s==='.topbar .transport'?top:null};
vm.runInNewContext(source,{window:win,document:doc,navigator:{requestMIDIAccess(){throw Error('Real MIDI prohibited')}},Event:class{constructor(type){this.type=type;}},Date});
const launcher=byId('mobile-live-open'),dialog=byId('mobile-live-console');
assert.ok(launcher&&dialog);assert.equal(dialog.open,false);assert.equal(play.clicks,undefined);assert.equal(timers.size,0);
launcher.emit('click',false);assert.equal(dialog.open,false);
launcher.emit('click');assert.equal(dialog.open,true);assert.equal(timers.size,1);assert.equal(play.clicks,undefined);
let stopped=false;events.keydown({target:launcher,stopImmediatePropagation(){stopped=true}});assert.equal(stopped,true);
const within=all(dialog),btn=label=>within.find(e=>e.tagName==='BUTTON'&&e.textContent===label);
const playProxy=within.find(e=>e.attrs.class==='ml-play');
playProxy.emit('click',false);assert.equal(play.clicks,undefined);
playProxy.emit('click');assert.equal(play.clicks,1);assert.equal(play.textContent,'Stop');assert.equal(playProxy.textContent,'Stop');
const scenes=within.filter(e=>e.attrs.class==='ml-scene');assert.equal(scenes.length,8);assert.equal(scenes[0].dataset.state,'active');assert.equal(scenes[1].dataset.state,'ready');assert.equal(scenes[2].disabled,true);
scenes[2].emit('click');assert.equal(grid.children[2].clicks,undefined);
scenes[1].emit('click');assert.equal(grid.children[1].clicks,1);
grid.children[1].lastElementChild.textContent='NEXT...';[...timers.values()][0]();assert.equal(scenes[1].dataset.state,'queued');assert.equal(scenes[1].disabled,true);
const bpm=within.find(e=>e.attrs['aria-label']==='Tempo'&&e.tagName==='INPUT');bpm.value='140';bpm.emit('input',false);assert.equal(byId('bpm').value,'122');bpm.emit('input');assert.equal(byId('bpm').value,'140');assert.equal(byId('bpm').dispatched,1);
const center=btn('Center / bypass');center.emit('click');assert.equal(reset.clicks,1);
const connect=btn('Connect MIDI');connect.emit('click');assert.equal(midi.clicks,1);
const proxyPort=within.find(e=>e.attrs['aria-label']==='MIDI input'&&e.tagName==='SELECT');proxyPort.value='invalid';proxyPort.emit('change');assert.equal(inport.value,'fake');proxyPort.value='fake';proxyPort.emit('change');assert.equal(inport.dispatched,1);
win.GrooveSongImport={ownsTransport:()=>true};play.textContent='Play';[...timers.values()][0]();assert.equal(playProxy.disabled,true);playProxy.emit('click');assert.equal(play.clicks,1);delete win.GrooveSongImport;
btn('Back to Studio').emit('click');assert.equal(dialog.open,false);assert.equal(timers.size,0);assert.equal(play.clicks,1);assert.equal(launcher.focused,true);
console.log('PASS: launch/close without playback, synthetic action rejects, transport, 8 scenes, queued/empty states, range input, FX, MIDI selection guard, keyboard isolation, timer cleanup');
