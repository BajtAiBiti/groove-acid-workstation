// Regression test: node --test tests/share-url.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'share-url.js'), 'utf8');
const pattern = Array.from({length:16}, (_, i) => i % 3 === 0 ? 1 : 0);

function workspace(flags, hash = '') {
  let button;
  const location = {hash, href: 'https://test.invalid/' + hash};
  const window = {
    location,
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
          slides:()=>Array.from(vm.runInContext('bassSld',ctx))};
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
