// Regression test: node --test tests/share-url.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'share-url.js'), 'utf8');
const pattern = Array.from({length:16}, (_, i) => i % 3 === 0 ? 1 : 0);

function workspace(flags, hash = '', voiceApi=null) {
  let button;
  const location = {hash, href: 'https://test.invalid/' + hash};
  const window = {
    location,
    GrooveVoiceState:voiceApi,
    history: {replaceState(_state, _title, next) {
      location.hash = next;
      location.href = 'https://test.invalid/' + next;
    }},
    addEventListener() {},
    prompt() {}
  };
  const document = {
    readyState: 'complete',
    getElementById() { return null; },
    querySelector() { return {appendChild(element) { button = element; }}; },
    createElement() { return {style: {}}; }
  };
  const ctx=vm.createContext({
    window, document, navigator:{clipboard:{writeText:async()=>{}}},
    setTimeout: fn=>fn(),
    btoa: x=>Buffer.from(x,'binary').toString('base64'),
    atob: x=>Buffer.from(x,'base64').toString('binary'),
    flags: [...flags]
  });
  vm.runInContext('let bassSld = [...flags]; let bassSteps = Array(16).fill(0); let bassAcc = Array(16).fill(0);',ctx);
  vm.runInContext(source,ctx);
  return {location, clicks:()=>button.onclick(),
          slides:()=>Array.from(vm.runInContext('bassSld',ctx)),notes:()=>Array.from(vm.runInContext('bassSteps',ctx))};
}
function fromHash(hash) {
  return JSON.parse(Buffer.from(hash.slice(7),'base64url').toString('utf8'));
}
function toHash(state) {
  return '#patch='+Buffer.from(JSON.stringify(state),'utf8').toString('base64url');
}
test('slide flags survive actual share-link encoding and decoding',async()=>{
  const sender=workspace(pattern); await sender.clicks();
  assert.equal(fromHash(sender.location.hash).b.sl,pattern.join(''));
  assert.deepEqual(workspace(Array(16).fill(0),sender.location.hash).slides(),pattern);
});
test('legacy empty or malformed slide fields leave the existing flags intact',async()=>{
  const sender=workspace(pattern); await sender.clicks();
  const state=fromHash(sender.location.hash);
  for(const bad of ['', '1', 'x'.repeat(16), '1'.repeat(17)]) {
    state.b.sl=bad;
    assert.deepEqual(workspace(pattern,toHash(state)).slides(),pattern);
  }
});

test('malformed payload is rejected before changing any existing values',async()=>{
  const sender=workspace(pattern);await sender.clicks();const valid=fromHash(sender.location.hash);
  for(const change of [s=>{s.v=99;},s=>{s.b.n=[1];},s=>{s.b.n=Array(16).fill(128);},s=>{s.b.a='1';},s=>{s.p=[{l:999,sn:'pluck',s:'1',m:0}];},s=>{s.d=[{s:'1',m:0}];}]){
    const st=JSON.parse(JSON.stringify(valid));st.b.n=Array(16).fill(42);st.b.sl='0'.repeat(16);change(st);
    const target=workspace(pattern,toHash(st));assert.deepEqual(target.slides(),pattern);assert.deepEqual(target.notes(),Array(16).fill(0));
  }
});
test('authorized local-sample model identifier is in the accepted schema, without sample data',async()=>{
 const sender=workspace(pattern);await sender.clicks();const s=fromHash(sender.location.hash);s.p=[{l:3,sn:'local-sample',s:'000',m:0}];s.b.sl='0'.repeat(16);
 assert.deepEqual(workspace(pattern,toHash(s)).slides(),Array(16).fill(0));
});

test('new share link uses the validated common voice snapshot, no sample bytes',async()=>{
 const snapshot={format:'groove-voice-state-v1',mock:1};const sender=workspace(pattern,'',{capture:()=>snapshot});await sender.clicks();const encoded=fromHash(sender.location.hash);assert.equal(encoded.v,2);assert.deepEqual(encoded.voiceState,snapshot);
 let restored=null;workspace(pattern,sender.location.hash,{apply:s=>{restored=JSON.parse(JSON.stringify(s));return true;}});assert.deepEqual(restored,snapshot);
 restored=null;workspace(pattern,toHash({v:2,voiceState:snapshot,unexpected:1}),{apply:s=>{restored=s;return true;}});assert.equal(restored,null);
});
