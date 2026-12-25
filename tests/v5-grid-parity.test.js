'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const box={module:{exports:{}},require:()=>({})};
const src=fs.readFileSync(__dirname+'/../drum-blocks.js','utf8');
vm.runInNewContext(src.replace('return Object.freeze({LIMITS,create,edit,relinkEdits,exportProject','return Object.freeze({fromReport,updateState,buildState,LIMITS,create,edit,relinkEdits,exportProject'),box);
const a=box.module.exports;
function fixture(n,offset=0){
 const frames=Array.from({length:n},(_,i)=>({status:'observed',start:i*.04,end:i*.04+.03,percussion:{status:'candidate',label:'low transient',confidence:.5}}));
 return a.fromReport({frames,duration:600,chapters:[],windowSeconds:.03,hopSeconds:.04},300,offset);
}
test('local grid substitute: 11 metadata edits agree with a full rebuild',()=>{
 let s=fixture(250,.05);
 for(const [id,action,step] of [[0,'move',3],[0,'restore'],[1,'mute'],[1,'unmute'],[4,'move',190],[4,'move',3],[4,'exclude'],[4,'restore'],[7,'mute'],[7,'move',72],[7,'restore']]){
  const old=JSON.stringify(s);
  const next=a.updateState(s,{eventId:'frame-'+id,action,step});
  assert.equal(JSON.stringify(s),old);
  assert.equal(JSON.stringify(next),JSON.stringify(a.buildState(next.source,next.grid,next.events)));
  assert.equal(next.blocks[12],s.blocks[12]);assert.ok(Object.isFrozen(next.events[id]));
  assert.throws(()=>a.edit(next,{eventId:'frame-0',action:'exclude'}),/issued/);
  s=next;
 }
});
test('maximum metadata, one edit retains other frozen blocks',()=>{
 const s=fixture(14063);assert.equal(s.grid.stepCount,12000);
 const t=a.updateState(s,{eventId:'frame-0',action:'move',step:11999});
 assert.equal(t.blocks.filter((b,i)=>b!==s.blocks[i]).length,2);
 assert.equal(t.events[0].originalStep,0);assert.equal(t.events[0].step,11999);
 assert.ok(Object.isFrozen(t.blocks.at(-1).cells.at(-1).eventIds));
});
