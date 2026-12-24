// Dependency-free inert workspace navigation test; no browser audio or network.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','v2-workspace.js'),'utf8');
class Element {
  constructor(tag='div',id=''){this.tagName=tag.toUpperCase();this.id=id;this.children=[];this.handlers={};this.attributes={};this.className='';this.hidden=false;this.open=false;this.disabled=false;this.tabIndex=tag==='button'||tag==='input'?0:-1;this.rects=true;this.parentNode=null;this.classList={contains:()=>false};}
  append(...nodes){nodes.forEach(node=>this.appendChild(node));}
  appendChild(node){node.parentNode=this;this.children.push(node);return node;}
  insertBefore(node,reference){node.parentNode=this;const i=this.children.indexOf(reference);if(i<0)this.children.push(node);else this.children.splice(i,0,node);}
  get nextSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]||null;}
  addEventListener(name,fn){this.handlers[name]=fn;}
  setAttribute(name,value){this.attributes[name]=String(value);}
  hasAttribute(name){return Object.hasOwn(this.attributes,name);}
  getAttribute(name){return this.attributes[name]??null;}
  removeAttribute(name){delete this.attributes[name];}
  focus(){this.focused=true;}
  getClientRects(){return this.rects?[{}]:[];}
  scrollIntoView(){this.scrolled=true;}
  click(){this.clicked=(this.clicked||0)+1;this.handlers.click?.({});}
  closest(selector){return selector==='#v2-workspace'?(this.id==='v2-workspace'?this:this.parentNode?.closest(selector)||null):null;}
}
function setup(){
  const app=new Element('main'),consoleNode=new Element('div','workstation-console'),learn=new Element('section','learn-mode'),live=new Element('button','mobile-live-open'),drums=new Element('section','tab-drums'),midi=new Element('button','midiBtn'),stage=new Element('button'),oldPlay=new Element('button','playBtn');
  const ids={'workstation-console':consoleNode,'learn-mode':learn,'mobile-live-open':live,'tab-drums':drums,'midiBtn':midi,'playBtn':oldPlay};
  app.append(consoleNode,learn,live,drums,midi,stage,oldPlay);drums.rects=false;
  const tab=new Element('button');tab.handlers.click=()=>{drums.rects=true;};
  const flatten=node=>[node,...node.children.flatMap(flatten)];
  const document={readyState:'loading',handlers:{},createElement:tag=>new Element(tag),getElementById:id=>ids[id]||flatten(app).find(e=>e.id===id)||null,querySelector:sel=>sel==='#workstation-tabs button[data-tab="drums"]'?tab:sel==='.stage-viz-trigger'?stage:null,addEventListener:(name,fn)=>{document.handlers[name]=fn;}};
  const captures={};
  const sandbox={document,addEventListener:(name,fn,capture)=>{captures[name]={fn,capture};},AudioContext:()=>assert.fail('audio attempted'),fetch:()=>assert.fail('network attempted')};
  vm.createContext(sandbox);vm.runInContext(source,sandbox);
  document.handlers.DOMContentLoaded();
  const nav=document.getElementById('v2-workspace');
  const find=text=>flatten(nav).find(el=>el.tagName==='BUTTON'&&el.textContent===text);
  return {app,nav,find,document,learn,live,drums,midi,stage,tab,oldPlay,captures,flatten};
}
test('mount is idempotent and existing controls keep identity and position',()=>{
 const s=setup();s.document.handlers.DOMContentLoaded();
 assert.equal(s.app.children.filter(x=>x.id==='v2-workspace').length,1);
 assert.deepEqual(s.app.children.filter(x=>x!==s.nav).map(x=>x.id),['workstation-console','learn-mode','mobile-live-open','tab-drums','midiBtn','','playBtn']);
});
test('mode links focus existing controls without triggering playback, export or visuals',()=>{
 const s=setup();s.find('Learn').click();assert.ok(s.learn.scrolled&&s.learn.focused);assert.equal(s.learn.hasAttribute('tabindex'),false);
 s.find('Live').click();assert.ok(s.live.scrolled&&s.live.focused);assert.equal(s.live.clicked,undefined);
 s.find('MIDI export').click();s.find('Stage AV control').click();
 assert.ok(s.midi.scrolled&&s.stage.scrolled);assert.equal(s.midi.clicked,undefined);assert.equal(s.stage.clicked,undefined);assert.equal(s.oldPlay.clicked,undefined);
});
test('instrument navigation reveals only its actual tab and then focuses panel',()=>{
 const s=setup();s.find('Drum computer').click();
 assert.equal(s.tab.clicked,1);assert.ok(s.drums.scrolled&&s.drums.focused);
});
test('module search filters only organizer and restores user-opened groups',()=>{
 const s=setup(),groups=s.flatten(s.nav).filter(e=>e.className==='v2-workspace-group');
 groups[0].open=true;const search=s.document.getElementById('v2-workspace-search');
 search.value='midi';search.handlers.input();assert.ok(s.find('Web MIDI').hidden===false&&s.find('Drum computer').hidden===true);
 assert.equal(s.learn.hidden,false);assert.equal(s.drums.hidden,false);
 search.value='';search.handlers.input();assert.equal(groups[0].open,true);assert.equal(groups[1].open,false);assert.equal(s.find('Drum computer').hidden,false);
});
test('new navigation keyboard input stays local, old controls unaffected',()=>{
 const s=setup();let n=0;
 assert.equal(s.captures.keydown.capture,true);
 s.captures.keydown.fn({target:s.find('Live'),stopImmediatePropagation:()=>n++});
 s.captures.keydown.fn({target:s.oldPlay,stopImmediatePropagation:()=>n++});
 assert.equal(n,1);
});

