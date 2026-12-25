'use strict';
const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../app.js','utf8');
test('polymeter resize never enables disabled step 1 or adds hits; invalid input is inert',()=>{
 const lanes=[{len:5,steps:[0,1,0,1,0],sound:'local-sample'},{len:3,steps:[0,0,0],sound:'pluck'}];let redraws=0;
 const env={window:{},POLY_LANES:lanes,renderPolyLanes:()=>redraws++,renderMeters:()=>redraws++};
 vm.runInNewContext(src.slice(src.indexOf('window.changePolyLen ='),src.indexOf('window.changePolySound =')),env);
 const change=env.window.changePolyLen;
 assert.equal(change(0,'7'),true);assert.deepEqual(Array.from(lanes[0].steps),[0,1,0,1,0,0,0]);
 assert.equal(lanes[0].sound,'local-sample');assert.equal(change(0,'3'),true);assert.deepEqual(Array.from(lanes[0].steps),[0,1,0]);
 assert.equal(change(0,'3'),true);assert.equal(redraws,4);
 for(const args of [[-1,'3'],[2,'5'],[0,'4'],[0,Infinity],[0,NaN],[0,'999999']])assert.equal(change(...args),false);
 assert.deepEqual(Array.from(lanes[0].steps),[0,1,0]);assert.deepEqual(lanes[1].steps,[0,0,0]);assert.equal(redraws,4);
});
