/* Command Center inert DOM regression; no audio or real browser execution. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../v2-command-center.js','utf8');
class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.attrs={};this.events={};this.dataset={};this.style={};this.value='';this.textContent='';this.min='';this.max='';this.step='';this.disabled=false;this.hidden=false;this.id='';this.className='';}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=String(v);if(k==='id')this.id=String(v);if(k==='type')this.type=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=String(v);}
 getAttribute(k){return this.attrs[k]??null;}
 append(...nodes){for(const e of nodes)this.appendChild(e)}
 appendChild(e){this.children.push(e);e.parentNode=this;return e}
 insertBefore(e,anchor){const i=this.children.indexOf(anchor);this.children.splice(i<0?this.children.length:i,0,e);e.parentNode=this;}
 replaceChildren(...es){this.children.forEach(e=>e.parentNode=null);this.children=[];this.append(...es);}
 remove(){const p=this.parentNode;if(p){p.children=p.children.filter(e=>e!==this);this.parentNode=null;}}
 get childNodes(){return this.children;}
 get isConnected(){return this.tagName==='BODY'||!!this.parentNode?.isConnected;}
 get nextElementSibling(){const p=this.parentNode;return p?.children[p.children.indexOf(this)+1];}
 get nextSibling(){return this.nextElementSibling||null;}
 get classList(){return{contains:x=>this.className.split(/\s+/).includes(x)}}
 contains(e){return this===e||this.children.some(c=>c.contains(e))}
 matches(selectors){return selectors.split(',').some(s=>match(this,s.trim()))}
 closest(s){for(let e=this;e;e=e.parentNode)if(e.matches(s))return e;return null;}
 querySelectorAll(s){return walk(this).slice(1).filter(e=>e.matches(s));}
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 addEventListener(t,fn){(this.events[t]??=[]).push(fn)}
 emit(t,extra={}){const e={type:t,target:this,isTrusted:true,stopPropagation(){},preventDefault(){this.prevented=true;},...extra};for(const fn of this.events[t]||[])fn(e);return e}
 dispatchEvent(e){(this.dispatched??=[]).push(e.type);this.emit(e.type,{isTrusted:false});return true}
 click(){this.emit('click',{isTrusted:false});}
 focus(){this.focused=true}
 getClientRects(){return this.hidden?[]:[{}]}
 scrollIntoView(){this.scrolled=true}
 getBoundingClientRect(){return{left:10,bottom:40,width:220,height:120}}
}
function walk(e){return [e,...e.children.flatMap(walk)]}
function match(e,s){
 if(!s)return false;
 if(s===':disabled')return e.disabled;
 // Descendant selectors used by mock fixture.
 let parts=s.split(/\s+/);if(parts.length>1){let last=parts.pop();if(!match(e,last))return false;return !!e.parentNode?.closest(parts.join(' '))}
 const attrs=[...s.matchAll(/\[([\w-]+)(?:(\^?=)"([^"]*)")?\]/g)];
 for(const [,key,op,val] of attrs){let actual=e.getAttribute(key);if(key==='type')actual=e.type;if(key==='id')actual=e.id;if(actual===null||actual===undefined)return false;if(op==='='&&actual!==val)return false;if(op==='^='&&!actual.startsWith(val))return false;}
 s=s.replace(/\[[^\]]+\]/g,'');
 const id=s.match(/#([\w-]+)/);if(id&&e.id!==id[1])return false;
 for(const [,cls] of s.matchAll(/\.([\w-]+)/g))if(!e.classList.contains(cls))return false;
 const tag=s.match(/^[a-zA-Z]+/);if(tag&&e.tagName!==tag[0].toUpperCase())return false;
 return true;
}
const body=new El('body'),top=new El('div'),transport=new El('div'),tabs=new El('div');
top.id='workstation-console';transport.className='transport';tabs.id='workstation-tabs';body.append(top);top.append(transport,tabs);
const drums=new El('section');drums.id='tab-drums';drums.className='panel';body.appendChild(drums);
const mixer=new El('section');mixer.id='grooveMixer';body.appendChild(mixer);
const mobile=new El('dialog');mobile.id='mobile-live-console';body.appendChild(mobile);
const add=(parent,id,value,min='0',max='100',step='1')=>{const el=new El('input');el.type='range';el.id=id;el.value=String(value);el.min=min;el.max=max;el.step=step;parent.appendChild(el);return el};
const bpm=add(transport,'bpm',122,'105','155');
const vol=add(transport,'vol',75);
const kick=add(mixer,'mixKickLevel',70,'0','130');kick.setAttribute('aria-label','Kick Level');
const mobileMirror=add(mobile,'fake-mobile',12);
const lane=new El('div');lane.className='deuclid-row';lane.dataset.laneIdx='0';drums.appendChild(lane);
const laneName=new El('span');laneName.className='deuclid-lane-name';laneName.textContent='Kick';lane.appendChild(laneName);
const euclid=add(lane,'',4,'0','16');euclid.dataset.ctrl='pulses';
const samples=new El('section');samples.id='tab-samples';body.appendChild(samples);
const pitch=add(samples,'',1,'0.5','2','0.05');pitch.setAttribute('oninput',"updateSampleParam(0, 'pitch', Number(this.value));");
const docEvents={},rootEvents={};let mutation,interval;
const doc={body,readyState:'complete',visibilityState:'visible',documentElement:{clientWidth:800,clientHeight:600},createElement:t=>new El(t),getElementById:id=>walk(body).find(e=>e.id===id)||null,querySelectorAll:s=>body.querySelectorAll(s),querySelector:s=>body.querySelector(s),addEventListener:(t,fn)=>docEvents[t]=fn};
const global={document:doc,innerWidth:800,innerHeight:600,addEventListener:(t,fn)=>rootEvents[t]=fn,requestAnimationFrame:fn=>fn(),setInterval:fn=>{interval=fn;return 1},clearInterval(){interval=null},Event:class{constructor(type){this.type=type}},MutationObserver:class{constructor(fn){mutation=fn}observe(){}},console};
vm.runInNewContext(source,global);
const panel=doc.getElementById('v2-command-center'),menu=doc.getElementById('v2-command-menu');
assert.equal(top.children[1],panel);assert.equal(top.children[2],tabs);
const rows=()=>walk(panel).filter(e=>e.className==='v2-cc-row');
const byName=n=>rows().find(r=>walk(r).some(e=>e.className==='v2-cc-label'&&e.textContent===n));
const range=r=>walk(r).find(e=>e.type==='range');
const visible=()=>rows().filter(r=>!r.hidden);
assert.equal(rows().length,5);assert.equal(visible().length,2);assert.ok(visible().includes(byName('Tempo')));
assert.equal(mobileMirror.dispatched,undefined);assert.equal(bpm.dispatched,undefined);assert.equal(range(byName('Tempo')).id,'');
const legend=doc.getElementById('v2-cc-legend');
assert.ok(legend);assert.equal(legend.tagName,'DETAILS');assert.equal(legend.getAttribute('open'),null);
const legendButtons=walk(legend).filter(e=>e.className==='v2-cc-legend-jump');
assert.equal(legendButtons.length,9);assert.ok(walk(legend).some(e=>e.textContent.includes('Reverse')));
const drumLegend=legendButtons.find(e=>e.getAttribute('data-legend-group')==='Drums');
drumLegend.emit('click',{isTrusted:false});assert.equal(visible().length,2);
drumLegend.emit('click');assert.equal(visible().length,1);assert.equal(visible()[0],byName('Kick Pulses'));
assert.equal(bpm.dispatched,undefined);assert.equal(euclid.dispatched,undefined);
legendButtons.find(e=>e.getAttribute('data-legend-group')==='Global').emit('click');assert.equal(visible().length,2);
const proxy=range(byName('Tempo'));assert.equal(proxy.value,'122');proxy.value='140';proxy.emit('input',{isTrusted:false});assert.equal(bpm.value,'122');
proxy.emit('input');proxy.emit('change');assert.equal(bpm.value,'140');assert.deepEqual(bpm.dispatched,['input','change']);
bpm.value='135';interval();assert.equal(proxy.value,'135');
const search=doc.getElementById('v2-cc-search');search.value='sample pitch';search.emit('input');assert.equal(visible().length,1);assert.equal(visible()[0],byName('Sample 1 pitch'));
const pp=range(byName('Sample 1 pitch'));pp.value='1.5';pp.emit('input');assert.equal(pitch.value,'1.5');
search.value='';search.emit('input');
const action=walk(byName('Tempo')).find(e=>e.className==='v2-cc-actions');action.emit('click');assert.equal(menu.hidden,false);
const reset=walk(menu).find(e=>e.textContent.startsWith('↺ Reset'));assert.ok(reset);reset.emit('click');assert.equal(bpm.value,'122');assert.equal(menu.hidden,true);
let prevented=false;
docEvents.contextmenu({type:'contextmenu',target:euclid,isTrusted:true,clientX:5,clientY:5,preventDefault(){prevented=true}});
assert.ok(prevented);assert.equal(menu.hidden,false);assert.equal(walk(menu).some(e=>e.textContent.startsWith('↺ Reset')),false);
const escape={key:'Escape',target:menu,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true}};rootEvents.keydown(escape);assert.equal(menu.hidden,true);assert.ok(escape.prevented&&escape.stopped);
const key={key:' ',target:proxy,stopImmediatePropagation(){this.stopped=true}};rootEvents.keydown(key);assert.ok(key.stopped);
const newInput=add(mixer,'mixBassPan',0,'-100','100');newInput.setAttribute('aria-label','Bass Pan');
mutation([{type:'childList',target:mixer,addedNodes:[newInput],removedNodes:[]}]);assert.equal(rows().length,6);
pitch.remove();const pitch2=add(samples,'',1.25,'0.5','2','0.05');pitch2.setAttribute('oninput',"updateSampleParam(0, 'pitch', Number(this.value));");
mutation([{type:'childList',target:samples,addedNodes:[pitch2],removedNodes:[pitch]}]);
assert.equal(rows().length,6);assert.equal(range(byName('Sample 1 pitch')),pp);pp.value='1.8';pp.emit('input');assert.equal(pitch2.value,'1.8');assert.equal(pitch.value,'1.5');
console.log('PASS command center: initial Global-only, all sources incl ID-less, mobile exclusion, no automatic changes, trusted input/change, source sync, search, reset guard, right-click/Escape, dynamic addition/replacement, no proxy MIDI IDs');

// New local instrument buttons must keep native keyboard activation rather
// than invoke the global transport shortcut.
for (const panelId of ['v2-303-controls','grooveMixer']) {
  const localPanel=new El('section');localPanel.id=panelId;body.appendChild(localPanel);
  const localButton=new El('button');localPanel.appendChild(localButton);
  const ev={key:' ',target:localButton,stopImmediatePropagation(){this.stopped=true},preventDefault(){this.prevented=true}};
  rootEvents.keydown(ev);assert.equal(ev.stopped,true);assert.equal(ev.prevented,undefined);
}
