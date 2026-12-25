'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
function workspace(blocks,portable=false){
 const el={}, events={}, creates=[];const get=id=>el[id]??=( {value:'',checked:false,innerHTML:'',textContent:'',style:{},addEventListener(t,fn){(events[id]??={})[t]=fn;}} );
 const app={appendChild(){},insertBefore(){}};let ticks=[],saved;
 const context={document:{readyState:'complete',querySelector:()=>app,createElement:()=>({style:{},set id(v){this._id=v;el[v]=this},get id(){return this._id}}),getElementById:id=>id==='songArrangerDock'&&!el[id]?null:get(id)},localStorage:{getItem:()=>JSON.stringify(blocks),setItem:(_k,v)=>{saved=v;}},setTimeout:fn=>fn(),console,playing:false,step:0,laneState:[{steps:Array(16).fill(0)}],bassSteps:Array(16).fill(0),bassAcc:Array(16).fill(0),bassSld:Array(16).fill(0),POLY_LANES:[{len:5,sound:'pluck',steps:Array(5).fill(0),mute:false}],renderDrums(){},renderBass(){},renderPolyLanes(){},renderMeters(){},tick(){ticks.push({step:context.step,scene:get('cutoff').value});}};
 context.window=context;get('cutoff').value='100';
 if(portable){context.GrooveImportBridge={canLoad:()=>!context.playing};context.GrooveVoiceState={capture:()=>({format:'mock',global:null,tone:get('cutoff').value}),validate:s=>s?.format==='mock'&&s.global===null&&typeof s.tone==='string',validatePortable:s=>s?.format==='mock'&&s.global===null&&typeof s.tone==='string',apply:s=>{get('cutoff').value=s.tone;return true;}};get('patChainLen').value='16';}get('playBtn').click=()=>{events.playBtn?.click?.();context.playing=false;context.step=0;};
 vm.createContext(context);vm.runInContext(read('patterns.js'),context);vm.runInContext(read('arranger.js'),context);
 return {context,get,ticks,seedB(){context.selectPatternSlot(1);get('cutoff').value='200';get('patStoreBtn').onclick();context.selectPatternSlot(0);},enable(loop=false){get('songLoopOn').checked=loop;get('songModeOn').checked=true;get('songModeOn').onchange({target:get('songModeOn')});},disable(){get('songModeOn').checked=false;get('songModeOn').onchange({target:get('songModeOn')});},boundary(step){context.step=step;context.tick();},stop(){get('playBtn').click();}};
}
const blocks=[{slot:0,bars:2,label:'Intro'},{slot:1,bars:1,label:'Second'}];
test('stored scene recall at exact bar boundaries, auto-chain suppressed, no tick after non-loop completion',()=>{
 const w=workspace(blocks);w.seedB();w.enable();w.context.playing=true;w.get('patChainOn').checked=true;w.get('patChainLen').value='16';
 w.boundary(0);w.boundary(16);w.boundary(32);w.boundary(48);
 assert.deepEqual(w.ticks,[{step:0,scene:'100'},{step:16,scene:'100'},{step:32,scene:'200'}]);assert.equal(w.context.playing,false);assert.equal(w.get('songModeOn').checked,false);assert.match(w.get('songProgressText').textContent,/complete/);
});
test('empty scene stops before any substituted tick; ordinary empty-scene jump does not stop non-song transport',()=>{
 const w=workspace(blocks);w.enable();w.context.playing=true;w.boundary(0);w.boundary(16);w.boundary(32);assert.equal(w.ticks.length,2);assert.equal(w.context.playing,false);assert.match(w.get('songProgressText').textContent,/stored scene B/);
 w.context.playing=true;w.context.jumpSongBlock(1);assert.equal(w.context.playing,true);assert.equal(w.get('cutoff').value,'100');
});
test('looping spans sequencer wrap and cancellation keeps current scene',()=>{
 const w=workspace([{slot:0,bars:8,label:'Long'},{slot:1,bars:1,label:'Next'}]);w.seedB();w.enable(true);w.context.playing=true;
 for(let i=0;i<10;i++)w.boundary((i%8)*16);
 assert.deepEqual(w.ticks.map(t=>t.scene),['100','100','100','100','100','100','100','100','200','100']);assert.equal(w.context.playing,true);
 w.context.jumpSongBlock(1);w.disable();w.boundary(32);assert.equal(w.ticks.at(-1).scene,'100');
});
test('custom ABAC lookup drives actual app section resolver without a tick or generated material',()=>{
 const source=read('app.js'),fn=source.match(/function getAbacSection\(barIdx\) \{[\s\S]*?\n\}/)[0];
 const c={window:{getCustomAbacType:bar=>bar===0?'C':'invalid'},ABAC_LABELS:['A','B','A','C','A','B','A','D']};vm.createContext(c);vm.runInContext(fn,c);
 assert.equal(vm.runInContext('getAbacSection(0)',c),'C');assert.equal(vm.runInContext('getAbacSection(1)',c),'B');
});

test('actual scene and arranger portable APIs restore metadata without recalling a scene or triggering transport',()=>{
 const w=workspace(blocks,true);w.seedB();const scenes=w.context.GrooveScenes,arr=w.context.GrooveArrangement;
 const s=scenes.portableSnapshot();assert.equal(s.slots[0].tone,'100');assert.equal(s.slots[1].tone,'200');assert.equal(s.activeIdx,0);
 w.get('cutoff').value='777';s.activeIdx=1;s.chainOn=true;s.chainLen=32;s.slots[0]=null;
 assert.equal(scenes.validatePortable(s),true);assert.equal(scenes.replacePortable(s),true);assert.equal(w.get('cutoff').value,'777');assert.equal(scenes.isStored(0),false);assert.equal(scenes.isStored(1),true);assert.equal(scenes.portableSnapshot().activeIdx,1);assert.equal(w.get('patChainLen').value,'32');
 const a=arr.portableSnapshot();a.songMode=true;a.loop=true;a.currentBlock=1;
 assert.equal(arr.validatePortable(a),true);assert.equal(arr.replacePortable(a),true);assert.equal(w.get('cutoff').value,'777');assert.equal(w.get('songModeOn').checked,false);assert.equal(w.get('songLoopOn').checked,true);assert.match(w.get('songProgressText').textContent,/empty/);
 assert.equal(w.ticks.length,0);w.context.playing=true;assert.equal(scenes.replacePortable(s),false);assert.equal(arr.replacePortable(a),false);
});
