/* Inert DOM view/navigation test: no Web Audio, playback, or network. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../v4-workspace.js','utf8');
class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.attrs={};this.events={};this.classes=new Set();this.dataset={};this.textContent='';this.id='';this.open=false;this.hidden=false;this.disabled=false;this.value='';this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x),toggle:(x,t)=>{if(t===undefined)t=!this.classes.has(x);t?this.classes.add(x):this.classes.delete(x);return t;}};}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=String(v);if(k==='class'){this.className=String(v);this.classes=new Set(String(v).split(/\s+/));}if(k==='type')this.type=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=String(v);}
 getAttribute(k){return this.attrs[k]??null}
 get className(){return [...this.classes].join(' ')}
 set className(v){this.classes=new Set(v.split(/\s+/))}
 append(...nodes){for(const x of nodes)this.appendChild(x)}
 appendChild(e){return this.insertBefore(e,null)}
 insertBefore(e,anchor){if(e.parentNode){const p=e.parentNode;p.children=p.children.filter(x=>x!==e)}const i=this.children.indexOf(anchor);this.children.splice(i<0?this.children.length:i,0,e);e.parentNode=this;return e}
 get parentElement(){return this.parentNode}
 get nextSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]||null}
 get isConnected(){return this.tagName==='BODY'||!!this.parentNode?.isConnected}
 contains(e){return this===e||this.children.some(c=>c.contains(e))}
 matches(s){return s.split(',').some(part=>match(this,part.trim()))}
 closest(s){for(let n=this;n;n=n.parentNode)if(n.matches(s))return n;return null}
 querySelectorAll(s){return walk(this).slice(1).filter(e=>e.matches(s))}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 addEventListener(t,fn){(this.events[t]??=[]).push(fn)}
 emit(t,params={}){const e={type:t,target:this,isTrusted:true,stopImmediatePropagation(){this.stopped=true},...params};for(const fn of this.events[t]||[])fn(e);return e}
 click(){this.emit('click',{isTrusted:false})}
 getClientRects(){return this.closest('.v4-bank-hidden,.v4-stage-hidden,.v4-drawer-hidden,.hidden')||this.hidden?[]:[{}]}
 scrollIntoView(){this.scrolled=true}
 focus(){this.focused=true}
 showModal(){this.open=true}
 close(){this.open=false;this.emit('close')}
}
const walk=e=>[e,...e.children.flatMap(walk)];
function match(e,s){
 if(!s)return false;
 const parts=s.split(/\s+/).filter(x=>x!=='>');if(parts.length>1){let last=parts.pop();return match(e,last)&&!!e.parentNode?.closest(parts.join(' '))}
 const attrs=[...s.matchAll(/\[([\w-]+)(?:(\^?=)"([^"]*)")?\]/g)];
 for(const [,key,op,val] of attrs){let actual=e.getAttribute(key);if(key==='id')actual=e.id;if(actual===null||actual===undefined)return false;if(op==='='&&actual!==val)return false;if(op==='^='&&!actual.startsWith(val))return false;}
 s=s.replace(/\[[^\]]+\]/g,'');
 const id=s.match(/#([\w-]+)/);if(id&&e.id!==id[1])return false;
 for(const [,cls] of s.matchAll(/\.([\w-]+)/g))if(!e.classList.contains(cls))return false;
 const tag=s.match(/^[a-zA-Z]+/);if(tag&&e.tagName!==tag[0].toUpperCase())return false;
 return true;
}
const body=new El('body'),app=new El('div');app.className='app';body.append(app);
function mk(parent,tag,id,cls=''){const e=new El(tag);e.id=id;e.className=cls;parent.appendChild(e);return e}
const top=mk(app,'div','workstation-console','topbar'),transport=mk(top,'div','','transport');
const play=mk(transport,'button','playBtn');let plays=0;play.addEventListener('click',()=>plays++);
const tempo=mk(mk(transport,'label','','control'),'input','bpm');tempo.value='122';
const volume=mk(mk(transport,'label','','control'),'input','vol');volume.value='75';
const extra=mk(transport,'button','midiBtn');
const cc=mk(top,'section','v2-command-center'),ccrange=mk(cc,'input','');ccrange.value='2';
const tabs=mk(top,'div','workstation-tabs','tabs'),drumTab=mk(tabs,'button',''),acidTab=mk(tabs,'button','');drumTab.setAttribute('data-tab','drums');acidTab.setAttribute('data-tab','acid');
const drum=mk(app,'section','tab-drums','panel'),acid=mk(app,'section','tab-acid','panel hidden');
const tune=mk(acid,'input','cutoff');tune.value='1100';
acidTab.addEventListener('click',()=>{acid.classList.remove('hidden');drum.classList.add('hidden')});
const mixer=mk(app,'section','grooveMixer','panel'),mixinput=mk(mixer,'input','mixKickLevel');mixinput.value='100';
const directory=mk(app,'nav','v2-workspace');
const hint=mk(drum,'p','','hint');hint.textContent='This is a very long explanation about choosing the original control parameters and understanding all the resulting settings.';
const safety=mk(drum,'p','','hint');safety.textContent='Do not bypass permission or other safety warnings. This very long important caution must remain visible to the user whenever it applies.';
const fx=mk(body,'section','fx-rack'),learn=mk(body,'section','learn-mode');
const imp=mk(body,'details','ga-import-panel'),insp=mk(body,'details','song-inspection'),mat=mk(body,'details','ga-match-panel'),blocks=mk(body,'section','ga-drum-blocks');
const original=mk(imp,'input','ga-import-mix');original.value='authorized-user-selection';
const preserved=mk(insp,'section','ga-inspect-results');preserved.hidden=true;
const docEvents={},rootEvents={};let mutation;
const doc={body,readyState:'complete',createElement:t=>new El(t),getElementById:id=>walk(body).find(e=>e.id===id)||null,querySelector:s=>body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s),addEventListener:(t,fn)=>docEvents[t]=fn};
const global={document:doc,location:{hash:''},addEventListener:(t,fn)=>rootEvents[t]=fn,setTimeout:fn=>fn(),requestAnimationFrame:fn=>fn(),MutationObserver:class{constructor(fn){mutation=fn}observe(){}},console};
vm.runInNewContext(source,global);
const api=global.GrooveV4,work=doc.getElementById('v4-song-workbench');
assert.equal(api.getView().bank,'studio');assert.equal(plays,0);assert.equal(tempo.value,'122');assert.equal(volume.value,'75');
assert.equal(top.parentNode,app);assert.equal(transport.parentNode,top);assert.equal(directory.parentNode,app);
assert.equal(fx.parentNode,app);assert.equal(learn.parentNode,app);assert.ok(app.children.indexOf(fx)<app.children.indexOf(learn)&&app.children.indexOf(learn)<app.children.indexOf(work));
assert.deepEqual(work.children.slice(-4).map(n=>n.id),['ga-import-panel','song-inspection','ga-match-panel','ga-drum-blocks']);
assert.equal(original.parentNode,imp);assert.equal(original.value,'authorized-user-selection');assert.equal(preserved.hidden,true);
assert.equal(drum.classList.contains('v4-bank-hidden'),false);assert.equal(mixer.classList.contains('v4-bank-hidden'),true);
assert.equal(hint.classList.contains('v4-info-source'),true);assert.equal(safety.classList.contains('v4-info-source'),false);
assert.equal(api.showSong('inspect'),true);assert.equal(api.getView().bank,'song');assert.equal(insp.open,true);assert.equal(imp.open,false);assert.equal(mat.open,false);assert.equal(blocks.classList.contains('v4-stage-hidden'),true);assert.equal(preserved.hidden,true);
assert.equal(api.showSong('match'),true);assert.equal(mat.open,true);assert.equal(insp.open,false);assert.equal(api.showSong('drums'),true);assert.equal(blocks.classList.contains('v4-stage-hidden'),false);assert.equal(mat.open,false);
assert.equal(api.reveal(mixinput),true);assert.equal(api.getView().bank,'mix');assert.equal(mixer.classList.contains('v4-bank-hidden'),false);
assert.equal(api.reveal(tune),true);assert.equal(api.getView().bank,'studio');assert.equal(acid.classList.contains('hidden'),false);assert.equal(drum.classList.contains('hidden'),true);
assert.equal(api.reveal(extra),true);assert.equal(transport.classList.contains('v4-transport-expanded'),true);
assert.equal(api.reveal(ccrange),true);assert.equal(cc.classList.contains('v4-drawer-hidden'),false);
const added=mk(app,'section','djFxStrip');mutation([{target:app,addedNodes:[added]}]);assert.equal(added.getAttribute('data-v4-bank'),'mix');assert.equal(added.classList.contains('v4-bank-hidden'),true);
global.location.hash='#ga-import-panel';rootEvents.hashchange();assert.equal(api.getView().stage,'import');assert.equal(imp.open,true);assert.equal(original.value,'authorized-user-selection');assert.equal(plays,0);
console.log('PASS banks, sticky transport node identity, Song stage exclusivity/preservation, native hidden untouched, reveal, direct hash, dynamic module refresh, safe hint popups, no audio/actions');
