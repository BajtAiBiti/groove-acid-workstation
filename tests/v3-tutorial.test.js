'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../v3-tutorial.js','utf8');
test('module tutorial, issued report lesson, clear, no transport action',()=>{
 class El{constructor(tag){this.tagName=tag;this.children=[];this.events={};this.attrs={};this.open=false;this.id='';this.className='';this.textContent='';this.nodeType=1;}append(...xs){xs.forEach(x=>this.appendChild(x))}appendChild(x){this.children.push(x);x.parentNode=this;return x}insertBefore(x,a){let i=this.children.indexOf(a);this.children.splice(i<0?this.children.length:i,0,x);x.parentNode=this}replaceChildren(...xs){this.children=[];this.append(...xs)}get nextSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]}get parentElement(){return this.parentNode}get isConnected(){return this.tagName==='body'||!!this.parentNode?.isConnected}setAttribute(k,v){this.attrs[k]=v}getAttribute(k){return this.attrs[k]||null}addEventListener(k,f){this.events[k]=f}emit(k){this.events[k]?.({stopPropagation(){}})}showModal(){this.open=true}close(){this.open=false;this.events.close?.()}focus(){this.focused=true}scrollIntoView(){this.scrolled=true}getClientRects(){return [{}]}closest(){return null}remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null}}
 const body=new El('body'),drums=new El('section'),play=new El('button'),consoleNode=new El('div'),inspect=new El('details');drums.id='tab-drums';play.id='playBtn';inspect.id='song-inspection';consoleNode.id='workstation-console';body.append(consoleNode,drums,play,inspect);
 const walk=n=>[n,...n.children.flatMap(walk)];const allText=n=>walk(n).map(x=>x.textContent).join(' ');
 let transport=0;play.events.click=()=>{transport++};const issued=new WeakSet();const doc={body,readyState:'complete',createElement:t=>new El(t),getElementById:id=>walk(body).find(n=>n.id===id)||null,querySelector:()=>null,activeElement:drums,addEventListener(){}};
 const env={document:doc,GrooveAcidTranscription:{isIssuedReport:r=>issued.has(r)},MutationObserver:class{observe(){}},addEventListener(){},requestAnimationFrame:fn=>fn()};
 vm.runInNewContext(source,env);
 const dialog=doc.getElementById('v3-tutorial-dialog');assert.equal(dialog.open,false);
 const trigger=walk(body).find(x=>x.className==='v3-tutorial-trigger'&&x.getAttribute('aria-label')==='Tutorial: Drum computer');assert.ok(trigger);trigger.emit('click');assert.equal(dialog.open,true);assert.match(allText(dialog),/velocity is hit strength/);assert.equal(transport,0);
 const report={chapters:[{start:0,end:1,firstFrame:0,frameEnd:3}],frames:[{status:'observed',percussion:{status:'candidate',label:'low transient'}},{status:'silence'},{status:'partial'}]};assert.equal(env.GrooveTutorial.setInspection(report),false);issued.add(report);assert.equal(env.GrooveTutorial.setInspection(report),true);
 env.GrooveTutorial.open('uploaded');assert.match(allText(dialog),/drums 1, bass 0, harmony 0/);assert.match(allText(dialog),/silence 1, partial 1/);assert.match(allText(dialog),/No bass candidate/);assert.match(allText(dialog),/low transient \(1 candidate windows\)/);
 env.GrooveTutorial.clearInspection();assert.match(allText(dialog),/No authorized inspection/);assert.equal(transport,0);
});
test('all mapped workspace module labels have tutorial chapters',()=>{
 const required=['tab-drums','tab-acid','tab-poly','tab-chords','tab-samples','songArrangerDock','patternDock','grooveMixer','masteringBar','fx-rack','webMidiBar','recWavBtn','mobile-live-open','song-inspection','ga-import-panel','v2-command-center'];
 for(const id of required)assert.ok(source.includes("'"+id+"'"),id);
});
