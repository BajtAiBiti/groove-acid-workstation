const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','v2-knobs.js'),'utf8');
class El{
 constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.dataset={};this.textContent='';this.classes=new Set();
 this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,t)=>t?this.classes.add(x):this.classes.delete(x)};
 this.style={setProperty:(name,value)=>{this.style[name]=value;}};}
 setAttribute(name,value){this[name]=value;}
 append(...nodes){this.children.push(...nodes);}
 appendChild(node){this.append(node);}
 insertAdjacentElement(pos,node){assert.equal(pos,'beforebegin');this.sibling=node;}
 addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
 dispatchEvent(event){this.emit(event.type,{isTrusted:false});return true;}
 emit(type,params={}){const event={isTrusted:true,button:0,pointerId:1,clientX:0,clientY:100,preventDefault(){},...params};for(const fn of this.handlers[type]||[])fn(event);}
 setPointerCapture(id){this.captured=id;}
}
function setup(){
 const input=new El('input');Object.assign(input,{id:'drive',type:'range',min:'1',max:'6',step:'0.2',value:'2.2',disabled:false});
 const events=[];let interval=null;const doc={readyState:'complete',visibilityState:'visible',createElement:t=>new El(t),getElementById:id=>id==='drive'?input:null,addEventListener:(type,fn)=>{events.push([type,fn]);}};
 const win={addEventListener:(type,fn)=>events.push([type,fn])};
 const counts={input:0,change:0};input.addEventListener('input',()=>counts.input++);input.addEventListener('change',()=>counts.change++);
 vm.runInNewContext(source,{window:win,document:doc,Event:class{constructor(type){this.type=type;}},setInterval:fn=>{interval=fn;return 5;},clearInterval:()=>{interval=null;}});
 return {input,knob:input.sibling,counts,events,doc,refresh:()=>interval?.()};
}
test('mount preserves native slider, no writes, and readout follows existing value',()=>{
 const x=setup();assert.equal(x.input.value,'2.2');assert.equal(x.input.id,'drive');
 assert.equal(x.knob.children[1].textContent,'2.2');assert.deepEqual(x.counts,{input:0,change:0});
 x.input.value='4';x.refresh();assert.equal(x.knob.children[1].textContent,'4');
 assert.deepEqual(x.counts,{input:0,change:0});
});
test('trusted drag snaps and clamps existing value; synthetic gestures ignored',()=>{
 const x=setup();x.knob.emit('pointerdown',{isTrusted:false});x.knob.emit('pointermove',{clientY:40});assert.equal(x.input.value,'2.2');
 x.knob.emit('pointerdown');x.knob.emit('pointermove',{clientY:40});
 assert.equal(Number(x.input.value),3.8);assert.equal(x.counts.input,1);
 x.knob.emit('pointermove',{clientY:-1000});assert.equal(x.input.value,'6');
 x.knob.emit('pointerup');x.knob.emit('lostpointercapture');assert.equal(x.counts.change,1);
 assert.equal(x.knob.classes.has('is-adjusting'),false);
});
test('disabled range cannot be adjusted; visibility stops periodic refresh',()=>{
 const x=setup();x.input.disabled=true;x.knob.emit('pointerdown');x.knob.emit('pointermove',{clientY:0});
 assert.equal(x.input.value,'2.2');assert.deepEqual(x.counts,{input:0,change:0});
 x.doc.visibilityState='hidden';x.events.find(e=>e[0]==='visibilitychange')[1]();
 x.input.value='5';x.refresh();assert.equal(x.knob.children[1].textContent,'2.2');
 x.doc.visibilityState='visible';x.events.find(e=>e[0]==='visibilitychange')[1]();assert.equal(x.knob.children[1].textContent,'5');
});

test('trusted drag survives capture failure and crosses face; no duplicate input/finish',()=>{
 const x=setup();
 x.knob.setPointerCapture=()=>{throw Error('capture unavailable');};
 x.knob.emit('pointerdown');assert.equal(x.knob.classes.has('is-adjusting'),true);
 const move=x.events.find(e=>e[0]==='pointermove')[1],up=x.events.find(e=>e[0]==='pointerup')[1];
 const evt={isTrusted:true,pointerId:1,clientX:0,clientY:40,button:0,preventDefault(){}};
 move({...evt,isTrusted:false});assert.equal(x.input.value,'2.2');
 move({...evt,pointerId:2});assert.equal(x.input.value,'2.2');
 move(evt);assert.equal(Number(x.input.value),3.8);assert.equal(x.counts.input,1);
 x.knob.emit('pointermove',{clientY:40});assert.equal(x.counts.input,1);
 up(evt);x.knob.emit('pointerup');x.knob.emit('lostpointercapture');
 assert.equal(x.counts.change,1);assert.equal(x.knob.classes.has('is-adjusting'),false);
 move({...evt,clientY:0});assert.equal(x.counts.input,1);
});

test('capture loss with button held preserves a real drag until window release',()=>{
 const x=setup();x.knob.emit('pointerdown');
 x.knob.emit('lostpointercapture',{buttons:1});
 const move=x.events.find(e=>e[0]==='pointermove')[1],up=x.events.find(e=>e[0]==='pointerup')[1];
 move({isTrusted:true,pointerId:1,clientX:0,clientY:40,buttons:1});
 assert.equal(Number(x.input.value),3.8);assert.equal(x.counts.input,1);
 up({isTrusted:true,pointerId:1,buttons:0});
 assert.equal(x.counts.change,1);assert.equal(x.knob.classes.has('is-adjusting'),false);
});
