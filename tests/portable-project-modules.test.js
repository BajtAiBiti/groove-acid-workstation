'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
test('actual setlist portable metadata validates bounded entries, no URL replay/ramp/recall, legacy unavailable',()=>{
 let stored,alerts=0,applies=0,can=true;
 const win={GrooveImportBridge:{canLoad:()=>can},GrooveVoiceState:{validate:s=>s?.format==='test'&&s.global?.bpm===122,validatePortable:s=>s?.format==='test'&&s.global?.bpm===122,apply(){applies++;return true;}},location:{hash:''}};
 const context={window:win,document:{readyState:'loading',addEventListener(){},getElementById:()=>null,querySelectorAll:()=>[]},localStorage:{setItem:(k,v)=>stored=v},alert:()=>alerts++};
 vm.runInNewContext(read('setlist.js'),context);const m=win.SetlistManager;
 const p={entries:[{id:'one',name:'Track A',bpm:122,pattern:'A',voiceState:{format:'test',global:{bpm:122}}},{id:'legacy',name:'Legacy entry',bpm:120,pattern:null,voiceState:null}],activeId:'one',rampSeconds:2};
 assert.equal(m.validatePortable(p),true);assert.equal(m.replacePortable(p),true);assert.equal(applies,0);assert.equal(win.location.hash,'');assert.equal(m.isRamping(),false);
 const s=m.portableSnapshot();assert.equal(s.entries.length,2);assert.equal(s.activeId,'one');assert.equal(s.rampSeconds,2);assert.equal(s.entries[1].voiceState,null);
 assert.equal(JSON.parse(stored)[1].portableUnavailable,true);m.recall('legacy');assert.equal(alerts,1);assert.equal(applies,0);
 assert.equal(m.validatePortable({...p,activeId:'unknown'}),false);assert.equal(m.validatePortable({...p,entries:[...p.entries,p.entries[0]]}),false);
 assert.equal(m.validatePortable({...p,entries:[{...p.entries[0],bpm:123}],activeId:'one'}),false);
 can=false;assert.equal(m.replacePortable(p),false);
});
test('actual ABAC portable metadata restores only eight labels and does not play',()=>{
 const nodes=new Map();let saved='',can=true;
 const abac={innerHTML:'',parentNode:{insertBefore(n){nodes.set(n.id,n);}}};nodes.set('abacBar',abac);nodes.set('abacPresetSel',{});
 const win={GrooveImportBridge:{canLoad:()=>can}};
 const context={window:win,document:{readyState:'complete',getElementById:id=>nodes.get(id)||null,createElement:()=>({style:{}})},localStorage:{getItem:()=>null,setItem:(_k,v)=>saved=v},bar:0};
 vm.runInNewContext(read('abac-editor.js'),context);const a=win.GrooveABAC;
 const seq=['D','C','B','A','A','A','B','C'];assert.equal(a.validatePortable(seq),true);assert.equal(a.replacePortable(seq),true);
 assert.deepEqual(Array.from(a.portableSnapshot()),seq);assert.equal(win.getCustomAbacType(0),'D');assert.equal(saved,JSON.stringify(seq));
 assert.equal(a.replacePortable(['D']),false);can=false;assert.equal(a.replacePortable(seq),false);
});
