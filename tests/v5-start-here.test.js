'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../v5-start-here.js','utf8');
function fixture(saved='[]',storageError=false){
 class El{
  constructor(tag){this.tagName=tag;this.children=[];this.events={};this.attrs={};this.dataset={};this.open=false;this.textContent='';this.tabIndex=0;this.hidden=false;this.classes=new Set();this.classList={add:n=>this.classes.add(n),remove:n=>this.classes.delete(n)};}
  append(...xs){xs.forEach(x=>this.appendChild(x))}appendChild(x){this.children.push(x);x.parentNode=this;return x}
  setAttribute(k,v){this.attrs[k]=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,a)=>a.toUpperCase())]=String(v)}
  getAttribute(k){return this.attrs[k]??null}hasAttribute(k){return Object.hasOwn(this.attrs,k)}removeAttribute(k){delete this.attrs[k]}
  addEventListener(k,f){this.events[k]=f}emit(k,trusted=true){this.events[k]?.({isTrusted:trusted,stopImmediatePropagation(){}})}
  showModal(){this.open=true}close(){this.open=false;this.events.close?.()}
  focus(){this.focused=true}scrollIntoView(){this.scrolled=true}getClientRects(){return this.hidden?[]:[{}]}
  querySelectorAll(s){return walk(this).filter(x=>s==='[data-v5-step]'&&x.hasAttribute('data-v5-step'))}
  closest(){return null}
 }
 const walk=n=>[n,...n.children.flatMap(walk)];
 const body=new El('body'),nav=new El('nav'),play=new El('button'),preset=new El('select');nav.setAttribute('id','v4-bank-nav');play.setAttribute('id','playBtn');preset.setAttribute('id','drumPreset');body.append(nav,play,preset);
 const doc={body,readyState:'complete',createElement:t=>new El(t),getElementById:id=>walk(body).find(n=>n.getAttribute('id')===id)||null,querySelector:s=>s.startsWith('#')?doc.getElementById(s.slice(1)):null,activeElement:nav};
 let activations=0,selected=0,revealed=[],keyHandler;play.events.click=()=>activations++;preset.events.click=()=>selected++;
 const env={document:doc,GrooveV4:{reveal(x){revealed.push(x);}},localStorage:{getItem(){if(storageError)throw Error('blocked');return saved},setItem(k,v){if(storageError)throw Error('blocked');assert.equal(k,'ga.start-here.v5.progress');saved=v}},setTimeout(fn,ms){if(ms===0)fn();},addEventListener(k,f){if(k==='keydown')keyHandler=f;}};
 vm.runInNewContext(source,env);
 const lookup=(s)=>walk(body).find(x=>x.textContent===s),dialog=doc.getElementById('v5-start-here'),launch=doc.getElementById('v5-start-open');
 return{env,doc,body,dialog,launch,lookup,play,preset,revealed,counts:()=>({activations,selected}),saved:()=>JSON.parse(saved),keyHandler};
}
test('seven explicit progress steps, trusted actions only, validated preference and reset not project',()=>{
 const x=fixture('["orientation","fake","orientation",18]');
 assert.equal(x.env.GrooveStartHere.getProgress().total,7);assert.deepEqual([...x.env.GrooveStartHere.getProgress().complete],['orientation']);
 assert.equal(x.dialog.open,false);x.launch.emit('click',false);assert.equal(x.dialog.open,false);x.launch.emit('click');assert.equal(x.dialog.open,true);
 const marks=x.dialog.querySelectorAll('[data-v5-step]');assert.equal(marks.length,7);assert.equal(marks[0].getAttribute('aria-pressed'),'true');
 marks[1].emit('click',false);assert.equal(x.env.GrooveStartHere.getProgress().complete.length,1);marks[1].emit('click');assert.deepEqual(x.saved(),['orientation','drum-sound']);
 x.lookup('Reset checklist only').emit('click');assert.deepEqual(x.saved(),[]);assert.deepEqual(x.counts(),{activations:0,selected:0});
});
test('locate reveals/focuses original controls without activating transport or presets',()=>{
 const x=fixture();x.launch.emit('click');x.lookup('↗ Studio transport').emit('click');assert.equal(x.dialog.open,false);assert.equal(x.play.focused,true);assert.equal(x.play.scrolled,true);assert.equal(x.play.classes.has('v5-located'),true);assert.deepEqual(x.revealed,[x.play]);
 x.launch.emit('click');x.lookup('↗ Drum Preset (locate only)').emit('click');assert.equal(x.preset.focused,true);assert.deepEqual(x.counts(),{activations:0,selected:0});
 x.launch.emit('click');x.lookup('↗ Step selector').emit('click');assert.equal(x.dialog.open,true);assert.equal(x.env.GrooveStartHere.getProgress().complete.length,0);
 x.play.hidden=true;x.lookup('↗ Studio transport').emit('click');assert.equal(x.dialog.open,true);assert.deepEqual(x.counts(),{activations:0,selected:0});
});
test('storage denied safely, dialog keyboard shortcuts do not leak and native action not prevented',()=>{
 const x=fixture('[]',true);x.launch.emit('click');x.dialog.querySelectorAll('[data-v5-step]')[0].emit('click');assert.equal(x.env.GrooveStartHere.getProgress().complete.length,1);
 let stop=0;x.keyHandler({target:x.play,key:' ',stopImmediatePropagation(){stop++}});assert.equal(stop,1);
 x.lookup('Close').emit('click');x.keyHandler({target:x.play,key:' ',stopImmediatePropagation(){stop++}});assert.equal(stop,1);
 assert.equal(x.dialog.open,false);assert.deepEqual(x.counts(),{activations:0,selected:0});
});