test('setlist retains stable instrument keys and warns rather than guessing legacy positions',()=>{
  const text=fs.readFileSync(path.join(__dirname,'..','setlist.js'),'utf8');
  const control=(id,value,opt={})=>({id,value,name:'',dataset:opt.dataset||{},isConnected:true,events:[],getAttribute:k=>opt.attrs?.[k]||null,
    closest:sel=>opt.excluded&&sel.includes(opt.excluded)?{}:sel==='.deuclid-row'?opt.lane:null,
    matches:()=>false,dispatchEvent(e){this.events.push(e.type);if(e.type==='change'&&opt.onchange)opt.onchange();}});
  const bpm=control('bpm','122'),tempoMirror=control('','100',{excluded:'#v2-command-center'}),
    drumEditor=control('drumEditTune','4',{excluded:'#drumVoiceEditor'}),
    mobileMirror=control('','55',{excluded:'#mobile-live-console'}),
    inspectorFilter=control('ga-inspect-filter','candidate',{excluded:'#song-inspection'}),
    importChapter=control('ga-import-chapter','2',{excluded:'#ga-import-panel'}),
    filter=control('cutoff','1100'),unidentified=control('','41'),
    newPitch=control('','1.25',{attrs:{oninput:"updateSampleParam(0, 'pitch', Number(this.value));"}}),
    euclid=control('','7',{dataset:{ctrl:'pulses'},lane:{dataset:{laneIdx:'0'}}});
  let controls=[bpm,tempoMirror,filter,unidentified,drumEditor,mobileMirror,newPitch,euclid,inspectorFilter,importChapter];
  const compat={textContent:''},saved=[];
  const doc={readyState:'loading',addEventListener(){},getElementById:id=>id==='setlist-compat-status'?compat:null,
    querySelector:sel=>sel.startsWith('#bpm')?bpm:null,
    querySelectorAll:sel=>sel.startsWith('input[type="range"]')?controls:[]};
  const window={location:{hash:''}};
  vm.runInNewContext(text,{window,document:doc,localStorage:{setItem:(k,v)=>saved.push(v)},Event:class{constructor(type){this.type=type;}},Date,Math});
  const snap=window.SetlistManager.capture('Existing set');
  assert.equal(snap.controlsVersion,2);
  assert.deepEqual(Object.keys(snap.controls).sort(),['bpm','cutoff','euclid:0:pulses','sample:0:pitch']);
  snap.controls.ctrl_3='999'; // Simulate older positional data retained in storage.
  newPitch.isConnected=false;
  const rebuilt=control('','1.5',{attrs:{oninput:"updateSampleParam(0, 'pitch', Number(this.value));"}});
  controls=[unidentified,drumEditor,rebuilt,euclid,filter,bpm,mobileMirror,tempoMirror,inspectorFilter,importChapter];
  euclid.value='11';filter.value='3200';
  window.SetlistManager.recall(snap.id);
  assert.equal(rebuilt.value,'1.25');assert.equal(euclid.value,'7');assert.equal(filter.value,'1100');
  assert.equal(unidentified.value,'41');assert.equal(drumEditor.value,'4');assert.equal(mobileMirror.value,'55');assert.equal(inspectorFilter.value,'candidate');
  assert.equal(importChapter.value,'2');assert.match(compat.textContent,/saved data is preserved/);assert.equal(snap.controls.ctrl_3,'999');
  assert.equal(saved.length,1); // Recall does not rewrite user snapshots.
});
